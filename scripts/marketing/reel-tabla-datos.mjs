// scripts/marketing/reel-tabla-datos.mjs — datos INVENTADOS para pintar la
// /tabla de verdad en el reel «¿Mapa o tabla?» (reel-tabla.mjs, 2026-12-09).
//
// La página (tabla.html + assets/js/tabla*.js) se abre en un Chromium sin red
// (test/navegador/web.mjs) y sus peticiones a /prevision, /meteo/* y al bucket
// público se contestan con esto: series suaves y verosímiles para que los
// colores de la tabla se vean, pero NO son ninguna previsión. Por eso ni el
// vídeo ni el texto del post dicen un solo número de estas series (lo vigila
// test/reel-tabla.test.js). Sin Supabase, sin producción, sin Open-Meteo.
//
// Funciones puras: todo depende de `ahora` (ms) y del spot, nada del reloj.

import { SPOTS_ES } from "../../functions/prevision.js";
import { SPOTS_NZ } from "../../functions/_lib/nz/spots-nz.js";
import { zonaDeSpot } from "../../assets/js/regiones.js";

// Spot de cada idioma: un spot público de la app (su página está en el
// sitemap: /spots/bakio, /pt/spots/peniche, /en/spots/… de Raglan) y un par
// de vecinos para la lista y el mapa. Nunca un sitio secreto ni de un usuario.
// Salen de las listas de la app (SPOTS_ES, SPOTS_NZ; los de NZ por su nombre:
// nada de slugs de NZ escritos a mano, test/nz-region.test.js) y la zona
// horaria, de zonaDeSpot. mar: hacia dónde queda el mar (encuadre del mapa).
const ELEGIDOS = {
  es: { lista: SPOTS_ES, campo: "slug", spot: "bakio", vecinos: ["mundaka", "plentzia", "lekeitio"], region: null, mar: "N" },
  en: { lista: SPOTS_NZ, campo: "nombre", spot: "Raglan", vecinos: ["Kawhia"], region: "nz", mar: "O" },
  pt: { lista: SPOTS_ES, campo: "slug", spot: "peniche", vecinos: ["nazare", "ericeira"], region: null, mar: "O" },
};
function spotDe(lista, campo, valor) {
  const s = lista.find((x) => x[campo] === valor);
  if (!s) throw new Error(`No existe el spot ${valor}`);
  return { slug: s.slug, nombre: s.nombre, lat: s.lat, lon: s.lon };
}
export const SPOTS_REEL = Object.fromEntries(Object.entries(ELEGIDOS).map(([idioma, e]) => {
  const spot = spotDe(e.lista, e.campo, e.spot);
  const original = e.lista.find((x) => x.slug === spot.slug);
  return [idioma, { ...spot, zona: zonaDeSpot(original), region: e.region, mar: e.mar, vecinos: e.vecinos.map((v) => spotDe(e.lista, e.campo, v)) }];
}));

const H = 3600e3;
// «2026-12-09T14:00» en la hora local de la zona (como Open-Meteo con timezone).
export const etiquetaLocal = (ms, zona) => new Date(ms).toLocaleString("sv-SE", { timeZone: zona }).replace(" ", "T").slice(0, 13) + ":00";
export const hoyLocal = (ms, zona) => new Date(ms).toLocaleString("sv-SE", { timeZone: zona }).slice(0, 10);

// Una pequeña semilla por spot para que Bakio, Raglan y Peniche no tengan la
// misma curva.
const semilla = (slug) => [...slug].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 997;

// Serie horaria inventada, de 5 días antes a 8 después de `ahora`, con las
// variables que pide la tabla (MARINO y ATMOSFERA de tabla-vista.js). Un
// temporal que entra y sale a lo largo de la semana: así la tabla enseña
// verdes, ámbares y rojos (lo que el reel quiere enseñar es el degradado).
export function serieMeteo(url, { ahora, zona }) {
  const u = new URL(url, "https://x");
  const vars = (u.searchParams.get("hourly") || "").split(",").filter(Boolean);
  const lat = Number(u.searchParams.get("latitude")) || 0;
  const lon = Number(u.searchParams.get("longitude")) || 0;
  const f = semilla(`${lat.toFixed(2)}${lon.toFixed(2)}`) * 40;
  const t0 = Math.floor(ahora / H) * H - 5 * 24 * H;
  const time = [];
  for (let h = 0; h < 24 * 13; h++) time.push(etiquetaLocal(t0 + h * H, zona));
  const s = (i, p, a = 1, d = 0) => Math.sin((2 * Math.PI * (i + d + f)) / p) * a;
  // Temporal: un frente que entra mañana (i = 120 es «ahora»; pico a ~+26 h)
  // y otro más flojo hacia el día 5, para que al desplazarse por las horas
  // se vea el paso de verde a ámbar y rojo y vuelta.
  const temporal = (i) => Math.exp(-(((i - 146) / 14) ** 2)) + 0.6 * Math.exp(-(((i - 240) / 18) ** 2));
  const gen = {
    wave_height: (i) => +Math.max(0.3, 0.9 + s(i, 40, 0.35) + 2.6 * temporal(i)).toFixed(2),
    wave_direction: (i) => Math.round(310 + s(i, 30, 15)),
    wave_period: (i) => +(8.5 + s(i, 50, 1.5) + 4 * temporal(i)).toFixed(1),
    swell_wave_height: (i) => +Math.max(0.2, 0.7 + s(i, 60, 0.3) + 2.0 * temporal(i - 6)).toFixed(2),
    swell_wave_period: (i) => +(10 + 3 * temporal(i - 6) + s(i, 70, 1)).toFixed(1),
    swell_wave_direction: () => 310,
    sea_surface_temperature: (i) => +(14.2 + s(i, 24, 0.15) - 0.4 * temporal(i)).toFixed(1),
    // En NZ la app no tiene marea por horas (CLAUDE.md, «Límites conocidos»
    // de la tabla): no se inventa una.
    sea_level_height_msl: (i) => (String(zona).startsWith("Pacific/") ? null : +(1.5 * s(i, 12.42)).toFixed(2)),
    ocean_current_velocity: (i) => +(0.6 + s(i, 12.42, 0.4)).toFixed(2),
    ocean_current_direction: (i) => Math.round(90 + s(i, 12.42, 80)),
    windspeed_10m: (i) => +Math.max(2, 9 + s(i, 24, 5, -4) + 30 * temporal(i + 4)).toFixed(1),
    winddirection_10m: (i) => Math.round(220 + s(i, 48, 50) + 60 * temporal(i)),
    wind_gusts_10m: (i) => +Math.max(5, 16 + s(i, 24, 7, -4) + 45 * temporal(i + 4)).toFixed(1),
    pressure_msl: (i) => +(1019 - 16 * temporal(i + 6) + s(i, 90, 3)).toFixed(1),
    precipitation: (i) => +(temporal(i + 2) > 0.45 ? 1.2 * temporal(i + 2) : 0).toFixed(1),
    cloudcover: (i) => Math.round(Math.min(100, Math.max(0, 35 + s(i, 30, 30) + 70 * temporal(i + 2)))),
    temperature_2m: (i) => +(13 + s(i, 24, 3, -6) - 2 * temporal(i)).toFixed(1),
  };
  const hourly = { time };
  for (const v of vars) hourly[v] = time.map((_, i) => (gen[v] ? gen[v](i) : null));
  return { hourly, fuentes_datos: ["metno", "ecmwf", "copernicus"] };
}

// /prevision: el spot del reel y un par de vecinos (todos spots públicos).
export function prevision(spot, { ahora }) {
  const lista = [spot, ...spot.vecinos].map((s) => ({ slug: s.slug, nombre: s.nombre, lat: s.lat, lon: s.lon, zona: spot.zona }));
  // Cámara «en vivo» solo si el spot tiene cámara de verdad en la app (Bakio sí).
  const camaras = spot.slug === "bakio" ? { bakio: { sinSenal: false, motivo: "ok", comprobadoEn: new Date(ahora).toISOString() } } : {};
  return { spots: lista, camaras, fuentesDatos: ["metno", "ecmwf", "copernicus"] };
}

// Clorofila suave (capa del satélite) alrededor del spot.
export function capaClorofila(spot, { ahora }) {
  const filas = 20, columnas = 30;
  const b = Math.round(((Math.log10(0.6) + 2) * 254) / 4);
  return {
    capa: "clorofila", fecha: hoyLocal(ahora, spot.zona), doi: "10.48670/moi-00288",
    norte: spot.lat + 0.5, sur: spot.lat - 0.5, oeste: spot.lon - 0.75, este: spot.lon + 0.75, paso: 0.05, filas, columnas,
    escala: { tipo: "log10", min: -2, max: 2 }, datos: Buffer.from(new Uint8Array(filas * columnas).fill(b)).toString("base64"),
  };
}

// Simulaciones por variable (forma de scripts/simulaciones/simular.mjs): la
// clorofila y el agua frente a lo normal de los días siguientes.
export function simulacion(spot, { ahora }) {
  const hoy = hoyLocal(ahora, spot.zona);
  const dia = (n) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const dias = {};
  for (let n = 0; n <= 9; n++) {
    dias[dia(n)] = {
      anomalia: { valor: +(0.4 - 0.15 * n).toFixed(2), publicable: false }, racha: { valor: "normal", dias: 0, publicable: false },
      frente: { valor: 10 + 3 * n, publicable: false },
      ...(n <= 7 ? { clorofila: { valor: +(0.6 + 0.25 * n).toFixed(2), nivel: "moderada", publicable: false } } : {}),
    };
  }
  return {
    v: 1, region: spot.region || "es", fecha: hoy, etiqueta: "predicción", atribucion: "Generated using E.U. Copernicus Marine Service Information",
    atribucion_extra: [], dois: ["10.48670/moi-00027", "10.48670/moi-00288"], variables: { frente: { max_km: 50 } }, spots: { [spot.slug]: { dias } },
  };
}
