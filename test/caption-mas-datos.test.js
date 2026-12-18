// Línea «más datos reales» en los textos (2026-12-18, Mikel).
import { test } from "node:test";
import assert from "node:assert/strict";
import { conMasDatos, piezaConMasDatos, LINEA_MAS_DATOS } from "../scripts/marketing/pieza-issue.mjs";

test("va justo debajo de la primera frase (lo que se ve sin pulsar «más»)", () => {
  const t = "Gancho\n\nMándaselo a quien pesca contigo 🎣\n\n🔗 14 días gratis: costaviva.org/empieza\n\nDatos: Copernicus\n\n#pesca";
  const r = conMasDatos(t, "es").split("\n\n");
  assert.equal(r[0], "Gancho");
  assert.equal(r[1], LINEA_MAS_DATOS.es);
  assert.equal(conMasDatos("A", "pt").split("\n\n")[1], LINEA_MAS_DATOS.pt);
});

test("si ya estaba más abajo (añadida a mano), sube arriba y no se duplica", () => {
  const t = `A\n\nB\n\n${LINEA_MAS_DATOS.es}\n\n🔗 x`;
  const r = conMasDatos(t, "es");
  assert.equal(r.split("\n\n")[1], LINEA_MAS_DATOS.es);
  assert.equal(r.split(LINEA_MAS_DATOS.es).length, 2);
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
