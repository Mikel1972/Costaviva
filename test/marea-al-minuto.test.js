// Tendencia de marea en el minuto exacto (2026-12-04, Mikel en Lemoiz).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mareaEnMinuto } from "../assets/js/condiciones-salida.js";

// Serie real de Open-Meteo para Lemoiz, 3/12 (hora local de Madrid): pleamar ~00:30.
const horas = ["2026-12-03T22:00", "2026-12-03T23:00", "2026-12-04T00:00", "2026-12-04T01:00", "2026-12-04T02:00"];
const serie = [-0.04, 0.36, 0.58, 0.55, 0.22];

test("a las 23:30 la marea sube (antes se marcaba «bajando» al redondear a las 00:00)", () => {
  const r = mareaEnMinuto(horas, serie, "2026-12-03", "23:30");
  assert.equal(r.tendencia, "subiendo");
  assert.ok(Math.abs(r.altura - 0.47) < 1e-9);
});

test("pasada la pleamar baja; en punto usa su propio tramo", () => {
  assert.equal(mareaEnMinuto(horas, serie, "2026-12-04", "00:32").tendencia, "bajando");
  assert.equal(mareaEnMinuto(horas, serie, "2026-12-04", "01:55").tendencia, "bajando");
  assert.equal(mareaEnMinuto(horas, serie, "2026-12-03", "23:00").altura, 0.36);
});

test("sin dato o sin la hora siguiente no inventa la tendencia", () => {
  assert.equal(mareaEnMinuto(horas, serie, "2026-12-05", "10:00"), null);
  assert.equal(mareaEnMinuto(horas, serie, "2026-12-04", "02:10").tendencia, null);
  assert.equal(mareaEnMinuto(horas, serie, "2026-12-03", null), null);
});

test("el diario usa la marea al minuto para el inicio, el fin, las picadas y las capturas", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /CondSalida\.mareaEnMinuto\(horas, serieAltura, fechaRef, horaElegida\)/);
  assert.match(html, /CondSalida\.mareaEnMinuto\(horas, serieAltura, fechaFin, horaFinSalida\)/);
});
