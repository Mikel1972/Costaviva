// scripts/vigia/robots.mjs — vigía de robots, despliegue y marketing
// (2027-01-01). Sin IA y solo lecturas de la API REST de GitHub. Lógica y
// umbrales en robots-logica.mjs (test/vigia-robots.test.js).
//
//   node scripts/vigia/robots.mjs [--json salida.json]
//
// Sale con 1 si algo está roto. Imprime nombres de workflows, fechas y
// números de Issue; nada de datos de usuarios (no los lee).
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { cronsDeYaml, evaluarWorkflow, evaluarCiMain, evaluarDespliegue, evaluarMarketing, lineasRobotsRotos } from "./robots-logica.mjs";
import { generarMapa } from "../robots/mapa.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = process.env.GITHUB_REPOSITORY || "Mikel1972/Costaviva";
const CI_MAIN = ["tests.yml", "secretos.yml"];

async function gh(ruta) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
  const cab = { accept: "application/vnd.github+json", "user-agent": "costaviva-vigia" };
  if (token) cab.authorization = `Bearer ${token}`;
  const r = await fetchConTiempo(`https://api.github.com/repos/${REPO}/${ruta}`, { headers: cab }, TIEMPO.datos);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status} en ${ruta.split("?")[0]}`);
  return r.json();
}

const resultado = { robots: [], ci: [], despliegue: null, marketing: [], errores: [] };

// 1. Robots programados
const dirWf = join(RAIZ, ".github", "workflows");
const listado = [];
for (let pagina = 1; pagina <= 5; pagina++) {
  const w = (await gh(`actions/workflows?per_page=100&page=${pagina}`))?.workflows || [];
  listado.push(...w);
  if (w.length < 100) break;
}
const porRuta = new Map(listado.map((w) => [w.path.replace(/^\.github\/workflows\//, ""), w]));
for (const fichero of readdirSync(dirWf).filter((f) => /\.ya?ml$/.test(f)).sort()) {
  const crons = cronsDeYaml(readFileSync(join(dirWf, fichero), "utf8"));
  if (!crons.length) continue;
  const w = porRuta.get(fichero);
  if (!w) { resultado.errores.push(`${fichero}: GitHub no lo conoce (¿recién añadido?)`); continue; }
  try {
    const runs = (await gh(`actions/workflows/${w.id}/runs?per_page=15&exclude_pull_requests=true`))?.workflow_runs || [];
    resultado.robots.push(evaluarWorkflow({ fichero, nombre: w.name, estado: w.state, crons, runs, creado: w.created_at }));
  } catch (e) { resultado.errores.push(`${fichero}: ${e.message}`); }
}

// 2. CI de main
const ciRuns = {};
for (const f of CI_MAIN) {
  try { ciRuns[f] = (await gh(`actions/workflows/${f}/runs?branch=main&event=push&per_page=5`))?.workflow_runs || []; }
  catch (e) { resultado.errores.push(`${f}: ${e.message}`); }
}
resultado.ci = evaluarCiMain(ciRuns);

// 3. Despliegue de Cloudflare Pages
try {
  const commits = (await gh("commits?sha=main&per_page=8")) || [];
  const conChecks = [];
  for (const c of commits) {
    const ch = (await gh(`commits/${c.sha}/check-runs?per_page=50`))?.check_runs || [];
    conChecks.push({ sha: c.sha, fecha: c.commit?.committer?.date, checks: ch.map((x) => ({ name: x.name, status: x.status, conclusion: x.conclusion })) });
    if (ch.some((x) => /cloudflare pages/i.test(x.name) && x.status === "completed")) break;
  }
  resultado.despliegue = evaluarDespliegue(conChecks);
} catch (e) { resultado.errores.push(`despliegue: ${e.message}`); }

// 4. Publicaciones de marketing
try {
  const posts = [];
  for (const f of ["posts-publicados.jsonl", "posts-facebook.jsonl"]) {
    const ruta = join(RAIZ, "scripts", "marketing", f);
    if (!existsSync(ruta)) continue;
    for (const l of readFileSync(ruta, "utf8").split("\n")) { if (l.trim()) try { posts.push(JSON.parse(l)); } catch {} }
  }
  const recientes = posts.filter((p) => Date.now() - Date.parse(p.fecha) <= 14 * 864e5);
  const issues = {};
  for (const n of new Set(recientes.map((p) => String(p.issueNumber || "")).filter((n) => /^\d+$/.test(n)))) {
    const i = await gh(`issues/${n}`);
    issues[n] = i ? { etiquetas: (i.labels || []).map((l) => l.name) } : null;
  }
  resultado.marketing = evaluarMarketing(recientes, issues);
} catch (e) { resultado.errores.push(`marketing: ${e.message}`); }

// Informe
const rotos = resultado.robots.filter((r) => r.problemas.length);
const l = [];
l.push(`Robots programados mirados: ${resultado.robots.length}; con problemas: ${rotos.length}.`);
// Causa raíz: el mapa de dependencias se calcula aquí mismo desde los
// ficheros del repo (sin red), así no depende de que el de la semana esté al día.
let aristas = null;
if (rotos.length > 1) {
  try { aristas = generarMapa(RAIZ).mapa.aristas; }
  catch (e) { resultado.errores.push(`mapa de dependencias (causa raíz): ${e.message}`); }
}
l.push(...lineasRobotsRotos(rotos, aristas));
for (const r of resultado.robots.filter((x) => x.nota)) l.push(`- ℹ️ ${r.fichero}: ${r.nota}`);
for (const p of resultado.ci) l.push(`- ❌ CI de main: ${p}`);
const d = resultado.despliegue || {};
l.push(d.problema ? `- ❌ Cloudflare Pages: ${d.problema}` : d.ok ? `Cloudflare Pages: último despliegue bien (${d.sha.slice(0, 7)}).` : `- ℹ️ Cloudflare Pages: ${d.nota || "no comprobado"}`);
l.push(resultado.marketing.length ? resultado.marketing.map((m) => `- ❌ Marketing: ${m}`).join("\n") : "Marketing: cada publicación de los últimos 14 días tiene su Issue con «marketing» y sin «veto».");
for (const e of resultado.errores) l.push(`- ⚠️ No comprobado: ${e}`);
console.log(l.join("\n"));

const arg = process.argv.indexOf("--json");
if (arg > 0) writeFileSync(process.argv[arg + 1], JSON.stringify(resultado, null, 2));
const malo = rotos.length || resultado.ci.length || d.problema || resultado.marketing.length;
process.exit(malo ? 1 : 0);
