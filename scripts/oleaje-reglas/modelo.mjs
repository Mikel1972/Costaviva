// scripts/oleaje-reglas/modelo.mjs — muestras, ajuste y BENCHMARK del modelo
// físico de la ola que rompe (functions/_lib/ola-rompiente.js). Puro: sin
// red ni ficheros, sin IA.
//
// VERDAD (lo que se vio en la orilla), con su peso:
//   etiquetas de Mikel sobre fotos 5, «🌊 Ola real que veo» de los usuarios 3,
//   etiquetas de Claude 2 (1 con confianza baja), lecturas «ok» de cámaras
//   bien calibradas 1 (error ≤ ERROR_CAMARA_MAX y que ya sustituyen al modelo).
// ENTRADA (solo lo de fuera): mar abierto del modelo (Hs corregida, periodo,
// dirección) y nivel del mar de esa pasada del robot de las cámaras
// (espuma.jsonl), a ±TOLERANCIA_MIN de la observación.
//
// BENCHMARK frente a lo que enseñan las apps tradicionales: la Hs del modelo
// tal cual (mar abierto en el punto más cercano) y la Hs de la boya costera
// más cercana; y frente a lo que enseñaba Costaviva (mar abierto × coeficiente
// de costa, coef-costa.js). Nuestro modelo se mide SIEMPRE fuera de muestra:
// validación cruzada por días (los parámetros de un día se aprenden sin ese
// día). Métricas: error medio absoluto (MAE), sesgo, % con error ≤ 0,5 m, por
// cámara y por tamaño de mar.
import { olaRompiente, PARAMETROS_DEFECTO, K_LIMITES, HB_LIMITES } from "../../functions/_lib/ola-rompiente.js";
import { tamanoMar } from "../../functions/_lib/coef-costa.js";

export const PESOS = { foto: 5, spot: 3, claude: 2, claude_baja: 1, camara: 1 };
export const ERROR_CAMARA_MAX = 0.5;
export const TOLERANCIA_MIN = 45;
export const FOLDS = 5;
export const PRIOR_N = 15; // muestras «equivalentes» del global en cada tramo
export const MARGEN_OK_M = 0.5;

const ln = Math.log;

export function muestras(historial, etiquetas, centroBanda, limitesBanda = null) {
  const porCam = {};
  const out = [];
  for (const l of historial || []) {
    const m = l?.marAbierto;
    const hs = m?.hsCorregida ?? m?.hs;
    const t = Date.parse(l?.fecha);
    if (!l?.camara || !(hs > 0.05) || !Number.isFinite(t)) continue;
    const base = { camara: l.camara, t, hs, hsModelo: m.hs, hsBoya: l.boya?.hs ?? null, periodo: m.periodo ?? null, dir: m.dir ?? null, marea: m.nivelMar ?? null };
    (porCam[l.camara] ||= []).push(base);
    const err = l.calibracion?.errorRel ?? l.errorRel;
    if (l.estado === "ok" && l.estimacion > 0 && l.sustituyeModelo && Number.isFinite(err) && err <= ERROR_CAMARA_MAX) {
      out.push({ ...base, origen: "camara", peso: PESOS.camara, verdad: l.estimacion });
    }
  }
  for (const e of etiquetas || []) {
    const verdad = centroBanda(e.banda);
    const t = Date.parse(e.fecha);
    const lista = porCam[e.camara];
    if (!(verdad > 0) || !Number.isFinite(t) || !lista) continue;
    let mejor = null, dMin = Infinity;
    for (const x of lista) { const d = Math.abs(x.t - t); if (d < dMin) { dMin = d; mejor = x; } }
    if (!mejor || dMin > TOLERANCIA_MIN * 60e3) continue;
    const origen = e.origen === "claude" && e.confianza === "baja" ? "claude_baja" : e.origen;
    if (!PESOS[origen]) continue;
    const lim = limitesBanda ? limitesBanda(e.banda) : null;
    out.push({ ...mejor, t, origen, peso: PESOS[origen], verdad, banda: e.banda, ...(lim ? { lo: lim.min, hi: lim.max } : {}) });
  }
  return out.map((m) => ({ ...m, dia: new Date(m.t).toISOString().slice(0, 10) }));
}

// Error de una predicción: con banda etiquetada, cuánto se sale de la banda
// (en log) + un cuarto de la distancia al centro; una banda abierta («más de
// 3 m», «menos de 0,5 m») no castiga lo que queda dentro: el centro de «> 3»
// no es un techo (2027-01-01: sin esto el modelo no podía aprender olas de
// más de 3,5 m).
export function errorLog(pred, m) {
  if (!(pred > 0)) return 10;
  if (m.lo === undefined) return Math.abs(ln(pred / m.verdad));
  const fuera = pred < m.lo && m.lo > 0 ? ln(m.lo / pred) : m.hi !== null && m.hi !== undefined && pred > m.hi ? ln(pred / m.hi) : 0;
  const abierta = m.hi === null || m.hi === undefined || !(m.lo > 0);
  return fuera + (abierta ? 0 : 0.25 * Math.abs(ln(pred / m.verdad)));
}

const rejilla = (a, b, n) => Array.from({ length: n }, (_, i) => Math.exp(ln(a) + ((ln(b) - ln(a)) * i) / (n - 1)));
const REJ_K = rejilla(K_LIMITES[0], K_LIMITES[1], 36);
const REJ_HB = rejilla(HB_LIMITES[0], HB_LIMITES[1], 28);

// Pérdida: media ponderada de |log(pred/verdad)| (robusta) + atracción al
// prior (global) que pesa como PRIOR_N muestras.
function perdida(ms, expo, par, prior) {
  let s = 0, w = 0;
  for (const m of ms) {
    const p = olaRompiente(m, expo(m), par);
    if (!p || !(p.altura > 0)) continue;
    s += m.peso * errorLog(p.altura, m); w += m.peso;
  }
  if (!w) return Infinity;
  const pen = prior ? (PRIOR_N * (Math.abs(ln(par.K / prior.K)) + 0.5 * Math.abs(ln(par.hb / prior.hb)))) / (w / 2 + PRIOR_N) : 0;
  return s / w + pen;
}

export function ajustarTramo(ms, expo, prior = null) {
  let mejor = null;
  for (const K of REJ_K) for (const hb of REJ_HB) {
    const f = perdida(ms, expo, { K, hb }, prior);
    if (!mejor || f < mejor.f) mejor = { K, hb, f };
  }
  // sigma: mediana ponderada del |log error| × 1,25 (≈ desviación típica laplaciana)
  const errs = ms.map((m) => [Math.abs(ln((olaRompiente(m, expo(m), mejor)?.altura || 1e-3) / m.verdad)), m.peso]).sort((a, b) => a[0] - b[0]);
  const tot = errs.reduce((s, [, w]) => s + w, 0);
  let acc = 0, med = errs.at(-1)?.[0] ?? PARAMETROS_DEFECTO.sigma;
  for (const [e, w] of errs) { acc += w; if (acc >= tot / 2) { med = e; break; } }
  return { K: +mejor.K.toFixed(3), hb: +mejor.hb.toFixed(2), sigma: +Math.max(0.15, med * 1.25 + 0.05).toFixed(2), n: ms.length, dias: new Set(ms.map((m) => m.dia)).size };
}

// Global (todas las cámaras) y un tramo por cámara con muestras.
export function ajustar(ms, expo, { minTramo = 6 } = {}) {
  const global = ajustarTramo(ms, expo);
  const tramos = {};
  const por = {};
  for (const m of ms) (por[m.camara] ||= []).push(m);
  for (const [c, g] of Object.entries(por)) if (g.length >= minTramo) tramos[c] = ajustarTramo(g, expo, global);
  return { global, tramos };
}

// Predicción fuera de muestra: para cada pliegue de días se ajusta sin él.
// soloGlobal: con los parámetros globales (lo que tendría un punto sin cámara).
export function prediccionesCruzadas(ms, expo, folds = FOLDS, { soloGlobal = false, global = null } = {}) {
  const dias = [...new Set(ms.map((m) => m.dia))].sort();
  const foldDe = new Map(dias.map((d, i) => [d, i % folds]));
  const pred = new Array(ms.length);
  for (let f = 0; f < folds; f++) {
    const entreno = ms.filter((m) => foldDe.get(m.dia) !== f);
    if (!entreno.length) continue;
    // Punto sin cámara: tampoco se aprende de su propia cámara.
    const par = soloGlobal ? null : ajustar(entreno, expo);
    const globalSin = {};
    ms.forEach((m, i) => {
      if (foldDe.get(m.dia) !== f) return;
      let p;
      if (soloGlobal) p = globalSin[m.camara] ||= ajustarTramo(entreno.filter((x) => x.camara !== m.camara), expo);
      else p = par.tramos[m.camara] || par.global;
      pred[i] = olaRompiente(m, expo(m), p)?.altura ?? null;
    });
    void global;
  }
  return pred;
}

export function metricas(filas) {
  let w = 0, sa = 0, sb = 0, ok = 0;
  for (const { pred, verdad, peso } of filas) {
    if (!Number.isFinite(pred)) continue;
    const e = pred - verdad;
    w += peso; sa += peso * Math.abs(e); sb += peso * e; if (Math.abs(e) <= MARGEN_OK_M) ok += peso;
  }
  return w ? { n: filas.filter((f) => Number.isFinite(f.pred)).length, mae: +(sa / w).toFixed(2), sesgo: +(sb / w).toFixed(2), ok: Math.round((100 * ok) / w) } : null;
}

// metodos: { nombre: array de predicciones alineado con ms }.
export function benchmark(ms, metodos, { solo = null } = {}) {
  const filtro = (m) => !solo || solo(m);
  const grupos = { todas: () => true, pequeno: (m) => tamanoMar(m.hs) === "pequeno", medio: (m) => tamanoMar(m.hs) === "medio", grande: (m) => tamanoMar(m.hs) === "grande" };
  const camaras = [...new Set(ms.map((m) => m.camara))].sort();
  const out = { general: {}, porCamara: {} };
  for (const [g, f] of Object.entries(grupos)) {
    out.general[g] = {};
    for (const [nom, pred] of Object.entries(metodos)) out.general[g][nom] = metricas(ms.map((m, i) => ({ m, pred: pred[i], verdad: m.verdad, peso: m.peso })).filter((x) => filtro(x.m) && f(x.m)));
  }
  for (const c of camaras) {
    out.porCamara[c] = {};
    for (const [nom, pred] of Object.entries(metodos)) out.porCamara[c][nom] = metricas(ms.map((m, i) => ({ m, pred: pred[i], verdad: m.verdad, peso: m.peso })).filter((x) => filtro(x.m) && x.m.camara === c));
  }
  return out;
}

const NOMBRES = { modelo: "Modelo tal cual (apps)", boya: "Boya costera", app: "Costaviva hasta hoy", fisico: "Costaviva física (nuevo)", sinCamara: "Física sin su cámara" };
const celda = (r) => (r ? `${String(r.mae).replace(".", ",")} m · ${r.sesgo > 0 ? "+" : ""}${String(r.sesgo).replace(".", ",")} · ${r.ok} %` : "—");

export function benchmarkMd(titulo, b, nMuestras, nota = "") {
  const met = Object.keys(b.general.todas);
  const L = [`## ${titulo}`, "", nota, "", "Cada celda: error medio absoluto · sesgo · % con error ≤ 0,5 m.", "",
    `| Mar | ${met.map((m) => NOMBRES[m] || m).join(" | ")} |`, `|---|${met.map(() => "---").join("|")}|`];
  const TAM = { todas: `Todo (${nMuestras})`, pequeno: "Pequeño (< 1,5 m fuera)", medio: "Mediano (1,5–3 m)", grande: "Grande (≥ 3 m)" };
  for (const [g, fila] of Object.entries(b.general)) L.push(`| ${TAM[g]} | ${met.map((m) => celda(fila[m])).join(" | ")} |`);
  L.push("", `| Cámara | n | ${met.map((m) => NOMBRES[m] || m).join(" | ")} |`, `|---|---|${met.map(() => "---").join("|")}|`);
  for (const [c, fila] of Object.entries(b.porCamara)) L.push(`| ${c} | ${fila[met[0]]?.n ?? 0} | ${met.map((m) => celda(fila[m])).join(" | ")} |`);
  return L.join("\n") + "\n";
}

// Serie diaria de fiabilidad (% de estimaciones con error ≤ 0,5 m frente a la
// verdad de ese día), nuestra (fuera de muestra) y la tradicional (Hs del
// modelo tal cual). Con menos de MIN_DIA puntos un día, ventana de 7 días (con 5 etiquetas de un
// día de temporal, un 0 % diario no dice nada).
export const MIN_DIA = 20;
export function fiabilidadDiaria(ms, pred, base, { solo = (m) => m.origen !== "camara" } = {}) {
  const porDia = new Map();
  ms.forEach((m, i) => { if (solo(m) && Number.isFinite(pred[i]) && Number.isFinite(base[i])) (porDia.get(m.dia) || porDia.set(m.dia, []).get(m.dia)).push(i); });
  const dias = [...porDia.keys()].sort();
  const pct = (idx, p) => { const w = idx.reduce((s, i) => s + ms[i].peso, 0); return w ? Math.round((100 * idx.reduce((s, i) => s + (Math.abs(p[i] - ms[i].verdad) <= MARGEN_OK_M ? ms[i].peso : 0), 0)) / w) : null; };
  return dias.map((d) => {
    let idx = porDia.get(d), ventana = 1;
    if (idx.length < MIN_DIA) {
      const t = Date.parse(d);
      idx = dias.filter((x) => Date.parse(x) <= t && Date.parse(x) > t - 7 * 86400e3).flatMap((x) => porDia.get(x));
      ventana = 7;
    }
    return { fecha: d, fiabilidad: pct(idx, pred), fiabilidad_tradicional: pct(idx, base), n: idx.length, ventana_dias: ventana };
  });
}

// PREVISIÓN POR PLAZO: lo que dijimos antes frente a lo que se vio después.
// pronosticos: ficheros de datos-robots/oleaje-camaras/pronosticos (desde el
// 2027-01-01 llevan hs/periodo/dir previstos). Para cada verdad de una cámara
// dentro de las 72 h de un pronóstico: tradicional = Hs prevista tal cual,
// física = la misma Hs propagada con los parámetros del tramo (o global).
export const PLAZOS = [["+6 h", 0, 12], ["+24 h", 12, 36], ["+48 h", 36, 60], ["+72 h", 60, 84]];
export function puntuarPrevision(pronosticos, ms, parDe, expoDe) {
  const filas = {};
  for (const p of pronosticos || []) {
    const desde = Date.parse(p.desde), gen = Date.parse(p.generado);
    for (const m of ms) {
      if (m.origen === "camara") continue;
      const c = p.camaras?.[m.camara];
      if (!c?.hs) continue;
      const k = Math.round((m.t - desde) / 3600e3);
      if (k < 0 || k >= (c.hs.length || 0) || !Number.isFinite(c.hs[k])) continue;
      const plazo = (m.t - gen) / 3600e3;
      const b = PLAZOS.find(([, a, z]) => plazo > a && plazo <= z);
      if (!b) continue;
      const fis = olaRompiente({ hs: c.hs[k], periodo: c.periodo?.[k], dir: c.dir?.[k], marea: null }, expoDe(m), parDe(m))?.altura;
      (filas[b[0]] ||= []).push({ m, verdad: m.verdad, peso: m.peso, tradicional: c.hs[k], fisico: fis, antes: c.orilla?.[k] });
    }
  }
  const out = {};
  for (const [nombre] of PLAZOS) {
    const f = filas[nombre] || [];
    out[nombre] = Object.fromEntries(["tradicional", "antes", "fisico"].map((k) => [k, metricas(f.map((x) => ({ pred: x[k], verdad: x.verdad, peso: x.peso })))]));
  }
  return out;
}

export function previsionMd(p) {
  const c = (r) => (r ? `${String(r.mae).replace(".", ",")} m · ${r.ok} % (n=${r.n})` : "—");
  return ["## Previsión por plazo (lo dicho frente a lo visto después)", "",
    "Los pronósticos archivados llevan el mar de fuera previsto desde el 2027-01-01: la tabla se llena sola con los días.", "",
    "| Plazo | Modelo tal cual | Costaviva antes (coeficiente) | Física |", "|---|---|---|---|",
    ...Object.entries(p).map(([k, r]) => `| ${k} | ${c(r.tradicional)} | ${c(r.antes)} | ${c(r.fisico)} |`), ""].join("\n");
}
