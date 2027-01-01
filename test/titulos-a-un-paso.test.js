// Títulos de las páginas «a un paso» (functions/_lib/seo/titulos-a-un-paso.js):
// se encienden solos el 9/12, llegan al <title> y a la descripción, caben en
// 70 caracteres, no tocan páginas que mide otra medida de título y la medida
// está apuntada.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TITULOS_A_UN_PASO, DESDE, tituloAUnPaso } from "../functions/_lib/seo/titulos-a-un-paso.js";
import { documento, tituloBuscador, TITULO_MAX } from "../functions/_lib/seo/base.js";

const titulo = (html) => html.match(/<title>([^<]*)<\/title>/)[1];
const desc = (html) => html.match(/<meta name="description" content="([^"]*)"/)[1];
const des = (x) => x.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');

test("se enciende el DESDE y no antes", () => {
  assert.equal(DESDE, "2026-12-09");
  assert.equal(tituloAUnPaso("/aprende/potera", "2026-12-08"), null);
  assert.ok(tituloAUnPaso("/aprende/potera", "2026-12-09"));
  assert.equal(tituloAUnPaso("/aprende/otra", "2026-12-10"), null);
});

test("títulos de 70 caracteres o menos sin la marca, descripciones de 120-200", () => {
  for (const [ruta, p] of Object.entries(TITULOS_A_UN_PASO)) {
    const t = tituloBuscador(p.titulo);
    assert.ok(t.length <= TITULO_MAX, `${ruta}: ${t.length}`);
    assert.equal(t, p.titulo.replace(/ \| Costaviva$/, ""), `${ruta}: no se recorta`);
    if (p.descripcion) assert.ok(p.descripcion.length >= 120 && p.descripcion.length <= 200, `${ruta}: ${p.descripcion.length}`);
  }
});

test("no toca páginas que mide otra medida de título (mareas, especies en español)", () => {
  for (const ruta of Object.keys(TITULOS_A_UN_PASO)) {
    assert.doesNotMatch(ruta, /^(\/en\/tides\/|(\/pt)?\/mareas\/|\/especies\/)/, ruta);
  }
});

test("documento(): el 9/12 sale el título y la descripción propios con la ruta e idioma de cada página", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-09T06:00:00Z") });
  try {
    const casos = [
      ["/aprende/cana-partes", "es"], ["/aprende/potera", "es"],
      ["/aprende/anzuelo-circular", "en"], ["/aprende/cana-carrete-mantenimiento", "en"], ["/aprende/inchiku", "en"],
      ["/especies/chopa", "en"], ["/spots/region/portugal", "en"],
      ["/aprende/nudo-fg", "pt"], ["/aprende/nudo-albright", "pt"],
    ];
    assert.equal(casos.length, Object.keys(TITULOS_A_UN_PASO).length);
    for (const [ruta, idioma] of casos) {
      const html = documento({ titulo: "Viejo | Costaviva", descripcion: "Descripción vieja", ruta, cuerpo: "", idioma, alternos: ["es", "en", "pt"] });
      const t = des(titulo(html));
      assert.notEqual(t, "Viejo", `${ruta} (${idioma})`);
      const propio = Object.values(TITULOS_A_UN_PASO).find((p) => tituloBuscador(p.titulo) === t);
      assert.ok(propio, `${ruta} (${idioma}): ${t}`);
      assert.equal(des(desc(html)), propio.descripcion || "Descripción vieja");
    }
    // Otra página, igual que siempre.
    const otra = documento({ titulo: "Viejo | Costaviva", descripcion: "x", ruta: "/aprende/nudo-palomar", cuerpo: "" });
    assert.equal(titulo(otra), "Viejo");
  } finally { mock.timers.reset(); }
});

test("antes del 9/12, documento() deja el título de siempre", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-08T22:00:00Z") });
  try {
    const html = documento({ titulo: "Viejo | Costaviva", descripcion: "x", ruta: "/aprende/potera", cuerpo: "" });
    assert.equal(titulo(html), "Viejo");
  } finally { mock.timers.reset(); }
});

test("medida apuntada en medidas.json con las mismas páginas", () => {
  const m = JSON.parse(readFileSync(new URL("../datos-robots/seo/medidas.json", import.meta.url), "utf8"));
  const lista = Array.isArray(m) ? m : m.medidas;
  const medida = lista.find((x) => x.id === "titulos-a-un-paso-9dic");
  assert.ok(medida);
  assert.equal(medida.fecha, DESDE);
  for (const ruta of Object.keys(TITULOS_A_UN_PASO)) {
    assert.ok(medida.paginas.some((rx) => new RegExp(rx).test(ruta)), ruta);
  }
});
