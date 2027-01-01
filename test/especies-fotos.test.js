// Fotos con licencia libre en «Cómo reconocer X» (2026-12-03). Datos en
// datos/especies-fotos.json (scripts/especies-fotos/generar.mjs) e imágenes
// propias en assets/img/especies/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

import { bloqueReconocer, conBloquesEspecie, fotoValida, figuraFoto, imagenLd } from "../functions/_lib/seo/fichas-especie.js";
import { licenciaValida, textoPlano, taxonDeEspecie } from "../scripts/especies-fotos/generar.mjs";
import { SPOTS } from "../functions/prevision.js";
import { spotsIberia } from "../functions/_lib/seo/paginas-ib.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const datos = JSON.parse(leer("assets/datos/especies.json"));
const fotos = JSON.parse(leer("datos/especies-fotos.json"));
const especie = (id) => datos.especies.find((e) => e.id === id);
const LIBRES = /^(CC0|Dominio público|CC BY(-SA)? \d(\.\d)?)$/;
const PROHIBIDA = /\b(NC|ND)\b|non-?commercial|no ?deriv|\/by-nc|\/by-nd|-nc-|-nd\//i;

test("cada foto: licencia libre, autor, página de Commons y fichero propio", () => {
  const ids = Object.keys(fotos.fotos);
  assert.ok(ids.length >= 40, `solo ${ids.length} fotos`);
  for (const [id, f] of Object.entries(fotos.fotos)) {
    assert.ok(especie(id), `${id} no está en especies.json`);
    assert.ok(fotoValida(f), id);
    assert.match(f.licencia, LIBRES, id);
    assert.ok(f.autor.trim() && !/[<>]/.test(f.autor), `${id}: autor en texto`);
    assert.match(f.fuente_url, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, id);
    assert.match(f.licencia_url, /^https:\/\/creativecommons\.org\//, id);
    assert.ok(esRutaPermitida(f.archivo), `${id}: ruta no pública`);
    const disco = new URL(`..${f.archivo}`, import.meta.url);
    assert.ok(existsSync(disco), `${id}: falta ${f.archivo}`);
    assert.ok(statSync(disco).size <= 100 * 1024, `${id}: imagen de más de 100 KB`);
    assert.ok(f.ancho > 0 && f.ancho <= 800 && f.alto > 0, id);
  }
  // Una especie, o tiene foto, o dice por qué no.
  for (const e of datos.especies) assert.ok(fotos.fotos[e.id] || fotos.sin_foto[e.id], `${e.id} sin foto ni motivo`);
});

test("ninguna licencia NC/ND ni dudosa", () => {
  for (const [id, f] of Object.entries(fotos.fotos)) {
    assert.doesNotMatch(f.licencia, PROHIBIDA, id);
    assert.doesNotMatch(f.licencia_url, PROHIBIDA, id);
  }
  assert.equal(licenciaValida("CC BY-NC-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0"), null);
  assert.equal(licenciaValida("CC BY-ND 2.0", "https://creativecommons.org/licenses/by-nd/2.0"), null);
  assert.equal(licenciaValida("GFDL", "https://www.gnu.org/copyleft/fdl.html"), null);
  assert.equal(licenciaValida("", ""), null);
  assert.deepEqual(licenciaValida("CC BY-SA 4.0", "http://creativecommons.org/licenses/by-sa/4.0"), { licencia: "CC BY-SA 4.0", licencia_url: "https://creativecommons.org/licenses/by-sa/4.0" });
  assert.equal(licenciaValida("CC0", "").licencia, "CC0");
  assert.equal(licenciaValida("Public domain", "").licencia, "Dominio público");
});

test("generador: texto plano del autor y taxón buscado sin inventar especies", () => {
  assert.equal(textoPlano('<a href="//commons.wikimedia.org/wiki/User:X">Ana &amp; Luis</a>'), "Ana & Luis");
  assert.equal(taxonDeEspecie(especie("lubina")), "Dicentrarchus labrax");
  assert.equal(taxonDeEspecie(especie("nz-snapper")), "Chrysophrys auratus");
  assert.equal(taxonDeEspecie(especie("raya")), "Raja clavata");
  assert.equal(taxonDeEspecie(especie("urta")), null, "sin nombre científico, sin foto");
  assert.equal(taxonDeEspecie(especie("chicharro_canario")), null, "Trachurus spp.: no se elige especie al azar");
});

const FOTO = { archivo: "/assets/img/especies/lubina.webp", autor: 'Ana <b>"Pez"</b> & Co', licencia: "CC BY-SA 4.0", licencia_url: "https://creativecommons.org/licenses/by-sa/4.0", fuente_url: "https://commons.wikimedia.org/wiki/File:Dicentrarchus_labrax.jpg", ancho: 800, alto: 533, taxon: "Dicentrarchus labrax" };

test("figura y atribución en es/en/pt, escapadas y sin on*=", () => {
  const e = especie("lubina");
  const pie = { es: "Foto:", en: "Photo:", pt: "Fotografia:" };
  for (const idioma of ["es", "en", "pt"]) {
    const html = bloqueReconocer(e, datos, idioma, FOTO);
    assert.match(html, /<figure class="foto-especie"><img src="\/assets\/img\/especies\/lubina\.webp" alt="[^"]+ \(Dicentrarchus labrax\)" width="800" height="533" loading="lazy" decoding="async">/, idioma);
    assert.ok(html.includes(`<figcaption>${pie[idioma]} Ana &lt;b&gt;&quot;Pez&quot;&lt;/b&gt; &amp; Co · <a href="https://creativecommons.org/licenses/by-sa/4.0"`), idioma);
    assert.match(html, /CC BY-SA 4\.0<\/a> · <a href="https:\/\/commons\.wikimedia\.org\/wiki\/File:Dicentrarchus_labrax\.jpg"[^>]*>Wikimedia Commons<\/a><\/figcaption><\/figure>/, idioma);
    assert.doesNotMatch(html, /\son[a-z]+=/i, idioma);
    assert.doesNotMatch(html, /licencia libre de esta|freely licensed photo|licença livre/, idioma);
  }
  assert.match(bloqueReconocer(e, datos, "en", { ...FOTO, licencia: "Dominio público", licencia_url: "https://creativecommons.org/publicdomain/mark/1.0/" }), /Public domain<\/a>/);
  // Sin foto válida: lo dice (nunca esconder el bloque).
  assert.match(bloqueReconocer(e, datos, "es", { ...FOTO, licencia: "CC BY-NC 4.0" }), /No tenemos una foto con licencia libre/);
  assert.match(bloqueReconocer(especie("urta"), datos, "pt", null), /Não temos uma fotografia/);
  assert.equal(figuraFoto(e, { ...FOTO, fuente_url: "https://example.com/x.jpg" }, "es"), "");
});

test("las fotos reales salen en las fichas de los tres idiomas", () => {
  const [id, f] = Object.entries(fotos.fotos)[0];
  for (const idioma of ["es", "en", "pt"]) {
    const html = bloqueReconocer(especie(id), datos, idioma, f);
    assert.ok(html.includes(`src="${f.archivo}"`), `${id} ${idioma}`);
    assert.match(html, /<figcaption>/);
  }
});

test("ImageObject en JSON-LD válido junto al que ya hay; título y h1 intactos", () => {
  const base = '<html><head><title>Lubina | Costaviva</title><meta name="description" content="D"><script type="application/ld+json">{"@context":"https://schema.org","@type":"Article"}</script></head><body><h1>Lubina</h1>\n<p class="intro">Hola.</p></body></html>';
  const html = conBloquesEspecie(base, { e: especie("lubina"), especiesDatos: datos, spots: spotsIberia(SPOTS), mes: 12, idioma: "es", foto: FOTO });
  assert.ok(html.includes("<title>Lubina | Costaviva</title>") && html.includes("<h1>Lubina</h1>") && html.includes('content="D"'));
  const lds = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
  assert.equal(lds.length, 2);
  const img = lds.find((x) => x["@type"] === "ImageObject");
  assert.ok(img);
  assert.equal(img.contentUrl, "https://costaviva.org/assets/img/especies/lubina.webp");
  assert.equal(img.creator.name, FOTO.autor);
  assert.equal(img.license, FOTO.licencia_url);
  assert.equal(img.acquireLicensePage, FOTO.fuente_url);
  assert.match(img.creditText, /^Foto: .* · CC BY-SA 4\.0 · Wikimedia Commons$/);
  assert.ok(img.copyrightNotice);
  assert.ok(html.includes("\\u003cb>"), "el < del autor va escapado dentro del JSON-LD");
  for (const idioma of ["en", "pt"]) assert.match(imagenLd(especie("lubina"), FOTO, idioma).creditText, idioma === "en" ? /^Photo:/ : /^Fotografia:/);
  // Sin foto, ningún ImageObject.
  const sin = conBloquesEspecie(base, { e: especie("urta"), especiesDatos: datos, spots: spotsIberia(SPOTS), mes: 12, idioma: "es" });
  assert.doesNotMatch(sin, /ImageObject/);
});

test("_headers: caché de una semana para las fotos de especies", () => {
  assert.match(leer("_headers"), /^\/assets\/img\/especies\/\*\n\s+Cache-Control: public, max-age=604800$/m);
});
