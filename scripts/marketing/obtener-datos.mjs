// scripts/marketing/obtener-datos.mjs
// Datos REALES de un spot para las piezas de Instagram (2026-10-08): los
// mismos endpoints públicos que usa la app, sin sesión. Todo lo que no llegue
// se deja fuera de la pieza en vez de inventarlo.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SPOTS } from "../../functions/prevision.js";
import { serieHoraria } from "../../assets/js/condiciones-salida.js";
import { resumenDelDia, tarjetasCondiciones, bboxMercator } from "./pieza-datos.mjs";
import { mareaSpotNZ } from "../../functions/_lib/nz/mareas-linz.js";
import { aniosNecesarios } from "../../functions/_lib/nz/prevision-nz.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

const RAIZ_REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const BASE_URL = "https://costaviva.org";

export function leerEspecies() {
  return JSON.parse(readFileSync(join(RAIZ_REPO, "assets/datos/especies.json"), "utf8"));
}

// Hora actual de Madrid como "AAAA-MM-DDTHH:00", el formato de Open-Meteo.
// Hora de Madrid a propósito (ZONA_NEGOCIO): el marketing es de España y todo él (calendario, serie del spot, horas del post) va en hora de España.
export function ahoraMadridISO(fecha = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(fecha).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:00`;
}
// Hora de Madrid a propósito (ZONA_NEGOCIO), ver ahoraMadridISO.
export function fechaLegible(fecha = new Date()) {
  const dia = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "short" }).format(fecha);
  const hora = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(fecha);
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1).replace(".", "")}<br>${hora}`;
}

async function json(url) {
  const r = await fetchConTiempo(url, {}, TIEMPO.lote);
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  return r.json();
}

// `region` "nz" (2026-10-11, piezas de NZ): /prevision?region=nz.
export async function previsionDeSpot(slug, region = "es") {
  const datos = await json(`${BASE_URL}/prevision${region === "nz" ? "?region=nz" : ""}`);
  const spot = datos.spots.find((s) => s.slug === slug);
  if (!spot || spot.error || !spot.bloques?.length) throw new Error(`/prevision no trae datos de "${slug}"`);
  return { spot, fuentes: datos.fuentesDatos || ["openmeteo"] };
}

// Mismo cálculo que la ficha de la app: serie horaria de /meteo + índice.
// `zona`: la de la hora de publicación (NZ: Pacific/Auckland, la del spot).
// `dias`: días de previsión (2 por defecto; el reel del finde pide 4 para
// llegar al sábado desde el jueves).
export async function resumenDeSpot(slug, especiesDatos, ahoraISO = ahoraMadridISO(), zona = null, dias = 2) {
  const s = SPOTS.find((x) => x.slug === slug);
  // Hora de Madrid a propósito (ZONA_NEGOCIO) si no se dice otra: casa con ahoraISO, que es la hora de publicación en España.
  const coord = `latitude=${s.lat}&longitude=${s.lon}&timezone=${encodeURIComponent(zona || "Europe/Madrid")}`;
  const [marino, tiempo] = await Promise.all([
    json(`${BASE_URL}/meteo/marine?${coord}&past_days=1&forecast_days=${dias}&hourly=wave_height,wave_direction,sea_surface_temperature,sea_level_height_msl`),
    json(`${BASE_URL}/meteo/forecast?${coord}&past_days=5&forecast_days=${dias}&hourly=windspeed_10m,winddirection_10m,pressure_msl,precipitation&windspeed_unit=kmh`),
  ]);
  const horas = serieHoraria(marino, tiempo);
  return { resumen: resumenDelDia(especiesDatos, horas, { lat: s.lat, lon: s.lon, ahoraISO }), horas };
}

// Recorte de batimetría EMODnet (WMS público: Fees None, AccessConstraints
// None en su GetCapabilities) alrededor del spot, como data: URL.
export async function mapaDeSpot(slug, ancho = 1080, alto = 670) {
  const s = SPOTS.find((x) => x.slug === slug);
  const b = bboxMercator(s.lat, s.lon, 60, alto / ancho);
  const url = "https://ows.emodnet-bathymetry.eu/wms?service=WMS&version=1.1.1&request=GetMap&layers=emodnet:mean_atlas_land&styles=&format=image/png"
    + `&srs=EPSG:3857&bbox=${b.minx},${b.miny},${b.maxx},${b.maxy}&width=${ancho}&height=${alto}`;
  try {
    const r = await fetchConTiempo(url, {}, TIEMPO.lote);
    if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/")) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    return { imagen: `data:image/png;base64,${buf.toString("base64")}`, ancho, alto, bbox: b, fx: (b.x - b.minx) / (b.maxx - b.minx), fy: (b.maxy - b.y) / (b.maxy - b.miny) };
  } catch (e) {
    console.warn(`Sin minimapa de EMODnet (${e.message}); la pieza sale sin él.`);
    return null;
  }
}

// Viento de la hora actual en rejilla (bandas U/V), para las partículas.
// `objetivoISO` (2026-10-09): para un reel preparado la víspera, la rejilla
// de la hora de publicación si viene entre las próximas 24 h; si no, ahora.
export async function vientoDeSpot(slug, objetivoISO = null) {
  const s = SPOTS.find((x) => x.slug === slug);
  try {
    const d = await json(`${BASE_URL}/viento-campo?bbox=${s.lat - 1},${s.lon - 1},${s.lat + 1},${s.lon + 1}`);
    // { bbox, snapshots: [{ hora, data: [U, V] }] }, la primera es "ahora".
    const snaps = d.snapshots || [];
    const elegido = (objetivoISO && snaps.find((x) => String(x.hora || "").slice(0, 13) === objetivoISO.slice(0, 13))) || snaps[0];
    const [u, v] = elegido?.data || [];
    if (!u?.header || !v?.data) throw new Error("formato inesperado");
    return { u: { header: u.header, data: u.data }, v: { header: v.header, data: v.data } };
  } catch (e) {
    console.warn(`Sin viento animado (${e.message}).`);
    return null;
  }
}

// Marea de LINZ de un spot de NZ en un instante (la hora de publicación),
// con los mismos ficheros que sirve la web (datos/nz/), leídos del repo.
export function mareaNZ(slug, instante) {
  const spot = SPOTS.find((x) => x.slug === slug);
  try {
    const leer = (f) => JSON.parse(readFileSync(join(RAIZ_REPO, "datos", "nz", f), "utf8"));
    const anios = aniosNecesarios(instante.getTime()).map((y) => { try { return leer(`linz-mareas-${y}.json`); } catch { return null; } }).filter(Boolean);
    return mareaSpotNZ(spot, leer("linz-puertos.json"), anios, instante.getTime());
  } catch (e) {
    console.warn(`Sin marea de LINZ para ${slug} (${e.message}).`);
    return null;
  }
}

export function nombreSpot(slug) {
  return SPOTS.find((x) => x.slug === slug)?.nombre || slug;
}
export function datosTarjetas(spot) {
  return tarjetasCondiciones(spot.bloques[0], spot.marea);
}
export const FUENTES_TEXTO = "Datos: MET Norway (CC BY 4.0) · E.U. Copernicus Marine Service<br>Batimetría: EMODnet Bathymetry";
