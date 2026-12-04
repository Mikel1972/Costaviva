// Comparación de esta semana con los mismos días de la anterior (2026-12-04).
import { test } from "node:test";
import assert from "node:assert/strict";
import { tablaComparada, semanaContraAnterior } from "../scripts/seo/semana-anterior-lib.mjs";

const ruta = (u) => u.replace(/^https?:\/\/[^/]+/, "") || "/";
const r = (k, c, i, p = 10) => ({ keys: [k], clicks: c, impressions: i, position: p });

test("separa las páginas que pierden y las que ganan clics, con totales", () => {
  const l = tablaComparada({
    actPag: [r("https://costaviva.org/", 1, 40, 3), r("https://costaviva.org/en/tides/nz-tairua", 4, 300, 12)],
    antPag: [r("https://costaviva.org/", 5, 43, 3.1), r("https://costaviva.org/en/tides/nz-tairua", 1, 100, 18)],
    actPais: [r("nzl", 4, 300)], antPais: [r("nzl", 1, 100), r("esp", 5, 43)],
    ruta, rango: ["2026-11-30", "2026-12-02"], rangoAnt: ["2026-11-23", "2026-11-25"],
  }).join("\n");
  assert.match(l, /Clics: 5 \(antes 6\)/);
  assert.match(l, /Páginas que pierden clics:[\s\S]*\| \/ \| 5 → 1 \|/);
  assert.match(l, /Páginas que ganan clics:[\s\S]*\| \/en\/tides\/nz-tairua \| 1 → 4 \| 100 → 300 \| 12\.0 \|/);
  assert.match(l, /\| esp \| 5 → 0 \| 43 → 0 \| — \|/);
});

test("el lunes no hay nada que comparar", async () => {
  const nada = await semanaContraAnterior(() => { throw new Error("no debe consultar"); }, () => "", ruta, new Date("2026-12-07T10:00:00Z"));
  assert.equal(nada, null);
});
