// scripts/kpis/embudo.mjs — SIN IA. SOLO LECTURA de producción.
// Embudo medido por canal y por página de entrada, cada semana (2027-01-02,
// pedido del comité: «visitas → altas → activos a 7 y 30 días → Premium»).
// Lo lanza kpis.yml los lunes (o a mano con el input «embudo») y escribe en
// Mikel1972/comun (PRIVADO), kpis/costaviva/embudo/:
//   - AAAA-Www.json: la semana ISO recién cerrada (hora de Madrid).
//   - EMBUDO.md: el resumen corto de esa semana (se reescribe).
// En este repo (PÚBLICO) y en sus logs: nada con recuentos de personas.
//
// Qué mide:
//   - Visitas de la semana (páginas vistas, no personas: visitas_publicas)
//     por canal y por página de entrada. «visitas_paginas» = mareas, spots,
//     especies (es/en/pt) y «Vacía el mar»; «visitas_empieza» = /empieza
//     aparte (parte son clics desde esas páginas, parte llegadas de la bio o
//     los reels). Sin /login ni los pasos del alta.
//   - Cohortes de altas de las últimas SEMANAS_COHORTE semanas (perfiles
//     nuevos, con las exclusiones de metricas_captacion(): idsExcluidos), por
//     canal y página de entrada de origen_altas:
//       altas; activados_7d (misma regla que los KPIs, `activado`: 2 días
//       distintos con uso y algo no pasivo en sus 7 primeros días);
//       retenidos_7d (algún evento de eventos_uso entre el día 7 y el 13 tras
//       el alta); retenidos_30d (entre el día 30 y el 36); premium_30d (primer
//       pago, suscripciones.primer_pago_en, en sus 30 primeros días).
//     Cada columna es null («pendiente») hasta que la ventana se cierra para
//     toda la cohorte.
//   - Canal = familia de la campaña (seo-nz-fish, seo-nz-alert, bio, reels,
//     vacia-el-mar…) y, sin campaña reconocida, la fuente (google-organico,
//     instagram, directo…). Las campañas web-<página> que pone hrefConOrigen
//     no son un canal: cuentan por su fuente.
//
// Privacidad: solo agregados. Una celda de personas entre 1 y 4 sale «<5» y
// una tasa solo se da con denominador de 5 o más y numerador 0 o de 5 o más. Nunca un
// user_id, email, id de Stripe ni nombre de campaña fuera de las familias.
//
// Uso: node scripts/kpis/embudo.mjs [--semana AAAA-Www] (KPIS_DIR como kpis.yml)

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { diaMadrid, sumarDias, diasEntre, activado, lunesDe } from "./lib.mjs";
import { DIR_KPIS } from "./rutas.mjs";

export const SEMANAS_COHORTE = 10;
export const MIN_CELDA = 5;

// ── Canal ───────────────────────────────────────────────────────────────
// Familias de campaña, por prefijo (la primera que casa). Una campaña nueva
// con su propia familia se añade aquí.
export const FAMILIAS = [
  ["seo-nz-fish", /^seo-nz-fish(-|$)/],
  ["seo-nz-alert", /^seo-nz-alert(-|$)/],
  ["seo-nz-tides", /^seo-nz-tides(-|$)/],
  ["seo-nz-spots", /^seo-nz-spots(-|$)/],
  ["seo-nz", /^seo-nz(-|$)/],
  ["seo", /^seo(-|$)/],
  ["bio", /^bio(-|$)/],
  ["reels", /^reels?(-|$)/],
  ["vacia-el-mar", /^vacia(-|$)/],
  ["black-friday", /^black-friday(-|$)/],
  ["amigo", /^amigo$/],
];
export function familiaCampana(campana) {
  const c = String(campana ?? "").toLowerCase();
  if (!c || c.startsWith("web-")) return null;
  for (const [nombre, re] of FAMILIAS) if (re.test(c)) return nombre;
  return "otras-campanas";
}

const BUSCADORES = ["bing", "duckduckgo", "ecosia", "yahoo"];
export function grupoFuente(fuente) {
  const f = String(fuente ?? "");
  if (f === "google") return "google-organico";
  if (BUSCADORES.includes(f)) return "otros-buscadores";
  if (["instagram", "facebook", "email", "referido", "invitacion", "otro"].includes(f)) return f;
  if (["whatsapp", "telegram", "x"].includes(f)) return "mensajeria-y-x";
  return "directo"; // directo, desconocido o sin origen
}

export function canal({ fuente, campana } = {}) {
  return familiaCampana(campana) ?? grupoFuente(fuente);
}

// ── Página de entrada ───────────────────────────────────────────────────
// Visitas: la página contada tal cual (visitas_publicas.pagina).
const NO_VISITA = /^(paso_|login$)/;
// Altas: origen_altas.pagina solo distingue empieza/mareas/spots/especies/
// login/otra (las /en/, /pt/ y «Vacía el mar» salen «otra»); la campaña
// afina: web-<página> (hrefConOrigen), seo-nz-tides|fish|alert (mareas NZ),
// seo-nz-spots y vacia-*.
export function entradaDeAlta(o) {
  const c = String(o?.campana ?? "");
  const web = c.match(/^web-([a-z_]+)$/);
  if (web) return web[1];
  if (/^seo-nz-(tides|fish|alert)(-|$)/.test(c)) return "en_tides";
  if (/^seo-nz-spots(-|$)/.test(c)) return "en_spots";
  if (/^vacia(-|$)/.test(c)) return "vacia";
  return o?.pagina || "desconocida";
}

// ── Semanas ISO (lunes a domingo, hora de Madrid) ───────────────────────
export function semanaIso(lunes) {
  const jueves = sumarDias(lunes, 3);
  const anio = Number(jueves.slice(0, 4));
  const n = Math.floor(diasEntre(`${anio}-01-01`, jueves) / 7) + 1;
  return `${anio}-W${String(n).padStart(2, "0")}`;
}
export function lunesDeSemanaIso(id) {
  const m = String(id).match(/^(\d{4})-W(\d{2})$/);
  if (!m) throw new Error(`Semana no válida: ${id} (AAAA-Www)`);
  const lunes1 = lunesDe(sumarDias(`${m[1]}-01-04`, 0)); // el 4 de enero cae siempre en la semana 1
  return sumarDias(lunes1, (Number(m[2]) - 1) * 7);
}
export function semanaCerrada(hoyMadrid) {
  return sumarDias(lunesDe(hoyMadrid), -7);
}

// ── Celdas sin identificar a nadie ──────────────────────────────────────
export function celda(n) {
  if (n == null) return null;
  return n > 0 && n < MIN_CELDA ? "<5" : n;
}
export function tasa(num, den) {
  if (num == null || den == null || (num > 0 && num < MIN_CELDA) || den < MIN_CELDA) return null;
  return Math.round((num / den) * 1000) / 10;
}

// ── Cálculo puro (lo prueban los tests) ─────────────────────────────────
// datos: { perfiles[{id,creado_en}], excluidos:Set, origen{user_id:{fuente,campana,pagina}},
//   visitas[{dia,pagina,fuente,campana,visitas}], eventos[{user_id,tipo,creado_en}],
//   subs[{user_id,primer_pago_en}] }
const METRICAS = ["altas", "activados_7d", "retenidos_7d", "retenidos_30d", "premium_30d"];
// Días desde el último alta de la cohorte hasta que se cierra cada ventana.
const CIERRE = { activados_7d: 7, retenidos_7d: 14, retenidos_30d: 37, premium_30d: 31 };

function vacio() { return Object.fromEntries(METRICAS.map((m) => [m, 0])); }

export function calcularEmbudo(lunes, datos, medidoEn = new Date().toISOString()) {
  const domingo = sumarDias(lunes, 6);
  const { perfiles, excluidos, origen, visitas, eventos, subs } = datos;

  // Visitas de la semana.
  const visCanal = {}, visEntrada = {};
  let visPaginas = 0, visEmpieza = 0;
  for (const v of visitas) {
    if (v.dia < lunes || v.dia > domingo || NO_VISITA.test(v.pagina)) continue;
    const c = canal(v);
    visCanal[c] ??= { visitas_paginas: 0, visitas_empieza: 0 };
    if (v.pagina === "empieza") { visCanal[c].visitas_empieza += v.visitas; visEmpieza += v.visitas; }
    else { visCanal[c].visitas_paginas += v.visitas; visPaginas += v.visitas; visEntrada[v.pagina] = (visEntrada[v.pagina] ?? 0) + v.visitas; }
  }

  // Cohortes.
  const eventosPor = new Map();
  for (const e of eventos) { if (!eventosPor.has(e.user_id)) eventosPor.set(e.user_id, []); eventosPor.get(e.user_id).push(e); }
  const pagoPor = new Map(subs.filter((s) => s.primer_pago_en).map((s) => [s.user_id, s.primer_pago_en]));
  const medida = (p) => {
    const alta = diaMadrid(p.creado_en);
    const ev = eventosPor.get(p.id) ?? [];
    const dd = ev.map((e) => diasEntre(alta, diaMadrid(e.creado_en)));
    const pago = pagoPor.get(p.id);
    return {
      altas: 1,
      activados_7d: activado(ev, p.creado_en) ? 1 : 0,
      retenidos_7d: dd.some((d) => d >= 7 && d <= 13) ? 1 : 0,
      retenidos_30d: dd.some((d) => d >= 30 && d <= 36) ? 1 : 0,
      premium_30d: pago && diasEntre(alta, diaMadrid(pago)) <= 30 ? 1 : 0,
    };
  };
  const validos = perfiles.filter((p) => !excluidos.has(p.id));
  const cohortes = [];
  for (let i = 0; i < SEMANAS_COHORTE; i++) {
    const desde = sumarDias(lunes, -7 * i), hasta = sumarDias(desde, 6);
    const maduras = Object.fromEntries(METRICAS.map((m) => [m, m === "altas" || sumarDias(hasta, CIERRE[m]) <= sumarDias(domingo, 1)]));
    const total = vacio(), porCanal = {}, porEntrada = {};
    for (const p of validos) {
      const d = diaMadrid(p.creado_en);
      if (d < desde || d > hasta) continue;
      const m = medida(p);
      const o = origen[p.id];
      const c = canal(o ?? {}), en = entradaDeAlta(o);
      porCanal[c] ??= vacio(); porEntrada[en] ??= vacio();
      for (const k of METRICAS) { total[k] += m[k]; porCanal[c][k] += m[k]; porEntrada[en][k] += m[k]; }
    }
    const publicar = (g) => {
      const out = {};
      for (const k of METRICAS) out[k] = maduras[k] ? celda(g[k]) : null;
      out.tasas = {
        activados_7d: maduras.activados_7d ? tasa(g.activados_7d, g.altas) : null,
        retencion_7d: maduras.retenidos_7d ? tasa(g.retenidos_7d, g.altas) : null,
        retencion_30d: maduras.retenidos_30d ? tasa(g.retenidos_30d, g.altas) : null,
        premium_30d: maduras.premium_30d ? tasa(g.premium_30d, g.altas) : null,
      };
      return out;
    };
    const mapa = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1].altas - a[1].altas).map(([k, g]) => [k, publicar(g)]));
    cohortes.push({ semana: semanaIso(desde), desde, hasta, total: publicar(total), por_canal: mapa(porCanal), por_entrada: mapa(porEntrada), _altas: total.altas, _porCanal: porCanal });
  }

  // Semana: visitas → altas por canal (las altas de la cohorte de esta semana).
  const coh0 = cohortes[0];
  const canales = new Set([...Object.keys(visCanal), ...Object.keys(coh0._porCanal)]);
  const semanaCanal = {};
  for (const c of canales) {
    const v = visCanal[c] ?? { visitas_paginas: 0, visitas_empieza: 0 };
    const a = coh0._porCanal[c]?.altas ?? 0;
    semanaCanal[c] = { ...v, altas: celda(a), altas_por_100_visitas: a >= MIN_CELDA && v.visitas_paginas + v.visitas_empieza > 0 ? Math.round((a / (v.visitas_paginas + v.visitas_empieza)) * 1000) / 10 : null };
  }
  for (const c of cohortes) { delete c._altas; delete c._porCanal; }

  return {
    v: 1,
    semana: semanaIso(lunes),
    desde: lunes,
    hasta: domingo,
    medido_en: medidoEn,
    privacidad: "Solo agregados. Personas entre 1 y 4: «<5». Tasas (%) solo con denominador ≥ 5 y numerador 0 o ≥ 5. Visitas = páginas vistas, no personas.",
    definiciones: {
      canal: "familia de la campaña (utm_campaign) o, sin campaña reconocida, la fuente (utm_source o el referrer)",
      visitas_paginas: "páginas públicas vistas (mareas, spots, especies en es/en/pt y Vacía el mar), sin /empieza ni /login",
      visitas_empieza: "visitas a /empieza (clics desde las páginas y llegadas de la bio o los reels)",
      altas: "perfiles nuevos de la semana, sin administradores, cuentas de prueba, accesos permanentes ni invitaciones del 100 %",
      activados_7d: "con uso en 2 días distintos y algo no pasivo en sus 7 primeros días (regla de los KPIs)",
      retenidos_7d: "algún uso entre el día 7 y el 13 tras el alta",
      retenidos_30d: "algún uso entre el día 30 y el 36 tras el alta",
      premium_30d: "primer pago en sus 30 primeros días",
      pendiente: "null = la ventana aún no se ha cerrado para toda la cohorte",
      entrada_altas: "página de entrada del primer contacto (origen_altas.pagina afinada con la campaña)",
    },
    visitas: { visitas_paginas: visPaginas, visitas_empieza: visEmpieza, por_entrada: visEntrada },
    semana_por_canal: Object.fromEntries([...Object.entries(semanaCanal)].sort((a, b) => (b[1].visitas_paginas + b[1].visitas_empieza) - (a[1].visitas_paginas + a[1].visitas_empieza))),
    cohortes,
  };
}

// ── EMBUDO.md ───────────────────────────────────────────────────────────
const txt = (x) => (x == null ? "pendiente" : String(x));
const pct = (x) => (x == null ? "—" : `${String(x).replace(".", ",")} %`);
export function markdown(r) {
  const l = [];
  l.push(`# Embudo por canal — Costaviva, ${r.semana} (${r.desde} → ${r.hasta})`, "");
  l.push(`Generado por kpis.yml (scripts/kpis/embudo.mjs), sin IA, ${r.medido_en.slice(0, 16)} UTC. ${r.privacidad}`, "");
  l.push("## Semana: visitas y altas por canal", "");
  l.push("| Canal | Páginas vistas | Visitas a /empieza | Altas | Altas por 100 visitas |", "|---|---:|---:|---:|---:|");
  for (const [c, v] of Object.entries(r.semana_por_canal)) l.push(`| ${c} | ${v.visitas_paginas} | ${v.visitas_empieza} | ${txt(v.altas)} | ${pct(v.altas_por_100_visitas)} |`);
  l.push("", "## Páginas de entrada (páginas vistas de la semana)", "");
  l.push("| Página | Vistas |", "|---|---:|");
  for (const [p, n] of Object.entries(r.visitas.por_entrada).sort((a, b) => b[1] - a[1])) l.push(`| ${p} | ${n} |`);
  l.push("", "## Cohortes de altas (semana del alta)", "");
  l.push("| Semana | Altas | Activados 7 d | Retención 7 d | Retención 30 d | Premium 30 d |", "|---|---:|---:|---:|---:|---:|");
  for (const c of r.cohortes) {
    const t = c.total;
    l.push(`| ${c.semana} | ${txt(t.altas)} | ${txt(t.activados_7d)} (${pct(t.tasas.activados_7d)}) | ${txt(t.retenidos_7d)} (${pct(t.tasas.retencion_7d)}) | ${txt(t.retenidos_30d)} (${pct(t.tasas.retencion_30d)}) | ${txt(t.premium_30d)} (${pct(t.tasas.premium_30d)}) |`);
  }
  // Por canal: la cohorte más reciente con la retención de 30 días cerrada.
  const madura = r.cohortes.find((c) => c.total.retenidos_30d != null) ?? r.cohortes.find((c) => c.total.retenidos_7d != null);
  if (madura) {
    l.push("", `## Por canal y por página de entrada — cohorte ${madura.semana}`, "");
    for (const [titulo, grupo] of [["Canal", madura.por_canal], ["Entrada", madura.por_entrada]]) {
      l.push(`| ${titulo} | Altas | Activados 7 d | Retenidos 7 d | Retenidos 30 d | Premium 30 d |`, "|---|---:|---:|---:|---:|---:|");
      for (const [k, g] of Object.entries(grupo)) l.push(`| ${k} | ${txt(g.altas)} | ${txt(g.activados_7d)} | ${txt(g.retenidos_7d)} | ${txt(g.retenidos_30d)} | ${txt(g.premium_30d)} |`);
      l.push("");
    }
  }
  l.push("", "El detalle (todas las cohortes por canal y entrada, con tasas) está en el JSON de la semana.", "");
  return l.join("\n");
}

// ── Lectura de producción (solo GET) y escritura en comun ───────────────
async function principal() {
  const args = process.argv.slice(2);
  const i = args.indexOf("--semana");
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.log("::error::Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY: no se puede medir el embudo.");
    process.exit(1);
  }
  const { supabaseTodo, idsExcluidos } = await import("./recoger.mjs");
  const lunes = i >= 0 ? lunesDeSemanaIso(args[i + 1]) : semanaCerrada(diaMadrid(new Date()));
  const desdeCohortes = sumarDias(lunes, -7 * (SEMANAS_COHORTE - 1));
  const hastaEventos = sumarDias(lunes, 7);
  const [perfiles, admins, permanentes, invitaciones, origenFilas, visitas, eventos, subs] = await Promise.all([
    supabaseTodo("perfiles", "id,email,creado_en"),
    supabaseTodo("administradores", "user_id"),
    supabaseTodo("accesos_permanentes", "email"),
    supabaseTodo("invitaciones", "user_id,descuento", "&user_id=not.is.null"),
    supabaseTodo("origen_altas", "user_id,fuente,campana,pagina"),
    supabaseTodo("visitas_publicas", "dia,pagina,fuente,campana,visitas", `&dia=gte.${lunes}&dia=lte.${sumarDias(lunes, 6)}`),
    supabaseTodo("eventos_uso", "user_id,tipo,creado_en", `&creado_en=gte.${sumarDias(desdeCohortes, -1)}T00:00:00Z&creado_en=lt.${sumarDias(hastaEventos, 1)}T00:00:00Z&order=creado_en.asc`),
    supabaseTodo("suscripciones", "user_id,primer_pago_en"),
  ]);
  const emailsPrueba = [process.env.TEST_USER_A_EMAIL, process.env.TEST_USER_B_EMAIL, process.env.SMOKE_TEST_EMAIL].filter(Boolean);
  const excluidos = idsExcluidos({ perfiles, admins, permanentes, invitaciones, emailsPrueba });
  const origen = Object.fromEntries(origenFilas.map((o) => [o.user_id, o]));
  // Eventos fuera de la semana medida no cuentan (una pasada a mano de una
  // semana vieja mide como si fuera aquel lunes).
  const ev = eventos.filter((e) => diaMadrid(e.creado_en) <= sumarDias(lunes, 6));
  const r = calcularEmbudo(lunes, { perfiles, excluidos, origen, visitas, eventos: ev, subs });
  const dir = join(DIR_KPIS, "embudo");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${r.semana}.json`), JSON.stringify(r, null, 2) + "\n");
  writeFileSync(join(dir, "EMBUDO.md"), markdown(r));
  // Sin cifras en el log: los logs de Actions de este repo son PÚBLICOS.
  console.log(`Embudo ${r.semana} escrito en comun (kpis/costaviva/embudo/).`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  principal().catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
}
