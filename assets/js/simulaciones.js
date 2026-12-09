// assets/js/simulaciones.js
//
// Lector de las simulaciones por variable (2026-12-09, Mikel: «tenemos que
// hacer simulaciones. Aprende a hacerlas por variable»). Módulo ES puro
// (salvo cargarSimulacion, con fetch inyectable), sin dependencias, para que
// la tabla u otra vista lo use cuando quiera. No pinta nada.
//
// Los ficheros los escribe cada noche scripts/simulaciones/simular.mjs
// (simulaciones.yml) en el bucket público fuentes-gratuitas:
//   simulaciones/<es|nz>/ultimo.json   (y el archivo <AAAA-MM-DD>.json)
// Por spot y día, cada variable lleva { valor, banda, metodo, publicable }:
//   agua      °C (Copernicus IBI/GLOBAL)
//   anomalia  °C sobre la media de esa fecha (climatologia-agua/)
//   racha     "calor" | "frio" | "normal" (Hobday, sigue desde lo observado)
//   clorofila mg/m³ del satélite, persistencia amortiguada (+ nivel)
//   frente    km al frente térmico previsto (null = ninguno a < 50 km)
//   claridad  "muy turbia" | "turbia" | "no turbia" (banda = probabilidades)
// publicable = el método ganó a la persistencia (y no perdió con lo normal)
// en la evaluación de ese número de días de antelación. Lo que no es
// publicable NO se enseña: valorSimulado() lo devuelve null salvo que se
// pida { soloPublicable: false } (para depurar).
//
// Etiqueta (Mikel, 2026-12-09): a los días lejanos NO se les llama «poco
// fiables»; todo lo simulado se llama «predicción» (ETIQUETA_SIMULACION).
// Atribución: atribucionSimulacion() da el texto de Copernicus Marine y los
// DOIs del fichero (y MET Norway en la claridad), que hay que enseñar.

export const URL_SIMULACIONES = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas/simulaciones/";
export const ETIQUETA_SIMULACION = "predicción";
export const VARIABLES_SIMULACION = ["agua", "anomalia", "racha", "clorofila", "frente", "claridad"];

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function urlSimulacion(region, fecha = "ultimo", base = URL_SIMULACIONES) {
  if (!/^(es|nz)$/.test(region)) return null;
  if (fecha !== "ultimo" && !FECHA.test(fecha)) return null;
  return `${base}${region}/${fecha}.json`;
}

// ¿Tiene la forma de un fichero de simulaciones?
export function esSimulacion(sim) {
  return Boolean(sim && sim.v === 1 && /^(es|nz)$/.test(sim.region || "") && FECHA.test(sim.fecha || "") && sim.spots && typeof sim.spots === "object");
}

// Carga el último fichero de una región. null si no hay o no tiene la forma.
export async function cargarSimulacion(region, { pedir = fetch, base = URL_SIMULACIONES, fecha = "ultimo" } = {}) {
  const url = urlSimulacion(region, fecha, base);
  if (!url) return null;
  try {
    const r = await pedir(url);
    if (!r.ok) return null;
    const j = await r.json();
    return esSimulacion(j) && j.region === region && !j.prueba ? j : null;
  } catch { return null; }
}

// Días de antelación de una fecha respecto al día de emisión del fichero.
export function diasDeAntelacion(sim, fecha) {
  if (!esSimulacion(sim) || !FECHA.test(fecha || "")) return null;
  return Math.round((Date.parse(`${fecha}T12:00:00Z`) - Date.parse(`${sim.fecha}T12:00:00Z`)) / 864e5);
}

// Fechas simuladas de un spot (desde el día de emisión), ordenadas.
export function fechasSimuladas(sim, slug) {
  const d = esSimulacion(sim) ? sim.spots[slug]?.dias : null;
  return d ? Object.keys(d).filter((f) => FECHA.test(f) && diasDeAntelacion(sim, f) >= 0).sort() : [];
}

// Etiqueta de un día simulado: siempre «predicción» (nunca «poco fiable»).
// null para fechas anteriores al día de emisión (eso no es una simulación).
export function etiquetaDia(sim, fecha) {
  const l = diasDeAntelacion(sim, fecha);
  return l === null || l < 0 ? null : ETIQUETA_SIMULACION;
}

// Una variable de un spot y un día: { valor, banda, metodo, publicable,
// etiqueta, antelacion, unidad, ...extras (nivel, dias) } o null (sin dato o
// no publicable). Para el frente, valor null = «ningún frente a menos de
// max_km» y sí se devuelve.
export function valorSimulado(sim, slug, fecha, variable, { soloPublicable = true } = {}) {
  if (!esSimulacion(sim) || !VARIABLES_SIMULACION.includes(variable)) return null;
  const x = sim.spots[slug]?.dias?.[fecha]?.[variable];
  const antelacion = diasDeAntelacion(sim, fecha);
  if (!x || typeof x !== "object" || antelacion === null || antelacion < 0) return null;
  if (soloPublicable && x.publicable !== true) return null;
  if ((x.valor === null || x.valor === undefined) && variable !== "frente") return null;
  const { valor, banda = null, metodo = sim.variables?.[variable]?.metodo ?? null, publicable = false, ...extra } = x;
  return { valor, banda, metodo, publicable: publicable === true, etiqueta: ETIQUETA_SIMULACION, antelacion, unidad: sim.variables?.[variable]?.unidad ?? null, ...extra };
}

// Todas las variables publicables de un spot y un día: { variable: valor }.
export function simulacionDelDia(sim, slug, fecha, opciones = {}) {
  const out = {};
  for (const v of VARIABLES_SIMULACION) {
    const x = valorSimulado(sim, slug, fecha, v, opciones);
    if (x) out[v] = x;
  }
  return out;
}

// Variables que se publican en algún día de antelación, con esos días.
export function variablesPublicables(sim) {
  const out = {};
  if (!esSimulacion(sim)) return out;
  for (const [v, ev] of Object.entries(sim.evaluacion || {})) {
    const dias = Object.entries(ev?.por_lead || {}).filter(([, x]) => x?.publicable === true).map(([l]) => Number(l)).sort((a, b) => a - b);
    if (dias.length) out[v] = dias;
  }
  return out;
}

// Texto de atribución y DOIs que hay que enseñar junto a lo simulado.
export function atribucionSimulacion(sim) {
  if (!esSimulacion(sim)) return null;
  return {
    texto: sim.atribucion || "Generated using E.U. Copernicus Marine Service Information",
    extra: Array.isArray(sim.atribucion_extra) ? sim.atribucion_extra : [],
    dois: (sim.dois || []).filter((d) => /^10\.\d+\/[\w.-]+$/.test(d)),
  };
}
