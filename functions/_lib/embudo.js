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
    return { estado: "ok", actual: datos.semanas[0], anterior: datos.semanas[1] };
  } catch (e) {
    console.error("[embudo] no se pudo leer:", e?.message || e);
    return { estado: "fallo" };
  }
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
  const d = n(a) - n(b);
  return d > 0 ? `+${d}` : String(d);
}

// Filas del embudo: [nombre, valor, base del %] (base null = sin %).
export function pasos(s) {
  const visitas = total(s.visitas);
  return [
    ["Visitas a páginas públicas", visitas, null],
    ["Clic en la llamada (paso_cta)", n(s.paso_cta), visitas],
    ["Visitas a /empieza (redes y amigos)", n(s.empieza), null],
    ["Alta empezada (paso_alta)", n(s.paso_alta), n(s.paso_cta) + n(s.empieza)],
    ["Alta enviada (paso_alta_ok)", n(s.paso_alta_ok), n(s.paso_alta)],
    ["Altas (cuentas nuevas)", n(s.altas), n(s.paso_alta_ok)],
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
  return [
    `${titulo} ${fechaCorta(A.desde)}–${fechaCorta(A.hasta)} frente a ${fechaCorta(B.desde)}–${fechaCorta(B.hasta)}.`,
    ...tabla(["Paso", `${fechaCorta(A.desde)}–${fechaCorta(A.hasta)}`, "% del paso anterior", `${fechaCorta(B.desde)}–${fechaCorta(B.hasta)}`, "%", "Cambio"], filas),
    "  - Visitas a páginas públicas por fuente (mareas, spots y especies, también /en):",
    ...tabla(["Fuente", "7 días", "7 días antes", "Cambio"], fuentes),
    "  - /empieza es la entrada de redes, campañas y amigos: no sale del clic en la llamada, así que el % del alta empezada es sobre los dos juntos.",
    "  - Altas, checkouts y pagos sin administradores, cuentas de prueba, accesos permanentes ni invitaciones del 100 %. El checkout cuenta personas distintas.",
  ].join("\n");
}
