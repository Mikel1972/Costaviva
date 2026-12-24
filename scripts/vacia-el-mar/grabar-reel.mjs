// scripts/vacia-el-mar/grabar-reel.mjs — reel vertical (1080×1920, 30 fps)
// de una página «Vacía el mar», fotograma a fotograma (2026-12-12, Mikel:
// «haz el reel»). Sin IA, sin red, no publica nada.
//
// WebGL sin GPU (SwiftShader) va a 2-3 cuadros/s, así que no se graba la
// pantalla: para cada fotograma el guion pone nivel del mar y cámara con
// window.__vaciaElMar (vista, nivel), espera a que no quede nada por cargar
// (pendientes) y hace una captura. Solo la vista 3D a toda la pantalla, sin
// mandos ni textos de la página (los títulos y la música van aparte), y la
// acción en el centro: arriba y abajo quedan ~330 px para títulos.
//
// Uso (playwright como en las pruebas del navegador):
//   CHROMIUM_PATH=/usr/bin/google-chrome node scripts/vacia-el-mar/grabar-reel.mjs <zona> <salida.mp4> [--cuadros 0,90,300] [--patron ciudad-cañon|tipo]
// Con --cuadros solo saca esos PNG (para afinar el guion).
import { chromium } from "playwright";
import { mkdirSync, rmSync, statSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { prepararContexto, ORIGEN } from "../../test/navegador/web.mjs";
import { paginaDeZona } from "../../functions/_lib/vacia-el-mar.js";
import { GUIONES_ZONAS, ZONAS_REEL, guionCiudadCanon, guionTipo } from "./guiones.mjs";
import { REELS_PESCA, guionPesca } from "./pesca.mjs";

const [zona, salida, ...resto] = process.argv.slice(2);
if (!zona || !salida) { console.error("Uso: node scripts/vacia-el-mar/grabar-reel.mjs <zona> <salida.mp4> [--cuadros a,b,c]"); process.exit(1); }
const opcion = (k) => { const i = resto.indexOf(`--${k}`); return i >= 0 ? resto[i + 1] : null; };
const soloCuadros = opcion("cuadros") ? opcion("cuadros").split(",").map(Number) : null;
// --patron ciudad-cañon | tipo: elegir el guion de una zona de ZONAS_REEL a mano
// (2026-12-13). «ciudad-cañon» = storyboard de Mikel para la Nazaré (sobre el
// pueblo → mar adentro por encima → entra por el final del cañón → lo recorre
// → sube al cielo → gira y vuelve el mar); necesita `eje` (cabecera → fondo) y
// `puerto` en la zona. Por defecto, el `patron` de la zona.
const patron = opcion("patron");
// --pesca (2026-12-23, Cap de Creus): el reel con etiquetas de pesca de
// scripts/vacia-el-mar/pesca.mjs (guion, etiquetas y letras de la escena).
const pesca = resto.includes("--pesca") ? REELS_PESCA[zona] : null;
if (resto.includes("--pesca") && !pesca) throw new Error(`Zona sin reel de pesca: ${zona}`);
// 540×960 CSS a densidad 2 = 1080×1920: etiquetas legibles en el móvil.
// VACIA_FPS (p. ej. 6): ensayo rápido del robot en las PR, mismo guion con menos cuadros.
const FPS = Number(process.env.VACIA_FPS) || 30, W = 540, H = 960, ALTO_UTIL = 630, DPR = 2;

const suave = (x) => { x = Math.min(Math.max(x, 0), 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const tramo = (t, a, b) => suave((t - a) / (b - a));
const mezcla = (a, b, k) => a + (b - a) * k;
const mezclaLog = (a, b, k) => Math.exp(mezcla(Math.log(a), Math.log(b), k));

// Guiones: t (s) → { nivel (m), x, y (km, punto mirado), d (km), elev, rumbo (grados) }.
// `vista` es la vista inicial de la página para la franja útil (la mide el script).
const GUIONES = {
  vasco: {
    duracion: 29,
    guion(t, v, D) {
      const fondo = D.min_m;
      const puerto = { x: -33.93, y: -37.43 }, ria = { x: -32.8, y: -38.2 };
      // Eje del cañón de Capbreton (lo más hondo de cada franja), de la cabecera al oeste.
      const eje = [[62, -10], [48, -14.5], [36, -15.5], [24, -16], [12, -13.5], [0, -9], [-12, -6], [-22, -3.5]];
      const largos = [0];
      for (let k = 1; k < eje.length; k++) largos.push(largos[k - 1] + Math.hypot(eje[k][0] - eje[k - 1][0], eje[k][1] - eje[k - 1][1]));
      const enEje = (k) => {
        const L = k * largos[largos.length - 1];
        let n = 1; while (n < eje.length - 1 && largos[n] < L) n++;
        const f = (L - largos[n - 1]) / (largos[n] - largos[n - 1]);
        return [mezcla(eje[n - 1][0], eje[n][0], f), mezcla(eje[n - 1][1], eje[n][1], f)];
      };
      const rumboEn = (k) => { const a = enEje(Math.max(k - 0.08, 0)), b = enEje(Math.min(k + 0.08, 1)); return Math.atan2(-(b[0] - a[0]), b[1] - a[1]) * 180 / Math.PI; };
      let nivel = 0, x = v.x, y = v.y, d = v.d, elev = 55, rumbo = 0;
      // 3-10 s: el mar se vacía.
      nivel = fondo * Math.pow(tramo(t, 3, 10), 2.2);
      // 10-12.5 s: bajar a la cabecera del cañón, mirando al oeste.
      if (t > 10) {
        const k = tramo(t, 10, 12.5);
        x = mezcla(v.x, eje[0][0], k); y = mezcla(v.y, eje[0][1], k);
        d = mezclaLog(v.d, 16, k); elev = mezcla(55, 32, k); rumbo = mezcla(0, rumboEn(0), k);
      }
      // 12.5-18 s: recorrer el cañón hacia el oeste.
      if (t > 12.5) {
        const k = tramo(t, 12.5, 18);
        [x, y] = enEje(k); d = 16; elev = 32; rumbo = rumboEn(k);
      }
      // 18-22.5 s: salir del cañón hacia Bermeo; el mar sube a −60 m.
      if (t > 18) {
        const k = tramo(t, 18, 22.5), fin = eje[eje.length - 1];
        x = mezcla(fin[0], ria.x, k); y = mezcla(fin[1], ria.y, k);
        // Subir por encima y bajar luego: de cerca la rejilla gruesa de la plataforma se ve en facetas.
        d = mezclaLog(16, 6, k) * (1 + 1.6 * Math.sin(Math.PI * k)); elev = mezcla(32, 48, k) + 12 * Math.sin(Math.PI * k); rumbo = mezcla(rumboEn(1), 0, k);
        nivel = mezcla(fondo, -60, tramo(t, 18.5, 22));
      }
      // 22.5-25.3 s: al puerto de Bermeo y separarse un poco.
      if (t > 22.5) {
        const kIn = tramo(t, 22.5, 24.3), kOut = tramo(t, 24.3, 25.3);
        x = mezcla(ria.x, puerto.x, kIn); y = mezcla(ria.y, puerto.y, kIn);
        d = mezclaLog(mezclaLog(6, 1.5, kIn), 2.3, kOut); elev = mezcla(48, 55, kIn); rumbo = 0; nivel = -60;
      }
      // 25.3-29 s: el mar vuelve a llenarse hasta arriba (0 m).
      if (t > 25.3) {
        const kAlto = tramo(t, 25.3, 28.3);
        d = mezclaLog(2.3, 4.5, kAlto); elev = mezcla(55, 64, kAlto); nivel = mezcla(-60, 0, kAlto);
      }
      return { nivel, x, y, d, elev, rumbo };
    },
  },
  hauraki: {
    duracion: 26,
    guion(t, v, D) {
      const fondo = D.min_m;
      // Waiheke y el estrecho de Tamaki; al final, Oneroa y Matiatia de cerca
      // (a menos de 7 km cargan las fotos finas de ~3 m/px).
      const estrecho = { x: -10, y: -17 }, oneroa = { x: -13.4, y: -14.6 };
      let nivel = 0, x = v.x, y = v.y, d = v.d, elev = 55, rumbo = 0;
      const kVac = tramo(t, 3, 11);
      nivel = fondo * Math.pow(kVac, 1.6);
      rumbo = -12 * suave((t - 3) / 8);
      const kVuelo = tramo(t, 11, 18);
      if (t > 11) {
        nivel = mezcla(fondo, -12, tramo(t, 11, 16.5));
        x = mezcla(v.x, estrecho.x, kVuelo); y = mezcla(v.y, estrecho.y, kVuelo);
        d = mezclaLog(v.d, 18, kVuelo); elev = mezcla(55, 50, kVuelo); rumbo = mezcla(-12, 0, kVuelo);
      }
      // 18-22 s: bajar hasta Oneroa y Matiatia (~5,5 km) con el fondo a −12 m.
      if (t > 18) {
        const kIn = tramo(t, 18, 21.6);
        x = mezcla(estrecho.x, oneroa.x, kIn); y = mezcla(estrecho.y, oneroa.y, kIn);
        d = mezclaLog(18, 5.5, kIn); elev = mezcla(50, 56, kIn); rumbo = mezcla(0, 10, kIn); nivel = -12;
      }
      // 22-26 s: el mar vuelve a llenarse hasta arriba (0 m) y la cámara se separa un poco.
      if (t > 22) {
        const kAlto = tramo(t, 22, 25.2);
        x = oneroa.x; y = oneroa.y;
        d = mezclaLog(5.5, 6.6, kAlto); elev = mezcla(56, 60, kAlto); rumbo = 10; nivel = mezcla(-12, 0, kAlto);
      }
      return { nivel, x, y, d, elev, rumbo };
    },
  },
};

// Curva de retención del reel vasco (13/12): la mitad se iba en los 3 s de
// mar quieto del principio. Vasco y Hauraki empiezan ya vaciando (se quitan
// esos 3 s); las zonas nuevas lo llevan en su guion.
for (const z of ["vasco", "hauraki"]) {
  const g = GUIONES[z].guion;
  GUIONES[z] = { ...GUIONES[z], duracion: GUIONES[z].duracion - 3, guion: (t, v, D) => g(t + 3, v, D) };
}
// Zonas nuevas (2026-12-13): guion común de scripts/vacia-el-mar/guiones.mjs.
Object.assign(GUIONES, GUIONES_ZONAS);
if (pesca) GUIONES[zona] = guionPesca(zona);
else if (patron && ZONAS_REEL[zona]) GUIONES[zona] = /^ciudad-ca[nñ]on$/.test(patron) ? guionCiudadCanon(ZONAS_REEL[zona]) : guionTipo(ZONAS_REEL[zona]);
const G = GUIONES[zona], pagina = paginaDeZona(zona);
if (!G || !pagina) throw new Error(`Zona sin guion: ${zona}`);
const carpeta = join(dirname(salida), `cuadros-${zona}`);
// SEGUIR=1 reanuda: conserva los cuadros ya capturados.
if (existsSync(carpeta) && !process.env.SEGUIR) rmSync(carpeta, { recursive: true });
mkdirSync(carpeta, { recursive: true });

const navegador = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
// Primero con la franja útil (540×630 CSS = 1080×1260) para que la página calcule su vista
// inicial ahí; luego a 1080×1920: la misma vista deja libres arriba y abajo.
const ctx = await navegador.newContext({ viewport: { width: W, height: ALTO_UTIL }, deviceScaleFactor: DPR, reducedMotion: "reduce", locale: pagina.idioma });
await prepararContexto(ctx, { conSesion: false });
const p = await ctx.newPage();
// Etiqueta solo del reel (`farol` de la zona en guiones.mjs, p. ej. «Farol da
// Nazaré»): se añade al JSON de la zona SOLO en esta grabación; la página
// pública no cambia. Con `desde` (s) no sale antes de ese momento.
// `marcas` (Kaikōura v4, 18/12): más etiquetas solo del reel, con `sub`
// (profundidades del fondo del cañón, de los datos) y `desde`/`hasta`.
const Zr = pesca || ZONAS_REEL[zona];
const farol = Zr?.farol;
const marcas = [...(farol ? [{ ...farol, sub: null, tipo: "pueblo" }] : []), ...[...(Zr?.marcas || []), ...(Zr?.carteles || [])].map((m) => ({ tipo: "rasgo", ...m }))];
// `carteles` (Cap de Creus, 24/12): etiquetas del reel que no son de pesca (el nombre del cañón, en otro color: `tipo` = clase CSS).
// `ocultar` (Asturias v2, 20/12): etiquetas de la página que no salen en el reel.
const ocultar = Zr?.ocultar || [];
if (marcas.length || ocultar.length) {
  const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  await p.route(`**/assets/vacia-el-mar/zonas/${zona}.json*`, (route) => {
    const Dz = JSON.parse(readFileSync(join(RAIZ, "assets/vacia-el-mar/zonas", `${zona}.json`), "utf8"));
    Dz.etiquetas = Dz.etiquetas.filter((e) => !ocultar.includes(e.texto));
    for (const m of marcas) Dz.etiquetas.unshift({ texto: m.texto, sub: m.sub ?? null, tipo: m.tipo, x: m.x, y: m.y, alt_m: m.alt_m ?? 0 });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(Dz) });
  });
}
// Letras de la escena del reel de pesca: antes de que la página mida las
// etiquetas (las mide una vez, al crearlas, tras bajar el JSON de la zona).
if (pesca?.css) await p.addInitScript((css) => document.addEventListener("DOMContentLoaded", () => {
  const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
}), pesca.css);
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
await p.goto(`${ORIGEN}${pagina.ruta}?grabar=1`, { waitUntil: "load" });
await p.waitForFunction(() => window.__vaciaElMar?.vista, null, { timeout: 60000 });
await p.addStyleTag({ content: `
  html, body { overflow: hidden !important; background: var(--fondo) !important; }
  body > *:not(main), main > *:not(.escena) { display: none !important; }
  .escena { position: fixed !important; inset: 0 !important; height: auto !important; border: 0 !important; border-radius: 0 !important; }
  .nivel-cifra, #ver-todo, #completa, #norte, .ayuda, #pista, .cargando, #sin-webgl { display: none !important; }
  .et { transition: none !important; }` });
// Guiones nuevos: el contador «NIVEL DEL MAR» de la página abajo, grande (la cifra que cambia).
if (G.contador) await p.addStyleTag({ content: `
  .nivel-cifra { display: block !important; left: 0 !important; right: 0 !important; top: auto !important; bottom: 62px !important; text-align: center; }
  .nivel-cifra .rotulo { font-size: 15px !important; }
  .nivel-cifra output { font-size: 52px !important; }` });
await p.evaluate(() => window.dispatchEvent(new Event("resize")));
await p.waitForTimeout(1500);
const inicial = await p.evaluate(() => window.__vaciaElMar.camara());
const v = { x: inicial.objetivo[0], y: -inicial.objetivo[2], d: inicial.d };
// sin-timeout: es un fichero local servido por el servidor falso de la prueba, dentro del navegador.
const D = await p.evaluate((u) => fetch(u).then((r) => r.json()), `/assets/vacia-el-mar/zonas/${zona}.json`);
await p.setViewportSize({ width: W, height: H });
// Mar opaco: el fondo solo se ve cuando sale del agua.
await p.evaluate(() => window.__vaciaElMar.opaco(1));
await p.waitForTimeout(1000);

const total = Math.round(G.duracion * FPS);
const lista = soloCuadros || Array.from({ length: total }, (_, i) => i);
const t0 = Date.now();
for (const i of lista) {
  if (process.env.SEGUIR && !soloCuadros && existsSync(join(carpeta, `f${String(i).padStart(4, "0")}.png`))) continue;
  const e = G.guion(i / FPS, v, D);
  await p.evaluate((e) => { window.__vaciaElMar.nivel(e.nivel); window.__vaciaElMar.vista(e.x, e.y, e.d, e.elev, e.rumbo, e.z ?? 0); if (e.luz) { window.__vaciaElMar.luz(...e.luz); window.__vaciaElMar.realce(e.realce > 0.01 ? e.realce : null); } if (e.color) window.__vaciaElMar.color(e.color); }, e);
  const ahora = i / FPS, conTiempo = marcas.filter((m) => m.desde !== undefined || m.hasta !== undefined);
  if (conTiempo.length) await p.evaluate((lista) => {
    for (const el of document.querySelectorAll(".et")) { const m = lista.find(([texto]) => el.querySelector(".txt")?.firstChild?.textContent === texto); if (m) el.style.visibility = m[1] ? "" : "hidden"; }
  }, conTiempo.map((m) => [m.texto, ahora >= (m.desde ?? 0) && ahora < (m.hasta ?? Infinity)]));
  // Reel de pesca (23/12, Mikel: «los carteles deben hacer algo para que se
  // vean»): cada cartel entra grande (×1,6) y se encoge con un rebote suave a
  // su tamaño en ~0,45 s; el punto de anclaje late a la vez.
  if (pesca) await p.evaluate(([lista, ahora]) => {
    window.__vaciaElMar.cuadro();   // coloca los carteles de este fotograma antes de mirar sus bordes
    for (const el of document.querySelectorAll(".et")) {
      const m = lista.find(([texto]) => el.querySelector(".txt")?.firstChild?.textContent === texto);
      if (!m) continue;
      const k = (ahora - m[1]) / 0.45, txt = el.querySelector(".txt"), punto = el.querySelector(".punto");
      const dentro = k >= 0 && k < 1;
      // Crece desde el borde que no se sale de la pantalla (medido a su tamaño).
      txt.style.scale = "";
      const r = txt.getBoundingClientRect(), W = window.innerWidth;
      // El del nombre del cañón (`canon`) crece hacia abajo: arriba está el gancho.
      const v = el.classList.contains("canon") ? "0%" : "100%";
      txt.style.transformOrigin = r.left < 0.3 * r.width ? `0% ${v}` : W - r.right < 0.3 * r.width ? `100% ${v}` : `50% ${v}`;
      // El del fotograma 0 (con el gancho) ya sale a su tamaño: solo late el punto.
      txt.style.scale = dentro && m[1] > 0 ? String(1 + 0.6 * Math.exp(-5 * k) * Math.cos(7 * k)) : "";
      punto.style.scale = dentro ? String(1 + 1.6 * Math.sin(Math.PI * k)) : "";
    }
  }, [marcas.filter((m) => m.desde !== undefined).map((m) => [m.texto, m.desde]), ahora]);
  // Reel de pesca: sin ninguna etiqueta durante el cierre (no se cruzan con sus letras).
  if (pesca) await p.evaluate((fuera) => { document.getElementById("etiquetas").style.visibility = fuera ? "hidden" : ""; }, ahora >= pesca.tiempos.cierre[0]);
  // Que cargue lo que haga falta (teselas y fotos) antes de capturar.
  const limite = Date.now() + 30000;
  await p.waitForTimeout(260);
  while (Date.now() < limite && (await p.evaluate(() => window.__vaciaElMar.pendientes())) > 0) await p.waitForTimeout(150);
  await p.evaluate(() => window.__vaciaElMar.cuadro());
  await p.screenshot({ path: join(carpeta, `f${String(i).padStart(4, "0")}.png`), timeout: 120000 });
  if (i % 30 === 0) console.log(`cuadro ${i}/${total} (${Math.round((Date.now() - t0) / 1000)} s)`);
}
await navegador.close();
if (errores.length) console.warn("errores de la página:", errores);
if (soloCuadros) { console.log(`PNG en ${carpeta}`); process.exit(0); }

// H.264 Main, yuv420p, faststart, sin audio; si pasa de 15 MB, más compresión.
for (const crf of [20, 23, 26, 29]) {
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", join(carpeta, "f%04d.png"),
    "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p", "-preset", "slow", "-crf", String(crf), "-movflags", "+faststart", "-an", salida]);
  const mb = statSync(salida).size / 1e6;
  console.log(`${salida}: ${mb.toFixed(1)} MB (crf ${crf})`);
  if (mb <= 15) break;
}
// Hoja de contactos: 8 fotogramas repartidos.
const elegidos = Array.from({ length: 8 }, (_, k) => Math.round(k * (total - 1) / 7));
execFileSync("ffmpeg", ["-v", "error", "-y", ...elegidos.flatMap((n) => ["-i", join(carpeta, `f${String(n).padStart(4, "0")}.png`)]),
  "-filter_complex", `${elegidos.map((_, k) => `[${k}:v]scale=270:480[s${k}]`).join(";")};${elegidos.map((_, k) => `[s${k}]`).join("")}xstack=inputs=8:layout=0_0|w0_0|w0+w1_0|w0+w1+w2_0|0_h0|w0_h0|w0+w1_h0|w0+w1+w2_h0`,
  salida.replace(/\.mp4$/, "-contactos.png")]);
console.log(salida.replace(/\.mp4$/, "-contactos.png"));
