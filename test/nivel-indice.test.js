// Niveles y colores de los índices (assets/js/nivel-indice.js, 2026-10-08).
// El fallo que corrige: el índice de pesca (alto = bueno) se pintaba con la
// escala del de mar (alto = malo) y un 77 salía en el color de "malo".
import { test } from "node:test";
import assert from "node:assert/strict";

await import("../assets/js/nivel-indice.js");
const { nivelMar, nivelPesca, colorNivel, COLORES } = globalThis.NivelIndice;

test("índice de pesca: alto es bueno", () => {
  assert.equal(nivelPesca(77), "bueno");
  assert.equal(nivelPesca(60), "bueno");
  assert.equal(nivelPesca(59), "medio");
  assert.equal(nivelPesca(40), "medio");
  assert.equal(nivelPesca(39), "malo");
  assert.equal(nivelPesca(0), "malo");
});

test("índice de mar (2026-12-23): alto es mejor, cuatro niveles 80 / 50 / 20", () => {
  assert.equal(nivelMar(100), "bueno");
  assert.equal(nivelMar(80), "bueno");
  assert.equal(nivelMar(79), "medio");
  assert.equal(nivelMar(50), "medio");
  assert.equal(nivelMar(49), "malo");
  assert.equal(nivelMar(20), "malo");
  assert.equal(nivelMar(19), "nosalgas");
  assert.equal(nivelMar(0), "nosalgas");
  assert.deepEqual(globalThis.NivelIndice.CORTES_MAR, [20, 50, 80]);
  assert.deepEqual(Object.keys(globalThis.NivelIndice.PALABRA_MAR), ["bueno", "medio", "malo", "nosalgas"]);
  // «No salgas» con su propio color, distinto de «mala».
  assert.notEqual(colorNivel("nosalgas"), colorNivel("malo"));
  assert.notEqual(colorNivel("nosalgas"), COLORES.sd);
});

test("sin dato: nivel sd en los dos, nunca un color de la escala", () => {
  for (const v of [null, undefined, NaN]) {
    assert.equal(nivelMar(v), "sd");
    assert.equal(nivelPesca(v), "sd");
  }
  assert.equal(colorNivel("sd"), COLORES.sd);
  assert.equal(colorNivel("raro"), COLORES.sd);
});

test("un 77 de pesca y un 85 de mar salen del mismo color (los dos son buenos)", () => {
  assert.equal(colorNivel(nivelPesca(77)), colorNivel(nivelMar(85)));
  assert.notEqual(colorNivel(nivelPesca(77)), colorNivel(nivelMar(20)));
});

test("el color «no salgas» del JS es el token --nota-nosalgas de tokens.css", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../assets/css/tokens.css", import.meta.url), "utf8");
  for (const [n, k] of [["bueno", "nota-bueno"], ["medio", "nota-medio"], ["malo", "nota-malo"], ["nosalgas", "nota-nosalgas"]]) {
    assert.ok(css.includes(`--${k}: ${COLORES[n]};`), `${k} = ${COLORES[n]}`);
  }
});
