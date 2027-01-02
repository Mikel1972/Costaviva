// Mareas de Nueva Zelanda para que Google traiga clics y altas (2026-12-14,
// medida nz-mareas-clics de datos-robots/seo/medidas.json): tabla de los
// próximos 7 días, fecha de hoy en la frase, pregunta del puerto de LINZ,
// mareas cercanas con km y pueblos, y el botón a /empieza?lang=en con su
// campaña (la fuente la añade el middleware). Sin red. Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { paginaMareaNZ, paginaSpotNZ, mareasSemanaNZ, cercanosMareaNZ, hrefEmpiezaNZ } from "../functions/_lib/seo/paginas-en.js";
import { NZ } from "../functions/_lib/seo/paginas-nz.js";
import { conExtraMareasNZ, semanaMareasNZ, preguntasMareasNZ, resumenMareasNZ } from "../functions/_lib/seo/mareas-nz-extra.js";
import { hrefConOrigen, conOrigenEnCta } from "../functions/_lib/visitas.js";
import { SPOTS } from "../functions/prevision.js";
import { PUEBLOS_NZ } from "../functions/_lib/nz/pueblos-nz.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const des = (x) => x.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const texto = (h) => des(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).trim();
const KAWAKAWA = SPOTS.find((s) => s.slug === "nz-kawakawa-bay");

// 14/12/2026 08:00 en NZ (NZDT, UTC+13) = 13/12 19:00 UTC.
const AHORA = Date.parse("2026-12-13T19:00:00Z");
const H = 3600e3;
// Pleamar y bajamar cada ~6 h 12 min, desde dos días antes.
const EVENTOS = Array.from({ length: 60 }, (_, i) => ({ t: AHORA - 48 * H + i * 6.2 * H, tipo: i % 2 ? "bajamar" : "pleamar", h: i % 2 ? 0.66 : 2.96 }));
const DIAS = [
  { dia: "today", fechaISO: "2026-12-14", tipo: "bajamar", hora: "05:11", altura: 0.66, pasada: true },
  { dia: "today", fechaISO: "2026-12-14", tipo: "pleamar", hora: "11:35", altura: 2.96, pasada: false },
  { dia: "tomorrow", fechaISO: "2026-12-15", tipo: "pleamar", hora: "12:15", altura: 2.86, pasada: false },
];

test("mareasSemanaNZ: 7 días desde hoy (hora de NZ), sin días pasados, pleamares y bajamares por día", () => {
  const s = mareasSemanaNZ(EVENTOS, AHORA);
  assert.equal(s.length, 7);
  assert.equal(s[0].fechaISO, "2026-12-14", "hoy en NZ, no el 13 de UTC");
  assert.equal(s[6].fechaISO, "2026-12-20");
  for (const d of s) {
    assert.ok(d.pleamares.length >= 1 && d.pleamares.length <= 2, d.fechaISO);
    assert.ok(d.bajamares.length >= 1 && d.bajamares.length <= 2, d.fechaISO);
    for (const e of [...d.pleamares, ...d.bajamares]) assert.match(e.hora, /^\d{2}:\d{2}$/);
  }
  assert.equal(s[0].pleamares[0].altura, 3, "alturas a 0,1 m");
  assert.deepEqual(mareasSemanaNZ([], AHORA), []);
  assert.deepEqual(mareasSemanaNZ(null, AHORA), []);
});

test("tabla de 7 días: detrás de la de hoy y mañana, en los tres idiomas; sin datos, «temporalmente no disponible»; sin pasarla, no sale", () => {
  const semana = mareasSemanaNZ(EVENTOS, AHORA);
  const en = conExtraMareasNZ(paginaMareaNZ(KAWAKAWA, SPOTS, { dias: DIAS }).html, KAWAKAWA, DIAS, "en", AHORA, semana);
  const iTabla = en.indexOf('id="t-tabla"'), iSemana = en.indexOf('id="t-semana"');
  assert.ok(iTabla > 0 && iSemana > iTabla, "después de la tabla de hoy y mañana");
  assert.ok(iSemana < en.indexOf('id="t-cerca"'));
  assert.ok(en.indexOf("</section>", iTabla) < iSemana, "fuera de la sección de hoy y mañana");
  const t = texto(en);
  assert.match(t, /Kawakawa Bay tide times for the next 7 days Day High tides Low tides Mon, 14 Dec/);
  assert.match(t, /Sun, 20 Dec/);
  assert.match(t, /NZ time, from LINZ predictions\. Heights above chart datum\./);
  const es = conExtraMareasNZ(NZ.es.paginaMarea(KAWAKAWA, SPOTS, { dias: DIAS }).html, KAWAKAWA, DIAS, "es", AHORA, semana);
  assert.match(texto(es), /Mareas de Kawakawa Bay los próximos 7 días Día Pleamares Bajamares lun, 14 dic/);
  assert.match(es, /\(3 m\)|\(0,7 m\)/);
  const pt = conExtraMareasNZ(NZ.pt.paginaMarea(KAWAKAWA, SPOTS, { dias: DIAS }).html, KAWAKAWA, DIAS, "pt", AHORA, semana);
  assert.match(texto(pt), /Marés de Kawakawa Bay nos próximos 7 dias/);
  assert.match(texto(semanaMareasNZ("Kawakawa Bay", [], "en")), /The 7-day tide table is temporarily unavailable\./);
  const sin = conExtraMareasNZ(paginaMareaNZ(KAWAKAWA, SPOTS, { dias: DIAS }).html, KAWAKAWA, DIAS, "en", AHORA);
  assert.doesNotMatch(sin, /t-semana/);
});

test("frase de debajo del h1 con la fecha de hoy (y sin fecha si no hay datos de hoy)", () => {
  assert.match(texto(resumenMareasNZ("Kawakawa Bay", DIAS, "en")), /^Tides at Kawakawa Bay today \(Monday, 14 December\): high tide at 11:35; low tide at 05:11\. Tomorrow: high tide at 12:15\./);
  assert.match(texto(resumenMareasNZ("Kawakawa Bay", DIAS, "es")), /^Mareas hoy en Kawakawa Bay \(lunes, 14 de diciembre\):/);
  assert.match(texto(resumenMareasNZ("Kawakawa Bay", DIAS, "pt")), /^Marés hoje em Kawakawa Bay \(segunda-feira, 14 de dezembro\):/);
  // Sin fechaISO: la frase de siempre, sin paréntesis.
  const sinFecha = DIAS.map(({ fechaISO, ...e }) => e);
  assert.match(texto(resumenMareasNZ("Kawakawa Bay", sinFecha, "en")), /^Tides at Kawakawa Bay today: high tide/);
});

test("pregunta del puerto de LINZ: con su nombre y distancia, también en la FAQPage; sin datos de hoy, ninguna pregunta", () => {
  const q = preguntasMareasNZ("Kawakawa Bay", DIAS, "en", KAWAKAWA.puerto_linz);
  const p = q.find((x) => /come from/.test(x.pregunta));
  assert.equal(p.pregunta, "Where do the Kawakawa Bay tide times come from?");
  assert.equal(p.respuesta, "From the official LINZ (Toitū Te Whenua Land Information New Zealand) tide predictions for Sandspit Passage, 4.4 km from Kawakawa Bay. Times are NZ time and heights are above chart datum.");
  const es = preguntasMareasNZ("Kawakawa Bay", DIAS, "es", KAWAKAWA.puerto_linz).at(-1);
  assert.match(es.respuesta, /para Sandspit Passage, a 4,4 km de Kawakawa Bay\./);
  // Puerto en el mismo sitio (< 1 km): sin distancia.
  const cerca = preguntasMareasNZ("Whakatane", DIAS, "en", { nombre: "Whakatāne", km: 0.2 }).at(-1);
  assert.match(cerca.respuesta, /predictions for Whakatāne\. Times/);
  assert.deepEqual(preguntasMareasNZ("Kawakawa Bay", [], "en", KAWAKAWA.puerto_linz), []);
  const html = conExtraMareasNZ(paginaMareaNZ(KAWAKAWA, SPOTS, { dias: DIAS }).html, KAWAKAWA, DIAS, "en", AHORA, []);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((x) => x["@type"] === "FAQPage");
  assert.ok(ld.mainEntity.some((x) => x.name === "Where do the Kawakawa Bay tide times come from?"));
  assert.match(texto(html), /Where do the Kawakawa Bay tide times come from\?/, "la pregunta también está a la vista");
});

test("mareas cercanas: spots y pueblos de NZ con km, enlazados desde /en/tides, /mareas y /pt/mareas", () => {
  const manukau = SPOTS.find((s) => s.slug === "nz-manukau-heads");
  const c = cercanosMareaNZ(SPOTS, manukau, 6);
  assert.equal(c.length, 6);
  assert.ok(c.some((s) => s.slug === "nz-clarks-beach"), "un pueblo cercano entra");
  assert.ok(!c.some((s) => s.slug === manukau.slug));
  for (let i = 1; i < c.length; i++) assert.ok(c[i].km >= c[i - 1].km);
  const en = paginaMareaNZ(manukau, SPOTS, { dias: DIAS }).html;
  assert.match(en, /<a href="\/en\/tides\/nz-clarks-beach">Clarks Beach tides<\/a> <span class="nota">\d+(\.\d)? km<\/span>/);
  const es = NZ.es.paginaMarea(manukau, SPOTS, { dias: DIAS }).html;
  assert.match(es, /<a href="\/mareas\/nz-clarks-beach">Clarks Beach<\/a> <span class="nota">\d+(,\d)? km<\/span>/);
  // Un pueblo también enlaza a sus vecinos.
  const pueblo = PUEBLOS_NZ.find((p) => p.slug === "nz-clarks-beach");
  assert.ok(cercanosMareaNZ(SPOTS, pueblo).every((s) => s.slug !== "nz-clarks-beach"));
});

test("botones de las páginas de NZ en inglés: a /empieza?lang=en con su campaña, nunca a /login?alta=1", () => {
  assert.equal(hrefEmpiezaNZ("seo-nz-tides"), "/empieza?lang=en&utm_campaign=seo-nz-tides");
  const marea = paginaMareaNZ(KAWAKAWA, SPOTS, { dias: DIAS }).html;
  const hrefs = (h) => [...h.matchAll(/class="cta-boton" href="([^"]+)"/g)].map((m) => des(m[1]));
  assert.deepEqual(hrefs(marea), ["/empieza?lang=en&utm_campaign=seo-nz-tides", "/empieza?lang=en&utm_campaign=seo-nz-tides"]);
  assert.match(texto(marea), /Plan your fishing at Kawakawa Bay: hour-by-hour fishing index/);
  const spot = paginaSpotNZ(KAWAKAWA, SPOTS, { especiesDatos: { especies: [] }, spotPrev: null, reservas: [], profundidad: null, mes: 12 }).html;
  assert.deepEqual(hrefs(spot), ["/empieza?lang=en&utm_campaign=seo-nz-spots", "/empieza?lang=en&utm_campaign=seo-nz-spots"]);
  assert.doesNotMatch(marea + spot, /href="\/login\?alta=1"/);
  // /empieza sigue la campaña: precios en NZD a quien está en NZ, alta en inglés.
  assert.match(leer("empieza.html"), /&lang=\$\{idioma\}/);
});

test("middleware: fuente y medio en los botones a /empieza y en las páginas /en/ y /pt/, sin pisar la campaña del enlace", () => {
  const google = { p_pagina: "en_tides", p_fuente: "google", p_campana: null };
  assert.equal(hrefConOrigen("/empieza?lang=en&utm_campaign=seo-nz-tides", google), "/empieza?lang=en&utm_campaign=seo-nz-tides&utm_source=google&utm_medium=organico");
  assert.equal(hrefConOrigen("/empieza?lang=en&utm_campaign=seo-nz-tides", { ...google, p_fuente: "directo" }), "/empieza?lang=en&utm_campaign=seo-nz-tides");
  assert.equal(hrefConOrigen("/empieza?lang=en&utm_source=instagram", google), "/empieza?lang=en&utm_source=instagram");
  assert.equal(hrefConOrigen("/login?alta=1", { p_pagina: "pt_mareas", p_fuente: "bing", p_campana: null }), "/login?alta=1&utm_source=bing&utm_medium=organico&utm_campaign=web-pt_mareas");
  // Lo de siempre sigue igual.
  assert.equal(hrefConOrigen("/login?alta=1", { p_pagina: "mareas", p_fuente: "google", p_campana: null }), "/login?alta=1&utm_source=google&utm_medium=organico&utm_campaign=web-mareas");
  assert.equal(hrefConOrigen("/aprende", google), "/aprende");
  assert.equal(hrefConOrigen("/login?alta=1", { p_pagina: "login", p_fuente: "google" }), "/login?alta=1");
  // conOrigenEnCta reescribe también a[href^="/empieza"] y pasa a private.
  const selectores = [];
  class R { on(sel) { selectores.push(sel); return this; } transform(r) { return r; } }
  const r = conOrigenEnCta(new Response("<p>x</p>", { headers: { "cache-control": "public, max-age=60" } }), google, R);
  assert.deepEqual(selectores, ['a[href^="/login?alta=1"]', 'a[href^="/empieza"]']);
  assert.equal(r.headers.get("cache-control"), "private, max-age=60");
});

test("las respuestas de NZ pasan la tabla de 7 días (en/es/pt, spots y pueblos)", () => {
  const en = leer("functions/en/tides/[slug].js");
  const rutas = leer("functions/_lib/seo/rutas-nz.js");
  for (const src of [en, rutas]) assert.equal((src.match(/conExtraMareasNZ\([^\n]*d\.semana \|\| \[\][,)]/g) || []).length, 2);
  assert.match(leer("functions/_lib/seo/carga-en.js"), /semana = mareasSemanaNZ\(eventos, ahora\)/);
});
