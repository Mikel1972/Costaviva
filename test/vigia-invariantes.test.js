import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluarInvariantes, textoInvariantes, INVARIANTES } from "../scripts/vigia/invariantes-logica.mjs";

const ceros = () => Object.fromEntries(Object.keys(INVARIANTES).map((k) => [k, 0]));

test("todo a 0 es verde; los info_ no cuentan", () => {
  const r = evaluarInvariantes({ ...ceros(), info_dias_desde_ultimo_evento_stripe: 40 });
  assert.equal(r.ok, true);
  assert.match(textoInvariantes(r), /todas a 0/);
  assert.match(textoInvariantes(r), /dias_desde_ultimo_evento_stripe: 40/);
});

test("un envío tras una baja es rojo", () => {
  const r = evaluarInvariantes({ ...ceros(), envio_tras_baja_novedades: 2 });
  assert.equal(r.ok, false);
  assert.match(textoInvariantes(r), /novedades.*2 cuenta/);
});

test("una invariante que no llega (consulta rota) es rojo, no verde", () => {
  const d = ceros();
  delete d.suscripcion_activa_caducada;
  const r = evaluarInvariantes(d);
  assert.equal(r.ok, false);
  assert.match(textoInvariantes(r), /no medido/);
  assert.equal(evaluarInvariantes({}).ok, false);
});
