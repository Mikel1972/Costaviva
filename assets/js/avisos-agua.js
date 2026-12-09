// assets/js/avisos-agua.js
//
// Avisos del agua de cada spot (2026-12-08, Mikel; idea sacada de un servicio
// irlandés de acuicultura que detecta olas de calor marinas y avisa del agua
// menos salada tras las crecidas de los ríos). Sin IA, sin API de pago, sin
// llamadas nuevas a Open-Meteo: solo datos que la app ya tiene.
//
// 1. «Ola de calor marina» / «Agua más fría de lo normal». Idea de Hobday et
//    al. (2016, Progress in Oceanography 141: 227-238) en versión sencilla y
//    honesta: la temperatura media del agua de un día frente a la de las
//    mismas fechas (± VENTANA días) de los OTROS años guardados en la serie
//    del spot (series/<spot>/<AAAA-MM>.json, modelo de Open-Meteo, desde
//    2022-01; scripts/series/). Hay aviso solo si el agua lleva al menos
//    MIN_DIAS días seguidos por encima del percentil 90 de esas fechas (o
//    por debajo del 10, la «racha fría» de Schlegel et al. 2017). Tamaño =
//    temperatura del día − media de esas fechas (la «intensidad» de Hobday).
//    Con menos de MIN_ANIOS años con datos en la ventana no se calcula el
//    percentil: no se dice nada (null), nunca se adivina. Diferencias con la
//    definición oficial, dichas en el texto: 4-5 años en vez de 30, sin
//    suavizar el umbral y sin juntar rachas separadas por 1-2 días.
// 2. «Agua dulce de los ríos»: el río del spot (assets/datos/rios.json,
//    spotCosta) con caudal real por encima de su umbral alto (el oficial de
//    la confederación o la ACA; en Nueva Zelanda, el de kiwis-waikato.js
//    sobre la mediana de 30 días). Sin caudal real o sin umbral: nada.
//
// FUENTE (2026-12-08, CLAUDE.md «Sin Open-Meteo»): Costaviva es comercial y
// no tiene el plan comercial de Open-Meteo, así que el aviso de temperatura
// NO usa meses de la serie que vengan de Open-Meteo. Cada mes guarda de dónde
// salió el mar (`fuentes.mar`, scripts/series/series.mjs volcarRespuesta; hoy
// "marine" = Open-Meteo). Solo cuentan los meses cuya fuente del agua es de
// uso comercial permitido (Copernicus Marine / ERA5 de Copernicus, el paso 2
// de las series); un mes sin fuente se trata como Open-Meteo. Con las series
// de hoy no sale ningún aviso de temperatura (ni en la app ni en la matriz):
// se enciende solo cuando las series vengan de Copernicus/ERA5.
//
// Módulo ES puro salvo cargarMesesSerie (red, con fetch inyectable). Lo usan
// index.html (panel del spot) y scripts/aprendizaje/matriz.mjs (variables
// ola_calor_marina, anomalia_temp_agua, rio_crecido). Test:
// test/avisos-agua.test.js.

export const CONFIG_AVISOS_AGUA = {
  ventana_dias: 5, // ± días alrededor de la fecha (ventana de 11, Hobday)
  min_anios: 3, // años distintos con datos en la ventana
  min_dias_por_anio: 8, // de los 11 días de la ventana, para contar ese año
  percentil_alto: 0.9,
  percentil_bajo: 0.1,
  min_dias_seguidos: 5, // Hobday: 5 días seguidos
  max_dias_atras: 30, // la racha se cuenta hasta 30 días («30 o más»)
  min_horas_dia: 20, // un día con menos horas de agua no tiene media
  dias_recientes: 3, // el panel usa el último día completo de los 3 últimos
  solo_fuente_comercial: true, // nunca meses de Open-Meteo (ver FUENTE arriba)
};

// ¿La fuente del agua de este mes se puede enseñar en una app comercial?
// Copernicus Marine (CMEMS, IBI/GLOBAL) o ERA5 de Copernicus bajado por
// nosotros; nunca nada servido por Open-Meteo (tampoco su «archive» ERA5).
export function fuenteAguaComercial(m) {
  const f = String(m?.fuentes?.agua ?? m?.fuentes?.mar ?? "");
  if (!f || /open-?meteo|^marine$|^archive$|historical-forecast|^forecast$/i.test(f)) return false;
  return /copernicus|cmems|era5/i.test(f);
}

export const URL_SERIES = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas/series/";
export const PRIMER_ANIO = 2022; // scripts/series/series.mjs PRIMER_MES

const r1 = (x) => +Number(x).toFixed(1);
const pad = (n) => String(n).padStart(2, "0");

export function sumarDias(iso, d) {
  return new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
}
// La misma fecha (mes y día) en otro año; el 29 de febrero pasa al 1 de marzo.
export function mismaFechaEn(fecha, anio) {
  const [, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(anio, m - 1, d, 12)).toISOString().slice(0, 10);
}

// Percentil con interpolación lineal (tipo 7 de R, el de numpy por defecto).
export function percentil(valores, p) {
  const v = valores.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const h = (v.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return v[lo] + (v[hi] - v[lo]) * (h - lo);
}

// Media diaria del agua a partir de meses de la serie (el objeto que guarda
// scripts/series/series.mjs: { mes, n_horas, vars: { agua: [...] } }).
// Devuelve Map "AAAA-MM-DD" -> °C (solo días con min_horas_dia horas).
export function diariosAgua(meses, cfg = CONFIG_AVISOS_AGUA) {
  const out = new Map();
  for (const m of meses || []) {
    if (cfg.solo_fuente_comercial !== false && !fuenteAguaComercial(m)) continue;
    const agua = m?.vars?.agua;
    if (!m?.mes || !Array.isArray(agua)) continue;
    const dias = Math.floor((m.n_horas || agua.length) / 24);
    for (let d = 0; d < dias; d++) {
      let s = 0, n = 0;
      for (let h = 0; h < 24; h++) {
        const v = agua[d * 24 + h];
        if (v !== null && v !== undefined && Number.isFinite(Number(v))) { s += Number(v); n++; }
      }
      if (n >= cfg.min_horas_dia) out.set(`${m.mes}-${pad(d + 1)}`, s / n);
    }
  }
  return out;
}

// Climatología de una fecha: valores de los demás años en fecha ± ventana.
// null si no hay min_anios años con min_dias_por_anio días cada uno.
export function climatologiaDia(diarios, fecha, cfg = CONFIG_AVISOS_AGUA) {
  const anio = Number(fecha.slice(0, 4));
  const anios = new Set();
  for (const k of diarios.keys()) anios.add(Number(k.slice(0, 4)));
  const valores = [], usados = [];
  for (const a of [...anios].sort()) {
    if (a === anio) continue;
    const centro = mismaFechaEn(fecha, a);
    const delAnio = [];
    for (let k = -cfg.ventana_dias; k <= cfg.ventana_dias; k++) {
      const v = diarios.get(sumarDias(centro, k));
      if (Number.isFinite(v)) delAnio.push(v);
    }
    if (delAnio.length >= cfg.min_dias_por_anio) { valores.push(...delAnio); usados.push(a); }
  }
  if (usados.length < cfg.min_anios) return null;
  return {
    media: valores.reduce((s, v) => s + v, 0) / valores.length,
    alto: percentil(valores, cfg.percentil_alto),
    bajo: percentil(valores, cfg.percentil_bajo),
    anios: usados, n: valores.length,
  };
}

// Estado del agua en una fecha. null = no se puede decir (sin dato ese día o
// sin historia suficiente). Si no, { estado: "calor" | "frio" | "normal",
// temp_c, media_c, anomalia_c, umbral_c (p90 si hace calor, p10 si frío, el
// p90 si normal), dias_seguidos (días seguidos al mismo lado del umbral,
// hasta max_dias_atras), anios, fecha }. «calor»/«frio» solo con
// min_dias_seguidos o más; una racha más corta queda en «normal».
export function estadoAgua(diarios, fecha, cfg = CONFIG_AVISOS_AGUA) {
  const temp = diarios.get(fecha);
  if (!Number.isFinite(temp)) return null;
  const clima = climatologiaDia(diarios, fecha, cfg);
  if (!clima) return null;
  const lado = temp > clima.alto ? "calor" : temp < clima.bajo ? "frio" : null;
  let dias = 0;
  if (lado) {
    for (let k = 0; k < cfg.max_dias_atras; k++) {
      const f = sumarDias(fecha, -k);
      const t = diarios.get(f);
      const c = k === 0 ? clima : climatologiaDia(diarios, f, cfg);
      if (!Number.isFinite(t) || !c) break;
      if (lado === "calor" ? t > c.alto : t < c.bajo) dias++;
      else break;
    }
  }
  const estado = lado && dias >= cfg.min_dias_seguidos ? lado : "normal";
  return {
    fecha, estado, temp_c: r1(temp), media_c: r1(clima.media), anomalia_c: r1(temp - clima.media),
    umbral_c: r1(lado === "frio" ? clima.bajo : clima.alto), dias_seguidos: dias,
    racha_tope: dias >= cfg.max_dias_atras, anios: clima.anios,
  };
}

// Último día con media completa entre hoy − dias_recientes y hoy.
export function ultimoDiaCompleto(diarios, hoy, cfg = CONFIG_AVISOS_AGUA) {
  for (let k = 0; k <= cfg.dias_recientes; k++) {
    const f = sumarDias(hoy, -k);
    if (Number.isFinite(diarios.get(f))) return f;
  }
  return null;
}

// Meses ("AAAA-MM") que hacen falta para estadoAgua(fecha): los del año de la
// fecha que cubren la racha (max_dias_atras) y, de cada uno de los demás
// años de `anios`, los que cubren la racha más la ventana.
export function mesesParaAviso(fecha, anios, cfg = CONFIG_AVISOS_AGUA) {
  const out = new Set();
  const tramo = (desde, hasta) => { for (let f = desde; f <= hasta; f = sumarDias(f, 1)) out.add(f.slice(0, 7)); };
  const anio = Number(fecha.slice(0, 4));
  tramo(sumarDias(fecha, -cfg.max_dias_atras), fecha);
  for (const a of anios) {
    if (a === anio) continue;
    const c = mismaFechaEn(fecha, a);
    tramo(sumarDias(c, -(cfg.max_dias_atras + cfg.ventana_dias)), sumarDias(c, cfg.ventana_dias));
  }
  return [...out].sort();
}

// Años con serie posibles hasta el de la fecha (2022 en adelante).
export function aniosSerie(fecha) {
  const out = [];
  for (let a = PRIMER_ANIO; a <= Number(fecha.slice(0, 4)); a++) out.push(a);
  return out;
}

// ---------------------------------------------------------------------------
// Río crecido
// ---------------------------------------------------------------------------
// Un punto de río con caudal real y umbral alto (index.html: { caudal,
// umbralAlto }; series/rios/: { caudal, umbral_alto }). null si falta alguno:
// sin dato no se avisa. veces: caudal / umbral alto.
export function rioCrecido(punto) {
  const c = punto?.caudal ?? punto?.caudal_m3s, u = punto?.umbralAlto ?? punto?.umbral_alto;
  if (c === null || c === undefined || u === null || u === undefined) return null;
  const caudal = Number(c), umbral = Number(u);
  if (!Number.isFinite(caudal) || caudal < 0 || !(umbral > 0)) return null;
  return { crecido: caudal >= umbral, caudal_m3s: +caudal.toFixed(1), umbral_alto_m3s: +umbral.toFixed(1), veces: +(caudal / umbral).toFixed(2) };
}

// Río de un spot en la lista RIOS de index.html (con el caudal del día ya
// aplicado): { rio, ...rioCrecido } o null.
export function rioDelSpot(rios, slug) {
  for (const r of rios || []) {
    if (r?.spotCosta !== slug) continue;
    for (const p of r.puntos || []) {
      const c = rioCrecido(p);
      if (c) return { rio: r.rio, ...c };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Red (navegador): meses de la serie de un spot. Un mes que falta (400/404 de
// Storage) o que no se puede leer se salta. El gzip se abre con
// DecompressionStream (nativo, como assets/js/linea-tiempo.js).
// ---------------------------------------------------------------------------
async function decodificar(envoltorio) {
  const b64 = envoltorio?.datos;
  if (!b64) return null;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(flujo).text());
}

export async function cargarMesesSerie(slug, meses, { pedir = fetch, base = URL_SERIES } = {}) {
  const lista = await Promise.all(meses.map(async (mes) => {
    try {
      const r = await pedir(`${base}${encodeURIComponent(slug)}/${mes}.json`);
      if (!r.ok) return null;
      return await decodificar(await r.json());
    } catch { return null; }
  }));
  return lista.filter(Boolean);
}

// Todo junto para el panel: estado del agua del último día completo (o null).
export async function avisoAguaDeSpot(slug, hoy, opciones = {}) {
  const cfg = { ...CONFIG_AVISOS_AGUA, ...(opciones.cfg || {}) };
  // Primero el mes de hoy: si no viene de una fuente comercial (hoy, todas
  // las series son de Open-Meteo), no se pide nada más.
  const actual = await cargarMesesSerie(slug, [hoy.slice(0, 7)], opciones);
  if (cfg.solo_fuente_comercial !== false && !actual.some(fuenteAguaComercial)) return null;
  const meses = [...actual, ...await cargarMesesSerie(slug, mesesParaAviso(hoy, aniosSerie(hoy), cfg).filter((m) => m !== hoy.slice(0, 7)), opciones)];
  const diarios = diariosAgua(meses, cfg);
  const fecha = ultimoDiaCompleto(diarios, hoy, cfg);
  return fecha ? estadoAgua(diarios, fecha, cfg) : null;
}
