// functions/_lib/ola-rompiente.js — ola que ROMPE en cualquier punto de la
// costa, calculada con la física a partir del mar de fuera (2027-01-01, Mikel:
// «el objetivo único es que el algoritmo fuera capaz de acertar, solamente
// con boyas, modelos, corrientes, etc., la ola que hay en cada punto de la
// costa. Las cámaras deberían ser un double check»). Puro, sin red ni IA.
//
// Cadena física (de fuera a la orilla):
//   1. EXPOSICIÓN: cuánto oleaje de cada dirección llega al punto. La
//      abertura de 36 rumbos (exposicion-costa-datos.js, calculada con la
//      batimetría GEBCO: 0 = tierra enseguida, 1 = 25 km de mar) se pondera
//      con el reparto direccional del oleaje alrededor de su dirección media
//      (cos^2s, s = DISPERSION_S) y con la incidencia frente a la normal de la
//      costa (refracción: cos^0,5). La altura baja con la raíz de la energía
//      que llega: H0' = H0 · √E.
//   2. ASOMERAMIENTO Y ROTURA: Komar y Gaughan (1972), altura de rotura de
//      aguas profundas a la playa: Hb = 0,39 · g^⅕ · (T · H0'²)^⅖. Un periodo
//      largo rompe más grande con la misma altura fuera.
//   3. FONDO (saturación): donde el fondo delante es poco profundo el oleaje
//      grande rompe antes, en la barra o en las piedras, y a la orilla llega
//      acotado: H = Hsat · tanh(K · Hb / Hsat), Hsat = γ · (hb + marea).
// Parámetros por tramo de costa (aprendidos por el robot
// aprender-ola-rompiente, ola-rompiente-datos.js): K (pérdidas por la
// plataforma, la batimetría de detalle y cómo se mide la ola) y hb
// (profundidad efectiva de rotura). Un punto sin cámara usa los globales:
// lo que lo distingue es su propia exposición, marea y mar.
// Banda de confianza: log-normal con el error típico del tramo (sigma).
import EXPOSICION from "./exposicion-costa-datos.js";
import { tamanoMar } from "./coef-costa.js";

// Variables de entrada que usa olaRompiente (las cuenta el cuadro de mando,
// scripts/oleaje-reglas/tamano.mjs): súbelas aquí al añadir una.
export const VARIABLES_MODELO = ["hs", "periodo", "dir", "dispersion_direccional", "marea", "abertura_36_rumbos", "normal_costa", "profundidad_rotura"];

// Sector de 45° de donde viene la ola (N, NE… NW), o null.
export function sectorDir(g) {
  if (!Number.isFinite(g)) return null;
  return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round((((g % 360) + 360) % 360) / 45) % 8];
}

export const G = 9.81;
export const GAMMA = 0.78;
export const DISPERSION_S = 8;
export const E_MIN = 0.004; // difracción: algo entra siempre
export const PERIODO_DEFECTO = 8;
export const K_LIMITES = [0.08, 2.5];
export const HB_LIMITES = [0.4, 12];
export const PARAMETROS_DEFECTO = { K: 0.5, hb: 2.5, sigma: 0.45 };

const rad = (g) => (g * Math.PI) / 180;
const difAng = (a, b) => { const d = Math.abs((((a - b) % 360) + 360) % 360); return d > 180 ? 360 - d : d; };

export function exposicionDe(clave, tabla = EXPOSICION) {
  return tabla?.[clave] || null;
}

// Fracción de la energía de fuera que llega al punto (0..1).
export function energiaQueLlega(expo, dir) {
  if (!expo?.abertura?.length) return 1;
  if (!Number.isFinite(dir)) {
    // Sin dirección: la media de lo que está abierto.
    return Math.max(E_MIN, expo.abertura.reduce((s, a) => s + a, 0) / expo.abertura.length);
  }
  const n = expo.abertura.length;
  let sw = 0, se = 0;
  for (let k = 0; k < n; k++) {
    const th = (k * 360) / n;
    const d = difAng(th, dir);
    if (d >= 90) continue;
    const w = Math.cos(rad(d) / 1) ** (2 * DISPERSION_S);
    sw += w;
    const inc = difAng(th, expo.normal);
    const refr = inc >= 90 ? 0 : Math.sqrt(Math.cos(rad(inc)));
    se += w * expo.abertura[k] * refr;
  }
  return sw ? Math.max(E_MIN, se / sw) : E_MIN;
}

export function alturaRoturaKG(h0, periodo) {
  if (!(h0 > 0)) return 0;
  const T = Number.isFinite(periodo) && periodo > 1 ? periodo : PERIODO_DEFECTO;
  return 0.39 * G ** 0.2 * (T * h0 * h0) ** 0.4;
}

// Ola en la orilla (m) y sus piezas. entrada: { hs, periodo, dir, marea }.
export function olaRompiente(entrada, expo, par = PARAMETROS_DEFECTO) {
  const { hs, periodo, dir, marea } = entrada || {};
  if (!(hs >= 0)) return null;
  const E = energiaQueLlega(expo, dir);
  const h0 = hs * Math.sqrt(E);
  const hb = alturaRoturaKG(h0, periodo);
  const prof = Math.max(0.3, (par.hb ?? PARAMETROS_DEFECTO.hb) + (Number.isFinite(marea) ? marea : 0));
  const hsat = GAMMA * prof;
  // Corrección por sector de dirección aprendida por el bucle autónomo
  // (scripts/oleaje-reglas/cierre.mjs correccionesSector): multiplica K.
  const K = (par.K ?? PARAMETROS_DEFECTO.K) * (par.sectores?.[sectorDir(dir)] ?? 1);
  const h = hsat * Math.tanh((K * hb) / hsat);
  const sigma = par.sigma ?? PARAMETROS_DEFECTO.sigma;
  return {
    altura: +h.toFixed(2),
    min: +(h * Math.exp(-sigma)).toFixed(2),
    max: +(h * Math.exp(sigma)).toFixed(2),
    energia: +E.toFixed(3),
    h0: +h0.toFixed(2),
    rotura: +hb.toFixed(2),
    saturacion: +hsat.toFixed(2),
  };
}

// Parámetros del tramo: los aprendidos de la clave (cámara o spot) o los globales.
export function parametrosDe(datos, claves) {
  for (const c of claves) { const p = datos?.tramos?.[c]; if (p) return { ...p, clave: c }; }
  return { ...(datos?.global || PARAMETROS_DEFECTO), clave: "global" };
}

// La banda se abre con el plazo de la previsión (sigma + SIGMA_POR_HORA·h,
// hasta SIGMA_MAX): a 72 h, ~0,3 más que ahora.
export const SIGMA_POR_HORA = 0.004;
export const SIGMA_MAX = 1.2;

// Qué física usa un spot en /prevision, o null si se queda el camino del
// coeficiente de costa (solo cámaras cuyo tramo pierde con la física en el
// benchmark). Sin cámara o sin tramo, es ESTIMACIÓN.
export function fisicaDelSpot(datos, slug, { camara = null, tabla = EXPOSICION } = {}) {
  if (!datos?.global) return null;
  if (camara) {
    const p = datos.tramos?.[camara];
    const expo = exposicionDe(`camara:${camara}`, tabla) || exposicionDe(slug, tabla);
    if (!expo) return null;
    // Cámara con tramo aprendido: la física salvo que el coeficiente de costa
    // gane en el benchmark. Cámara sin tramo (pocas etiquetas): física global.
    if (p) return p.usar === "fisico" ? { par: { ...p, clave: camara }, expo, estimacion: false } : null;
    return { par: { ...datos.global, clave: "global" }, expo, estimacion: true };
  }
  // Sin cámara (también bahías y puertos: su abrigo lo da la exposición
  // calculada con la batimetría, ya no un coeficiente escrito a mano).
  const expo = exposicionDe(slug, tabla);
  if (!expo) return null;
  return { par: { ...datos.global, clave: "global" }, expo, estimacion: true };
}

// Ola en la orilla de un bloque (ahora o previsión a plazoH horas).
export function olaFisicaBloque(f, entrada, plazoH = 0) {
  const sigma = Math.min(SIGMA_MAX, (f.par.sigma ?? PARAMETROS_DEFECTO.sigma) + SIGMA_POR_HORA * Math.max(0, plazoH || 0));
  const r = olaRompiente(entrada, f.expo, { ...f.par, sigma });
  if (!r) return null;
  const fia = f.par.fiabilidad?.[tamanoMar(entrada.hs)];
  // La fiabilidad medida es la de «ahora»; con el plazo baja como la banda.
  const fiabilidad = Number.isFinite(fia) ? Math.round(fia * Math.min(1, (f.par.sigma ?? sigma) / sigma)) : null;
  return { ...r, coef: entrada.hs > 0 ? +(r.altura / entrada.hs).toFixed(3) : null, fiabilidad };
}
