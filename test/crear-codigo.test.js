// test/crear-codigo.test.js — códigos promocionales de Stripe para grupos (2026-11-29).
import { test } from "node:test";
import assert from "node:assert/strict";
import { validar, paramsCupon, paramsCodigo } from "../scripts/stripe/crear-codigo.mjs";

test("validación del código y del descuento", () => {
  assert.deepEqual(validar({ codigo: "PESCAVIZCAYA", porcentaje: "10" }), []);
  assert.ok(validar({ codigo: "pesca vizcaya", porcentaje: "10" }).length);
  assert.ok(validar({ codigo: "PESCA", porcentaje: "80" }).length);
  assert.ok(validar({ codigo: "PESCA", porcentaje: "10", duracion: "repeating" }).length);
  assert.ok(validar({ codigo: "PESCA", porcentaje: "10", caduca: "31/12/2026" }).length);
});

test("parámetros de Stripe: cupón del % y código con límites", () => {
  const c = paramsCupon({ codigo: "PESCAVIZCAYA", porcentaje: "10", duracion: "once" });
  assert.equal(c.get("percent_off"), "10");
  assert.equal(c.get("duration"), "once");
  assert.equal(c.get("duration_in_months"), null);
  const r = paramsCupon({ codigo: "X1234", porcentaje: "10", duracion: "repeating", meses: "3" });
  assert.equal(r.get("duration_in_months"), "3");
  const p = paramsCodigo({ codigo: "PESCAVIZCAYA", cuponId: "cup_1", maxUsos: "100", caduca: "2026-12-31" });
  assert.equal(p.get("code"), "PESCAVIZCAYA");
  assert.equal(p.get("max_redemptions"), "100");
  assert.equal(p.get("expires_at"), String(Date.parse("2026-12-31T22:59:59Z") / 1000));
  assert.equal(paramsCodigo({ codigo: "A1234", cuponId: "c" }).get("expires_at"), null);
});
