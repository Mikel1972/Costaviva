// scripts/vacia-el-mar/captura-og.mjs — imagen OG de /vacia-el-mar (1200×630)
// sacada de la propia página, con el mar a medio vaciar. Sin IA ni red: usa
// el servidor falso de las pruebas del navegador (test/navegador/web.mjs) y
// WebGL por SwiftShader (sin GPU).
//   npm i --no-save --no-package-lock playwright@1.56.1
//   CHROMIUM_PATH=/usr/bin/google-chrome node scripts/vacia-el-mar/captura-og.mjs
import { chromium } from "playwright";
import { join } from "node:path";
import { prepararContexto, ORIGEN, RAIZ } from "../../test/navegador/web.mjs";

const navegador = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const ctx = await navegador.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, locale: "es-ES" });
await prepararContexto(ctx, { conSesion: false });
const p = await ctx.newPage();
await p.goto(`${ORIGEN}/vacia-el-mar?m=850`, { waitUntil: "load" });
await p.waitForFunction(() => window.__vaciaElMar, null, { timeout: 60000 });
await p.addStyleTag({ content: `
  .escena { position: fixed !important; inset: 0 !important; height: auto !important; border-radius: 0 !important; border: 0 !important; z-index: 5; }
  #ayuda, #ver-todo { display: none !important; }
  .og-titulo { position: fixed; right: 36px; bottom: 30px; z-index: 6; text-align: right; font-family: var(--f-titulo); color: var(--sobre-cromo); text-shadow: 0 2px 18px var(--fondo); }
  .og-titulo b { display: block; font-size: 64px; line-height: 1; font-weight: 800; }
  .og-titulo b em { font-style: normal; color: var(--ocre); }
  .og-titulo span { font-family: var(--f-texto); font-size: 22px; font-weight: 700; }` });
await p.evaluate(() => {
  const d = document.createElement("div");
  d.className = "og-titulo";
  d.innerHTML = "<b>Vacía <em>el mar</em></b><span>¿Qué hay bajo la costa vasca? · costaviva.org</span>";
  document.body.appendChild(d);
  window.dispatchEvent(new Event("resize"));
});
await p.waitForTimeout(3000);
await p.screenshot({ path: join(RAIZ, "assets/og/vacia-el-mar.jpg"), type: "jpeg", quality: 85 });
await navegador.close();
console.log("assets/og/vacia-el-mar.jpg");
