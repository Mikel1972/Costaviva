// test/navegador/aviso-temporal.test.mjs — ventana del aviso de temporal
// (2026-12-17, CLAUDE.md «Aviso de temporal») en un Chromium de verdad, con
// un temporal de mentira en /fg/avisos/temporal.json (nada sale a
// producción).
//   1. Móvil, /tabla: sale una vez, accesible (axe), foco en «Entendido»,
//      Escape cierra y al volver a entrar ya no sale.
//   2. Ordenador, mapa: sus spots favoritos primero (★) y sus cifras.
//   3. Sin temporal (activo:false) o caducado: no sale nada.
//   4. Portada pública en portugués: textos en pt y enlace a la ficha pública.
//   5. prefers-reduced-motion: olas quietas.
// Capturas: CAPTURA_TEMPORAL_DIR=<carpeta> (y CAPTURA_TEMPORAL_JSON=<fichero>
// para usar un aviso real del robot).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";
import { revisarAccesibilidad } from "./accesibilidad.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" };
const ORDENADOR = { viewport: { width: 1366, height: 900 } };
const H = 3600e3;
const iso = (ms) => new Date(ms).toISOString().slice(0, 13) + ":00Z";

function avisoFalso(extra = {}) {
  if (process.env.CAPTURA_TEMPORAL_JSON && !Object.keys(extra).length) {
    return { ...JSON.parse(readFileSync(process.env.CAPTURA_TEMPORAL_JSON, "utf8")), generado_en: new Date().toISOString() };
  }
  const t = Date.now();
  const zona = (id, nombre, pais, tz, nivel, ola, racha, spots) => ({
    id, nombre: { es: nombre, en: nombre, pt: nombre }, pais, tipo: "atlantico", tz, nivel, ola, periodo: 15, racha,
    pico: iso(t + 30 * H), desde: iso(t), hasta: iso(t + 60 * H), peor: { desde: iso(t + 24 * H), hasta: iso(t + 40 * H) }, spot: spots[0], spots,
  });
  return {
    generado_en: new Date(t).toISOString(), version: 1, activo: true, id: "temporal-prueba", desde: iso(t), hasta: iso(t + 60 * H),
    peor: { desde: iso(t + 24 * H), hasta: iso(t + 40 * H) }, max: { ola: 9.9, racha: 102 },
    zonas: [
      zona("costa_da_morte", "Costa da Morte (Fisterra)", "ES", "Europe/Madrid", "morado", 9.9, 88, ["camarinas"]),
      zona("nazare_peniche", "Nazaré y Peniche", "PT", "Europe/Lisbon", "morado", 8.8, 78, ["nazare"]),
      zona("bizkaia", "Bizkaia", "ES", "Europe/Madrid", "rojo", 6.4, 101, ["mundaka", "bakio"]),
      zona("baleares", "Baleares", "ES", "Europe/Madrid", "naranja", 2.1, 82, ["palma"]),
    ],
    ultimo: { id: "temporal-prueba", hasta: iso(t + 60 * H) }, ...extra,
  };
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function contexto(opciones, { aviso = avisoFalso(), favoritos = [], conSesion = true, idioma = null } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...opciones });
  await prepararContexto(ctx, { conSesion });
  if (idioma) await ctx.addInitScript((i) => { try { localStorage.setItem("costaviva.idioma", i); } catch (e) {} }, idioma);
  await ctx.route(`${ORIGEN}/fg/avisos/temporal.json`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(aviso) }));
  await ctx.route(`${SUPABASE}/rest/v1/spots_favoritos*`, (route) => route.fulfill({
    status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    body: JSON.stringify(favoritos.map((s) => ({ spot_slug: s }))),
  }));
  return ctx;
}

const captura = async (pagina, nombre) => {
  if (process.env.CAPTURA_TEMPORAL_DIR) await pagina.locator(".tp-caja").screenshot({ path: join(process.env.CAPTURA_TEMPORAL_DIR, nombre) }).catch(() => pagina.screenshot({ path: join(process.env.CAPTURA_TEMPORAL_DIR, nombre) }));
};

test("móvil, /tabla: sale una vez, accesible, Escape cierra y no vuelve a salir", async () => {
  const ctx = await contexto(MOVIL);
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector("#avisoTemporal[role=dialog][aria-modal=true]", { timeout: 15000 });
  assert.match(await pagina.textContent("#tpTitulo"), /^🌊 Temporal (este fin de semana|estos días)$/);
  if (!process.env.CAPTURA_TEMPORAL_JSON) {
    assert.equal(await pagina.textContent("#tpGrande"), "Hasta 9 m de ola · rachas de 100 km/h");
    assert.equal(await pagina.locator(".tp-zona").count(), 4);
    assert.equal(await pagina.getAttribute(".tp-principal", "href"), "/?spot=camarinas");
  }
  assert.match(await pagina.textContent(".tp-peor"), /^Lo peor: /);
  assert.match(await pagina.textContent(".tp-consejos"), /Ni rocas ni espigones/);
  assert.match(await pagina.getAttribute(".tp-compartir", "href"), /^https:\/\/wa\.me\/\?text=.*utm_campaign%3Dtemporal/);
  assert.match(await pagina.textContent(".tp-pie"), /AEMET y IPMA\.$/);
  assert.equal(await pagina.evaluate(() => document.activeElement?.className), "tp-boton tp-entendido");
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(ancho <= 390, `sin scroll lateral (${ancho})`);
  const { rojo } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, []);
  await pagina.waitForTimeout(400);
  await captura(pagina, "popup-movil.png");
  assert.equal(await pagina.evaluate(() => localStorage.getItem("cv-aviso-temporal")), process.env.CAPTURA_TEMPORAL_JSON ? await pagina.evaluate(() => localStorage.getItem("cv-aviso-temporal")) : "temporal-prueba");
  await pagina.keyboard.press("Escape");
  assert.equal(await pagina.locator("#avisoTemporal").count(), 0);
  await pagina.reload({ waitUntil: "load" });
  await pagina.waitForTimeout(2000);
  assert.equal(await pagina.locator("#avisoTemporal").count(), 0, "una vez por temporal");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("ordenador, mapa: sus spots favoritos primero, con sus cifras; «Entendido» cierra", async () => {
  const ctx = await contexto(ORDENADOR, { favoritos: ["mundaka"] });
  const { pagina, errores } = await abrir(ctx, "/");
  await pagina.waitForSelector("#avisoTemporal", { timeout: 20000 });
  if (!process.env.CAPTURA_TEMPORAL_JSON) {
    assert.match(await pagina.textContent(".tp-zona:first-child .tp-zona-nombre"), /^Bizkaia ★ tu spot/);
    assert.equal(await pagina.textContent("#tpGrande"), "En Bizkaia, hasta 6,4 m de ola · rachas de 100 km/h");
    assert.equal(await pagina.textContent(".tp-general"), "En toda la costa: hasta 9 m de ola · rachas de 100 km/h");
    assert.equal(await pagina.getAttribute(".tp-principal", "href"), "/?spot=mundaka");
  }
  await pagina.waitForTimeout(400);
  await captura(pagina, "popup-ordenador.png");
  await pagina.click(".tp-entendido");
  assert.equal(await pagina.locator("#avisoTemporal").count(), 0);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("sin temporal o con el aviso caducado: no sale nada", async () => {
  for (const aviso of [{ generado_en: new Date().toISOString(), version: 1, activo: false, id: null, zonas: [] }, avisoFalso({ generado_en: new Date(Date.now() - 13 * H).toISOString() })]) {
    const ctx = await contexto(MOVIL, { aviso });
    const { pagina, errores } = await abrir(ctx, "/tabla");
    await pagina.waitForTimeout(2500);
    assert.equal(await pagina.locator("#avisoTemporal").count(), 0);
    assert.deepEqual(errores, []);
    await ctx.close();
  }
});

test("portada pública en portugués: textos en pt y la ficha pública del spot", async () => {
  const ctx = await contexto(MOVIL, { conSesion: false, idioma: "pt" });
  // /empieza solo la enseña a quien viene por el temporal (2026-12-22).
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=whatsapp&utm_campaign=temporal");
  await pagina.waitForSelector("#avisoTemporal", { timeout: 15000 });
  assert.match(await pagina.textContent("#tpTitulo"), /^🌊 Temporal (este fim de semana|nos próximos dias)$/);
  assert.match(await pagina.textContent(".tp-consejos"), /Nem rochas nem molhes/);
  assert.match(await pagina.textContent(".tp-compartir"), /Avise o seu grupo/);
  assert.match(await pagina.getAttribute(".tp-principal", "href"), /^\/spots\//);
  assert.match(await pagina.textContent(".tp-pie"), /IPMA e AEMET\.$/);
  assert.deepEqual(errores, []);
  await ctx.close();
});

// 2026-12-22: la ventana a pantalla completa tapaba la única llamada de
// /empieza a quien llegaba de la bio o de un reel cualquiera.
test("/empieza desde la bio de Instagram: sin la ventana del temporal", async () => {
  const ctx = await contexto(MOVIL, { conSesion: false });
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=instagram&utm_medium=social&utm_campaign=bio");
  await pagina.waitForTimeout(2500);
  assert.equal(await pagina.locator("#avisoTemporal").count(), 0);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("prefers-reduced-motion: las olas no se mueven", async () => {
  const ctx = await contexto({ ...MOVIL, reducedMotion: "reduce" });
  const { pagina } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector("#avisoTemporal", { timeout: 15000 });
  await pagina.waitForFunction(() => getComputedStyle(document.querySelector(".tp-ola-1")).position === "absolute");
  assert.equal(await pagina.evaluate(() => getComputedStyle(document.querySelector(".tp-ola-1")).animationName), "none");
  await ctx.close();
});
