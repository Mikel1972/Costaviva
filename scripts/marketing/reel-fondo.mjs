// scripts/marketing/reel-fondo.mjs — reel «¿Qué hay bajo la costa...?»
// (2026-12-09). El mar se vacía nivel a nivel sobre un bloque 3D de relieve
// REAL (batimetría EMODnet/GEBCO + tierra Copernicus DEM) y aparecen las
// etiquetas de lo que va quedando al aire. Sin IA, sin servicios de pago,
// no publica nada: deja un MP4 y una hoja de contactos para revisar.
//
// Piezas:
//   reel-fondo/regiones/<id>.json  caja, fuentes, textos y etiquetas
//   reel-fondo/preparar_datos.py   descarga y junta los datos, comprueba
//                                  la profundidad real de cada etiqueta
//                                  (requirements.txt al lado)
//   reel-fondo/plantilla.html      three.js (WebGL) + textos en HTML con las
//                                  letras de assets/fonts (Fraunces, Atkinson)
//
// Uso (desde scripts/marketing):
//   npm ci && npx playwright install chromium        (o CHROMIUM_PATH)
//   python3 -m venv /tmp/v && /tmp/v/bin/pip install -r reel-fondo/requirements.txt
//   PYTHON=/tmp/v/bin/python node reel-fondo.mjs --region vasco --salida /ruta/reel.mp4
//   --cuadros 0,2,5,9,12  solo esos segundos en PNG (--dir-cuadros <dir>);
//                         con --posiciones 1 imprime dónde cae cada etiqueta
//   --nivel-inicial -20   variante que arranca con el mar ya a −20 m
//   --render '{...}'      sobreescribe la configuración (pruebas de cámara)
//   --max-mb 8            tope del MP4 (si se pasa, dos pasadas a ese tamaño)
//   --trabajo <dir>       datos y caché (por defecto /tmp/reel-fondo-<id>);
//   --datos rehacer       vuelve a correr preparar_datos.py
//   ~5 min por vídeo en CPU (WebGL por SwiftShader). Ffmpeg en el PATH.
//
// Región nueva (p. ej. Nazaré o Hauraki): copia regiones/vasco.json y cambia
//   caja {oeste, este, sur, norte}; mar "emodnet" (Europa) o "gebco"
//   (fuera: Hauraki); tierra "copernicus"; textos; créditos de esas fuentes;
//   etiquetas: {texto, sub?, tipo pueblo|rasgo|veril, lon, lat} y, para
//   anclar a lo real, "isobata": -50 (punto de esa isóbata más cercano) o
//   "minimo_radio_km": r (lo más hondo en ese radio). preparar_datos.py
//   imprime la profundidad de cada una: si no cuadra con el texto, se cambia
//   el texto. "render" en el JSON sobreescribe cámara, tiempos, exageración.
//   Ejemplos ya escritos: regiones/nazare.json y regiones/hauraki.json.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "..", "..");

const POR_DEFECTO = {
  duracion: 13, fps: 30, exageracion: 5, pasoMalla: 2, potencia: 1.35,
  nivelInicial: 0, veril: -50, apagarPueblosAlFinal: false,
  tiempos: { bajaDesde: 0.5, bajaHasta: 10, pueblos: 0.35, frase: 10.1, cta: 11.0 },
  // Cámara (km; azimut 0 = desde el sur, -90 = desde el oeste): [inicio, fin].
  camara: { fov: 30, azimut: [-86, -76], elevacion: [40, 35], distancia: [300, 440], objetivo: [[25, -3, 22], [-5, -6, 8]], hasta: 12, desplazaY: 0 },
  zonaEtiquetas: [500, 1370],   // y (px) entre las que se ven etiquetas
};

function args() {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1]?.startsWith("--") || a[i + 1] === undefined ? true : a[++i];
  return o;
}

function fusiona(a, b) {
  const r = { ...a };
  for (const [k, v] of Object.entries(b || {})) r[k] = v && typeof v === "object" && !Array.isArray(v) ? fusiona(a[k] || {}, v) : v;
  return r;
}

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".woff2": "font/woff2", ".json": "application/json", ".f32": "application/octet-stream" };

// Servidor de solo lectura en 127.0.0.1 (los módulos ES no cargan desde file://).
function servidor(trabajo) {
  return new Promise((ok) => {
    const s = createServer((req, res) => {
      const ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const base = ruta.startsWith("/trabajo/") ? trabajo : RAIZ;
      const f = normalize(join(base, ruta.replace(/^\/trabajo\//, "/")));
      if (!f.startsWith(base) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": TIPOS[extname(f)] || "application/octet-stream" });
      res.end(readFileSync(f));
    }).listen(0, "127.0.0.1", () => ok(s));
  });
}

async function main() {
  const A = args();
  const id = A.region || "vasco";
  const region = JSON.parse(readFileSync(join(AQUI, "reel-fondo", "regiones", `${id}.json`), "utf8"));
  const trabajo = resolve(A.trabajo || join(tmpdir(), `reel-fondo-${id}`));
  mkdirSync(trabajo, { recursive: true });

  // Los datos se rehacen si cambia la caja, las fuentes o dónde se ancla
  // alguna etiqueta; los textos se toman siempre del JSON de la región.
  const ANCLA = ["lon", "lat", "isobata", "minimo_radio_km"];
  const firma = (r) => JSON.stringify([r.caja, r.mar, r.tierra, r.paso_m, r.etiquetas.map((e) => ANCLA.map((k) => e[k]))]);
  const previos = existsSync(join(trabajo, "datos.json")) ? JSON.parse(readFileSync(join(trabajo, "datos.json"), "utf8")) : null;
  if (A.datos === "rehacer" || !previos || previos.firma !== firma(region)) {
    execFileSync(process.env.PYTHON || "python3", ["-I", join(AQUI, "reel-fondo", "preparar_datos.py"), join(AQUI, "reel-fondo", "regiones", `${id}.json`), trabajo], { stdio: "inherit" });
  }
  const datos = JSON.parse(readFileSync(join(trabajo, "datos.json"), "utf8"));
  if (datos.firma !== firma(region)) {
    datos.firma = firma(region);
    writeFileSync(join(trabajo, "datos.json"), JSON.stringify(datos, null, 1));
  }
  datos.etiquetas = datos.etiquetas.map((d, i) => ({ ...d, ...region.etiquetas[i] }));
  const cfg = fusiona(POR_DEFECTO, region.render || {});
  Object.assign(cfg, {
    datos, urlAlturas: "/trabajo/alturas.f32",
    titulo: region.titulo, frase_final: region.frase_final, cta: region.cta, creditos: region.creditos, rotulo_contador: region.rotulo_contador,
    nivelFinal: region.nivel_final_m ?? Math.floor(datos.min_m / 100) * 100,
    ajustes: region.etiquetas.map((e) => e.ajuste || {}),
  });
  if (A.render) Object.assign(cfg, fusiona(cfg, JSON.parse(A.render)));   // pruebas: --render '{"camara":{...}}'
  if (A["nivel-inicial"] !== undefined) cfg.nivelInicial = Number(A["nivel-inicial"]);

  const srv = await servidor(trabajo);
  const url = `http://127.0.0.1:${srv.address().port}/scripts/marketing/reel-fondo/plantilla.html`;
  const navegador = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    // WebGL por software (SwiftShader): igual en local y en Actions, sin GPU.
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const dir = mkdtempSync(join(tmpdir(), "reel-fondo-cuadros-"));
  try {
    const ctx = await navegador.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());   // nada sale a internet
    const page = await ctx.newPage();
    const errores = [];
    page.on("pageerror", (e) => errores.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errores.push(m.text()); });
    await page.goto(url);
    await page.waitForFunction(() => typeof window.preparar === "function");
    await page.evaluate((c) => window.preparar(c), cfg);
    if (errores.length) throw new Error("Error en la plantilla: " + errores.join(" | "));

    const total = Math.round(cfg.duracion * cfg.fps);
    const cuadros = A.cuadros ? String(A.cuadros).split(",").map((s) => Math.min(Math.round(Number(s) * cfg.fps), total - 1)) : [...Array(total).keys()];
    const salidaCuadros = A.cuadros ? resolve(A["dir-cuadros"] || trabajo) : dir;
    for (const [i, n] of cuadros.entries()) {
      const nivel = await page.evaluate((t) => window.fotograma(t), n / cfg.fps);
      const nombre = A.cuadros ? `cuadro-${(n / cfg.fps).toFixed(2)}s.png` : `f${String(i).padStart(4, "0")}.png`;
      await page.screenshot({ path: join(salidaCuadros, nombre), type: "png" });
      if (A.cuadros || i % 30 === 0) console.log(`  ${(n / cfg.fps).toFixed(1)} s  nivel ${Math.round(nivel) || 0} m${A.cuadros ? "  -> " + join(salidaCuadros, nombre) : ""}`);
    }
    if (errores.length) throw new Error("Error en la plantilla: " + errores.join(" | "));
    if (A.cuadros) { if (A.posiciones) console.log(JSON.stringify(await page.evaluate(() => window.posiciones()))); return; }

    const salida = resolve(A.salida || join(RAIZ, "scripts", "marketing", `reel-fondo-${id}.mp4`));
    mkdirSync(dirname(salida), { recursive: true });
    // Calidad alta (CRF 18) y, si pasa de --max-mb (8 MB por defecto, lo que
    // aceptan los robots de reels), dos pasadas al bitrate que cabe.
    const maxMb = Number(A["max-mb"] || 8);
    const entrada = ["-framerate", String(cfg.fps), "-i", join(dir, "f%04d.png")];
    const video = ["-c:v", "libx264", "-preset", "slow", "-pix_fmt", "yuv420p", "-profile:v", "high"];
    const audio = ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-shortest", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart"];
    execFileSync("ffmpeg", ["-v", "error", "-y", ...entrada, ...audio.slice(0, 4), ...video, "-crf", "18", ...audio.slice(4), salida]);
    if (statSync(salida).size > maxMb * 1e6) {
      const kbps = Math.floor((maxMb * 1e6 * 8 * 0.95) / cfg.duracion / 1000 - 96);
      const log = join(dir, "pasada");
      execFileSync("ffmpeg", ["-v", "error", "-y", ...entrada, ...video, "-b:v", `${kbps}k`, "-pass", "1", "-passlogfile", log, "-an", "-f", "null", "-"]);
      execFileSync("ffmpeg", ["-v", "error", "-y", ...entrada, ...audio.slice(0, 4), ...video, "-b:v", `${kbps}k`, "-pass", "2", "-passlogfile", log, ...audio.slice(4), salida]);
    }
    console.log(`MP4: ${salida} (${(statSync(salida).size / 1e6).toFixed(1)} MB)`);

    // Hoja de contactos: 8 fotogramas repartidos, 4x2.
    const hoja = A.hoja || salida.replace(/\.mp4$/, "-contactos.png");
    const elegidos = [0.2, 2.0, 3.2, 4.6, 6.5, 8.5, 10.6, 12.6].map((s) => Math.min(Math.round(s * cfg.fps), total - 1));
    execFileSync("ffmpeg", ["-v", "error", "-y", ...elegidos.flatMap((n) => ["-i", join(dir, `f${String(n).padStart(4, "0")}.png`)]),
      "-filter_complex", elegidos.map((_, i) => `[${i}:v]scale=360:640[s${i}]`).join(";") + ";" + elegidos.map((_, i) => `[s${i}]`).join("") + "xstack=inputs=8:layout=0_0|360_0|720_0|1080_0|0_640|360_640|720_640|1080_640",
      hoja]);
    console.log(`Hoja de contactos: ${hoja}`);
  } finally {
    await navegador.close();
    srv.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
