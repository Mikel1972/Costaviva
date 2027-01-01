// Secciones con la redacción de las búsquedas y preguntas rotatorias de las
// fichas de especie (2026-12-02). Lógica pura, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { seccionesBusqueda, guiasPorId, GUIA_TECNICA, mesesPico } from "../functions/_lib/seo/busquedas-especie.js";
import { periodo, rotacion, candidatas, preguntasActivas, bloquePreguntas, conFaqLd, POR_PAGINA } from "../functions/_lib/seo/preguntas-especie.js";
import { fechasPeriodo, tablaRotacion, palabrasClave, encaja, resultados, ganadoras, rutaEspecie } from "../scripts/seo/preguntas-lib.mjs";
import { GUIAS_POR_MODALIDAD } from "../functions/_lib/seo/enlaces-aprende.js";
import { SPOTS } from "../functions/prevision.js";
import { spotsIberia } from "../functions/_lib/seo/paginas-ib.js";

const leer = (r) => JSON.parse(readFileSync(new URL(r, import.meta.url), "utf8"));
const datos = leer("../assets/datos/especies.json");
const formEs = leer("../assets/datos/formacion.json");
const formPt = leer("../assets/datos/formacion.pt.json");
const especie = (id) => datos.especies.find((e) => e.id === id);
const IB = spotsIberia(SPOTS);

test("guías de cada técnica existen en Aprende", () => {
  const ids = new Set(formEs.fichas.map((f) => f.id));
  for (const lista of [...Object.values(GUIA_TECNICA), ...Object.values(GUIAS_POR_MODALIDAD)]) for (const id of lista) assert.ok(ids.has(id), id);
});

test("2-4 secciones por especie, con la redacción de las búsquedas", () => {
  const guias = guiasPorId(null, formEs);
  for (const e of datos.especies) {
    const s = seccionesBusqueda(e, { spots: IB, mes: 12, guias, idioma: "es" });
    assert.ok(s.length >= 1 && s.length <= 4, e.id);
  }
  const lub = seccionesBusqueda(especie("lubina"), { spots: IB, mes: 12, guias, idioma: "es" });
  assert.deepEqual(lub.map((x) => x.tipo), ["costa", "cebos", "epoca"]);
  assert.match(lub[0].html, /<h2 id="t-busq-costa">Pescar lubina desde costa<\/h2>/);
  assert.match(lub[1].html, /Cebos y señuelos para lubina/);
  assert.match(lub[1].html, /Señuelos: vinilo o minnow/);
  assert.match(lub[2].html, /Cuándo se pesca lubina: mejor época y hora/);
  assert.match(lub[0].html, /href="\/aprende\/equipo-surfcasting"/);
  assert.match(lub[0].html, /href="\/spots\/[a-z0-9-]+"/);
});

test("en/pt: nada en español que no tenga traducción", () => {
  const s = seccionesBusqueda(especie("dorada"), { spots: IB, mes: 12, guias: guiasPorId(formPt, formEs), idioma: "pt" });
  const html = s.map((x) => x.html).join("");
  assert.match(html, /Iscos e amostras para dourada/);
  assert.doesNotMatch(html, /revisa siempre|mordisquea/);
  assert.match(html, /href="\/pt\/aprende\//);
});

test("meses pico: los meses con más zonas de temporada", () => {
  const p = mesesPico(especie("lubina"));
  assert.deepEqual(p.meses, [9, 10, 11, 12]);
});

const PREG = {
  lubina: [1, 2, 3, 4, 5, 6].map((i) => ({ tipo: i === 6 ? "cebo" : `t${i}`, q: { es: `¿Pregunta ${i} sobre mareas?`, en: `Question ${i}?` }, a: { es: `Respuesta ${i}.`, en: `Answer ${i}.` }, fuentes: [{ url: "https://example.org/x", titulo: "Fuente" }] })),
  sargo: [{ tipo: "x", q: { es: "¿Uno?" }, a: { es: "Sí." } }],
};

test("rotación: determinista, 3 por periodo y todas salen en un ciclo", () => {
  assert.equal(periodo("2026-12-03"), 0);
  assert.equal(periodo("2026-12-16"), 0);
  assert.equal(periodo("2026-12-17"), 1);
  assert.equal(periodo("2026-11-01"), 0);
  assert.deepEqual(rotacion("lubina", 6, 4), rotacion("lubina", 6, 4));
  for (const n of [4, 5, 6, 7]) {
    const vistas = new Set();
    for (let p = 0; p < Math.ceil(n / POR_PAGINA); p++) {
      const r = rotacion("lubina", n, p);
      assert.equal(r.length, POR_PAGINA);
      assert.equal(new Set(r).size, POR_PAGINA);
      r.forEach((i) => vistas.add(i));
    }
    assert.equal(vistas.size, n, `n=${n}`);
  }
  assert.deepEqual(rotacion("sargo", 2, 7), [0, 1]);
  assert.deepEqual(rotacion("x", 0, 1), []);
});

test("candidatas: solo con texto en el idioma y sin los tipos con sección fija", () => {
  assert.equal(candidatas(PREG, "lubina", "es", ["cebos"]).length, 5);
  assert.equal(candidatas(PREG, "lubina", "pt").length, 0);
  assert.equal(candidatas(PREG, "nada", "es").length, 0);
  const a = preguntasActivas(PREG, "lubina", "2026-12-10", "es", ["cebos"]);
  assert.equal(a.length, 3);
  assert.ok(a.every((x) => x.tipo !== "cebo"));
});

test("bloque de preguntas y FAQPage solo con lo que se ve", () => {
  assert.equal(bloquePreguntas([], "es"), "");
  const a = preguntasActivas(PREG, "lubina", "2026-12-10", "es");
  const html = bloquePreguntas(a, "es");
  assert.equal((html.match(/<h3>/g) || []).length, 3);
  assert.match(html, /href="https:\/\/example\.org\/x"/);
  assert.match(bloquePreguntas(a, "es", true), /Más preguntas frecuentes/);
  const base = '<html><head><title>x</title></head><body></body></html>';
  const nuevo = conFaqLd(base, a, "es");
  const ld = JSON.parse(nuevo.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  assert.deepEqual(ld.mainEntity.map((q) => q.name), a.map((x) => x.q.es));
  const conFaq = `<head><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Vieja", acceptedAnswer: { "@type": "Answer", text: "x" } }] })}</script></head>`;
  const mezcla = conFaqLd(conFaq, a, "es");
  assert.equal((mezcla.match(/FAQPage/g) || []).length, 1, "un solo FAQPage");
  assert.equal(JSON.parse(mezcla.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]).mainEntity.length, 4);
  assert.equal(conFaqLd(base, [], "es"), base);
});

test("análisis: periodos, palabras clave, encaje y ganadoras", () => {
  assert.deepEqual(fechasPeriodo(1), { periodo: 1, desde: "2026-12-17", hasta: "2026-12-30" });
  assert.equal(rutaEspecie("bonito_norte", "en"), "/en/species/bonito-norte");
  assert.deepEqual(palabrasClave("¿Cuál es la talla mínima de la lubina?", ["Lubina"]), ["talla", "minima"]);
  assert.ok(encaja("talla minima lubina", ["talla"]));
  assert.ok(!encaja("lubina", ["talla"]));
  const tabla = tablaRotacion(PREG, datos.especies, [0, 1]);
  assert.equal(tabla.lubina.es.length, 2);
  const filas = { 0: [{ query: "lubina mareas", pagina: "/especies/lubina", clics: 2, impresiones: 50 }, { query: "lubina", pagina: "/especies/lubina", clics: 1, impresiones: 30 }], 1: [] };
  const r = resultados(PREG, datos.especies, tabla, filas);
  const vistas = r.lubina.es.filter((s) => s.periodos.includes(0));
  assert.equal(vistas.length, 3);
  assert.ok(vistas.every((s) => s.impresiones === 50 && s.clics === 2 && s.impresiones_pagina === 80));
  assert.equal(ganadoras(r.lubina.es, 6), null, "aún no hay 2 ciclos");
  const completas = [0, 1, 2, 3, 4, 5].map((i) => ({ indice: i, periodos: [0, 1, 2, 3], impresiones: 10 * (6 - i), ctr: 0.1 }));
  assert.deepEqual(ganadoras(completas, 6), [0, 1, 2]);
});

test("formato del fichero real: { version, especies } y tipos que ya tienen sección", () => {
  const d = { version: 1, especies: { lubina: ["hora", "como", "talla_legal", "cebo_senuelo", "diferencia", "cuando"].map((tipo, i) => ({ tipo, q: { es: `P${i}?` }, a: { es: `R${i}.` }, fuentes: ["https://www.example.org/a"] })) } };
  const c = candidatas(d, "lubina", "es", ["costa", "cebos", "epoca"]);
  assert.deepEqual(c.map((x) => x.tipo), ["como", "talla_legal", "diferencia"]);
  assert.equal(candidatas(d, "lubina", "es").length, 6);
  const html = bloquePreguntas(preguntasActivas(d, "lubina", "2026-12-10", "es"), "es");
  assert.match(html, /<a href="https:\/\/www\.example\.org\/a" [^>]*>example\.org<\/a>/);
  assert.equal(tablaRotacion(d, datos.especies, [0]).lubina.es[0].preguntas.length, 3);
});

test("preguntas: nada con palabras de nota interna, salvo la app oficial de MPI", () => {
  const d = { especies: { x: [
    { tipo: "diferencia", q: { es: "¿Diferencia?" }, a: { es: "Tiene el ojo más grande." } },
    { tipo: "talla_legal", q: { es: "¿Talla?" }, a: { es: "Consúltalo en la app oficial NZ Fishing Rules." } },
    { tipo: "otro", q: { es: "¿Otra?" }, a: { es: "Lo dice una fuente." } },
  ] } };
  assert.deepEqual(candidatas(d, "x", "es").map((c) => c.tipo), ["talla_legal"]);
});
