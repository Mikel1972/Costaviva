// scripts/robots/mapa.mjs — genera el mapa de dependencias de los robots
// (sin IA, sin red). Lógica en mapa-logica.mjs (test/mapa-robots.test.js).
//
//   node scripts/robots/mapa.mjs            # escribe datos-robots/robots/
//   node scripts/robots/mapa.mjs --comprobar  # solo avisa (sale 1 si falta una familia)
//   node scripts/robots/mapa.mjs --metricas   # además, salud de 30 días de cada
//                                             # robot (API de Actions, GITHUB_TOKEN)
//
// Salida: datos-robots/robots/mapa.json y datos-robots/robots/MAPA.md.
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { analizarWorkflow, construirMapa, markdownMapa } from "./mapa-logica.mjs";
import { anadirMetricas } from "./metricas.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function repoDeDisco(raiz = RAIZ) {
  const indice = new Map();
  const recorrer = (dir, rel) => {
    for (const f of readdirSync(dir)) {
      if (f === "node_modules" || f === ".git") continue;
      const p = join(dir, f);
      const r = rel ? `${rel}/${f}` : f;
      if (statSync(p).isDirectory()) { if (["scripts", ".github", "functions"].some((x) => r === x || r.startsWith(x + "/"))) recorrer(p, r); }
      else { if (!indice.has(f)) indice.set(f, []); indice.get(f).push(r); }
    }
  };
  recorrer(join(raiz, "scripts"), "scripts");
  recorrer(join(raiz, ".github"), ".github");
  recorrer(join(raiz, "functions"), "functions");
  return {
    leer: (r) => { try { return readFileSync(join(raiz, r), "utf8"); } catch { return null; } },
    existe: (r) => existsSync(join(raiz, r)),
    buscar: (nombre) => indice.get(nombre) || [],
  };
}

export function generarMapa(raiz = RAIZ) {
  const repo = repoDeDisco(raiz);
  const dir = join(raiz, ".github", "workflows");
  const robots = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort()
    .map((f) => analizarWorkflow(f, readFileSync(join(dir, f), "utf8"), repo));
  const duenos = JSON.parse(readFileSync(join(raiz, "scripts", "robots", "duenos.json"), "utf8"));
  const extra = JSON.parse(readFileSync(join(raiz, "scripts", "robots", "dependencias-extra.json"), "utf8")).dependencias || [];
  return { mapa: construirMapa(robots, duenos, extra), duenos };
}

if (process.argv[1] && basename(process.argv[1]) === "mapa.mjs") {
  const { mapa, duenos } = generarMapa();
  if (process.argv.includes("--metricas")) {
    const n = await anadirMetricas(mapa.nodos, RAIZ);
    console.log(`Métricas de ejecución: ${n} workflows medidos (30 días).`);
  }
  const sinFamilia = mapa.nodos.filter((n) => n.programado && !n.familia).map((n) => n.fichero);
  const salida = {
    resumen: {
      robots_programados: mapa.nodos.filter((n) => n.programado).length,
      workflows: mapa.nodos.length,
      dependencias: mapa.aristas.length,
    },
    nodos: mapa.nodos,
    aristas: mapa.aristas,
    ciclos: mapa.ciclos,
  };
  for (const p of mapa.problemasExtra) console.log(`⚠️ dependencias-extra.json: ${p}`);
  for (const f of sinFamilia) console.log(`❌ ${f}: robot programado sin familia en scripts/robots/duenos.json`);
  if (!process.argv.includes("--comprobar")) {
    const out = join(RAIZ, "datos-robots", "robots");
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "mapa.json"), JSON.stringify(salida, null, 1) + "\n");
    writeFileSync(join(out, "MAPA.md"), markdownMapa(mapa, duenos));
  }
  console.log(`Mapa: ${salida.resumen.robots_programados} robots programados de ${salida.resumen.workflows} workflows; ${salida.resumen.dependencias} dependencias.`);
  process.exit(sinFamilia.length || mapa.problemasExtra.length ? 1 : 0);
}
