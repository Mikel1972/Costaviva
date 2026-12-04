// Línea de tiempo de la matriz (assets/js/linea-tiempo.js), solo admin
// (2026-12-04, Mikel: «que TODAS las variables, fases lunares, TODO, esté
// recogido ahí, y que se superpongan las capturas, por especialidad»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as LT from "../assets/js/linea-tiempo.js";
import * as S from "../scripts/series/series.mjs";
import { mesSintetico } from "./serie-sintetica.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");

test("periodos: semana desde el lunes, mes, 3 meses, temporada (invierno cruza el año) y año, con flechas", () => {
  assert.deepEqual([LT.rangoPeriodo("semana", "2026-12-04").desde, LT.rangoPeriodo("semana", "2026-12-04").hasta], ["2026-11-30", "2026-12-06"]);
  assert.equal(LT.rangoPeriodo("mes", "2026-02-10").hasta, "2026-02-28");
  assert.deepEqual([LT.rangoPeriodo("tres_meses", "2026-03-05").desde, LT.rangoPeriodo("tres_meses", "2026-03-05").hasta], ["2026-01-01", "2026-03-31"]);
  const inv = LT.rangoPeriodo("temporada", "2027-01-15");
  assert.deepEqual([inv.desde, inv.hasta], ["2026-12-01", "2027-02-28"]);
  assert.match(inv.etiqueta, /Invierno 2026-27/);
  assert.equal(LT.rangoPeriodo("ano", "2026-07-01").desde, "2026-01-01");
  assert.equal(LT.moverPeriodo("semana", "2026-12-04", -1), "2026-11-27");
  assert.equal(LT.moverPeriodo("mes", "2026-12-04", 1), "2027-01-01");
  assert.equal(LT.moverPeriodo("ano", "2026-12-04", -1), "2025-12-01");
  assert.deepEqual(LT.mesesDeRango("2026-11-30", "2027-01-02"), ["2026-11", "2026-12", "2027-01"]);
});

test("descomprime en el navegador lo que comprime series.mjs (DecompressionStream, sin librerías)", async () => {
  const m = mesSintetico("2026-11");
  const vuelta = await LT.decodificarMes(S.codificar(m).toString("utf8"));
  assert.deepEqual(vuelta, m);
  const js = leer("assets/js/linea-tiempo.js");
  assert.match(js, /new DecompressionStream\("gzip"\)/);
  assert.doesNotMatch(js, /^import .*(pako|d3|chart|plotly)/im, "sin librerías nuevas");
});

test("horasDeMeses da la misma serie que serieDeMeses de la matriz y rellena los meses que faltan", () => {
  const m = mesSintetico("2026-11");
  const a = LT.horasDeMeses([m], "2026-11-01", "2026-11-30", 1.1);
  const b = S.serieDeMeses([m], 1.1);
  assert.deepEqual(a, b);
  const c = LT.horasDeMeses([m], "2026-11-30", "2026-12-01");
  assert.equal(c.length, 48);
  assert.equal(c[30].ola, null, "diciembre no está: horas vacías, eje continuo");
});

test("modelo: sol, luna con fase y % iluminada, coeficiente, pleamares y bajamares, presión con tendencia", () => {
  const m = mesSintetico("2026-11");
  const horas = LT.horasDeMeses([m], "2026-11-01", "2026-11-07");
  const mod = LT.construirModelo(horas, { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" });
  assert.equal(mod.dias.length, 7);
  const d = mod.dias[0];
  assert.ok(d.amanecer > 6 && d.amanecer < 10, `amanecer ${d.amanecer}`);
  assert.ok(d.anochecer > 16 && d.anochecer < 19, `anochecer ${d.anochecer}`);
  assert.ok(d.alba < d.amanecer && d.ocaso > d.anochecer, "crepúsculo antes y después");
  assert.ok(d.luna_pct >= 0 && d.luna_pct <= 100 && d.luna_fase);
  assert.ok(d.coeficiente >= 20 && d.coeficiente <= 120);
  // ~2 pleamares y ~2 bajamares al día.
  const ple = mod.extremos.filter((e) => e.tipo === "pleamar").length;
  assert.ok(ple >= 12 && ple <= 15, `pleamares ${ple}`);
  assert.equal(mod.v.presion_3h[2], null);
  assert.ok(Number.isFinite(mod.v.presion_3h[10]));
  assert.equal(mod.v.clorofila[1 * 24 + 5], 3, "clorofila alta del día 2");
});

test("franjas: todas las variables pedidas; las que no tienen datos salen plegadas con «sin datos»", () => {
  const ids = LT.FRANJAS.map((f) => f.id);
  for (const id of ["luna", "marea", "presion", "viento", "oleaje", "fondo", "temperatura", "lluvia", "turbidez", "frentes", "corriente", "caudal", "indice"]) assert.ok(ids.includes(id), id);
  const m = mesSintetico("2026-11", { dias: false });
  const mod = LT.construirModelo(LT.horasDeMeses([m], "2026-11-01", "2026-11-30"), { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" });
  const fr = Object.fromEntries(LT.franjasDe(mod).map((f) => [f.id, f.conDatos]));
  assert.equal(fr.marea, true);
  assert.equal(fr.caudal, false);
  assert.equal(fr.turbidez, false);
  const svg = LT.svgLineaTiempo(mod, { ancho: 360 });
  assert.match(svg, /Caudal del río<\/tspan> · sin datos/);
  assert.match(svg, /Turbidez<\/tspan> · sin datos/);
  assert.doesNotMatch(svg, /\son[a-z]+=/i, "sin on*= (CSP)");
});

test("capturas encima: color por especie, forma por modalidad, picadas, intentos sin captura y observaciones", () => {
  const m = mesSintetico("2026-11");
  const mod = LT.construirModelo(LT.horasDeMeses([m], "2026-11-01", "2026-11-30"), { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" });
  const DECL = (e) => ({ especies: e, origen: "declarado" });
  const filas = [
    { clave: "c1", tipo: "captura", especie: "calamar", modalidad: "costa", spot_serie: "ribadesella", fecha: "2026-11-10", hora_local: "21:30", datos: { objetivo: DECL(["calamar"]) } },
    { clave: "c2", tipo: "captura", especie: "lubina", modalidad: "embarcacion", spot_serie: "ribadesella", fecha: "2026-11-12", hora_local: "07:00", datos: { objetivo: DECL(["lubina"]) } },
    { clave: "c3", tipo: "captura", especie: "sargo", modalidad: "submarina", spot_serie: "ribadesella", fecha: "2026-11-13", hora_local: "12:00", datos: {} },
    { clave: "p1", tipo: "picada", modalidad: "costa", spot_serie: "ribadesella", fecha: "2026-11-10", hora_local: "21:00", datos: { objetivo: DECL(["calamar"]) } },
    { clave: "n1", tipo: "nada", modalidad: "costa", spot_serie: "ribadesella", fecha: "2026-11-15", hora_local: "22:00", datos: { objetivo: DECL(["calamar"]), salida: { inicio: "20:00", fin: "23:30" } } },
    { clave: "n2", tipo: "nada", modalidad: "costa", spot_serie: "ribadesella", fecha: "2026-11-16", hora_local: "22:00", datos: { objetivo: DECL(["lubina"]) } },
    { clave: "o1", tipo: "observada", especie: "calamar", modalidad: "costa", spot_serie: "ribadesella", fecha: "2026-11-20", hora_local: "20:00", datos: {} },
    { clave: "x", tipo: "captura", especie: "calamar", modalidad: "costa", spot_serie: "otro-spot", fecha: "2026-11-10", hora_local: "21:30", datos: {} },
  ];
  const todas = LT.marcadoresDe(filas, mod.horas, { spot: "ribadesella" });
  assert.deepEqual(todas.map((x) => x.clave).sort(), ["c1", "c2", "c3", "n1", "n2", "o1", "p1"]);
  const n1 = todas.find((x) => x.clave === "n1");
  assert.equal(n1.hasta - n1.desde, 3.5, "la banda dura la salida");
  const cal = LT.marcadoresDe(filas, mod.horas, { spot: "ribadesella", especies: ["calamar"] });
  assert.deepEqual(cal.map((x) => x.clave).sort(), ["c1", "n1", "o1", "p1"], "el que iba a la lubina no es un intento del calamar");
  assert.deepEqual(LT.marcadoresDe(filas, mod.horas, { spot: "ribadesella", modalidad: "embarcacion" }).map((x) => x.clave), ["c2"]);
  const svg = LT.svgLineaTiempo(mod, { ancho: 360, marcadores: todas, ordenEspecies: ["calamar", "lubina", "sargo"] });
  assert.match(svg, /data-clave="c1"[\s\S]*<circle/);
  assert.match(svg, /data-clave="c2"[\s\S]*?<path d="M[\d.]+ [\d.]+L[\d.]+ [\d.]+L[\d.]+ [\d.]+Z"/, "barco: triángulo");
  assert.match(svg, /data-clave="o1"[\s\S]*?stroke-dasharray/, "observación con borde discontinuo");
  assert.match(svg, /Intento sin captura/);
  assert.match(LT.leyendaMarcadores(todas, ["calamar"]), /● costa · ▲ barco · ◆ submarina/);
});

test("un año va fluido: se reduce a ~1 punto por píxel", async () => {
  const meses = [];
  for (let k = 1; k <= 12; k++) meses.push(mesSintetico(`2025-${String(k).padStart(2, "0")}`, { dias: false }));
  const t0 = Date.now();
  const horas = LT.horasDeMeses(meses, "2025-01-01", "2025-12-31");
  const mod = LT.construirModelo(horas, { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" }, { lunaSalidas: false });
  const svg = LT.svgLineaTiempo(mod, { ancho: 380 });
  const ms = Date.now() - t0;
  assert.equal(mod.n, 8760);
  assert.ok(ms < 4000, `${ms} ms`);
  assert.ok(svg.length < 600000, `SVG de ${svg.length} caracteres`);
  assert.equal(LT.reducir([1, 2, 3, 4, null, null], 2).map((p) => p.v).join(","), "1.5,3.5,");
});

test("índice de las especies elegidas con el motor de la app", () => {
  const datos = JSON.parse(leer("assets/datos/especies.json"));
  const m = mesSintetico("2026-11");
  const horas = LT.horasDeMeses([m], "2026-11-01", "2026-11-03");
  const idx = LT.indicesDeEspecies(datos, horas, ["calamar", "no-existe"], { lat: 43.29, lon: -2.17, zona: "Europe/Madrid", modalidad: "costa" });
  assert.deepEqual(Object.keys(idx), ["calamar"]);
  assert.equal(idx.calamar.length, horas.length);
  assert.ok(idx.calamar.some(Number.isFinite));
  const mod = LT.construirModelo(horas, { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" }, { indices: idx });
  assert.equal(LT.franjasDe(mod, ["calamar"]).find((f) => f.id === "indice").conDatos, true);
});

test("enlace filtrado (#linea?...) de ida y vuelta", () => {
  const e = LT.enlaceLinea({ spot: "ribadesella", especies: ["calamar"], modalidad: "costa", periodo: "mes", fecha: "2026-12-01" });
  assert.deepEqual(LT.leerEnlace(e), { spot: "ribadesella", periodo: "mes", fecha: "2026-12-01", modalidad: "costa", especies: ["calamar"] });
  assert.equal(LT.leerEnlace("#otra"), null);
});

test("solo admin: la línea de tiempo solo la importa admin.html, y en castellano y sin on*=", () => {
  const paginas = readdirSync(RAIZ).filter((f) => f.endsWith(".html"));
  const importan = paginas.filter((f) => /linea-tiempo\.js/.test(leer(f)));
  assert.deepEqual(importan, ["admin.html"]);
  const admin = leer("admin.html");
  assert.match(admin, /Línea de tiempo/);
  assert.doesNotMatch(admin, /\son[a-z]+\s*=\s*["']/i);
  for (const idioma of ["es", "en", "pt"]) assert.doesNotMatch(leer(`assets/i18n/${idioma}.js`), /linea-tiempo|Línea de tiempo/i, idioma);
});

test("con «Todas», el índice es el de las especies con más capturas del periodo", () => {
  const m = [{ tipo: "captura", especie: "lubina" }, { tipo: "captura", especie: "calamar" }, { tipo: "observada", especie: "calamar" }, { tipo: "picada", especie: null }];
  assert.deepEqual(LT.especiesDeMarcadores(m), ["calamar", "lubina"]);
});
