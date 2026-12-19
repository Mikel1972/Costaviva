// test/navegador/empieza.test.mjs — «Hoy en tu zona» de /empieza en un
// Chromium de verdad (2026-12-19): la tarjeta con el mar de hoy y, debajo,
// la llamada al alta; sin datos, la llamada sigue funcionando. /prevision se
// contesta aquí (nada llega a producción). Sin spot elegido, «¿Dónde
// pescas?» y ningún dato (nunca por la IP: /ubicacion-aproximada da 500 y la
// página no la pide). Capturas del móvil: CAPTURA_EMPIEZA=<png>,
// CAPTURA_EMPIEZA_ELIGE=<png>.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";
import { revisarAccesibilidad, avisarContraste } from "./accesibilidad.mjs";
import { horaLocalISO } from "../../assets/js/regiones.js";

const IPHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };
let navegador;

before(async () => {
  navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await navegador?.close(); });

// Mareas a +1 h y +6 h de ahora (hora de Madrid): la tarjeta salta las que
// ya pasaron, así que unas horas fijas fallarían según la hora del CI.
function mareaDentroDe(tipo, horas) {
  const f = new Date(Date.now() + horas * 3600e3);
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(f);
  const dia = (d) => horaLocalISO("Europe/Madrid", d).slice(0, 10);
  return { tipo, hora: hm, manana: dia(f) !== dia(new Date()) };
}
const MAREAS = [mareaDentroDe("pleamar", 1), mareaDentroDe("bajamar", 6)];
const textoMarea = (e) => `${e.tipo === "pleamar" ? "Pleamar" : "Bajamar"} ${e.manana ? "mañana " : ""}${e.hora}`;

function prevision() {
  const h = horaLocalISO("Europe/Madrid");
  const bloque = (altura, abierto, viento) => ({ hora: "", horaISO: `${h}:00`, altura, alturaMarAbierto: abierto, viento, dirViento: "WNW", dirOla: "NW 313°" });
  const spot = (slug, nombre, lat, lon, b) => ({
    slug, nombre, lat, lon, zona: "Europe/Madrid", actualizado: new Date().toISOString(),
    marea: { proximas: MAREAS },
    bloques: [b],
  });
  return {
    generado_en: new Date().toISOString(),
    spots: [
      spot("donostia", "Donostia/San Sebastián", 43.3183, -1.9812, bloque([0.4, 0.5], [1.8, 2], 12)),
      spot("getaria", "Getaria", 43.305, -2.2017, bloque([0.6, 0.7], [2.7, 3], 35)),
      spot("santander", "Santander", 43.462, -3.79, bloque([0.3, 0.4], [0.3, 0.4], 8)),
      { slug: "roto", nombre: "Roto", lat: 43.4, lon: -3, error: "sin datos" },
    ],
  };
}

const SANTANDER = { lat: 43.462, lon: -3.79, origen: "vacia" };

async function contexto({ conDatos = true, centro = null, gps = null } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", timezoneId: "Europe/Madrid", ...IPHONE });
  await prepararContexto(ctx, { conSesion: false, vistaInicio: null });
  if (conDatos) await ctx.route(`${ORIGEN}/prevision`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(prevision()) }));
  // Si la tarjeta preguntara por la IP, la prueba lo vería.
  const pedidas = [];
  await ctx.route(`${ORIGEN}/ubicacion-aproximada`, (r) => { pedidas.push(r.request().url()); return r.fulfill({ status: 500, body: "{}" }); });
  ctx.pedidasIp = pedidas;
  if (gps) { await ctx.grantPermissions(["geolocation"], { origin: ORIGEN }); await ctx.setGeolocation(gps); }
  if (centro) await ctx.addInitScript((v) => { try { localStorage.setItem("cv-tabla-centro", v); } catch {} }, JSON.stringify(centro));
  return ctx;
}
const listo = (pagina, ms = 8000) => pagina.waitForFunction(() => !document.getElementById("hoyZona").hasAttribute("aria-busy"), null, { timeout: ms });

test("móvil: con su zona guardada, «Hoy en X» con el mar de hoy y debajo la llamada", async () => {
  const ctx = await contexto({ centro: SANTANDER });
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=vacia&utm_campaign=vacia-cantabria");
  await listo(pagina);
  const titulo = pagina.locator("#hoyTitulo");
  assert.equal(await titulo.innerText(), "Hoy en Santander");
  assert.equal(await pagina.locator("#hoyZona").getAttribute("data-origen"), "zona");
  assert.equal(await pagina.locator("#hoyOla").innerText(), "0,3-0,4 m en mar abierto");
  assert.equal(await pagina.locator("#hoyViento").innerText(), "8 km/h WNW");
  assert.equal(await pagina.locator("#hoyMarea").innerText(), MAREAS.map(textoMarea).join(" · "));
  const cta = pagina.locator(".arriba a.cta");
  assert.equal(await cta.getAttribute("href"), "/login?alta=1");
  assert.equal(await cta.getAttribute("data-cta-app"), "");
  assert.equal((await cta.innerText()).replace(/\s+/g, " ").trim(), "Mira tu spot con un toque Te regalamos 14 días de Premium · sin tarjeta");
  assert.equal(await pagina.locator(".puente").count(), 0, "sin frase que repita el botón");
  const caja = await cta.boundingBox(), tarjeta = await pagina.locator("#hoyZona").boundingBox();
  assert.ok(caja.y > tarjeta.y + tarjeta.height, "la llamada va debajo de la tarjeta");
  assert.ok(caja.y + caja.height <= 844, `la llamada se ve sin desplazar (abajo en ${Math.round(caja.y + caja.height)} px)`);
  const { rojo, avisos } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, [], "axe sin fallos serios");
  avisarContraste("/empieza (hoy en tu zona)", avisos);
  if (process.env.CAPTURA_EMPIEZA) await pagina.screenshot({ path: process.env.CAPTURA_EMPIEZA });
  // El desplegable cambia de spot (sin los que vienen con error).
  const opciones = await pagina.locator("#hoySpot option").allInnerTexts();
  assert.deepEqual(opciones, ["Donostia/San Sebastián", "Getaria", "Santander"]);
  await pagina.selectOption("#hoySpot", "getaria");
  assert.equal(await titulo.innerText(), "Hoy en Getaria");
  assert.equal(await pagina.locator("#hoyOla").innerText(), "0,6-0,7 m en la orilla · 2,7-3 m en mar abierto");
  assert.equal(JSON.parse(await pagina.evaluate(() => localStorage.getItem("cv-tabla-centro"))).lat, 43.305);
  assert.deepEqual(ctx.pedidasIp, []);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: sin datos, la tarjeta se esconde y la llamada lleva al alta", async () => {
  const ctx = await contexto({ conDatos: false });
  const { pagina, errores } = await abrir(ctx, "/empieza");
  await pagina.locator("#hoyZona").waitFor({ state: "hidden", timeout: 12000 });
  const cta = pagina.locator(".arriba a.cta");
  assert.ok(await cta.isVisible());
  assert.equal(await pagina.locator("[data-nota-navegador]").first().isVisible(), false, "fuera de Instagram, sin nota");
  await Promise.all([pagina.waitForURL(/\/login\?alta=1$/), cta.click()]);
  assert.deepEqual(errores, []);
  await ctx.close();
});

// 2026-12-19: Mikel, en Bilbao con el Wi-Fi de casa dentro de Instagram, veía
// «¿Estás cerca de Alboraia (La Patacona)?»: su IP sale en Valencia. Sin spot
// elegido: «¿Dónde pescas?», ningún dato, el GPS solo al pulsar.
test("móvil: sin spot elegido, «¿Dónde pescas?» sin datos; el GPS elige y se recuerda", async () => {
  const ctx = await contexto({ gps: { latitude: 43.46, longitude: -3.8 } });
  const { pagina, errores } = await abrir(ctx, "/empieza");
  await listo(pagina);
  const titulo = pagina.locator("#hoyTitulo");
  assert.equal(await titulo.innerText(), "¿Dónde pescas?");
  assert.equal(await pagina.locator("#hoyZona").getAttribute("data-origen"), "elige");
  assert.equal(await pagina.locator("#hoyPara").innerText(), "Elige tu spot y te enseñamos la ola, el viento y la marea de hoy");
  assert.equal(await pagina.locator("#hoyZona dl").isVisible(), false, "ningún dato inventado");
  assert.equal(await pagina.locator("#hoyFuente").innerText(), "");
  const gps = pagina.locator("#hoyGps");
  assert.ok(await gps.isVisible());
  assert.equal(await gps.innerText(), "📍 Usar mi ubicación");
  assert.equal(await pagina.locator("#hoySpot").inputValue(), "", "el desplegable sin elegir");
  assert.equal(await pagina.locator("#hoySpot option").first().innerText(), "Elige tu spot…");
  const { rojo } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, [], "axe sin fallos serios");
  if (process.env.CAPTURA_EMPIEZA_ELIGE) await pagina.screenshot({ path: process.env.CAPTURA_EMPIEZA_ELIGE });
  await gps.click();
  await pagina.waitForFunction(() => document.getElementById("hoyTitulo").textContent === "Hoy en Santander", null, { timeout: 5000 });
  assert.equal(await pagina.locator("#hoySpot").inputValue(), "santander");
  assert.ok(await pagina.locator("#hoyOla").isVisible());
  const guardado = JSON.parse(await pagina.evaluate(() => localStorage.getItem("cv-tabla-centro")));
  assert.deepEqual(guardado, { lat: 43.462, lon: -3.79, origen: "empieza" }, "el spot, nunca la posición del GPS");
  // Al volver, su spot.
  await pagina.reload();
  await listo(pagina);
  assert.equal(await titulo.innerText(), "Hoy en Santander");
  assert.deepEqual(ctx.pedidasIp, [], "nunca la ubicación por IP");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: sin spot elegido, el desplegable también elige", async () => {
  const ctx = await contexto();
  const { pagina, errores } = await abrir(ctx, "/empieza");
  await listo(pagina);
  await pagina.selectOption("#hoySpot", "getaria");
  assert.equal(await pagina.locator("#hoyTitulo").innerText(), "Hoy en Getaria");
  assert.equal(await pagina.locator("#hoyZona").getAttribute("data-modo"), "hoy");
  assert.deepEqual(errores, []);
  await ctx.close();
});
