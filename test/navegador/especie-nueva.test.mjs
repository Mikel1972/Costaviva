// test/navegador/especie-nueva.test.mjs — «🐟 ¿Falta tu especie? Envíanosla
// y la añadimos» (2026-12-24, Mikel) en un Chromium de verdad, en el móvil,
// con la sesión de mentira de web.mjs. Supabase y /especie-nueva se contestan
// aquí: nada sale a producción.
//   1. Comunidad: una búsqueda sin recuadro → «Añadamos «…» a la lista» y el
//      botón → ventana con el nombre y la zona prellenados → «¡Gracias!».
//      Sin búsqueda, el botón sale al final de la rejilla.
//   2. Diario: la última opción del desplegable de especie abre la ventana
//      con la foto de la captura; llega a /especie-nueva sin EXIF/GPS y la
//      captura se queda en «Otra» con la nota «sumará escamas…».
//   3. Límite del buzón: lo dice y lo escrito se queda.
//   4. En inglés.
// Con CAPTURAS_ESPECIE_NUEVA=<carpeta> guarda las capturas de pantalla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, RAIZ, USUARIO } from "./web.mjs";
import { conGps } from "../fixtures/exif-gps.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" };
const CARPETA = process.env.CAPTURAS_ESPECIE_NUEVA || "";
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
const captura = async (pagina, nombre, opciones = {}) => { if (CARPETA) await pagina.screenshot({ path: join(CARPETA, nombre), ...opciones }); };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const SALIDA = { id: "f1000000-0000-4000-8000-000000000001", user_id: USUARIO.id, fecha: hoy(), tipo_salida: "costa", lat: 43.41, lon: -2.95, spot_nombre: "Bakio", creado_en: new Date().toISOString() };

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function contexto({ idioma, responder = () => [200, { ok: true, email: true }] } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  await ctx.addInitScript((i) => {
    try {
      localStorage.setItem("costaviva.region", "cantabrico");
      localStorage.setItem("cv-tabla-centro", JSON.stringify({ lat: 43.41, lon: -2.95, origen: "zona" }));
      if (i) localStorage.setItem("costaviva.idioma", i);
    } catch (e) {}
  }, idioma || null);
  const json = (route, body, status = 200) => route.fulfill({ status, headers: CORS, contentType: "application/json", body: JSON.stringify(body) });
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (pathname === "/auth/v1/user") return json(route, USUARIO);
    if (pathname === "/rest/v1/rpc/es_admin") return json(route, false);
    if (pathname === "/rest/v1/rpc/comunidad_contadores") return json(route, { total: 3, especies: { lubina: 2, sargo: 1 } });
    if (pathname === "/rest/v1/salidas_pesca" && req.method() === "GET") return json(route, [SALIDA]);
    if (pathname.startsWith("/rest/v1/rpc/")) return json(route, null);
    return json(route, []);
  });
  const enviadas = [];
  await ctx.route("https://costaviva.test/especie-nueva", (route) => {
    const req = route.request();
    const cuerpo = JSON.parse(req.postData() || "{}");
    enviadas.push({ cuerpo, auth: req.headers().authorization });
    const [status, body] = responder(cuerpo);
    return json(route, body, status);
  });
  return { ctx, enviadas };
}

test("Comunidad: búsqueda sin recuadro → botón → ventana prellenada → «¡Gracias!»", async () => {
  const { ctx, enviadas } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector("#rejilla .caja-especie");
  await pagina.waitForFunction(() => typeof window.abrirEspecieNueva === "function");
  // Sin búsqueda: el botón, al final de la rejilla.
  const ultimo = await pagina.evaluate(() => document.getElementById("rejilla").lastElementChild.className);
  assert.equal(ultimo, "falta-especie");
  await pagina.waitForFunction(() => !document.getElementById("comprobandoAcceso"), null, { timeout: 8000 });
  await pagina.fill("#buscarEspecie", "Corvina negra");
  await pagina.waitForFunction(() => !document.querySelector("#rejilla .caja-especie"));
  assert.equal((await pagina.textContent(".falta-especie p")).trim(), "Añadamos «Corvina negra» a la lista.");
  const boton = pagina.locator(".falta-especie [data-especie-nueva]");
  assert.equal((await boton.textContent()).trim(), "🐟 ¿Falta tu especie? Envíanosla y la añadimos");
  await captura(pagina, "01-comunidad-boton.png");
  await boton.click();
  await pagina.waitForSelector(".esp-nueva[role=dialog]");
  assert.equal(await pagina.inputValue("#espNuevaNombre"), "Corvina negra");
  assert.equal(await pagina.inputValue("#espNuevaZona"), "País Vasco");
  assert.match(await pagina.textContent(".esp-nueva"), /La revisamos y la añadimos a la lista\./);
  await pagina.fill("#espNuevaCientifico", "Sciaena umbra");
  assert.equal((await pagina.textContent(".esp-nueva-elegir span")).trim(), "📷 Añadir una foto");
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(ancho <= 390, `sin scroll lateral (${ancho})`);
  await captura(pagina, "02-comunidad-ventana.png");
  await pagina.click(".esp-nueva-enviar");
  await pagina.waitForFunction(() => /¡Gracias! La revisamos y te avisamos cuando esté\./.test(document.querySelector(".esp-nueva")?.textContent || ""));
  await captura(pagina, "03-gracias.png");
  assert.equal(enviadas.length, 1);
  const c = enviadas[0].cuerpo;
  assert.equal(c.nombre, "Corvina negra");
  assert.equal(c.cientifico, "Sciaena umbra");
  assert.equal(c.zona, "País Vasco");
  assert.equal(c.foto, null);
  assert.equal(c.idioma, "es");
  assert.equal(c.pagina, "/comunidad");
  assert.match(enviadas[0].auth, /^Bearer /);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("Diario: última opción del desplegable → ventana con la foto, sin EXIF; queda en «Otra»", async () => {
  const { ctx, enviadas } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/diario");
  await pagina.waitForFunction(() => typeof window.abrirEspecieNueva === "function");
  await pagina.locator(".dia.hoy").click();
  await pagina.locator(".anadir-captura").first().click();
  await pagina.waitForSelector("#capturaEspecie");
  const ultima = await pagina.$eval("#capturaEspecie", (s) => { const o = s.options[s.options.length - 1]; return { v: o.value, t: o.textContent }; });
  assert.deepEqual(ultima, { v: "__especie_nueva", t: "🐟 ¿Falta tu especie? Envíanosla y la añadimos" });
  const jpeg = Buffer.from(conGps(readFileSync(join(RAIZ, "assets/formacion/nudo-pala.jpg")), 43.3456, -2.9876));
  await pagina.setInputFiles("#capturaFotos", { name: "corvina.jpg", mimeType: "image/jpeg", buffer: jpeg });
  // «Otra» con el nombre escrito: la nota y el botón.
  await pagina.selectOption("#capturaEspecie", "Otra");
  await pagina.fill("#capturaEspecieOtra", "Corvina");
  assert.equal((await pagina.textContent("#capturaEspecieOtraNota")).trim(), "Se guarda en tu diario con este nombre y sumará escamas en cuanto la añadamos.");
  await pagina.locator("#capturaEspecieOtraBox").scrollIntoViewIfNeeded();
  await captura(pagina, "04-diario-otra-boton.png");
  // La última opción del desplegable abre la ventana y deja «Otra».
  await pagina.selectOption("#capturaEspecie", "__especie_nueva");
  await pagina.waitForSelector(".esp-nueva[role=dialog]");
  assert.equal(await pagina.inputValue("#capturaEspecie"), "Otra");
  assert.equal(await pagina.inputValue("#espNuevaNombre"), "Corvina");
  assert.equal(await pagina.inputValue("#espNuevaZona"), "País Vasco", "zona de la salida");
  assert.ok(await pagina.isChecked("#espNuevaUsarFoto"), "la foto de la captura, marcada");
  await pagina.waitForFunction(() => document.querySelector(".esp-nueva-foto img")?.complete);
  await captura(pagina, "05-diario-ventana-foto.png");
  await pagina.click(".esp-nueva-enviar");
  await pagina.waitForFunction(() => /¡Gracias!/.test(document.querySelector(".esp-nueva")?.textContent || ""));
  assert.equal(enviadas.length, 1);
  const c = enviadas[0].cuerpo;
  assert.equal(c.nombre, "Corvina");
  assert.equal(c.pagina, "/diario");
  assert.ok(typeof c.foto === "string" && c.foto.startsWith("/9j/"), "JPEG");
  const sinExif = await pagina.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
    const { leerGpsExif, tieneExif } = await import("/assets/js/comunidad-logica.js");
    return { gps: leerGpsExif(bytes.buffer), exif: tieneExif(bytes.buffer) };
  }, c.foto);
  assert.deepEqual(sinExif, { gps: null, exif: false });
  await pagina.click(".esp-nueva-enviar");
  assert.equal(await pagina.isVisible("#capturaEspecieOtraBox"), true, "la captura sigue con el nombre escrito");
  assert.equal(await pagina.inputValue("#capturaEspecieOtra"), "Corvina");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("límite del buzón: lo dice y lo escrito se queda", async () => {
  const { ctx } = await contexto({ responder: () => [429, { error: "limite" }] });
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForFunction(() => typeof window.abrirEspecieNueva === "function");
  await pagina.evaluate(() => window.abrirEspecieNueva({ nombre: "Raón" }));
  await pagina.click(".esp-nueva-enviar");
  await pagina.waitForFunction(() => /mañana podrás enviarla/.test(document.querySelector(".esp-nueva-estado")?.textContent || ""));
  assert.equal(await pagina.inputValue("#espNuevaNombre"), "Raón");
  // Nombre vacío: lo pide y no envía.
  await pagina.fill("#espNuevaNombre", "");
  await pagina.click(".esp-nueva-enviar");
  assert.match(await pagina.textContent(".esp-nueva-estado"), /Escribe el nombre de la especie\./);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("en inglés", async () => {
  const { ctx } = await contexto({ idioma: "en" });
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector("#rejilla .caja-especie");
  assert.equal((await pagina.textContent(".falta-especie [data-especie-nueva]")).trim(), "🐟 Missing your species? Send it to us and we'll add it");
  await pagina.click(".falta-especie [data-especie-nueva]");
  await pagina.waitForSelector(".esp-nueva[role=dialog]");
  assert.equal(await pagina.textContent("#espNuevaTitulo"), "🐟 Send us your species");
  assert.match(await pagina.textContent(".esp-nueva"), /Common name/);
  await pagina.click(".esp-nueva-enviar");
  assert.match(await pagina.textContent(".esp-nueva-estado"), /Write the species name\./);
  assert.deepEqual(errores, []);
  await ctx.close();
});
