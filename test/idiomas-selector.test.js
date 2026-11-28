// test/idiomas-selector.test.js — selector de idioma y aviso en las páginas públicas (2026-11-28).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selectorIdioma, documento } from "../functions/_lib/seo/base.js";

test("selector: enlaces a la misma página en los otros idiomas que existen", () => {
  const es = selectorIdioma("/spots/bakio", "es", ["es", "en", "pt"]);
  assert.match(es, /href="\/en\/spots\/bakio" hreflang="en"/);
  assert.match(es, /href="\/pt\/spots\/bakio" hreflang="pt"/);
  assert.doesNotMatch(es, /Español/);
  assert.equal(selectorIdioma("/spots/bakio", "es", ["es"]), "");
  assert.match(selectorIdioma("/mareas/bakio", "en", ["es", "en", "pt"]), /href="\/mareas\/bakio"[^>]*>🌐 Español/);
});

test("documento: selector y script del aviso solo si hay otros idiomas y no es noindex; sin redirecciones", () => {
  const conAlt = documento({ titulo: "t", descripcion: "d", ruta: "/spots/bakio", cuerpo: "", alternos: ["es", "en", "pt"] });
  assert.match(conAlt, /class="nav-publica selector-idioma"/);
  assert.match(conAlt, /src="\/assets\/js\/idioma-sugerido\.js" defer/);
  const solo = documento({ titulo: "t", descripcion: "d", ruta: "/x", cuerpo: "" });
  assert.doesNotMatch(solo, /selector-idioma|idioma-sugerido/);
  const no = documento({ titulo: "t", descripcion: "d", ruta: "/spots/bakio", cuerpo: "", alternos: ["es", "en"], noindex: true });
  assert.doesNotMatch(no, /selector-idioma/);
  const js = readFileSync("assets/js/idioma-sugerido.js", "utf8").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(js, /location\.(href|replace|assign)\s*=|location\.replace\(|document\.cookie/);
  assert.match(js, /navigator\.webdriver/);
});
