// Etiquetado de olas en cuadrícula (2026-12-04, Mikel: «cuadrículas de 20 y
// poder seleccionar varias y asignarles una altura, para ir más rápido»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../etiquetar-olas.html", import.meta.url), "utf8");

test("20 fotos por página, agrupadas por cámara", () => {
  assert.match(html, /const POR_PAGINA = 20;/);
  assert.match(html, /a\.camara\.localeCompare\(b\.camara\)/);
});

test("varias seleccionadas se guardan con un solo insert de la misma banda", () => {
  assert.match(html, /from\("oleaje_etiquetas"\)\.insert\(\s*elegidas\.map\(/);
  assert.match(html, /id="selTodas"/);
  for (const b of ["<0.5", "0.5-1", "1-2", "2-3", ">3"]) assert.ok(html.includes(`data-banda="${b}"`), b);
});

test("sigue siendo solo para admin y sin manejadores en línea (CSP)", () => {
  assert.match(html, /rpc\("es_admin"\)/);
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});
