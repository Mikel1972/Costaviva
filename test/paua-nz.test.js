// Ficha de pāua (functions/_lib/seo/paua-nz.js, medida especie-nz-paua) y
// páginas de Otago (mareas-nz-propias.js y Premium en /en/spots/nz-karitane,
// medida mareas-nz-otago), 2027-01-02. Sin red. Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { paginaEspecieNZ, mareasDiasNZ, paginaSpotNZ } from "../functions/_lib/seo/paginas-en.js";
import { NZ } from "../functions/_lib/seo/paginas-nz.js";
import { conPauaNZ, SPOTS_BAJAMAR_PAUA, CAMPANA_PAUA, CAMPANA_PAUA_ALERTA, FUENTES_PAUA, textosPaua, bloqueBajamaresPaua } from "../functions/_lib/seo/paua-nz.js";
import { conConversionSpotNZ, SPOTS_CONVERSION_NZ, campanaSpotNZ, campanaSpotAlertaNZ } from "../functions/_lib/seo/pesca-hoy-nz.js";
import { seccionesBusqueda } from "../functions/_lib/seo/busquedas-especie.js";
import { MAREAS_NZ_PROPIAS } from "../functions/_lib/seo/mareas-nz-propias.js";
import { eventosDePuerto } from "../functions/_lib/nz/mareas-linz.js";
import { datosEspeciesDePais } from "../functions/_lib/regiones-activas.js";
import { AREAS_MPI } from "../assets/js/normativa-nz.js";
import { PUEBLOS_NZ } from "../functions/_lib/nz/pueblos-nz.js";
import { SPOTS } from "../functions/prevision.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const datos = datosEspeciesDePais(JSON.parse(leer("assets/datos/especies.json")), "nz");
const paua = datos.especies.find((e) => e.id === "nz-paua");
const LINZ = JSON.parse(leer("datos/nz/linz-puertos.json"));
const anios = [JSON.parse(leer("datos/nz/linz-mareas-2027.json"))];
const AHORA = Date.parse("2027-01-10T20:00:00Z"); // 09:00 del 11/1 en NZ
const lugares = SPOTS_BAJAMAR_PAUA.map((s) => SPOTS.find((x) => x.slug === s)).map((s) => ({ slug: s.slug, nombre: s.nombre, dias: mareasDiasNZ(eventosDePuerto(s.puerto_linz, LINZ, anios), AHORA) }));
const areas = Object.keys(paua.presencia).filter((a) => paua.presencia[a].meses.length);
const base = (idioma) => (idioma === "en" ? paginaEspecieNZ(paua, datos, SPOTS, 1).html : NZ[idioma].paginaEspecie(paua, datos, SPOTS, 1).html);
const pagina = (idioma, l = lugares) => conPauaNZ(base(idioma), { idioma, lugares: l, areas: [...areas, "nz_kaikoura"] });
const des = (x) => x.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const titulo = (h) => des(/<title>([^<]*)<\/title>/.exec(h)[1]);
const desc = (h) => des(/<meta name="description" content="([^"]*)"/.exec(h)[1]);
const campanaValida = (t) => /^[a-z0-9_-]{1,60}$/.test(t); // _lib/visitas.js

test("pāua: título, descripción y h1 con «abalone» delante, en los tres idiomas", () => {
  const abalon = { en: /abalone/i, es: /abalón/i, pt: /abalone/i };
  for (const i of ["en", "es", "pt"]) {
    const html = pagina(i);
    const L = textosPaua(i);
    assert.ok(titulo(html).startsWith("Pāua"), i);
    assert.match(titulo(html), abalon[i]);
    assert.ok(L.titulo.replace(" | Costaviva", "").length <= 60, `${i}: ${L.titulo.length}`);
    assert.equal(desc(html), L.desc);
    assert.ok(L.desc.length <= 160, `${i}: ${L.desc.length}`);
    assert.doesNotMatch(L.desc, /\d{1,2}:\d{2}|\d+\s*mm/, "sin horas ni tallas");
    assert.ok(des(html).includes(`<h1><span aria-hidden="true">🐚</span> ${L.h1}</h1>`), i);
    // La respuesta va arriba, antes de la tira de meses.
    assert.ok(html.indexOf('class="respuesta-paua"') < html.indexOf('id="t-mes-a-mes"') || !html.includes('id="t-mes-a-mes"'));
    assert.ok(html.indexOf('class="respuesta-paua"') > html.indexOf("</h1>"));
  }
  // Las otras especies siguen igual.
  const snapper = datos.especies.find((e) => e.id === "nz-snapper");
  assert.match(paginaEspecieNZ(snapper, datos, SPOTS, 1).html, /where and when to catch it in NZ/);
});

test("normas de pāua: fuentes oficiales, ninguna cifra de talla ni cupo, y todas las áreas con Kaikōura", () => {
  for (const u of Object.values(FUENTES_PAUA)) assert.match(u, /^https:\/\/www\.(mpi|legislation)\.govt\.nz\//);
  for (const i of ["en", "es", "pt"]) {
    const html = pagina(i);
    const sec = html.slice(html.indexOf('id="t-normas-paua"'), html.indexOf("</section>", html.indexOf('id="t-normas-paua"')));
    assert.ok(sec.includes(FUENTES_PAUA.reglamento), i);
    assert.ok(sec.includes(FUENTES_PAUA.mpi), i);
    assert.match(sec, /reg\. 48/);
    // Regla de normativa-nz.js: ninguna cifra de talla ni de cupo.
    assert.doesNotMatch(sec.replace(/<[^>]+>/g, ""), /\d+\s*(mm|cm)\b|\b\d+\s*(pāua|per day|por día|por dia)/i, i);
    for (const a of Object.values(AREAS_MPI)) assert.ok(sec.includes(a.url), `${i} ${a.nombre}`);
    assert.match(sec, /Kaikōura/);
  }
});

test("Kaikōura: el pāua no sale de temporada (solo abre una temporada corta que fija MPI)", () => {
  assert.deepEqual(paua.presencia.nz_kaikoura.meses, []);
  assert.match(paua.presencia.nz_kaikoura.criterio_en, /short season set by MPI/);
  const html = pagina("en");
  assert.doesNotMatch(html.slice(0, html.indexOf('id="t-normas-paua"')), /in season in [^<]*Kaikōura/);
  assert.doesNotMatch(html, /<th scope="row">Kaikōura Marine Area<\/th><td>All year/);
});

test("bajamares de hoy de LINZ en los spots de pāua, con enlace a sus mareas; sin datos, no sale", () => {
  for (const s of SPOTS_BAJAMAR_PAUA) {
    const sp = SPOTS.find((x) => x.slug === s);
    assert.ok(sp, s);
    assert.ok(paua.presencia[sp.region]?.meses?.length, `${s}: área sin pāua`);
    assert.notEqual(sp.region, "nz_kaikoura");
  }
  const rutas = { en: "/en/tides/", es: "/mareas/", pt: "/pt/mareas/" };
  for (const i of ["en", "es", "pt"]) {
    const html = pagina(i);
    const ini = html.indexOf('id="t-bajamares-paua"');
    assert.ok(ini > 0, i);
    const sec = html.slice(ini, html.indexOf("</section>", ini));
    for (const l of lugares) {
      assert.ok(sec.includes(`href="${rutas[i]}${l.slug}"`), `${i} ${l.slug}`);
      for (const e of l.dias.filter((x) => x.dia === "today" && x.tipo === "bajamar")) assert.ok(sec.includes(`${e.hora} <span class="nota">`), `${i} ${l.slug} ${e.hora}`);
    }
    assert.doesNotMatch(pagina(i, []), /t-bajamares-paua/);
  }
  assert.equal(bloqueBajamaresPaua([{ slug: "x", nombre: "X", dias: [] }]), "");
});

test("Premium y aviso gratis con campañas válidas que llevan -nz-", () => {
  for (const c of [CAMPANA_PAUA, CAMPANA_PAUA_ALERTA]) {
    assert.ok(campanaValida(c), c);
    assert.match(c, /-nz-/);
  }
  for (const i of ["en", "es", "pt"]) {
    const html = pagina(i);
    assert.ok(html.includes(`/empieza?lang=${i}&amp;utm_campaign=${CAMPANA_PAUA}"`), i);
    assert.ok(html.includes(`/empieza?lang=${i}&amp;utm_campaign=${CAMPANA_PAUA_ALERTA}"`), i);
    assert.ok(html.indexOf('id="t-premium-paua"') < html.indexOf('id="t-normas"'));
    assert.ok(html.indexOf('id="t-alerta-paua"') < html.indexOf('id="t-normas"'));
  }
  assert.match(pagina("en"), /NZ\$/);
  assert.doesNotMatch(pagina("en"), /biting today/);
});

test("moluscos: sin guías de surfcasting ni spinning", () => {
  const sec = seccionesBusqueda(paua, { spots: SPOTS.filter((s) => s.pais === "nz"), mes: 1, guias: { "equipo-surfcasting": { titulo: "Surfcasting outfit" } }, idioma: "en" });
  for (const x of sec) assert.doesNotMatch(x.html, /aprende\//, x.tipo);
});

test("Otago: mareas propias de Karitane, Kaka Point, Moeraki y Waikawa (pueblo nuevo de LINZ)", () => {
  for (const s of ["nz-karitane", "nz-kaka-point", "nz-moeraki", "nz-waikawa-catlins"]) assert.ok(MAREAS_NZ_PROPIAS[s], s);
  const w = PUEBLOS_NZ.find((p) => p.slug === "nz-waikawa-catlins");
  assert.ok(w);
  assert.equal(w.puerto_linz.id, "6501");
  assert.equal(LINZ.secundarios["6501"].nombre, "Waikawa Harbour");
  assert.equal(w.region, "nz_south_east");
});

test("Karitane (ficha de spot): Premium tras las mareas y aviso antes de las normas; las demás fichas, igual", () => {
  assert.deepEqual([...SPOTS_CONVERSION_NZ], ["nz-karitane"]);
  const sp = SPOTS.find((s) => s.slug === "nz-karitane");
  const html = `<main><section class="tarjeta" aria-labelledby="t-mareas-pesca"></section>\n<section class="tarjeta" aria-labelledby="t-sol-luna"></section>\n<section class="tarjeta aviso" aria-labelledby="t-normas"></section>\n<section class="cta"></section></main>`;
  const out = conConversionSpotNZ(html, sp, datos, 1, "en");
  assert.ok(out.indexOf(`utm_campaign=${campanaSpotNZ("nz-karitane")}`) > out.indexOf("t-mareas-pesca"));
  assert.ok(out.indexOf(`utm_campaign=${campanaSpotNZ("nz-karitane")}`) < out.indexOf("t-sol-luna"));
  assert.ok(out.indexOf(`utm_campaign=${campanaSpotAlertaNZ("nz-karitane")}`) < out.indexOf('aria-labelledby="t-normas"'));
  for (const c of [campanaSpotNZ("nz-karitane"), campanaSpotAlertaNZ("nz-karitane")]) {
    assert.ok(campanaValida(c));
    assert.match(c, /-nz-/);
  }
  const otro = SPOTS.find((s) => s.slug === "nz-moeraki");
  assert.equal(conConversionSpotNZ(html, otro, datos, 1, "en"), html);
  // Con la ficha de verdad (sin datos de hoy, va delante de la llamada final).
  const real = conConversionSpotNZ(paginaSpotNZ(sp, SPOTS, { especiesDatos: datos, mes: 1 }).html, sp, datos, 1, "en");
  assert.match(real, /seo-nz-spot-karitane"/);
  assert.match(real, /seo-nz-spot-alert-karitane"/);
});

test("medidas especie-nz-paua y mareas-nz-otago apuntadas con su base", () => {
  const ms = JSON.parse(leer("datos-robots/seo/medidas.json")).medidas;
  const p = ms.find((x) => x.id === "especie-nz-paua");
  assert.ok(p && p.base && p.metrica && p.hasta);
  for (const r of ["/en/species/nz-paua", "/especies/nz-paua", "/pt/especies/nz-paua"]) assert.ok(p.paginas.some((x) => new RegExp(x).test(r)), r);
  const o = ms.find((x) => x.id === "mareas-nz-otago");
  assert.ok(o && o.base && o.metrica && o.hasta);
  for (const r of ["/en/tides/nz-karitane", "/en/tides/nz-kaka-point", "/en/tides/nz-moeraki", "/en/tides/nz-waikawa-catlins", "/en/spots/nz-karitane"]) assert.ok(o.paginas.some((x) => new RegExp(x).test(r)), r);
  assert.ok(!o.paginas.some((x) => new RegExp(x).test("/en/tides/nz-kawakawa-bay")));
});
