// Peces devueltos al mar (2026-12-13): recuento por salida, opcional, sin
// talla ni foto (assets/js/devueltas.js, migración
// 20261213120000_capturas_devueltas.sql). Mikel: «unas 25 cabrillas, en
// todas partes».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leerCantidad, filaDevuelta, separarCapturas, totalesPorEspecie, textoResumen, ESPECIES_SUGERIDAS, MAX_CANTIDAD } from "../assets/js/devueltas.js";
import { cuentaCapturas, picadasMostradas, picadasAGuardar, pendientesConcluir } from "../assets/js/concluir.js";
import * as M from "../scripts/aprendizaje/matriz.mjs";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const DATOS = JSON.parse(leer("assets/datos/especies.json"));

test("cantidad: aproximada vale («unas 25»), con tope", () => {
  assert.equal(leerCantidad("25"), 25);
  assert.equal(leerCantidad("unas 25"), 25);
  assert.equal(leerCantidad("~25 cabrillas"), 25);
  assert.equal(leerCantidad(""), null);
  assert.equal(leerCantidad("0"), null);
  assert.equal(leerCantidad("5000"), MAX_CANTIDAD);
});

test("fila: un recuento por salida, sin hora ni punto = en toda la salida", () => {
  const f = filaDevuelta({ salidaId: "s1", especie: " Cabrilla ", cantidad: "unas 25" });
  assert.deepEqual(f, { salida_id: "s1", especie: "Cabrilla", devuelta: true, cantidad: 25, hora: null, lat: null, lon: null });
  const conPunto = filaDevuelta({ salidaId: "s1", especie: "Cabrilla", cantidad: 3, hora: "11:40", punto: { lat: 43.4401234, lon: -2.9 } });
  assert.equal(conPunto.hora, "11:40");
  assert.equal(conPunto.lat, 43.44012);
  assert.equal(filaDevuelta({ salidaId: "s1", especie: "", cantidad: 3 }), null);
  assert.equal(filaDevuelta({ salidaId: "s1", especie: "Cabrilla", cantidad: "" }), null);
  assert.equal(filaDevuelta({ salidaId: "s1", especie: "Cabrilla", cantidad: 2, hora: "25:99" }).hora, null);
  assert.equal(ESPECIES_SUGERIDAS[0], "Cabrilla");
  for (const n of ESPECIES_SUGERIDAS) assert.ok(DATOS.especies.some((e) => e.nombres?.es === n), `${n} en especies.json`);
});

test("la salida de Mikel: 2 brecas y 25 cabrillas devueltas", () => {
  const filas = [
    { id: "a", especie: "Breca", hora: "10:26", devuelta: false, cantidad: 1 },
    { id: "b", especie: "Breca", hora: "11:25", devuelta: false, cantidad: 1 },
    { id: "c", especie: "Cabrilla", hora: null, devuelta: true, cantidad: 25 },
  ];
  const { guardadas, devueltas } = separarCapturas(filas);
  assert.equal(guardadas.length, 2);
  assert.equal(devueltas.length, 1);
  assert.deepEqual(totalesPorEspecie(guardadas), [{ especie: "Breca", n: 2 }]);
  assert.equal(textoResumen(guardadas, devueltas), "2 × Breca · 25 × Cabrilla devueltas");
  // Picadas ≥ guardadas + devueltas; el concluir no pide hora a las devueltas.
  assert.equal(cuentaCapturas(filas), 27);
  assert.equal(picadasMostradas({ picadas: 0, indice_factores: { picadas_total: true } }, cuentaCapturas(filas)), 27);
  assert.equal(picadasAGuardar({ picadas: 0, indice_factores: {} }, cuentaCapturas(filas)).picadas, 27);
  assert.deepEqual(pendientesConcluir({ hora_fin: "15:38", picadas: 0 }, filas), []);
  // Filas de antes de la migración (sin las columnas): todo como siempre.
  assert.deepEqual(separarCapturas([{ especie: "Breca" }]).devueltas, []);
  assert.equal(cuentaCapturas([{ especie: "Breca" }, { especie: "Sargo" }]), 2);
});

test("aprendizaje: la devuelta sin hora ni punto se reparte por la salida, con su cantidad y sin talla", () => {
  const salida = { id: "s1", user_id: "u1", fecha: "2026-12-13", hora_inicio: "10:05:00", hora_fin: "15:38:00", tipo_salida: "embarcacion", lat: 43.433, lon: -2.898, concluida: true, creado_en: "2026-12-13T09:47:00Z" };
  const { momentos } = M.momentosDeDiario({
    salidas: [salida], datos: DATOS, hoy: "2026-12-14",
    capturas: [
      { id: "c1", salida_id: "s1", especie: "Breca", hora: "10:26:00", talla_cm: 22, devuelta: false, cantidad: 1 },
      { id: "c2", salida_id: "s1", especie: "Cabrilla", hora: null, talla_cm: null, devuelta: true, cantidad: 25 },
    ],
  });
  const dev = momentos.find((m) => m.captura_id === "c2");
  assert.equal(dev.cantidad, 25);
  assert.equal(dev.devuelta, true);
  assert.equal(dev.repartida, true);
  assert.equal(dev.hora_estimada, true);
  assert.equal(dev.lat, 43.433, "el lugar de la salida, no un punto inventado");
  assert.equal(dev.que.talla_cm, null);
  const breca = momentos.find((m) => m.captura_id === "c1");
  assert.equal(breca.cantidad, 1);
  assert.equal(breca.devuelta, undefined);
  assert.equal(breca.especie, "breca");
});

test("migración: columnas con valores por defecto, tope 1-999, sin tocar RLS y la estadística suma la cantidad", () => {
  const sql = leer("supabase/migrations/20261213120000_capturas_devueltas.sql");
  assert.match(sql, /add column if not exists devuelta boolean not null default false/);
  assert.match(sql, /add column if not exists cantidad integer not null default 1/);
  assert.match(sql, /check \(cantidad between 1 and 999\)/);
  assert.doesNotMatch(sql, /create policy|drop policy|disable row level security|\bbegin;|\bcommit;/i);
  assert.match(sql, /total = estadisticas_capturas_anonimas\.total \+ v_n/);
  assert.match(sql, /security definer\s+set search_path = public/);
});

test("diario: botón opcional solo con las columnas, nada obliga, textos en los tres idiomas", () => {
  const html = leer("diario.html");
  assert.match(html, /function devueltasHTML\(devueltas, idx\) \{\n  if \(!columnasDevueltas\) return "";/);
  assert.match(html, /supabase\.from\("capturas"\)\.select\("devuelta, cantidad"\)\.limit\(1\)/);
  assert.match(html, /Devueltas\.separarCapturas\(capturasPorSalida\[s\.id\] \|\| \[\]\)/);
  assert.match(html, /await ajustarPicadas\(salida\.id\);/);
  assert.doesNotMatch(html, /\son[a-z]+=/i, "sin on*= (CSP)");
  for (const i of ["es", "en", "pt"]) {
    const d = leer(`assets/i18n/${i}.js`);
    for (const k of ["titulo", "anadir", "especie", "cantidad", "hora", "gps", "ayuda", "guardar", "falta", "error", "cambiar", "pide_cantidad", "confirmar_borrar", "palabra", "recordatorio"]) {
      assert.ok(d.includes(`"diario.devueltas.${k}"`), `${i}: ${k}`);
    }
  }
});
