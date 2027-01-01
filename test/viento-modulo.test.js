// test/viento-modulo.test.js — módulo del viento del algoritmo
// (functions/_lib/algoritmo/viento.js) y su benchmark
// (scripts/viento/benchmark.mjs). Datos inventados: nada de las boyas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  sectorDe, rectaMinimos, entrenarViento, corregirViento, metricasViento, MODULO_VIENTO,
  FACTOR_ALTURA_3M, LIMITES_SECTOR, TOLERANCIA_MS,
} from "../functions/_lib/algoritmo/viento.js";
import { paresViento, haciaDelante, fiabilidadDiaria, decidirCampeon, ejecutar } from "../scripts/viento/benchmark.mjs";
import { MODULOS } from "../functions/_lib/algoritmo/modulos.js";

const dia = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);

// Mundo inventado: el modelo sobrestima: medido = 0,5 + 0,75·modelo (boya 1)
// y 0,9·modelo (boya 2), y en la boya 1 con viento del N sopla un 20 % más.
function mundo(dias = 30) {
  const archivos = [];
  const obs = { 1: new Map(), 2: new Map() };
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  for (let d = 0; d < dias; d++) {
    const desde = Date.parse(`${dia(d)}T06:00:00Z`);
    const met = {};
    for (const c of ["1", "2"]) {
      const ws = [], wd = [];
      for (let k = 0; k < 24; k++) {
        const p = 2 + 12 * azar(), dir = Math.floor(360 * azar());
        ws.push(p); wd.push(dir);
        const base = c === "1" ? 0.5 + 0.75 * p : 0.9 * p;
        const o = base * (c === "1" && sectorDe(dir) === 0 ? 1.2 : 1) + (azar() - 0.5) * 0.4;
        obs[c].set(desde + k * 3600e3, { ws: o });
      }
      met[c] = { ws, wd };
    }
    archivos.push({ dia: dia(d), desde: new Date(desde).toISOString(), horas: 24, fuentes: { metno: met } });
  }
  return { archivos, obs };
}

test("sectores de 45° centrados en N, E, S, W", () => {
  assert.equal(sectorDe(0), 0);
  assert.equal(sectorDe(359), 0);
  assert.equal(sectorDe(22), 0);
  assert.equal(sectorDe(23), 1);
  assert.equal(sectorDe(90), 2);
  assert.equal(sectorDe(-90), 6);
  assert.equal(sectorDe(null), null);
});

test("recta de mínimos cuadrados y corrección con encogimiento", () => {
  const r = rectaMinimos([{ p: 0, o: 1 }, { p: 10, o: 21 }]);
  assert.ok(Math.abs(r.a - 1) < 1e-9 && Math.abs(r.b - 2) < 1e-9);
  const { archivos, obs } = mundo(20);
  const pares = paresViento(archivos, obs, Infinity);
  const par = entrenarViento(pares);
  assert.ok(Math.abs(par.boyas["1"].b - 0.8) < 0.1, `b boya 1 ${par.boyas["1"].b}`);
  assert.ok(par.boyas["1"].sectores[0] > 1.05 && par.boyas["1"].sectores[0] > par.boyas["2"].sectores[0], `aprende que con N sopla más ${JSON.stringify(par.boyas["1"].sectores)}`);
  for (const s of Object.values(par.boyas["2"].sectores)) assert.ok(s >= LIMITES_SECTOR[0] && s <= LIMITES_SECTOR[1]);
  assert.equal(corregirViento(10, 90, null), 10, "sin parámetros, el modelo tal cual");
  assert.ok(corregirViento(0, 90, { global: { a: -3, b: 1 }, boyas: {} }) === 0, "nunca negativo");
  assert.equal(entrenarViento([]), null);
});

test("fuera de muestra hacia delante: nunca usa el día ni la víspera y gana al modelo", () => {
  const { archivos, obs } = mundo(30);
  const pares = paresViento(archivos, obs, Infinity);
  const fuera = haciaDelante(pares);
  assert.ok(fuera.length > 0);
  assert.ok(!fuera.some((q) => q.dia <= dia(7)), "hacen falta 7 días de entreno");
  const nu = metricasViento(fuera.map((q) => q.nuestro - q.o));
  const tr = metricasViento(fuera.map((q) => q.p - q.o));
  assert.ok(nu.mae < tr.mae / 2, `${nu.mae} vs ${tr.mae}`);
  const f = fiabilidadDiaria(fuera);
  for (const k of ["fecha", "fiabilidad", "fiabilidad_tradicional", "n", "ventana_dias"]) assert.ok(k in f[0], k);
  assert.ok(f.every((x) => x.fiabilidad >= x.fiabilidad_tradicional));
});

test("campeón/aspirante: el peor no entra y el primero sí", () => {
  const { archivos, obs } = mundo(30);
  const pares = paresViento(archivos, obs, Infinity);
  assert.equal(decidirCampeon(pares, null).cambiar, true);
  const bueno = entrenarViento(pares);
  const malo = { global: { a: 5, b: 2 }, boyas: {} };
  assert.equal(decidirCampeon(pares, malo).cambiar, true);
  // Un campeón entrenado con todo (ve los días de prueba) no pierde con el aspirante.
  assert.equal(decidirCampeon(pares, bueno).cambiar, false);
  assert.equal(decidirCampeon(pares.filter((q) => q.dia < dia(5)), null).cambiar, false, "pocos días");
  const r = ejecutar({ archivos, obsPorBoya: obs, ahora: `${dia(30)}T07:00:00Z`, campeon: malo });
  assert.equal(r.parametros.anterior.global.a, 5, "guarda el anterior para volver atrás");
  assert.match(r.md, /MET Norway tal cual/);
});

test("el módulo se enchufa en el marco: predice e invierte (A→B→A)", () => {
  const m = MODULOS.viento;
  assert.equal(m, MODULO_VIENTO);
  for (const k of ["id", "variables", "salida", "predecir", "invertir", "verdad", "benchmark", "aprendizaje"]) assert.ok(m[k], k);
  const par = { global: { a: 0.5, b: 0.8 }, boyas: { 9: { a: 0, b: 0.9, sectores: { 0: 1.2 } } } };
  const e = { viento: { velocidad: 10, dir: 5 } };
  assert.equal(m.predecir(e, { par }).valor, 8.5);
  assert.ok(Math.abs(m.predecir(e, { par, boya: 9 }).valor - 10.8) < 1e-9);
  const v = m.predecir(e, { par, boya: 9 }).valor;
  assert.ok(Math.abs(m.invertir(v, e, { par, boya: 9 }).viento.velocidad - 10) < 0.01);
  assert.equal(m.invertir(500, e, { par }), null);
  assert.ok(FACTOR_ALTURA_3M > 0.85 && FACTOR_ALTURA_3M < 0.92);
  assert.equal(TOLERANCIA_MS, 2);
});

test("lo guardado en el repo no lleva datos de las boyas, solo agregados", async () => {
  const par = JSON.parse(readFileSync(new URL("../datos-robots/viento/parametros.json", import.meta.url)));
  const claves = new Set();
  const recorrer = (o) => { for (const [k, v] of Object.entries(o || {})) { claves.add(k); if (v && typeof v === "object") recorrer(v); } };
  recorrer(par);
  for (const k of claves) assert.ok(/^(version|global|boyas|anterior|a|b|n|sectores|\d+)$/.test(k), `clave inesperada ${k}`);
  const app = (await import("../functions/_lib/viento-datos.js")).default;
  const claves2 = new Set();
  const rec2 = (o) => { for (const [k, v] of Object.entries(o || {})) { claves2.add(k); if (v && typeof v === "object") rec2(v); } };
  rec2(app);
  for (const k of claves2) assert.ok(/^(version|tolerancia_ms|global|boyas|fiabilidad|a|b|n|sectores|\d+)$/.test(k), `clave inesperada en viento-datos.js ${k}`);
  const fiab = JSON.parse(readFileSync(new URL("../datos-robots/viento/fiabilidad-diaria.json", import.meta.url)));
  for (const f of fiab) for (const k of Object.keys(f)) assert.ok(/^(fecha|fiabilidad|fiabilidad_tradicional|fiabilidad_altura|mae_ms|mae_tradicional_ms|n|ventana_dias)$/.test(k), k);
});

test("en la app: recta global en la costa, la de la boya solo a ≤ 10 km y con datos", async () => {
  const { vientoDeSpot, corregirKmh, RADIO_BOYA_KM, MIN_PARES_BOYA } = await import("../functions/_lib/algoritmo/viento.js");
  const datos = { global: { a: 0, b: 0.5 }, boyas: { 7: { a: 0, b: 1, n: MIN_PARES_BOYA, sectores: {} }, 8: { a: 0, b: 1, n: 10, sectores: {} } }, fiabilidad: { global: 60, boyas: { 7: 80 } } };
  const boyas = [{ codigo: 7, lat: 43, lon: -3 }, { codigo: 8, lat: 44, lon: -3 }];
  assert.deepEqual(vientoDeSpot(datos, { lat: 43.05, lon: -3 }, boyas), { boya: "7", fiabilidad: 80 });
  assert.deepEqual(vientoDeSpot(datos, { lat: 43 + (RADIO_BOYA_KM + 5) / 111, lon: -3 }, boyas), { boya: null, fiabilidad: 60 });
  assert.equal(vientoDeSpot(datos, { lat: 44, lon: -3 }, boyas).boya, null, "boya con pocos pares: la global");
  assert.equal(vientoDeSpot(null, { lat: 43, lon: -3 }, boyas), null);
  assert.equal(corregirKmh(36, 0, datos, { boya: null }), 18);
  assert.equal(corregirKmh(36, 0, datos, null), 36, "sin parámetros, MET tal cual");
  assert.equal(corregirKmh(null, 0, datos, { boya: null }), null);
});

test("/prevision: España corrige y da fiabilidad; NZ y sin datos, MET tal cual", async () => {
  const { procesarSpot, SPOTS_ES, SPOTS } = await import("../functions/prevision.js");
  const DATOS = (await import("../functions/_lib/viento-datos.js")).default;
  const horas = ["2000-01-01T12:00", "2000-01-01T15:00"];
  const marino = (s) => ({ latitude: s.lat, longitude: s.lon, hourly: { time: horas, wave_height: [1, 1], wave_period: [8, 8], wave_direction: [320, 320], sea_surface_temperature: [15, 15], ocean_current_velocity: [0, 0], ocean_current_direction: [0, 0], sea_level_height_msl: [0, 0] } });
  const viento = { hourly: { time: horas, windspeed_10m: [36, 18], winddirection_10m: [310, 90], fuente_viento: ["metno", "metno"], precipitation: [0, 0], cloudcover: [0, 0], pressure_msl: [1015, 1015] } };
  const es = SPOTS_ES.find((s) => s.slug === "bakio") || SPOTS_ES[0];
  const r = procesarSpot(es, marino(es), viento, null, null);
  const b = r.bloques[0];
  assert.equal(b.vientoModelo, 36);
  assert.equal(b.viento, Math.round(corregirViento(10, 310, DATOS, null) * 3.6));
  assert.equal(b.fiabilidadViento, DATOS.fiabilidad.global);
  const nz = SPOTS.find((s) => !SPOTS_ES.includes(s));
  if (nz) {
    const bn = procesarSpot(nz, marino(nz), viento, null, null).bloques[0];
    assert.equal(bn.viento, 36);
    assert.equal(bn.fiabilidadViento, undefined);
  }
});
