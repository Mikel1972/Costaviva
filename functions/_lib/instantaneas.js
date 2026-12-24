// functions/_lib/instantaneas.js
// Lectura de las instantáneas que deja el workflow fuentes-gratuitas.yml en
// Supabase Storage (bucket público "fuentes-gratuitas"), 2026-10-08.
//
// Por qué instantáneas y no llamadas en vivo:
//   - Copernicus Marine no tiene una API de "un punto, ahora": se descarga el
//     modelo IBI con el toolbox (Python, con cuenta) una o dos veces al día.
//   - MET Norway pide no pasar de 20 peticiones/s en total y prevision.js
//     necesita 105 spots en una sola invocación; además las Pages Functions
//     del plan gratuito cortan a los 50 subrequests. Así que las peticiones
//     de muchos puntos leen una instantánea y solo el proxy del navegador
//     (un punto) llama a MET en vivo.
//
// Son datos públicos de previsión (ningún dato de usuarios), por eso el
// bucket es público de lectura; solo el workflow escribe (service_role).
import { fetchConTiempo } from "./fetch-con-tiempo.js";

export const BASE_INSTANTANEAS_DEFECTO =
  "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas";

// Más vieja que esto, no se sirve: mejor un error visible que una previsión
// de hace días con aspecto de actual.
export const MAX_EDAD_HORAS = 36;

export function baseInstantaneas(env) {
  const v = env && typeof env.FUENTES_GRATUITAS_URL === "string" ? env.FUENTES_GRATUITAS_URL.trim() : "";
  return (v || BASE_INSTANTANEAS_DEFECTO).replace(/\/+$/, "");
}

// Memoria por isolate (5 min): evita volver a bajar y parsear el mismo JSON
// en cada petición. Encima, la copia de la Cache API (leerConCache).
const memoria = new Map();
const MEMORIA_MS = 5 * 60 * 1000;

export function vaciarMemoriaInstantaneas() {
  memoria.clear();
  enCurso.clear();
}

// Devuelve el JSON, o null si no existe (404). Lanza si está caducada o si
// el almacén falla. `maxEdadHoras`: Infinity para datos del pasado (ERA5),
// que no caducan; `cacheTtl`: segundos que la copia se da por buena sin
// preguntar a Supabase.
// Caché propia en el edge (2026-11-20, aviso de Supabase: la cuota de
// "cached egress" del plan gratis superada). El `cf.cacheTtl` del fetch NO
// sirve aquí: supabase.co también está en Cloudflare y la petición va a SU
// caché, que Supabase cobra como egress. mar/ se regenera una vez al día
// (04:47 UTC): 6 h de frescura. Las rachas de ECMWF (atmosfera/rachas-*.json)
// cambian cada 12 h: 1 h.
// Los pasados de MET de días anteriores a ayer ya no cambian: 7 días
// (2026-12-14; antes cada centro de datos los revalidaba cada 15 min).
export function ttlEdge(ruta, cacheTtl = 900, ahora = Date.now()) {
  const pasado = /^atmosfera\/pasado\/[a-z]+\/(\d{4}-\d{2}-\d{2})-/.exec(String(ruta));
  if (pasado && Date.parse(`${pasado[1]}T00:00:00Z`) < ahora - 2 * 86400e3) return Math.max(cacheTtl, RETENER_S);
  if (String(ruta).startsWith("mar/")) return Math.max(cacheTtl, 6 * 3600);
  if (String(ruta).startsWith("atmosfera/rachas-")) return Math.max(cacheTtl, 3600);
  return cacheTtl;
}

// --- Lectura con caché y revalidación (2026-12-14) -------------------------
// Segundo aviso de Supabase (ciclo 3 dic - 3 ene: 8,8 GB de cached egress de
// 5 GB, restricción el 21 dic). La Cache API es POR CENTRO DE DATOS de
// Cloudflare: con ~55 centros (buscadores desde ORD, IAD, ATL...) cada uno
// volvía a bajar entero cada fichero al caducar su copia: prevision/es.json
// (0,56 MB) cada 10-15 min, atmosfera/pasado/es/<día> (que ya no cambia)
// cada 15 min, mar/celdas/* cada 6 h. ~1,3 GB/día solo desde las Functions.
// Ahora la copia se guarda RETENER_S (7 días) con su ETag y su hora; pasada
// la frescura se pregunta a Supabase con If-None-Match: si no ha cambiado
// contesta 304, sin cuerpo (0 bytes de egress), y se renueva la hora. Solo
// se baja de nuevo lo que de verdad cambió. Si Supabase falla (o restringe
// el proyecto: 402), se sirve la copia guardada; la edad máxima la sigue
// vigilando quien llama (comprobarEdad, MAX_EDAD_PRECALCULADA_MIN).
export const RETENER_S = 7 * 86400;
const H_GUARDADO = "x-cv-guardado";
const H_ETAG = "x-cv-etag";

// Binding de Workers KV de las Functions (Pages → Settings → Bindings).
export function kvFuentes(env) {
  const kv = env && env.FUENTES_KV;
  return kv && typeof kv.getWithMetadata === "function" && typeof kv.put === "function" ? kv : null;
}

// Almacén: la Cache API en Cloudflare; en los robots (Node) un doble en disco
// (scripts/fuentes/cache-disco.mjs, que se instala en
// globalThis.__cvCacheInstantaneas y pide revalidar siempre).
function almacen() {
  try {
    return globalThis.__cvCacheInstantaneas || globalThis.caches?.default || null;
  } catch {
    return null;
  }
}

async function copiaGuardada(cache, url) {
  try {
    const r = await cache.match(new Request(url));
    if (!r) return null;
    return { r, guardado: Number(r.headers.get(H_GUARDADO)) || 0, etag: r.headers.get(H_ETAG) || "", tipo: r.headers.get("content-type") || "" };
  } catch {
    return null;
  }
}

async function guardarCopia(cache, url, cuerpo, { etag, tipo, ahora }) {
  if (!cache) return;
  try {
    const cabeceras = { "content-type": tipo || "application/json", "cache-control": `public, max-age=${RETENER_S}`, [H_GUARDADO]: String(ahora) };
    if (etag) cabeceras[H_ETAG] = etag;
    await cache.put(new Request(url), new Response(cuerpo, { headers: cabeceras }));
  } catch {
    // Sin Cache API (tests, local): solo la memoria del isolate.
  }
}

// Lee `url` (fichero público del bucket) pasando por la copia guardada.
// Devuelve { estado: 200, cuerpo, tipo, origen } (cuerpo: texto, o
// ArrayBuffer con `binario`), o { estado: 404 } si no existe. Lanza si
// Supabase falla y no hay copia. `origen`: "copia" | "304" | "red" | "vieja".
//
// `kv` (opcional, env.FUENTES_KV, Workers KV): segundo nivel GLOBAL. La
// Cache API es por centro de datos y con ~55 centros cada versión nueva de
// un fichero se bajaba de Supabase ~55 veces (mar/celdas/*: 340 ficheros,
// ~1.600 pares centro-fichero al día). Con KV, el primer centro que ve una
// versión nueva la deja allí y los demás la leen de KV (gratis, sin egress).
// Solo se escribe en KV con un 200 de Supabase (versión nueva): ~500
// escrituras/día como mucho, bajo el límite de 1.000 del plan gratis; los
// 304 no escriben. Sin el binding, todo funciona igual sin este nivel.
export const KV_EXPIRA_S = 8 * 86400;

async function deKv(kv, url, binario) {
  if (!kv) return null;
  try {
    const { value, metadata } = await kv.getWithMetadata(url, { type: binario ? "arrayBuffer" : "text", cacheTtl: 60 });
    return value == null ? null : { cuerpo: value, etag: metadata?.etag || "", tipo: metadata?.tipo || "", comprobado: Number(metadata?.comprobado) || 0 };
  } catch {
    return null;
  }
}

async function aKv(kv, url, cuerpo, { etag, tipo, ahora }) {
  if (!kv) return;
  try {
    await kv.put(url, cuerpo, { expirationTtl: KV_EXPIRA_S, metadata: { etag, tipo, comprobado: ahora } });
  } catch {
    // Límite de escrituras del día u otro fallo: solo se pierde el atajo.
  }
}

// --- Ficheros comprimidos en el bucket (2026-12-14) ------------------------
// Los ficheros grandes que leen las Functions se suben TAMBIÉN comprimidos
// con gzip (<ruta>.gz, application/gzip; scripts/fuentes/subir-storage.mjs)
// y se leen así: Supabase cuenta el tamaño del objeto (prevision/es.json:
// 564 KB -> 36 KB). Se descomprimen una vez al bajarlos (DecompressionStream,
// nativo: ~1 ms de CPU) y la copia de la Cache API y de KV se guarda ya en
// texto. Los de PREFIJOS_SOLO_GZ solo existen comprimidos (los lee solo una
// Function). Si el .gz no existe todavía, se lee el normal.
// Medido el 16-17 dic (24 h, tras la copia con ETag): prevision/es.json
// 231 MB, prevision/nz.json 71 MB (cambian cada 30 min: el 304 no ayuda),
// y los robots de Actions ~160 MB en mar/spots.json, mar/nz/spots.json,
// atmosfera/todos.json y atmosfera/nz.json (cambian a diario o cada pocas
// horas). Comprimidos pesan 6-15 veces menos.
export const PREFIJOS_GZ = ["prevision/", "mar/punto/", "mar/spots.json", "mar/nz/spots.json", "mar/us/spots.json", "atmosfera/todos.json", "atmosfera/nz.json", "atmosfera/us.json"];

// Región de las instantáneas de un lote de puntos (2026-12-24, EE. UU.):
// "nz" si todos están en el hemisferio sur, "us" si todos están en el
// hemisferio norte al oeste de 50 W (Florida), "es" en otro caso (España y
// Portugal, lo de siempre). Cada región tiene sus ficheros (atmosfera/<r>.json,
// mar/<r>/spots.json) para no hacer más grande lo que parsea /prevision.
export function regionInstantanea(coords) {
  if (!coords?.length) return "es";
  if (coords.every((c) => c.lat < 0)) return "nz";
  if (coords.every((c) => c.lat > 0 && c.lon < -50)) return "us";
  return "es";
}
export const PREFIJOS_SOLO_GZ = ["mar/punto/"];
export const conGz = (ruta) => PREFIJOS_GZ.some((p) => String(ruta).startsWith(p));

export async function textoDeGzip(buf) {
  const b = new Uint8Array(buf);
  // Ya descomprimido por el camino (content-encoding): tal cual.
  if (!(b[0] === 0x1f && b[1] === 0x8b)) return new TextDecoder().decode(b);
  return new Response(new Response(b).body.pipeThrough(new DecompressionStream("gzip"))).text();
}

export async function leerConCache(url, opciones = {}) {
  if (!opciones.gz) return leerConCacheUna(url, opciones);
  const sinGz = () => leerConCacheUna(url, { ...opciones, gz: false });
  let r;
  try {
    r = await leerConCacheUna(`${url}.gz`, { ...opciones, binario: false });
  } catch {
    return sinGz(); // sin copia del .gz y Supabase falla: quizá la hay del normal
  }
  return r.estado === 404 ? sinGz() : r;
}

async function leerConCacheUna(url, { fetchImpl = fetchConTiempo, ahora = Date.now(), frescoS = 900, binario = false, kv = null, gz = false } = {}) {
  const cache = almacen();
  const copia = cache ? await copiaGuardada(cache, url) : null;
  const cuerpoDe = (r) => (binario ? r.arrayBuffer() : r.text());
  const edad = copia ? ahora - copia.guardado : Infinity;
  if (copia && !cache.revalidarSiempre && edad >= 0 && edad < frescoS * 1000) {
    return { estado: 200, cuerpo: await cuerpoDe(copia.r), tipo: copia.tipo, origen: "copia" };
  }
  // Segundo nivel global: si otro centro la bajó de Supabase hace menos de
  // la frescura, se usa sin ir a Supabase (y la copia local cuenta desde
  // entonces). Si no, se pregunta con su ETag: si sigue siendo la última,
  // 304 sin cuerpo.
  const global = await deKv(kv, url, binario);
  if (global && ahora - global.comprobado >= 0 && ahora - global.comprobado < frescoS * 1000) {
    await guardarCopia(cache, url, global.cuerpo, { etag: global.etag, tipo: global.tipo, ahora: global.comprobado });
    return { estado: 200, cuerpo: global.cuerpo, tipo: global.tipo, origen: "kv" };
  }
  const vieja = async (motivo) => {
    if (copia) return { estado: 200, cuerpo: await cuerpoDe(copia.r), tipo: copia.tipo, origen: "vieja" };
    if (global) return { estado: 200, cuerpo: global.cuerpo, tipo: global.tipo, origen: "vieja" };
    throw motivo;
  };
  // La de KV es al menos tan nueva como la nuestra (solo se escribe con 200).
  const etagPrevia = global?.etag || copia?.etag || "";
  let resp;
  try {
    resp = await fetchImpl(url, etagPrevia ? { headers: { "if-none-match": etagPrevia } } : {});
  } catch (e) {
    return vieja(e);
  }
  if (resp.status === 304 && (copia || global)) {
    const deCopia = copia && copia.etag === etagPrevia;
    const cuerpo = deCopia ? await cuerpoDe(copia.r) : global.cuerpo;
    const tipo = deCopia ? copia.tipo : global.tipo;
    await guardarCopia(cache, url, cuerpo, { etag: etagPrevia, tipo, ahora });
    return { estado: 200, cuerpo, tipo, origen: "304" };
  }
  // Supabase da 400 a un objeto que no existe.
  if (resp.status === 404 || resp.status === 400) return { estado: 404 };
  if (!resp.ok) {
    const err = new Error(`HTTP ${resp.status}`);
    err.status = resp.status;
    return vieja(err);
  }
  const cuerpo = gz ? await textoDeGzip(await resp.arrayBuffer()) : await cuerpoDe(resp);
  const tipo = gz ? "application/json" : resp.headers?.get?.("content-type") || "";
  const etag = resp.headers?.get?.("etag") || "";
  await guardarCopia(cache, url, cuerpo, { etag, tipo, ahora });
  await aKv(kv, url, cuerpo, { etag, tipo, ahora });
  return { estado: 200, cuerpo, tipo, origen: "red" };
}

// Lecturas en curso por URL (2026-11-21): /prevision pide mar/spots.json
// (2,5 MB) a la vez para cada grupo de zona horaria; sin esto se bajaba y se
// parseaba 3 veces en paralelo (~30-60 ms de CPU de más, cortes 1102).
const enCurso = new Map();

export async function leerInstantanea(ruta, opciones = {}) {
  const { env = {}, ahora = Date.now(), maxEdadHoras = MAX_EDAD_HORAS } = opciones;
  const url = `${baseInstantaneas(env)}/${ruta}`;
  const m = memoria.get(url);
  if (m && ahora - m.t < MEMORIA_MS) return comprobarEdad(m.datos, ruta, ahora, maxEdadHoras);
  let p = enCurso.get(url);
  if (!p) {
    p = bajarInstantanea(url, ruta, opciones).finally(() => enCurso.delete(url));
    enCurso.set(url, p);
  }
  const datos = await p;
  return comprobarEdad(datos, ruta, ahora, maxEdadHoras);
}

// Baja y parsea la instantánea (copia de la Cache API o Supabase); la deja
// en memoria. null si no existe. Sin comprobar la edad (eso, quien la pide).
async function bajarInstantanea(url, ruta, { env = {}, fetchImpl = fetchConTiempo, ahora = Date.now(), cacheTtl = 900 } = {}) {
  let r;
  try {
    r = await leerConCache(url, { fetchImpl, ahora, frescoS: ttlEdge(ruta, cacheTtl, ahora), kv: kvFuentes(env), gz: conGz(ruta) });
  } catch (e) {
    if (e?.status) {
      const err = new Error(`instantánea ${ruta} HTTP ${e.status}`);
      err.status = e.status;
      throw err;
    }
    throw new Error(`instantánea ${ruta} sin respuesta: ${String(e?.message || e)}`);
  }
  const datos = r.estado === 404 ? null : JSON.parse(r.cuerpo);
  memoria.set(url, { t: ahora, datos });
  return datos;
}

function comprobarEdad(datos, ruta, ahora, maxEdadHoras = MAX_EDAD_HORAS) {
  if (!datos) return null;
  if (maxEdadHoras === Infinity) return datos;
  const t = Date.parse(datos.generado_en || "");
  if (!Number.isFinite(t) || ahora - t > maxEdadHoras * 3600 * 1000) {
    const err = new Error(`instantánea ${ruta} caducada (generada ${datos.generado_en || "?"})`);
    err.codigo = "caducada";
    throw err;
  }
  return datos;
}

// Distancia en km (haversine).
export function distanciaKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Mismo punto (spot) si coincide a ~0,006° (las coordenadas llegan con 3-4
// decimales desde SPOTS, o redondeadas a 0,01 por el proxy).
export function mismoPunto(a, b) {
  return Math.abs(a.lat - b.lat) <= 0.006 && Math.abs(a.lon - b.lon) <= 0.006;
}
