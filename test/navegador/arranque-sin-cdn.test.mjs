// test/navegador/arranque-sin-cdn.test.mjs — la app se pinta sin los CDN de
// fuera y sin las librerías grandes (2027-01-01, pantalla en blanco de minutos
// en la PWA del iPhone con poca cobertura; assets/js/librerias.js).
// Con cdnjs, jsDelivr, unpkg y esm.sh cortados: la portada (mapa) y la tabla cargan
// sin errores de JavaScript y sin pedirles nada. Sin MapLibre, el mapa sigue
// con el relieve; sin Leaflet, la pantalla de inicio lo dice y deja
// reintentar. En inglés, i18n.js trae en.js.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";

const MOVIL = { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true };
const PC = { viewport: { width: 1280, height: 800 } };
// esm.sh también (2027-01-01): supabase-js está en /assets/vendor/.
const CDN = /^https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|esm\.sh)\//;
let navegador;

before(async () => {
  navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await navegador?.close(); });

// Contexto con los CDN cortados (y lo que se pida en `cortar`). Devuelve las
// URL pedidas, para ver qué se ha intentado bajar.
async function contexto(opciones, { vistaInicio = "mapa", cortar = null, idioma = null } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...opciones });
  await prepararContexto(ctx, { vistaInicio });
  if (idioma) await ctx.addInitScript((v) => { try { localStorage.setItem("costaviva.idioma", v); } catch (e) {} }, idioma);
  const pedidas = [];
  // Las rutas registradas después van primero (Playwright).
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    pedidas.push(url);
    if (CDN.test(url) || (cortar && cortar.test(url))) return route.abort("connectionrefused");
    return route.fallback();
  });
  return { ctx, pedidas };
}

for (const [nombre, opciones] of [["ordenador", PC], ["móvil", MOVIL]]) {
  test(`${nombre}: sin cdnjs, jsDelivr ni esm.sh, la portada pinta el mapa y la tabla su contenido, sin errores`, async () => {
    const { ctx, pedidas } = await contexto(opciones);
    const { pagina, errores } = await abrir(ctx, "/");
    await pagina.waitForSelector("#map.leaflet-container", { timeout: 15000 });
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 15000 });
    assert.equal(await pagina.locator("#map .leaflet-map-pane").count(), 1, "mapa montado");
    await pagina.waitForTimeout(1500);
    assert.deepEqual(errores, [], `/ (${nombre})`);
    await pagina.close();

    const t = await abrir(ctx, "/tabla");
    await t.pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 15000 });
    assert.ok(await t.pagina.locator("#buscar").isVisible(), "buscador de la tabla a la vista");
    await t.pagina.waitForTimeout(1000);
    assert.deepEqual(t.errores, [], `/tabla (${nombre})`);

    assert.deepEqual(pedidas.filter((u) => CDN.test(u)), [], "nada a los CDN");
    assert.deepEqual(pedidas.filter((u) => /\/hls\.min\.js/.test(u)), [], "hls.js solo al abrir una cámara en vídeo");
    // En español: ni en.js ni pt.js, y los módulos no vuelven a pedir es.js ni
    // i18n.js (mapa de importación → assets/js/ya-cargado.js).
    const de = (re) => pedidas.filter((u) => u.startsWith(ORIGEN) && re.test(new URL(u).pathname)).length;
    assert.equal(de(/^\/assets\/i18n\/(en|pt)\.js$/), 0, "sin en.js ni pt.js");
    assert.equal(de(/^\/assets\/i18n\/es\.js$/), 2, "es.js una vez por página");
    assert.equal(de(/^\/assets\/js\/i18n\.js$/), 2, "i18n.js una vez por página");
    assert.ok(de(/^\/assets\/vendor\/supabase-js-[\d.]+\/supabase\.esm\.js$/) >= 2, "supabase-js de aquí");
    await ctx.close();
  });
}

test("sin MapLibre (no llega), el mapa arranca igual con el relieve y sin errores", async () => {
  const { ctx } = await contexto(MOVIL, { cortar: /\/assets\/vendor\/maplibre-gl/ });
  const { pagina, errores } = await abrir(ctx, "/");
  await pagina.waitForSelector("#map.leaflet-container", { timeout: 15000 });
  await pagina.waitForFunction(() => window.MapaBase && window.MapaBase.usaVector() === false, null, { timeout: 15000 });
  await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 15000 });
  await pagina.waitForTimeout(1000);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("sin Leaflet, la pantalla de inicio avisa y deja reintentar", async () => {
  const { ctx } = await contexto(MOVIL, { cortar: /\/assets\/vendor\/leaflet-1\.9\.4\/leaflet\.min\.js/ });
  const { pagina } = await abrir(ctx, "/");
  const estado = pagina.locator('[data-mapa-estado="sin-leaflet"]');
  await estado.waitFor({ timeout: 15000 });
  assert.match(await estado.innerText(), /No se ha podido cargar el mapa/);
  assert.ok(await estado.locator("button").isVisible(), "botón Reintentar");
  await ctx.close();
});

test("en inglés, i18n.js trae en.js al momento y la página sale traducida", async () => {
  const { ctx, pedidas } = await contexto(MOVIL, { vistaInicio: null, idioma: "en" });
  const { pagina, errores } = await abrir(ctx, "/tabla");
  assert.equal(await pagina.evaluate(() => document.documentElement.lang), "en");
  assert.equal(await pagina.evaluate(() => !!(window.I18N_TEXTOS && window.I18N_TEXTOS.en)), true);
  assert.equal(await pagina.evaluate(() => window.I18n.t("comun.inicio.comprobando")), "Checking access…");
  const antesDeModulos = pedidas.filter((u) => u.startsWith(ORIGEN) && /\/assets\/i18n\/(en|pt)\.js$/.test(u));
  assert.ok(antesDeModulos.some((u) => u.endsWith("/en.js")), "pide en.js");
  await pagina.waitForTimeout(1000);
  assert.deepEqual(errores, []);
  await ctx.close();
});
