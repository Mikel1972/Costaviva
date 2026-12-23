// scripts/vacia-el-mar/montar-reel.mjs — rótulos, cierre y música de un reel
// «Vacía el mar» grabado con grabar-reel.mjs (2026-12-13). Sin IA, sin red,
// no publica nada. Antes se hacía a mano (rótulos de Playwright y música
// sintetizada); ahora lo usa también el robot de reels (formato `vacia`).
//
// Rótulos (guiones.mjs → rotulos()): pregunta con el sitio, «Vaciamos el
// mar…», el rasgo con su profundidad real, el puerto con el nivel del mar del
// guion y «…y vuelve el mar»; cierre de 2 s «Mira cuándo hay buena mar en tu
// spot · 14 días gratis · costaviva.org» (desde el 2026-12-18). Música original
// (scripts/marketing/reels-datos/musica.py). Letras grandes: el público real
// tiene 45-64 años (CLAUDE.md, «Lecciones de los reels»).
//
// Desde el 17/12 (reel de Cantabria v4, borrado por Mikel: el fotograma 0 y
// la portada eran mar azul sin texto): se recorta el principio de la grabación
// (RECORTE_INICIO o `recorteInicio` de la zona, `--recorte s` a mano) para
// que el primer fotograma ya enseñe el fondo, el gancho está entero desde el
// fotograma 0 sin fundido de entrada, y se escribe la portada (`portadaMs`,
// para el PIEZA) en la consola. Ver guiones.mjs (rotulosMontados, portadaMs).
//
//   CHROMIUM_PATH=/usr/bin/google-chrome node scripts/vacia-el-mar/montar-reel.mjs <zona> <mudo.mp4> <salida.mp4> [--hoja h.jpg] [--semilla n] [--recorte s]
import { chromium } from "playwright";
import { readFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { paginaDeZona } from "../../functions/_lib/vacia-el-mar.js";
import { rotulos, rotulosMontados, recorteDe, portadaMs } from "./guiones.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [zona, mudo, salida, ...resto] = process.argv.slice(2);
if (!zona || !mudo || !salida) { console.error("Uso: node scripts/vacia-el-mar/montar-reel.mjs <zona> <mudo.mp4> <salida.mp4> [--hoja h.jpg] [--semilla n]"); process.exit(1); }
const opcion = (k) => { const i = resto.indexOf(`--${k}`); return i >= 0 ? resto[i + 1] : null; };
const hoja = opcion("hoja") || salida.replace(/\.mp4$/, "-hoja.jpg");
const semilla = Number(opcion("semilla") || 0);
const recorte = opcion("recorte") != null ? Number(opcion("recorte")) : recorteDe(zona);
// Cierre de 2 s: en el reel vasco la retención caía en el cierre (13/12).
const CIERRE = 2, FUNDIDO = 0.25;

const pagina = paginaDeZona(zona);
const D = JSON.parse(readFileSync(join(RAIZ, "assets/vacia-el-mar/zonas", `${zona}.json`), "utf8"));
const R0 = rotulos(zona, D, pagina.ruta);
const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mudo], { encoding: "utf8" })) - recorte;
const R = { ...R0, rotulos: rotulosMontados(R0.rotulos, recorte, dur) };
const portada = portadaMs(zona) + Math.round((recorteDe(zona) - recorte) * 1000);
const fuente = (f) => `data:font/woff2;base64,${readFileSync(join(RAIZ, "assets/fonts", f)).toString("base64")}`;
const css = `
@font-face{font-family:F;src:url(${fuente("Fraunces-latin.woff2")}) format('woff2');font-weight:100 900}
@font-face{font-family:F;src:url(${fuente("Fraunces-latin-ext.woff2")}) format('woff2');font-weight:100 900;unicode-range:U+0100-024F,U+2010-2212}
@font-face{font-family:A;src:url(${fuente("Atkinson-700-latin.woff2")}) format('woff2');font-weight:700}
body{margin:0;width:1080px;height:1920px;background:transparent;position:relative;font-family:A;font-weight:700}
.c{position:absolute;left:60px;right:60px;text-align:center;color:#fff;text-shadow:0 4px 18px rgba(0,0,0,.75),0 0 3px rgba(0,0,0,.6)}
.t{font-family:F;font-weight:800;font-size:74px;line-height:1.08;top:120px}
.s{font-size:50px;line-height:1.25}
.o{color:#F2AE00}
.banda{position:absolute;left:0;right:0;top:0;height:470px;background:linear-gradient(#060C26 0%,rgba(6,12,38,.9) 66%,rgba(6,12,38,0) 100%)}
.cta{background:#0F2A8F;width:1080px;height:1920px;position:absolute;inset:0}`;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/&lt;br&gt;/g, "<br>");
// Banda oscura arriba: las etiquetas del 3D no se cruzan con el rótulo.
const htmlRotulo = (r) => `<div class="banda"></div><div class="c t">${esc(r.texto)}${r.sub ? `<div class="o" style="font-family:A;font-size:50px;margin-top:18px">${esc(r.sub)}</div>` : ""}</div>`;
const c = R.cierre;
// Cierre (2026-12-18): «Mira cuándo hay buena mar en tu spot · 14 días gratis
// · costaviva.org», legible en 2 s (antes «Ahora tú · Vacía el mar en 3D»).
// Desde el 2026-12-23, «Enlace en la bio · 14 días gratis, sin tarjeta · costaviva.org».
const htmlCierre = `<div class="cta"></div>
<div class="c t" style="top:560px;font-size:120px">${esc(c.grande)}<br><span class="o">${esc(c.ocre)}</span></div>
<div class="c s" style="top:1010px;font-size:46px;left:160px;right:160px;padding:26px 20px;border:4px solid #F2AE00;border-radius:28px;color:#F2AE00;text-shadow:none">${esc(c.prueba)}</div>
<div class="c t" style="top:1240px;font-size:76px">${esc(c.web)}</div>`;

const tmp = join(tmpdir(), `montar-${zona}-${process.pid}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const nav = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const pg = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
const pngs = [];
for (const [i, h] of [...R.rotulos.map(htmlRotulo), htmlCierre].entries()) {
  await pg.setContent(`<html><head><style>${css}</style></head><body>${h}</body></html>`);
  await pg.evaluate(() => document.fonts.ready);
  const f = join(tmp, `r${i}.png`);
  await pg.screenshot({ path: f, omitBackground: true });
  pngs.push(f);
}
await nav.close();

const total = dur + CIERRE;
const wav = join(tmp, "musica.wav");
// ACE-Step (2026-12-23): pista propia del reel, más cinematográfica; id = nombre del MP4.
// Funde bajo el cierre; si ACE-Step no puede, musica.py usa la sintetizada.
execFileSync(process.env.PYTHON || "python3", ["-I", join(RAIZ, "scripts/marketing/reels-datos/musica.py"), wav, String(Math.ceil(total + 1)), String(semilla),
  "--reel", basename(salida).replace(/\.mp4$/, ""), "--animo", "vacia", "--cierre", String(Math.ceil(total + 1) - total + CIERRE)], { stdio: "inherit" });

// Rótulos encima del vídeo, con fundido; luego el cierre y la música.
const filtros = [];
let previo = "[0:v]";
R.rotulos.forEach((r, i) => {
  // El gancho (fijo) entra sin fundido, entero desde el fotograma 0 hasta su
  // `hasta` (3 s como mínimo), y se funde después, encima de la entrada del
  // siguiente rótulo (Asturias 18/12: con el fundido dentro, a 2,9 s ya se
  // veía medio transparente).
  const a = r.desde, b = Math.min(r.fijo ? r.hasta + FUNDIDO : r.hasta, dur);
  filtros.push(`[${i + 1}:v]format=rgba,${r.fijo ? "" : `fade=t=in:st=${a}:d=${FUNDIDO}:alpha=1,`}fade=t=out:st=${(b - FUNDIDO).toFixed(2)}:d=${FUNDIDO}:alpha=1[o${i}]`);
  filtros.push(`${previo}[o${i}]overlay=0:0:enable='between(t,${a},${b})'[v${i}]`);
  previo = `[v${i}]`;
});
const nC = R.rotulos.length + 1;
filtros.push(`${previo}fps=30,format=yuv420p,setsar=1[vid]`);
filtros.push(`[${nC}:v]fps=30,format=yuv420p,setsar=1,trim=duration=${CIERRE},fade=t=in:st=0:d=0.25[cie]`);
filtros.push(`[vid][cie]concat=n=2:v=1:a=0[todo]`);
filtros.push(`[${nC + 1}:a]atrim=0:${total.toFixed(2)},afade=t=out:st=${(total - 2).toFixed(2)}:d=2[aud]`);
const entradas = [...(recorte > 0 ? ["-ss", String(recorte)] : []), "-i", mudo, ...R.rotulos.flatMap((_, i) => ["-loop", "1", "-t", String(dur), "-i", pngs[i]]), "-loop", "1", "-t", String(CIERRE), "-i", pngs.at(-1), "-i", wav];
for (const crf of [20, 23, 26, 29]) {
  execFileSync("ffmpeg", ["-v", "error", "-y", ...entradas, "-filter_complex", filtros.join(";"), "-map", "[todo]", "-map", "[aud]",
    "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-preset", "slow", "-crf", String(crf), "-r", "30",
    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", salida]);
  const mb = statSync(salida).size / 1e6;
  console.log(`${salida}: ${mb.toFixed(1)} MB (crf ${crf}), ${total.toFixed(1)} s`);
  if (mb <= 15) break;
}
// Hoja de contactos: el primer fotograma (con el gancho), la portada, un
// fotograma en medio de cada rótulo siguiente y el cierre (8 como mucho).
const medios = R.rotulos.slice(1).map((r) => (r.desde + Math.min(r.hasta, dur)) / 2);
const tiempos = [0, portada / 1000, ...medios.slice(0, 5), dur + CIERRE / 2].sort((a, b) => a - b);
console.log(`portadaMs: ${portada} (recorte ${recorte} s)`);
const marcos = tiempos.map((t, i) => { const f = join(tmp, `h${i}.jpg`); execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(2), "-i", salida, "-frames:v", "1", "-vf", "scale=270:480", f]); return f; });
execFileSync("ffmpeg", ["-v", "error", "-y", ...marcos.flatMap((f) => ["-i", f]), "-filter_complex",
  `${marcos.map((_, k) => `[${k}:v]`).join("")}xstack=inputs=${marcos.length}:layout=${"0_0|w0_0|w0+w1_0|w0+w1+w2_0|0_h0|w0_h0|w0+w1_h0|w0+w1+w2_h0".split("|").slice(0, marcos.length).join("|")}:fill=black`, "-q:v", "4", hoja]);
console.log(hoja);
rmSync(tmp, { recursive: true, force: true });
