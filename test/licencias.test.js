// test/licencias.test.js — licencia de pesca en fichas y página para visitantes (2026-11-28).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comunidadDeSpot, bloqueLicencia, paginaLicencia, COMUNIDADES } from "../functions/_lib/seo/licencias.js";

test("cada spot va a su comunidad (o a Portugal)", () => {
  assert.equal(comunidadDeSpot("corralejo", "canarias"), "canarias");
  assert.equal(comunidadDeSpot("guardamardelsegura", "mediterraneo"), "valencia");
  assert.equal(comunidadDeSpot("cabodepalos", "mediterraneo"), "murcia");
  assert.equal(comunidadDeSpot("palma", "mediterraneo"), "baleares");
  assert.equal(comunidadDeSpot("roses", "mediterraneo"), "cataluna");
  assert.equal(comunidadDeSpot("malaga", "mediterraneo"), "andalucia");
  assert.equal(comunidadDeSpot("cadiz", "golfo-de-cadiz"), "andalucia");
  assert.equal(comunidadDeSpot("matosinhos", "portugal"), "portugal");
  assert.equal(comunidadDeSpot("x", undefined), null);
});

test("bloque: enlace oficial verificado; sin enlace si no se pudo comprobar", () => {
  const en = bloqueLicencia("corralejo", "canarias", "en");
  assert.match(en, /gobiernodecanarias\.org\/pesca/);
  assert.match(en, /Royal Decree 347\/2011/);
  const murcia = bloqueLicencia("cartagena", "mediterraneo", "es");
  assert.doesNotMatch(murcia, /carm\.es/);
  assert.match(murcia, /Aquí la expide la Región de Murcia\./);
  assert.match(bloqueLicencia("matosinhos", "portugal", "pt"), /dgrm\.pt\/licenca-de-pesca-ludica/);
  for (const c of Object.values(COMUNIDADES)) if (c.url) assert.match(c.url, /^https:\/\/[^/]*(xunta\.gal|euskadi\.eus|gencat\.cat|gva\.es|juntadeandalucia\.es|caib\.es|gobiernodecanarias\.org)\//);
});

test("página en los tres idiomas, enlazada entre sí, en el sitemap y en las rutas", () => {
  for (const l of ["es", "en", "pt"]) {
    const h = paginaLicencia(l).html;
    assert.match(h, /hreflang="en" href="https:\/\/costaviva\.org\/en\/spots\/fishing-licence"/);
    assert.match(h, /dgrm\.pt/);
  }
  assert.match(readFileSync("functions/_lib/seo/sitemap.js", "utf8"), /\/spots\/fishing-licence/);
  for (const f of ["functions/spots/[slug].js", "functions/en/spots/[slug].js", "functions/pt/spots/[slug].js"]) assert.match(readFileSync(f, "utf8"), /paginaLicencia\("(es|en|pt)"\)/);
});
