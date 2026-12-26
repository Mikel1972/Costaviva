// test/navegador/admin-resumen.test.mjs — cuadro de números de arriba de
// admin.html (2026-12-17) en un Chromium de verdad y en móvil, con un admin de
// mentira y recuentos INVENTADOS en /admin-resumen. Nada sale hacia
// producción. Con CAPTURA_ADMIN_KPI=<png> guarda una captura del móvil.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { prepararContexto, abrir, ORIGEN } from "./web.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const RESUMEN = { pagan: 3, pagaron_alguna_vez: 4, altas_vivas: 12, altas_hoy: 2, altas_7d: 7, no_pasan_a_pago: 25, no_pasan_a_pago_7d: 4, bajas: 1, bajas_7d: 0,
  fin_prueba: { estado: "ok", total: 20, pagan: 2, gratis: 9, rechazan: 6, pendientes: 3, dias_decidir: 30,
    detalle: { gratis_spot: 5, gratis_uso: 4, rechazan_baja: 2, rechazan_inactivas: 4 },
    semanas: [{ desde: "2026-12-21", total: 4, pagan: 1, gratis: 1, rechazan: 0, pendientes: 2 }, { desde: "2026-12-14", total: 3, pagan: 0, gratis: 2, rechazan: 0, pendientes: 1 }] } };

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function preparar(resumen) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  await ctx.route(`${ORIGEN}/admin-resumen`, (r) => (resumen
    ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(resumen) })
    : r.fulfill({ status: 502, contentType: "application/json", body: "{}" })));
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    const json = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(body) });
    if (route.request().method() === "OPTIONS") return json({});
    if (p === "/rest/v1/rpc/es_admin") return json(true);
    if (p.startsWith("/rest/v1/")) return json([]);
    return json({});
  });
  return ctx;
}

test("móvil: el cuadro de números sale lo primero del panel de admin", async () => {
  const ctx = await preparar(RESUMEN);
  const { pagina, errores } = await abrir(ctx, "/admin");
  await pagina.waitForFunction(() => document.getElementById("kpiAltas")?.textContent === "12", null, { timeout: 30000 });
  assert.equal(await pagina.textContent("#kpiPagan"), "3");
  assert.equal(await pagina.textContent("#kpiNoPasan"), "25");
  assert.equal(await pagina.textContent("#kpiBajas"), "1");
  assert.match(await pagina.textContent("#kpiAltasSub"), /2 hoy · 7 en 7 días/);
  // «Fin de prueba: qué hacen» (2026-12-26).
  assert.equal(await pagina.textContent("#fpGratis"), "9");
  assert.match(await pagina.textContent("#fpGratisSub"), /45 % · 5 con spot, 4 usándola/);
  assert.match(await pagina.textContent("#fpRechazanSub"), /30 % · 2 de baja, 4 sin entrar/);
  assert.equal(await pagina.locator("#fpSemanas tr").count(), 2);
  assert.match(await pagina.textContent("#fpSemanas tr"), /21\/12/);
  // Arriba del todo: visible sin desplazar y por encima de las invitaciones.
  const caja = await pagina.locator("#kpisAdmin").boundingBox();
  const inv = await pagina.locator("#btnInvitar").boundingBox();
  assert.ok(caja.y + caja.height <= 844 && caja.y < inv.y, "el cuadro se ve al abrir, antes que lo demás");
  assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), 390, "sin desplazamiento horizontal");
  await pagina.waitForFunction(() => !document.getElementById("comprobandoAcceso"), null, { timeout: 10000 });
  if (process.env.CAPTURA_ADMIN_KPI) await pagina.screenshot({ path: process.env.CAPTURA_ADMIN_KPI });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: si /admin-resumen falla, guiones y el panel sigue", async () => {
  const ctx = await preparar(null);
  const { pagina, errores } = await abrir(ctx, "/admin");
  await pagina.waitForFunction(() => document.getElementById("kpiPagan")?.textContent === "—", null, { timeout: 30000 });
  assert.equal(await pagina.textContent("#kpiBajas"), "—");
  assert.equal(await pagina.textContent("#fpPagan"), "—");
  assert.ok(await pagina.locator("#zonaContenido").isVisible());
  assert.deepEqual(errores, []);
  await ctx.close();
});
