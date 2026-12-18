// Línea «más datos reales» en los textos (2026-12-18, Mikel).
import { test } from "node:test";
import assert from "node:assert/strict";
import { conMasDatos, piezaConMasDatos, LINEA_MAS_DATOS } from "../scripts/marketing/pieza-issue.mjs";

test("va justo antes del enlace de prueba", () => {
  const t = "Gancho\n\nMándaselo a quien pesca contigo 🎣\n\n🔗 14 días gratis: costaviva.org/empieza\n\nDatos: Copernicus\n\n#pesca";
  const r = conMasDatos(t, "es").split("\n\n");
  assert.equal(r[2], LINEA_MAS_DATOS.es);
  assert.match(r[3], /^🔗/);
});

test("sin enlace: antes de los datos; luego de los hashtags; si no, al final", () => {
  assert.equal(conMasDatos("A\n\nData: LINZ\n\n#nz", "en").split("\n\n")[1], LINEA_MAS_DATOS.en);
  assert.equal(conMasDatos("A\n\n#pesca", "es").split("\n\n")[1], LINEA_MAS_DATOS.es);
  assert.equal(conMasDatos("A", "pt").split("\n\n")[1], LINEA_MAS_DATOS.pt);
});

test("una sola vez y nada si no hay texto", () => {
  const una = conMasDatos("A\n\n🔗 x", "es");
  assert.equal(conMasDatos(una, "es"), una);
  assert.equal(conMasDatos("", "es"), "");
  assert.equal(conMasDatos(undefined, "es"), undefined);
});

test("idioma según la cuenta: NZ en inglés", () => {
  const p = piezaConMasDatos({ captionInstagram: "A\n\n🔗 x", captionFacebook: "B" }, "nz");
  assert.ok(p.captionInstagram.includes(LINEA_MAS_DATOS.en));
  assert.ok(p.captionFacebook.includes(LINEA_MAS_DATOS.en));
});
