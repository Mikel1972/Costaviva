// test/navegador/navegador-app.test.mjs — navegador de dentro de Instagram
// (2026-12-19, assets/js/navegador-app.js) en un Chromium de verdad: aviso
// «ábrelo en Safari», email primero en el alta y la llamada blanca con
// destello. Con el user agent de Safari, todo como siempre.
// Capturas del móvil con el UA de Instagram: CAPTURAS_APP=<carpeta>.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir } from "./web.mjs";
import { revisarAccesibilidad, avisarContraste } from "./accesibilidad.mjs";

const IPHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };
const UA_INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; es_ES; es; scale=3.00; 1179x2556; 646127346)";
const UA_INSTAGRAM_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 357.0.0.48.83 Android (34/14; 480dpi; 1080x2340; samsung; SM-S911B; dm1q; qcom; es_ES; 660394170)";
const UA_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CAPTURAS = process.env.CAPTURAS_APP;
let navegador;

before(async () => {
  navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await navegador?.close(); });

async function contexto(userAgent, extra = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", timezoneId: "Europe/Madrid", ...IPHONE, userAgent, ...extra });
  await prepararContexto(ctx, { conSesion: false, vistaInicio: null });
  await ctx.addInitScript(() => {
    window.turnstile = { render: () => 1, getResponse: () => "token-de-prueba", execute: () => {}, reset: () => {} };
  });
  return ctx;
}

const estilo = (loc, prop) => loc.evaluate((el, p) => getComputedStyle(el)[p], prop);

// Mikel (19/12): el aviso «ábrelo en Safari» y «Prueba Premium» competían.
// Ahora una sola llamada que, dentro de Instagram, abre Safari en el alta.
test("Instagram (iPhone): /empieza con UNA llamada que abre Safari, sin aviso aparte", async () => {
  const ctx = await contexto(UA_INSTAGRAM);
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=instagram&utm_campaign=bio");
  await pagina.locator(".arriba a.cta").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#avisoApp, [data-abrir-navegador]").count(), 0, "sin banner «Abrir en Safari»");
  assert.equal(await pagina.getByText("Abrir en Safari").count(), 0);
  // Una sola llamada principal a la vista en la primera pantalla.
  const visibles = await pagina.locator("a.cta-destacada, button.cta-destacada").evaluateAll((els) =>
    els.filter((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < innerHeight && r.bottom > 0; }).length);
  assert.equal(visibles, 1, "una sola llamada en la pantalla");
  const cta = pagina.locator(".arriba a.cta");
  assert.equal((await cta.innerText()).replace(/\s+/g, " ").trim(), "Mira tu spot con un toque Te regalamos 14 días de Premium · sin tarjeta");
  assert.equal(await pagina.locator(".arriba [data-nota-navegador]").innerText(), "📲 Se abrirá en Safari para entrar en 1 toque");
  assert.equal(await estilo(cta, "backgroundColor"), "rgb(255, 255, 255)");
  assert.equal(await estilo(cta, "color"), "rgb(15, 42, 143)");
  assert.notEqual(await estilo(cta, "animationName"), "none", "halo que respira");
  assert.notEqual(await estilo(pagina.locator(".arriba .cta-linea"), "animationName"), "none", "la línea grande se aviva y se apaga");
  const { rojo, avisos } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, []);
  avisarContraste("/empieza (Instagram)", avisos);
  if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, "empieza-instagram-390x844.png") });
  // Pulsar abre x-safari-https://…/login?alta=1&utm_… (la URL, en
  // test/navegador-app.test.js): Chromium no conoce el esquema y se queda.
  await cta.click();
  assert.match(pagina.url(), /\/empieza/, "no se va al alta dentro de Instagram");
  // A los 1,5 s, cómo hacerlo a mano, junto a esa llamada.
  await pagina.locator(".arriba [data-pista-navegador]").waitFor({ state: "visible", timeout: 4000 });
  assert.match(await pagina.locator(".arriba [data-pista-navegador]").innerText(), /pulsa ··· arriba/);
  assert.equal(await pagina.locator("[data-pista-navegador]:visible").count(), 1, "solo la pista de la llamada pulsada");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Instagram (iPhone): en el alta, el email primero y Google después con su nota", async () => {
  const ctx = await contexto(UA_INSTAGRAM);
  const { pagina, errores } = await abrir(ctx, "/login?alta=1");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#cajaRegistroDatos #avisoApp").isVisible(), true);
  // Una línea discreta, no otro botón blanco que compita con «Empezar gratis».
  assert.equal(await pagina.locator("#btnAbrirNavegador").innerText(), "📲 Para entrar en 1 toque, ábrelo en Safari");
  assert.equal(await estilo(pagina.locator("#btnAbrirNavegador"), "backgroundColor"), "rgba(0, 0, 0, 0)");
  assert.equal(await pagina.locator("[data-abrir-navegador]").count(), 1);
  const aviso = await pagina.locator("#avisoApp").boundingBox();
  const email = await pagina.locator("#emailRegistro").boundingBox();
  const enviar = await pagina.locator("#btnContinuarRegistro").boundingBox();
  const google = await pagina.locator("#btnGoogleAlta").boundingBox();
  assert.ok(aviso.y < email.y, "el aviso arriba de la caja");
  assert.ok(email.y < google.y && enviar.y < google.y, "el email antes que Google");
  assert.equal(await pagina.locator(".email-primero").innerText(), "Solo tu email: te llega un enlace y entras");
  assert.equal(await pagina.locator(".nota-google-app").count(), 0, "sin la nota de Google: el aviso de arriba ya lo dice");
  assert.equal(await pagina.locator("#btnNuevoEmpezar").evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");
  const { rojo, avisos } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, []);
  avisarContraste("/login?alta=1 (Instagram)", avisos);
  if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, "login-alta-instagram-390x844.png"), fullPage: true });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Instagram (Android): aviso con Chrome", async () => {
  const ctx = await contexto(UA_INSTAGRAM_ANDROID, { viewport: { width: 412, height: 915 } });
  const { pagina, errores } = await abrir(ctx, "/login?alta=1");
  await pagina.locator("#avisoApp").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#btnAbrirNavegador").innerText(), "📲 Para entrar en 1 toque, ábrelo en Chrome");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Safari: sin aviso, Google primero como siempre; sin animación con movimiento reducido", async () => {
  const ctx = await contexto(UA_SAFARI, { reducedMotion: "reduce" });
  const { pagina, errores } = await abrir(ctx, "/login?alta=1");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#avisoApp").isVisible(), false);
  assert.equal(await pagina.locator(".email-primero").isVisible(), false);
  const email = await pagina.locator("#emailRegistro").boundingBox();
  const google = await pagina.locator("#btnGoogleAlta").boundingBox();
  assert.ok(google.y < email.y, "Google antes que el email");
  assert.equal(await pagina.locator(".separador-o").first().innerText(), "o con tu email");
  assert.equal(await estilo(pagina.locator("#btnNuevoEmpezar"), "animationName"), "none");
  const { pagina: p2 } = await abrir(ctx, "/empieza");
  assert.equal(await p2.locator("[data-nota-navegador]").first().isVisible(), false);
  assert.equal(await estilo(p2.locator("a.cta").first(), "animationName"), "none");
  assert.equal(await estilo(p2.locator("a.cta .cta-linea").first(), "animationName"), "none");
  assert.deepEqual(errores, []);
  await ctx.close();
});
