// test/me-lo-quedo.test.js — «¿Me la puedo quedar?» tras la foto
// (assets/js/me-lo-quedo.js): zona, veda e incertidumbre de la talla.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Q from "../assets/js/me-lo-quedo.js";

const DATOS = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const esp = (id) => DATOS.especies.find((e) => e.id === id);
const ENERO = new Date(2027, 0, 3, 12);
const JUNIO = new Date(2027, 5, 10, 12);

test("la talla mínima depende de la zona (datos reales de especies.json)", () => {
  const lub = esp("lubina");
  // Euskadi (Gobierno Vasco) 42; Mediterráneo 23; Canarias 22; Portugal 36.
  assert.equal(Q.normaDe(lub, { region: "cantabrico", lat: 43.42, lon: -2.7, fecha: JUNIO }).minima.cm, 42);
  assert.equal(Q.normaDe(lub, { region: "mediterraneo", lat: 41.3, lon: 2.2, fecha: JUNIO }).minima.cm, 23);
  assert.equal(Q.normaDe(lub, { region: "canarias", lat: 28.1, lon: -15.4, fecha: JUNIO }).minima.cm, 22);
  assert.equal(Q.normaDe(lub, { region: "portugal", lat: 38.7, lon: -9.4, fecha: JUNIO }).minima.cm, 36);
  // Nueva Zelanda: solo enlace a MPI, ninguna cifra → sin mínima (nunca inventar).
  assert.equal(Q.normaDe(lub, { region: "nz_central", lat: -41.3, lon: 174.8, fecha: JUNIO }).minima, null);
  assert.equal(Q.normaDe(null, { region: "cantabrico" }).minima, null);
});

test("veda: abadejo en enero en el Cantábrico, hasta el 30/4; en junio no", () => {
  const n = Q.normaDe(esp("abadejo"), { region: "cantabrico", lat: 43.4, lon: -3.8, fecha: ENERO });
  assert.equal(n.veda.tipo, "veda_recreativa");
  assert.equal(n.veda.hasta.getMonth(), 3);
  assert.equal(n.veda.hasta.getDate(), 30);
  assert.equal(Q.normaDe(esp("abadejo"), { region: "cantabrico", lat: 43.4, lon: -3.8, fecha: JUNIO }).veda, null);
  const r = Q.decidir({ talla: 60, medida: "usuario", minima: n.minima, veda: n.veda });
  assert.equal(r.estado, "veda");
  // Todo el año (mero en Portugal): sin «hasta».
  const mero = Q.normaDe(esp("mero"), { region: "portugal", lat: 38.7, lon: -9.4, fecha: JUNIO });
  assert.equal(mero.veda.todoElAnio, true);
  assert.equal(mero.veda.hasta, null);
});

test("finVeda cruza el año y no da fecha fuera de veda", () => {
  const f = Q.finVeda([11, 12, 1, 2], new Date(2026, 11, 15));
  assert.deepEqual([f.getFullYear(), f.getMonth(), f.getDate()], [2027, 1, 28]);
  assert.equal(Q.finVeda([5, 6], ENERO), null);
  assert.equal(Q.finVeda([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], ENERO), null);
});

test("talla escrita por el usuario: quedar / devolver exactos", () => {
  const minima = { cm: 25 };
  assert.equal(Q.decidir({ talla: 27, medida: "usuario", minima }).estado, "quedar");
  assert.equal(Q.decidir({ talla: 25, medida: "usuario", minima }).estado, "quedar");
  assert.equal(Q.decidir({ talla: 24.5, medida: "usuario", minima }).estado, "devolver");
  assert.equal(Q.decidir({ talla: 27, medida: "usuario", minima }).margen, null);
});

test("talla de la foto: sin ✅ si el límite cae dentro del margen", () => {
  const minima = { cm: 25 };
  assert.equal(Q.decidir({ talla: 27, margen: 3, minima }).estado, "comprobar");
  assert.equal(Q.decidir({ talla: 23, margen: 3, minima }).estado, "comprobar");
  assert.equal(Q.decidir({ talla: 28, margen: 3, minima }).estado, "quedar");
  assert.equal(Q.decidir({ talla: 21, margen: 3, minima }).estado, "devolver");
  // Sin margen de la foto: 10 % (mínimo 2 cm).
  assert.equal(Q.margenFoto(30, null), 3);
  assert.equal(Q.margenFoto(12, undefined), 2);
  assert.equal(Q.decidir({ talla: 27, minima }).estado, "comprobar");
  assert.equal(Q.decidir({ talla: 27, minima }).margen, 3);
});

test("sin mínima registrada o sin talla: nunca se inventa un límite", () => {
  assert.equal(Q.decidir({ talla: 30, minima: null }).estado, "sin_minima");
  assert.equal(Q.decidir({ talla: null, minima: null }).estado, "sin_talla");
  assert.equal(Q.decidir({ talla: null, minima: { cm: 25 } }).estado, "sin_talla");
  assert.equal(Q.decidir({ talla: 0, minima: { cm: 25 } }).estado, "sin_talla");
});

test("diario.html usa la decisión pura, sin llamadas de IA de más", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /import \* as MeLoQuedo from "\/assets\/js\/me-lo-quedo\.js"/);
  assert.match(html, /MeLoQuedo\.decidir\(/);
  assert.equal((html.match(/fetch\("\/identificar-captura"/g) || []).length, 1);
  for (const l of ["es", "en", "pt"]) {
    const t = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    for (const k of ["titulo", "quedar", "quedar_foto", "devolver", "devolver_foto", "comprobar", "veda", "veda_siempre", "sin_minima", "sin_minima_talla", "sin_talla", "nota"]) {
      assert.ok(t.includes(`"diario.quedo.${k}"`), `${l}: diario.quedo.${k}`);
    }
    for (const linea of t.split("\n").filter((x) => x.includes('"diario.quedo.'))) assert.doesNotMatch(linea, /cuadrilla/i);
  }
});
