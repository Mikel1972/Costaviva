// test/navegador/vacia-cta.test.mjs — llamada al alta de «Vacía el mar» en un
// Chromium de verdad (2026-12-18). El reel de Cantabria hizo 8.190
// reproducciones, 16 visitas a /empieza y 2 altas: la página 3D tiene que
// llevar a la app sin tapar el relieve.
//
// Como en producción, a la página se le añade el contador
// (assets/js/visita.js, lo pone functions/_middleware.js) y sus balizas se
// recogen aquí: no sale nada hacia producción. Captura del móvil con la
// tarjeta: CAPTURA_VACIA_CTA=<png>.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, RAIZ, ORIGEN } from "./web.mjs";
import { revisarAccesibilidad, avisarContraste } from "./accesibilidad.mjs";

const IPHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };
let navegador;

before(async () => {
  navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await navegador?.close(); });

async function contexto(locale = "es-ES") {
  const ctx = await navegador.newContext({ locale, ...IPHONE });
  await prepararContexto(ctx, { conSesion: false, vistaInicio: null });
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }); });
  const balizas = [];
  await ctx.route(`${ORIGEN}/contar-visita`, (route) => {
    balizas.push(JSON.parse(route.request().postData() || "{}"));
    return route.fulfill({ status: 204, body: "" });
  });
  const conContador = (f) => (route) => route.fulfill({
    status: 200, contentType: "text/html; charset=utf-8",
    body: readFileSync(join(RAIZ, f), "utf8").replace("</body>", '<script src="/assets/js/visita.js" defer></script></body>'),
  });
  await ctx.route(/^https:\/\/costaviva\.test\/vacia-el-mar\/cantabria(\?|#|$)/, conContador("vacia-el-mar/cantabria.html"));
  await ctx.route(/^https:\/\/costaviva\.test\/en\/drain-the-sea\/kaikoura(\?|#|$)/, conContador("en/drain-the-sea/kaikoura.html"));
  return { ctx, balizas };
}

// Montar el relieve y compilar sus sombreadores con SwiftShader (CI sin GPU,
// varios Chromium a la vez) bloquea el hilo de la página varios segundos
// justo después de «load»: un evento lanzado entonces dispara su temporizador
// de 1,2 s con mucho retraso y la espera de 4 s fallaba a veces. Se espera a la
// señal de vacia-el-mar.js (main[data-escena] = «lista», o «sin-webgl» si no
// hay WebGL) antes de vaciar el mar.
const ESCENA_MS = 60000, FLOTA_MS = 8000;
const escenaLista = (p) => p.waitForSelector("main[data-escena]", { state: "attached", timeout: ESCENA_MS });
const vaciar = (p) => p.evaluate(() => document.dispatchEvent(new CustomEvent("vacia:nivel", { detail: { fase: "vaciado" } })));

test("móvil: la llamada fija siempre está; la flotante sale al vaciar el mar, sin tapar la escena, y se cierra", async () => {
  const { ctx, balizas } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/vacia-el-mar/cantabria");
  const fija = pagina.locator("#cta-alta a.boton-alta");
  assert.equal(await fija.getAttribute("href"), "/empieza?utm_source=vacia&utm_campaign=vacia-cantabria");
  assert.equal(await pagina.locator("#cta-flota").isVisible(), false, "al entrar, solo la escena");
  // La visita cuenta con su ruta (el servidor la convierte en vacia / vacia-cantabria).
  const fin = Date.now() + 5000;
  while (!balizas.some((b) => b.ruta === "/vacia-el-mar/cantabria") && Date.now() < fin) await pagina.waitForTimeout(50);
  assert.ok(balizas.some((b) => !b.paso && b.ruta === "/vacia-el-mar/cantabria"), "baliza de la visita");
  // El mar se ha vaciado del todo (lo avisa vacia-el-mar.js).
  await escenaLista(pagina);
  await vaciar(pagina);
  const flota = pagina.locator("#cta-flota");
  await flota.waitFor({ state: "visible", timeout: FLOTA_MS });
  await pagina.waitForTimeout(500); // fin de la animación de entrada
  assert.match(await flota.innerText(), /¿Cuándo pescar aquí\?[\s\S]*14 días gratis, sin tarjeta/);
  // Abajo y compacta: deja a la vista casi toda la escena.
  const caja = await flota.boundingBox(), escena = await pagina.locator(".escena").boundingBox();
  assert.ok(caja.y + caja.height <= 844 && caja.height < 90, `compacta abajo (y ${Math.round(caja.y)}, ${Math.round(caja.height)} px)`);
  assert.ok(caja.y > escena.y + escena.height * 0.6, "no tapa el centro del relieve");
  const { rojo, avisos } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, [], "axe sin fallos serios");
  avisarContraste("/vacia-el-mar/cantabria (llamada al alta)", avisos);
  if (process.env.CAPTURA_VACIA_CTA) await pagina.screenshot({ path: process.env.CAPTURA_VACIA_CTA });
  // ✕: se va y no vuelve en esta pestaña.
  await pagina.click("#cta-flota-cerrar");
  assert.equal(await flota.isVisible(), false);
  await pagina.evaluate(() => document.dispatchEvent(new CustomEvent("vacia:nivel", { detail: { fase: "llenado" } })));
  await pagina.waitForTimeout(1600);
  assert.equal(await flota.isVisible(), false, "cerrada, no vuelve");
  // Pulsar la fija: cuenta el clic, deja el centro de la zona y el primer contacto con la campaña.
  await fija.scrollIntoViewIfNeeded();
  await Promise.all([pagina.waitForURL(/\/empieza\?utm_source=vacia&utm_campaign=vacia-cantabria/), fija.click()]);
  const fin2 = Date.now() + 5000;
  while (!balizas.some((b) => b.paso === "cta") && Date.now() < fin2) await pagina.waitForTimeout(50);
  const cta = balizas.find((b) => b.paso === "cta");
  assert.equal(cta?.ruta, "/vacia-el-mar/cantabria", "clic en la llamada desde la página 3D");
  const ls = await pagina.evaluate(() => ({ centro: JSON.parse(localStorage.getItem("cv-tabla-centro")), origen: JSON.parse(localStorage.getItem("costaviva_origen")) }));
  assert.deepEqual([ls.centro.lat, ls.centro.lon, ls.centro.origen], [43.462, -3.79, "vacia"]);
  assert.equal(ls.origen.campana, "vacia-cantabria");
  assert.equal(ls.origen.fuente, "directo");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: en inglés (NZ) también, a /empieza en inglés con la campaña de NZ; nunca al grabar un reel", async () => {
  const { ctx } = await contexto("en-NZ");
  const { pagina, errores } = await abrir(ctx, "/en/drain-the-sea/kaikoura");
  assert.equal(await pagina.locator("#cta-alta a.boton-alta").getAttribute("href"), "/empieza?lang=en&utm_source=vacia&utm_campaign=vacia-nz-kaikoura");
  await escenaLista(pagina);
  await vaciar(pagina);
  await pagina.locator("#cta-flota").waitFor({ state: "visible", timeout: FLOTA_MS });
  assert.match(await pagina.locator("#cta-flota").innerText(), /When to fish here\?[\s\S]*14-day free trial, no card/);
  // Grabando un reel (?grabar=1) no sale nunca.
  const { pagina: grabando } = await abrir(ctx, "/en/drain-the-sea/kaikoura?grabar=1");
  await escenaLista(grabando);
  await vaciar(grabando);
  await grabando.waitForTimeout(1600);
  assert.equal(await grabando.locator("#cta-flota").isVisible(), false);
  assert.deepEqual(errores, []);
  await ctx.close();
});
