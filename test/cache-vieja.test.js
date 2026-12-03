// Servir la copia vieja y rehacerla detrás (stale-while-revalidate,
// 2026-12-03): conCache (páginas públicas) y /prevision?region=nz. La primera
// visita tras caducar ya no espera a regenerar la página.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

import { conCache, estadoCopia, vidaVieja, TTL_CON_DATOS_S, TTL_FIJA_S, VIEJA_MAX_DATOS_S, VIEJA_MAX_FIJA_S } from "../functions/_lib/seo/base.js";
import { estadoCopiaRegion, TTL_REGION_S, VIEJA_MAX_REGION_S } from "../functions/prevision.js";

const cachesOriginal = globalThis.caches;
const ahoraOriginal = Date.now;
afterEach(() => {
  if (cachesOriginal === undefined) delete globalThis.caches;
  else globalThis.caches = cachesOriginal;
  Date.now = ahoraOriginal;
});

function entorno() {
  const guardado = new Map();
  globalThis.caches = { default: { match: async (k) => guardado.get(k.url)?.clone(), put: async (k, r) => { guardado.set(k.url, r.clone()); } } };
  const pendientes = [];
  const context = { request: new Request("https://costaviva.org/spots/bakio?utm_source=x"), waitUntil: (p) => pendientes.push(p) };
  return { guardado, pendientes, context, esperar: () => Promise.all(pendientes.splice(0)) };
}

test("conCache: nueva, fresca, vieja (servida al momento y rehecha detrás) y caducada", async () => {
  const { context, esperar, guardado } = entorno();
  let t = Date.parse("2026-12-03T10:00:00Z");
  Date.now = () => t;
  let n = 0;
  const generar = async () => ({ html: `<main>version ${++n}</main>`, ttl: TTL_CON_DATOS_S });

  const r1 = await conCache(context, generar);
  assert.equal(r1.headers.get("x-cv-cache"), "nueva");
  assert.equal(r1.headers.get("cache-control"), `public, max-age=${TTL_CON_DATOS_S}`);
  assert.equal(await r1.text(), "<main>version 1</main>");
  await esperar();
  const copia = guardado.get("https://costaviva.org/spots/bakio");
  assert.equal(copia.headers.get("cache-control"), `public, max-age=${TTL_CON_DATOS_S + VIEJA_MAX_DATOS_S}`, "se guarda ttl + vieja");
  assert.equal(copia.headers.get("x-cv-ttl"), String(TTL_CON_DATOS_S));

  t += 10 * 60e3;
  const r2 = await conCache(context, generar);
  assert.equal(r2.headers.get("x-cv-cache"), "fresca");
  assert.equal(r2.headers.get("cache-control"), `public, max-age=${TTL_CON_DATOS_S - 600}`);
  assert.equal(await r2.text(), "<main>version 1</main>");
  assert.equal(n, 1);

  t += 25 * 60e3; // 35 min: vieja
  const r3 = await conCache(context, generar);
  assert.equal(r3.headers.get("x-cv-cache"), "vieja");
  assert.equal(r3.headers.get("cache-control"), "public, max-age=60");
  assert.equal(await r3.text(), "<main>version 1</main>", "se sirve la vieja sin esperar");
  // Otra visita mientras tanto: la vieja o la ya rehecha, nunca una tercera.
  const r3b = await conCache(context, generar);
  assert.ok(["vieja", "fresca"].includes(r3b.headers.get("x-cv-cache")));
  await esperar();
  assert.equal(n, 2, "una sola regeneración por isolate");
  const r4 = await conCache(context, generar);
  assert.equal(r4.headers.get("x-cv-cache"), "fresca");
  assert.equal(await r4.text(), "<main>version 2</main>");

  t += (TTL_CON_DATOS_S + VIEJA_MAX_DATOS_S + 60) * 1000; // más allá de lo servible
  const r5 = await conCache(context, generar);
  assert.equal(r5.headers.get("x-cv-cache"), "nueva");
  assert.equal(await r5.text(), "<main>version 3</main>");
});

test("conCache: copias de antes (sin hora) se sirven tal cual; errores no se guardan", async () => {
  const { context, guardado, esperar } = entorno();
  guardado.set("https://costaviva.org/spots/bakio", new Response("<main>antigua</main>", { headers: { "cache-control": "public, max-age=1800" } }));
  let n = 0;
  const r = await conCache(context, async () => ({ html: `x${++n}` }));
  assert.equal(await r.text(), "<main>antigua</main>");
  assert.equal(n, 0);
  guardado.clear();
  const e = await conCache(context, async () => ({ html: "no", status: 404 }));
  assert.equal(e.status, 404);
  await esperar();
  assert.equal(guardado.size, 0);
});

test("edad de las copias: páginas de datos 45 min viejas como mucho, fijas un día; NZ 30 + 45 min", () => {
  assert.equal(vidaVieja(TTL_CON_DATOS_S), VIEJA_MAX_DATOS_S);
  assert.equal(vidaVieja(300), VIEJA_MAX_DATOS_S);
  assert.equal(vidaVieja(TTL_FIJA_S), VIEJA_MAX_FIJA_S);
  const copia = (minutos, ttl = 1800) => new Response("x", { headers: { "x-cv-generado": String(Date.parse("2026-12-03T10:00:00Z") - minutos * 60e3), "x-cv-ttl": String(ttl) } });
  const ahora = Date.parse("2026-12-03T10:00:00Z");
  assert.deepEqual([10, 40, 80].map((m) => { const e = estadoCopia(copia(m), ahora); return [e.fresca, e.servible]; }), [[true, true], [false, true], [false, false]]);
  assert.equal(estadoCopia(new Response("x"), ahora), null);
  assert.equal(TTL_REGION_S + VIEJA_MAX_REGION_S, 75 * 60, "como MAX_EDAD_PRECALCULADA_MIN de España");
  const region = (min) => new Response("x", { headers: { "x-cv-generado": String(ahora - min * 60e3) } });
  assert.deepEqual([10, 40, 80].map((m) => estadoCopiaRegion(region(m), ahora)), ["fresca", "vieja", "caducada"]);
  assert.equal(estadoCopiaRegion(new Response("x"), ahora), "fresca");
});
