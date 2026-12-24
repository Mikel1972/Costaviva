// test/navegador/aviso-temporal.test.mjs — el aviso de temporal está QUITADO
// (2026-12-24, Mikel: «Tienes que quitar el aviso de temporal»). Aunque el
// robot deje un temporal activo en /fg/avisos/temporal.json, ni el mapa, ni
// /tabla, ni /empieza (tampoco con utm_campaign de temporal) abren la ventana.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const f of ["index.html", "tabla.html", "empieza.html"]) {
  test(`${f} no carga la ventana del aviso de temporal`, () => {
    const html = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(html, /src="\/assets\/js\/aviso-temporal-popup\.js"/);
    assert.doesNotMatch(html, /import\("\/assets\/js\/aviso-temporal-popup\.js"\)/);
  });
}
