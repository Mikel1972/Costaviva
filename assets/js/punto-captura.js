// assets/js/punto-captura.js
//
// Punto de cada captura y picada en las salidas en barco (2026-12-06, Mikel:
// «cuando es embarcación, el spot de salida es uno pero el de capturas irá
// variando»; «puedes poner un botón que calcule el GPS del sitio»).
//
// En barco el spot de la salida es el puerto. Cada captura y picada puede
// llevar su propio lat/lon (capturas.lat/lon, picadas_pesca.lat/lon,
// migración 20261206150000_punto_captura_picada.sql): GPS del móvil
// («📍 Estoy aquí», o solo con la jornada en curso) o una marca de la salida.
// Sin punto, cuenta el puerto, como hasta ahora. Las condiciones del momento
// (diario.html) y la matriz (scripts/aprendizaje/matriz.mjs) usan el punto.
//
// Puro (sin red ni DOM): test/punto-captura.test.js.

const num = (x) => (x === null || x === undefined || x === "" ? NaN : Number(x));
const r5 = (x) => Math.round(x * 1e5) / 1e5;

// {lat, lon} válido (redondeado a 5 decimales, ~1 m) o null.
export function puntoValido(p) {
  if (!p) return null;
  const lat = num(p.lat), lon = num(p.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (lat === 0 && lon === 0) return null;
  return { lat: r5(lat), lon: r5(lon) };
}

// Solo las salidas en barco llevan punto propio por captura/picada.
export const conPuntoPropio = (salida) => salida?.tipo_salida === "embarcacion";

// Dónde se calcula un momento: el punto si lo hay, si no la salida (puerto).
// Devuelve una copia de la salida con lat/lon cambiados (lo demás igual).
export function lugarDeMomento(salida, punto) {
  const p = puntoValido(punto);
  return p && salida ? { ...salida, lat: p.lat, lon: p.lon } : salida;
}

// Columnas lat/lon para guardar: sin punto, nada (y la fila queda en el
// puerto). Así, antes de aplicar la migración, lo de siempre sigue igual.
export function columnasPunto(punto) {
  const p = puntoValido(punto);
  return p ? { lat: p.lat, lon: p.lon } : {};
}

export function distanciaKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const KM_POR_MILLA = 1.852;

// Marca de la salida a menos de `radioKm` del punto (la más cercana), o null.
export function marcaCercana(punto, marcas = [], radioKm = 0.2) {
  const p = puntoValido(punto);
  if (!p) return null;
  let mejor = null, dMejor = Infinity;
  for (const m of marcas) {
    const q = puntoValido(m);
    if (!q) continue;
    const d = distanciaKm(p, q);
    if (d <= radioKm && d < dMejor) { mejor = m; dMejor = d; }
  }
  return mejor;
}

// Texto corto del punto para el formulario: coordenadas y millas al puerto.
export function describirPunto(punto, salida) {
  const p = puntoValido(punto);
  if (!p) return null;
  const coords = `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;
  const puerto = puntoValido(salida);
  if (!puerto) return { coords, millas: null };
  return { coords, millas: Math.round((distanciaKm(p, puerto) / KM_POR_MILLA) * 10) / 10 };
}
