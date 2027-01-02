// functions/_lib/seo/carga-fichas-spot.js — red de los bloques propios de
// las fichas de spot (fichas-spot.js), 2026-12-02. Nada nuevo y lento: España
// y Portugal reutilizan lo que ya trae datosPaginaSpot (carga.js); Nueva
// Zelanda pide la serie horaria de /meteo/* (caché en el edge por
// coordenadas, las mismas consultas que las fichas de España y Portugal) a la
// vez que /prevision y con el mismo límite de tiempo.
import { conConversionSpotNZ } from "./pesca-hoy-nz.js";
import { pedirConLimite } from "./base.js";
import { SPOTS_IB, SPOTS_NZ } from "./carga-fichas.js";
import { consultasMeteo, serieHorariaSpot, contextoIndiceSpot } from "./indice-hoy.js";
import { mejorHoraDelDia } from "./mejor-hora.js";
import { solYLunaHoy } from "./sol-luna-hoy.js";
import { conBloquesSpot } from "./fichas-spot.js";
import { horaLocalISO, zonaDeSpot } from "../../../assets/js/regiones.js";

// Ficha de spot de España/Portugal: `d` = datosPaginaSpot (ya trae
// mejorHora y solLuna).
export function conFichaSpotIB(html, spot, d, idioma = "es") {
  return conBloquesSpot(html, { spot, todos: SPOTS_IB, especiesDatos: d.especiesDatos, mes: d.mes, mejorHora: d.mejorHora, solLuna: d.solLuna, camarasApp: d.camarasApp, marea: d.spotPrev?.marea || null, idioma });
}

// Serie /meteo de un spot de NZ (null si tarda o falla).
export async function meteoSpot(context, spot) {
  const q = consultasMeteo(spot);
  const base = context.request.url;
  const [marino, tiempo] = await Promise.all([
    pedirConLimite(new URL(q.marine, base).toString(), undefined, context),
    pedirConLimite(new URL(q.forecast, base).toString(), undefined, context),
  ]);
  return marino && tiempo ? { marino, tiempo } : null;
}

// Ficha de spot de NZ: `d` = datosSpotNZ, `meteo` = meteoSpot (en paralelo).
export function conFichaSpotNZ(html, spot, d, meteo, idioma = "en") {
  let mejorHora = null;
  try {
    if (d?.spotPrev && meteo) {
      const ahoraISO = `${horaLocalISO(zonaDeSpot(spot))}:00`;
      const horas = serieHorariaSpot(d.spotPrev, meteo.marino, meteo.tiempo);
      const ctx = contextoIndiceSpot(d.especiesDatos, d.spotPrev, { ahoraISO, batimetria: d.profundidad?.spots?.[spot.slug] || null });
      mejorHora = mejorHoraDelDia(d.especiesDatos, horas, ctx, ahoraISO);
    }
  } catch {
    mejorHora = null;
  }
  return conConversionSpotNZ(conBloquesSpot(html, { spot, todos: SPOTS_NZ, especiesDatos: d?.especiesDatos, mes: d?.mes, mejorHora, solLuna: solYLunaHoy(spot.lat, spot.lon, zonaDeSpot(spot)), marea: d?.spotPrev?.marea || null, idioma }), spot, d?.especiesDatos, d?.mes, idioma);
}
