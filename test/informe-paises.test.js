// Bloque «Search Console por país» del email diario (2026-12-02).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MERCADOS, filtroPais, ultimoDiaCerrado, ventanas, filaMercado, formatearSeccion } from "../scripts/seo/informe-paises-lib.mjs";
import { informeAHtml } from "../functions/_lib/informe-html.js";

const total = (clicks, impressions, position) => ({ clicks, impressions, ctr: impressions ? clicks / impressions : 0, position });
const fila = (clave, clicks, impressions, position) => ({ keys: [clave], clicks, impressions, position });

test("mercados fijos y filtro de país en ISO alfa-3 minúsculas", () => {
  assert.deepEqual(MERCADOS.map((m) => m.pais), ["nzl", "esp", "prt"]);
  assert.deepEqual(MERCADOS.map((m) => m.nombre), ["Nueva Zelanda", "España", "Portugal"]);
  assert.deepEqual(filtroPais("nzl"), [{ filters: [{ dimension: "country", operator: "equals", expression: "nzl" }] }]);
});

test("último día cerrado y ventanas de 7 días sin solaparse", () => {
  const dias = [fila("2026-11-27", 1, 1, 1), fila("2026-11-29", 1, 1, 1), fila("2026-11-28", 1, 1, 1)];
  assert.equal(ultimoDiaCerrado(dias, "2026-12-02"), "2026-11-29");
  assert.equal(ultimoDiaCerrado([fila("2026-12-02", 1, 1, 1)], "2026-12-02"), "2026-11-29");
  assert.equal(ultimoDiaCerrado([], "2026-12-02"), "2026-11-29");
  assert.deepEqual(ventanas("2026-11-29"), {
    actual: { desde: "2026-11-23", hasta: "2026-11-29" },
    anterior: { desde: "2026-11-16", hasta: "2026-11-22" },
  });
});

test("fila de mercado: variación en %, sin posición si no hubo impresiones", () => {
  assert.deepEqual(filaMercado("España", total(12, 300, 15.24), total(10, 400, 18)), ["España", "12 (+20 %)", "300 (-25 %)", "4 % (+60 %)", "15,2 (-15 %)"]);
  assert.deepEqual(filaMercado("Portugal", total(0, 0, 0), total(0, 0, 0)), ["Portugal", "0", "0", "–", "–"]);
  assert.deepEqual(filaMercado("NZ", total(1, 10, 30), total(0, 0, 0)), ["NZ", "1 (antes 0)", "10 (antes 0)", "10 %", "30"]);
});

test("sección completa: tabla, top 3 de NZ y errores", () => {
  const texto = formatearSeccion({
    ultimo: "2026-11-29",
    mercados: [
      {
        nombre: "Nueva Zelanda", actual: [total(4, 200, 22)], anterior: [total(2, 100, 25)],
        busquedas: [fila("tide times raglan", 2, 50, 8), fila("raglan surf", 1, 40, 12), fila("piha tides", 1, 30, 9), fila("cuarta", 0, 1, 1)],
        paginas: [fila("https://costaviva.org/en/tides/raglan", 3, 120, 10)],
      },
      { nombre: "España", actual: [total(30, 1000, 12)], anterior: [total(25, 900, 13)] },
      { nombre: "Portugal", error: "Search Console 500" },
    ],
  });
  assert.match(texto, /del 23\/11 al 29\/11, frente al 16\/11–22\/11/);
  assert.match(texto, /\| Nueva Zelanda \| 4 \(\+100 %\) \| 200 \(\+100 %\) \| 2 % \(\+0 %\) \| 22 \(-12 %\) \|/);
  assert.match(texto, /\| Portugal \| N\/D \| N\/D \| N\/D \| N\/D \|/);
  assert.match(texto, /Portugal: N\/D \(Search Console 500\)/);
  assert.match(texto, /"piha tides"/);
  assert.doesNotMatch(texto, /cuarta/);
  assert.match(texto, /- \/en\/tides\/raglan: 3 clics, 120 impresiones, posición 10/);
  // El email convierte la tabla en <table> y escapa las búsquedas.
  const html = informeAHtml(texto);
  assert.match(html, /<table/);
  assert.match(html, /&quot;tide times raglan&quot;/);
});

test("NZ sin desglose: umbral de privacidad o sin impresiones", () => {
  const base = { nombre: "Nueva Zelanda", anterior: [], busquedas: [], paginas: [] };
  assert.match(formatearSeccion({ ultimo: "2026-11-29", mercados: [{ ...base, actual: [total(0, 5, 40)] }] }), /umbral de privacidad/);
  assert.match(formatearSeccion({ ultimo: "2026-11-29", mercados: [{ ...base, actual: [] }] }), /sin impresiones en estos 7 días/);
});

test("el informe por país nunca va al Issue, al resumen ni a los logs (repo público)", () => {
  const wf = readFileSync(new URL("../.github/workflows/daily-report.yml", import.meta.url), "utf8");
  assert.match(wf, /node informe-paises\.mjs "\$RUNNER_TEMP\/informe-paises\.txt"/);
  // Después de generarlo, ningún paso lo lee para publicarlo (el email que
  // lo llevaba se quitó el 2027-01-01).
  const publicar = wf.slice(wf.indexOf("id: publicar"));
  assert.doesNotMatch(publicar, /informe-paises/);
  const script = readFileSync(new URL("../scripts/seo/informe-paises.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(script, /console\.log\(texto/);
});
