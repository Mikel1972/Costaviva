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

test("móvil: desde /ig el alta sale primero, con «Empezar gratis» arriba, y la vista cuenta", async () => {
  const { ctx, pasos } = await contextoEmbudo(IPHONE);
  const destino = new URL(irDesdeIg({ request: new Request("https://costaviva.org/ig") }).headers.get("location"));
  assert.equal(destino.pathname, "/empieza");
  const { pagina, errores } = await abrir(ctx, destino.pathname + destino.search);
  await pagina.locator("a.cta").first().click();
  await pagina.waitForURL(/\/login\?alta=1/);
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#cajaLogin").isVisible(), false);
  assert.equal(await pagina.locator("#entradaNuevo").isVisible(), true);
  // El botón grande, arriba y a la vista; «Ya tengo cuenta · Entrar» debajo, más pequeño.
  const empezar = await pagina.locator("#btnNuevoEmpezar").boundingBox();
  const entrar = await pagina.locator("#btnNuevoEntrar").boundingBox();
  const caja = await pagina.locator("#cajaRegistroDatos").boundingBox();
  assert.equal(await pagina.locator("#btnNuevoEmpezar").textContent(), "Empezar gratis 14 días");
  assert.equal(await pagina.locator("#btnNuevoEntrar").textContent(), "Ya tengo cuenta · Entrar");
  assert.ok(empezar.y < caja.y && entrar.y < caja.y, "los dos, encima del formulario");
  assert.ok(empezar.height > entrar.height && empezar.width > entrar.width, "«Empezar» más grande");
  // El email y el botón del alta, sin desplazar.
  const enviar = await pagina.locator("#btnContinuarRegistro").boundingBox();
  assert.ok(enviar.y + enviar.height <= 844, `el botón del alta se ve sin desplazar (${Math.round(enviar.y + enviar.height)} px)`);
  assert.ok(await pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "sin desplazamiento horizontal");
  // Pasos: clic en /empieza y formulario visto, con el origen de la bio.
  const cta = await esperarPaso(pasos, "cta");
  assert.match(cta.ruta, /^\/empieza\?/);
  const vista = await esperarPaso(pasos, "alta_vista");
  assert.deepEqual(vista.origen, { fuente: "instagram", campana: "bio" });
  if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, "entrada-nuevos-es-390x844.png") });
  // «Ya tengo cuenta · Entrar» enseña el login; «Empezar» vuelve al alta.
  await pagina.click("#btnNuevoEntrar");
  await pagina.locator("#cajaLogin").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#cajaRegistroDatos").isVisible(), false);
  assert.equal(await pagina.locator("#btnNuevoEntrar").getAttribute("aria-pressed"), "true");
  await pagina.click("#btnNuevoEmpezar");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  await pagina.waitForTimeout(300);
  assert.equal(nombres(pasos).filter((n) => n === "alta_vista").length, 1, "una vez por página");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: con utm y ?lang=en, la entrada de los nuevos en inglés", async () => {
  const { ctx, pasos } = await contextoEmbudo(IPHONE);
  const { pagina, errores } = await abrir(ctx, "/login?lang=en&utm_source=instagram&utm_medium=social&utm_campaign=reel-nz");
  await pagina.locator("#cajaRegistroDatos").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#btnNuevoEmpezar").textContent(), "Start free for 14 days");
  assert.equal(await pagina.locator("#btnNuevoEntrar").textContent(), "I have an account · Sign in");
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
  assert.equal(await pagina.locator("#entradaNuevo").isVisible(), false);
  assert.equal(await pagina.locator("#cajaRegistroDatos").isVisible(), false);
  await pagina.waitForTimeout(500);
  assert.deepEqual(nombres(pasos), [], "sin pasos al ver el login");
  await pagina.click("#btnIrARegistro");
  await esperarPaso(pasos, "alta_vista");
  assert.equal(await pagina.locator("#entradaNuevo").isVisible(), false, "sin la entrada de los nuevos");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("ordenador: «Entra» de /empieza lleva al login, no al alta", async () => {
  const { ctx } = await contextoEmbudo(PC);
  const { pagina, errores } = await abrir(ctx, "/empieza?utm_source=instagram");
  await pagina.click("#enlaceEntra");
  await pagina.waitForURL(/\/login\?entrar=1/);
  await pagina.locator("#cajaLogin").waitFor({ state: "visible" });
  assert.equal(await pagina.locator("#entradaNuevo").isVisible(), false);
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
      assert.equal(await pagina.locator("#entradaNuevo").isVisible(), false);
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
