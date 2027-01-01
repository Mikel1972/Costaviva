// Pasado reciente de la atmósfera guardado al vuelo (2026-12-05,
// functions/_lib/pasado-met.js): sin Open-Meteo, las horas pasadas que MET no
// tiene y ERA5 aún no ha publicado salen de lo que MET preveía para ellas.
// Sin red.

import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

import { archivarInstantanea, rellenarPasadoMet, rutaPasado, diaUTC, HORAS_ADELANTE } from "../functions/_lib/pasado-met.js";
import { pedirDatosMeteo } from "../functions/_lib/fuentes.js";
import { vaciarMemoriaInstantaneas } from "../functions/_lib/instantaneas.js";

const H = 3600e3;
const AHORA = Date.parse("2026-12-05T10:20:00Z");
const HORA_AHORA = Date.parse("2026-12-05T10:00:00Z");

function serie(inicio, horas, base) {
  const col = (f) => Array.from({ length: horas }, (_, i) => f(i));
  return { inicio, horas, p: col((i) => base + i), t: col(() => 12), c: col(() => 40), ws: col(() => 4), wd: col(() => 90), pr: col(() => 0.5) };
}
const instantanea = (inicio, base) => ({
  rejilla: { paso: 1 },
  puntos: [
    { id: "bakio", tipo: "spot", lat: 43.4297, lon: -2.8103, serie: serie(inicio, 96, base) },
    ...[[43, -3], [43, -2], [44, -3], [44, -2]].map(([la, lo]) => ({ id: `r${la}_${lo}`, tipo: "rejilla", lat: la, lon: lo, serie: serie(inicio, 96, base) })),
  ],
});

test("archivar: guarda de la hora anterior a ahora + 3 h; la pasada siguiente pisa lo suyo y no toca lo demás", () => {
  const a = archivarInstantanea(instantanea(HORA_AHORA - H, 1000), new Map(), AHORA);
  const spots = a.get("2026-12-05-spots");
  assert.ok(spots && a.get("2026-12-05-rejilla"));
  const p = spots.puntos.find((x) => x.id === "bakio").p;
  assert.equal(p[9], 1000); // 09 UTC (inicio de la serie)
  assert.equal(p[10], 1001);
  assert.equal(p[12], 1003);
  assert.equal(p[13], null); // ahora + 3 h ya no (lo pondrá la pasada siguiente)
  assert.equal(HORAS_ADELANTE, 3);
  // Tres horas después: 12-15 UTC nuevos; 09-11 se quedan.
  const b = archivarInstantanea(instantanea(HORA_AHORA + 2 * H, 2000), a, AHORA + 3 * H);
  const q = b.get("2026-12-05-spots").puntos.find((x) => x.id === "bakio").p;
  assert.deepEqual(q.slice(9, 16), [1000, 1001, 1002, 2000, 2001, 2002, 2003]);
  // El Map de entrada no cambia.
  assert.equal(a.get("2026-12-05-spots").puntos[0].p[12], 1003);
  assert.equal(rutaPasado("nz", "2026-12-05", "spots"), "atmosfera/pasado/nz/2026-12-05-spots.json");
  assert.equal(diaUTC(HORA_AHORA), "2026-12-05");
});

// --- Lectura a través de pedirDatosMeteo (proxy de un punto) ----------------
const BUCKET = {};
const pedidas = [];
const fetchOriginal = globalThis.fetch;
after(() => { globalThis.fetch = fetchOriginal; });
beforeEach(() => {
  pedidas.length = 0;
  vaciarMemoriaInstantaneas();
  for (const k of Object.keys(BUCKET)) delete BUCKET[k];
});
const fetchFalso = async (url) => {
  const u = String(url);
  pedidas.push(u);
  const json = (d) => new Response(JSON.stringify(d), { headers: { "content-type": "application/json" } });
  const m = u.match(/\/fuentes-gratuitas\/([^?]+)/);
  if (m) return BUCKET[m[1]] ? json(BUCKET[m[1]]) : new Response("{}", { status: 404 });
  if (u.startsWith("https://api.met.no/")) {
    // MET en vivo: desde la hora actual, sin pasado.
    const ts = Array.from({ length: 48 }, (_, i) => ({
      time: new Date(HORA_AHORA + i * H).toISOString().replace(".000", ""),
      data: { instant: { details: { air_pressure_at_sea_level: 1020, air_temperature: 13, cloud_area_fraction: 10, wind_speed: 3, wind_from_direction: 180 } }, next_1_hours: { details: { precipitation_amount: 0 } } },
    }));
    return json({ geometry: { coordinates: [-2.8, 43.4, 0] }, properties: { timeseries: ts } });
  }
  return new Response("[]", { status: 404 });
};
function sembrar() {
  // Pasadas de ayer y de hoy: todo el día 4 y hoy hasta las 12 UTC.
  let m = new Map();
  for (let t = Date.parse("2026-12-04T00:00:00Z"); t <= HORA_AHORA; t += 3 * H) {
    m = archivarInstantanea(instantanea(t - H, 900), m, t);
  }
  for (const [clave, f] of m) BUCKET[rutaPasado("es", clave.slice(0, 10), clave.slice(11))] = f;
}

test("proxy de un punto con past_days=1: las horas pasadas salen de lo guardado; las de ahora en adelante, de MET en vivo", async () => {
  sembrar();
  const d = await pedirDatosMeteo("forecast", "latitude=43.43&longitude=-2.81&timezone=GMT&past_days=1&forecast_days=1&hourly=pressure_msl,precipitation,windspeed_10m", {
    env: {}, fetchImpl: fetchFalso, ahora: AHORA,
  });
  const i10 = d.hourly.time.indexOf("2026-12-05T10:00");
  const i03 = d.hourly.time.indexOf("2026-12-04T03:00");
  assert.equal(d.hourly.pressure_msl[i10], 1020); // MET en vivo manda
  assert.equal(d.hourly.pressure_msl[i10 + 3], 1020);
  assert.equal(d.hourly.pressure_msl[i03], 901); // guardado (pasada de las 03, serie desde las 02)
  assert.ok(d.hourly.precipitation.slice(1, i10).every((x) => x === 0.5), "lluvia de las 24 h previas");
  assert.ok(d.fuentes_datos.includes("metno"));
  assert.equal(d.pasado_met, true);
  assert.ok(!pedidas.some((u) => u.includes("open-meteo.com")));
  assert.ok(!pedidas.some((u) => u.includes("-rejilla.json")), "un punto a 1 km de un spot usa el spot");
});

test("punto lejos de cualquier spot: rejilla interpolada; sin ficheros guardados, nada cambia", async () => {
  sembrar();
  const d = await pedirDatosMeteo("forecast", "latitude=43.60&longitude=-2.40&timezone=GMT&past_days=1&forecast_days=1&hourly=pressure_msl", {
    env: {}, fetchImpl: fetchFalso, ahora: AHORA,
  });
  assert.ok(pedidas.some((u) => u.includes("-rejilla.json")));
  assert.equal(d.hourly.pressure_msl[d.hourly.time.indexOf("2026-12-04T03:00")], 901);
  vaciarMemoriaInstantaneas();
  for (const k of Object.keys(BUCKET)) delete BUCKET[k];
  const v = await pedirDatosMeteo("forecast", "latitude=43.43&longitude=-2.81&timezone=GMT&past_days=1&forecast_days=1&hourly=pressure_msl", {
    env: {}, fetchImpl: fetchFalso, ahora: AHORA,
  });
  assert.equal(v.hourly.pressure_msl[0], null);
  assert.equal(v.pasado_met, undefined);
});

test("ventana entera pasada sin ERA5 publicado (diario de ayer): de lo guardado, con aviso", async () => {
  sembrar();
  const d = await pedirDatosMeteo("forecast", "latitude=43.43&longitude=-2.81&timezone=GMT&start_date=2026-12-04&end_date=2026-12-04&hourly=pressure_msl,windspeed_10m", {
    env: {}, fetchImpl: fetchFalso, ahora: AHORA,
  });
  assert.equal(d.hourly.time.length, 24);
  assert.ok(d.hourly.pressure_msl.every(Number.isFinite));
  assert.ok(d.fuentes_datos.includes("era5") && d.fuentes_datos.includes("metno"));
  assert.match(d.aviso, /MET Norway guardada/);
});

test("rellenarPasadoMet nunca pisa un dato que ya hay ni falla", async () => {
  sembrar();
  const o = { hourly: { time: ["2026-12-05T08:00"], pressure_msl: [999] } };
  const sp = new URLSearchParams("timezone=GMT&start_date=2026-12-05&end_date=2026-12-05&hourly=pressure_msl");
  const n = await rellenarPasadoMet([o], [{ lat: 43.43, lon: -2.81 }], sp, ["pressure_msl"], { fetchImpl: fetchFalso, ahora: AHORA });
  assert.equal(o.hourly.pressure_msl[0], 999);
  assert.ok(n >= 0);
  assert.equal(await rellenarPasadoMet([null], [{ lat: 0, lon: 0 }], sp, ["pressure_msl"], { fetchImpl: async () => { throw new Error("x"); }, ahora: AHORA }), 0);
});
