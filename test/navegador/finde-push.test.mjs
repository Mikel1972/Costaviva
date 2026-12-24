// test/navegador/finde-push.test.mjs — «El mar de tu finde» y «🔔 Avisarme en
// el móvil» (2026-12-24) en un Chromium de verdad, en móvil. Supabase,
// /push-clave y el servicio de notificaciones se contestan con datos
// INVENTADOS (nada sale hacia producción). El service worker y el
// PushManager se sustituyen en la página: Chromium sin red no llega a FCM.
//   1. Mi cuenta: el bloque «📅 El mar de tu finde» (opt-in apagado), marcar
//      el email llama a fijar_finde(true, false).
//   2. «🔔 Avisarme en el móvil»: pide el permiso SOLO al pulsar, guarda el
//      dispositivo (guardar_push_suscripcion) y enciende la notificación.
//   3. iPhone en Safari (sin instalar): el aviso de cómo añadirla a la
//      pantalla de inicio, sin botón.
//   4. El email del finde (es) tal como lo pinta un cliente de correo.
// Con CAPTURAS_FINDE=<carpeta> guarda finde-*.png (390×844, ×2).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN, USUARIO, RAIZ } from "./web.mjs";
import { resumenFinde, emailFinde, consultasFinde } from "../../functions/_lib/finde.js";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1";
const CLAVE = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
const BAJA_PRUEBA = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c"; // inventado (el de test/mar-bueno.test.js)
const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
const estado = {
  estado: "sin_suscripcion", plan: "gratis", con_acceso: false, premium: false, ambito: null, region_contenido: null,
  en_prueba: false, prueba_termina_en: hace(20), periodo_actual_fin: null, periodo: null, fundador: false, metodo_pago: null,
  spot_gratis: { slug: "sopelana", ubicacion_id: null }, spot_gratis_ofrecido: true, spot_gratis_cambio_desde: hace(-20),
};

async function preparar(ctx, { push = true } = {}) {
  await prepararContexto(ctx);
  const vista = { rpc: [] };
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "*" };
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cab, body: JSON.stringify(body) });
  await ctx.route(`${SUPABASE}/rest/v1/rpc/**`, (r) => {
    if (r.request().method() === "OPTIONS") return json(r, {});
    const nombre = new URL(r.request().url()).pathname.split("/rpc/")[1];
    const args = r.request().postData() ? JSON.parse(r.request().postData()) : {};
    vista.rpc.push({ nombre, args });
    if (nombre === "mi_estado_suscripcion") return json(r, estado);
    if (nombre === "es_admin") return json(r, false);
    if (nombre === "fijar_finde") return json(r, { email: args.p_email, push: args.p_push });
    if (nombre === "guardar_push_suscripcion" || nombre === "fijar_aviso_mar_bueno_push" || nombre === "fijar_aviso_mar_bueno") return json(r, true);
    return json(r, null);
  });
  await ctx.route(`${SUPABASE}/rest/v1/perfiles**`, (r) => json(r, { aviso_mar_bueno: false, aviso_mar_bueno_push: false, finde_email: false, finde_push: false, base_lat: 43.39 }));
  await ctx.route(`${SUPABASE}/rest/v1/spots_favoritos**`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { ...cab, "content-range": "0-0/1" }, body: "[]" }));
  await ctx.route(`${SUPABASE}/auth/v1/user**`, (r) => json(r, { ...USUARIO, created_at: hace(30) }));
  await ctx.route(`${ORIGEN}/push-clave`, (r) => json(r, push ? { activo: true, clave: CLAVE } : { activo: false }));
  return vista;
}

// Service worker y PushManager de mentira (Chromium sin red no llega a FCM):
// cuenta cuántas veces se pide el permiso.
async function pushFalso(ctx) {
  await ctx.addInitScript(() => {
    window.__permisos = 0;
    let suscrito = null;
    const pm = {
      getSubscription: async () => suscrito,
      subscribe: async (o) => {
        if (!(o.applicationServerKey instanceof Uint8Array) || o.applicationServerKey.length !== 65) throw new Error("clave");
        suscrito = { toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/prueba", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }) };
        return suscrito;
      },
    };
    const reg = { pushManager: pm };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => (suscrito ? reg : undefined) } });
    window.PushManager = function PushManager() {};
    let permiso = "default";
    window.Notification = { get permission() { return permiso; }, requestPermission: async () => { window.__permisos++; permiso = "granted"; return permiso; } };
  });
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

const capturar = async (pagina, n, opciones = {}) => {
  if (!process.env.CAPTURAS_FINDE) return;
  await pagina.screenshot({ path: join(process.env.CAPTURAS_FINDE, `finde-${n}.png`), ...opciones });
};

test("móvil: mi cuenta, «El mar de tu finde» por email (opt-in apagado)", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await pushFalso(ctx);
  const vista = await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/suscripcion#finde");
  await pagina.waitForSelector("#bloqueFinde:not([hidden])", { timeout: 30000 });
  assert.equal(await pagina.isChecked("#checkFindeEmail"), false, "apagado por defecto");
  assert.match(await pagina.textContent("#bloqueFinde h2"), /El mar de tu finde/);
  await pagina.waitForSelector("#pushFinde .boton-push:not([hidden])");
  assert.equal(await pagina.evaluate(() => window.__permisos), 0, "nunca se pide el permiso al cargar");
  await pagina.check("#checkFindeEmail");
  await pagina.waitForFunction(() => document.getElementById("mensajeFinde").textContent.includes("jueves"));
  assert.deepEqual(vista.rpc.find((x) => x.nombre === "fijar_finde").args, { p_email: true, p_push: false });
  await pagina.locator("#bloqueFinde").scrollIntoViewIfNeeded();
  await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 }).catch(() => {});
  await capturar(pagina, "1-optin");
  // Y desde el aviso de mar bueno: casilla de notificación y enlace al finde.
  assert.equal(await pagina.isVisible("#filaMarBuenoPush"), true);
  assert.equal(await pagina.isVisible("#enlaceFindeDesdeMar"), true);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: «🔔 Avisarme en el móvil» pide el permiso al pulsar y enciende la notificación", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, userAgent: ANDROID });
  await pushFalso(ctx);
  const vista = await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/suscripcion#finde");
  await pagina.waitForSelector("#pushFinde .boton-push:not([hidden])", { timeout: 30000 });
  assert.equal(await pagina.textContent("#pushFinde .boton-push"), "🔔 Avisarme en el móvil");
  assert.equal(await pagina.isHidden("#pushFinde .aviso-ios"), true, "en Android no sale el aviso de iPhone");
  await pagina.locator("#pushFinde").scrollIntoViewIfNeeded();
  await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 }).catch(() => {});
  await capturar(pagina, "2-boton-push");
  await pagina.click("#pushFinde .boton-push");
  await pagina.waitForFunction(() => document.getElementById("checkFindePush").checked, null, { timeout: 10000 });
  assert.equal(await pagina.evaluate(() => window.__permisos), 1);
  const g = vista.rpc.find((x) => x.nombre === "guardar_push_suscripcion");
  assert.equal(g.args.p_endpoint, "https://fcm.googleapis.com/fcm/send/prueba");
  assert.equal(g.args.p_plataforma, "android");
  await pagina.waitForFunction(() => document.getElementById("mensajeFinde").textContent.includes("notificación"));
  assert.deepEqual(vista.rpc.filter((x) => x.nombre === "fijar_finde").at(-1).args, { p_email: false, p_push: true });
  assert.match(await pagina.textContent("#pushFinde .estado-push"), /Este dispositivo recibe/);
  await capturar(pagina, "2b-push-activo");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("iPhone en Safari sin instalar: el aviso de añadir a la pantalla de inicio", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, userAgent: IPHONE });
  await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/suscripcion#finde");
  await pagina.waitForSelector("#pushFinde .aviso-ios:not([hidden])", { timeout: 30000 });
  assert.equal(await pagina.isHidden("#pushFinde .boton-push"), true, "sin botón: en Safari no funcionaría");
  const txt = await pagina.textContent("#pushFinde .aviso-ios");
  assert.match(txt, /solo llegan si instalas Costaviva en la pantalla de inicio/);
  assert.match(txt, /Añadir a pantalla de inicio/);
  // Marcar la casilla no pide nada: no se puede.
  await pagina.check("#checkFindePush").catch(() => {});
  await pagina.waitForTimeout(300);
  assert.equal(await pagina.isChecked("#checkFindePush"), false);
  await pagina.locator("#pushFinde").scrollIntoViewIfNeeded();
  await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 }).catch(() => {});
  await capturar(pagina, "3-aviso-ios");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("sin PUSH_ACTIVO no se ve nada de notificaciones", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await pushFalso(ctx);
  await preparar(ctx, { push: false });
  const { pagina, errores } = await abrir(ctx, "/suscripcion#finde");
  await pagina.waitForSelector("#bloqueFinde:not([hidden])", { timeout: 30000 });
  await pagina.waitForTimeout(300);
  assert.equal(await pagina.isHidden("#filaFindePush"), true);
  assert.equal(await pagina.isHidden("#pushFinde"), true);
  assert.equal(await pagina.isHidden("#filaMarBuenoPush"), true);
  assert.deepEqual(errores, []);
  await ctx.close();
});

// Serie inventada de jueves a domingo para el email de la captura.
function meteo(url) {
  const u = new URL(url, "https://costaviva.org");
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const time = Array.from({ length: 96 }, (_, h) => new Date(Date.UTC(2027, 0, 7, h)).toISOString().slice(0, 13) + ":00");
  const v = (k, i) => {
    const dia = Math.floor(i / 24), hora = i % 24, dom = dia === 3, man = dia === 2 && hora < 14;
    return {
      wave_height: dom ? 1.9 : man ? 0.5 : 1.1, wave_direction: 315, wave_period: dom ? 11 : 8, swell_wave_height: dom ? 1.5 : 0.4,
      swell_wave_peak_period: dom ? 12 : 9, sea_surface_temperature: 13.5, sea_level_height_msl: +(1.6 * Math.cos((2 * Math.PI * (i - 5)) / 12.42)).toFixed(3),
      windspeed_10m: dom ? 28 : man ? 6 : 14 + (hora % 5), winddirection_10m: 200, pressure_msl: 1020 - i * 0.05, precipitation: 0,
    }[k] ?? null;
  };
  const hourly = { time };
  for (const k of vars) hourly[k] = time.map((_, i) => v(k, i));
  return { hourly };
}

test("el email del finde (es) en un móvil", async () => {
  const especies = JSON.parse(readFileSync(join(RAIZ, "assets/datos/especies.json"), "utf8"));
  const spot = { slug: "sopelana", nombre: "Sopelana", lat: 43.3878, lon: -2.9975 };
  const q = consultasFinde(spot);
  const r = resumenFinde({ spot, spotPrev: { ...spot, zona: "Europe/Madrid" }, marino: meteo(q.marine), tiempo: meteo(q.forecast), especiesDatos: especies, conPesca: true, semana: "2027-01-09" });
  const e = emailFinde(r, { idioma: "es", token: BAJA_PRUEBA, premium: false, especiesDatos: especies });
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, javaScriptEnabled: false });
  await ctx.route("**/*", (route) => route.abort());
  const pagina = await ctx.newPage();
  await pagina.setContent(e.html, { waitUntil: "load" });
  const texto = await pagina.textContent("body");
  assert.match(texto, /El mar de tu finde/);
  assert.match(texto, /Mejor momento/);
  assert.match(texto, /Con Premium ves los 7 días y todos tus spots/);
  assert.match(texto, /Mareas:/);
  // Cabe en 390 px sin desplazamiento lateral.
  assert.ok(await pagina.evaluate(() => document.documentElement.scrollWidth <= 390), "sin scroll horizontal");
  await capturar(pagina, "4-email-es", { fullPage: true });
  await ctx.close();
});
