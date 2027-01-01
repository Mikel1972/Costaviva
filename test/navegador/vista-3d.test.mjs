// test/navegador/vista-3d.test.mjs — «🌊 Vaciar el mar» dentro de la vista 3D
// de la app (2026-12-17) en un Chromium de verdad y en móvil (390×844).
// El relieve se contesta con teselas terrarium INVENTADAS (una rampa de
// +300 m en tierra a −1.500 m mar adentro): nada sale hacia AWS, EMODnet,
// el IGN ni OpenFreeMap. Abre el 3D frente a Getaria, vacía, comprueba el
// contador, la nota, el evento ver_vaciar_mar y que «Llenar» lo deja todo
// como estaba.
//
// Capturas con el relieve REAL (EMODnet de /fg/, AWS, PNOA y OpenFreeMap,
// pedidos con curl como las CDN de web.mjs): CAPTURA_VACIAR=<carpeta> guarda
// vaciar-app-antes.png, -durante.png y -despues.png (VACIAR_PREFIJO cambia
// el principio del nombre).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
// VACIAR_SITIO="lat,lon,zoom" para capturar otro sitio (p. ej. Kaikōura en NZ).
const [sLat, sLon, sZoom] = (process.env.VACIAR_SITIO || "43.33,-2.2,11").split(",").map(Number);
const GETARIA = { lat: sLat, lng: sLon, zoom: sZoom };
const CAPTURAS = process.env.CAPTURA_VACIAR || "";
const PREFIJO = process.env.VACIAR_PREFIJO || "vaciar-app";

// PNG RGB mínimo (sin filtro) con zlib.
function png(ancho, alto, pixel) {
  const crc = (b) => {
    let c = ~0;
    for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return ~c >>> 0;
  };
  const trozo = (tipo, datos) => {
    const t = Buffer.concat([Buffer.from(tipo), datos]);
    const l = Buffer.alloc(4); l.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(t));
    return Buffer.concat([l, t, c]);
  };
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(ancho, 0); cab.writeUInt32BE(alto, 4); cab[8] = 8; cab[9] = 2;
  const filas = Buffer.alloc((ancho * 3 + 1) * alto);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const [r, g, b] = pixel(x, y);
      const o = y * (ancho * 3 + 1) + 1 + x * 3;
      filas[o] = r; filas[o + 1] = g; filas[o + 2] = b;
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", cab), trozo("IDAT", deflateSync(filas)), trozo("IEND", Buffer.alloc(0))]);
}
// Tesela terrarium inventada: la latitud manda (tierra al sur de 43,30, mar
// cada vez más hondo hacia el norte), como la costa de Gipuzkoa.
function teselaTerrarium(z, x, y) {
  return png(256, 256, (px, py) => {
    const n = Math.PI - (2 * Math.PI * (y + py / 256)) / 2 ** z;
    const lat = (180 / Math.PI) * Math.atan(Math.sinh(n));
    const e = Math.max(-1500, Math.min(300, (43.30 - lat) * 6000));
    const v = e + 32768;
    return [Math.floor(v / 256), Math.floor(v) % 256, Math.floor((v % 1) * 256)];
  });
}

// Con CAPTURA_VACIAR, los datos de verdad (curl, por el proxy si lo hay).
const CACHE = join(CAPTURAS || "/tmp", ".teselas");
function real(route, url) {
  if (!existsSync(CACHE)) mkdirSync(CACHE, { recursive: true });
  const f = join(CACHE, url.replace(/[^A-Za-z0-9._-]/g, "_").slice(-180));
  const servir = () => {
    const tipo = /\.pbf|\/planet\/\d/.test(url) ? "application/x-protobuf" : /planet$|\.json/.test(url) ? "application/json" : /jpeg|\.jpg/.test(url) ? "image/jpeg" : "image/png";
    return route.fulfill({ status: 200, contentType: tipo, headers: { "access-control-allow-origin": "*" }, body: readFileSync(f) });
  };
  if (existsSync(f)) return servir();
  return new Promise((ok) => execFile("curl", ["-sfL", "--max-time", "30", "-A", "Mozilla/5.0 Chrome/130", "-o", f, url], (err) => {
    ok(err ? route.fulfill({ status: 404, body: "" }) : servir());
  }));
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

test("móvil: en la vista 3D, «🌊 Vaciar el mar» baja el mar frente a Getaria, cuenta y «Llenar» lo deja como estaba", { timeout: 180000 }, async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  const eventos = [];
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return json({});
    if (p === "/rest/v1/eventos_uso" && req.method() === "POST") { eventos.push(JSON.parse(req.postData() || "{}")); return json([]); }
    if (p.startsWith("/auth/v1/user")) return route.fallback();
    if (p === "/rest/v1/rpc/es_admin") return json(false);
    if (p.startsWith("/rest/v1/rpc/")) return json(null);
    if (p.startsWith("/rest/v1/")) return json([]);
    return json({});
  });
  if (CAPTURAS) {
    mkdirSync(CAPTURAS, { recursive: true });
    await ctx.route(/^https:\/\/(s3\.amazonaws\.com|tiles\.openfreemap\.org|www\.ign\.es)\//, (r) => real(r, r.request().url()));
    await ctx.route(`${ORIGEN}/fg/relieve-emodnet/**`, (r) => {
      if (r.request().method() === "HEAD") return r.fulfill({ status: 200, body: "" });
      return real(r, r.request().url().replace(ORIGEN, "https://costaviva.org"));
    });
  } else {
    await ctx.route(/^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/terrarium\/(\d+)\/(\d+)\/(\d+)\.png/, (r) => {
      const [, z, x, y] = r.request().url().match(/terrarium\/(\d+)\/(\d+)\/(\d+)\.png/).map(Number);
      return r.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: teselaTerrarium(z, x, y) });
    });
  }
  const { pagina, errores } = await abrir(ctx, "/");
  await pagina.waitForSelector("#map.leaflet-container", { timeout: 15000 });
  await pagina.waitForFunction(() => typeof window.Vista3D?.abrir === "function", null, { timeout: 15000 });
  await pagina.evaluate(({ lat, lng, zoom }) => map.setView([lat, lng], zoom, { animate: false }), GETARIA);
  await pagina.locator("#boton3d").click();
  await pagina.waitForSelector(".vista-3d .maplibregl-canvas", { timeout: 20000 });
  // La vista 3D ocupa toda la pantalla (2027-01-01): con el CSS de MapLibre
  // cargado después de los estilos de la página, .maplibregl-map{position:
  // relative} dejaba .vista-3d-mapa sin alto (lienzo de 300 px) y al vaciar
  // el mar el navegador se quedaba bloqueado segundos (click sin respuesta en CI).
  const alto = await pagina.evaluate(() => [document.querySelector(".vista-3d-mapa").clientHeight, innerHeight]);
  assert.equal(alto[0], alto[1], `alto del mapa 3D ${alto[0]} de ${alto[1]}`);
  const boton = pagina.locator("#v3dVaciar");
  await boton.waitFor({ state: "visible" });
  assert.equal((await boton.textContent()).trim(), "🌊 Vaciar el mar");
  // Que se dibuje el relieve antes de mirar el fondo: el primer «idle» del
  // mapa (vista-3d.js pone data-relieve). Con SwiftShader en CI tarda segundos,
  // y una espera fija de 2,5 s hacía que el botón esperase al relieve y el
  // panel llegase tarde a veces.
  await pagina.waitForSelector('.vista-3d[data-relieve="listo"]', { state: "attached", timeout: 60000 });
  if (CAPTURAS) await pagina.waitForTimeout(9000);
  if (CAPTURAS) {
    await pagina.evaluate(() => document.querySelector(".vista-3d-ayuda")?.classList.add("oculta"));
    await pagina.waitForTimeout(700);
    await pagina.screenshot({ path: join(CAPTURAS, `${PREFIJO}-antes.png`) });
  }
  await boton.click();
  await pagina.waitForSelector("#v3dPanel:not([hidden])", { timeout: 15000 });
  const fondo = Number(await pagina.getAttribute(".vista-3d", "data-fondo"));
  assert.ok(fondo < -100, `fondo de la vista ${fondo}`);
  assert.match(await pagina.textContent(".v3d-nota"), /datos oficiales de batimetría.*100–150 m.*no es una carta náutica/);
  // Bajando: a media animación ya hay fondo al aire y el contador lo dice.
  await pagina.waitForFunction(() => Number(document.querySelector(".vista-3d").dataset.nivel) < -40, null, { timeout: 15000 });
  const cifra = await pagina.textContent("#v3dCifra");
  assert.match(cifra, /^−[\d.]+ m$/);
  if (CAPTURAS) {
    await pagina.locator("#v3dPausa").click();
    await pagina.evaluate((f) => { const d = document.getElementById("v3dNivel"); d.value = String(Math.round(1000 * Math.sqrt(Math.min(1, 60 / -f)))); d.dispatchEvent(new Event("input")); d.dispatchEvent(new Event("change")); }, fondo);
    await pagina.waitForTimeout(3000);
    await pagina.screenshot({ path: join(CAPTURAS, `${PREFIJO}-durante.png`) });
    await pagina.locator("#v3dPausa").click();
  }
  // Hasta el fondo (11 s como mucho).
  await pagina.waitForFunction((f) => Number(document.querySelector(".vista-3d").dataset.nivel) <= f + 1, fondo, { timeout: 20000 });
  assert.match(await pagina.textContent("#v3dPausa"), /Otra vez/);
  if (CAPTURAS) {
    await pagina.waitForTimeout(3000);
    await pagina.screenshot({ path: join(CAPTURAS, `${PREFIJO}-despues.png`) });
  }
  // Evento de uso (uno por vaciado), sin datos personales: solo el fondo.
  await pagina.waitForTimeout(300);
  const vaciados = eventos.filter((e) => e.tipo === "ver_vaciar_mar");
  assert.equal(vaciados.length, 1, JSON.stringify(eventos));
  assert.deepEqual(Object.keys(vaciados[0].detalle), ["fondo_m"]);
  // «Llenar»: vuelve a 0, se cierra el panel y vuelve el botón.
  await pagina.locator("#v3dLlenar").click();
  await pagina.waitForSelector("#v3dPanel", { state: "hidden", timeout: 10000 });
  assert.equal(await pagina.getAttribute(".vista-3d", "data-nivel"), "0");
  await boton.waitFor({ state: "visible" });
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(ancho <= 390, `ancho ${ancho}`);
  // Cerrar la vista 3D con el mar a medias no deja nada colgando.
  await boton.click();
  await pagina.waitForSelector("#v3dPanel:not([hidden])");
  await pagina.locator(".vista-3d-cerrar").click();
  await pagina.waitForSelector(".vista-3d", { state: "detached" });
  assert.deepEqual(errores, []);
  await ctx.close();
});
