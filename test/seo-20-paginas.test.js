// Medida `seo-20-paginas` (2026-12-12): respuestas a la vista en las páginas
// con más recorrido de Search Console. Preguntas de Aprende (solo con los
// campos de la ficha y su FAQPage igual a lo que se ve), paso a paso de los
// materiales, «dónde se pesca X» en las fichas de especie, nombre español en
// en/pt, tabla de hoy y mañana con preguntas en /pt/mareas y /en/tides de
// España y Portugal, y «Lo más buscado» con estas páginas. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { paginaFicha } from "../functions/_lib/seo/paginas-formacion.js";
import { PREGUNTAS_APRENDE, preguntasFicha } from "../functions/_lib/seo/preguntas-aprende.js";
import { preguntasMareaIB, tablaMareaIB } from "../functions/_lib/seo/mareas-hoy-ib.js";
import { respuestaDondeSePesca, bloqueDondeSePesca } from "../functions/_lib/seo/fichas-especie.js";
import { OBJETIVOS_SEO } from "../functions/_lib/seo/objetivos-seo.js";
import { LISTA_MAS_BUSCADO, enlacesMasBuscado, bloqueMasBuscado, MAX_ENLACES } from "../functions/_lib/seo/mas-buscado.js";
import { A_UN_PASO } from "../functions/_lib/seo/a-un-paso-enlaces.js";
import { crearPaginasIb, spotsIberia } from "../functions/_lib/seo/paginas-ib.js";
import { fichaEspecie, introEspecie, TEXTO_INTERNO_PUBLICO } from "../functions/_lib/seo/datos.js";
import { SPOTS } from "../functions/prevision.js";
import { SPOTS_NZ } from "../functions/_lib/nz/spots-nz.js";

const json = (r) => JSON.parse(readFileSync(new URL(`../${r}`, import.meta.url), "utf8"));
const FORMACION = { es: json("assets/datos/formacion.json"), en: json("assets/datos/formacion.en.json"), pt: json("assets/datos/formacion.pt.json") };
const ESPECIES = json("assets/datos/especies.json");
const especie = (id) => ESPECIES.especies.find((e) => e.id === id);
const desescapar = (t) => String(t).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const texto = (h) => desescapar(String(h).replace(/<[^>]+>/g, ""));

// Las preguntas del FAQPage, con su respuesta, y las que se ven (h3 + p).
function faqLdDe(html) {
  const lds = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => [].concat(JSON.parse(m[1])));
  const faqs = lds.filter((x) => x["@type"] === "FAQPage");
  return { n: faqs.length, qs: faqs.flatMap((f) => f.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])) };
}
function faqVisible(html) {
  const sec = html.match(/<section class="tarjeta" aria-labelledby="t-preg">([\s\S]*?)<\/section>/);
  if (!sec) return [];
  return [...sec[1].matchAll(/<h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p>/g)].map((m) => [texto(m[1]), texto(m[2])]);
}

test("Aprende: preguntas de la medida en los tres idiomas, respuestas solo con campos de la ficha", () => {
  for (const [id, porIdioma] of Object.entries(PREGUNTAS_APRENDE)) {
    for (const idioma of ["es", "en", "pt"]) {
      assert.ok(porIdioma[idioma]?.length, `${id} ${idioma}: espejo de idiomas`);
      const f = FORMACION[idioma].fichas.find((x) => x.id === id);
      assert.ok(f, `${id} existe en ${idioma}`);
      const q = preguntasFicha(f, idioma);
      assert.equal(q.length, porIdioma[idioma].length, `${id} ${idioma}: todas con respuesta`);
      for (const { respuesta } of q) {
        assert.ok(respuesta.length > 20);
        assert.ok(!TEXTO_INTERNO_PUBLICO.test(respuesta), respuesta);
      }
    }
  }
  const circulo = preguntasFicha(FORMACION.en.fichas.find((x) => x.id === "anzuelo-circular"), "en");
  assert.equal(circulo[0].pregunta, "What is a circle hook?");
  const f = FORMACION.en.fichas.find((x) => x.id === "anzuelo-circular");
  assert.ok(circulo[0].respuesta.startsWith(f.para) && circulo[0].respuesta.includes(f.resumen));
  const fg = preguntasFicha(FORMACION.pt.fichas.find((x) => x.id === "nudo-fg"), "pt");
  assert.match(fg[1].respuesta, /^1\. /);
  assert.match(fg[2].respuesta, /73 %/);
  // Sin el campo, la pregunta no sale (nunca media respuesta).
  assert.equal(preguntasFicha({ id: "inchiku", para: "x", resumen: "y" }, "en").length, 1);
  assert.deepEqual(preguntasFicha({ id: "otra", para: "x" }, "en"), []);
});

test("Aprende: el FAQPage es exactamente lo que se ve, y el paso a paso de los materiales sale abierto", () => {
  for (const idioma of ["es", "en", "pt"]) {
    for (const id of Object.keys(PREGUNTAS_APRENDE)) {
      const f = FORMACION[idioma].fichas.find((x) => x.id === id);
      const { html } = paginaFicha(FORMACION[idioma], f, idioma);
      const ld = faqLdDe(html);
      assert.equal(ld.n, 1, `${idioma} ${id}: un FAQPage`);
      assert.deepEqual(faqVisible(html), ld.qs, `${idioma} ${id}: visible = JSON-LD`);
      assert.doesNotMatch(html, /\son[a-z]+=/i);
      if (f.tipo === "material" && f.pasos?.length) {
        assert.match(html, /<details class="tema bloque tarjeta" id="pasos" open>/, `${idioma} ${id}`);
        assert.match(html, /"@type":"HowTo"/);
        for (const p of f.pasos) assert.ok(texto(html).includes(p), p);
      }
    }
  }
  // Material sin pasos: el primer apartado abierto, el resto cerrado.
  const anz = FORMACION.en.fichas.find((x) => x.id === "anzuelo-circular");
  const h = paginaFicha(FORMACION.en, anz, "en").html;
  assert.match(h, /<details class="tema bloque tarjeta" id="como-es" open>/);
  assert.match(h, /<details class="tema bloque tarjeta" id="ojo">/);
  // Una ficha sin preguntas no lleva FAQPage.
  const otra = FORMACION.en.fichas.find((x) => !PREGUNTAS_APRENDE[x.id]);
  assert.equal(faqLdDe(paginaFicha(FORMACION.en, otra, "en").html).n, 0);
});

test("especies: respuesta a «dónde se pesca X» con los datos, nombre español en en/pt e intro en buen español", () => {
  assert.equal(respuestaDondeSePesca(especie("merluza"), "es"), "Se pesca desde embarcación, no desde costa, en Cantábrico, Galicia, Portugal, Golfo de Cádiz, Mediterráneo y Baleares.");
  assert.match(respuestaDondeSePesca(especie("chopa"), "en"), /^Caught from the shore, from a boat and by spearfishing in /);
  assert.match(respuestaDondeSePesca(especie("merluza"), "pt"), /^Pesca-se de embarcação, não de terra, em /);
  // «no desde costa» solo si el dato lo dice.
  for (const e of ESPECIES.especies) {
    const r = respuestaDondeSePesca(e, "es");
    if (/no desde costa/.test(r)) assert.equal(e.modalidades.costa.aplica, false, e.id);
    assert.ok(!TEXTO_INTERNO_PUBLICO.test(r), `${e.id}: ${r}`);
  }
  const bloque = bloqueDondeSePesca(especie("merluza"), spotsIberia(SPOTS), 12, null, "es");
  assert.match(bloque, /<h2 id="t-donde-unico">Dónde se pesca merluza<\/h2>\n<p class="respuesta-donde"><strong>Se pesca desde embarcación/);
  const f = fichaEspecie(especie("merluza"), ESPECIES, SPOTS, 12);
  assert.match(introEspecie(f, 12), /Se pesca desde embarcación\./);
  assert.doesNotMatch(introEspecie(f, 12), /Se pesca embarcación/);
  const en = crearPaginasIb("en").paginaEspecie(especie("chopa"), ESPECIES, SPOTS, 12).html;
  assert.match(en, /In Spanish it is called “chopa”\./);
  const pt = crearPaginasIb("pt").paginaEspecie(especie("lubina"), ESPECIES, SPOTS, 12).html;
  assert.match(pt, /Em espanhol chama-se «lubina»\./);
});

const HOY_MANANA = [
  { tipo: "bajamar", hora: "04:12", altura: 0.9, manana: false },
  { tipo: "pleamar", hora: "10:30", altura: 3.1, manana: false },
  { tipo: "bajamar", hora: "16:40", altura: 1.0, manana: false },
  { tipo: "pleamar", hora: "22:55", altura: 3.0, manana: false },
  { tipo: "bajamar", hora: "05:01", altura: 0.95, manana: true },
  { tipo: "pleamar", hora: "11:20", altura: 3.05, manana: true },
];

test("mareas de España y Portugal en pt/en: tabla de hoy y mañana y preguntas (sin datos, nada)", () => {
  const marea = { proximas: [HOY_MANANA[2], HOY_MANANA[3]], hoyManana: HOY_MANANA, coeficiente: 80 };
  const q = preguntasMareaIB("Peniche", marea, "pt");
  assert.deepEqual(q.map((x) => x.pregunta), ["A que horas é a preia-mar hoje em Peniche?", "A que horas é a baixa-mar hoje em Peniche?"]);
  assert.equal(q[1].respuesta, "Hoje as baixa-mares em Peniche são às 04:12 (0,9 m) e 16:40 (1 m). Amanhã: 05:01 (0,95 m).");
  assert.equal(preguntasMareaIB("Bakio", marea, "en")[0].respuesta, "Today the high tides at Bakio are at 10:30 (3.1 m) and 22:55 (3 m). Tomorrow: 11:20 (3.05 m).");
  assert.deepEqual(preguntasMareaIB("Peniche", { proximas: [] }, "pt"), []);
  assert.equal(tablaMareaIB("Peniche", { proximas: [] }, "pt"), "");
  assert.equal((tablaMareaIB("Peniche", marea, "pt").match(/<tr><td>/g) || []).length, 6);
  for (const idioma of ["pt", "en"]) {
    const sp = { ...SPOTS.find((s) => s.slug === "peniche"), marea, bloques: [] };
    const html = crearPaginasIb(idioma).paginaMarea(sp, [sp]).html;
    assert.match(html, /id="t-hoy-manana"/);
    // La tabla, antes de la llamada y de los bloques de abajo (primera pantalla).
    assert.ok(html.indexOf('id="t-hoy-manana"') < html.indexOf("/login?alta=1"), idioma);
    const ld = faqLdDe(html);
    assert.equal(ld.n, 1);
    assert.deepEqual(faqVisible(html), ld.qs);
    // Ni horas en el título ni en la descripción.
    assert.doesNotMatch(html.match(/<title>[^<]*<\/title>/)[0], /\d{2}:\d{2}/);
    assert.doesNotMatch(html.match(/<meta name="description"[^>]*>/)[0], /\d{2}:\d{2}/);
    assert.doesNotMatch(html, /\son[a-z]+=/i);
    const sinDatos = crearPaginasIb(idioma).paginaMarea({ ...sp, marea: null }, [sp]).html;
    assert.doesNotMatch(sinDatos, /t-hoy-manana|FAQPage/);
  }
});

test("«Lo más buscado»: las páginas de la medida existen, primero y con su texto", () => {
  const nz = new Set(SPOTS_NZ.map((s) => s.slug));
  const ib = new Set(spotsIberia(SPOTS).map((s) => s.slug));
  const medida = json("datos-robots/seo/medidas.json").medidas.find((m) => m.id === "seo-20-paginas");
  assert.ok(medida && medida.hasta > medida.fecha && medida.metrica && medida.base);
  for (const o of OBJETIVOS_SEO) {
    const pre = o.idioma === "es" ? "" : `/${o.idioma}`;
    assert.ok(o.ruta.startsWith(`${pre}/`), o.ruta);
    let m;
    if ((m = /^\/en\/(?:tides|spots)\/(nz-[a-z0-9-]+)$/.exec(o.ruta))) assert.ok(nz.has(m[1]), o.ruta);
    else if ((m = /^(?:\/(?:en|pt))?\/aprende\/([a-z0-9-]+)$/.exec(o.ruta))) assert.ok(FORMACION[o.idioma].fichas.some((f) => f.id === m[1]), o.ruta);
    else if ((m = /^(?:\/(?:en|pt))?\/(?:especies|species)\/([a-z0-9-]+)$/.exec(o.ruta))) assert.ok(especie(m[1].replace(/-/g, "_")) || especie(m[1]), o.ruta);
    else if ((m = /^(?:\/pt)?\/mareas\/([a-z0-9-]+)$/.exec(o.ruta))) assert.ok(ib.has(m[1]), o.ruta);
    else assert.fail(`ruta sin comprobar: ${o.ruta}`);
    assert.ok(medida.paginas.some((rx) => new RegExp(rx).test(o.ruta)), `${o.ruta} en la medida`);
  }
  assert.equal(new Set(LISTA_MAS_BUSCADO.map((p) => p.ruta)).size, LISTA_MAS_BUSCADO.length, "sin repetidas");
  for (const p of A_UN_PASO) assert.ok(LISTA_MAS_BUSCADO.some((x) => x.ruta === p.ruta), p.ruta);
  const en = enlacesMasBuscado("/en/tides");
  assert.ok(en.length <= MAX_ENLACES);
  assert.equal(en[0].ruta, "/en/tides/nz-kawakawa-bay");
  assert.equal(en[0].texto, "Kawakawa Bay tide times today");
  assert.ok(enlacesMasBuscado("/spots").some((p) => p.ruta === "/especies/merluza" && p.texto === "Dónde se pesca la merluza"));
  assert.match(bloqueMasBuscado("/pt/mareas"), /href="\/pt\/mareas\/peniche"/);
  assert.ok(!enlacesMasBuscado("/en/aprende/inchiku").some((p) => p.ruta === "/en/aprende/inchiku"));
});
