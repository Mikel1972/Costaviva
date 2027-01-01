// test/hoy-zona.test.js — «Hoy en tu zona» de /empieza (assets/js/hoy-zona.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as H from "../assets/js/hoy-zona.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const SPOTS = [
  { slug: "donostia", nombre: "Donostia", lat: 43.3183, lon: -1.9812 },
  { slug: "getaria", nombre: "Getaria", lat: 43.305, lon: -2.2017 },
  { slug: "santander", nombre: "Santander", lat: 43.462, lon: -3.79 },
  { slug: "cascais", nombre: "Cascais", lat: 38.69, lon: -9.42 },
  { slug: "roto", nombre: "Roto", lat: 43.4, lon: -3.7, error: "x" },
];

test("spot: manda la zona guardada por la página 3D (cv-tabla-centro)", () => {
  const centro = H.leerCentro(JSON.stringify({ lat: 43.462, lon: -3.79, origen: "vacia" }));
  assert.deepEqual(H.elegirSpot(SPOTS, { centro }), { slug: "santander", origen: "zona" });
  assert.equal(H.leerCentro("no es json"), null);
  assert.equal(H.leerCentro(JSON.stringify({ lat: "x" })), null);
  // Los spots con error no cuentan.
  assert.equal(H.elegirSpot(SPOTS, { centro: { lat: 43.4, lon: -3.7 } }).slug, "santander");
});

// 2026-12-19: Mikel, en Bilbao con el Wi-Fi de casa, veía «¿Estás cerca de
// Alboraia?»: su IP sale en Valencia. Sin spot elegido, nada adivinado.
test("spot: sin nada guardado, «¿Dónde pescas?» (null), nunca un spot por la IP", () => {
  assert.equal(H.elegirSpot(SPOTS, {}), null);
  assert.equal(H.elegirSpot(SPOTS, { ip: { lat: 39.5, lon: -0.33, region: "Valencia" } }), null);
  assert.equal(H.elegirSpot([], { centro: { lat: 1, lon: 1 } }), null);
  assert.equal(H.modoTitulo("elige"), "elige");
  assert.equal(H.modoTitulo("zona"), "hoy");
  assert.equal(H.modoTitulo("gps"), "hoy");
  assert.equal(H.spotDeRegion, undefined, "sin mapa de comunidades por IP");
  const codigo = readFileSync(new URL("../assets/js/hoy-zona.js", import.meta.url), "utf8");
  assert.doesNotMatch(codigo, /ubicacion-aproximada/, "la tarjeta no pregunta la ubicación por IP");
});

test("spot: lo elegido aquí (desplegable o GPS) se guarda en cv-tabla-centro y gana la próxima vez", () => {
  const guardado = H.centroDeSpot(SPOTS[2]);
  assert.deepEqual(JSON.parse(guardado), { lat: 43.462, lon: -3.79, origen: "empieza" });
  assert.deepEqual(H.elegirSpot(SPOTS, { centro: H.leerCentro(guardado) }), { slug: "santander", origen: "zona" });
});

test("GPS: el spot más cercano sin límite de km; avisa si está lejos", () => {
  assert.deepEqual(H.elegirPorGps(SPOTS, { lat: 43.26, lon: -2.93 }), { slug: "getaria", origen: "gps", km: 59, lejos: false });
  const lejos = H.elegirPorGps(SPOTS, { lat: 40.42, lon: -3.7 });
  assert.equal(lejos.slug, "santander");
  assert.equal(lejos.lejos, true);
  assert.equal(H.elegirPorGps(SPOTS, null), null);
  assert.equal(H.elegirPorGps([], { lat: 1, lon: 1 }), null);
});

test("textos nuevos de la tarjeta y la llamada en es, en y pt", () => {
  for (const l of ["es", "en", "pt"]) {
    const txt = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    for (const k of ["hoy.donde", "hoy.elige_texto", "hoy.elige", "hoy.tu_spot", "hoy.gps", "hoy.gps_buscando", "hoy.gps_error", "hoy.gps_lejos", "boton", "boton_sub"]) assert.ok(txt.includes(`"empieza.${k}"`), `${l} ${k}`);
    assert.ok(!txt.includes('"empieza.hoy.cerca"'), `${l}: sin «¿Estás cerca de…?»`);
  }
});

test("región: Nueva Zelanda por la zona guardada (o el GPS) o la campaña", () => {
  assert.equal(H.regionDe({ centro: { lat: -36.8, lon: 174.7 } }), "nz");
  assert.equal(H.regionDe({ centro: { lat: 43.3, lon: -2 }, deNz: true }), "es", "la zona guardada manda");
  assert.equal(H.regionDe({ deNz: true }), "nz");
  assert.equal(H.regionDe(), "es");
});

const AHORA = new Date("2026-12-19T08:10:00Z"); // 09:10 en Madrid
const spot = (extra = {}) => ({
  slug: "lekeitio", nombre: "Lekeitio", zona: "Europe/Madrid", actualizado: "2026-12-19T07:52:00Z",
  marea: { proximas: [{ tipo: "pleamar", hora: "11:37", manana: false }, { tipo: "bajamar", hora: "17:53", manana: false }, { tipo: "pleamar", hora: "00:16", manana: true }] },
  bloques: [
    { horaISO: "2026-12-19T09:00", altura: [0.6, 0.7], alturaMarAbierto: [2.7, 3], viento: 35, dirViento: "WNW", dirOla: "NW 313°" },
    { horaISO: "2026-12-19T12:00", altura: [0.6, 0.7], alturaMarAbierto: [3.2, 3.5], viento: 21, dirViento: "SW", dirOla: "NW 313°" },
  ],
  ...extra,
});

test("resumen: bloque de ahora, orilla y mar abierto, viento, dos mareas y estado del mar", () => {
  assert.deepEqual(H.resumenHoy(spot(), AHORA), {
    hora: "09:00", orilla: [0.6, 0.7], abierto: [2.7, 3], viento: 35, dirViento: "WNW",
    mareas: [{ tipo: "pleamar", hora: "11:37", manana: false }, { tipo: "bajamar", hora: "17:53", manana: false }],
    estado: { valor: 35, nivel: "malo", palabra: "mapa.leyenda.mala" },
  });
  // Sin estimación de orilla (mismo valor): solo mar abierto.
  const r = H.resumenHoy(spot({ bloques: [{ horaISO: "2026-12-19T09:00", altura: [0.3, 0.4], alturaMarAbierto: [0.3, 0.4], viento: 5, dirViento: "N", dirOla: "N 0°" }] }), AHORA);
  assert.equal(r.orilla, null);
  assert.deepEqual(r.abierto, [0.3, 0.4]);
  assert.equal(r.estado.nivel, "bueno");
  assert.equal(r.estado.valor, 100);
});

test("resumen: nunca enseña como de hoy datos viejos o lejanos", () => {
  assert.equal(H.resumenHoy(spot({ actualizado: "2026-12-18T20:00:00Z" }), AHORA), null);
  assert.equal(H.resumenHoy(spot({ error: "x" }), AHORA), null);
  assert.equal(H.resumenHoy(null, AHORA), null);
  const lejos = H.resumenHoy(spot({ bloques: [{ horaISO: "2026-12-19T18:00", altura: [1, 1], viento: 5 }] }), AHORA);
  assert.equal(lejos.hora, null, "un bloque a 9 h no es «ahora»");
  assert.equal(lejos.mareas.length, 2, "las mareas siguen");
});

test("/empieza: el alta antes de la tarjeta (sin desplazar en los reels), sigue en /login?alta=1; rutas públicas", () => {
  const html = readFileSync(new URL("../empieza.html", import.meta.url), "utf8");
  const i = html.indexOf('id="hoyZona"'), j = html.indexOf('class="cta btn-google" href="/login?alta=1&amp;continuar=google"');
  assert.ok(j > 0 && i > j, "el botón de Google va antes de la tarjeta");
  assert.match(html, /import\("\/assets\/js\/hoy-zona\.js"\)/);
  for (const r of ["/prevision", "/hoy-especie", "/assets/js/hoy-zona.js"]) assert.equal(esRutaPermitida(r), true, r);
});

test("mareas: nunca una que ya pasó (a las 11:52 salía «Pleamar 11:37»)", () => {
  const ahora = new Date("2026-12-19T10:52:00Z"); // 11:52 en Madrid
  const r = H.resumenHoy(spot(), ahora);
  assert.deepEqual(r.mareas, [{ tipo: "bajamar", hora: "17:53", manana: false }, { tipo: "pleamar", hora: "00:16", manana: true }]);
  // Con la lista del día entero (hoyManana), también salta las pasadas.
  const s = spot({ marea: { proximas: [{ tipo: "pleamar", hora: "11:37", manana: false }], hoyManana: [
    { tipo: "bajamar", hora: "05:20", manana: false }, { tipo: "pleamar", hora: "11:37", manana: false },
    { tipo: "bajamar", hora: "17:53", manana: false }, { tipo: "pleamar", hora: "00:16", manana: true }] } });
  assert.deepEqual(H.proximasMareas(s, ahora).map((e) => e.hora), ["17:53", "00:16"]);
});

test("índice de mar de la tarjeta: el de assets/js/indice-mar.js (sin copia), 0 = no salgas", () => {
  const codigo = readFileSync(new URL("../assets/js/hoy-zona.js", import.meta.url), "utf8");
  assert.match(codigo, /import "\.\/indice-mar\.js";/);
  assert.doesNotMatch(codigo, /1 - Math\.cos/, "sin copia de la fórmula");
  // Fuera de calibración cuenta el mar abierto (Bakio 20/12: 0, no salgas).
  const b = { horaISO: "2026-12-20T12:00", altura: [2.4, 2.9], alturaMarAbierto: [6.7, 8.2], orillaFiable: false, orillaTecho: true, periodo: 15, marDeFondo: { altura: 6, periodo: 19 }, viento: 57, dirViento: "WNW", dirOla: "NW 315°" };
  assert.deepEqual(H.estadoMar(b), { valor: 0, nivel: "nosalgas", palabra: "mapa.leyenda.no_salgas" });
  const html = readFileSync(new URL("../empieza.html", import.meta.url), "utf8");
  for (const n of ["bueno", "medio", "malo", "nosalgas"]) assert.match(html, new RegExp(`#hoyEstado\\[data-nivel="${n}"\\]::before`), n);
});

test("orilla fuera de calibración con techo (2026-12-23): la estimación, dicha como estimación", () => {
  const s = spot({ bloques: [{ horaISO: "2026-12-19T09:00", altura: [2.4, 2.9], alturaMarAbierto: [6.7, 8.2], orillaFiable: false, orillaTecho: true, coefTecho: 0.359, viento: 57, dirViento: "WNW", dirOla: "NW 315°" }] });
  const r = H.resumenHoy(s, AHORA);
  assert.equal(r.orilla, null, "nunca como orilla fiable");
  assert.equal(r.orillaTecho, 2.7);
  assert.deepEqual(r.abierto, [6.7, 8.2]);
  assert.equal(r.orillaNoFiable, true);
  for (const l of ["es", "en", "pt"]) {
    const txt = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    assert.ok(txt.includes('"empieza.hoy.orilla_techo"'), l);
  }
});

test("orilla fuera de calibración: mar abierto y aviso, nunca la orilla pequeña", () => {
  const s = spot({ bloques: [{ horaISO: "2026-12-19T09:00", altura: [3.3, 3.6], alturaMarAbierto: [3.3, 3.6], orillaFiable: false, viento: 20, dirViento: "W", dirOla: "NW 313°" }] });
  const r = H.resumenHoy(s, AHORA);
  assert.equal(r.orilla, null);
  assert.deepEqual(r.abierto, [3.3, 3.6]);
  assert.equal(r.orillaNoFiable, true);
  for (const l of ["es", "en", "pt"]) {
    const txt = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    assert.ok(txt.includes('"empieza.hoy.orilla_no_fiable"') && txt.includes('"mapa.ola.orilla_no_fiable"'), l);
  }
});
