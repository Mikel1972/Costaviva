// scripts/oleaje-reglas/conjuntos.mjs — el benchmark de la ola por CONJUNTO de
// verdad (2027-01-01): etiquetas de Mikel (foto), «🌊 Ola real que veo» de los
// usuarios (spot), de Claude (alta/media y baja) y lecturas de cámara, con y
// sin la cámara de Riverton (la mayoría de las lecturas y calibrada contra el
// modelo, sin boya: no es independiente del «modelo tal cual»).
// Solo agregados (n, error medio, % ≤ 0,5 m y ≤ 0,3 m). Sin IA.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cargarMuestras, evaluar } from "./aprender.mjs";
import { metricas } from "./modelo.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const CONJUNTOS = [
  ["Mikel (fotos)", (m) => m.origen === "foto"],
  ["Usuarios («Ola real que veo»)", (m) => m.origen === "spot"],
  ["Personas (Mikel + usuarios)", (m) => m.origen === "foto" || m.origen === "spot"],
  ["Claude, confianza alta/media", (m) => m.origen === "claude"],
  ["Claude, confianza baja", (m) => m.origen === "claude_baja"],
  ["Todas las etiquetas", (m) => m.origen !== "camara"],
  ["Todas las etiquetas, España", (m) => m.origen !== "camara" && !m.camara.startsWith("nz")],
  ["Todas las etiquetas, mar grande (≥ 3 m fuera)", (m) => m.origen !== "camara" && m.hs >= 3],
  ["Lecturas de cámara", (m) => m.origen === "camara"],
  ["Lecturas de cámara sin Riverton", (m) => m.origen === "camara" && m.camara !== "nz-riverton"],
];
const METODOS = [["fisico", "Física"], ["modelo", "Modelo tal cual"], ["ww3", "Windy/WW3"], ["boya", "Boya"]];

export function tablaConjuntos(ms, metodos) {
  const c = (r) => (r ? `${String(r.mae).replace(".", ",")} m · ${r.ok} % · ${r.ok03} %` : "—");
  const L = ["## El benchmark por conjunto de verdad", "", "Cada celda: error medio · % ≤ 0,5 m · % ≤ 0,3 m (ponderado por el peso de cada verdad).", "",
    `| Conjunto | n | ${METODOS.map(([, n]) => n).join(" | ")} |`, `|---|---|${METODOS.map(() => "---").join("|")}|`];
  for (const [nombre, f] of CONJUNTOS) {
    const r = METODOS.map(([k]) => (metodos[k] ? metricas(ms.map((m, i) => ({ m, pred: metodos[k][i], verdad: m.verdad, peso: m.peso })).filter((x) => f(x.m))) : null));
    L.push(`| ${nombre} | ${ms.filter(f).length} | ${r.map(c).join(" | ")} |`);
  }
  return L.join("\n") + "\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ms = await cargarMuestras();
  const f = join(RAIZ, "datos-robots", "modelos-externos", "ww3-serie.json");
  const externos = existsSync(f) ? { ww3: JSON.parse(readFileSync(f, "utf8")) } : {};
  const { metodos } = evaluar(ms, { externos });
  console.log(tablaConjuntos(ms, metodos));
}
