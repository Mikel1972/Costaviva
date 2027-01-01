// test/navegador/buzon.test.mjs — «💬 Ideas y mejoras» (2026-12-06) en un
// Chromium de verdad, en móvil, con la sesión de mentira de web.mjs. Supabase
// se contesta aquí: nada sale hacia producción.
//   1. Menú 👤 → ventana → «🔧 Algo no va bien» → enviar → «¡Gracias!», con
//      la fila que llega a /rest/v1/sugerencias (página, idioma, dispositivo…).
//   2. Sin la migración (404 PGRST205): «Todavía no disponible» y lo escrito
//      se queda (también al cerrar y volver a abrir).
//   3. Sin cobertura: a la cola y se envía sola al volver la red.
//   4. En inglés, desde el enlace del pie.
// Con CAPTURA_BUZON=<png> guarda una captura de la ventana en el móvil.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { prepararContexto, abrir, USUARIO } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" };

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

// Contexto con la tabla contestada por `responder(cuerpo)` → [status, cuerpo].
async function contexto(responder, { idioma } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  if (idioma) await ctx.addInitScript((i) => { try { localStorage.setItem("costaviva.idioma", i); } catch (e) {} }, idioma);
  const recibidas = [];
  await ctx.route(`${SUPABASE}/rest/v1/sugerencias*`, (route) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const cuerpo = JSON.parse(route.request().postData() || "{}");
    const [status, resp] = responder(cuerpo);
    if (status < 300) recibidas.push({ cuerpo, auth: route.request().headers().authorization });
    return route.fulfill({ status, headers: cors, contentType: "application/json", body: resp ? JSON.stringify(resp) : "" });
  });
  return { ctx, recibidas };
}

async function abrirVentana(pagina) {
  await pagina.waitForSelector("#btnCuentaMenu");
  await pagina.waitForFunction(() => typeof window.abrirBuzon === "function");
  await pagina.click("#btnCuentaMenu");
  await pagina.click("#btnBuzon");
  await pagina.waitForSelector(".buzon[role=dialog]");
}

test("móvil: menú 👤 → «Algo no va bien» → enviar → «¡Gracias! Lo leemos todo.»", async () => {
  const { ctx, recibidas } = await contexto(() => [201, null]);
  const { pagina, errores } = await abrir(ctx, "/grupos");
  await abrirVentana(pagina);
  const tipos = await pagina.locator(".buzon-tipo").allTextContents();
  assert.deepEqual(tipos.map((t) => t.trim()), ["🔧 Algo no va bien", "💬 ¿Algo más que quieras contarnos?"]);
  assert.ok(await pagina.isChecked("#buzonResponder"), "casilla marcada por defecto");
  assert.match(await pagina.textContent(".buzon-rgpd"), /Guardamos tu mensaje para mejorar la app/);
  await pagina.click(".buzon-tipo:has(input[value=mejora])");
  assert.match(await pagina.getAttribute("#buzonTexto", "placeholder"), /qué pasó y en qué pantalla/);
  await pagina.fill("#buzonTexto", "Al crear un grupo desde el móvil no sale el código.");
  assert.match(await pagina.textContent(".buzon-contador"), /^51\/2000/);
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(ancho <= 390, `sin scroll lateral (${ancho})`);
  if (process.env.CAPTURA_BUZON) await pagina.screenshot({ path: process.env.CAPTURA_BUZON });
  await pagina.click(".buzon-enviar");
  await pagina.waitForFunction(() => /¡Gracias! Lo leemos todo\./.test(document.querySelector(".buzon")?.textContent || ""));
  assert.equal(recibidas.length, 1);
  const f = recibidas[0].cuerpo;
  assert.equal(f.tipo, "mejora");
  assert.equal(f.user_id, USUARIO.id);
  assert.equal(f.responder, true);
  assert.equal(f.pagina, "/grupos");
  assert.equal(f.idioma, "es");
  assert.equal(f.dispositivo, "movil");
  assert.equal(f.navegador, "Safari 18 · iOS 18");
  assert.ok(!("estado" in f));
  assert.match(recibidas[0].auth, /^Bearer /);
  assert.equal(await pagina.evaluate(() => localStorage.getItem("cv-buzon-borrador")), null, "borrador limpio");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("sin la migración: «Todavía no disponible» y lo escrito no se pierde", async () => {
  const { ctx } = await contexto(() => [404, { code: "PGRST205", message: "Could not find the table 'public.sugerencias' in the schema cache" }]);
  const { pagina, errores } = await abrir(ctx, "/diario");
  await abrirVentana(pagina);
  await pagina.fill("#buzonTexto", "Estaría bien ver la temperatura del agua en el diario.");
  await pagina.click(".buzon-enviar");
  await pagina.waitForFunction(() => /Todavía no disponible/.test(document.querySelector(".buzon-estado")?.textContent || ""));
  assert.equal(await pagina.inputValue("#buzonTexto"), "Estaría bien ver la temperatura del agua en el diario.");
  await pagina.click(".buzon-cancelar");
  await abrirVentana(pagina);
  assert.equal(await pagina.inputValue("#buzonTexto"), "Estaría bien ver la temperatura del agua en el diario.", "borrador al volver a abrir");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("sin cobertura: a la cola y se envía sola al volver la señal", async () => {
  const { ctx, recibidas } = await contexto(() => [201, null]);
  const { pagina, errores } = await abrir(ctx, "/alarma");
  await abrirVentana(pagina);
  await pagina.fill("#buzonTexto", "Idea: avisar cuando suba la marea.");
  await ctx.setOffline(true);
  await pagina.click(".buzon-enviar");
  await pagina.waitForFunction(() => /Sin cobertura/.test(document.querySelector(".buzon")?.textContent || ""));
  assert.match(await pagina.textContent(".buzon"), /¡Gracias! Lo leemos todo\./);
  assert.equal(recibidas.length, 0);
  await ctx.setOffline(false);
  await pagina.evaluate(() => window.dispatchEvent(new Event("online")));
  for (let i = 0; i < 50 && !recibidas.length; i++) await pagina.waitForTimeout(100);
  assert.equal(recibidas.length, 1, "enviada al volver la red");
  assert.equal(recibidas[0].cuerpo.texto, "Idea: avisar cuando suba la marea.");
  assert.equal(recibidas[0].cuerpo.tipo, "otra");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("en inglés, desde el enlace del pie", async () => {
  const { ctx } = await contexto(() => [201, null], { idioma: "en" });
  const { pagina, errores } = await abrir(ctx, "/grupos");
  await pagina.waitForFunction(() => typeof window.abrirBuzon === "function");
  const enlace = pagina.locator(".enlace-buzon");
  assert.equal((await enlace.textContent()).trim(), "💬 Ideas & improvements");
  await enlace.click();
  await pagina.waitForSelector(".buzon[role=dialog]");
  assert.equal(await pagina.textContent("#buzonTitulo"), "💬 Ideas & improvements");
  assert.match(await pagina.textContent(".buzon"), /Anything else you'd like to tell us\?/);
  assert.match(await pagina.textContent(".buzon"), /You can reply to me by email/);
  assert.deepEqual(errores, []);
  await ctx.close();
});
