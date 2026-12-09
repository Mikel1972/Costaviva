// test/tabla.test.js — vista de tabla (/tabla, 2026-12-09): lógica pura de
// assets/js/tabla.js, el fichero de pueblos de costa y lo que la página
// promete (sin Open-Meteo, sin on*=, atribuciones). Datos INVENTADOS, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as T from "../assets/js/tabla.js";
import { isoLocal } from "../assets/js/regiones.js";
import { factorCamara, horasEntreLocales } from "../functions/_lib/oleaje-camaras.js";
import { PROXY_PERMITIDO } from "../functions/_lib/open-meteo.js";
import { kmASegmento, filtrarCosteros } from "../scripts/pueblos/generar-pueblos-costa.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");

test("columnas: −4 h, cada hora hasta el final de mañana, cada 3 h hasta +7 días", () => {
  const c = T.columnasHoras("2026-12-09T15");
  assert.equal(c[0].hora, "2026-12-09T11:00");
  assert.deepEqual(c.slice(0, 5).map((x) => x.pasada), [true, true, true, true, false]);
  assert.equal(c[4].ahora, true);
  assert.equal(c.filter((x) => x.ahora).length, 1);
  // Hoy y mañana, una por hora.
  const manana = c.filter((x) => x.dia === "2026-12-10");
  assert.equal(manana.length, 24);
  assert.ok(manana.every((x) => x.paso === 1));
  // Después, cada 3 h en punto (00, 03, ...).
  const luego = c.filter((x) => x.dia >= "2026-12-11");
  assert.ok(luego.every((x) => x.paso === 3 && x.h % 3 === 0));
  assert.equal(luego[0].hora, "2026-12-11T00:00");
  assert.equal(c.at(-1).hora, "2026-12-16T15:00");
  // Desde el 4.º día, menos fiable; antes no.
  assert.ok(c.filter((x) => x.diaN >= 3).every((x) => x.menosFiable));
  assert.ok(c.filter((x) => x.diaN < 3).every((x) => !x.menosFiable));
  assert.equal(c.filter((x) => x.nuevoDia).length, 8);
});

test("horas que quedan hoy", () => {
  assert.deepEqual(T.horasRestantesHoy("2026-12-09T21"), ["2026-12-09T21:00", "2026-12-09T22:00", "2026-12-09T23:00"]);
});

test("colores: índice de pesca como NivelIndice, ola según modalidad, sin color en lo neutro", () => {
  assert.equal(T.nivelCelda("indice", 81), "bueno");
  assert.equal(T.nivelCelda("indice", 45), "medio");
  assert.equal(T.nivelCelda("indice", 20), "malo");
  assert.equal(T.nivelCelda("mar", 20), "bueno");
  assert.equal(T.nivelCelda("mar", 80), "malo");
  assert.equal(T.nivelCelda("ola", 1.2, { modalidad: "costa" }), "medio");
  assert.equal(T.nivelCelda("ola", 1.2, { modalidad: "embarcacion" }), "bueno");
  assert.equal(T.nivelCelda("ola", 1.2, { modalidad: "submarina" }), "malo");
  assert.equal(T.nivelCelda("viento", 35), "malo");
  assert.equal(T.nivelCelda("rachas", 32), "medio");
  assert.equal(T.nivelCelda("lluvia", 0), "bueno");
  assert.equal(T.nivelCelda("presion", 1013), null);
  assert.equal(T.nivelCelda("dirOla", 300), null);
  assert.equal(T.nivelCelda("ola", null), null);
  // Mismos cortes que assets/js/nivel-indice.js.
  const ni = leer("assets/js/nivel-indice.js");
  assert.match(ni, /v >= 60 \? "bueno" : v >= 40 \? "medio" : "malo"/);
  assert.match(ni, /v < 34 \? "bueno" : v < 67 \? "medio" : "malo"/);
});

test("copias literales: factorCamara igual que functions/, indiceMar igual que index.html", () => {
  for (const [c, h, p, d] of [[1.4, 0, 1, 18], [0.6, 5, 0.5, 18], [2, -20, 1, 18], [NaN, 2, 1, 18]]) assert.equal(T.factorCamara(c, h, p, d), factorCamara(c, h, p, d));
  assert.equal(T.horasEntreLocales("2026-12-09T10:00", "2026-12-09T13:00"), horasEntreLocales("2026-12-09T10:00", "2026-12-09T13:00"));
  const idx = leer("index.html");
  for (const trozo of ["Math.min(alturaMedia / 1.2, 1)", "Math.min(s.viento / 30, 1)", "alturaNorm * 40 + vientoNorm * 35 + factorOposicion * 25", "(((gradOla - gradViento + 540) % 360) - 180)"]) {
    assert.ok(idx.includes(trozo), `index.html cambió indiceMar(): ${trozo}`);
  }
  assert.equal(T.indiceMar(1.2, 30, 0, 180), 100);
  assert.equal(T.indiceMar(0, 0, 0, 0), 0);
  assert.equal(T.indiceMar(null, 10, 0, 0), null);
});

const BOYAS = {
  _generado: "x",
  "Bilbao-coast-buoy": { nombre: "Bilbao II", lat: 43.4, lon: -3.1, serie: [{ hora: "2026-12-09T09:00:00Z", hs: 0.6, dir: 330, tp: 9, temp: 14.9 }, { hora: "2026-12-09T10:00:00Z", hs: 0.7, dir: 331, tp: 10, temp: 14.9 }], ultima: { hora: "2026-12-09T10:00:00Z", hs: 0.7 } },
  "Lejana-buoy": { nombre: "Lejana", lat: 45, lon: -3, serie: [], ultima: { hora: "2026-12-09T10:00:00Z", hs: 2 } },
  "Vieja-buoy": { nombre: "Vieja", lat: 43.38, lon: -2.9, serie: [], ultima: { hora: "2026-12-09T01:00:00Z", hs: 2 } },
};
const AHORA = Date.parse("2026-12-09T11:30:00Z");

test("medido / estimado: solo spots públicos con boya, cámara o radar reciente y cerca", () => {
  const getxo = { tipo: "spot", lat: 43.35, lon: -3.01 };
  const b = T.boyaCercana(BOYAS, getxo, { ahoraMs: AHORA });
  assert.equal(b.nombre, "Bilbao II");
  assert.ok(b.km < 40);
  assert.deepEqual(T.clasificarLugar(getxo, { boya: b }), { tipo: "medido", fuentes: ["boya"] });
  // La vieja (más de 4 h) no cuenta aunque esté más cerca; la lejana tampoco.
  assert.equal(T.boyaCercana({ v: BOYAS["Vieja-buoy"], l: BOYAS["Lejana-buoy"] }, getxo, { ahoraMs: AHORA }), null);
  // Pueblos y puntos propios: siempre estimados, aunque haya boya.
  assert.equal(T.clasificarLugar({ tipo: "pueblo" }, { boya: b }).tipo, "estimado");
  assert.equal(T.clasificarLugar({ tipo: "propio" }, { boya: b, camara: {} }).tipo, "estimado");
  assert.equal(T.clasificarLugar(getxo, {}).tipo, "estimado");
  // Cámara: solo con lectura de ≤ 12 h.
  assert.ok(T.camaraReciente({ fecha: "2026-12-09T08:00:00Z" }, { ahoraMs: AHORA }));
  assert.equal(T.camaraReciente({ fecha: "2026-12-08T08:00:00Z" }, { ahoraMs: AHORA }), null);
});

test("pasado: solo lo medido, nunca el modelo; futuro: el modelo", () => {
  const zona = "Europe/Madrid";
  const b = T.boyaCercana(BOYAS, { lat: 43.35, lon: -3.01 }, { ahoraMs: AHORA });
  const medidas = T.medidasPasadas({ boya: b, zona, isoLocal });
  // 09:00Z y 10:00Z son las 10:00 y las 11:00 en Madrid.
  assert.equal(medidas["2026-12-09T10:00"].olaAbierto, 0.6);
  assert.equal(medidas["2026-12-09T11:00"].tempAgua, 14.9);
  assert.equal(medidas["2026-12-09T11:00"].fuente.boya, "Bilbao II");
  const horas = [];
  for (let h = 0; h < 24 * 9; h++) {
    const d = new Date(Date.UTC(2026, 11, 8) + h * 3600e3).toISOString().slice(0, 13);
    horas.push({ hora: `${d}:00`, ola: 1, olaMarAbierto: 1.5, periodo: 8, dirOla: 300, viento: 10, vientoDir: 200, rachas: h % 5, presion: 1010 + (h % 7), lluvia: 0.5, nivelMar: Math.sin(h / 2), tempAgua: 15 });
  }
  const cols = T.columnasHoras("2026-12-09T12");
  const cel = T.celdas(cols, horas, { medidas, notas: { "2026-12-09T12:00": { nota: 72, especie: "Lubina" } } });
  // 08:00 y 09:00 (pasadas, sin medida): vacías del todo.
  assert.equal(cel[0].hora, "2026-12-09T08:00");
  assert.equal(cel[0].ola, undefined);
  assert.equal(cel[0].viento, undefined);
  assert.equal(cel[0].medido, false);
  // 10:00 pasada con boya: solo lo de la boya (nada de viento del modelo).
  assert.equal(cel[2].olaAbierto, 0.6);
  assert.equal(cel[2].viento, undefined);
  assert.equal(cel[2].ola, undefined);
  // Ahora: el modelo y la nota.
  assert.equal(cel[4].ahora, undefined);
  assert.equal(cel[4].ola, 1);
  assert.equal(cel[4].indice, 72);
  assert.equal(cel[4].especie, "Lubina");
  // Columna de 3 h: lluvia sumada y racha máxima.
  const k = cols.findIndex((c) => c.paso === 3);
  assert.equal(cel[k].lluvia, 1.5);
  assert.equal(cel[k].rachas, Math.max(...horas.filter((h) => h.hora >= cols[k].hora).slice(0, 3).map((h) => h.rachas)));
  // Marea: marcas de pleamar o bajamar en algún sitio.
  assert.ok(cel.some((c) => c.mareaMarca === "pleamar") && cel.some((c) => c.mareaMarca === "bajamar"));
});

test("mejor ventana del día: tramo seguido bueno; si no hay, la mejor hora", () => {
  const n = (h, nota) => ({ hora: `2026-12-09T${String(h).padStart(2, "0")}:00`, nota });
  const notas = [n(15, 50), n(16, 58), n(17, 70), n(18, 81), n(19, 79), n(20, 75), n(21, 60), n(22, 40)];
  assert.deepEqual(T.mejorVentana(notas), { desde: "18", hasta: "21", nota: 81, buena: true });
  assert.deepEqual(T.mejorVentana([n(10, 30), n(11, 52), n(12, 41)]), { desde: "11", hasta: "12", nota: 52, buena: false });
  assert.equal(T.mejorVentana([n(10, null)]), null);
});

test("lista: cerca de ti (sin pueblos pegados a un spot), favoritos y propios", () => {
  const spots = [{ id: "getxo", tipo: "spot", nombre: "Getxo", lat: 43.35, lon: -3.01 }, { id: "lejos", tipo: "spot", nombre: "Lejos", lat: 36.5, lon: -6.3 }];
  const pueblos = T.lugaresDePueblos({ pueblos: [["Getxo", 43.352, -3.012, "ES"], ["Plentzia", 43.41, -2.95, "ES"], ["Malo", null, 1, "ES"]] });
  assert.equal(pueblos.length, 2);
  const propios = [{ id: "u1", tipo: "propio", nombre: "Mi punto 1", lat: 43.0, lon: -9.0 }];
  const l = T.lugaresLista({ centro: { lat: 43.36, lon: -3.0 }, spots, pueblos, propios, favoritos: new Set(["lejos"]) });
  assert.deepEqual(l.map((x) => x.id), ["lejos", "u1", "getxo", "pueblo:ES:43.41,-2.95"]);
  assert.ok(l.find((x) => x.id === "lejos").motivos.has("favorito"));
  // Sin ubicación: solo favoritos y propios.
  assert.deepEqual(T.lugaresLista({ spots, pueblos, propios, favoritos: new Set() }).map((x) => x.id), ["u1"]);
});

test("variables: por defecto, lo guardado manda, ids viejos fuera, JSON roto = por defecto", () => {
  const def = T.variablesActivas(null);
  assert.equal(def.indice, true);
  assert.equal(def.nubes, false);
  const g = T.variablesActivas(JSON.stringify({ indice: false, nubes: true, viejo: true }));
  assert.equal(g.indice, false);
  assert.equal(g.nubes, true);
  assert.equal("viejo" in g, false);
  assert.deepEqual(T.variablesActivas("{roto"), def);
});

test("pueblos de costa: fichero compacto con los tres países y el generador sin red", () => {
  const p = JSON.parse(leer("assets/datos/pueblos-costa.json"));
  assert.deepEqual(p.columnas, ["nombre", "lat", "lon", "pais"]);
  assert.match(p.atribucion, /GeoNames/);
  assert.match(p.atribucion, /OpenStreetMap/);
  for (const cc of ["ES", "PT", "NZ"]) assert.ok(p.pueblos.filter((x) => x[3] === cc).length > 200, cc);
  for (const n of ["Lekeitio", "Bermeo", "Peniche", "Kaikoura"]) assert.ok(p.pueblos.some((x) => x[0] === n), n);
  // Nada de interior (Madrid, Sevilla capital).
  assert.ok(!p.pueblos.some((x) => x[0] === "Madrid"));
  assert.ok(leer("assets/datos/pueblos-costa.json").length < 200_000, "que siga siendo ligero");
  // Generador: distancia a la costa y filtro.
  assert.ok(Math.abs(kmASegmento(43, -3, [-3.01, 42.9, -3.01, 43.1]) - 0.81) < 0.05);
  const idx = { m: new Map([["-30,430", [[-3.01, 42.9, -3.01, 43.1]]]]), celda: 0.1 };
  const lineas = ["1\tCerca\tCerca\t\t43.0\t-3.0\tP\tPPL", "2\tLejos\tLejos\t\t43.0\t-2.5\tP\tPPL", "3\tBarrio\tBarrio\t\t43.0\t-3.0\tP\tPPLX"];
  assert.deepEqual(filtrarCosteros(lineas, idx, { cc: "ES" }), [["Cerca", 43, -3, "ES"]]);
});

test("página: sin Open-Meteo, sin on*=, solo variables del proxy y atribuciones", () => {
  const html = leer("tabla.html"), js = leer("assets/js/tabla-vista.js");
  for (const s of [html, js, leer("assets/js/tabla.js")]) assert.doesNotMatch(s, /open-meteo\.com/i);
  assert.doesNotMatch(html, /\son[a-z]{3,}\s*=\s*["'`]/i);
  assert.match(js, /window\.pedirMeteo\(/);
  // Cada lista de variables cabe en el proxy (≤ 10 y todas admitidas).
  for (const [nombre, api] of [["MARINO", "marine"], ["MARINO_SIN_CORRIENTE", "marine"], ["MARINO_BASICO", "marine"], ["ATMOSFERA", "forecast"], ["ATMOSFERA_BASICA", "forecast"]]) {
    const m = js.match(new RegExp(`const ${nombre} = (\\[[^\\]]*\\])`));
    const vars = m ? JSON.parse(m[1]) : (nombre === "MARINO_SIN_CORRIENTE" ? JSON.parse(js.match(/const MARINO = (\[[^\]]*\])/)[1]).filter((v) => !v.startsWith("ocean_current")) : null);
    assert.ok(vars && vars.length <= 10, nombre);
    for (const v of vars) assert.ok(PROXY_PERMITIDO[api].hourly.has(v), `${nombre}: ${v}`);
  }
  assert.match(html, /MET Norway/);
  assert.match(html, /ECMWF Open Data/);
  assert.match(html, /Generated using E\.U\. Copernicus Marine Service Information/);
  assert.match(html, /10\.48670\/moi-00043/);
  assert.match(html, /GeoNames/);
  // Puntos nuevos: solo con GPS o tocando el mapa (sin coordenadas escritas).
  assert.doesNotMatch(html, /type="number"/);
  assert.match(js, /btnGuardarPunto"\)\.disabled = false/);
});
