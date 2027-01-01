// Capturas por voz en el diario (2027-01-01). En un Chromium de verdad, en
// el móvil, con la sesión de mentira de web.mjs y un reconocimiento de voz
// falso (el de verdad necesita micrófono): 🎙 → «dos sargos y una lubina de
// 45» → tarjeta con +/- → guardar manda a `capturas` una fila por pez con el
// nombre de la lista. Sin reconocimiento en el navegador, el botón no sale.
// Con CAPTURAS_VOZ=<carpeta> guarda las capturas de pantalla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, USUARIO } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: "es-ES",
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" };
const CARPETA = process.env.CAPTURAS_VOZ || "";
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const SALIDA = () => ({ id: "f1000000-0000-4000-8000-000000000001", user_id: USUARIO.id, fecha: hoy(), spot_nombre: "Bakio", spot_slug: "bakio", lat: 43.43, lon: -2.81, tipo_salida: "costa", concluida: false, hora_inicio: "07:00:00", hora_fin: null, notas: null, picadas: null });

// Reconocimiento de voz falso: al empezar, un resultado parcial y el final.
function vozFalsa(frase) {
  class Falso {
    start() {
      setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: frase.split(" ")[0] }], { isFinal: false })] }), 50);
      setTimeout(() => {
        this.onresult?.({ results: [Object.assign([{ transcript: frase }], { isFinal: true })] });
        this.onend?.();
      }, 250);
    }
    stop() { this.onend?.(); }
  }
  window.webkitSpeechRecognition = Falso;
  window.SpeechRecognition = Falso;
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function contexto({ frase = null } = {}) {
  const ctx = await navegador.newContext(MOVIL);
  await prepararContexto(ctx);
  if (frase) await ctx.addInitScript(vozFalsa, frase);
  const insertadas = [];
  await ctx.route(`${SUPABASE}/rest/v1/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return json({});
    if (url.pathname === "/rest/v1/salidas_pesca" && req.method() === "GET") return json([SALIDA()]);
    if (url.pathname === "/rest/v1/capturas" && req.method() === "POST") {
      const filas = [].concat(req.postDataJSON());
      insertadas.push(...filas);
      return json(filas.map((f, k) => ({ ...f, id: `c100000${k}-0000-4000-8000-000000000001` })), 201);
    }
    return route.fallback();
  });
  return { ctx, insertadas };
}

test("diario: dictar capturas, revisar con +/- y guardar una fila por pez", async () => {
  const { ctx, insertadas } = await contexto({ frase: "dos sargos y una lubina de 45" });
  try {
    const { pagina, errores } = await abrir(ctx, "/diario");
    await pagina.locator(".dia.hoy").click();
    const boton = pagina.locator(".dictar-capturas").first();
    await boton.waitFor({ timeout: 15000 });
    await boton.click();
    const lineas = pagina.locator(".voz-lineas li");
    await lineas.first().waitFor({ timeout: 15000 });
    assert.equal(await lineas.count(), 2);
    assert.match(await lineas.nth(0).textContent(), /Sargo/);
    assert.match(await lineas.nth(1).textContent(), /Lubina[\s\S]*45 cm/);
    assert.match(await pagina.textContent(".voz-dicho"), /dos sargos y una lubina de 45/);
    if (CARPETA) { await pagina.locator(".voz-capturas").scrollIntoViewIfNeeded(); await pagina.screenshot({ path: join(CARPETA, "1-diario-voz.png") }); }
    // + en los sargos: 3 sargos y 1 lubina = «Guardar 4 capturas».
    await lineas.nth(0).locator(".voz-mas").click();
    assert.equal((await lineas.nth(0).locator(".voz-n").textContent()).trim(), "3");
    assert.match(await pagina.textContent(".voz-guardar"), /Guardar 4 capturas/);
    await pagina.locator(".voz-guardar").click();
    const hasta = Date.now() + 20000;
    while (insertadas.length < 4 && Date.now() < hasta) await pagina.waitForTimeout(200);
    assert.deepEqual(insertadas.map((f) => [f.especie, f.talla_cm]), [["Sargo", null], ["Sargo", null], ["Sargo", null], ["Lubina", 45]]);
    assert.ok(insertadas.every((f) => f.salida_id === SALIDA().id && f.user_id === USUARIO.id));
    assert.ok(insertadas.every((f) => /^\d\d:\d\d$/.test(f.hora)), "jornada en curso hoy: con la hora de ahora");
    assert.deepEqual(errores, []);
  } finally {
    await ctx.close();
  }
});

test("diario: lo que no entiende lo dice y no deja guardar nada", async () => {
  const { ctx, insertadas } = await contexto({ frase: "tres bogavantes" });
  try {
    const { pagina, errores } = await abrir(ctx, "/diario");
    await pagina.locator(".dia.hoy").click();
    await pagina.locator(".dictar-capturas").first().click();
    await pagina.locator(".voz-no").waitFor({ timeout: 15000 });
    assert.match(await pagina.textContent(".voz-no"), /tres bogavantes/);
    assert.equal(await pagina.locator(".voz-guardar").count(), 0);
    await pagina.locator(".voz-cancelar").click();
    assert.equal(await pagina.locator(".voz-capturas").first().isHidden(), true);
    assert.equal(insertadas.length, 0);
    assert.deepEqual(errores, []);
  } finally {
    await ctx.close();
  }
});

test("diario: sin reconocimiento de voz en el navegador, no hay botón", async () => {
  const { ctx } = await contexto();
  try {
    await ctx.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; });
    const { pagina, errores } = await abrir(ctx, "/diario");
    await pagina.locator(".dia.hoy").click();
    await pagina.locator(".anadir-captura").first().waitFor({ timeout: 15000 });
    assert.equal(await pagina.locator(".dictar-capturas").count(), 0);
    assert.deepEqual(errores, []);
  } finally {
    await ctx.close();
  }
});
