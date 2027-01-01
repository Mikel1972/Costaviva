// functions/_lib/embudo.js
// Embudo semanal en el email del informe diario (2026-12-02, Mikel: «haz
// todo»). En 30 días: ~150 visitas de buscadores y redes, 2 clics en la
// llamada, 4 altas, 1 checkout y 0 pagos, sin ver dónde se pierde la gente.
//
// Cada día, los 7 últimos días cerrados (hora de Madrid, hasta ayer) frente
// a los 7 anteriores, con el % de cada paso sobre el anterior:
//   visitas a páginas públicas (por fuente) → clic en la llamada (paso_cta)
//   → /empieza → alta empezada (paso_alta) → alta enviada (paso_alta_ok)
//   → altas → checkout iniciado → primer pago.
// Los números los da public.embudo_semanal() (migración
// 20261202200000_embudo_semanal.sql, solo service_role): solo recuentos.
// Como «Errores en el navegador», va SOLO en el email
// (functions/informe-diario-email.js), nunca en el Issue: el repo es público.

import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";

export const TITULO = "Embudo de 7 días (solo email)";

const GRUPOS = [
  ["Buscadores", ["google", "bing", "duckduckgo", "ecosia", "yahoo"]],
  ["Redes", ["instagram", "facebook", "x", "whatsapp", "telegram"]],
  ["Directo", ["directo"]],
  ["Otros", ["email", "referido", "invitacion", "otro"]],
];

export async function resumenEmbudo(env, { fetchImpl = (url, opts) => fetchConTiempo(url, opts, TIEMPO.usuario) } = {}) {
  const SVC = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SVC) return { estado: "sin_clave" };
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/embudo_semanal`, {
      method: "POST",
      headers: { apikey: SVC, Authorization: `Bearer ${SVC}`, "content-type": "application/json" },
      body: "{}",
    });
    if (!r.ok) {
      const texto = await r.text().catch(() => "");
      return { estado: r.status === 404 || /PGRST202|42883/.test(texto) ? "sin_funcion" : "fallo" };
    }
    const datos = await r.json();
    if (!Array.isArray(datos?.semanas) || datos.semanas.length < 2) return { estado: "fallo" };
    const [actual, anterior] = datos.semanas;
    const extra = await leerExtra(SVC, anterior.desde, actual.hasta, fetchImpl);
    return { estado: "ok", actual: conExtra(actual, extra), anterior: conExtra(anterior, extra) };
  } catch (e) {
    console.error("[embudo] no se pudo leer:", e?.message || e);
    return { estado: "fallo" };
  }
}

// Lo que embudo_semanal() no devuelve (2026-12-18), leído de visitas_publicas
// con la misma service_role, sin SQL nuevo: el alta completada
// (paso_alta_enlace, por email o con Google), el clic en «Continuar con
// Google» (paso_alta_google) y el embudo de «Vacía el mar» (página «vacia»
// y todo lo que lleva una campaña vacia-…: clic en su llamada, /empieza,
// pasos del alta). Si falla, esas filas salen con «?» y sin aviso.
export const URL_EXTRA = (desde, hasta) => `${SUPABASE_URL}/rest/v1/visitas_publicas?select=dia,pagina,campana,visitas`
  + `&dia=gte.${desde}&dia=lte.${hasta}&or=(pagina.in.(paso_alta_google,paso_alta_enlace,vacia),campana.like.vacia-*)`;
async function leerExtra(SVC, desde, hasta, fetchImpl) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(desde)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(hasta))) return null;
  try {
    const r = await fetchImpl(URL_EXTRA(desde, hasta), { headers: { apikey: SVC, Authorization: `Bearer ${SVC}` } });
    if (!r.ok) return null;
    const filas = await r.json();
    return Array.isArray(filas) ? filas : null;
  } catch { return null; }
}
export function conExtra(semana, filas) {
  if (!filas) return { ...semana, extra: false };
  const de = (cond) => filas.filter((f) => f.dia >= semana.desde && f.dia <= semana.hasta && cond(f)).reduce((a, f) => a + Number(f.visitas || 0), 0);
  const vacia = (f) => String(f.campana || "").startsWith("vacia-");
  return {
    ...semana, extra: true,
    paso_alta_google: de((f) => f.pagina === "paso_alta_google"),
    paso_alta_enlace: de((f) => f.pagina === "paso_alta_enlace"),
    vacia: {
      visitas: de((f) => f.pagina === "vacia"),
      cta: de((f) => f.pagina === "paso_cta" && vacia(f)),
      empieza: de((f) => f.pagina === "empieza" && vacia(f)),
      altas: de((f) => f.pagina === "paso_alta_enlace" && vacia(f)),
    },
  };
}

const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const total = (obj) => Object.values(obj || {}).reduce((a, b) => a + n(b), 0);
const fechaCorta = (f) => `${Number(String(f).slice(8, 10))}/${Number(String(f).slice(5, 7))}`;

// "4,4 %" o "–" si no hay base.
export function pct(parte, base) {
  if (!(n(base) > 0)) return "–";
  const v = (100 * n(parte)) / n(base);
  return `${v.toLocaleString("es-ES", { maximumFractionDigits: v < 10 ? 1 : 0 })} %`;
}

function cambio(a, b) {
  if (a === "?" || b === "?") return "–";
  const d = n(a) - n(b);
  return d > 0 ? `+${d}` : String(d);
}

// Filas del embudo: [nombre, valor, base del %] (base null = sin %).
// 2026-12-18: «Altas» iba sobre paso_alta_ok, que desde el 14/12 (#898) es
// solo el email del alta enviado; con altas solo de Google salía 0 y un %
// sin sentido. Ahora: email enviado y Google pulsado, alta completada (las
// dos) y altas sobre la completada. El clic en la llamada no suma el de
// «Vacía el mar» (su base no son estas visitas; va en su propia tabla).
export function pasos(s) {
  const visitas = total(s.visitas);
  const x = (v) => (s.extra === false ? "?" : n(v));
  const cta = n(s.paso_cta) - (s.extra ? n(s.vacia?.cta) : 0);
  return [
    ["Visitas a páginas públicas", visitas, null],
    ["Clic en la llamada (paso_cta)", cta, visitas],
    ["Visitas a /empieza (redes y amigos)", n(s.empieza), null],
    ["Alta empezada (paso_alta)", n(s.paso_alta), cta + n(s.empieza)],
    ["Alta enviada por email (paso_alta_ok)", n(s.paso_alta_ok), n(s.paso_alta)],
    ["Pulsa «Continuar con Google» (paso_alta_google)", x(s.paso_alta_google), null],
    ["Alta completada, email o Google (paso_alta_enlace)", x(s.paso_alta_enlace), s.extra === false ? null : n(s.paso_alta_ok) + n(s.paso_alta_google)],
    ["Altas (cuentas nuevas)", n(s.altas), s.extra === false ? null : n(s.paso_alta_enlace)],
    ["… con el email confirmado", n(s.altas_confirmadas), n(s.altas)],
    ["Checkout iniciado (personas)", n(s.checkout), n(s.altas_confirmadas)],
    ["Primer pago", n(s.pagos), n(s.checkout)],
  ];
}

const celda = (x) => String(x ?? "").replace(/\|/g, "/").replace(/\n/g, " ");
const tabla = (cols, filas) => ["", `| ${cols.map(celda).join(" | ")} |`, `|${cols.map(() => "---").join("|")}|`, ...filas.map((f) => `| ${f.map(celda).join(" | ")} |`), ""];

const MOTIVO = {
  sin_clave: "falta SUPABASE_SERVICE_ROLE_KEY en Cloudflare",
  sin_funcion: "falta aplicar la migración 20261202200000_embudo_semanal.sql",
  fallo: "no se pudo leer",
};

export function seccionEmbudo(r) {
  const titulo = `- ${TITULO}:`;
  if (r?.estado !== "ok") return `${titulo} sin datos (${MOTIVO[r?.estado] || MOTIVO.fallo}).`;
  const { actual: A, anterior: B } = r;
  const pa = pasos(A), pb = pasos(B);
  const filas = pa.map(([nombre, v, base], i) => {
    const [, vb, bb] = pb[i];
    return [nombre, String(v), base == null ? "–" : pct(v, base), String(vb), bb == null ? "–" : pct(vb, bb), cambio(v, vb)];
  });
  const fuentes = GRUPOS.map(([nombre, claves]) => {
    const de = (s) => claves.reduce((a, k) => a + n(s.visitas?.[k]), 0);
    const detalle = (s) => claves.filter((k) => n(s.visitas?.[k]) > 0).map((k) => `${k} ${n(s.visitas[k])}`).join(", ");
    const d = detalle(A);
    return [nombre + (claves.length > 1 && d ? ` (${d})` : ""), String(de(A)), String(de(B)), cambio(de(A), de(B))];
  });
  const avisos = avisoContador(A);
  const vacia = A.extra && B.extra ? [
    "  - «Vacía el mar» (páginas 3D; campañas vacia-<zona>): reel → página 3D → su llamada → /empieza → alta completada.",
    ...tabla(["Paso", "7 días", "7 días antes", "Cambio"], [
      ["Visitas a las páginas 3D (vacia)", A.vacia.visitas, B.vacia.visitas],
      ["Clic en su llamada (paso_cta)", A.vacia.cta, B.vacia.cta],
      ["Visitas a /empieza desde ellas", A.vacia.empieza, B.vacia.empieza],
      ["Altas completadas con su campaña", A.vacia.altas, B.vacia.altas],
    ].map(([k, a, b]) => [k, String(a), String(b), cambio(a, b)])),
  ] : [];
  return [
    `${titulo} ${fechaCorta(A.desde)}–${fechaCorta(A.hasta)} frente a ${fechaCorta(B.desde)}–${fechaCorta(B.hasta)}.`,
    ...avisos,
    ...tabla(["Paso", `${fechaCorta(A.desde)}–${fechaCorta(A.hasta)}`, "% del paso anterior", `${fechaCorta(B.desde)}–${fechaCorta(B.hasta)}`, "%", "Cambio"], filas),
    "  - Visitas a páginas públicas por fuente (mareas, spots y especies, también /en):",
    ...tabla(["Fuente", "7 días", "7 días antes", "Cambio"], fuentes),
    "  - /empieza es la entrada de redes, campañas y amigos: no sale del clic en la llamada, así que el % del alta empezada es sobre los dos juntos.",
    "  - Altas, checkouts y pagos sin administradores, cuentas de prueba, accesos permanentes ni invitaciones del 100 %. El checkout cuenta personas distintas.",
    "  - El alta completada es la vuelta con la cuenta recién creada (enlace del email o Google), una vez por cuenta y navegador; «Alta enviada por email» no cuenta las de Google.",
    ...vacia,
  ].join("\n");
}

// Que no vuelva a romperse en silencio (2026-12-18): con altas de verdad y el
// contador de altas completadas a 0, aviso arriba de la tabla.
export function avisoContador(s) {
  if (!s?.extra || !(n(s.altas) > 0) || n(s.paso_alta_enlace) > 0) return [];
  return [`  - ⚠️ ${n(s.altas)} altas y el contador de altas completadas (paso_alta_enlace) a 0: revisa contarAltaHecha de login.html y visita.js.`];
}

// «Fin de prueba: qué hacen» (2026-12-26, Mikel): UNA línea en el email, con
// los recuentos de _lib/fin-prueba-resultado.js (leerFinPrueba); el detalle y
// las 8 semanas, en admin.html. Solo números.
export function lineaFinPrueba(r) {
  const titulo = "- Fin de prueba: qué hacen";
  if (r?.estado !== "ok") return `${titulo}: sin datos (${MOTIVO[r?.estado] || MOTIVO.fallo}).`;
  if (!r.total) return `${titulo}: aún ninguna prueba acabada.`;
  const de = (k) => `${n(r[k])} (${pct(n(r[k]), r.total)})`;
  return `${titulo} (${r.total} pruebas acabadas): pagan ${de("pagan")} · se quedan en gratis ${de("gratis")} · rechazan ${de("rechazan")} · pendientes (<${r.dias_decidir} días) ${de("pendientes")}. Por semanas, en el panel de admin.`;
}
