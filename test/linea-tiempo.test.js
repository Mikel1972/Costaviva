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
import { turbidezDelDia } from "../scripts/aprendizaje/matriz.mjs";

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
  assert.equal(mod.v.clorofila[1 * 24 + 5], 1, "clorofila baja del día 2");
  assert.equal(mod.dias[1].clorofila_texto, "baja");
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

test("clorofila: una banda de color por día (baja, moderada, alta), vacía sin dato, con la palabra si cabe y la leyenda arriba", () => {
  const m = mesSintetico("2026-11");
  const mod = LT.construirModelo(LT.horasDeMeses([m], "2026-11-01", "2026-11-30"), { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" });
  const tramos = LT.tramosDeNivel(mod.dias, "clorofila_texto");
  // Días 1-7 baja; el 9 sin dato (hueco); los tramos no se solapan.
  assert.deepEqual(tramos[0], { desde: 0, hasta: 7 * 24, nivel: "baja" });
  assert.ok(!tramos.some((t) => t.desde < 9 * 24 && t.hasta > 8 * 24), "el día 9 (sin dato) queda vacío");
  for (let k = 1; k < tramos.length; k++) assert.ok(tramos[k].desde >= tramos[k - 1].hasta);
  const fr = LT.franjasDe(mod).find((f) => f.id === "clorofila");
  assert.equal(fr.conDatos, true);
  assert.deepEqual(fr.lineas, [], "ya no es una línea de 1 a 3");
  const svg = LT.svgLineaTiempo(mod, { ancho: 900 });
  assert.match(svg, /Clorofila:<\/tspan><tspan[^>]*> alimento en el agua \(baja \/ moderada \/ alta\)<\/tspan>/);
  for (const [nivel, color] of LT.NIVELES_CLOROFILA) {
    assert.match(svg, new RegExp(`<rect[^>]*fill="${color}"><title>Clorofila: ${nivel}</title>`), `banda ${nivel}`);
    assert.match(svg, new RegExp(`fill="${color}" stroke="currentColor"[^>]*/><text[^>]*>${nivel}</text>`), `leyenda ${nivel}`);
  }
  assert.match(svg, /text-anchor="middle" fill="#[0-9A-F]{6}">moderada<\/text>/, "la palabra dentro cuando cabe");
  // En el móvil y con un mes, un día no deja sitio a «moderada»: solo color.
  const estrecho = LT.svgLineaTiempo(LT.construirModelo(LT.horasDeMeses([m], "2026-11-01", "2026-11-30"), { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" }), { ancho: 360 });
  const dentro = (estrecho.match(/text-anchor="middle" fill="#[0-9A-F]{6}">(baja|moderada|alta)<\/text>/g) || []).length;
  assert.ok(dentro < tramos.length, "no se escribe donde no cabe");
});

test("frentes: franja propia en km, al más cercano y al de clorofila", () => {
  const m = mesSintetico("2026-11");
  const mod = LT.construirModelo(LT.horasDeMeses([m], "2026-11-01", "2026-11-30"), { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" });
  const fr = LT.franjasDe(mod).find((f) => f.id === "frentes");
  assert.equal(fr.titulo, "Frentes (km)");
  assert.deepEqual(fr.lineas.map((l) => l[0]), ["frente_km", "frente_clorofila_km"]);
  assert.ok(mod.v.frente_clorofila_km.some(Number.isFinite));
  assert.match(LT.svgLineaTiempo(mod, { ancho: 360 }), /Frentes \(km\):/);
});

test("turbidez en palabras como /prevision: 90 días de la cámara, mínimo 14 lecturas, igual que la matriz", () => {
  const lect = new Map();
  for (let d = 0; d < 40; d++) lect.set(LT.sumarDias("2026-10-01", d), +(0.3 + 0.2 * Math.sin(d * 1.7)).toFixed(2));
  const niveles = LT.nivelesTurbidez(lect);
  assert.equal(niveles.get("2026-10-05"), null, "con menos de 14 lecturas, sin nombre");
  // La misma etiqueta que turbidezDelDia (scripts/aprendizaje/matriz.mjs).
  const serie = [];
  for (const [f, v] of lect) for (let h = 0; h < 24; h++) serie.push({ hora: `${f}T${String(h).padStart(2, "0")}:00`, dia: h === 0 ? { turbidez_sat: v } : { turbidez_sat: v } });
  for (const [f] of lect) {
    const i = serie.findIndex((x) => x.hora === `${f}T12:00`);
    assert.equal(niveles.get(f), turbidezDelDia(serie, i)?.etiqueta ?? null, f);
  }
  assert.ok(new Set(niveles.values()).size >= 3);
  // Los 90 días de antes del periodo cuentan (admin.html los baja aparte).
  const m = mesSintetico("2026-11");
  const horas = LT.horasDeMeses([m], "2026-11-01", "2026-11-07");
  const sin = LT.construirModelo(horas, { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" });
  assert.equal(sin.dias[0].turbidez_nivel, null, "el día 1 sin historial no tiene nombre");
  const previa = LT.turbidezDeMeses([mesSintetico("2026-10")]);
  const con = LT.construirModelo(horas, { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" }, { turbidezPrevia: previa });
  assert.ok(["no turbia", "turbia", "muy turbia"].includes(con.dias[0].turbidez_nivel));
  const svg = LT.svgLineaTiempo(con, { ancho: 900 });
  assert.match(svg, /<title>Turbidez: (no turbia|turbia|muy turbia)<\/title>/);
  assert.match(svg, /comparada con sus 90 días anteriores/);
});

test("mar de fondo: altura gruesa, periodo discontinuo, flechas de dirección y sombra de fondo largo (≥ 11 s, el de la app)", () => {
  const m = mesSintetico("2026-11");
  const mod = LT.construirModelo(LT.horasDeMeses([m], "2026-11-01", "2026-11-30"), { lat: 43.29, lon: -2.17, zona: "Europe/Madrid" });
  assert.ok(mod.v.fondo_dir.every(Number.isFinite));
  assert.equal(mod.v.fondo_tp[5], mod.v.fondo_pico[5], "el periodo de pico manda");
  const fr = LT.franjasDe(mod).find((f) => f.id === "fondo");
  assert.equal(fr.flechas, "fondo_dir");
  assert.equal(LT.FONDO_LARGO_S, 11);
  const largos = LT.tramosSobre(mod.v.fondo_tp, LT.FONDO_LARGO_S);
  assert.ok(largos.length >= 1 && largos.every((t) => mod.v.fondo_tp.slice(t.desde, t.hasta).every((v) => v >= LT.FONDO_LARGO_S)));
  assert.ok(mod.v.fondo_tp.some((v) => v < 10), "también hay tramos cortos sin sombra");
  const svg = LT.svgLineaTiempo(mod, { ancho: 360 });
  // Cabecera en castellano llano, partida en el móvil, con leyenda.
  assert.match(svg, /Mar de fondo:<\/tspan><tspan[^>]*> olas que vienen de lejos/);
  assert.match(svg, /de dónde vienen\)/);
  assert.match(svg, /fondo largo \(≥ 11 s\)/);
  assert.equal((svg.match(/<title>Fondo largo: periodo de 11 s o más<\/title>/g) || []).length, largos.length);
  assert.match(svg, /stroke="#2A9D8F" stroke-width="2.6"/, "altura en línea gruesa");
  assert.match(svg, /stroke="#6FB7AD" stroke-width="1.6" stroke-dasharray="3 2"/, "periodo discontinuo");
  // Flechas del mar de fondo (como en el oleaje), en su color.
  assert.ok((svg.match(/rotate\([\d.]+\)"><path d="[^"]+" stroke="#2A9D8F"/g) || []).length >= 4);
  // Sin el periodo de pico (Canarias), el medio.
  const sinPico = { ...m, vars: { ...m.vars, fondo_pico: m.vars.fondo_pico.map(() => null) } };
  const mod2 = LT.construirModelo(LT.horasDeMeses([sinPico], "2026-11-01", "2026-11-02"), { lat: 28.1, lon: -15.4, zona: "Atlantic/Canary" });
  assert.equal(mod2.v.fondo_tp[3], mod2.v.fondo_periodo[3]);
});

test("cabeceras: se parten para que quepan en el móvil", () => {
  const f = LT.FRANJAS.find((x) => x.id === "fondo");
  const c = LT.lineasCabecera(f, 340);
  assert.ok(c.titulo.length >= 2, "el título largo ocupa dos líneas en el móvil");
  for (const linea of c.titulo) {
    const ancho = linea.reduce((s, t) => s + t.texto.length * LT.LETRA.titulo * (t.negrita ? 0.62 : 0.56), 0);
    assert.ok(ancho <= 340, `línea de ${ancho}`);
  }
  assert.equal(LT.lineasCabecera(f, 2000).titulo.length, 1);
  for (const fr of LT.FRANJAS) assert.ok(fr.titulo && fr.explica !== undefined, fr.id);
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
