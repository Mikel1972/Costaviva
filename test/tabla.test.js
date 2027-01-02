// test/tabla.test.js — vista de tabla (/tabla, 2026-12-09): lógica pura de
// assets/js/tabla.js, el fichero de pueblos de costa y lo que la página
// promete (sin Open-Meteo, sin on*=, atribuciones). Datos INVENTADOS, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as T from "../assets/js/tabla.js";
import { AGUA_CAMARAS_VISIBLE } from "../assets/js/agua-camaras.js";
import { isoLocal } from "../assets/js/regiones.js";
import { factorCamara, horasEntreLocales } from "../functions/_lib/oleaje-camaras.js";
import { PROXY_PERMITIDO } from "../functions/_lib/proxy-meteo.js";
import * as ESC from "../assets/js/tabla-escalas.js";
import { PERIODO_LARGO_S } from "../assets/js/mar-de-fondo.js";
import { CONFIG_PLAN } from "../assets/js/planificador.js";
import { filtrarCosteros } from "../scripts/pueblos/generar-pueblos-costa.mjs";
import { calcularMarAbierto, valorEn, mascaraGruesa, KM_PUEBLO } from "../scripts/pueblos/mar-abierto.mjs";
import { enMarAbierto, fuenteDeDatos } from "../assets/js/mar-abierto.js";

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
  // Sin «menos fiable» (Mikel, 2026-12-09): todo lo de después es predicción.
  assert.ok(c.every((x) => !("menosFiable" in x)));
  assert.equal(c.filter((x) => x.nuevoDia).length, 8);
});

test("horas que quedan hoy", () => {
  assert.deepEqual(T.horasRestantesHoy("2026-12-09T21"), ["2026-12-09T21:00", "2026-12-09T22:00", "2026-12-09T23:00"]);
});

test("colores: índice de pesca como NivelIndice, ola según modalidad, sin color en lo neutro", () => {
  assert.equal(T.nivelCelda("indice", 81), "bueno");
  assert.equal(T.nivelCelda("indice", 45), "medio");
  assert.equal(T.nivelCelda("indice", 20), "malo");
  // Índice de mar (2026-12-23): más alto = mejor, 4 niveles [20, 50, 80].
  assert.equal(T.nivelCelda("mar", 85), "bueno");
  assert.equal(T.nivelCelda("mar", 80), "bueno");
  assert.equal(T.nivelCelda("mar", 60), "medio");
  assert.equal(T.nivelCelda("mar", 30), "malo");
  assert.equal(T.nivelCelda("mar", 10), "nosalgas");
  assert.equal(T.nivelCelda("ola", 1.2, { modalidad: "costa" }), "bueno");
  assert.equal(T.nivelCelda("ola", 1.2, { modalidad: "embarcacion" }), "medio");
  assert.equal(T.nivelCelda("ola", 1.6, { modalidad: "submarina" }), "malo");
  assert.equal(T.nivelCelda("viento", 35), "malo");
  assert.equal(T.nivelCelda("rachas", 32), "medio");
  assert.equal(T.nivelCelda("lluvia", 0), "bueno");
  assert.equal(T.nivelCelda("presion", 1013), null);
  assert.equal(T.nivelCelda("dirOla", 300), null);
  assert.equal(T.nivelCelda("ola", null), null);
  // Mismos cortes que assets/js/nivel-indice.js.
  const ni = leer("assets/js/nivel-indice.js");
  assert.match(ni, /v >= 60 \? "bueno" : v >= 40 \? "medio" : "malo"/);
  assert.match(ni, /var CORTES_MAR = \[20, 50, 80\];/);
  assert.deepEqual(ESC.ESCALAS.mar.cortes, [20, 50, 80]);
  assert.equal(ESC.ESCALAS.mar.tipo, "semaforo4");
});

test("copias literales: factorCamara igual que functions/; el índice de mar, de assets/js/indice-mar.js", () => {
  for (const [c, h, p, d] of [[1.4, 0, 1, 18], [0.6, 5, 0.5, 18], [2, -20, 1, 18], [NaN, 2, 1, 18]]) assert.equal(T.factorCamara(c, h, p, d), factorCamara(c, h, p, d));
  assert.equal(T.horasEntreLocales("2026-12-09T10:00", "2026-12-09T13:00"), horasEntreLocales("2026-12-09T10:00", "2026-12-09T13:00"));
  assert.match(leer("assets/js/tabla.js"), /import "\.\/indice-mar\.js";/);
  assert.doesNotMatch(leer("assets/js/tabla.js"), /1 - Math\.cos/, "sin copia de la fórmula");
  // Sopelana 25/12: 0,6 m en la orilla y 7 km/h → más de 90.
  assert.ok(T.indiceMar({ ola: 0.6, olaMarAbierto: 1.55, periodo: 13, fondoAltura: 1.2, fondoPeriodo: 16, viento: 7, dirOla: 315, vientoDir: 157.5 }) > 90);
  // Fuera de calibración (orillaFiable false): cuenta el mar abierto.
  const temporal = { ola: 2.7, olaMarAbierto: 7.45, orillaFiable: false, periodo: 15, fondoAltura: 6, fondoPeriodo: 19, viento: 20, dirOla: 315, vientoDir: 292.5 };
  assert.equal(T.indiceMar(temporal), 0);
  assert.ok(T.indiceMar({ ...temporal, orillaFiable: true }) > 0);
  assert.equal(T.indiceMar({ ola: 0, viento: 0 }), 100);
  assert.equal(T.indiceMar({ ola: null, viento: 10 }), null);
  assert.equal(T.indiceMar(null), null);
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

test("pasado: lo medido manda y lo demás es el modelo (marcado); futuro: el modelo", () => {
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
  // 08:00 y 09:00 (pasadas, sin medida): el modelo, marcado como tal.
  assert.equal(cel[0].hora, "2026-12-09T08:00");
  assert.equal(cel[0].ola, 1);
  assert.equal(cel[0].viento, 10);
  assert.equal(cel[0].medido, false);
  assert.equal(cel[0].pasadoModelo, true);
  assert.deepEqual(cel[0].medidos, []);
  // 10:00 pasada con boya: lo de la boya manda; el resto, del modelo.
  assert.equal(cel[2].olaAbierto, 0.6);
  assert.ok(cel[2].medidos.includes("olaAbierto"));
  assert.ok(!cel[2].medidos.includes("viento"));
  assert.equal(cel[2].viento, 10);
  assert.equal(cel[2].ola, 1);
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

// Caso real (Mikel, 2026-12-09): «Tienen que ser pueblos con costa. Asua,
// Astrabudua… no tienen.» La ría de Bilbao no es mar abierto.
test("pueblos de costa en Bizkaia: los de mar abierto sí, los de la ría de Bilbao no", () => {
  const p = JSON.parse(leer("assets/datos/pueblos-costa.json")).pueblos.filter((x) => x[3] === "ES" && x[1] > 43.2 && x[1] < 43.5 && x[2] > -3.3 && x[2] < -2.3);
  const nombres = new Set(p.map((x) => x[0]));
  for (const n of ["Getxo", "Santurtzi", "Zierbena", "Sopela", "Barrika", "Plentzia", "Gorliz", "Armintza", "Lemoiz", "Bakio", "Bermeo", "Mundaka", "Elantxobe", "Lekeitio", "Ondarroa"]) assert.ok(nombres.has(n), `falta ${n}`);
  // Portugalete (boca de la ría, a ~3 km del agua ancha del Abra): fuera por la regla.
  for (const n of ["Barakaldo", "Sestao", "Asua", "Astrabudua", "Erandio", "Galindo-Salcedillo", "Arriaga", "Bilbao", "Leioa", "Portugalete"]) assert.ok(!nombres.has(n), `sobra ${n}`);
  // Otras decisiones: estuario del Tajo fuera; Rías Baixas, Manukau y Waitematā exterior dentro.
  // Barakaldo, Bilbao y Lisboa fuera aunque sean grandes (ría o estuario).
  const todos = JSON.parse(leer("assets/datos/pueblos-costa.json")).pueblos;
  const hay = (n, cc) => todos.some((x) => x[0] === n && x[3] === cc);
  for (const n of ["Baiona", "Vigo", "Moaña", "Bueu", "Sanxenxo", "Cascais", "Oeiras", "Trafaria", "Devonport", "Takapuna", "Mission Bay", "Huia"]) assert.ok(hay(n, n.match(/^(Baiona|Vigo|Moaña|Bueu|Sanxenxo)$/) ? "ES" : n.match(/^(Cascais|Oeiras|Trafaria)$/) ? "PT" : "NZ"), `falta ${n}`);
  // Ciudades con frente de mar abierto (CIUDADES_FRENTE_MAR): en su playa, no en su centro.
  for (const [n, cc] of [["Barcelona", "ES"], ["Valencia", "ES"], ["Porto", "PT"], ["Vila Nova de Gaia", "PT"], ["Ferrol", "ES"], ["Viveiro", "ES"], ["Auckland", "NZ"], ["Málaga", "ES"], ["Cadiz", "ES"], ["Alicante", "ES"], ["Gijón", "ES"], ["A Coruña", "ES"], ["Donostia / San Sebastián", "ES"], ["Las Palmas de Gran Canaria", "ES"], ["Santa Cruz de Tenerife", "ES"], ["Matosinhos", "PT"]]) assert.ok(hay(n, cc), `falta ${n}`);
  const bcn = todos.find((x) => x[0] === "Barcelona" && x[3] === "ES");
  assert.ok(Math.abs(bcn[1] - 41.378) < 0.01 && Math.abs(bcn[2] - 2.192) < 0.01, "Barcelona en la Barceloneta");
  for (const [n, cc] of [["Barakaldo", "ES"], ["Bilbao", "ES"], ["Lisbon", "PT"], ["Barreiro", "PT"], ["Montijo", "PT"], ["Alcochete", "PT"], ["Almada", "PT"], ["Aveiro", "PT"], ["Mugardos", "ES"], ["Redondela", "ES"], ["Los Alcázares", "ES"]]) assert.ok(!todos.some((x) => x[0] === n && x[3] === cc && !(n === "Almada" && x[1] > 38.8)), `sobra ${n}`);
});

test("mar abierto: una ría estrecha no es mar; una bahía ancha sí (geometría de juguete)", () => {
  // Tierra: franja al sur de 43,40 con una ría de ~400 m hacia el sur y una
  // bahía de ~4 km. Mar abierto al norte.
  const anillo = [[-3.2, 43.2], [-3.2, 43.4], [-3.1, 43.4], [-3.1, 43.35], [-3.05, 43.35], [-3.05, 43.4], [-3.0025, 43.4], [-3.0025, 43.25], [-2.9975, 43.25], [-2.9975, 43.4], [-2.8, 43.4], [-2.8, 43.2], [-3.2, 43.2]];
  const geo = { features: [{ geometry: { type: "Polygon", coordinates: [anillo] } }, { geometry: { type: "Polygon", coordinates: [[[-3.2, 43.6], [-3.199, 43.6], [-3.199, 43.599], [-3.2, 43.6]]] } }, { geometry: { type: "Polygon", coordinates: [[[-2.8, 43.6], [-2.801, 43.6], [-2.801, 43.599], [-2.8, 43.6]]] } }] };
  const res = calcularMarAbierto(geo, { estuarios: [] });
  assert.ok(valorEn(res, 43.5, -3.0) === 0, "mar al norte");
  assert.ok(valorEn(res, 43.37, -3.075) === 0, "la bahía de 4 km es mar abierto");
  assert.ok(valorEn(res, 43.3, -3.0) > KM_PUEBLO, "la ría estrecha, no");
  assert.ok(valorEn(res, 43.3, -2.99) > KM_PUEBLO, "ni su orilla");
  assert.ok(valorEn(res, 43.39, -2.95) <= KM_PUEBLO, "la orilla del mar, sí");
  const m = { regiones: { x: mascaraGruesa(res) } };
  assert.equal(enMarAbierto(m, 43.3, -3.0), false);
  assert.equal(enMarAbierto(m, 43.5, -3.0), true);
  assert.equal(enMarAbierto(m, 10, 10), null, "fuera de la máscara: sin opinión");
});

// Mikel (2026-12-09): «Debiera dejar marcar un spot en otro punto, como la
// ría de Bilbao hasta donde se pesca, pero a efectos de mostrar datos, el
// pueblo costero le debiera valer.»
test("puntos propios: en la ría de Bilbao, datos del pueblo de costa; frente a Armintza, los suyos", () => {
  const mascara = JSON.parse(leer("assets/datos/mar-abierto.json"));
  const pueblos = T.lugaresDePueblos(JSON.parse(leer("assets/datos/pueblos-costa.json")));
  const ria = { id: "u1", tipo: "propio", nombre: "Ría", lat: 43.3, lon: -2.99 };
  const armintza = { id: "u2", tipo: "propio", nombre: "Armintza", lat: 43.445, lon: -2.9 };
  const f = fuenteDeDatos(ria, { mascara, pueblos });
  assert.ok(f && /^(Getxo|Santurtzi)$/.test(f.nombre), JSON.stringify(f));
  assert.ok(f.km > 4 && f.km < 7);
  assert.equal(fuenteDeDatos(armintza, { mascara, pueblos }), null);
  const [a, b, c] = T.conFuenteDeDatos([ria, armintza, { id: "x", tipo: "pueblo", lat: 43.3, lon: -2.99 }], { mascara, pueblos, spots: [{ id: "getxo", tipo: "spot", nombre: "Getxo", lat: 43.3443, lon: -3.0128 }] });
  assert.equal(a.datosDe.nombre, "Getxo");
  assert.equal(a.datosDe.lugar.id, "getxo");
  assert.equal("datosDe" in b, false);
  assert.equal("datosDe" in c, false, "solo puntos de usuario");
  // Sin máscara (no cargó): sus propios datos.
  assert.equal("datosDe" in T.conFuenteDeDatos([{ ...ria, datosDe: f }], { mascara: null })[0], false);
  // Mismo criterio que los pueblos: Barakaldo y Bilbao fuera, Bakio dentro; NZ con longitud negativa (Chatham).
  assert.equal(enMarAbierto(mascara, 43.263, -2.925), false);
  assert.equal(enMarAbierto(mascara, 43.43, -2.81), true);
  assert.equal(enMarAbierto(mascara, -36.85, 174.83), true, "Mission Bay (Waitematā)");
  assert.equal(enMarAbierto(mascara, 38.663, -9.072), false, "Barreiro (Tajo)");
  assert.equal(typeof enMarAbierto(mascara, -43.95, -176.56), "boolean");
  assert.ok(leer("assets/datos/mar-abierto.json").length < 200_000, "ligera");
});

test("«📷 cámara en vivo»: la regla del punto verde del mapa, y una fila vieja no cuenta", () => {
  const ahora = Date.parse("2026-12-09T12:00:00Z");
  const ok = { sinSenal: false, motivo: "ok", comprobadoEn: "2026-12-09T11:40:00Z" };
  assert.equal(T.camaraEnVivo("bakio", { bakio: ok }, { ahoraMs: ahora }), true);
  assert.equal(T.camaraEnVivo("bakio", { bakio: { ...ok, sinSenal: true } }, { ahoraMs: ahora }), false);
  assert.equal(T.camaraEnVivo("sonbou", { sonbou: { ...ok, comprobadoEn: "2026-10-01T00:00:00Z" } }, { ahoraMs: ahora }), false, "cámara retirada: el robot ya no la comprueba");
  assert.equal(T.camaraEnVivo("bakio", {}, { ahoraMs: ahora }), false, "sin estado de las cámaras: nada");
  assert.equal(T.camaraEnVivo(null, { bakio: ok }), false);
});

test("sin «medido» ni «estimado» a la vista: ni sellos ni leyenda ni borde distinto", () => {
  const html = leer("tabla.html"), js = leer("assets/js/tabla-vista.js");
  assert.doesNotMatch(html, /leyenda-tipos|sello\.medido|sello\.estimado|lugar\.estimado|tabla\.medido"|tabla\.estimado"/);
  assert.doesNotMatch(js, /textoSello|sello medido|sello estimado/);
  assert.match(js, /tabla\.camara_vivo/);
  // Cabecera: la marca, no «Tabla» dos veces.
  assert.match(html, /<h1 class="logotipo">Costaviva<\/h1>/);
  for (const idioma of ["es", "en", "pt"]) {
    const d = leer(`assets/i18n/${idioma}.js`);
    for (const k of ["tabla.camara_vivo", "tabla.datos_de", "tabla.info_datos_de"]) assert.match(d, new RegExp(`"${k}":`), `${idioma} ${k}`);
    for (const k of ["tabla.medido", "tabla.estimado", "tabla.titulo"]) assert.doesNotMatch(d, new RegExp(`"${k}":`), `${idioma} ${k}`);
  }
});

test("variables: por defecto, lo guardado manda, ids viejos fuera, JSON roto = por defecto", () => {
  const def = T.variablesActivas(null);
  assert.equal(def.indice, true);
  assert.equal(def.fondoPeriodo, false);
  // Filas principales encendidas por defecto (Mikel, 2026-12-09: «hay muchas celdas vacías»).
  for (const k of ["ola", "periodo", "fondo", "viento", "rachas", "tempAgua", "marea", "presion", "lluvia", "nubes", "tempAire", "sol", "luna"]) assert.equal(def[k], true, k);
  const g = T.variablesActivas(JSON.stringify({ indice: false, fondoPeriodo: true, viejo: true }));
  assert.equal(g.indice, false);
  assert.equal(g.fondoPeriodo, true);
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
  // Generador: filtro por distancia al mar abierto; barrios (PPLX) solo en primera línea.
  const kmMar = (lat, lon) => (lon === -3 ? 0.5 : lon === -3.01 ? 1.5 : 9);
  const lineas = ["1\tCerca\tCerca\t\t43.0\t-3.0\tP\tPPL", "2\tLejos\tLejos\t\t43.0\t-2.5\tP\tPPL", "3\tBarrio\tBarrio\t\t43.0\t-3.0\tP\tPPLX",
    "4\tBarrio2\tBarrio2\t\t43.0\t-3.01\tP\tPPLX", "5\tAbandonado\tAbandonado\t\t43.0\t-3.0\tP\tPPLQ"];
  assert.deepEqual(filtrarCosteros(lineas, kmMar, { cc: "ES" }), [["Cerca", 43, -3, "ES"], ["Barrio", 43, -3, "ES"]]);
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

test("móvil: primero la tabla, salvo enlaces al mapa, escritorio, robots o si eligió el mapa", async () => {
  await import("../assets/js/vista-inicio.js");
  const V = globalThis.VistaInicio;
  const base = { conSesion: true, ruta: "/", search: "", hash: "", movil: true, elegida: null };
  assert.equal(V.debeIrATabla(base), true);
  assert.equal(V.debeIrATabla({ ...base, ruta: "/index.html" }), true);
  assert.equal(V.debeIrATabla({ ...base, elegida: "tabla" }), true);
  assert.equal(V.debeIrATabla({ ...base, elegida: "mapa" }), false);
  assert.equal(V.debeIrATabla({ ...base, movil: false }), false);
  assert.equal(V.debeIrATabla({ ...base, conSesion: false }), false);
  assert.equal(V.debeIrATabla({ ...base, robot: true }), false);
  assert.equal(V.debeIrATabla({ ...base, search: "?region=nz" }), false);
  assert.equal(V.debeIrATabla({ ...base, hash: "#bakio" }), false);
  assert.equal(V.debeIrATabla({ ...base, ruta: "/mareas/bakio" }), false);
  // index.html aplica la misma regla en su primer <script>, antes del mapa,
  // y después de mirar los robots.
  const idx = leer("index.html");
  const sinSesion = idx.match(/<script id="sin-sesion">([\s\S]*?)<\/script>/)[1];
  assert.ok(sinSesion.indexOf("bot|crawl") < sinSesion.indexOf('location.replace("/tabla")'));
  for (const trozo of [V.MOVIL, V.CLAVE, "!location.search && !location.hash", '!== "mapa"']) assert.ok(sinSesion.includes(trozo), trozo);
  // Píldora «Tabla» del menú inferior en todas las páginas con menú, y el CSS que la enseña solo en el móvil.
  for (const p of ["index.html", "diario.html", "alarma.html", "grupos.html", "tabla.html"]) {
    const s = leer(p);
    assert.match(s, /<a href="\/tabla" class="solo-movil[^"]*" data-vista-inicio="tabla">/, p);
    assert.match(s, /<a href="\/" class="solo-pc/, p);
    assert.match(s, /<script src="\/assets\/js\/vista-inicio\.js"><\/script>/, p);
  }
  const css = leer("assets/css/costaviva.css");
  assert.match(css, /max-width: 720px\) \{ \.tabs-nav a\.solo-pc \{ display: none; \} \}/);
  assert.match(css, /min-width: 721px\) \{ \.tabs-nav a\.solo-movil \{ display: none; \} \}/);
  assert.match(leer("tabla.html"), /<a href="\/" data-vista-inicio="mapa"/);
});

test("lista y filas del día: campos por defecto, río con caudal real, turbidez de hoy o ayer", () => {
  const c = T.camposLista(null);
  for (const k of ["indice", "ventana", "ola", "fondo", "viento", "tempAgua"]) assert.equal(c[k], true, k);
  assert.equal(c.clorofila, false);
  assert.equal(T.camposLista('{"clorofila":true,"ola":false}').clorofila, true);
  assert.equal(T.camposLista('{"clorofila":true,"ola":false}').ola, false);
  for (const id of ["clorofila", "frentes", "rio", "aguaNormal", "coefMarea", "solunar", "luna"]) assert.ok(T.VARIABLES.some((v) => v.id === id), id);
  // «Agua (cámara)»: solo con el interruptor (assets/js/agua-camaras.js).
  assert.equal(T.VARIABLES.some((v) => v.id === "turbidez"), AGUA_CAMARAS_VISIBLE);
  assert.equal(T.CAMPOS_LISTA.some((v) => v.id === "turbidez"), AGUA_CAMARAS_VISIBLE);
  const rios = [{ rio: "Sella", spotCosta: "ribadesella", puntos: [{ lat: 43.3, lon: -5.1, slugCaudal: "sella" }, { lat: 43.46, lon: -5.06 }] }];
  const caudales = { sella: { caudal: 500, umbralBajo: 438, umbralAlto: 885, estacion: "Arriondas" } };
  // 500 m³/s pasa el aviso oficial del Sella (438, amarillo del SAIH): riada
  // (caudal-nivel.js); frente al diciembre normal (CEDEX, ~46 m³/s), 11 veces.
  const DIC = { fecha: "2026-12-23" };
  assert.deepEqual(T.rioDeLugar(rios, caudales, { id: "ribadesella", lat: 43.46, lon: -5.06 }, 8, DIC), { rio: "Sella", caudal: 500, nivel: "alto", grado: "riada", veces_base: 10.95, km: 0, estacion: "Arriondas", umbralAlto: 885, umbralOficial: 438 });
  const normal = T.rioDeLugar(rios, { sella: { caudal: 40, umbralBajo: 438, umbralAlto: 885 } }, { id: "ribadesella", lat: 43.46, lon: -5.06 }, 8, DIC);
  assert.equal(normal.nivel, "normal");
  assert.equal(normal.umbralOficial, null);
  assert.equal(T.rioDeLugar(rios, caudales, { id: "x", lat: 43.47, lon: -5.0 }).nivel, "alto");
  assert.equal(T.rioDeLugar(rios, caudales, { id: "x", lat: 44, lon: -5 }), null);
  assert.equal(T.rioDeLugar(rios, {}, { id: "ribadesella", lat: 43.46, lon: -5.06 }), null);
  assert.equal(T.turbidezVigente({ etiqueta: "no turbia", actualizado: "2026-12-08" }, "2026-12-09").etiqueta, "no turbia");
  assert.equal(T.turbidezVigente({ etiqueta: "no turbia", actualizado: "2026-12-05" }, "2026-12-09"), null);
  assert.equal(T.nivelCelda("turbidez", "muy turbia", { modalidad: "submarina" }), "malo");
  assert.equal(T.nivelCelda("rio", "alto"), "malo");
  // Lo del día solo en la columna de «ahora».
  const cols = T.columnasHoras("2026-12-09T12");
  const horas = cols.map((x) => ({ hora: x.hora, ola: 1 }));
  const cel = T.celdas(cols, horas, { diarios: { clorofila: { v: 0.4 } } });
  // Lo del día, en todas las columnas de hoy (también las pasadas) y en ninguna de mañana.
  assert.deepEqual(cel.filter((x) => x.clorofila).map((x) => x.hora), cols.filter((x) => x.diaN === 0).map((x) => x.hora));
});

test("buscador: sin tildes ni mayúsculas, empieza por > contiene, spots antes que pueblos, con distancia", () => {
  const pueblos = T.lugaresDePueblos(JSON.parse(leer("assets/datos/pueblos-costa.json")));
  const lugares = [{ id: "santona", tipo: "spot", nombre: "Santoña", lat: 43.44, lon: -3.46 }, { id: "u1", tipo: "propio", nombre: "Mi punto Lemoiz", lat: 43.43, lon: -2.88 }, ...pueblos];
  const r = T.buscarLugares("santona", lugares, { centro: { lat: 43.4, lon: -3.4 } });
  assert.equal(r[0].id, "santona");
  assert.ok(Number.isFinite(r[0].km));
  const lem = T.buscarLugares("LEMOIZ", lugares);
  assert.ok(lem.some((x) => x.tipo === "propio"));
  assert.ok(lem.some((x) => x.tipo === "pueblo" && x.nombre === "Lemoiz"), "Lemoiz está en pueblos-costa.json");
  assert.equal(lem.find((x) => x.tipo === "pueblo").km, null);
  assert.deepEqual(T.buscarLugares("s", lugares), []);
  assert.ok(T.buscarLugares("a", lugares).length === 0 && T.buscarLugares("ba", lugares, { max: 5 }).length <= 5);
  assert.equal(T.normalizar("  Peñíscola "), "peniscola");
});

test("escalas de color: cada variable de la tabla tiene escala y fuente, y los cortes son los del motor", () => {
  for (const v of T.VARIABLES) {
    assert.ok(ESC.ESCALAS[v.id], `${v.id} sin escala de color`);
    assert.ok(ESC.ESCALAS[v.id].fuente.length > 20, `${v.id} sin fuente`);
  }
  const datos = JSON.parse(leer("assets/datos/especies.json"));
  const rm = datos.reglas_por_modalidad, rd = datos.reglas_por_defecto;
  // Ola: el final del óptimo y max_seguro_m de cada modalidad.
  assert.deepEqual(ESC.ESCALAS.ola.cortes.costa, [rd.oleaje.optimo_m[1], rd.oleaje.max_seguro_m]);
  assert.deepEqual(ESC.ESCALAS.ola.cortes.embarcacion, [rm.embarcacion.oleaje.optimo_m[1], rm.embarcacion.oleaje.max_seguro_m]);
  assert.deepEqual(ESC.ESCALAS.ola.cortes.submarina, [rm.submarina.oleaje.optimo_m[1], rm.submarina.oleaje.max_seguro_m]);
  assert.equal(ESC.ESCALAS.viento.cortes.costa[1], rd.viento.max_kmh);
  assert.equal(ESC.ESCALAS.viento.cortes.submarina[1], rm.submarina.viento.max_kmh);
  assert.deepEqual(ESC.ESCALAS.rachas.cortes, [CONFIG_PLAN.rachas_precaucion_kmh, CONFIG_PLAN.rachas_fuertes_kmh]);
  assert.equal(ESC.ESCALAS.fondo.cortes[1], CONFIG_PLAN.fondo_peligroso_m);
  assert.equal(ESC.ESCALAS.periodo.cortes[1], PERIODO_LARGO_S);
  assert.deepEqual(rd.marea.preferencia, { subiendo: 1, bajando: 0.4, repunte: -0.3 });
  assert.deepEqual(rd.presion.preferencia, { bajando: 1, estable: 0.3, subiendo: -0.5 });
  assert.deepEqual(rm.submarina.turbidez.preferencia, { "no turbia": 1, turbia: -0.6, "muy turbia": -1 });
  const c = ESC.claseCelda;
  // Semáforo y secuencial.
  assert.equal(c("periodo", { periodo: 6 }), "s1");
  assert.equal(c("periodo", { periodo: 9 }), "s2");
  assert.equal(c("periodo", { periodo: 13 }), "s3");
  assert.equal(c("fondo", { fondo: 3.2 }), "malo");
  assert.equal(c("nubes", { nubes: 90 }), "s3");
  assert.equal(c("coefMarea", { coefMarea: 95 }), "s3");
  assert.equal(c("coefMarea", { coefMarea: 50 }), "s1");
  assert.equal(c("marea", { nivelMar: 1, mareaTend: "sube" }), "bueno");
  assert.equal(c("marea", { nivelMar: 1, mareaTend: "baja", mareaMarca: "pleamar" }), "malo");
  assert.equal(c("presion", { presion: 1010, presionTend: "baja" }), "bueno");
  assert.equal(c("presion", { presion: 1010, presionTend: "sube" }), "malo");
  // Lluvia de una columna de 3 h, por hora (AEMET: débil hasta 2 mm/h).
  assert.equal(c("lluvia", { lluvia: 4.5 }, { paso: 3 }), "medio");
  assert.equal(c("lluvia", { lluvia: 4.5 }, { paso: 1 }), "malo");
  // Modalidad: clorofila y turbidez solo semáforo en submarina; frentes no desde costa.
  assert.equal(c("clorofila", { clorofila: { v: 3 } }, { modalidad: "submarina" }), "malo");
  assert.equal(c("clorofila", { clorofila: { v: 3 } }, { modalidad: "costa" }), "s3");
  assert.equal(c("turbidez", { turbidez: { etiqueta: "muy turbia" } }, { modalidad: "submarina" }), "malo");
  assert.equal(c("turbidez", { turbidez: { etiqueta: "muy turbia" } }, { modalidad: "embarcacion" }), null);
  assert.equal(c("frentes", { frentes: { km: 5 } }, { modalidad: "embarcacion" }), "bueno");
  assert.equal(c("frentes", { frentes: { km: 5 } }, { modalidad: "costa" }), null);
  assert.equal(c("corriente", { corriente: 0.8 }, { modalidad: "submarina" }), "medio");
  assert.equal(c("corriente", { corriente: 0.8 }, { modalidad: "costa" }), "bueno");
  // Temperatura: con especie, su rango; sin especie, tres tonos.
  assert.equal(c("tempAgua", { tempAgua: 15 }, { rango: [14, 20] }), "bueno");
  assert.equal(c("tempAgua", { tempAgua: 13 }, { rango: [14, 20] }), "medio");
  assert.equal(c("tempAgua", { tempAgua: 9 }, { rango: [14, 20] }), "malo");
  assert.equal(c("tempAgua", { tempAgua: 21 }), "s3");
  // Dirección: lado abierto del abrigo (o sin color sin abrigo / sin viento).
  const abrigo = { centro: 330, semiancho: 40 };
  assert.equal(c("dirViento", { dirViento: 320, viento: 20 }, { abrigo }), "medio");
  assert.equal(c("dirViento", { dirViento: 150, viento: 20 }, { abrigo }), "bueno");
  assert.equal(c("dirViento", { dirViento: 320, viento: 5 }, { abrigo }), null);
  assert.equal(c("dirOla", { dirOla: 320 }), null);
  // Agua frente a lo normal, río, sol.
  assert.equal(c("aguaNormal", { aguaNormal: { anomalia: 2.5, estado: "calor" } }), "malo");
  assert.equal(c("aguaNormal", { aguaNormal: { anomalia: 1.2, estado: "normal" } }), "medio");
  assert.equal(c("rio", { rio: { nivel: "alto" } }), "malo");
  assert.equal(c("sol", { luz: "ocaso" }), "bueno");
  assert.equal(c("sol", { luz: "noche" }, { modalidad: "submarina" }), "malo");
  assert.equal(c("solunar", { solunar: "mayor" }), "s3");
  assert.equal(c("luna", { lunaPct: 90 }), "s3");
});

test("huecos del modelo: línea recta hasta 6 h, direcciones por el camino corto, nada fuera de los extremos", () => {
  const v = [10, null, null, null, null, null, 22, null];
  assert.deepEqual(T.interpolarHuecos(v), [1, 2, 3, 4, 5]);
  assert.deepEqual(v, [10, 12, 14, 16, 18, 20, 22, null]);
  const d = [350, null, 10];
  T.interpolarHuecos(d, { circular: true });
  assert.equal(d[1], 0);
  const largo = [1, ...Array(7).fill(null), 9];
  assert.deepEqual(T.interpolarHuecos(largo), [], "hueco de 7 h o más: se deja");
  // serieModelo marca lo rellenado.
  const time = Array.from({ length: 13 }, (_, i) => `2026-12-12T${String(i).padStart(2, "0")}:00`);
  const cada6 = (v) => time.map((_, i) => (i % 6 === 0 ? v + i : null));
  const tiempo = { hourly: { time, windspeed_10m: cada6(10), winddirection_10m: time.map((_, i) => (i % 6 === 0 ? (i === 6 ? 20 : 340) : null)), pressure_msl: cada6(1010), precipitation: time.map(() => 0) } };
  const s = T.serieModelo({ lat: 43.4, lon: -2.9 }, null, tiempo);
  assert.equal(s[3].viento, 13);
  assert.ok(s[3].interp.includes("viento"));
  assert.equal(s[3].vientoDir, 0);
});

test("MET Norway: la lluvia de los pasos de 6 h se reparte entre sus 6 horas (sin pisar horas con dato)", async () => {
  const { serieDesdeMet } = await import("../functions/_lib/met-norway.js");
  const t0 = Date.UTC(2026, 11, 12, 0);
  const ts = [
    { time: new Date(t0).toISOString(), data: { instant: { details: { wind_speed: 5 } }, next_1_hours: { details: { precipitation_amount: 0.4 } } } },
    { time: new Date(t0 + 3600e3).toISOString(), data: { instant: { details: { wind_speed: 5 } }, next_6_hours: { details: { precipitation_amount: 3 } } } },
    { time: new Date(t0 + 7 * 3600e3).toISOString(), data: { instant: { details: { wind_speed: 6 } }, next_6_hours: { details: { precipitation_amount: 1.2 } } } },
  ];
  const s = serieDesdeMet({ properties: { timeseries: ts } });
  assert.equal(s.pr[0], 0.4);
  assert.deepEqual(s.pr.slice(1, 7), [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
  assert.equal(s.pr[7], 0.2);
  assert.equal(s.ws[3], null, "el viento no se reparte ni se interpola en el servidor");
});

// ---------------------------------------------------------------------------
// Predicción de los días siguientes (2026-12-09, Mikel: «respecto a la
// clorofila, agua y demás, debes estimar para los siguientes días») y ⓘ de
// cada fila («explicar qué es cada concepto al posicionar el cursor encima»).
// ---------------------------------------------------------------------------
// Fichero de simulaciones inventado (forma de scripts/simulaciones/simular.mjs).
function simulacionFalsa(fecha = "2026-12-09") {
  const dia = (n) => new Date(Date.parse(`${fecha}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const dias = {};
  for (let n = 0; n <= 9; n++) {
    dias[dia(n)] = {
      agua: { valor: 15 + n * 0.1, metodo: "cmems-ibi", publicable: false },
      anomalia: { valor: +(1.2 + n * 0.1).toFixed(2), metodo: "cmems-ibi-clima", publicable: false },
      racha: { valor: n >= 2 ? "calor" : "normal", dias: n >= 2 ? n + 3 : 0, metodo: "hobday", publicable: false },
      frente: { valor: n === 3 ? null : 6 + n, metodo: "sst-frente", publicable: false },
      ...(n <= 7 ? { clorofila: { valor: +(0.5 + n * 0.2).toFixed(3), nivel: "moderada", metodo: "satelite-ar1", publicable: n <= 1 } } : {}),
      ...(n <= 3 ? { claridad: { valor: "turbia", banda: { "muy turbia": 0.2, turbia: 0.5, "no turbia": 0.3 }, metodo: "ordinal", publicable: false } } : {}),
    };
  }
  return {
    v: 1, region: "es", fecha, etiqueta: "predicción", atribucion: "Generated using E.U. Copernicus Marine Service Information",
    atribucion_extra: ["Datos meteorológicos: MET Norway (CC BY 4.0) en la claridad"], dois: ["10.48670/moi-00027", "10.48670/moi-00288"],
    variables: { frente: { unidad: "km", max_km: 50 } },
    spots: { bakio: { dias }, mundaka: { dias: { [dia(1)]: { anomalia: { valor: -0.4, publicable: true } } } } },
  };
}
const SPOTS_SIM = [
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103 },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989 },
];

test("predicción: los días siguientes salen del fichero de simulaciones, publicable o no", () => {
  const sim = simulacionFalsa();
  const bakio = { id: "bakio", slug: "bakio", tipo: "spot", nombre: "Bakio", lat: 43.4297, lon: -2.8103 };
  const f = T.diariosFuturos(sim, bakio, SPOTS_SIM, { hoy: "2026-12-09" });
  // Solo días posteriores a hoy (el de hoy es lo observado) y hasta donde llega cada variable.
  assert.deepEqual(Object.keys(f).sort()[0], "2026-12-10");
  assert.equal(Object.keys(f).length, 9);
  assert.equal(f["2026-12-10"].clorofila.v, 0.7);
  assert.equal(f["2026-12-13"].clorofila.v, 1.3, "no publicable: se enseña igual");
  assert.equal(f["2026-12-17"].clorofila, undefined, "más allá del horizonte de la clorofila (7 días): vacía");
  assert.deepEqual({ ...f["2026-12-11"].aguaNormal, prediccion: undefined }, { anomalia: 1.4, estado: "calor", dias: 5, fecha: "2026-12-11", prediccion: undefined });
  assert.equal(f["2026-12-12"].frentes.km, null, "null = ningún frente a menos de 50 km");
  assert.equal(f["2026-12-12"].frentes.maxKm, 50);
  assert.equal(f["2026-12-11"].frentes.km, 8);
  if (AGUA_CAMARAS_VISIBLE) assert.deepEqual({ ...f["2026-12-10"].turbidez, prediccion: undefined }, { etiqueta: "turbia", probabilidad: 0.5, fecha: "2026-12-10", prediccion: undefined });
  else assert.equal(f["2026-12-10"].turbidez, undefined, "interruptor apagado: sin predicción de la cámara");
  assert.equal(f["2026-12-13"].turbidez, undefined, "la cámara llega a 3 días");
  assert.deepEqual(f["2026-12-10"].clorofila.prediccion, { slug: "bakio", nombre: "Bakio", km: 0, propio: true });
  assert.equal(f["2026-12-10"].rio, undefined, "río: sin predicción");

  // Un pueblo a ~2 km: el spot más cercano con cada variable (≤ 15 km), sin la cámara.
  const pueblo = { id: "pueblo:ES:43.42,-2.79", tipo: "pueblo", nombre: "Pueblo", lat: 43.42, lon: -2.79 };
  const fp = T.diariosFuturos(sim, pueblo, SPOTS_SIM, { hoy: "2026-12-09" });
  assert.equal(fp["2026-12-10"].clorofila.prediccion.slug, "bakio");
  assert.equal(fp["2026-12-10"].clorofila.prediccion.propio, false);
  assert.ok(fp["2026-12-10"].clorofila.prediccion.km > 1 && fp["2026-12-10"].clorofila.prediccion.km < 3);
  assert.equal(fp["2026-12-10"].turbidez, undefined, "la cámara es la del propio spot");
  // Más cerca de Mundaka: su anomalía (la única que tiene); la clorofila, de Bakio (siguiente con dato).
  const cercaMundaka = { id: "p", tipo: "propio", nombre: "Mi punto", lat: 43.405, lon: -2.70 };
  const fm = T.diariosFuturos(sim, cercaMundaka, SPOTS_SIM, { hoy: "2026-12-09" });
  assert.equal(fm["2026-12-10"].aguaNormal.prediccion.slug, "mundaka");
  assert.equal(fm["2026-12-10"].aguaNormal.anomalia, -0.4);
  assert.equal(fm["2026-12-11"]?.aguaNormal, undefined);
  assert.equal(fm["2026-12-10"].clorofila.prediccion.slug, "bakio");
  // Lejos (> 15 km), fichero viejo o sin fichero: nada.
  assert.deepEqual(T.diariosFuturos(sim, { tipo: "pueblo", lat: 43.6, lon: -2.8 }, SPOTS_SIM, { hoy: "2026-12-09" }), {});
  assert.deepEqual(T.diariosFuturos(sim, bakio, SPOTS_SIM, { hoy: "2026-12-14" }), {});
  assert.deepEqual(T.diariosFuturos(null, bakio, SPOTS_SIM, { hoy: "2026-12-09" }), {});
  // Ayer emitido: vale (los días futuros siguen siendo predicción).
  assert.ok(T.diariosFuturos(simulacionFalsa("2026-12-08"), bakio, SPOTS_SIM, { hoy: "2026-12-09" })["2026-12-10"]);
});

test("predicción: celdas de los días siguientes con lo simulado y el color de siempre", () => {
  const sim = simulacionFalsa();
  const futuros = T.diariosFuturos(sim, { tipo: "spot", slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103 }, SPOTS_SIM, { hoy: "2026-12-09" });
  const cols = T.columnasHoras("2026-12-09T12");
  const horas = cols.map((x) => ({ hora: x.hora, ola: 1 }));
  const cel = T.celdas(cols, horas, { diarios: { clorofila: { v: 0.4 } }, futuros });
  const de = (dia) => cel.filter((_, k) => cols[k].dia === dia);
  assert.ok(de("2026-12-09").every((x) => x.clorofila.v === 0.4), "hoy: lo observado");
  assert.ok(de("2026-12-10").every((x) => x.clorofila.v === 0.7 && (AGUA_CAMARAS_VISIBLE ? x.turbidez.etiqueta === "turbia" : !x.turbidez)), "mañana: la predicción");
  assert.ok(de("2026-12-15").length && de("2026-12-15").every((x) => x.clorofila.v === 1.7));
  const m = de("2026-12-11")[0];
  assert.equal(ESC.claseCelda("clorofila", m), "s2");
  assert.equal(ESC.claseCelda("aguaNormal", m), "malo", "ola de calor prevista");
  assert.equal(ESC.claseCelda("frentes", m, { modalidad: "embarcacion" }), "bueno");
  assert.equal(ESC.claseCelda("frentes", de("2026-12-12")[0], { modalidad: "embarcacion" }), null, "sin frente: sin color");
  if (AGUA_CAMARAS_VISIBLE) assert.equal(ESC.claseCelda("turbidez", m, { modalidad: "submarina" }), "medio");
  // El lector sigue filtrando lo no publicable para quien lo pida así.
  assert.deepEqual(T.FILAS_SIMULADAS, { aguaNormal: "anomalia", clorofila: "clorofila", frentes: "frente", ...(AGUA_CAMARAS_VISIBLE ? { turbidez: "claridad" } : {}) });
  const vista = leer("assets/js/tabla-vista.js");
  assert.match(vista, /cargarSimulacion\(/);
  assert.match(vista, /atribucionSimulacion\(/);
  assert.match(leer("assets/js/tabla.js"), /soloPublicable: false/);
});

test("ⓘ: cada fila de la tabla tiene su explicación en español, inglés y portugués", async () => {
  const { leerDiccionario } = await import("./i18n-html.js");
  const dic = Object.fromEntries(["es", "en", "pt"].map((l) => [l, leerDiccionario(new URL(`../assets/i18n/${l}.js`, import.meta.url))]));
  for (const v of T.VARIABLES) {
    for (const l of ["es", "en", "pt"]) {
      const x = dic[l][`tabla.info.${v.id}`];
      assert.ok(typeof x === "string" && x.length >= 40 && x.length <= 320, `${l}: tabla.info.${v.id}`);
    }
    assert.notEqual(dic.en[`tabla.info.${v.id}`], dic.es[`tabla.info.${v.id}`], v.id);
  }
  // Botón accesible (aria-expanded, aria-controls) y sin on*= (CSP).
  const vista = leer("assets/js/tabla-vista.js");
  // Desde el 2026-12-17, con el componente común assets/js/info-pop.js.
  assert.match(vista, /window\.InfoPop\.boton\(`tabla\.info\.\$\{id\}`, \{ titulo: `tabla\.var\.\$\{id\}`/);
  assert.doesNotMatch(vista, /\son[a-z]{3,}\s*=\s*["'`]/i);
  assert.match(leer("tabla.html"), /<script src="\/assets\/js\/info-pop\.js"><\/script>/);
  const pop = leer("assets/js/info-pop.js");
  assert.match(pop, /' aria-expanded="false" aria-controls="' \+ ID \+ '" aria-label="'/);
  assert.doesNotMatch(pop, /\son[a-z]{3,}\s*=\s*["'`]/i);
});

test("color continuo: las anclas caen justo en los cortes, la rampa no retrocede y la banda es la de claseCelda", () => {
  const P = ESC.posicionRampa;
  // Anclas: corte a = 0,25, centro = 0,5, corte b = 0,75; media banda más allá = 0 y 1.
  assert.equal(P(1.5, [1.5, 2.5]), 0.25);
  assert.equal(P(2, [1.5, 2.5]), 0.5);
  assert.equal(P(2.5, [1.5, 2.5]), 0.75);
  assert.equal(P(1, [1.5, 2.5]), 0);
  assert.equal(P(3, [1.5, 2.5]), 1);
  assert.equal(P(0, [0.1, 2]), 0, "sin lluvia: verde puro (el mínimo posible)");
  assert.equal(P(60, [40, 60], { invertida: true }), 0.25, "índice: más es mejor");
  assert.equal(P(40, [40, 60], { invertida: true }), 0.75);
  assert.ok(Math.abs(P(2, [0.2, 2], { log: true }) - 0.75) < 1e-12, "clorofila en logaritmos");
  // Justo pasado un corte, solo un poco distinto.
  assert.ok(P(1.51, [1.5, 2.5]) - P(1.49, [1.5, 2.5]) < 0.015, "2 cm de ola = 1 % de la rampa");
  // Monótona, entre 0 y 1, en todas las escalas con cortes.
  for (const [id, e] of Object.entries(ESC.ESCALAS)) {
    const listas = Array.isArray(e.cortes) && e.cortes.length === 2 ? [e.cortes] : e.cortes && !Array.isArray(e.cortes) ? Object.values(e.cortes) : [];
    for (const [a, b] of listas) {
      let antes = -1;
      for (let i = 0; i <= 400; i++) {
        const v = (a - (b - a)) + (i * 3 * (b - a)) / 400;
        const t = P(v, [a, b], { log: id === "clorofila" && v > 0 });
        if (id === "clorofila" && v <= 0) continue;
        assert.ok(t >= 0 && t <= 1 && t >= antes - 1e-12, `${id} [${a}, ${b}] en ${v}: ${t} tras ${antes}`);
        antes = t;
      }
    }
  }
  // La banda de la posición es la de claseCelda (fuera de los cortes exactos).
  const casos = [
    ["ola", "ola", [0.2, 1.2, 1.7, 2.4, 2.6, 4], ["costa", "embarcacion", "submarina"]],
    ["viento", "viento", [3, 14, 19, 22, 29, 31, 50], ["costa", "submarina"]],
    ["indice", "indice", [5, 39, 41, 59, 61, 95]], ["mar", "mar", [5, 10, 19, 21, 40, 49, 51, 70, 79, 81, 95]], ["rachas", "rachas", [10, 35, 45]],
    ["periodo", "periodo", [5, 9, 12]], ["nubes", "nubes", [0, 30, 80, 100]], ["coefMarea", "coefMarea", [40, 75, 100]],
    ["tempAire", "tempAire", [-3, 12, 25]], ["corriente", "corriente", [0.3, 0.7, 1.5, 2.4], ["costa", "submarina"]],
  ];
  for (const [id, campo, valores, modos = ["costa"]] of casos) for (const v of valores) for (const modalidad of modos) {
    const p = ESC.posicionCelda(id, { [campo]: v }, { modalidad });
    assert.equal(ESC.claseDePosicion(p.escala, p.t), ESC.claseCelda(id, { [campo]: v }, { modalidad }), `${id} ${v} ${modalidad}`);
  }
  for (const v of [0, 0.05, 1, 3]) for (const paso of [1, 3]) {
    const p = ESC.posicionCelda("lluvia", { lluvia: v }, { paso });
    assert.equal(ESC.claseDePosicion(p.escala, p.t), ESC.claseCelda("lluvia", { lluvia: v }, { paso }), `lluvia ${v}/${paso}`);
  }
  for (const v of [0.05, 0.5, 3]) for (const modalidad of ["costa", "submarina"]) {
    const p = ESC.posicionCelda("clorofila", { clorofila: { v } }, { modalidad });
    assert.equal(ESC.claseDePosicion(p.escala, p.t), ESC.claseCelda("clorofila", { clorofila: { v } }, { modalidad }), `clorofila ${v}`);
  }
  for (const v of [8, 12.5, 13.5, 15, 20.5, 21.5, 25]) {
    const p = ESC.posicionCelda("tempAgua", { tempAgua: v }, { rango: [14, 20] });
    assert.equal(ESC.claseDePosicion(p.escala, p.t), ESC.claseCelda("tempAgua", { tempAgua: v }, { rango: [14, 20] }), `tempAgua ${v}`);
  }
  for (const a of [{ anomalia: 0.3, estado: "normal" }, { anomalia: -1.5, estado: "normal" }, { anomalia: 2.5, estado: "calor" }]) {
    const p = ESC.posicionCelda("aguaNormal", { aguaNormal: a });
    assert.equal(ESC.claseDePosicion(p.escala, p.t), ESC.claseCelda("aguaNormal", { aguaNormal: a }), JSON.stringify(a));
  }
  // Por categorías: tres escalones; sin color, null.
  assert.deepEqual(ESC.posicionCelda("marea", { nivelMar: 1, mareaTend: "sube" }), { escala: "semaforo", t: 0 });
  assert.deepEqual(ESC.posicionCelda("marea", { nivelMar: 1, mareaTend: "baja" }), { escala: "semaforo", t: 0.5 });
  assert.deepEqual(ESC.posicionCelda("solunar", { solunar: "mayor" }), { escala: "secuencial", t: 1 });
  assert.equal(ESC.posicionCelda("sol", { luz: "dia" }), null);
});

test("color continuo: cada casilla se funde con las de al lado por el punto medio, sin cruzar el «ahora» ni las casillas sin color", () => {
  const s = (t) => ({ escala: "semaforo", t });
  const f = ESC.fondosFila([s(1), s(0.5), s(0.5), null, s(0), { escala: "secuencial", t: 1 }, s(0.2)], (k) => k === 2);
  assert.deepEqual(f[0], { escala: "semaforo", ti: 1, t: 1, td: 0.75 });
  assert.deepEqual(f[1], { escala: "semaforo", ti: 0.75, t: 0.5, td: 0.5 }, "corte entre 1 y 2");
  assert.deepEqual(f[2], { escala: "semaforo", ti: 0.5, t: 0.5, td: 0.5 });
  assert.equal(f[3], null);
  assert.deepEqual(f[4], { escala: "semaforo", ti: 0, t: 0, td: 0 }, "no se funde con otra escala");
  assert.equal(f[0].td, f[1].ti, "el mismo color a los dos lados del borde");
  // Rampa en OKLCH: los extremos y el centro son los tokens exactos.
  const R = ["#CDEED8", "#FCE3A0", "#F9CDCA"];
  assert.equal(ESC.colorRampa(R, 0), R[0]);
  assert.equal(ESC.colorRampa(R, 0.5), R[1]);
  assert.equal(ESC.colorRampa(R, 1), R[2]);
  // Cuatro colores (índice de mar): en t = 0, 1/3, 2/3 y 1, los tokens.
  const R4 = ["#CDEED8", "#FCE3A0", "#F9CDCA", "#E6D6FC"];
  assert.equal(ESC.colorRampa(R4, 0), R4[0]);
  assert.equal(ESC.colorRampa(R4, 1), R4[3]);
  assert.deepEqual(ESC.posicionCelda("mar", { mar: 100 }), { escala: "semaforo4", t: 0 });
  assert.deepEqual(ESC.posicionCelda("mar", { mar: 0 }), { escala: "semaforo4", t: 1 });
  assert.equal(ESC.posicionCelda("mar", { mar: 80 }).t, 1 / 6);
  assert.equal(ESC.posicionCelda("mar", { mar: 50 }).t, 1 / 2);
  assert.equal(ESC.posicionCelda("mar", { mar: 20 }).t, 5 / 6);
  const html = leer("tabla.html");
  assert.match(html, /table\.horas td\.deg\.r-sem4 \{/);
  assert.match(html, /table\.horas td\.nosalgas \{ background: var\(--nosalgas-fondo\); \}/);
  assert.match(leer("assets/js/tabla-vista.js"), /fondo\.escala === "semaforo4" \? "r-sem4"/);
});
