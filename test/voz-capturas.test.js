// Apuntar capturas por voz (2027-01-01): el texto que devuelve el
// reconocimiento del navegador → líneas de captura. Sin red ni DOM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as V from "../assets/js/voz-capturas.js";
import { catalogoEspecies } from "../assets/js/especies-captura.js";

const DATOS = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const CAT = catalogoEspecies(DATOS, [], { region: "cantabrico" });
const leer = (texto, extra = {}) => V.interpretarDictado(texto, { catalogo: CAT, idioma: "es", ...extra });
// Solo lo que importa de cada línea, para comparar.
const resumen = (r) => r.lineas.map((l) => [l.especie_id, l.cantidad, l.talla_cm, l.peso_g, l.devuelta]);

test("los cuatro ejemplos de Mikel", () => {
  assert.deepEqual(resumen(leer("dos sargos y una lubina")), [["sargo", 2, null, null, false], ["lubina", 1, null, null, false]]);
  assert.deepEqual(resumen(leer("tres txitxarros")), [["jurel", 3, null, null, false]]);
  assert.deepEqual(resumen(leer("un sargo de 32")), [["sargo", 1, 32, null, false]]);
  assert.deepEqual(resumen(leer("una lubina de 45 centímetros")), [["lubina", 1, 45, null, false]]);
});

test("se guarda con el nombre de la lista del diario (el mismo que a mano)", () => {
  const r = leer("tres txitxarros y un chipirón");
  assert.deepEqual(r.lineas.map((l) => l.nombre), ["Jurel / chicharro", "Calamar / chipirón"]);
  assert.deepEqual(r.sinReconocer, []);
});

test("mayúsculas, acentos, puntuación y lo que dice el navegador en cifra", () => {
  assert.deepEqual(resumen(leer("Dos SARGOS, y una Lubina.")), [["sargo", 2, null, null, false], ["lubina", 1, null, null, false]]);
  assert.deepEqual(resumen(leer("2 sargos y 1 lubina de 45 cm")), [["sargo", 2, null, null, false], ["lubina", 1, 45, null, false]]);
  assert.deepEqual(resumen(leer("una lubina 45cm")), [["lubina", 1, 45, null, false]]);
  assert.deepEqual(resumen(leer("una lubina de 45,5 cm")), [["lubina", 1, 45.5, null, false]]);
  assert.deepEqual(resumen(leer("un salmonete de roca")), [["salmonete", 1, null, null, false]]);
});

test("números en palabra de uno a veinte, y más", () => {
  const palabras = ["una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte"];
  palabras.forEach((w, k) => {
    assert.deepEqual(resumen(leer(`${w} lubinas`)), [["lubina", k + 1, null, null, false]], w);
  });
  assert.deepEqual(resumen(leer("veintidós caballas")), [["caballa", 22, null, null, false]]);
  assert.deepEqual(resumen(leer("un par de doradas y media docena de jureles")), [["dorada", 2, null, null, false], ["jurel", 6, null, null, false]]);
  assert.deepEqual(resumen(leer("una lubina de cuarenta y cinco")), [["lubina", 1, 45, null, false]]);
});

test("«de cuarenta y dos sargos»: el «y dos» es la siguiente captura, no 42", () => {
  assert.deepEqual(resumen(leer("una lubina de cuarenta y dos sargos")), [["lubina", 1, 40, null, false], ["sargo", 2, null, null, false]]);
  // Como cantidad sí se junta: «treinta y dos caballas».
  assert.deepEqual(resumen(leer("treinta y dos caballas devueltas")), [["caballa", Math.min(32, V.MAX_CANTIDAD), null, null, true]]);
});

test("plurales: -s, -es, -ces y el vasco -ak", () => {
  assert.deepEqual(resumen(leer("cuatro jureles y dos calamares")), [["jurel", 4, null, null, false], ["calamar", 2, null, null, false]]);
  assert.deepEqual(resumen(leer("tres txitxarroak")), [["jurel", 3, null, null, false]]);
  assert.deepEqual(resumen(leer("dos mújoles")), [["lisa", 2, null, null, false]]);
  assert.deepEqual(resumen(leer("dos salmonetes")), [["salmonete", 2, null, null, false]]);
});

test("nombres locales que ya están en especies.json: vasco y la grafía tx", () => {
  assert.deepEqual(resumen(leer("dos berdeles")), [["caballa", 2, null, null, false]]);
  assert.deepEqual(resumen(leer("cuatro verdeles")), [["caballa", 4, null, null, false]]);
  assert.deepEqual(resumen(leer("tres txipirones")), [["calamar", 3, null, null, false]]);
  assert.deepEqual(resumen(leer("dos txipiroi")), [["calamar", 2, null, null, false]]);
  assert.deepEqual(resumen(leer("una lupina")), [["lubina", 1, null, null, false]]);
  assert.deepEqual(resumen(leer("un chicharro")), [["jurel", 1, null, null, false]]);
  assert.deepEqual(resumen(leer("una pandora")), [["breca", 1, null, null, false]]);
});

test("misma especie dicha dos veces: una línea; con otra talla, aparte", () => {
  assert.deepEqual(resumen(leer("un txipirón y tres chipirones")), [["calamar", 4, null, null, false]]);
  assert.deepEqual(resumen(leer("dos sargos y un sargo de 32")), [["sargo", 2, null, null, false], ["sargo", 1, 32, null, false]]);
});

test("nombres de más palabras antes que los cortos", () => {
  assert.deepEqual(resumen(leer("un sargo picudo y un sargo")), [["sargo_picudo", 1, null, null, false], ["sargo", 1, null, null, false]]);
  assert.deepEqual(resumen(leer("un pez limón de 80")), [["pez_limon", 1, 80, null, false]]);
});

test("peso: kilos y gramos", () => {
  assert.deepEqual(resumen(leer("una lubina de 2 kilos")), [["lubina", 1, null, 2000, false]]);
  assert.deepEqual(resumen(leer("una lubina de 2 kilos y medio")), [["lubina", 1, null, 2500, false]]);
  assert.deepEqual(resumen(leer("un sargo de 800 gramos")), [["sargo", 1, null, 800, false]]);
  assert.deepEqual(resumen(leer("una lubina de 52 cm y 1,5 kg")), [["lubina", 1, 52, 1500, false]]);
});

test("devueltas al agua", () => {
  assert.deepEqual(resumen(leer("25 cabrillas devueltas")), [["cabrilla", 25, null, null, true]]);
  assert.deepEqual(resumen(leer("devolvimos tres cabrillas y dos brecas")), [["cabrilla", 3, null, null, true], ["breca", 2, null, null, false]]);
  assert.deepEqual(resumen(leer("una lubina de 30 devuelta al agua y un sargo")), [["lubina", 1, 30, null, true], ["sargo", 1, null, null, false]]);
});

test("lo que no entiende se dice, y no inventa capturas", () => {
  const r = leer("he cogido tres bogavantes y una lubina");
  assert.deepEqual(resumen(r), [["lubina", 1, null, null, false]]);
  assert.deepEqual(r.sinReconocer, ["tres bogavantes"]);
  assert.deepEqual(leer("").lineas, []);
  assert.deepEqual(leer("hola qué tal").lineas, []);
  assert.deepEqual(leer("he pescado").sinReconocer, []);
  // Un número suelto no es una captura.
  assert.deepEqual(leer("32").lineas, []);
});

test("tallas y cantidades fuera de rango", () => {
  assert.deepEqual(resumen(leer("un sargo de 900")), [["sargo", 1, null, null, false]]);
  assert.equal(leer("99 lubinas").lineas[0].cantidad, V.MAX_CANTIDAD);
});

test("«de 3 lubinas» después de una especie no es una talla", () => {
  assert.deepEqual(resumen(leer("un sargo y de 3 lubinas")), [["sargo", 1, null, null, false], ["lubina", 3, null, null, false]]);
});

test("portugués: números, plurales y el nombre sin «legítimo»", () => {
  const pt = (t) => resumen(V.interpretarDictado(t, { catalogo: catalogoEspecies(DATOS, [], { region: "portugal" }), idioma: "pt" }));
  assert.deepEqual(pt("dois robalos e um sargo de 30 cm"), [["lubina", 2, null, null, false], ["sargo", 1, 30, null, false]]);
  assert.deepEqual(pt("três carapaus e duas douradas"), [["jurel", 3, null, null, false], ["dorada", 2, null, null, false]]);
  assert.deepEqual(pt("um polvo e quatro lulas"), [["pulpo", 1, null, null, false], ["calamar", 4, null, null, false]]);
  assert.deepEqual(pt("um robalo de quarenta e dois centímetros"), [["lubina", 1, 42, null, false]]);
  // «dos» en portugués es «de los», no 2.
  assert.deepEqual(pt("um dos robalos"), [["lubina", 1, null, null, false]]);
});

test("inglés: a/an = 1 y el nombre sin «European/Atlantic»", () => {
  const en = (t) => resumen(V.interpretarDictado(t, { catalogo: CAT, idioma: "en" }));
  assert.deepEqual(en("two sea bass and a mackerel of 35 cm"), [["lubina", 2, null, null, false], ["caballa", 1, 35, null, false]]);
  assert.deepEqual(en("three horse mackerel"), [["jurel", 3, null, null, false]]);
  assert.deepEqual(en("an octopus"), [["pulpo", 1, null, null, false]]);
});

test("desempate por el spot: «chicharro» en Canarias es el chicharro canario", () => {
  const canarias = catalogoEspecies(DATOS, [], { region: "canarias" });
  assert.equal(V.interpretarDictado("un chicharro", { catalogo: canarias }).lineas[0].especie_id, "jurel");
  assert.equal(V.interpretarDictado("un chicharro", { catalogo: canarias, prioridad: ["Chicharro (Canarias)"] }).lineas[0].especie_id, "chicharro_canario");
});

test("sinónimos verificados de la base de datos y especies de la comunidad", () => {
  const sinonimos = [{ sinonimo: "Róbalo", especie: "Lubina" }, { sinonimo: "Pez inventado", especie: "No existe" }];
  assert.deepEqual(resumen(leer("dos róbalos", { sinonimos })), [["lubina", 2, null, null, false]]);
  const cat = catalogoEspecies(DATOS, [{ nombre: "Pintarroja gigante" }], { region: "cantabrico" });
  const r = V.interpretarDictado("una pintarroja gigante", { catalogo: cat });
  assert.equal(r.lineas[0].nombre, "Pintarroja gigante");
  assert.equal(r.lineas[0].especie_id, null);
});

test("ninguna palabra de número o de relleno es a la vez nombre de especie", () => {
  const idx = V.indiceNombres(CAT);
  for (const w of ["un", "una", "dos", "tres", "de", "y", "con", "a", "um", "uma", "e", "and", "of", "an", "one", "pez", "peces", "peixe", "fish", "kilo", "cm", "agua", "mar"]) {
    const h = idx.filter((n) => n.palabras.length === 1 && [...V.formas(w)].some((f) => n.formas[0].has(f)));
    assert.equal(h.length, 0, `${w}: ${h.map((x) => x.entrada.nombre)}`);
  }
});

test("tarjeta: +/- por línea; a 0 se quita", () => {
  const l = leer("dos sargos y una lubina").lineas;
  assert.deepEqual(V.cambiarCantidad(l, 0, 1).map((x) => x.cantidad), [3, 1]);
  assert.deepEqual(V.cambiarCantidad(l, 1, -1).map((x) => x.especie_id), ["sargo"]);
  assert.equal(V.cambiarCantidad([{ ...l[0], cantidad: V.MAX_CANTIDAD }], 0, 1)[0].cantidad, V.MAX_CANTIDAD);
  assert.equal(V.totalPeces(l), 3);
});

test("filas: una por pez que se queda, y las devueltas como recuento", () => {
  const l = leer("dos sargos de 30 y 25 cabrillas devueltas").lineas;
  const { guardadas, devueltas } = V.filasParaGuardar(l, { salidaId: "s1", userId: "u1", hora: "09:15", marea: { altura: 1.2, tendencia: "subiendo" } });
  assert.equal(guardadas.length, 2);
  assert.deepEqual(guardadas[0], {
    salida_id: "s1", user_id: "u1", especie: "Sargo", hora: "09:15", talla_cm: 30, peso_g: null,
    talla_medida: false, peso_medido: null, marea_altura: 1.2, marea_tendencia: "subiendo",
  });
  assert.deepEqual(devueltas, [{ especie: "Cabrilla", cantidad: 25 }]);
  assert.deepEqual(V.filasParaGuardar([], { salidaId: "s1", userId: "u1" }), { guardadas: [], devueltas: [] });
});

test("idioma del reconocimiento y navegador sin reconocimiento", () => {
  assert.equal(V.idiomaReconocimiento("es"), "es-ES");
  assert.equal(V.idiomaReconocimiento("pt"), "pt-PT");
  assert.equal(V.idiomaReconocimiento("en", "en-NZ"), "en-NZ");
  assert.equal(V.idiomaReconocimiento("xx"), "es-ES");
  assert.equal(V.hayReconocimiento({}), false);
  assert.equal(V.hayReconocimiento({ webkitSpeechRecognition: function () {} }), true);
  assert.equal(V.hayReconocimiento({ SpeechRecognition: function () {} }), true);
});

test("sin IA ni red: el módulo no llama a nadie", () => {
  const src = readFileSync(new URL("../assets/js/voz-capturas.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|anthropic|claude|openai|whisper/i);
});

test("reconocimiento: alternativas del navegador y la que más entiende", () => {
  const alt = (...ts) => Object.assign(ts.map((transcript) => ({ transcript })), { isFinal: true });
  const textos = V.textosDeResultados([alt("dos argos y una lubina", "dos sargos y una lubina")]);
  assert.deepEqual(textos, ["dos argos y una lubina", "dos sargos y una lubina"]);
  const m = V.mejorAlternativa(textos, { catalogo: CAT });
  assert.equal(m.texto, "dos sargos y una lubina");
  assert.equal(V.totalPeces(m.lineas), 3);
  assert.deepEqual(V.mejorAlternativa([], { catalogo: CAT }).lineas, []);
});

test("escuchar: fija el idioma, junta el resultado final y se puede parar", () => {
  let inst = null;
  class Falso { constructor() { inst = this; } start() { this.empezado = true; } stop() { this.onend(); } }
  let fin = null;
  const parciales = [];
  const parar = V.escuchar(Falso, { lang: "pt-PT", alParcial: (t) => parciales.push(t), alFin: (t, e) => { fin = [t, e]; } });
  assert.equal(inst.lang, "pt-PT");
  assert.equal(inst.empezado, true);
  inst.onresult({ results: [Object.assign([{ transcript: "dois" }], { isFinal: false })] });
  inst.onresult({ results: [Object.assign([{ transcript: "dois robalos" }], { isFinal: true })] });
  parar();
  assert.deepEqual(parciales, ["dois"]);
  assert.deepEqual(fin, [["dois robalos"], null]);
  // Sin voz: error.
  V.escuchar(Falso, { alFin: (t, e) => { fin = [t, e]; } });
  inst.onerror({ error: "no-speech" });
  inst.onend();
  assert.deepEqual(fin, [null, "no-speech"]);
});
