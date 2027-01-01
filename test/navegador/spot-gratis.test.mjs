// test/navegador/spot-gratis.test.mjs — plan gratis con un spot (2026-12-24)
// en un Chromium de verdad, en móvil. mi_estado_suscripcion() y
// elegir_mi_spot_gratis() se contestan con datos INVENTADOS (nada sale hacia
// producción):
//   1. Vuelta del enlace del email (/?spot=mundaka&spot_gratis=elegido): la
//      ficha de Mundaka con su índice de pesca y el aviso «✓ Mundaka es tu
//      spot gratis»; en Bakio, candado y «Podrás cambiarlo el …».
//   2. Sin spot todavía: en la ficha, «Hacer de este mi spot gratis» lo elige
//      (RPC) y la ficha pasa a enseñar el índice de pesca.
//   3. /tabla en el plan gratis: entra (ya no manda a /suscripcion), índice
//      de pesca solo en su spot y 🔒 en los demás.
// Con CAPTURAS_SPOT_GRATIS=<carpeta> guarda spot-gratis-*.png (390×844, ×2).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN, USUARIO } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const ZONA = "Europe/Madrid";
const SPOTS = [
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103, zona: ZONA },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989, zona: ZONA },
  { slug: "lekeitio", nombre: "Lekeitio", lat: 43.3647, lon: -2.5089, zona: ZONA },
];
const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
const estadoGratis = (spot, extra = {}) => ({
  estado: "sin_suscripcion", plan: "gratis", con_acceso: false, premium: false, ambito: null, region_contenido: null,
  en_prueba: false, prueba_termina_en: hace(20), periodo_actual_fin: null, periodo: null, fundador: false, metodo_pago: null,
  spot_gratis: spot ? { slug: spot, ubicacion_id: null } : null, spot_gratis_ofrecido: true,
  spot_gratis_cambio_desde: spot ? new Date(Date.now() + 25 * 864e5).toISOString() : null, ...extra,
});

function meteo(url) {
  const u = new URL(url);
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const t0 = Math.floor(Date.now() / 3600e3) * 3600e3 - 5 * 864e5;
  const time = Array.from({ length: 24 * 13 }, (_, h) => new Date(t0 + h * 3600e3).toLocaleString("sv-SE", { timeZone: ZONA }).replace(" ", "T").slice(0, 13) + ":00");
  const base = { wave_height: 0.9, wave_direction: 315, wave_period: 9, swell_wave_height: 0.7, swell_wave_period: 11, swell_wave_direction: 310, sea_surface_temperature: 14.6, sea_level_height_msl: 0.5, ocean_current_velocity: 0.6, ocean_current_direction: 90, windspeed_10m: 10, winddirection_10m: 200, wind_gusts_10m: 18, pressure_msl: 1018, precipitation: 0, cloudcover: 40, temperature_2m: 13 };
  const hourly = { time };
  for (const v of vars) hourly[v] = time.map((_, i) => (v in base ? +(base[v] + Math.sin(i / 7) * (base[v] > 100 ? 5 : base[v] * 0.2)).toFixed(2) : null));
  return { hourly, fuentes_datos: ["metno", "ecmwf", "copernicus"] };
}

async function preparar(ctx, { estado }) {
  await prepararContexto(ctx);
  // Bienvenida ya hecha y un favorito: que no salga la de las cuentas nuevas.
  await ctx.addInitScript((uid) => { try { localStorage.setItem(`cv-bienvenida:${uid}`, "hecha"); } catch (e) {} }, USUARIO.id);
  const vista = { elegir: [], estado };
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "*" };
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cab, body: JSON.stringify(body) });
  await ctx.route(`${SUPABASE}/rest/v1/rpc/mi_estado_suscripcion`, (r) => (r.request().method() === "OPTIONS" ? json(r, {}) : json(r, vista.estado)));
  await ctx.route(`${SUPABASE}/rest/v1/rpc/elegir_mi_spot_gratis`, (r) => {
    if (r.request().method() === "OPTIONS") return json(r, {});
    const b = JSON.parse(r.request().postData());
    vista.elegir.push(b);
    vista.estado = estadoGratis(b.p_slug);
    return json(r, { ok: true, cambio_desde: vista.estado.spot_gratis_cambio_desde });
  });
  await ctx.route(`${SUPABASE}/rest/v1/spots_favoritos**`, (r) => json(r, [{ id: "f1", user_id: USUARIO.id, spot_slug: "mundaka", spot_usuario_id: null, creado_en: hace(30) }]));
  await ctx.route(`${SUPABASE}/auth/v1/user**`, (r) => json(r, { ...USUARIO, created_at: hace(30) }));
  await ctx.route(`${ORIGEN}/prevision`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ spots: SPOTS, camaras: {}, fuentesDatos: ["metno"] }) }));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }));
  return vista;
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

const capturar = async (pagina, n) => {
  if (!process.env.CAPTURAS_SPOT_GRATIS) return;
  await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 }).catch(() => {});
  await pagina.screenshot({ path: join(process.env.CAPTURAS_SPOT_GRATIS, `spot-gratis-${n}.png`) });
};
const visible = (pagina, sel) => pagina.evaluate((s) => { const el = document.querySelector(s); return !!el && getComputedStyle(el).display !== "none" && !el.closest("[hidden]"); }, sel);

test("móvil: vuelta del enlace del email, su spot con índice de pesca y candado en los demás", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await preparar(ctx, { estado: estadoGratis("mundaka") });
  const { pagina, errores } = await abrir(ctx, "/?spot=mundaka&spot_gratis=elegido");
  await pagina.waitForSelector("#panel.visible", { timeout: 30000 });
  await pagina.waitForSelector("#avisoSpotGratis:not([hidden])", { timeout: 10000 });
  assert.match(await pagina.textContent("#avisoSpotGratisTexto"), /✓ Mundaka es tu spot gratis/);
  const clases = await pagina.getAttribute("#panel", "class");
  assert.match(clases, /\bsin-premium\b/, "webcams y lo demás, Premium");
  assert.doesNotMatch(clases, /\bsin-pesca\b/, "en su spot, índice de pesca");
  assert.equal(await visible(pagina, "#ventanaActividadBox"), true);
  assert.match(await pagina.textContent("#panelPremiumAvisoTexto"), /Tu spot gratis: índice de pesca/);
  await pagina.waitForTimeout(800);
  await capturar(pagina, "1-email-elegido");

  // Otro spot: candado y cuándo podrá cambiarlo.
  await pagina.evaluate(() => window.cvAbrirSpotMapa("bakio"));
  await pagina.waitForFunction(() => document.getElementById("panelNombre").textContent === "Bakio", null, { timeout: 15000 });
  assert.match(await pagina.getAttribute("#panel", "class"), /\bsin-pesca\b/);
  assert.equal(await visible(pagina, "#ventanaActividadBox"), false);
  assert.match(await pagina.textContent("#panelSpotGratisTexto"), /gratis en tu spot \(Mundaka\)\. Podrás cambiarlo el/);
  assert.equal(await pagina.isHidden("#panelSpotGratisBtn"), true);
  await pagina.locator("#panelPremiumAviso").scrollIntoViewIfNeeded();
  await capturar(pagina, "1b-otro-spot");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: sin spot todavía, «Hacer de este mi spot gratis» lo elige en la ficha", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  const vista = await preparar(ctx, { estado: estadoGratis(null) });
  const { pagina, errores } = await abrir(ctx, "/?spot=bakio&spot_gratis=elegir");
  await pagina.waitForSelector("#panel.visible", { timeout: 30000 });
  assert.match(await pagina.textContent("#avisoSpotGratisTexto"), /Elige tu spot gratis/);
  await pagina.waitForSelector("#panelSpotGratisBtn:not([hidden])");
  assert.equal(await pagina.textContent("#panelSpotGratisBtn"), "Hacer de este mi spot gratis");
  assert.match(await pagina.getAttribute("#panel", "class"), /\bsin-pesca\b/);
  await pagina.locator("#panelSpotGratisBtn").scrollIntoViewIfNeeded();
  await capturar(pagina, "2-elegir-en-ficha");
  await pagina.click("#panelSpotGratisBtn");
  await pagina.waitForFunction(() => !document.getElementById("panel").classList.contains("sin-pesca"), null, { timeout: 10000 });
  assert.deepEqual(vista.elegir, [{ p_slug: "bakio" }]);
  assert.match(await pagina.textContent("#avisoSpotGratisTexto"), /✓ Bakio es tu spot gratis/);
  assert.equal(await visible(pagina, "#panelSpotGratis"), false, "ya es suyo: sin oferta");
  assert.equal(await visible(pagina, "#ventanaActividadBox"), true);
  await pagina.waitForTimeout(600);
  await capturar(pagina, "2b-elegido-en-ficha");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: /tabla en el plan gratis entra; índice de pesca solo en su spot y 🔒 en los demás", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, permissions: ["geolocation"], geolocation: { latitude: 43.41, longitude: -2.75 } });
  await preparar(ctx, { estado: estadoGratis("mundaka") });
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector('.lugar[data-id="mundaka"] .nota', { timeout: 30000 });
  await pagina.waitForFunction(() => document.querySelectorAll(".lugar .cargando").length === 0, null, { timeout: 30000 });
  assert.equal(new URL(pagina.url()).pathname, "/tabla");
  assert.match(await pagina.textContent('.lugar[data-id="bakio"]'), /🔒 Índice de pesca: en tu spot gratis o con Premium/);
  assert.equal(await pagina.locator('.lugar[data-id="bakio"] .nota').count(), 0);
  assert.doesNotMatch(await pagina.textContent('.lugar[data-id="mundaka"]'), /🔒/);
  // El índice de mar y lo demás, en todos.
  assert.match(await pagina.textContent('.lugar[data-id="bakio"]'), /🌊/);
  await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 }).catch(() => {});
  await capturar(pagina, "3-tabla");
  assert.deepEqual(errores, []);
  await ctx.close();
});

// Nuevo plan gratis (2027-01-03): sin el email de la oferta también se ofrece
// en la ficha; antes de elegir, la app llama a /spot-gratis-ofrecer.
test("móvil: nuevo plan gratis, sin email de la oferta: se ofrece y se marca antes de elegir", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  const vista = await preparar(ctx, { estado: estadoGratis(null, { spot_gratis_ofrecido: false }) });
  const ofrecer = [];
  await ctx.route(`${ORIGEN}/spot-gratis-ofrecer`, (r) => {
    ofrecer.push({ metodo: r.request().method(), auth: r.request().headers().authorization || "" });
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  const { pagina, errores } = await abrir(ctx, "/?spot=bakio");
  await pagina.waitForSelector("#panel.visible", { timeout: 30000 });
  await pagina.waitForSelector("#panelSpotGratisBtn:not([hidden])");
  await pagina.locator("#panelSpotGratisBtn").scrollIntoViewIfNeeded();
  await pagina.click("#panelSpotGratisBtn");
  await pagina.waitForFunction(() => !document.getElementById("panel").classList.contains("sin-pesca"), null, { timeout: 10000 });
  assert.equal(ofrecer.length, 1);
  assert.equal(ofrecer[0].metodo, "POST");
  assert.match(ofrecer[0].auth, /^Bearer \S+/);
  assert.deepEqual(vista.elegir, [{ p_slug: "bakio" }]);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: diario y grupos en el plan gratis: se entra (sin ir a /suscripcion)", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await preparar(ctx, { estado: estadoGratis("mundaka") });
  for (const ruta of ["/diario", "/grupos"]) {
    const { pagina, errores } = await abrir(ctx, ruta);
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 15000 }).catch(() => {});
    await pagina.waitForTimeout(800);
    assert.equal(new URL(pagina.url()).pathname, ruta);
    assert.deepEqual(errores, []);
    await pagina.close();
  }
  await ctx.close();
});
