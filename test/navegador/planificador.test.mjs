// test/navegador/planificador.test.mjs — «🧭 Planificador» de admin.html
// (2026-12-04) en un Chromium de verdad y en móvil, con un admin de mentira.
// /prevision se contesta con spots INVENTADOS y /meteo/* con una serie
// inventada: nada sale hacia producción (salvo Leaflet del CDN, como
// index.html). Calcula una ruta en barco, pinta el mapa (tramos, paradas,
// refugios) y abre un resultado del CLI.
// Con CAPTURA_PLANIFICADOR=<png> guarda una captura del móvil y, con
// PLAN_JSON=<json del CLI> y PREVISION_JSON=<copia de /prevision>, pinta ese
// resultado real (para la captura de la prueba de verdad).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

const SPOTS = [
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103, zona: "Europe/Madrid" },
  { slug: "lekeitio", nombre: "Lekeitio", lat: 43.3647, lon: -2.5089, zona: "Europe/Madrid" },
  { slug: "getaria", nombre: "Getaria", lat: 43.305, lon: -2.2017, zona: "Europe/Madrid" },
];
function meteo(url) {
  const u = new URL(url);
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const time = [];
  const t0 = Date.UTC(2026, 11, 3, 0);
  for (let h = 0; h < 24 * 8; h++) time.push(new Date(t0 + h * 3600e3).toISOString().slice(0, 16));
  const valor = { wave_height: 0.8, wave_direction: 315, wave_period: 11, swell_wave_height: 0.7, swell_wave_period: 11, swell_wave_peak_period: 12, swell_wave_direction: 315, sea_surface_temperature: 15, windspeed_10m: 10, winddirection_10m: 200, pressure_msl: 1015, precipitation: 0, wind_gusts_10m: 18 };
  const hourly = { time };
  for (const v of vars) hourly[v] = time.map((_, i) => (v === "sea_level_height_msl" ? +(1.5 * Math.sin((2 * Math.PI * i) / 12.42)).toFixed(2) : valor[v] ?? 0));
  return { hourly };
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

test("móvil: el planificador del admin calcula una ruta en barco, pinta el mapa y abre un JSON del CLI", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  const prevision = process.env.PREVISION_JSON ? readFileSync(process.env.PREVISION_JSON, "utf8") : JSON.stringify({ generado_en: "2026-12-04T10:00:00Z", spots: SPOTS, turbidez: {}, caudales: {} });
  await ctx.route(`${ORIGEN}/prevision`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: prevision }));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }));
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    const json = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(body) });
    if (route.request().method() === "OPTIONS") return json({});
    if (p === "/rest/v1/rpc/admin_listar_usuarios" || p === "/rest/v1/rpc/admin_ultima_sesion_usuarios") return json([]);
    if (p === "/rest/v1/rpc/es_admin") return json(true);
    if (p.startsWith("/rest/v1/rpc/")) return json([]);
    if (p.startsWith("/rest/v1/")) return json([]);
    return json({});
  });
  const { pagina, errores } = await abrir(ctx, "/admin#planificador");
  await pagina.waitForFunction(() => /Elige lugar o ruta|No se han podido/.test(document.getElementById("plEstado")?.textContent || ""), null, { timeout: 30000 });
  assert.match(await pagina.textContent("#plEstado"), /Elige lugar o ruta/);
  if (!process.env.PLAN_JSON) {
    await pagina.selectOption("#plOrigen", "armintza");
    await pagina.selectOption("#plDestino", "getaria");
    await pagina.fill("#plIda", "2026-12-07");
    await pagina.fill("#plIdaHora", "09:00");
    await pagina.fill("#plVuelta", "2026-12-08");
    await pagina.fill("#plComentadas", "jurel, besugo");
    await pagina.click("#plCalcular");
    await pagina.waitForFunction(() => /Listo|No se ha podido/.test(document.getElementById("plEstado").textContent), null, { timeout: 90000 });
    assert.equal(await pagina.textContent("#plEstado"), "Listo.");
    const texto = await pagina.textContent("#plResultado");
    assert.match(texto, /Ida lunes 7: salir a las 09:00/);
    assert.match(texto, /NO sustituye a la previsión oficial/);
    assert.match(texto, /Lo que se comenta \(sin comprobar\)/);
    assert.ok(await pagina.locator("#plMapa .leaflet-interactive").count() > 3, "tramos en el mapa");
    assert.ok(await pagina.locator("#plMapa .pl-refugio").count() >= 1, "refugios con ancla");
  } else {
    await pagina.setInputFiles("#plAbrirJson", process.env.PLAN_JSON);
    await pagina.waitForFunction(() => /Resultado del CLI abierto/.test(document.getElementById("plEstado").textContent), null, { timeout: 30000 });
  }
  await pagina.waitForTimeout(800);
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(ancho <= 390, `ancho ${ancho}`);
  // Tocar una parada abre su ficha.
  const parada = pagina.locator("#plMapa .pl-parada").first();
  if (await parada.count()) {
    await parada.dispatchEvent("click");
    await pagina.waitForSelector(".pl-ficha");
    assert.match(await pagina.textContent(".pl-ficha"), /nota \d+/);
    await pagina.locator(".leaflet-popup-close-button").first().dispatchEvent("click");
  }
  if (process.env.CAPTURA_PLANIFICADOR) {
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 15000 }).catch(() => {});
    await pagina.evaluate(() => document.getElementById("planificador").scrollIntoView({ block: "start" }));
    await pagina.screenshot({ path: process.env.CAPTURA_PLANIFICADOR });
    await pagina.locator("#plMapa").screenshot({ path: process.env.CAPTURA_PLANIFICADOR.replace(/\.png$/, "-mapa.png") });
    await pagina.evaluate(() => document.querySelector(".pl-resumen").scrollIntoView({ block: "start" }));
    await pagina.screenshot({ path: process.env.CAPTURA_PLANIFICADOR.replace(/\.png$/, "-resultado.png") });
  }
  assert.deepEqual(errores, []);
  await ctx.close();
});
