// test/desplazamiento-horizontal.test.js — lógica pura de
// assets/js/desplazamiento-horizontal.js (2026-12-13, Mikel: «debo poder
// moverte hacia la derecha sin necesidad de bajar hasta abajo»): la barra
// propia pegada al pie refleja la tabla y la mueve, solo
// sale con la tabla en pantalla y ‹ › saltan un día (o una pantalla).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "../assets/js/desplazamiento-horizontal.js";

test("desborda solo si el contenido es más ancho que la caja", () => {
  assert.equal(D.desborda(3000, 1200), true);
  assert.equal(D.desborda(1200, 1200), false);
  assert.equal(D.desborda(1200.6, 1200), false);
});

test("pulgar: mide lo que se ve, recorre la pista y vuelve a la misma posición", () => {
  const g = (izquierda) => D.pulgar({ izquierda, max: 1800, anchoContenido: 3000, anchoVisible: 1200, anchoPista: 1100 });
  assert.deepEqual(g(0), { ancho: 440, izquierda: 0 });
  assert.deepEqual(g(1800), { ancho: 440, izquierda: 660 });
  assert.deepEqual(g(900), { ancho: 440, izquierda: 330 });
  assert.deepEqual(g(9999), { ancho: 440, izquierda: 660 }, "con tope");
  assert.equal(D.pulgar({ izquierda: 0, max: 50000, anchoContenido: 50000, anchoVisible: 300, anchoPista: 200 }).ancho, 32, "nunca menos de 32 px");
  // Ida y vuelta (tabla → pulgar → tabla) sin derivar más de lo que vale 1 px de pulgar.
  for (const x of [0, 137, 611, 1799]) {
    const p = g(x);
    const vuelta = D.desplazamientoDePulgar({ x: p.izquierda, anchoPista: 1100, anchoPulgar: p.ancho, max: 1800 });
    assert.ok(Math.abs(vuelta - x) <= 1800 / 660 + 1, `${x} → ${vuelta}`);
  }
  assert.equal(D.desplazamientoDePulgar({ x: -50, anchoPista: 1100, anchoPulgar: 440, max: 1800 }), 0);
  assert.equal(D.desplazamientoDePulgar({ x: 5000, anchoPista: 1100, anchoPulgar: 440, max: 1800 }), 1800);
  assert.equal(D.desplazamientoDePulgar({ x: 100, anchoPista: 300, anchoPulgar: 300, max: 1800 }), 0);
});

test("la fila solo se ve con la tabla en pantalla y desbordando", () => {
  const v = { arribaVista: 60, abajoVista: 744, desborda: true };
  assert.equal(D.filaVisible({ ...v, arribaTabla: 200, abajoTabla: 900 }), true);
  assert.equal(D.filaVisible({ ...v, arribaTabla: 900, abajoTabla: 1600 }), false, "aún más abajo (la ficha encima)");
  assert.equal(D.filaVisible({ ...v, arribaTabla: -900, abajoTabla: 40 }), false, "ya pasada");
  assert.equal(D.filaVisible({ ...v, desborda: false, arribaTabla: 200, abajoTabla: 900 }), false);
});

test("‹ › saltan al día anterior o siguiente, sin pasar de casi una pantalla", () => {
  // Ordenador: días de 600 px (cada 3 h), columna fija de 110 px.
  const pc = { bordes: [110, 710, 1310, 1910], fija: 110, visible: 1200, max: 2400 };
  assert.equal(D.destinoSalto({ ...pc, actual: 0, dir: 1 }), 600);
  assert.equal(D.destinoSalto({ ...pc, actual: 600, dir: 1 }), 1200);
  assert.equal(D.destinoSalto({ ...pc, actual: 650, dir: -1 }), 600);
  assert.equal(D.destinoSalto({ ...pc, actual: 600, dir: -1 }), 0);
  assert.equal(D.destinoSalto({ ...pc, actual: 1900, dir: 1 }), 2400, "tras el último día, al final");
  assert.equal(D.destinoSalto({ ...pc, actual: 2400, dir: 1 }), 2400);
  assert.equal(D.destinoSalto({ ...pc, actual: 0, dir: -1 }), 0);
  // Móvil: hoy va hora a hora (1000 px), la pantalla da 280 px útiles.
  const movil = { bordes: [110, 1110], fija: 110, visible: 390, max: 3000 };
  assert.equal(D.destinoSalto({ ...movil, actual: 0, dir: 1 }), 252);
  assert.equal(D.destinoSalto({ ...movil, actual: 1100, dir: -1 }), 1000);
});

test("la página monta la fila con ‹ › sin on*= y con sus textos traducidos", () => {
  const html = readFileSync(new URL("../tabla.html", import.meta.url), "utf8");
  assert.match(html, /id="desplazaTabla"/);
  assert.match(html, /data-salto="-1"[^>]*data-i18n-aria-label="tabla\.salto_antes"/);
  assert.match(html, /data-salto="1"[^>]*data-i18n-aria-label="tabla\.salto_despues"/);
  assert.match(html, /\.desplaza-tabla \{ position: sticky; bottom: 0;/);
  assert.match(html, /class="pista" role="scrollbar" aria-controls="detalleTabla"/);
  const vista = readFileSync(new URL("../assets/js/tabla-vista.js", import.meta.url), "utf8");
  assert.match(vista, /montarDesplazamientoHorizontal\(/);
  const mod = readFileSync(new URL("../assets/js/desplazamiento-horizontal.js", import.meta.url), "utf8");
  assert.match(mod, /prefers-reduced-motion: reduce/);
});
