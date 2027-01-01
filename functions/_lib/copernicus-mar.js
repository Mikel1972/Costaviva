// functions/_lib/copernicus-mar.js
// Adaptador del modelo IBI de Copernicus Marine a la forma de Open-Meteo
// Marine (2026-10-08). Fuente gratuita y válida para uso comercial (licencia
// de Copernicus Marine, cláusula 2.2: "for any purpose", sin coste), con
// atribución obligatoria y visible (cláusula 2.4). Ver CLAUDE.md, "Fuentes
// gratuitas".
//
// Los datos NO se piden en vivo: scripts/fuentes/descargar-ibi.py (workflow
// fuentes-gratuitas.yml, con la cuenta de Copernicus) los descarga una o dos
// veces al día y deja en Supabase Storage:
//   mar/spots.json            todos los SPOTS (y las boyas, para la comparativa)
//   mar/celdas/<k>.json       celdas de mar de TODA la franja costera de
//                             España y Portugal (~20 km mar adentro, una
//                             celda cada ~8 km, la más pegada a la costa),
//                             por cajas de 0,5° (k = floor(lat*2)_floor(lon*2)),
//                             para las ubicaciones personalizadas (fase 2)
// Formato de cada fichero:
//   { v: 1, fuente: "copernicus-ibi", generado_en, inicio (ISO UTC), horas,
//     puntos: [{ id, tipo, lat, lon, wh, wd, wp, wpp, sst, sl, cv, cd }] }
// Columnas por hora desde `inicio` (UTC), ya en las unidades de Open-Meteo:
//   wh  wave_height              VHM0 (m)
//   wd  wave_direction           VMDR (° de donde viene)
//   wp  wave_period              VTM10 (s, periodo medio)
//   wpp wave_peak_period         VTPK (s, periodo de pico; el que dan las boyas, Tp)
//   sst sea_surface_temperature  thetao de superficie (°C)
//   sl  sea_level_height_msl     zos (m, sobre el geoide, CON marea)
//   cv  ocean_current_velocity   |uo,vo| (km/h, como Open-Meteo)
//   cd  ocean_current_direction  hacia donde va (°, como Open-Meteo)
//   swh swell_wave_height        VHM0_SW1 (m, primer tren de mar de fondo)
//   swp swell_wave_period        VTM01_SW1 (s, periodo medio del mar de fondo)
//   swd swell_wave_direction     VMDR_SW1 (° de donde viene)
//   (swell_wave_peak_period: Copernicus no lo da; sale null)
// Nueva Zelanda (2026-12-05): mismo formato con Copernicus GLOBAL (oleaje
// GLO WAV cada 3 h, pasado a horario en el script; física GLO PHY horaria,
// SIN marea: la marea de NZ es de LINZ) en mar/nz/spots.json y en las mismas
// cajas mar/celdas/<k>.json (latitudes negativas, no se pisan con España).
// La forma de la respuesta y las etiquetas de hora salen de eje-horario.js,
// idénticas a Open-Meteo. Las horas fuera de lo descargado salen null.

import { ejeHorario, ventanaDeConsulta, etiquetaConDesfase, horaUTC, HORA_MS } from "./eje-horario.js";
import { leerInstantanea, distanciaKm, mismoPunto, regionInstantanea } from "./instantaneas.js";

export const ATRIBUCION_COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";
// IBI oleaje y física (España y Portugal) y GLOBAL oleaje y física (NZ).
export const DOIS_COPERNICUS = ["10.48670/moi-00025", "10.48670/moi-00027", "10.48670/moi-00017", "10.48670/moi-00016"];
export const ATRIBUCION_COPERNICUS_HTML =
  'Datos de mar: <a href="https://marine.copernicus.eu/" target="_blank" rel="noopener">Generated using E.U. Copernicus Marine Service Information</a>; ' +
  DOIS_COPERNICUS.map((d) => `<a href="https://doi.org/${d}" target="_blank" rel="noopener">${d}</a>`).join(", ");

const VARIABLES = {
  wave_height: { col: "wh", unidad: "m" },
  wave_direction: { col: "wd", unidad: "°" },
  wave_period: { col: "wp", unidad: "s" },
  wave_peak_period: { col: "wpp", unidad: "s" },
  sea_surface_temperature: { col: "sst", unidad: "°C" },
  sea_level_height_msl: { col: "sl", unidad: "m" },
  ocean_current_velocity: { col: "cv", unidad: "km/h" },
  ocean_current_direction: { col: "cd", unidad: "°" },
  swell_wave_height: { col: "swh", unidad: "m" },
  swell_wave_period: { col: "swp", unidad: "s" },
  swell_wave_direction: { col: "swd", unidad: "°" },
  // Sin columna: Copernicus no da el periodo de pico del mar de fondo.
  swell_wave_peak_period: { col: null, unidad: "s" },
};
export const VARIABLES_COPERNICUS = new Set(Object.keys(VARIABLES).filter((v) => VARIABLES[v].col));

// Instantánea de spots de cada región: España y Portugal (IBI), NZ (GLOBAL)
// o Florida (GLOBAL, 2026-12-24; región oculta, la sube el robot solo con
// la variable USA_ACTIVO del repo).
export function rutaSpotsMar(coords) {
  const r = regionInstantanea(coords);
  return r === "es" ? "mar/spots.json" : `mar/${r}/spots.json`;
}

// Distancia máxima a una celda de mar para dar dato a un punto suelto. Con
// la franja costera (una celda cada ~8 km) cualquier punto de costa tiene
// una a pocos km; 20 km deja margen para rías y puntos marcados tierra
// adentro, y más lejos ya no sería el mar de ese punto.
export const MAX_KM_CELDA = 20;
// Margen de búsqueda en grados (0,2° ≈ 22 km en latitud). Con cajas de 0,5°
// lee como mucho 4 ficheros.
const MARGEN_CAJAS = 0.2;

export function claveCaja(lat, lon) {
  return `${Math.floor(lat * 2)}_${Math.floor(lon * 2)}`;
}

// Cajas de 0,5° a menos de MARGEN_CAJAS del punto (como mucho 4).
export function cajasCercanas(lat, lon) {
  const m = MARGEN_CAJAS;
  const claves = new Set();
  for (const dl of [-m, 0, m]) for (const dn of [-m, 0, m]) claves.add(claveCaja(lat + dl, lon + dn));
  return [...claves];
}

function valor(punto, inicio, col, ms) {
  if (!col) return null;
  const i = Math.round((ms - inicio) / HORA_MS);
  const arr = punto?.[col];
  if (!arr || i < 0 || i >= arr.length) return null;
  const v = arr[i];
  return v === undefined ? null : v;
}

// Un punto de la instantánea + consulta -> forma de Open-Meteo Marine.
export function puntoAOpenMeteo(punto, inicio, sp, { lat, lon, hourly = [], current = [], ahora = Date.now() } = {}) {
  const eje = ejeHorario(ventanaDeConsulta(sp), ahora);
  const salida = {
    latitude: Number(punto?.lat ?? lat),
    longitude: Number(punto?.lon ?? lon),
    generationtime_ms: 0,
    utc_offset_seconds: eje.utc_offset_seconds,
    timezone: eje.timezone,
    timezone_abbreviation: eje.timezone_abbreviation,
    elevation: 0,
  };
  if (hourly.length) {
    salida.hourly_units = { time: "iso8601" };
    salida.hourly = { time: eje.horas.map((h) => h.etiqueta) };
    for (const v of hourly) {
      const def = VARIABLES[v];
      salida.hourly_units[v] = def ? def.unidad : "";
      salida.hourly[v] = eje.horas.map((h) => (def && punto ? valor(punto, inicio, def.col, h.ms) : null));
    }
  }
  if (current.length) {
    const ms = horaUTC(ahora);
    salida.current_units = { time: "iso8601", interval: "seconds" };
    salida.current = { time: etiquetaConDesfase(ms, eje.utc_offset_seconds), interval: 3600 };
    for (const v of current) {
      const def = VARIABLES[v];
      salida.current_units[v] = def ? def.unidad : "";
      salida.current[v] = def && punto ? valor(punto, inicio, def.col, ms) : null;
    }
  }
  return salida;
}

// Celda de mar más cercana en las cajas de alrededor del punto (la que esté
// a menos distancia de verdad, haversine; no la primera que aparezca).
//
// Primero solo la caja del punto (2026-12-12, límite de CPU del plan
// gratis): si su celda más cercana está más cerca que cualquier punto de
// fuera de la caja (cotaFueraDeCaja, con 1 km de margen), las demás no
// pueden mejorarla y no se leen; si no, se leen y se elige entre todas.
//
// Índice + un fichero por celda (2026-12-14, egress de Supabase): leer la
// caja entera (0,2-0,8 MB, ~11 celdas de 504 h) para servir UNA celda era el
// mayor gasto del bucket (~560 MB/día: los buscadores renderizan las páginas
// de spots desde ~55 centros de datos y cada centro baja cada caja una vez
// por versión). Ahora se lee el índice de la caja (mar/celdas-i/<k>.json,
// solo coordenadas, ~0,3 KB, sin fecha: no cambia de un día a otro y se
// revalida con 304) y luego solo la celda elegida, comprimida en el bucket
// (mar/punto/<lat>_<lon>.json.gz, ~6 KB). ~40 veces menos bytes por lectura.
// Si el índice o la celda aún no existen (antes de la primera pasada del
// robot con este formato), se lee la caja como antes.
export const rutaIndiceCaja = (k) => `mar/celdas-i/${k}.json`;
export const rutaPuntoCelda = (lat, lon) => `mar/punto/${lat}_${lon}.json`;

export async function celdaCercana(lat, lon, opciones) {
  const propia = claveCaja(lat, lon);
  const otras = cajasCercanas(lat, lon).filter((k) => k !== propia);
  const indiceDe = (k) => leerInstantanea(rutaIndiceCaja(k), { ...opciones, maxEdadHoras: Infinity }).catch(() => null);
  const deLaPropia = await indiceDe(propia);
  if (!deLaPropia) return celdaCercanaPorCajas(lat, lon, propia, otras, opciones);
  const enLaPropia = mejorCelda(lat, lon, [indiceComoPuntos(deLaPropia)]);
  let elegida = enLaPropia;
  if (!(enLaPropia && enLaPropia.d <= cotaFueraDeCaja(lat, lon) - 1)) {
    const indices = await Promise.all(otras.map(indiceDe));
    // Una caja vecina sin índice puede ser solo que no tiene celdas (no
    // existe) o que aún no hay índices: la caja entera, como antes.
    const vecinas = await Promise.all(otras.map((k, i) => (indices[i] ? indiceComoPuntos(indices[i]) : leerCaja(k, opciones))));
    elegida = mejorCelda(lat, lon, [indiceComoPuntos(deLaPropia), ...vecinas]);
  }
  if (!elegida) return null;
  if (elegida.inicio) return elegida; // vino de una caja entera
  const { lat: la, lon: lo } = elegida.punto;
  const fichero = await leerInstantanea(rutaPuntoCelda(la, lo), opciones).catch((e) => {
    if (e?.codigo === "caducada") throw e;
    return null;
  });
  const punto = fichero?.puntos?.[0];
  if (punto) return { d: elegida.d, punto, inicio: Date.parse(fichero.inicio) };
  // Sin el fichero de la celda: la caja entera de esa celda.
  const caja = await leerCaja(claveCaja(la, lo), opciones);
  const p = caja?.puntos?.find((x) => x.lat === la && x.lon === lo);
  return p ? { d: elegida.d, punto: p, inicio: Date.parse(caja.inicio) } : null;
}

function leerCaja(k, opciones) {
  return leerInstantanea(`mar/celdas/${k}.json`, opciones);
}

// Índice { v, puntos: [[lat, lon], ...] } -> forma de una caja, sin series.
function indiceComoPuntos(indice) {
  return { puntos: (indice.puntos || []).map(([la, lo]) => ({ lat: la, lon: lo })) };
}

// Formato anterior: cajas enteras (0,2-0,8 MB cada una).
async function celdaCercanaPorCajas(lat, lon, propia, otras, opciones) {
  const deLaPropia = await leerCaja(propia, opciones);
  const enLaPropia = mejorCelda(lat, lon, [deLaPropia]);
  if (enLaPropia && enLaPropia.d <= cotaFueraDeCaja(lat, lon) - 1) return enLaPropia;
  const ficheros = await Promise.all(otras.map((k) => leerCaja(k, opciones)));
  return mejorCelda(lat, lon, [deLaPropia, ...ficheros]);
}

function mejorCelda(lat, lon, ficheros) {
  let mejor = null;
  for (const f of ficheros) {
    if (!f) continue;
    for (const p of f.puntos || []) {
      const d = distanciaKm(lat, lon, p.lat, p.lon);
      if (d <= MAX_KM_CELDA && (!mejor || d < mejor.d)) mejor = { d, punto: p, inicio: f.inicio ? Date.parse(f.inicio) : 0 };
    }
  }
  return mejor;
}

// Distancia mínima (km, haversine) del punto a cualquier punto fuera de su
// caja de 0,5°: al paralelo o al meridiano del borde más cercano.
export function cotaFueraDeCaja(lat, lon) {
  const R = 6371;
  const rad = Math.PI / 180;
  const lat0 = Math.floor(lat * 2) / 2;
  const lon0 = Math.floor(lon * 2) / 2;
  const dLat = Math.min(lat - lat0, lat0 + 0.5 - lat) * rad * R;
  const dLon = Math.min(lon - lon0, lon0 + 0.5 - lon) * rad;
  const aMeridiano = R * Math.asin(Math.min(1, Math.cos(lat * rad) * Math.sin(dLon)));
  return Math.min(dLat, aMeridiano);
}

// Resuelve cada coordenada pedida a un punto de la instantánea.
// coords: [{ lat, lon }]. Devuelve [{ punto, inicio } | null].
export async function resolverPuntosMar(coords, opciones = {}) {
  if (coords.length === 1) {
    const c = await celdaCercana(coords[0].lat, coords[0].lon, opciones);
    if (c) return [c];
  }
  const spots = await leerInstantanea(rutaSpotsMar(coords), opciones);
  const inicioSpots = spots ? Date.parse(spots.inicio) : null;
  const salida = [];
  let sueltos = 0;
  for (const c of coords) {
    const p = spots?.puntos?.find((x) => mismoPunto(x, c));
    if (p) { salida.push({ punto: p, inicio: inicioSpots }); continue; }
    // Coordenada que no es un spot: celdas, con tope para no disparar
    // subrequests (límite de 50 por invocación en Pages Functions).
    if (sueltos < 5) {
      sueltos++;
      salida.push(await celdaCercana(c.lat, c.lon, opciones));
    } else {
      salida.push(null);
    }
  }
  return salida;
}

// Punto de entrada del dispatcher (fuentes.js): mismas coordenadas, mismo
// orden y misma forma (objeto o array) que devolvería Open-Meteo.
export async function pedirCopernicusMar(coords, sp, { hourly = [], current = [], ahora = Date.now(), ...opciones } = {}) {
  const resueltos = await resolverPuntosMar(coords, { ...opciones, ahora });
  return coords.map((c, i) => {
    const r = resueltos[i];
    const o = puntoAOpenMeteo(r?.punto || null, r?.inicio ?? 0, sp, { lat: c.lat, lon: c.lon, hourly, current, ahora });
    if (!r) o.aviso = `sin celda de mar de Copernicus a menos de ${MAX_KM_CELDA} km`;
    return o;
  });
}
