// functions/_lib/nz/prevision-nz.js
// Piezas de /prevision?region=nz (fase 2 de NZ, 2026-10-09).
//
// Oleaje, viento, temperatura del agua y corriente salen de Open-Meteo igual
// que en España (modelos globales); la marea NO: GLO no la trae y LINZ da
// las predicciones oficiales (mareas-linz.js). Aquí se cargan los datos de
// LINZ y se completa cada spot con su marea, su atribución y el enlace a la
// normativa de su área (solo enlace, nunca cifras).
//
// Los datos de LINZ viven en datos/nz/, que NO se sirve en público (lista
// blanca de rutas). La Function los lee con env.ASSETS.fetch(), que va
// directo a los estáticos sin pasar por _middleware.js. Sin ASSETS (tests,
// scripts) o si falla, la marea sale null y el resto del spot sigue.

import { leerAssetJson } from "../assets-memo.js";
import { mareaSpotNZ, ATRIBUCION_LINZ, AVISO_LINZ } from "./mareas-linz.js";
import { normativaArea } from "../../../assets/js/normativa-nz.js";
import { reservasCercanas, ATRIBUCION_DOC } from "./reservas-doc.js";

export { ATRIBUCION_LINZ, AVISO_LINZ, ATRIBUCION_DOC };

// Años de tablas que hacen falta para "ahora": el actual y el siguiente
// (las próximas pleamares de fin de año caen en el siguiente). El 1 y el 2 de
// enero (UTC), el anterior y el actual: antes del primer extremo del año nuevo
// no se puede interpolar sin el último de diciembre, y en América aún es 31
// (2027-01-01: Florida sin marea hasta las 05-09 UTC).
export function aniosNecesarios(ahora = Date.now()) {
  const d = new Date(ahora), y = d.getUTCFullYear();
  return d.getUTCMonth() === 0 && d.getUTCDate() <= 2 ? [y - 1, y] : [y, y + 1];
}

// Memorizado por isolate (assets-memo.js): linz-mareas-<año>.json pesa
// ~400 KB y se parseaba en cada visita (cortes 1102, 2026-11-21).
function leerJSON(env, origen, ruta) {
  return leerAssetJson(env, new URL(ruta, origen).toString());
}

// { catalogo, anios } o { catalogo: null, anios: [] } si falta algo.
export async function cargarDatosLinz(env, origen, ahora = Date.now()) {
  const [catalogo, ...anios] = await Promise.all([
    leerJSON(env, origen, "/datos/nz/linz-puertos.json"),
    ...aniosNecesarios(ahora).map((y) => leerJSON(env, origen, `/datos/nz/linz-mareas-${y}.json`)),
  ]);
  return { catalogo, anios: anios.filter(Boolean) };
}

// Reservas marinas del DOC (datos/nz/reservas-marinas-doc.geojson), o null.
export function cargarReservasDoc(env, origen) {
  return leerJSON(env, origen, "/datos/nz/reservas-marinas-doc.geojson");
}

// Completa el resultado de procesarSpot() de un spot NZ: marea LINZ (en vez
// de la de Open-Meteo), región MPI, zona geográfica, modalidades, enlace de
// normativa, reservas marinas cercanas y si su punto aún está por revisar.
export function completarSpotNZ(resultado, spot, linz, ahora = Date.now(), reservasDoc = null) {
  let marea = null;
  try {
    marea = linz?.catalogo ? mareaSpotNZ(spot, linz.catalogo, linz.anios, ahora) : null;
  } catch (e) {
    console.error(`prevision-nz: marea de ${spot.slug}:`, e);
  }
  return {
    ...resultado,
    pais: "nz",
    region: spot.region,
    zonaGeografica: spot.zona,
    modalidades: spot.modalidades,
    revisarUbicacion: Boolean(spot.revisar_ubicacion),
    marea,
    normativa: normativaArea(spot.region),
    // Reservas marinas a menos de 3 km (aviso "no fishing", con atribución
    // del DOC; la geometría es simplificada: no decide si el punto está dentro).
    reservas: reservasDoc ? reservasCercanas(spot, reservasDoc) : [],
  };
}
