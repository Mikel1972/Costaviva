// ¿Qué buscabas? (assets/js/objetivo-salida.js + assets/datos/objetivo-tecnica.json).
// Regla de Mikel (2026-12-04) cuando se deja en blanco: deducir de técnica y
// cebo; lo capturado cuenta como buscado; sin nada, «desconocido» y un rato
// sin captura no es un intento fallido de ninguna especie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as O from "../assets/js/objetivo-salida.js";

const TABLA = JSON.parse(readFileSync(new URL("../assets/datos/objetivo-tecnica.json", import.meta.url), "utf8"));
const DATOS = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const GRUPOS = DATOS.reglas_expertas.grupos_especies;

test("la tabla solo usa especies que existen y las técnicas del diario", () => {
  const ids = new Set(DATOS.especies.map((e) => e.id));
  for (const [t, v] of Object.entries(TABLA.tecnicas)) {
    for (const e of v.especies || []) assert.ok(ids.has(e), `${t}: ${e}`);
    for (const g of v.grupos || []) assert.ok(GRUPOS[g], `${t}: grupo ${g}`);
  }
  for (const c of TABLA.cebos) for (const e of c.especies) assert.ok(ids.has(e), e);
  const diario = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  const tecnicas = JSON.parse(diario.match(/const TECNICAS = (\[[^\]]+\]);/)[1]);
  for (const t of Object.keys(TABLA.tecnicas)) assert.ok(tecnicas.includes(t), t);
});

test("declarado: manda lo que dice el pescador y suma lo capturado", () => {
  const o = O.deducirObjetivo({ especiesObjetivo: ["calamar"], tecnicas: ["Eging"], capturadas: ["pulpo"], tabla: TABLA });
  assert.equal(o.origen, "declarado");
  assert.deepEqual(o.especies, ["calamar", "pulpo"]);
  assert.deepEqual(o.por, ["captura"]);
  assert.equal(O.buscoEspecie(o, "calamar"), "si");
  assert.equal(O.buscoEspecie(o, "lubina"), "no", "el que va al chipirón no buscaba lubina");
});

test("en blanco con eging: deducido calamar, sepia y pulpo", () => {
  const o = O.deducirObjetivo({ tecnicas: ["Eging"], tabla: TABLA });
  assert.equal(o.origen, "deducido");
  assert.deepEqual(o.especies, ["calamar", "sepia", "pulpo"]);
  assert.equal(O.buscoEspecie(o, "lubina"), "no");
});

test("en blanco con potera en el cebo: calamar", () => {
  const o = O.deducirObjetivo({ cebos: ["Potera fluorescente"], tabla: TABLA });
  assert.equal(o.origen, "deducido");
  assert.deepEqual(o.especies, ["calamar"]);
  assert.deepEqual(o.por, ["cebo"]);
  assert.deepEqual(O.especiesDeCebo(TABLA, "toneira"), ["calamar"]);
  assert.deepEqual(O.especiesDeCebo(TABLA, "poterazo"), [], "palabra entera");
});

test("spinning: depredadores costeros (grupo de especies.json) y de temporada si se sabe", () => {
  const todas = O.especiesDeTecnica(TABLA, "Spinning", { grupos: GRUPOS });
  assert.ok(todas.includes("lubina") && todas.includes("sargo") && todas.includes("jurel"));
  assert.deepEqual(O.especiesDeTecnica(TABLA, "Spinning", { grupos: GRUPOS, temporada: ["lubina", "calamar"] }), ["lubina"]);
  assert.deepEqual(O.especiesDeTecnica(TABLA, "Spinning", { grupos: GRUPOS, temporada: ["calamar"] }), todas, "cruce vacío: la lista entera");
  assert.deepEqual(O.especiesDeTecnica(TABLA, "Eging", { temporada: ["calamar"] }), ["calamar", "sepia", "pulpo"], "eging no se recorta");
});

test("surfcasting o fondo: las de fondo y orilla de temporada en el spot", () => {
  const o = O.deducirObjetivo({ tecnicas: ["Surfcasting"], tabla: TABLA, temporada: ["dorada", "lubina", "calamar"] });
  assert.deepEqual(o.especies, ["dorada", "lubina"]);
});

test("sin técnica, ni cebo, ni nada: desconocido; lo capturado es positivo y un rato sin nada no es intento fallido", () => {
  const vacio = O.deducirObjetivo({ tabla: TABLA });
  assert.equal(vacio.origen, "desconocido");
  assert.deepEqual(vacio.especies, []);
  assert.equal(O.buscoEspecie(vacio, "lubina"), "desconocido");
  const conCaptura = O.deducirObjetivo({ capturadas: ["congrio"], tabla: TABLA });
  assert.equal(conCaptura.origen, "desconocido");
  assert.equal(O.buscoEspecie(conCaptura, "congrio"), "si");
  assert.equal(O.buscoEspecie(conCaptura, "lubina"), "desconocido");
  // Técnica «Otra»: no delata nada.
  assert.equal(O.deducirObjetivo({ tecnicas: ["Otra"], tabla: TABLA }).origen, "desconocido");
});

test("lo que salga: genérico, con la técnica como pista", () => {
  const o = O.deducirObjetivo({ especiesObjetivo: [O.LO_QUE_SALGA], tecnicas: ["Eging"], tabla: TABLA });
  assert.equal(o.origen, "declarado");
  assert.equal(o.lo_que_salga, true);
  assert.equal(O.buscoEspecie(o, "calamar"), "si");
  assert.equal(O.buscoEspecie(o, "lubina"), "generico");
});

test("recordatorio suave solo si no hay nada apuntado", () => {
  assert.equal(O.faltaObjetivo({}), true);
  assert.equal(O.faltaObjetivo({ especies_objetivo: [], tecnicas_objetivo: null, cebo_objetivo: " " }), true);
  assert.equal(O.faltaObjetivo({ tecnicas_objetivo: ["Eging"] }), false);
  assert.equal(O.faltaObjetivo({ cebo_objetivo: "potera" }), false);
});

test("lo que se guarda: ids únicos y «lo que salga» al final", () => {
  assert.equal(O.limpiarSeleccion([]), null);
  assert.deepEqual(O.limpiarSeleccion([O.LO_QUE_SALGA, "lubina", "lubina", "sargo"]), ["lubina", "sargo", O.LO_QUE_SALGA]);
  assert.deepEqual(O.limpiarSeleccion(["lubina", "inventada"], new Set(["lubina"])), ["lubina"]);
});

test("opciones cortas: las del spot con su id, sin repetir y sin las de la comunidad sin id", () => {
  const catalogo = [{ nombre: "Calamar / chipirón", ids: ["calamar"] }, { nombre: "Lubina", ids: ["lubina"] }, { nombre: "Pez raro", ids: [] }];
  const buscar = (c, n) => c.find((x) => x.nombre === n);
  const ops = O.opcionesObjetivo([{ nombre: "Calamar / chipirón" }, { nombre: "Pez raro" }, { nombre: "Lubina" }, { nombre: "Calamar / chipirón" }], catalogo, buscar);
  assert.deepEqual(ops.map((o) => o.id), ["calamar", "lubina"]);
});

test("diario: nunca bloquea al guardar en blanco, guarda sin las columnas si la migración falta y recuerda al concluir", () => {
  const d = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(d, /especies_objetivo: Objetivo\.limpiarSeleccion/);
  assert.match(d, /COLUMNAS_OBJETIVO\.some\(\(k\) => \(error\.message \|\| ""\)\.includes\(k\)\)/);
  assert.match(d, /Objetivo\.faltaObjetivo\(salida\) \? `\\n\\n\$\{I18n\.t\("diario\.objetivo_recordatorio"\)\}`/);
  assert.doesNotMatch(d.slice(d.indexOf("async function guardarSalida"), d.indexOf("async function guardarSalida") + 3000), /objetivoSeleccion\.size === 0[^]*return;/);
  for (const idioma of ["es", "en", "pt"]) {
    const t = readFileSync(new URL(`../assets/i18n/${idioma}.js`, import.meta.url), "utf8");
    for (const k of ["diario.salida.objetivo", "diario.salida.lo_que_salga", "diario.salida.tecnicas", "diario.salida.cebo", "diario.objetivo_recordatorio"]) assert.match(t, new RegExp(`"${k.replace(/\./g, "\\.")}":`), `${idioma}: ${k}`);
  }
});
