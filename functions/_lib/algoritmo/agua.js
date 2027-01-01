// functions/_lib/algoritmo/agua.js — módulo de la TEMPERATURA DEL AGUA del
// algoritmo (2027-01-01, CAD). Puro, sin IA, sin red.
//
// Pata A: la temperatura de superficie de Copernicus IBI -> la que mide una
// boya en ese punto. Corrección = sesgo aditivo por boya, aprendido en dos
// escalas y encogido por capas: sesgo reciente (últimos DIAS_RECIENTES) ->
// sesgo de todo el archivo de la boya -> sesgo global. Un punto sin boya usa
// el global. El sesgo del modelo cambia con la estación y con los
// temporales (mezcla): por eso pesa más lo reciente si hay datos.
// Pata B: qué temperatura del modelo haría falta para medir lo medido.
// Medido fuera de muestra: datos-robots/agua/BENCHMARK.md.

export const TOLERANCIA_C = 0.5;
export const DIAS_RECIENTES = 10;
export const K_BOYA = 100;
export const K_RECIENTE = 50;
export const MIN_PARES = 30;

const media = (qs) => qs.reduce((s, q) => s + (q.o - q.p), 0) / qs.length;
const r3 = (x) => +x.toFixed(3);

// pares: [{ boya, dia (AAAA-MM-DD), p (modelo °C), o (medido °C) }];
// `hasta` = día de referencia para «reciente» (el último día de entreno).
export function entrenarAgua(pares, { hasta = null } = {}) {
  const buenos = (pares || []).filter((q) => Number.isFinite(q.p) && Number.isFinite(q.o));
  if (buenos.length < MIN_PARES) return null;
  const g = media(buenos);
  const fin = hasta || buenos.reduce((m, q) => (q.dia > m ? q.dia : m), "");
  const corte = new Date(Date.parse(`${fin}T00:00:00Z`) - (DIAS_RECIENTES - 1) * 86400e3).toISOString().slice(0, 10);
  const porBoya = {};
  for (const q of buenos) (porBoya[q.boya] ||= []).push(q);
  const boyas = {};
  for (const [c, qs] of Object.entries(porBoya)) {
    const w = qs.length / (qs.length + K_BOYA);
    const todo = w * media(qs) + (1 - w) * g;
    const rec = qs.filter((q) => q.dia >= corte);
    const wr = rec.length / (rec.length + K_RECIENTE);
    boyas[c] = { sesgo: r3(rec.length ? wr * media(rec) + (1 - wr) * todo : todo), n: qs.length, n_reciente: rec.length };
  }
  return { global: { sesgo: r3(g), n: buenos.length }, boyas };
}

export function corregirAgua(t, par, boya = null) {
  if (!Number.isFinite(t)) return null;
  if (!par?.global) return t;
  const pb = boya !== null ? par.boyas?.[boya] : null;
  return t + (pb ? pb.sesgo : par.global.sesgo);
}

export function metricasAgua(errores) {
  const n = errores.length;
  if (!n) return { n: 0, mae: null, sesgo: null, fiabilidad: null };
  return {
    n,
    mae: +(errores.reduce((s, e) => s + Math.abs(e), 0) / n).toFixed(2),
    sesgo: +(errores.reduce((s, e) => s + e, 0) / n).toFixed(2),
    fiabilidad: Math.round((100 * errores.filter((e) => Math.abs(e) <= TOLERANCIA_C).length) / n),
  };
}

export const MODULO_AGUA = {
  id: "temperatura_agua",
  variables: ["temperatura de superficie de Copernicus IBI", "boya más cercana (si hay)"],
  salida: { nombre: "temperatura del agua en superficie", unidad: "°C" },
  predecir(estado, { par, boya = null } = {}) {
    const v = corregirAgua(estado?.agua?.temperatura, par, boya);
    return v === null ? null : { valor: +v.toFixed(2), min: +(v - TOLERANCIA_C).toFixed(2), max: +(v + TOLERANCIA_C).toFixed(2) };
  },
  invertir(observado, estado, { par, boya = null } = {}) {
    if (!Number.isFinite(observado)) return null;
    const cero = corregirAgua(0, par, boya);
    return { agua: { temperatura: +(observado - cero).toFixed(2) } };
  },
  verdad: ["termómetros de las boyas de Puertos del Estado (marca 1)", "sondas del diario (pocas)"],
  benchmark: "datos-robots/agua/BENCHMARK.md",
  aprendizaje: ".github/workflows/fuentes-gratuitas.yml (job comparativa, los domingos)",
};
