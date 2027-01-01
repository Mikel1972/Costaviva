import { test } from "node:test";
import assert from "node:assert/strict";
import { leerCsv, previsionDia, celdas, urlSerie } from "../scripts/modelos-externos/ww3.mjs";
import { hsExterna } from "../scripts/oleaje-reglas/aprender.mjs";

const CSV = `time,depth,latitude,longitude,Thgt,Tper,Tdir
UTC,m,degrees_north,degrees_east,meters,second,degrees
2027-01-01T00:00:00Z,0.0,43.5,358.0,4.09,12.8,315.0
2027-01-01T01:00:00Z,0.0,43.5,358.0,NaN,NaN,NaN
2027-01-01T02:00:00Z,0.0,43.5,358.0,3.9,12.5,310.0`;

test("WW3 por ERDDAP: CSV, celda de mar y URL con longitud 0–360", () => {
  const f = leerCsv(CSV);
  assert.equal(f.length, 2, "las horas sin Hs (tierra o hueco) se quitan");
  assert.deepEqual(f[0], { t: "2027-01-01T00:00:00Z", hs: 4.09, periodo: 12.8, dir: 315 });
  assert.deepEqual(celdas(43.32, -1.98)[0], [43.5, -2]);
  assert.equal(celdas(43.32, -1.98).length, 9);
  assert.match(decodeURIComponent(urlSerie(43.5, -2, "a", "b")), /\[\(43\.5\)\]\[\(358\)\]/);
  const p = previsionDia(f, "2027-01-01", "2027-01-01T05:00:00Z");
  assert.equal(p.hs.length, 72);
  assert.equal(p.hs[0], 4.09);
  assert.equal(p.hs[1], null);
  assert.equal(p.dir[2], 310);
});

test("lo que enseñaba el modelo externo a la hora de la muestra (indicio, solo se mide)", () => {
  const serie = { camaras: { c: { t0: "2027-01-01T00:00:00.000Z", hs: [1, 2, null] } } };
  assert.equal(hsExterna(serie, { camara: "c", t: Date.parse("2027-01-01T01:20:00Z") }), 2);
  assert.equal(hsExterna(serie, { camara: "c", t: Date.parse("2027-01-01T02:00:00Z") }), null);
  assert.equal(hsExterna(serie, { camara: "x", t: 0 }), null);
  assert.equal(hsExterna(null, { camara: "c", t: 0 }), null);
});
