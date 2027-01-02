// scripts/seo/oportunidades.mjs: orden por impresiones × hueco de CTR,
// páginas tocadas en 21 días marcadas, semana más reciente. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calcular, ctrReferencia, tocadas } from "../scripts/seo/oportunidades.mjs";

const gsc = {
  hasta: "2026-12-29",
  consultas: [
    { query: "a tides", pagina: "/en/tides/a", pais: "nzl", clics: 0, impresiones: 300, posicion: 6 },
    { query: "b tides", pagina: "/en/tides/b", pais: "nzl", clics: 10, impresiones: 200, posicion: 6 },
    { query: "c tides", pagina: "/en/tides/c", pais: "nzl", clics: 0, impresiones: 1000, posicion: 30 },
    { query: "d tides", pagina: "/en/tides/d", pais: "nzl", clics: 0, impresiones: 100, posicion: 8 },
    { query: "e", pagina: "/e", pais: "esp", clics: 0, impresiones: 5, posicion: 5 },
  ],
  consultas_semana: { semana: "2026-12-21", filas: [{ query: "a tides", pagina: "/en/tides/a", pais: "nzl", clics: 0, impresiones: 80, posicion: 8 }] },
};
const medidas = { medidas: [{ id: "x", fecha: "2026-12-25", paginas: ["^/en/tides/d$"] }, { id: "vieja", fecha: "2026-11-01", paginas: ["^/en/tides/a$"] }, { id: "todas", fecha: "2026-12-30", paginas: ["^/en/tides/[a-z]+$", "^(/pt)?/mareas/x$"] }] };

test("orden por oportunidad; fuera de 4-20, con pocas impresiones o sin hueco, no sale", () => {
  const r = calcular(gsc, medidas, "2027-01-02");
  assert.deepEqual(r.paginas.map((p) => p.ruta), ["/en/tides/a", "/en/tides/d"]);
  assert.equal(r.paginas[0].oportunidad, 15); // 300 × 5 %
  assert.equal(r.hasta, "2026-12-29");
});

test("tocada solo si la medida es de los últimos 21 días", () => {
  const r = calcular(gsc, medidas, "2027-01-02");
  assert.equal(r.paginas.find((p) => p.ruta === "/en/tides/a").tocada, null);
  assert.deepEqual(r.paginas.find((p) => p.ruta === "/en/tides/d").tocada, { medida: "x", fecha: "2026-12-25" });
  assert.deepEqual(r.paginas.find((p) => p.ruta === "/en/tides/a").plantilla, ["todas"]);
  assert.equal(tocadas(medidas, "2027-02-20").length, 0);
  // «(/pt)?» no es comodín de plantilla; «[a-z]+» sí.
  assert.equal(tocadas(medidas, "2027-01-02").find((x) => x.re.test("/pt/mareas/x")).plantilla, false);
});

test("semana más reciente frente a los 28 días", () => {
  const a = calcular(gsc, medidas, "2027-01-02").paginas[0];
  assert.deepEqual(a.semana, { semana: "2026-12-21", impresiones: 80, clics: 0, posicion: 8, cambio_posicion: 2 });
});

test("CTR de referencia decreciente y sin cifras públicas", () => {
  for (let p = 1; p < 20; p++) assert.ok(ctrReferencia(p) >= ctrReferencia(p + 1), String(p));
  assert.match(readFileSync(new URL("../scripts/seo/oportunidades.mjs", import.meta.url), "utf8"), /datos-robots/);
});
