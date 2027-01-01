// EE. UU. (Florida, fase 1, 2026-12-24): todo OCULTO. Falla si algo de
// EE. UU. sale en el sitemap, sin noindex, en una página o menú públicos,
// en el especies.json público, con hreflang, o si sus datos responden a
// alguien que no sea un administrador con USA_ACTIVO = "true".
// Sin red: fetch, caché y ASSETS simulados como en test/nz-fase2.test.js.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { onRequestGet, SPOTS, SPOTS_ES } from "../functions/prevision.js";
import { onRequestGet as datosUS } from "../functions/us/datos.js";
import { REGIONES_ACTIVAS, REGIONES_SOLO_ADMIN, interruptorRegion, spotsDeRegion, especiesVisibles } from "../functions/_lib/regiones-activas.js";
import { autorizarRegion, regionDeUrl } from "../functions/_lib/vista-previa.js";
import { decisionUS, esRutaUS, conNoindexUS, X_ROBOTS_US } from "../functions/_lib/us/oculto-us.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { urlsSitemap } from "../functions/_lib/seo/sitemap.js";
import { SPOTS_US } from "../functions/_lib/us/spots-us.js";
import { vaciarMemoriaInstantaneas } from "../functions/_lib/instantaneas.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const json = (r) => JSON.parse(leer(r));

// ---------------------------------------------------------------------------
// Interruptor y región
// ---------------------------------------------------------------------------
test("us NO está en REGIONES_ACTIVAS ni sus spots en SPOTS", () => {
  assert.ok(!REGIONES_ACTIVAS.includes("us"));
  assert.equal(REGIONES_SOLO_ADMIN.us, "USA_ACTIVO");
  assert.equal(spotsDeRegion("us").length, 30);
  assert.ok(!SPOTS.some((s) => s.slug.startsWith("us-") || s.pais === "us"));
  assert.ok(!SPOTS_ES.some((s) => s.slug.startsWith("us-")));
  assert.equal(regionDeUrl(new URL("https://x/prevision?region=us")), "us");
});

test("USA_ACTIVO: solo el texto true lo enciende (apagado por defecto)", () => {
  assert.equal(interruptorRegion("us", {}), false);
  assert.equal(interruptorRegion("us", undefined), false);
  for (const v of ["false", "1", "yes", "", " "]) assert.equal(interruptorRegion("us", { USA_ACTIVO: v }), false, v);
  for (const v of ["true", "TRUE", " true "]) assert.equal(interruptorRegion("us", { USA_ACTIVO: v }), true, v);
  assert.equal(interruptorRegion("nz", {}), true, "las demás regiones no tienen este interruptor");
});

test("autorizarRegion(us): solo admin y solo con USA_ACTIVO; la clave de vista previa no vale", async () => {
  const req = (h = {}, q = "") => new Request(`https://c.org/prevision?region=us${q}`, { headers: h });
  const admin = async () => ({ ok: true });
  const noAdmin = async () => ({ ok: false });
  const ON = { USA_ACTIVO: "true", VISTA_PREVIA_CLAVE: "abc" };
  // Apagado: nadie, ni el admin.
  assert.equal((await autorizarRegion(req({ Authorization: "Bearer x" }), {}, "us", { comprobarAdmin: admin })).ok, false);
  // Encendido: el admin sí; sin token, con otro usuario o con la clave, no.
  assert.deepEqual(await autorizarRegion(req({ Authorization: "Bearer x" }), ON, "us", { comprobarAdmin: admin }), { ok: true, publica: false, via: "admin" });
  assert.equal((await autorizarRegion(req(), ON, "us", { comprobarAdmin: admin })).ok, false);
  assert.equal((await autorizarRegion(req({ Authorization: "Bearer x" }), ON, "us", { comprobarAdmin: noAdmin })).ok, false);
  assert.equal((await autorizarRegion(req({}, "&clave=abc"), ON, "us", { comprobarAdmin: admin })).ok, false);
});

// ---------------------------------------------------------------------------
// /prevision?region=us y /us/datos con fetch simulado
// ---------------------------------------------------------------------------
const fetchOriginal = globalThis.fetch;
const cachesOriginal = globalThis.caches;
after(() => {
  globalThis.fetch = fetchOriginal;
  if (cachesOriginal === undefined) delete globalThis.caches;
  else globalThis.caches = cachesOriginal;
});
function montarEntorno({ admin = false } = {}) {
  const llamadas = { bucket: [], supabase: [], otras: [] };
  vaciarMemoriaInstantaneas();
  const guardado = new Map();
  globalThis.caches = {
    default: {
      match: async (k) => { const r = guardado.get(k.url); return r ? r.clone() : undefined; },
      put: async (k, r) => { guardado.set(k.url, r.clone()); },
    },
  };
  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);
    if (/\/fuentes-gratuitas\//.test(u)) { llamadas.bucket.push(u); return new Response("{}", { status: 404 }); }
    if (/supabase\.co\/auth\/v1\/user/.test(u)) {
      llamadas.supabase.push(u);
      const ok = admin && /Bearer token-admin/.test(opciones.headers?.Authorization || "");
      return ok ? new Response(JSON.stringify({ id: "u1" })) : new Response("{}", { status: 401 });
    }
    if (/rpc\/es_admin/.test(u)) { llamadas.supabase.push(u); return new Response(JSON.stringify(admin)); }
    llamadas.otras.push(u);
    return new Response("[]", { status: 404 });
  };
  const ASSETS = {
    fetch: async (url) => {
      const ruta = new URL(url).pathname;
      try { return new Response(leer(ruta.slice(1)), { headers: { "content-type": "application/json" } }); } catch { return new Response("", { status: 404 }); }
    },
  };
  const pendientes = [];
  const contexto = (url, { headers = {}, env = {} } = {}) => ({
    request: new Request(url, { headers }), env: { ASSETS, ...env }, waitUntil: (p) => pendientes.push(p),
  });
  return { llamadas, guardado, contexto, esperar: () => Promise.all(pendientes) };
}

test("/prevision?region=us: 404 sin interruptor (también al admin) y sin pedir nada", async () => {
  const e = montarEntorno({ admin: true });
  const r = await onRequestGet(e.contexto("https://c.org/prevision?region=us", { headers: { Authorization: "Bearer token-admin" } }));
  assert.equal(r.status, 404);
  assert.equal(e.llamadas.bucket.length + e.llamadas.supabase.length, 0);
  assert.equal(e.guardado.size, 0);
});

test("/prevision?region=us: con interruptor, 404 a un usuario normal y a quien no tiene sesión", async () => {
  for (const headers of [{}, { Authorization: "Bearer token-otro" }]) {
    const e = montarEntorno({ admin: false });
    const r = await onRequestGet(e.contexto("https://c.org/prevision?region=us&clave=x", { headers, env: { USA_ACTIVO: "true", VISTA_PREVIA_CLAVE: "x" } }));
    assert.equal(r.status, 404);
    assert.equal(e.llamadas.bucket.length, 0);
  }
});

test("/prevision?region=us: admin + interruptor = 200, solo Florida, marea NOAA, especies FWC, sin caché compartida", async () => {
  const e = montarEntorno({ admin: true });
  const r = await onRequestGet(e.contexto("https://c.org/prevision?region=us", { headers: { Authorization: "Bearer token-admin" }, env: { USA_ACTIVO: "true" } }));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "private, no-store");
  const d = await r.json();
  assert.equal(d.region, "us");
  assert.equal(d.spots.length, 30);
  assert.ok(d.spots.every((s) => s.slug.startsWith("us-fl-") && s.pais === "us"));
  const conMarea = d.spots.filter((s) => s.marea?.fuente === "NOAA CO-OPS tide predictions");
  assert.equal(conMarea.length, 30, "todas con la marea de NOAA aunque falte el oleaje");
  assert.match(d.atribuciones.marea, /NOAA/);
  assert.equal(d.especies.especies.length, 10);
  await e.esperar();
  assert.ok(![...e.guardado.keys()].some((k) => k.endsWith("prevision?region=us")), "la caché pública no guarda EE. UU.");
});

test("/us/datos: 404 sin interruptor o sin admin; 200 privado al admin", async () => {
  let e = montarEntorno({ admin: true });
  assert.equal((await datosUS(e.contexto("https://c.org/us/datos", { headers: { Authorization: "Bearer token-admin" } }))).status, 404);
  e = montarEntorno({ admin: false });
  assert.equal((await datosUS(e.contexto("https://c.org/us/datos", { headers: { Authorization: "Bearer token-otro" }, env: { USA_ACTIVO: "true" } }))).status, 404);
  e = montarEntorno({ admin: true });
  const r = await datosUS(e.contexto("https://c.org/us/datos", { headers: { Authorization: "Bearer token-admin" }, env: { USA_ACTIVO: "true" } }));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "private, no-store");
  assert.equal(r.headers.get("x-robots-tag"), X_ROBOTS_US);
  assert.equal((await r.json()).especies.length, 10);
});

// ---------------------------------------------------------------------------
// Middleware: 404 / portada sin interruptor; noindex, nofollow siempre
// ---------------------------------------------------------------------------
test("decisionUS: sin interruptor, /us/... 404 y la app con ?region=us a la portada", () => {
  const off = {};
  assert.deepEqual(decisionUS("https://costaviva.org/us/species?id=us-snook", off), { us: true, noEncontrada: true, redirigir: null });
  assert.deepEqual(decisionUS("https://costaviva.org/?region=us", off), { us: true, noEncontrada: false, redirigir: "/" });
  assert.deepEqual(decisionUS("https://costaviva.org/tabla?region=US", off), { us: true, noEncontrada: false, redirigir: "/" });
  assert.equal(decisionUS("https://costaviva.org/prevision?region=us", off).redirigir, null, "su Function da 404");
  assert.deepEqual(decisionUS("https://costaviva.org/?region=nz", off), { us: false, noEncontrada: false, redirigir: null });
  assert.deepEqual(decisionUS("https://costaviva.org/en/spots", off), { us: false, noEncontrada: false, redirigir: null });
  const on = { USA_ACTIVO: "true" };
  assert.deepEqual(decisionUS("https://costaviva.org/us/species", on), { us: true, noEncontrada: false, redirigir: null });
  assert.deepEqual(decisionUS("https://costaviva.org/?region=us", on), { us: true, noEncontrada: false, redirigir: null });
  assert.ok(esRutaUS("https://costaviva.org/us/datos"));
  assert.ok(!esRutaUS("https://costaviva.org/usuarios"));
});

test("noindex, nofollow: cabecera del middleware, _headers y meta de la página", () => {
  const r = conNoindexUS(new Response("x", { status: 200, headers: { "x-robots-tag": "index" } }));
  assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow");
  const mw = leer("functions/_middleware.js");
  assert.match(mw, /decisionUS\(request\.url, context\.env\)/);
  assert.match(mw, /if \(us\.us\) return conNoindexUS\(respuesta\);/);
  assert.match(leer("_headers"), /\n\/us\/\*\n {2}X-Robots-Tag: noindex, nofollow\n/);
  const html = leer("us/species.html");
  assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
  assert.ok(esRutaPermitida("/us/species") && esRutaPermitida("/us/datos"));
  assert.ok(!esRutaPermitida("/datos/us/especies-us.json"), "los datos de EE. UU. nunca se sirven tal cual");
  assert.ok(!esRutaPermitida("/datos/us/noaa-mareas-2026.json"));
});

// ---------------------------------------------------------------------------
// Fuera de todo lo público
// ---------------------------------------------------------------------------
test("sitemap.xml y el generador del sitemap: ninguna ruta de EE. UU.", () => {
  const xml = leer("sitemap.xml");
  assert.doesNotMatch(xml, /\/us\/|us-fl-|region=us|florida/i);
  const urls = urlsSitemap({
    spots: SPOTS, especies: json("assets/datos/especies.json"), tipoFondo: json("assets/datos/tipo-fondo.json"),
    profundidad: json("assets/datos/profundidad-spots.json"), formacion: json("assets/datos/formacion.json"),
    formacionEn: json("assets/datos/formacion.en.json"), formacionPt: json("assets/datos/formacion.pt.json"),
  });
  const todas = JSON.stringify(urls);
  assert.doesNotMatch(todas, /\/us\/|us-fl-|region=us|florida/i);
  assert.doesNotMatch(leer("robots.txt"), /\/us\b/);
});

test("el especies.json público no lleva especies de EE. UU.; las de Florida no son visibles", () => {
  const pub = json("assets/datos/especies.json");
  assert.ok(!pub.especies.some((e) => e.pais === "us" || String(e.id).startsWith("us-")));
  assert.doesNotMatch(JSON.stringify(pub), /myfwc\.com/);
  const us = json("datos/us/especies-us.json");
  assert.equal(especiesVisibles(us.especies).length, 0, "con us apagada, ninguna especie de Florida es pública");
});

function ficheros(dir, ext, fuera = []) {
  const out = [];
  for (const n of readdirSync(join(RAIZ, dir))) {
    const r = dir === "." ? n : `${dir}/${n}`;
    if (n.startsWith(".") || n === "node_modules" || fuera.some((f) => r === f || r.startsWith(`${f}/`))) continue;
    const st = statSync(join(RAIZ, r));
    if (st.isDirectory()) out.push(...ficheros(r, ext, fuera));
    else if (ext.some((x) => n.endsWith(x))) out.push(r);
  }
  return out;
}

test("ninguna página ni plantilla pública enlaza a EE. UU. (ni hreflang, ni menú, ni selector)", () => {
  // Páginas HTML del repo (menos la propia de EE. UU.) y las páginas SEO.
  const html = ficheros(".", [".html"], ["us", "test", "scripts", "datos", "datos-robots", "supabase"]);
  for (const f of html) {
    const t = leer(f);
    assert.doesNotMatch(t, /href="[^"]*(\/us\/|\/us"|region=us)/i, f);
    assert.doesNotMatch(t, /hreflang="en-US"/i, f);
  }
  // rutas-publicas.js y el middleware nombran /us/ a propósito (lista blanca
  // y ocultación); lo que no puede haber es un enlace en una página.
  for (const f of ficheros("functions", [".js"], ["functions/us", "functions/_lib/us", "functions/_lib/rutas-publicas.js", "functions/_middleware.js"])) {
    const t = leer(f);
    assert.doesNotMatch(t, /hreflang[^\n]*(us\b|en-US)/i, f);
    assert.doesNotMatch(t, /["'`]\/us\/species/, f);
  }
  // Selector de región del mapa y etiquetas de región: sin EE. UU.
  const idx = leer("index.html");
  const vistas = idx.slice(idx.indexOf("const VISTAS_REGION = {"), idx.indexOf("};", idx.indexOf("const VISTAS_REGION = {")));
  assert.doesNotMatch(vistas, /\bus:|florida/i);
  assert.match(idx, /for \(const \[id, vista, region\] of \[\["es", "es", "es"\], \["nz", "nz", "nz"\]\]\)/);
  // La caja de datos de EE. UU. solo existe con ?region=us.
  assert.match(idx, /if \(REGION_URL && REGION_URL\.region === "us"\) \{\n {2}REGIONES_DATOS\.us = /);
  assert.ok(!/^\s+us: \{ caja:/m.test(idx.slice(idx.indexOf("const REGIONES_DATOS = {"), idx.indexOf("};", idx.indexOf("const REGIONES_DATOS = {")))));
});

test("sin redes sociales ni marketing de EE. UU.", () => {
  const marketing = ficheros("scripts/marketing", [".mjs", ".js", ".json"]);
  for (const f of marketing) assert.doesNotMatch(leer(f), /us-fl-|costaviva\.us|florida/i, f);
  for (const f of ficheros(".github/workflows", [".yml"])) {
    if (/marketing|reel|instagram|publicar/.test(f)) assert.doesNotMatch(leer(f), /florida|region us|--region us/i, f);
  }
});

test("los robots de datos solo piden Florida con la variable USA_ACTIVO", () => {
  const fg = leer(".github/workflows/fuentes-gratuitas.yml");
  const paso = fg.slice(fg.indexOf("- name: Mar de los spots de Florida"), fg.indexOf("- name: Capas de NZ"));
  assert.match(paso, /if: \$\{\{ vars\.USA_ACTIVO == 'true' \}\}/);
  assert.match(fg, /USA_ACTIVO: \$\{\{ vars\.USA_ACTIVO \}\}/);
  assert.match(leer("scripts/fuentes/instantanea-met.mjs"), /if \(usaActivo\(\)\) \{/);
});

test("los datos de EE. UU. del repo no llevan claves ni datos personales", () => {
  for (const f of ["datos/us/especies-us.json", "datos/us/noaa-estaciones.json", "functions/_lib/us/spots-us.js"]) {
    const t = leer(f);
    assert.doesNotMatch(t, /@[a-z0-9-]+\.[a-z]{2,}|api[_-]?key|token|password|secret/i, f);
  }
  assert.ok(SPOTS_US.every((s) => s.slug.startsWith("us-fl-")));
});
