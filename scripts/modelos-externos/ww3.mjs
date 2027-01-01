// scripts/modelos-externos/ww3.mjs — «lo que ves en Windy/Windguru» (2027-01-01,
// Mikel: «debiéramos compararlo con datos que da Windy, etc.»). Sin IA.
//
// Windy no tiene API gratuita de puntos y no se raspa; Open-Meteo, nunca (regla
// de Mikel 2026-12-14). Los mismos modelos, de su fuente abierta:
//   - NOAA WaveWatch III global 0,5° (la capa «GFS Wave» de Windy/Windguru), por
//     el ERDDAP de PacIOOS (Universidad de Hawái, NOAA IOOS). Licencia: «may be
//     used and redistributed for free» (registrada en datos-robots/fuentes/LICENCIAS.md).
//   - Copernicus MFWAM (Météo-France) ya es nuestro «modelo tal cual».
//   - ECMWF WAM y DWD EWAM/GWAM solo salen en GRIB2: pendiente (LICENCIAS.md).
//
// Dos ficheros en datos-robots/modelos-externos/:
//   ww3-serie.json      por cámara, Hs horaria desde la primera verdad (análisis:
//                       lo que enseñaba el modelo a esa hora, para el benchmark).
//   ww3-previsiones/AAAA-MM-DD.json  la previsión de hoy a 72 h (mismo formato que
//                       oleaje-camaras/pronosticos), para puntuarla por plazo.
// Un INDICIO: nunca entra en la física ni sustituye nada.
// Como mucho una petición por cámara y pasada, con 1,5 s entre peticiones.
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DIR = join(RAIZ, "datos-robots", "modelos-externos");
export const ERDDAP = "https://pae-paha.pacioos.hawaii.edu/erddap/griddap/ww3_global.csv";
export const ATRIBUCION = "NOAA WaveWatch III (PacIOOS ERDDAP)";
export const PAUSA_MS = 1500;
// El ERDDAP de PacIOOS tarda en series largas (la primera pasada pide ~3 meses).
export const TIEMPO_ERDDAP_MS = 2 * TIEMPO.lote;
export const DIAS_PREVISIONES = 60;

// Celda de mar más cercana (WW3 0,5° no da valor en tierra): la de la cámara y,
// si sale vacía, las de alrededor hacia fuera.
export const celdas = (lat, lon) => {
  const r = (x) => Math.round(x * 2) / 2;
  const base = [r(lat), r(lon)];
  const out = [base];
  for (const [a, b] of [[0.5, 0], [0, -0.5], [0, 0.5], [-0.5, 0], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [-0.5, 0.5]]) out.push([base[0] + a, base[1] + b]);
  return out;
};
const lon360 = (lon) => ((lon % 360) + 360) % 360;
export function urlSerie(lat, lon, desde, hasta) {
  const sel = `[(${desde}):1:(${hasta})][(0.0)][(${lat})][(${lon360(lon)})]`;
  return `${ERDDAP}?Thgt${encodeURIComponent(sel)},Tper${encodeURIComponent(sel)},Tdir${encodeURIComponent(sel)}`;
}
// CSV de ERDDAP -> [{ t, hs, periodo, dir }] (las filas sin Hs se quitan).
export function leerCsv(texto) {
  const l = String(texto).trim().split("\n");
  const cab = l[0]?.split(",") || [];
  const i = (n) => cab.indexOf(n);
  return l.slice(2).map((x) => x.split(",")).map((c) => ({ t: c[i("time")], hs: Number(c[i("Thgt")]), periodo: Number(c[i("Tper")]), dir: Number(c[i("Tdir")]) }))
    .filter((f) => Date.parse(f.t) && Number.isFinite(f.hs) && f.hs >= 0);
}
const h2 = (x) => (Number.isFinite(x) ? +x.toFixed(2) : null);

// Serie horaria -> previsión de 72 h desde las 00 UTC de `dia` (formato de pronosticos).
export function previsionDia(filas, dia, generado) {
  const desde = Date.parse(`${dia}T00:00:00Z`);
  const hs = Array(72).fill(null), periodo = Array(72).fill(null), dir = Array(72).fill(null);
  for (const f of filas) {
    const k = Math.round((Date.parse(f.t) - desde) / 3600e3);
    if (k < 0 || k >= 72) continue;
    hs[k] = h2(f.hs); periodo[k] = Number.isFinite(f.periodo) ? +f.periodo.toFixed(1) : null; dir[k] = Number.isFinite(f.dir) ? Math.round(f.dir) : null;
  }
  return { generado, desde: new Date(desde).toISOString(), horas: 72, hs, periodo, dir };
}

async function pedir(url) {
  const r = await fetchConTiempo(url, { headers: { "user-agent": "costaviva-robot-modelos" } }, TIEMPO_ERDDAP_MS);
  if (r.status === 404) return []; // fuera de rango o celda en tierra
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return leerCsv(await r.text());
}
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const ahora = new Date();
  const espuma = join(RAIZ, "datos-robots", "oleaje-camaras", "espuma.jsonl");
  const camaras = {};
  let primera = Infinity;
  for (const linea of readFileSync(espuma, "utf8").split("\n")) {
    if (!linea.trim()) continue;
    let l; try { l = JSON.parse(linea); } catch { continue; }
    const c = l?.marAbierto?.celda;
    if (!l?.camara || !Array.isArray(c)) continue;
    camaras[l.camara] = c;
    primera = Math.min(primera, Date.parse(l.fecha));
  }
  mkdirSync(join(DIR, "ww3-previsiones"), { recursive: true });
  const fSerie = join(DIR, "ww3-serie.json");
  const viejo = existsSync(fSerie) ? JSON.parse(readFileSync(fSerie, "utf8")) : { camaras: {} };
  const dia = ahora.toISOString().slice(0, 10);
  const hasta = new Date(ahora.getTime() + 72 * 3600e3).toISOString().slice(0, 13) + ":00:00Z";
  const serie = { fuente: ATRIBUCION, generado: ahora.toISOString(), camaras: {} };
  const prev = { generado: ahora.toISOString(), fuente: ATRIBUCION, horas: 72, camaras: {} };
  let fallos = 0;
  const cache = new Map();
  for (const [cam, [lat, lon]] of Object.entries(camaras)) {
    const antes = viejo.camaras?.[cam];
    // Solo lo que falta: desde la última hora guardada (menos 6 h) o desde la primera verdad.
    const ultimaGuardada = antes?.t0 ? Date.parse(antes.t0) + (antes.hs.length - 1) * 3600e3 : null;
    const desde = new Date(ultimaGuardada ? ultimaGuardada - 6 * 3600e3 : primera).toISOString().slice(0, 13) + ":00:00Z";
    let filas = [], celda = antes?.celda || null;
    try {
      for (const [la, lo] of celda ? [celda] : celdas(lat, lon)) {
        // Varias cámaras caen en la misma celda: una petición por celda y desde.
        const clave = `${la},${lo},${desde}`;
        if (!cache.has(clave)) { cache.set(clave, await pedir(urlSerie(la, lo, desde, hasta))); await dormir(PAUSA_MS); }
        filas = cache.get(clave);
        if (filas.length) { celda = [la, lo]; break; }
      }
    } catch (e) { fallos++; console.log(`::warning::WW3 ${cam}: ${e.message}`); serie.camaras[cam] = antes; continue; }
    if (!filas.length) { serie.camaras[cam] = antes; continue; }
    // Serie horaria: lo viejo + lo nuevo hasta ahora (lo de después es previsión).
    const mapa = new Map();
    if (antes) antes.hs.forEach((v, k) => mapa.set(Date.parse(antes.t0) + k * 3600e3, v));
    for (const f of filas) { const t = Date.parse(f.t); if (t <= ahora.getTime()) mapa.set(t, h2(f.hs)); }
    const ts = [...mapa.keys()].sort((a, b) => a - b);
    const t0 = ts[0];
    const hs = Array(Math.round((ts.at(-1) - t0) / 3600e3) + 1).fill(null);
    for (const t of ts) hs[Math.round((t - t0) / 3600e3)] = mapa.get(t);
    serie.camaras[cam] = { celda, t0: new Date(t0).toISOString(), hs };
    prev.camaras[cam] = previsionDia(filas, dia, ahora.toISOString());
  }
  writeFileSync(fSerie, JSON.stringify(serie) + "\n");
  const fPrev = join(DIR, "ww3-previsiones", `${dia}.json`);
  if (!existsSync(fPrev) && Object.keys(prev.camaras).length) {
    const out = { generado: prev.generado, desde: `${dia}T00:00:00.000Z`, horas: 72, fuente: ATRIBUCION, camaras: Object.fromEntries(Object.entries(prev.camaras).map(([c, p]) => [c, { hs: p.hs, periodo: p.periodo, dir: p.dir }])) };
    writeFileSync(fPrev, JSON.stringify(out) + "\n");
  }
  const limite = new Date(ahora - DIAS_PREVISIONES * 86400e3).toISOString().slice(0, 10);
  for (const n of readdirSync(join(DIR, "ww3-previsiones"))) if (n.endsWith(".json") && n.slice(0, 10) < limite) unlinkSync(join(DIR, "ww3-previsiones", n));
  console.log(`WW3: ${Object.keys(serie.camaras).length} cámaras, ${fallos} fallos.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
