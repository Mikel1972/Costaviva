// scripts/vacia-el-mar/captura-og.mjs — imágenes OG (1200×630) de las páginas
// de «Vacía el mar», sacadas de la propia página con el mar a medio vaciar.
// Sin IA ni red: usa el servidor falso de las pruebas del navegador
// (test/navegador/web.mjs) y WebGL por SwiftShader (sin GPU).
//   npm i --no-save --no-package-lock playwright@1.56.1
//   CHROMIUM_PATH=/usr/bin/google-chrome node scripts/vacia-el-mar/captura-og.mjs
import { chromium } from "playwright";
import { join } from "node:path";
import { prepararContexto, ORIGEN, RAIZ } from "../../test/navegador/web.mjs";
import { PAGINAS_VACIA } from "../../functions/_lib/vacia-el-mar.js";

// Nivel de la foto: a medio vaciar, donde se ve lo que cuenta cada zona.
const NIVEL = { kaikoura: 1000, vasco: 850, hauraki: 30, asturias: 1200, tenerife: 1500, "rias-baixas": 600, cantabria: 3700, "cook-strait": 400, nazare: 1500, setubal: 1500, "cap-de-creus": 700 };
const PIE = {
  kaikoura: "What's under the sea off Kaikōura? · costaviva.org",
  vasco: "¿Qué hay bajo la costa vasca? · costaviva.org", hauraki: "What's under the Hauraki Gulf? · costaviva.org",
  asturias: "¿Qué hay bajo el mar de Asturias? · costaviva.org", tenerife: "¿Qué hay bajo el mar de Tenerife? · costaviva.org", "rias-baixas": "¿Qué hay bajo las Rías Baixas? · costaviva.org", cantabria: "¿Qué hay bajo el mar de Cantabria? · costaviva.org", "cook-strait": "What's under Cook Strait? · costaviva.org",
  nazare: "O que há debaixo do mar da Nazaré? · costaviva.org",
  setubal: "O que há debaixo do mar de Sesimbra? · costaviva.org",
  "cap-de-creus": "¿Qué hay bajo el mar del Cap de Creus? · costaviva.org",
};
// Las páginas del espejo de idiomas (2027-01-01) llevan su pie en ogPie.
// SOLO=zona,ruta: solo esas imágenes (las demás no se tocan).
const SOLO = process.env.SOLO ? process.env.SOLO.split(",") : null;

const navegador = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
for (const p of PAGINAS_VACIA.filter((x) => !SOLO || SOLO.includes(x.zona) || SOLO.includes(x.ruta))) {
  const ctx = await navegador.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, locale: p.idioma });
  await prepararContexto(ctx, { conSesion: false });
  const pg = await ctx.newPage();
  await pg.goto(`${ORIGEN}${p.ruta}?m=${NIVEL[p.zona]}`, { waitUntil: "load" });
  await pg.waitForFunction(() => window.__vaciaElMar, null, { timeout: 60000 });
  await pg.addStyleTag({ content: `
    .escena { position: fixed !important; inset: 0 !important; height: auto !important; border-radius: 0 !important; border: 0 !important; z-index: 5; }
    #ayuda, #ver-todo, #completa, #norte { display: none !important; }
    .og-titulo { position: fixed; right: 36px; top: 26px; z-index: 6; text-align: right; font-family: var(--f-titulo); color: var(--sobre-cromo); text-shadow: 0 2px 18px var(--fondo); }
    .og-titulo b { display: block; font-size: 60px; line-height: 1; font-weight: 800; }
    .og-titulo b em { font-style: normal; color: var(--ocre); }
    .og-titulo span { font-family: var(--f-texto); font-size: 22px; font-weight: 700; }` });
  await pg.evaluate(([h1, pie]) => {
    const d = document.createElement("div");
    d.className = "og-titulo";
    d.innerHTML = `<b>${h1}</b><span>${pie}</span>`;
    document.body.appendChild(d);
    window.dispatchEvent(new Event("resize"));
  }, [p.h1, p.ogPie || PIE[p.zona]]);
  await pg.waitForTimeout(4000);
  await pg.screenshot({ path: join(RAIZ, p.og.slice(1)), type: "jpeg", quality: 85 });
  console.log(p.og);
  await ctx.close();
}
await navegador.close();
