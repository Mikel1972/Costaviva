// Nunca Open-Meteo (2026-12-05 la web; 2026-12-14 toda la app y los robots,
// Mikel: su API gratuita es solo no comercial y Costaviva cobra
// suscripciones). Salen de MET Norway (atmósfera), ERA5 (pasado), ECMWF
// Open Data (rachas) y Copernicus Marine (mar, IBI en España, GLOBAL en NZ).
// Este test:
//   - simula la red (fetch, caché y ASSETS) y comprueba que ni el proxy, ni
//     /prevision, ni /viento-campo piden nada a un host de Open-Meteo, ni con
//     OPEN_METEO_API_KEY o FUENTE_*=openmeteo puestos en el entorno;
//   - lee TODO el código servido (functions/, assets/, *.html, _headers,
//     _redirects) y el de los robots (scripts/, .github/) y falla si aparece
//     un host de Open-Meteo, OPEN_METEO_API_KEY, pedirOpenMeteo y compañía,
//     un import de open-meteo.js o "openmeteo" como fuente.

import { test, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { PROXY_PERMITIDO } from "../functions/_lib/proxy-meteo.js";
import { pedirDatosMeteo, fuenteDeVariable } from "../functions/_lib/fuentes.js";
import { vaciarMemoriaInstantaneas } from "../functions/_lib/instantaneas.js";
import { onRequestGet as proxy } from "../functions/meteo/[api].js";
import { onRequestGet as prevision, SPOTS_ES } from "../functions/prevision.js";
import { onRequestGet as vientoCampo } from "../functions/viento-campo.js";
import { SPOTS_NZ } from "../functions/_lib/nz/spots-nz.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const HORA = 3600e3;
const HOSTS_OPEN_METEO = /(^|\/\/|\.)((customer-)?(api|marine-api|archive-api|historical-forecast-api|air-quality-api|ensemble-api|seasonal-api|climate-api|flood-api|geocoding-api)\.)?open-meteo\.com/;

// --- Instantáneas sintéticas, alrededor de "ahora" --------------------------
const AHORA = Date.now();
const INICIO_MET = Math.floor(AHORA / HORA) * HORA - 2 * HORA;
const serieMet = (k = 0) => {
  const n = 96;
  const col = (f) => Array.from({ length: n }, (_, i) => f(i));
  return { inicio: INICIO_MET, horas: n, p: col((i) => 1015 + k * 0.1 + i * 0.01), t: col(() => 14), c: col(() => 50), ws: col(() => 5), wd: col(() => 270), pr: col(() => 0) };
};
function instMet(spots, cajas, paso) {
  const puntos = spots.map((s, k) => ({ id: s.slug, tipo: "spot", lat: s.lat, lon: s.lon, serie: serieMet(k) }));
  for (const c of cajas) for (let la = c.latMin; la <= c.latMax; la += paso) for (let lo = c.lonMin; lo <= c.lonMax; lo += paso) {
    puntos.push({ id: `r${la}_${lo}`, tipo: "rejilla", lat: la, lon: lo, serie: serieMet() });
  }
  return { generado_en: new Date(AHORA - HORA).toISOString(), rejilla: { paso, cajas }, puntos };
}
const INICIO_MAR = Math.floor(AHORA / 86400e3) * 86400e3 - 2 * 86400e3;
function puntoMar(id, lat, lon) {
  const n = 24 * 8;
  const col = (v) => Array.from({ length: n }, () => v);
  return { id, tipo: "spot", lat, lon, wh: col(1.4), wd: col(300), wp: col(9), wpp: col(12), sst: col(15.2), sl: col(0.4), cv: col(0.5), cd: col(90), swh: col(1.1), swp: col(10), swd: col(310) };
}
function instMar(spots) {
  return { generado_en: new Date(AHORA - 3 * HORA).toISOString(), inicio: new Date(INICIO_MAR).toISOString(), horas: 24 * 8, puntos: spots.map((s) => puntoMar(s.slug, s.lat, s.lon)) };
}
const BUCKET = {
  "atmosfera/todos.json": instMet(SPOTS_ES, [{ latMin: 35, latMax: 44, lonMin: -10, lonMax: 5 }, { latMin: 27, latMax: 30, lonMin: -19, lonMax: -13 }], 1),
  "atmosfera/nz.json": instMet(SPOTS_NZ, [{ latMin: -50, latMax: -32, lonMin: 162, lonMax: 180 }, { latMin: -50, latMax: -32, lonMin: -180, lonMax: -174 }], 2),
  "mar/spots.json": instMar(SPOTS_ES),
  "mar/nz/spots.json": instMar(SPOTS_NZ),
};
const MET_VIVO = JSON.parse(readFileSync(join(RAIZ, "test/fixtures/metno-locationforecast.json"), "utf8"));

// --- Simulación de red ------------------------------------------------------
const pedidas = [];
const fetchOriginal = globalThis.fetch;
const cachesOriginal = globalThis.caches;
after(() => {
  globalThis.fetch = fetchOriginal;
  if (cachesOriginal === undefined) delete globalThis.caches;
  else globalThis.caches = cachesOriginal;
});
async function fetchFalso(url) {
  const u = String(url);
  pedidas.push(u);
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });
  if (HOSTS_OPEN_METEO.test(u)) return json({ hourly: { time: [] } }); // no debería llegar nunca
  const m = u.match(/\/fuentes-gratuitas\/([^?]+)/);
  if (m) return BUCKET[m[1]] ? json(BUCKET[m[1]]) : new Response("{}", { status: 404 });
  if (u.startsWith("https://api.met.no/")) return json(MET_VIVO, 200);
  return new Response("[]", { status: 404 });
}
function instalar() {
  const guardado = new Map();
  globalThis.caches = { default: { match: async (k) => guardado.get(k.url)?.clone(), put: async (k, r) => { guardado.set(k.url, r.clone()); } } };
  globalThis.fetch = fetchFalso;
}
beforeEach(() => {
  pedidas.length = 0;
  vaciarMemoriaInstantaneas();
  instalar();
});
const ASSETS = { fetch: async (url) => { try { return new Response(readFileSync(join(RAIZ, new URL(url).pathname.slice(1)))); } catch { return new Response("", { status: 404 }); } } };
const contexto = (url, env = {}) => ({ request: new Request(url), env: { ASSETS, ...env }, params: {}, waitUntil: () => {} });
const sinOpenMeteo = () => {
  const malas = pedidas.filter((u) => HOSTS_OPEN_METEO.test(u));
  assert.deepEqual(malas, [], `pidió a Open-Meteo:\n${malas.join("\n")}`);
};

// --- Pruebas ----------------------------------------------------------------

test("ninguna variable del proxy sale de Open-Meteo, ni con key ni con FUENTE_*=openmeteo", () => {
  const envs = [{}, { OPEN_METEO_API_KEY: "k", FUENTE_ATMOSFERA: "openmeteo", FUENTE_MAR: "openmeteo", FUENTE_VIENTO: "openmeteo", FUENTE_OLEAJE: "openmeteo" }];
  for (const env of envs) {
    for (const api of Object.keys(PROXY_PERMITIDO)) {
      for (const tipo of ["hourly", "current"]) {
        for (const v of PROXY_PERMITIDO[api][tipo]) assert.notEqual(fuenteDeVariable(api, v, env), "openmeteo", `${api} ${v}`);
      }
    }
  }
});

test("proxy /meteo: todas las variables permitidas, una coordenada, sin Open-Meteo y con la forma de siempre", async () => {
  for (const api of ["forecast", "marine"]) {
    // El proxy admite 10 variables por petición: de 6 en 6.
    const todas = [...PROXY_PERMITIDO[api].hourly];
    const d = { hourly: {}, hourly_units: {}, fuentes_datos: [] };
    for (let i = 0; i < todas.length; i += 6) {
      const vars = todas.slice(i, i + 6).join(",");
      const r = await proxy({ ...contexto(`https://costaviva.org/meteo/${api}?latitude=${SPOTS_ES[0].lat}&longitude=${SPOTS_ES[0].lon}&hourly=${vars}&timezone=Europe%2FMadrid&past_days=1&forecast_days=3`), params: { api } });
      assert.equal(r.status, 200, `${api} ${vars}`);
      const parte = await r.json();
      Object.assign(d.hourly, parte.hourly);
      Object.assign(d.hourly_units, parte.hourly_units);
      d.fuentes_datos.push(...parte.fuentes_datos);
    }
    assert.ok(Array.isArray(d.hourly.time) && d.hourly.time.length === 96);
    for (const v of todas) assert.equal(d.hourly[v].length, 96, v);
    assert.ok(!d.fuentes_datos.includes("openmeteo"));
    if (api === "forecast") {
      // Rachas: de ECMWF Open Data (test/rachas-ecmwf.test.js); aquí el
      // bucket simulado no tiene su instantánea -> null, nunca inventadas.
      assert.ok(d.hourly.wind_gusts_10m.every((x) => x === null));
      assert.equal(d.hourly_units.wind_gusts_10m, "km/h");
    } else {
      assert.ok(d.hourly.swell_wave_height.some((x) => x === 1.1), "mar de fondo de Copernicus");
      assert.ok(d.hourly.swell_wave_peak_period.every((x) => x === null));
    }
  }
  sinOpenMeteo();
});

test("pedirDatosMeteo con muchos puntos (prevision, turbidez, espuma): instantáneas, sin Open-Meteo", async () => {
  const s = SPOTS_ES.slice(0, 5);
  const q = `latitude=${s.map((x) => x.lat).join(",")}&longitude=${s.map((x) => x.lon).join(",")}&timezone=Europe%2FMadrid&forecast_days=2`;
  const atm = await pedirDatosMeteo("forecast", `${q}&hourly=windspeed_10m,winddirection_10m,precipitation,cloudcover,pressure_msl&windspeed_unit=kmh`, { env: {} });
  const mar = await pedirDatosMeteo("marine", `${q}&hourly=wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_peak_period,sea_surface_temperature,ocean_current_velocity,ocean_current_direction,sea_level_height_msl`, { env: {} });
  assert.equal(atm.length, 5);
  assert.equal(mar.length, 5);
  assert.deepEqual(atm[0].fuentes_datos, ["metno"]);
  assert.deepEqual(mar[0].fuentes_datos, ["copernicus"]);
  assert.ok(atm[0].hourly.pressure_msl.some(Number.isFinite));
  assert.ok(mar[4].hourly.wave_height.some((x) => x === 1.4));
  // Si falta una instantánea, error (sin Open-Meteo al que volver).
  vaciarMemoriaInstantaneas();
  const nz = SPOTS_NZ.slice(0, 2);
  const guardada = BUCKET["mar/nz/spots.json"];
  delete BUCKET["mar/nz/spots.json"];
  try {
    const r = await pedirDatosMeteo("marine", `latitude=${nz.map((x) => x.lat).join(",")}&longitude=${nz.map((x) => x.lon).join(",")}&forecast_days=2&hourly=wave_height`, { env: {} });
    assert.ok(r.every((o) => o.hourly.wave_height.every((x) => x === null)));
  } finally {
    BUCKET["mar/nz/spots.json"] = guardada;
  }
  sinOpenMeteo();
});

test("/prevision de España y de NZ sin key: bloques de MET Norway + Copernicus, sin Open-Meteo", async () => {
  const r = await prevision(contexto("https://costaviva.org/prevision"));
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.spots.length, 105);
  assert.ok(d.fuentesDatos.includes("metno") && d.fuentesDatos.includes("copernicus"));
  assert.ok(!d.fuentesDatos.includes("openmeteo"));
  const conBloques = d.spots.filter((s) => s.bloques?.length);
  assert.ok(conBloques.length > 100, `spots con bloques: ${conBloques.length}`);
  const b = conBloques[0].bloques[0];
  assert.equal(b.fuenteViento, "metno");
  assert.ok(b.marDeFondo && Number.isFinite(b.tempAgua));
  const rn = await prevision(contexto("https://costaviva.org/prevision?region=nz"));
  const dn = await rn.json();
  assert.equal(dn.spots.length, SPOTS_NZ.length);
  assert.ok(dn.spots.every((s) => s.bloques?.length > 0), "NZ con bloques (Copernicus GLOBAL + MET de NZ)");
  assert.ok(!dn.fuentesDatos.includes("openmeteo"));
  assert.ok(pedidas.some((u) => u.endsWith("/atmosfera/nz.json")));
  assert.ok(pedidas.some((u) => u.endsWith("/mar/nz/spots.json")));
  sinOpenMeteo();
});

test("/viento-campo (España y NZ) sin key: de las instantáneas de MET, sin Open-Meteo", async () => {
  for (const bbox of ["42,-4,44,-1", "-48,162,-34,186"]) {
    const r = await vientoCampo(contexto(`https://costaviva.org/viento-campo?bbox=${bbox}`));
    assert.equal(r.status, 200, bbox);
    const d = await r.json();
    assert.ok(d.snapshots.length > 0);
    assert.ok(d.snapshots[0].data[0].data.some((x) => x !== 0), `viento con dato en ${bbox}`);
  }
  sinOpenMeteo();
});

// --- Guardia: nada de Open-Meteo en lo servido ni en los robots -----------
// Excepciones, cada una con su porqué (leen registros GUARDADOS antes del
// 2026-12-14 que llevan la etiqueta "openmeteo"; no piden nada a nadie).
const EXCEPCIONES_ETIQUETA = new Map([
  ["assets/js/temp-agua-sonda.js", "clasifica salidas antiguas del diario cuya serie se etiquetó \"openmeteo\""],
]);
const PROHIBIDO = [
  [/([a-z-]+\.)?open-meteo\.com\//i, "host de Open-Meteo"],
  [/OPEN_METEO_API_KEY/, "variable OPEN_METEO_API_KEY"],
  [/\b(pedirOpenMeteo|urlOpenMeteo|claveOpenMeteo|hayClaveOpenMeteo|envSinOpenMeteo)\b/, "función de Open-Meteo"],
  [/_lib\/open-meteo\.js|["']\.\/open-meteo\.js/, "import de open-meteo.js"],
];
const ETIQUETA = /["'`=]openmeteo["'`\s,;)]/i;
function ficherosDeCodigo() {
  const out = [];
  const recorrer = (dir) => {
    let nombres = [];
    try { nombres = readdirSync(join(RAIZ, dir)); } catch { return; }
    for (const n of nombres) {
      if (n === "node_modules" || n === ".git") continue;
      const r = join(dir, n);
      if (statSync(join(RAIZ, r)).isDirectory()) recorrer(r);
      else if (/\.(m?js|cjs|html|py|sh|ya?ml|sql|toml)$/.test(n)) out.push(r);
      // Los datos de los aciertos de los reels también (2026-12-21: sin excepción).
      else if (/\.json$/.test(n) && r.startsWith("scripts/marketing/aciertos/")) out.push(r);
    }
  };
  for (const d of ["functions", "assets", "scripts", ".github"]) recorrer(d);
  for (const n of readdirSync(RAIZ)) if (/\.html$/.test(n) || ["_headers", "_redirects"].includes(n)) out.push(n);
  return out;
}
const existe = (r) => { try { statSync(join(RAIZ, r)); return true; } catch { return false; } };

test("guardia: ni un host, ni la key, ni pedirOpenMeteo, ni \"openmeteo\" como fuente en lo servido y los robots", () => {
  assert.equal(existe("functions/_lib/open-meteo.js"), false, "open-meteo.js no debe volver");
  const ficheros = ficherosDeCodigo();
  assert.ok(ficheros.length > 300, `solo ${ficheros.length} ficheros`);
  const malos = [];
  for (const f of ficheros) {
    const txt = readFileSync(join(RAIZ, f), "utf8");
    for (const [re, que] of PROHIBIDO) if (re.test(txt)) malos.push(`${f}: ${que}`);
    if (ETIQUETA.test(txt) && !EXCEPCIONES_ETIQUETA.has(f)) malos.push(`${f}: "openmeteo" como fuente`);
  }
  assert.deepEqual(malos, []);
});

test("guardia: los aciertos de los reels (datos, resultado y scripts) sin Open-Meteo, sin excepción", () => {
  const dir = "scripts/marketing/aciertos";
  const ficheros = ficherosDeCodigo().filter((f) => f.startsWith(`${dir}/`));
  assert.ok(ficheros.some((f) => f.startsWith(`${dir}/datos/`)), "los datos de los aciertos entran en la guardia");
  assert.ok(ficheros.includes(`${dir}/datos-acierto.mjs`));
  for (const f of ficheros.filter((x) => x.startsWith(`${dir}/datos/`))) {
    const d = JSON.parse(readFileSync(join(RAIZ, f), "utf8"));
    assert.ok(["era5", "copernicus-ibi", "metno"].includes(d.fuente?.fuente), `${f}: fuente ${d.fuente?.fuente}`);
    assert.doesNotMatch(JSON.stringify(d), /open.?meteo/i, f);
  }
  for (const f of ficheros.filter((x) => x.endsWith(".resultado.json"))) assert.doesNotMatch(readFileSync(join(RAIZ, f), "utf8"), /open.?meteo/i, f);
  for (const x of EXCEPCIONES_ETIQUETA.keys()) assert.ok(!x.startsWith(dir), `sin excepciones en ${dir}`);
});

test("guardia: créditos y atribución sin Open-Meteo como fuente actual", () => {
  for (const i of ["es", "en", "pt"]) {
    const d = readFileSync(join(RAIZ, `assets/i18n/${i}.js`), "utf8");
    assert.doesNotMatch(d, /open-meteo\.com/i, i);
    assert.doesNotMatch(d, /"meteo\.atrib\.openmeteo"/, i);
  }
  assert.doesNotMatch(readFileSync(join(RAIZ, "assets/js/meteo.js"), "utf8"), /openmeteo:/);
});

test("proxy /meteo con libre=1 (el diario) sigue valiendo; con OPEN_METEO_API_KEY y FUENTE_*=openmeteo en el entorno, ni una petición a Open-Meteo", async () => {
  const env = { OPEN_METEO_API_KEY: "clave-de-prueba", FUENTE_ATMOSFERA: "openmeteo", FUENTE_MAR: "openmeteo" };
  const s = SPOTS_ES[0];
  for (const libre of ["&libre=1", ""]) {
    for (const [api, vars] of [["forecast", "windspeed_10m,winddirection_10m,pressure_msl,cloudcover,precipitation"], ["marine", "wave_height,sea_level_height_msl,sea_surface_temperature"]]) {
      const r = await proxy({ ...contexto(`https://costaviva.org/meteo/${api}?latitude=${s.lat}&longitude=${s.lon}&hourly=${vars}&timezone=Europe%2FMadrid&past_days=1&forecast_days=2${libre}`, env), params: { api } });
      assert.equal(r.status, 200, api);
      const d = await r.json();
      assert.ok(!d.fuentes_datos.includes("openmeteo"), `${api}: ${d.fuentes_datos}`);
    }
  }
  sinOpenMeteo();
  const mala = await proxy({ ...contexto(`https://costaviva.org/meteo/marine?latitude=${s.lat}&longitude=${s.lon}&hourly=wave_height&forecast_days=1&libre=0`), params: { api: "marine" } });
  assert.equal(mala.status, 400);
});

test("diario: todas sus peticiones de tiempo y mar van con libre=1", () => {
  const html = readFileSync(join(RAIZ, "diario.html"), "utf8");
  assert.doesNotMatch(html, /pedirMeteo\("(marine|forecast)"/, "nada de pedirMeteo directo");
  assert.ok((html.match(/meteoLibre\("(marine|forecast)"/g) || []).length >= 6);
  assert.match(html, /const meteoLibre = \(api, consulta\) => pedirMeteo\(api, consulta, \{ libre: true \}\);/);
  assert.match(readFileSync(join(RAIZ, "assets/js/meteo.js"), "utf8"), /if \(o\.libre\) url \+= "&libre=1";/);
  for (const i of ["es", "en", "pt"]) {
    const d = readFileSync(join(RAIZ, `assets/i18n/${i}.js`), "utf8");
    const linea = d.split("\n").find((l) => l.includes('"diario.nota_boya_modelo"'));
    assert.doesNotMatch(linea, /open.?meteo/i, i);
  }
});
