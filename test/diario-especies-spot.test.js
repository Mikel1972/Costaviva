// Desplegable de especie de la captura (2026-12-04, Mikel: «Ayer que pesqué
// pintarrojas debe aparecer ya en Lemoiz»): assets/js/especies-captura.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ordenarEspeciesCaptura, catalogoEspecies, buscarEspecie, nombreDeLista, ESPECIES_LEGADO, RADIO_SPOT_KM,
} from "../assets/js/especies-captura.js";
import * as VA from "../assets/js/ventana-actividad.js";

const datos = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const LEMOIZ = { lat: 43.437, lon: -2.882, tipo_salida: "costa", spot_slug: null };
const nombres = (l) => l.map((e) => e.nombre);
const ordenar = (o) => ordenarEspeciesCaptura({ datos, salida: LEMOIZ, mes: 6, ...o });

test("Lemoiz: con pintarrojas capturadas allí, la pintarroja sale en «En este spot» (aunque en junio no sea su temporada)", () => {
  const sin = ordenar({ capturas: [] });
  assert.ok(!nombres(sin.enSpot).includes("Pintarroja"), "en junio no es de temporada en el Cantábrico");
  assert.ok(nombres(sin.resto).includes("Pintarroja"));

  const con = ordenar({ capturas: [{ especie: "Pintarroja", lat: 43.4372, lon: -2.8815 }] });
  assert.equal(con.enSpot[0].nombre, "Pintarroja");
  assert.equal(con.enSpot[0].cientifico, "Scyliorhinus canicula");
  assert.ok(!nombres(con.resto).includes("Pintarroja"), "no sale dos veces");
});

test("lo pescado aquí va primero y por frecuencia; lo que está lejos no cuenta", () => {
  const cerca = (especie) => ({ especie, lat: 43.44, lon: -2.88 });
  const r = ordenar({
    capturas: [cerca("Lubina"), cerca("pintarroja"), cerca("PINTARROJA"), cerca("Pintarroja"), cerca("Lubina"), cerca("Faneca"),
      { especie: "Dorada", lat: 43.30, lon: -2.00 }, { especie: "Otra", lat: 43.44, lon: -2.88 }, { especie: "", lat: 43.44, lon: -2.88 }],
  });
  assert.deepEqual(nombres(r.enSpot).slice(0, 3), ["Pintarroja", "Lubina", "Faneca"]);
  assert.ok(!nombres(r.enSpot).includes("Otra"));
  assert.ok(RADIO_SPOT_KM >= 1.5 && RADIO_SPOT_KM <= 3);
});

test("mismo spot fijo cuenta aunque falten coordenadas; especie escrita a mano también sale", () => {
  const r = ordenarEspeciesCaptura({
    datos, salida: { ...LEMOIZ, spot_slug: "lemoiz" }, mes: 6,
    capturas: [{ especie: "Pez ballesta", spot_slug: "lemoiz" }],
  });
  assert.equal(r.enSpot[0].nombre, "Pez ballesta");
});

test("ficha del spot: en diciembre, desde costa en el Cantábrico, salen las de temporada (pintarroja incluida) sin capturas", () => {
  const r = ordenarEspeciesCaptura({ datos, salida: LEMOIZ, mes: 12, capturas: [] });
  const esperadas = VA.especiesDeTemporada(datos, "cantabrico", 12, "costa");
  assert.ok(esperadas.some((e) => e.id === "pintarroja"));
  assert.ok(nombres(r.enSpot).includes("Pintarroja"));
  assert.ok(nombres(r.enSpot).includes("Lubina"));
  // Ninguna de las de NZ ni de otro sitio.
  assert.ok(!nombres([...r.enSpot, ...r.resto]).some((n) => /kahawai|snapper/i.test(n)));
});

test("hábitat: en un fondo de roca sin arena no se propone el rodaballo (salvo que el usuario lo haya pescado)", () => {
  const roca = { orilla_tipo: "acantilado", fondo_roca: 0.9, fondo_arena: 0.02, fondo_fango: 0, fondo_grava: 0 };
  const mesRodaballo = VA.especiesDeTemporada(datos, "cantabrico", 12, "costa").some((e) => e.id === "rodaballo") ? 12 : null;
  if (mesRodaballo) {
    const sinFondo = ordenarEspeciesCaptura({ datos, salida: LEMOIZ, mes: 12 });
    assert.ok(nombres(sinFondo.enSpot).includes("Rodaballo"));
  }
  const conRoca = ordenarEspeciesCaptura({ datos, salida: LEMOIZ, mes: 12, fondo: roca });
  assert.ok(!nombres(conRoca.enSpot).includes("Rodaballo"));
  const pescado = ordenarEspeciesCaptura({ datos, salida: LEMOIZ, mes: 12, fondo: roca, capturas: [{ especie: "Rodaballo", lat: LEMOIZ.lat, lon: LEMOIZ.lon }] });
  assert.equal(pescado.enSpot[0].nombre, "Rodaballo");
});

test("las 7 de siempre siguen con su nombre exacto y no se duplican con especies.json", () => {
  const r = ordenar({ capturas: [] });
  const todos = nombres([...r.enSpot, ...r.resto]);
  for (const l of ESPECIES_LEGADO) assert.equal(todos.filter((n) => n === l.nombre).length, 1, l.nombre);
  for (const duplicado of ["Calamar", "Bonito del norte / atún blanco", "Txitxarro / verdel"]) {
    assert.ok(!todos.includes(duplicado), duplicado);
  }
  assert.equal(new Set(todos).size, todos.length, "ninguna repetida");
  assert.ok(!todos.includes("Otra"), "«Otra» la pinta el diario, sola y al final");
});

test("resto: alfabético, con las de la comunidad que no estén ya", () => {
  const r = ordenar({ comunidad: [{ nombre: "Pez ballesta", cientifico: null }, { nombre: "pintarroja" }, { nombre: "Otra" }], capturas: [] });
  const resto = nombres(r.resto);
  assert.deepEqual(resto, [...resto].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" })));
  assert.ok(resto.includes("Pez ballesta"));
  assert.ok(!resto.includes("pintarroja"), "la de la comunidad ya está como Pintarroja");
});

test("sin especies.json (sin cobertura): las 7 de siempre, la comunidad y lo pescado aquí", () => {
  const r = ordenarEspeciesCaptura({
    datos: null, comunidad: [{ nombre: "Pintarroja" }], salida: LEMOIZ, mes: 6,
    capturas: [{ especie: "Pintarroja", lat: LEMOIZ.lat, lon: LEMOIZ.lon }],
  });
  assert.deepEqual(nombres(r.enSpot), ["Pintarroja"]);
  assert.equal(r.resto.length, ESPECIES_LEGADO.length);
  const sinNada = ordenarEspeciesCaptura({});
  assert.deepEqual(sinNada.enSpot, []);
  assert.equal(sinNada.resto.length, ESPECIES_LEGADO.length);
});

test("«Otra» con un nombre de la lista se guarda con el de la lista (sin mayúsculas ni acentos)", () => {
  assert.equal(nombreDeLista(datos, "pintarroja"), "Pintarroja");
  assert.equal(nombreDeLista(datos, "  PINTARROJA "), "Pintarroja");
  assert.equal(nombreDeLista(datos, "remol"), "Rémol");
  assert.equal(nombreDeLista(datos, "calamar"), "Calamar / chipirón");
  assert.equal(nombreDeLista(datos, "chipiron"), "Calamar / chipirón");
  assert.equal(nombreDeLista(datos, "verdel"), "Caballa / verdel");
  assert.equal(nombreDeLista(datos, "txitxarro"), "Jurel / chicharro");
  assert.equal(nombreDeLista(datos, "berdel"), "Caballa / verdel");
  assert.equal(nombreDeLista(datos, "Scyliorhinus canicula"), "Pintarroja");
  assert.equal(nombreDeLista(datos, "pez ballesta"), null);
  assert.equal(nombreDeLista(datos, "pez ballesta", [{ nombre: "Pez ballesta" }]), "Pez ballesta");
  assert.equal(nombreDeLista(datos, "otra"), null);
  assert.equal(nombreDeLista(datos, ""), null);
});

test("la foto: una especie de la lista se encuentra por su nombre", () => {
  const cat = catalogoEspecies(datos);
  assert.equal(buscarEspecie(cat, "Lubina")?.nombre, "Lubina");
  assert.equal(buscarEspecie(cat, "Small-spotted catshark")?.nombre, "Pintarroja");
  assert.equal(buscarEspecie(cat, "Pargo")?.nombre, "Pargo (bocinegro en Canarias)");
  assert.equal(buscarEspecie(cat, "Pez desconocido"), null);
});

test("diario.html usa el orden por bloques, no salta a «Otra» si la foto no reconoce y no tiene on*=", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /import \* as EspeciesCaptura from "\/assets\/js\/especies-captura\.js"/);
  assert.match(html, /diario\.esp\.en_spot/);
  assert.match(html, /diario\.esp\.resto/);
  assert.match(html, /diario\.esp\.no_reconoce/);
  assert.match(html, /EspeciesCaptura\.nombreDeLista\(/);
  const ident = html.slice(html.indexOf("function aplicarEspecieIdentificada"), html.indexOf("function textoConfianza"));
  assert.ok(ident.length > 0);
  assert.doesNotMatch(ident, /especieSel\.value = "Otra"/);
  for (const l of ["es", "en", "pt"]) {
    const d = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    for (const k of ["elige", "en_spot", "resto", "no_esta", "no_reconoce"]) assert.match(d, new RegExp(`"diario\\.esp\\.${k}"`), `${l}: ${k}`);
  }
});

test("jurel y caballa salen por separado (2026-12-04, Mikel)", () => {
  const r = ordenar({ capturas: [] });
  const todos = nombres([...r.enSpot, ...r.resto]);
  assert.equal(todos.filter((n) => n === "Jurel / chicharro").length, 1);
  assert.equal(todos.filter((n) => n === "Caballa / verdel").length, 1);
  assert.ok(!todos.includes("Txitxarro / verdel"));
});
