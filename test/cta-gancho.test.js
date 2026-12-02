// test/cta-gancho.test.js — llamada propia de cada página pública, debajo
// del dato (2026-12-02). Lo importa test/seo-paginas.test.js para que corra
// en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ctaGancho, tituloGancho, ganchoPermitido, spotConCamara, CONGELADAS } from "../functions/_lib/seo/cta-gancho.js";
import { crearPaginasIb } from "../functions/_lib/seo/paginas-ib.js";
import { paginaEspecie } from "../functions/_lib/seo/paginas.js";
import { renderizarPagina } from "../functions/mareas/[slug].js";
import { SPOTS } from "../functions/_lib/seo/carga.js";
import { datosEspeciesDePais } from "../functions/_lib/regiones-activas.js";
import { ahoraMadridISO } from "../functions/_lib/seo/base.js";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const especies = JSON.parse(leer("assets/datos/especies.json"));
const lubina = especies.especies.find((e) => e.id === "lubina");
const hoy = ahoraMadridISO().slice(0, 10);

const spot = (slug, nombre) => ({
  slug, nombre, lat: 43.43, lon: -2.81, actualizado: "2026-12-02T08:00:00Z",
  bloques: [{ hora: "9am", altura: [0.8, 1.2], periodo: 10, viento: 12, dirViento: "NO", tempAgua: 15 }],
  marea: { altura: 2.1, tendencia: "subiendo", coeficiente: 70, coeficienteSpot: true, proximas: [{ tipo: "pleamar", hora: "16:42", altura: 3.9 }, { tipo: "bajamar", hora: "22:50", altura: 0.9 }] },
});

test("textos: el lugar o la especie y lo que verá; con cámara solo si la hay en la app", () => {
  assert.equal(tituloGancho({ nombre: "Bakio", camara: true }), "Mira la cámara en directo y el índice de pesca de hoy en Bakio");
  assert.equal(tituloGancho({ nombre: "Cádiz", camara: false }), "Mira el índice de pesca de hoy y la mejor hora para salir en Cádiz");
  assert.equal(tituloGancho({ idioma: "en", nombre: "Bakio", camara: true }), "Watch the live camera and today's fishing score at Bakio");
  assert.equal(tituloGancho({ idioma: "pt", nombre: "Bakio", camara: true }), "Veja a câmara em direto e o índice de pesca de hoje em Bakio");
  assert.equal(tituloGancho({ tipo: "especie", nombre: "Lubina" }), "Lubina: mira hora a hora cuándo pica hoy en tu spot");
  assert.equal(spotConCamara("bakio"), true);
  assert.equal(spotConCamara("no-existe"), false);
  for (const idioma of ["es", "en", "pt"]) {
    const h = ctaGancho({ idioma, nombre: "<b>X</b>", camara: true });
    assert.match(h, /class="cta cta-gancho"/);
    assert.match(h, /<a class="cta-boton" href="\/login\?alta=1">/, "mismo destino y misma medición (paso_cta)");
    assert.match(h, /&lt;b&gt;X&lt;\/b&gt;/, "escapa el nombre");
    assert.doesNotMatch(h, /€|NZD|\$/, "sin precio");
    assert.doesNotMatch(h, /onclick|on[a-z]+=/i);
  }
  assert.match(ctaGancho({ nombre: "Bakio" }), /Pruébalo gratis 14 días →/);
  assert.match(ctaGancho({ nombre: "Bakio" }), /Sin tarjeta\. Al acabar sigues gratis con las mareas y las condiciones básicas\./);
});

test("medidas en curso: fichas de spot, /en/tides y mareas de NZ congeladas hasta el 10/12 (incluido)", () => {
  for (const r of ["/spots/bakio", "/pt/spots/bakio", "/en/spots/raglan", "/en/tides/bakio", "/mareas/nz-raglan", "/pt/mareas/nz-raglan", "/spots/region/galicia"]) {
    assert.equal(ganchoPermitido(r, "2026-12-10"), false, r);
    assert.equal(ganchoPermitido(r, "2026-12-11"), true, r);
  }
  for (const r of ["/mareas/bakio", "/pt/mareas/bakio", "/especies/lubina", "/en/species/lubina", "/pt/especies/lubina"]) assert.equal(ganchoPermitido(r, "2026-12-03"), true, r);
  // Cada «hasta» es el día 14 de su medida (datos-robots/seo/medidas.json).
  const medidas = JSON.parse(leer("datos-robots/seo/medidas.json")).medidas;
  for (const c of CONGELADAS) {
    const m = medidas.find((x) => x.id === c.medida);
    assert.ok(m, c.medida);
    const fin = new Date(Date.parse(`${m.fecha}T00:00:00Z`) + 14 * 86400000).toISOString().slice(0, 10);
    assert.equal(c.hasta, fin, c.medida);
  }
  assert.ok(medidas.find((x) => x.id === "cta-gancho"), "la medida nueva está apuntada");
});

test("/mareas/<spot> en español: titular propio encima del botón, debajo de los datos", () => {
  const h = renderizarPagina(spot("bakio", "Bakio"), []);
  const i = h.indexOf('<h2 class="gancho">Mira la cámara en directo y el índice de pesca de hoy en Bakio</h2>');
  assert.ok(i > h.indexOf("TEMPERATURA DEL AGUA"), "debajo de los datos de hoy");
  assert.ok(i < h.indexOf('<a class="cta" href="/login?alta=1">'), "encima del botón");
  assert.match(renderizarPagina(spot("cadiz", "Cádiz"), []), /<h2 class="gancho">Mira el índice de pesca de hoy y la mejor hora para salir en Cádiz<\/h2>/);
});

test("/pt/mareas/<spot>: bloque propio; /en/tides/<spot> solo al acabar su medida", () => {
  const pt = crearPaginasIb("pt").paginaMarea(spot("bakio", "Bakio"), [spot("bakio", "Bakio")]).html;
  assert.match(pt, /Veja a câmara em direto e o índice de pesca de hoje em Bakio/);
  assert.match(pt, /Experimente 14 dias grátis →/);
  const en = crearPaginasIb("en").paginaMarea(spot("bakio", "Bakio"), [spot("bakio", "Bakio")]).html;
  assert.equal(en.includes("cta-gancho"), hoy > "2026-12-10");
});

test("especies (es/en/pt): bloque propio con el nombre de la especie", () => {
  const es = paginaEspecie(lubina, datosEspeciesDePais(especies, "es"), SPOTS, 12).html;
  assert.match(es, /Lubina: mira hora a hora cuándo pica hoy en tu spot/);
  assert.doesNotMatch(es, /¿Cuándo pica hoy lubina\?/, "sustituye a la genérica");
  const en = crearPaginasIb("en").paginaEspecie(lubina, especies, SPOTS, 12).html;
  assert.match(en, /cta-gancho[\s\S]*see hour by hour when it bites today at your spot/);
  const pt = crearPaginasIb("pt").paginaEspecie(lubina, especies, SPOTS, 12).html;
  assert.match(pt, /cta-gancho[\s\S]*veja hora a hora quando pica hoje no seu pesqueiro/);
});

test("las fichas de spot y las páginas de NZ no llevan el gancho (medidas en curso)", () => {
  for (const f of ["functions/_lib/seo/paginas-en.js", "functions/_lib/seo/paginas-nz.js", "functions/_lib/seo/paginas-pt.js"]) assert.doesNotMatch(leer(f), /ctaGancho/, f);
  assert.equal((leer("functions/_lib/seo/paginas.js").match(/ctaGancho\(/g) || []).length, 1, "en paginas.js solo la ficha de especie");
});
