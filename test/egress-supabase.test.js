// Egress de Supabase (2026-12-14): 8,8 GB de "cached egress" de 5 GB del plan
// gratis a los 11 días del ciclo, restricción anunciada para el 21 dic. Lo
// gastaban las Functions (la Cache API es por centro de datos y cada copia
// caducada se volvía a bajar entera), los robots de Actions (cada pasada
// bajaba todo de nuevo) y el navegador (leía el bucket directamente).
// Estas pruebas impiden volver atrás.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join, relative } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { leerConCache, leerInstantanea, vaciarMemoriaInstantaneas, RETENER_S, PREFIJOS_GZ, PREFIJOS_SOLO_GZ, conGz, textoDeGzip } from "../functions/_lib/instantaneas.js";
import { resolverPuntosMar, rutaIndiceCaja, rutaPuntoCelda } from "../functions/_lib/copernicus-mar.js";
import { subidasDe } from "../scripts/fuentes/subidas-gz.mjs";
import { rutaValida, onRequestGet as fg } from "../functions/fg/[[ruta]].js";
import { baseFuentes } from "../assets/js/fuentes-url.js";
import { cacheDisco, podarCacheDisco } from "../scripts/fuentes/cache-disco.mjs";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const BUCKET_PUBLICO = /storage\/v1\/object\/public\/fuentes-gratuitas/;

function ficheros(dir, filtro, fuera = new Set(["node_modules", ".git"])) {
  const out = [];
  for (const n of readdirSync(dir)) {
    if (fuera.has(n)) continue;
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...ficheros(p, filtro, fuera));
    else if (filtro(p)) out.push(p);
  }
  return out;
}

test("el navegador no lee el bucket fuentes-gratuitas de Supabase directamente (va por /fg/)", () => {
  const html = readdirSync(RAIZ).filter((n) => n.endsWith(".html")).map((n) => join(RAIZ, n));
  const otros = ["en", "pt", "assets"].flatMap((d) => ficheros(join(RAIZ, d), (p) => /\.(html|js|mjs)$/.test(p)));
  const sw = [join(RAIZ, "sw.js")];
  const malos = [...html, ...otros, ...sw]
    .filter((p) => relative(RAIZ, p) !== join("assets", "js", "fuentes-url.js"))
    .filter((p) => BUCKET_PUBLICO.test(readFileSync(p, "utf8")))
    .map((p) => relative(RAIZ, p));
  assert.deepEqual(malos, [], "usa URL_FG de assets/js/fuentes-url.js o /fg/<ruta>");
});

test("las Functions solo leen el bucket a través de instantaneas.js (leerConCache)", () => {
  const fs = ficheros(join(RAIZ, "functions"), (p) => p.endsWith(".js"));
  const conUrl = fs.filter((p) => /storage\/v1\/object\/public/.test(readFileSync(p, "utf8"))).map((p) => relative(RAIZ, p));
  assert.deepEqual(conUrl, [join("functions", "_lib", "instantaneas.js")]);
  // Quien construye la URL con baseInstantaneas() tiene que leerla con leerConCache.
  const sinCache = fs
    .filter((p) => !p.endsWith(join("_lib", "instantaneas.js")))
    .filter((p) => { const s = readFileSync(p, "utf8"); return /baseInstantaneas\(/.test(s) && !/leerConCache\(/.test(s); })
    .map((p) => relative(RAIZ, p));
  assert.deepEqual(sinCache, []);
});

test("/fg/ es pública, solo del bucket y sin rutas raras", () => {
  assert.ok(esRutaPermitida("/fg/capas/sst.json"));
  assert.ok(rutaValida("capas/nz/temperatura-agua.json"));
  assert.ok(rutaValida("corrientes-radar/Red%20X/ultimo.json"));
  assert.ok(rutaValida("relieve-emodnet/5/15/12.png"));
  for (const r of ["", "../x.json", "a/../b", "a//b", "a/./b", "a/%2e%2e/b", "a%2Fb", "a?b", "a b"]) assert.equal(rutaValida(r), false, r);
});

test("fuentes-url: /fg/ en el navegador, el bucket fuera de él", () => {
  assert.equal(baseFuentes({ protocol: "https:", origin: "https://costaviva.org" }), "https://costaviva.org/fg/");
  assert.match(baseFuentes(null), /^https:\/\/imncbmizxkorotpeisic\.supabase\.co\/storage\/v1\/object\/public\/fuentes-gratuitas\/$/);
  assert.match(baseFuentes({ protocol: "file:", origin: "null" }), /supabase\.co/);
});

// Cache API de mentira, con clone() como la de verdad.
function cacheFalsa() {
  const m = new Map();
  return { m, match: async (k) => m.get(k.url)?.clone(), put: async (k, r) => { m.set(k.url, new Response(await r.arrayBuffer(), { headers: r.headers })); } };
}

function supabaseFalso(cuerpo, etag) {
  const pedidas = [];
  const fetchImpl = async (url, opts = {}) => {
    const inm = opts.headers?.["if-none-match"];
    pedidas.push({ url, inm });
    if (inm && inm === etag.v) return new Response(null, { status: 304 });
    return new Response(cuerpo.v, { status: 200, headers: { etag: etag.v, "content-type": "application/json" } });
  };
  return { pedidas, fetchImpl };
}

test("leerConCache: fresca sin red; caducada, If-None-Match y 304 sin bajar el cuerpo; cambio, 200", async () => {
  const original = globalThis.caches;
  globalThis.caches = { default: cacheFalsa() };
  try {
    const url = "https://x.supabase.co/storage/v1/object/public/fuentes-gratuitas/prevision/es.json";
    const cuerpo = { v: '{"a":1}' }, etag = { v: '"e1"' };
    const { pedidas, fetchImpl } = supabaseFalso(cuerpo, etag);
    const t0 = Date.parse("2026-12-14T10:00:00Z");
    const a = await leerConCache(url, { fetchImpl, ahora: t0, frescoS: 600 });
    assert.deepEqual([a.cuerpo, a.origen], ['{"a":1}', "red"]);
    const b = await leerConCache(url, { fetchImpl, ahora: t0 + 300e3, frescoS: 600 });
    assert.deepEqual([b.cuerpo, b.origen, pedidas.length], ['{"a":1}', "copia", 1]);
    const c = await leerConCache(url, { fetchImpl, ahora: t0 + 700e3, frescoS: 600 });
    assert.deepEqual([c.cuerpo, c.origen], ['{"a":1}', "304"]);
    assert.equal(pedidas[1].inm, '"e1"');
    // El 304 renueva la hora: fresca otros 10 min sin preguntar.
    await leerConCache(url, { fetchImpl, ahora: t0 + 900e3, frescoS: 600 });
    assert.equal(pedidas.length, 2);
    cuerpo.v = '{"a":2}'; etag.v = '"e2"';
    const d = await leerConCache(url, { fetchImpl, ahora: t0 + 2000e3, frescoS: 600 });
    assert.deepEqual([d.cuerpo, d.origen], ['{"a":2}', "red"]);
    // Supabase caído o restringido (402): se sirve la copia guardada.
    const e = await leerConCache(url, { fetchImpl: async () => new Response("x", { status: 402 }), ahora: t0 + 9000e3, frescoS: 600 });
    assert.deepEqual([e.cuerpo, e.origen], ['{"a":2}', "vieja"]);
    const r = [...globalThis.caches.default.m.values()][0];
    assert.equal(r.headers.get("cache-control"), `public, max-age=${RETENER_S}`);
  } finally {
    if (original === undefined) delete globalThis.caches; else globalThis.caches = original;
  }
});

test("/fg/ sirve el fichero del bucket desde la copia, binario incluido", async () => {
  const original = { caches: globalThis.caches, fetch: globalThis.fetch };
  globalThis.caches = { default: cacheFalsa() };
  const pedidas = [];
  globalThis.fetch = async (u) => { pedidas.push(String(u)); return String(u).endsWith("/capas/sst.json") ? new Response('{"x":1}', { headers: { "content-type": "application/json", etag: '"1"' } }) : new Response("no", { status: 400 }); };
  try {
    const r1 = await fg({ request: new Request("https://costaviva.org/fg/capas/sst.json?t=1"), env: {} });
    assert.equal(r1.status, 200);
    assert.equal(await r1.text(), '{"x":1}');
    assert.equal(r1.headers.get("content-type"), "application/json");
    assert.match(pedidas[0], /supabase\.co\/storage\/v1\/object\/public\/fuentes-gratuitas\/capas\/sst\.json$/);
    const r2 = await fg({ request: new Request("https://costaviva.org/fg/capas/sst.json"), env: {} });
    assert.equal(await r2.text(), '{"x":1}');
    assert.equal(pedidas.length, 1, "la segunda sale de la copia");
    assert.equal((await fg({ request: new Request("https://costaviva.org/fg/no/existe.json"), env: {} })).status, 404);
    assert.equal((await fg({ request: new Request("https://costaviva.org/fg/a/..%2f/b"), env: {} })).status, 404);
  } finally {
    globalThis.fetch = original.fetch;
    if (original.caches === undefined) delete globalThis.caches; else globalThis.caches = original.caches;
  }
});

test("robots: copia en disco que siempre revalida (304) y se poda", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cv-cache-"));
  let ahora = Date.parse("2026-12-14T10:00:00Z");
  const disco = cacheDisco(dir, { ahora: () => ahora });
  const antes = globalThis.__cvCacheInstantaneas;
  globalThis.__cvCacheInstantaneas = disco;
  try {
    vaciarMemoriaInstantaneas();
    const cuerpo = { v: JSON.stringify({ generado_en: "2026-12-14T05:00:00Z", puntos: [1] }) }, etag = { v: '"m1"' };
    const { pedidas, fetchImpl } = supabaseFalso(cuerpo, etag);
    const a = await leerInstantanea("mar/spots.json", { fetchImpl, ahora });
    vaciarMemoriaInstantaneas(); // otra pasada del robot
    const b = await leerInstantanea("mar/spots.json", { fetchImpl, ahora: ahora + 60e3 });
    assert.deepEqual(a, b);
    assert.equal(pedidas.length, 2, "revalida siempre, aunque mar/ esté fresca 6 h");
    assert.equal(pedidas[1].inm, '"m1"');
    ahora += (RETENER_S + 1) * 1000;
    assert.equal(podarCacheDisco(dir, ahora), 1);
  } finally {
    vaciarMemoriaInstantaneas();
    if (antes === undefined) delete globalThis.__cvCacheInstantaneas; else globalThis.__cvCacheInstantaneas = antes;
  }
});

test("prevision-precalculada.yml guarda la copia en disco entre pasadas", () => {
  const wf = readFileSync(join(RAIZ, ".github/workflows/prevision-precalculada.yml"), "utf8");
  assert.match(wf, /uses: actions\/cache@v\d+/, "con cualquier versión (Dependabot la sube)");
  assert.equal((wf.match(/CV_CACHE_INSTANTANEAS:/g) || []).length, 2);
  assert.match(readFileSync(join(RAIZ, "scripts/prevision/precalcular.mjs"), "utf8"), /import "\.\.\/fuentes\/cache-disco\.mjs";/);
});

function kvFalso() {
  const m = new Map();
  let escrituras = 0;
  return {
    m,
    get escrituras() { return escrituras; },
    async getWithMetadata(k) { const e = m.get(k); return e ? { value: e.value, metadata: e.metadata } : { value: null, metadata: null }; },
    async put(k, value, { metadata }) { escrituras++; m.set(k, { value, metadata }); },
  };
}

test("KV (env.FUENTES_KV): un centro baja la versión nueva y los demás la leen de KV; 304 sin escribir", async () => {
  const original = globalThis.caches;
  try {
    const url = "https://x.supabase.co/storage/v1/object/public/fuentes-gratuitas/mar/celdas/1_2.json";
    const kv = kvFalso();
    const cuerpo = { v: '{"c":1}' }, etag = { v: '"k1"' };
    const { pedidas, fetchImpl } = supabaseFalso(cuerpo, etag);
    const t0 = Date.parse("2026-12-14T10:00:00Z");
    globalThis.caches = { default: cacheFalsa() }; // centro A
    assert.equal((await leerConCache(url, { fetchImpl, ahora: t0, frescoS: 600, kv })).origen, "red");
    assert.equal(kv.escrituras, 1);
    globalThis.caches = { default: cacheFalsa() }; // centro B: de KV, sin Supabase
    const b = await leerConCache(url, { fetchImpl, ahora: t0 + 60e3, frescoS: 600, kv });
    assert.deepEqual([b.cuerpo, b.origen, pedidas.length], ['{"c":1}', "kv", 1]);
    globalThis.caches = { default: cacheFalsa() }; // centro C, pasada la frescura: 304 con el ETag de KV
    const c = await leerConCache(url, { fetchImpl, ahora: t0 + 3600e3, frescoS: 600, kv });
    assert.deepEqual([c.cuerpo, c.origen, pedidas[1].inm, kv.escrituras], ['{"c":1}', "304", '"k1"', 1]);
  } finally {
    if (original === undefined) delete globalThis.caches; else globalThis.caches = original;
  }
});

test("los pasados de MET de antes de ayer no se revalidan cada 15 min", async () => {
  const { ttlEdge } = await import("../functions/_lib/instantaneas.js");
  const ahora = Date.parse("2026-12-14T10:00:00Z");
  assert.equal(ttlEdge("atmosfera/pasado/es/2026-12-10-spots.json", 900, ahora), RETENER_S);
  assert.equal(ttlEdge("atmosfera/pasado/nz/2026-12-13-rejilla.json", 900, ahora), 900);
  assert.equal(ttlEdge("atmosfera/pasado/es/2026-12-14-spots.json", 900, ahora), 900);
});

// --- Celdas de mar: índice + una celda comprimida (2026-12-14) -------------
// mar/celdas/* era lo que más gastaba tras el arreglo anterior (~560 MB/día):
// los buscadores renderizan /spots/<slug> desde ~55 centros de datos y cada
// /meteo/marine de un punto leía la caja entera (0,2-0,8 MB) para servir UNA
// celda. Ahora: índice de la caja (solo coordenadas) + la celda en .gz.
const CAJA = JSON.parse(readFileSync(join(RAIZ, "test/fixtures/copernicus-celdas-86_-6.json"), "utf8"));
const BASE_FG = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas/";

function bucketCeldas({ conIndice = true, conPuntos = true } = {}) {
  const objetos = new Map();
  objetos.set("mar/celdas/86_-6.json", Buffer.from(JSON.stringify(CAJA)));
  if (conIndice) objetos.set("mar/celdas-i/86_-6.json", Buffer.from(JSON.stringify({ v: 1, puntos: CAJA.puntos.map((p) => [p.lat, p.lon]) })));
  if (conPuntos) {
    const { puntos, ...cabecera } = CAJA;
    for (const p of puntos) {
      for (const [ruta, cuerpo] of subidasDe(`mar/punto/${p.lat}_${p.lon}.json`, Buffer.from(JSON.stringify({ ...cabecera, puntos: [p] })))) objetos.set(ruta, cuerpo);
    }
  }
  const pedidas = [];
  let bytes = 0;
  const fetchImpl = async (url) => {
    const ruta = String(url).slice(BASE_FG.length);
    pedidas.push(ruta);
    const o = objetos.get(ruta);
    if (!o) return new Response("not found", { status: 400 });
    bytes += o.length;
    return new Response(o, { headers: { etag: `"${ruta}"` } });
  };
  return { pedidas, fetchImpl, get bytes() { return bytes; }, objetos };
}

test("celda de mar: lee el índice y UNA celda comprimida, no la caja entera", async () => {
  vaciarMemoriaInstantaneas();
  const b = bucketCeldas();
  const ahora = Date.parse(CAJA.generado_en) + 3600e3;
  const [c] = await resolverPuntosMar([{ lat: 43.36, lon: -2.52 }], { fetchImpl: b.fetchImpl, ahora });
  assert.deepEqual(b.pedidas, ["mar/celdas-i/86_-6.json", "mar/punto/43.3616_-2.5273.json.gz"]);
  assert.deepEqual(c.punto, CAJA.puntos[0]);
  assert.equal(c.inicio, Date.parse(CAJA.inicio));
  assert.ok(b.bytes * 2 < b.objetos.get("mar/celdas/86_-6.json").length, `${b.bytes} bytes`);
  // El mismo resultado que con el formato anterior (sin índice: la caja).
  vaciarMemoriaInstantaneas();
  const viejo = bucketCeldas({ conIndice: false, conPuntos: false });
  const [d] = await resolverPuntosMar([{ lat: 43.36, lon: -2.52 }], { fetchImpl: viejo.fetchImpl, ahora });
  assert.deepEqual([d.punto, d.inicio, d.d], [c.punto, c.inicio, c.d]);
  assert.ok(viejo.pedidas.includes("mar/celdas/86_-6.json"));
  // Índice sin el fichero de la celda (subida a medias): la caja.
  vaciarMemoriaInstantaneas();
  const medias = bucketCeldas({ conPuntos: false });
  const [e] = await resolverPuntosMar([{ lat: 43.36, lon: -2.52 }], { fetchImpl: medias.fetchImpl, ahora });
  assert.deepEqual(e.punto, CAJA.puntos[0]);
  // La celda caducada sigue siendo un error, no un dato viejo.
  vaciarMemoriaInstantaneas();
  await assert.rejects(resolverPuntosMar([{ lat: 43.36, lon: -2.52 }], { fetchImpl: bucketCeldas().fetchImpl, ahora: Date.parse(CAJA.generado_en) + 40 * 3600e3 }), /caducada/);
  vaciarMemoriaInstantaneas();
});

test("subidas: prevision/ y los grandes, normal y .gz; mar/punto/ solo .gz; el resto, tal cual", async () => {
  const cuerpo = Buffer.from('{"generado_en":"x","spots":[]}');
  assert.deepEqual(subidasDe("prevision/es.json", cuerpo).map(([r]) => r), ["prevision/es.json", "prevision/es.json.gz"]);
  assert.deepEqual(subidasDe("mar/punto/43.1_-2.json", cuerpo).map(([r]) => r), ["mar/punto/43.1_-2.json.gz"]);
  assert.deepEqual(subidasDe("mar/celdas-i/86_-6.json", cuerpo).map(([r]) => r), ["mar/celdas-i/86_-6.json"]);
  assert.deepEqual(subidasDe("mar/spots.json", cuerpo).map(([r]) => r), ["mar/spots.json", "mar/spots.json.gz"]);
  assert.deepEqual(subidasDe("capas/sst.json", cuerpo), [["capas/sst.json", cuerpo]]);
  const [, gz] = subidasDe("prevision/es.json", cuerpo)[1];
  assert.equal(await textoDeGzip(gz), String(cuerpo));
  assert.equal(await textoDeGzip(cuerpo), String(cuerpo), "ya descomprimido por el camino: tal cual");
  // Lo que se sube comprimido es lo que las Functions leen comprimido.
  for (const p of PREFIJOS_SOLO_GZ) assert.ok(PREFIJOS_GZ.includes(p));
  assert.ok(conGz("mar/punto/1_2.json") && conGz("prevision/nz.json") && !conGz("mar/celdas/1_2.json"));
});

test("leerConCache con gz: guarda el texto, revalida el .gz con 304 y sin .gz lee el normal", async () => {
  const original = globalThis.caches;
  globalThis.caches = { default: cacheFalsa() };
  try {
    const url = "https://x.supabase.co/storage/v1/object/public/fuentes-gratuitas/prevision/es.json";
    const texto = '{"generado_en":"2026-12-14T10:00:00Z"}';
    const pedidas = [];
    let hayGz = false;
    const fetchImpl = async (u, opts = {}) => {
      pedidas.push([u, opts.headers?.["if-none-match"] || ""]);
      if (u.endsWith(".gz")) {
        if (!hayGz) return new Response("no", { status: 400 });
        if (opts.headers?.["if-none-match"] === '"g1"') return new Response(null, { status: 304 });
        return new Response(gzipSync(texto), { headers: { etag: '"g1"', "content-type": "application/gzip" } });
      }
      return new Response(texto, { headers: { etag: '"p1"' } });
    };
    const t0 = Date.parse("2026-12-14T10:00:00Z");
    const a = await leerConCache(url, { fetchImpl, ahora: t0, frescoS: 600, gz: true });
    assert.deepEqual([a.cuerpo, pedidas.map(([u]) => u.split("/").pop())], [texto, ["es.json.gz", "es.json"]]);
    hayGz = true;
    pedidas.length = 0;
    const b = await leerConCache(url, { fetchImpl, ahora: t0 + 1000, frescoS: 600, gz: true });
    assert.deepEqual([b.cuerpo, b.origen, pedidas.length], [texto, "red", 1]);
    const c = await leerConCache(url, { fetchImpl, ahora: t0 + 700e3, frescoS: 600, gz: true });
    assert.deepEqual([c.cuerpo, c.origen, pedidas[1][1]], [texto, "304", '"g1"']);
  } finally {
    if (original === undefined) delete globalThis.caches; else globalThis.caches = original;
  }
});

test("descargar-ibi.py escribe el índice y un fichero por celda con el nombre que lee la Function", () => {
  const py = readFileSync(join(RAIZ, "scripts/fuentes/descargar-ibi.py"), "utf8");
  assert.match(py, /escribir_indice_y_puntos\(a\.salida, clave, lista, cabecera\)/);
  assert.match(py, /"mar", "celdas-i", f"\{clave\}\.json"/);
  assert.match(py, /"mar", "punto", f"\{num_js\(p\['lat'\]\)\}_\{num_js\(p\['lon'\]\)\}\.json"/);
  assert.equal(rutaIndiceCaja("86_-6"), "mar/celdas-i/86_-6.json");
  assert.equal(rutaPuntoCelda(44, -2.5), "mar/punto/44_-2.5.json");
  assert.match(readFileSync(join(RAIZ, "scripts/fuentes/subir-storage.mjs"), "utf8"), /subidasDe\(remota/);
});
