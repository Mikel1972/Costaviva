// scripts/marketing/aciertos/datos-acierto.mjs — datos de un acierto SIN
// Open-Meteo (2026-12-21, regla de Mikel «nunca Open-Meteo»).
//
// Deja al lado del acierto (aciertos/datos/<id>-tiempo.json y -marino.json)
// la serie horaria del día con la misma forma que lee serieHoraria() de la
// app, desde las fuentes gratuitas con licencia comercial que ya usa la app:
//   - tiempo: ERA5 (reanálisis de ECMWF / C3S, CC BY 4.0), de los ficheros
//     diarios que deja fuentes-gratuitas.yml en el bucket público
//     (functions/_lib/era5.js, el mismo adaptador que el diario).
//   - marino: Copernicus Marine IBI (análisis horario de oleaje y física),
//     bajado con scripts/fuentes/descargar-ibi.py --desde/--hasta en el
//     workflow acierto-datos.yml (necesita la cuenta de Copernicus) y pasado
//     a la forma de la app con puntoAOpenMeteo de copernicus-mar.js.
// Sin latitud ni longitud en lo que se guarda (la posición está solo en
// CALIBRACION.jsonl).
//
// Uso:
//   node datos-acierto.mjs puntos <acierto.json> <salida.json>   (punto para descargar-ibi.py; no lo imprime)
//   node datos-acierto.mjs tiempo <acierto.json>                 (ERA5, sin cuenta)
//   node datos-acierto.mjs marino <acierto.json> <mar/spots.json> (salida de descargar-ibi.py)
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pedirEra5, ATRIBUCION_ERA5, DOI_ERA5 } from "../../../functions/_lib/era5.js";
import { puntoAOpenMeteo, ATRIBUCION_COPERNICUS } from "../../../functions/_lib/copernicus-mar.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const VARS_TIEMPO = ["windspeed_10m", "winddirection_10m", "pressure_msl", "precipitation"];
export const VARS_MARINO = ["wave_height", "wave_direction", "sea_surface_temperature", "sea_level_height_msl", "swell_wave_height", "swell_wave_period", "swell_wave_direction"];
export const FUENTES_DATOS = {
  tiempo: { fuente: "era5", atribucion: ATRIBUCION_ERA5, doi: DOI_ERA5 },
  marino: { fuente: "copernicus-ibi", atribucion: ATRIBUCION_COPERNICUS, dois: ["10.48670/moi-00025", "10.48670/moi-00027"] },
};

function leerAcierto(ruta) {
  const r = ruta.includes("/") ? ruta : join(__dirname, ruta);
  return { ruta: r, acierto: JSON.parse(readFileSync(r, "utf8")) };
}
async function posicion(acierto) {
  const { posicionDe } = await import("../reel-acierto.mjs");
  return posicionDe(acierto);
}
// Consulta como la de la app: días locales del acierto, zona del acierto.
function consulta(acierto) {
  const v = acierto.datos.ventana;
  return new URLSearchParams({ start_date: v[0], end_date: v[1], timezone: acierto.zona, windspeed_unit: "kmh" });
}
// Sin coordenadas ni campos que no lee la app.
function limpiar(o, tipo, extra = {}) {
  const { latitude, longitude, generationtime_ms, elevation, ...resto } = o;
  return { ...resto, fuente: FUENTES_DATOS[tipo], ...extra };
}
const rutaDatos = (rutaAcierto, acierto, tipo) => join(dirname(rutaAcierto), acierto.datos[tipo]);

async function main() {
  const [modo, fichero, otro] = process.argv.slice(2);
  const { ruta, acierto } = leerAcierto(fichero);
  if (modo === "puntos") {
    const p = await posicion(acierto);
    writeFileSync(otro, JSON.stringify([{ id: acierto.id, tipo: "spot", lat: p.lat, lon: p.lon }]));
    console.log(`Punto del acierto escrito en ${otro}.`);
  } else if (modo === "tiempo") {
    const p = await posicion(acierto);
    const [o] = await pedirEra5([p], consulta(acierto), { hourly: VARS_TIEMPO });
    if (o.aviso) throw new Error(o.aviso);
    const nulos = VARS_TIEMPO.reduce((n, v) => n + o.hourly[v].filter((x) => x === null).length, 0);
    writeFileSync(rutaDatos(ruta, acierto, "tiempo"), JSON.stringify(limpiar(o, "tiempo")) + "\n");
    console.log(`ERA5: ${o.hourly.time.length} horas, ${nulos} valores nulos.`);
  } else if (modo === "marino") {
    const p = await posicion(acierto);
    const snap = JSON.parse(readFileSync(otro, "utf8"));
    const punto = (snap.puntos || []).find((x) => x.id === acierto.id);
    if (!punto) throw new Error("La descarga de IBI no trae el punto del acierto");
    const o = puntoAOpenMeteo(punto, Date.parse(snap.inicio), consulta(acierto), { lat: p.lat, lon: p.lon, hourly: VARS_MARINO });
    const nulos = VARS_MARINO.reduce((n, v) => n + o.hourly[v].filter((x) => x === null).length, 0);
    writeFileSync(rutaDatos(ruta, acierto, "marino"), JSON.stringify(limpiar(o, "marino", { generado_en: snap.generado_en })) + "\n");
    console.log(`IBI: ${o.hourly.time.length} horas, ${nulos} valores nulos.`);
  } else {
    throw new Error("Modo: puntos, tiempo o marino");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
