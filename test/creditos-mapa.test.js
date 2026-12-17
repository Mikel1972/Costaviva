// Créditos del mapa (assets/js/creditos-mapa.js, 2026-10-08): en el móvil se
// pliegan en "ⓒ Fuentes" para no tapar el botón ⓘ de la leyenda; en
// escritorio siempre abiertos y empezando a la derecha del ⓘ. Sin red ni DOM.
// Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("../assets/js/creditos-mapa.js");
const { debePlegar, textoBoton, ANCHO_MOVIL } = globalThis.CreditosMapa;
const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const JS = readFileSync(new URL("../assets/js/creditos-mapa.js", import.meta.url), "utf8");

test("solo se pliegan en el móvil (mismo corte que el @media de index.html)", () => {
  assert.equal(ANCHO_MOVIL, 720);
  for (const w of [360, 390, 430, 720]) assert.equal(debePlegar(w), true, `${w}px`);
  for (const w of [721, 1280, 1440]) assert.equal(debePlegar(w), false, `${w}px`);
  assert.equal(debePlegar(undefined), false);
  assert.equal(debePlegar(0), false);
  assert.match(HTML, /@media \(max-width: 720px\)/);
});

test("el botón dice qué hace y se puede leer", () => {
  assert.deepEqual(textoBoton(false), { texto: "ⓒ Fuentes", etiqueta: "Ver las fuentes y créditos del mapa" });
  assert.equal(textoBoton(true).texto, "✕");
  assert.match(textoBoton(true).etiqueta, /Ocultar/);
});

test("index.html: carga el script, lo monta y los créditos no tapan el ⓘ", () => {
  assert.match(HTML, /<script src="\/assets\/js\/creditos-mapa\.js"><\/script>/);
  assert.match(HTML, /window\.CreditosMapa\.montar\(map,/);
  // Escritorio: la esquina de abajo a la derecha empieza tras el ⓘ (16 + 44 + 16).
  assert.match(HTML, /\.leaflet-bottom\.leaflet-right \{ left: 76px; \}/);
  // Móvil: abiertos no pasan del ⓘ (10 + 40 + 10) y plegados solo queda la píldora.
  assert.match(HTML, /max-width: calc\(100vw - 60px\)/);
  assert.match(HTML, /\.creditos-plegados \.creditos-texto \{ display: none; \}/);
  // Nunca se quita la atribución de Leaflet: solo el prefijo "Leaflet".
  assert.match(HTML, /attributionControl: true/);
  assert.ok(!/attributionControl\.remove\(\)/.test(HTML));
});

test("sin on*= ni colores sueltos (CSP y tokens Amanecer)", () => {
  assert.ok(!/\son[a-z]+=/i.test(JS), "nada de on*= en el script");
  const css = HTML.slice(HTML.indexOf(".creditos-boton {"), HTML.indexOf(".creditos-boton:focus-visible"));
  assert.ok(css.length > 0 && !/#[0-9a-f]{3,6}\b/i.test(css), "el botón usa var(--...)");
});

// «ⓒ Fuentes» plegadas (2026-12-17, Mikel: «hay mucha letra»): las
// atribuciones de la ficha del spot, la hoja hora a hora y /tabla van en un
// <details> nativo cerrado. El texto legal sigue entero en el DOM.
const TABLA = readFileSync(new URL("../tabla.html", import.meta.url), "utf8");
const VISTA = readFileSync(new URL("../assets/js/tabla-vista.js", import.meta.url), "utf8");
const bloque = (html, id) => {
  const i = html.indexOf(`<details class="fuentes" id="${id}">`);
  assert.ok(i >= 0, `falta <details class="fuentes" id="${id}">`);
  return html.slice(i, html.indexOf("</details>", i));
};
test("ficha del spot: boyas y datos meteorológicos dentro de «ⓒ Fuentes», cerrado", () => {
  const b = bloque(HTML, "panelFuentes");
  assert.match(b, /<summary data-i18n="creditos\.boton">ⓒ Fuentes<\/summary>/);
  assert.match(b, /class="atribucion-boyas" id="panelAtribBoyas"/);
  assert.match(b, /class="atribucion-meteo"/);
  assert.match(b, /Generated using E\.U\. Copernicus Marine Service Information/);
  assert.match(b, /doi\.org\/10\.48670\/moi-00043/);
  assert.match(b, /MET Norway/);
  assert.match(b, /ECMWF Open Data/);
  assert.doesNotMatch(b.slice(0, 60), /\bopen\b/);
  // NZ: sin la línea de Puertos del Estado.
  assert.match(HTML, /getElementById\("panelAtribBoyas"\)\.hidden = enCajaRegion\("nz", s\.lat, s\.lon\)/);
});
test("hoja hora a hora: sus fuentes, plegadas", () => {
  const b = bloque(HTML, "hpFuentes");
  assert.match(b, /class="atribucion-meteo"/);
  assert.match(b, /Generated using E\.U\. Copernicus Marine Service Information/);
});
test("/tabla: atribuciones de la lista y del detalle dentro de «ⓒ Fuentes»", () => {
  const b = bloque(TABLA, "listaFuentes");
  assert.match(b, /class="atribucion-meteo"/);
  assert.match(b, /data-i18n-html="tabla\.atrib_extra"/);
  assert.match(b, /GeoNames/);
  assert.match(b, /OpenStreetMap contributors/);
  assert.match(VISTA, /<details class="fuentes"\$\{fuentesAbiertas \? " open" : ""\}><summary>\$\{esc\(t\("creditos\.boton"\)\)\}<\/summary><div class="atribucion-meteo">\$\{window\.ATRIBUCION_METEO_HTML \|\| ""\}<\/div>\$\{htmlAtribucionSim\(d\)\}<\/details>/);
});
test("estilo común de «ⓒ Fuentes»: objetivo táctil de 44 px", () => {
  const css = readFileSync(new URL("../assets/css/costaviva.css", import.meta.url), "utf8");
  assert.match(css, /details\.fuentes > summary \{[^}]*min-height: 44px/);
});
