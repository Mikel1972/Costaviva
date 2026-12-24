// Test del proxy público /meteo/<api> (functions/_lib/proxy-meteo.js y
// functions/meteo/[api].js), 2026-10-08; sin Open-Meteo desde el 2026-12-14.
//
// Lo que se fija aquí:
//   - El proxy no es abierto: APIs, parámetros, variables y valores fuera de
//     la lista blanca -> 400 sin llamar a nadie.
//   - Coordenadas redondeadas a 0,01° y consulta canónica: usuarios cercanos
//     comparten la misma clave de caché.
//   - El selector de administrador `fuente=` ya no existe (400).
// Sin red: fetch se sustituye por un doble. Corre en tests.yml.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  validarConsultaProxy,
  claveCacheProxy,
  redondearCoordenada,
} from "../functions/_lib/proxy-meteo.js";
import { onRequestGet } from "../functions/meteo/[api].js";

test("redondeo de coordenadas a 0,01°", () => {
  assert.equal(redondearCoordenada("43.41234"), "43.41");
  assert.equal(redondearCoordenada("43.416"), "43.42");
  assert.equal(redondearCoordenada("-2.6849"), "-2.68");
  assert.equal(redondearCoordenada("-2.6851"), "-2.69");
  assert.equal(redondearCoordenada("43"), "43.00");
});

test("proxy: consulta canónica, misma clave para puntos cercanos y otro orden", () => {
  const a = validarConsultaProxy(
    "marine",
    new URLSearchParams("latitude=43.41234&longitude=-2.6849&timezone=Europe%2FMadrid&forecast_days=2&hourly=wave_height,sea_surface_temperature")
  );
  const b = validarConsultaProxy(
    "marine",
    new URLSearchParams("hourly=sea_surface_temperature,wave_height&forecast_days=2&timezone=Europe/Madrid&longitude=-2.6801&latitude=43.4149")
  );
  assert.ok(a.ok && b.ok, JSON.stringify([a, b]));
  assert.equal(a.consulta, b.consulta);
  assert.equal(claveCacheProxy("https://costaviva.org", "marine", a.consulta), claveCacheProxy("https://costaviva.org", "marine", b.consulta));
  assert.match(a.consulta, /latitude=43\.41&longitude=-2\.68/);
  assert.equal(a.ttlSeg, 3600);
  // La caché distingue la API: misma consulta en forecast es otra clave.
  assert.notEqual(claveCacheProxy("https://x", "marine", a.consulta), claveCacheProxy("https://x", "forecast", a.consulta));
});

test("proxy: TTL 30 min forecast, 24 h si todo es pasado", () => {
  const f = validarConsultaProxy("forecast", new URLSearchParams("latitude=1&longitude=2&hourly=pressure_msl&windspeed_unit=kmh"));
  assert.ok(f.ok);
  assert.equal(f.ttlSeg, 1800);
  assert.match(f.consulta, /wind_speed_unit=kmh/);
  const p = validarConsultaProxy(
    "marine",
    new URLSearchParams("latitude=1&longitude=2&hourly=sea_level_height_msl&start_date=2026-09-01&end_date=2026-09-02"),
    { hoy: "2026-10-08" }
  );
  assert.ok(p.ok);
  assert.equal(p.ttlSeg, 86400);
  const hoy = validarConsultaProxy(
    "marine",
    new URLSearchParams("latitude=1&longitude=2&hourly=sea_level_height_msl&start_date=2026-10-07&end_date=2026-10-08"),
    { hoy: "2026-10-08" }
  );
  assert.equal(hoy.ttlSeg, 3600, "si incluye ayer/hoy, caché normal");
});

test("proxy: acepta exactamente lo que piden index.html y diario.html", () => {
  const casos = [
    ["marine", "latitude=43.41&longitude=-2.68&timezone=Europe%2FMadrid&forecast_days=2&hourly=wave_height,wave_period,wave_direction,sea_surface_temperature,sea_level_height_msl,ocean_current_velocity,ocean_current_direction"],
    ["forecast", "latitude=43.41&longitude=-2.68&timezone=Europe%2FMadrid&forecast_days=1&hourly=windspeed_10m,winddirection_10m,pressure_msl,cloudcover,precipitation&windspeed_unit=kmh"],
    ["marine", "latitude=43.41&longitude=-2.68&timezone=Europe%2FMadrid&start_date=2026-09-22&end_date=2026-10-08&hourly=wave_height,sea_level_height_msl,sea_surface_temperature"],
    ["forecast", "latitude=43.41&longitude=-2.68&timezone=Europe%2FMadrid&start_date=2026-09-30&end_date=2026-09-30&hourly=windspeed_10m,winddirection_10m,pressure_msl,cloudcover,precipitation&windspeed_unit=kmh"],
    ["marine", "latitude=43.41&longitude=-2.68&timezone=Europe%2FMadrid&forecast_days=1&hourly=sea_level_height_msl"],
    // Ventana de actividad (rama claude/fichas-especies-ventana).
    ["marine", "latitude=43.41&longitude=-2.68&timezone=Europe%2FMadrid&past_days=1&forecast_days=2&hourly=wave_height,sea_surface_temperature,sea_level_height_msl"],
    ["forecast", "latitude=43.41&longitude=-2.68&timezone=Europe%2FMadrid&past_days=1&forecast_days=2&hourly=windspeed_10m,pressure_msl&windspeed_unit=kmh"],
  ];
  for (const [api, q] of casos) {
    const r = validarConsultaProxy(api, new URLSearchParams(q));
    assert.ok(r.ok, `${api}?${q} -> ${r.error}`);
  }
});

test("proxy: rechaza todo lo que no está en la lista blanca", () => {
  const base = "latitude=43.4&longitude=-2.7&hourly=wave_height";
  const malos = [
    ["archive", base],
    ["air-quality", base],
    ["../forecast", base],
    ["__proto__", base],
    ["constructor", base],
    ["marine", `${base}&apikey=x`],
    ["marine", `${base}&models=foo`],
    ["marine", `${base}&format=csv`],
    ["marine", `${base}&cell_selection=sea`],
    ["marine", "latitude=43.4,43.5&longitude=-2.7,-2.8&hourly=wave_height"], // varias coordenadas
    ["marine", "latitude=43.4&latitude=1&longitude=-2.7&hourly=wave_height"], // repetido
    ["marine", "latitude=abc&longitude=-2.7&hourly=wave_height"],
    ["marine", "latitude=95&longitude=-2.7&hourly=wave_height"],
    ["marine", "longitude=-2.7&hourly=wave_height"],
    ["marine", "latitude=43.4&longitude=-2.7"], // sin hourly/current
    ["marine", "latitude=43.4&longitude=-2.7&hourly=temperature_2m"], // variable de otra API
    ["forecast", "latitude=43.4&longitude=-2.7&hourly=windspeed_10m,soil_moisture_0_1cm"],
    ["forecast", "latitude=43.4&longitude=-2.7&hourly="],
    ["marine", `${base}&timezone=Asia/Tokyo`], // America/New_York vale desde Florida (2026-12-24)
    ["marine", `${base}&forecast_days=17`],
    ["marine", `${base}&forecast_days=0`],
    ["marine", `${base}&past_days=60`],
    ["marine", `${base}&start_date=2026-01-01&end_date=2026-12-31`], // ventana enorme
    ["marine", `${base}&start_date=2026-10-08`], // falta end_date
    ["marine", `${base}&start_date=2026-10-09&end_date=2026-10-08`], // al revés
    ["marine", `${base}&start_date=2026-10-08&end_date=2026-10-09&forecast_days=2`],
    ["marine", `${base}&windspeed_unit=kmh`], // unidad de viento solo en forecast
    ["forecast", "latitude=43.4&longitude=-2.7&hourly=pressure_msl&windspeed_unit=mph"],
  ];
  for (const [api, q] of malos) {
    const r = validarConsultaProxy(api, new URLSearchParams(q));
    assert.equal(r.ok, false, `${api}?${q} debería rechazarse`);
  }
});

function contexto(url, env = {}) {
  const pendientes = [];
  const api = new URL(url).pathname.split("/").pop();
  return {
    request: new Request(url),
    env,
    params: { api },
    waitUntil: (p) => pendientes.push(p),
  };
}

test("endpoint /meteo: 400 sin llamar a nadie si la consulta no vale", async () => {
  const original = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = async () => {
    llamadas++;
    return new Response("{}");
  };
  try {
    const r = await onRequestGet(contexto("https://costaviva.org/meteo/archive?latitude=1&longitude=2&hourly=x"));
    assert.equal(r.status, 400);
    const r2 = await onRequestGet(contexto("https://costaviva.org/meteo/marine?latitude=1&longitude=2&hourly=wave_height&format=csv"));
    assert.equal(r2.status, 400);
    assert.equal(llamadas, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("endpoint /meteo: `fuente=` (selector de admin con Open-Meteo) ya no existe -> 400 sin llamar a nadie", async () => {
  const original = globalThis.fetch;
  let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return new Response("{}"); };
  try {
    for (const f of ["openmeteo", "gratuitas"]) {
      const r = await onRequestGet(contexto(`https://costaviva.org/meteo/marine?latitude=1&longitude=2&hourly=wave_height&fuente=${f}`));
      assert.equal(r.status, 400);
    }
    assert.equal(llamadas, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("ninguna página ni JS del navegador llama a Open-Meteo directamente", () => {
  // Si este test falla: usa pedirMeteo() de assets/js/meteo.js (proxy /meteo/).
  const ficheros = [
    ...readdirSync(".").filter((f) => f.endsWith(".html")),
    ...readdirSync("assets/js").filter((f) => f.endsWith(".js")).map((f) => `assets/js/${f}`),
  ];
  const directo = /https:\/\/[a-z-]*api\.open-meteo\.com/;
  for (const f of ficheros) {
    assert.ok(!directo.test(readFileSync(f, "utf8")), `${f} llama a Open-Meteo sin pasar por /meteo/`);
  }
});

// 2026-11-19 (bug real): index.html pedía swell_wave_* y el proxy /meteo/
// respondía 400; la ventana, el índice de pesca y la hoja de previsión se
// quedaron sin horas en todos los spots. Toda variable que la app pida al
// proxy (pedirMeteo("marine"|"forecast", "...&hourly=..."), en index.html y
// en assets/js) tiene que estar en su lista blanca.
test("toda variable horaria que pide la app al proxy /meteo/ está permitida", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const ficheros = ["index.html", ...readdirSync(new URL("../assets/js/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => `assets/js/${f}`)];
  let vistas = 0;
  for (const f of ficheros) {
    const txt = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    for (const m of txt.matchAll(/(?:pedirMeteo|pedirOk)\(\s*["'](marine|forecast)["']\s*,\s*`([^`]*)`/g)) {
      const hourly = /hourly=([a-z0-9_,]+)/.exec(m[2])?.[1];
      if (!hourly) continue;
      vistas++;
      const q = new URLSearchParams(`latitude=43.4&longitude=-2.8&timezone=Europe/Madrid&forecast_days=2&hourly=${hourly}${m[1] === "forecast" ? "&windspeed_unit=kmh" : ""}`);
      const r = validarConsultaProxy(m[1], q);
      assert.ok(r.ok, `${f}: ${m[1]} ${hourly} → ${r.error}`);
    }
    // Listas de variables en constantes (p. ej. HOURLY_MARINO_EXTRAS).
    for (const m of txt.matchAll(/HOURLY_MARINO[A-Z_]*\s*=\s*"([a-z0-9_,]+)"/g)) {
      vistas++;
      const r = validarConsultaProxy("marine", new URLSearchParams(`latitude=43.4&longitude=-2.8&timezone=Europe/Madrid&forecast_days=2&hourly=${m[1]}`));
      assert.ok(r.ok, `${f}: ${m[1]} → ${r.error}`);
    }
  }
  assert.ok(vistas >= 2, `solo ${vistas} consultas encontradas`);
});
