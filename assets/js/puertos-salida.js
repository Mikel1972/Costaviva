// assets/js/puertos-salida.js
//
// «Puerto de salida» del diario en las salidas en barco (2026-12-13, Mikel:
// «En el diario, cuando le doy a puerto de salida no me aparece el menú de
// puertos. Debiera sugerir los más cercanos al GPS del momento.»). Antes el
// desplegable solo ofrecía spots de tipo «embarcacion», que solo existen si
// el usuario ha creado alguno en el mapa: casi siempre salía vacío.
//
// Lógica pura, sin red ni DOM (la usa diario.html y la prueba
// test/puertos-salida.test.js). Los puertos salen de
// assets/datos/puertos-salida.json (OpenStreetMap, ODbL; lo genera
// scripts/puertos/generar-puertos-salida.mjs).
//
// Valor en el <select> y en salidas_pesca.spot_slug: «puerto:<id>», para que
// nunca choque con el slug de un spot fijo ni con el uuid de un spot propio.

export const PREFIJO = "puerto:";
export const CERCANOS = 8;
// Más lejos que esto no se llama «cerca» (alguien en Madrid no tiene puerto
// cercano): los puertos siguen todos en la lista por regiones.
export const MAX_KM_CERCANO = 80;

export const valorPuerto = (p) => `${PREFIJO}${p.id}`;
export const esValorPuerto = (v) => typeof v === "string" && v.startsWith(PREFIJO) && v.length > PREFIJO.length;
export const idDeValor = (v) => (esValorPuerto(v) ? v.slice(PREFIJO.length) : null);

// Filas compactas del JSON ([id, nombre, lat, lon, pais]) a objetos.
export function puertosDeJson(json) {
  const cols = json?.columnas || ["id", "nombre", "lat", "lon", "pais"];
  const i = (c) => cols.indexOf(c);
  return (json?.puertos || [])
    .map((f) => ({ id: f[i("id")], nombre: f[i("nombre")], lat: +f[i("lat")], lon: +f[i("lon")], pais: f[i("pais")] }))
    .filter((p) => p.id && p.nombre && Number.isFinite(p.lat) && Number.isFinite(p.lon));
}

export function kmEntre(a, b) {
  const R = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, s)));
}

const num = (v) => (v === null || v === undefined || v === "" ? NaN : +v);
const puntoValido = (p) => !!p && Number.isFinite(num(p.lat)) && Number.isFinite(num(p.lon));

// Los n más cercanos a `punto` (a ≤ maxKm), cada uno con su `km`.
export function masCercanos(lista, punto, { n = CERCANOS, maxKm = MAX_KM_CERCANO } = {}) {
  if (!puntoValido(punto)) return [];
  const p = { lat: +punto.lat, lon: +punto.lon };
  return lista
    .filter(puntoValido)
    .map((x) => ({ ...x, km: kmEntre(p, x) }))
    .filter((x) => x.km <= maxKm)
    .sort((a, b) => a.km - b.km || String(a.nombre).localeCompare(String(b.nombre)))
    .slice(0, n);
}

// Puertos agrupados por región (regionDe(lat, lon) -> id) en el orden de
// `ordenRegiones` (las que no estén, al final) y alfabéticos dentro de cada
// una. Sin los de `excluir` (ids), que ya salen arriba como cercanos.
export function porRegion(puertos, regionDe, { ordenRegiones = [], excluir = new Set(), locale = "es" } = {}) {
  const grupos = new Map();
  for (const p of puertos) {
    if (excluir.has(p.id)) continue;
    const r = regionDe(p.lat, p.lon) || "";
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push(p);
  }
  const pos = (r) => { const k = ordenRegiones.indexOf(r); return k < 0 ? ordenRegiones.length : k; };
  return [...grupos.entries()]
    .sort(([a], [b]) => pos(a) - pos(b) || a.localeCompare(b))
    .map(([region, lista]) => ({ region, puertos: lista.sort((a, b) => a.nombre.localeCompare(b.nombre, locale)) }));
}

// Todo lo del desplegable en barco, en orden:
//   cercanos   puertos más cercanos a `punto` (GPS o, sin él, la última
//              salida con sitio), con km
//   regiones   el resto de puertos por región; primero la del punto
// La región del punto va primero para que, sin GPS, lo propio quede arriba.
export function bloquesPuertos(puertos, { punto = null, regionDe = () => "", ordenRegiones = [], n = CERCANOS, maxKm = MAX_KM_CERCANO, locale = "es" } = {}) {
  const cercanos = masCercanos(puertos, punto, { n, maxKm });
  const regionPunto = puntoValido(punto) ? regionDe(+punto.lat, +punto.lon) : null;
  const orden = regionPunto ? [regionPunto, ...ordenRegiones.filter((r) => r !== regionPunto)] : ordenRegiones;
  const regiones = porRegion(puertos, regionDe, { ordenRegiones: orden, excluir: new Set(cercanos.map((p) => p.id)), locale });
  return { cercanos, regiones };
}

// Distancia corta para la etiqueta: «0,4 km», «2 km», «35 km».
export function kmCorto(km) {
  if (!Number.isFinite(km)) return "";
  return km < 1 ? Math.max(0.1, Math.round(km * 10) / 10) : Math.round(km);
}

// Punto de respaldo sin GPS: la salida más reciente que tenga lat/lon.
// `salidas` = [{ fecha, hora_inicio?, lat, lon }].
export function puntoDeUltimaSalida(salidas) {
  let mejor = null;
  for (const s of salidas || []) {
    if (!puntoValido(s) || !s.fecha) continue;
    const clave = `${s.fecha}T${s.hora_inicio || "00:00"}`;
    if (!mejor || clave > mejor.clave) mejor = { clave, lat: +s.lat, lon: +s.lon };
  }
  return mejor ? { lat: mejor.lat, lon: mejor.lon } : null;
}
