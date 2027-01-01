// Muro del grupo con reacciones (2027-01-01) en un Chromium de verdad, en el
// móvil, con la sesión de mentira de web.mjs y Supabase contestado aquí:
// un grupo con dos capturas compartidas (una de otro miembro, una mía).
//  - con la tabla: 👏 en la del otro (con su contador), se da y se quita, y
//    manda insert/delete con el grupo; en la mía solo el contador.
//  - sin la tabla (PGRST205, migración sin aplicar): el muro sale como antes,
//    sin botones ni errores.
// Con CAPTURAS_MURO=<carpeta> guarda la captura de pantalla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, USUARIO } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: "es-ES" };
const CARPETA = process.env.CAPTURAS_MURO || "";
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
const G = "10000000-0000-4000-8000-000000000001";
const OTRO = "00000000-0000-4000-8000-000000000002";
const CAPTURAS = [
  { id: "30000000-0000-4000-8000-00000000000a", user_id: OTRO, autor_nombre: "Ane", especie: "Lubina", talla_cm: 52, fecha: "2027-01-01", hora: "07:40:00" },
  { id: "30000000-0000-4000-8000-00000000000b", user_id: USUARIO.id, autor_nombre: "Yo", especie: "Sargo", talla_cm: 31, fecha: "2026-12-31", hora: "18:05:00" },
];

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function contexto({ conTabla }) {
  const ctx = await navegador.newContext(MOVIL);
  await prepararContexto(ctx);
  const envios = [];
  await ctx.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return json({});
    if (u.pathname === "/rest/v1/miembros_grupo") {
      return json([{ grupo_id: G, user_id: USUARIO.id, compartir_capturas: true, compartir_capturas_costa: true, compartir_capturas_embarcacion: true, compartir_capturas_submarinismo: true, compartir_ubicaciones: false, compartir_calendario: false, grupos: { id: G, nombre: "Cuadrilla de Bakio" } }]);
    }
    if (u.pathname === "/rest/v1/rpc/obtener_capturas_grupo") return json(CAPTURAS);
    if (u.pathname === "/rest/v1/reacciones_captura_grupo") {
      if (!conTabla) return json({ code: "PGRST205", message: "Could not find the table 'public.reacciones_captura_grupo' in the schema cache" }, 404);
      if (req.method() === "GET") return json([{ captura_id: CAPTURAS[0].id, user_id: OTRO }, { captura_id: CAPTURAS[1].id, user_id: OTRO }]);
      envios.push({ metodo: req.method(), cuerpo: req.postData() ? req.postDataJSON() : null, q: u.search });
      return route.fulfill({ status: 201, headers: { "access-control-allow-origin": "*" }, body: "" });
    }
    return route.fallback();
  });
  return { ctx, envios };
}

test("muro: 👏 en la captura de otro miembro, se da y se quita; en la mía solo el contador", async () => {
  const { ctx, envios } = await contexto({ conTabla: true });
  try {
    const { pagina, errores } = await abrir(ctx, "/grupos");
    const btn = pagina.locator(".reaccion-btn");
    await btn.first().waitFor({ timeout: 20000 });
    assert.equal(await btn.count(), 1);
    assert.equal(await btn.getAttribute("aria-pressed"), "false");
    assert.equal((await btn.textContent()).trim(), "👏 1");
    assert.match(await pagina.textContent(".actividad-compartida"), /👏 1 aplauso/);
    await btn.click();
    await pagina.waitForFunction(() => document.querySelector(".reaccion-btn")?.getAttribute("aria-pressed") === "true");
    assert.equal((await btn.textContent()).trim(), "👏 2");
    if (CARPETA) await pagina.waitForTimeout(2500);
    if (CARPETA) await pagina.locator(".tarjeta-grupo").screenshot({ path: join(CARPETA, "muro-grupo.png") });
    await pagina.waitForFunction(() => !document.querySelector(".reaccion-btn")?.disabled);
    await btn.click();
    await pagina.waitForFunction(() => document.querySelector(".reaccion-btn")?.getAttribute("aria-pressed") === "false");
    await pagina.waitForFunction(() => !document.querySelector(".reaccion-btn")?.disabled);
    assert.deepEqual(envios.map((e) => e.metodo), ["POST", "DELETE"]);
    assert.deepEqual(envios[0].cuerpo, { grupo_id: G, captura_id: CAPTURAS[0].id });
    assert.match(envios[1].q, new RegExp(`grupo_id=eq\\.${G}`));
    assert.match(envios[1].q, new RegExp(`user_id=eq\\.${USUARIO.id}`));
    assert.deepEqual(errores, []);
  } finally {
    await ctx.close();
  }
});

test("muro sin la tabla (migración sin aplicar): las capturas salen igual, sin botones", async () => {
  const { ctx } = await contexto({ conTabla: false });
  try {
    const { pagina, errores } = await abrir(ctx, "/grupos");
    await pagina.waitForFunction(() => /Lubina/.test(document.querySelector(".actividad-compartida")?.textContent || ""), null, { timeout: 20000 });
    assert.equal(await pagina.locator(".reaccion-btn, .reaccion-cuenta").count(), 0);
    assert.match(await pagina.textContent(".actividad-compartida"), /Sargo/);
    assert.deepEqual(errores, []);
  } finally {
    await ctx.close();
  }
});
