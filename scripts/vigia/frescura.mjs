// Vigía de frescura (2026-12-02). Sin IA, solo GET/HEAD y lecturas de una
// columna de fecha. Comprueba que cada dato que enseña Costaviva es de hoy (o
// de su cadencia) Y que la app enseña lo último que hay en su fuente.
// Campos y umbrales: scripts/vigia/frescura-campos.mjs. Lógica pura:
// scripts/vigia/frescura-logica.mjs.
//
//   node scripts/vigia/frescura.mjs [--json datos-robots/frescura.json] [--texto /tmp/frescura.txt] [--sin-rojo]
//
// Sale con código 1 si algún campo está viejo (salvo --sin-rojo).
// Con SUPABASE_SERVICE_ROLE_KEY lee también las tablas que no son públicas;
// sin ella, esas salen «no comprobable». Nunca imprime la clave ni filas: solo
// el nombre de la tabla y la fecha más nueva de una columna.
import { appendFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { UA_VIGIA } from "./paginas.mjs";
import { CAMPOS } from "./frescura-campos.mjs";
import { EXTRACTORES, aMs, medidaTablaVacia, evaluar, clavesSinUmbral, tablaMarkdown, textoInforme, resultadoJson } from "./frescura-logica.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ORIGEN = process.env.ORIGEN || "https://costaviva.org";
const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const PUBLICA = "sb_publishable_lejW5ahh4yJ581PsI4ES4g_blUIkhLG";
const STORAGE = `${SUPABASE}/storage/v1/object/public/fuentes-gratuitas`;
const REPO = process.env.GITHUB_REPOSITORY || "Mikel1972/Costaviva";

function argumento(nombre) {
  const i = process.argv.indexOf(nombre);
  return i > 0 ? process.argv[i + 1] : null;
}

async function getJson(url, cabeceras = {}) {
  const r = await fetchConTiempo(url, { headers: { "user-agent": UA_VIGIA, ...cabeceras } }, TIEMPO.datos);
  const texto = await r.text();
  if (!r.ok) {
    const e = new Error(`HTTP ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return { datos: JSON.parse(texto), cabeceras: Object.fromEntries(r.headers) };
}

async function getGithub(ruta) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
  const cab = { accept: "application/vnd.github+json" };
  if (token) cab.authorization = `Bearer ${token}`;
  const url = `https://api.github.com/repos/${REPO}/${ruta}`;
  // El repo es público: con un token que no vale (401), sin token.
  const { datos } = await getJson(url, cab).catch((e) => (e.status === 401 && token ? getJson(url, { accept: cab.accept }) : Promise.reject(e)));
  return datos;
}

const motivo = (e) => String(e?.message || e).slice(0, 160);

async function medir(c, ctx) {
  try {
    switch (c.lector) {
      case "prevision": {
        if (!ctx.prevision) ctx.prevision = getJson(`${ORIGEN}/prevision`);
        const { datos, cabeceras } = await ctx.prevision;
        return EXTRACTORES[c.extraer](datos, { cabeceras, ahora: ctx.ahora });
      }
      case "endpoint": {
        const { datos, cabeceras } = await getJson(`${ORIGEN}${c.ruta}`);
        return EXTRACTORES[c.extraer](datos, { cabeceras, ahora: ctx.ahora });
      }
      case "storage": {
        const r = await fetchConTiempo(`${STORAGE}/${c.ruta}`, { method: "HEAD", headers: { "user-agent": UA_VIGIA } }, TIEMPO.datos);
        // Supabase da 400 a un objeto que no existe.
        if (r.status === 404 || r.status === 400) return { fecha: null, problema: "el fichero no existe en el bucket" };
        if (!r.ok) return { error: `HTTP ${r.status}` };
        const lm = r.headers.get("last-modified");
        return { fecha: aMs(lm), detalle: lm ? undefined : "sin Last-Modified" };
      }
      case "bd": {
        const clave = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
        if (c.solo_con_clave && !clave) return { no_comprobable: true, detalle: "tabla no pública: necesita SUPABASE_SERVICE_ROLE_KEY" };
        const k = clave || PUBLICA;
        const cab = { apikey: k, "user-agent": "costaviva-vigia/1.0 (+https://costaviva.org)" };
        if (clave) cab.authorization = `Bearer ${clave}`;
        const url = `${SUPABASE}/rest/v1/${c.tabla}?select=${c.columna}&${c.columna}=not.is.null&order=${c.columna}.desc&limit=1`;
        const { datos } = await getJson(url, cab);
        if (Array.isArray(datos) && !datos.length && c.vacia_si_workflow) {
          return medidaTablaVacia(await getGithub(`actions/workflows/${c.vacia_si_workflow}/runs?event=workflow_dispatch&status=success&per_page=5`));
        }
        if (!Array.isArray(datos) || !datos.length) return { fecha: null, problema: "tabla vacía (o RLS no deja leerla)" };
        return { fecha: aMs(datos[0][c.columna]) };
      }
      case "github": {
        const datos = await getGithub(`commits?path=${encodeURIComponent(c.ruta)}&per_page=1`);
        if (!datos.length) return { fecha: null, problema: "ningún commit toca el fichero" };
        return { fecha: aMs(datos[0].commit?.committer?.date) };
      }
      case "repo":
        return EXTRACTORES[c.extraer](null, { ahora: ctx.ahora, existe: (ruta) => existsSync(join(RAIZ, ruta)) });
      default:
        return { error: `lector desconocido ${c.lector}` };
    }
  } catch (e) {
    return { error: motivo(e) };
  }
}

export async function comprobar({ ahora = Date.now() } = {}) {
  const ctx = { ahora };
  const medidas = {};
  // De 4 en 4: pocas peticiones a la vez a la web y a Supabase.
  for (let i = 0; i < CAMPOS.length; i += 4) {
    const lote = CAMPOS.slice(i, i + 4);
    const r = await Promise.all(lote.map((c) => medir(c, ctx)));
    lote.forEach((c, j) => (medidas[c.id] = r[j]));
  }
  let clavesNuevas = [];
  try {
    if (ctx.prevision) clavesNuevas = clavesSinUmbral((await ctx.prevision).datos);
  } catch {}
  return { resultados: evaluar(medidas, { ahora }), clavesNuevas, ahora };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { resultados, clavesNuevas, ahora } = await comprobar();
  const tabla = tablaMarkdown(resultados);
  const texto = textoInforme(resultados, clavesNuevas);
  console.log(tabla);
  console.log("\n" + texto);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Frescura de los datos\n\n${texto}\n\n${tabla}\n`);
  }
  const json = argumento("--json");
  if (json) {
    mkdirSync(dirname(json), { recursive: true });
    writeFileSync(json, JSON.stringify(resultadoJson(resultados, { ahora, clavesNuevas }), null, 1) + "\n");
  }
  const t = argumento("--texto");
  if (t) writeFileSync(t, texto + "\n");
  const viejos = resultados.filter((r) => r.estado === "viejo");
  for (const r of viejos) console.log(`::error title=Dato viejo: ${r.id}::${r.nombre}: ${r.detalle}`);
  if (viejos.length && !process.argv.includes("--sin-rojo")) process.exit(1);
}
