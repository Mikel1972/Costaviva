// test/navegador/navegador-app.test.mjs — navegador de dentro de Instagram
// (2026-12-19, assets/js/navegador-app.js) en un Chromium de verdad: Google
// primero en el alta con «¿Problemas con Google? Ábrelo en Safari» debajo
// (2026-12-22) y la llamada blanca con destello en /empieza. Con el user agent de Safari, todo como siempre.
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
// Ahora una sola llamada que, dentro de Instagram, lleva al alta en la app.
test("Instagram (iPhone): /empieza con UNA llamada que lleva al alta, sin aviso aparte", async () => {
  const ctx = await contexto(UA_INSTAGRAM);
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=instagram&utm_campaign=bio");
  await pagina.locator(".arriba a.cta").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#avisoApp, [data-abrir-navegador]").count(), 0, "sin banner «Abrir en Safari»");
  assert.equal(await pagina.getByText("Abrir en Safari").count(), 0);
  assert.equal(await pagina.locator("[data-nota-navegador], [data-pista-navegador]").count(), 0, "sin notas de Safari en /empieza");
  // Una sola llamada principal a la vista en la primera pantalla.
  const visibles = await pagina.locator("a.cta-destacada, button.cta-destacada").evaluateAll((els) =>
    els.filter((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top < innerHeight && r.bottom > 0; }).length);
  assert.equal(visibles, 1, "una sola llamada en la pantalla");
  const cta = pagina.locator(".arriba a.cta");
  assert.equal((await cta.innerText()).replace(/\s+/g, " ").trim(), "Mira tu spot con un toque Te regalamos 14 días de Premium · sin tarjeta");
  assert.equal(await estilo(cta, "backgroundColor"), "rgb(255, 255, 255)");
  assert.equal(await estilo(cta, "color"), "rgb(15, 42, 143)");
  assert.notEqual(await estilo(cta, "animationName"), "none", "halo que respira");
  assert.notEqual(await estilo(pagina.locator(".arriba .cta-linea"), "animationName"), "none", "la línea grande se aviva y se apaga");
  const { rojo, avisos } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, []);
  avisarContraste("/empieza (Instagram)", avisos);
  if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, "empieza-instagram-390x844.png") });
  // 2026-12-19 (Mikel: «no abre»): el botón principal NUNCA se intercepta:
  // dentro de Instagram va al alta en la propia app.
  await Promise.all([pagina.waitForURL(/\/login\?alta=1/), cta.click()]);
  assert.match(pagina.url(), /\/login\?alta=1/, "el botón lleva al alta también dentro de Instagram");
  assert.deepEqual(errores, []);
  await ctx.close();
});

// 2026-12-22 (alta con Google primero): del 12 al 18/12 el 85 % de las altas
// fueron con Google; con el email primero dentro de Instagram (#989), casi
// ninguna. Google primero también aquí, con una línea pequeña debajo
// «¿Problemas con Google? Ábrelo en Safari/Chrome» (nunca se redirige solo).
test("Instagram (iPhone): en el alta, Google primero y la línea «¿Problemas con Google?» debajo", async () => {
  const ctx = await contexto(UA_INSTAGRAM);
  const { pagina, errores } = await abrir(ctx, "/login?alta=1");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  const email = await pagina.locator("#emailRegistro").boundingBox();
  const enviar = await pagina.locator("#btnContinuarRegistro").boundingBox();
  const google = await pagina.locator("#btnGoogleAlta").boundingBox();
  const ayuda = await pagina.locator("#avisoApp").boundingBox();
  assert.ok(google.y < email.y && google.y < enviar.y, "Google antes que el email");
  assert.ok(ayuda && ayuda.y > google.y && ayuda.y < email.y, "la ayuda, justo debajo de Google");
  assert.equal(await pagina.locator("#btnAbrirNavegador").innerText(), "¿Problemas con Google? Ábrelo en Safari");
  assert.equal(await pagina.locator(".email-primero").count(), 0);
  assert.equal(await pagina.locator("#entradaNuevo").count(), 0, "sin el botón duplicado encima");
  // La ayuda es pequeña: no compite con Google.
  assert.ok(parseFloat(await estilo(pagina.locator("#btnAbrirNavegador"), "fontSize")) < parseFloat(await estilo(pagina.locator("#btnGoogleAlta"), "fontSize")));
  const { rojo, avisos } = await revisarAccesibilidad(pagina);
  assert.deepEqual(rojo, []);
  avisarContraste("/login?alta=1 (Instagram)", avisos);
  if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, "login-alta-instagram-390x844.png"), fullPage: true });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Instagram (Android): Google primero y la ayuda con Chrome", async () => {
  const ctx = await contexto(UA_INSTAGRAM_ANDROID, { viewport: { width: 412, height: 915 } });
  const { pagina, errores } = await abrir(ctx, "/login?alta=1");
  await pagina.locator("#avisoApp").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#btnAbrirNavegador").innerText(), "¿Problemas con Google? Ábrelo en Chrome");
  const google = await pagina.locator("#btnGoogleAlta").boundingBox();
  const email = await pagina.locator("#emailRegistro").boundingBox();
  assert.ok(google.y < email.y, "Google antes que el email");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Safari: sin aviso, Google primero como siempre; sin animación con movimiento reducido", async () => {
  const ctx = await contexto(UA_SAFARI, { reducedMotion: "reduce" });
  const { pagina, errores } = await abrir(ctx, "/login?alta=1");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#avisoApp").isVisible(), false);
  const email = await pagina.locator("#emailRegistro").boundingBox();
  const google = await pagina.locator("#btnGoogleAlta").boundingBox();
  assert.ok(google.y < email.y, "Google antes que el email");
  assert.equal(await pagina.locator(".separador-o").first().innerText(), "o con tu email");
  const { pagina: p2 } = await abrir(ctx, "/empieza");
  assert.equal(await p2.locator("[data-nota-navegador]").first().isVisible(), false);
  assert.equal(await estilo(p2.locator("a.cta").first(), "animationName"), "none");
  assert.equal(await estilo(p2.locator("a.cta .cta-linea").first(), "animationName"), "none");
  assert.deepEqual(errores, []);
  await ctx.close();
});
