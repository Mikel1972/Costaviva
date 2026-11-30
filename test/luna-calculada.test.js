import { test } from "node:test";
import assert from "node:assert/strict";
import { lunaCalculada, faseDeElongacion } from "../functions/luna.js";

const minutos = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };

// Comparado con la API de la USNO el 2026-11-30 (el respaldo debe quedar a
// pocos minutos y con la misma fase).
test("luna calculada sin red: cerca de la USNO (Bermeo, 5/12/2026)", () => {
  const l = lunaCalculada("2026-12-05", 1, 43.4, -2.7);
  assert.equal(l.curphase, "Waning Crescent");
  assert.ok(Math.abs(l.fracillum - 12) <= 2);
  assert.ok(Math.abs(minutos(l.horaSalida) - minutos("05:01")) <= 15);
  assert.ok(Math.abs(minutos(l.horaPuesta) - minutos("15:06")) <= 15);
});

test("luna calculada: día sin salida (30/11/2026) y Nueva Zelanda", () => {
  const l = lunaCalculada("2026-11-30", 1, 43.4, -2.7);
  assert.equal(l.horaSalida, null);
  assert.ok(Math.abs(minutos(l.horaPuesta) - minutos("13:20")) <= 15);
  const nz = lunaCalculada("2026-12-01", 13, -36.85, 174.76);
  assert.equal(nz.curphase, "Waning Gibbous");
  assert.ok(Math.abs(minutos(nz.horaSalida) - minutos("01:23")) <= 15);
});

test("fases por elongación", () => {
  assert.equal(faseDeElongacion(0), "New Moon");
  assert.equal(faseDeElongacion(45), "Waxing Crescent");
  assert.equal(faseDeElongacion(90), "First Quarter");
  assert.equal(faseDeElongacion(180), "Full Moon");
  assert.equal(faseDeElongacion(270), "Last Quarter");
  assert.equal(faseDeElongacion(330), "Waning Crescent");
});
