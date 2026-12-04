// Lista de ríos en assets/datos/rios.json (2026-12-04): fuente única de la
// capa Ríos de index.html, del índice (rioDeSpot), de las series por spot y
// de la matriz de momentos. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rioDeSpot } from "../assets/js/ventana-actividad.js";
import { RIOS_SPOT } from "../functions/_lib/seo/datos.js";
import { SPOTS } from "../functions/prevision.js";
import * as S from "../scripts/series/series.mjs";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const { rios } = JSON.parse(leer("assets/datos/rios.json"));
const VASCOS = ["Lea", "Oka", "Estepona (Zarraga)", "Butroe", "Arroyo Sopelana", "Nervión"];
const CON_CAUDAL = ["Sella", "Besaya", "Pas", "Asón", "Eo", "Júcar", "Turia", "Mijares", "Segura", "Lagares", "Tordera", "Muga", "Waiwawa", "Tairua"];

test("rios.json: los 20 ríos, con sus puntos y la misma forma que tenía RIOS", () => {
  assert.equal(rios.length, 20);
  assert.deepEqual(rios.map((r) => r.rio).sort(), [...VASCOS, ...CON_CAUDAL].sort());
  for (const r of rios) {
    assert.ok(r.puntos.length >= 2, r.rio);
    for (const p of r.puntos) {
      assert.equal(typeof p.tramo, "string", r.rio);
      assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lon), r.rio);
      assert.equal(p.caudal, null, `${r.rio}: el caudal lo pone la app, nunca el fichero`);
    }
  }
});

test("los vascos sin aforo real; el resto con una clave de caudal", () => {
  for (const r of rios) {
    const claves = r.puntos.filter((p) => p.slugCaudal).map((p) => p.slugCaudal);
    if (VASCOS.includes(r.rio)) assert.deepEqual(claves, [], r.rio);
    else assert.equal(claves.length, 1, r.rio);
  }
});

test("spotCosta: spots que existen; NZ sin spot escrito (lo manda el servidor)", () => {
  const slugs = new Set(SPOTS.map((s) => s.slug));
  for (const r of rios) {
    if (["Waiwawa", "Tairua"].includes(r.rio)) { assert.equal(r.spotCosta, undefined, r.rio); continue; }
    assert.ok(slugs.has(r.spotCosta), `${r.rio}: ${r.spotCosta}`);
  }
  // La copia de las páginas públicas sigue igual.
  for (const [slug, v] of Object.entries(RIOS_SPOT)) {
    const r = rios.find((x) => x.spotCosta === slug);
    assert.equal(r?.rio, v.rio, slug);
    assert.equal(r.puntos.find((p) => p.slugCaudal)?.slugCaudal, v.clave, slug);
  }
});

test("index.html carga rios.json en vez de llevar la lista dentro", () => {
  const html = leer("index.html");
  assert.doesNotMatch(html, /const RIOS = \[/);
  assert.doesNotMatch(html, /spotCosta: "/);
  assert.match(html, /fetch\("\/assets\/datos\/rios\.json"/);
  // El caudal que llega antes que la lista no se pierde y el mapa se repinta.
  assert.match(html, /Object\.assign\(caudalesRecibidos, caudales\)/);
  assert.match(html, /aplicarCaudales\(caudalesRecibidos\);\n\s+if \(marcadoresListos\) pintarRios\(\);/);
  // El índice espera a la lista (rioDeSpot) junto con especies.json.
  assert.match(html, /Promise\.all\(\[\n\s+fetch\("\/assets\/datos\/especies\.json"[\s\S]{0,300}riosCargados,\n\s+\]\)/);
});

test("rioDeSpot con rios.json: el mismo río y la distancia a la desembocadura", () => {
  const mundaka = SPOTS.find((s) => s.slug === "mundaka");
  const r = rioDeSpot(mundaka, rios);
  assert.equal(r.nombre, "Oka");
  assert.ok(r.distancia_desembocadura_km < 3);
  assert.equal(rioDeSpot({ slug: "no-existe", lat: 43, lon: -3 }, rios), null);
});

test("series: río y clave de cada spot desde rios.json", () => {
  const porSpot = S.riosPorSpot(rios);
  assert.deepEqual(porSpot.get("ribadesella"), { rio: "Sella", clave: "sella", boca: { lat: 43.463, lon: -5.057 } });
  assert.equal(porSpot.get("bakio").clave, null);
  assert.equal(porSpot.size, 18, "los de NZ no tienen spot escrito");
  assert.equal(Object.keys(S.clavesCaudal(rios)).length, 14);
});
