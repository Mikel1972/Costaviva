// functions/_lib/indicios-costa.js — INDICIOS externos para el algoritmo de la
// ola (2027-01-01, etapa 3; Mikel: «las fuentes públicas, previsiones, otros
// modelos deben ser utilizados como indicios. Nunca como validadores ni punto
// de comienzo»). Puro, sin red.
//
// Hoy: los avisos costeros oficiales de Meteoalarm (EUMETNET; AEMET en España,
// IPMA en Portugal; feeds Atom públicos y sin clave, atribución obligatoria).
// El robot aviso-temporal.yml los deja cada 3 h en fuentes-gratuitas
// avisos/costeros.json (scripts/oleaje-reglas/indicios.mjs) y /prevision los
// pone al lado de cada bloque. Un indicio NUNCA cambia la ola: solo dice si
// cuadra con nuestro mar de fuera (verosimilitud), baja la fiabilidad si no
// cuadra y marca «sospecha» para que el robot busque la causa.

import { zonaDeSpot } from "../../assets/js/regiones.js";

export const ATRIBUCION_METEOALARM = "Avisos: Meteoalarm (EUMETNET) con AEMET e IPMA";
export const FEEDS_METEOALARM = {
  es: "https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-spain",
  pt: "https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-portugal",
};
const SEVERIDAD = { minor: 1, moderate: 1, severe: 2, extreme: 3 };

// Zonas costeras (EMMA_ID) con un punto de referencia en su litoral: geografía,
// no reglas. Un spot toma la zona más cercana a menos de RADIO_ZONA_KM.
export const ZONAS_COSTA = [
  ["ES840", "Gipuzkoa litoral", 43.32, -2.1], ["ES841", "Bizkaia litoral", 43.4, -2.85], ["ES842", "Litoral cántabro", 43.44, -3.9],
  ["ES843", "Litoral oriental asturiano", 43.47, -5.1], ["ES844", "Litoral occidental asturiano", 43.55, -6.5],
  ["ES845", "A Mariña", 43.62, -7.4], ["ES846", "Noroeste de A Coruña", 43.4, -8.3], ["ES847", "Oeste de A Coruña", 43.12, -9.2],
  ["ES848", "Suroeste de A Coruña", 42.7, -9.05], ["ES849", "Rías Baixas", 42.35, -8.85], ["ES850", "Miño de Pontevedra", 42.0, -8.88],
  ["PT006", "Viana do Castelo", 41.75, -8.87], ["PT022", "Braga", 41.5, -8.79], ["PT009", "Porto", 41.2, -8.7], ["PT010", "Aveiro", 40.65, -8.75],
  ["PT013", "Coimbra", 40.15, -8.86], ["PT015", "Leiria", 39.55, -9.1], ["PT016", "Lisboa", 38.85, -9.45], ["PT020", "Setúbal", 38.2, -8.85],
  ["PT005", "Beja", 37.75, -8.8], ["PT021", "Faro", 37.05, -8.4],
].map(([id, nombre, lat, lon]) => ({ id, nombre, lat, lon }));
export const RADIO_ZONA_KM = 40;

const km = (a, b) => Math.hypot((b.lat - a.lat) * 110.57, (b.lon - a.lon) * 111.32 * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180));
export function zonaDe(lat, lon) {
  let mejor = null;
  for (const z of ZONAS_COSTA) { const d = km({ lat, lon }, z); if (d <= RADIO_ZONA_KM && (!mejor || d < mejor.d)) mejor = { ...z, d }; }
  return mejor ? mejor.id : null;
}

// Atom de Meteoalarm -> { zona: [{ nivel, desde, hasta }] } (solo costeros).
export function avisosCosterosDesdeAtom(xml) {
  const out = {};
  for (const e of String(xml).split("<entry>").slice(1)) {
    const tag = (t) => (e.match(new RegExp(`<cap:${t}>([^<]*)<`)) || [])[1] || "";
    if (!/coastal/i.test(tag("event"))) continue;
    const zona = (e.match(/<valueName>EMMA_ID<\/valueName>\s*<value>([^<]+)</) || [])[1];
    const nivel = SEVERIDAD[tag("severity").toLowerCase()] || 0;
    const desde = tag("onset") || tag("effective"), hasta = tag("expires");
    if (!zona || !nivel || !Date.parse(desde) || !Date.parse(hasta)) continue;
    (out[zona] ||= []).push({ nivel, desde: new Date(desde).toISOString(), hasta: new Date(hasta).toISOString() });
  }
  return out;
}

// Nivel de aviso costero (0 = ninguno) en una zona a una hora.
export function nivelAviso(avisos, zona, t) {
  const l = avisos?.zonas?.[zona];
  if (!l) return 0;
  const x = Date.parse(t);
  return l.reduce((n, a) => (x >= Date.parse(a.desde) && x < Date.parse(a.hasta) ? Math.max(n, a.nivel) : n), 0);
}

// Verosimilitud del mar de fuera con ese nivel de aviso: distribución
// log-normal de la Hs de fuera en cada nivel (PRIOR de partida; el robot la
// re-estima con el histórico de avisos y boyas cuando lo tenga). z > Z_SOSPECHA
// = «sospecha»: no cambia la ola, baja la fiabilidad y pide causa.
export const PRIOR_AVISO = { 0: { mediana: 1.4, sigma: 0.55 }, 1: { mediana: 3, sigma: 0.4 }, 2: { mediana: 4.5, sigma: 0.35 }, 3: { mediana: 6.5, sigma: 0.35 } };
export const Z_SOSPECHA = 2;
export function indicioAviso(avisos, zona, t, hs, prior = PRIOR_AVISO) {
  if (!avisos?.zonas || !zona || !(hs > 0)) return null;
  const nivel = nivelAviso(avisos, zona, t);
  const p = prior[nivel];
  const z = Math.log(hs / p.mediana) / p.sigma;
  return { fuente: "meteoalarm", zona, nivel, z: +z.toFixed(2), sospecha: Math.abs(z) > Z_SOSPECHA };
}

// Hora UTC de un bloque (horaISO es local del spot).
export function horaUTC(horaISO, zonaHoraria) {
  const t = Date.parse(`${horaISO}:00Z`);
  if (!Number.isFinite(t)) return null;
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: zonaHoraria, timeZoneName: "shortOffset" }).formatToParts(new Date(t)).find((x) => x.type === "timeZoneName")?.value || "GMT";
    const m = p.match(/GMT([+-]\d+)(?::(\d+))?/);
    const off = m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] || 0) : 0;
    return new Date(t - off * 60e3).toISOString();
  } catch { return new Date(t).toISOString(); }
}
const zonaHorariaDe = (s) => zonaDeSpot(s);

// A cada bloque con física, el indicio del aviso oficial de su zona. Si no
// cuadra con nuestro mar de fuera, «sospecha»: la fiabilidad baja con el z
// (nunca la ola).
export function aplicarIndicios(spots, avisos) {
  if (!avisos?.zonas) return spots;
  return (spots || []).map((s) => {
    const zona = Number.isFinite(s?.lat) ? zonaDe(s.lat, s.lon) : null;
    if (!zona || !s.bloques?.length) return s;
    const tz = zonaHorariaDe(s);
    const bloques = s.bloques.map((b) => {
      const abierto = Array.isArray(b.alturaMarAbierto) ? (b.alturaMarAbierto[0] + b.alturaMarAbierto[1]) / 2 : null;
      const t = b.horaISO ? horaUTC(b.horaISO, tz) : null;
      const ind = t ? indicioAviso(avisos, zona, t, abierto) : null;
      if (!ind) return b;
      const out = { ...b, indicioAviso: ind };
      if (ind.sospecha && Number.isFinite(b.fiabilidad)) out.fiabilidad = Math.round(b.fiabilidad / (1 + (Math.abs(ind.z) - Z_SOSPECHA)));
      return out;
    });
    return { ...s, bloques };
  });
}
