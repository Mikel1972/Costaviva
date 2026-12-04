// scripts/aprendizaje/ventanas.mjs
//
// «Antes / durante / después» de un momento, calculado desde la serie
// continua de su spot (scripts/series/) con ventanas configurables
// (aprendizaje/config.json → matriz.ventanas_antes_h / ventanas_despues_h:
// 6 h, 24 h, 72 h, 5, 10 y 30 días; Mikel, 2026-12-04: «que el análisis use
// la ventana que haga falta, sin cifras fijas metidas a mano»). Tendencias,
// anomalía frente a la media de ese mes en ese spot (climatología de los años
// guardados) y días desde el último temporal (la ola por encima del percentil
// configurable de ese spot y ese mes, no un umbral fijo). Puro, sin red.
// Test: test/matriz-momentos.test.js.

import { extremosMarea } from "../../assets/js/extras-momento.js";

export const CONFIG_VENTANAS = {
  ventanas_antes_h: [6, 24, 72, 120, 240, 720],
  ventanas_despues_h: [6, 24, 48],
  percentil_temporal: 0.9,
  min_horas_climatologia: 24 * 20,
};

const r = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : +x.toFixed(d));
export const nombreVentana = (h) => (h % 24 === 0 && h >= 120 ? `${h / 24}d` : `${h}h`);

// Campos de la serie (series.mjs serieDeMeses) que se resumen.
export const CAMPOS = ["ola", "olaPeriodo", "fondo", "fondoPeriodo", "viento", "racha", "presion", "lluvia", "tempAgua", "aire", "nubes", "corrienteMs"];

function valores(serie, desde, hasta, campo) {
  const out = [];
  for (let k = Math.max(0, desde); k <= Math.min(serie.length - 1, hasta); k++) {
    const v = serie[k]?.[campo];
    if (v !== null && v !== undefined && Number.isFinite(v)) out.push(v);
  }
  return out;
}
const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export function percentil(xs, p) {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b);
  const pos = (o.length - 1) * p, i = Math.floor(pos);
  return o[i] + (o[Math.min(i + 1, o.length - 1)] - o[i]) * (pos - i);
}

// Resumen de una ventana [i - h, i) (antes) o (i, i + h] (después). Solo
// sale si hay dato en al menos la mitad de las horas.
export function resumenVentana(serie, i, h, sentido = "antes") {
  const [a, b] = sentido === "antes" ? [i - h, i - 1] : [i + 1, i + h];
  if (a < 0 || b > serie.length - 1) return null; // la serie no cubre la ventana
  const out = { horas: h };
  for (const c of CAMPOS) {
    const xs = valores(serie, a, b, c);
    if (xs.length < h / 2) continue;
    if (c === "lluvia") { out.lluvia_mm = r(xs.reduce((s, x) => s + x, 0), 1); continue; }
    out[`${c}_max`] = r(Math.max(...xs));
    out[`${c}_media`] = r(media(xs));
    if (["presion", "tempAgua", "ola", "aire"].includes(c)) out[`${c}_min`] = r(Math.min(...xs));
  }
  // Cambio entre el borde de la ventana y el momento (tendencia).
  for (const c of ["presion", "tempAgua", "ola", "viento", "aire"]) {
    const ahora = serie[i]?.[c], borde = serie[sentido === "antes" ? a : b]?.[c];
    if (Number.isFinite(ahora) && Number.isFinite(borde)) out[`${c}_cambio`] = r(sentido === "antes" ? ahora - borde : borde - ahora);
  }
  return out;
}

// Climatología del spot para un mes del año: media y percentiles de cada
// campo con TODAS las horas guardadas de ese mes (todos los años).
export function climatologia(seriesMismoMes, cfg = CONFIG_VENTANAS) {
  const out = {};
  for (const c of CAMPOS) {
    const xs = seriesMismoMes.flatMap((s) => valores(s, 0, s.length - 1, c));
    if (xs.length < cfg.min_horas_climatologia) continue;
    out[c] = { media: r(media(xs)), p10: r(percentil(xs, 0.1)), p50: r(percentil(xs, 0.5)), p90: r(percentil(xs, 0.9)), p_temporal: r(percentil(xs, cfg.percentil_temporal)), n: xs.length };
  }
  return out;
}

// Días desde la última hora con la ola por encima del percentil de temporal
// de ese spot y mes (null si no hay climatología o no pasó en la serie).
export function diasDesdeTemporal(serie, i, clima) {
  const umbral = clima?.ola?.p_temporal;
  if (!Number.isFinite(umbral)) return null;
  for (let k = i; k >= 0; k--) if (Number.isFinite(serie[k]?.ola) && serie[k].ola >= umbral) return r((i - k) / 24, 1);
  return null;
}

// Marea en la hora i: altura sobre el mínimo de ±3 días, tendencia, horas
// desde el último extremo y hasta el siguiente, rango y si hay pleamar o
// bajamar cerca (la fase sale del nivel del mar de la serie).
export function mareaEn(serie, i) {
  const desde = Math.max(0, i - 72), hasta = Math.min(serie.length - 1, i + 72);
  const tramo = serie.slice(desde, hasta + 1).map((h) => h?.nivelMar ?? null);
  const j = i - desde;
  if (!Number.isFinite(tramo[j])) return null;
  const minimo = Math.min(...tramo.filter(Number.isFinite));
  const ext = extremosMarea(tramo);
  const antes = ext.filter((e) => e.i <= j).pop(), despues = ext.find((e) => e.i > j);
  const sig = tramo[j + 1];
  const out = {
    altura_m: r(tramo[j] - minimo),
    tendencia: Number.isFinite(sig) ? (sig > tramo[j] ? "subiendo" : "bajando") : null,
    ultimo_extremo: antes?.tipo ?? null,
    horas_desde_extremo: antes ? j - antes.i : null,
    siguiente_extremo: despues?.tipo ?? null,
    horas_a_extremo: despues ? despues.i - j : null,
    rango_m: antes && despues ? r(Math.abs(despues.altura - antes.altura)) : null,
  };
  out.horas_a_pleamar = out.siguiente_extremo === "pleamar" ? out.horas_a_extremo : out.siguiente_extremo === "bajamar" && despues ? (() => { const p = ext.find((e) => e.i > despues.i && e.tipo === "pleamar"); return p ? p.i - j : null; })() : null;
  out.horas_a_bajamar = out.siguiente_extremo === "bajamar" ? out.horas_a_extremo : out.siguiente_extremo === "pleamar" && despues ? (() => { const b = ext.find((e) => e.i > despues.i && e.tipo === "bajamar"); return b ? b.i - j : null; })() : null;
  return out;
}

// Todo lo de «antes», «durante» y «después» de la hora i.
export function contextoSerie(serie, i, { clima = null, cfg = CONFIG_VENTANAS } = {}) {
  const h = serie[i];
  if (!h) return null;
  const durante = {
    ola_m: h.ola, ola_periodo_s: h.olaPeriodo, ola_dir: h.olaDir, fondo_m: h.fondo, fondo_periodo_s: h.fondoPeriodo,
    agua_c: h.tempAgua, corriente_ms: h.corrienteMs, corriente_dir: h.corrienteDir,
    viento_kmh: h.viento, viento_dir: h.vientoDir, racha_kmh: h.racha, presion_hpa: h.presion, lluvia_mm: h.lluvia,
    aire_c: h.aire, nubes_pct: h.nubes,
    presion_cambio_3h: Number.isFinite(h.presion) && Number.isFinite(serie[i - 3]?.presion) ? r(h.presion - serie[i - 3].presion, 1) : null,
    marea: mareaEn(serie, i),
    dia: h.dia || null,
  };
  const antes = {}, despues = {}, faltan = [];
  for (const v of cfg.ventanas_antes_h) {
    const x = resumenVentana(serie, i, v, "antes");
    if (x) antes[nombreVentana(v)] = x; else faltan.push(`antes_${nombreVentana(v)}`);
  }
  for (const v of cfg.ventanas_despues_h) {
    const x = resumenVentana(serie, i, v, "despues");
    if (x) despues[nombreVentana(v)] = x; else faltan.push(`despues_${nombreVentana(v)}`);
  }
  const anomalia = {};
  if (clima) {
    for (const [k, c] of [["ola_m", "ola"], ["agua_c", "tempAgua"], ["presion_hpa", "presion"], ["viento_kmh", "viento"], ["aire_c", "aire"], ["fondo_m", "fondo"]]) {
      if (Number.isFinite(durante[k]) && Number.isFinite(clima[c]?.media)) anomalia[k] = r(durante[k] - clima[c].media);
    }
  } else faltan.push("climatologia");
  const temporal = diasDesdeTemporal(serie, i, clima);
  return { durante, antes, despues, anomalia, dias_desde_temporal: temporal, faltan };
}
