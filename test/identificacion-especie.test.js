// Conjunto dorado de la identificación por foto (2026-12-13, Mikel: «No ha
// detectado la breca en ninguna de las dos fotos. Debe aprender»).
// Cada caso real de nombre que devolvió la foto → especie del desplegable.
// Añade uno por cada error real; si alguno falla, la app ha empeorado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogoEspecies, buscarEspecie, especieDeIdentificacion, ALIAS_EXTRA } from "../assets/js/especies-captura.js";
import { PROMPT_IDENTIFICACION, RASGOS_ESPECIE, textoConfusiones, interpretarRespuesta, cuerpoPeticion } from "../functions/identificar-captura.js";
import { confusionesEspecie } from "../assets/js/talla-foto.js";

const datos = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const catalogo = catalogoEspecies(datos);

const DORADO = [
  // [lo que dijo la foto, nombre científico (o null), especie de la lista, fecha y caso]
  ["Pandora", null, "Breca", "2026-12-13, breca de Mikel"],
  ["Pagel / Breca", null, "Breca", "2026-12-13, breca de Mikel"],
  ["Pagel", null, "Breca", "nombre mediterráneo"],
  ["Common pandora", null, "Breca", "nombre inglés"],
  ["Bica", null, "Breca", "nombre portugués"],
  ["", "Pagellus erythrinus", "Breca", "solo el científico"],
  ["Pandora común", "Pagellus erythrinus", "Breca", "el científico manda"],
  ["Besugo", "Pagellus bogaraveo", "Besugo", "pariente"],
  ["Aligote", "Pagellus acarne", "Aligote", "pariente"],
  ["Pargo", "Pagrus pagrus", "Pargo (bocinegro en Canarias)", "pariente"],
  ["Sargo", "Diplodus sargus", "Sargo", "de las 7 de siempre"],
  ["Calamar / chipirón", null, "Calamar / chipirón", "2026-12-07, acertó"],
  ["Congrio", null, "Congrio", "2026-11-10"],
];

for (const [dijo, cientifico, esperado, caso] of DORADO) {
  test(`foto «${dijo || cientifico}» → ${esperado} (${caso})`, () => {
    assert.equal(especieDeIdentificacion(catalogo, { especie: dijo, cientifico })?.nombre, esperado);
  });
}

test("los otros nombres de la breca no son de otra especie de la lista", () => {
  const sinExtra = catalogo.filter((e) => !e.ids.includes("breca"));
  for (const a of ALIAS_EXTRA.breca) assert.equal(sinExtra.find((e) => e.alias.has(a)), undefined, a);
});

test("un nombre que no está sigue sin reconocerse", () => {
  assert.equal(buscarEspecie(catalogo, "Pez luna marciano"), null);
  assert.equal(especieDeIdentificacion(catalogo, { especie: "", cientifico: "" }), null);
});

test("el prompt explica la breca y cómo separarla de besugo, aligote, pargo y sargo", () => {
  assert.match(PROMPT_IDENTIFICACION, /Breca \(Pagellus erythrinus\)/);
  assert.match(PROMPT_IDENTIFICACION, /carmín de la branquia/);
  for (const k of ["besugo", "aligote", "pargo", "sargo"]) {
    assert.ok(PROMPT_IDENTIFICACION.includes(RASGOS_ESPECIE[k]), k);
  }
  assert.match(PROMPT_IDENTIFICACION, /nunca "Pandora" ni "Pagel"/);
  assert.match(PROMPT_IDENTIFICACION, /"cientifico"/);
  const texto = cuerpoPeticion({ imagenBase64: "x", tipoMime: "image/jpeg", confusiones: [] }).messages[0].content[1].text;
  assert.equal(texto, PROMPT_IDENTIFICACION);
});

test("la respuesta trae el nombre científico", () => {
  const r = interpretarRespuesta({ stop_reason: "end_turn", content: [{ type: "text", text: '{"especie":"Breca","cientifico":"Pagellus erythrinus","talla_cm":null,"peso_g":null,"confianza":"media"}' }] });
  assert.equal(r.resultado.cientifico, "Pagellus erythrinus");
  const sin = interpretarRespuesta({ stop_reason: "end_turn", content: [{ type: "text", text: '{"especie":"","talla_cm":null}' }] });
  assert.equal(sin.resultado.cientifico, null);
});

test("aprendizaje: sinónimos no son error; las correcciones del dueño cuentan desde 2", () => {
  const canon = (n) => buscarEspecie(catalogo, n)?.nombre || null;
  const salidas = [{ id: "s1", user_id: "mikel" }, { id: "s2", user_id: "otro" }];
  const capturas = [
    { salida_id: "s1", especie: "Breca", especie_estimada: "Pandora" },
    { salida_id: "s1", especie: "Breca", especie_estimada: "Pagel / Breca" },
    { salida_id: "s1", especie: "Breca", especie_estimada: "Pargo" },
    { salida_id: "s1", especie: "Breca", especie_estimada: "Pargo" },
    { salida_id: "s2", especie: "Breca", especie_estimada: "Pargo" },
    { salida_id: "s2", especie: "Aligote", especie_estimada: "Besugo" },
    { salida_id: "s2", especie: "Aligote", especie_estimada: "Besugo" },
  ];
  const c = confusionesEspecie({ salidas, capturas, propios: new Set(["mikel"]) }, undefined, { canon });
  // Solo los 2 del dueño, nunca el de «otro»; lo de «otro» solo no llega.
  assert.deepEqual(c, [{ dijo: "Pargo (bocinegro en Canarias)", era: "Breca", n: 2, personas: 1 }]);
  // Sin dueño, la regla de siempre (5 casos de 3 personas).
  assert.deepEqual(confusionesEspecie({ salidas, capturas }, undefined, { canon }), []);
  assert.match(textoConfusiones(c), /y era "Breca" \(2 veces\)\.$/);
});

test("aprendizaje: los rasgos escritos a mano van detrás de una confusión aprendida", () => {
  assert.match(textoConfusiones([{ dijo: "Anguila", era: "Breca", n: 2 }]), /era "Breca" \(2 veces\)\.$/m); // ya en el prompt fijo
  RASGOS_ESPECIE.prueba = "Prueba: rasgo.";
  try {
    assert.match(textoConfusiones([{ dijo: "X", era: "Prueba", n: 3 }]), /\(3 veces\)\. Prueba: rasgo\./);
  } finally { delete RASGOS_ESPECIE.prueba; }
});
