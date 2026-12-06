// functions/_lib/rachas-ecmwf.js
// Rachas de viento a 10 m (wind_gusts_10m) desde ECMWF Open Data
// (2026-12-06, pedido de Mikel). Desde la PR #773 las rachas salían null:
// MET Norway solo las da en Escandinavia y Open-Meteo no se puede usar sin
// plan comercial.
//
// Lee la instantánea que deja scripts/fuentes/descargar-rachas-ecmwf.py
// (fuentes-gratuitas.yml, parte `rachas`, dos veces al día) en el bucket
// público: atmosfera/rachas-es.json (España y Portugal) y
// atmosfera/rachas-nz.json (Nueva Zelanda). Celdas de 0,25° alrededor de los
// spots, valores cada 3 h (m/s x 10).
//
// Datos: modelo IFS de ECMWF, parámetro 10fg (pasos 3-90: racha máxima de
// la hora anterior, como wind_gusts_10m de Open-Meteo) y 10fg3 (pasos
// 93-144: de las 3 h anteriores). Licencia CC BY 4.0 + ECMWF Terms of Use:
// uso comercial permitido con atribución («ECMWF Open Data (CC BY 4.0)»).
//
// Reglas (las mismas que el resto de fuentes libres: nunca se inventa):
//   - Entre dos pasos de 3 h, interpolación lineal; fuera del primero o del
//     último, o con uno de los dos a null: null. Nunca se extrapola.
//   - En el espacio, bilineal entre las 4 celdas; si alguna es de mar, solo
//     con las de mar (esquinasUsadas); si falta alguna, con las que haya
//     (pesos renormalizados); sin ninguna (punto lejos de los spots): null.
//   - Instantánea que falta, caducada (MAX_EDAD_HORAS de instantaneas.js) o
//     ilegible: todo null y la petición sigue (las rachas no tumban la
//     previsión del resto de variables).

import { ejeHorario, ventanaDeConsulta, etiquetaConDesfase, horaUTC, HORA_MS } from "./eje-horario.js";
import { leerInstantanea } from "./instantaneas.js";
import { FACTOR_VIENTO, UNIDAD_VIENTO } from "./met-norway.js";

export const ATRIBUCION_ECMWF = "Rachas: ECMWF Open Data (CC BY 4.0)";
export const ATRIBUCION_ECMWF_HTML =
  'Rachas: <a href="https://www.ecmwf.int/en/forecasts/datasets/open-data" target="_blank" rel="noopener">ECMWF Open Data</a> ' +
  '(<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)';

// Variables que salen de aquí (fuentes.js las manda a "ecmwf").
export const VARIABLES_ECMWF = new Set(["wind_gusts_10m"]);

export function rutaRachas(coords) {
  return coords.length && coords.every((c) => c.lat < 0) ? "atmosfera/rachas-nz.json" : "atmosfera/rachas-es.json";
}

const normLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
// Misma clave que clave() de descargar-rachas-ecmwf.py (cuartos de grado).
export function claveCelda(qa, qo) {
  const o = ((((qo + 720) % 1440) + 1440) % 1440) - 720;
  return `${(qa / 4 + 0).toFixed(2)}_${(o / 4 + 0).toFixed(2)}`;
}

// Racha (m/s) de una celda a la hora `ms`, interpolada en el tiempo entre
// los dos pasos de 3 h que la rodean. null fuera de rango o sin dato.
export function valorCeldaEn(inst, serie, ms) {
  if (!serie) return null;
  const inicio = Date.parse(inst.inicio);
  const paso = (inst.paso_horas || 3) * HORA_MS;
  const k = (ms - inicio) / paso;
  const n = Math.min(inst.n ?? serie.length, serie.length);
  if (!Number.isFinite(k) || k < 0 || k > n - 1) return null;
  const k0 = Math.floor(k);
  const f = k - k0;
  const a = serie[k0];
  if (a === null || a === undefined) return null;
  if (f === 0) return a / (inst.escala || 10);
  const b = serie[k0 + 1];
  if (b === null || b === undefined) return null;
  return (a + (b - a) * f) / (inst.escala || 10);
}

// Las 4 celdas de la rejilla alrededor de un punto y su peso bilineal.
export function esquinas(lat, lon) {
  const la = lat * 4;
  const lo = normLon(lon) * 4;
  const qa = Math.floor(la);
  const qo = Math.floor(lo);
  const fy = la - qa;
  const fx = lo - qo;
  return [
    { k: claveCelda(qa, qo), w: (1 - fy) * (1 - fx) },
    { k: claveCelda(qa, qo + 1), w: (1 - fy) * fx },
    { k: claveCelda(qa + 1, qo), w: fy * (1 - fx) },
    { k: claveCelda(qa + 1, qo + 1), w: fy * fx },
  ];
}

// Celdas de tierra de la instantánea (lsm >= 0,5), como Set y una sola vez.
const tierras = new WeakMap();
function tierraDe(inst) {
  let t = tierras.get(inst);
  if (!t) { t = new Set(inst.tierra || []); tierras.set(inst, t); }
  return t;
}

// Las esquinas que se usan para un punto: las guardadas y, si alguna es de
// mar, solo las de mar. En la costa la racha de una celda de tierra es mucho
// menor que la del mar de al lado (comprobado el 2026-12-06 en Cádiz y
// Getaria: con tierra en la mezcla salían rachas por debajo del viento
// medio de MET); los spots son de costa y se pesca en el agua.
export function esquinasUsadas(inst, lat, lon) {
  const guardadas = esquinas(lat, lon).filter(({ k }) => inst.celdas[k]);
  const tierra = tierraDe(inst);
  const mar = guardadas.filter(({ k }) => !tierra.has(k));
  return mar.length ? mar : guardadas;
}

// Racha (m/s) en un punto y una hora, o null.
export function rachaEn(inst, lat, lon, ms) {
  if (!inst?.celdas) return null;
  let suma = 0;
  let pesos = 0;
  let alguna = false;
  for (const { k, w } of esquinasUsadas(inst, lat, lon)) {
    const serie = inst.celdas[k];
    alguna = true;
    const v = valorCeldaEn(inst, serie, ms);
    // Con la celda guardada pero sin dato a esa hora, no se rellena con las
    // otras: la hora sale null (mismo criterio que el tiempo).
    if (v === null) return null;
    suma += v * w;
    pesos += w;
  }
  if (!alguna) return null;
  if (pesos <= 0) return null;
  return suma / pesos;
}

const red1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);

// Lee la instantánea de la zona; null (sin lanzar) si falta o no vale.
export async function leerRachas(coords, opciones = {}) {
  const ruta = rutaRachas(coords);
  try {
    const inst = await leerInstantanea(ruta, opciones);
    if (!inst || inst.fuente !== "ecmwf" || !inst.celdas) return { inst: null, aviso: `rachas de ECMWF no disponibles (${ruta})` };
    return { inst, aviso: null };
  } catch (e) {
    return { inst: null, aviso: `rachas de ECMWF no disponibles: ${String(e?.message || e)}` };
  }
}

// Una salida con la forma de Open-Meteo Forecast por coordenada, solo con
// las variables de `hourly`/`current` (todas de VARIABLES_ECMWF). Devuelve
// { lista, conDatos }: conDatos = false si no había instantánea (entonces
// fuentes.js no cita a ECMWF).
export async function pedirRachasEcmwf(coords, sp, { hourly = [], current = [], ahora = Date.now(), ...opciones } = {}) {
  const { inst, aviso } = await leerRachas(coords, { ...opciones, ahora });
  if (aviso) console.warn(aviso);
  const eje = ejeHorario(ventanaDeConsulta(sp), ahora);
  const unidad = sp.get("wind_speed_unit") || sp.get("windspeed_unit") || "kmh";
  const uv = FACTOR_VIENTO[unidad] ? unidad : "kmh";
  const factor = FACTOR_VIENTO[uv];
  const valor = (c, ms) => {
    const v = inst ? rachaEn(inst, c.lat, c.lon, ms) : null;
    return v === null ? null : red1(v * factor);
  };
  const lista = coords.map((c) => {
    const o = {
      latitude: c.lat, longitude: c.lon, generationtime_ms: 0,
      utc_offset_seconds: eje.utc_offset_seconds, timezone: eje.timezone,
      timezone_abbreviation: eje.timezone_abbreviation, elevation: null,
    };
    if (hourly.length) {
      o.hourly_units = { time: "iso8601" };
      o.hourly = { time: eje.horas.map((h) => h.etiqueta) };
      for (const v of hourly) {
        o.hourly_units[v] = UNIDAD_VIENTO[uv];
        o.hourly[v] = eje.horas.map((h) => valor(c, h.ms));
      }
    }
    if (current.length) {
      const ms = horaUTC(ahora);
      o.current_units = { time: "iso8601", interval: "seconds" };
      o.current = { time: etiquetaConDesfase(ms, eje.utc_offset_seconds), interval: 3600 };
      for (const v of current) {
        o.current_units[v] = UNIDAD_VIENTO[uv];
        o.current[v] = valor(c, ms);
      }
    }
    return o;
  });
  return { lista, conDatos: Boolean(inst) };
}
