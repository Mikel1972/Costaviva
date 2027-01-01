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

const IPHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: Number(process.env.CAPTURA_DSF) || 3 };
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

async function contexto({ conDatos = true, centro = null, gps = null, hoyEspecie = null, ua = null } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", timezoneId: "Europe/Madrid", ...IPHONE, ...(ua ? { userAgent: ua } : {}) });
  await prepararContexto(ctx, { conSesion: false, vistaInicio: null });
  // /hoy-especie (2026-12-24): lo contesta la prueba; las preguntas quedan en ctx.pedidasIndice.
  ctx.pedidasIndice = [];
  if (hoyEspecie) await ctx.route(`${ORIGEN}/hoy-especie**`, (r) => {
    const q = Object.fromEntries(new URL(r.request().url()).searchParams);
    ctx.pedidasIndice.push(q);
    const cuerpo = hoyEspecie(q);
    return r.fulfill({ status: cuerpo ? 200 : 503, contentType: "application/json", body: JSON.stringify(cuerpo || { error: "datos" }) });
  });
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
  // Debajo, el alta en un solo paso (2026-12-24): Google grande y el email.
  const cta = pagina.locator("#alta a.cta");
  assert.equal(await cta.getAttribute("href"), "/login?alta=1&continuar=google");
  assert.equal((await cta.innerText()).trim(), "Continuar con Google");
  assert.equal(await pagina.locator("#altaTitulo").innerText(), "Guárdalo y avísame");
  assert.equal(await pagina.locator(".alta-sub").innerText(), "14 días gratis. Sin tarjeta.");
  assert.equal(await pagina.locator(".puente").count(), 0, "sin frase que repita el botón");
  const caja = await cta.boundingBox(), tarjeta = await pagina.locator("#hoyZona").boundingBox();
  assert.ok(caja.y + caja.height <= tarjeta.y, "el alta va encima de la tarjeta");
  assert.ok(caja.height >= 52, "Google grande");
  assert.ok(caja.y + caja.height <= 844, `Google se ve sin desplazar (abajo en ${Math.round(caja.y + caja.height)} px)`);
  const email = await pagina.locator("#altaEmailCampo").boundingBox();
  assert.ok(email.y > caja.y, "el email debajo de Google");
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
  const cta = pagina.locator("#alta a.cta");
  assert.ok(await cta.isVisible());
  assert.equal(await pagina.locator("[data-abrir-navegador]").first().isVisible(), false, "fuera de Instagram, sin la línea de Safari");
  await pagina.route("https://imncbmizxkorotpeisic.supabase.co/auth/v1/authorize**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>google</p>" }));
  await Promise.all([pagina.waitForURL(/supabase\.co\/auth\/v1\/authorize\?provider=google/), cta.click()]);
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

// Página de aterrizaje de los reels (2026-12-24): /empieza?especie=lubina&zona=costa-vasca.
const LUBINA = { slug: "lubina", nombre: "Lubina", emoji: "🐟" };
const ZONA = { slug: "pais-vasco", nombre: "Costa vasca", spots: ["donostia", "getaria", "mundaka"] };
function respuestaReel(q) {
  const indice = (p, nivel) => ({ puntuacion: p, nivel, especie: "Lubina", motivos: [{ texto: "marea subiendo", sube: true }, { texto: "agua fría para la especie", sube: false }], avisoOla: false });
  if (q.zona) return { spot: { slug: "donostia", nombre: "Donostia/San Sebastián", elegido: "mejor_mar" }, zona: ZONA, especie: LUBINA, indice: indice(64, "bueno"), mejorHora: { dia: "hoy", hora: "18:00", puntuacion: 71, nivel: "bueno" } };
  if (q.spot === "getaria") return { spot: { slug: "getaria", nombre: "Getaria", elegido: "spot" }, zona: null, especie: LUBINA, indice: indice(41, "medio"), mejorHora: { dia: "manana", hora: "07:00", puntuacion: 52, nivel: "medio" } };
  return null;
}

test("móvil: reel de lubina en la costa vasca: el índice de la especie primero, los «¿Salgo?» de la zona y el alta debajo", async () => {
  const ctx = await contexto({ hoyEspecie: respuestaReel });
  const { pagina, errores } = await abrir(ctx, "/empieza?especie=lubina&zona=costa-vasca&utm_source=instagram&utm_medium=social&utm_campaign=reel-lubina-costa-vasca");
  await listo(pagina);
  await pagina.locator("#hoyIndice").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#titulo").innerText(), "Lubina hoy · Costa vasca");
  assert.equal(await pagina.title(), "Lubina hoy · Costa vasca");
  assert.deepEqual(ctx.pedidasIndice[0], { zona: "costa-vasca", especie: "lubina" }, "sin spot guardado, sin «cerca»");
  assert.equal(await pagina.locator("#hoyTitulo").innerText(), "Hoy en Donostia/San Sebastián");
  assert.equal(await pagina.locator("#hoyPara").innerText(), "Spot con mejor mar ahora · Costa vasca", "nunca «tu spot»");
  assert.equal(await pagina.locator("#hoyIndiceTitulo").innerText(), "Índice de lubina hoy");
  assert.equal(await pagina.locator("#hoyIndiceValor").innerText(), "64/100 · buen día");
  assert.equal(await pagina.locator("#hoyIndiceHora").innerText(), "Mejor hora: 18:00 (71/100)");
  assert.deepEqual(await pagina.locator("#hoyIndiceMotivos li").allInnerTexts(), ["▲ marea subiendo", "▼ agua fría para la especie"]);
  // El índice va lo primero de la tarjeta.
  const ind = await pagina.locator("#hoyIndice").boundingBox(), dl = await pagina.locator("#hoyZona dl").boundingBox();
  assert.ok(ind.y < dl.y, "el índice antes que la ola y el viento");
  // Los «¿Salgo?» de la zona: solo sus spots con datos (Santander no), del mejor mar al peor.
  assert.equal(await pagina.locator("#hoyListaTitulo").innerText(), "¿Salgo hoy? Costa vasca");
  const chips = pagina.locator("#hoyListaSpots .hoy-chip[data-slug]");
  assert.deepEqual(await chips.evaluateAll((bs) => bs.map((b) => b.dataset.slug)), ["donostia", "getaria"]);
  assert.equal(await chips.first().getAttribute("aria-pressed"), "true");
  // El desplegable y el GPS, plegados tras «Otro spot»; el alta, debajo, con
  // Google a la vista sin desplazar (iPhone 13).
  assert.equal(await pagina.locator("#hoyCambiar").isVisible(), false);
  assert.equal(await pagina.locator("#hoyOtro").innerText(), "Otro spot");
  const google = await pagina.locator("#altaGoogle").boundingBox(), tarjeta = await pagina.locator("#hoyZona").boundingBox();
  assert.ok(google.y + google.height <= tarjeta.y, "el alta encima del dato");
  assert.ok(google.y + google.height <= 844, `Google se ve sin desplazar (abajo en ${Math.round(google.y + google.height)} px)`);
  const { rojo, avisos } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, [], "axe sin fallos serios");
  avisarContraste("/empieza (reel)", avisos);
  if (process.env.CAPTURA_EMPIEZA_REEL) await pagina.screenshot({ path: process.env.CAPTURA_EMPIEZA_REEL });
  if (process.env.CAPTURA_EMPIEZA_REEL_ENTERA) await pagina.screenshot({ path: process.env.CAPTURA_EMPIEZA_REEL_ENTERA, fullPage: true });
  if (process.env.CAPTURA_EMPIEZA_ALTA) await pagina.locator("#alta").screenshot({ path: process.env.CAPTURA_EMPIEZA_ALTA });
  // Otro spot de la zona: su tarjeta y su índice; se recuerda.
  await chips.nth(1).click();
  await pagina.waitForFunction(() => document.getElementById("hoyIndiceValor").textContent.startsWith("41"), null, { timeout: 5000 });
  assert.equal(await pagina.locator("#hoyTitulo").innerText(), "Hoy en Getaria");
  assert.equal(await pagina.locator("#hoyIndiceHora").innerText(), "Mejor hora mañana: 07:00 (52/100)");
  assert.deepEqual(ctx.pedidasIndice[1], { spot: "getaria", especie: "lubina" });
  assert.equal(await chips.nth(1).getAttribute("aria-pressed"), "true");
  assert.equal(JSON.parse(await pagina.evaluate(() => localStorage.getItem("cv-tabla-centro"))).lat, 43.305);
  // «Otro spot» abre el desplegable de siempre.
  await pagina.click("#hoyOtro");
  assert.ok(await pagina.locator("#hoySpot").isVisible());
  assert.equal(await pagina.locator("#hoyOtro").count(), 0);
  assert.deepEqual(ctx.pedidasIp, []);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: la página de la bio enseña el índice de la mejor especie del spot guardado", async () => {
  const ctx = await contexto({ centro: SANTANDER, hoyEspecie: (q) => (q.spot === "santander" && !q.especie
    ? { spot: { slug: "santander", nombre: "Santander", elegido: "spot" }, zona: null, especie: null, indice: { puntuacion: 58, nivel: "medio", especie: "Lubina", motivos: [], avisoOla: false }, mejorHora: { dia: "hoy", hora: "17:00", puntuacion: 63, nivel: "bueno" } }
    : null) });
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=instagram&utm_medium=social&utm_campaign=bio");
  await pagina.locator("#hoyIndice").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#titulo").innerText(), "¿Merece la pena ir hoy a pescar?");
  assert.equal(await pagina.locator("#hoyIndiceTitulo").innerText(), "Índice de pesca hoy · Lubina");
  assert.equal(await pagina.locator("#hoyIndiceValor").innerText(), "58/100 · normal");
  assert.equal(await pagina.locator("#hoyLista").isVisible(), false, "sin zona, sin lista");
  if (process.env.CAPTURA_EMPIEZA_BIO) await pagina.screenshot({ path: process.env.CAPTURA_EMPIEZA_BIO });
  // /hoy-especie caído: la tarjeta sigue, sin el índice.
  await pagina.selectOption("#hoySpot", "getaria");
  await pagina.waitForFunction(() => document.getElementById("hoyIndice").hidden, null, { timeout: 5000 });
  assert.equal(await pagina.locator("#hoyTitulo").innerText(), "Hoy en Getaria");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: dentro de Instagram, la línea «¿Problemas con Google?» bajo Google, en el alta", async () => {
  const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101";
  const ctx = await contexto({ hoyEspecie: respuestaReel, ua });
  const { pagina, errores } = await abrir(ctx, "/empieza?especie=lubina&zona=costa-vasca&utm_source=instagram");
  const linea = pagina.locator("#alta [data-abrir-navegador]");
  await linea.waitFor({ state: "visible" });
  assert.equal(await linea.innerText(), "¿Problemas con Google? Ábrelo en Safari");
  const g = await pagina.locator("#altaGoogle").boundingBox(), l = await linea.boundingBox();
  assert.ok(l.y > g.y, "debajo de Google");
  if (process.env.CAPTURA_EMPIEZA_ALTA_APP) await pagina.locator("#alta").screenshot({ path: process.env.CAPTURA_EMPIEZA_ALTA_APP });
  assert.deepEqual(errores, []);
  await ctx.close();
});
