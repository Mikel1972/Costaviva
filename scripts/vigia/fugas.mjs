// scripts/vigia/fugas.mjs — vigía de fugas desde fuera (2027-01-01). Solo
// GET, sin sesión, con la clave publicable (la misma que ve cualquiera en la
// web). Lógica en fugas-logica.mjs (test/vigia-fugas.test.js).
//
//   node scripts/vigia/fugas.mjs [--json salida.json]
//
// Sale con 1 si encuentra algo. Nunca imprime filas ni valores: solo la
// tabla o la ruta y el tipo de dato.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../../assets/js/supabase-publica.js";
import { evaluarTablaAnon, evaluarFunction, functionsConGet, SOLO_CON_SESION } from "./fugas-logica.mjs";
import { UA_VIGIA } from "./paginas.mjs";
import { evaluarAjustesAuth, evaluarSondaCaptcha, EMAIL_SONDA } from "./auth-logica.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ORIGEN = process.env.ORIGEN || "https://costaviva.org";
// Un JWT con forma correcta y firma inventada: Supabase tiene que rechazarlo.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const TOKEN_FALSO = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "00000000-0000-0000-0000-000000000000", role: "authenticated" })}.firmainventadafirmainventada`;

async function get(url, cab = {}, ms = TIEMPO.datos) {
  const r = await fetchConTiempo(url, { headers: { "user-agent": UA_VIGIA, ...cab }, redirect: "manual" }, ms);
  return { status: r.status, cuerpo: await r.text() };
}

const problemas = [];
const avisos = [];

// 1. Cada tabla de public, sin sesión.
const baseline = JSON.parse(readFileSync(join(RAIZ, "supabase", "baseline-seguridad.json"), "utf8"));
const tablas = baseline.tablas.map((t) => t.tablename).sort();
for (const t of tablas) {
  try {
    const r = await get(`${SUPABASE_URL}/rest/v1/${encodeURIComponent(t)}?select=*&limit=5`, { apikey: SUPABASE_PUBLISHABLE_KEY });
    const p = evaluarTablaAnon(t, r.status, r.cuerpo);
    if (p) problemas.push(p);
  } catch (e) { avisos.push(`${t}: no comprobado (${String(e.message).slice(0, 80)})`); }
}

// 2. Cada Function con GET, sin sesión (y con token falso las de sesión).
const dirF = join(RAIZ, "functions");
const nombres = functionsConGet(readdirSync(dirF).filter((n) => n.endsWith(".js")).map((nombre) => ({ nombre, texto: readFileSync(join(dirF, nombre), "utf8") })));
for (const n of nombres) {
  try {
    const r = await get(`${ORIGEN}/${n}`, {}, TIEMPO.propia);
    let statusTokenFalso = null;
    if (SOLO_CON_SESION.includes(n)) statusTokenFalso = (await get(`${ORIGEN}/${n}`, { authorization: `Bearer ${TOKEN_FALSO}` }, TIEMPO.propia)).status;
    problemas.push(...evaluarFunction(n, { status: r.status, cuerpo: r.cuerpo, statusTokenFalso }));
  } catch (e) { avisos.push(`/${n}: no comprobado (${String(e.message).slice(0, 80)})`); }
}

// 3. Puertas de Supabase Auth (ataques de credenciales): ajustes públicos y
// CAPTCHA exigido en el servidor. Email inventado de un dominio .invalid.
let auth = 0;
try {
  const r = await get(`${SUPABASE_URL}/auth/v1/settings`, { apikey: SUPABASE_PUBLISHABLE_KEY });
  let a = null;
  try { a = JSON.parse(r.cuerpo); } catch {}
  for (const p of evaluarAjustesAuth(a)) problemas.push(`Auth: ${p}`);
  const post = async (ruta, cuerpo) => {
    const x = await fetchConTiempo(`${SUPABASE_URL}/auth/v1/${ruta}`, { method: "POST", headers: { "user-agent": UA_VIGIA, apikey: SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json" }, body: JSON.stringify(cuerpo) }, TIEMPO.usuario);
    return { status: x.status, cuerpo: await x.text() };
  };
  for (const [ruta, cuerpo] of [
    ["otp", { email: EMAIL_SONDA, create_user: false }],
    ["token?grant_type=password", { email: EMAIL_SONDA, password: "no-es-una-contrasena" }],
    ["recover", { email: EMAIL_SONDA }],
  ]) {
    const x = await post(ruta, cuerpo);
    const p = evaluarSondaCaptcha(`/auth/v1/${ruta.split("?")[0]}`, x.status, x.cuerpo);
    if (p) problemas.push(`Auth: ${p}`);
    auth++;
  }
} catch (e) { avisos.push(`Auth: no comprobado (${String(e.message).slice(0, 80)})`); }

const l = [`Fugas: ${tablas.length} tablas y ${nombres.length} Functions de GET mirados sin sesión; ${auth} puertas de Auth probadas sin CAPTCHA.`];
for (const p of problemas) l.push(`- ❌ ${p}`);
for (const a of avisos) l.push(`- ⚠️ ${a}`);
if (!problemas.length) l.push("Ninguna fuga: anon no lee tablas privadas y ninguna respuesta pública lleva emails, tokens, claves ni ids de usuario.");
console.log(l.join("\n"));
const i = process.argv.indexOf("--json");
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify({ problemas, avisos }, null, 2));
process.exit(problemas.length ? 1 : 0);
