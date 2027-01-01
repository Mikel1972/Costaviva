// Mareas de Nueva Zelanda sin horas en la descripción y Kawakawa Bay
// (2026-12-12, fin de la medida mareas-nz-hoy-y-manana; medida nueva
// mareas-nz-kawakawa-ctr en datos-robots/seo/medidas.json). Google guarda la
// descripción días: con «next high tide 09:12 (3.1 m)» enseñaba horas viejas.
// Las horas siguen en la página. Sin red. Corre en tests.yml.
// 2026-12-14: medida nz-mareas-clics (título, h1 y descripción con la tabla
// de 7 días, fecha de hoy, pregunta del puerto, mareas cercanas y botón a
// /empieza?lang=en): ver también test/nz-mareas-clics.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { descripcionMareaNZ, descripcionCongelada } from "../functions/_lib/seo/descripcion-mareas.js";
import { paginaMareaNZ, paginaSpotNZ, tituloMareaNZ, SPOT_NZ_PROPIO } from "../functions/_lib/seo/paginas-en.js";
import { NZ } from "../functions/_lib/seo/paginas-nz.js";
import { conExtraMareasNZ } from "../functions/_lib/seo/mareas-nz-extra.js";
import { MAREAS_NZ_PROPIAS } from "../functions/_lib/seo/mareas-nz-propias.js";
import { tituloBuscador, TITULO_MAX } from "../functions/_lib/seo/base.js";
import { SPOTS } from "../functions/prevision.js";
import { PUEBLOS_NZ } from "../functions/_lib/nz/pueblos-nz.js";
import { ATRIBUCION_LINZ } from "../functions/_lib/nz/mareas-linz.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const ESPECIES = JSON.parse(leer("assets/datos/especies.json"));
const PROF = JSON.parse(leer("assets/datos/profundidad-spots.json"));
const des = (x) => x.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const desc = (h) => des(/<meta name="description" content="([^"]*)"/.exec(h)[1]);
const og = (h) => des(/<meta property="og:description" content="([^"]*)"/.exec(h)[1]);
const tw = (h) => des(/<meta name="twitter:description" content="([^"]*)"/.exec(h)[1]);
const titulo = (h) => des(/<title>([^<]*)<\/title>/.exec(h)[1]);
const h1 = (h) => des(/<h1>([\s\S]*?)<\/h1>/.exec(h)[1]);
const texto = (h) => des(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
// Horas («09:12»), alturas, viento y temperaturas: lo que envejece.
const SIN_HORAS = /\d{1,2}:\d{2}|\d+(?:[.,]\d+)?\s*(?:m\b|km\/h|°C)/;

const KAWAKAWA = SPOTS.find((s) => s.slug === "nz-kawakawa-bay");
const PUEBLO = PUEBLOS_NZ[0];
const dias = [
  { dia: "today", fechaISO: "2026-12-12", tipo: "pleamar", hora: "09:12", altura: 3.1, pasada: false },
  { dia: "today", fechaISO: "2026-12-12", tipo: "bajamar", hora: "15:20", altura: 0.6, pasada: false },
  { dia: "tomorrow", fechaISO: "2026-12-13", tipo: "pleamar", hora: "10:01", altura: 3, pasada: false },
];
const spotPrev = {
  bloques: [{ hora: "9pm", altura: [0.3, 0.5], viento: 12, dirViento: "SW", tempAgua: 18 }],
  marea: { altura: 1.2, tendencia: "subiendo", proximas: [{ tipo: "pleamar", hora: "09:12", altura: 3.1 }, { tipo: "bajamar", hora: "15:20", altura: 0.6 }] },
};

test("descripcionMareaNZ: sin horas ni valores, con LINZ, en en/es/pt y para spots y pueblos", () => {
  assert.equal(
    descripcionMareaNZ("Kawakawa Bay"),
    "Kawakawa Bay tide times today & tomorrow plus a 7-day tide table: every high and low tide from official LINZ predictions, with waves, wind, water temperature, sun and moon. Free, no account.",
  );
  for (const idioma of ["en", "es", "pt"]) {
    for (const pueblo of [false, true]) {
      const d = descripcionMareaNZ("Kawakawa Bay", idioma, { pueblo });
      assert.match(d, /^(Kawakawa Bay tide times today & tomorrow|Mareas de Kawakawa Bay hoy y mañana|Marés de Kawakawa Bay hoje e amanhã)/, d);
      assert.match(d, /LINZ/);
      assert.doesNotMatch(d, SIN_HORAS, d);
      assert.doesNotMatch(d, /coefici/i, "en NZ no hay coeficiente");
      assert.ok(d.length >= 120 && d.length <= 200, `${idioma} ${pueblo}: ${d.length}`);
      // Los pueblos solo llevan la tabla de LINZ: nada de olas ni viento.
      if (pueblo) assert.doesNotMatch(d, /waves|wind|olas|viento|ondas|vento/, d);
    }
  }
});

test("ya no hay descripción congelada en NZ (la medida mareas-nz-hoy-y-manana acabó el 2026-12-12)", () => {
  for (const r of ["/en/tides/nz-kawakawa-bay", "/mareas/nz-kawakawa-bay", "/pt/mareas/nz-kawakawa-bay"]) assert.equal(descripcionCongelada(r), false, r);
});

test("/en/tides/nz-kawakawa-bay: título nuevo, descripción sin horas (meta, og y twitter), h1 con «tide times» y las horas en la página", () => {
  const html = conExtraMareasNZ(paginaMareaNZ(KAWAKAWA, SPOTS, { spotPrev, dias }).html, KAWAKAWA, dias, "en", Date.parse("2026-12-12T00:00:00Z"));
  // Desde el 2027-01-01 Kawakawa Bay lleva título, descripción y h1 propios
  // (mareas-nz-propias.js, test/mareas-nz-propias.test.js); el resto de
  // /en/tides/nz-* sigue con tituloMareaNZ() y descripcionMareaNZ().
  assert.equal(titulo(html), MAREAS_NZ_PROPIAS["nz-kawakawa-bay"].titulo);
  assert.ok(titulo(html).length <= TITULO_MAX);
  assert.equal(desc(html), MAREAS_NZ_PROPIAS["nz-kawakawa-bay"].descripcion);
  assert.equal(og(html), desc(html));
  assert.equal(tw(html), desc(html));
  assert.doesNotMatch(desc(html), SIN_HORAS);
  assert.equal(h1(html), "Kawakawa Bay tide times today");
  for (const h of ["09:12", "15:20", "10:01"]) assert.match(html, new RegExp(h), `la hora ${h} sigue en la página`);
  // Cada promesa de la descripción está en la página.
  const t = texto(html);
  assert.ok(t.includes(ATRIBUCION_LINZ), "LINZ");
  assert.match(t, /High and low tides today and tomorrow/);
  assert.match(t, /Waves and wind for the next hours Time Waves Wind Water/);
  assert.match(t, /Sun and moon today/);
  assert.match(t, /Moon:/);
  assert.match(t, /Fishing at Kawakawa Bay: species, season and rules/);
  // Sin datos de LINZ ni de MET Norway, la misma descripción (no depende del día).
  const vacio = paginaMareaNZ(KAWAKAWA, SPOTS, { spotPrev: null, dias: [] }).html;
  assert.equal(desc(vacio), desc(html));
});

test("pueblos de NZ: descripción sin olas ni viento (su página no los tiene), en en/es/pt", () => {
  const en = conExtraMareasNZ(paginaMareaNZ(PUEBLO, SPOTS, { dias }).html, PUEBLO, dias, "en");
  assert.equal(desc(en), descripcionMareaNZ(PUEBLO.nombre, "en", { pueblo: true }));
  assert.doesNotMatch(texto(en), /Waves and wind for the next hours/);
  assert.match(texto(en), /Sun and moon today/);
  for (const idioma of ["es", "pt"]) {
    const h = NZ[idioma].paginaMarea(PUEBLO, SPOTS, { dias }).html;
    assert.equal(desc(h), descripcionMareaNZ(PUEBLO.nombre, idioma, { pueblo: true }), idioma);
  }
});

test("/mareas/nz-* y /pt/mareas/nz-*: descripción sin horas, título y h1 de siempre", () => {
  for (const idioma of ["es", "pt"]) {
    const h = NZ[idioma].paginaMarea(KAWAKAWA, SPOTS, { spotPrev, dias }).html;
    assert.equal(desc(h), descripcionMareaNZ("Kawakawa Bay", idioma), idioma);
    assert.equal(og(h), desc(h));
    assert.doesNotMatch(desc(h), SIN_HORAS, idioma);
    assert.match(titulo(h), idioma === "es" ? /^Mareas hoy y mañana en Kawakawa Bay/ : /^Marés hoje e amanhã em Kawakawa Bay/);
    assert.match(h, /09:12/);
  }
});

test("tituloMareaNZ: cabe en 70 sin la marca; el principio es siempre «<lugar> tides» con today y tomorrow, nunca «for fishing»", () => {
  const nz = [...SPOTS.filter((s) => s.slug.startsWith("nz-")), ...PUEBLOS_NZ];
  for (const s of nz) {
    const t = tituloBuscador(tituloMareaNZ(s.nombre));
    assert.ok(t.length <= TITULO_MAX, `${s.slug}: ${t}`);
    // Muy largo: acortarTitulo() quita el paréntesis del nombre, como siempre.
    assert.ok(t.startsWith(`${s.nombre} tides`) || t.startsWith(`${s.nombre.replace(/\s*\([^()]*\)/g, "")} tides`), `${s.slug}: ${t}`);
    assert.match(t, /today.*tomorrow/, `${s.slug}: ${t}`);
    assert.doesNotMatch(t, /for fishing/, `${s.slug}: ${t}`);
  }
  assert.equal(tituloBuscador(tituloMareaNZ("Kawakawa Bay")), "Kawakawa Bay tides: today, tomorrow & 7-day high & low tide times");
  // Más largo: sin los 7 días antes que perder «high & low tide times».
  assert.equal(tituloBuscador(tituloMareaNZ("Waihi Beach / Bowentown")), "Waihi Beach / Bowentown tides today & tomorrow: high & low tide times");
  // Con paréntesis: los 7 días sin «high & low».
  assert.equal(tituloBuscador(tituloMareaNZ("Half Moon Bay (Bucklands Beach)")), "Half Moon Bay (Bucklands Beach) tides today, tomorrow & next 7 days");
  assert.equal(tituloBuscador(tituloMareaNZ("Medlands Beach (Aotea / Great Barrier Island)")), "Medlands Beach (Aotea / Great Barrier Island) tides today & tomorrow");
});

test("/en/spots/nz-kawakawa-bay: título y descripción propios y cada promesa está en la página (sin rampa)", () => {
  const d = { especiesDatos: ESPECIES, spotPrev, reservas: [], profundidad: PROF, mes: 12 };
  const html = paginaSpotNZ(KAWAKAWA, SPOTS, d).html;
  const p = SPOT_NZ_PROPIO["nz-kawakawa-bay"];
  assert.equal(titulo(html), "Kawakawa Bay fishing: what to catch, tides & marine weather today");
  assert.equal(tituloBuscador(p.titulo), titulo(html), "no se recorta");
  assert.equal(desc(html), p.descripcion);
  assert.ok(p.descripcion.length >= 120 && p.descripcion.length <= 200, String(p.descripcion.length));
  assert.equal(h1(html), "Fishing at Kawakawa Bay", "h1 sin cambios");
  const t = texto(html);
  for (const e of ["Snapper", "Yellowtail kingfish", "Kahawai"]) assert.ok(t.includes(e), e);
  assert.match(t, /Shore fishing Boat fishing/);
  assert.match(t, /Auckland & Hauraki Gulf/);
  assert.match(t, /Depth Typical depth 1 km off the shore/);
  assert.match(t, /Today's conditions Waves .* Wind .* Water/);
  assert.match(t, /Marine weather: MET Norway/);
  assert.ok(t.includes(ATRIBUCION_LINZ));
  assert.match(t, /Nearby spots/);
  for (const x of Object.values(SPOT_NZ_PROPIO)) assert.doesNotMatch(`${x.titulo} ${x.descripcion}`, /ramp|slipway/i, "la página no tiene rampa");
  // Las demás fichas de NZ, con el título de siempre.
  const otra = paginaSpotNZ(SPOTS.find((s) => s.slug === "nz-tairua"), SPOTS, d).html;
  assert.match(titulo(otra), /^Fishing at Tairua, NZ: species, season/);
});

test("medidas.json: mareas-nz-hoy-y-manana cerrada con resultado y la nueva con fecha, fin a 14 días, métrica, base y páginas", () => {
  const { medidas } = JSON.parse(leer("datos-robots/seo/medidas.json"));
  const vieja = medidas.find((m) => m.id === "mareas-nz-hoy-y-manana");
  assert.equal(vieja.cerrada, "2026-12-12");
  assert.ok(vieja.resultado && vieja.conclusion);
  const m = medidas.find((x) => x.id === "mareas-nz-kawakawa-ctr");
  assert.ok(m);
  assert.equal(m.fecha, "2026-12-12");
  // Cerrada sin datos el 2026-12-14: la sustituye nz-mareas-clics.
  assert.equal(m.cerrada, "2026-12-14");
  assert.ok(m.resultado && /nz-mareas-clics/.test(m.conclusion));
  assert.equal(m.hasta, new Date(Date.parse(m.fecha) + 14 * 86400e3).toISOString().slice(0, 10));
  assert.ok(m.metrica && m.base);
  const res = m.paginas.map((x) => new RegExp(x));
  const entra = (r) => res.some((re) => re.test(r));
  for (const r of ["/en/tides/nz-kawakawa-bay", "/en/tides/nz-leigh", "/mareas/nz-kawakawa-bay", "/pt/mareas/nz-kawakawa-bay", "/en/spots/nz-kawakawa-bay"]) assert.ok(entra(r), r);
  for (const r of ["/en/tides/bakio", "/mareas/bakio", "/en/tides/region/auckland-hauraki-gulf", "/en/spots/nz-leigh"]) assert.ok(!entra(r), r);
});
