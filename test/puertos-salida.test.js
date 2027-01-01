// Puerto de salida del diario en barco (2026-12-13, Mikel: «cuando le doy a
// puerto de salida no me aparece el menú de puertos. Debiera sugerir los más
// cercanos al GPS del momento.»): assets/js/puertos-salida.js y
// assets/datos/puertos-salida.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as P from "../assets/js/puertos-salida.js";
import { regionPorCoordenadas } from "../assets/js/regiones.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const json = JSON.parse(leer("assets/datos/puertos-salida.json"));
const puertos = P.puertosDeJson(json);
const BERMEO = { lat: 43.42, lon: -2.72 };

const DE_JUGUETE = [
  { id: "bermeo", nombre: "Bermeo", lat: 43.42, lon: -2.72, pais: "ES" },
  { id: "mundaka", nombre: "Mundaka", lat: 43.407, lon: -2.698, pais: "ES" },
  { id: "elantxobe", nombre: "Elantxobe", lat: 43.404, lon: -2.638, pais: "ES" },
  { id: "lekeitio", nombre: "Lekeitio", lat: 43.363, lon: -2.505, pais: "ES" },
  { id: "getxo", nombre: "Getxo", lat: 43.34, lon: -3.015, pais: "ES" },
  { id: "cascais", nombre: "Cascais", lat: 38.69, lon: -9.42, pais: "PT" },
  { id: "auckland", nombre: "Westhaven", lat: -36.84, lon: 174.75, pais: "NZ" },
];

test("valor «puerto:<id>»: ida y vuelta, y nunca confundible con un spot", () => {
  const v = P.valorPuerto({ id: "bermeo" });
  assert.equal(v, "puerto:bermeo");
  assert.ok(P.esValorPuerto(v));
  assert.equal(P.idDeValor(v), "bermeo");
  for (const otro of ["", null, undefined, "bermeo", "puerto:", "0b6d1c1e-1111-4222-8333-444455556666"]) {
    assert.equal(P.esValorPuerto(otro), false, String(otro));
    assert.equal(P.idDeValor(otro), null);
  }
  // Ningún slug de spot fijo empieza por el prefijo.
  const slugs = [...leer("diario.html").matchAll(/^\s*\["([a-z0-9-]+)", "/gm)].map((m) => m[1]);
  assert.ok(slugs.length > 50);
  assert.ok(slugs.every((s) => !s.startsWith(P.PREFIJO)));
});

test("cercanos a Bermeo: ordenados por distancia, con km, como mucho n y a ≤ maxKm", () => {
  const c = P.masCercanos(DE_JUGUETE, BERMEO, { n: 3 });
  assert.deepEqual(c.map((p) => p.id), ["bermeo", "mundaka", "elantxobe"]);
  assert.ok(c[0].km < 0.1 && c[1].km < c[2].km);
  assert.deepEqual(P.masCercanos(DE_JUGUETE, BERMEO, { n: 8, maxKm: 30 }).map((p) => p.id), ["bermeo", "mundaka", "elantxobe", "lekeitio", "getxo"]);
  assert.deepEqual(P.masCercanos(DE_JUGUETE, null), []);
  assert.deepEqual(P.masCercanos(DE_JUGUETE, { lat: "x", lon: 1 }), []);
  // En Madrid no hay puerto «cerca»: el bloque queda vacío, no se inventa.
  assert.deepEqual(P.masCercanos(DE_JUGUETE, { lat: 40.42, lon: -3.7 }), []);
});

test("bloques: cercanos arriba, el resto por región (la del punto primero) sin repetir", () => {
  const b = P.bloquesPuertos(DE_JUGUETE, { punto: BERMEO, regionDe: regionPorCoordenadas, ordenRegiones: ["portugal", "cantabrico", "nueva_zelanda"], n: 2 });
  assert.deepEqual(b.cercanos.map((p) => p.id), ["bermeo", "mundaka"]);
  assert.deepEqual(b.regiones.map((r) => r.region), ["cantabrico", "portugal", "nueva_zelanda"]);
  assert.deepEqual(b.regiones[0].puertos.map((p) => p.id), ["elantxobe", "getxo", "lekeitio"], "alfabético y sin los cercanos");
  // Sin GPS ni salidas previas: nada de cercanos, todos por región y nunca vacío.
  const sin = P.bloquesPuertos(DE_JUGUETE, { regionDe: regionPorCoordenadas, ordenRegiones: ["cantabrico", "portugal"] });
  assert.equal(sin.cercanos.length, 0);
  assert.equal(sin.regiones.flatMap((r) => r.puertos).length, DE_JUGUETE.length);
  assert.deepEqual(sin.regiones.map((r) => r.region), ["cantabrico", "portugal", "nueva_zelanda"]);
});

test("respaldo sin GPS: la última salida con sitio", () => {
  assert.equal(P.puntoDeUltimaSalida([]), null);
  assert.deepEqual(P.puntoDeUltimaSalida([
    { fecha: "2026-12-01", lat: 38.7, lon: -9.4 },
    { fecha: "2026-12-10", hora_inicio: "07:00", lat: 43.42, lon: -2.72 },
    { fecha: "2026-12-10", hora_inicio: "06:00", lat: 1, lon: 1 },
    { fecha: "2026-12-12", lat: null, lon: null },
  ]), { lat: 43.42, lon: -2.72 });
});

test("km corto de la etiqueta", () => {
  assert.equal(P.kmCorto(2.3), 2);
  assert.equal(P.kmCorto(0.44), 0.4);
  assert.equal(P.kmCorto(0.01), 0.1);
  assert.equal(P.kmCorto(NaN), "");
});

test("datos: OSM con licencia y atribución, ids únicos, pequeños y en las costas de la app", () => {
  assert.match(json.licencia, /ODbL/);
  assert.match(json.atribucion, /OpenStreetMap/);
  assert.doesNotMatch(JSON.stringify(json), /open-meteo/i);
  assert.ok(leer("assets/datos/puertos-salida.json").length < 200_000, "compacto");
  assert.ok(puertos.length > 300, `${puertos.length} puertos`);
  assert.equal(new Set(puertos.map((p) => p.id)).size, puertos.length);
  const porPais = puertos.reduce((m, p) => ((m[p.pais] = (m[p.pais] || 0) + 1), m), {});
  for (const pais of ["ES", "PT", "NZ"]) assert.ok(porPais[pais] >= 20, `${pais}: ${porPais[pais]}`);
  for (const p of puertos) {
    const r = regionPorCoordenadas(p.lat, p.lon);
    assert.ok(r, p.nombre);
    assert.ok(p.id.length <= 64 && /^[a-z0-9-]+$/.test(p.id), p.id);
  }
  // Ni Francia ni Gibraltar.
  assert.ok(!puertos.some((p) => p.lat > 43.35 && p.lon > -1.785 && p.lon < 0), "País Vasco francés fuera");
  // Desde Bermeo salen varios puertos de verdad a pocos km.
  const cerca = P.masCercanos(puertos, BERMEO, { n: 8 });
  assert.ok(cerca.length >= 5, cerca.map((p) => p.nombre).join(", "));
  assert.ok(cerca[0].km < 3, `${cerca[0].nombre} a ${cerca[0].km} km`);
  // Y desde Cascais y Auckland también.
  assert.ok(P.masCercanos(puertos, { lat: 38.69, lon: -9.42 }, { n: 3 }).length === 3);
  assert.ok(P.masCercanos(puertos, { lat: -36.84, lon: 174.75 }, { n: 3 }).length === 3);
});

test("diario: el barco usa los puertos, se guarda el sitio del puerto y se reselecciona al editar", () => {
  const html = leer("diario.html");
  assert.match(html, /import \* as Puertos from "\/assets\/js\/puertos-salida\.js"/);
  assert.match(html, /fetch\("\/assets\/datos\/puertos-salida\.json"\)/);
  // guardarSalida y el objetivo resuelven el sitio con resolverSitio (spot, propio o puerto).
  assert.match(html, /const spot = resolverSitio\(spotSlug\);/);
  assert.match(html, /spot_slug: spot\?\.slug \?\? null, spot_nombre: spot\?\.nombre/);
  // Al editar se conserva el sitio guardado aunque no esté en las listas.
  assert.match(html, /sitioEditado = salida\.spot_slug \? \{ slug: salida\.spot_slug, nombre: salida\.spot_nombre, lat: salida\.lat, lon: salida\.lon \}/);
  // GPS de una vez, con tope de tiempo, sin bloquear.
  assert.match(html, /getCurrentPosition\([\s\S]{0,200}timeout: 10000/);
  for (const l of ["es", "en", "pt"]) {
    const d = leer(`assets/i18n/${l}.js`);
    for (const k of ["diario.puertos.cerca_gps", "diario.puertos.cerca_ultima", "diario.puertos.region", "diario.puertos.atribucion", "diario.puertos.cargando", "diario.puertos.tus_ubicaciones", "diario.puertos.r.cantabrico", "diario.puertos.r.nueva_zelanda", "diario.puertos.r.otros"]) {
      assert.ok(d.includes(`"${k}"`), `${l}: ${k}`);
    }
  }
});
