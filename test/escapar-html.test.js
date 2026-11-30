// HTML guardado (auditoría 2026-11-30): los textos que escribe otra persona
// (nombre de grupo, apodo, especie, spot, ubicación pública) se escapan antes
// de ir a innerHTML en grupos.html, index.html y diario.html.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("grupos.html: los datos de la base pasan por esc()", () => {
  const h = leer("grupos.html");
  for (const crudo of ["${grupo.nombre}", "${s.autor_nombre}", "${c.autor_nombre}", "${u.autor_nombre}", "${u.nombre}", "${c.especie}", "${s.spot_nombre"]) {
    assert.ok(!h.includes(crudo), `sin escapar: ${crudo}`);
  }
  for (const ok of ["esc(grupo.nombre)", "esc(s.autor_nombre)", "esc(c.especie)", "esc(u.nombre)"]) assert.ok(h.includes(ok), ok);
  // La función escapa de verdad.
  const fuente = h.match(/function esc\(t\) \{[\s\S]*?\n\}/)[0];
  const esc = new Function(`${fuente}; return esc;`)();
  assert.equal(esc(`<img src=x onerror="a('b')">&`), "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
  assert.equal(esc(null), "");
});

test("index.html: el nombre de una ubicación pública se escapa en el marcador", () => {
  const h = leer("index.html");
  assert.ok(h.includes('<div class="etiqueta-spot">${escaparHtmlCam(s.nombre)}'));
});

test("diario.html: notas, especie y nombres de spot se escapan", () => {
  const h = leer("diario.html");
  for (const crudo of ["${captura.notas}", "${salida.notas}", "🐟 ${captura.especie}", ">${s.nombre}${s.esUsuario"]) {
    assert.ok(!h.includes(crudo), `sin escapar: ${crudo}`);
  }
});
