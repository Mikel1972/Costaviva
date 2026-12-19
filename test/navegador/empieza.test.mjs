// test/navegador/empieza.test.mjs — «Hoy en tu zona» de /empieza en un
// Chromium de verdad (2026-12-19): la tarjeta con el mar de hoy y, debajo,
// la llamada al alta; sin datos, la llamada sigue funcionando. /prevision y
// /ubicacion-aproximada se contestan aquí (nada llega a producción).
// Captura del móvil: CAPTURA_EMPIEZA=<png>.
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

const BILBAO = { lat: 43.26, lon: -2.93, ciudad: "Bilbao" };

async function contexto({ conDatos = true, centro = null, ip = BILBAO, gps = null } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", timezoneId: "Europe/Madrid", ...IPHONE });
  await prepararContexto(ctx, { conSesion: false, vistaInicio: null });
  if (conDatos) {
    await ctx.route(`${ORIGEN}/prevision`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(prevision()) }));
    await ctx.route(`${ORIGEN}/ubicacion-aproximada`, (r) => r.fulfill({ status: 200, contentType: "application/json", ...(ip ? { body: JSON.stringify(ip) } : { status: 404, body: JSON.stringify({ error: "sin_ubicacion" }) }) }));
  }
  if (gps) { await ctx.grantPermissions(["geolocation"], { origin: ORIGEN }); await ctx.setGeolocation(gps); }
  if (centro) await ctx.addInitScript((v) => { try { localStorage.setItem("cv-tabla-centro", v); } catch {} }, JSON.stringify(centro));
  return ctx;
}

test("móvil: la tarjeta enseña el mar de hoy del spot cercano y debajo la llamada al alta", async () => {
  const ctx = await contexto();
  const { pagina, errores } = await abrir(ctx, "/empieza");
  const titulo = pagina.locator("#hoyTitulo");
  await pagina.waitForFunction(() => !document.getElementById("hoyZona").hasAttribute("aria-busy"), null, { timeout: 5000 });
  assert.equal(await titulo.innerText(), "Hoy en Getaria", "el más cercano a la ubicación aproximada (Bilbao)");
  assert.equal(await pagina.locator("#hoyOla").innerText(), "0,6-0,7 m en la orilla · 2,7-3 m en mar abierto");
  assert.equal(await pagina.locator("#hoyViento").innerText(), "35 km/h WNW");
  assert.equal(await pagina.locator("#hoyMarea").innerText(), MAREAS.map(textoMarea).join(" · "));
  assert.match(await pagina.locator("#hoyEstado").innerText(), /moderado/);
  const cta = pagina.locator(".arriba a.cta");
  assert.equal(await cta.getAttribute("href"), "/login?alta=1");
  assert.ok(await pagina.locator(".puente").isVisible(), "la frase que une la tarjeta con la llamada");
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
  await pagina.selectOption("#hoySpot", "santander");
  assert.equal(await titulo.innerText(), "Hoy en Santander");
  assert.equal(await pagina.locator("#hoyOla").innerText(), "0,3-0,4 m en mar abierto");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: quien viene de una página 3D ve su zona", async () => {
  const ctx = await contexto({ centro: { lat: 43.462, lon: -3.79, origen: "vacia" } });
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=vacia&utm_campaign=vacia-cantabria");
  await pagina.waitForFunction(() => !document.getElementById("hoyZona").hasAttribute("aria-busy"), null, { timeout: 5000 });
  assert.equal(await pagina.locator("#hoyTitulo").innerText(), "Hoy en Santander");
  assert.equal(await pagina.locator("#hoyZona").getAttribute("data-origen"), "zona");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: sin datos, la tarjeta se esconde y la llamada lleva al alta", async () => {
  const ctx = await contexto({ conDatos: false });
  const { pagina, errores } = await abrir(ctx, "/empieza");
  await pagina.locator("#hoyZona").waitFor({ state: "hidden", timeout: 12000 });
  assert.equal(await pagina.locator(".puente").isVisible(), false);
  const cta = pagina.locator(".arriba a.cta");
  assert.ok(await cta.isVisible());
  await Promise.all([pagina.waitForURL(/\/login\?alta=1$/), cta.click()]);
  assert.deepEqual(errores, []);
  await ctx.close();
});

// 2026-12-19: Mikel, en Bilbao dentro del navegador de Instagram, veía «Hoy
// en Donostia»: sin ubicación, la tarjeta no finge que el de por defecto es
// el suyo.
test("móvil: sin ubicación, «Elige tu zona», el GPS solo al pulsar y la elección se recuerda", async () => {
  const ctx = await contexto({ ip: null, gps: { latitude: 43.46, longitude: -3.8 } });
  const { pagina, errores } = await abrir(ctx, "/empieza");
  await pagina.waitForFunction(() => !document.getElementById("hoyZona").hasAttribute("aria-busy"), null, { timeout: 8000 });
  const titulo = pagina.locator("#hoyTitulo");
  assert.equal(await titulo.innerText(), "Elige tu zona");
  assert.equal(await pagina.locator("#hoyZona").getAttribute("data-origen"), "elige");
  assert.match(await pagina.locator("#hoyPara").innerText(), /^Donostia\/San Sebastián/, "los datos de ejemplo, con su nombre");
  assert.equal(await pagina.locator("#hoyCambiarTxt").innerText(), "Tu spot");
  const gps = pagina.locator("#hoyGps");
  assert.ok(await gps.isVisible());
  // El desplegable y el botón van antes de los datos.
  const sel = await pagina.locator("#hoyCambiar").boundingBox(), ola = await pagina.locator("#hoyOla").boundingBox();
  assert.ok(sel.y < ola.y, "el selector arriba");
  const { rojo } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, [], "axe sin fallos serios");
  if (process.env.CAPTURA_EMPIEZA_ELIGE) await pagina.screenshot({ path: process.env.CAPTURA_EMPIEZA_ELIGE });
  await gps.click();
  await pagina.waitForFunction(() => document.getElementById("hoyTitulo").textContent === "Hoy en Santander", null, { timeout: 5000 });
  assert.equal(await pagina.locator("#hoySpot").inputValue(), "santander");
  const guardado = JSON.parse(await pagina.evaluate(() => localStorage.getItem("cv-tabla-centro")));
  assert.deepEqual(guardado, { lat: 43.462, lon: -3.79, origen: "empieza" }, "el spot, nunca la posición del GPS");
  // Al volver, su spot.
  await pagina.reload();
  await pagina.waitForFunction(() => !document.getElementById("hoyZona").hasAttribute("aria-busy"), null, { timeout: 8000 });
  assert.equal(await titulo.innerText(), "Hoy en Santander");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: IP lejos de la costa (Madrid), sugiere el spot más cercano", async () => {
  const ctx = await contexto({ ip: { lat: 40.42, lon: -3.7, ciudad: "Madrid" } });
  const { pagina, errores } = await abrir(ctx, "/empieza");
  await pagina.waitForFunction(() => !document.getElementById("hoyZona").hasAttribute("aria-busy"), null, { timeout: 8000 });
  assert.equal(await pagina.locator("#hoyTitulo").innerText(), "¿Estás cerca de Santander?");
  // Elegir en el desplegable lo titula como suyo y lo guarda.
  await pagina.selectOption("#hoySpot", "getaria");
  assert.equal(await pagina.locator("#hoyTitulo").innerText(), "Hoy en Getaria");
  assert.equal(JSON.parse(await pagina.evaluate(() => localStorage.getItem("cv-tabla-centro"))).lat, 43.305);
  assert.deepEqual(errores, []);
  await ctx.close();
});
