// assets/js/estoy-aqui.js — «📍 Estoy aquí» (2027-01-01, etapa 3 del algoritmo
// de la ola; Mikel: «si yo planteo "estoy aquí" con el GPS o escribiendo,
// darle datos exactos. Y previsiones»).
//
// Con el GPS o con lo que escriba (nuestros spots, pueblos de costa y, si no,
// /geocodificar?q=, el proxy de Nominatim que ya usa la bienvenida), el punto
// de costa más cercano de los de /prevision: su ficha (ola que rompe con su
// banda y fiabilidad, periodo y dirección, marea, viento, agua, previsión de
// las próximas horas) y una línea que lo explica en palabras.
//
// Privacidad: la posición se redondea a ~100 m (3 decimales) antes de usarla
// y NO sale del móvil ni se guarda (solo se compara con la lista de spots que
// ya tiene la página). Lo escrito solo va a /geocodificar si no es un spot ni
// un pueblo nuestro, como en la bienvenida. La «🌊 Ola real que veo» de esa
// ficha es la de siempre (la que alimenta el cierre del robot).
//
// Plan: lo mismo que la ficha del spot (pesca y ventana de actividad según
// plan.js); la ola y la marea, para todos.

export const DECIMALES_GPS = 3; // ~110 m en latitud
export const KM_COSTA = 15; // más lejos: «estás lejos de la costa»

export const redondearGps = (p) =>
  p && Number.isFinite(p.lat) && Number.isFinite(p.lon)
    ? { lat: +p.lat.toFixed(DECIMALES_GPS), lon: +p.lon.toFixed(DECIMALES_GPS) }
    : null;

const rad = (g) => (g * Math.PI) / 180;
export function distanciaKm(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// El spot de costa más cercano con datos. { spot, km, lejos } o null.
export function puntoDeCosta(spots, lugar, maxKm = KM_COSTA) {
  const p = redondearGps(lugar);
  if (!p) return null;
  let mejor = null;
  for (const s of spots || []) {
    if (!s || s.error || !Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
    const km = distanciaKm(p, s);
    if (!mejor || km < mejor.km) mejor = { spot: s, km };
  }
  return mejor ? { ...mejor, km: +mejor.km.toFixed(1), lejos: mejor.km > maxKm } : null;
}

const centro = (r) => (Array.isArray(r) && Number.isFinite(r[0]) && Number.isFinite(r[1]) ? (r[0] + r[1]) / 2 : null);

// La línea que explica la ola de ese punto: claves de i18n con sus valores
// (la página las traduce). Sin datos de orilla, solo dónde está.
export function explicacion(s) {
  const fuera = centro(s?.alturaMarAbierto), orilla = centro(s?.altura);
  const partes = [];
  if (Number.isFinite(fuera) && Number.isFinite(orilla) && s.orillaFiable !== false) {
    const pct = fuera > 0 ? Math.round((orilla / fuera) * 100) : null;
    partes.push({ clave: "mapa.aqui.fuera_orilla", vars: { fuera: +fuera.toFixed(1), orilla: +orilla.toFixed(1) } });
    if (pct !== null) partes.push({ clave: pct < 45 ? "mapa.aqui.abrigo_mucho" : pct < 80 ? "mapa.aqui.abrigo_algo" : "mapa.aqui.abrigo_nada", vars: { pct } });
    if (s.orillaEstimada) partes.push({ clave: "mapa.aqui.estimacion", vars: {} });
  }
  if (s?.indicioAviso?.nivel > 0) partes.push({ clave: "mapa.aqui.aviso", vars: {} });
  if (s?.indicioAviso?.sospecha) partes.push({ clave: "mapa.aqui.sospecha", vars: {} });
  return partes;
}
