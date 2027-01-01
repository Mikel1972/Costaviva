// test/golden-records.test.js — conjunto dorado de la verificación de récords
// de Escamas (2026-12-24). Respuestas de la IA SIMULADAS (sin red): cada caso
// es una respuesta de la API de mensajes tal cual + lo que declara el
// pescador, y el veredicto esperado. Si cambias veredictoRecord() o
// interpretarRecord() y un caso cambia, el cambio tiene que ser a propósito.
// Añade un caso por cada error real.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { veredictoRecord, paramsEspecie, pesoFormulaKg, mismaEspecie, mejoresRecords, TOLERANCIA } from "../assets/js/escamas-logica.js";
import { interpretarRecord, validarPeticionRecord, cuerpoPeticionRecord, PROMPT_RECORD } from "../functions/_lib/escamas-record.js";
import { MODELO, AJUSTES_MODELO } from "../functions/identificar-captura.js";

const ESPECIES = JSON.parse(readFileSync("assets/datos/especies.json", "utf8")).especies;
const esp = (id) => ESPECIES.find((e) => e.id === id);
// Parámetros INVENTADOS solo para el test (W = 0,01·L³: 60 cm → 2,16 kg). Los
// de verdad van en assets/datos/peso-longitud.json con su cita.
const TABLA = { especies: { lubina: { a: 0.01, b: 3, fuente: "ficticia, solo para el test" }, "nz-snapper": { a: 0.02, b: 2.9, fuente: "ficticia, solo para el test" } } };
const VERIFICADA = { verificada: true };

// Respuesta de la API como llega (con un bloque de pensamiento delante).
const api = (json, extra = {}) => ({
  stop_reason: "end_turn",
  content: [{ type: "thinking", thinking: "…" }, { type: "text", text: typeof json === "string" ? json : JSON.stringify(json) }],
  ...extra,
});
const IA_OK = { especie: "Lubina", cientifico: "Dicentrarchus labrax", referencia_visible: true, largo_estimado_cm: 60.5, lectura_bascula_kg: 2.15, cara_visible: false, motivo: "cinta legible, cola en 60,5 cm; báscula 2,15 kg" };

const CASOS = [
  { nombre: "todo cuadra: especie, cinta (±2 cm), báscula (±0,05 kg) y fórmula (±25 %)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api(IA_OK),
    espera: { ok: true, motivos: [], por: "peso", peso_kg: 2.16, peso_calculado: false } },
  { nombre: "la báscula marca otra cosa",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.4 }, respuesta: api({ ...IA_OK, lectura_bascula_kg: 2.15 }),
    espera: { ok: false, motivos: ["bascula"] } },
  { nombre: "báscula justo en la tolerancia (0,05 kg)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.2 }, respuesta: api({ ...IA_OK, lectura_bascula_kg: 2.15 }),
    espera: { ok: true, motivos: [] } },
  { nombre: "el largo declarado no es el de la cinta (+4 cm)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api({ ...IA_OK, largo_estimado_cm: 64 }),
    espera: { ok: false, motivos: ["largo"] } },
  { nombre: "sin cinta métrica visible",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api({ ...IA_OK, referencia_visible: false, largo_estimado_cm: null }),
    espera: { ok: false, motivos: ["sin_referencia"] } },
  { nombre: "la especie de la foto es otra (dorada por lubina)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api({ ...IA_OK, especie: "Dorada", cientifico: "Sparus aurata" }),
    espera: { ok: false, motivos: ["especie"] } },
  { nombre: "báscula y largo bien, pero el peso no cuadra con el largo (lastre)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 4 }, respuesta: api({ ...IA_OK, lectura_bascula_kg: 4 }),
    espera: { ok: false, motivos: ["formula"] } },
  { nombre: "se ve una cara en la foto de la medida",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api({ ...IA_OK, cara_visible: true }),
    espera: { ok: false, motivos: ["cara"] } },
  { nombre: "foto sin «Verificada ✓» (vieja o lejos del mar)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api(IA_OK), verificacion: { verificada: false },
    espera: { ok: false, motivos: ["sin_verificar"] } },
  { nombre: "captura y suelta: sin báscula, peso calculado por la fórmula",
    especie: "lubina", declarado: { largo_cm: 50, devuelta: true }, respuesta: api({ ...IA_OK, largo_estimado_cm: 49.5, lectura_bascula_kg: null }),
    espera: { ok: true, motivos: [], por: "peso", peso_kg: 1.25, peso_calculado: true } },
  { nombre: "especie sin parámetros fiables: solo por largo, sin báscula",
    especie: "sargo", declarado: { largo_cm: 41 }, respuesta: api({ ...IA_OK, especie: "Sargo", cientifico: "Diplodus sargus", largo_estimado_cm: 40, lectura_bascula_kg: null }),
    espera: { ok: true, motivos: [], por: "largo", peso_kg: null } },
  { nombre: "NZ: el sinónimo científico cuenta (Pagrus auratus = Chrysophrys auratus)",
    especie: "nz-snapper", declarado: { largo_cm: 50, peso_kg: 1.6 }, respuesta: api({ especie: "Snapper", cientifico: "Pagrus auratus", referencia_visible: true, largo_estimado_cm: 50, lectura_bascula_kg: 1.6, cara_visible: false, motivo: "" }),
    espera: { ok: true, motivos: [] } },
  { nombre: "el nombre común sin científico también vale",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api({ ...IA_OK, especie: "lubina", cientifico: "" }),
    espera: { ok: true, motivos: [] } },
  { nombre: "la IA escribe números como texto con coma",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.16 }, respuesta: api({ ...IA_OK, largo_estimado_cm: "60,5", lectura_bascula_kg: "2,15" }),
    espera: { ok: true, motivos: [] } },
  { nombre: "falta el peso declarado en una especie con fórmula",
    especie: "lubina", declarado: { largo_cm: 60 }, respuesta: api(IA_OK),
    espera: { ok: false, motivos: ["peso_declarado"] } },
  { nombre: "varias cosas mal a la vez",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 3 }, respuesta: api({ ...IA_OK, especie: "Corvina", cientifico: "Argyrosomus regius", largo_estimado_cm: 70, lectura_bascula_kg: 2 }), verificacion: { verificada: false },
    espera: { ok: false, motivos: ["especie", "largo", "sin_verificar", "bascula", "formula"] } },
];

for (const c of CASOS) {
  test(`dorado: ${c.nombre}`, () => {
    const r = interpretarRecord(c.respuesta);
    assert.ok(r.resultado, `respuesta leída (${r.codigo})`);
    const v = veredictoRecord({ declarado: c.declarado, ia: r.resultado, especie: esp(c.especie), params: paramsEspecie(TABLA, c.especie), verificacion: c.verificacion || VERIFICADA });
    for (const [k, valor] of Object.entries(c.espera)) assert.deepEqual(v[k], valor, `${k}`);
  });
}

test("respuestas raras de la IA: cortada, rechazada o sin JSON", () => {
  assert.deepEqual(interpretarRecord({ stop_reason: "max_tokens", content: [] }), { codigo: "respuesta_cortada" });
  assert.deepEqual(interpretarRecord({ stop_reason: "refusal", content: [] }), { codigo: "rechazada" });
  assert.deepEqual(interpretarRecord(api("no sé")), { codigo: "respuesta_invalida" });
  assert.deepEqual(interpretarRecord(api("{roto")), { codigo: "respuesta_invalida" });
  assert.equal(veredictoRecord({ declarado: { largo_cm: 60 }, ia: null, especie: esp("lubina"), params: null, verificacion: VERIFICADA }).motivos.includes("sin_ia"), true);
});

test("tolerancias fijas de Mikel", () => {
  assert.deepEqual({ ...TOLERANCIA }, { largo_cm: 2, bascula_kg: 0.05, formula: 0.25 });
  assert.equal(pesoFormulaKg({ a: 0.01, b: 3 }, 60), 2.16);
  assert.equal(pesoFormulaKg(null, 60), null);
  assert.equal(mismaEspecie(esp("lubina"), { especie: "Robalo-legítimo" }), true);
});

const PESO_LONGITUD = JSON.parse(readFileSync("assets/datos/peso-longitud.json", "utf8"));
const PROHIBIDAS = /fishbase|sealifebase|\bfao\b|fishbrain|fishangler|navionics|windy|wikipedia|chatgpt|openai|gemini|\bIA\b/i;

test("peso-longitud.json: cada especie con a, b, tipo de longitud, cita y página; nunca FishBase, FAO, competidores ni IA", () => {
  const t = PESO_LONGITUD;
  assert.ok(Object.keys(t.especies).length > 0);
  for (const [id, p] of Object.entries(t.especies)) {
    assert.ok(esp(id), `${id} no está en especies.json`);
    assert.ok(Number(p.a) > 0 && Number(p.b) >= 2.5 && Number(p.b) <= 3.5, `${id}: a > 0 y b entre 2,5 y 3,5`);
    assert.ok(["LT", "LF"].includes(p.longitud), `${id}: longitud LT o LF`);
    assert.match(p.unidades || "", new RegExp(`^g, cm ${p.longitud}`), `${id}: unidades g y cm del mismo tipo`);
    assert.ok(String(p.fuente || "").length > 60 && /\(\d{4}\)/.test(p.fuente), `${id}: cita completa con año`);
    assert.match(p.url || "", /^https:\/\//, `${id}: enlace al original`);
    assert.ok(String(p.pagina || "").length > 5 && String(p.zona || "").length > 5 && p.especie_fuente, `${id}: página/tabla, zona y especie del estudio`);
    assert.doesNotMatch(`${p.fuente} ${p.url} ${p.pagina}`, PROHIBIDAS, `${id}: fuente prohibida`);
    assert.ok(p.n === null || Number.isInteger(p.n), `${id}: n entero o null`);
    assert.ok(p.comprobado_por && /^\d{4}-\d{2}-\d{2}$/.test(p.fecha || ""), `${id}: quién y cuándo lo comprobó`);
    // Coherencia: el factor de condición K = 100·W/L³ a la talla media del
    // estudio (o 40 cm) cae en lo que dan los peces (congrio y pintarroja ~0,3;
    // los más altos ~2).
    const L = p.rango_cm ? (p.rango_cm[0] + p.rango_cm[1]) / 2 : 40;
    const K = (100 * p.a * L ** p.b) / L ** 3;
    assert.ok(K > 0.15 && K < 2.5, `${id}: K=${K.toFixed(2)} a ${L} cm`);
  }
});

test("peso-longitud.json real: tallas típicas dan pesos razonables y LF no se usa (la app mide LT)", () => {
  const kg = (id, cm) => pesoFormulaKg(paramsEspecie(PESO_LONGITUD, id), cm);
  const entre = (id, cm, min, max) => { const w = kg(id, cm); assert.ok(w >= min && w <= max, `${id} ${cm} cm → ${w} kg`); };
  entre("lubina", 60, 1.8, 2.8);
  entre("dorada", 45, 1.1, 1.7);
  entre("sargo", 40, 0.9, 1.4);
  entre("corvina", 100, 8, 13);
  entre("merluza", 60, 1.2, 1.9);
  entre("nz-blue-cod", 40, 0.75, 1.2);
  for (const [id, p] of Object.entries(PESO_LONGITUD.especies)) {
    if (p.longitud === "LF") assert.equal(paramsEspecie(PESO_LONGITUD, id), null, `${id}: medido a la horquilla, no se usa con LT`);
  }
  assert.equal(paramsEspecie({ especies: { x: { a: 0.01, b: 3, fuente: "ficticia" } } }, "x").a, 0.01, "sin campo longitud = LT (compatibilidad)");
});

// Casos con la tabla REAL (Dorel 1986 para la lubina; Soldo 2020 para el
// sargo). Si cambias un parámetro y uno de estos cambia, revisa la cita.
const CASOS_REALES = [
  { nombre: "real: lubina de 60 cm y 2,2 kg cuadra (fórmula 2,20 kg)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 2.2 }, respuesta: api({ ...IA_OK, largo_estimado_cm: 60, lectura_bascula_kg: 2.2 }),
    espera: { ok: true, motivos: [], por: "peso", peso_kg: 2.2 } },
  { nombre: "real: lubina de 60 cm y 3,2 kg no cuadra (+45 %)",
    especie: "lubina", declarado: { largo_cm: 60, peso_kg: 3.2 }, respuesta: api({ ...IA_OK, largo_estimado_cm: 60, lectura_bascula_kg: 3.2 }),
    espera: { ok: false, motivos: ["formula"] } },
  { nombre: "real: sargo de 40 cm devuelto, peso calculado 1,11 kg",
    especie: "sargo", declarado: { largo_cm: 40, devuelta: true }, respuesta: api({ ...IA_OK, especie: "Sargo", cientifico: "Diplodus sargus", largo_estimado_cm: 40, lectura_bascula_kg: null }),
    espera: { ok: true, motivos: [], por: "peso", peso_kg: 1.112, peso_calculado: true } },
  { nombre: "real: snapper de NZ (parámetros a la horquilla) compite por largo",
    especie: "nz-snapper", declarado: { largo_cm: 50 }, respuesta: api({ especie: "Snapper", cientifico: "Chrysophrys auratus", referencia_visible: true, largo_estimado_cm: 50, lectura_bascula_kg: null, cara_visible: false, motivo: "" }),
    espera: { ok: true, motivos: [], por: "largo", peso_kg: null } },
];
for (const c of CASOS_REALES) {
  test(`dorado: ${c.nombre}`, () => {
    const r = interpretarRecord(c.respuesta);
    assert.ok(r.resultado, `respuesta leída (${r.codigo})`);
    const v = veredictoRecord({ declarado: c.declarado, ia: r.resultado, especie: esp(c.especie), params: paramsEspecie(PESO_LONGITUD, c.especie), verificacion: VERIFICADA });
    for (const [k, valor] of Object.entries(c.espera)) assert.deepEqual(v[k], valor, `${k}`);
  });
}

test("petición: mismo modelo y esfuerzo que la identificación, dos fotos y sin lo declarado", () => {
  const c = cuerpoPeticionRecord({ imagenes: [{ data: "AAA", mime: "image/jpeg" }, { data: "BBB" }], modelo: MODELO, ajustes: AJUSTES_MODELO[MODELO] });
  assert.equal(c.model, "claude-haiku-5-5");
  assert.deepEqual(c.output_config, { effort: "low" });
  assert.equal(c.messages[0].content.filter((b) => b.type === "image").length, 2);
  assert.match(PROMPT_RECORD, /referencia_visible[\s\S]*lectura_bascula_kg[\s\S]*cara_visible/);
  assert.doesNotMatch(JSON.stringify(c), /largo_cm"|peso_kg"/, "la IA no ve lo que declara el pescador");
});

test("petición del cliente: validada (UUID, medidas y foto de la báscula en su carpeta)", () => {
  const uid = "00000000-0000-4000-8000-000000000001";
  const pub = "a0000000-0000-4000-8000-000000000001";
  assert.equal(validarPeticionRecord({ publicacion_id: "x", largo_cm: 50 }, uid).ok, false);
  assert.equal(validarPeticionRecord({ publicacion_id: pub, largo_cm: 0 }, uid).error, "largo");
  assert.equal(validarPeticionRecord({ publicacion_id: pub, largo_cm: 50, peso_kg: -1 }, uid).error, "peso");
  assert.equal(validarPeticionRecord({ publicacion_id: pub, largo_cm: 50, foto_bascula: "otro/bascula.jpg" }, uid).error, "foto_bascula");
  assert.deepEqual(validarPeticionRecord({ publicacion_id: pub, largo_cm: 50.26, peso_kg: 1.5, foto_bascula: `${uid}/bascula-1.jpg` }, uid).datos,
    { publicacion_id: pub, largo_cm: 50.3, peso_kg: 1.5, foto_bascula: `${uid}/bascula-1.jpg` });
});

test("récords del periodo: el más grande por especie y país (kg, o cm sin fórmula)", () => {
  const r = (id, pais, especie, por, v, dia) => ({ publicacion_id: id, user_id: `u${id}`, especie_id: especie, pais, por, largo_cm: por === "largo" ? v : 50, peso_kg: por === "peso" ? v : null, ok: true, creado_en: `2026-12-${dia}T10:00:00Z` });
  const m = mejoresRecords([
    r(1, "es", "lubina", "peso", 2.1, 10), r(2, "es", "lubina", "peso", 3.4, 12), r(3, "pt", "lubina", "peso", 5, 11),
    r(4, "es", "sargo", "largo", 41, 3), r(5, "es", "sargo", "largo", 41, 2), { ...r(6, "es", "sargo", "largo", 60, 4), ok: false },
    { ...r(7, "es", "lubina", "peso", 9, 10), creado_en: "2026-11-30T10:00:00Z" }, // de otro mes
  ], "2026-12");
  assert.equal(m.get("es:lubina").publicacion_id, 2);
  assert.equal(m.get("pt:lubina").publicacion_id, 3);
  assert.equal(m.get("es:sargo").publicacion_id, 5, "a igualdad, el primero");
});
