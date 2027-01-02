// /en/tides de Kawakawa Bay y Clarks Beach con título, descripción, h1 y texto
// propios (functions/_lib/seo/mareas-nz-propias.js, medida
// mareas-nz-kawakawa-clarks, 2027-01-01). Sin red. Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { MAREAS_NZ_PROPIAS, mareaNZPropia, bloqueHoyNZ, DESDE_MAREAS_NZ_PROPIAS } from "../functions/_lib/seo/mareas-nz-propias.js";
import { paginaMareaNZ, paginaSpotNZ, tituloMareaNZ } from "../functions/_lib/seo/paginas-en.js";
import { conExtraMareasNZ } from "../functions/_lib/seo/mareas-nz-extra.js";
import { tituloBuscador } from "../functions/_lib/seo/base.js";
import { SPOTS } from "../functions/prevision.js";
import { PUEBLOS_NZ } from "../functions/_lib/nz/pueblos-nz.js";
import { distanciaKm } from "../functions/_lib/nz/mareas-linz.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const LINZ = JSON.parse(leer("datos/nz/linz-puertos.json"));
const des = (x) => x.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const titulo = (h) => des(/<title>([^<]*)<\/title>/.exec(h)[1]);
const desc = (h) => des(/<meta name="description" content="([^"]*)"/.exec(h)[1]);
const h1 = (h) => des(/<h1>([\s\S]*?)<\/h1>/.exec(h)[1]);
const norm = (x) => x.toLowerCase().replace(/[^a-z0-9 ]+/g, " ");
const SIN_HORAS = /\d{1,2}:\d{2}|\d+(?:[.,]\d+)?\s*(?:m\b|km\/h|°C)/;

const lugar = (slug) => SPOTS.find((s) => s.slug === slug) || PUEBLOS_NZ.find((p) => p.slug === slug);
const dias = [
  { dia: "today", fechaISO: "2027-01-01", tipo: "pleamar", hora: "09:12", altura: 3.1, pasada: true },
  { dia: "today", fechaISO: "2027-01-01", tipo: "bajamar", hora: "15:20", altura: 0.6, pasada: false },
  { dia: "today", fechaISO: "2027-01-01", tipo: "pleamar", hora: "21:40", altura: 3.2, pasada: false },
  { dia: "tomorrow", fechaISO: "2027-01-02", tipo: "bajamar", hora: "03:30", altura: 0.5, pasada: false },
];
const pagina = (slug, d = dias) => {
  const sp = lugar(slug);
  return conExtraMareasNZ(paginaMareaNZ(sp, SPOTS, { dias: d }).html, sp, d, "en", Date.parse("2027-01-01T00:00:00Z"), []);
};

test("solo Kawakawa Bay y Clarks Beach, desde el 1/1", () => {
  // Otago desde el 2/1 (medida mareas-nz-otago, test/paua-nz.test.js);
  // Auckland, Northland y Tasman desde el 2/1 (medida mareas-nz-auckland-tasman).
  assert.deepEqual(Object.keys(MAREAS_NZ_PROPIAS).sort(), ["nz-clarks-beach", "nz-gulf-harbour", "nz-half-moon-bay", "nz-kaiteriteri", "nz-kaka-point", "nz-karitane", "nz-kawakawa-bay", "nz-matiatia", "nz-moeraki", "nz-tutukaka", "nz-waikawa-catlins"]);
  assert.equal(mareaNZPropia("nz-kawakawa-bay", "2026-12-31"), null);
  assert.ok(mareaNZPropia("nz-kawakawa-bay", DESDE_MAREAS_NZ_PROPIAS));
  assert.equal(mareaNZPropia("nz-waihi-beach", "2027-01-01"), null);
  // El resto sigue con el título de siempre.
  assert.equal(titulo(pagina("nz-waihi-beach")), tituloBuscador(tituloMareaNZ(lugar("nz-waihi-beach").nombre)));
});

test("título de 60 o menos que empieza por lo buscado; descripción de 155 o menos sin horas ni valores; h1 «tide times»", () => {
  for (const [slug, p] of Object.entries(MAREAS_NZ_PROPIAS)) {
    const html = pagina(slug);
    assert.equal(titulo(html), p.titulo, slug);
    assert.ok(p.titulo.length <= 60, `${slug}: ${p.titulo.length}`);
    assert.ok(norm(p.titulo).startsWith(norm(p.busqueda)), slug);
    assert.equal(desc(html), p.descripcion);
    assert.ok(p.descripcion.length >= 110 && p.descripcion.length <= 155, `${slug}: ${p.descripcion.length}`);
    assert.doesNotMatch(p.descripcion, SIN_HORAS);
    assert.match(p.descripcion, /LINZ/);
    assert.equal(h1(html), `${lugar(slug).nombre} tide times today`);
  }
  assert.notEqual(MAREAS_NZ_PROPIAS["nz-kawakawa-bay"].descripcion.replace(/Kawakawa Bay/g, "X"), MAREAS_NZ_PROPIAS["nz-clarks-beach"].descripcion.replace(/Clarks Beach/g, "X"));
});

test("arriba, las mareas de hoy con su altura (de la tabla de LINZ) antes de la tabla; sin datos, nada inventado", () => {
  for (const slug of Object.keys(MAREAS_NZ_PROPIAS)) {
    const html = pagina(slug);
    const hoy = html.indexOf('id="t-hoy-mareas"');
    assert.ok(hoy > html.indexOf("</h1>") && hoy < html.indexOf('id="t-tabla"'), slug);
    const bloque = html.slice(hoy, html.indexOf("</section>", hoy));
    for (const e of dias.filter((x) => x.dia === "today")) assert.ok(bloque.includes(`${e.hora}</span><span class="dato-det">${e.altura} m`), `${slug} ${e.hora}`);
    assert.doesNotMatch(bloque, /03:30/, "lo de mañana no va en «hoy»");
    assert.match(bloque, /passed/);
    const vacio = pagina(slug, []);
    assert.doesNotMatch(vacio, /t-hoy-mareas/);
    assert.doesNotMatch(vacio.replace(/<script[\s\S]*?<\/script>/g, ""), /\b\d{2}:\d{2}\b.*High tide/);
  }
  assert.equal(bloqueHoyNZ("X", []), "");
});

test("texto: puerto, diferencias y alturas iguales a las del catálogo de LINZ", () => {
  for (const [slug, p] of Object.entries(MAREAS_NZ_PROPIAS)) {
    const sec = LINZ.secundarios[p.puerto.id];
    assert.ok(sec, p.puerto.id);
    const est = LINZ.secundarios[sec.estandar];
    assert.equal(sec.nombre, p.puerto.nombre);
    assert.equal(est.nombre, p.puerto.estandar);
    assert.equal(sec.aproximado, false);
    for (const [k, v] of [["dif_pleamar_min", "difPleamar"], ["dif_bajamar_min", "difBajamar"], ["mhws", "mhws"], ["mhwn", "mhwn"], ["mlwn", "mlwn"], ["mlws", "mlws"]]) assert.equal(sec[k], p.puerto[v], `${slug} ${k}`);
    assert.equal(est.mhws, p.estandarMhws);
    assert.equal(est.mlws, p.estandarMlws);
    // El puerto es el que usa la página de verdad.
    assert.equal(lugar(slug).puerto_linz.id, p.puerto.id);
    if (!p.puerto.propio) {
      assert.equal(lugar(slug).puerto_linz.km, p.puerto.km);
      assert.ok(p.puerto.rumbo === "north" ? sec.lat > lugar(slug).lat : sec.lat < lugar(slug).lat, `${slug}: ${p.puerto.nombre} al ${p.puerto.rumbo}`);
      assert.ok(Math.abs(distanciaKm(sec.lat, sec.lon, lugar(slug).lat, lugar(slug).lon) - p.puerto.km) < 0.5);
    }
    const html = pagina(slug);
    const t = des(html.slice(html.indexOf('id="t-sobre"'), html.indexOf("</section>", html.indexOf('id="t-sobre"'))).replace(/<[^>]+>/g, ""));
    const dp = p.puerto.difPleamar;
    assert.match(t, dp === 0 ? new RegExp(`high tide is at the same time as at ${p.puerto.estandar}`) : new RegExp(`about ${Math.abs(dp)} minutes? ${dp < 0 ? "earlier" : "later"} than at ${p.puerto.estandar}`));
    assert.match(t, new RegExp(`about ${p.puerto.mhws} m above chart datum`));
  }
});

test("enlaces a lugares cercanos que existen, y Clarks Beach enlazada desde la ficha de Manukau Heads", () => {
  for (const [slug, p] of Object.entries(MAREAS_NZ_PROPIAS)) {
    const html = pagina(slug);
    const sobre = html.slice(html.indexOf('id="t-sobre"'), html.indexOf("</section>", html.indexOf('id="t-sobre"')));
    for (const c of p.cerca) {
      assert.ok(lugar(c), c);
      assert.ok(sobre.includes(`href="/en/tides/${c}"`), `${slug} → ${c}`);
    }
    assert.ok(sobre.includes(`href="/en/spots/${p.spot}"`), `${slug} → ficha ${p.spot}`);
  }
  const mh = paginaSpotNZ(lugar("nz-manukau-heads"), SPOTS, { especiesDatos: { especies: [] }, mes: 1 }).html;
  assert.match(mh, /href="\/en\/tides\/nz-clarks-beach"/);
});

test("FAQPage y JSON-LD válidos en todas las páginas", () => {
  for (const slug of Object.keys(MAREAS_NZ_PROPIAS)) {
    const lds = [...pagina(slug).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const faq = lds.find((x) => x["@type"] === "FAQPage");
    assert.ok(faq, slug);
    assert.match(faq.mainEntity[0].name, /^When is high tide at .+ today\?$/);
    assert.match(faq.mainEntity[0].acceptedAnswer.text, /09:12 \(3\.1 m\) and 21:40 \(3\.2 m\)/);
    assert.equal(lds.filter((x) => x["@type"] === "FAQPage").length, 1);
  }
});

test("medida mareas-nz-kawakawa-clarks apuntada", () => {
  const m = JSON.parse(leer("datos-robots/seo/medidas.json")).medidas.find((x) => x.id === "mareas-nz-kawakawa-clarks");
  assert.ok(m);
  assert.equal(m.fecha, DESDE_MAREAS_NZ_PROPIAS);
  assert.ok(m.base && m.metrica && m.hasta);
  for (const r of ["/en/tides/nz-kawakawa-bay", "/en/tides/nz-clarks-beach", "/en/spots/nz-manukau-heads"]) assert.ok(m.paginas.some((p) => new RegExp(p).test(r)), r);
  assert.ok(!m.paginas.some((p) => new RegExp(p).test("/en/tides/nz-waihi-beach")));
});

test("medida mareas-nz-auckland-tasman apuntada", () => {
  const m = JSON.parse(leer("datos-robots/seo/medidas.json")).medidas.find((x) => x.id === "mareas-nz-auckland-tasman");
  assert.ok(m && m.base && m.metrica && m.hasta);
  for (const s of ["matiatia", "tutukaka", "kaiteriteri", "gulf-harbour", "half-moon-bay"]) assert.ok(m.paginas.some((p) => new RegExp(p).test(`/en/tides/nz-${s}`)), s);
});
