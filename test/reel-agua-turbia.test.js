// test/reel-agua-turbia.test.js — el reel «Con agua turbia, ¿qué especies
// entran?» (scripts/marketing/reel-especie-es/agua_turbia.py) solo dice lo que
// hace el índice: cada flecha es el signo de reglas.turbidez.preferencia de su
// ficha en especies.json. Si cambia una ficha, falla aquí.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const leer = (p) => readFileSync(new URL(p, raiz), "utf8");
const datos = JSON.parse(leer("assets/datos/especies.json"));
const py = leer("scripts/marketing/reel-especie-es/agua_turbia.py");

test("las flechas de cada especie y estado son el signo de su preferencia de turbidez", () => {
  const con = datos.especies.filter((e) => (e.pais || "es") === "es" && e.reglas?.turbidez);
  assert.deepEqual(con.map((e) => e.id).sort(), ["caballa", "calamar", "jurel", "lubina", "sargo", "sepia"]);
  for (const estado of ["turbia", "no turbia", "muy turbia"]) {
    const linea = new RegExp(`"${estado}": \\{([^}]*)\\}`).exec(py)[1];
    for (const e of con) {
      const v = e.reglas.turbidez.preferencia[estado];
      const esperado = v > 0 ? 1 : v < 0 ? -1 : 0;
      assert.match(linea, new RegExp(`"${e.id}": ${esperado}\\b`), `${e.id} con agua ${estado}`);
    }
  }
  // El resto de especies no puntúa la turbidez; desde costa (en embarcación, peso 0).
  assert.equal(datos.reglas_por_defecto.turbidez.peso_lo, 0);
  assert.equal(datos.reglas_por_modalidad.embarcacion.turbidez.peso_lo, 0);
  assert.equal(datos.reglas_por_modalidad.costa.turbidez, undefined);
  assert.match(datos.reglas_por_defecto.turbidez.criterio, /webcams/);
});

test("frases del reel de acuerdo con las flechas y reglas comunes", () => {
  assert.match(py, /"Suben lubina y sargo; bajan sepia y calamar"/);
  assert.match(py, /"Bajan todas"/);
  assert.match(py, /cazan a vista/);
  for (const id of ["jurel", "caballa", "sepia", "calamar"]) assert.match(datos.especies.find((e) => e.id === id).reglas.turbidez.criterio, /a vista/);
  assert.match(py, /Enlace en la bio/);
  assert.match(py, /Mándaselo a quien pesca contigo/);
  assert.match(py, /CC BY-SA 4\.0/);
  assert.doesNotMatch(py, /VERDE|\(88, 204, 120\)/, "sin el verde (Mikel, 24/12)");
  assert.match(py, /musica\.guardar\([^\n]*reel=/);
  assert.match(py, /grande=1\.6/);
  assert.doesNotMatch(py, /open-meteo|agua tomada|mar vasco/i);
  const lic = JSON.parse(leer("scripts/marketing/clips/especies/commons-marea-dingle-orilla.licencia.json"));
  assert.equal(lic.licencia, "CC BY-SA 4.0");
  assert.equal(lic.persona_identificable, false);
});
