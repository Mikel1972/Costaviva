// functions/luna.js
// Fase y posición de la luna para una ubicación concreta — alcanzable en
// /luna?lat=<lat>&lon=<lon>. Separado de /prevision porque esto cambia
// según dónde esté centrado el mapa en cada momento (no es fijo para toda
// la zona), así que el navegador lo pide aparte cuando el usuario mueve
// el mapa.
//
// Horas de salida/puesta/culminación y fase: Observatorio Naval de EE.UU.
// (aa.usno.navy.mil), API JSON oficial y gratuita. El azimut (por dónde
// sale/se pone) y la altura máxima en el cielo NO están en esa API — la
// página que sí los tiene es HTML pensada para lectura humana, no fiable
// de parsear automáticamente — así que los calculamos nosotros mismos con
// una posición lunar aproximada (fórmula compacta estándar, precisión
// ~0.3-1°, de sobra para saber hacia dónde mirar).

import { desfaseMinutos, fechaLocalISO, zonaPorCoordenadas } from "../assets/js/regiones.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
function rumboDesdeGrados(grados) {
  const idx = Math.round((((grados % 360) + 360) % 360) / 22.5) % 16;
  return RUMBOS[idx];
}

const FASES_LUNA = {
  "New Moon": { es: "Luna nueva", emoji: "🌑" },
  "Waxing Crescent": { es: "Creciente", emoji: "🌒" },
  "First Quarter": { es: "Cuarto creciente", emoji: "🌓" },
  "Waxing Gibbous": { es: "Gibosa creciente", emoji: "🌔" },
  "Full Moon": { es: "Luna llena", emoji: "🌕" },
  "Waning Gibbous": { es: "Gibosa menguante", emoji: "🌖" },
  "Last Quarter": { es: "Cuarto menguante", emoji: "🌗" },
  "Waning Crescent": { es: "Menguante", emoji: "🌘" },
};

function norm360(x) {
  return ((x % 360) + 360) % 360;
}

function fechaJuliana(fecha) {
  return fecha.getTime() / 86400000 + 2440587.5;
}

function posicionEclipticaLuna(jd) {
  const d = jd - 2451545.0;
  const L = norm360(218.316 + 13.176396 * d);
  const M = ((norm360(134.963 + 13.064993 * d)) * Math.PI) / 180;
  const F = ((norm360(93.272 + 13.22935 * d)) * Math.PI) / 180;
  return { lon: norm360(L + 6.289 * Math.sin(M)), lat: 5.128 * Math.sin(F) };
}

function eclipticaAEcuatorial(lonGrados, latGrados) {
  const eps = (23.4397 * Math.PI) / 180;
  const lon = (lonGrados * Math.PI) / 180;
  const lat = (latGrados * Math.PI) / 180;
  const dec = Math.asin(Math.sin(lat) * Math.cos(eps) + Math.cos(lat) * Math.sin(eps) * Math.sin(lon));
  const ra = norm360(
    (Math.atan2(Math.sin(lon) * Math.cos(eps) - Math.tan(lat) * Math.sin(eps), Math.cos(lon)) * 180) / Math.PI
  );
  return { ra, dec: (dec * 180) / Math.PI };
}

function tiempoSiderealGreenwich(jd) {
  const d = jd - 2451545.0;
  return norm360(280.46061837 + 360.98564736629 * d);
}

function altAzLuna(fecha, latObs, lonObs) {
  const jd = fechaJuliana(fecha);
  const { lon, lat } = posicionEclipticaLuna(jd);
  const { ra, dec } = eclipticaAEcuatorial(lon, lat);
  const lst = norm360(tiempoSiderealGreenwich(jd) + lonObs);
  const H = (norm360(lst - ra) * Math.PI) / 180;
  const latR = (latObs * Math.PI) / 180;
  const decR = (dec * Math.PI) / 180;

  const alt = Math.asin(Math.sin(decR) * Math.sin(latR) + Math.cos(decR) * Math.cos(latR) * Math.cos(H));
  let az =
    (Math.acos(
      Math.max(-1, Math.min(1, (Math.sin(decR) - Math.sin(alt) * Math.sin(latR)) / (Math.cos(alt) * Math.cos(latR))))
    ) *
      180) /
    Math.PI;
  if (Math.sin(H) > 0) az = 360 - az;

  return { altitud: +((alt * 180) / Math.PI).toFixed(1), azimut: +az.toFixed(1) };
}

// Fecha de hoy y desfase (horas enteras) en la zona del punto (regiones.js):
// Madrid en la Península, Atlantic/Canary en Canarias, Europe/Lisbon en Portugal,
// Pacific/Auckland en Nueva Zelanda. La USNO devuelve las horas en ese desfase.
function fechaLocalActual(lat, lon) {
  const zona = zonaPorCoordenadas(lat, lon);
  const ahora = Date.now();
  return { fecha: fechaLocalISO(zona, new Date(ahora)), offsetHoras: Math.round(desfaseMinutos(ahora, zona) / 60) };
}

async function fetchJSON(url) {
  const resp = await fetchConTiempo(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" } });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} (${url})`);
  return resp.json();
}

// Longitud eclíptica aparente del sol (fórmula compacta del Almanaque
// Astronómico, ~0.01°): solo para la elongación luna-sol.
function longitudSol(jd) {
  const d = jd - 2451545.0;
  const L0 = norm360(280.46 + 0.9856474 * d);
  const g = (norm360(357.528 + 0.9856003 * d) * Math.PI) / 180;
  return norm360(L0 + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
}

// Fase por la elongación luna-sol (0 = nueva, 180 = llena). Los cuartos y
// las lunas nueva/llena solo con ±3° (≈ 6 h): comparado con la USNO el
// 2026-11-30, con más margen llamaba «cuarto» a días que ella da como gibosa.
export function faseDeElongacion(e) {
  e = norm360(e);
  if (e < 3 || e >= 357) return "New Moon";
  if (e < 87) return "Waxing Crescent";
  if (e < 93) return "First Quarter";
  if (e < 177) return "Waxing Gibbous";
  if (e < 183) return "Full Moon";
  if (e < 267) return "Waning Gibbous";
  if (e < 273) return "Last Quarter";
  return "Waning Crescent";
}

// Respaldo sin red (2026-11-30): la API de la USNO falla a ratos (502 en el
// informe diario) y la luna se quedaba vacía. Mismos campos que la USNO,
// calculados aquí: fase e iluminación por la elongación; salida, puesta y
// culminación buscando cada 5 min cuándo la altura cruza +0,125° (altura
// estándar de la luna) o es máxima en el día local. Precisión: minutos.
export function lunaCalculada(fecha, offsetHoras, lat, lon) {
  const signo = offsetHoras >= 0 ? "+" : "-";
  const inicio = new Date(`${fecha}T00:00:00${signo}${String(Math.abs(offsetHoras)).padStart(2, "0")}:00`).getTime();
  const hhmm = (t) => {
    const local = new Date(t + offsetHoras * 3600000);
    return `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
  };
  const H0 = 0.125, PASO = 5 * 60000;
  let salida = null, puesta = null, maxAlt = -90, tMax = null;
  let prev = altAzLuna(new Date(inicio), lat, lon).altitud;
  for (let t = inicio + PASO; t <= inicio + 86400000; t += PASO) {
    const alt = altAzLuna(new Date(t), lat, lon).altitud;
    if (salida == null && prev < H0 && alt >= H0) salida = t;
    if (puesta == null && prev >= H0 && alt < H0) puesta = t;
    if (alt > maxAlt) { maxAlt = alt; tMax = t; }
    prev = alt;
  }
  const mediodia = inicio + 43200000;
  const jd = fechaJuliana(new Date(mediodia));
  const e = norm360(posicionEclipticaLuna(jd).lon - longitudSol(jd));
  return {
    curphase: faseDeElongacion(e),
    fracillum: Math.round(((1 - Math.cos((e * Math.PI) / 180)) / 2) * 100),
    horaSalida: salida != null ? hhmm(salida) : null,
    horaPuesta: puesta != null ? hhmm(puesta) : null,
    horaCulminacion: maxAlt > H0 && tMax != null ? hhmm(tMax) : null,
  };
}

async function datosLuna(lat, lon) {
  // lat/lon deben ser number (no string) — una resta/suma de grados con un
  // string concatena en vez de sumar y da NaN en todos los cálculos.
  lat = Number(lat);
  lon = Number(lon);
  const { fecha, offsetHoras } = fechaLocalActual(lat, lon);
  let usno = null;
  try {
    usno = await datosUsno(fecha, offsetHoras, lat, lon);
  } catch (e) {
    console.error("[luna] USNO sin respuesta, cálculo propio:", String(e));
  }
  const p = usno || lunaCalculada(fecha, offsetHoras, lat, lon);
  return armarLuna(p, fecha, offsetHoras, lat, lon, usno ? "usno" : "calculo_propio");
}

async function datosUsno(fecha, offsetHoras, lat, lon) {
  const url = `https://aa.usno.navy.mil/api/rstt/oneday?date=${fecha}&coords=${lat.toFixed(4)},${lon.toFixed(4)}&tz=${offsetHoras}`;
  const datos = await fetchJSON(url);
  const p = datos?.properties?.data;
  if (!p) throw new Error("sin datos del Observatorio Naval de EE.UU.");
  const horaDe = (fen) => (p.moondata || []).find((m) => m.phen === fen)?.time || null;
  return {
    curphase: p.curphase,
    fracillum: p.fracillum,
    horaSalida: horaDe("Rise"),
    horaPuesta: horaDe("Set"),
    horaCulminacion: horaDe("Upper Transit") || horaDe("Lower Transit"),
  };
}

function armarLuna(p, fecha, offsetHoras, lat, lon, fuente) {
  const { horaSalida, horaPuesta, horaCulminacion } = p;

  const aFechaHora = (hhmm) => {
    if (!hhmm) return null;
    const signo = offsetHoras >= 0 ? "+" : "-";
    const offsetStr = String(Math.abs(offsetHoras)).padStart(2, "0");
    return new Date(`${fecha}T${hhmm}:00${signo}${offsetStr}:00`);
  };

  const fSalida = aFechaHora(horaSalida);
  const fPuesta = aFechaHora(horaPuesta);
  const fCulminacion = aFechaHora(horaCulminacion);

  const fase = FASES_LUNA[p.curphase] || { es: p.curphase, emoji: "🌙" };

  return {
    fase: fase.es,
    emoji: fase.emoji,
    // La API de la USNO devuelve esto como texto con el símbolo de
    // porcentaje ("2%"), no como número — guardarlo tal cual rompía el
    // insert en salidas_pesca.luna_iluminacion (columna numeric) con
    // "invalid input syntax for type numeric". parseFloat corta en el
    // primer carácter no numérico, así que "2%" -> 2.
    iluminacion: p.fracillum != null ? parseFloat(p.fracillum) : null,
    horaSalida,
    horaPuesta,
    horaCulminacion,
    azimutSalida: fSalida ? altAzLuna(fSalida, lat, lon).azimut : null,
    azimutPuesta: fPuesta ? altAzLuna(fPuesta, lat, lon).azimut : null,
    alturaMaxima: fCulminacion ? altAzLuna(fCulminacion, lat, lon).altitud : null,
    rumboSalida: fSalida ? rumboDesdeGrados(altAzLuna(fSalida, lat, lon).azimut) : null,
    rumboPuesta: fPuesta ? rumboDesdeGrados(altAzLuna(fPuesta, lat, lon).azimut) : null,
    fuente,
  };
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const lat = parseFloat(url.searchParams.get("lat"));
  const lon = parseFloat(url.searchParams.get("lon"));

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return new Response(JSON.stringify({ error: "faltan lat/lon" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  try {
    const luna = await datosLuna(lat, lon);
    return new Response(JSON.stringify(luna, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=900", // 15 min: de sobra para algo que cambia en horas
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }
}
