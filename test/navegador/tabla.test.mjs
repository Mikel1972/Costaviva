// test/navegador/tabla.test.mjs — vista de tabla (/tabla, 2026-12-09) en un
// Chromium de verdad, en móvil. /prevision, /meteo/* y la instantánea de
// boyas se contestan con datos INVENTADOS (nada sale hacia producción): la
// lista sale con un spot «medido» (boya cerca) y pueblos «estimados», el
// detalle pinta la tabla de horas con el pasado medido y las variables se
// recuerdan. Con CAPTURA_TABLA=<carpeta> guarda tabla-lista.png y
// tabla-detalle.png (390×844).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const ZONA = "Europe/Madrid";

const SPOTS = [
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103, zona: ZONA, zonaOleaje: { parametros: { centro: 330, semiancho: 40, coefAbierto: 0.8, coefAbrigado: 0.4 } } },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989, zona: ZONA },
];
const etiqueta = (ms) => new Date(ms).toLocaleString("sv-SE", { timeZone: ZONA }).replace(" ", "T").slice(0, 13) + ":00";

// Serie horaria inventada en hora local, de hace 5 días a dentro de 8.
function meteo(url) {
  const u = new URL(url);
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const lat = Number(u.searchParams.get("latitude"));
  const time = [];
  const t0 = Math.floor(Date.now() / 3600e3) * 3600e3 - 5 * 864e5;
  for (let h = 0; h < 24 * 13; h++) time.push(etiqueta(t0 + h * 3600e3));
  const s = (i, p, a = 1, f = 0) => Math.sin((2 * Math.PI * (i + f)) / p) * a;
  const gen = {
    wave_height: (i) => +(1.1 + s(i, 40, 0.6) + (lat - 43.4) * 2).toFixed(2), wave_direction: (i) => 315 + s(i, 30, 20), wave_period: (i) => +(9 + s(i, 50, 2)).toFixed(1),
    swell_wave_height: (i) => +(0.8 + s(i, 60, 0.4)).toFixed(2), swell_wave_period: () => 11, swell_wave_direction: () => 310,
    sea_surface_temperature: (i) => +(14.6 + s(i, 24, 0.2)).toFixed(1), sea_level_height_msl: (i) => +(1.6 * s(i, 12.42)).toFixed(2),
    ocean_current_velocity: (i) => +(0.8 + s(i, 12.42, 0.5)).toFixed(2), ocean_current_direction: (i) => 90 + s(i, 12.42, 80),
    windspeed_10m: (i) => +(12 + s(i, 36, 9) + s(i, 24, 4)).toFixed(1), winddirection_10m: (i) => 200 + s(i, 48, 60), wind_gusts_10m: (i) => +(22 + s(i, 36, 14)).toFixed(1),
    pressure_msl: (i) => +(1016 + s(i, 90, 6)).toFixed(1), precipitation: (i) => (s(i, 70) > 0.8 ? 0.6 : 0), cloudcover: (i) => Math.round(50 + s(i, 30, 45)), temperature_2m: (i) => +(12 + s(i, 24, 3, -6)).toFixed(1),
  };
  const hourly = { time };
  for (const v of vars) hourly[v] = time.map((_, i) => (gen[v] ? gen[v](i) : null));
  return { hourly, fuentes_datos: ["metno", "ecmwf", "copernicus"] };
}

function boyas() {
  const serie = [];
  const ahora = Math.floor(Date.now() / 3600e3) * 3600e3;
  for (let h = 5; h >= 1; h--) serie.push({ hora: new Date(ahora - h * 3600e3).toISOString().replace(".000", ""), hs: +(1.3 + h * 0.05).toFixed(2), dir: 320, tp: 10.2, temp: 14.8 });
  return { "Bilbao-coast-buoy": { id: "Bilbao-coast-buoy", nombre: "Bilbao II (costera)", lat: 43.40, lon: -3.0, serie, ultima: serie.at(-1) } };
}

async function preparar(ctx) {
  await prepararContexto(ctx);
  await ctx.route(`${ORIGEN}/prevision`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ spots: SPOTS, fuentesDatos: ["metno", "ecmwf", "copernicus"], turbidez: {} }) }));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }));
  await ctx.route(`${SUPABASE}/storage/v1/object/public/fuentes-gratuitas/boyas/copernicus.json`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(boyas()) }));
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

test("móvil: /tabla lista sitios cercanos (medido y estimado), abre la tabla de horas y recuerda las variables", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, permissions: ["geolocation"], geolocation: { latitude: 43.41, longitude: -2.75 } });
  await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector(".lugar .nota", { timeout: 30000 });
  await pagina.waitForFunction(() => document.querySelectorAll(".lugar .cargando").length === 0, null, { timeout: 30000 });
  // Bakio con la boya a < 40 km: medido; pueblos: estimados.
  const bakio = pagina.locator('.lugar[data-id="bakio"]');
  assert.match(await bakio.getAttribute("class"), /\bmedido\b/);
  assert.ok(await pagina.locator(".lugar.estimado").count() > 3, "pueblos y spots sin medida, estimados");
  assert.match(await bakio.textContent(), /Ahora/);
  assert.match(await bakio.textContent(), /🌊/);
  if (process.env.CAPTURA_TABLA) {
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 });
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-lista.png") });
  }

  // Detalle.
  await bakio.click();
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  const filas = await pagina.locator("#detalleTabla tbody tr").count();
  assert.ok(filas >= 12, `filas: ${filas}`);
  assert.equal(await pagina.locator("#detalleTabla th.ahora").count(), 1);
  // Pasado: celdas con lo que midió la boya (mar abierto) y el resto vacío.
  const medidas = await pagina.locator("#detalleTabla td.pasada.medida").count();
  assert.ok(medidas > 0, "sin celdas medidas en el pasado");
  const vientoPasado = await pagina.evaluate(() => {
    const fila = [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => /^Viento/.test(tr.querySelector("th").textContent));
    return [...fila.querySelectorAll("td.pasada")].map((td) => td.textContent).join("");
  });
  assert.equal(vientoPasado, "", "el pasado nunca se rellena con el modelo");
  assert.ok(await pagina.locator("#detalleTabla td.menos-fiable").count() > 0);
  if (process.env.CAPTURA_TABLA) {
    await pagina.evaluate(() => { const c = document.getElementById("detalleTabla"); c.scrollLeft = Math.max(0, document.querySelector("#detalleTabla th.ahora").offsetLeft - 200); });
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-detalle.png") });
  }

  // Variables: quitar «Presión» y que se recuerde.
  await pagina.click("#btnCerrarDetalle");
  await pagina.click("#btnVariables");
  await pagina.locator('[data-var="presion"]').uncheck();
  await pagina.click("#btnVariablesListo");
  const guardado = await pagina.evaluate(() => JSON.parse(localStorage.getItem("cv-tabla-variables")));
  assert.equal(guardado.presion, false);
  await bakio.click();
  await pagina.waitForSelector("#detalleTabla table.horas");
  assert.equal(await pagina.locator("#detalleTabla tbody th", { hasText: "Presión" }).count(), 0);

  // Añadir punto: sin posición no se puede guardar; con «Estoy aquí», sí.
  await pagina.click("#btnCerrarDetalle");
  await pagina.click("#btnAnadir");
  assert.equal(await pagina.locator("#btnGuardarPunto").isDisabled(), true);
  await pagina.click("#btnAquiGps");
  await pagina.waitForFunction(() => !document.getElementById("btnGuardarPunto").disabled);
  assert.match(await pagina.textContent("#puntoElegido"), /43,41/);
  assert.deepEqual(errores, []);
  await ctx.close();
});
