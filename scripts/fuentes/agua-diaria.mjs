// scripts/fuentes/agua-diaria.mjs
//
// Historia diaria de la temperatura del agua de cada spot, SOLO de Copernicus
// Marine, para el aviso de «ola de calor marina» / «agua más fría de lo
// normal» (assets/js/avisos-agua.js; CLAUDE.md «Avisos del agua»). Sin IA ni
// Open-Meteo. 2026-12-09.
//
// Entrada: la instantánea de mar que acaba de escribir descargar-ibi.py
// (mar/spots.json para España y Portugal, IBI_ANALYSISFORECAST_PHY_005_001;
// mar/nz/spots.json para NZ, GLOBAL_ANALYSISFORECAST_PHY_001_024): columna
// `sst` horaria desde 10 días atrás. De ahí sale la media de cada día UTC ya
// pasado (no el de hoy ni la previsión) con al menos MIN_HORAS horas.
//
// Salida: un fichero por región y mes, con todos los spots:
//   agua-diaria/<region>/<AAAA-MM>.json
//   { v, region, mes, fuentes: { agua: "copernicus-ibi" }, dataset, dois,
//     atribucion, actualizado, spots: { <slug>: [°C del día 1..31 o null] } }
// (~20 kB por mes con los 105 spots). Se fusiona con el que ya hay en Storage:
// un día nuevo pisa al viejo (la pasada más reciente es el mejor análisis) y
// un null nunca borra un valor. Así se queda la historia entera, que también
// usa la matriz de momentos para fechas pasadas.
//
// Uso: node agua-diaria.mjs --spots <dir>/mar/spots.json --region es --salida <dir>
//        [--base-url https://…/fuentes-gratuitas] [--hoy AAAA-MM-DD]
// Luego: node subir-storage.mjs <dir>
// Test: test/agua-diaria.test.js.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

export const MIN_HORAS = 20;
export const BASE_PUBLICA = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas";

const pad = (n) => String(n).padStart(2, "0");

// Medias diarias (día UTC) de la columna sst de cada spot de la instantánea.
// Solo días anteriores a `hoy` (UTC) y con MIN_HORAS horas o más.
// Devuelve Map slug -> Map "AAAA-MM-DD" -> °C (2 decimales).
export function mediasDiarias(instantanea, hoy, { minHoras = MIN_HORAS } = {}) {
  const t0 = Date.parse(instantanea?.inicio || "");
  const out = new Map();
  if (!Number.isFinite(t0)) return out;
  for (const p of instantanea.puntos || []) {
    if ((p.tipo ?? "spot") !== "spot" || !p.id || !Array.isArray(p.sst)) continue;
    const porDia = new Map();
    p.sst.forEach((v, h) => {
      if (v === null || v === undefined || !Number.isFinite(Number(v))) return;
      const dia = new Date(t0 + h * 3600e3).toISOString().slice(0, 10);
      if (dia >= hoy) return;
      const a = porDia.get(dia) || { s: 0, n: 0 };
      a.s += Number(v); a.n++;
      porDia.set(dia, a);
    });
    const dias = new Map();
    for (const [d, a] of porDia) if (a.n >= minHoras) dias.set(d, +(a.s / a.n).toFixed(2));
    if (dias.size) out.set(p.id, dias);
  }
  return out;
}

export function diasDelMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

// Fusiona las medias nuevas en el fichero del mes (o en uno vacío).
export function fusionarMes(anterior, mes, medias, cabecera) {
  const n = diasDelMes(mes);
  const spots = {};
  for (const [slug, arr] of Object.entries(anterior?.spots || {})) {
    if (Array.isArray(arr)) spots[slug] = Array.from({ length: n }, (_, i) => (Number.isFinite(arr[i]) ? arr[i] : null));
  }
  for (const [slug, dias] of medias) {
    for (const [d, v] of dias) {
      if (d.slice(0, 7) !== mes || !Number.isFinite(v)) continue;
      spots[slug] ||= Array(n).fill(null);
      spots[slug][Number(d.slice(8, 10)) - 1] = v;
    }
  }
  return { v: 1, ...cabecera, mes, spots };
}

// Meses ("AAAA-MM") que tocan unas medias.
export function mesesDe(medias) {
  const s = new Set();
  for (const dias of medias.values()) for (const d of dias.keys()) s.add(d.slice(0, 7));
  return [...s].sort();
}

// DOIs del oleaje de la instantánea (IBI y GLOBAL): aquí no se citan, el
// agua sale solo del producto de física (moi-00027 / moi-00016).
const DOIS_OLEAJE = new Set(["10.48670/moi-00025", "10.48670/moi-00017"]);

// Cabecera del fichero a partir de la instantánea. Solo Copernicus: si la
// instantánea no lo es, se para (nunca se guarda agua de otra fuente aquí).
export function cabeceraDe(instantanea, region) {
  const fuente = String(instantanea?.fuente || "");
  if (!/^copernicus/i.test(fuente)) throw new Error(`la instantánea no es de Copernicus Marine (fuente «${fuente}»)`);
  return {
    region,
    fuentes: { agua: fuente },
    dataset: instantanea.datasets?.fisica ?? null,
    dois: (instantanea.dois || []).filter((d) => !DOIS_OLEAJE.has(d)),
    atribucion: instantanea.atribucion || "Generated using E.U. Copernicus Marine Service Information",
    actualizado: new Date().toISOString().slice(0, 19) + "Z",
    prueba: Boolean(instantanea.prueba),
  };
}

// El mes ya guardado. Que no exista (400/404 de Storage) es normal: null.
// Cualquier otro fallo para el job (en rojo) en vez de pisar la historia con
// solo los días nuevos.
export async function leerAnterior(base, region, mes, { pedir = fetchConTiempo } = {}) {
  const r = await pedir(`${base}/agua-diaria/${region}/${mes}.json?v=${Date.now()}`, {}, TIEMPO.lote);
  if (r.status === 400 || r.status === 404) return null;
  if (!r.ok) throw new Error(`Storage HTTP ${r.status} leyendo agua-diaria/${region}/${mes}.json`);
  const j = await r.json();
  if (j?.mes !== mes || typeof j.spots !== "object") throw new Error(`agua-diaria/${region}/${mes}.json no tiene la forma esperada`);
  return j;
}

function arg(nombre, defecto = null) {
  const i = process.argv.indexOf(nombre);
  return i > 0 ? process.argv[i + 1] : defecto;
}

async function main() {
  const rutaSpots = arg("--spots"), region = arg("--region", "es"), salida = arg("--salida");
  const base = arg("--base-url", BASE_PUBLICA).replace(/\/+$/, "");
  const hoy = arg("--hoy", new Date().toISOString().slice(0, 10));
  if (!rutaSpots || !salida || !/^[a-z]{2}$/.test(region)) {
    console.log("::error::Uso: node agua-diaria.mjs --spots <mar/spots.json> --region es|nz --salida <dir>");
    process.exit(1);
  }
  const inst = JSON.parse(readFileSync(rutaSpots, "utf8"));
  const cabecera = cabeceraDe(inst, region);
  const medias = mediasDiarias(inst, hoy);
  const meses = mesesDe(medias);
  if (!medias.size || !meses.length) {
    console.log("::error::la instantánea no tiene ningún día completo de temperatura del agua");
    process.exit(1);
  }
  mkdirSync(join(salida, "agua-diaria", region), { recursive: true });
  for (const mes of meses) {
    const nuevo = fusionarMes(cabecera.prueba ? null : await leerAnterior(base, region, mes), mes, medias, cabecera);
    writeFileSync(join(salida, "agua-diaria", region, `${mes}.json`), JSON.stringify(nuevo));
  }
  const dias = [...new Set([...medias.values()].flatMap((d) => [...d.keys()]))].sort();
  console.log(`Agua diaria (${region}): ${medias.size} spots, días ${dias[0]} .. ${dias.at(-1)}, meses ${meses.join(", ")}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
}
