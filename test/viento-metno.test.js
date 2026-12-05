// Viento de /prevision desde MET Norway con Open-Meteo de respaldo
// (functions/_lib/viento-metno.js, 2026-12-01). Sin red: la instantánea y
// fetch son dobles. Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fuenteBase, ponerVientoMet, aplicarVientoMet, leerVientoMet, vientoMetActivo, resumenFuenteViento,
  MAX_EDAD_VIENTO_MET_HORAS,
} from "../functions/_lib/viento-metno.js";
import { vaciarMemoriaInstantaneas } from "../functions/_lib/instantaneas.js";
import { procesarSpot, SPOTS_ES, previsionRegionNZ } from "../functions/prevision.js";
import { indiceMarBloque } from "../functions/_lib/mar-bueno.js";

const AHORA = Date.parse("2026-12-01T10:30:00Z");
const INICIO = Date.parse("2026-12-01T09:00:00Z");

// Respuesta de Open-Meteo Forecast (Europe/Madrid en invierno: +1 h).
function respuestaOM(horas = ["2026-12-01T10:00", "2026-12-01T11:00", "2026-12-01T12:00"]) {
  return {
    utc_offset_seconds: 3600,
    hourly: {
      time: horas,
      windspeed_10m: horas.map(() => 10),
      winddirection_10m: horas.map(() => 90),
      pressure_msl: horas.map(() => 1015),
    },
  };
}
// Serie compacta de MET (UTC, m/s): 09Z=10 local, 10Z=11 local, 11Z=12 local.
const SERIE = { inicio: INICIO, horas: 3, ws: [5, 6, null], wd: [300, 310, 320], p: [1, 1, 1], t: [1, 1, 1], c: [1, 1, 1], pr: [0, 0, 0] };

test("ponerVientoMet: MET hora a hora (m/s -> km/h), Open-Meteo donde MET no tiene velocidad o dirección", () => {
  const om = respuestaOM();
  const r = ponerVientoMet(om, SERIE, "kmh");
  assert.deepEqual(r.hourly.windspeed_10m, [18, 21.6, 10]);
  assert.deepEqual(r.hourly.winddirection_10m, [300, 310, 90]);
  assert.deepEqual(r.hourly.fuente_viento, ["metno", "metno", "openmeteo"]);
  // El resto de variables y el original quedan intactos.
  assert.deepEqual(r.hourly.pressure_msl, [1015, 1015, 1015]);
  assert.deepEqual(om.hourly.windspeed_10m, [10, 10, 10]);
  assert.equal(om.hourly.fuente_viento, undefined);
});

test("ponerVientoMet: horas fuera de la serie de MET (pasado, más allá) siguen en Open-Meteo", () => {
  const r = ponerVientoMet(respuestaOM(["2026-12-01T08:00", "2026-12-01T10:00", "2026-12-03T10:00"]), SERIE);
  assert.deepEqual(r.hourly.fuente_viento, ["openmeteo", "metno", "openmeteo"]);
  assert.deepEqual(r.hourly.windspeed_10m, [10, 18, 10]);
});

test("ponerVientoMet sin serie: todo Open-Meteo; con aviso_respaldo (fuentes gratuitas) la base ya es MET", () => {
  assert.deepEqual(ponerVientoMet(respuestaOM(), null).hourly.fuente_viento, ["openmeteo", "openmeteo", "openmeteo"]);
  const resp = { ...respuestaOM(), aviso_respaldo: "Open-Meteo 429: fuentes gratuitas" };
  assert.deepEqual(ponerVientoMet(resp, null).hourly.fuente_viento, ["metno", "metno", "metno"]);
});

test("vientoMetActivo: MET por defecto; solo FUENTE_VIENTO=openmeteo CON key lo apaga", () => {
  assert.equal(vientoMetActivo({}), true);
  assert.equal(vientoMetActivo({ FUENTE_VIENTO: "" }), true);
  assert.equal(vientoMetActivo({ FUENTE_VIENTO: "metno" }), true);
  assert.equal(vientoMetActivo({ FUENTE_VIENTO: " OpenMeteo ", OPEN_METEO_API_KEY: "k" }), false);
  // Sin key no hay Open-Meteo al que volver (2026-12-05).
  assert.equal(vientoMetActivo({ FUENTE_VIENTO: " OpenMeteo " }), true);
});

test("fuenteBase: lo dice fuentes_variables (sin key, MET Norway)", () => {
  assert.equal(fuenteBase({ fuentes_variables: { windspeed_10m: "metno" } }), "metno");
  assert.equal(fuenteBase({ fuentes_variables: { windspeed_10m: "era5" } }), "metno");
  assert.equal(fuenteBase({ fuentes_variables: { windspeed_10m: "openmeteo" } }), "openmeteo");
  assert.equal(fuenteBase({}), "openmeteo");
  assert.equal(fuenteBase({ aviso_respaldo: "x" }), "metno");
});

const SPOTS2 = [{ slug: "a" }, { slug: "b" }];
const instCon = (puntos) => async () => ({ inst: { puntos }, aviso: null });

test("aplicarVientoMet: por spot; el que no está en la instantánea sigue en Open-Meteo", async () => {
  const { vientos, aviso } = await aplicarVientoMet(SPOTS2, [respuestaOM(), respuestaOM()], {
    leer: instCon([{ id: "a", tipo: "spot", serie: SERIE }, { id: "r43_-3", tipo: "rejilla", serie: SERIE }]),
  });
  assert.equal(aviso, null);
  assert.deepEqual(vientos[0].hourly.fuente_viento, ["metno", "metno", "openmeteo"]);
  assert.deepEqual(vientos[1].hourly.fuente_viento, ["openmeteo", "openmeteo", "openmeteo"]);
});

test("aplicarVientoMet: instantánea que falta o caducada -> todo Open-Meteo con aviso", async () => {
  const { vientos, aviso } = await aplicarVientoMet(SPOTS2, [respuestaOM(), respuestaOM()], {
    leer: async () => ({ inst: null, aviso: "MET Norway no disponible (caducada)" }),
  });
  assert.match(aviso, /caducada/);
  for (const v of vientos) assert.deepEqual(v.hourly.windspeed_10m, [10, 10, 10]);
});

test("aplicarVientoMet: apagado o sin spots cubiertos (NZ) no lee la instantánea", async () => {
  let lecturas = 0;
  const leer = async () => { lecturas++; return { inst: null, aviso: null }; };
  await aplicarVientoMet(SPOTS2, [respuestaOM(), respuestaOM()], { env: { FUENTE_VIENTO: "openmeteo", OPEN_METEO_API_KEY: "k" }, leer });
  await aplicarVientoMet(SPOTS2, [respuestaOM(), respuestaOM()], { cubiertos: new Set(["x"]), leer });
  assert.equal(lecturas, 0);
});

test("leerVientoMet: más de MAX_EDAD_VIENTO_MET_HORAS -> aviso; reciente -> instantánea; 404 -> aviso", async () => {
  const con = (edadH, status = 200) => async () => new Response(
    JSON.stringify({ generado_en: new Date(AHORA - edadH * 3600e3).toISOString(), puntos: [] }), { status });
  vaciarMemoriaInstantaneas();
  const vieja = await leerVientoMet({ fetchImpl: con(MAX_EDAD_VIENTO_MET_HORAS + 1), ahora: AHORA });
  assert.equal(vieja.inst, null);
  assert.match(vieja.aviso, /caducada/);
  vaciarMemoriaInstantaneas();
  const buena = await leerVientoMet({ fetchImpl: con(2), ahora: AHORA });
  assert.ok(buena.inst);
  assert.equal(buena.aviso, null);
  vaciarMemoriaInstantaneas();
  const falta = await leerVientoMet({ fetchImpl: con(1, 404), ahora: AHORA });
  assert.equal(falta.inst, null);
  assert.match(falta.aviso, /no disponible/);
  vaciarMemoriaInstantaneas();
});

test("procesarSpot: cada bloque lleva fuenteViento y el spot su resumen; el índice de mar usa ese viento", () => {
  const spot = SPOTS_ES.find((s) => s.slug === "lekeitio") || SPOTS_ES[0];
  const horas = ["2000-01-01T12:00", "2000-01-01T15:00"]; // pasado: cae al índice 0
  const marino = {
    latitude: spot.lat, longitude: spot.lon,
    hourly: { time: horas, wave_height: [1, 1], wave_period: [8, 8], wave_direction: [320, 320],
      sea_surface_temperature: [15, 15], ocean_current_velocity: [0, 0], ocean_current_direction: [0, 0], sea_level_height_msl: [0, 0] },
  };
  const viento = { hourly: { time: horas, windspeed_10m: [21.6, 10], winddirection_10m: [310, 90], fuente_viento: ["metno", "openmeteo"],
    precipitation: [0, 0], cloudcover: [0, 0], pressure_msl: [1015, 1015] } };
  const r = procesarSpot(spot, marino, viento, null, null);
  assert.deepEqual(r.bloques.map((b) => b.fuenteViento), ["metno", "openmeteo"]);
  assert.deepEqual(r.bloques.map((b) => b.viento), [22, 10]);
  assert.equal(r.fuenteViento, "metno+openmeteo");
  assert.ok(Number.isFinite(indiceMarBloque(r.bloques[0])));
  // Sin fuente_viento (respuesta de siempre): Open-Meteo.
  const { fuente_viento, ...sin } = viento.hourly;
  assert.equal(procesarSpot(spot, marino, { hourly: sin }, null, null).fuenteViento, "openmeteo");
});

test("resumenFuenteViento", () => {
  assert.equal(resumenFuenteViento([{ fuenteViento: "metno" }, { fuenteViento: "metno" }]), "metno");
  assert.equal(resumenFuenteViento([{ fuenteViento: "openmeteo" }, { fuenteViento: "metno" }]), "metno+openmeteo");
  assert.equal(resumenFuenteViento([], "metno"), "metno");
});

test("previsionRegionNZ: NZ no está en la instantánea de MET y no la pide", async () => {
  const fetchOriginal = globalThis.fetch;
  const pedidas = [];
  globalThis.fetch = async (url) => { pedidas.push(String(url)); return new Response("[]", { status: 404 }); };
  try {
    const nz = [{ slug: "raglan", nombre: "Raglan", lat: -37.8, lon: 174.87, pais: "nz", region: "nz" }];
    await previsionRegionNZ(nz, {}, "https://c.org", AHORA, async () => ({}), async () => ({ lecturas: {}, medidas: {} }), async () => ({ caudales: {}, nivelesMarea: {} }));
    assert.ok(!pedidas.some((u) => u.includes("atmosfera/todos.json")), pedidas.join("\n"));
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});
