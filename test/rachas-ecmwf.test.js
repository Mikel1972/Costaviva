// Rachas de viento de ECMWF Open Data (2026-12-06): functions/_lib/rachas-ecmwf.js
// y su paso por pedirDatosMeteo (proxy /meteo/forecast, /prevision con
// varios puntos y planificador). Sin red: bucket simulado.
//   - Claves de celda iguales a las de descargar-rachas-ecmwf.py.
//   - Entre pasos de 3 h, lineal; fuera de rango o con hueco, null (nunca
//     se extrapola). En el espacio, bilineal, solo con mar si lo hay.
//   - Sin instantánea (o caducada): rachas null, el resto de variables
//     sigue y no se cita a ECMWF.

import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  claveCelda, valorCeldaEn, esquinas, esquinasUsadas, rachaEn, rutaRachas, pedirRachasEcmwf,
} from "../functions/_lib/rachas-ecmwf.js";
import { pedirDatosMeteo, fuenteDeVariable, ATRIBUCIONES_HTML } from "../functions/_lib/fuentes.js";
import { vaciarMemoriaInstantaneas, ttlEdge } from "../functions/_lib/instantaneas.js";
import { onRequestGet as proxy } from "../functions/meteo/[api].js";
import { SPOTS_ES } from "../functions/prevision.js";
import { SPOTS_NZ } from "../functions/_lib/nz/spots-nz.js";
import { etiquetaConDesfase } from "../functions/_lib/eje-horario.js";

const HORA = 3600e3;
const MET_VIVO = JSON.parse(readFileSync(new URL("./fixtures/metno-locationforecast.json", import.meta.url), "utf8"));
const AHORA = Date.now();
const INICIO = Math.floor(AHORA / (3 * HORA)) * 3 * HORA - 6 * HORA; // múltiplo de 3 h UTC, 6 h antes

// Instantánea con la forma de descargar-rachas-ecmwf.py: todas las celdas
// alrededor de los puntos dados, racha 10 m/s + k (m/s x 10 en el JSON).
function instRachas(puntos, { n = 40, valor = (k) => 100 + 10 * k, tierra = [] } = {}) {
  const celdas = {};
  for (const p of puntos) {
    const qa = Math.floor(p.lat * 4);
    const qo = Math.floor(p.lon * 4);
    for (let da = -2; da <= 3; da++) for (let d = -2; d <= 3; d++) celdas[claveCelda(qa + da, qo + d)] = Array.from({ length: n }, (_, k) => valor(k));
  }
  return {
    v: 1, fuente: "ecmwf", ejecucion: new Date(INICIO - 3 * HORA).toISOString(), generado_en: new Date(AHORA - 2 * HORA).toISOString(),
    inicio: new Date(INICIO).toISOString(), paso_horas: 3, n, escala: 10, unidad: "m/s", rejilla: { paso: 0.25 }, celdas, tierra,
  };
}

// --- Bucket simulado ----------------------------------------------------------
const serieMet = () => {
  const n = 96;
  const col = (v) => Array.from({ length: n }, () => v);
  return { inicio: Math.floor(AHORA / HORA) * HORA - 2 * HORA, horas: n, p: col(1015), t: col(14), c: col(50), ws: col(5), wd: col(270), pr: col(0) };
};
const instMet = (spots) => ({ generado_en: new Date(AHORA - HORA).toISOString(), rejilla: { paso: 1, cajas: [] }, puntos: spots.map((s) => ({ id: s.slug, tipo: "spot", lat: s.lat, lon: s.lon, serie: serieMet() })) });
let BUCKET = {};
const pedidas = [];
const fetchOriginal = globalThis.fetch;
const cachesOriginal = globalThis.caches;
after(() => {
  globalThis.fetch = fetchOriginal;
  if (cachesOriginal === undefined) delete globalThis.caches;
  else globalThis.caches = cachesOriginal;
});
beforeEach(() => {
  vaciarMemoriaInstantaneas();
  pedidas.length = 0;
  BUCKET = {
    "atmosfera/todos.json": instMet(SPOTS_ES),
    "atmosfera/nz.json": instMet(SPOTS_NZ),
    "atmosfera/rachas-es.json": instRachas(SPOTS_ES),
    "atmosfera/rachas-nz.json": instRachas(SPOTS_NZ, { valor: () => 200 }),
  };
  const guardado = new Map();
  globalThis.caches = { default: { match: async (k) => guardado.get(k.url)?.clone(), put: async (k, r) => { guardado.set(k.url, r.clone()); } } };
  globalThis.fetch = async (url) => {
    const u = String(url);
    pedidas.push(u);
    const m = u.match(/\/fuentes-gratuitas\/([^?]+)/);
    if (m) return BUCKET[m[1]] ? new Response(JSON.stringify(BUCKET[m[1]])) : new Response("{}", { status: 400 });
    if (/open-meteo\.com/.test(u)) throw new Error("no se llama a Open-Meteo");
    if (u.startsWith("https://api.met.no/")) return new Response(JSON.stringify(MET_VIVO));
    return new Response("{}", { status: 404 });
  };
});

// --- Funciones puras ----------------------------------------------------------

test("claves de celda: iguales que clave() del script de Python (cuartos de grado)", () => {
  // Las mismas que comprueba test/rachas_ecmwf_test.py.
  assert.equal(claveCelda(173, -12), "43.25_-3.00");
  assert.equal(claveCelda(0, 0), "0.00_0.00");
  assert.equal(claveCelda(-1, -1), "-0.25_-0.25");
  assert.equal(claveCelda(-140, 719), "-35.00_179.75");
  assert.equal(claveCelda(-140, 720), "-35.00_-180.00"); // el antimeridiano da la vuelta
  assert.deepEqual(esquinas(43.3, -2.2).map((e) => e.k), ["43.25_-2.25", "43.25_-2.00", "43.50_-2.25", "43.50_-2.00"]);
  const pesos = esquinas(43.3, -2.2).reduce((a, e) => a + e.w, 0);
  assert.ok(Math.abs(pesos - 1) < 1e-9);
  assert.equal(rutaRachas([{ lat: -36, lon: 174 }]), "atmosfera/rachas-nz.json");
  assert.equal(rutaRachas([{ lat: 43, lon: -2 }]), "atmosfera/rachas-es.json");
  assert.equal(ttlEdge("atmosfera/rachas-es.json"), 3600);
});

test("tiempo: valor exacto en los pasos, lineal entre dos, null fuera o con hueco", () => {
  const inst = { inicio: "2026-12-06T03:00:00Z", paso_horas: 3, n: 4, escala: 10 };
  const t0 = Date.parse(inst.inicio);
  const serie = [100, 160, null, 130];
  assert.equal(valorCeldaEn(inst, serie, t0), 10);
  assert.equal(valorCeldaEn(inst, serie, t0 + HORA), 12);
  assert.equal(valorCeldaEn(inst, serie, t0 + 2 * HORA), 14);
  assert.equal(valorCeldaEn(inst, serie, t0 + 3 * HORA), 16);
  assert.equal(valorCeldaEn(inst, serie, t0 + 4 * HORA), null, "hueco a un lado");
  assert.equal(valorCeldaEn(inst, serie, t0 + 9 * HORA), 13, "último paso");
  assert.equal(valorCeldaEn(inst, serie, t0 + 10 * HORA), null, "después del último: no se extrapola");
  assert.equal(valorCeldaEn(inst, serie, t0 - HORA), null, "antes del primero: no se extrapola");
  assert.equal(valorCeldaEn(inst, null, t0), null);
});

test("espacio: bilineal, y en la costa solo con las celdas de mar", () => {
  const t0 = Date.parse("2026-12-06T03:00:00Z");
  const inst = {
    inicio: "2026-12-06T03:00:00Z", paso_horas: 3, n: 1, escala: 10,
    celdas: { "43.25_-2.25": [100], "43.25_-2.00": [200], "43.50_-2.25": [300], "43.50_-2.00": [400] },
  };
  // En el centro de la celda: media de las 4.
  assert.ok(Math.abs(rachaEn(inst, 43.375, -2.125, t0) - 25) < 1e-9);
  // En la esquina SO: esa celda.
  assert.ok(Math.abs(rachaEn(inst, 43.25, -2.25, t0) - 10) < 1e-9);
  // Con tierra: las de mar solas (pesos renormalizados).
  const conTierra = { ...inst, tierra: ["43.25_-2.25", "43.25_-2.00"] };
  assert.deepEqual(esquinasUsadas(conTierra, 43.375, -2.125).map((e) => e.k), ["43.50_-2.25", "43.50_-2.00"]);
  assert.ok(Math.abs(rachaEn(conTierra, 43.375, -2.125, t0) - 35) < 1e-9);
  // Todo tierra: las cuatro.
  const todoTierra = { ...inst, tierra: Object.keys(inst.celdas) };
  assert.ok(Math.abs(rachaEn(todoTierra, 43.375, -2.125, t0) - 25) < 1e-9);
  // Lejos de las celdas guardadas: null.
  assert.equal(rachaEn(inst, 40, -10, t0), null);
  // Una celda con hueco a esa hora: null, no se rellena con las otras.
  const conHueco = { ...inst, celdas: { ...inst.celdas, "43.50_-2.00": [null] } };
  assert.equal(rachaEn(conHueco, 43.375, -2.125, t0), null);
});

// --- Por pedirDatosMeteo / el proxy ------------------------------------------

test("fuente: las rachas van a ECMWF siempre (nunca Open-Meteo)", () => {
  assert.equal(fuenteDeVariable("forecast", "wind_gusts_10m", {}), "ecmwf");
  assert.equal(fuenteDeVariable("forecast", "windspeed_10m", {}), "metno");
  assert.equal(fuenteDeVariable("forecast", "wind_gusts_10m", { OPEN_METEO_API_KEY: "k" }), "ecmwf"); // nunca Open-Meteo
  assert.match(ATRIBUCIONES_HTML.ecmwf, /ECMWF Open Data.*CC BY 4\.0/);
});

test("proxy /meteo/forecast con un spot: rachas de ECMWF en km/h, con la forma de siempre y la atribución", async () => {
  const s = SPOTS_ES.find((x) => x.slug === "bakio");
  const url = `https://costaviva.org/meteo/forecast?latitude=${s.lat}&longitude=${s.lon}&hourly=windspeed_10m,wind_gusts_10m&timezone=Europe%2FMadrid&past_days=1&forecast_days=3&windspeed_unit=kmh`;
  const r = await proxy({ request: new Request(url), env: {}, params: { api: "forecast" }, waitUntil: () => {} });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.hourly.time.length, 96);
  assert.equal(d.hourly.wind_gusts_10m.length, 96);
  assert.equal(d.hourly_units.wind_gusts_10m, "km/h");
  assert.ok(d.fuentes_datos.includes("ecmwf") && d.fuentes_datos.includes("metno"));
  assert.equal(d.fuentes_variables.wind_gusts_10m, "ecmwf");
  // La hora de INICIO: 10 m/s = 36 km/h; 1 h después, 10,33 m/s = 37,2 km/h.
  const i0 = d.hourly.time.indexOf(etiquetaConDesfase(INICIO, d.utc_offset_seconds));
  assert.ok(i0 > 0);
  assert.equal(d.hourly.wind_gusts_10m[i0], 36);
  assert.equal(d.hourly.wind_gusts_10m[i0 + 1], 37.2);
  assert.equal(d.hourly.wind_gusts_10m[i0 - 1], null, "antes de la primera hora de la instantánea");
  assert.equal(d.hourly.windspeed_10m.length, 96, "el viento medio sigue saliendo de MET (en vivo)");
  assert.ok(!pedidas.some((u) => /open-meteo/.test(u)));
});

test("nudos y varios puntos (como /prevision): cada uno su racha; NZ lee rachas-nz.json", async () => {
  const s = SPOTS_ES.slice(0, 3);
  const q = `latitude=${s.map((x) => x.lat).join(",")}&longitude=${s.map((x) => x.lon).join(",")}&hourly=wind_gusts_10m,windspeed_10m&timezone=GMT&forecast_days=2&windspeed_unit=kn`;
  const lista = await pedirDatosMeteo("forecast", q, { env: {} });
  assert.equal(lista.length, 3);
  for (const o of lista) {
    assert.equal(o.hourly_units.wind_gusts_10m, "kn");
    assert.ok(o.hourly.wind_gusts_10m.some((x) => x !== null));
    assert.ok(o.fuentes_datos.includes("ecmwf"));
  }
  const nz = SPOTS_NZ[0];
  const d = await pedirDatosMeteo("forecast", `latitude=${nz.lat}&longitude=${nz.lon}&hourly=wind_gusts_10m&timezone=Pacific%2FAuckland&forecast_days=2`, { env: {} });
  assert.ok(d.hourly.wind_gusts_10m.some((x) => x === 72), "20 m/s = 72 km/h");
  assert.ok(pedidas.some((u) => u.includes("atmosfera/rachas-nz.json")));
});

test("sin instantánea de rachas, o caducada: rachas null, el resto sigue y no se cita a ECMWF", async () => {
  // Dos spots (como /prevision): el viento medio sale de la instantánea de MET.
  const [s, s2] = SPOTS_ES;
  const q = `latitude=${s.lat},${s2.lat}&longitude=${s.lon},${s2.lon}&hourly=windspeed_10m,wind_gusts_10m&timezone=GMT&forecast_days=2`;
  delete BUCKET["atmosfera/rachas-es.json"];
  let [d] = await pedirDatosMeteo("forecast", q, { env: {} });
  assert.ok(d.hourly.wind_gusts_10m.every((x) => x === null));
  assert.ok(d.hourly.windspeed_10m.some((x) => x !== null));
  assert.ok(!d.fuentes_datos.includes("ecmwf"));
  vaciarMemoriaInstantaneas();
  BUCKET["atmosfera/rachas-es.json"] = { ...instRachas([s]), generado_en: new Date(AHORA - 40 * HORA).toISOString() };
  [d] = await pedirDatosMeteo("forecast", q, { env: {} });
  assert.ok(d.hourly.wind_gusts_10m.every((x) => x === null));
  assert.ok(!d.fuentes_datos.includes("ecmwf"));
  // Solo rachas y sin instantánea: forma completa, todo null.
  vaciarMemoriaInstantaneas();
  delete BUCKET["atmosfera/rachas-es.json"];
  const solo = await pedirDatosMeteo("forecast", `latitude=${s.lat}&longitude=${s.lon}&hourly=wind_gusts_10m&timezone=GMT&forecast_days=1`, { env: {} });
  assert.equal(solo.hourly.time.length, 24);
  assert.ok(solo.hourly.wind_gusts_10m.every((x) => x === null));
  assert.deepEqual(solo.fuentes_datos, []);
});

test("pedirRachasEcmwf: current a la hora actual", async () => {
  const s = SPOTS_ES[0];
  const sp = new URLSearchParams(`latitude=${s.lat}&longitude=${s.lon}&timezone=GMT`);
  const { lista, conDatos } = await pedirRachasEcmwf([{ lat: s.lat, lon: s.lon }], sp, { current: ["wind_gusts_10m"], env: {} });
  assert.equal(conDatos, true);
  assert.equal(typeof lista[0].current.wind_gusts_10m, "number");
  assert.equal(lista[0].current_units.wind_gusts_10m, "km/h");
});

test("la racha nunca por debajo del viento medio de la misma respuesta", async () => {
  // Rachas de 1 m/s (3,6 km/h) y viento de MET de 5 m/s (18 km/h).
  BUCKET["atmosfera/rachas-es.json"] = instRachas(SPOTS_ES, { valor: () => 10 });
  const [s, s2] = SPOTS_ES;
  const q = `latitude=${s.lat},${s2.lat}&longitude=${s.lon},${s2.lon}&hourly=windspeed_10m,wind_gusts_10m&timezone=GMT&forecast_days=2`;
  const [d] = await pedirDatosMeteo("forecast", q, { env: {} });
  const pares = d.hourly.wind_gusts_10m.map((g, i) => [g, d.hourly.windspeed_10m[i]]).filter(([g, w]) => g !== null && w !== null);
  assert.ok(pares.length > 10);
  for (const [g, w] of pares) assert.equal(g, w);
  // Sin viento medio en la respuesta, la racha tal cual.
  vaciarMemoriaInstantaneas();
  const [solo] = await pedirDatosMeteo("forecast", q.replace("windspeed_10m,", ""), { env: {} });
  assert.ok(solo.hourly.wind_gusts_10m.some((x) => x === 3.6));
});
