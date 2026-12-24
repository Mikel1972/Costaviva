// functions/_lib/us/prevision-us.js
// Piezas de /prevision?region=us (Florida, fase 1, 2026-12-24; OCULTA: solo
// un administrador y solo con USA_ACTIVO = "true", ver vista-previa.js).
//
// Como NZ (prevision-nz.js): oleaje, viento, agua y corriente salen de las
// fuentes globales de siempre (Copernicus Marine GLOBAL y MET Norway, por
// las instantáneas mar/us/spots.json y atmosfera/us.json que deja el robot
// con la variable USA_ACTIVO); la marea, de NOAA CO-OPS (mareas-noaa.js).
// Los datos de NOAA y las especies con las normas de la FWC viven en
// datos/us/, que NO se sirve en público: se leen con env.ASSETS.fetch.

import { leerAssetJson } from "../assets-memo.js";
import { mareaSpotUS, extremosDias, ATRIBUCION_NOAA, AVISO_NOAA } from "./mareas-noaa.js";
import { aniosNecesarios } from "../nz/prevision-nz.js";

export { ATRIBUCION_NOAA, AVISO_NOAA };

export const URL_FWC = "https://myfwc.com/fishing/saltwater/recreational/";
export const ATRIBUCION_FWC = "Fishing rules: Florida Fish and Wildlife Conservation Commission (FWC), myfwc.com";

function leerJSON(env, origen, ruta) {
  return leerAssetJson(env, new URL(ruta, origen).toString());
}

// { catalogo, anios } o { catalogo: null, anios: [] }.
export async function cargarDatosNoaa(env, origen, ahora = Date.now()) {
  const [catalogo, ...anios] = await Promise.all([
    leerJSON(env, origen, "/datos/us/noaa-estaciones.json"),
    ...aniosNecesarios(ahora).map((y) => leerJSON(env, origen, `/datos/us/noaa-mareas-${y}.json`)),
  ]);
  return { catalogo, anios: anios.filter(Boolean) };
}

// Especies de Florida con las normas de la FWC (datos/us/especies-us.json), o null.
export function cargarEspeciesUS(env, origen) {
  return leerJSON(env, origen, "/datos/us/especies-us.json");
}

// Normativa del área: siempre el enlace oficial de la FWC y la fecha de
// revisión; las cifras de cada especie van en datos/us/especies-us.json.
export function normativaUS(area) {
  return { fuente: "FWC", area, url: URL_FWC, atribucion: ATRIBUCION_FWC };
}

export function completarSpotUS(resultado, spot, noaa, ahora = Date.now()) {
  let marea = null, extremos = [];
  try {
    if (noaa?.catalogo) {
      marea = mareaSpotUS(spot, noaa.catalogo, noaa.anios, ahora);
      extremos = extremosDias(spot, noaa.anios, ahora, 2);
    }
  } catch (e) {
    console.error(`prevision-us: marea de ${spot.slug}:`, e);
  }
  // Sin oleaje ni atmósfera (instantáneas de Florida aún sin subir, o un
  // fallo): el spot sale igual, sin índice (S/D), con su marea de NOAA y sus
  // normas, como los fiordos de NZ. El fallo queda en `errorDatos`.
  const { error, ...resto } = resultado || {};
  return {
    ...resto,
    ...(error ? { errorDatos: String(error), bloques: [] } : {}),
    pais: "us",
    region: spot.region,
    zona: spot.tz,
    zonaGeografica: spot.zona,
    tipo: spot.tipo,
    modalidades: spot.modalidades,
    marea,
    mareaExtremos: extremos,
    normativa: normativaUS(spot.region),
    reservas: [],
  };
}
