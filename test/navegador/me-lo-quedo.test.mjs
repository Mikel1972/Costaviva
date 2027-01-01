// «¿Me la puedo quedar?» tras identificar una captura con una foto
// (2027-01-03, assets/js/me-lo-quedo.js). En un Chromium de verdad, móvil,
// con la sesión de mentira de web.mjs: salida en Bakio (Euskadi, lubina
// mínima 42 cm) y /identificar-captura de mentira (lubina, 38 cm ± 2).
// Con CAPTURAS_QUEDO=<carpeta> guarda las capturas de pantalla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { prepararContexto, abrir, USUARIO } from "./web.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: "es-ES",
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" };
const CARPETA = process.env.CAPTURAS_QUEDO || "";
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const SALIDA = () => ({ id: "f1000000-0000-4000-8000-000000000002", user_id: USUARIO.id, fecha: hoy(), spot_nombre: "Bakio", spot_slug: "bakio", lat: 43.43, lon: -2.81, tipo_salida: "costa", concluida: false, hora_inicio: "07:00:00", hora_fin: null, notas: null, picadas: null });

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

test("foto → «Devuélvela: mide unos 38 cm (±2)…»; con 43 cm escritos, «Te la puedes quedar»", async () => {
  const ctx = await navegador.newContext(MOVIL);
  await prepararContexto(ctx);
  let llamadas = 0;
  await ctx.route(`${SUPABASE}/rest/v1/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return json({});
    if (url.pathname === "/rest/v1/salidas_pesca" && req.method() === "GET") return json([SALIDA()]);
    return route.fallback();
  });
  await ctx.route("https://costaviva.test/identificar-captura", (route) => {
    llamadas += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      especie: "Lubina", cientifico: "Dicentrarchus labrax", talla_cm: 38, margen_cm: 2, peso_g: null, confianza: "alta", restantes_mes: 90,
    }) });
  });
  try {
    const { pagina, errores } = await abrir(ctx, "/diario");
    await pagina.locator(".dia.hoy").click();
    await pagina.locator(".anadir-captura").first().click();
    await pagina.locator("#btnIdentificarFoto").waitFor({ timeout: 15000 });
    await pagina.setInputFiles("#inputFotoGaleria", { name: "lubina.jpg", mimeType: "image/jpeg", buffer: readFileSync(join(RAIZ, "assets/formacion/nudo-pala.jpg")) });
    const caja = pagina.locator("#meLoQuedo");
    await caja.waitFor({ state: "visible", timeout: 20000 });
    assert.equal(await caja.getAttribute("data-estado"), "devolver");
    assert.match(await caja.textContent(), /¿Me la puedo quedar\?[\s\S]*↩️ Devuélvela: mide unos 38 cm \(±2 cm\) y la mínima es 42 cm\.[\s\S]*revisa la normativa de tu zona/);
    assert.equal(await pagina.locator("#avisoTallaFormulario").isHidden(), true, "sin aviso repetido");
    if (CARPETA) { await caja.scrollIntoViewIfNeeded(); await pagina.screenshot({ path: join(CARPETA, "devolver.png") }); }
    await pagina.fill("#capturaTalla", "43");
    await pagina.waitForFunction(() => document.querySelector("#meLoQuedo")?.dataset.estado === "quedar", null, { timeout: 10000 });
    assert.match(await caja.textContent(), /✅ Te la puedes quedar: mide 43 cm y la mínima es 42 cm\./);
    if (CARPETA) await pagina.screenshot({ path: join(CARPETA, "quedar.png") });
    assert.equal(llamadas, 1, "una sola llamada de IA");
    assert.deepEqual(errores, []);
  } finally {
    await ctx.close();
  }
});
