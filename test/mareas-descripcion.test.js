// Descripción de las páginas de mareas sin horas ni valores, páginas
// congeladas por medidas de SEO en curso y lastmod del día en el sitemap
// (2026-12-02, captura de Google de Mikel: «hace 5 días — próxima pleamar
// 17:55»). Sin red. Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { descripcionMarea, descripcionCongelada, DESCRIPCION_CONGELADA } from "../functions/_lib/seo/descripcion-mareas.js";
import { renderizarPagina } from "../functions/mareas/[slug].js";
import { IB } from "../functions/_lib/seo/paginas-ib.js";
import { sitemapConFechaDelDia, contenidoDiario, fechaUTC } from "../functions/_lib/seo/sitemap.js";
import { sitemapDelDia } from "../functions/_middleware.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const desc = (h) => /<meta name="description" content="([^"]*)"/.exec(h)?.[1];
const og = (h) => /<meta property="og:description" content="([^"]*)"/.exec(h)?.[1];
const tw = (h) => /<meta name="twitter:description" content="([^"]*)"/.exec(h)?.[1];
const titulo = (h) => /<title>([^<]*)<\/title>/.exec(h)?.[1];
const h1 = (h) => /<h1>([\s\S]*?)<\/h1>/.exec(h)?.[1];

const spot = (slug, nombre) => ({
  slug, nombre, lat: 43.43, lon: -2.81, actualizado: "2026-12-02T21:53:49.555Z",
  bloques: [{ hora: "9pm", altura: [0.6, 0.8], periodo: 11, viento: 15, dirViento: "S", tempAgua: 15.5 }],
  marea: {
    altura: 2.1, tendencia: "subiendo", coeficiente: 70,
    proximas: [{ tipo: "pleamar", hora: "17:55", altura: 4.03 }, { tipo: "bajamar", hora: "23:52", altura: 0.73 }],
  },
});
const SIN_HORAS = /\d{1,2}:\d{2}|\d+(?:[.,]\d+)?\s*(?:m\b|km\/h|°C)/;

test("descripcionMarea: sin horas ni valores, en los tres idiomas", () => {
  assert.equal(
    descripcionMarea("Bakio"),
    "Tabla de mareas de Bakio hoy y mañana: horas de pleamar y bajamar, coeficiente, oleaje, viento y temperatura del agua. Se actualiza cada hora, gratis y sin cuenta.",
  );
  for (const l of ["es", "pt", "en"]) {
    const d = descripcionMarea("Bakio", l);
    assert.match(d, /Bakio/);
    assert.doesNotMatch(d, SIN_HORAS, l);
    assert.ok(d.length >= 60 && d.length <= 200, `${l}: ${d.length}`);
  }
  assert.match(descripcionMarea("Bakio", "pt"), /^Tabela de marés de Bakio hoje e amanhã/);
  assert.match(descripcionMarea("Bakio", "en"), /^Tide times for Bakio today and tomorrow/);
});

test("/mareas/<spot>: descripción, og y twitter sin horas; título y h1 iguales; horas en la página", () => {
  const h = renderizarPagina(spot("bakio", "Bakio"), []);
  assert.equal(desc(h), descripcionMarea("Bakio"));
  assert.equal(og(h), desc(h));
  assert.equal(tw(h), desc(h));
  assert.doesNotMatch(desc(h), SIN_HORAS);
  assert.equal(titulo(h), "Tabla de mareas de Bakio hoy y mañana: pleamar y bajamar");
  assert.match(h, /17:55/, "la hora real sigue en la página");
  assert.match(h, /23:52/);
  // Sin datos (/prevision con error): la misma descripción.
  assert.equal(desc(renderizarPagina({ slug: "bakio", nombre: "Bakio", bloques: [], marea: null }, [])), descripcionMarea("Bakio"));
});

test("congeladas: Getxo, Las Palmas, Santander y Santoña (desde el 2026-12-09) y NZ (desde el 2026-12-12) ya llevan la descripción sin horas", () => {
  for (const [slug, nombre] of [["getxo", "Getxo (Ereaga)"], ["laspalmas", "Las Palmas"], ["santander", "Santander"], ["santona", "Santoña"]]) {
    assert.equal(descripcionCongelada(`/mareas/${slug}`), false, slug);
    const h = renderizarPagina(spot(slug, nombre), []);
    assert.doesNotMatch(desc(h), /17:55|23:52/, slug);
    // Santoña lleva desde el 2026-12-24 título y descripción propios
    // (medida titulos-gsc-dic, test/titulos-gsc-dic.test.js), también sin horas.
    if (slug === "santona") { assert.match(titulo(h), /^Mareas Santoña y Noja hoy/); continue; }
    assert.match(desc(h), /^Tabla de mareas de .+ hoy y mañana: horas de pleamar y bajamar/, slug);
    assert.match(titulo(h), /^Tabla de mareas de .+ hoy y mañana/);
  }
  for (const r of ["/mareas/bakio", "/mareas/getxo2", "/pt/mareas/getxo", "/en/tides/santander"]) assert.equal(descripcionCongelada(r), false, r);
  // mareas-nz-hoy-y-manana acabó el 2026-12-12 (test/mareas-nz-kawakawa.test.js).
  for (const r of ["/mareas/nz-leigh", "/pt/mareas/nz-leigh", "/en/tides/nz-kawakawa-bay"]) assert.equal(descripcionCongelada(r), false, r);
  // Cada exclusión con su medida y fecha de fin (14 días desde la medida).
  const { medidas } = JSON.parse(leer("datos-robots/seo/medidas.json"));
  for (const x of DESCRIPCION_CONGELADA) {
    const m = medidas.find((y) => y.id === x.medida);
    assert.ok(m, x.medida);
    const fin = new Date(Date.parse(m.fecha) + 14 * 86400e3).toISOString().slice(0, 10);
    assert.equal(x.hasta, fin, x.medida);
  }
});

test("/pt/mareas y /en/tides de España y Portugal: descripción sin horas, título igual", () => {
  for (const l of ["pt", "en"]) {
    const { html } = IB[l].paginaMarea(spot("bakio", "Bakio"), []);
    assert.equal(desc(html), descripcionMarea("Bakio", l));
    assert.equal(og(html), desc(html));
    assert.match(titulo(html), l === "pt" ? /^Maré hoje em Bakio/ : /^Tide today at Bakio/);
    assert.match(h1(html), l === "pt" ? /Maré hoje em Bakio/ : /Tide today at Bakio/);
    assert.match(html, /17:55/);
  }
});

test("medidas.json: mareas-descripcion-fresca no incluye las páginas congeladas", () => {
  const { medidas } = JSON.parse(leer("datos-robots/seo/medidas.json"));
  const m = medidas.find((x) => x.id === "mareas-descripcion-fresca");
  assert.ok(m);
  const res = m.paginas.map((p) => new RegExp(p));
  const entra = (r) => res.some((re) => re.test(r));
  for (const r of ["/mareas/bakio", "/mareas/mundaka", "/pt/mareas/cascais", "/en/tides/bakio", "/pt/mareas/getxo"]) assert.ok(entra(r), r);
  for (const r of ["/mareas/getxo", "/mareas/laspalmas", "/mareas/santander", "/mareas/santona", "/mareas/nz-leigh", "/pt/mareas/nz-leigh",
    "/en/tides/nz-kawakawa-bay", "/mareas/region/pais-vasco", "/en/tides/region/portugal", "/mareas", "/spots/bakio"]) {
    assert.ok(!entra(r), r);
    if (descripcionCongelada(r)) assert.ok(!entra(r));
  }
});

test("sitemap: lastmod de hoy solo en las páginas que cambian cada día", () => {
  for (const r of ["/mareas/bakio", "/pt/mareas/cascais", "/en/tides/nz-leigh", "/spots/bakio", "/en/spots/nz-leigh", "/pt/spots/cascais",
    "/mareas/region/pais-vasco", "/en/tides/region/portugal", "/mareas"]) assert.ok(contenidoDiario(r), r);
  for (const r of ["/", "/spots", "/en/tides", "/pt/mareas", "/spots/region/galicia", "/spots/fishing-licence", "/en/spots/fishing-licence",
    "/especies/lubina", "/aprende/nudo-palomar", "/privacidad"]) assert.ok(!contenidoDiario(r), r);

  const xml = leer("sitemap.xml");
  const nuevo = sitemapConFechaDelDia(xml, "2026-12-02");
  const fechas = (x) => new Map([...x.matchAll(/<loc>https:\/\/costaviva\.org([^<]*)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map((m) => [m[1], m[2]]));
  const antes = fechas(xml);
  const despues = fechas(nuevo);
  assert.equal(despues.size, antes.size);
  assert.equal(despues.get("/mareas/bakio"), "2026-12-02");
  assert.equal(despues.get("/en/tides/bakio"), "2026-12-02");
  assert.equal(despues.get("/spots/bakio"), "2026-12-02");
  for (const [ruta, f] of antes) assert.equal(despues.get(ruta), contenidoDiario(ruta) ? "2026-12-02" : f, ruta);
  // Nunca hacia atrás.
  assert.equal(sitemapConFechaDelDia(nuevo, "2026-01-01"), nuevo);
  assert.match(fechaUTC(new Date("2026-12-02T23:30:00Z")), /^2026-12-02$/);
});

test("middleware: /sitemap.xml del día, sin ETag, y lo demás tal cual", async () => {
  const xml = leer("sitemap.xml");
  const r = await sitemapDelDia(new Response(xml, { headers: { "content-type": "application/xml", etag: '"abc"' } }), "2026-12-02");
  assert.equal(r.headers.get("content-type"), "application/xml");
  assert.equal(r.headers.get("etag"), null);
  const t = await r.text();
  assert.equal(t, sitemapConFechaDelDia(xml, "2026-12-02"));
  assert.match(t, /<loc>https:\/\/costaviva\.org\/mareas\/bakio<\/loc>\s*<lastmod>2026-12-02<\/lastmod>/);
  const no = new Response(null, { status: 304 });
  assert.equal(await sitemapDelDia(no), no);
});
