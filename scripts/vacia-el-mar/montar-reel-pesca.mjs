// scripts/vacia-el-mar/montar-reel-pesca.mjs — gancho, pastilla, resumen,
// cierre y música de un reel «Vacía el mar» con pesca (pesca.mjs), grabado con
// `grabar-reel.mjs <zona> mudo.mp4 --pesca` (2026-12-23, Cap de Creus). Sin
// IA, sin red, no publica nada.
//
// Distinto de montar-reel.mjs (reels sin pesca) en lo que pidió Mikel:
//   - el gancho entero en el fotograma 0, sin fundido, y DENTRO de la zona
//     central (recorte 3:4 de la cuadrícula del perfil: filas 240-1680 de
//     1920): arriba desde 280 px, no desde 120;
//   - la pastilla «Mándaselo a quien pesca contigo» de 2 a 5 s, abajo, justo
//     encima del contador (Mikel: en medio «no deja ver»), dentro del 3:4;
//   - el cierre (≤ 2 s) va ENCIMA del relieve, que sigue moviéndose debajo:
//     ningún fotograma quieto (lección del reel del sargo);
//   - sin recorte del principio: el guion ya empieza con el mar a −20 m.
// Música: como montar-reel.mjs, musica.py con ACE-Step (una pista propia por
// reel, id = nombre del MP4, ánimo «vacia», fundido bajo el cierre; si ACE-Step
// no está, la sintetizada con `--semilla`), o una pista ya hecha con
// `--musica pista.wav`. Dice de dónde salió (para el aviso del texto).
//
//   CHROMIUM_PATH=/usr/bin/google-chrome node scripts/vacia-el-mar/montar-reel-pesca.mjs <zona> <mudo.mp4> <salida.mp4> [--hoja h.jpg] [--semilla n] [--musica pista.wav]
import { chromium } from "playwright";
import { readFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { REELS_PESCA, portadaPescaMs } from "./pesca.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [zona, mudo, salida, ...resto] = process.argv.slice(2);
const c = REELS_PESCA[zona];
if (!c || !mudo || !salida) { console.error("Uso: node scripts/vacia-el-mar/montar-reel-pesca.mjs <zona> <mudo.mp4> <salida.mp4> [--hoja h.jpg] [--semilla n] [--musica pista.wav]"); process.exit(1); }
const opcion = (k) => { const i = resto.indexOf(`--${k}`); return i >= 0 ? resto[i + 1] : null; };
const hoja = opcion("hoja") || salida.replace(/\.mp4$/, "-hoja.jpg");
const semilla = Number(opcion("semilla") || 0);
const T = c.tiempos, FUNDIDO = 0.25;
const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mudo], { encoding: "utf8" }));
if (Math.abs(dur - T.duracion) > 0.1) throw new Error(`la grabación dura ${dur} s y el guion ${T.duracion} s`);

const fuente = (f) => `data:font/woff2;base64,${readFileSync(join(RAIZ, "assets/fonts", f)).toString("base64")}`;
const css = `
@font-face{font-family:F;src:url(${fuente("Fraunces-latin.woff2")}) format('woff2');font-weight:100 900}
@font-face{font-family:F;src:url(${fuente("Fraunces-latin-ext.woff2")}) format('woff2');font-weight:100 900;unicode-range:U+0100-024F,U+2010-2212}
@font-face{font-family:A;src:url(${fuente("Atkinson-700-latin.woff2")}) format('woff2');font-weight:700}
@font-face{font-family:A;src:url(${fuente("Atkinson-700-latin-ext.woff2")}) format('woff2');font-weight:700;unicode-range:U+0100-024F,U+2010-2212}
body{margin:0;width:1080px;height:1920px;background:transparent;position:relative;font-family:A;font-weight:700}
.c{position:absolute;left:70px;right:70px;text-align:center;color:#fff;text-shadow:0 4px 18px rgba(0,0,0,.75),0 0 3px rgba(0,0,0,.6)}
.t{font-family:F;font-weight:800;font-size:72px;line-height:1.08;top:280px}
.o{color:#F2AE00;font-family:A;font-size:48px;margin-top:20px}
.banda{position:absolute;left:0;right:0;top:0;height:720px;background:linear-gradient(#060C26 0%,rgba(6,12,38,.92) 62%,rgba(6,12,38,0) 100%)}
.pastilla{position:absolute;left:50%;top:1530px;transform:translateX(-50%);white-space:nowrap;background:#F2AE00;color:#060C26;font-size:46px;padding:22px 40px;border-radius:999px;box-shadow:0 8px 30px rgba(0,0,0,.45)}
.velo{position:absolute;inset:0;background:rgba(6,12,38,.7)}`;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/&lt;br&gt;/g, "<br>");
// El gancho, partido a mano en tres líneas (la frase exacta de Mikel).
const gancho = c.ganchoBr || c.gancho.replace(/^(Vaciamos el mar en el) (Cap de Creus:) (dónde) (buscar los peces)$/, "$1<br>$2 $3<br>$4");
const capas = [
  { nombre: "gancho", desde: T.gancho[0], hasta: T.gancho[1], fijo: true, html: `<div class="banda"></div><div class="c t">${esc(gancho)}<div class="o">${esc(c.ganchoSub)}</div></div>` },
  { nombre: "pastilla", desde: T.pastilla[0], hasta: T.pastilla[1], html: `<div class="pastilla"${c.pastillaTop ? ` style="top:${c.pastillaTop}px"` : ""}>${esc(c.pastilla)}</div>` },
  { nombre: "resumen", desde: T.resumen[0], hasta: T.resumen[1], html: `<div class="banda"></div><div class="c t">${esc(c.resumenBr || c.resumen.replace(", sepia,", ", sepia,<br>"))}<div class="o">${esc(c.resumenSub)}</div></div>` },
  // «…y vuelve el mar» (Cap de Creus v4, como el reel vasco), si la zona lo lleva.
  ...(T.vuelve ? [{ nombre: "vuelve", desde: T.vuelve[0], hasta: T.vuelve[1], html: `<div class="banda"></div><div class="c t">${esc(c.vuelve)}${c.vuelveSub ? `<div class="o">${esc(c.vuelveSub)}</div>` : ""}</div>` }] : []),
  { nombre: "cierre", desde: T.cierre[0], hasta: T.cierre[1], html: `<div class="velo"></div><div class="c t" style="top:560px;font-size:100px">${esc(c.cierre.texto.replace(/^(Mira cuándo hay) (buena mar) (en tu spot)$/, "$1<br>$2<br>$3"))}</div><div class="c t" style="top:1080px;font-size:104px;color:#F2AE00">${esc(c.cierre.ocre)}</div>` },
];

const tmp = join(tmpdir(), `montar-pesca-${zona}-${process.pid}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const nav = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const pg = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
for (const cp of capas) {
  await pg.setContent(`<html><head><style>${css}</style></head><body>${cp.html}</body></html>`);
  await pg.evaluate(() => document.fonts.ready);
  cp.png = join(tmp, `${cp.nombre}.png`);
  await pg.screenshot({ path: cp.png, omitBackground: true });
}
await nav.close();

let wav = opcion("musica");
if (!wav) {
  wav = join(tmp, "musica.wav");
  const largo = Math.ceil(dur + 1), informe = join(tmp, "musica.json");
  execFileSync(process.env.PYTHON || "python3", ["-I", join(RAIZ, "scripts/marketing/reels-datos/musica.py"), wav, String(largo), String(semilla),
    "--reel", basename(salida).replace(/\.mp4$/, ""), "--animo", "vacia", "--cierre", String(largo - T.cierre[0])],
  { stdio: "inherit", env: { ...process.env, MUSICA_INFORME: informe } });
  console.log(`música: ${readFileSync(informe, "utf8")}`);
}

// Capas encima del vídeo. El gancho, sin fundido de entrada (entero en el
// fotograma 0); las demás con fundido de 0,25 s.
const filtros = [];
let previo = "[0:v]";
capas.forEach((cp, i) => {
  // El gancho se funde encima de la entrada del resumen (sin hueco entre los dos).
  const a = cp.desde, b = Math.min(cp.fijo ? cp.hasta + FUNDIDO : cp.hasta, dur);
  const fundidos = [
    ...(cp.fijo ? [] : [`fade=t=in:st=${a}:d=${FUNDIDO}:alpha=1`]),
    ...(b < dur - 0.01 ? [`fade=t=out:st=${(b - FUNDIDO).toFixed(2)}:d=${FUNDIDO}:alpha=1`] : []),
  ];
  filtros.push(`[${i + 1}:v]${["format=rgba", ...fundidos].join(",")}[o${i}]`);
  filtros.push(`${previo}[o${i}]overlay=0:0:enable='between(t,${a},${b})'[v${i}]`);
  previo = `[v${i}]`;
});
filtros.push(`${previo}fps=30,format=yuv420p,setsar=1[vid]`);
filtros.push(`[${capas.length + 1}:a]atrim=0:${dur.toFixed(2)},afade=t=in:st=0:d=0.05,afade=t=out:st=${(dur - 1.5).toFixed(2)}:d=1.5[aud]`);
const entradas = ["-i", mudo, ...capas.flatMap((cp) => ["-loop", "1", "-t", String(dur), "-i", cp.png]), "-i", wav];
for (const crf of [20, 23, 26, 29]) {
  execFileSync("ffmpeg", ["-v", "error", "-y", ...entradas, "-filter_complex", filtros.join(";"), "-map", "[vid]", "-map", "[aud]",
    "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-preset", "slow", "-crf", String(crf), "-r", "30",
    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-t", dur.toFixed(3), salida]);
  const mb = statSync(salida).size / 1e6;
  console.log(`${salida}: ${mb.toFixed(1)} MB (crf ${crf}), ${dur.toFixed(1)} s`);
  if (mb <= 15) break;
}

// Hoja de contactos: fotograma 0 (gancho), pastilla, portada, relieve vacío y cierre.
const portada = portadaPescaMs(zona) / 1000;
const tiempos = [0, 1.2, 3, 4.6, portada, 8.5, 10.5, T.cierre[0] + 1];
console.log(`portadaMs: ${Math.round(portada * 1000)}`);
const marcos = tiempos.map((t, i) => { const f = join(tmp, `h${i}.jpg`); execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(2), "-i", salida, "-frames:v", "1", "-vf", "scale=270:480", f]); return f; });
execFileSync("ffmpeg", ["-v", "error", "-y", ...marcos.flatMap((f) => ["-i", f]), "-filter_complex",
  `${marcos.map((_, k) => `[${k}:v]`).join("")}xstack=inputs=${marcos.length}:layout=0_0|w0_0|w0+w1_0|w0+w1+w2_0|0_h0|w0_h0|w0+w1_h0|w0+w1+w2_h0`, "-q:v", "4", hoja]);
console.log(hoja);
rmSync(tmp, { recursive: true, force: true });
