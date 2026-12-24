// functions/_lib/comunidad.js
// Servidor de la «Comunidad» (2026-12-23, CLAUDE.md «Comunidad»). Lógica de
// las tres Functions, con fetch y envío de email inyectables para los tests
// (test/comunidad-servidor.test.js):
//
//   publicar()  POST /comunidad-publicar   (sesión del usuario)
//   moderar()   GET/POST /comunidad-moderar (token del email de moderación)
//   denunciar() POST /comunidad-denunciar  (sesión del usuario)
//
// Usa service_role, así que valida TODO antes (regla de CLAUDE.md «Regla para
// futuros endpoints con service_role»): ids con forma de UUID, especie de
// especies.json, la captura es del que llama, la foto está en su carpeta. Los
// filtros de PostgREST solo llevan valores ya validados.
//
// Sin IA. El aviso al administrador va por el sistema de email de siempre
// (_lib/email.js, Resend) a env.ADMIN_EMAIL, el mismo de los avisos de altas.

import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";
import { enviarEmail, esc } from "./email.js";
import { secretoValido } from "./secreto.js";
import {
  VERSION_CONDICIONES, UUID_RE, validarPeticion, especieDeNombre, comprobarNorma,
  zonaCercana, nombreDeZona,
} from "../../assets/js/comunidad-logica.js";
import { guardarVerificacion, filasModeracion } from "./escamas.js";

export const BUCKET = "comunidad-fotos";
export const MAX_DIA = 20; // publicaciones por usuario en 24 h
export const SEGUNDOS_FOTO_EMAIL = 7 * 24 * 3600;
const ORIGEN = "https://costaviva.org";

export function clienteServicio(env, fetchImpl = fetchConTiempo) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  return async (ruta, { method = "GET", body, prefer } = {}) => {
    const r = await fetchImpl(`${SUPABASE_URL}${ruta}`, {
      method,
      headers: prefer ? { ...cab, Prefer: prefer } : cab,
      body: body === undefined ? undefined : JSON.stringify(body),
    }, TIEMPO.usuario);
    const t = await r.text();
    if (!r.ok) {
      const e = new Error(`Supabase ${method} ${ruta.split("?")[0]} HTTP ${r.status}: ${t.slice(0, 200)}`);
      e.status = r.status;
      throw e;
    }
    return t ? JSON.parse(t) : null;
  };
}

const json = (status, body) => ({ status, body });

async function urlFoto(db, path) {
  try {
    const r = await db(`/storage/v1/object/sign/${BUCKET}/${path}`, { method: "POST", body: { expiresIn: SEGUNDOS_FOTO_EMAIL } });
    const u = r?.signedURL || r?.signedUrl;
    return u ? `${SUPABASE_URL}/storage/v1${u.startsWith("/") ? "" : "/"}${u}` : null;
  } catch { return null; }
}

export function enlacesModeracion(id, token, origen = ORIGEN) {
  const q = (a) => `${origen}/comunidad-moderar?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}&a=${a}`;
  return { aprobar: q("aprobar"), rechazar: q("rechazar") };
}

const NOMBRE_TIPO = { captura: "Captura", pregunta: "Pregunta", consejo: "Cebo o consejo", respuesta: "Respuesta" };

// Email al administrador: lo justo para decidir, y los dos botones.
export function emailModeracion({ pub, especie, captura = null, fotoUrl = null, enlaces, denuncia = null, extra = [] }) {
  const nombre = especie?.nombres?.es || pub.especie_id;
  const titulo = denuncia
    ? `Denuncia en la Comunidad (${denuncia.total}): ${NOMBRE_TIPO[pub.tipo]} de ${nombre}`
    : `Comunidad: ${NOMBRE_TIPO[pub.tipo]} de ${nombre} pendiente`;
  const filas = [
    ["Tipo", NOMBRE_TIPO[pub.tipo]],
    ["Especie", nombre],
    captura?.talla_cm ? ["Talla", `${captura.talla_cm} cm`] : null,
    captura?.cebo ? ["Cebo", captura.cebo] : null,
    captura?.fecha ? ["Fecha", captura.fecha] : null,
    pub.zona ? ["Zona", nombreDeZona(pub.zona, "es")] : null,
    pub.texto ? ["Texto", pub.texto] : null,
    denuncia?.motivo ? ["Motivo de la denuncia", denuncia.motivo] : null,
    ...extra, // Escamas: verificación y foto repetida (functions/_lib/escamas.js)
  ].filter(Boolean);
  const boton = (href, txt, color) =>
    `<a href="${esc(href)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:${color};color:#fff;text-decoration:none;font-weight:700;margin-right:10px">${txt}</a>`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:Arial,sans-serif;color:#0F2A3F;max-width:560px;margin:0 auto;padding:16px;font-size:14px">
<h2 style="margin:0 0 12px;font-size:20px">${esc(titulo)}</h2>
${fotoUrl ? `<img src="${esc(fotoUrl)}" alt="Foto de la publicación" style="max-width:100%;border-radius:10px;margin-bottom:12px">` : ""}
<table style="border-collapse:collapse;width:100%;font-size:14px">${filas.map(([k, v]) => `<tr><td style="padding:4px 8px 4px 0;color:#5A6B78;vertical-align:top">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`).join("")}</table>
<p style="font-size:13px;color:#5A6B78">Comprueba: sin caras ni menores, talla y veda, respeto. ${denuncia ? "Con 3 denuncias se oculta sola hasta que decidas." : "Hasta que pulses, solo la ve quien la ha publicado."}</p>
<p style="margin:18px 0">${boton(enlaces.aprobar, denuncia ? "Mantener" : "Publicar", "#1E7A4F")}${boton(enlaces.rechazar, denuncia ? "Retirar" : "Rechazar", "#B3261E")}</p>
<p style="font-size:12px;color:#5A6B78">Cada enlace abre una página con un botón de confirmar (así los antivirus del correo no publican nada al abrir el email). La foto de este email caduca en 7 días.</p>
</body></html>`;
  const texto = `${titulo}\n\n${filas.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nPublicar/mantener: ${enlaces.aprobar}\nRechazar/retirar: ${enlaces.rechazar}\n`;
  return { asunto: titulo, html, texto };
}

async function consentimiento(db, userId) {
  const f = await db(`/rest/v1/comunidad_consentimientos?user_id=eq.${userId}&select=version,guardar_ubicacion`);
  return f?.[0] || null;
}

// POST /comunidad-publicar. `user` ya validado con requireSesion.
export async function publicar({ env, user, cuerpo: cuerpoRecibido, db, especiesDatos, enviar = enviarEmail, origen = ORIGEN, cargarTierra = async () => null }) {
  let cuerpo = cuerpoRecibido;
  if (!user?.id || !UUID_RE.test(user.id)) return json(401, { error: "sin_sesion" });
  // «Revisar»: la captura ya publicada se editó en el diario. Se reusa lo que
  // había (foto y texto) y se vuelve a comprobar y a avisar.
  let previa = null;
  if (cuerpo?.revisar === true && cuerpo?.tipo === "captura" && UUID_RE.test(String(cuerpo.captura_id || ""))) {
    const f = await db(`/rest/v1/comunidad_publicaciones?captura_id=eq.${cuerpo.captura_id}&user_id=eq.${user.id}&select=id,foto_path,texto,especie_id`);
    previa = f?.[0] || null;
    if (!previa) return json(404, { error: "publicacion" });
    cuerpo = { tipo: "captura", captura_id: cuerpo.captura_id, especie_id: previa.especie_id, foto_path: previa.foto_path, texto: previa.texto, guardar_ubicacion: false };
  }
  const v = validarPeticion(cuerpo || {});
  if (!v.ok) return json(400, { error: v.error });
  const d = v.datos;
  const especies = especiesDatos?.especies || [];

  const cons = await consentimiento(db, user.id);
  if (!cons || cons.version !== VERSION_CONDICIONES) return json(409, { error: "condiciones", version: VERSION_CONDICIONES });

  const desde = new Date(Date.now() - 24 * 3600e3).toISOString();
  const recientes = await db(`/rest/v1/comunidad_publicaciones?user_id=eq.${user.id}&creado_en=gt.${encodeURIComponent(desde)}&select=id`);
  if ((recientes || []).length >= MAX_DIA) return json(429, { error: "limite" });

  let especie = especies.find((e) => e.id === d.especie_id) || null;
  let captura = null;
  let punto = d.lat != null ? { lat: d.lat, lon: d.lon } : null;
  let padre = null;

  if (d.tipo === "captura") {
    if (!d.foto_path.startsWith(`${user.id}/`)) return json(400, { error: "foto" });
    const filas = await db(`/rest/v1/capturas?id=eq.${d.captura_id}&user_id=eq.${user.id}&select=id,especie,talla_cm,cebo,lat,lon,salida:salidas_pesca(fecha,lat,lon)`);
    const c = filas?.[0];
    if (!c) return json(404, { error: "captura" });
    especie = especieDeNombre(especies, c.especie);
    if (!especie) return json(422, { error: "especie_desconocida" });
    captura = { talla_cm: c.talla_cm, cebo: c.cebo, fecha: c.salida?.fecha || null };
    punto = punto
      || (Number.isFinite(c.lat) && Number.isFinite(c.lon) ? { lat: c.lat, lon: c.lon } : null)
      || (Number.isFinite(c.salida?.lat) && Number.isFinite(c.salida?.lon) ? { lat: c.salida.lat, lon: c.salida.lon } : null);
    const norma = comprobarNorma(especie, { lat: punto?.lat, lon: punto?.lon, fecha: captura.fecha, talla: c.talla_cm });
    if (!norma.ok) {
      if (previa) await db(`/rest/v1/comunidad_publicaciones?id=eq.${previa.id}`, { method: "PATCH", body: { estado: "rechazada", moderado_en: new Date().toISOString() }, prefer: "return=minimal" });
      return json(422, { error: "devuelvelo", motivo: norma.motivo, minima: norma.minima ?? null });
    }
  } else if (d.tipo === "respuesta") {
    const p = await db(`/rest/v1/comunidad_publicaciones?id=eq.${d.padre_id}&estado=eq.aprobada&tipo=eq.pregunta&select=id,especie_id`);
    padre = p?.[0];
    if (!padre) return json(404, { error: "padre" });
    especie = especies.find((e) => e.id === padre.especie_id) || null;
  }
  if (!especie) return json(400, { error: "especie" });

  const fila = {
    user_id: user.id, tipo: d.tipo, especie_id: especie.id, captura_id: d.captura_id, padre_id: d.padre_id,
    texto: d.texto, foto_path: d.foto_path, zona: zonaCercana(punto?.lat, punto?.lon), estado: "pendiente",
    creado_en: new Date().toISOString(), moderado_en: null,
  };
  const ruta = d.tipo === "captura" ? "/rest/v1/comunidad_publicaciones?on_conflict=captura_id" : "/rest/v1/comunidad_publicaciones";
  const [pub] = await db(ruta, {
    method: "POST", body: fila,
    prefer: d.tipo === "captura" ? "resolution=merge-duplicates,return=representation" : "return=representation",
  });
  const guardar = cons.guardar_ubicacion === true && d.guardar_ubicacion && punto;
  const [priv] = await db("/rest/v1/comunidad_privado?on_conflict=publicacion_id", {
    method: "POST",
    // Al revisar no se toca la ubicación que ya hubiera.
    body: previa ? { publicacion_id: pub.id } : { publicacion_id: pub.id, lat: guardar ? punto.lat : null, lon: guardar ? punto.lon : null },
    prefer: "resolution=merge-duplicates,return=representation",
  });

  // Escamas (con ESCAMAS_ACTIVO): foto fresca, cerca de la costa y no repetida.
  // Nunca rompe la publicación.
  const escamas = previa ? null : await guardarVerificacion({ env, db, pub, escamas: cuerpoRecibido?.escamas, cargarTierra });

  let aviso = "sin_configurar";
  if (env.ADMIN_EMAIL) {
    const fotoUrl = pub.foto_path ? await urlFoto(db, pub.foto_path) : null;
    const m = emailModeracion({ pub, especie, captura, fotoUrl, enlaces: enlacesModeracion(pub.id, priv.token_moderacion, origen), extra: filasModeracion(escamas) });
    const r = await enviar(env, { to: env.ADMIN_EMAIL, subject: m.asunto, html: m.html, text: m.texto });
    aviso = r.ok ? "enviado" : "fallo";
  }
  return json(201, { id: pub.id, estado: pub.estado, zona: pub.zona, aviso, ...(escamas ? { verificada: escamas.verificada } : {}) });
}

// --- Moderación --------------------------------------------------------------
async function leerConToken(db, id, token) {
  if (!UUID_RE.test(String(id || "")) || !UUID_RE.test(String(token || ""))) return null;
  const priv = await db(`/rest/v1/comunidad_privado?publicacion_id=eq.${id}&select=token_moderacion`);
  if (!priv?.[0] || !secretoValido(String(token).toLowerCase(), String(priv[0].token_moderacion).toLowerCase())) return null;
  const p = await db(`/rest/v1/comunidad_publicaciones?id=eq.${id}&select=id,tipo,especie_id,texto,foto_path,zona,estado,captura:capturas(talla_cm,cebo)`);
  return p?.[0] || null;
}

export async function moderar({ db, metodo, id, token, accion, especiesDatos }) {
  if (!["aprobar", "rechazar"].includes(accion)) return { status: 400, html: paginaModerar({ error: "Acción no válida." }) };
  const pub = await leerConToken(db, id, token);
  if (!pub) return { status: 404, html: paginaModerar({ error: "Enlace no válido o publicación borrada." }) };
  const especie = (especiesDatos?.especies || []).find((e) => e.id === pub.especie_id);
  if (metodo !== "POST") {
    const fotoUrl = pub.foto_path ? await urlFoto(db, pub.foto_path) : null;
    return { status: 200, html: paginaModerar({ pub, especie, fotoUrl, accion, id, token }) };
  }
  const estado = accion === "aprobar" ? "aprobada" : "rechazada";
  await db(`/rest/v1/comunidad_publicaciones?id=eq.${pub.id}`, {
    method: "PATCH", body: { estado, moderado_en: new Date().toISOString() }, prefer: "return=minimal",
  });
  return { status: 200, html: paginaModerar({ hecho: estado, pub, especie }) };
}

export function paginaModerar({ error = null, hecho = null, pub = null, especie = null, fotoUrl = null, accion = null, id = "", token = "" } = {}) {
  const nombre = especie?.nombres?.es || pub?.especie_id || "";
  let cuerpo;
  if (error) cuerpo = `<p>${esc(error)}</p>`;
  else if (hecho) cuerpo = `<p><b>${hecho === "aprobada" ? "✅ Publicada" : "🚫 Rechazada"}</b>: ${esc(NOMBRE_TIPO[pub.tipo])} de ${esc(nombre)}.</p>`;
  else {
    cuerpo = `<p>${esc(NOMBRE_TIPO[pub.tipo])} de <b>${esc(nombre)}</b>${pub.zona ? ` · ${esc(nombreDeZona(pub.zona, "es"))}` : ""} · ahora: <b>${esc(pub.estado)}</b></p>
${fotoUrl ? `<img src="${esc(fotoUrl)}" alt="Foto de la publicación">` : ""}
${pub.captura?.talla_cm ? `<p>Talla: ${esc(pub.captura.talla_cm)} cm</p>` : ""}${pub.captura?.cebo ? `<p>Cebo: ${esc(pub.captura.cebo)}</p>` : ""}
${pub.texto ? `<p>«${esc(pub.texto)}»</p>` : ""}
<form method="post" action="/comunidad-moderar">
<input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="a" value="${esc(accion)}">
<button type="submit" class="${accion === "aprobar" ? "si" : "no"}">${accion === "aprobar" ? "Confirmar: publicar" : "Confirmar: rechazar"}</button>
</form>`;
  }
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Moderar la comunidad</title><style>body{font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:20px 16px;color:#0F2A3F;background:#F6F3EC}img{max-width:100%;border-radius:10px}button{font-size:17px;padding:12px 22px;border:0;border-radius:8px;color:#fff;font-weight:700}.si{background:#1E7A4F}.no{background:#B3261E}</style></head>
<body><h1 style="font-size:20px">Comunidad · moderación</h1>${cuerpo}</body></html>`;
}

// --- Denuncias ---------------------------------------------------------------
export async function denunciar({ env, user, cuerpo, db, especiesDatos, enviar = enviarEmail, origen = ORIGEN }) {
  if (!user?.id || !UUID_RE.test(user.id)) return json(401, { error: "sin_sesion" });
  const id = String(cuerpo?.id || "");
  if (!UUID_RE.test(id)) return json(400, { error: "id" });
  const motivo = cuerpo?.motivo ? String(cuerpo.motivo).trim().slice(0, 300) : null;
  const p = await db(`/rest/v1/comunidad_publicaciones?id=eq.${id}&estado=eq.aprobada&select=id,user_id,tipo,especie_id,texto,foto_path,zona,estado`);
  const pub = p?.[0];
  if (!pub) return json(404, { error: "publicacion" });
  if (pub.user_id === user.id) return json(400, { error: "propia" });
  await db("/rest/v1/comunidad_denuncias?on_conflict=publicacion_id,user_id", {
    method: "POST", body: { publicacion_id: id, user_id: user.id, motivo }, prefer: "resolution=ignore-duplicates,return=minimal",
  });
  const todas = await db(`/rest/v1/comunidad_denuncias?publicacion_id=eq.${id}&select=user_id`);
  const total = (todas || []).length;
  if (env.ADMIN_EMAIL) {
    const priv = await db(`/rest/v1/comunidad_privado?publicacion_id=eq.${id}&select=token_moderacion`);
    if (priv?.[0]) {
      const especie = (especiesDatos?.especies || []).find((e) => e.id === pub.especie_id);
      const fotoUrl = pub.foto_path ? await urlFoto(db, pub.foto_path) : null;
      const m = emailModeracion({ pub, especie, fotoUrl, enlaces: enlacesModeracion(id, priv[0].token_moderacion, origen), denuncia: { total, motivo } });
      await enviar(env, { to: env.ADMIN_EMAIL, subject: m.asunto, html: m.html, text: m.texto });
    }
  }
  return json(200, { ok: true });
}
