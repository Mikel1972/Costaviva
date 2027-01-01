// scripts/marketing/reels-datos/serie.mjs — serie HORARIA de las métricas de
// cada reel durante sus primeros 7 días (2026-12-19, Mikel: «que el robot de
// reels guarde las métricas disponibles para aprender»; parte 1: solo
// capturar, los gráficos vendrán después). Sin IA, sin APIs de pago.
//
// Instagram solo da el valor acumulado de ahora: si no se guarda cada hora,
// la curva (cómo arranca un reel, cuándo se para) se pierde. Esto NO toca
// metricas.mjs (medidas diarias e hitos h24/h72 del aprendizaje): es aparte.
//
// Cada pasada (reels-serie.yml, cada hora):
//   1. Reels de menos de 7 días: los de scripts/marketing/posts-publicados.jsonl
//      (traen campaña e Issue) más los REELS de la lista de medios de cada
//      cuenta (por si alguno se publicó a mano). Cada uno con el token de SU
//      cuenta (cuentas.mjs: es, nz y pt si está configurada).
//   2. Una llamada de insights por reel con todas las métricas candidatas. Si
//      Meta rechaza alguna (error 100), se prueba cada una sola, la rechazada
//      se apunta en reels-serie-estado.json y no se vuelve a pedir (se avisa
//      una vez).
//   3. Una línea por reel en datos-robots/marketing/reels-serie/AAAA-MM.jsonl
//      ({t, cuenta, media_id, campana, issue, publicado,
//      horas_desde_publicacion, ...métricas}; null = Meta no la dio).
//   4. Una línea del embudo de la web en datos-robots/marketing/embudo-horario/
//      AAAA-MM.jsonl: acumulados del día (hora de Madrid, como
//      visitas_publicas) de empieza, paso_cta, paso_alta_enlace,
//      paso_alta_google y vacia (total y por fuente): visitas anónimas, sin
//      recuentos de personas. Solo con SUPABASE_SERVICE_ROLE_KEY; sin ella,
//      se salta.
//   5. PRIVACIDAD (Mikel, 2027-01-01): las altas del día y el total de
//      usuarios (auth.users) NO van al repo, que es público. Se escriben en
//      el fichero de EMBUDO_PRIVADO (fuera del repo, en $RUNNER_TEMP) y
//      reels-serie.yml los sube a Mikel1972/comun (privado),
//      kpis/costaviva/embudo-horario/AAAA-MM.jsonl. Sin EMBUDO_PRIVADO no se
//      leen. Nunca se imprimen en el log (también es público).
// Un fichero por mes para que ninguno crezca sin fin.
//
// Errores: token caducado o límite de Meta → aviso y se sigue con la otra
// cuenta; nunca rojo por un reel. Nunca imprime tokens.
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CUENTAS, cuentaDePieza, credenciales } from "../cuentas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..");
const RUTA_POSTS = join(AQUI, "..", "posts-publicados.jsonl");
const DIR_DATOS = join(RAIZ, "datos-robots", "marketing");
const RUTA_ESTADO = join(DIR_DATOS, "reels-serie-estado.json");
const API = "https://graph.facebook.com/v21.0";
const H = 3600 * 1000;
export const DIAS_SERIE = 7;

// Métricas candidatas de insights para REELS. La que Meta rechace se apunta
// en el estado y deja de pedirse.
export const METRICAS_SERIE = [
  "views", "reach", "saved", "shares", "likes", "comments", "total_interactions",
  "ig_reels_avg_watch_time", "ig_reels_video_view_total_time", "follows", "profile_visits",
];

export const PAGINAS_EMBUDO = ["empieza", "paso_cta", "paso_alta_enlace", "paso_alta_google", "vacia"];

// Reels dentro de la ventana de 7 días (pura). `posts` = líneas de
// posts-publicados.jsonl; `medios` = [{id, cuenta, timestamp,
// media_product_type}] de la lista de cada cuenta. Una entrada por media_id;
// el registro manda (trae campaña e Issue).
export function reelsEnVentana(posts = [], medios = [], ahora = Date.now(), dias = DIAS_SERIE) {
  const dentro = (fecha) => {
    const edad = ahora - new Date(fecha).getTime();
    return Number.isFinite(edad) && edad >= 0 && edad < dias * 24 * H;
  };
  // La cuenta la dice la lista de medios de cada cuenta (el reel de Kaikōura
  // no lleva «-nz» en la campaña); si no aparece, la de su campaña.
  const cuentaMedio = new Map(medios.filter((m) => m?.id).map((m) => [String(m.id), m.cuenta]));
  const out = new Map();
  for (const p of posts) {
    if (!p?.postId || (p.red && p.red !== "instagram")) continue;
    if (!/reel/.test(String(p.campana || ""))) continue;
    if (!dentro(p.fecha)) continue;
    out.set(String(p.postId), {
      media_id: String(p.postId), cuenta: cuentaMedio.get(String(p.postId)) || cuentaDePieza({ campana: p.campana }),
      campana: p.campana, issue: p.issueNumber != null ? Number(p.issueNumber) : null, publicado: p.fecha,
    });
  }
  for (const m of medios) {
    if (!m?.id || out.has(String(m.id))) continue;
    if (m.media_product_type !== "REELS" || !dentro(m.timestamp)) continue;
    out.set(String(m.id), { media_id: String(m.id), cuenta: m.cuenta, campana: null, issue: null, publicado: new Date(m.timestamp).toISOString() });
  }
  return [...out.values()].sort((a, b) => String(a.publicado).localeCompare(String(b.publicado)));
}

// Valor de una métrica en la respuesta de insights (pura).
export function valorInsight(datos, nombre) {
  const m = datos?.data?.find((x) => x.name === nombre);
  const v = m?.values?.[0]?.value ?? m?.total_value?.value;
  return typeof v === "number" ? v : null;
}

// Línea de la serie (pura). Todas las métricas pedidas aparecen (null si no).
export function lineaSerie(reel, valores, ahora = Date.now(), metricas = METRICAS_SERIE) {
  const horas = (ahora - new Date(reel.publicado).getTime()) / H;
  const l = {
    t: new Date(ahora).toISOString(), cuenta: reel.cuenta, media_id: reel.media_id,
    campana: reel.campana ?? null, issue: reel.issue ?? null, publicado: reel.publicado,
    horas_desde_publicacion: Math.round(horas * 10) / 10,
  };
  for (const m of metricas) l[m] = typeof valores?.[m] === "number" ? valores[m] : null;
  return l;
}

// Día de Madrid (AAAA-MM-DD), el de visitas_publicas (pura). Es a propósito:
// contar_visita_publica guarda el día en hora de Madrid.
export function diaMadrid(fecha = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(fecha));
}

// Línea del embudo (pura): filas de visitas_publicas del día. Solo visitas
// anónimas por página y fuente: va al repo público.
export function lineaEmbudo(filas = [], ahora = Date.now()) {
  const dia = diaMadrid(ahora);
  const paginas = {};
  for (const p of PAGINAS_EMBUDO) paginas[p] = { total: 0, fuentes: {} };
  for (const f of filas) {
    const p = paginas[f.pagina];
    if (!p) continue;
    const n = Number(f.visitas) || 0;
    p.total += n;
    const fuente = f.fuente || "desconocido";
    p.fuentes[fuente] = (p.fuentes[fuente] || 0) + n;
  }
  return { t: new Date(ahora).toISOString(), dia, ...paginas };
}

// Línea PRIVADA de altas (pura): fechas de alta de auth.users. Va solo a
// comun (privado), nunca al repo ni al log.
export function lineaAltas(altas = [], ahora = Date.now()) {
  const dia = diaMadrid(ahora);
  return { t: new Date(ahora).toISOString(), dia, altas_dia: altas.filter((c) => c && diaMadrid(c) === dia).length, usuarios_total: altas.length };
}

export const ficheroMes = (dir, ahora = Date.now()) => join(dir, `${new Date(ahora).toISOString().slice(0, 7)}.jsonl`);

// ── Red ────────────────────────────────────────────────────────────────────
class ErrorCuenta extends Error {}

async function graph(ruta, token) {
  const sep = ruta.includes("?") ? "&" : "?";
  let r;
  try {
    r = await fetch(`${API}/${ruta}${sep}access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(20000) });
  } catch (e) {
    return { error: { code: -1, message: `red: ${e.name}` } };
  }
  const d = await r.json().catch(() => ({}));
  const e = d?.error;
  if (e) {
    const msg = String(e.message || "");
    // Token caducado o límite de llamadas: para esta cuenta en esta pasada.
    if (e.code === 190 || [4, 17, 32, 613].includes(e.code) || (e.type === "OAuthException" && e.code !== 100 && !/metric/i.test(msg))) {
      throw new ErrorCuenta(`${e.code}: ${msg.slice(0, 120)}`);
    }
  }
  return d;
}

const rechazoDeMetrica = (e) => e && e.code === 100 && /metric|not supported|must be one of|no longer supported/i.test(String(e.message || ""));

async function insights(reel, token, estado, avisos) {
  const pedir = METRICAS_SERIE.filter((m) => !estado.rechazadas[m]);
  const d = await graph(`${reel.media_id}/insights?metric=${pedir.join(",")}`, token);
  if (!d.error) return Object.fromEntries(pedir.map((m) => [m, valorInsight(d, m)]));
  if (!rechazoDeMetrica(d.error)) {
    console.log(`::warning::${reel.campana || reel.media_id}: sin métricas (${d.error.code}: ${String(d.error.message || "").slice(0, 100)}).`);
    return null;
  }
  // Alguna métrica no vale: una a una, y las rechazadas fuera para siempre.
  const valores = {};
  for (const m of pedir) {
    const u = await graph(`${reel.media_id}/insights?metric=${m}`, token);
    if (u.error && rechazoDeMetrica(u.error)) {
      estado.rechazadas[m] = { desde: new Date().toISOString(), motivo: String(u.error.message || "").slice(0, 160) };
      avisos.push(m);
      continue;
    }
    valores[m] = u.error ? null : valorInsight(u, m);
  }
  return valores;
}

async function mediosDeCuenta(cuenta, cred) {
  if (!cred.igId) return [];
  const d = await graph(`${cred.igId}/media?fields=id,media_product_type,timestamp&limit=30`, cred.token);
  if (d.error) {
    console.log(`::warning::${cuenta}: no se pudo leer la lista de medios (${d.error.code}).`);
    return [];
  }
  return (d.data || []).map((m) => ({ ...m, cuenta }));
}

async function supabase(ruta) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${url}${ruta}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`${ruta.split("?")[0]}: HTTP ${r.status}`);
  return r.json();
}

async function embudo(ahora) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.log("::warning::Sin SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY: sin línea del embudo.");
    return null;
  }
  const dia = diaMadrid(ahora);
  const filas = await supabase(`/rest/v1/visitas_publicas?select=pagina,fuente,visitas&dia=eq.${dia}&pagina=in.(${PAGINAS_EMBUDO.join(",")})`);
  return lineaEmbudo(filas, ahora);
}

// Altas del día y total de usuarios, solo al fichero privado (EMBUDO_PRIVADO).
async function altasPrivadas(ahora) {
  const destino = process.env.EMBUDO_PRIVADO;
  if (!destino || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const altas = [];
  for (let page = 1; page < 50; page++) {
    const j = await supabase(`/auth/v1/admin/users?page=${page}&per_page=1000`);
    const us = j.users ?? [];
    for (const u of us) altas.push(u.created_at);
    if (us.length < 1000) break;
  }
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, JSON.stringify(lineaAltas(altas, ahora)) + "\n");
  return true;
}

function leerPosts() {
  if (!existsSync(RUTA_POSTS)) return [];
  return readFileSync(RUTA_POSTS, "utf8").split("\n").filter((l) => l.trim()).flatMap((l) => {
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}

function anadir(dir, lineas, ahora) {
  if (!lineas.length) return;
  mkdirSync(dir, { recursive: true });
  appendFileSync(ficheroMes(dir, ahora), lineas.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

async function main() {
  const ahora = Date.now();
  let estado = { rechazadas: {} };
  try { estado = { rechazadas: {}, ...JSON.parse(readFileSync(RUTA_ESTADO, "utf8")) }; } catch { /* primera vez */ }
  const rechazadasAntes = Object.keys(estado.rechazadas).length;

  const creds = {};
  const medios = [];
  for (const cuenta of Object.keys(CUENTAS)) {
    const c = credenciales(cuenta);
    if (!c?.token) { console.log(`Cuenta ${cuenta}: sin token, no se mide.`); continue; }
    creds[cuenta] = c;
    try { medios.push(...(await mediosDeCuenta(cuenta, c))); } catch (e) {
      console.log(`::warning::Cuenta ${cuenta}: ${e.message}; no se mide en esta pasada.`);
      delete creds[cuenta];
    }
  }

  const reels = reelsEnVentana(leerPosts(), medios, ahora);
  const lineas = [];
  const avisos = [];
  const cuentasCaidas = new Set();
  for (const reel of reels) {
    const c = creds[reel.cuenta];
    if (!c || cuentasCaidas.has(reel.cuenta)) continue;
    try {
      const v = await insights(reel, c.token, estado, avisos);
      if (!v) continue;
      const l = lineaSerie(reel, v, ahora, METRICAS_SERIE.filter((m) => !estado.rechazadas[m]));
      lineas.push(l);
      console.log(`✓ ${reel.cuenta} ${reel.campana || reel.media_id} (${l.horas_desde_publicacion} h): views ${l.views}, reach ${l.reach}`);
    } catch (e) {
      if (!(e instanceof ErrorCuenta)) throw e;
      console.log(`::warning::Cuenta ${reel.cuenta}: Meta no deja seguir (${e.message}); se salta en esta pasada.`);
      cuentasCaidas.add(reel.cuenta);
    }
  }
  for (const m of avisos) console.log(`::warning::Meta rechaza la métrica «${m}» para reels: no se vuelve a pedir (reels-serie-estado.json).`);
  anadir(join(DIR_DATOS, "reels-serie"), lineas, ahora);

  try {
    const e = await embudo(ahora);
    if (e) {
      anadir(join(DIR_DATOS, "embudo-horario"), [e], ahora);
      console.log(`Embudo ${e.dia}: empieza ${e.empieza.total}, paso_cta ${e.paso_cta.total}, alta_enlace ${e.paso_alta_enlace.total}.`);
    }
  } catch (e) {
    console.log(`::warning::Embudo sin leer: ${e.message}`);
  }
  try {
    console.log((await altasPrivadas(ahora)) ? "Altas del día: en el fichero privado (van a comun)." : "Sin EMBUDO_PRIVADO: altas sin leer.");
  } catch (e) {
    console.log(`::warning::Altas sin leer: ${e.message}`);
  }

  if (Object.keys(estado.rechazadas).length !== rechazadasAntes) {
    mkdirSync(DIR_DATOS, { recursive: true });
    writeFileSync(RUTA_ESTADO, JSON.stringify(estado, null, 1) + "\n");
  }
  console.log(`Reels en ventana: ${reels.length}; líneas: ${lineas.length}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
