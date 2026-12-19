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
  assert.deepEqual(H.elegirSpot(SPOTS, { centro, ip: { lat: 38.7, lon: -9.4 } }), { slug: "santander", origen: "zona" });
  assert.equal(H.leerCentro("no es json"), null);
  assert.equal(H.leerCentro(JSON.stringify({ lat: "x" })), null);
});

test("spot: sin zona, el más cercano a la ubicación aproximada si está cerca", () => {
  assert.deepEqual(H.elegirSpot(SPOTS, { ip: { lat: 43.26, lon: -2.93 } }), { slug: "getaria", origen: "ubicacion" });
  // Los spots con error no cuentan.
  assert.equal(H.elegirSpot(SPOTS, { ip: { lat: 43.4, lon: -3.7 } }).slug, "santander");
});

test("spot: sin nada, «elige tu zona» con el de su idioma de ejemplo (nunca «Hoy en Donostia»)", () => {
  assert.deepEqual(H.elegirSpot(SPOTS, {}), { slug: "donostia", origen: "elige" });
  assert.deepEqual(H.elegirSpot(SPOTS, { idioma: "pt" }), { slug: "cascais", origen: "elige" });
  assert.equal(H.elegirSpot([{ slug: "otro", lat: 1, lon: 1 }], {}).slug, "otro", "si falta el de por defecto, el primero");
  assert.equal(H.elegirSpot([], {}), null);
  assert.equal(H.modoTitulo("elige"), "elige");
  assert.equal(H.modoTitulo("ubicacion"), "hoy");
  assert.equal(H.modoTitulo("zona"), "hoy");
  assert.equal(H.modoTitulo("gps"), "hoy");
});

test("spot: ubicación aproximada lejos (>150 km), el más cercano como sugerencia", () => {
  // Madrid: la IP de muchas operadoras móviles sale ahí aunque estés en Bilbao.
  const r = H.elegirSpot(SPOTS, { ip: { lat: 40.42, lon: -3.7 } });
  assert.equal(r.slug, "santander");
  assert.equal(r.origen, "sugerencia");
  assert.ok(r.km > 150);
  assert.equal(H.modoTitulo(r.origen), "cerca");
});

test("spot: la comunidad de la IP (cf.region) elige un spot representativo", () => {
  const lista = [...SPOTS, { slug: "getxo", nombre: "Getxo (Ereaga)", lat: 43.3489, lon: -3.0119 }];
  // Euskadi con coordenadas de Madrid: Getxo, no Donostia ni Santander.
  for (const region of ["Basque Country", "País Vasco", "Euskadi", " basque country "]) {
    assert.deepEqual(H.elegirSpot(lista, { ip: { lat: 40.42, lon: -3.7, region } }), { slug: "getxo", origen: "region" }, region);
  }
  assert.equal(H.spotDeRegion("Galicia"), "acoruna");
  assert.equal(H.spotDeRegion("Andalucía"), "malaga");
  assert.equal(H.spotDeRegion("Lisbon"), "cascais");
  assert.equal(H.spotDeRegion("Madrid"), null);
  assert.equal(H.spotDeRegion(null), null);
  // La región sin coordenadas no llega aquí (la función da 404), pero si el
  // spot de la región no trae datos, sigue con la sugerencia.
  assert.equal(H.elegirSpot(SPOTS, { ip: { lat: 40.42, lon: -3.7, region: "Galicia" } }).origen, "sugerencia");
  // La ubicación cercana manda sobre la región.
  assert.equal(H.elegirSpot(lista, { ip: { lat: 43.3, lon: -2.0, region: "Basque Country" } }).slug, "donostia");
  assert.equal(H.modoTitulo("region"), "cerca");
});

test("spot: lo elegido aquí (desplegable o GPS) se guarda en cv-tabla-centro y gana la próxima vez", () => {
  const guardado = H.centroDeSpot(SPOTS[2]);
  assert.deepEqual(JSON.parse(guardado), { lat: 43.462, lon: -3.79, origen: "empieza" });
  const centro = H.leerCentro(guardado);
  assert.deepEqual(H.elegirSpot(SPOTS, { centro, ip: { lat: 43.3, lon: -2.0, region: "Basque Country" } }), { slug: "santander", origen: "zona" });
});

test("GPS: el spot más cercano sin límite de km; avisa si está lejos", () => {
  assert.deepEqual(H.elegirPorGps(SPOTS, { lat: 43.26, lon: -2.93 }), { slug: "getaria", origen: "gps", km: 59, lejos: false });
  const lejos = H.elegirPorGps(SPOTS, { lat: 40.42, lon: -3.7 });
  assert.equal(lejos.slug, "santander");
  assert.equal(lejos.lejos, true);
  assert.equal(H.elegirPorGps(SPOTS, null), null);
  assert.equal(H.elegirPorGps([], { lat: 1, lon: 1 }), null);
});

test("textos nuevos de la tarjeta en es, en y pt", () => {
  for (const l of ["es", "en", "pt"]) {
    const txt = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    for (const k of ["elige", "cerca", "tu_spot", "gps", "gps_buscando", "gps_error", "gps_lejos"]) assert.ok(txt.includes(`"empieza.hoy.${k}"`), `${l} ${k}`);
  }
});

test("región: Nueva Zelanda por la zona guardada, la campaña o la ubicación", () => {
  assert.equal(H.regionDe({ centro: { lat: -36.8, lon: 174.7 } }), "nz");
  assert.equal(H.regionDe({ centro: { lat: 43.3, lon: -2 }, deNz: true }), "es", "la zona guardada manda");
  assert.equal(H.regionDe({ deNz: true }), "nz");
  assert.equal(H.regionDe({ ip: { lat: -41.3, lon: 174.8 } }), "nz");
  assert.equal(H.regionDe({ ip: { lat: 43.3, lon: -2 } }), "es");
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
    estado: { valor: 57, nivel: "moderado" },
  });
  // Sin estimación de orilla (mismo valor): solo mar abierto.
  const r = H.resumenHoy(spot({ bloques: [{ horaISO: "2026-12-19T09:00", altura: [0.3, 0.4], alturaMarAbierto: [0.3, 0.4], viento: 5, dirViento: "N", dirOla: "N 0°" }] }), AHORA);
  assert.equal(r.orilla, null);
  assert.deepEqual(r.abierto, [0.3, 0.4]);
  assert.equal(r.estado.nivel, "tranquilo");
});

test("resumen: nunca enseña como de hoy datos viejos o lejanos", () => {
  assert.equal(H.resumenHoy(spot({ actualizado: "2026-12-18T20:00:00Z" }), AHORA), null);
  assert.equal(H.resumenHoy(spot({ error: "x" }), AHORA), null);
  assert.equal(H.resumenHoy(null, AHORA), null);
  const lejos = H.resumenHoy(spot({ bloques: [{ horaISO: "2026-12-19T18:00", altura: [1, 1], viento: 5 }] }), AHORA);
  assert.equal(lejos.hora, null, "un bloque a 9 h no es «ahora»");
  assert.equal(lejos.mareas.length, 2, "las mareas siguen");
});

test("/empieza: tarjeta antes de la llamada, que sigue a /login?alta=1; rutas públicas", () => {
  const html = readFileSync(new URL("../empieza.html", import.meta.url), "utf8");
  const i = html.indexOf('id="hoyZona"'), j = html.indexOf('class="boton-principal cta cta-destacada" href="/login?alta=1"');
  assert.ok(i > 0 && j > i, "la tarjeta va antes del botón");
  assert.match(html, /import\("\/assets\/js\/hoy-zona\.js"\)/);
  for (const r of ["/prevision", "/ubicacion-aproximada", "/assets/js/hoy-zona.js"]) assert.equal(esRutaPermitida(r), true, r);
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
