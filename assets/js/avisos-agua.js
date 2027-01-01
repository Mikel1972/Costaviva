// assets/js/avisos-agua.js
//
// Avisos del agua de cada spot (2026-12-08, Mikel; idea sacada de un servicio
// irlandés de acuicultura que detecta olas de calor marinas y avisa del agua
// menos salada tras las crecidas de los ríos). Sin IA, sin API de pago y sin
// Open-Meteo.
//
// 1. «Ola de calor marina» / «Agua más fría de lo normal» (Hobday et al.
//    2016, Progress in Oceanography 141: 227-238; la racha fría, Schlegel et
//    al. 2017). Encendido el 2026-12-09 («¿no puedes encenderlo?») SOLO con
//    datos de Copernicus Marine (uso comercial permitido citando «Generated
//    using E.U. Copernicus Marine Service Information» y el DOI):
//    - Lo normal: climatologia-agua/<spot>.json (scripts/fuentes/
//      climatologia-agua.py, a mano y una vez al año): media, percentil 10 y
//      90 de cada día del año en la celda del spot, con los 10 años
//      2016-2025 del reanálisis (España y Portugal: IBI_MULTIYEAR_PHY_005_002,
//      DOI 10.48670/moi-00029; NZ: GLOBAL_MULTIYEAR_PHY_001_030, DOI
//      10.48670/moi-00021), ventana de 11 días y suavizado de 31 (Hobday).
//    - El agua de cada día: agua-diaria/<region>/<AAAA-MM>.json
//      (scripts/fuentes/agua-diaria.mjs, cada noche tras descargar-ibi.py):
//      media del día UTC del análisis de Copernicus (IBI o GLOBAL, la misma
//      celda que el panel).
//    Hay aviso solo si el agua lleva al menos MIN_DIAS días seguidos por
//    encima del p90 de esas fechas (o por debajo del p10). Tamaño = agua del
//    día − media de esas fechas (la «intensidad» de Hobday). Sin
//    climatología, sin dato del día o de una fuente que no sea Copernicus:
//    nada (null), nunca se adivina. Diferencia con la definición oficial,
//    dicha en el texto: 10 años de referencia en vez de 30 y sin juntar
//    rachas separadas por 1-2 días. La racha se cuenta hacia atrás hasta 30
//    días o hasta el primer día sin dato (entonces «N o más»).
// 2. «Agua dulce de los ríos»: el río del spot (assets/datos/rios.json,
//    spotCosta) con caudal real por encima de su umbral alto (el oficial de
//    la confederación o la ACA; en Nueva Zelanda, el de kiwis-waikato.js
//    sobre la mediana de 30 días). Sin caudal real o sin umbral: nada.
//
// FUENTE (CLAUDE.md «Sin Open-Meteo»): Costaviva es comercial y no tiene el
// plan comercial de Open-Meteo. Las series por spot (series/<spot>/, que
// vienen de Open-Meteo) NO se usan aquí para nada. fuenteAguaComercial()
// vuelve a mirar la fuente de cada fichero (climatología y meses diarios):
// solo pasa Copernicus Marine / CMEMS / ERA5 de Copernicus.
//
// Módulo ES puro salvo cargarJson/avisoAguaDeSpot (red, con fetch
// inyectable). Lo usan index.html (panel del spot) y
// scripts/aprendizaje/matriz.mjs (variables ola_calor_marina,
// anomalia_temp_agua, dias_extremo_agua, rio_crecido). Tests:
// test/avisos-agua.test.js, test/agua-diaria.test.js,
// test/climatologia_agua_test.py.

import { URL_FG } from "./fuentes-url.js";
import "./caudal-nivel.js";
import "../datos/caudal-normal.js";
export const CONFIG_AVISOS_AGUA = {
  percentil_alto: 0.9,
  percentil_bajo: 0.1,
  min_dias_seguidos: 5, // Hobday: 5 días seguidos
  max_dias_atras: 30, // la racha se cuenta hasta 30 días («30 o más»)
  dias_recientes: 3, // el panel usa el último día con dato de los 3 últimos
  solo_fuente_comercial: true, // nunca nada de Open-Meteo (ver FUENTE arriba)
};

// ¿La fuente del agua de este fichero se puede enseñar en una app comercial?
// Copernicus Marine (CMEMS, IBI/GLOBAL) o ERA5 de Copernicus bajado por
// nosotros; nunca nada servido por Open-Meteo (tampoco su «archive» ERA5).
export function fuenteAguaComercial(m) {
  const f = String(m?.fuentes?.agua ?? m?.fuentes?.mar ?? "");
  if (!f || /open-?meteo|^marine$|^archive$|historical-forecast|^forecast$/i.test(f)) return false;
  return /copernicus|cmems|era5/i.test(f);
}

export const URL_FUENTES = URL_FG;
export const ATRIBUCION_COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";

const r1 = (x) => +Number(x).toFixed(1);
const pad = (n) => String(n).padStart(2, "0");

export function sumarDias(iso, d) {
  return new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
}
// Percentil con interpolación lineal (tipo 7 de R, el de numpy por defecto).
// El mismo que usa climatologia-agua.py.
export function percentil(valores, p) {
  const v = valores.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const h = (v.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return v[lo] + (v[hi] - v[lo]) * (h - lo);
}

// Índice del día en el calendario de 366 días de la climatología (0 = 1 de
// enero, 59 = 29 de febrero, 365 = 31 de diciembre): el de indice_dia() de
// climatologia-agua.py.
export function indiceDia(fecha) {
  const [, m, d] = fecha.slice(0, 10).split("-").map(Number);
  return Math.round((Date.UTC(2000, m - 1, d) - Date.UTC(2000, 0, 1)) / 864e5);
}

// Lo normal para una fecha según la climatología del spot. null si no hay
// climatología, no es de Copernicus o falta ese día.
export function climatologiaDia(clima, fecha, cfg = CONFIG_AVISOS_AGUA) {
  if (!clima || (cfg.solo_fuente_comercial !== false && !fuenteAguaComercial(clima))) return null;
  const i = indiceDia(fecha);
  const media = clima.media?.[i], alto = clima.p90?.[i], bajo = clima.p10?.[i];
  if (![media, alto, bajo].every((x) => x !== null && x !== undefined && Number.isFinite(Number(x)))) return null;
  return { media: Number(media), alto: Number(alto), bajo: Number(bajo) };
}

// Años de referencia de la climatología ([2016, ..., 2025]).
export function aniosClima(clima) {
  const [a, b] = Array.isArray(clima?.periodo) ? clima.periodo.map(Number) : [];
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < a) return [];
  return Array.from({ length: b - a + 1 }, (_, k) => a + k);
}

// Agua de cada día de un spot a partir de los ficheros mensuales de
// agua-diaria/<region>/ ({ mes, fuentes, spots: { slug: [día 1..31] } }).
// Solo ficheros de Copernicus. Devuelve Map "AAAA-MM-DD" -> °C.
export function diariosDeMeses(meses, slug, cfg = CONFIG_AVISOS_AGUA) {
  const out = new Map();
  for (const m of meses || []) {
    if (cfg.solo_fuente_comercial !== false && !fuenteAguaComercial(m)) continue;
    const arr = m?.spots?.[slug];
    if (!/^\d{4}-\d{2}$/.test(m?.mes || "") || !Array.isArray(arr)) continue;
    arr.forEach((v, i) => {
      if (v !== null && v !== undefined && Number.isFinite(Number(v))) out.set(`${m.mes}-${pad(i + 1)}`, Number(v));
    });
  }
  return out;
}

// Estado del agua en una fecha. null = no se puede decir (sin dato ese día o
// sin climatología de Copernicus). Si no, { estado: "calor" | "frio" |
// "normal", temp_c, media_c, anomalia_c, umbral_c (p90 si hace calor, p10 si
// frío, el p90 si normal), dias_seguidos (días seguidos al mismo lado del
// umbral, hasta max_dias_atras), racha_tope (la racha puede ser más larga:
// llegó a max_dias_atras o al primer día sin dato), anios, periodo, fecha }.
// «calor»/«frio» solo con min_dias_seguidos o más; una racha más corta queda
// en «normal».
export function estadoAgua(diarios, fecha, clima, cfg = CONFIG_AVISOS_AGUA) {
  const temp = diarios?.get(fecha);
  if (!Number.isFinite(temp)) return null;
  const c0 = climatologiaDia(clima, fecha, cfg);
  if (!c0) return null;
  const lado = temp > c0.alto ? "calor" : temp < c0.bajo ? "frio" : null;
  let dias = 0, abierta = false;
  if (lado) {
    for (let k = 0; k < cfg.max_dias_atras; k++) {
      const f = sumarDias(fecha, -k);
      const t = diarios.get(f);
      const c = k === 0 ? c0 : climatologiaDia(clima, f, cfg);
      if (!Number.isFinite(t) || !c) { abierta = true; break; }
      if (lado === "calor" ? t > c.alto : t < c.bajo) dias++;
      else break;
    }
  }
  const estado = lado && dias >= cfg.min_dias_seguidos ? lado : "normal";
  return {
    fecha, estado, temp_c: r1(temp), media_c: r1(c0.media), anomalia_c: r1(temp - c0.media),
    umbral_c: r1(lado === "frio" ? c0.bajo : c0.alto), dias_seguidos: dias,
    racha_tope: dias >= cfg.max_dias_atras || (dias > 0 && abierta),
    anios: aniosClima(clima), periodo: Array.isArray(clima.periodo) ? clima.periodo.map(Number) : null,
  };
}

// Último día con dato entre hoy − dias_recientes y hoy.
export function ultimoDiaCompleto(diarios, hoy, cfg = CONFIG_AVISOS_AGUA) {
  for (let k = 0; k <= cfg.dias_recientes; k++) {
    const f = sumarDias(hoy, -k);
    if (Number.isFinite(diarios.get(f))) return f;
  }
  return null;
}

// Meses ("AAAA-MM") de agua-diaria que hacen falta para estadoAgua(fecha):
// los que cubren la racha (max_dias_atras) más los días recientes.
export function mesesParaAviso(fecha, cfg = CONFIG_AVISOS_AGUA) {
  const out = new Set();
  for (let f = sumarDias(fecha, -(cfg.max_dias_atras + cfg.dias_recientes)); f <= fecha; f = sumarDias(f, 1)) out.add(f.slice(0, 7));
  return [...out].sort();
}

// DOIs que hay que citar (climatología y dato diario), sin repetir.
export function doisAviso(clima, meses = []) {
  const s = new Set();
  for (const x of [clima, ...meses]) for (const d of x?.dois || (x?.doi ? [x.doi] : [])) if (/^10\.\d+\/[\w.-]+$/.test(d)) s.add(d);
  return [...s];
}

// ---------------------------------------------------------------------------
// Río crecido
// ---------------------------------------------------------------------------
// Un punto de río con caudal real (index.html: { caudal, umbralAlto,
// slugCaudal }; series/rios/: { caudal, umbral_alto }). Crecido = el caudal
// frente al normal histórico de ese mes o un nivel oficial
// (assets/js/caudal-nivel.js: ≥ 3× la mediana del mes en el Anuario de Aforos,
// o ≥ el aviso del SAIH). null sin caudal o sin ninguna referencia: sin dato no
// se avisa. veces: caudal / umbral alto oficial (como antes); veces_base:
// caudal / normal del mes. opciones: { clave, fecha } (por defecto, la
// slugCaudal del punto y hoy).
export function rioCrecido(punto, opciones = {}) {
  const c = punto?.caudal ?? punto?.caudal_m3s, u = punto?.umbralAlto ?? punto?.umbral_alto;
  if (c === null || c === undefined) return null;
  const caudal = Number(c), umbral = u === null || u === undefined ? NaN : Number(u);
  if (!Number.isFinite(caudal) || caudal < 0) return null;
  const k = globalThis.CaudalNivel.clasificar(punto, opciones);
  const conUmbral = umbral > 0;
  if (k.crecido === null && !conUmbral) return null;
  return {
    crecido: k.crecido ?? false, grado: k.grado, oficial: k.oficial,
    caudal_m3s: +caudal.toFixed(1), base_m3s: k.base_m3s, base_fuente: k.base_fuente, veces_base: k.veces,
    umbral_alto_m3s: conUmbral ? +umbral.toFixed(1) : null, veces: conUmbral ? +(caudal / umbral).toFixed(2) : null,
    // Nivel oficial alcanzado (aviso o alarma), para el texto del aviso.
    umbral_oficial_m3s: k.oficial === "alarma" && conUmbral ? +umbral.toFixed(1) : k.oficial === "aviso" ? +Number(punto.umbralBajo ?? punto.umbral_bajo).toFixed(1) : null,
  };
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
// Red (navegador): climatología del spot y meses de agua-diaria. Un fichero
// que falta (400/404 de Storage) o que no se puede leer cuenta como null.
// ---------------------------------------------------------------------------
export async function cargarJson(url, { pedir = fetch } = {}) {
  try {
    const r = await pedir(url);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

// Todo junto para el panel: estado del agua del último día con dato (o null)
// y los DOIs que citar. Primero la climatología: sin ella (spot sin
// calcular, o fuente que no sea Copernicus) no se pide nada más.
export async function avisoAguaDeSpot(slug, hoy, opciones = {}) {
  const cfg = { ...CONFIG_AVISOS_AGUA, ...(opciones.cfg || {}) };
  const base = opciones.base || URL_FUENTES;
  const clima = await cargarJson(`${base}climatologia-agua/${encodeURIComponent(slug)}.json`, opciones);
  if (!clima || !fuenteAguaComercial(clima) || !/^[a-z]{2}$/.test(clima.region || "")) return null;
  const meses = (await Promise.all(mesesParaAviso(hoy, cfg).map((m) => cargarJson(`${base}agua-diaria/${clima.region}/${m}.json`, opciones)))).filter(Boolean);
  const diarios = diariosDeMeses(meses, slug, cfg);
  const fecha = ultimoDiaCompleto(diarios, hoy, cfg);
  const e = fecha ? estadoAgua(diarios, fecha, clima, cfg) : null;
  return e ? { ...e, dois: doisAviso(clima, meses.filter((m) => fuenteAguaComercial(m))) } : null;
}
