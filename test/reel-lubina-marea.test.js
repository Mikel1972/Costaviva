// test/reel-lubina-marea.test.js — el reel «¿Pleamar o bajamar para la lubina?»
// (scripts/marketing/reel-especie-es/lubina_marea.py) solo dice lo que dice el
// índice: los puntos de cada fase salen de la ficha `lubina` de especies.json y
// de la fórmula de ventana-actividad.js. Si cambia la ficha, falla aquí.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const leer = (p) => readFileSync(new URL(p, raiz), "utf8");
const datos = JSON.parse(leer("assets/datos/especies.json"));
const py = leer("scripts/marketing/reel-especie-es/lubina_marea.py");
const lubina = datos.especies.find((e) => e.id === "lubina");
const sigma = (x) => 1 / (1 + Math.exp(-x));
const puntos = (pref) => Math.round(100 * sigma((datos.indice.b0_logodds || 0) + lubina.reglas.marea.peso_lo * pref) - 50);
const conSigno = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

test("los puntos de cada fase son los del índice de la lubina desde costa", () => {
  const m = lubina.reglas.marea;
  assert.equal(conSigno(puntos(m.preferencia.subiendo)), "+12");
  assert.equal(conSigno(puntos(m.preferencia.bajando)), "+6");
  assert.equal(conSigno(puntos(m.preferencia.repunte)), "−2");
  // La barra sobre 100: 50 + el efecto de la marea.
  const idx = (pref) => 50 + puntos(pref);
  assert.ok(py.includes(`"subiendo": ("SUBIENDO", ${idx(m.preferencia.subiendo)},`));
  assert.ok(py.includes(`"bajando": ("BAJANDO", ${idx(m.preferencia.bajando)},`));
  assert.ok(py.includes(`"pleamar": ("PLEAMAR", ${idx(m.preferencia.repunte)},`));
  assert.ok(py.includes(`"bajamar": ("BAJAMAR", ${idx(m.preferencia.repunte)},`));
  assert.equal(idx(m.preferencia.subiendo), 62);
  assert.match(py, /Solo el efecto de la marea, según nuestro índice/);
  // Desde costa: la modalidad costa no toca la marea (en embarcación pesa menos).
  assert.equal(datos.reglas_por_modalidad.costa.marea, undefined);
});

test("rango de referencia y umbral del Mediterráneo, como en el motor", () => {
  const ref = datos.reglas_por_defecto.marea.rango_referencia_m;
  assert.equal(ref, 2.5);
  assert.match(py, /entera con 2,5 m o más/);
  // Por debajo del 25 % de la referencia (0,625 m) la marea no cuenta.
  assert.equal(Math.round(ref * 0.25 * 10) / 10, 0.6);
  assert.match(py, /\(0,6 m\), la marea no cuenta/);
  assert.match(py, /según nuestro índice/);
  assert.match(leer("assets/js/ventana-actividad.js"), /if \(escala < 0\.25\)/);
});

test("reglas comunes de los reels: cierre, compartir, crédito y sin Open-Meteo", () => {
  assert.match(py, /Enlace en la bio/);
  assert.match(py, /Mándaselo a quien pesca contigo/);
  assert.match(py, /CC BY-SA 4\.0/);
  assert.match(py, /musica\.guardar\([^\n]*reel=/);
  assert.doesNotMatch(py, /open-meteo|agua tomada|mar vasco/i);
  const lic = JSON.parse(leer("scripts/marketing/clips/especies/commons-marea-dingle.licencia.json"));
  assert.equal(lic.licencia, "CC BY-SA 4.0");
  assert.equal(lic.persona_identificable, false);
});
