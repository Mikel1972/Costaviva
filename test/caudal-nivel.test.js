// Nivel del caudal de un río (assets/js/caudal-nivel.js, 2026-12-25).
// Conjunto dorado con la riada real del 21-25/12/2026 en el Cantábrico
// (series/rios/2026-12.json del bucket público) frente al caudal NORMAL
// HISTÓRICO de diciembre (assets/datos/caudal-normal.json, Anuario de Aforos
// del CEDEX). Los umbrales del SAIH (Pas 251/374, Asón 205/284) son niveles
// de aviso y alarma: con ellos una riada de 10-40 veces lo normal salía «bajo».
// Si rompes esto, la regla ha empeorado. Un caso real nuevo, aquí.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../assets/js/caudal-nivel.js";
import "../assets/datos/caudal-normal.js";
import * as S from "../scripts/series/series.mjs";
import { categoriaCaudal } from "../functions/_lib/seo/datos.js";

const CN = globalThis.CaudalNivel;
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const NORMAL = JSON.parse(leer("assets/datos/caudal-normal.json"));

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
const k = (fecha, rio) => CN.clasificar({ caudal: REAL[fecha][rio], umbralBajo: SAIH[rio][0], umbralAlto: SAIH[rio][1] }, { clave: rio, fecha });

test("registro: normal de cada mes del Anuario de Aforos (CEDEX), con fuente y estación", () => {
  assert.match(NORMAL.fuente, /Anuario de Aforos/);
  assert.match(NORMAL.atribucion, /CEDEX/);
  assert.ok(NORMAL.licencia);
  // Mismo código ROEA que el `data-codigo` del SAIH del Cantábrico (prevision.js).
  assert.deepEqual(Object.fromEntries(Object.entries(NORMAL.rios).map(([c, r]) => [c, r.roea])), { sella: "1292", besaya: "1237", pas: "1215", ason: "1201", eo: "1426" });
  for (const [c, r] of Object.entries(NORMAL.rios)) {
    assert.equal(r.meses.length, 12, c);
    for (const m of r.meses.filter(Boolean)) {
      assert.ok(m.p25 <= m.mediana && m.mediana <= m.p75 && m.p75 <= m.p90, c);
      assert.ok(m.anios >= 3, c);
    }
  }
  assert.ok(NORMAL.rios.pas.meses[11].anios >= 25, "el Pas: 30 diciembres");
  // El script clásico es el mismo JSON.
  assert.deepEqual(globalThis.CaudalNormal, NORMAL);
});

test("dorado: la riada del 21-25/12/2026 es crecida o riada, nunca «bajo»", () => {
  // Pas 23/12: 132 m³/s; diciembre normal ~6,5.
  const pas = k("2026-12-23", "pas");
  assert.equal(pas.nivel, "alto");
  assert.equal(pas.grado, "riada", `Pas ${pas.veces} veces lo normal`);
  assert.equal(pas.oficial, null, "por debajo del aviso oficial (251)");
  assert.equal(pas.base_fuente, "historico");
  // Pas 25/12 a 50 m³/s: con la mediana de 30 días salía «normal»; con el
  // diciembre histórico, al menos crecido.
  const pas25 = k("2026-12-25", "pas");
  assert.ok(["crecido", "riada"].includes(pas25.grado), `${pas25.veces}×`);
  for (const fecha of ["2026-12-21", "2026-12-23"]) {
    for (const rio of ["pas", "ason", "besaya", "sella"]) {
      const c = k(fecha, rio);
      assert.equal(c.crecido, true, `${rio} ${fecha}: ${c.veces}×`);
      assert.notEqual(c.nivel, "bajo");
    }
  }
  assert.equal(k("2026-12-21", "eo").grado, "normal", "el Eo apenas subió: 22,6 con diciembre en 14,8");
  // Lo que había antes: con los niveles del SAIH como «bajo/alto», «bajo».
  assert.equal(S.nivelCaudal(132.01, 251, 374), null, "sin normal: sin nivel, nunca «bajo»");
  assert.equal(S.nivelCaudal(132.01, 251, 374, "pas", "2026-12-23"), "alto");
});

test("dorado: antes de la riada, normal o bajo frente a diciembre", () => {
  for (const rio of ["pas", "ason", "eo"]) assert.equal(k("2026-12-20", rio).nivel, "normal", rio);
  // Sella y Besaya iban bajos para un diciembre (8,6 frente a ~46; 3 frente a ~11).
  assert.equal(k("2026-12-20", "sella").nivel, "bajo");
  assert.equal(k("2026-12-20", "besaya").nivel, "bajo");
});

test("regla: 0,5× bajo, 3× crecido, 7× riada; niveles oficiales aparte", () => {
  assert.equal(CN.FACTOR_CRECIDO, 3);
  assert.equal(CN.FACTOR_RIADA, 7);
  const normales = { rios: { x: { roea: "1", estacion: "X", meses: Array(12).fill({ mediana: 10, p25: 5, p75: 20, p90: 40, anios: 30 }) } } };
  const c = (caudal) => CN.clasificar({ caudal, umbralBajo: 250, umbralAlto: 400 }, { clave: "x", fecha: "2026-06-01", normales });
  assert.equal(c(4).nivel, "bajo");
  assert.equal(c(25).nivel, "normal");
  assert.equal(c(30).grado, "crecido");
  assert.equal(c(70).grado, "riada");
  assert.equal(c(260).oficial, "aviso");
  assert.equal(c(400).oficial, "alarma");
  assert.equal(c(400).grado, "riada");
  // Sin normal de ese río: solo niveles oficiales, sin grado ni nada relativo.
  const sin = (caudal) => CN.clasificar({ caudal, umbralBajo: 250, umbralAlto: 400 }, { clave: "otro", normales });
  assert.deepEqual(sin(60), { nivel: null, grado: null, oficial: null, veces: null, base_m3s: null, base_fuente: "oficial", crecido: false });
  assert.deepEqual(sin(300), { nivel: "alto", grado: null, oficial: "aviso", veces: null, base_m3s: null, base_fuente: "oficial", crecido: true });
  // Mes sin normal (Asón en julio: menos de 3 años en el anuario).
  assert.equal(CN.normalDelMes("ason", "2026-07-10"), null);
  // Sin ninguna referencia (Segura, Lagares): nada.
  assert.equal(CN.clasificar({ caudal: 3 }, { clave: "segura" }).nivel, null);
  assert.equal(CN.clasificar({ caudal: null }).nivel, null);
  // NZ (Waikato): sin normal histórico ni niveles oficiales, nada relativo.
  assert.deepEqual(CN.clasificar({ valor: 31, slugCaudal: "tairua" }), { nivel: null, grado: null, oficial: null, veces: null, base_m3s: null, base_fuente: null, crecido: null });
});

test("nunca lo reciente: la regla no lee series/rios ni base.json", () => {
  for (const f of ["assets/js/caudal-nivel.js", "scripts/series/series.mjs", "functions/prevision.js", "scripts/series/actualizar.mjs", "functions/_lib/nz/kiwis-waikato.js", "index.html"]) {
    assert.doesNotMatch(leer(f), /rios\/base\.json|basesCaudal|conBaseCaudales|umbralesCaudal|mediana30d|mediana_30d/, f);
  }
});

test("páginas públicas: el normal del mes de su río", () => {
  const pas = { caudal: 132.01, umbralBajo: 251, umbralAlto: 374 };
  assert.equal(categoriaCaudal(pas, "pas", "2026-12-23"), "alto");
  assert.equal(categoriaCaudal(pas), null, "sin río: sin normal, y bajo el aviso: sin nivel");
  assert.equal(categoriaCaudal({ caudal: 7, umbralBajo: 251, umbralAlto: 374 }, "pas", "2026-12-20"), "normal");
});

test("una sola copia de la regla: todos la cargan", () => {
  const html = leer("index.html");
  assert.match(html, /<script src="\/assets\/datos\/caudal-normal\.js"><\/script>\s*<script src="\/assets\/js\/caudal-nivel\.js"><\/script>/);
  assert.match(html, /Anuario de Aforos del CEDEX/, "atribución en la leyenda");
  for (const f of ["assets/js/avisos-agua.js", "assets/js/tabla.js"]) {
    assert.match(leer(f), /import "\.\/caudal-nivel\.js";/, f);
    assert.match(leer(f), /import "\.\.\/datos\/caudal-normal\.js";/, f);
  }
  for (const f of ["scripts/series/series.mjs", "scripts/marketing/reel-peces.mjs"]) assert.match(leer(f), /import "\.\.\/\.\.\/assets\/datos\/caudal-normal\.js";/, f);
  assert.match(leer("functions/_lib/seo/datos.js"), /import "\.\.\/\.\.\/\.\.\/assets\/datos\/caudal-normal\.js";/);
  for (const l of ["es", "en", "pt"]) {
    const t = leer(`assets/i18n/${l}.js`);
    for (const c of ["mapa.caudal.riada", "mapa.caudal.aviso_oficial", "mapa.caudal.alarma_oficial", "mapa.avisos_agua.rio_base"]) assert.ok(t.includes(`"${c}"`), `${l}: ${c}`);
  }
});
