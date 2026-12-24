// test/navegador/embudo-alta.test.mjs — contadores del alta y entrada de los
// nuevos en un Chromium de verdad (2026-12-14). Del 11 al 14/12 hubo 10 altas
// (9 con Google) y el embudo contaba 6 «vista», 1 «google» y 1 «enlace».
//
// Como en producción, a login.html se le añade al final el script del
// contador (assets/js/visita.js, lo pone functions/_middleware.js) y sus
// balizas a /contar-visita se recogen aquí: no sale nada hacia producción.
// Supabase (OTP, OAuth y /auth/v1/user) se contesta con datos de mentira.
//
// Capturas de la entrada (390×844, es y en): CAPTURAS_EMBUDO=<carpeta>.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, RAIZ, ORIGEN } from "./web.mjs";
import { onRequest as irDesdeIg } from "../../functions/ig.js";

const IPHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };
const PC = { viewport: { width: 1280, height: 800 } };
const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const CAPTURAS = process.env.CAPTURAS_EMBUDO;
let navegador;

before(async () => {
  navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await navegador?.close(); });

function jwt() {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: "00000000-0000-4000-8000-000000000002", role: "authenticated", exp: 4102444800, amr: [{ method: "otp" }] })}.c2lnbmF0dXJl`; // firma en base64url (supabase-js lo comprueba)
}
const usuarioNuevo = (metadatos = {}) => ({
  id: "00000000-0000-4000-8000-000000000002", aud: "authenticated", role: "authenticated", email: "nuevo@costaviva.test",
  created_at: new Date().toISOString(), user_metadata: metadatos, app_metadata: {},
});

// Contexto sin sesión con el contador de verdad. Devuelve los pasos que llegan.
async function contextoEmbudo(opciones, { usuario = null } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...opciones });
  await prepararContexto(ctx, { conSesion: false });
  await ctx.addInitScript(() => {
    // visita.js no cuenta en navegadores automatizados: aquí sí, para probarlo.
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
    window.turnstile = { render: () => 1, getResponse: () => "token-de-prueba", execute: () => {}, reset: () => {} };
  });
  const pasos = [];
  const visitas = [];
  await ctx.route(`${ORIGEN}/contar-visita`, (route) => {
    const cuerpo = JSON.parse(route.request().postData() || "{}");
    if (cuerpo.paso) pasos.push(cuerpo); else visitas.push(cuerpo);
    return route.fulfill({ status: 204, body: "" });
  });
  // Lo que hace el middleware: el script del contador al final de la página.
  const conContador = (f) => (route) => route.fulfill({
    status: 200, contentType: "text/html; charset=utf-8",
    body: readFileSync(join(RAIZ, f), "utf8").replace("</body>", '<script src="/assets/js/visita.js" defer></script></body>'),
  });
  await ctx.route(/^https:\/\/costaviva\.test\/login(\?|#|$)/, conContador("login.html"));
  await ctx.route(/^https:\/\/costaviva\.test\/empieza(\?|#|$)/, conContador("empieza.html"));
  // OAuth de Google: se queda en una página vacía de Supabase.
  await ctx.route(`${SUPABASE}/auth/v1/authorize**`, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<p>google</p>" }));
  if (usuario) await ctx.route(`${SUPABASE}/auth/v1/user**`, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(usuario) }));
  return { ctx, pasos, visitas };
}

const nombres = (pasos) => pasos.map((p) => p.paso);
async function esperarPaso(pasos, nombre, ms = 8000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const p = pasos.find((x) => x.paso === nombre);
    if (p) return p;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`no llegó el paso ${nombre} (llegaron: ${nombres(pasos).join(", ") || "ninguno"})`);
}

// 2026-12-22 (alta con Google primero): un título, «Continuar con Google»
// arriba como única llamada, el email debajo y «¿Ya tienes cuenta? Entrar»
// dentro de la caja; sin el botón «Empezar gratis 14 días» encima.
test("móvil: con utm el alta sale primero, con Google arriba, y la vista cuenta", async () => {
  const { ctx, pasos } = await contextoEmbudo(IPHONE);
  const { pagina, errores } = await abrir(ctx, "/login?alta=1&utm_source=instagram&utm_medium=social&utm_campaign=bio");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#cajaLogin").isVisible(), false);
  assert.equal(await pagina.locator("#entradaNuevo").count(), 0, "sin el botón duplicado encima");
  assert.equal(await pagina.locator("#cajaRegistroDatos h1:visible").count(), 1, "un solo título");
  assert.equal(await pagina.locator("#cajaRegistroDatos h1").innerText(), "Empieza gratis 14 días");
  const google = await pagina.locator("#btnGoogleAlta").boundingBox();
  const email = await pagina.locator("#emailRegistro").boundingBox();
  const enviar = await pagina.locator("#btnContinuarRegistro").boundingBox();
  assert.ok(google.y < email.y && google.y < enviar.y, "Google antes que el email");
  assert.ok(google.height >= 48, "Google grande");
  assert.ok(google.y + google.height <= 400, `Google arriba, sin desplazar (${Math.round(google.y + google.height)} px)`);
  // El email y su botón, también sin desplazar.
  assert.ok(enviar.y + enviar.height <= 844, `el botón del email se ve sin desplazar (${Math.round(enviar.y + enviar.height)} px)`);
  assert.ok(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "sin desplazamiento horizontal");
  // Móvil: fondo liso, sin vídeo.
  assert.equal(await pagina.locator("video.video-fondo").count(), 0, "sin vídeo en el móvil");
  // Formulario visto, con el origen de la bio.
  const vista = await esperarPaso(pasos, "alta_vista");
  assert.deepEqual(vista.origen, { fuente: "instagram", campana: "bio" });
  if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, "entrada-nuevos-es-390x844.png") });
  // «Entrar» enseña el login; «Crear cuenta» vuelve al alta.
  await pagina.click("#btnYaTengoCuenta");
  await pagina.locator("#cajaLogin").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#cajaRegistroDatos").isVisible(), false);
  await pagina.click("#btnIrARegistro");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  await pagina.waitForTimeout(300);
  assert.equal(nombres(pasos).filter((n) => n === "alta_vista").length, 1, "una vez por página");
  assert.deepEqual(errores, []);
  await ctx.close();
});

// Página de aterrizaje de los reels (2026-12-24): el alta en la propia
// /empieza, debajo del dato. La vista y el clic se cuentan allí; /login sigue
// (Google o el email) sin contarlos otra vez.
test("móvil: desde /ig el alta está en /empieza; Google sale directo y cuenta una vez", async () => {
  const { ctx, pasos } = await contextoEmbudo(IPHONE);
  const destino = new URL(irDesdeIg({ request: new Request("https://costaviva.org/ig") }).headers.get("location"));
  assert.equal(destino.pathname, "/empieza");
  const { pagina, errores } = await abrir(ctx, destino.pathname + destino.search);
  const google = pagina.locator("#altaGoogle");
  await google.waitFor({ state: "visible" });
  const vista = await esperarPaso(pasos, "alta_vista");
  assert.deepEqual(vista.origen, { fuente: "instagram", campana: "bio" });
  assert.match(vista.ruta, /^\/empieza\?/);
  await Promise.all([pagina.waitForURL(/supabase\.co\/auth\/v1\/authorize/), google.click()]);
  await esperarPaso(pasos, "cta");
  await esperarPaso(pasos, "alta_google");
  await pagina.waitForTimeout(300);
  assert.deepEqual(nombres(pasos).sort(), ["alta_google", "alta_vista", "cta"], "nada repetido en /login");
  assert.ok(pasos.every((p) => !p.ruta.startsWith("/login")), "/login no cuenta la vista ni el clic otra vez");
  // Pulsar Google con el aviso a la vista es la aceptación (como en /login).
  const almacen = (await ctx.storageState()).origins.find((o) => o.origin === ORIGEN)?.localStorage || [];
  assert.ok(almacen.some((x) => x.name === "costaviva.hojaGoogle"), "aceptación guardada antes de ir a Google");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: el email de /empieza se envía en /login, sin pasar por la URL", async () => {
  const { ctx, pasos } = await contextoEmbudo(IPHONE);
  const otp = [];
  await ctx.route(`${SUPABASE}/auth/v1/otp**`, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: CORS, body: "" });
    otp.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: "{}" });
  });
  const urls = [];
  const { pagina, errores } = await abrir(ctx, "/empieza?especie=lubina&zona=costa-vasca&utm_source=instagram&utm_medium=social&utm_campaign=reel-lubina-costa-vasca");
  pagina.on("framenavigated", (f) => { if (f === pagina.mainFrame()) urls.push(f.url()); });
  await pagina.fill("#altaEmailCampo", "nuevo@costaviva.test");
  await esperarPaso(pasos, "alta");
  await Promise.all([pagina.waitForURL(/\/login\?alta=1/), pagina.click(".alta-email-boton")]);
  await pagina.locator("#cajaRegistroEsperando").waitFor({ state: "visible", timeout: 10000 });
  assert.equal(otp.length, 1);
  assert.equal(otp[0].email, "nuevo@costaviva.test");
  assert.equal(otp[0].data.origen.campana, "reel-lubina-costa-vasca");
  assert.ok(otp[0].data.condiciones_alta_version, "con la aceptación del aviso");
  assert.ok(urls.every((u) => !u.includes("costaviva.test%40") && !u.includes("nuevo@")), "el email nunca en la URL");
  assert.doesNotMatch(pagina.url(), /continuar=/, "se quita de la URL");
  assert.equal(await pagina.evaluate(() => sessionStorage.getItem("costaviva.emailAlta")), null, "y se borra");
  await esperarPaso(pasos, "alta_ok");
  const enLogin = pasos.filter((p) => p.ruta.startsWith("/login")).map((p) => p.paso);
  assert.deepEqual(enLogin, ["alta_ok"], "en /login solo el envío");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: con utm y ?lang=en, la entrada de los nuevos en inglés", async () => {
  const { ctx, pasos } = await contextoEmbudo(IPHONE);
  const { pagina, errores } = await abrir(ctx, "/login?lang=en&utm_source=instagram&utm_medium=social&utm_campaign=reel-nz");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#cajaRegistroDatos h1").textContent(), "Start free for 14 days");
  assert.equal(await pagina.locator("#btnContinuarRegistro").textContent(), "Continue with my email");
  const vista = await esperarPaso(pasos, "alta_vista");
  assert.equal(vista.origen.fuente, "instagram");
  if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, "entrada-nuevos-en-390x844.png") });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("ordenador: quien vuelve sin utm ve el login de siempre; «Crear cuenta» cuenta la vista", async () => {
  const { ctx, pasos } = await contextoEmbudo(PC);
  const { pagina, errores } = await abrir(ctx, "/login");
  await pagina.locator("#cajaLogin").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#cajaRegistroDatos").isVisible(), false);
  await pagina.waitForTimeout(500);
  assert.deepEqual(nombres(pasos), [], "sin pasos al ver el login");
  await pagina.click("#btnIrARegistro");
  await esperarPaso(pasos, "alta_vista");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("ordenador: «Entra» de /empieza lleva al login, no al alta", async () => {
  const { ctx } = await contextoEmbudo(PC);
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=instagram");
  await pagina.click("#enlaceEntra");
  await pagina.waitForURL(/\/login\?entrar=1/);
  await pagina.locator("#cajaLogin").waitFor({ state: "visible" });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: «Continuar con Google» del alta cuenta al pulsarlo", async () => {
  const { ctx, pasos } = await contextoEmbudo(IPHONE);
  const { pagina } = await abrir(ctx, "/login?alta=1");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  await pagina.click("#btnGoogleAlta");
  await esperarPaso(pasos, "alta_google");
  await pagina.waitForURL(/supabase\.co\/auth\/v1\/authorize/);
  await ctx.close();
});

test("móvil: Google desde «Entrar» con cuenta nueva cuenta Google y la vuelta; con cuenta antigua, nada", async () => {
  for (const [usuario, esperados] of [
    [usuarioNuevo(), ["alta_google", "alta_enlace"]],
    [{ ...usuarioNuevo({ condiciones_alta_version: "2026-12-10" }), created_at: "2026-10-01T10:00:00Z" }, []],
  ]) {
    const { ctx, pasos } = await contextoEmbudo(IPHONE, { usuario });
    const { pagina } = await abrir(ctx, "/login");
    await pagina.locator("#cajaLogin").waitFor({ state: "visible" });
    await pagina.click("#btnGoogleLogin");
    await pagina.waitForURL(/supabase\.co\/auth\/v1\/authorize/);
    await pagina.waitForTimeout(300);
    assert.deepEqual(nombres(pasos), [], "al pulsar aún no se sabe si la cuenta es nueva");
    // Vuelta de Google (implicit flow: el token en el hash).
    await pagina.goto(`${ORIGEN}/login?google=1#access_token=${jwt()}&refresh_token=prueba&expires_in=3600&token_type=bearer`);
    if (esperados.length) {
      for (const n of esperados) await esperarPaso(pasos, n);
      await pagina.locator("#cajaAceptarGoogle").waitFor({ state: "visible" });
    } else {
      await pagina.waitForURL((u) => u.pathname === "/" || u.pathname === "/index.html", { timeout: 8000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 300));
    }
    assert.deepEqual(nombres(pasos).filter((n) => n.startsWith("alta")).sort(), esperados.slice().sort());
    assert.equal(nombres(pasos).includes("alta_ok"), false, "alta_ok es solo el email del alta enviado");
    await ctx.close();
  }
});

test("móvil: volver del enlace del email con la cuenta recién creada cuenta alta_enlace", async () => {
  const usuario = usuarioNuevo({ condiciones_alta_version: "2026-12-10", origen: { fuente: "instagram", medio: "social", campana: "bio", pagina: "empieza" } });
  const { ctx, pasos } = await contextoEmbudo(IPHONE, { usuario });
  const pagina = await ctx.newPage();
  // Abierto en otro navegador (sin primer contacto guardado): el origen sale del metadato.
  await pagina.goto(`${ORIGEN}/login#access_token=${jwt()}&refresh_token=prueba&expires_in=3600&token_type=bearer&type=signup`);
  const enlace = await esperarPaso(pasos, "alta_enlace");
  assert.equal(enlace.origen.fuente, "instagram");
  assert.equal(enlace.origen.campana, "bio");
  // Volver a abrir el enlace (o recargar) no cuenta otra alta (2026-12-18:
  // 7 «enlace» para 5 cuentas el 16/12).
  await pagina.goto(`${ORIGEN}/login#access_token=${jwt()}&refresh_token=prueba&expires_in=3600&token_type=bearer&type=signup`);
  await pagina.waitForTimeout(1500);
  assert.equal(nombres(pasos).filter((n) => n === "alta_enlace").length, 1, "una sola alta por cuenta");
  await ctx.close();
});
