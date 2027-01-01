// Picadas de cada salida (2026-11-08): número, no "pocas o muchas".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { picadasPorHora } from "../scripts/aprendizaje/casos.mjs";
import { picadasMostradas, picadasAGuardar, cuentaCapturas, pendientesConcluir, MARCA_PICADAS_TOTAL } from "../assets/js/concluir.js";

test("picadas: actividad por hora = picadas sin sacar + capturas (filas antiguas)", () => {
  assert.equal(picadasPorHora({ picadas: 1, hora_inicio: "09:00", hora_fin: "12:00" }, 1), 0.67);
});

test("picadas: por hora a partir del inicio y el fin de la salida", () => {
  assert.equal(picadasPorHora({ picadas: 2, hora_inicio: "09:00:00", hora_fin: "12:00:00" }), 0.67);
  assert.equal(picadasPorHora({ picadas: 3, hora_inicio: "23:00", hora_fin: "01:00" }), 1.5);
  assert.equal(picadasPorHora({ picadas: null, hora_inicio: "09:00", hora_fin: "12:00" }), null);
  assert.equal(picadasPorHora({ picadas: 2, hora_inicio: "09:00", hora_fin: null }), null);
  assert.equal(picadasPorHora({ picadas: 2, hora_inicio: "09:00", hora_fin: "09:05" }), null);
});

test("picadas: el diario tiene el campo numérico y el botón +1, y la migración la columna", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /id="salidaPicadas" inputmode="numeric" min="0" max="999" step="1"/);
  assert.match(html, /class="secundario cambiar-picadas"/);
  const sql = readFileSync(new URL("../supabase/migrations/20261108230000_salidas_picadas.sql", import.meta.url), "utf8");
  assert.match(sql, /add column if not exists picadas smallint/);
});

// Picadas en total (2026-12-13): la salida de Mikel con 2 brecas y «0 picadas».

test("picadas en total: cada captura es una picada; nunca se pisa un número mayor", () => {
  // Fila antigua (picadas = sin sacar): el total es picadas + capturas.
  assert.equal(picadasMostradas({ picadas: 0 }, 2), 2);
  assert.equal(picadasMostradas({ picadas: 3 }, 2), 5);
  // Fila nueva (en total): al menos las capturas.
  const total = (p) => ({ picadas: p, indice_factores: { [MARCA_PICADAS_TOTAL]: true } });
  assert.equal(picadasMostradas(total(0), 2), 2);
  assert.equal(picadasMostradas(total(7), 2), 7);
  assert.equal(picadasMostradas({ picadas: null }, 0), null);
  assert.equal(picadasMostradas({ picadas: null }, 3), 3);
  // Lo que se escribe: la salida de Mikel (0 picadas, 2 capturas) -> 2, marcada.
  const mikel = picadasAGuardar({ picadas: 0, indice_factores: { indice: 1, real: { v: 2 } } }, 2);
  assert.equal(mikel.picadas, 2);
  assert.equal(mikel.indice_factores[MARCA_PICADAS_TOTAL], true);
  assert.deepEqual(mikel.indice_factores.real, { v: 2 }, "no se pierde lo demás de indice_factores");
  // Un número mayor escrito por el pescador se respeta; uno menor sube.
  assert.equal(picadasAGuardar({ picadas: 9, indice_factores: null }, 2, 9).picadas, 9);
  assert.equal(picadasAGuardar({ picadas: 0, indice_factores: null }, 2, 1).picadas, 2);
  // Ya está bien: no se escribe nada.
  assert.equal(picadasAGuardar(total(7), 2), null);
  assert.equal(picadasAGuardar({ picadas: null }, 0), null);
});

test("picadas: las devueltas al mar cuentan por su cantidad y no bloquean el concluir", () => {
  const cs = [{ especie: "Breca", hora: "10:26" }, { especie: "Breca", hora: "11:25" }, { especie: "Cabrilla", devuelta: true, cantidad: 25, hora: null }];
  assert.equal(cuentaCapturas(cs), 27);
  assert.equal(picadasMostradas({ picadas: 0 }, cuentaCapturas(cs)), 27);
  assert.deepEqual(pendientesConcluir({ hora_fin: "15:38", picadas: null }, cs), [], "con capturas, las picadas ya no faltan");
});

test("picadas: actividad por hora con el total nuevo no suma dos veces las capturas", () => {
  const s = { picadas: 4, hora_inicio: "10:00", hora_fin: "12:00", indice_factores: { [MARCA_PICADAS_TOTAL]: true } };
  assert.equal(picadasPorHora(s, 2), 2);
  assert.equal(picadasPorHora({ ...s, indice_factores: {} }, 2), 3, "fila antigua: 4 sin sacar + 2");
});

test("picadas: el diario ajusta al guardar una captura y al concluir", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /await ajustarPicadas\(salidaId\);/);
  assert.match(html, /await ajustarPicadas\(captura\.salida_id\);/);
  assert.match(html, /const ajustePicadas = picadasAGuardar\(salida, cuentaCapturas\(capturas\)\);/);
  assert.match(html, /picadasHTML\(salida, idx, entrada\.picadas \|\| \[\], cuentaCapturas\(\[\.\.\.capturas, \.\.\.devueltas\]\)\)/);
});
