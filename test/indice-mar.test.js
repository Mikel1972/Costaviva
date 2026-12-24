// Índice de mar 0-100 (assets/js/indice-mar.js, 2026-12-23, Mikel: «Si. 80 o
// más») y techo de la orilla fuera de calibración (coef-costa.js). Casos de
// la comparación del 23/12 con el temporal del 20/12 y días normales. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../assets/js/indice-mar.js";
import "../assets/js/nivel-indice.js";
import * as PREV from "../functions/prevision.js";
import { revisarVecinos } from "../functions/_lib/coherencia-vecinos.js";
import { aplicarCamarasASpots } from "../functions/_lib/oleaje-camaras.js";
import { capturas } from "../scripts/oleaje-camaras/examen-olas.mjs";
import { oleajeCostero } from "../functions/_lib/oleaje-costero.js";

const I = globalThis.IndiceMar;
const NI = globalThis.NivelIndice;
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");

test("fórmula: 100 × fOla × fViento, con los tramos libres y los ceros", () => {
  assert.equal(I.calcular({ ola: 0.5, viento: 10 }), 100);
  assert.equal(I.calcular({ ola: 4, viento: 0 }), 0);
  assert.equal(I.calcular({ ola: 0, viento: 50 }), 0);
  assert.equal(I.calcular({ ola: 2.25, viento: 10 }), 50); // mitad de 0,5 → 4 m
  assert.equal(I.calcular({ ola: 0.5, viento: 30 }), 50); // mitad de 10 → 50 km/h
  assert.equal(I.calcular({ ola: 2.25, viento: 30 }), 25);
  assert.equal(I.calcular({ ola: null, viento: 5 }), null);
  assert.equal(I.calcular({ ola: 1, viento: undefined }), null);
});

test("periodo: la mar de fondo larga cuenta como más ola (√(T/10) desde 10 s)", () => {
  assert.equal(I.olaEfectiva(2, 10), 2);
  assert.equal(I.olaEfectiva(2, 8), 2);
  assert.ok(Math.abs(I.olaEfectiva(2, 14.4) - 2.4) < 1e-9);
  // T = periodo de pico de la mar de fondo si es al menos la mitad de la ola.
  assert.equal(I.periodoIndice({ ola: 2, periodo: 9, fondoAltura: 1, fondoPeriodo: 16 }), 16);
  assert.equal(I.periodoIndice({ ola: 2, periodo: 9, fondoAltura: 0.9, fondoPeriodo: 16 }), 9);
  assert.equal(I.periodoIndice({ ola: 0.6, olaReferencia: 2, periodo: 9, fondoAltura: 0.9, fondoPeriodo: 16 }), 9, "se compara con el mar abierto");
  assert.equal(I.periodoIndice({ ola: 2, periodo: 9 }), 9);
  assert.ok(I.calcular({ ola: 2, periodo: 9, fondoAltura: 1.5, fondoPeriodo: 16, viento: 5 }) < I.calcular({ ola: 2, periodo: 9, viento: 5 }));
});

test("viento contra la ola: hasta ×1,2 (de cara), nada a favor ni sin direcciones", () => {
  assert.equal(I.vientoEfectivo(30, 0, 0), 30);
  assert.ok(Math.abs(I.vientoEfectivo(30, 0, 180) - 36) < 1e-9);
  assert.ok(Math.abs(I.vientoEfectivo(30, "NW 315°", "SE") - 36) < 1e-9);
  assert.ok(Math.abs(I.vientoEfectivo(30, 270, "E") - 36) < 1e-9);
  assert.equal(I.vientoEfectivo(30, null, 180), 30);
  assert.equal(I.grados("SO"), 225);
  assert.equal(I.grados("raro"), null);
});

test("casos del 23/12: Sopelana 0,6 m y 7 km/h > 90; A Coruña 17/12 ~18; Bakio 20/12 0", () => {
  // Sopelana, calma del 25/12: 0,6 m en la orilla (fiable), 7 km/h SSE.
  const sopelana = I.desdeBloque({ altura: [0.5, 0.7], alturaMarAbierto: [1.4, 1.7], periodo: 13, marDeFondo: { altura: 1.2, periodo: 16 }, viento: 7, dirOla: "NW 315°", dirViento: "SSE" });
  assert.ok(sopelana > 90, `Sopelana ${sopelana}`);
  assert.equal(NI.nivelMar(sopelana), "bueno");
  // A Coruña 17/12 12:00: 2,2 m, mar de fondo de 14 s, 28 km/h SSW contra la ola NW.
  const coruna = I.calcular({ ola: 2.2, periodo: 11, fondoAltura: 2, fondoPeriodo: 14, viento: 28, dirOla: 315, dirViento: 202.5 });
  assert.ok(Math.abs(coruna - 18) <= 2, `A Coruña ${coruna}`);
  assert.equal(NI.nivelMar(coruna), "nosalgas");
  // Bakio 20/12 12:00: fuera de calibración, cuenta el mar abierto (7,45 m).
  const bakio = I.desdeBloque({ altura: [2.4, 2.9], alturaMarAbierto: [6.7, 8.2], orillaFiable: false, orillaTecho: true, periodo: 15, marDeFondo: { altura: 6, periodo: 19 }, viento: 57, dirOla: "NW 315°", dirViento: "WNW" });
  assert.equal(bakio, 0);
  // Con la orilla fiable, la orilla.
  assert.equal(I.desdeBloque({ altura: [0.3, 0.4], alturaMarAbierto: [2, 2.4], viento: 5 }), 100);
});

test("una sola copia: index.html, tabla.js, hoy-zona.js y mar-bueno.js usan indice-mar.js", () => {
  const idx = leer("index.html");
  assert.ok(idx.indexOf('<script src="/assets/js/indice-mar.js"></script>') > idx.indexOf('<script src="/assets/js/nivel-indice.js"></script>'));
  assert.match(idx, /return IndiceMar\.desdeBloque\(s\);/);
  for (const f of ["assets/js/tabla.js", "assets/js/hoy-zona.js"]) assert.match(leer(f), /import "\.\/indice-mar\.js";/, f);
  assert.match(leer("functions/_lib/mar-bueno.js"), /import "\.\.\/\.\.\/assets\/js\/indice-mar\.js";/);
  for (const f of ["index.html", "assets/js/tabla.js", "assets/js/hoy-zona.js", "functions/_lib/mar-bueno.js"]) {
    assert.doesNotMatch(leer(f), /alturaNorm \* 40|\/ 1\.2, 1\)|\(1 - Math\.cos\(dif/, `${f}: copia vieja de la fórmula`);
  }
  // Nunca Open-Meteo.
  assert.doesNotMatch(leer("assets/js/indice-mar.js"), /open-meteo/i);
});

// --- /prevision: techo de la orilla (procesarSpot con el modelo de hoy) ----
const HORAS = ["2000-01-01T12:00", "2000-01-01T13:00"]; // pasada: procesarSpot cae al índice 0
function temporal(slug, hs, { periodo = 15, fondo = 6, tFondo = 19, viento = 57, dirViento = 292.5 } = {}) {
  const spot = PREV.SPOTS.find((s) => s.slug === slug);
  const marino = {
    latitude: spot.lat, longitude: spot.lon,
    hourly: { time: HORAS, wave_height: [hs, hs], wave_period: [periodo, periodo], wave_direction: [315, 315],
      swell_wave_height: [fondo, fondo], swell_wave_peak_period: [tFondo, tFondo], swell_wave_period: [tFondo, tFondo],
      sea_surface_temperature: [13, 13], ocean_current_velocity: [0.1, 0.1], ocean_current_direction: [90, 90], sea_level_height_msl: [0, 0.1] },
  };
  const tiempo = { hourly: { time: HORAS, windspeed_10m: [viento, viento], winddirection_10m: [dirViento, dirViento], precipitation: [0, 0], cloudcover: [90, 90], pressure_msl: [990, 990] } };
  return PREV.procesarSpot(spot, marino, tiempo, null, null);
}
const centro = (r) => (r[0] + r[1]) / 2;

test("/prevision, Bakio 20/12: orilla ~2,7 m (estimación con techo), índice 0", () => {
  const s = temporal("bakio", 7.45);
  const b = s.bloques[0];
  assert.equal(b.orillaFiable, false);
  assert.equal(b.motivoOrilla, "fuera_de_calibracion");
  assert.equal(b.orillaTecho, true);
  assert.ok(Math.abs(centro(b.alturaMarAbierto) * b.coefTecho - 2.7) <= 0.3, `orilla ${centro(b.alturaMarAbierto) * b.coefTecho}`);
  assert.ok(Math.abs(centro(b.altura) - 2.7) <= 0.3, `altura ${b.altura}`);
  assert.ok(centro(b.alturaMarAbierto) > 7);
  // La mar de fondo en la orilla, con el mismo techo.
  assert.ok(b.marDeFondo.alturaOrilla < b.marDeFondo.altura);
  assert.equal(I.desdeBloque(b), 0);
  assert.equal(NI.nivelMar(I.desdeBloque(b)), "nosalgas");
});

test("/prevision, Plentzia ~2,5 m y Castro ~1,1 m con techo; Donostia sin cambios", () => {
  const p = temporal("plentzia", 7.55).bloques[0];
  assert.equal(p.orillaTecho, true);
  assert.ok(Math.abs(centro(p.alturaMarAbierto) * p.coefTecho - 2.5) <= 0.3, `Plentzia ${p.altura}`);
  const c = temporal("castrourdiales", 6.15).bloques[0];
  assert.equal(c.orillaTecho, true);
  assert.ok(Math.abs(centro(c.alturaMarAbierto) * c.coefTecho - 1.1) <= 0.25, `Castro ${c.altura}`);
  // Donostia (y Pasaia con su cámara): fuera de calibración, como antes (el
  // camino de los spots sin cámara: mar abierto en Donostia, el abrigo
  // estático del puerto en Pasaia).
  for (const slug of ["donostia", "pasaia"]) {
    const d = temporal(slug, 6.35).bloques[0];
    assert.equal(d.orillaFiable, false, slug);
    assert.equal(d.orillaTecho, undefined, slug);
    assert.equal(d.coefTecho, undefined, slug);
    assert.deepEqual(d.altura, oleajeCostero(slug, 6.35, 315).altura, slug);
  }
  assert.deepEqual(temporal("donostia", 6.35).bloques[0].altura, temporal("donostia", 6.35).bloques[0].alturaMarAbierto);
});

test("el techo no alimenta la regla de vecinos ni la corrección por cámara ni el examen", () => {
  const bakio = temporal("bakio", 7.45), sopelana = temporal("sopelana", 7.25), plentzia = temporal("plentzia", 7.55);
  const spots = [bakio, sopelana, plentzia];
  const { spots: revisados } = revisarVecinos(spots, { camaraDe: (slug) => slug });
  for (const [a, b] of revisados.map((s, i) => [s, spots[i]])) {
    assert.deepEqual(a.bloques[0].altura, b.bloques[0].altura, `${a.slug}: los vecinos no lo tocan`);
    assert.equal(a.bloques[0].revisadoVecinos, undefined);
  }
  // Una lectura de cámara reciente no corrige el bloque con techo.
  const lect = { bakio: { fecha: new Date().toISOString(), estimacion: 3.5, cociente: 1.4, marAbierto: 7.45, encuadre: "principal" } };
  const conCam = aplicarCamarasASpots([bakio], lect);
  assert.deepEqual(conCam[0].bloques[0].altura, bakio.bloques[0].altura);
  assert.equal(conCam[0].bloques[0].fuenteAltura, undefined);
  // El examen diario de la ola no examina (ni castiga) a la cámara por el techo.
  assert.deepEqual(capturas({ spots: [bakio] }), []);
});
