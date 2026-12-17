// functions/_lib/proxy-meteo.js
// Lista blanca y consulta canónica del proxy público /meteo/<api>
// (functions/meteo/[api].js). Antes vivía en open-meteo.js; desde el
// 2026-12-14 (Mikel: nunca Open-Meteo, su API gratuita es solo no comercial
// y Costaviva cobra) ese módulo ya no existe y el proxy sirve solo fuentes
// libres de uso comercial (MET Norway, ERA5, ECMWF Open Data y Copernicus
// Marine, functions/_lib/fuentes.js). Los nombres de parámetros y variables
// (latitude, hourly=wave_height...) se quedan: son el formato de consulta y
// de respuesta que usa toda la app, no una llamada a nadie.
//
// Sin APIs de Cloudflare (solo depende de assets/js/regiones.js): lo importan
// las Pages Functions, scripts de Node y los tests.

import { ZONAS_HORARIAS } from "../../assets/js/regiones.js";

// ---------------------------------------------------------------------------
// Proxy público /meteo/<api> (functions/meteo/[api].js): validación estricta.
//
// No es un proxy abierto: solo forecast y marine, una sola coordenada (sin
// listas), solo los parámetros y variables que usa la app, y valores con
// formato fijo. Cualquier otra cosa -> 400. Si una pantalla nueva necesita
// otra variable, se añade aquí (y en test/proxy-meteo.test.js).
// ---------------------------------------------------------------------------

export const PROXY_PERMITIDO = {
  forecast: {
    hourly: new Set([
      "windspeed_10m", "winddirection_10m", "wind_speed_10m", "wind_direction_10m",
      "pressure_msl", "cloudcover", "cloud_cover", "precipitation", "temperature_2m",
      // Rachas (2026-12-04, planificador: seguridad para navegar).
      "wind_gusts_10m",
    ]),
    current: new Set(["pressure_msl", "cloud_cover", "cloudcover", "temperature_2m", "windspeed_10m", "winddirection_10m"]),
    // Minutos de caché en el edge. El modelo se actualiza cada pocas horas.
    ttlMin: 30,
  },
  marine: {
    hourly: new Set([
      "wave_height", "wave_period", "wave_direction", "sea_surface_temperature",
      "sea_level_height_msl", "ocean_current_velocity", "ocean_current_direction",
      // Mar de fondo (2026-11-19, assets/js/mar-de-fondo.js): sin ellas el
      // proxy respondía 400 y la ventana, el índice y la hoja se quedaban sin
      // horas en todos los spots.
      "swell_wave_height", "swell_wave_period", "swell_wave_peak_period",
      // Dirección del mar de fondo (2026-12-04, planificador: de proa, de
      // popa o de través respecto al rumbo).
      "swell_wave_direction",
    ]),
    current: new Set(["wave_height", "sea_surface_temperature", "sea_level_height_msl"]),
    ttlMin: 60,
  },
};

// Si toda la consulta es de días ya pasados, el dato no cambia: caché larga.
const TTL_PASADO_MIN = 24 * 60;
// Zonas admitidas: las de las regiones (assets/js/regiones.js) + UTC/GMT.
const UNIDADES_VIENTO = new Set(["kmh", "ms", "kn"]);
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_NUM = /^-?\d{1,3}(\.\d+)?$/;
// Rango: past_days hasta 31; las fechas sueltas se limitan a 31 días de
// ventana para que nadie pida años de golpe.
const MAX_DIAS_VENTANA = 31;

// Redondeo a 0,01° (~1 km): muchos usuarios cerca del mismo punto comparten
// la misma entrada de caché. La rejilla de los modelos es de varios km, así
// que no cambia el dato que se obtiene.
export function redondearCoordenada(v) {
  return (Math.round(Number(v) * 100) / 100).toFixed(2);
}

function hoyUTC() {
  return new Date().toISOString().slice(0, 10);
}

function diasEntre(a, b) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

// Devuelve { ok: true, consulta, ttlSeg } con la consulta canónica (orden fijo,
// coordenadas redondeadas: sirve tal cual como clave de caché), o
// { ok: false, error } si algo no está en la lista blanca.
export function validarConsultaProxy(api, searchParams, { hoy = hoyUTC() } = {}) {
  const reglas = Object.prototype.hasOwnProperty.call(PROXY_PERMITIDO, api) ? PROXY_PERMITIDO[api] : null;
  if (!reglas) return { ok: false, error: `api no permitida: ${api}` };
  const sp = searchParams instanceof URLSearchParams ? searchParams : new URLSearchParams(searchParams);

  const vistos = new Set();
  for (const k of sp.keys()) {
    if (vistos.has(k)) return { ok: false, error: `parámetro repetido: ${k}` };
    vistos.add(k);
  }
  const permitidos = new Set([
    "latitude", "longitude", "timezone", "hourly", "current",
    "forecast_days", "past_days", "start_date", "end_date",
    ...(api === "forecast" ? ["windspeed_unit", "wind_speed_unit"] : []),
  ]);
  for (const k of vistos) {
    if (!permitidos.has(k)) return { ok: false, error: `parámetro no permitido: ${k}` };
  }

  const lat = sp.get("latitude");
  const lon = sp.get("longitude");
  if (!lat || !lon || !RE_NUM.test(lat) || !RE_NUM.test(lon)) {
    return { ok: false, error: "latitude/longitude: un solo número cada una" };
  }
  if (Math.abs(+lat) > 90 || Math.abs(+lon) > 180) return { ok: false, error: "coordenadas fuera de rango" };

  const salida = [
    ["latitude", redondearCoordenada(lat)],
    ["longitude", redondearCoordenada(lon)],
  ];

  for (const tipo of ["hourly", "current"]) {
    const v = sp.get(tipo);
    if (v === null) continue;
    const vars = v.split(",");
    if (!vars.length || vars.length > 10 || vars.some((x) => !reglas[tipo].has(x))) {
      return { ok: false, error: `${tipo}: variable no permitida` };
    }
    salida.push([tipo, [...new Set(vars)].sort().join(",")]);
  }
  if (!sp.has("hourly") && !sp.has("current")) return { ok: false, error: "falta hourly o current" };

  const tz = sp.get("timezone");
  if (tz !== null) {
    if (!ZONAS_HORARIAS.has(tz)) return { ok: false, error: "timezone no permitida" };
    salida.push(["timezone", tz]);
  }

  const fd = sp.get("forecast_days");
  const pd = sp.get("past_days");
  const sd = sp.get("start_date");
  const ed = sp.get("end_date");
  if ((sd !== null || ed !== null) && (fd !== null || pd !== null)) {
    return { ok: false, error: "start_date/end_date no se combinan con forecast_days/past_days" };
  }
  if (fd !== null) {
    if (!/^\d{1,2}$/.test(fd) || +fd < 1 || +fd > 16) return { ok: false, error: "forecast_days: 1-16" };
    salida.push(["forecast_days", String(+fd)]);
  }
  if (pd !== null) {
    if (!/^\d{1,2}$/.test(pd) || +pd > 31) return { ok: false, error: "past_days: 0-31" };
    salida.push(["past_days", String(+pd)]);
  }
  let todoPasado = false;
  if (sd !== null || ed !== null) {
    if (!sd || !ed || !RE_FECHA.test(sd) || !RE_FECHA.test(ed) || isNaN(Date.parse(sd)) || isNaN(Date.parse(ed))) {
      return { ok: false, error: "start_date y end_date: AAAA-MM-DD, los dos" };
    }
    const span = diasEntre(sd, ed);
    if (span < 0 || span > MAX_DIAS_VENTANA) return { ok: false, error: `ventana de fechas: 0-${MAX_DIAS_VENTANA} días` };
    salida.push(["start_date", sd], ["end_date", ed]);
    // Margen de un día: con una zona por delante de UTC (Madrid, Auckland)
    // "ayer" en UTC puede ser todavía hoy en local.
    todoPasado = diasEntre(ed, hoy) >= 2;
  }

  if (api === "forecast") {
    const u = sp.get("wind_speed_unit") ?? sp.get("windspeed_unit");
    if (sp.has("wind_speed_unit") && sp.has("windspeed_unit")) return { ok: false, error: "unidad de viento repetida" };
    if (u !== null) {
      if (!UNIDADES_VIENTO.has(u)) return { ok: false, error: "unidad de viento no permitida" };
      salida.push(["wind_speed_unit", u]);
    }
  }

  const consulta = salida.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const ttlSeg = (todoPasado ? TTL_PASADO_MIN : reglas.ttlMin) * 60;
  return { ok: true, consulta, ttlSeg };
}

// Clave de la Cache API: depende solo de la consulta canónica, nunca de la
// key ni de cabeceras del usuario. Va con el origen propio de la petición
// (la Cache API de Cloudflare solo guarda claves del propio dominio).
export function claveCacheProxy(origen, api, consulta) {
  return `${origen}/meteo/${api}?${consulta}`;
}
