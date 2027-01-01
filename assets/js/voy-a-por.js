// assets/js/voy-a-por.js
//
// «Hoy voy a por…» (2027-01-01, Mikel: «Haz todo»): empezar por el pez. El
// pescador elige la especie que quiere (rejilla con las ~10 de temporada en
// su zona y «Ver todas») y la app le dice en qué spots cercanos y a qué hora
// tiene hoy más opciones, con cebos, técnicas habituales y talla mínima.
//
// NO es un modelo nuevo: la nota de cada spot es la de /hoy-especie (la misma
// cuenta que la ficha del spot y «Mejor hora para pescar hoy»: VA.indiceSpot
// y mejorHoraDelDia con una sola especie, caché de 30 min en el edge). Este
// módulo solo elige qué spots preguntar, ordena lo que contesta y junta los
// datos de especies.json (cebos, talla, veda) y objetivo-tecnica.json
// (técnicas habituales). Sin IA, sin APIs nuevas.
//
// Puro (sin DOM ni red): la página la pone assets/js/voy-a-por-vista.js.
// Test: test/voy-a-por.test.js.

import * as VA from "./ventana-actividad.js";
import { paisDeRegion } from "./regiones.js";

export const MAX_TOP = 10;
export const MAX_SPOTS = 6;
export const MAX_KM = 60;
export const MAX_RESULTADOS = 3;

export const slugEspecie = (id) => String(id || "").replace(/_/g, "-");

const valido = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
export function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Solo España y Portugal: /hoy-especie no calcula Nueva Zelanda ni Florida.
export function regionDisponible(centro) {
  if (!valido(centro)) return null;
  const region = VA.regionPorCoordenadas(centro.lat, centro.lon);
  return region && paisDeRegion(region) === "es" ? region : null;
}

// La rejilla: las de temporada en la región este mes (sin veda) para la
// modalidad, en el orden de especies.json (las de siempre primero), y la
// lista completa del país para «Ver todas» (las de temporada, marcadas).
export function especiesParaElegir(datos, { region, mes, modalidad = "costa", max = MAX_TOP } = {}) {
  if (!datos?.especies || !region) return { top: [], todas: [] };
  const deTemporada = VA.especiesDeTemporada(datos, region, mes, modalidad).filter((e) => !String(e.id).startsWith("nz-"));
  const ids = new Set(deTemporada.map((e) => e.id));
  const pais = paisDeRegion(region);
  const todas = datos.especies
    .filter((e) => VA.paisEspecie(e) === pais && !String(e.id).startsWith("nz-"))
    .map((e) => ({ especie: e, temporada: ids.has(e.id), veda: !!VA.vedaActiva(e, region, mes) }));
  return { top: deTemporada.slice(0, max), todas };
}

// Los spots que se preguntan: los más cercanos al centro (el del mapa o la
// zona guardada), hasta `max` y a menos de `maxKm`; si ninguno está tan
// cerca, los 3 más cercanos igualmente (y la vista lo dice con su distancia).
export function spotsCandidatos(spots, centro, { max = MAX_SPOTS, maxKm = MAX_KM } = {}) {
  if (!valido(centro)) return [];
  const todos = (spots || [])
    .filter((s) => s && s.slug && !s.error && valido(s))
    .map((s) => ({ slug: s.slug, nombre: s.nombre || s.slug, lat: s.lat, lon: s.lon, km: distanciaKm(centro, s) }))
    .sort((a, b) => a.km - b.km || a.slug.localeCompare(b.slug));
  const cerca = todos.filter((s) => s.km <= maxKm).slice(0, max);
  return cerca.length ? cerca : todos.slice(0, Math.min(3, max));
}

// Nota con la que se ordena un spot: la de su mejor hora de hoy (lo que
// interesa a quien planea ir) y, sin ella, la de ahora.
export const notaDe = (r) => (Number.isFinite(r?.mejorHora?.puntuacion) ? r.mejorHora.puntuacion : Number.isFinite(r?.indice?.puntuacion) ? r.indice.puntuacion : null);

// `respuestas`: [{ spot: candidato, r: JSON de /hoy-especie o null }].
// Devuelve { mejores: [...], fueraTemporada: bool, sinDatos: bool }.
export function ordenarSpots(respuestas, { max = MAX_RESULTADOS } = {}) {
  const lista = [];
  let fuera = 0;
  for (const { spot, r } of respuestas || []) {
    if (!r || r.error) continue;
    if (r.fueraTemporada) { fuera += 1; continue; }
    const nota = notaDe(r);
    if (nota == null) continue;
    lista.push({
      slug: spot.slug, nombre: r.spot?.nombre || spot.nombre, km: spot.km, nota,
      mejorHora: r.mejorHora || null, ahora: r.indice || null,
    });
  }
  lista.sort((a, b) => b.nota - a.nota || a.km - b.km || a.slug.localeCompare(b.slug));
  return { mejores: lista.slice(0, max), fueraTemporada: !lista.length && fuera > 0, sinDatos: !lista.length && !fuera };
}

// Técnicas habituales de la especie según objetivo-tecnica.json (la tabla
// que usa el diario al revés: de la técnica a las especies). Las de
// submarina solo en submarina, y al revés.
export function tecnicasDeEspecie(tabla, id, { grupos = {}, modalidad = "costa" } = {}) {
  const out = [];
  for (const [nombre, t] of Object.entries(tabla?.tecnicas || {})) {
    const esSub = nombre.startsWith("Submarina");
    if ((modalidad === "submarina") !== esSub) continue;
    const ids = new Set([...(t.especies || []), ...(t.grupos || []).flatMap((g) => grupos?.[g]?.especies || [])]);
    if (ids.has(id)) out.push(nombre);
  }
  return out;
}

// Lo práctico de la especie en esa zona: cebos (con fuente en especies.json),
// técnicas habituales, la talla mínima que aplica y la veda si la hay.
export function fichaPractica(especie, { region, centro = null, mes, modalidad = "costa", tabla = null, grupos = {}, maxCebos = 4 } = {}) {
  if (!especie) return null;
  const cebos = region ? VA.cebosParaRegion(especie, region, maxCebos, modalidad) : [];
  const tallas = region ? VA.tallasParaRegion(especie, region, valido(centro) ? VA.enEuskadi(centro.lat, centro.lon) : false) : [];
  const t = tallas.find((x) => Number.isFinite(x.valor_cm)) || null;
  return {
    cebos,
    tecnicas: tecnicasDeEspecie(tabla, especie.id, { grupos, modalidad }),
    talla: t ? { cm: t.valor_cm, fuente: t } : null,
    veda: region ? VA.vedaActiva(especie, region, mes) : null,
  };
}

// Cuenta gratis / Premium (nuevo plan gratis, 2027-01-03): con la cuenta
// gratis se ve el MEJOR spot de hoy (con su mejor hora); con Premium, la
// lista entera. premium: true/false (Plan.premiumEn de la región).
//   → { visibles, ocultos } (ocultos = cuántos más vería con Premium)
export function recortarPorPlan(mejores, premium) {
  const lista = Array.isArray(mejores) ? mejores : [];
  if (premium) return { visibles: lista, ocultos: 0 };
  return { visibles: lista.slice(0, 1), ocultos: Math.max(0, lista.length - 1) };
}
