// Nivel del caudal de un río (assets/js/caudal-nivel.js, 2026-12-25).
// Conjunto dorado con la riada real del 21-23/12/2026 en el Cantábrico
// (series/rios/2026-12.json del bucket público): los umbrales del SAIH
// (Pas 251/374, Asón 205/284) son niveles de aviso y alarma, y con ellos una
// riada de 10-40 veces lo normal salía «bajo». Si rompes esto, la regla ha
// empeorado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../assets/js/caudal-nivel.js";
import * as S from "../scripts/series/series.mjs";
import { conBaseCaudales } from "../functions/prevision.js";
import { categoriaCaudal } from "../functions/_lib/seo/datos.js";

const CN = globalThis.CaudalNivel;
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");

// Umbrales oficiales del SAIH del Cantábrico (amarillo = aviso, rojo = alarma).
const SAIH = { sella: [438, 885], besaya: [226, 474], pas: [251, 374], ason: [205, 284], eo: [115, 227] };
// Caudal diario real (m³/s), foto nocturna de series/rios/2026-12.json.
const REAL = {
  "2026-12-17": { sella: 5.95, besaya: 2.51, pas: 2.8, ason: 4.09, eo: 2.76 },
  "2026-12-18": { sella: 6.28, besaya: 3.05, pas: 7.77, ason: 11.47, eo: 2.88 },
  "2026-12-19": { sella: 9.8, besaya: 3.05, pas: 6.03, ason: 11.02, eo: 3.54 },
  "2026-12-20": { sella: 8.64, besaya: 3.05, pas: 5.45, ason: 11.94, eo: 10.58 },
  "2026-12-21": { sella: 194.28, besaya: 81.31, pas: 65.74, ason: 117.59, eo: 22.6 },
  "2026-12-22": { sella: 99.77, besaya: 39.03, pas: 43.85, ason: 71.82, eo: 17.28 },
  "2026-12-23": { sella: 147.91, besaya: 115.56, pas: 132.01, ason: 91.65, eo: 18.23 },
  "2026-12-24": { sella: 91.95, besaya: 47.47, pas: 67.61, ason: 67.13, eo: 14.49 },
  "2026-12-25": { sella: 44.22, besaya: 25.2, pas: 50.09, ason: 34.26, eo: 12.27 },
};
const DIAS = Object.fromEntries(Object.entries(REAL).map(([f, d]) => [f, Object.fromEntries(Object.entries(d).map(([k, caudal]) => [k, { caudal, umbral_bajo: SAIH[k][0], umbral_alto: SAIH[k][1] }]))]));
const punto = (fecha, rio) => {
  const base = CN.basesCaudal(DIAS, fecha)[rio];
  return { caudal: REAL[fecha][rio], umbralBajo: SAIH[rio][0], umbralAlto: SAIH[rio][1], base_m3s: base?.mediana_m3s };
};

test("dorado: la riada del 21-23/12/2026 es crecida o riada, nunca «bajo»", () => {
  // Pas 23/12: 132 m³/s tras 3-8 los días de antes.
  const pas = CN.clasificar(punto("2026-12-23", "pas"));
  assert.equal(pas.nivel, "alto");
  assert.ok(["crecido", "riada"].includes(pas.grado));
  assert.equal(pas.grado, "riada", `Pas ${pas.veces} veces lo normal`);
  assert.equal(pas.oficial, null, "por debajo del aviso oficial (251)");
  for (const fecha of ["2026-12-21", "2026-12-23"]) {
    for (const rio of ["pas", "ason", "besaya", "sella"]) {
      const c = CN.clasificar(punto(fecha, rio));
      assert.equal(c.crecido, true, `${rio} ${fecha}: ${c.veces}×`);
      assert.notEqual(c.nivel, "bajo");
    }
  }
  // Lo que había antes: con los niveles del SAIH como «bajo/alto», «bajo».
  assert.notEqual(S.nivelCaudal(132.01, 251, 374), "bajo");
  assert.equal(S.nivelCaudal(132.01, 251, 374, 6.9), "alto");
});

test("dorado: un día normal es «normal»", () => {
  // 20/12, antes de la riada, frente a lo normal de 17-20/12 (la serie
  // empezó el 17). El Eo ya empezaba a subir ese día (2,9 -> 10,6).
  const base = CN.basesCaudal(DIAS, "2026-12-21");
  for (const rio of ["pas", "ason", "besaya", "sella"]) {
    const c = CN.clasificar({ caudal: REAL["2026-12-20"][rio], umbralBajo: SAIH[rio][0], umbralAlto: SAIH[rio][1], base_m3s: base[rio].mediana_m3s });
    assert.equal(c.nivel, "normal", `${rio}: ${c.veces}×`);
    assert.equal(c.grado, "normal");
    assert.equal(c.crecido, false);
  }
  assert.equal(base.pas.dias, 4);
  assert.equal(base.pas.mediana_m3s, 5.74);
});

test("regla: 0,5× bajo, 3× crecido, 7× riada; niveles oficiales aparte", () => {
  assert.equal(CN.FACTOR_CRECIDO, 3);
  assert.equal(CN.FACTOR_RIADA, 7);
  const k = (caudal, extra = {}) => CN.clasificar({ caudal, base_m3s: 10, umbralBajo: 250, umbralAlto: 400, ...extra });
  assert.equal(k(4).nivel, "bajo");
  assert.equal(k(25).nivel, "normal");
  assert.equal(k(30).grado, "crecido");
  assert.equal(k(70).grado, "riada");
  assert.equal(k(260).oficial, "aviso");
  assert.equal(k(400).oficial, "alarma");
  // Nivel oficial alcanzado aunque lo normal sea alto: riada.
  assert.equal(k(260, { base_m3s: 200 }).grado, "riada");
  // Sin lo normal: solo los niveles oficiales; por debajo, sin nivel.
  assert.equal(k(60, { base_m3s: null }).nivel, null);
  assert.equal(k(60, { base_m3s: null }).crecido, null);
  assert.equal(k(300, { base_m3s: null }).nivel, "alto");
  // Sin ninguna referencia (Segura, Lagares): nada.
  assert.equal(CN.clasificar({ caudal: 3 }).nivel, null);
  assert.equal(CN.clasificar({ caudal: null }).nivel, null);
  // NZ: umbrales propios sobre la mediana de 30 días (no oficiales): lo de siempre.
  const nz = (valor) => CN.clasificar({ valor, mediana30d: 10, umbralBajo: 5, umbralAlto: 30, umbralesFuente: "mediana_30d" });
  assert.equal(nz(4).nivel, "bajo");
  assert.equal(nz(12).nivel, "normal");
  assert.equal(nz(31).nivel, "alto");
  assert.equal(nz(31).oficial, null);
});

test("lo normal: mediana de los 30 días anteriores, sin el propio día y con 4 lecturas", () => {
  const b = CN.basesCaudal(DIAS, "2026-12-23");
  assert.equal(b.pas.dias, 6);
  assert.equal(b.pas.desde, "2026-12-17");
  assert.equal(b.pas.hasta, "2026-12-22");
  assert.equal(b.pas.mediana_m3s, 6.9);
  assert.deepEqual(CN.basesCaudal(DIAS, "2026-12-20"), {}, "3 lecturas no bastan");
  const f = S.ficheroBaseRios(DIAS, "2026-12-23", new Date("2026-12-23T01:10:00Z"));
  assert.equal(f.para, "2026-12-23");
  assert.equal(f.generado_en, "2026-12-23T01:10:00.000Z");
  assert.equal(f.bases.ason.mediana_m3s, b.ason.mediana_m3s);
});

test("/prevision: cada caudal lleva lo normal del río; las páginas públicas lo usan", () => {
  const caudales = { pas: { caudal: 132.01, umbralBajo: 251, umbralAlto: 374 }, segura: { caudal: 1 }, jucar: null, errores: { jucar: "x" } };
  const con = conBaseCaudales(caudales, S.ficheroBaseRios(DIAS, "2026-12-23"));
  assert.equal(con.pas.base_m3s, 6.9);
  assert.equal(con.pas.base_dias, 6);
  assert.equal(con.segura.base_m3s, undefined);
  assert.equal(con.jucar, null);
  assert.deepEqual(con.errores, { jucar: "x" });
  assert.equal(conBaseCaudales(caudales, null), caudales);
  assert.equal(categoriaCaudal(con.pas), "alto");
  assert.equal(categoriaCaudal(caudales.pas), null, "sin lo normal y bajo el aviso: sin nivel, no «bajo»");
});

test("una sola copia de la regla: todos la cargan", () => {
  assert.match(leer("index.html"), /<script src="\/assets\/js\/caudal-nivel\.js"><\/script>/);
  for (const f of ["assets/js/avisos-agua.js", "assets/js/tabla.js"]) assert.match(leer(f), /import "\.\/caudal-nivel\.js";/, f);
  for (const f of ["scripts/series/series.mjs", "scripts/marketing/reel-peces.mjs"]) assert.match(leer(f), /import "\.\.\/\.\.\/assets\/js\/caudal-nivel\.js";/, f);
  assert.match(leer("functions/_lib/seo/datos.js"), /import "\.\.\/\.\.\/\.\.\/assets\/js\/caudal-nivel\.js";/);
  for (const l of ["es", "en", "pt"]) {
    const t = leer(`assets/i18n/${l}.js`);
    for (const k of ["mapa.caudal.riada", "mapa.caudal.aviso_oficial", "mapa.caudal.alarma_oficial", "mapa.avisos_agua.rio_base"]) assert.ok(t.includes(`"${k}"`), `${l}: ${k}`);
  }
});
