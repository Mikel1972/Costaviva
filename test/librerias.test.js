// test/librerias.test.js — arranque sin librerías grandes ni CDN de fuera
// (2027-01-01, pantalla en blanco de minutos en la PWA con poca cobertura).
// Ver assets/js/librerias.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { runInNewContext } from "node:vm";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const sri = (f, alg) => `${alg}-${createHash(alg).update(readFileSync(new URL(`..${f}`, import.meta.url))).digest("base64")}`;

await import("../assets/js/librerias.js");
const { LIBRERIAS, cargar } = globalThis.Librerias;

test("cada librería está alojada aquí, con versión en la carpeta, SRI correcto y su licencia", () => {
  const pares = Object.values(LIBRERIAS).flatMap((l) => [...l.css, ...l.js]);
  assert.ok(pares.length >= 6);
  for (const [url, integridad] of pares) {
    assert.match(url, /^\/assets\/vendor\/[a-z.-]+-\d+\.\d+\.\d+\//, url);
    assert.ok(existsSync(new URL(`..${url}`, import.meta.url)), url);
    assert.equal(integridad, sri(url, integridad.split("-")[0]), `SRI de ${url}`);
    const dir = new URL(`..${url.replace(/[^/]+$/, "")}`, import.meta.url);
    assert.ok(readdirSync(dir).some((f) => /^LICEN[CS]E/.test(f)), `licencia en ${dir.pathname}`);
  }
  assert.ok(existsSync(new URL("../assets/vendor/leaflet-1.9.4/images/marker-icon.png", import.meta.url)), "iconos de Leaflet");
  assert.match(leer("_headers"), /\/assets\/vendor\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/);
});

test("ninguna página ni script pide librerías a cdnjs o jsDelivr", () => {
  const paginas = readdirSync(new URL("..", import.meta.url)).filter((f) => f.endsWith(".html"));
  for (const f of [...paginas, "assets/js/tabla-vista.js", "assets/js/mapa-base.js", "assets/js/librerias.js"]) {
    const s = leer(f).replace(/<!--[\s\S]*?-->/g, "");
    assert.doesNotMatch(s, /(src|href)=["']https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com)\//, f);
    assert.doesNotMatch(s, /["']https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)\/[^"']+\.(js|css)["']/, f);
  }
});

test("index.html: nada grande bloquea el primer pintado; Leaflet justo antes del script del mapa", () => {
  const html = leer("index.html");
  const head = html.slice(0, html.indexOf("</head>"));
  assert.doesNotMatch(head, /<script[^>]+(maplibre|hls|leaflet\.min)/, "ni MapLibre, ni hls.js, ni Leaflet en el <head>");
  assert.doesNotMatch(html, /<script[^>]+src="[^"]*(maplibre|hls)[^"]*"/, "MapLibre y hls.js solo con Librerias.cargar");
  assert.match(head, /<script src="\/assets\/js\/librerias\.js"><\/script>/);
  const leaflet = html.indexOf('<script src="/assets/vendor/leaflet-1.9.4/leaflet.min.js"');
  const velocidad = html.indexOf('<script src="/assets/js/leaflet-velocity.js"></script>');
  const mapa = html.indexOf("const map = L.map(");
  assert.ok(leaflet > html.indexOf("</head>") && leaflet < velocidad && velocidad < mapa, "Leaflet > leaflet-velocity > mapa");
  assert.match(html.slice(leaflet, leaflet + 300), /integrity="sha384-/);
  // Sin Leaflet, aviso y reintentar en la pantalla de inicio.
  assert.match(html, /if \(!window\.L\) \{[\s\S]{0,400}comun\.inicio\.sin_mapa[\s\S]{0,400}location\.reload\(\)/);
  // hls.js y MapLibre, al usarlos.
  assert.match(html, /window\.Librerias\.cargar\("hls"\)/);
  assert.match(html, /window\.Librerias\.cargar\("maplibre"\)\.then\(\(\) => \{\s*window\.Vista3D\.abrir/);
  assert.match(leer("assets/js/mapa-base.js"), /libs\.cargar\("maplibre"\)/);
});

test("el CSS de una librería va antes de los estilos de la página (no los pisa)", () => {
  assert.match(leer("assets/js/librerias.js"), /querySelector\('style, link\[rel="stylesheet"\]:not\(\[href\^="\/assets\/vendor\/"\]\)'\);\s*if \(propio\) document\.head\.insertBefore\(l, propio\);/);
});

test("cargar(): encadena lo que necesita, reintenta tras un fallo y rechaza lo desconocido", async () => {
  await assert.rejects(cargar("nada"), /desconocida/);
  // DOM mínimo: cada <script> «carga» o falla según la lista.
  const anadidos = [];
  let fallar = true;
  const doc = {
    head: { querySelector: () => null, insertBefore(el) { this.appendChild(el); }, appendChild(el) {
      anadidos.push(el.src || el.href);
      if (el.src) setTimeout(() => {
        if (fallar) { el.oyentes.error?.(); return; }
        if (el.src.includes("leaflet.min.js")) globalThis.L = {};
        if (el.src.includes("maplibre-gl.min.js")) globalThis.maplibregl = {};
        if (el.src.includes("leaflet-maplibre-gl.js")) globalThis.L.maplibreGL = () => {};
        el.oyentes.load?.();
      }, 1);
    } },
    querySelector: () => null,
    createElement: () => ({ oyentes: {}, addEventListener(t, f) { this.oyentes[t] = f; } }),
  };
  globalThis.document = doc;
  try {
    await assert.rejects(cargar("maplibre"), /no carga \/assets\/vendor\/leaflet/);
    fallar = false;
    await cargar("maplibre");
    const scripts = anadidos.filter((u) => u.endsWith(".js"));
    assert.deepEqual(scripts.slice(-3).map((u) => u.split("/")[3]), ["leaflet-1.9.4", "maplibre-gl-5.24.0", "maplibre-gl-leaflet-0.1.4"]);
    assert.ok(anadidos.some((u) => u.endsWith("maplibre-gl.min.css")));
    const n = anadidos.length;
    await cargar("maplibre");
    assert.equal(anadidos.length, n, "ya cargada: no se pide otra vez");
  } finally {
    delete globalThis.document; delete globalThis.L; delete globalThis.maplibregl;
  }
});

test("idiomas: las páginas traen solo es.js; i18n.js pide en/pt al momento, con el nonce", () => {
  const js = leer("assets/js/i18n.js");
  assert.match(js, /if \(actual !== "es" && !textos\(\)\[actual\]\)/);
  assert.match(js, /document\.write\('<script src="' \+ src \+ '"' \+ \(nonce \? ' nonce="' \+ nonce \+ '"' : ""\)/);
  for (const f of ["index.html", "tabla.html", "diario.html", "login.html", "empieza.html"]) {
    assert.doesNotMatch(leer(f), /<script[^>]+assets\/i18n\/(en|pt)\.js"/, f);
  }
});

test("service worker: lo que piden las páginas que no son el diario no pasa por él", () => {
  const ctx = { self: { location: { origin: "https://costaviva.org" }, addEventListener() {} }, URL, setTimeout, clearTimeout };
  runInNewContext(leer("sw.js"), ctx);
  const otra = (url, referrer) => runInNewContext(`deOtraPagina(${JSON.stringify({ url, referrer })})`, ctx);
  assert.equal(otra("https://costaviva.org/assets/js/tabla.js", "https://costaviva.org/tabla"), true);
  assert.equal(otra("https://costaviva.org/assets/js/x.js", "https://costaviva.org/"), true);
  assert.equal(otra("https://costaviva.org/assets/js/x.js", "https://costaviva.org/diario?fecha=2027-01-01"), false);
  assert.equal(otra("https://costaviva.org/assets/fonts/a.woff2", "https://costaviva.org/assets/css/costaviva.css"), false);
  assert.equal(otra("https://esm.sh/@supabase/supabase-js@2", "https://costaviva.org/tabla"), false);
  assert.equal(otra("https://costaviva.org/assets/js/x.js", ""), false);
});
