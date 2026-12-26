// Pinta escena.html fotograma a fotograma con Chromium y lo pasa a ffmpeg.
// node render.mjs plan.json salida.mp4        → vídeo sin sonido
// node render.mjs plan.json carpeta --solo 1,5 → PNG sueltos
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const [planRuta, salida, flag, solo] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(planRuta, "utf8"));
const aqui = path.dirname(fileURLToPath(import.meta.url));
const nav = await chromium.launch();
const pag = await nav.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await pag.goto(pathToFileURL(path.join(aqui, "escena.html")).href);
await pag.evaluate((p) => { window.PLAN = p; return window.listo; }, plan);
const foto = () => pag.screenshot({ type: "jpeg", quality: 93, clip: { x: 0, y: 0, width: 1080, height: 1920 } });

if (flag === "--solo") {
  for (const t of solo.split(",").map(Number)) {
    await pag.evaluate((t) => window.draw(t), t);
    await pag.screenshot({ path: path.join(salida, `f${t.toFixed(2).padStart(5, "0")}.png`) });
  }
} else {
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", "30", "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "19", "-preset", "medium", salida], { stdio: ["pipe", "inherit", "inherit"] });
  const n = Math.round(plan.dur * 30);
  for (let i = 0; i < n; i++) {
    await pag.evaluate((t) => window.draw(t), i / 30);
    const b = await foto();
    if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
}
await nav.close();
