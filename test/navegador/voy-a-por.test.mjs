// «Hoy voy a por…» (2027-01-01) en un Chromium de verdad, en el móvil, con
// la sesión de mentira de web.mjs. /hoy-especie se contesta aquí con notas
// inventadas: el botón del mapa abre la hoja, la rejilla sale con especies
// de temporada, al elegir una salen los spots ordenados por su mejor hora y
// lo práctico (cebos, talla), y tocar un spot abre su ficha en el mapa.
// Con CAPTURAS_VOY_A_POR=<carpeta> guarda las capturas de pantalla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";

const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: "es-ES",
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" };
const CARPETA = process.env.CAPTURAS_VOY_A_POR || "";
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
// Notas inventadas por spot (las de verdad las calcula /hoy-especie).
const NOTAS = { mundaka: 74, bakio: 68, plentzia: 52, lekeitio: 61, sopelana: 45, getxo: 40 };

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

test("mapa: «Hoy voy a por…» → especie → mejores spots de hoy y su ficha", async () => {
  const ctx = await navegador.newContext(MOVIL);
  await prepararContexto(ctx);
  // El mapa empieza en la costa vasca (como con la base guardada).
  await ctx.addInitScript(() => { try { localStorage.setItem("cv-tabla-centro", JSON.stringify({ lat: 43.42, lon: -2.75 })); } catch (e) {} });
  const pedidas = [];
  await ctx.route(`${ORIGEN}/hoy-especie*`, (route) => {
    const q = new URL(route.request().url()).searchParams;
    pedidas.push(`${q.get("spot")}:${q.get("especie")}`);
    const n = NOTAS[q.get("spot")] ?? 30;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      spot: { slug: q.get("spot"), nombre: q.get("spot")[0].toUpperCase() + q.get("spot").slice(1), elegido: "spot" },
      especie: { slug: q.get("especie"), nombre: "X" },
      indice: { puntuacion: n - 10, nivel: "medio", especie: "X", motivos: [] },
      mejorHora: { dia: "hoy", hora: "07:00", puntuacion: n, nivel: n >= 60 ? "bueno" : "medio" },
    }) });
  });
  try {
    const { pagina, errores } = await abrir(ctx, "/");
    await pagina.evaluate(() => { map.setView([43.42, -2.75], 11); });
    const boton = pagina.locator("#btnVoyAPor");
    await boton.waitFor({ state: "visible", timeout: 20000 });
    await boton.click();
    const rejilla = pagina.locator(".vap-rejilla button");
    await rejilla.first().waitFor({ timeout: 15000 });
    const n = await rejilla.count();
    assert.ok(n >= 3 && n <= 10, `${n} especies`);
    if (CARPETA) await pagina.screenshot({ path: join(CARPETA, "1-rejilla.png") });
    // «Ver todas» y elegir la lubina (con talla mínima de Euskadi).
    await pagina.locator(".vap-todas").click();
    assert.ok(await rejilla.count() > n);
    await pagina.locator('.vap-rejilla button[data-especie="lubina"]').click();
    const spots = pagina.locator(".vap-spot");
    await spots.first().waitFor({ timeout: 15000 });
    assert.equal(await spots.count(), 3);
    const nombres = await pagina.$$eval(".vap-spot .vap-nombre", (xs) => xs.map((x) => x.textContent));
    assert.deepEqual(nombres.slice(0, 2), ["Mundaka", "Bakio"]);
    assert.match(await spots.first().textContent(), /Mejor hora: 07:00 \(74\/100\)/);
    assert.ok(pedidas.length >= 3 && pedidas.every((p) => p.endsWith(":lubina")), pedidas.join(","));
    assert.match(await pagina.textContent(".vap-practico"), /Cebos:/);
    assert.match(await pagina.textContent(".vap-practico"), /Talla mínima:/);
    if (CARPETA) await pagina.screenshot({ path: join(CARPETA, "2-resultado.png") });
    // Tocar un spot: se cierra la hoja y se abre su ficha en el mapa.
    await spots.first().click();
    await pagina.waitForFunction(() => document.getElementById("panel")?.classList.contains("visible"), null, { timeout: 10000 });
    assert.equal(await pagina.locator(".vap-fondo").count(), 0);
    assert.equal((await pagina.textContent("#panelNombre")).trim(), "Mundaka");
    assert.deepEqual(errores, []);
  } finally {
    await ctx.close();
  }
});
