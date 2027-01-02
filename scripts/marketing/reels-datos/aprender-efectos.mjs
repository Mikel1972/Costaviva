// scripts/marketing/reels-datos/aprender-efectos.mjs — pasada semanal de
// efectos.mjs (lunes, en el vigía de las 05:17 UTC de reels-datos-robot.yml,
// justo después de medir los reels). Sin IA. Lee las métricas y el PIEZA de
// los Issues `marketing` (GitHub REST con GH_TOKEN; o un fichero con
// --issues para probar en local) y escribe:
//   datos-robots/marketing/aprendizaje-reels.json
//   datos-robots/marketing/APRENDIZAJE_REELS.md
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { aprenderEfectos, piezasPorIssue, markdown, lineaSemanal } from "./efectos.mjs";
import { extraerPieza } from "../pieza-issue.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..");
export const RUTA_EFECTOS = join(RAIZ, "datos-robots", "marketing", "aprendizaje-reels.json");
const RUTA_MD = join(RAIZ, "datos-robots", "marketing", "APRENDIZAJE_REELS.md");
const RUTA_METRICAS = join(RAIZ, "datos-robots", "marketing", "reels-metricas.json");
const REPO = process.env.GITHUB_REPOSITORY || "Mikel1972/Costaviva";

function issuesMarketing() {
  const i = process.argv.indexOf("--issues");
  if (i > 0) return JSON.parse(readFileSync(process.argv[i + 1], "utf8"));
  const out = [];
  for (let pagina = 1; pagina <= 20; pagina++) {
    const lote = JSON.parse(execFileSync("gh", ["api", `repos/${REPO}/issues?labels=marketing&state=all&per_page=100&page=${pagina}`], { encoding: "utf8", maxBuffer: 64 << 20 }));
    out.push(...lote.map((x) => ({ number: x.number, body: x.body })));
    if (lote.length < 100) break;
  }
  return out;
}

const metricas = JSON.parse(readFileSync(RUTA_METRICAS, "utf8"));
const piezas = piezasPorIssue(issuesMarketing(), extraerPieza);
const ap = aprenderEfectos(metricas.reels || [], piezas);
writeFileSync(RUTA_EFECTOS, JSON.stringify(ap, null, 1) + "\n");
writeFileSync(RUTA_MD, markdown(ap));
console.log(lineaSemanal(ap));
