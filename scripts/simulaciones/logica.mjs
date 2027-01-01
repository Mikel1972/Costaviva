// scripts/simulaciones/logica.mjs
//
// Simulaciones por variable (2026-12-09, Mikel: «tenemos que hacer
// simulaciones. Aprende a hacerlas por variable»). Lógica PURA (sin red ni
// ficheros) del robot de simulaciones: qué se prevé de cada variable para
// los próximos días, con qué método y si ese método se ha ganado el
// derecho a salir en la app. Sin IA, sin API de pago y sin Open-Meteo.
//
// Un método por variable, elegido por lo que acierta en el pasado:
//   agua / anomalia / racha  previsión de temperatura del agua de Copernicus
//                            (IBI en España y Portugal, GLOBAL en NZ; columna
//                            sst de mar/spots.json, ya bajada) frente a la
//                            climatología del spot (avisos-agua.js); la racha
//                            de Hobday sigue desde los días ya observados.
//   clorofila                persistencia amortiguada del satélite: el último
//                            dato se acerca a lo normal del spot con un
//                            coeficiente por horizonte (AR(1) en log10)
//                            ajustado con los días anteriores. El modelo
//                            biogeoquímico de Copernicus (IBI_..._BGC_005_004)
//                            se probó y perdía contra la persistencia incluso
//                            con su análisis (EVALUACION.md).
//   frente                   distancia al frente térmico más cercano en el
//                            campo de temperatura previsto, con el cálculo de
//                            la capa 〰 Frentes (prevision-copernicus.py).
//   claridad                 regresión logística ordinal (escrita a mano)
//                            sobre la clase de la cámara (muy turbia / turbia
//                            / no turbia, la de clasificarTurbidez) con
//                            oleaje, lluvia, viento hacia tierra y nubes
//                            previstos (entrenar-claridad.mjs).
//   rio                      omitido: no hay histórico de caudales con que
//                            validar nada (ver OMITIDAS).
//
// Evaluación: cada fichero diario guarda lo previsto y lo observado. Con el
// archivo de días anteriores se compara, por variable y por días de
// antelación, el error del método con el de la persistencia (repetir lo
// último observado) y con el de lo normal. publicable = true solo con
// MIN_PARES pares, MIN_FECHAS días de emisión distintos y error menor que
// la persistencia y no mayor que lo normal. Si no, publicable = false y la
// app no lo enseña. Mikel (2026-12-09): los días lejanos NO se llaman «poco
// fiables»; todo lo simulado se llama «predicción».

import { estadoAgua, climatologiaDia, sumarDias } from "../../assets/js/avisos-agua.js";

export { sumarDias };

export const CONFIG_SIMULACIONES = Object.freeze({
  min_pares: 100,
  min_fechas: 10,
  // Ganar a la persistencia «de verdad»: la mejora media por día de emisión
  // dividida por su error típico (t de Student de una cola) ≥ 1,645 (95 %).
  // Una mejora de 0,001 con 1.300 pares es ruido, no habilidad.
  t_min: 1.645,
  horizonte: { agua: 9, anomalia: 9, racha: 9, clorofila: 7, frente: 9, claridad: 3 },
  min_horas_dia: 20, // como agua-diaria.mjs
  frente_max_km: 50, // más lejos: «sin frente cerca» (null) y cuenta como 50
  clorofila_min_dias: 7, // días de satélite para «lo normal» del spot
  clorofila_ventana: 30,
  niveles_clorofila: [0.2, 2.0], // las clases de la capa 〰 Frentes
  dias_archivo: 60, // días de ficheros anteriores que se leen para evaluar
});

export const VARIABLES = ["agua", "anomalia", "racha", "clorofila", "frente", "claridad"];

export const OMITIDAS = Object.freeze({
  rio: "Sin simulación del río crecido: no hay histórico de caudales con que validarla (los aforos solo llegan en vivo a /prevision, series/rios no se ha llegado a escribir y los ríos vascos no tienen caudal). Desde hoy el robot guarda cada día los caudales en simulaciones/rios/; con unos meses se podrá entrenar y validar.",
});

export const CLASES_CLARIDAD = ["muy turbia", "turbia", "no turbia"];

const r = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? null : +x.toFixed(d));
const dias = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const finito = (x) => x !== null && x !== undefined && Number.isFinite(Number(x));

// ---------------------------------------------------------------------------
// Series horarias
// ---------------------------------------------------------------------------

// Medias de cada día UTC de una serie horaria (inicio ISO o ms) con al menos
// minHoras horas con dato. Map "AAAA-MM-DD" -> media.
export function mediasDiarias(inicio, valores, minHoras = CONFIG_SIMULACIONES.min_horas_dia) {
  const t0 = typeof inicio === "number" ? inicio : Date.parse(inicio);
  const acc = new Map();
  if (!Number.isFinite(t0)) return acc;
  (valores || []).forEach((v, h) => {
    if (!finito(v)) return;
    const d = new Date(t0 + h * 3600e3).toISOString().slice(0, 10);
    const a = acc.get(d) || { s: 0, n: 0 };
    a.s += Number(v); a.n++;
    acc.set(d, a);
  });
  const out = new Map();
  for (const [d, a] of [...acc].sort(([x], [y]) => x.localeCompare(y))) if (a.n >= minHoras) out.set(d, a.s / a.n);
  return out;
}

// Valores de una serie horaria en [desdeMs, hastaMs). null si falta más de
// la mitad de las horas (no se adivina un día casi vacío).
export function ventana(inicioMs, valores, desdeMs, hastaMs) {
  const out = [];
  let total = 0;
  for (let t = desdeMs; t < hastaMs; t += 3600e3) {
    total++;
    const h = Math.round((t - inicioMs) / 3600e3);
    const v = valores?.[h];
    if (h >= 0 && finito(v)) out.push(Number(v));
  }
  return out.length * 2 >= total ? out : null;
}

// ---------------------------------------------------------------------------
// Agua, anomalía y racha (Hobday)
// ---------------------------------------------------------------------------

// Simulación del agua de un spot. `punto`: el de mar/spots.json ({ sst }),
// `inicio` de la instantánea, `emision` = día de emisión (AAAA-MM-DD; los
// días anteriores son análisis y los siguientes previsión), `diarios`: Map
// del agua observada de días anteriores (agua-diaria/), `clima`: la
// climatología del spot (o null). Devuelve { observado: {fecha: {agua,
// anomalia, racha}}, previsto: {fecha: {agua, anomalia, racha, dias_racha}} }.
export function simularAgua({ punto, inicio, emision, diarios = new Map(), clima = null, horizonte = CONFIG_SIMULACIONES.horizonte.agua }) {
  const medias = mediasDiarias(inicio, punto?.sst);
  const todo = new Map(diarios);
  for (const [d, v] of medias) todo.set(d, v); // la instantánea, más reciente, manda
  const observado = {}, previsto = {};
  const anom = (d, t) => {
    const c = clima ? climatologiaDia(clima, d) : null;
    return c ? t - c.media : null;
  };
  for (const [d, t] of todo) {
    if (d >= emision || dias(d, emision) > 10) continue;
    const e = clima ? estadoAgua(todo, d, clima) : null;
    observado[d] = { agua: r(t), anomalia: r(anom(d, t)), racha: e?.estado ?? null };
  }
  for (const [d, t] of medias) {
    const lead = dias(emision, d);
    if (lead < 0 || lead > horizonte) continue;
    const e = clima ? estadoAgua(todo, d, clima) : null;
    previsto[d] = { lead, agua: r(t), anomalia: r(anom(d, t)), racha: e?.estado ?? null, dias_racha: e ? e.dias_seguidos : null };
  }
  return { observado, previsto };
}

// ---------------------------------------------------------------------------
// Clorofila: persistencia amortiguada del satélite (AR(1) en log10)
// ---------------------------------------------------------------------------

export function nivelClorofila(v, niveles = CONFIG_SIMULACIONES.niveles_clorofila) {
  if (!(v > 0)) return null;
  return v < niveles[0] ? "baja" : v < niveles[1] ? "moderada" : "alta";
}

// Serie de satélite de un spot: Map fecha -> log10(chl), solo valores > 0.
export function serieLog(obs) {
  const m = new Map();
  for (const [d, v] of Object.entries(obs || {}).sort(([a], [b]) => a.localeCompare(b))) if (Number(v) > 0) m.set(d, Math.log10(Number(v)));
  return m;
}

// «Lo normal» del spot: media de log10 de los últimos `ventana` días hasta
// `hasta` (incluido), con al menos `minDias` días. null si no llega.
export function normalLog(serie, hasta, cfg = CONFIG_SIMULACIONES) {
  const desde = sumarDias(hasta, -(cfg.clorofila_ventana - 1));
  const v = [...serie].filter(([d]) => d >= desde && d <= hasta).map(([, x]) => x);
  return v.length >= cfg.clorofila_min_dias ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

// Coeficiente de amortiguamiento por horizonte h (días entre el último dato
// y el día previsto): phi_h = rho^h, un AR(1) en log10 con UN solo rho para
// todos los spots y horizontes, el que menos error cuadrático da (rejilla de
// 0,01) con los pares que terminan en `hasta` o antes. «Lo normal» c de cada
// par es el que se habría usado ese día (normalLog hasta el día de partida),
// igual que al prever. Un phi libre por horizonte salía ruidoso con 25 días
// de satélite (subía y bajaba con h); un solo rho es estable. Sin pares:
// rho = 1 (persistencia).
export function ajustarAmortiguamiento(series, hasta, hMax, cfg = CONFIG_SIMULACIONES) {
  const pares = []; // [h, a − c, b − c]
  for (const serie of series) {
    for (const [d, a] of serie) {
      if (d > hasta) continue;
      const c = normalLog(serie, d, cfg);
      if (c === null) continue;
      for (let h = 1; h <= hMax; h++) {
        const f = sumarDias(d, h);
        if (f > hasta) break;
        const b = serie.get(f);
        if (b !== undefined) pares.push([h, a - c, b - c]);
      }
    }
  }
  let rho = 1;
  if (pares.length) {
    let mejor = Infinity;
    for (let k = 0; k <= 100; k++) {
      const p = k / 100;
      let e = 0;
      for (const [h, x, y] of pares) e += (y - p ** h * x) ** 2;
      if (e < mejor - 1e-12) { mejor = e; rho = p; }
    }
  }
  return Array.from({ length: hMax + 1 }, (_, h) => rho ** h);
}

// Previsión de un spot para el día `fecha`: { valor (mg/m³), log, h } o null.
export function preverClorofila(serie, ultimo, fecha, phi, cfg = CONFIG_SIMULACIONES) {
  const x = serie.get(ultimo);
  const c = normalLog(serie, ultimo, cfg);
  if (x === undefined || c === null) return null;
  const h = dias(ultimo, fecha);
  if (h < 0) return null;
  const p = phi[Math.min(h, phi.length - 1)] ?? 0;
  const lg = c + p * (x - c);
  return { valor: 10 ** lg, log: lg, h, normal: 10 ** c };
}

// Backtest de origen rodante con el satélite ya visto: para cada día de
// emisión O (con historia suficiente), el último dato es O − retraso; se
// ajusta con lo anterior y se compara con lo que vio el satélite. Errores en
// log10. Devuelve { lead: [{ f, p, c, o, fecha }] } (previsto, persistencia,
// normal, observado).
export function backtestClorofila(seriesPorSpot, { retraso = 2, hMax = CONFIG_SIMULACIONES.horizonte.clorofila, cfg = CONFIG_SIMULACIONES } = {}) {
  const fechas = [...new Set([...seriesPorSpot.values()].flatMap((s) => [...s.keys()]))].sort();
  const pares = {};
  if (!fechas.length) return pares;
  for (const O of fechas) {
    const ult = sumarDias(O, -retraso);
    if (ult < sumarDias(fechas[0], cfg.clorofila_min_dias + 3)) continue;
    const phi = ajustarAmortiguamiento(seriesPorSpot.values(), ult, hMax + retraso, cfg);
    for (const serie of seriesPorSpot.values()) {
      if (!serie.has(ult)) continue;
      for (let lead = 0; lead <= hMax; lead++) {
        const T = sumarDias(O, lead);
        const o = serie.get(T);
        if (o === undefined) continue;
        const pr = preverClorofila(serie, ult, T, phi, cfg);
        if (!pr) continue;
        (pares[lead] ||= []).push({ f: pr.log, p: serie.get(ult), c: Math.log10(pr.normal), o, fecha: O });
      }
    }
  }
  return pares;
}

// ---------------------------------------------------------------------------
// Claridad del agua en las cámaras
// ---------------------------------------------------------------------------

// Igual que clasificarTurbidez (functions/prevision.js): posición de la
// lectura entre las del spot (≥ 0,66 no turbia, ≥ 0,33 turbia, si no muy
// turbia). Índice 0..2 de CLASES_CLARIDAD.
export function claseDePosicion(p) {
  if (!finito(p)) return null;
  return p >= 0.66 ? 2 : p >= 0.33 ? 1 : 0;
}

// Posición (0-1) de la lectura de `fecha` entre las del spot de los 90 días
// hasta `fecha` (incluida), como la app. null con menos de `minLecturas`.
export function posicionTurbidez(lecturas, fecha, { minLecturas = 14, dias90 = 90 } = {}) {
  const desde = sumarDias(fecha, -(dias90 - 1));
  const hoy = lecturas.get(fecha);
  if (!finito(hoy)) return null;
  const v = [...lecturas].filter(([d, x]) => d >= desde && d <= fecha && finito(x)).map(([, x]) => x);
  if (v.length < minLecturas) return null;
  return v.filter((x) => x <= hoy).length / v.length;
}

// Lecturas de turbidez_historico -> Map slug -> Map fecha -> saturación.
export function lecturasPorSpot(filas) {
  const m = new Map();
  for (const f of filas || []) {
    if (!f?.spot_slug || !/^\d{4}-\d{2}-\d{2}$/.test(String(f.fecha)) || !finito(f.saturacion_media)) continue;
    if (!m.has(f.spot_slug)) m.set(f.spot_slug, new Map());
    m.get(f.spot_slug).set(String(f.fecha), Number(f.saturacion_media));
  }
  for (const [k, v] of m) m.set(k, new Map([...v].sort(([a], [b]) => a.localeCompare(b))));
  return m;
}

// Última lectura con posición conocida en [fecha − maxAtras, fecha].
export function ultimaPosicion(lecturas, fecha, maxAtras = 3) {
  for (let k = 0; k <= maxAtras; k++) {
    const d = sumarDias(fecha, -k);
    const p = posicionTurbidez(lecturas, d);
    if (p !== null) return { fecha: d, posicion: p };
  }
  return null;
}

// Componente del viento que sopla hacia tierra (m/s): positivo si viene
// del mar. `mar` = rumbo hacia el que mira la costa (grados).
export function vientoHaciaTierra(ws, wd, mar) {
  if (!finito(ws) || !finito(wd) || !finito(mar)) return null;
  return ws * Math.cos(((wd - mar) * Math.PI) / 180);
}

export const CARACTERISTICAS_CLARIDAD = ["posicion_ultima", "ola_rel_36h", "ola_rel_72h", "periodo_36h", "lluvia_24h", "lluvia_72h", "viento_tierra_24h", "nubes_mediodia"];

// Forzantes del día `fecha` (ventanas que acaban a las 12 UTC). `h`: series
// horarias { inicio (ms), hs, tp } del oleaje y { inicio, pr, ws, wd, c }
// de la atmósfera; `olaMediana`: mediana de la ola del spot (la ola se mide
// relativa a lo que suele tener el spot); `mar`: rumbo de la costa.
// null si falta algo: sin forzantes no se prevé.
export function forzantesClaridad(ola, atm, fecha, { olaMediana, mar, posicionUltima }) {
  const fin = Date.parse(`${fecha}T12:00:00Z`);
  const H = 3600e3;
  const hs36 = ventana(ola.inicio, ola.hs, fin - 36 * H, fin);
  const hs72 = ventana(ola.inicio, ola.hs, fin - 72 * H, fin);
  const tp36 = ventana(ola.inicio, ola.tp, fin - 36 * H, fin);
  const pr24 = ventana(atm.inicio, atm.pr, fin - 24 * H, fin);
  const pr72 = ventana(atm.inicio, atm.pr, fin - 72 * H, fin);
  const ws = ventana(atm.inicio, atm.ws, fin - 24 * H, fin);
  const wd = ventana(atm.inicio, atm.wd, fin - 24 * H, fin);
  const c = ventana(atm.inicio, atm.c, fin - 3 * H, fin);
  if (![hs36, hs72, tp36, pr24, pr72, ws, wd, c].every((x) => x && x.length) || !(olaMediana > 0) || !finito(posicionUltima)) return null;
  const media = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  // La lluvia de ERA5 y MET es acumulada por hora: suma escalada a las
  // horas de la ventana (faltan pocas como mucho).
  const suma = (a, n) => (media(a) * n);
  let vt = 0, nv = 0;
  for (let i = 0; i < Math.min(ws.length, wd.length); i++) {
    const v = vientoHaciaTierra(ws[i], wd[i], mar);
    if (v !== null) { vt += v; nv++; }
  }
  return [
    posicionUltima,
    Math.max(...hs36) / olaMediana,
    Math.max(...hs72) / olaMediana,
    media(tp36),
    Math.log1p(suma(pr24, 24)),
    Math.log1p(suma(pr72, 72)),
    nv ? vt / nv : 0,
    media(c) / 100,
  ];
}

// --- Regresión logística ordinal (odds proporcionales), escrita a mano ---
// P(y ≤ k) = σ(θ_k − w·x), k = 0, 1; tres clases. Ajuste por descenso de
// gradiente con penalización L2 suave sobre w (no sobre los cortes).
const sig = (z) => 1 / (1 + Math.exp(-z));

export function probOrdinal(modelo, x) {
  const z = x.reduce((s, v, i) => s + modelo.w[i] * ((v - modelo.media[i]) / modelo.escala[i]), 0);
  const c0 = sig(modelo.cortes[0] - z), c1 = sig(modelo.cortes[1] - z);
  const p = [c0, Math.max(0, c1 - c0), 1 - c1];
  const s = p[0] + p[1] + p[2];
  return p.map((v) => v / s);
}

export function ajustarOrdinal(X, y, { l2 = 0.01, iter = 1500, paso = 0.5 } = {}) {
  const n = X.length, k = X[0]?.length || 0;
  const media = Array(k).fill(0), escala = Array(k).fill(1);
  for (let j = 0; j < k; j++) {
    const col = X.map((x) => x[j]);
    media[j] = col.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(col.reduce((a, b) => a + (b - media[j]) ** 2, 0) / n);
    escala[j] = sd > 1e-9 ? sd : 1;
  }
  const Z = X.map((x) => x.map((v, j) => (v - media[j]) / escala[j]));
  const w = Array(k).fill(0);
  // Cortes iniciales: los de las proporciones de cada clase.
  const prop0 = Math.min(0.98, Math.max(0.02, y.filter((v) => v === 0).length / n));
  const prop1 = Math.min(0.99, Math.max(prop0 + 0.01, y.filter((v) => v <= 1).length / n));
  let t0 = Math.log(prop0 / (1 - prop0)), d = Math.log(prop1 / (1 - prop1)) - t0;
  let dlog = Math.log(Math.max(d, 1e-3));
  for (let it = 0; it < iter; it++) {
    const gw = Array(k).fill(0);
    let gt0 = 0, gd = 0;
    const t1 = t0 + Math.exp(dlog);
    for (let i = 0; i < n; i++) {
      const z = Z[i].reduce((s, v, j) => s + w[j] * v, 0);
      const a = sig(t0 - z), b = sig(t1 - z);
      let dz, d0, d1;
      // d log P / d(θ) y d/dz para cada clase
      if (y[i] === 0) { const q = a * (1 - a) / Math.max(a, 1e-12); d0 = q; d1 = 0; dz = -q; }
      else if (y[i] === 1) {
        const p = Math.max(b - a, 1e-12);
        const qa = a * (1 - a), qb = b * (1 - b);
        d0 = -qa / p; d1 = qb / p; dz = (qa - qb) / p;
      } else { const q = b * (1 - b) / Math.max(1 - b, 1e-12); d0 = 0; d1 = -q; dz = q; }
      for (let j = 0; j < k; j++) gw[j] += dz * Z[i][j];
      gt0 += d0 + d1;
      gd += d1 * Math.exp(dlog);
    }
    for (let j = 0; j < k; j++) w[j] += paso * (gw[j] / n - l2 * w[j]);
    t0 += paso * gt0 / n;
    dlog += paso * gd / n;
  }
  return { w: w.map((v) => r(v, 5)), cortes: [r(t0, 5), r(t0 + Math.exp(dlog), 5)], media: media.map((v) => r(v, 5)), escala: escala.map((v) => r(v, 5)) };
}

// Clase que se da como previsión: la mediana de la distribución (la que
// minimiza el error esperado en clases, que es como se evalúa).
export function claseEsperada(p) {
  if (p[0] >= 0.5) return 0;
  if (p[0] + p[1] >= 0.5) return 1;
  return 2;
}

// Ranked probability score de tres clases (0 = perfecto).
export function rps(p, y) {
  let s = 0, cp = 0;
  for (let i = 0; i < 2; i++) { cp += p[i]; s += (cp - (y <= i ? 1 : 0)) ** 2; }
  return s / 2;
}

// ---------------------------------------------------------------------------
// Evaluación y publicación
// ---------------------------------------------------------------------------

// Resumen de pares { f, p, c, o, fecha } (previsto, persistencia, normal,
// observado) de un lead con una función de error. q10/q90: cuantiles del
// error con signo (o − f), para la banda.
export function resumirPares(pares, error = (a, b) => Math.abs(a - b), { conSigno = true, cfg = CONFIG_SIMULACIONES } = {}) {
  const ok = (pares || []).filter((x) => x.f !== null && x.f !== undefined && x.o !== null && x.o !== undefined);
  const n = ok.length;
  if (!n) return { n: 0, fechas: 0, publicable: false };
  const med = (k) => {
    const v = ok.filter((x) => x[k] !== null && x[k] !== undefined);
    return v.length ? v.reduce((s, x) => s + error(x[k], x.o), 0) / v.length : null;
  };
  const e = med("f"), ep = med("p"), ec = med("c");
  // Mejora sobre la persistencia por día de emisión (los pares de un mismo
  // día no son independientes: se resumen en uno por día).
  const porFecha = new Map();
  for (const x of ok) {
    if (x.p === null || x.p === undefined) continue;
    const a = porFecha.get(x.fecha) || { s: 0, n: 0 };
    a.s += error(x.p, x.o) - error(x.f, x.o); a.n++;
    porFecha.set(x.fecha, a);
  }
  const mejoras = [...porFecha.values()].map((a) => a.s / a.n);
  let t = null;
  if (mejoras.length >= 2) {
    const m = mejoras.reduce((a, b) => a + b, 0) / mejoras.length;
    const sd = Math.sqrt(mejoras.reduce((a, b) => a + (b - m) ** 2, 0) / (mejoras.length - 1));
    t = sd > 0 ? m / (sd / Math.sqrt(mejoras.length)) : m > 0 ? Infinity : 0;
  }
  const fechas = new Set(ok.map((x) => x.fecha)).size;
  const out = { n, fechas, error: r(e, 4), error_persistencia: r(ep, 4), error_normal: r(ec, 4) };
  out.habilidad = ep > 0 ? r(1 - e / ep, 3) : null;
  out.t_persistencia = t === null ? null : Number.isFinite(t) ? r(t, 2) : 99;
  out.publicable = n >= cfg.min_pares && fechas >= cfg.min_fechas && ep !== null && e < ep && t !== null && t >= cfg.t_min && (ec === null || e <= ec);
  if (conSigno) {
    const s = ok.map((x) => x.o - x.f).sort((a, b) => a - b);
    const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))];
    out.q10 = r(q(0.1), 3); out.q90 = r(q(0.9), 3);
  }
  return out;
}

const ERRORES = {
  agua: { error: (a, b) => Math.abs(a - b) },
  anomalia: { error: (a, b) => Math.abs(a - b) },
  racha: { error: (a, b) => (a === b ? 0 : 1), sinSigno: true },
  clorofila: { error: (a, b) => Math.abs(a - b) }, // en log10
  frente: { error: (a, b) => Math.abs(a - b) },
  claridad: { error: (a, b) => Math.abs(a - b), sinSigno: true }, // clase 0..2
};

// Valor comparable de una variable (clorofila en log10, frente con tope,
// claridad como índice de clase).
export function comparable(variable, v, cfg = CONFIG_SIMULACIONES) {
  if (v === null || v === undefined) return variable === "frente" ? cfg.frente_max_km : null;
  if (variable === "clorofila") return Number(v) > 0 ? Math.log10(Number(v)) : null;
  if (variable === "frente") return Math.min(Number(v), cfg.frente_max_km);
  if (variable === "claridad") { const k = CLASES_CLARIDAD.indexOf(v); return k >= 0 ? k : null; }
  if (variable === "racha") return v;
  return finito(v) ? Number(v) : null;
}

// Observado de todos los ficheros del archivo: Map slug -> Map fecha ->
// { variable: valor }. El fichero más nuevo manda (análisis más maduro).
export function observadoDelArchivo(archivo) {
  const m = new Map();
  for (const f of [...archivo].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))) {
    for (const [slug, s] of Object.entries(f.spots || {})) {
      if (!m.has(slug)) m.set(slug, new Map());
      const ms = m.get(slug);
      for (const [d, o] of Object.entries(s.observado || {})) ms.set(d, { ...(ms.get(d) || {}), ...o });
    }
  }
  return m;
}

// Último observado de una variable en un fichero (persistencia al emitir).
function ultimoObservado(s, variable, emision) {
  const fechas = Object.keys(s.observado || {}).filter((d) => d <= emision).sort().reverse();
  for (const d of fechas) {
    const v = s.observado[d]?.[variable];
    if (v !== null && v !== undefined) return v;
  }
  return null;
}

// Lo normal para comparar: agua → media climatológica (agua − anomalía del
// mismo día), anomalía → 0, racha → «normal», clorofila → normal del spot
// (clorofila_normal), frente → media de lo observado antes, claridad →
// «turbia».
function normalDe(variable, dia, s, obsSpot, emision, cfg) {
  if (variable === "anomalia") return 0;
  if (variable === "racha") return "normal";
  if (variable === "claridad") return 1;
  if (variable === "agua") return finito(dia?.agua?.valor) && finito(dia?.anomalia?.valor) ? dia.agua.valor - dia.anomalia.valor : null;
  if (variable === "clorofila") return Number(s?.clorofila_normal) > 0 ? Math.log10(Number(s.clorofila_normal)) : null;
  if (variable === "frente" && obsSpot) {
    const v = [...obsSpot].filter(([d, o]) => d < emision && o && "frente" in o).map(([, o]) => comparable("frente", o.frente, cfg));
    return v.length >= 5 ? v.reduce((a, b) => a + b, 0) / v.length : null;
  }
  return null;
}

// Pares de evaluación prospectiva (lo que el robot previó de verdad) de una
// variable: { lead: [{ f, p, c, o, fecha }] }.
export function paresProspectivos(archivo, variable, cfg = CONFIG_SIMULACIONES) {
  const obs = observadoDelArchivo(archivo);
  const pares = {};
  for (const f of archivo) {
    for (const [slug, s] of Object.entries(f.spots || {})) {
      const os = obs.get(slug);
      if (!os) continue;
      const pers = comparable(variable, ultimoObservado(s, variable, f.fecha), cfg);
      for (const [d, dia] of Object.entries(s.dias || {})) {
        const x = dia?.[variable];
        if (!x) continue;
        const o = os.get(d);
        if (!o || !(variable in o)) continue;
        const ov = comparable(variable, o[variable], cfg);
        const fv = comparable(variable, x.valor, cfg);
        if (ov === null || fv === null) continue;
        const lead = dias(f.fecha, d);
        (pares[lead] ||= []).push({ f: fv, p: pers, c: normalDe(variable, dia, s, os, f.fecha, cfg), o: ov, fecha: f.fecha });
      }
    }
  }
  return pares;
}

export function evaluarVariable(variable, archivo, retrospectiva = null, cfg = CONFIG_SIMULACIONES) {
  const e = ERRORES[variable];
  const pares = paresProspectivos(archivo, variable, cfg);
  const por_lead = {};
  const leads = new Set([...Object.keys(pares), ...Object.keys(retrospectiva?.por_lead || {})].map(Number));
  for (const lead of [...leads].sort((a, b) => a - b)) {
    const pro = resumirPares(pares[lead], e.error, { conSigno: !e.sinSigno, cfg });
    const suficiente = pro.n >= cfg.min_pares && pro.fechas >= cfg.min_fechas;
    const retro = retrospectiva?.por_lead?.[lead];
    if (suficiente || !retro) {
      por_lead[lead] = { ...pro, tipo: pro.n ? "prospectiva" : "sin_datos" };
    } else {
      por_lead[lead] = { ...retro, tipo: "retrospectiva", prospectiva_n: pro.n };
    }
  }
  const tipos = new Set(Object.values(por_lead).map((x) => x.tipo));
  const tipo = tipos.has("prospectiva") ? "prospectiva" : tipos.has("retrospectiva") ? "retrospectiva" : "sin_datos";
  return { tipo, por_lead };
}

// Marca publicable y banda en los días de un fichero según la evaluación.
export function aplicarEvaluacion(salida, evaluacion) {
  for (const s of Object.values(salida.spots || {})) {
    for (const [d, dia] of Object.entries(s.dias || {})) {
      const lead = dias(salida.fecha, d);
      for (const v of VARIABLES) {
        const x = dia[v];
        if (!x) continue;
        const ev = evaluacion?.[v]?.por_lead?.[lead];
        // Banda solo con una evaluación suficiente (con 1 día sale de ancho 0).
        const conBanda = ev && ev.n >= CONFIG_SIMULACIONES.min_pares && ev.fechas >= CONFIG_SIMULACIONES.min_fechas;
        // En el frente, null = «sin frente a menos de frente_max_km»: también es una previsión.
        x.publicable = Boolean(ev?.publicable) && (v === "frente" || (x.valor !== null && x.valor !== undefined));
        if (!conBanda) continue;
        if (["agua", "anomalia", "frente"].includes(v) && finito(x.valor) && finito(ev?.q10) && finito(ev?.q90)) {
          let lo = x.valor + ev.q10, hi = x.valor + ev.q90;
          if (v === "frente") { lo = Math.max(0, lo); hi = Math.min(CONFIG_SIMULACIONES.frente_max_km, hi); }
          x.banda = [r(lo, 1), r(hi, 1)];
        } else if (v === "clorofila" && finito(x.valor) && finito(ev?.q10) && finito(ev?.q90)) {
          const lg = Math.log10(x.valor);
          x.banda = [r(10 ** (lg + ev.q10), 2), r(10 ** (lg + ev.q90), 2)];
        }
      }
    }
  }
  salida.evaluacion = evaluacion;
  return salida;
}

// Tabla de la evaluación para EVALUACION.md.
export function tablaEvaluacion(region, evaluacion, nombres = {}) {
  const lineas = [];
  for (const v of VARIABLES) {
    const ev = evaluacion?.[v];
    if (!ev) continue;
    lineas.push(`### ${nombres[v] || v} (${region.toUpperCase()}) — ${ev.tipo}`, "");
    const leads = Object.keys(ev.por_lead || {}).map(Number).sort((a, b) => a - b);
    if (!leads.length) { lineas.push("Sin pares todavía.", ""); continue; }
    lineas.push("| días | pares | días de emisión | error | persistencia | lo normal | habilidad | t | ¿se publica? | evaluación |", "|---|---|---|---|---|---|---|---|---|---|");
    for (const l of leads) {
      const x = ev.por_lead[l];
      lineas.push(`| ${l} | ${x.n ?? 0} | ${x.fechas ?? 0} | ${x.error ?? "—"} | ${x.error_persistencia ?? "—"} | ${x.error_normal ?? "—"} | ${x.habilidad ?? "—"} | ${x.t_persistencia ?? "—"} | ${x.publicable ? "sí" : "no"} | ${x.tipo} |`);
    }
    lineas.push("");
  }
  return lineas.join("\n");
}

// ---------------------------------------------------------------------------
// Atmósfera por días y rumbo de la costa (claridad)
// ---------------------------------------------------------------------------

// Une días de 24 horas ({ fecha: { pr, ws, wd, c } }) en una serie horaria
// continua desde `desde` (00 UTC) hasta `hasta` (incluido). Los días que
// faltan quedan null.
export function unirDias(porDia, desde, hasta, vars = ["pr", "ws", "wd", "c"]) {
  const n = (dias(desde, hasta) + 1) * 24;
  const out = { inicio: Date.parse(`${desde}T00:00:00Z`) };
  for (const v of vars) out[v] = Array(Math.max(0, n)).fill(null);
  for (let k = 0; k * 24 < n; k++) {
    const d = porDia.get(sumarDias(desde, k));
    if (!d) continue;
    for (const v of vars) for (let h = 0; h < 24; h++) { const x = d[v]?.[h]; out[v][k * 24 + h] = finito(x) ? Number(x) : null; }
  }
  return out;
}

// Punto de una caja de ERA5 (pasado/<fecha>/<caja>.json) más cercano.
export function puntoCercano(puntos, lat, lon) {
  let mejor = null, dmin = Infinity;
  for (const p of puntos || []) {
    const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < dmin) { dmin = d; mejor = p; }
  }
  return mejor;
}

function dentroAnillo(lon, lat, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

// ¿Tierra? (GeoJSON de assets/datos/tierra/: Polygon/MultiPolygon con huecos)
export function esTierra(geo, lat, lon) {
  for (const f of geo?.features || []) {
    const g = f.geometry;
    const polis = g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : [];
    for (const poli of polis) {
      if (!poli.length) continue;
      const [x0, y0, x1, y1] = poli[0].reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
      if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
      if (dentroAnillo(lon, lat, poli[0]) && !poli.slice(1).some((h) => dentroAnillo(lon, lat, h))) return true;
    }
  }
  return false;
}

// Rumbo (grados) hacia el que mira la costa del spot: suma de los rumbos
// cada 10° pesados por la parte de mar a 2, 4, 6, 8 y 10 km. null si todo
// es mar o todo tierra alrededor.
export function rumboMar(geo, lat, lon) {
  let x = 0, y = 0, mar = 0, total = 0;
  for (let b = 0; b < 360; b += 10) {
    let n = 0;
    for (const km of [2, 4, 6, 8, 10]) {
      const la = lat + (km / 111.2) * Math.cos((b * Math.PI) / 180);
      const lo = lon + (km / (111.2 * Math.cos((lat * Math.PI) / 180))) * Math.sin((b * Math.PI) / 180);
      if (!esTierra(geo, la, lo)) n++;
    }
    total += 5; mar += n;
    x += (n / 5) * Math.sin((b * Math.PI) / 180);
    y += (n / 5) * Math.cos((b * Math.PI) / 180);
  }
  if (mar === 0 || mar === total || Math.hypot(x, y) < 1e-6) return null;
  return Math.round(((Math.atan2(x, y) * 180) / Math.PI + 360) % 360);
}

export function mediana(v) {
  const s = v.filter(finito).map(Number).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
