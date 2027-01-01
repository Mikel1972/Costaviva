// test/supabase-propio.test.js — supabase-js alojado aquí y módulos sin volver a
// bajar los diccionarios (2027-01-01, /tabla esperaba a esm.sh con poca
// cobertura). Ver scripts/vendor/supabase-js.sh y assets/js/ya-cargado.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const RAIZ = new URL("..", import.meta.url).pathname;
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");
const VERSION = "2.121.0";
const URL_SUPA = `/assets/vendor/supabase-js-${VERSION}/supabase.esm.js`;
const INTEGRIDAD = "sha384-lE2zpzUXTeBGV3oqtxtJaF2wPy46ixWwAnXt/HbOwZKXoJq2KvJn4zvAjncimJVr";

// Páginas y scripts del navegador (sin test/, scripts/, functions/ ni vendor).
function ficheros(dir = "", fuera = /^(test|scripts|functions|node_modules|assets\/vendor|datos|datos-robots|\.)/) {
  const r = [];
  for (const f of readdirSync(join(RAIZ, dir))) {
    const rel = dir ? `${dir}/${f}` : f;
    if (fuera.test(rel)) continue;
    if (statSync(join(RAIZ, rel)).isDirectory()) r.push(...ficheros(rel, fuera));
    else if (/\.(html|js|mjs)$/.test(f)) r.push(rel);
  }
  return r;
}
const TODOS = ficheros();
const PAGINAS = TODOS.filter((f) => f.endsWith(".html"));

test("supabase-js: un solo fichero alojado aquí, sin importaciones de fuera, con su integridad y licencias", () => {
  const js = readFileSync(join(RAIZ, URL_SUPA));
  assert.equal(`sha384-${createHash("sha384").update(js).digest("base64")}`, INTEGRIDAD, "el fichero cambió: rehacerlo con scripts/vendor/supabase-js.sh y actualizar INTEGRIDAD y las páginas");
  const s = js.toString();
  assert.doesNotMatch(s, /\b(import|from)\s*["'](https?:|\/\/|\/)/, "todo empaquetado, nada que importar");
  assert.match(s, /export\{[^}]*as createClient/);
  const lic = leer(`assets/vendor/supabase-js-${VERSION}/LICENSE`);
  for (const p of ["supabase-js", "auth-js", "postgrest-js", "realtime-js", "storage-js", "functions-js", "phoenix", "tslib", "iceberg-js"]) assert.match(lic, new RegExp(`=+ (@supabase/)?${p}@`), p);
  assert.match(lic, /MIT License/);
});

test("nadie importa de esm.sh; quien importa supabase-js lo hace de aquí y la página lo precarga con integrity", () => {
  assert.ok(PAGINAS.length > 20);
  for (const f of TODOS) assert.doesNotMatch(leer(f).replace(/<!--[\s\S]*?-->/g, ""), /["']https:\/\/esm\.sh\//, f);
  const usan = TODOS.filter((f) => leer(f).includes(URL_SUPA));
  assert.ok(usan.length >= 11, `pocas páginas usan supabase-js: ${usan}`);
  const enlace = `<link rel="modulepreload" href="${URL_SUPA}" integrity="${INTEGRIDAD}">`;
  for (const f of usan.filter((x) => x.endsWith(".html"))) {
    const s = leer(f);
    const i = s.indexOf(enlace);
    assert.ok(i > 0, `${f}: falta el modulepreload con integrity`);
    const imp = s.indexOf(`from "${URL_SUPA}"`);
    if (imp >= 0) assert.ok(i < imp, `${f}: el modulepreload va antes del import`);
  }
  // Las páginas que cargan assets/js/comunidad.js (que importa supabase-js) también.
  for (const f of PAGINAS.filter((x) => leer(x).includes('src="/assets/js/comunidad.js"'))) assert.ok(leer(f).includes(enlace), f);
  // sw.js ya no guarda nada de fuera.
  const sw = leer("sw.js");
  assert.doesNotMatch(sw, /esm\.sh"/);
});

test("mapa de importación: tras i18n.js, manda a un módulo vacío lo ya cargado; solo en páginas con i18n.js clásico", () => {
  const MAPA = '<script type="importmap">{"imports":{"/assets/i18n/es.js":"/assets/js/ya-cargado.js","/assets/i18n/en.js":"/assets/js/ya-cargado.js","/assets/i18n/pt.js":"/assets/js/ya-cargado.js","/assets/js/i18n.js":"/assets/js/ya-cargado.js"}}</script>';
  JSON.parse(MAPA.replace(/<\/?script[^>]*>/g, ""));
  let n = 0;
  for (const f of PAGINAS) {
    const s = leer(f);
    const k = s.indexOf('<script src="/assets/js/i18n.js"></script>');
    if (k < 0) { assert.ok(!s.includes('type="importmap"') || f.startsWith("scripts/"), `${f}: mapa sin i18n.js clásico`); continue; }
    n++;
    const m = s.indexOf(MAPA);
    assert.ok(m > k, `${f}: falta el mapa de importación tras i18n.js`);
    assert.doesNotMatch(s.slice(0, m), /type=["']module["']|modulepreload/, `${f}: el mapa va antes de cualquier módulo`);
  }
  assert.ok(n >= 10);
  assert.equal(leer("assets/js/ya-cargado.js").replace(/\/\/.*$/gm, "").trim(), "export {};");
  // Node y las Functions siguen con los diccionarios de verdad.
  const mod = leer("assets/js/i18n-modulo.js");
  for (const d of ["es", "en", "pt"]) assert.match(mod, new RegExp(`import "\\.\\./i18n/${d}\\.js";`));
});
