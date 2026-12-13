// scripts/marketing/reels-datos/metricas.mjs — métricas reales de los reels
// publicados (Instagram Graph API, sin IA), para que el robot aprenda qué
// formato, zona e idioma funcionan. Lo corre reels-datos-robot.yml antes de
// elegir la pieza siguiente.
//
// Lee scripts/marketing/posts-publicados.jsonl (lo escribe la publicación) y,
// para cada reel con 48 h o más, pide: views, reach, saved, shares,
// total_interactions, ig_reels_avg_watch_time y follows (cada una aparte: la
// que Meta no dé queda null, nunca se estima). Se vuelve a medir hasta que el
// reel cumple 7 días; entonces la medida queda «final».
// Escribe datos-robots/marketing/reels-metricas.json con las medidas y el
// resumen de aprendizaje.mjs (puntuaciones y formatos vetados).
//
// Sin token (o caducado) no mide, avisa y recalcula el resumen con lo que ya
// había: el robot sigue con lo aprendido hasta entonces.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clasificar, resumir, marcarRechazos } from "./aprendizaje.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..");
export const RUTA_METRICAS = join(RAIZ, "datos-robots", "marketing", "reels-metricas.json");
export const RUTA_REGISTRO = join(RAIZ, "datos-robots", "marketing", "reels-datos-piezas.json");
const RUTA_POSTS = join(AQUI, "..", "posts-publicados.jsonl");
const API = "https://graph.facebook.com/v21.0";
const H = 3600 * 1000;

export const METRICAS = [
  ["views", "reproducciones"],
  ["reach", "alcance"],
  ["saved", "guardados"],
  ["shares", "compartidos"],
  ["total_interactions", "interacciones"],
  ["ig_reels_avg_watch_time", "visionado_medio_ms"],
  ["follows", "seguidores"],
];

export function leerJson(ruta, defecto) {
  try {
    return JSON.parse(readFileSync(ruta, "utf8"));
  } catch {
    return defecto;
  }
}

function leerPosts() {
  if (!existsSync(RUTA_POSTS)) return [];
  return readFileSync(RUTA_POSTS, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
}

// ¿Toca medir este reel ahora? (pura)
export function tocaMedir(post, previa, ahora = Date.now()) {
  const edad = ahora - new Date(post.fecha).getTime();
  if (!(edad >= 48 * H)) return false;
  if (!previa) return true;
  if (previa.final) return false;
  return edad >= 7 * 24 * H || ahora - new Date(previa.medidoEn).getTime() >= 24 * H;
}

async function metrica(postId, nombre, token) {
  const r = await fetch(`${API}/${postId}/insights?metric=${nombre}&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (d?.error && (d.error.code === 190 || d.error.type === "OAuthException") && !/metric/i.test(d.error.message || "")) {
    const e = new Error(`token: ${d.error.message}`);
    e.token = true;
    throw e;
  }
  if (!r.ok) return null;
  const v = d.data?.find((m) => m.name === nombre)?.values?.[0]?.value ?? d.data?.find((m) => m.name === nombre)?.total_value?.value;
  return typeof v === "number" ? v : null;
}

// Borradores descartados a mano: Issues del registro cerrados como «not
// planned». Sin GH_TOKEN (o si gh falla) se sigue con lo ya marcado.
function rechazosDeGithub(registro) {
  if (!process.env.GH_TOKEN) return 0;
  const repo = process.env.GITHUB_REPOSITORY || "Mikel1972/costaviva";
  const issues = [];
  for (const p of registro) {
    if (p.issue == null || p.rechazada) continue;
    try {
      issues.push(JSON.parse(execFileSync("gh", ["api", `repos/${repo}/issues/${p.issue}`, "--jq", "{number, state, state_reason, closed_at}"], { encoding: "utf8" })));
    } catch (e) {
      console.log(`::warning::No se pudo leer el Issue #${p.issue}: ${String(e.message).split("\n")[0]}`);
    }
  }
  return marcarRechazos(registro, issues);
}

async function main() {
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  const datos = leerJson(RUTA_METRICAS, { reels: [] });
  const registro = leerJson(RUTA_REGISTRO, []);
  const nuevos = rechazosDeGithub(registro);
  if (nuevos) {
    writeFileSync(RUTA_REGISTRO, JSON.stringify(registro, null, 1) + "\n");
    console.log(`Borradores descartados a mano (nuevos): ${nuevos}.`);
  }
  const porCampana = new Map(datos.reels.map((r) => [r.campana, r]));
  const ahora = Date.now();
  let medidos = 0;
  if (!token) {
    console.log("::warning::Sin META_PAGE_ACCESS_TOKEN: no se miden reels nuevos; el robot sigue con lo aprendido.");
  } else {
    try {
      for (const post of leerPosts()) {
        if (post.red && post.red !== "instagram") continue;
        if (!/reel/.test(String(post.campana || ""))) continue;
        const previa = porCampana.get(post.campana);
        if (!tocaMedir(post, previa, ahora)) continue;
        const medidas = {};
        for (const [api, campo] of METRICAS) medidas[campo] = await metrica(post.postId, api, token);
        if (medidas.reproducciones == null && medidas.alcance == null) {
          console.log(`Sin métricas para ${post.campana} (${post.postId}); otro día.`);
          continue;
        }
        const edadHoras = Math.round((ahora - new Date(post.fecha).getTime()) / H);
        const clase = clasificar(post.campana, registro) || {};
        porCampana.set(post.campana, {
          campana: post.campana, postId: post.postId, issueNumber: post.issueNumber ?? null, publicadoEn: post.fecha,
          ...clase, medidas, medidoEn: new Date(ahora).toISOString(), edadHoras, final: edadHoras >= 7 * 24,
        });
        medidos++;
        console.log(`✓ ${post.campana}: ${JSON.stringify(medidas)}`);
      }
    } catch (e) {
      if (!e.token) throw e;
      console.log(`::warning::El token de Meta no vale (${e.message}); no se mide nada hoy.`);
    }
  }
  // Clasificación al día (el registro del robot puede haber crecido).
  const reels = [...porCampana.values()].map((r) => ({ ...r, ...(clasificar(r.campana, registro) || {}) }))
    .sort((a, b) => String(a.publicadoEn).localeCompare(String(b.publicadoEn)));
  const resumen = resumir(reels, registro.filter((p) => p.rechazada));
  mkdirSync(dirname(RUTA_METRICAS), { recursive: true });
  writeFileSync(RUTA_METRICAS, JSON.stringify({
    actualizado: new Date(ahora).toISOString(),
    nota: "Métricas reales de Instagram de cada reel (48 h a 7 días tras publicar; null = Meta no la da). Puntuación: aprendizaje.mjs.",
    reels, resumen,
  }, null, 1) + "\n");
  console.log(`Medidos hoy: ${medidos}. Formatos: ${JSON.stringify(resumen.formatos)}. Vetados: ${resumen.vetados.join(", ") || "ninguno"}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
