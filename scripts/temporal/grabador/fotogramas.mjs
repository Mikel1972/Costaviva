// scripts/temporal/grabador/fotogramas.mjs
// Grabador del temporal (2026-12-17, TEMPORAL): un fotograma pequeño
// (640 px de ancho) de cada cámara de CAMARAS_GRABADOR (lib.mjs) por pasada.
// Las imágenes son de sus dueños: se guardan SOLO en el directorio que el
// workflow sube como artefacto privado de Actions (14 días), nunca en el
// repo. Aquí solo se devuelve qué salió (sin imagen) para fotogramas.jsonl.
// Necesita ffmpeg (FFMPEG, de imageio-ffmpeg en el workflow).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, statSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fetchConTiempo, TIEMPO } from "../../../functions/_lib/fetch-con-tiempo.js";
import { WEBCAMS } from "../../../functions/webcam/[slug].js";
import { CAMARAS } from "../../oleaje-camaras/camaras.mjs";
import { CAMARAS_GRABADOR, urlsDeWebcam } from "./lib.mjs";

const FFMPEG = process.env.FFMPEG || "ffmpeg";
const ESCALA = ["-vf", "scale=640:-2", "-q:v", "6"];
const UA = { "user-agent": "costaviva-robot-grabador-temporal" };

function ffmpeg(args, ms = 45000) {
  return new Promise((ok, mal) => {
    const p = spawn(FFMPEG, ["-y", "-loglevel", "error", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => { err += d; });
    const t = setTimeout(() => { p.kill("SIGKILL"); mal(new Error("ffmpeg: tiempo agotado")); }, ms);
    p.on("error", (e) => { clearTimeout(t); mal(e); });
    p.on("close", (c) => { clearTimeout(t); c === 0 ? ok() : mal(new Error(`ffmpeg ${c}: ${err.slice(0, 200)}`)); });
  });
}

// Último segmento de un HLS (como ultimoSegmento de medir-espuma.mjs): el
// ffmpeg estático no siempre abre el m3u8 por HTTPS, así que se baja aquí.
async function ultimoSegmento(url) {
  const lineas = (t) => t.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const pedir = async (u) => {
    const r = await fetchConTiempo(u, { headers: UA }, TIEMPO.datos);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  };
  let urlLista = url;
  let lista = await (await pedir(url)).text();
  const primera = lineas(lista)[0];
  if (primera && primera.includes(".m3u8")) {
    urlLista = new URL(primera, url).href;
    lista = await (await pedir(urlLista)).text();
  }
  const seg = lineas(lista).pop();
  if (!seg) throw new Error("playlist sin segmentos");
  return { cuerpo: Buffer.from(await (await pedir(new URL(seg, urlLista).href)).arrayBuffer()), ext: ".ts", ultima_modificacion: undefined };
}

async function imagen(url) {
  const r = await fetchConTiempo(url, { headers: UA }, TIEMPO.datos);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  // La extensión le dice a ffmpeg qué formato es (con ".orig" no abría JPEG).
  const ext = (/\.(jpe?g|webp|png)$/i.exec(new URL(url).pathname)?.[0] || ".jpg").toLowerCase();
  return { cuerpo: Buffer.from(await r.arrayBuffer()), ext, ultima_modificacion: r.headers.get("last-modified") || undefined };
}

export function fuentesDe(cam) {
  if (cam.tipo === "hls") return CAMARAS[cam.id]?.url ? [CAMARAS[cam.id].url] : [];
  return urlsDeWebcam(WEBCAMS[cam.id]);
}

export async function grabarFotogramas(dir) {
  mkdirSync(dir, { recursive: true });
  const out = [];
  for (const cam of CAMARAS_GRABADOR) {
    const destino = join(dir, `${cam.id}.jpg`);
    const res = { camara: cam.id, region: cam.region, dueno: cam.dueno, ok: false };
    for (const [i, url] of fuentesDe(cam).entries()) {
      try {
        const { cuerpo, ext, ultima_modificacion } = cam.tipo === "hls" ? await ultimoSegmento(url) : await imagen(url);
        const tmp = join(dir, `.${cam.id}${ext}`);
        writeFileSync(tmp, cuerpo);
        try { await ffmpeg(["-i", tmp, "-frames:v", "1", ...ESCALA, destino]); } finally { rmSync(tmp, { force: true }); }
        if (ultima_modificacion) res.ultima_modificacion = ultima_modificacion;
        res.ok = true;
        res.fuente = i;
        res.host = new URL(url).host;
        res.bytes = statSync(destino).size;
        delete res.error;
        break;
      } catch (e) {
        res.error = String(e?.message || e).slice(0, 200);
      }
    }
    console.log(`${res.ok ? "✓" : "✗"} cámara ${cam.id}${res.ok ? ` (${res.bytes} B)` : `: ${res.error}`}`);
    out.push(res);
  }
  return out;
}
