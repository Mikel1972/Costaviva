// functions/_lib/seo/hoy-especie.js — el dato de la página de aterrizaje de
// los reels (/empieza?especie=lubina&zona=costa-vasca, 2026-12-24, Mikel).
//
// Quien llega de un reel ve primero, sin cuenta, el índice de pesca de hoy
// de la especie del reel en un spot de su zona, con la mejor hora. Es la
// MISMA cuenta que «Condiciones de hoy» y «Mejor hora para pescar hoy» de
// /spots/<slug> (indiceDeHoy y mejorHoraDelDia, VA.indiceSpot de la app),
// limitada a una especie: nada nuevo que calibrar. El spot de la zona, si no
// lo trae la página: el que el visitante ya eligió (cerca) si está en la
// zona; si no, el de mejor estado del mar ahora (estadoMar de
// assets/js/hoy-zona.js, el mismo índice de mar de la tarjeta), dicho así en
// la página («el spot con mejor mar hoy»): nunca se finge que es el suyo.
// Puro (la red la pone functions/hoy-especie.js): test/hoy-especie.test.js.

import * as VA from "../../../assets/js/ventana-actividad.js";
import { REGIONES_MAREAS, idDeSlugEspecie, slugEspecie, nombreCortoSpot } from "./datos.js";
import { indiceDeHoy, contextoIndiceSpot } from "./indice-hoy.js";
import { mejorHoraDelDia } from "./mejor-hora.js";
import { resumenHoy } from "../../../assets/js/hoy-zona.js";

export const IDIOMAS = ["es", "en", "pt"];

// Cómo se escribe la zona en los enlaces de los reels. Los slugs de las
// regiones de /mareas/region/ y unos alias («costa vasca», como el reel de
// «Vacía el mar» de /vacia-el-mar/costa-vasca; nunca «mar vasco»).
export const ALIAS_ZONA = {
  "costa-vasca": "pais-vasco", euskadi: "pais-vasco", bizkaia: "pais-vasco", gipuzkoa: "pais-vasco",
  "rias-baixas": "galicia", "costa-da-morte": "galicia",
  levante: "mediterraneo", baleares: "mediterraneo",
  cadiz: "golfo-de-cadiz", huelva: "golfo-de-cadiz",
};
// Nombre corto para el título de la página («Lubina hoy · Costa vasca»).
const NOMBRE_ZONA = { "pais-vasco": "Costa vasca", mediterraneo: "Mediterráneo" };

const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;
const limpio = (t) => String(t ?? "").trim().toLowerCase();

// Zonas más pequeñas que una región, con sus propios spots (2026-12-24, reel
// del Cap de Creus: «Sargo hoy · Costa Brava» en Roses o Blanes, y no el
// mejor spot de todo el Mediterráneo, que salía en Valencia).
export const ZONAS_PROPIAS = {
  "costa-brava": { nombre: "Costa Brava", spots: ["roses", "blanes"] },
};

// { slug, nombre, spots: [slug...] } o null.
export function zonaDeParam(texto) {
  const t = limpio(texto);
  if (!SLUG.test(t)) return null;
  if (Object.hasOwn(ZONAS_PROPIAS, t)) return { slug: t, nombre: ZONAS_PROPIAS[t].nombre, spots: [...ZONAS_PROPIAS[t].spots] };
  const slug = Object.hasOwn(ALIAS_ZONA, t) ? ALIAS_ZONA[t] : t;
  const r = REGIONES_MAREAS.find((x) => x.slug === slug);
  if (!r) return null;
  return { slug: r.slug, nombre: NOMBRE_ZONA[r.slug] || r.nombre.split(" (")[0], spots: [...r.spots] };
}

// La especie de la página (slug con guion: bonito-norte) o null. Solo las
// de España y Portugal (las de NZ tienen sus páginas en inglés).
export function especieDeParam(especiesDatos, texto) {
  const t = limpio(texto);
  if (!SLUG.test(t)) return null;
  return (especiesDatos?.especies || []).find((e) => e.id === idDeSlugEspecie(t) && !String(e.id).startsWith("nz-")) || null;
}

// Los parámetros válidos, normalizados (clave de la caché), o { error }.
export function parametros(q, spotsValidos) {
  const idioma = IDIOMAS.includes(limpio(q.get("lang"))) ? limpio(q.get("lang")) : "es";
  const zonaTxt = q.get("zona");
  const zona = zonaTxt ? zonaDeParam(zonaTxt) : null;
  const valido = (s) => (SLUG.test(limpio(s)) && spotsValidos.has(limpio(s)) ? limpio(s) : null);
  const spot = q.get("spot") ? valido(q.get("spot")) : null;
  const cerca = q.get("cerca") ? valido(q.get("cerca")) : null;
  const especie = q.get("especie") && SLUG.test(limpio(q.get("especie"))) ? limpio(q.get("especie")) : null;
  if (q.get("spot") && !spot) return { error: "spot" };
  if (!spot && !zona) return { error: "zona" };
  const p = { idioma, spot, especie, zona: spot ? null : zona?.slug || null, cerca: spot ? null : cerca };
  const clave = new URLSearchParams(Object.entries(p).filter(([, v]) => v)).toString();
  return { ...p, zonaInfo: zona, clave };
}

// Especies solo con `id`: la cuenta de la app con una sola candidata.
export function datosSoloEspecie(datos, id) {
  if (!datos || !id) return datos;
  return { ...datos, especies: datos.especies.filter((e) => e.id === id) };
}

// El spot de la zona: `cerca` (el ya elegido por el visitante) si está en la
// zona; si no, el de mejor estado del mar ahora. { slug, elegido } o null.
export function spotDeZona(spotsPrev, zona, { cerca = null, ahora = new Date() } = {}) {
  if (!zona) return null;
  const enZona = new Set(zona.spots);
  if (cerca && enZona.has(cerca)) return { slug: cerca, elegido: "cerca" };
  let mejor = null;
  for (const s of spotsPrev || []) {
    if (!s || s.error || !enZona.has(s.slug)) continue;
    const r = resumenHoy(s, ahora);
    const v = r?.estado?.valor;
    if (!Number.isFinite(v)) continue;
    if (!mejor || v > mejor.v || (v === mejor.v && s.slug < mejor.slug)) mejor = { slug: s.slug, v };
  }
  return mejor ? { slug: mejor.slug, elegido: "mejor_mar" } : null;
}

const nombreEspecie = (e, idioma) => (e ? e.nombres?.[idioma] || e.nombres?.es || e.id : null);
const textoMotivo = (m, idioma) => (m.clave ? VA.textoMotivo(m.clave, m.vars, idioma, true) : m.texto);

// La respuesta de /hoy-especie. `serie` = lo de cargarSerieSpot (carga.js);
// `especie` = la ficha de especies.json o null (la mejor especie de ahora,
// como la ficha del spot).
export function respuestaHoyEspecie({ spot, elegido = "spot", zona = null, especie = null, serie, idioma = "es" }) {
  const { especiesDatos, spotPrev, horas, opciones } = serie || {};
  const datos = datosSoloEspecie(especiesDatos, especie?.id);
  const r = {
    spot: { slug: spot.slug, nombre: nombreCortoSpot(spot.nombre), elegido },
    zona: zona ? { slug: zona.slug, nombre: zona.nombre, spots: zona.spots } : null,
    especie: especie ? { slug: slugEspecie(especie.id), nombre: nombreEspecie(especie, idioma), emoji: especie.emoji || "🐟" } : null,
    indice: null,
    mejorHora: null,
  };
  if (!spotPrev || !horas || !datos) return r;
  const ind = indiceDeHoy(datos, spotPrev, horas, opciones);
  if (ind) {
    const e = (especiesDatos.especies || []).find((x) => x.id === ind.especieId);
    r.indice = {
      puntuacion: ind.puntuacion,
      nivel: ind.nivel,
      especie: nombreEspecie(e, idioma) || ind.especie,
      motivos: ind.motivos.slice(0, 3).map((m) => ({ texto: textoMotivo(m, idioma), sube: !!m.sube })).filter((m) => m.texto),
      avisoOla: !!ind.avisoOla,
    };
  } else if (especie) {
    // Sin índice para esa especie con datos: no es de temporada aquí ahora
    // (o está en veda). La página lo dice en vez de enseñar un número.
    r.fueraTemporada = true;
  }
  try {
    const m = mejorHoraDelDia(datos, horas, contextoIndiceSpot(datos, spotPrev, opciones), opciones.ahoraISO);
    if (m?.mejor) r.mejorHora = { dia: m.dia, hora: m.mejor.hora, puntuacion: m.mejor.puntuacion, nivel: m.mejor.nivel };
  } catch {
    r.mejorHora = null;
  }
  return r;
}
