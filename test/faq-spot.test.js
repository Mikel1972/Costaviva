// test/faq-spot.test.js — preguntas frecuentes de las fichas de spot (2026-11-28).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { preguntasSpot } from "../functions/_lib/seo/faq-spot.js";

const esp = (id, meses, deTemporada) => ({ id, nombre: id[0].toUpperCase() + id.slice(1), meses, deTemporada });
const especies = { porModalidad: {
  costa: [esp("lubina", [10, 11, 12, 1], true), esp("dorada", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], true), esp("salmonete", [6, 7], false)],
  embarcacion: [],
  submarina: [esp("sargo", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], true)],
} };
const prof = { spots: { cies: { zona_m: 18.4, dist_10m_m: 420, dist_20m_m: 1150, prof_max_5km_m: 41 } } };

test("preguntas de la ficha: solo con los datos que tiene la página", () => {
  const q = preguntasSpot({ idioma: "es", nombre: "Cíes", mesTexto: "noviembre", especies, prof, slug: "cies",
    cercanos: [{ nombre: "Cangas", distancia: 7.25 }], camaras: 0 });
  const porQ = Object.fromEntries(q.map((x) => [x.pregunta, x.respuesta]));
  assert.match(porQ["¿Qué se pesca en Cíes en noviembre?"], /desde costa, lubina y dorada; en pesca submarina, sargo/);
  assert.doesNotMatch(porQ["¿Qué se pesca en Cíes en noviembre?"], /salmonete/);
  assert.match(porQ["¿Qué profundidad hay en Cíes?"], /ronda los 18 m.*10 m a 420 m y 20 m a 1,2 km.*41 m.*no sirve para navegar/);
  assert.match(porQ["¿Qué especies hay para pesca submarina en Cíes?"], /una especie: por ejemplo sargo\. Antes de entrar al agua comprueba si aquí está permitida/);
  assert.equal(porQ["¿Hay cámaras para ver el mar en Cíes?"], undefined);
  assert.equal(porQ["¿Qué otros spots de pesca hay cerca de Cíes?"], "Los más cercanos: Cangas (7,3 km).");
});

test("preguntas en inglés y portugués, y nada si no hay datos", () => {
  const en = preguntasSpot({ idioma: "en", nombre: "Cíes", mesTexto: "November", especies, prof, slug: "cies", camaras: 2 });
  assert.ok(en.some((x) => x.pregunta === "How deep is the water at Cíes?" && /20 m at 1.2 km/.test(x.respuesta)));
  assert.ok(en.some((x) => /2 cameras/.test(x.respuesta)));
  const pt = preguntasSpot({ idioma: "pt", nombre: "Moledo", mesTexto: "novembro", especies: { porModalidad: { costa: [], embarcacion: [], submarina: [] } } });
  assert.deepEqual(pt.map((x) => x.pregunta), ["O que se pesca em Moledo em novembro?"]);
  assert.deepEqual(preguntasSpot({ nombre: "X", mesTexto: "mayo" }), []);
});

test("las tres fichas de spot (es, pt, ib) llevan las preguntas con su JSON-LD", () => {
  for (const f of ["paginas.js", "paginas-pt.js", "paginas-ib.js"]) {
    const s = readFileSync(`functions/_lib/seo/${f}`, "utf8");
    assert.match(s, /preguntasSpot\(\{ idioma/, f);
    assert.match(s, /ld\.push\(faqLd/, f);
  }
});
