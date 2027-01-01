// scripts/marketing/reels-datos/metricas.mjs — métricas reales de los reels
// publicados (Instagram Graph API, sin IA), para que el robot aprenda qué
// formato, zona, idioma y FRANJA de publicación funcionan. Lo corre
// reels-datos-robot.yml antes de elegir la pieza siguiente.
//
// Lee scripts/marketing/posts-publicados.jsonl (lo escribe la publicación) y,
// para cada reel con 24 h o más, pide: views, reach, saved, shares,
// total_interactions, ig_reels_avg_watch_time y follows (cada una aparte: la
// que Meta no dé queda null, nunca se estima). Se vuelve a medir cada día
// hasta que el reel cumple 7 días; entonces la medida queda «final».
// Medidas a edad fija para comparar reels (2026-12-17, «Que el robot
// aprenda»): `hitos.h24` (primera medida con 24-48 h) y `hitos.h72` (72-120
// h). Cada reel lleva también su franja (`publicacion`: día y hora LOCAL de
// su mercado), cuenta, duración del vídeo y las tasas derivadas (compartidos
// y guardados por alcance, retención = visionado medio / duración). Un reel
// que ya no existe en Instagram queda `borrado` (franjas.mjs lo cuenta −3).
// Las claves son el postId: el mismo reel se puede publicar dos veces con la
// misma campaña (Cantabria v1 borrado y v5, 17/12).
// Escribe datos-robots/marketing/reels-metricas.json con las medidas y el
// resumen de aprendizaje.mjs (puntuaciones y formatos vetados) y
// datos-robots/marketing/reels-aprendizaje.json (franjas.mjs: lo aprendido de
// franjas y formatos, que usa el elector de hueco).
//
// Sin token (o caducado) no mide, avisa y recalcula el resumen con lo que ya
// había: el robot sigue con lo aprendido hasta entonces.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clasificar, resumir, marcarRechazos } from "./aprendizaje.mjs";
import { cuentaDePieza } from "../cuentas.mjs";
import { aprender, lineaSemanal, momentoLocal, hitoDe, derivadas, DURACION_FORMATO, ZONA_HORARIA } from "./franjas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..");
export const RUTA_METRICAS = join(RAIZ, "datos-robots", "marketing", "reels-metricas.json");
export const RUTA_REGISTRO = join(RAIZ, "datos-robots", "marketing", "reels-datos-piezas.json");
export const RUTA_APRENDIZAJE = join(RAIZ, "datos-robots", "marketing", "reels-aprendizaje.json");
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

// ¿Toca medir este reel ahora? (pura). Desde las 24 h; luego una vez al día
// hasta los 7 días, y siempre que haya un hito (24 h, 72 h) sin medir.
export function tocaMedir(post, previa, ahora = Date.now()) {
  const edad = ahora - new Date(post.fecha).getTime();
  if (!(edad >= 24 * H)) return false;
  if (!previa) return true;
  if (previa.final || previa.borrado) return false;
  const hito = hitoDe(edad / H);
  if (hito && !previa.hitos?.[hito]) return true;
  return edad >= 7 * 24 * H || ahora - new Date(previa.medidoEn).getTime() >= 24 * H;
}

// Duración del vídeo (s): la del registro del robot; si no, la del MP4 del
// árbol (ffprobe); si no, la típica del formato; si no, null.
function duracionDe(clase, entrada) {
  if (entrada?.duracionS) return entrada.duracionS;
  if (entrada?.fichero && existsSync(join(RAIZ, entrada.fichero))) {
    try {
      const d = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", join(RAIZ, entrada.fichero)], { encoding: "utf8" }));
      if (d > 0) return +d.toFixed(1);
    } catch { /* sin ffprobe: la típica */ }
  }
  return DURACION_FORMATO[clase?.formato] ?? null;
}

// Lo que se guarda de cada reel además de las medidas (pura salvo duracionDe).
export function enriquecer(r, registro = [], duracion = duracionDe) {
  const clase = clasificar(r.campana, registro) || {};
  const mercado = clase.mercado || r.mercado || "es";
  const entrada = registro.find((p) => p.campana === r.campana);
  const duracionS = entrada?.duracionS ?? r.duracionS ?? duracion({ ...r, ...clase }, entrada);
  const out = { ...r, ...clase, mercado, cuenta: cuentaDePieza({ ...entrada, campana: r.campana, mercado }), publicacion: momentoLocal(r.publicadoEn, ZONA_HORARIA[mercado] || ZONA_HORARIA.es), duracionS };
  if (r.medidas) out.derivadas = derivadas(r.medidas, duracionS);
  if (r.hitos) out.hitos = Object.fromEntries(Object.entries(r.hitos).map(([k, h]) => [k, { ...h, ...derivadas(h, duracionS) }]));
  return out;
}

// ¿Existe aún el reel en Instagram? false = borrado (error 100 de Graph API:
// «does not exist» / «Unsupported get request»).
async function existe(postId, token) {
  const r = await fetch(`${API}/${postId}?fields=id&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (d?.error && (d.error.code === 190 || (d.error.type === "OAuthException" && d.error.code !== 100))) {
    const e = new Error(`token: ${d.error.message}`);
    e.token = true;
    throw e;
  }
  if (d?.error && (d.error.code === 100 || /does not exist|Unsupported get request/i.test(d.error.message || ""))) return false;
  return true;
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
  // Clave: el postId (una campaña puede tener dos publicaciones: Cantabria v1 y v5).
  const porPost = new Map(datos.reels.map((r) => [r.postId || r.campana, r]));
  const ahora = Date.now();
  let medidos = 0;
  if (!token) {
    console.log("::warning::Sin META_PAGE_ACCESS_TOKEN: no se miden reels nuevos; el robot sigue con lo aprendido.");
  } else {
    try {
      for (const post of leerPosts()) {
        if (post.red && post.red !== "instagram") continue;
        if (!/reel/.test(String(post.campana || ""))) continue;
        const clave = post.postId || post.campana;
        const previa = porPost.get(clave);
        if (!tocaMedir(post, previa, ahora)) continue;
        const edadHoras = Math.round((ahora - new Date(post.fecha).getTime()) / H);
        const base = { campana: post.campana, postId: post.postId, issueNumber: post.issueNumber ?? null, publicadoEn: post.fecha, ...(previa?.hitos ? { hitos: previa.hitos } : {}) };
        if (!(await existe(post.postId, token))) {
          // Con el token de España solo se ve la cuenta de España: un reel de
          // otra cuenta que nunca se midió no es un borrado.
          if (cuentaDePieza({ campana: post.campana }) !== "es" && !previa?.medidas) {
            console.log(`${post.campana} (${post.postId}): no se ve con el token de España (otra cuenta); no se mide.`);
            continue;
          }
          porPost.set(clave, { ...previa, ...base, borrado: true, borradoVistoEn: new Date(ahora).toISOString(), edadHoras });
          console.log(`✗ ${post.campana} (${post.postId}): ya no existe en Instagram; cuenta como borrado.`);
          continue;
        }
        const medidas = {};
        for (const [api, campo] of METRICAS) medidas[campo] = await metrica(post.postId, api, token);
        if (medidas.reproducciones == null && medidas.alcance == null) {
          console.log(`Sin métricas para ${post.campana} (${post.postId}); otro día.`);
          continue;
        }
        const hitos = { ...(previa?.hitos || {}) };
        const hito = hitoDe(edadHoras);
        if (hito && !hitos[hito]) hitos[hito] = { ...medidas, edadHoras };
        porPost.set(clave, {
          ...base, medidas, ...(Object.keys(hitos).length ? { hitos } : {}),
          medidoEn: new Date(ahora).toISOString(), edadHoras, final: edadHoras >= 7 * 24,
        });
        medidos++;
        console.log(`✓ ${post.campana}: ${JSON.stringify(medidas)}${hito ? ` (hito ${hito})` : ""}`);
      }
    } catch (e) {
      if (!e.token) throw e;
      console.log(`::warning::El token de Meta no vale (${e.message}); no se mide nada hoy.`);
    }
  }
  // Clasificación, franja, duración y tasas al día (el registro del robot puede haber crecido).
  const reels = [...porPost.values()].map((r) => enriquecer(r, registro))
    .sort((a, b) => String(a.publicadoEn).localeCompare(String(b.publicadoEn)));
  // Borrados en Instagram antes de 72 h: cuentan como un descarte (−3) en su formato.
  const borrados = reels.filter((r) => r.borrado && !r.hitos?.h72 && r.formato).map((r) => ({ ...r, rechazada: true }));
  const resumen = resumir(reels.filter((r) => !r.borrado), [...registro.filter((p) => p.rechazada), ...borrados]);
  mkdirSync(dirname(RUTA_METRICAS), { recursive: true });
  writeFileSync(RUTA_METRICAS, JSON.stringify({
    actualizado: new Date(ahora).toISOString(),
    nota: "Métricas reales de Instagram de cada reel (24 h a 7 días tras publicar; hitos h24 y h72 = medidas a edad fija; null = Meta no la da). Puntuación: aprendizaje.mjs; franjas: franjas.mjs.",
    reels, resumen,
  }, null, 1) + "\n");
  const ap = aprender(reels, { ahora: new Date(ahora).toISOString() });
  writeFileSync(RUTA_APRENDIZAJE, JSON.stringify(ap, null, 1) + "\n");
  console.log(`Medidos hoy: ${medidos}. Formatos: ${JSON.stringify(resumen.formatos)}. Vetados: ${resumen.vetados.join(", ") || "ninguno"}.`);
  console.log(lineaSemanal(ap));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
