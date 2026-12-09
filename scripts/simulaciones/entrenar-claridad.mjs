// scripts/simulaciones/entrenar-claridad.mjs
//
// Aprende a prever la claridad del agua de las cámaras (la clase de
// clasificarTurbidez: muy turbia / turbia / no turbia, relativa a los 90 días
// del propio spot) para hoy y los 3 días siguientes. Sin IA: regresión
// logística ordinal escrita a mano (logica.mjs) con 8 números explicables.
// CLAUDE.md «Simulaciones por variable» (2026-12-09).
//
// Datos (todo público y de uso comercial permitido; nada de Open-Meteo):
//   - clase de cada día: tabla pública turbidez_historico (clave publicable)
//   - oleaje: el análisis horario de IBI en la celda de cada cámara, que
//     baja historico-claridad.py justo antes (no se guarda: se vuelve a bajar)
//   - lluvia, viento y nubes: ERA5 ya guardado en el bucket
//     (pasado/<fecha>/<caja>.json, CC BY 4.0) y, después del último día de
//     ERA5, el pasado de MET Norway (atmosfera/pasado/es/<fecha>-spots.json)
//   - rumbo de la costa: assets/datos/tierra/es.geojson (OpenStreetMap)
//
// Validación: origen rodante semanal. Para cada semana se entrena SOLO con
// lo que se sabía el día de emisión y se compara con la persistencia (la
// clase de la última lectura) y con «turbia» (lo normal). Con el oleaje y la
// lluvia analizados (no los previstos): es una cota optimista; la evaluación
// diaria de simular.mjs la sustituye en cuanto hay pares de verdad.
//
// Uso: node entrenar-claridad.mjs --oleaje claridad-oleaje.json [--turbidez filas.json]
//        [--salida datos-robots/simulaciones/modelo-claridad.json]
//      node entrenar-claridad.mjs --listar-spots   (spots con lecturas, separados por comas)

import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as L from "./logica.mjs";
import { SPOTS_ES } from "../../functions/prevision.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { SUPABASE_PUBLISHABLE_KEY } from "../../assets/js/supabase-publica.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const BASE = "https://imncbmizxkorotpeisic.supabase.co";
export const BASE_FUENTES = `${BASE}/storage/v1/object/public/fuentes-gratuitas`;
export const LEADS = [0, 1, 2, 3];

function arg(n, d = null) { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; }

export async function leerTurbidez({ desde = "2026-01-01", pedir = fetchConTiempo } = {}) {
  const filas = [];
  for (let pag = 0; pag < 20; pag++) {
    const url = `${BASE}/rest/v1/turbidez_historico?select=spot_slug,fecha,saturacion_media&fecha=gte.${desde}&order=fecha.asc,spot_slug.asc&limit=1000&offset=${pag * 1000}`;
    const r = await pedir(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } }, TIEMPO.lote);
    if (!r.ok) throw new Error(`turbidez_historico HTTP ${r.status}`);
    const lote = await r.json();
    filas.push(...lote);
    if (lote.length < 1000) break;
  }
  return filas;
}

// Un fichero del bucket: null si no existe (400/404). Otro fallo se
// reintenta y, si sigue, para (no se entrena con huecos por un corte de red).
async function json(url, pedir = fetchConTiempo) {
  for (let i = 1; ; i++) {
    try {
      const r = await pedir(url, {}, TIEMPO.lote);
      if (r.status === 400 || r.status === 404) return null;
      if (r.ok) return await r.json();
      throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      if (i >= 3) throw new Error(`${url}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 2000 * i));
    }
  }
}

// Atmósfera pasada de cada spot por día: ERA5 (hasta su último día) y MET
// Norway después. Map slug -> Map fecha -> { pr, ws, wd, c } (24 h).
export async function atmosferaPasada(spots, desde, hasta, { pedir = fetchConTiempo, log = () => {} } = {}) {
  const indice = await json(`${BASE_FUENTES}/pasado/indice.json`, pedir);
  const era5 = new Set(indice?.fechas || []);
  const out = new Map(spots.map((s) => [s.slug, new Map()]));
  const cajas = [...new Set(spots.map((s) => `${Math.floor(s.lat)}_${Math.floor(s.lon)}`))];
  for (let d = desde; d <= hasta; d = L.sumarDias(d, 1)) {
    if (era5.has(d)) {
      const porCaja = new Map();
      await Promise.all(cajas.map(async (c) => porCaja.set(c, await json(`${BASE_FUENTES}/pasado/${d}/${c}.json`, pedir))));
      for (const s of spots) {
        const f = porCaja.get(`${Math.floor(s.lat)}_${Math.floor(s.lon)}`);
        const p = L.puntoCercano(f?.puntos, s.lat, s.lon);
        if (p) out.get(s.slug).set(d, { pr: p.pr, ws: p.ws, wd: p.wd, c: p.c });
      }
    } else {
      const f = await json(`${BASE_FUENTES}/atmosfera/pasado/es/${d}-spots.json`, pedir);
      for (const p of f?.puntos || []) if (out.has(p.id)) out.get(p.id).set(d, { pr: p.pr, ws: p.ws, wd: p.wd, c: p.c });
    }
  }
  log(`atmósfera pasada: ${desde}..${hasta} (ERA5 hasta ${indice?.era5t_hasta ?? "?"})`);
  return out;
}

// Filas de entrenamiento de un lead: { slug, fecha (objetivo), emision, x, y, persistencia }.
export function filasClaridad({ lecturas, oleaje, atm, rumbos, medianas, lead }) {
  const filas = [];
  for (const [slug, lect] of lecturas) {
    const ola = oleaje.spots?.[slug];
    const a = atm.get(slug);
    if (!ola || !a || !a.size || !(medianas[slug] > 0)) continue;
    const fechasAtm = [...a.keys()].sort();
    const serieA = L.unirDias(a, fechasAtm[0], fechasAtm.at(-1));
    const serieO = { inicio: Date.parse(oleaje.inicio), hs: ola.hs, tp: ola.tp };
    for (const fecha of lect.keys()) {
      const pos = L.posicionTurbidez(lect, fecha);
      if (pos === null) continue;
      const emision = L.sumarDias(fecha, -lead);
      // A la hora del robot (~06 UTC) la lectura de hoy (11 UTC) aún no existe.
      const ult = L.ultimaPosicion(lect, L.sumarDias(emision, -1));
      if (!ult) continue;
      const x = L.forzantesClaridad(serieO, serieA, fecha, { olaMediana: medianas[slug], mar: rumbos[slug] ?? 0, posicionUltima: ult.posicion });
      if (!x) continue;
      filas.push({ slug, fecha, emision, x, y: L.claseDePosicion(pos), persistencia: L.claseDePosicion(ult.posicion) });
    }
  }
  return filas.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Origen rodante semanal. Devuelve { pares, rps: { modelo, persistencia, normal }, acierto }.
export function backtestClaridad(filas, lead, { semanas = 7, minEntreno = 200 } = {}) {
  const fechas = [...new Set(filas.map((f) => f.fecha))].sort();
  const pares = [];
  const rpsM = [], rpsP = [], rpsC = [];
  if (fechas.length < 30) return { pares, rps: null };
  for (let O = L.sumarDias(fechas[0], 28); O <= fechas.at(-1); O = L.sumarDias(O, semanas)) {
    const fin = L.sumarDias(O, semanas);
    const entreno = filas.filter((f) => f.fecha < L.sumarDias(O, -lead));
    const prueba = filas.filter((f) => f.fecha >= O && f.fecha < fin);
    if (entreno.length < minEntreno || !prueba.length) continue;
    const m = L.ajustarOrdinal(entreno.map((f) => f.x), entreno.map((f) => f.y));
    const frec = [0, 1, 2].map((k) => entreno.filter((f) => f.y === k).length / entreno.length);
    for (const f of prueba) {
      const p = L.probOrdinal(m, f.x);
      pares.push({ f: L.claseEsperada(p), p: f.persistencia, c: 1, o: f.y, fecha: f.emision });
      rpsM.push(L.rps(p, f.y));
      rpsP.push(L.rps([0, 1, 2].map((k) => (k === f.persistencia ? 1 : 0)), f.y));
      rpsC.push(L.rps(frec, f.y));
    }
  }
  const med = (v) => (v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4) : null);
  const acierto = (k) => (pares.length ? +(pares.filter((x) => x[k] === x.o).length / pares.length).toFixed(3) : null);
  return { pares, rps: { modelo: med(rpsM), persistencia: med(rpsP), normal: med(rpsC) }, acierto: { modelo: acierto("f"), persistencia: acierto("p"), normal: acierto("c") } };
}

export async function entrenar({ oleaje, filasTurbidez, geo, spots, atm, log = console.log }) {
  const lecturas = L.lecturasPorSpot(filasTurbidez);
  const rumbos = {}, medianas = {};
  for (const s of spots) {
    if (!lecturas.has(s.slug) || !oleaje.spots?.[s.slug]) continue;
    rumbos[s.slug] = L.rumboMar(geo, s.lat, s.lon);
    medianas[s.slug] = L.mediana(oleaje.spots[s.slug].hs);
  }
  const fechas = [...new Set(filasTurbidez.map((f) => String(f.fecha)))].sort();
  const modelo = {
    v: 1,
    entrenado_en: new Date().toISOString().slice(0, 19) + "Z",
    metodo: "ordinal",
    descripcion: "Regresión logística ordinal (odds proporcionales) sobre la clase de la cámara del día objetivo, con la última clase conocida, el oleaje (relativo a la mediana del spot), el periodo, la lluvia de 24 y 72 h, el viento hacia tierra y las nubes del mediodía.",
    clases: L.CLASES_CLARIDAD,
    caracteristicas: L.CARACTERISTICAS_CLARIDAD,
    fuentes: {
      clase: "turbidez_historico (cámaras, saturación relativa a los 90 días del spot)",
      oleaje: `${oleaje.dataset} (Copernicus Marine, ${(oleaje.dois || []).join(", ")})`,
      atmosfera_entrenamiento: "ERA5 (C3S, CC BY 4.0, DOI 10.24381/cds.adbb2d47) y pasado de MET Norway",
      atmosfera_prevision: "MET Norway Locationforecast (CC BY 4.0)",
      costa: "OpenStreetMap (ODbL), assets/datos/tierra/es.geojson",
    },
    datos: { desde: fechas[0], hasta: fechas.at(-1), lecturas: filasTurbidez.length, spots: Object.keys(medianas).length },
    rumbo_mar: rumbos,
    ola_mediana: Object.fromEntries(Object.entries(medianas).map(([k, v]) => [k, +v.toFixed(2)])),
    por_lead: {},
  };
  for (const lead of LEADS) {
    const filas = filasClaridad({ lecturas, oleaje, atm, rumbos, medianas, lead });
    const bt = backtestClaridad(filas, lead);
    const resumen = L.resumirPares(bt.pares, (a, b) => Math.abs(a - b), { conSigno: false });
    const m = filas.length >= 200 ? L.ajustarOrdinal(filas.map((f) => f.x), filas.map((f) => f.y)) : null;
    modelo.por_lead[lead] = { filas: filas.length, ...(m || {}), backtest: { ...resumen, rps: bt.rps, acierto: bt.acierto, tipo: "retrospectiva" } };
    log(`claridad lead ${lead}: ${filas.length} filas; backtest n=${resumen.n} fechas=${resumen.fechas} error=${resumen.error} persistencia=${resumen.error_persistencia} normal=${resumen.error_normal} habilidad=${resumen.habilidad} publicable=${resumen.publicable}; RPS ${JSON.stringify(bt.rps)}; acierto ${JSON.stringify(bt.acierto)}`);
  }
  return modelo;
}

async function main() {
  if (process.argv.includes("--listar-spots")) {
    const filas = await leerTurbidez();
    process.stdout.write([...new Set(filas.map((f) => f.spot_slug))].sort().join(",") + "\n");
    return;
  }
  const rutaOla = arg("--oleaje");
  if (!rutaOla) throw new Error("falta --oleaje (historico-claridad.py)");
  const salida = arg("--salida", join(RAIZ, "datos-robots", "simulaciones", "modelo-claridad.json"));
  const oleaje = JSON.parse(readFileSync(rutaOla, "utf8"));
  const filasTurbidez = arg("--turbidez") ? JSON.parse(readFileSync(arg("--turbidez"), "utf8")) : await leerTurbidez();
  const geo = JSON.parse(readFileSync(join(RAIZ, "assets", "datos", "tierra", "es.geojson"), "utf8"));
  const slugs = new Set(filasTurbidez.map((f) => f.spot_slug));
  const spots = SPOTS_ES.filter((s) => slugs.has(s.slug));
  const fechas = [...new Set(filasTurbidez.map((f) => String(f.fecha)))].sort();
  const atm = await atmosferaPasada(spots, L.sumarDias(fechas[0], -4), fechas.at(-1), { log: console.log });
  const modelo = await entrenar({ oleaje, filasTurbidez, geo, spots, atm });
  writeFileSync(salida, JSON.stringify(modelo, null, 1) + "\n");
  console.log(`Modelo de claridad -> ${salida}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
}
