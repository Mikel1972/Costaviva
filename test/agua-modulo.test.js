// test/agua-modulo.test.js — módulo de la temperatura del agua
// (functions/_lib/algoritmo/agua.js) y su benchmark (scripts/agua/benchmark.mjs).
// Datos inventados: nada de las boyas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entrenarAgua, corregirAgua, metricasAgua, MODULO_AGUA, TOLERANCIA_C } from "../functions/_lib/algoritmo/agua.js";
import { paresAgua, haciaDelante, sinSuBoya, fiabilidadDiaria, decidirCampeon, ejecutar } from "../scripts/agua/benchmark.mjs";
import { MODULOS } from "../functions/_lib/algoritmo/modulos.js";

const dia = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
// Boya 1: el modelo da 0,8 °C de más; boya 2: 0,3 de menos; la 1 cambia de
// sesgo a mitad (temporal): lo reciente debe pesar.
function mundo(dias = 30) {
  const archivos = [], obs = { 1: new Map(), 2: new Map() };
  for (let d = 0; d < dias; d++) {
    const desde = Date.parse(`${dia(d)}T06:00:00Z`);
    const cop = {};
    for (const c of ["1", "2"]) {
      const sst = [];
      for (let k = 0; k < 24; k++) {
        const real = 14 + Math.sin((d * 24 + k) / 30);
        const sesgo = c === "1" ? (d < 15 ? 0.8 : 0.4) : -0.3;
        sst.push(real + sesgo);
        obs[c].set(desde + k * 3600e3, { sst: real });
      }
      cop[c] = { sst };
    }
    archivos.push({ dia: dia(d), desde: new Date(desde).toISOString(), horas: 24, fuentes: { copernicus: cop } });
  }
  return { archivos, obs };
}

test("sesgo por boya, lo reciente pesa y sin boya el global", () => {
  const { archivos, obs } = mundo();
  const pares = paresAgua(archivos, obs, Infinity);
  const par = entrenarAgua(pares);
  assert.ok(par.boyas["1"].sesgo < -0.4 && par.boyas["1"].sesgo > -0.6, `reciente ${par.boyas["1"].sesgo}`);
  assert.ok(Math.abs(par.boyas["2"].sesgo - 0.3) < 0.05);
  assert.equal(corregirAgua(15, par, "2"), 15 + par.boyas["2"].sesgo);
  assert.equal(corregirAgua(15, par, null), 15 + par.global.sesgo);
  assert.equal(corregirAgua(15, null), 15);
  assert.equal(corregirAgua(null, par), null);
  assert.equal(entrenarAgua([]), null);
});

test("hacia delante gana a IBI tal cual; fiabilidad diaria con el formato de la ola", () => {
  const { archivos, obs } = mundo();
  const pares = paresAgua(archivos, obs, Infinity);
  const fuera = haciaDelante(pares);
  assert.ok(!fuera.some((q) => q.dia <= dia(7)));
  const nu = metricasAgua(fuera.map((q) => q.nuestro - q.o)), tr = metricasAgua(fuera.map((q) => q.p - q.o));
  assert.ok(nu.mae < tr.mae / 2, `${nu.mae} ${tr.mae}`);
  assert.ok(sinSuBoya(pares).n > 0);
  const f = fiabilidadDiaria(fuera);
  for (const k of ["fecha", "fiabilidad", "fiabilidad_tradicional", "n", "ventana_dias"]) assert.ok(k in f[0], k);
  assert.equal(TOLERANCIA_C, 0.5);
});

test("campeón/aspirante y vuelta atrás", () => {
  const { archivos, obs } = mundo();
  const pares = paresAgua(archivos, obs, Infinity);
  const malo = { global: { sesgo: 3 }, boyas: {} };
  assert.equal(decidirCampeon(pares, malo).cambiar, true);
  assert.equal(decidirCampeon(pares.filter((q) => q.dia < dia(5)), null).cambiar, false);
  const r = ejecutar({ archivos, obsPorBoya: obs, ahora: `${dia(30)}T07:00:00Z`, campeon: malo });
  assert.equal(r.parametros.anterior.global.sesgo, 3);
  assert.match(r.md, /IBI tal cual/);
});

test("el módulo se enchufa en el marco y cierra A→B→A", () => {
  const m = MODULOS.temperatura_agua;
  assert.equal(m, MODULO_AGUA);
  for (const k of ["id", "variables", "salida", "predecir", "invertir", "verdad", "benchmark", "aprendizaje"]) assert.ok(m[k], k);
  const par = { global: { sesgo: -0.5 }, boyas: { 9: { sesgo: 0.2 } } };
  const e = { agua: { temperatura: 15 } };
  assert.equal(m.predecir(e, { par }).valor, 14.5);
  assert.equal(m.invertir(m.predecir(e, { par, boya: 9 }).valor, e, { par, boya: 9 }).agua.temperatura, 15);
});

test("lo guardado en el repo no lleva datos de las boyas, solo agregados", () => {
  const par = JSON.parse(readFileSync(new URL("../datos-robots/agua/parametros.json", import.meta.url)));
  const claves = new Set();
  const rec = (o) => { for (const [k, v] of Object.entries(o || {})) { claves.add(k); if (v && typeof v === "object") rec(v); } };
  rec(par);
  for (const k of claves) assert.ok(/^(version|global|boyas|anterior|sesgo|n|n_reciente|\d+)$/.test(k), `clave inesperada ${k}`);
  const fiab = JSON.parse(readFileSync(new URL("../datos-robots/agua/fiabilidad-diaria.json", import.meta.url)));
  for (const f of fiab) for (const k of Object.keys(f)) assert.ok(/^(fecha|fiabilidad|fiabilidad_tradicional|mae_c|mae_tradicional_c|n|ventana_dias)$/.test(k), k);
});
