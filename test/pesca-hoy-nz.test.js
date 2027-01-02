// test/pesca-hoy-nz.test.js — «Best fishing times today», Premium y aviso
// gratis de mar bueno en las mareas de NZ (functions/_lib/seo/pesca-hoy-nz.js,
// 2027-01-02). Sin red: LINZ y especies.json del repo por un ASSETS falso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ratosPescaHoyNZ, reglasRatos, especiesTeaserNZ, bloquePescaHoyNZ, bloquePremiumPescaNZ, bloqueAlertaMarNZ,
  campanaPescaNZ, campanaAlertaNZ, hrefEmpiezaCampana,
} from "../functions/_lib/seo/pesca-hoy-nz.js";
import { pescaDeMareaNZ, SPOTS_NZ_PUBLICOS } from "../functions/_lib/seo/carga-en.js";
import { PUEBLOS_NZ } from "../functions/_lib/nz/pueblos-nz.js";
import { esc } from "../functions/_lib/seo/base.js";
import { unirPrevisiones } from "../functions/avisar-mar-bueno.js";
import { spotsConMarBueno, emailMarBueno } from "../functions/_lib/mar-bueno.js";

const raiz = new URL("../", import.meta.url);
const leer = (r) => readFileSync(new URL(r, raiz));
const especies = JSON.parse(leer("assets/datos/especies.json"));
const reglas = reglasRatos(especies);
const H = 3600e3;
// 2 de enero de 2027, NZ en horario de verano (UTC+13): 00:00 NZ = 11:00 UTC del 1.
const MEDIANOCHE_NZ = Date.parse("2027-01-01T11:00:00Z");
const nz = (h, m = 0) => MEDIANOCHE_NZ + h * H + m * 60e3;
// Marea semidiurna inventada para la prueba (~3 m de rango, como Auckland).
const EVENTOS = [
  { t: nz(-6, 10), tipo: "pleamar", h: 3.1 },
  { t: nz(0, 20), tipo: "bajamar", h: 0.5 },
  { t: nz(6, 30), tipo: "pleamar", h: 3.2 },
  { t: nz(12, 40), tipo: "bajamar", h: 0.4 },
  { t: nz(18, 50), tipo: "pleamar", h: 3.1 },
  { t: nz(25, 0), tipo: "bajamar", h: 0.5 },
];
const KAWAKAWA = SPOTS_NZ_PUBLICOS.find((s) => s.slug === "nz-kawakawa-bay");

test("las reglas salen de los factores generales del índice de pesca (especies.json)", () => {
  assert.ok(reglas);
  const d = especies.reglas_por_defecto;
  assert.equal(reglas.luz.peso, d.luz.peso_lo);
  assert.deepEqual(reglas.luz.pref, d.luz.preferencia);
  assert.equal(reglas.marea.peso, d.marea.peso_lo);
  assert.deepEqual(reglas.marea.pref, d.marea.preferencia);
  assert.equal(reglas.marea.ref, d.marea.rango_referencia_m);
  assert.equal(reglas.vientoMax, d.viento.max_kmh);
  assert.equal(reglasRatos(null), null);
  assert.equal(reglasRatos({ reglas_por_defecto: { luz: {} } }), null);
});

test("ratos de hoy: marea de LINZ + amanecer/atardecer, como mucho 3, en hora de NZ", () => {
  const r = ratosPescaHoyNZ({ eventos: EVENTOS, lat: KAWAKAWA.lat, lon: KAWAKAWA.lon, reglas, ahoraMs: nz(10) });
  assert.ok(r);
  assert.equal(r.fecha, "2027-01-02");
  assert.match(r.amanecer, /^0[5-6]:\d\d$/);
  assert.match(r.anochecer, /^(19|20|21):\d\d$/);
  assert.ok(r.ratos.length >= 1 && r.ratos.length <= 3);
  for (const x of r.ratos) {
    assert.match(x.desde, /^\d\d:\d\d$/);
    assert.match(x.hasta, /^\d\d:\d\d$/);
    // Nunca el repunte como mejor rato con marea de verdad (puntúa en contra).
    assert.notEqual(x.marea, "repunte");
    assert.ok(["pleamar", "bajamar"].includes(x.ref.tipo));
  }
  // El rato del amanecer: marea subiendo desde la bajamar de las 00:20 + alba.
  const alba = r.ratos.find((x) => x.luz === "alba");
  assert.ok(alba, JSON.stringify(r.ratos));
  assert.equal(alba.marea, "subiendo");
  assert.equal(alba.ref.hora, "00:20");
  assert.equal(alba.pasado, true);
  // Ordenados por hora.
  const orden = r.ratos.map((x) => x.desde);
  assert.deepEqual([...orden].sort(), orden);
});

test("sin datos de marea no hay bloque (nunca un rato inventado)", () => {
  const base = { lat: KAWAKAWA.lat, lon: KAWAKAWA.lon, reglas, ahoraMs: nz(10) };
  assert.equal(ratosPescaHoyNZ({ ...base, eventos: [] }), null);
  assert.equal(ratosPescaHoyNZ({ ...base, eventos: EVENTOS.slice(0, 2) }), null, "solo cubre la primera hora del día");
  assert.equal(ratosPescaHoyNZ({ ...base, eventos: EVENTOS, reglas: null }), null);
  assert.equal(ratosPescaHoyNZ({ ...base, eventos: EVENTOS, lat: NaN }), null);
  assert.equal(bloquePescaHoyNZ("X", null, "en"), "");
  assert.equal(pescaDeMareaNZ(KAWAKAWA, [], null, especies, nz(10)).ratos, null);
  assert.equal(pescaDeMareaNZ(KAWAKAWA, EVENTOS, null, null, nz(10)).ratos, null, "sin especies.json no hay reglas");
});

test("viento de /prevision: dato y aviso por encima del máximo del índice", () => {
  const bloques = Array.from({ length: 8 }, (_, i) => ({ horaISO: `2027-01-02T${String(i * 3).padStart(2, "0")}:00`, viento: i < 3 ? 40 : 12 }));
  const r = ratosPescaHoyNZ({ eventos: EVENTOS, lat: KAWAKAWA.lat, lon: KAWAKAWA.lon, reglas, bloques, ahoraMs: nz(10) });
  const alba = r.ratos.find((x) => x.luz === "alba");
  assert.equal(alba.viento, 40);
  const h = bloquePescaHoyNZ("Kawakawa Bay", r, "en");
  assert.match(h, /⚠ wind up to 40 km\/h/);
  assert.match(h, /above 30 km\/h the index counts it against you/);
  // Sin bloques (pueblos): ni viento ni la frase del viento.
  const sin = bloquePescaHoyNZ("Kawakawa Bay", ratosPescaHoyNZ({ eventos: EVENTOS, lat: KAWAKAWA.lat, lon: KAWAKAWA.lon, reglas, ahoraMs: nz(10) }), "en");
  assert.doesNotMatch(sin, /km\/h/);
});

test("el bloque dice que es una regla práctica y de dónde sale", () => {
  const r = ratosPescaHoyNZ({ eventos: EVENTOS, lat: KAWAKAWA.lat, lon: KAWAKAWA.lon, reglas, ahoraMs: nz(10) });
  const en = bloquePescaHoyNZ("Kawakawa Bay", r, "en");
  assert.match(en, /Best fishing times today at Kawakawa Bay/);
  assert.match(en, /rule of thumb/);
  assert.match(en, /LINZ/);
  assert.match(en, /no weight of its own/);
  assert.match(bloquePescaHoyNZ("Kawakawa Bay", r, "es"), /regla práctica/);
  assert.match(bloquePescaHoyNZ("Kawakawa Bay", r, "pt"), /regra prática/);
});

test("Premium y aviso: a /empieza con una campaña por página que cuenta como de NZ", () => {
  const valida = (c) => /^[a-z0-9][a-z0-9_-]{0,59}$/.test(c) && /(^|-)nz(-|$)/.test(c);
  for (const l of [...SPOTS_NZ_PUBLICOS, ...PUEBLOS_NZ]) {
    assert.ok(valida(campanaPescaNZ(l.slug)), campanaPescaNZ(l.slug));
    assert.ok(valida(campanaAlertaNZ(l.slug)), campanaAlertaNZ(l.slug));
  }
  assert.equal(campanaPescaNZ("nz-kawakawa-bay"), "seo-nz-fish-kawakawa-bay");
  assert.equal(hrefEmpiezaCampana("en", "x"), "/empieza?lang=en&utm_campaign=x");
  const p = bloquePremiumPescaNZ(KAWAKAWA, especiesTeaserNZ(especies, KAWAKAWA.region, 1, "en"), "en");
  assert.match(p, /href="\/empieza\?lang=en&amp;utm_campaign=seo-nz-fish-kawakawa-bay"/);
  assert.match(p, /NZ\$11\.99\/month/);
  assert.match(p, /7-day/);
  assert.match(p, /snapper, kingfish, kahawai/);
  // Sin recuentos de usuarios.
  assert.doesNotMatch(p, /\d+\s*(users|anglers|people|members)/i);
  const a = bloqueAlertaMarNZ(KAWAKAWA, "en");
  assert.match(a, /Get a free alert when the sea is good at Kawakawa Bay/);
  assert.match(a, /utm_campaign=seo-nz-alert-kawakawa-bay/);
  assert.match(a, /free/);
  // Pueblo: se guarda su spot más cercano (los pueblos no son spots de la app).
  const pueblo = PUEBLOS_NZ.find((x) => x.spotCercano);
  assert.ok(bloqueAlertaMarNZ(pueblo, "en").includes(esc(pueblo.spotCercano.nombre)));
  // Solo especies de esa región y mes.
  assert.deepEqual(especiesTeaserNZ(especies, "region-que-no-existe", 1, "en"), []);
  // Español y portugués sin precio en NZD (el /empieza de esos idiomas no los enseña).
  assert.doesNotMatch(bloquePremiumPescaNZ(KAWAKAWA, [], "es"), /NZ\$/);
  assert.match(bloquePremiumPescaNZ(KAWAKAWA, [], "pt"), /lang=pt/);
});

// Página entera con los datos del repo (LINZ en datos/nz, especies.json).
function contexto(ruta, params) {
  return {
    request: new Request(`https://costaviva.org${ruta}`), params, waitUntil: () => {},
    env: { ASSETS: { fetch: async (url) => { try { return new Response(leer(new URL(url).pathname.slice(1))); } catch { return new Response("no", { status: 404 }); } } } },
  };
}

test("/en/tides/nz-kawakawa-bay: ratos arriba, Premium debajo, aviso tras la tabla; descripción sin horas", async (t) => {
  const fetchAntes = globalThis.fetch;
  globalThis.fetch = async () => new Response("no", { status: 404 });
  t.after(() => { globalThis.fetch = fetchAntes; });
  const { onRequestGet } = await import("../functions/en/tides/[slug].js");
  const h = await (await onRequestGet(contexto("/en/tides/nz-kawakawa-bay", { slug: "nz-kawakawa-bay" }))).text();
  const i = (s) => h.indexOf(s);
  // Con los datos de LINZ del repo para el día de hoy.
  if (i('id="t-tabla"') < 0 || i("Tide times are not available") >= 0) return t.skip("sin tabla de LINZ para hoy en el repo");
  assert.ok(i('id="t-pesca-hoy"') > 0, "bloque de ratos");
  assert.ok(i('id="t-pesca-hoy"') < i('id="t-premium-pesca"'));
  assert.ok(i('id="t-premium-pesca"') < i('id="t-tabla"'));
  assert.ok(i('id="t-semana"') < i('id="t-alerta-mar"'));
  assert.ok(i('id="t-alerta-mar"') < i('id="t-cerca"'));
  const desc = h.match(/<meta name="description" content="([^"]*)"/)?.[1] || "";
  assert.ok(desc.length > 0);
  assert.doesNotMatch(desc, /\d{1,2}:\d\d/, "sin horas en la descripción");
  assert.doesNotMatch(h, /\son[a-z]+=/i, "sin on*= (CSP)");
});

test("/mareas/nz-kawakawa-bay y /pt/mareas/nz-kawakawa-bay: mismo bloque en su idioma", async (t) => {
  const fetchAntes = globalThis.fetch;
  globalThis.fetch = async () => new Response("no", { status: 404 });
  t.after(() => { globalThis.fetch = fetchAntes; });
  const { mareaNZRespuesta } = await import("../functions/_lib/seo/rutas-nz.js");
  for (const [idioma, ruta, titulo] of [["es", "/mareas/nz-kawakawa-bay", "Mejores horas para pescar hoy"], ["pt", "/pt/mareas/nz-kawakawa-bay", "Melhores horas para pescar hoje"]]) {
    const h = await (await mareaNZRespuesta(contexto(ruta, { slug: "nz-kawakawa-bay" }), idioma, "nz-kawakawa-bay")).text();
    if (!h.includes('id="t-pesca-hoy"')) continue; // sin LINZ para hoy en el repo
    assert.ok(h.includes(titulo), idioma);
    assert.ok(h.includes(`/empieza?lang=${idioma}&amp;utm_campaign=seo-nz-alert-kawakawa-bay`), idioma);
  }
});

test("aviso de mar bueno: también los spots de NZ (prevision/nz.json)", () => {
  const bloque = (h, ola, viento) => ({ horaISO: `2027-01-03T${String(h).padStart(2, "0")}:00`, altura: [ola, ola], viento, periodo: 7 });
  const spotNz = { slug: "nz-kawakawa-bay", nombre: "Kawakawa Bay", zona: "Pacific/Auckland", bloques: [6, 9, 12, 15, 18].map((h) => bloque(h, 0.3, 5)) };
  const es = { generado_en: "x", spots: [{ slug: "bakio", nombre: "Bakio", zona: "Europe/Madrid", bloques: [] }] };
  const unida = unirPrevisiones(es, { spots: [spotNz, { slug: "nz-roto", error: "x" }] });
  assert.equal(unida.spots.length, 2);
  assert.equal(unida.generado_en, "x");
  assert.equal(unirPrevisiones(es, null), es);
  assert.equal(unirPrevisiones(null, { spots: [spotNz] }), null, "sin la de España, como antes: no se envía nada");
  const s = spotsConMarBueno(["nz-kawakawa-bay"], unida);
  assert.equal(s.length, 1);
  const { asunto, cuerpo } = emailMarBueno(s, { idioma: "en", token: "00000000-0000-4000-8000-000000000000", ahora: Date.parse("2027-01-02T08:00:00Z") });
  assert.match(asunto, /Good sea at Kawakawa Bay/);
  assert.match(cuerpo, /Kawakawa Bay: tomorrow/);
});
