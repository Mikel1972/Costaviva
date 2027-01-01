// test/navegador/bienvenida.test.mjs — bienvenida de tres pasos de las
// cuentas nuevas (assets/js/bienvenida.js, 2026-12-17) en un Chromium de
// verdad. Supabase contestado aquí (nada sale hacia producción): una cuenta
// de hace 2 días, sin favoritos y sin el aviso de mar bueno, con su base en
// Bizkaia. /prevision y /meteo/* con datos INVENTADOS.
//   - Móvil, /tabla: ve los spots cercanos, elige Mundaka (se guarda en
//     spots_favoritos), activa el aviso (RPC fijar_aviso_mar_bueno) y acaba en
//     la tabla de horas de Mundaka con su ★. Eventos bienvenida_vista,
//     bienvenida_spot y bienvenida_aviso; user_metadata.bienvenida = «hecha».
//   - Ordenador, mapa: «Ahora no» la salta (bienvenida_saltar, «saltada») y al
//     volver no sale. Una cuenta con un favorito no la ve.
//   - «¿Dónde pescas?» (2026-12-22, iPhone de Mikel): «Usar mi ubicación» da
//     los spots más cercanos con sus km; un pueblo que no es spot (Gorliz) o
//     un lugar buscado en /geocodificar da los spots más cercanos a él; con la
//     ubicación denegada, la ayuda del iPhone y las zonas; sin posición a
//     tiempo, la zona aproximada de /ubicacion-aproximada.
//   - Tierra adentro (2026-12-23, Mikel): GPS en Madrid, zona aproximada en
//     Madrid, «Vitoria» escrito (sin /geocodificar) y un lugar desconocido de
//     interior (con /geocodificar) → «La costa más cercana a…» con sus km.
// Con CAPTURAS_BIENVENIDA=<carpeta> guarda bienvenida-1/2/3.png, bienvenida-3-prevision.png
// y bienvenida-donde-*.png (390×844).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN, sesionFalsa } from "./web.mjs";
import { revisarAccesibilidad, avisarContraste } from "./accesibilidad.mjs";
// Los spots de España de verdad (solo nombre y coordenadas) para tierra adentro.
import { SPOTS_ES } from "../../functions/prevision.js";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const ZONA = "Europe/Madrid";
const SPOTS = [
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103, zona: ZONA },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989, zona: ZONA },
  { slug: "getxo", nombre: "Getxo", lat: 43.3443, lon: -3.0128, zona: ZONA },
  { slug: "lekeitio", nombre: "Lekeitio", lat: 43.3647, lon: -2.5089, zona: ZONA },
  { slug: "plentzia", nombre: "Plentzia", lat: 43.4053, lon: -2.9436, zona: ZONA },
  { slug: "sopelana", nombre: "Sopelana", lat: 43.3878, lon: -2.9975, zona: ZONA },
  { slug: "ondarroa", nombre: "Ondarroa", lat: 43.3225, lon: -2.42, zona: ZONA },
  { slug: "zumaia", nombre: "Zumaia", lat: 43.2967, lon: -2.2617, zona: ZONA },
  { slug: "cullera", nombre: "Cullera", lat: 39.16, lon: -0.252, zona: ZONA },
];

// Serie horaria sencilla de hace 5 días a dentro de 8 (hora local).
function meteo(url) {
  const u = new URL(url);
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const t0 = Math.floor(Date.now() / 3600e3) * 3600e3 - 5 * 864e5;
  const time = Array.from({ length: 24 * 13 }, (_, h) => new Date(t0 + h * 3600e3).toLocaleString("sv-SE", { timeZone: ZONA }).replace(" ", "T").slice(0, 13) + ":00");
  const base = { wave_height: 1.1, wave_direction: 315, wave_period: 9, swell_wave_height: 0.8, swell_wave_period: 11, swell_wave_direction: 310, sea_surface_temperature: 14.6, sea_level_height_msl: 0.5, ocean_current_velocity: 0.6, ocean_current_direction: 90, windspeed_10m: 12, winddirection_10m: 200, wind_gusts_10m: 22, pressure_msl: 1016, precipitation: 0, cloudcover: 40, temperature_2m: 13 };
  const hourly = { time };
  for (const v of vars) hourly[v] = time.map((_, i) => (v in base ? +(base[v] + Math.sin(i / 7) * (base[v] > 100 ? 5 : base[v] * 0.2)).toFixed(2) : null));
  return { hourly, fuentes_datos: ["metno", "ecmwf", "copernicus"] };
}

// Supabase de esta prueba: lo que pide la bienvenida, con lo que se escribe
// apuntado en `vista`.
async function prepararSupabase(ctx, { favoritos = [] } = {}) {
  const vista = { eventos: [], favoritos: [], rpc: [], metadata: [] };
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "*" };
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: cab, body: JSON.stringify(body) });
  const objeto = (route) => /vnd\.pgrst\.object/.test(route.request().headers().accept || "");
  const PERFIL = { id: "x", aviso_mar_bueno: false, base_lat: 43.41, base_lon: -2.72, bienvenida_pendiente: false };
  await ctx.route(`${SUPABASE}/rest/v1/perfiles**`, (route) => {
    if (route.request().method() === "OPTIONS") return json(route, {});
    return json(route, objeto(route) ? PERFIL : [PERFIL]);
  });
  await ctx.route(`${SUPABASE}/rest/v1/spots_favoritos**`, (route) => {
    const r = route.request();
    if (r.method() === "OPTIONS") return json(route, {});
    if (r.method() === "POST") {
      const fila = { id: "f1", creado_en: new Date().toISOString(), spot_usuario_id: null, ...JSON.parse(r.postData()) };
      vista.favoritos.push(fila);
      return json(route, objeto(route) ? fila : [fila], 201);
    }
    return json(route, [...favoritos, ...vista.favoritos]);
  });
  await ctx.route(`${SUPABASE}/rest/v1/eventos_uso**`, (route) => {
    const r = route.request();
    if (r.method() === "POST") { const b = JSON.parse(r.postData()); (Array.isArray(b) ? b : [b]).forEach((e) => vista.eventos.push(e)); return route.fulfill({ status: 201, headers: cab, body: "" }); }
    return json(route, {});
  });
  await ctx.route(`${SUPABASE}/rest/v1/rpc/fijar_aviso_mar_bueno`, (route) => {
    if (route.request().method() === "OPTIONS") return json(route, {});
    vista.rpc.push(JSON.parse(route.request().postData()));
    return json(route, true);
  });
  await ctx.route(`${SUPABASE}/auth/v1/user**`, (route) => {
    const r = route.request();
    if (r.method() === "OPTIONS") return json(route, {});
    const usuario = sesionFalsa().user;
    if (r.method() === "PUT") {
      const b = JSON.parse(r.postData());
      vista.metadata.push(b.data);
      return json(route, { ...usuario, created_at: hace(2), user_metadata: b.data });
    }
    return json(route, { ...usuario, created_at: hace(2) });
  });
  return vista;
}
const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString();

async function preparar(ctx, opciones = {}) {
  await prepararContexto(ctx, { vistaInicio: opciones.vistaInicio ?? "mapa" });
  // La sesión de prueba, de una cuenta de hace 2 días.
  await ctx.addInitScript((s) => {
    try {
      const k = "sb-imncbmizxkorotpeisic-auth-token";
      const v = JSON.parse(localStorage.getItem(k));
      if (v && !v.user.created_at) { v.user.created_at = s; localStorage.setItem(k, JSON.stringify(v)); }
    } catch (e) {}
  }, hace(2));
  await ctx.route(`${ORIGEN}/prevision`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ spots: opciones.spots || SPOTS, camaras: {}, fuentesDatos: ["metno"] }) }));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }));
  return prepararSupabase(ctx, opciones);
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

const capturar = async (pagina, n) => {
  if (process.env.CAPTURAS_BIENVENIDA) await pagina.screenshot({ path: join(process.env.CAPTURAS_BIENVENIDA, `bienvenida-${n}.png`) });
};

test("móvil, /tabla: spot cercano → favorito, aviso de mar bueno en un toque y su tabla de horas", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  const vista = await preparar(ctx, { vistaInicio: null });
  const { pagina, errores } = await abrir(ctx, "/tabla");

  // Paso 1: los más cercanos a su base (Bizkaia), Mundaka el primero.
  await pagina.waitForSelector(".bv .bv-spot", { timeout: 30000 });
  assert.match(await pagina.textContent(".bv h2"), /¿Dónde pescas\?/);
  assert.equal(await pagina.getAttribute(".bv .bv-pasos", "aria-label"), "Paso 1 de 3");
  const nombres = await pagina.locator(".bv .bv-spot-nombre").allTextContents();
  assert.equal(nombres[0], "Mundaka");
  assert.ok(nombres.includes("Bakio"));
  // La caja ocupa la pantalla entera en el móvil y no desborda a lo ancho.
  const caja = await pagina.locator(".bv-caja").boundingBox();
  assert.ok(caja.width <= 390 && caja.height >= 800, JSON.stringify(caja));
  assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  const a11y = await revisarAccesibilidad(pagina);
  assert.deepEqual(a11y.rojo, [], "accesibilidad de la bienvenida");
  avisarContraste("bienvenida (móvil)", a11y.avisos);
  // El buscador de la tabla, solo con spots.
  await pagina.fill("#bvBuscar", "bak");
  await pagina.waitForFunction(() => document.querySelectorAll(".bv .bv-spot").length === 1);
  assert.equal(await pagina.textContent(".bv .bv-spot-nombre"), "Bakio");
  await pagina.fill("#bvBuscar", "");
  await pagina.waitForFunction(() => document.querySelectorAll(".bv .bv-spot").length >= 3);
  await capturar(pagina, 1);
  await pagina.click('.bv .bv-spot[data-slug="mundaka"]');

  // Paso 2: guardado como favorito; un toque activa el aviso.
  await pagina.waitForSelector("#bvAvisoSi");
  assert.equal(vista.favoritos.length, 1);
  assert.equal(vista.favoritos[0].spot_slug, "mundaka");
  assert.match(await pagina.textContent(".bv h2"), /¿Te avisamos cuando haya un buen día para pescar\?/);
  assert.match(await pagina.textContent(".bv .bv-guardado"), /Mundaka ya está en tus favoritos/);
  assert.match(await pagina.textContent(".bv .bv-texto"), /próximas 24 horas dé mar tranquilo en Mundaka\. Como mucho uno por semana/);
  await capturar(pagina, 2);
  await pagina.click("#bvAvisoSi");

  // Paso 3: el resumen y su previsión.
  await pagina.waitForSelector("#bvVer");
  assert.deepEqual(vista.rpc, [{ p_activo: true }]);
  assert.match(await pagina.textContent(".bv .bv-resumen"), /Aviso de mar bueno activado/);
  await capturar(pagina, 3);
  await pagina.click("#bvVer");
  await pagina.waitForSelector("#hojaDetalle.visible", { timeout: 30000 });
  assert.equal(await pagina.locator(".bv").count(), 0);
  assert.equal(await pagina.textContent("#detalleNombre"), "Mundaka");
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  assert.equal(await pagina.getAttribute("#btnFavorito", "aria-pressed"), "true", "la ★ ya está puesta");
  await capturar(pagina, "3-prevision");

  // Hecha: en la cuenta y en este navegador; los eventos de cada paso.
  await pagina.waitForFunction(() => localStorage.getItem("cv-bienvenida:00000000-0000-4000-8000-000000000001") === "hecha");
  await pagina.waitForTimeout(300);
  assert.equal(vista.metadata.at(-1)?.bienvenida, "hecha");
  const tipos = vista.eventos.map((e) => e.tipo);
  for (const t of ["bienvenida_vista", "bienvenida_spot", "bienvenida_aviso", "marcar_favorito", "aviso_mar_bueno_si"]) assert.ok(tipos.includes(t), `${t}: ${tipos}`);
  assert.ok(!tipos.includes("bienvenida_saltar"));
  assert.deepEqual(vista.eventos.find((e) => e.tipo === "bienvenida_spot").detalle.slug, "mundaka");
  assert.equal(vista.eventos.find((e) => e.tipo === "bienvenida_vista").detalle.pagina, "tabla");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("ordenador, mapa: «Ahora no» la salta y no vuelve; con un favorito no sale", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", viewport: { width: 1280, height: 800 } });
  const vista = await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/");
  await pagina.waitForSelector(".bv .bv-spot", { timeout: 30000 });
  // Tarjeta centrada en el ordenador.
  const caja = await pagina.locator(".bv-caja").boundingBox();
  assert.ok(caja.width <= 440 && caja.x > 300, JSON.stringify(caja));
  await pagina.click("#bvAhoraNo");
  await pagina.waitForFunction(() => !document.querySelector(".bv"));
  await pagina.waitForFunction(() => localStorage.getItem("cv-bienvenida:00000000-0000-4000-8000-000000000001") === "saltada");
  await pagina.waitForTimeout(300);
  const saltar = vista.eventos.find((e) => e.tipo === "bienvenida_saltar");
  assert.deepEqual(saltar?.detalle, { paso: 1 });
  assert.equal(vista.eventos.find((e) => e.tipo === "bienvenida_vista").detalle.pagina, "mapa");
  assert.equal(vista.metadata.at(-1)?.bienvenida, "saltada");
  assert.equal(vista.favoritos.length, 0);
  // Al volver, ya no sale.
  await pagina.reload({ waitUntil: "load" });
  await pagina.waitForFunction(() => window.cvBienvenida && window.cvBienvenida.estado !== "decidiendo", null, { timeout: 30000 });
  assert.equal(await pagina.evaluate(() => window.cvBienvenida.estado), "no");
  assert.equal(await pagina.locator(".bv").count(), 0);
  assert.deepEqual(errores, []);
  await ctx.close();

  // Otra cuenta nueva que ya tiene un favorito: no sale.
  const ctx2 = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await preparar(ctx2, { vistaInicio: null, favoritos: [{ id: "f0", user_id: "u", spot_slug: "bakio" }] });
  const p2 = await abrir(ctx2, "/tabla");
  await p2.pagina.waitForFunction(() => window.cvBienvenida && window.cvBienvenida.estado !== "decidiendo", null, { timeout: 30000 });
  assert.equal(await p2.pagina.evaluate(() => window.cvBienvenida.estado), "no");
  assert.deepEqual(p2.errores, []);
  await ctx2.close();
});

const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const alVer = (pagina, sel) => pagina.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), sel);
const titulos = (pagina) => pagina.locator(".bv .bv-spot-nombre").allTextContents();

test("¿Dónde pescas?: mi ubicación → los más cercanos; un pueblo o lugar que no es spot → sus spots cercanos", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, userAgent: IPHONE_UA, geolocation: { latitude: 43.418, longitude: -2.952 }, permissions: ["geolocation"] });
  const vista = await preparar(ctx, { vistaInicio: null });
  const geocod = [];
  await ctx.route(`${ORIGEN}/geocodificar?**`, (r) => {
    geocod.push(new URL(r.request().url()).searchParams.get("q"));
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ lat: 43.37, lon: -2.68, nombre: "Urdaibai" }) });
  });
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector(".bv .bv-spot", { timeout: 30000 });

  // 1. Mi ubicación (Gorliz): Plentzia, Sopelana… ordenados y con sus km.
  await pagina.click("#bvGps");
  await pagina.waitForFunction(() => document.querySelector("#bvLista")?.dataset.origen === "gps");
  const n1 = await titulos(pagina);
  assert.deepEqual(n1.slice(0, 3), ["Plentzia", "Sopelana", "Getxo"]);
  assert.ok(n1.length >= 5 && n1.length <= 8, String(n1));
  const kms = await pagina.locator(".bv .bv-spot-km").allTextContents();
  assert.ok(kms.every((k) => /km/.test(k)), String(kms));
  assert.equal(await pagina.textContent("#bvListaTitulo"), "Cerca de ti");
  assert.equal(await pagina.isHidden("#bvError"), true);
  // Siempre, las zonas.
  assert.ok((await pagina.locator(".bv .bv-zona").allTextContents()).includes("País Vasco"));
  await alVer(pagina, "#bvListaTitulo");
  await capturar(pagina, "donde-1-ubicacion");

  // 2. Un pueblo de costa que no es spot: sus spots más cercanos.
  await pagina.fill("#bvBuscar", "Gorliz");
  await pagina.waitForFunction(() => /No tenemos «Gorliz» como spot/.test(document.querySelector("#bvListaTitulo")?.textContent || ""));
  assert.equal((await titulos(pagina))[0], "Plentzia");
  await alVer(pagina, ".bv-form");
  await capturar(pagina, "donde-2-pueblo");
  // Un lugar que no está ni en los pueblos: con un toque, /geocodificar.
  await pagina.fill("#bvBuscar", "Urdaibai");
  await pagina.waitForSelector("#bvGeo:not([hidden])");
  assert.deepEqual(geocod, [], "nunca mientras se escribe");
  await pagina.press("#bvBuscar", "Enter");
  await pagina.waitForFunction(() => /No tenemos «Urdaibai» como spot/.test(document.querySelector("#bvListaTitulo")?.textContent || ""));
  assert.deepEqual(geocod, ["Urdaibai"]);
  assert.equal((await titulos(pagina))[0], "Mundaka");
  // Y se elige: favorito con origen «lugar».
  await pagina.click('.bv .bv-spot[data-slug="mundaka"]');
  await pagina.waitForSelector("#bvAvisoSi");
  assert.equal(vista.favoritos[0].spot_slug, "mundaka");
  await pagina.waitForTimeout(300);
  assert.equal(vista.eventos.find((e) => e.tipo === "bienvenida_spot").detalle.origen, "lugar");
  assert.deepEqual(vista.eventos.find((e) => e.tipo === "bienvenida_gps").detalle.resultado, "ok");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("¿Dónde pescas?: ubicación denegada → cómo permitirla en el iPhone y las zonas; sin posición a tiempo → zona aproximada", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, userAgent: IPHONE_UA });
  const vista = await preparar(ctx, { vistaInicio: null });
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector(".bv .bv-spot", { timeout: 30000 });
  await pagina.click("#bvGps");
  await pagina.waitForSelector("#bvAyuda:not([hidden])");
  const ayuda = await pagina.textContent("#bvAyuda");
  assert.match(ayuda, /bloqueada/);
  assert.match(ayuda, /Ajustes → Privacidad y seguridad → Localización → Sitios web de Safari/);
  assert.match(ayuda, /elige tu zona/);
  await alVer(pagina, "#bvGps");
  await capturar(pagina, "donde-3-denegada");
  // Una zona: sus spots.
  await pagina.click('.bv .bv-zona[data-zona="pais-vasco"]');
  await pagina.waitForFunction(() => document.querySelector("#bvLista")?.dataset.origen === "zona");
  assert.equal(await pagina.textContent("#bvListaTitulo"), "Spots de País Vasco");
  assert.ok(!(await titulos(pagina)).includes("Cullera"));
  await alVer(pagina, "#bvZonasBloque");
  await capturar(pagina, "donde-3-zonas");
  await pagina.waitForTimeout(300);
  assert.equal(vista.eventos.find((e) => e.tipo === "bienvenida_gps")?.detalle.resultado, "denegado");
  assert.deepEqual(errores, []);
  await ctx.close();

  // El GPS no responde a tiempo: la zona aproximada de la conexión.
  const ctx2 = await navegador.newContext({ locale: "es-ES", ...MOVIL, userAgent: IPHONE_UA });
  await preparar(ctx2, { vistaInicio: null });
  await ctx2.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: (ok, ko) => setTimeout(() => ko({ code: 3 }), 50) } });
  });
  await ctx2.route(`${ORIGEN}/ubicacion-aproximada`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ lat: 43.263, lon: -2.935, ciudad: "Bilbao" }) }));
  const p2 = await abrir(ctx2, "/tabla");
  await p2.pagina.waitForSelector(".bv .bv-spot", { timeout: 30000 });
  await p2.pagina.click("#bvGps");
  await p2.pagina.waitForFunction(() => document.querySelector("#bvLista")?.dataset.origen === "aprox");
  assert.equal(await p2.pagina.textContent("#bvListaTitulo"), "Cerca de Bilbao (aproximado)");
  assert.equal((await titulos(p2.pagina))[0], "Getxo");
  assert.deepEqual(p2.errores, []);
  await ctx2.close();
});

test("¿Dónde pescas?: tierra adentro, siempre la costa más cercana", async () => {
  const spots = SPOTS_ES.map((s) => ({ ...s, zona: ZONA }));
  const MADRID = { latitude: 40.4168, longitude: -3.7038 };
  // 1. GPS en Madrid.
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, userAgent: IPHONE_UA, geolocation: MADRID, permissions: ["geolocation"] });
  await preparar(ctx, { vistaInicio: null, spots });
  const geocod = [];
  await ctx.route(`${ORIGEN}/geocodificar?**`, (r) => {
    geocod.push(new URL(r.request().url()).searchParams.get("q"));
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ lat: 42.03, lon: -3.76, nombre: "Lerma" }) });
  });
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector(".bv .bv-spot", { timeout: 30000 });
  await pagina.click("#bvGps");
  await pagina.waitForFunction(() => document.querySelector("#bvLista")?.dataset.origen === "gps");
  assert.equal(await pagina.textContent("#bvListaTitulo"), "La costa más cercana a ti");
  const n = await titulos(pagina);
  assert.ok(n.length >= 5, String(n));
  assert.ok((await pagina.locator(".bv .bv-spot-km").allTextContents()).every((k) => /\d.*km/.test(k)));
  assert.equal(await pagina.isHidden("#bvError"), true);
  await alVer(pagina, "#bvGps");
  await capturar(pagina, "donde-5-madrid-gps");

  // 2. «Vitoria» escrito: la costa más cercana, sin pedir nada fuera.
  await pagina.fill("#bvBuscar", "Vitoria");
  await pagina.waitForFunction(() => /La costa más cercana a Vitoria-Gasteiz/.test(document.querySelector("#bvListaTitulo")?.textContent || ""));
  const nv = await titulos(pagina);
  assert.ok(nv.slice(0, 4).some((x) => /Mundaka|Bakio|Lekeitio/.test(x)), String(nv));
  assert.deepEqual(geocod, []);
  await alVer(pagina, ".bv-form");
  await capturar(pagina, "donde-4-vitoria");

  // 3. Un lugar de interior desconocido: el botón, lo primero bajo la caja; con él, /geocodificar.
  await pagina.fill("#bvBuscar", "Lermilla");
  await pagina.waitForSelector("#bvGeo:not([hidden])");
  assert.equal(await pagina.evaluate(() => document.querySelector(".bv-form").nextElementSibling.id), "bvGeo");
  assert.deepEqual(geocod, []);
  await pagina.click("#bvGeo");
  await pagina.waitForFunction(() => /La costa más cercana a Lermilla/.test(document.querySelector("#bvListaTitulo")?.textContent || ""));
  assert.deepEqual(geocod, ["Lermilla"]);
  assert.ok((await titulos(pagina)).length >= 5);
  assert.deepEqual(errores, []);
  await ctx.close();

  // 4. GPS sin respuesta a tiempo y zona aproximada en Madrid: también la costa más cercana.
  const ctx2 = await navegador.newContext({ locale: "es-ES", ...MOVIL, userAgent: IPHONE_UA });
  await preparar(ctx2, { vistaInicio: null, spots });
  await ctx2.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: (ok, ko) => setTimeout(() => ko({ code: 3 }), 50) } });
  });
  await ctx2.route(`${ORIGEN}/ubicacion-aproximada`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ lat: 40.4168, lon: -3.7038, ciudad: "Madrid" }) }));
  const p2 = await abrir(ctx2, "/tabla");
  await p2.pagina.waitForSelector(".bv .bv-spot", { timeout: 30000 });
  await p2.pagina.click("#bvGps");
  await p2.pagina.waitForFunction(() => document.querySelector("#bvLista")?.dataset.origen === "aprox");
  assert.equal(await p2.pagina.textContent("#bvListaTitulo"), "La costa más cercana a Madrid");
  assert.ok((await titulos(p2.pagina)).length >= 5);
  assert.equal(await p2.pagina.isHidden("#bvError"), true);
  assert.deepEqual(p2.errores, []);
  await ctx2.close();
});
