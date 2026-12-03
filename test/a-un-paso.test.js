// Páginas «a un paso» de la primera página de Google (2026-12-03): la lista
// sale de Search Console sin IA (scripts/seo/a-un-paso.mjs), las páginas
// fuertes las enlazan («Lo más buscado», mas-buscado.js), las mareas de NZ
// contestan «high tide X today» debajo del h1 (mareas-nz-extra.js) y las
// fichas de spot dicen las mareas para pescar hoy (fichas-spot.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

import { agregarPorPagina, esAUnPaso, elegir, textoEnlace, moduloEnlaces, idiomaDeRuta } from "../scripts/seo/a-un-paso.mjs";
import { A_UN_PASO } from "../functions/_lib/seo/a-un-paso-enlaces.js";
import { bloqueMasBuscado, conMasBuscado, enlacesMasBuscado, RE_PAGINAS_FUERTES, MAX_ENLACES } from "../functions/_lib/seo/mas-buscado.js";
import { resumenMareasNZ, preguntasMareasNZ, conExtraMareasNZ } from "../functions/_lib/seo/mareas-nz-extra.js";
import { bloqueMareasPesca, extremoTras, conBloquesSpot } from "../functions/_lib/seo/fichas-spot.js";
import { paginaMareaNZ } from "../functions/_lib/seo/paginas-en.js";
import { NZ } from "../functions/_lib/seo/paginas-nz.js";
import { TEXTO_INTERNO_PUBLICO } from "../functions/_lib/seo/datos.js";
import { SPOTS } from "../functions/prevision.js";
import { PUEBLOS_NZ } from "../functions/_lib/nz/pueblos-nz.js";
import { ZONAS_NZ } from "../functions/_lib/nz/zonas-nz.js";

const leer = (r) => JSON.parse(readFileSync(new URL(`../${r}`, import.meta.url), "utf8"));
const fuentes = {
  spots: SPOTS, pueblos: PUEBLOS_NZ, zonasNZ: ZONAS_NZ, especies: leer("assets/datos/especies.json").especies,
  formacion: { es: leer("assets/datos/formacion.json").fichas, en: leer("assets/datos/formacion.en.json").fichas, pt: leer("assets/datos/formacion.pt.json").fichas },
};
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const spot = (slug) => SPOTS.find((s) => s.slug === slug);

test("a un paso: suma por página y criterio (8-20 con 10+, o 20+ con CTR < 2 %)", () => {
  const filas = [
    { query: "a tides", pagina: "/en/tides/nz-kawakawa-bay", pais: "nzl", clics: 0, impresiones: 8, posicion: 10 },
    { query: "a tides", pagina: "/en/tides/nz-kawakawa-bay", pais: "aus", clics: 0, impresiones: 2, posicion: 12 },
    { query: "b", pagina: "/aprende/potera", pais: "esp", clics: 0, impresiones: 25, posicion: 6 },
    { query: "c", pagina: "/mareas/bakio", pais: "esp", clics: 1, impresiones: 30, posicion: 5 },
    { query: "d", pagina: "/especies/lubina", pais: "esp", clics: 0, impresiones: 90, posicion: 40 },
    { query: "e", pagina: "/en/spots/nz-tairua", pais: "nzl", clics: 0, impresiones: 9, posicion: 9 },
  ];
  const P = Object.fromEntries(agregarPorPagina(filas).map((p) => [p.ruta, p]));
  assert.equal(P["/en/tides/nz-kawakawa-bay"].impresiones, 10);
  assert.equal(P["/en/tides/nz-kawakawa-bay"].posicion, 10.4);
  assert.ok(esAUnPaso(P["/en/tides/nz-kawakawa-bay"]));
  assert.ok(esAUnPaso(P["/aprende/potera"]), "20+ impresiones, CTR 0 en posición 6");
  assert.ok(!esAUnPaso(P["/mareas/bakio"]), "CTR 3,3 % en posición 5: ya va bien");
  assert.ok(!esAUnPaso(P["/especies/lubina"]), "posición 40: lejos");
  assert.ok(!esAUnPaso(P["/en/spots/nz-tairua"]), "menos de 10 impresiones");
  const e = elegir({ consultas: filas }, fuentes);
  assert.deepEqual(e.map((p) => p.ruta), ["/aprende/potera", "/en/tides/nz-kawakawa-bay"]);
  assert.equal(e[1].consultas[0].q, "a tides");
});

test("a un paso: texto del enlace con los datos de la web y null si la página no existe", () => {
  assert.equal(textoEnlace("/en/tides/nz-kawakawa-bay", fuentes), "Kawakawa Bay tides");
  assert.equal(textoEnlace("/mareas/malaga", fuentes), "Mareas en Málaga");
  assert.equal(textoEnlace("/pt/mareas/nazare", fuentes), "Marés em Nazaré");
  assert.equal(textoEnlace("/en/spots/region/portugal", fuentes), "Fishing in Portugal");
  assert.equal(textoEnlace("/spots/region/pais-vasco", fuentes), "Pesca en País Vasco");
  assert.equal(textoEnlace("/en/tides/region/coromandel", fuentes), "Tides in Coromandel");
  assert.equal(textoEnlace("/en/species/chopa", fuentes), "Black seabream");
  assert.equal(textoEnlace("/especies/bonito-norte", fuentes) !== null, true);
  assert.equal(textoEnlace("/aprende/potera", fuentes), "Potera");
  assert.equal(textoEnlace("/en/tides/nz-mount-maunganui", fuentes), "Mount Maunganui tides", "pueblos de NZ");
  for (const r of ["/", "/spots", "/en/tides", "/mareas/no-existe", "/aprende/no-existe", "/login"]) assert.equal(textoEnlace(r, fuentes), null, r);
  assert.equal(idiomaDeRuta("/pt/aprende/nudo-fg"), "pt");
});

test("a un paso: el módulo de enlaces corresponde a a-un-paso.json y no lleva búsquedas", () => {
  const datos = leer("datos-robots/seo/a-un-paso.json");
  assert.equal(readFileSync(new URL("../functions/_lib/seo/a-un-paso-enlaces.js", import.meta.url), "utf8"), moduloEnlaces(datos), "node scripts/seo/a-un-paso.mjs");
  execFileSync(process.execPath, [new URL("../scripts/seo/a-un-paso.mjs", import.meta.url).pathname, "--check"]);
  assert.ok(datos.paginas.length > 0 && datos.paginas.length <= 15);
  for (const p of A_UN_PASO) {
    assert.deepEqual(Object.keys(p).sort(), ["idioma", "ruta", "texto"]);
    assert.ok(textoEnlace(p.ruta, fuentes), `${p.ruta} existe`);
    assert.equal(p.idioma, idiomaDeRuta(p.ruta));
    assert.ok(!TEXTO_INTERNO_PUBLICO.test(p.texto), p.texto);
  }
  for (const p of datos.paginas) assert.ok(esAUnPaso(p), p.ruta);
});

test("Lo más buscado: solo en páginas fuertes, en su idioma y sin enlazarse a sí misma", () => {
  for (const r of ["/spots", "/especies", "/mareas", "/aprende", "/spots/region/galicia", "/mareas/region/cantabria", "/en/spots", "/en/species", "/en/tides", "/en/tides/region/coromandel", "/en/spots/region/portugal", "/pt/especies", "/pt/spots/region/portugal", "/pt/mareas/region/portugal"]) {
    assert.ok(RE_PAGINAS_FUERTES.test(r), r);
  }
  for (const r of ["/", "/login", "/spots/bakio", "/en/tides/nz-kawakawa-bay", "/especies/lubina", "/aprende/potera"]) assert.ok(!RE_PAGINAS_FUERTES.test(r), r);
  const lista = [
    { ruta: "/en/spots/region/portugal", idioma: "en", texto: "Fishing in Portugal" },
    { ruta: "/en/tides/nz-kawakawa-bay", idioma: "en", texto: "Kawakawa Bay tides" },
    { ruta: "/mareas/malaga", idioma: "es", texto: "Mareas en Málaga" },
  ];
  assert.deepEqual(enlacesMasBuscado("/en/spots/region/portugal", lista).map((p) => p.ruta), ["/en/tides/nz-kawakawa-bay"]);
  assert.deepEqual(enlacesMasBuscado("/spots", lista).map((p) => p.ruta), ["/mareas/malaga"]);
  assert.equal(bloqueMasBuscado("/pt/especies", { lista }), "", "sin enlaces en portugués no sale");
  const html = conMasBuscado("<main><h1>x</h1></main><footer></footer>", "/spots", { lista });
  assert.match(html, /<section class="mas-buscado"[^>]*><h2 id="t-mas-buscado">Lo más buscado<\/h2>\n<ul class="chips"><li><a href="\/mareas\/malaga">Mareas en Málaga<\/a><\/li><\/ul><\/section>\n<\/main>/);
  assert.equal(conMasBuscado("<main>x</main>", "/spots/bakio", { lista }), "<main>x</main>");
  assert.ok(enlacesMasBuscado("/en/spots").length <= MAX_ENLACES);
  assert.doesNotMatch(bloqueMasBuscado("/en/spots"), /\son[a-z]+=/i);
});

const DIAS = [
  { dia: "today", tipo: "pleamar", hora: "02:55", altura: 2.86, pasada: true },
  { dia: "today", tipo: "bajamar", hora: "09:10", altura: 0.76 },
  { dia: "today", tipo: "pleamar", hora: "15:21", altura: 2.96 },
  { dia: "today", tipo: "bajamar", hora: "21:48", altura: 0.66 },
  { dia: "tomorrow", tipo: "pleamar", hora: "03:56", altura: 2.76 },
  { dia: "tomorrow", tipo: "bajamar", hora: "10:12", altura: 0.76 },
];

test("mareas de NZ: frase bajo el h1, sol y luna y preguntas con FAQPage (en/es/pt)", () => {
  const s = spot("nz-kawakawa-bay");
  assert.match(texto(resumenMareasNZ(s.nombre, DIAS, "en")), /Tides at Kawakawa Bay today: high tide at 02:55 and 15:21; low tide at 09:10 and 21:48\. Tomorrow: high tide at 03:56; low tide at 10:12\./);
  assert.match(texto(resumenMareasNZ(s.nombre, [], "es")), /temporalmente no disponible/);
  assert.deepEqual(preguntasMareasNZ(s.nombre, [], "en"), []);
  const q = preguntasMareasNZ(s.nombre, DIAS, "en");
  assert.equal(q[0].pregunta, "When is high tide at Kawakawa Bay today?");
  assert.equal(q[0].respuesta, "Today high tide at Kawakawa Bay is at 02:55 (2.86 m) and 15:21 (2.96 m), NZ time.");
  assert.equal(preguntasMareasNZ(s.nombre, DIAS, "es")[1].respuesta, "Hoy la bajamar en Kawakawa Bay es a las 09:10 (0,76 m) y 21:48 (0,66 m), hora de Nueva Zelanda.");
  const paginas = { en: (d) => paginaMareaNZ(s, SPOTS, d).html, es: (d) => NZ.es.paginaMarea(s, SPOTS, d).html, pt: (d) => NZ.pt.paginaMarea(s, SPOTS, d).html };
  for (const [idioma, f] of Object.entries(paginas)) {
    const antes = f({ dias: DIAS });
    const h = conExtraMareasNZ(antes, s, DIAS, idioma, Date.parse("2026-12-03T08:00:00Z"));
    // Título, descripción y h1 sin tocar (medida mareas-nz-hoy-y-manana).
    for (const re of [/<title>[^<]*<\/title>/, /<meta name="description"[^>]*>/, /<h1>[^<]*<\/h1>/]) assert.equal(h.match(re)[0], antes.match(re)[0], `${idioma} ${re}`);
    assert.match(h, /<\/h1>\n<p class="respuesta-mareas">/, idioma);
    assert.match(h, /id="t-sol-luna"/);
    assert.equal((h.match(/"@type":"FAQPage"/g) || []).length, 1, idioma);
    assert.ok(h.indexOf('id="t-preg"') < h.indexOf('aria-labelledby="t-cerca"'));
    assert.doesNotMatch(h, /\son[a-z]+=/i);
    const nuevo = [resumenMareasNZ(s.nombre, DIAS, idioma), resumenMareasNZ(s.nombre, [], idioma), ...preguntasMareasNZ(s.nombre, DIAS, idioma).flatMap((x) => [x.pregunta, x.respuesta])];
    for (const t of nuevo) assert.ok(!TEXTO_INTERNO_PUBLICO.test(texto(t)), t);
  }
  // Pueblo con intro: la frase va después de la intro.
  const p = PUEBLOS_NZ[0];
  const hp = conExtraMareasNZ(paginaMareaNZ(p, SPOTS, { dias: DIAS }).html, p, DIAS, "en");
  assert.match(hp, /<p class="intro">[^]*?<\/p>\n<p class="respuesta-mareas">/);
});

test("fichas de spot: mareas para pescar hoy, con la marea a la mejor hora", () => {
  const ev = [{ tipo: "bajamar", hora: "05:11", manana: false }, { tipo: "pleamar", hora: "11:42", manana: false }, { tipo: "bajamar", hora: "17:51", manana: false }, { tipo: "pleamar", hora: "00:21", manana: true }];
  assert.equal(extremoTras(ev, "15:00").hora, "17:51");
  assert.equal(extremoTras(ev, "20:00").hora, "00:21");
  const lek = spot("lekeitio");
  const mIB = { altura: 1.87, tendencia: "subiendo", hoyManana: ev.map((e, i) => ({ ...e, altura: [1.47, 3.64, 1.31, 3.52][i] })) };
  const t = texto(bloqueMareasPesca(mIB, { dia: "hoy", mejor: { hora: "15:00" } }, lek, "es"));
  assert.match(t, /Mareas para pescar hoy Mareas de hoy: bajamar 05:11 \(1,47 m\), pleamar 11:42 \(3,64 m\), bajamar 17:51 \(1,31 m\)\. Ahora: 1,87 m, subiendo\. A la mejor hora de hoy \(15:00\) la marea está bajando, hacia la bajamar de las 17:51\./);
  assert.match(bloqueMareasPesca(mIB, null, lek, "es"), /href="\/mareas\/lekeitio"/);
  const tai = spot("nz-tairua");
  const mNZ = { altura: 0.6, tendencia: "bajando", proximas: [{ tipo: "bajamar", hora: "21:54", manana: false, altura: 0.4 }, { tipo: "pleamar", hora: "04:04", manana: true, altura: 2 }] };
  const en = bloqueMareasPesca(mNZ, { dia: "hoy", mejor: { hora: "23:00" } }, tai, "en");
  assert.match(texto(en), /Next tides: low tide 21:54 \(0\.4 m\), high tide tomorrow 04:04 \(2 m\)\. Now: 0\.6 m, falling\. At today&#39;s best time \(23:00\) the tide is rising, towards high tide at 04:04 tomorrow\./);
  assert.match(en, /href="\/en\/tides\/nz-tairua">Tairua tides</);
  assert.match(bloqueMareasPesca(mNZ, null, tai, "pt"), /href="\/pt\/mareas\/nz-tairua"/);
  assert.doesNotMatch(texto(bloqueMareasPesca(mNZ, { dia: "manana", mejor: { hora: "08:00" } }, tai, "en")), /best time/, "solo con la mejor hora de hoy");
  // Nunca se esconde: sin mareas, «Temporalmente no disponible».
  assert.match(texto(bloqueMareasPesca(null, null, lek, "en")), /Tides for fishing today Temporarily unavailable/);
  // Va en la ficha, detrás de «Mejor hora».
  const html = conBloquesSpot('<main><h1>x</h1><p class="intro">y</p></main>', { spot: lek, todos: SPOTS, especiesDatos: { especies: [] }, mes: 12, marea: mIB, idioma: "es" });
  assert.ok(html.indexOf("t-mejor-hora") < html.indexOf("t-mareas-pesca") && html.indexOf("t-mareas-pesca") < html.indexOf("t-sol-luna"));
});
