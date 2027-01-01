// Edad de la instantánea de MET Norway y decisión de rehacerla
// (scripts/fuentes/edad-instantanea-met.mjs, 2026-12-01). Sin red: fetch es
// un doble. Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  decidirRefresco, formatearEdad, leerLastModified, REFRESCAR_HORAS,
} from "../scripts/fuentes/edad-instantanea-met.mjs";
import { MAX_EDAD_VIENTO_MET_HORAS } from "../functions/_lib/viento-metno.js";

const AHORA = Date.parse("2026-12-01T12:00:00Z");
const hace = (h) => new Date(AHORA - h * 3600e3).toUTCString();

test("umbrales: refresca antes de 3 h y avisa con el mismo límite que /prevision", () => {
  assert.equal(REFRESCAR_HORAS, 2.75);
  assert.ok(REFRESCAR_HORAS < 3 && REFRESCAR_HORAS < MAX_EDAD_VIENTO_MET_HORAS);
});

test("reciente: no se toca ni avisa", () => {
  const d = decidirRefresco({ lastModified: hace(1), ahora: AHORA });
  assert.equal(d.refrescar, false);
  assert.equal(d.alerta, false);
  assert.ok(Math.abs(d.edadHoras - 1) < 1e-6);
});

test("justo en 2 h 45 min se rehace; un minuto antes no", () => {
  assert.equal(decidirRefresco({ lastModified: hace(2.75), ahora: AHORA }).refrescar, true);
  assert.equal(decidirRefresco({ lastModified: hace(2.75 - 1 / 60), ahora: AHORA }).refrescar, false);
});

test("a las 3 h del reloj de 30 min se rehace aunque la subida fuera 2 min más tarde", () => {
  // Generada en el tick T (subida a T+2 min), comprobada en T+3 h.
  const d = decidirRefresco({ lastModified: hace(3 - 2 / 60), ahora: AHORA });
  assert.equal(d.refrescar, true);
  assert.equal(d.alerta, false);
});

test("más de 6 h: se rehace y avisa; 6 h exactas, aún no avisa", () => {
  const d = decidirRefresco({ lastModified: hace(14), ahora: AHORA });
  assert.equal(d.refrescar, true);
  assert.equal(d.alerta, true);
  assert.match(d.motivo, /no podía usar el viento/);
  assert.equal(decidirRefresco({ lastModified: hace(6), ahora: AHORA }).alerta, false);
});

test("sin fichero o sin fecha: se rehace y avisa", () => {
  for (const lm of [null, undefined, "", "no es una fecha"]) {
    const d = decidirRefresco({ lastModified: lm, ahora: AHORA });
    assert.deepEqual([d.edadHoras, d.refrescar, d.alerta], [null, true, true]);
  }
});

test("reloj adelantado: edad 0, sin refrescar", () => {
  const d = decidirRefresco({ lastModified: new Date(AHORA + 60e3).toUTCString(), ahora: AHORA });
  assert.equal(d.edadHoras, 0);
  assert.equal(d.refrescar, false);
});

test("acepta milisegundos además del texto de Last-Modified", () => {
  assert.equal(decidirRefresco({ lastModified: AHORA - 4 * 3600e3, ahora: AHORA }).refrescar, true);
});

test("formatearEdad", () => {
  assert.equal(formatearEdad(null), "desconocida");
  assert.equal(formatearEdad(2.5), "2 h 30 min");
  assert.equal(formatearEdad(15.6), "15 h 36 min");
});

test("leerLastModified: HEAD con ?t= y Last-Modified; 404 o error de red -> null", async () => {
  let pedido;
  const ok = async (url, op) => {
    pedido = { url, op };
    return { ok: true, headers: new Headers({ "last-modified": "Tue, 01 Dec 2026 05:57:24 GMT" }) };
  };
  assert.equal(await leerLastModified("https://x.test/a.json", ok), "Tue, 01 Dec 2026 05:57:24 GMT");
  assert.equal(pedido.op.method, "HEAD");
  assert.match(pedido.url, /^https:\/\/x\.test\/a\.json\?t=\d+$/);
  assert.equal(await leerLastModified("u", async () => ({ ok: false, headers: new Headers() })), null);
  assert.equal(await leerLastModified("u", async () => { throw new Error("fetch failed"); }), null);
});

test("prevision-precalculada.yml rehace la instantánea antes de calcular, sin tumbar el cálculo", () => {
  const y = readFileSync(new URL("../.github/workflows/prevision-precalculada.yml", import.meta.url), "utf8");
  const iEdad = y.indexOf("edad-instantanea-met.mjs");
  const iMet = y.indexOf("instantanea-met.mjs /tmp/instantanea");
  const iCalc = y.indexOf("precalcular.mjs");
  assert.ok(iEdad > 0 && iEdad < iMet && iMet < iCalc, "orden: edad, instantánea, cálculo");
  assert.match(y, /steps\.edad\.outputs\.refrescar == 'true'/);
  assert.match(y, /continue-on-error: true/);
  assert.match(y, /METNO_CONTACTO: \$\{\{ vars\.METNO_CONTACTO \}\}/);
});

test("fuentes-gratuitas.yml ya no programa atmosfera (un solo escritor programado)", () => {
  const y = readFileSync(new URL("../.github/workflows/fuentes-gratuitas.yml", import.meta.url), "utf8");
  assert.doesNotMatch(y, /cron: "23 \*\/3/);
  assert.match(y, /inputs\.parte == 'atmosfera'/);
});
