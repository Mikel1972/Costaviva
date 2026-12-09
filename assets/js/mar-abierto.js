// assets/js/mar-abierto.js
//
// ¿Está un punto en la costa de MAR ABIERTO? (2026-12-09, Mikel: «Debiera
// dejar marcar un spot en otro punto, como la ría de Bilbao hasta donde se
// pesca, pero a efectos de mostrar datos, el pueblo costero le debiera
// valer.») Lógica pura, sin red. Lee la máscara assets/datos/mar-abierto.json
// que deja scripts/pueblos/generar-pueblos-costa.mjs con el MISMO criterio
// que los pueblos de /tabla (scripts/pueblos/mar-abierto.mjs): celdas de
// 0,005° a ≤ 2 km de agua de mar abierto (sin rías-río estrechas, lagunas
// ni el estuario interior del Tajo).
//
// Un punto propio fuera de esa franja (ría de Bilbao, un río, tierra
// adentro) toma los datos del pueblo de costa o spot público más cercano;
// dentro (o fuera de las regiones de la máscara), los de su sitio exacto.

// ¿Mar abierto? true / false, o null si el punto cae fuera de la máscara
// (sin opinión: se queda con sus propios datos).
export function enMarAbierto(mascara, lat, lon) {
  if (!mascara?.regiones || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  for (const r of Object.values(mascara.regiones)) {
    const x = r.lon0 > 0 && lon < 0 ? lon + 360 : lon;
    const f = Math.floor((r.lat1 - lat) / r.paso), c = Math.floor((x - r.lon0) / r.paso);
    if (f < 0 || c < 0 || f >= r.ny || c >= r.nx) continue;
    const tramos = r.filas[f] || [];
    let pos = 0;
    for (let i = 0; i + 1 < tramos.length; i += 2) {
      const ini = pos + tramos[i], fin = ini + tramos[i + 1];
      if (c < ini) return false;
      if (c < fin) return true;
      pos = fin;
    }
    return false;
  }
  return null;
}

function km(a, b) {
  const R = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, s)));
}

// De dónde salen los datos de un punto: null = de su sitio exacto; si no,
// { lugar, nombre, km } del pueblo de costa (todos lo son) o spot público en
// mar abierto más cercano a ≤ maxKm.
export function fuenteDeDatos(punto, { mascara, pueblos = [], spots = [], maxKm = 60 } = {}) {
  if (enMarAbierto(mascara, punto?.lat, punto?.lon) !== false) return null;
  let mejor = null;
  for (const l of [...spots.filter((s) => enMarAbierto(mascara, s.lat, s.lon) !== false), ...pueblos]) {
    if (!Number.isFinite(l?.lat) || !Number.isFinite(l?.lon)) continue;
    const d = km(punto, l);
    if (d <= maxKm && (!mejor || d < mejor.km)) mejor = { lugar: l, nombre: l.nombre, km: d };
  }
  return mejor;
}
