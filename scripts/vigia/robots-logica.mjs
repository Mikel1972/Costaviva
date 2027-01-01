// scripts/vigia/robots-logica.mjs — lógica pura del vigía de robots
// (2027-01-01, Mikel: «revisar que no haya nada roto»). Sin red: la usa
// scripts/vigia/robots.mjs y la prueba test/vigia-robots.test.js.
//
// Tres cosas que antes nadie miraba juntas:
//  1. Robots programados que se han parado en silencio (GitHub deja de
//     lanzarlos, alguien los desactiva, o fallan una y otra vez sin que
//     nadie lo vea): flota-ais.yml llevó 33 ejecuciones seguidas en rojo del
//     30/12 al 01/01 y solo lo vio el vigía de frescura, de refilón.
//  2. El despliegue de Cloudflare Pages del último commit de main.
//  3. Publicaciones en Instagram/Facebook sin su Issue de PIEZA con la
//     etiqueta «marketing» (o con «veto»).

import { agruparCausaRaiz } from "../robots/mapa-logica.mjs";

const MIN = 60_000;
const H = 60 * MIN;

// ---------- cron (5 campos, UTC, como GitHub) ----------
function campo(txt, min, max) {
  const valores = new Set();
  for (const parte of String(txt).split(",")) {
    const [rango, pasoTxt] = parte.split("/");
    const paso = pasoTxt ? Number(pasoTxt) : 1;
    let a, b;
    if (rango === "*") { a = min; b = max; }
    else if (rango.includes("-")) { [a, b] = rango.split("-").map(Number); }
    else { a = Number(rango); b = pasoTxt ? max : a; }
    if (![a, b, paso].every(Number.isFinite) || paso <= 0) throw new Error(`cron no entendido: ${txt}`);
    for (let v = a; v <= b; v += paso) valores.add(v);
  }
  return valores;
}

export function parsearCron(expr) {
  const f = String(expr).trim().split(/\s+/);
  if (f.length !== 5) throw new Error(`cron no entendido: ${expr}`);
  const dow = campo(f[4], 0, 7);
  if (dow.has(7)) dow.add(0);
  return {
    min: campo(f[0], 0, 59), hora: campo(f[1], 0, 23), dia: campo(f[2], 1, 31), mes: campo(f[3], 1, 12), dow,
    diaLibre: f[2] === "*", dowLibre: f[4] === "*",
  };
}

function encaja(c, d) {
  if (!c.min.has(d.getUTCMinutes()) || !c.hora.has(d.getUTCHours()) || !c.mes.has(d.getUTCMonth() + 1)) return false;
  const porDia = c.dia.has(d.getUTCDate());
  const porDow = c.dow.has(d.getUTCDay());
  // Regla de cron: si los dos están restringidos, basta con uno.
  if (!c.diaLibre && !c.dowLibre) return porDia || porDow;
  return porDia && porDow;
}

// Última hora programada (en ms) en o antes de `hasta`, mirando como mucho
// `ventanaDias` atrás. null si no hay ninguna (p. ej. un cron anual).
export function ultimaProgramada(crons, hasta, ventanaDias = 40) {
  const cs = crons.map(parsearCron);
  let t = Math.floor(hasta / MIN) * MIN;
  const limite = t - ventanaDias * 24 * H;
  for (; t >= limite; t -= MIN) {
    const d = new Date(t);
    if (cs.some((c) => encaja(c, d))) return t;
  }
  return null;
}

// Extrae las líneas `- cron: "..."` del YAML (sin librería: el formato del
// repo es siempre ese) y si tiene `push:` a main (para la comprobación de CI).
export function cronsDeYaml(texto) {
  const crons = [];
  for (const m of String(texto).matchAll(/^\s*-\s*cron:\s*["']([^"']+)["']/gm)) crons.push(m[1].trim());
  return crons;
}

// ---------- evaluación de un workflow programado ----------
// runs: workflow_runs de la API (cualquier evento). Se ignoran pull_request
// y push: lo que importa es que el robot siga corriendo solo.
export const HOLGURA_RETRASO = 12 * H; // GitHub llega a lanzar los cron 8 h tarde
export const FALLOS_SEGUIDOS = 3;

export function evaluarWorkflow({ fichero, nombre, estado, crons, runs, creado }, ahora = Date.now()) {
  const problemas = [];
  if (estado === "disabled_inactivity") problemas.push("GitHub lo desactivó por inactividad del repo: no se lanza solo");
  if (estado === "disabled_manually") return { fichero, nombre, problemas, nota: "desactivado a mano (decisión de alguien: no se vigila)" };
  const propios = (runs || []).filter((r) => r.event !== "pull_request" && r.event !== "push");
  if (crons.length) {
    let esperado = null;
    try { esperado = ultimaProgramada(crons, ahora - HOLGURA_RETRASO); } catch (e) { problemas.push(String(e.message)); }
    // Un workflow recién añadido no "ha dejado de correr": su primera hora
    // programada aún no ha llegado (vigia-encuadre-camaras.yml, 2027-01-01).
    const desde = Date.parse(creado || "");
    if (esperado != null && !(Number.isFinite(desde) && esperado < desde)) {
      const ultimo = Math.max(-Infinity, ...propios.map((r) => Date.parse(r.created_at)));
      // 5 minutos antes de la hora: GitHub a veces lanza un pelín antes.
      if (!(ultimo >= esperado - 5 * MIN)) {
        const hace = Number.isFinite(ultimo) ? `${Math.round((ahora - ultimo) / H)} h` : "nunca (en las últimas ejecuciones)";
        problemas.push(`no corre desde hace ${hace}; tocaba el ${new Date(esperado).toISOString().slice(0, 16).replace("T", " ")} UTC`);
      }
    }
  }
  const terminados = propios.filter((r) => r.status === "completed" && ["success", "failure", "timed_out", "startup_failure"].includes(r.conclusion));
  const ultimos = terminados.slice(0, FALLOS_SEGUIDOS);
  if (ultimos.length === FALLOS_SEGUIDOS && ultimos.every((r) => r.conclusion !== "success")) {
    problemas.push(`${FALLOS_SEGUIDOS} ejecuciones seguidas en rojo (la última, ${String(ultimos[0].created_at).slice(0, 16).replace("T", " ")} UTC)`);
  }
  return { fichero, nombre, problemas };
}

// ---------- CI de main ----------
// El último run terminado en main (push) de los workflows de pruebas.
export function evaluarCiMain(runsPorFichero) {
  const problemas = [];
  for (const [fichero, runs] of Object.entries(runsPorFichero)) {
    const t = (runs || []).find((r) => r.status === "completed" && r.conclusion !== "cancelled" && r.conclusion !== "skipped");
    if (t && t.conclusion !== "success") problemas.push(`${fichero}: el último push a main salió ${t.conclusion} (${String(t.head_sha).slice(0, 7)})`);
  }
  return problemas;
}

// ---------- despliegue de Cloudflare Pages ----------
// commits: [{ sha, fecha, checks: [{ name, conclusion, status }] }] del más
// nuevo al más viejo. Vale el más reciente que tenga el check terminado.
export function evaluarDespliegue(commits, ahora = Date.now()) {
  for (const c of commits || []) {
    const ch = (c.checks || []).find((x) => /cloudflare pages/i.test(x.name || ""));
    if (!ch) continue;
    if (ch.status !== "completed") {
      if (ahora - Date.parse(c.fecha) > 2 * H) return { problema: `el despliegue de ${c.sha.slice(0, 7)} lleva más de 2 h sin terminar` };
      continue;
    }
    if (ch.conclusion === "success") return { ok: true, sha: c.sha };
    return { problema: `el último despliegue de Cloudflare Pages (${c.sha.slice(0, 7)}) salió ${ch.conclusion}: producción se quedó en la versión anterior` };
  }
  return { nota: "sin despliegues de Cloudflare Pages en los últimos commits (no comprobable)" };
}

// ---------- publicaciones de marketing ----------
// posts: líneas de posts-publicados.jsonl y posts-facebook.jsonl.
// issues: { [numero]: { etiquetas: [...] } | null (no existe) }.
export function evaluarMarketing(posts, issues, ahora = Date.now(), dias = 14) {
  const problemas = [];
  const vistos = new Map();
  for (const p of posts || []) {
    const t = Date.parse(p.fecha);
    if (!(ahora - t <= dias * 24 * H)) continue;
    const donde = `${p.red} ${String(p.fecha).slice(0, 10)} (${p.campana || p.postId})`;
    const n = String(p.issueNumber || "").trim();
    if (!/^\d+$/.test(n)) { problemas.push(`${donde}: publicado sin Issue de PIEZA`); continue; }
    const i = issues[n];
    if (!i) problemas.push(`${donde}: su Issue #${n} no existe`);
    else if (!i.etiquetas.includes("marketing")) problemas.push(`${donde}: su Issue #${n} no tiene la etiqueta «marketing»`);
    else if (i.etiquetas.includes("veto")) problemas.push(`${donde}: su Issue #${n} tiene «veto» y aun así se publicó`);
    const clave = `${p.red}|${p.cuenta || ""}|${p.campana || ""}`;
    if (p.campana && vistos.has(clave)) problemas.push(`${donde}: la misma pieza se publicó dos veces en ${p.red}`);
    vistos.set(clave, true);
  }
  return problemas;
}

// ---------- causa raíz (mapa de dependencias) ----------
// Si varios robots están en rojo o parados y uno de ellos deja lo que usan
// los otros (scripts/robots/mapa-logica.mjs), se avisa una vez: «causa raíz:
// X; afecta a: Y, Z», en vez de un aviso por robot. `aristas` del mapa
// ([{ de, a }]); sin mapa (null), un aviso por robot como antes.
export function lineasRobotsRotos(rotos, aristas) {
  const porFichero = new Map(rotos.map((r) => [r.fichero, r]));
  const linea = (r) => `${r.fichero} («${r.nombre}»): ${r.problemas.join("; ")}`;
  if (!aristas) return rotos.map((r) => `- ❌ ${linea(r)}`);
  const { grupos, sueltos } = agruparCausaRaiz(rotos.map((r) => r.fichero), aristas);
  const l = [];
  for (const g of grupos) {
    l.push(`- ❌ causa raíz: ${linea(porFichero.get(g.raiz))}; afecta a: ${g.afectados.join(", ")} (usan lo que deja ${g.raiz}: se arregla primero este)`);
  }
  for (const f of sueltos) l.push(`- ❌ ${linea(porFichero.get(f))}`);
  return l;
}
