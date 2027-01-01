// test/navegador/admin-solo.test.mjs — el panel de administrador no le
// aparece a nadie más (2027-01-01, Mikel: «solo soy yo. Asegúrate que no le
// aparece a nadie»). Chromium de verdad, usuario con sesión que NO es admin
// (es_admin() da false): /admin y /etiquetar-olas lo mandan a la portada sin
// pedir ninguna RPC ni Function de admin; con es_admin() true, se queda.
// Nada sale hacia producción (test/navegador/web.mjs).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { prepararContexto, abrir } from "./web.mjs";

const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function contexto(admin) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx, { conSesion: true, admin });
  const pedidas = [];
  ctx.on("request", (r) => {
    const u = new URL(r.url());
    if (/\/rest\/v1\/rpc\/admin_/.test(u.pathname) || /^\/admin-/.test(u.pathname) || u.pathname.startsWith("/rest/v1/oleaje_")) pedidas.push(u.pathname);
  });
  return { ctx, pedidas };
}

for (const ruta of ["/admin", "/etiquetar-olas"]) {
  test(`${ruta}: quien no es admin vuelve a la portada sin pedir nada de admin`, async () => {
    const { ctx, pedidas } = await contexto(false);
    const { pagina, errores } = await abrir(ctx, ruta);
    await pagina.waitForURL((u) => u.pathname === "/", { timeout: 15000 });
    await pagina.waitForTimeout(500);
    assert.deepEqual(pedidas, [], "ninguna RPC ni Function de admin");
    assert.deepEqual(errores, []);
    await ctx.close();
  });
}

// Que el administrador se queda en el panel ya lo prueba admin-resumen.test.mjs.

test("portada: a quien no es admin no le sale el enlace al panel", async () => {
  const { ctx } = await contexto(false);
  const { pagina } = await abrir(ctx, "/");
  await pagina.waitForTimeout(2500);
  assert.equal(await pagina.locator("#enlaceAdmin").isVisible(), false);
  assert.equal(new URL(pagina.url()).pathname, "/");
  await ctx.close();
});
