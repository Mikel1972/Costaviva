// Alturas de marea sobre el cero del puerto (Puertos del Estado, 2026-11-21).
import { test } from "node:test";
import assert from "node:assert/strict";
import REFS from "../functions/_lib/marea-referencias-datos.js";
import { referenciaMarea, desplazamientoReferencia, MAX_KM_REFERENCIA } from "../functions/_lib/marea-referencia.js";
import { calcularMarea, SPOTS_ES } from "../functions/prevision.js";
import { renderizarPagina } from "../functions/mareas/[slug].js";

test("datos: 33 mareógrafos con nivel medio y cero; Sagunto fuera (su cero no es el del puerto)", () => {
  assert.equal(REFS.length, 33);
  for (const r of REFS) {
    assert.ok(Number.isFinite(r.nmm) && r.nmm > -1 && r.nmm < 4, r.nombre);
    assert.ok(["hidrografico", "puerto"].includes(r.cero), r.nombre);
  }
  assert.ok(!REFS.some((r) => /sagunt/i.test(r.estacion)));
  const bilbao = REFS.find((r) => r.nombre === "Bilbao");
  assert.equal(bilbao.nmm, 2.429); // 2,359 sobre el Cero REDMAR + 0,07 del cero hidrográfico
});

test("mareógrafo más cercano a menos de 60 km", () => {
  const bakio = SPOTS_ES.find((s) => s.slug === "bakio");
  assert.equal(referenciaMarea(bakio.lat, bakio.lon).puerto, "Bilbao");
  const zarautz = SPOTS_ES.find((s) => s.slug === "zarautz");
  assert.equal(referenciaMarea(zarautz.lat, zarautz.lon).puerto, "Pasaia");
  assert.equal(referenciaMarea(-36.8, 174.7), null); // Nueva Zelanda
  assert.equal(MAX_KM_REFERENCIA, 60);
});

test("calcularMarea con referencia: la curva se centra y sube al nivel medio del puerto", () => {
  const horas = Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(2026, 10, 22, i)).toISOString().slice(0, 16));
  // Anomalía del modelo: media -0,3 m y amplitud 2 m (periodo 12,42 h).
  const alturas = horas.map((_, i) => -0.3 + 2 * Math.cos((2 * Math.PI * i) / 12.42));
  const ref = { puerto: "Bilbao", km: 21, nmm: 2.429, cero: "hidrografico" };
  const m = calcularMarea(horas, alturas, 80, "UTC", ref);
  assert.equal(m.referencia.puerto, "Bilbao");
  assert.equal(m.referencia.fuente, "Puertos del Estado");
  const pl = m.proximas.find((e) => e.tipo === "pleamar");
  const bj = m.proximas.find((e) => e.tipo === "bajamar");
  if (pl) assert.ok(Math.abs(pl.altura - 4.43) < 0.15, `pleamar ${pl.altura}`);
  if (bj) assert.ok(Math.abs(bj.altura - 0.43) < 0.15, `bajamar ${bj.altura}`);
  // Sin referencia, como antes: sobre la bajamar más baja (≈ 0).
  const sin = calcularMarea(horas, alturas, 80, "UTC", null);
  assert.equal(sin.referencia, undefined);
  const bjSin = sin.proximas.find((e) => e.tipo === "bajamar");
  if (bjSin) assert.ok(bjSin.altura < 0.1);
  assert.equal(desplazamientoReferencia([1, 2], ref), null); // pocos datos
});

test("página de mareas: cita a Puertos del Estado con enlace a PORTUS", () => {
  const html = renderizarPagina({ slug: "bakio", nombre: "Bakio", lat: 43.43, lon: -2.81, bloques: [],
    marea: { altura: 2.9, tendencia: "subiendo", coeficiente: 80, proximas: [], referencia: { puerto: "Bilbao", km: 21, cero: "hidrografico", fuente: "Puertos del Estado", url: "https://portus.puertos.es/" } } }, []);
  assert.match(html, /cero del puerto de Bilbao/);
  assert.match(html, /href="https:\/\/portus\.puertos\.es\/"[^>]*>Puertos del Estado</);
});

// 2026-11-22 (Mikel): el coeficiente que enseñamos es el del spot, no el
// nacional de las tablas; si falta el del spot, el de respaldo va marcado.
test("coeficienteSpot dice si el coeficiente es el del spot o el de respaldo", () => {
  const horas = Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(2026, 10, 22, i)).toISOString().slice(0, 16));
  const alturas = horas.map((_, i) => Math.sin((i / 12.42) * 2 * Math.PI));
  assert.equal(calcularMarea(horas, alturas, 73).coeficienteSpot, true);
  assert.equal(calcularMarea(horas, alturas, 73).coeficiente, 73);
  assert.equal(calcularMarea(horas, alturas, undefined).coeficienteSpot, false);
});

// 2026-12-02 (comun seo/buenas-practicas.md): /mareas/<spot> enseña todas las
// pleamares y bajamares de hoy y mañana y responde a «¿a qué hora es la
// bajamar hoy en X?» con su FAQPage, solo con datos de /prevision.
test("calcularMarea: hoyManana trae las mareas de hoy y mañana; proximas sigue siendo de 2", () => {
  // Ventana de hoy y mañana (UTC), como forecast_days=2: «hoy» es el día real.
  const d = new Date();
  const horas = Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), i)).toISOString().slice(0, 16));
  const alturas = horas.map((_, i) => Math.sin((i / 12.42) * 2 * Math.PI));
  const m = calcularMarea(horas, alturas, 73, "UTC");
  assert.ok(m.hoyManana.length >= 6, `hay ${m.hoyManana.length}`);
  assert.ok(m.hoyManana.some((e) => e.manana) && m.hoyManana.some((e) => !e.manana));
  for (const e of m.hoyManana) {
    assert.ok(["pleamar", "bajamar"].includes(e.tipo));
    assert.match(e.hora, /^\d{2}:\d{2}$/);
  }
  assert.ok(m.proximas.length <= 2);
});

test("página de mareas: tabla de hoy y mañana y preguntas visibles iguales a su FAQPage", () => {
  const marea = { altura: 2, tendencia: "subiendo", coeficiente: 80, coeficienteSpot: true, proximas: [],
    hoyManana: [{ tipo: "bajamar", hora: "04:10", altura: 0.8, manana: false }, { tipo: "pleamar", hora: "10:20", altura: 3.9, manana: false },
      { tipo: "bajamar", hora: "16:30", altura: 0.9, manana: false }, { tipo: "pleamar", hora: "22:40", altura: 3.8, manana: false },
      { tipo: "bajamar", hora: "04:55", altura: 0.7, manana: true }] };
  const html = renderizarPagina({ slug: "bakio", nombre: "Bakio", lat: 43.43, lon: -2.81, bloques: [], marea }, []);
  assert.match(html, /<h2>Pleamares y bajamares hoy y mañana en Bakio<\/h2>/);
  assert.match(html, /<td>Mañana<\/td><td>Bajamar<\/td><td>04:55<\/td>/);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap((b) => JSON.parse(b[1]));
  const faq = ld.find((x) => x["@type"] === "FAQPage");
  assert.ok(faq);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3 class="pregunta">${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.acceptedAnswer.text);
  }
  assert.ok(faq.mainEntity.some((q) => /bajamares en Bakio son a las 04:10 \(0.8 m\) y 16:30 \(0.9 m\)\. Mañana: 04:55/.test(q.acceptedAnswer.text)));
  // Sin datos de marea: ni tabla ni preguntas inventadas.
  const vacia = renderizarPagina({ slug: "bakio", nombre: "Bakio", lat: 43.43, lon: -2.81, bloques: [], marea: null }, []);
  assert.doesNotMatch(vacia, /FAQPage|Pleamares y bajamares hoy/);
});

test("los pueblos en medición (pueblos-mareas) no reciben aún la tabla de hoy y mañana", async () => {
  const { descripcionCongelada } = await import("../functions/_lib/seo/descripcion-mareas.js");
  assert.equal(descripcionCongelada("/mareas/getxo"), true);
  assert.equal(descripcionCongelada("/mareas/bakio"), false);
});
