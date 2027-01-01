// assets/js/corrientes-radar.js
//
// Corrientes de superficie MEDIDAS por radares HF (2026-12-08, Mikel: «ok,
// hazlo también»). Lógica pura, sin red y sin IA: la usan el planificador
// (assets/js/planificador-datos.js → «corriente medida hace 4 h: 0,3 nudos
// hacia el E (radar HF)») y la matriz de momentos
// (scripts/aprendizaje/matriz.mjs → `corriente_radar`).
//
// Datos: los deja scripts/fuentes/descargar-radar-hf.py en el bucket público
// fuentes-gratuitas/corrientes-radar/ (Copernicus Marine In Situ,
// INSITU_GLO_PHY_UV_DISCRETE_NRT_013_048, DOI 10.48670/moi-00041):
//   indice.json              { redes: { RED: { caja:[latMin,latMax,lonMin,lonMax], institucion, hora_ultima } } }
//   RED/ultimo.json          { horas:[iso], puntos:[[lat, lon, u, v, iHora]] }   u/v en cm/s
//   RED/AAAA-MM-DD.json      { lat:[...], lon:[...], horas:[iso], datos:[[iHora, iLat, iLon, u, v]] }
// u hacia el este y v hacia el norte. Las celdas pegadas a la costa no
// tienen dato: si no hay una celda buena a ≤ maxKm, null. NUNCA se inventa
// ni se rellena con el modelo: la previsión sigue siendo la de IBI.

export const KN_POR_MS = 1.943844;
export const CONFIG_RADAR = {
  max_km: 6,          // celda medida más lejana que se acepta para un punto
  max_edad_h: 12,     // planificador: más viejo que esto no es «reciente»
  max_dif_h: 3,       // matriz: hora medida a ± 3 h del momento
};
export const ATRIBUCION_RADAR = "Generated using E.U. Copernicus Marine Service Information (DOI 10.48670/moi-00041)";
const PUNTOS_CARDINALES = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];

export function distanciaKm(a, b) {
  const R = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, s)));
}
const msDe = (iso) => Date.parse(String(iso).endsWith("Z") ? iso : `${iso}Z`);
// Rumbo HACIA el que va el agua (convenio oceanográfico), 0 = norte.
export const haciaGrados = (u, v) => ((Math.atan2(u, v) * 180 / Math.PI) + 360) % 360;
export const cardinal = (g) => PUNTOS_CARDINALES[Math.round((((g % 360) + 360) % 360) / 45) % 8];

// ¿El punto cae (con margen) en la caja de la red?
export function enCaja(caja, p, margenKm = CONFIG_RADAR.max_km) {
  if (!Array.isArray(caja) || caja.length !== 4) return false;
  const dLat = margenKm / 111, dLon = margenKm / (111 * Math.max(0.2, Math.cos(p.lat * Math.PI / 180)));
  return p.lat >= caja[0] - dLat && p.lat <= caja[1] + dLat && p.lon >= caja[2] - dLon && p.lon <= caja[3] + dLon;
}
// Redes del índice cuya caja toca alguno de los puntos.
export function redesCerca(indice, puntos, margenKm = CONFIG_RADAR.max_km) {
  const redes = indice?.redes || {};
  return Object.keys(redes).filter((r) => puntos.some((p) => enCaja(redes[r].caja, p, margenKm)));
}

function medida(u, v, horaIso, ms, extra) {
  const kn = Math.hypot(u, v) / 100 * KN_POR_MS;
  const hacia = haciaGrados(u, v);
  return {
    kn: +kn.toFixed(2), hacia_grados: Math.round(hacia) % 360, hacia: cardinal(hacia),
    hora: horaIso, edad_h: +((ms - msDe(horaIso)) / 3600e3).toFixed(1), ...extra,
  };
}

// Celda buena más cercana de un `ultimo.json` (o de varias redes) a ≤ maxKm
// y no más vieja que maxEdadH. null si no hay.
export function corrienteReciente(ultimos, p, { ahora = Date.now(), maxKm = CONFIG_RADAR.max_km, maxEdadH = CONFIG_RADAR.max_edad_h } = {}) {
  let mejor = null;
  for (const u of [].concat(ultimos || []).filter(Boolean)) {
    if (!Array.isArray(u.puntos) || !Array.isArray(u.horas)) continue;
    if (u.caja && !enCaja(u.caja, p, maxKm)) continue;
    for (const [lat, lon, cu, cv, ih] of u.puntos) {
      const hora = u.horas[ih];
      if (!hora || !Number.isFinite(cu) || !Number.isFinite(cv)) continue;
      const edad = (ahora - msDe(hora)) / 3600e3;
      if (edad > maxEdadH || edad < -1) continue;
      const km = distanciaKm(p, { lat, lon });
      if (km > maxKm || (mejor && km >= mejor.km)) continue;
      mejor = { km, lat, lon, cu, cv, hora, red: u.red || null, institucion: u.institucion || null };
    }
  }
  if (!mejor) return null;
  return medida(mejor.cu, mejor.cv, mejor.hora, ahora, { km: +mejor.km.toFixed(1), lat: mejor.lat, lon: mejor.lon, red: mejor.red, institucion: mejor.institucion });
}

// Matriz: la medida más cercana EN EL TIEMPO (a ± maxDifH del momento) de
// la celda más cercana (a ≤ maxKm) que tenga dato a esa hora. `dias`:
// ficheros diarios (RED/AAAA-MM-DD.json). edad_h > 0: medida antes del
// momento; < 0: después.
export function corrienteEnMomento(dias, p, ms, { maxKm = CONFIG_RADAR.max_km, maxDifH = CONFIG_RADAR.max_dif_h } = {}) {
  let mejor = null;
  for (const d of [].concat(dias || []).filter(Boolean)) {
    if (!Array.isArray(d.datos) || !Array.isArray(d.lat) || !Array.isArray(d.lon)) continue;
    if (d.caja && !enCaja(d.caja, p, maxKm)) continue;
    const kmCache = new Map();
    for (const [ih, iy, ix, cu, cv] of d.datos) {
      const hora = d.horas?.[ih];
      if (!hora) continue;
      const dif = Math.abs(ms - msDe(hora)) / 3600e3;
      if (dif > maxDifH) continue;
      const k = iy * 100000 + ix;
      if (!kmCache.has(k)) kmCache.set(k, distanciaKm(p, { lat: d.lat[iy], lon: d.lon[ix] }));
      const km = kmCache.get(k);
      if (km > maxKm) continue;
      // Primero la más cercana en el tiempo; a igual hora, la más cercana.
      if (mejor && (dif > mejor.dif || (dif === mejor.dif && km >= mejor.km))) continue;
      mejor = { dif, km, cu, cv, hora, red: d.red || null };
    }
  }
  if (!mejor) return null;
  return medida(mejor.cu, mejor.cv, mejor.hora, ms, { km: +mejor.km.toFixed(1), red: mejor.red });
}

// Días UTC (AAAA-MM-DD) cuyos ficheros pueden tener horas a ± maxDifH de ms.
export function diasUtcDe(ms, maxDifH = CONFIG_RADAR.max_dif_h) {
  return [...new Set([ms - maxDifH * 3600e3, ms, ms + maxDifH * 3600e3].map((x) => new Date(x).toISOString().slice(0, 10)))];
}

const coma = (x, d = 1) => String(+x.toFixed(d)).replace(".", ",");
// «corriente medida hace 4 h: 0,3 nudos hacia el E (radar HF)»
export function textoCorriente(c) {
  if (!c) return null;
  const edad = Math.max(0, Math.round(c.edad_h));
  const cuando = edad < 1 ? "hace menos de 1 h" : `hace ${edad} h`;
  if (c.kn < 0.05) return `corriente medida ${cuando}: casi nula (radar HF)`;
  return `corriente medida ${cuando}: ${coma(c.kn)} nudos hacia el ${c.hacia} (radar HF)`;
}
// Crédito: Copernicus + la institución de cada red usada.
export function atribucionRadar(instituciones = []) {
  const inst = [...new Set(instituciones.filter(Boolean))];
  return `corrientes medidas por radares HF${inst.length ? ` (${inst.join("; ")})` : ""}: ${ATRIBUCION_RADAR}`;
}
