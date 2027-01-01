// scripts/robots/metricas.mjs — baja de la API REST de GitHub Actions las
// ejecuciones de los últimos 30 días de cada workflow (rama main) y calcula
// su salud con metricas-logica.mjs. Sin IA; solo lectura; con el
// GITHUB_TOKEN del job (permiso actions: read). Lo llama
// `node scripts/robots/mapa.mjs --metricas` (job «mapa» de vigia-robots.yml,
// los lunes). Sin token no hace nada: el mapa sale sin estos campos.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { metricasDeEjecuciones, limiteMin } from "./metricas-logica.mjs";

const API = "https://api.github.com";

async function pedir(url, token) {
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return r.json();
}

// Ejecuciones de un workflow desde `desde` (ISO). La API da como mucho 1000
// por búsqueda: los que corren cada 30 min se quedan en ~20 días.
export async function ejecucionesDe(repo, fichero, desde, token, { maxPaginas = 10 } = {}) {
  const runs = [];
  for (let p = 1; p <= maxPaginas; p++) {
    const url = `${API}/repos/${repo}/actions/workflows/${encodeURIComponent(fichero)}/runs?branch=main&per_page=100&page=${p}&created=%3E%3D${desde}`;
    const d = await pedir(url, token);
    const lote = d.workflow_runs || [];
    runs.push(...lote);
    if (lote.length < 100) break;
  }
  return runs;
}

// Añade a cada nodo (no CI) sus métricas. Devuelve cuántos se midieron.
export async function anadirMetricas(nodos, raiz, { token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPOSITORY || "Mikel1972/Costaviva", ahora = Date.now() } = {}) {
  if (!token) { console.log("Sin GITHUB_TOKEN: el mapa sale sin métricas de ejecución."); return 0; }
  const desde = new Date(ahora - 30 * 86400000).toISOString().slice(0, 10);
  let n = 0;
  for (const nodo of nodos) {
    if (nodo.ci) continue;
    try {
      const yaml = readFileSync(join(raiz, ".github", "workflows", nodo.fichero), "utf8");
      const runs = await ejecucionesDe(repo, nodo.fichero, desde, token);
      const m = metricasDeEjecuciones(runs, { ahora, limite: limiteMin(yaml) });
      if (m) { Object.assign(nodo, m); n++; }
    } catch (e) {
      console.log(`⚠️ ${nodo.fichero}: no se pudieron leer sus ejecuciones (${e.message})`);
    }
  }
  return n;
}
