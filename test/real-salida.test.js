// «Real» de la salida sobre toda la ventana y con boya (2026-12-13,
// assets/js/real-salida.js). Caso: la salida de Mikel del 13/12 en barco
// frente a Armintza (10:05-15:38, hora de Madrid = UTC+1 en diciembre).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  registroReal, limitesVentana, indicesVentana, direccionMedia, rumbo, resumenModelo, boyasCercanas, boyaDeLaVentana,
  aplicarBoya, fuenteRealDe, tendenciaPresion, VERSION_REAL, MAX_KM_BOYA,
} from "../assets/js/real-salida.js";

const ZONA = "Europe/Madrid";
const SALIDA = {
  fecha: "2026-12-13", hora_inicio: "10:05:00", hora_fin: "15:38:00", tipo_salida: "embarcacion",
  lat: 43.433, lon: -2.898, creado_en: "2026-12-13T09:47:00Z",
};
const horas = Array.from({ length: 24 }, (_, h) => `2026-12-13T${String(h).padStart(2, "0")}:00`);
const marino = {
  hourly: {
    time: horas,
    wave_height: horas.map((_, h) => 0.8 + h * 0.05),
    sea_surface_temperature: horas.map(() => 15.07),
  },
  fuentes_datos: ["copernicus"], fuentes_variables: { wave_height: "copernicus", sea_surface_temperature: "copernicus" },
};
const tiempo = {
  hourly: {
    time: horas,
    windspeed_10m: horas.map((_, h) => (h >= 10 && h <= 15 ? 10 + (h - 10) * 2 : 5)),
    winddirection_10m: horas.map((_, h) => (h % 2 ? 350 : 10)),
    cloudcover: horas.map(() => 50),
    precipitation: horas.map((_, h) => (h === 12 ? 0.4 : 0)),
    pressure_msl: horas.map((_, h) => 1022 - h * 0.5),
  },
  fuentes_datos: ["metno"], fuentes_variables: { windspeed_10m: "metno", winddirection_10m: "metno", cloudcover: "metno", precipitation: "metno", pressure_msl: "metno" },
};
// Lecturas cada hora de 08 a 16 UTC (09 a 17 en Madrid).
const lecturas = (hs, temp, desde = 8, hasta = 16) =>
  Array.from({ length: hasta - desde + 1 }, (_, k) => ({ hora: `2026-12-13T${String(desde + k).padStart(2, "0")}:00:00Z`, hs, dir: 315, tp: 11, temp }));
const BOYAS = {
  "Bilbao-coast-buoy": { id: "Bilbao-coast-buoy", nombre: "Bilbao II (costera)", lat: 43.4, lon: -3.13, serie: lecturas(1.1, 14.6) },
  "6200024": { id: "6200024", nombre: "Bilbao-Vizcaya (exterior)", lat: 43.64, lon: -3.04, serie: lecturas(1.6, 14.9) },
  "6200025": { id: "6200025", nombre: "Cabo de Peñas (exterior)", lat: 43.72, lon: -6.16, serie: lecturas(2.5, 14) },
  generado_en: "2026-12-13T15:10:00Z", _atribucion: "Copernicus",
};
const post = Object.defineProperty({
  viento_kmh: 10, viento_dir: "N", oleaje_altura_min: 1.2, oleaje_altura_max: 1.4, presion_valor: 1017, temp_agua: 15.07,
  nubosidad: 50, precipitacion: 0, boya_usada: null,
}, "series", { value: { marino, tiempo, factorOla: 1 }, enumerable: false });

test("ventana: de la hora de inicio a la de fin, también cruzando medianoche", () => {
  const lim = limitesVentana("2026-12-13", "10:05:00", "15:38:00");
  assert.deepEqual(lim, { desde: "2026-12-13T10:00", hasta: "2026-12-13T15:00", inicio: "2026-12-13T10:05", fin: "2026-12-13T15:38" });
  assert.equal(indicesVentana(horas, lim).length, 6);
  assert.equal(limitesVentana("2026-12-13", "23:00", "02:00").hasta, "2026-12-14T02:00");
  assert.equal(limitesVentana("2026-12-13", null, "02:00"), null);
});

test("dirección media por vectores y tendencia de presión", () => {
  assert.equal(rumbo(direccionMedia([350, 10], [10, 10])), "N");
  assert.equal(rumbo(direccionMedia([170, 190], [5, 5])), "S");
  assert.equal(direccionMedia([null], [null]), null);
  assert.equal(tendenciaPresion(1020, 1017), "bajando");
  assert.equal(tendenciaPresion(1020, 1020.5), "estable");
});

test("resumen del modelo en la ventana, con la fuente de cada variable", () => {
  const v = resumenModelo({ marino, tiempo, lim: limitesVentana(SALIDA.fecha, SALIDA.hora_inicio, SALIDA.hora_fin) });
  assert.equal(v.horas, 6);
  assert.equal(v.viento_kmh_max, 20);
  assert.equal(v.viento_kmh_media, 15);
  assert.equal(v.viento_dir, "N");
  assert.equal(v.oleaje_altura_min, 1.3);
  assert.equal(v.oleaje_altura_max, 1.6);
  assert.equal(v.precipitacion_mm, 0.4);
  assert.equal(v.presion_tendencia, "bajando");
  assert.equal(v.fuentes.viento_kmh_max, "modelo:metno");
  assert.equal(v.fuentes.temp_agua_media, "modelo:copernicus");
});

test("boyas: la más cercana a ≤ 40 km con lecturas en la ventana", () => {
  const cerca = boyasCercanas(BOYAS, SALIDA.lat, SALIDA.lon);
  assert.deepEqual(cerca.map((b) => b.id), ["Bilbao-coast-buoy", "6200024"], "Peñas queda lejos");
  assert.ok(cerca[0].km < 25 && cerca[1].km < MAX_KM_BOYA);
  const lim = limitesVentana(SALIDA.fecha, SALIDA.hora_inicio, SALIDA.hora_fin);
  assert.equal(boyaDeLaVentana(BOYAS, SALIDA.lat, SALIDA.lon, lim, ZONA).nombre, "Bilbao II (costera)");
  // Sin lecturas de la costera en la ventana: la exterior.
  const sinCostera = { ...BOYAS, "Bilbao-coast-buoy": { ...BOYAS["Bilbao-coast-buoy"], serie: lecturas(1.1, 14.6, 0, 3) } };
  assert.equal(boyaDeLaVentana(sinCostera, SALIDA.lat, SALIDA.lon, lim, ZONA).nombre, "Bilbao-Vizcaya (exterior)");
  assert.equal(boyaDeLaVentana({}, SALIDA.lat, SALIDA.lon, lim, ZONA), null);
  assert.equal(aplicarBoya({ fuentes: {} }, null).boya, null);
});

test("registro v2 de la salida de Mikel: hora de inicio arriba, ventana con boya, fuente por variable", () => {
  const real = registroReal({ salida: SALIDA, post, boyas: BOYAS, zona: ZONA, ahora: Date.parse("2026-12-13T15:40:00Z") });
  assert.equal(real.v, VERSION_REAL);
  assert.equal(real.horas_antes, -0.7, "se apuntó 42 min después de empezar, como la de Mikel");
  // Hora de inicio (claves de siempre): el viento del modelo, el mar de la boya.
  assert.equal(real.viento_kmh, 10);
  assert.equal(real.viento_dir, "N", "el rumbo ya no se pierde (antes Number('N') = null)");
  assert.equal(real.oleaje_altura_max, 1.1);
  assert.equal(real.temp_agua, 14.6);
  assert.equal(real.fuentes.temp_agua, "boya:Bilbao II (costera)");
  assert.equal(real.fuentes.viento_kmh, "modelo:metno");
  assert.equal(real.boya_usada, "Bilbao II (costera)");
  assert.equal(real.fuente, "analisis_modelo+boya");
  // Toda la salida.
  const w = real.ventana;
  assert.equal(w.desde, "10:05");
  assert.equal(w.hasta, "15:38");
  assert.equal(w.viento_kmh_max, 20);
  assert.equal(w.oleaje_altura_min, 1.1);
  assert.equal(w.temp_agua_media, 14.6);
  assert.equal(w.fuentes.oleaje_altura_max, "boya:Bilbao II (costera)");
  assert.equal(w.fuentes.viento_kmh_media, "modelo:metno");
  assert.equal(w.boya.nombre, "Bilbao II (costera)");
  assert.ok(w.boya.lecturas >= 6);
  // Lo mismo con lo mismo para el aprendizaje.
  assert.equal(fuenteRealDe(real, "temp_agua"), "boya");
  assert.equal(fuenteRealDe(real, "viento_kmh"), "modelo");
  assert.doesNotMatch(JSON.stringify(real), /open.?meteo/i);
});

test("desde costa no se usa la boya; sin series, solo la hora de inicio", () => {
  const costa = registroReal({ salida: { ...SALIDA, tipo_salida: "costa" }, post, boyas: BOYAS, zona: ZONA });
  assert.equal(costa.boya_usada, null);
  assert.equal(costa.ventana.boya, null);
  assert.equal(costa.ventana.fuentes.temp_agua_media, "modelo:copernicus");
  const sinSeries = registroReal({ salida: SALIDA, post: { viento_kmh: 9 }, boyas: null, zona: ZONA });
  assert.equal(sinSeries.ventana, null);
  assert.equal(sinSeries.viento_kmh, 9);
});

test("diario y robot de boyas: el real lee boyas/serie-24h.json y el workflow lo genera", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /"\/fg\/boyas\/serie-24h\.json"/); // bucket fuentes-gratuitas por /fg/ (egress, 2026-12-14)
  assert.match(html, /Object\.defineProperty\(resultado, "series"/);
  const wf = readFileSync(new URL("../.github/workflows/boyas-copernicus.yml", import.meta.url), "utf8");
  assert.match(wf, /--salida-serie \/tmp\/boyas\/serie-24h\.json --serie-horas 24/);
});
