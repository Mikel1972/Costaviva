// Cortes por CPU de Cloudflare (error 1102) y excepciones de /mareas
// (2026-11-21): lecturas compartidas, memos y páginas que no rompen sin datos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerInstantanea, vaciarMemoriaInstantaneas } from "../functions/_lib/instantaneas.js";
import { cargarJson, vaciarMemoJson, huella } from "../functions/_lib/seo/base.js";
import { renderizarPagina } from "../functions/mareas/[slug].js";
import { TTL_PREVISION_CON_ERROR_S } from "../functions/prevision.js";

test("leerInstantanea: tres lecturas a la vez = una descarga y un parse", async () => {
  vaciarMemoriaInstantaneas();
  let bajadas = 0;
  const fetchImpl = async () => { bajadas++; await new Promise((r) => setTimeout(r, 5)); return new Response(JSON.stringify({ generado_en: new Date().toISOString(), x: 1 })); };
  const r = await Promise.all([1, 2, 3].map(() => leerInstantanea("mar/spots.json", { fetchImpl })));
  assert.equal(bajadas, 1);
  assert.deepEqual(r.map((d) => d.x), [1, 1, 1]);
  assert.strictEqual(r[0], r[2]);
  // Un fallo no se queda pegado: la siguiente lectura vuelve a intentarlo.
  vaciarMemoriaInstantaneas();
  let n = 0;
  const falla = async () => { n++; if (n === 1) return new Response("x", { status: 500 }); return new Response(JSON.stringify({ generado_en: new Date().toISOString() })); };
  await assert.rejects(leerInstantanea("a.json", { fetchImpl: falla }));
  assert.ok(await leerInstantanea("a.json", { fetchImpl: falla }));
  vaciarMemoriaInstantaneas();
});

test("cargarJson: con ASSETS, una sola lectura por fichero y por isolate", async () => {
  vaciarMemoJson();
  let lecturas = 0;
  const context = { request: new Request("https://costaviva.org/x"), env: { ASSETS: { fetch: async () => { lecturas++; return new Response('{"especies":[1]}'); } } } };
  const a = await cargarJson(context, "/assets/datos/especies.json");
  const b = await cargarJson(context, "/assets/datos/especies.json");
  assert.equal(lecturas, 1);
  assert.strictEqual(a, b);
  vaciarMemoJson();
});

test("huella: estable, distinta si cambian los datos, y memorizada por objeto", () => {
  const d = { fichas: [1] };
  assert.equal(huella([d, "css"]), huella([d, "css"]));
  assert.notEqual(huella([{ fichas: [1] }, "css"]), huella([{ fichas: [1, 2] }, "css"]));
  assert.notEqual(huella([d, "css"]), huella([d, "css2"]));
});

test("mareas: un spot en error (sin bloques ni marea) da página, no excepción", () => {
  const html = renderizarPagina({ slug: "cadiz", nombre: "Cádiz", lat: 36.5, lon: -6.3, error: "Open-Meteo 429", bloques: [], marea: null }, []);
  assert.match(html, /Tabla de mareas de Cádiz/);
  assert.match(html, /sin dato ahora mismo/);
  assert.doesNotThrow(() => renderizarPagina({ slug: "cadiz", nombre: "Cádiz", error: "x" }, []));
});

test("prevision en error: se guarda poco, no media hora ni nada", () => {
  assert.equal(TTL_PREVISION_CON_ERROR_S, 900);
});

test("assets de NZ: una lectura por isolate; un fallo no se memoriza", async () => {
  const { leerAssetJson, vaciarMemoAssets } = await import("../functions/_lib/assets-memo.js");
  vaciarMemoAssets();
  let n = 0;
  const env = { ASSETS: { fetch: async () => { n++; return n === 1 ? new Response("x", { status: 500 }) : new Response('{"ok":1}'); } } };
  assert.equal(await leerAssetJson(env, "https://costaviva.org/datos/nz/linz-puertos.json"), null);
  const a = await leerAssetJson(env, "https://costaviva.org/datos/nz/linz-puertos.json");
  const b = await leerAssetJson(env, "https://costaviva.org/datos/nz/linz-puertos.json");
  assert.deepEqual(a, { ok: 1 });
  assert.strictEqual(a, b);
  assert.equal(n, 2);
  assert.equal(await leerAssetJson({}, "https://costaviva.org/x.json"), null);
  vaciarMemoAssets();
});

// Límite de CPU de Cloudflare otra vez (aviso del 2026-12-12: más de 100
// cortes en 24 h). Banco local: /prevision?region=nz 600 ms -> 40 ms (y
// precalculada por el robot), /mareas y /spots sin reparsear /prevision.
test("pedirConLimite: /prevision se parsea una vez por isolate (con ASSETS); un fallo no se queda", async () => {
  const { pedirConLimite, vaciarMemoPrevision } = await import("../functions/_lib/seo/base.js");
  vaciarMemoPrevision();
  const guardado = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => { n++; return n === 1 ? new Response("x", { status: 503 }) : new Response('{"spots":[1]}'); };
  try {
    const context = { env: { ASSETS: {} }, waitUntil() {} };
    assert.equal(await pedirConLimite("https://costaviva.org/prevision", 1000, context), null);
    const a = await pedirConLimite("https://costaviva.org/prevision", 1000, context);
    const b = await pedirConLimite("https://costaviva.org/prevision", 1000, context);
    assert.deepEqual(a, { spots: [1] });
    assert.strictEqual(a, b);
    assert.equal(n, 2);
    // Sin ASSETS (tests, scripts) y fuera de /prevision, siempre a la red.
    await pedirConLimite("https://costaviva.org/prevision", 1000, { env: {} });
    await pedirConLimite("https://costaviva.org/meteo/marine?latitude=1", 1000, context);
    await pedirConLimite("https://costaviva.org/meteo/marine?latitude=1", 1000, context);
    assert.equal(n, 5);
  } finally {
    globalThis.fetch = guardado;
    vaciarMemoPrevision();
  }
});

test("LINZ: coeficienteDia solo mira los extremos cercanos al día y da lo mismo", async () => {
  const L = await import("../functions/_lib/nz/mareas-linz.js");
  // Serie sintética de 2 años: una pleamar y una bajamar cada ~6 h 12 min.
  const t0 = Date.UTC(2026, 0, 1);
  const eventos = [];
  for (let i = 0; i < 2 * 705 * 2; i++) eventos.push({ t: t0 + i * 372 * 60000, h: i % 2 ? 0.5 + (i % 7) / 10 : 2.5 + (i % 11) / 10 });
  const ev = L.conTipo(eventos);
  const constantes = { mhws: 3, mlws: 0.4 };
  const lento = (dia) => {
    let max = null;
    ev.forEach((e, i) => {
      if (e.tipo !== "pleamar" || L.etiquetaLocal(e.t, L.ZONA_NZ).slice(0, 10) !== dia) return;
      const c = L.coeficientePleamar(ev, i, constantes);
      if (c !== null && (max === null || c > max)) max = c;
    });
    return max;
  };
  for (const dia of ["2026-01-01", "2026-04-05", "2026-09-27", "2026-12-12", "2027-12-31", "2030-01-01"]) {
    assert.equal(L.coeficienteDia(ev, dia, constantes), lento(dia), dia);
  }
});

test("LINZ: eventosTabla memorizada por años y tabla, sin cambiar el resultado", async () => {
  const L = await import("../functions/_lib/nz/mareas-linz.js");
  const anio = { puertos: { Auckland: L.comprimirEventos([{ t: Date.UTC(2026, 0, 1, 3), h: 3.1 }, { t: Date.UTC(2026, 0, 1, 9), h: 0.9 }]) } };
  const a = L.eventosTabla([anio], "Auckland");
  assert.strictEqual(L.eventosTabla([anio], "Auckland"), a);
  assert.deepEqual(a.map((e) => e.tipo), ["pleamar", "bajamar"]);
  assert.notStrictEqual(L.eventosTabla([{ ...anio }], "Auckland"), a, "otros años, otro cálculo");
});

test("celdas de mar: cotaFueraDeCaja nunca pasa de la distancia real a fuera de la caja", async () => {
  const { cotaFueraDeCaja, claveCaja } = await import("../functions/_lib/copernicus-mar.js");
  const { distanciaKm } = await import("../functions/_lib/instantaneas.js");
  for (const [lat, lon] of [[43.36, -2.51], [36.75, -3.875], [-36.78, 174.99], [-43.61, 172.7], [41.9, -8.867]]) {
    const cota = cotaFueraDeCaja(lat, lon);
    for (let k = 0; k < 2000; k++) {
      const q = [lat + (Math.random() - 0.5), lon + (Math.random() - 0.5)];
      if (claveCaja(q[0], q[1]) !== claveCaja(lat, lon)) assert.ok(distanciaKm(lat, lon, q[0], q[1]) >= cota - 1e-9, `${lat},${lon} -> ${q}`);
    }
  }
});

test("NZ precalculada: el robot la sube como prevision/nz.json", async () => {
  const P = await import("../functions/prevision.js");
  assert.deepEqual([...P.REGIONES_PRECALCULADAS], ["nz"]);
  assert.equal(P.rutaPrecalculadaRegion("nz"), "prevision/nz.json");
  assert.equal(typeof P.calcularPrevisionRegion, "function");
  const yml = (await import("node:fs")).readFileSync(new URL("../.github/workflows/prevision-precalculada.yml", import.meta.url), "utf8");
  assert.match(yml, /precalcular\.mjs \/tmp\/prevision\/nz\.json nz/);
});
