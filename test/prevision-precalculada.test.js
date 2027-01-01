// Previsión precalculada por el robot (2026-11-22): prevision-precalculada.yml
// + scripts/prevision/precalcular.mjs; /prevision la sirve sin parsearla.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { armarJson, demasiadosErrores } from "../scripts/prevision/precalcular.mjs";
import {
  edadPrecalculadaMin, conEstacionesAemet, leerPrevisionPrecalculada, MAX_EDAD_PRECALCULADA_MIN, RUTA_PREVISION_PRECALCULADA,
} from "../functions/prevision.js";

const AHORA = Date.parse("2026-11-22T10:00:00Z");

test("el robot pone generado_en la primera clave y quita estacionesAemet", () => {
  const texto = armarJson({ spots: [{ slug: "bakio" }], estacionesAemet: { x: 1 }, boyas: [] }, new Date(AHORA));
  assert.ok(texto.startsWith('{"generado_en":"2026-11-22T10:00:00.000Z"'));
  const d = JSON.parse(texto);
  assert.equal("estacionesAemet" in d, false);
  assert.deepEqual(d.spots, [{ slug: "bakio" }]);
  assert.equal(edadPrecalculadaMin(texto, AHORA + 30 * 60000), 30);
});

test("edad: sin generado_en al principio cuenta como vieja", () => {
  assert.equal(edadPrecalculadaMin('{"spots":[],"generado_en":"2026-11-22T10:00:00Z"}', AHORA), Infinity);
  assert.equal(edadPrecalculadaMin("", AHORA), Infinity);
  assert.equal(edadPrecalculadaMin(null, AHORA), Infinity);
});

test("al servir se añaden las estaciones de AEMET sin parsear y queda JSON válido", () => {
  const texto = armarJson({ spots: [] }, new Date(AHORA));
  const d = JSON.parse(conEstacionesAemet(texto + "\n", [{ id: "1082" }]));
  assert.deepEqual(d.estacionesAemet, [{ id: "1082" }]);
  assert.equal(JSON.parse(conEstacionesAemet(texto, undefined)).estacionesAemet, null);
});

test("no se sube una previsión con más de la mitad de los spots en error", () => {
  assert.equal(demasiadosErrores([{ error: "429" }, { error: "429" }, {}]), true);
  assert.equal(demasiadosErrores([{ error: "429" }, {}, {}]), false);
  assert.equal(demasiadosErrores([{ error: "x" }, {}]), false);
  assert.equal(demasiadosErrores([]), true);
});

test("la Function lee la precalculada reciente y descarta la vieja o la que falla", async () => {
  const llamadas = [];
  const servir = (texto, ok = true) => async (url) => { llamadas.push(url); return { ok, text: async () => texto }; };
  const reciente = armarJson({ spots: [] }, new Date(AHORA - 20 * 60000));
  // Se lee comprimida (<ruta>.gz, egress de Supabase); sin ella, la normal.
  const r = await leerPrevisionPrecalculada({}, { fetchImpl: servir(reciente), ahora: AHORA });
  assert.equal(r.texto, reciente);
  assert.equal(Math.round(r.edad), 20);
  assert.ok(llamadas[0].endsWith(`/${RUTA_PREVISION_PRECALCULADA}.gz`));
  assert.ok(llamadas[1].endsWith(`/${RUTA_PREVISION_PRECALCULADA}`));
  llamadas.length = 0;
  const conGz = async (url) => { llamadas.push(url); return url.endsWith(".gz") ? new Response(gzipSync(reciente), { headers: { "content-type": "application/gzip" } }) : new Response("no", { status: 500 }); };
  const g = await leerPrevisionPrecalculada({}, { fetchImpl: conGz, ahora: AHORA });
  assert.equal(g.texto, reciente);
  assert.equal(llamadas.length, 1);

  const vieja = armarJson({ spots: [] }, new Date(AHORA - (MAX_EDAD_PRECALCULADA_MIN + 1) * 60000));
  assert.equal(await leerPrevisionPrecalculada({}, { fetchImpl: servir(vieja), ahora: AHORA }), null);
  assert.equal(await leerPrevisionPrecalculada({}, { fetchImpl: servir("", false), ahora: AHORA }), null);
  assert.equal(await leerPrevisionPrecalculada({}, { fetchImpl: async () => { throw new Error("red"); }, ahora: AHORA }), null);
});

// Nueva Zelanda (2026-12-12, límite de CPU de Cloudflare): /prevision?region=nz
// sirve la del robot tal cual, sin calcular nada.
test("/prevision?region=nz sirve prevision/nz.json del robot sin calcular", async () => {
  const { onRequestGet } = await import("../functions/prevision.js");
  const texto = armarJson({ region: "nz", spots: [{ slug: "nz-piha" }] }, new Date(Date.now() - 5 * 60000));
  const pedidas = [];
  const guardados = { fetch: globalThis.fetch, caches: globalThis.caches };
  const puestas = [];
  globalThis.caches = { default: { match: async () => undefined, put: async (k, r) => { puestas.push([k.url, r.headers.get("x-cv-generado")]); } } };
  globalThis.fetch = async (u) => { pedidas.push(String(u instanceof Request ? u.url : u)); return String(u).endsWith("/prevision/nz.json.gz") ? new Response(gzipSync(texto)) : new Response("no", { status: 500 }); };
  try {
    const r = await onRequestGet({ request: new Request("https://costaviva.org/prevision?region=nz"), env: {}, waitUntil() {} });
    assert.equal(await r.text(), texto);
    assert.deepEqual(pedidas.filter((u) => !u.endsWith("/prevision/nz.json.gz")), [], "no pide nada más");
    const [clave, generado] = puestas.find(([k]) => k.endsWith("/prevision?region=nz"));
    assert.ok(clave);
    assert.ok(Math.abs(Number(generado) - Date.now()) < 5000, "fresca 30 min desde que se lee");
  } finally {
    globalThis.fetch = guardados.fetch;
    globalThis.caches = guardados.caches;
  }
});

test("el robot lee los datos de LINZ del repo como env.ASSETS", async () => {
  const { assetsDelRepo } = await import("../scripts/prevision/precalcular.mjs");
  const a = assetsDelRepo();
  const r = await a.fetch(new URL("https://costaviva.org/datos/nz/linz-puertos.json"));
  assert.equal(r.status, 200);
  assert.ok((await r.json()).tablas);
  assert.equal((await a.fetch("https://costaviva.org/datos/nz/no-existe.json")).status, 404);
});

// 2026-12-29: MeteoGalicia corta la conexión a ratos y contesta a la siguiente;
// el Lagares se quedaba sin caudal hasta la pasada siguiente del robot.
test("caudales: el robot reintenta una vez si se corta la conexión; la Function no", async () => {
  const { datosCaudalTodos } = await import("../functions/prevision.js");
  const original = globalThis.fetch;
  let galicia, jucar, cortes;
  globalThis.fetch = async (u) => {
    if (String(u).includes("meteogalicia")) {
      if (++galicia <= cortes) throw new TypeError("fetch failed");
      return new Response("Caudal medio da auga</td><td>0,20&nbsp; m3/s</td>");
    }
    if (String(u).includes("chj.es")) jucar++;
    return new Response("no", { status: 503 });
  };
  const pasada = async (n, opciones) => { galicia = 0; jucar = 0; cortes = n; return datosCaudalTodos(opciones); };
  try {
    let c = await pasada(1, { reintentar: true, esperaMs: 0 });
    assert.equal(c.lagares.caudal, 0.2);
    assert.equal(c.errores.galicia, undefined);
    assert.equal(galicia, 2);
    assert.equal(jucar, 1, "un HTTP de error no se repite");
    c = await pasada(9, { reintentar: true, esperaMs: 0 });
    assert.equal(c.lagares, null);
    assert.match(c.errores.galicia, /fetch failed/);
    assert.equal(galicia, 2, "un solo reintento");
    c = await pasada(1);
    assert.equal(c.lagares, null);
    assert.equal(galicia, 1, "sin reintento con una persona esperando");
  } finally {
    globalThis.fetch = original;
  }
});

test("el robot pide los caudales con reintento", async () => {
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("../scripts/prevision/precalcular.mjs", import.meta.url), "utf8"), /reintentarCaudales: true/);
});
