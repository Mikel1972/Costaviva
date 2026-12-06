// functions/_lib/viento-metno.js
// Viento de /prevision desde MET Norway, con Open-Meteo de respaldo
// (2026-12-01, aprobado por Mikel).
//
// POR QUÉ: la comparativa diaria contra las boyas de Puertos del Estado
// (datos-robots/fuentes/COMPARATIVA.md, ventana de 14 días, 4527 horas-boya)
// da a MET Norway menos error en la velocidad del viento: MAE 2,13 m/s frente
// a 2,61 de Open-Meteo (RMSE 2,70 frente a 3,27). En la dirección empatan
// (MAE 29° frente a 28°, RMSE 44° frente a 43°), así que velocidad y
// dirección salen del mismo modelo. Además MET Norway es CC BY 4.0 / NLOD,
// válida para uso comercial; la API gratuita de Open-Meteo no lo es.
//
// SESGO CONOCIDO, SIN CORREGIR A PROPÓSITO: MET Norway da +1,41 m/s más que
// las boyas (Open-Meteo, -1,49). Las boyas miden a pocos metros sobre el mar
// y los modelos dan el viento a 10 m, así que parte de esa diferencia es de
// altura, no de error. No se aplica ningún factor: decisión pendiente de
// más datos.
//
// CÓMO: /prevision pide todo el forecast (presión, nubes, lluvia y también
// viento; desde el 2026-12-05 a MET Norway salvo que haya OPEN_METEO_API_KEY)
// y, encima, pone el viento de la
// instantánea atmosfera/todos.json (fuentes-gratuitas.yml, MET Norway para
// los spots de España y Portugal) hora a hora. Respaldo por valor:
//   - instantánea que falta, que no se puede leer o con más de
//     MAX_EDAD_VIENTO_MET_HORAS -> todo el viento de Open-Meteo, con aviso;
//   - spot que no está en la instantánea (Nueva Zelanda, que el script de la
//     instantánea no cubre) -> Open-Meteo;
//   - hora sin velocidad o sin dirección de MET -> esa hora, Open-Meteo.
// Cada hora lleva su fuente en hourly.fuente_viento ("metno" | "openmeteo")
// y cada bloque de /prevision, en `fuenteViento`.
//
// Interruptor de vuelta atrás: FUENTE_VIENTO=openmeteo (Cloudflare Pages,
// Production y Preview por separado, y redeploy; y variable de repositorio
// para prevision-precalculada.yml) deja el viento entero en Open-Meteo.

import { leerInstantanea } from "./instantaneas.js";
import { claveOpenMeteo } from "./open-meteo.js";

export const RUTA_INSTANTANEA_MET = "atmosfera/todos.json";
// La instantánea se genera cada 3 h; más vieja que esto, Open-Meteo (más
// reciente) gana a una pasada de MET de hace muchas horas.
export const MAX_EDAD_VIENTO_MET_HORAS = 6;

const FACTOR_VIENTO = { kmh: 3.6, ms: 1, kn: 1.943844, mph: 2.236936 };
const HORA_MS = 3600 * 1000;

// MET Norway salvo que FUENTE_VIENTO valga "openmeteo" explícitamente Y
// haya OPEN_METEO_API_KEY (sin key no hay Open-Meteo al que volver).
export function vientoMetActivo(env = {}) {
  const v = env && typeof env.FUENTE_VIENTO === "string" ? env.FUENTE_VIENTO.trim().toLowerCase() : "";
  return v !== "openmeteo" || !claveOpenMeteo(env);
}

// Etiqueta local de Open-Meteo ("2026-12-01T10:00") + desfase -> ms UTC.
function msDeEtiqueta(t, utcOffsetSeconds) {
  return Date.parse(`${String(t).slice(0, 16)}:00Z`) - (Number(utcOffsetSeconds) || 0) * 1000;
}

function valorSerie(serie, col, ms) {
  if (!serie || serie.inicio === null || serie.inicio === undefined) return null;
  const i = Math.round((ms - serie.inicio) / HORA_MS);
  if (i < 0 || i >= serie.horas) return null;
  const v = serie[col]?.[i];
  return Number.isFinite(v) ? v : null;
}

// Fuente del viento que ya trae la respuesta de forecast. Desde el
// 2026-12-05 pedirDatosMeteo dice de dónde salió cada variable
// (`fuentes_variables`): sin OPEN_METEO_API_KEY es MET Norway (o ERA5 en el
// pasado, que aquí cuenta como "metno": no es Open-Meteo). Respuestas sin ese
// campo (tests antiguos): Open-Meteo salvo respaldo de fuentes gratuitas.
export function fuenteBase(resp) {
  const f = resp?.fuentes_variables?.windspeed_10m;
  if (f) return f === "openmeteo" ? "openmeteo" : "metno";
  return resp?.aviso_respaldo ? "metno" : "openmeteo";
}

// Pone en `resp` (forma de Open-Meteo Forecast, una coordenada, con
// windspeed_10m/winddirection_10m) el viento de la serie de MET hora a hora.
// Devuelve una copia; nunca toca el original. Sin serie, solo añade
// hourly.fuente_viento con la fuente de lo que ya había.
export function ponerVientoMet(resp, serie, unidad = "kmh") {
  if (!resp || !resp.hourly || !Array.isArray(resp.hourly.time)) return resp;
  const base = fuenteBase(resp);
  const h = resp.hourly;
  const vel = Array.isArray(h.windspeed_10m) ? [...h.windspeed_10m] : h.time.map(() => null);
  const dir = Array.isArray(h.winddirection_10m) ? [...h.winddirection_10m] : h.time.map(() => null);
  const fuente = h.time.map(() => base);
  const factor = FACTOR_VIENTO[unidad] || FACTOR_VIENTO.kmh;
  if (serie) {
    h.time.forEach((t, i) => {
      const ms = msDeEtiqueta(t, resp.utc_offset_seconds);
      const ws = valorSerie(serie, "ws", ms);
      const wd = valorSerie(serie, "wd", ms);
      // Velocidad y dirección van juntas: si falta una, la hora entera sigue
      // con la fuente de antes.
      if (ws === null || wd === null) return;
      vel[i] = Math.round(ws * factor * 10) / 10;
      dir[i] = Math.round(wd);
      fuente[i] = "metno";
    });
  }
  return { ...resp, hourly: { ...h, windspeed_10m: vel, winddirection_10m: dir, fuente_viento: fuente } };
}

// Lee la instantánea; null + motivo si no vale (falta, caducada, error).
export async function leerVientoMet(opciones = {}) {
  try {
    const inst = await leerInstantanea(RUTA_INSTANTANEA_MET, { ...opciones, maxEdadHoras: MAX_EDAD_VIENTO_MET_HORAS });
    if (!inst) return { inst: null, aviso: "instantánea de MET Norway no disponible" };
    return { inst, aviso: null };
  } catch (e) {
    return { inst: null, aviso: `MET Norway no disponible (${String(e?.message || e)})` };
  }
}

// Lista de respuestas de forecast (mismo orden que `spots`) -> la misma lista
// con el viento de MET donde lo hay. `aviso` (o null) explica por qué todo
// quedó en Open-Meteo. Solo lee la instantánea si algún spot puede estar en
// ella (`cubiertos`: slugs que cubre el script; NZ no) y no está apagado.
export async function aplicarVientoMet(spots, vientos, { env = {}, cubiertos = null, unidad = "kmh", leer = leerVientoMet, ...opciones } = {}) {
  const candidatos = spots.some((s) => !cubiertos || cubiertos.has(s.slug));
  if (!vientoMetActivo(env) || !candidatos) {
    return { vientos: vientos.map((v) => ponerVientoMet(v, null, unidad)), aviso: null };
  }
  const { inst, aviso } = await leer({ env, ...opciones });
  const porSlug = new Map((inst?.puntos || []).filter((p) => p && p.tipo === "spot").map((p) => [p.id, p.serie]));
  return {
    vientos: vientos.map((v, i) => ponerVientoMet(v, porSlug.get(spots[i]?.slug) || null, unidad)),
    aviso,
  };
}

// Resumen de la fuente del viento de un spot a partir de sus bloques:
// "metno", "openmeteo" o "metno+openmeteo" (algunas horas de cada).
export function resumenFuenteViento(bloques, porDefecto = "openmeteo") {
  const s = new Set((bloques || []).map((b) => b?.fuenteViento).filter(Boolean));
  if (!s.size) return porDefecto;
  return ["metno", "openmeteo"].filter((f) => s.has(f)).join("+");
}
