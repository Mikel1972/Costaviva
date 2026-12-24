// Títulos según lo buscado en 28 páginas de España y Portugal con
// impresiones y 0 clics (functions/_lib/seo/titulos-gsc-dic.js, medida
// `titulos-gsc-dic`): se encienden el 24/12, caben en 60 caracteres (Google
// no los corta), empiezan por lo que se busca, descripciones de 155 o menos,
// todo distinto, nada de NZ ni de EE. UU., ninguna página de otra medida de
// título en curso, y llegan de verdad al <title> de cada plantilla.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TITULOS_GSC_DIC, DESDE, tituloGscDic, TITULO_MAX_GSC, DESCRIPCION_MAX_GSC } from "../functions/_lib/seo/titulos-gsc-dic.js";
import { TITULOS_A_UN_PASO } from "../functions/_lib/seo/titulos-a-un-paso.js";
import { documento, tituloBuscador } from "../functions/_lib/seo/base.js";
import { idiomaDeRuta } from "../functions/_lib/seo/idiomas.js";
import { paginaFicha } from "../functions/_lib/seo/paginas-formacion.js";
import { crearPaginasIb } from "../functions/_lib/seo/paginas-ib.js";
import { paginaEspecie } from "../functions/_lib/seo/paginas.js";
import { renderizarPagina } from "../functions/mareas/[slug].js";
import { SPOTS } from "../functions/prevision.js";

const json = (r) => JSON.parse(readFileSync(new URL(`../${r}`, import.meta.url), "utf8"));
const ESPECIES = json("assets/datos/especies.json");
const FORMACION = { es: json("assets/datos/formacion.json"), en: json("assets/datos/formacion.en.json") };
const MEDIDAS = json("datos-robots/seo/medidas.json").medidas;
const titulo = (html) => html.match(/<title>([^<]*)<\/title>/)[1];
const desc = (html) => html.match(/<meta name="description" content="([^"]*)"/)[1];
const des = (x) => x.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const norm = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ");
const ENTRADAS = Object.entries(TITULOS_GSC_DIC);

// Ruta pública -> { ruta canónica (sin idioma), idioma }, como la reciben las plantillas.
const SIN_IDIOMA = [[/^\/species\//, "/especies/"], [/^\/tides\//, "/mareas/"]];
function canonica(rutaPublica) {
  const { idioma, ruta } = idiomaDeRuta(rutaPublica);
  return { idioma, ruta: SIN_IDIOMA.reduce((r, [re, a]) => r.replace(re, a), ruta) };
}
const esMareaEs = (r) => /^\/mareas\/[a-z0-9-]+$/.test(r);

test("se enciende el 24/12 y no antes", () => {
  assert.equal(DESDE, "2026-12-24");
  assert.equal(tituloGscDic("/mareas/plentzia", "2026-12-23"), null);
  assert.ok(tituloGscDic("/mareas/plentzia", "2026-12-24"));
  assert.equal(tituloGscDic("/mareas/bakio", "2026-12-24"), null);
});

test("entre 20 y 30 páginas; títulos de 60 o menos que Google no corta y descripciones de 110-155", () => {
  assert.ok(ENTRADAS.length >= 20 && ENTRADAS.length <= 30, String(ENTRADAS.length));
  for (const [ruta, p] of ENTRADAS) {
    assert.ok(p.titulo.length <= TITULO_MAX_GSC, `${ruta}: título de ${p.titulo.length}`);
    assert.doesNotMatch(p.titulo, /\|/, `${ruta}: sin marca`);
    assert.equal(tituloBuscador(p.titulo), p.titulo, `${ruta}: no se recorta`);
    assert.ok(p.descripcion.length >= 110 && p.descripcion.length <= DESCRIPCION_MAX_GSC, `${ruta}: descripción de ${p.descripcion.length}`);
    // Google guarda la descripción días: nada de horas ni de valores del día.
    assert.doesNotMatch(p.descripcion, /\d{1,2}:\d{2}|\d+(,\d+)? m\b|km\/h|°C/, `${ruta}: sin datos del día`);
  }
});

test("lo que se busca va delante", () => {
  for (const [ruta, p] of ENTRADAS) {
    assert.ok(p.busqueda, ruta);
    const cabeza = norm(p.titulo.slice(0, p.busqueda.length + 12));
    for (const palabra of norm(p.busqueda).split(/\s+/).filter((w) => w.length > 2)) {
      assert.ok(cabeza.includes(palabra), `${ruta}: «${palabra}» no está al principio de «${p.titulo}»`);
    }
  }
});

test("títulos y descripciones únicos (entre sí y frente a titulos-a-un-paso)", () => {
  const otros = Object.values(TITULOS_A_UN_PASO);
  const t = new Set([...otros.map((p) => tituloBuscador(p.titulo).toLowerCase())]);
  const d = new Set(otros.map((p) => p.descripcion).filter(Boolean));
  for (const [ruta, p] of ENTRADAS) {
    assert.ok(!t.has(p.titulo.toLowerCase()), `${ruta}: título repetido`);
    assert.ok(!d.has(p.descripcion), `${ruta}: descripción repetida`);
    t.add(p.titulo.toLowerCase()); d.add(p.descripcion);
    assert.ok(!(ruta in TITULOS_A_UN_PASO), `${ruta}: ya está en titulos-a-un-paso`);
  }
});

test("ni Nueva Zelanda ni EE. UU., ni páginas de una medida de título en curso", () => {
  const enCurso = MEDIDAS.filter((m) => m.id === "seo-20-paginas" || m.id === "titulos-a-un-paso-9dic" || m.id === "nz-mareas-clics");
  assert.equal(enCurso.length, 3);
  for (const [ruta] of ENTRADAS) {
    assert.doesNotMatch(ruta, /nz-|\/us\/|usa|florida|\/region\/(?!canarias$)/, ruta);
    for (const m of enCurso) assert.ok(!m.paginas.some((rx) => new RegExp(rx).test(ruta)), `${ruta} está en ${m.id}`);
  }
});

test("documento(): desde el 24/12 sale el título y la descripción propios en cada ruta e idioma", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-24T06:00:00Z") });
  try {
    for (const [rutaPub, p] of ENTRADAS.filter(([r]) => !esMareaEs(r))) {
      const { ruta, idioma } = canonica(rutaPub);
      const html = documento({ titulo: "Viejo | Costaviva", descripcion: "Descripción vieja", ruta, cuerpo: "", idioma, alternos: ["es", "en", "pt"] });
      assert.equal(des(titulo(html)), p.titulo, rutaPub);
      assert.equal(des(desc(html)), p.descripcion, rutaPub);
      assert.match(html, new RegExp(`<link rel="canonical" href="https://costaviva.org${rutaPub}">`), rutaPub);
    }
    const otra = documento({ titulo: "Viejo | Costaviva", descripcion: "x", ruta: "/aprende/nudo-clinch", cuerpo: "" });
    assert.equal(titulo(otra), "Viejo");
  } finally { mock.timers.reset(); }
});

test("antes del 24/12 todo sigue como estaba", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-23T22:00:00Z") });
  try {
    assert.equal(titulo(documento({ titulo: "Viejo | Costaviva", descripcion: "x", ruta: "/aprende/nudo-palomar", cuerpo: "" })), "Viejo");
    const sp = SPOTS.find((s) => s.slug === "plentzia");
    assert.match(titulo(renderizarPagina({ ...sp, bloques: [], marea: null }, [])), /^Tabla de mareas de Plentzia hoy y mañana/);
  } finally { mock.timers.reset(); }
});

test("plantillas de verdad: mareas en español, pt, especies, spots y Aprende", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-24T06:00:00Z") });
  try {
    const comprobar = (rutaPub, html) => {
      assert.equal(des(titulo(html)), TITULOS_GSC_DIC[rutaPub].titulo, rutaPub);
      assert.equal(des(desc(html)), TITULOS_GSC_DIC[rutaPub].descripcion, rutaPub);
    };
    for (const [rutaPub] of ENTRADAS.filter(([r]) => esMareaEs(r))) {
      const sp = SPOTS.find((s) => `/mareas/${s.slug}` === rutaPub);
      assert.ok(sp, rutaPub);
      const html = renderizarPagina({ ...sp, bloques: [], marea: null }, []);
      comprobar(rutaPub, html);
      assert.match(html, /<h1>/, `${rutaPub}: h1 de siempre`);
    }
    // Una marea de bakio (fuera de la lista) sigue con el título de siempre.
    const bakio = SPOTS.find((s) => s.slug === "bakio");
    assert.match(titulo(renderizarPagina({ ...bakio, bloques: [], marea: null }, [])), /^Tabla de mareas de Bakio hoy y mañana/);

    const lagos = SPOTS.find((s) => s.slug === "lagos");
    comprobar("/pt/mareas/lagos", crearPaginasIb("pt").paginaMarea(lagos, [lagos]).html);
    const especie = (id) => ESPECIES.especies.find((e) => e.id === id);
    comprobar("/especies/lenguado", paginaEspecie(especie("lenguado"), ESPECIES, SPOTS, 12).html);
    comprobar("/en/species/herrera", crearPaginasIb("en").paginaEspecie(especie("herrera"), ESPECIES, SPOTS, 12).html);
    comprobar("/pt/especies/bonito-norte", crearPaginasIb("pt").paginaEspecie(especie("bonito_norte"), ESPECIES, SPOTS, 12).html);
    const ficha = (l, id) => FORMACION[l].fichas.find((f) => f.id === id);
    comprobar("/aprende/quitavueltas-guia", paginaFicha(FORMACION.es, ficha("es", "quitavueltas-guia"), "es").html);
    comprobar("/en/aprende/nudo-uni", paginaFicha(FORMACION.en, ficha("en", "nudo-uni"), "en").html);
  } finally { mock.timers.reset(); }
});

test("medida titulos-gsc-dic apuntada con la fecha y todas las páginas", () => {
  const m = MEDIDAS.find((x) => x.id === "titulos-gsc-dic");
  assert.ok(m);
  assert.equal(m.fecha, DESDE);
  assert.ok(m.hasta && m.base && m.metrica);
  for (const [ruta] of ENTRADAS) assert.ok(m.paginas.some((rx) => new RegExp(rx).test(ruta)), ruta);
  // Y nada más: los patrones no cogen páginas de fuera de la lista.
  for (const otra of ["/mareas/bakio", "/aprende/nudo-clinch", "/especies/lubina", "/en/tides/nz-kawakawa-bay", "/spots/plentzia"]) {
    assert.ok(!m.paginas.some((rx) => new RegExp(rx).test(otra)), otra);
  }
});
