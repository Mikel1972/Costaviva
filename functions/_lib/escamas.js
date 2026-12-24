// functions/_lib/escamas.js
// Servidor de «Escamas» (2026-12-24, CLAUDE.md «Escamas»). Las reglas viven
// en assets/js/escamas-logica.js (las mismas del cliente y de los tests); aquí
// solo se leen y escriben datos con service_role, siempre después de validar:
//
//   guardarVerificacion()  desde comunidad-publicar: foto fresca, distancia a
//                          la costa y foto repetida (dHash) de una captura.
//   calcular()             POST /escamas-calcular (cron de notificar-altas.yml):
//                          movimientos, consolidación, país, niveles, rankings
//                          cerrados, récords anuales, créditos y emails.
//   conceder()             GET/POST /escamas-conceder (enlace firmado del email
//                          a Mikel): conceder o rechazar un premio.
//
// Interruptor ESCAMAS_ACTIVO (Cloudflare Pages, solo el texto "true").
// Apagado: no se guarda ni se calcula nada. Sin IA (la IA de los récords va en
// identificar-captura.js, lanzada por la persona).

import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { enviarEmail, esc } from "./email.js";
import { secretoValido } from "./secreto.js";
import { UUID_RE } from "../../assets/js/comunidad-logica.js";
import {
  DHASH_RE, verificar, distanciaCostaKm, regionTierra, movimientosDeseados, planCambios, totales, ranking,
  periodosCerrados, nivelesPendientes, nivelDe, paisParticipante, mejoresRecords, PREMIOS, PAISES, PUNTOS,
} from "../../assets/js/escamas-logica.js";

export const escamasActivo = (env) => String(env?.ESCAMAS_ACTIVO || "").trim() === "true";
const ORIGEN = "https://costaviva.org";
export const LIMITE_PREMIOS = 30; // premios nuevos de golpe: más = algo raro, no se crea ninguno
export const ACCIONES_POR_PASADA = 10; // concesiones y emails por pasada (límite de 50 subpeticiones)
const NOMBRE_NIVEL = {
  es: { grumete: "Grumete", marinero: "Marinero", patron: "Patrón", capitan: "Capitán" },
  en: { grumete: "Deckhand", marinero: "Sailor", patron: "Skipper", capitan: "Captain" },
  pt: { grumete: "Grumete", marinero: "Marinheiro", patron: "Mestre", capitan: "Capitão" },
};
export const nombreNivel = (id, idioma = "es") => (NOMBRE_NIVEL[idioma] || NOMBRE_NIVEL.es)[id] || id;
const NOMBRE_PAIS = { es: "España", pt: "Portugal", nz: "Nueva Zelanda" };

const esMigracionPendiente = (e) => e?.status === 404 || /PGRST202|PGRST205|42883|42P01|does not exist|Could not find/.test(String(e?.message || ""));

// --- Verificación al publicar ---------------------------------------------------
// Lo que manda la app (nada más): { fecha_ok, lat, lon, dhash }. El punto es
// el GPS del EXIF de la foto original; no se guarda, solo su distancia a la costa.
export function validarEscamas(e) {
  if (!e || typeof e !== "object") return null;
  const lat = Number(e.lat), lon = Number(e.lon);
  const punto = e.lat != null && e.lon != null && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  return { fecha_ok: e.fecha_ok === true, punto, dhash: DHASH_RE.test(String(e.dhash || "")) ? String(e.dhash) : null };
}

// cargarTierra(region) → geojson de tierra o null. Nunca lanza: si algo
// falla, la publicación sigue igual (sin sello).
export async function guardarVerificacion({ env, db, pub, escamas, cargarTierra }) {
  if (!escamasActivo(env) || pub?.tipo !== "captura") return null;
  const e = validarEscamas(escamas);
  if (!e) return null;
  try {
    const tierra = e.punto ? await cargarTierra(regionTierra(e.punto.lat, e.punto.lon)) : null;
    const dist = e.punto ? distanciaCostaKm(e.punto.lat, e.punto.lon, tierra) : Infinity;
    const v = verificar({ fecha_ok: e.fecha_ok, punto: e.punto, distKm: dist });
    let parecida = null;
    if (e.dhash) {
      const r = await db("/rest/v1/rpc/escamas_foto_parecida", { method: "POST", body: { p_hash: e.dhash, p_excluir: pub.id } });
      parecida = r?.[0] || null;
    }
    const fila = {
      publicacion_id: pub.id, user_id: pub.user_id, fecha_ok: v.fecha_ok, verificada: v.verificada,
      dist_costa_km: Number.isFinite(dist) ? Math.round(dist * 100) / 100 : null,
      dhash: e.dhash ? hexABits(e.dhash) : null,
      repetida_de: parecida?.publicacion_id || null, distancia_hash: parecida ? parecida.distancia : null,
    };
    await db("/rest/v1/escamas_verificacion?on_conflict=publicacion_id", { method: "POST", body: fila, prefer: "resolution=merge-duplicates,return=minimal" });
    return { verificada: v.verificada, fecha_ok: v.fecha_ok, gps_ok: v.gps_ok, dist_costa_km: fila.dist_costa_km, repetida_de: fila.repetida_de, distancia_hash: fila.distancia_hash };
  } catch (err) {
    console.error("escamas: verificación", String(err?.message || err));
    return null;
  }
}
// PostgREST recibe bit(64) como texto de 0 y 1.
export const hexABits = (hex) => [...hex].map((c) => parseInt(c, 16).toString(2).padStart(4, "0")).join("");

// Filas extra del email de moderación (para que Mikel lo vea al decidir).
export function filasModeracion(v) {
  if (!v) return [];
  const filas = [["Escamas", v.verificada
    ? `Verificada ✓ (foto de ≤72 h, a ${String(v.dist_costa_km).replace(".", ",")} km de la costa)`
    : `Sin verificar (${!v.fecha_ok ? "foto sin fecha reciente" : "sin GPS a ≤2 km de la costa"})`]];
  if (v.repetida_de) filas.push(["⚠️ Foto repetida", `Muy parecida a otra publicación (diferencia ${v.distancia_hash}/64): NO puntúa. Revísala.`]);
  return filas;
}

// --- Cálculo programado ----------------------------------------------------------
const trozos = (lista, n) => { const out = []; for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n)); return out; };

// db: clienteServicio(env) de _lib/comunidad.js. Devuelve { status, cuerpo }.
export async function calcular({ env, db, ahora = Date.now(), enviar = enviarEmail, origen = ORIGEN }) {
  if (!escamasActivo(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  let datos;
  try {
    datos = await db("/rest/v1/rpc/escamas_datos", { method: "POST", body: {} });
  } catch (e) {
    if (esMigracionPendiente(e)) return { status: 200, cuerpo: { omitido: "migracion_pendiente" } };
    throw e;
  }
  const nowIso = new Date(ahora).toISOString();
  const r = { insertados: 0, consolidados: 0, borrados: 0, paises: 0, premios_nuevos: 0, concedidos: 0, creditos: 0, emails_admin: 0, emails_usuario: 0, fallos: 0 };

  // 1. Movimientos.
  const plan = planCambios(movimientosDeseados(datos, ahora), datos.movimientos || []);
  if (plan.insertar.length) {
    await db("/rest/v1/escamas_movimientos?on_conflict=user_id,motivo,referencia", {
      method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
      body: plan.insertar.map((m) => ({ user_id: m.user_id, motivo: m.motivo, puntos: m.puntos, referencia: m.referencia, publicacion_id: m.publicacion_id, mes: m.mes, base_en: m.base_en, consolidado_en: m.consolidable ? nowIso : null })),
    });
    r.insertados = plan.insertar.length;
  }
  for (const t of trozos(plan.consolidar.map((m) => m.id).filter((id) => UUID_RE.test(id)), 100)) {
    await db(`/rest/v1/escamas_movimientos?id=in.(${t.join(",")})&consolidado_en=is.null`, { method: "PATCH", body: { consolidado_en: nowIso }, prefer: "return=minimal" });
    r.consolidados += t.length;
  }
  for (const t of trozos(plan.borrar.map((m) => m.id).filter((id) => UUID_RE.test(id)), 100)) {
    await db(`/rest/v1/escamas_movimientos?id=in.(${t.join(",")})&consolidado_en=is.null`, { method: "DELETE", prefer: "return=minimal" });
    r.borrados += t.length;
  }
  const consolidadosIds = new Set(plan.consolidar.map((m) => m.id));
  const borradosIds = new Set(plan.borrar.map((m) => m.id));
  const movs = [
    ...(datos.movimientos || []).filter((m) => !borradosIds.has(m.id)).map((m) => (consolidadosIds.has(m.id) ? { ...m, consolidado_en: nowIso } : m)),
    ...plan.insertar.map((m) => ({ ...m, consolidado_en: m.consolidable ? nowIso : null })),
  ];

  // 2. País de cada uno (la mayoría de sus capturas aprobadas).
  const paisDe = new Map();
  const zonas = new Map();
  for (const p of datos.publicaciones || []) {
    if (p.tipo === "captura" && p.estado === "aprobada" && p.zona) (zonas.get(p.user_id) || zonas.set(p.user_id, []).get(p.user_id)).push(p.zona);
  }
  let cambiosPais = 0;
  for (const p of datos.participantes || []) {
    const pais = paisParticipante(zonas.get(p.user_id) || [], p.pais);
    paisDe.set(p.user_id, pais);
    if (pais !== p.pais && cambiosPais < ACCIONES_POR_PASADA && UUID_RE.test(p.user_id)) {
      cambiosPais++;
      await db(`/rest/v1/escamas_participantes?user_id=eq.${p.user_id}`, { method: "PATCH", body: { pais }, prefer: "return=minimal" });
      r.paises++;
    }
  }

  // 3. Premios nuevos.
  const premios = datos.premios || [];
  const yaHay = new Set(premios.map((p) => `${p.user_id}|${p.tipo}|${p.clave}`));
  const clavesTipo = new Set(premios.map((p) => `${p.tipo}|${p.clave}`));
  const elegibles = (datos.participantes || []).filter((p) => p.mayor_18 === true && p.email_confirmado === true);
  const tot = totales(movs);
  const nuevos = [];
  for (const p of elegibles) {
    const ya = premios.filter((x) => x.user_id === p.user_id && x.tipo === "nivel").map((x) => x.clave);
    for (const n of nivelesPendientes(tot.get(p.user_id)?.total || 0, ya)) {
      nuevos.push({ user_id: p.user_id, tipo: "nivel", clave: n.id, meses: n.meses, detalle: { auto: n.auto, total: tot.get(p.user_id)?.total || 0 } });
    }
  }
  const elegible = new Set(elegibles.map((p) => p.user_id));
  for (const { tipo, periodo } of periodosCerrados(ahora)) {
    if (tipo === "record_anual") {
      for (const [k, rec] of mejoresRecords(datos.records || [], periodo)) {
        const [pais, especie] = k.split(":");
        const clave = `${periodo}:${especie}:${pais}`;
        if (!elegible.has(rec.user_id) || clavesTipo.has(`${tipo}|${clave}`)) continue;
        nuevos.push({ user_id: rec.user_id, tipo, clave, meses: PREMIOS.record_anual.meses, detalle: { auto: false, periodo, pais, especie, publicacion_id: rec.publicacion_id, largo_cm: rec.largo_cm, peso_kg: rec.peso_kg, por: rec.por } });
      }
      continue;
    }
    for (const pais of PAISES) {
      const clave = `${periodo}:${pais}`;
      if (clavesTipo.has(`${tipo}|${clave}`)) continue; // ese país y periodo ya se premió
      const lista = ranking(movs, paisDe, { periodo, pais }).filter((x) => elegible.has(x.user_id)).slice(0, PREMIOS[tipo].puestos);
      for (const g of lista) nuevos.push({ user_id: g.user_id, tipo, clave, meses: PREMIOS[tipo].meses, detalle: { auto: false, periodo, pais, puesto: g.puesto, escamas: g.escamas } });
    }
  }
  const aCrear = nuevos.filter((n) => !yaHay.has(`${n.user_id}|${n.tipo}|${n.clave}`));
  if (aCrear.length > LIMITE_PREMIOS) {
    console.error(`escamas: ${aCrear.length} premios nuevos de golpe; no se crea ninguno`);
    return { status: 502, cuerpo: { error: "por encima del límite", premios: aCrear.length, ...r } };
  }
  let creados = [];
  if (aCrear.length) {
    creados = (await db("/rest/v1/escamas_premios?on_conflict=user_id,tipo,clave", {
      method: "POST", prefer: "resolution=ignore-duplicates,return=representation",
      body: aCrear.map((n) => ({ user_id: n.user_id, tipo: n.tipo, clave: n.clave, meses: n.meses, estado: "pendiente_revision", detalle: n.detalle })),
    })) || [];
    r.premios_nuevos = creados.length;
  }

  // 4. Conceder lo automático, avisar a Mikel de lo demás, créditos y emails.
  const part = new Map((datos.participantes || []).map((p) => [p.user_id, p]));
  const todos = [...premios, ...creados];
  let acciones = 0;
  const puede = () => acciones < ACCIONES_POR_PASADA;
  for (const pr of todos) {
    if (!puede()) break;
    const p = part.get(pr.user_id);
    const auto = pr.tipo === "nivel" && pr.clave !== "capitan";
    try {
      if ((auto && pr.estado === "pendiente_revision") || pr.estado === "credito") {
        acciones++;
        const antes = pr.estado;
        pr.estado = await db("/rest/v1/rpc/escamas_conceder", { method: "POST", body: { p_premio: pr.id } });
        if (pr.estado === "concedido") r.concedidos++;
        if (pr.estado === "credito" && antes !== "credito") r.creditos++;
        if (pr.estado === "credito" && antes === "credito") continue; // sigue pagando: nada que avisar
      }
      if (!auto && pr.estado === "pendiente_revision" && !pr.aviso_admin_en && env.ADMIN_EMAIL && puede()) {
        acciones++;
        const m = emailPremioAdmin({ premio: pr, participante: p, total: tot.get(pr.user_id)?.total || 0, datos, enlaces: enlacesConceder(pr.id, pr.token, origen) });
        const e = await enviar(env, { to: env.ADMIN_EMAIL, subject: m.asunto, html: m.html, text: m.texto });
        if (e.ok) { await db(`/rest/v1/escamas_premios?id=eq.${pr.id}`, { method: "PATCH", body: { aviso_admin_en: nowIso }, prefer: "return=minimal" }); r.emails_admin++; }
        else r.fallos++;
      }
      if (["concedido", "credito"].includes(pr.estado) && !pr.aviso_usuario_en && p?.email && puede()) {
        acciones++;
        const m = emailPremioUsuario({ premio: pr, idioma: p.idioma });
        const e = await enviar(env, { to: p.email, subject: m.asunto, html: m.html, text: m.texto, campana: "escamas-premio" });
        if (e.ok) { await db(`/rest/v1/escamas_premios?id=eq.${pr.id}`, { method: "PATCH", body: { aviso_usuario_en: nowIso }, prefer: "return=minimal" }); r.emails_usuario++; pr.aviso_usuario_en = nowIso; }
        else r.fallos++;
      }
    } catch (err) {
      r.fallos++;
      console.error("escamas: premio", pr.id, String(err?.message || err));
    }
  }
  return { status: r.fallos ? 502 : 200, cuerpo: r };
}

// --- Emails --------------------------------------------------------------------------
export function enlacesConceder(id, token, origen = ORIGEN) {
  const q = (a) => `${origen}/escamas-conceder?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}&a=${a}`;
  return { conceder: q("conceder"), rechazar: q("rechazar") };
}

const PAISES_TXT = {
  es: { es: "España", pt: "Portugal", nz: "Nueva Zelanda" },
  en: { es: "Spain", pt: "Portugal", nz: "New Zealand" },
  pt: { es: "Espanha", pt: "Portugal", nz: "Nova Zelândia" },
};
export function describirPremio(pr, idioma = "es") {
  const d0 = pr.detalle || {};
  const d = { ...d0, pais: PAISES_TXT[idioma]?.[d0.pais] || d0.pais };
  const meses = pr.meses === 12 ? { es: "1 año", en: "1 year", pt: "1 ano" }[idioma] : `${pr.meses} ${{ es: pr.meses === 1 ? "mes" : "meses", en: pr.meses === 1 ? "month" : "months", pt: pr.meses === 1 ? "mês" : "meses" }[idioma]}`;
  if (pr.tipo === "nivel") return { es: `Nivel ${nombreNivel(pr.clave, "es")} → ${meses} de Premium`, en: `${nombreNivel(pr.clave, "en")} level → ${meses} of Premium`, pt: `Nível ${nombreNivel(pr.clave, "pt")} → ${meses} de Premium` }[idioma];
  if (pr.tipo === "record_anual") return { es: `Récord de ${d.periodo} (${d.especie}, ${d.pais}) → ${meses} de Premium`, en: `${d.periodo} record (${d.especie}, ${d.pais}) → ${meses} of Premium`, pt: `Recorde de ${d.periodo} (${d.especie}, ${d.pais}) → ${meses} de Premium` }[idioma];
  const puesto = d.puesto ? `${d.puesto}º` : "";
  return { es: `${puesto} del ranking ${pr.tipo === "anual" ? "anual" : "mensual"} ${d.periodo} (${d.pais}) → ${meses} de Premium`, en: `${puesto} in the ${pr.tipo === "anual" ? "yearly" : "monthly"} ranking ${d.periodo} (${d.pais}) → ${meses} of Premium`, pt: `${puesto} no ranking ${pr.tipo === "anual" ? "anual" : "mensal"} ${d.periodo} (${d.pais}) → ${meses} de Premium` }[idioma];
}

const boton = (href, txt, color) =>
  `<a href="${esc(href)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:${color};color:#fff;text-decoration:none;font-weight:700;margin-right:10px">${esc(txt)}</a>`;
const plantilla = (lang, cuerpo) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:Arial,sans-serif;color:#0F2A3F;max-width:560px;margin:0 auto;padding:16px;font-size:14px;line-height:1.5">${cuerpo}</body></html>`;

// Email a Mikel: revisar y «Conceder» (Capitán, rankings y récords).
export function emailPremioAdmin({ premio, participante = null, total = 0, datos = {}, enlaces }) {
  const capturas = (datos.publicaciones || []).filter((p) => p.user_id === premio.user_id && p.tipo === "captura");
  const verif = new Map((datos.verificaciones || []).map((v) => [v.publicacion_id, v]));
  const aprobadas = capturas.filter((p) => p.estado === "aprobada");
  const filas = [
    ["Premio", describirPremio(premio, "es")],
    ["Apodo", participante?.apodo || "(sin apodo)"],
    ["País", NOMBRE_PAIS[participante?.pais] || participante?.pais || "—"],
    ["Escamas", `${total} · ${nombreNivel(nivelDe(total).id)}`],
    ["Capturas aprobadas", String(aprobadas.length)],
    ["Verificadas ✓", String(aprobadas.filter((p) => verif.get(p.id)?.verificada).length)],
    ["Fotos repetidas", String(capturas.filter((p) => verif.get(p.id)?.repetida_de).length)],
    ["Rechazadas", String(capturas.filter((p) => p.estado === "rechazada").length)],
  ];
  if (premio.tipo === "record_anual") {
    const d = premio.detalle || {};
    filas.push(["Récord", d.por === "peso" ? `${String(d.peso_kg).replace(".", ",")} kg · ${d.largo_cm} cm` : `${d.largo_cm} cm`]);
  }
  const asunto = `Escamas: ¿conceder «${describirPremio(premio, "es")}»?`;
  const html = plantilla("es", `<h2 style="margin:0 0 12px;font-size:20px">${esc(asunto)}</h2>
<table style="border-collapse:collapse;width:100%;font-size:14px">${filas.map(([k, v]) => `<tr><td style="padding:4px 8px 4px 0;color:#5A6B78;vertical-align:top">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`).join("")}</table>
<p style="font-size:13px;color:#5A6B78">Antes de conceder, revisa sus capturas en la página del enlace (fotos, verificación y récords). No se cobra nada: se regala con una invitación del 100 % que suma el tiempo a lo que ya tenga; si ya paga, se le guarda como crédito.</p>
<p style="margin:18px 0">${boton(enlaces.conceder, "Revisar y conceder", "#1E7A4F")}${boton(enlaces.rechazar, "Rechazar", "#B3261E")}</p>
<p style="font-size:12px;color:#5A6B78">Cada enlace abre una página con un botón de confirmar (los antivirus del correo abren los enlaces: abrir no concede nada).</p>`);
  const texto = `${asunto}\n\n${filas.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nRevisar y conceder: ${enlaces.conceder}\nRechazar: ${enlaces.rechazar}\n`;
  return { asunto, html, texto };
}

const TXT_USUARIO = {
  es: {
    asunto: "🐟 Escamas: tienes Premium de regalo",
    concedido: (p) => `¡Enhorabuena! ${p}. Ya lo tienes activo en tu cuenta: no tienes que hacer nada y no se cobra nada.`,
    credito: (p) => `¡Enhorabuena! ${p}. Como ya eres Premium, te lo guardamos: si algún día dejas tu suscripción, se suma solo a tu cuenta. No cambia nada de tu pago.`,
    pie: "Recibes este email porque participas en Escamas, el concurso de la Comunidad de Costaviva.",
  },
  en: {
    asunto: "🐟 Scales: you've got Premium as a gift",
    concedido: (p) => `Congratulations! ${p}. It's already active on your account: nothing to do and nothing is charged.`,
    credito: (p) => `Congratulations! ${p}. As you're already Premium, we'll keep it for you: if you ever end your subscription, it's added to your account automatically. Your payment doesn't change.`,
    pie: "You're getting this email because you take part in Scales, the Costaviva Community contest.",
  },
  pt: {
    asunto: "🐟 Escamas: tens Premium de oferta",
    concedido: (p) => `Muito bem! ${p}. Já está ativo na tua conta: não tens de fazer nada e não se cobra nada.`,
    credito: (p) => `Muito bem! ${p}. Como já és Premium, guardamos-to: se um dia deixares a tua subscrição, soma-se sozinho à tua conta. O teu pagamento não muda.`,
    pie: "Recebes este email porque participas no Escamas, o concurso da Comunidade da Costaviva.",
  },
};
export function emailPremioUsuario({ premio, idioma = "es" }) {
  const lang = TXT_USUARIO[idioma] ? idioma : "es";
  const t = TXT_USUARIO[lang];
  const linea = (premio.estado === "credito" ? t.credito : t.concedido)(describirPremio(premio, lang));
  const html = plantilla(lang === "pt" ? "pt-PT" : lang, `<h2 style="margin:0 0 12px;font-size:20px">${esc(t.asunto)}</h2><p>${esc(linea)}</p><p style="font-size:12px;color:#5A6B78">${esc(t.pie)}</p>`);
  return { asunto: t.asunto, html, texto: `${linea}\n\n${t.pie}\n` };
}

// --- Conceder / rechazar (enlace firmado) ------------------------------------------------------
async function premioConToken(db, id, token) {
  if (!UUID_RE.test(String(id || "")) || !UUID_RE.test(String(token || ""))) return null;
  const f = await db(`/rest/v1/escamas_premios?id=eq.${id}&select=id,user_id,tipo,clave,meses,estado,token,detalle`);
  const pr = f?.[0];
  if (!pr || !secretoValido(String(token).toLowerCase(), String(pr.token).toLowerCase())) return null;
  return pr;
}

export async function conceder({ env, db, metodo, id, token, accion, enviar = enviarEmail }) {
  if (!["conceder", "rechazar"].includes(accion)) return { status: 400, html: paginaConceder({ error: "Acción no válida." }) };
  const pr = await premioConToken(db, id, token);
  if (!pr) return { status: 404, html: paginaConceder({ error: "Enlace no válido o premio borrado." }) };
  if (metodo !== "POST") {
    const [perfil, capturas] = await Promise.all([
      db(`/rest/v1/perfiles?id=eq.${pr.user_id}&select=nombre`).catch(() => []),
      db(`/rest/v1/comunidad_publicaciones?user_id=eq.${pr.user_id}&tipo=eq.captura&select=id,especie_id,zona,estado,foto_path,creado_en&order=creado_en.desc&limit=12`).catch(() => []),
    ]);
    const ids = (capturas || []).map((c) => c.id).filter((x) => UUID_RE.test(x));
    const [verifs, records, firmadas] = await Promise.all([
      ids.length ? db(`/rest/v1/escamas_verificacion?publicacion_id=in.(${ids.join(",")})&select=publicacion_id,verificada,repetida_de,dist_costa_km`).catch(() => []) : [],
      ids.length ? db(`/rest/v1/escamas_records?publicacion_id=in.(${ids.join(",")})&select=publicacion_id,ok,motivos,largo_cm,peso_kg,por,peso_calculado`).catch(() => []) : [],
      firmar(db, (capturas || []).map((c) => c.foto_path).filter(Boolean)),
    ]);
    return { status: 200, html: paginaConceder({ premio: pr, apodo: perfil?.[0]?.nombre, capturas, verifs, records, firmadas, accion, id, token }) };
  }
  if (pr.estado !== "pendiente_revision") return { status: 200, html: paginaConceder({ hecho: pr.estado, premio: pr }) };
  let estado;
  if (accion === "rechazar") {
    await db(`/rest/v1/escamas_premios?id=eq.${pr.id}&estado=eq.pendiente_revision`, { method: "PATCH", body: { estado: "rechazado", resuelto_en: new Date().toISOString() }, prefer: "return=minimal" });
    estado = "rechazado";
  } else {
    estado = await db("/rest/v1/rpc/escamas_conceder", { method: "POST", body: { p_premio: pr.id } });
  }
  return { status: 200, html: paginaConceder({ hecho: estado, premio: pr }) };
}

async function firmar(db, rutas) {
  if (!rutas.length) return {};
  try {
    const r = await db("/storage/v1/object/sign/comunidad-fotos", { method: "POST", body: { expiresIn: 3600, paths: rutas } });
    const out = {};
    for (const x of r || []) { const u = x.signedURL || x.signedUrl; if (u) out[x.path] = `${SUPABASE_URL}/storage/v1${u.startsWith("/") ? "" : "/"}${u}`; }
    return out;
  } catch { return {}; }
}

const ESTADO_TXT = { concedido: "✅ Concedido", credito: "💳 Guardado como crédito (ya paga: se le dará cuando deje de pagar)", rechazado: "🚫 Rechazado", no_aplica: "Ya tiene acceso completo: no hace falta" };
export function paginaConceder({ error = null, hecho = null, premio = null, apodo = null, capturas = [], verifs = [], records = [], firmadas = {}, accion = null, id = "", token = "" } = {}) {
  let cuerpo;
  if (error) cuerpo = `<p>${esc(error)}</p>`;
  else if (hecho) cuerpo = `<p><b>${esc(ESTADO_TXT[hecho] || hecho)}</b>: ${esc(describirPremio(premio, "es"))}.</p>`;
  else {
    const v = new Map((verifs || []).map((x) => [x.publicacion_id, x]));
    const rec = new Map((records || []).map((x) => [x.publicacion_id, x]));
    cuerpo = `<p><b>${esc(describirPremio(premio, "es"))}</b> · ${esc(apodo || "(sin apodo)")} · ahora: <b>${esc(premio.estado)}</b></p>
<p>Sus últimas capturas (revisa que sean suyas, sin caras, talla y veda):</p>
<div class="rejilla">${(capturas || []).map((c) => {
      const x = v.get(c.id), r = rec.get(c.id);
      return `<figure>${firmadas[c.foto_path] ? `<img src="${esc(firmadas[c.foto_path])}" alt="Captura">` : ""}<figcaption>${esc(c.especie_id)} · ${esc(c.estado)}${x?.verificada ? " · Verificada ✓" : ""}${x?.repetida_de ? " · ⚠️ repetida" : ""}${r ? ` · ${r.ok ? "🏆" : "récord no válido"} ${r.por === "peso" ? `${esc(r.peso_kg)} kg` : `${esc(r.largo_cm)} cm`}` : ""}</figcaption></figure>`;
    }).join("")}</div>
${premio.estado === "pendiente_revision" ? `<form method="post" action="/escamas-conceder">
<input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="a" value="${esc(accion)}">
<button type="submit" class="${accion === "conceder" ? "si" : "no"}">${accion === "conceder" ? "Confirmar: conceder" : "Confirmar: rechazar"}</button></form>` : ""}`;
  }
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Escamas · premio</title><style>body{font-family:system-ui,sans-serif;max-width:620px;margin:0 auto;padding:20px 16px;color:#0F2A3F;background:#F6F3EC}.rejilla{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}figure{margin:0;background:#fff;border-radius:10px;overflow:hidden;font-size:12px}figure img{width:100%;aspect-ratio:1;object-fit:cover;display:block}figcaption{padding:6px 8px}button{font-size:17px;padding:12px 22px;border:0;border-radius:8px;color:#fff;font-weight:700;margin-top:16px}.si{background:#1E7A4F}.no{background:#B3261E}</style></head>
<body><h1 style="font-size:20px">🐟 Escamas · premio</h1>${cuerpo}</body></html>`;
}

export { PUNTOS };
