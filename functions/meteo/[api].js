// functions/meteo/[api].js
// Proxy público de datos meteorológicos para el navegador: /meteo/forecast?...
// y /meteo/marine?... (2026-10-08). Sirve SOLO fuentes libres de uso
// comercial (functions/_lib/fuentes.js): MET Norway (atmósfera), ERA5 (horas
// pasadas), ECMWF Open Data (rachas) y Copernicus Marine (mar). Nunca
// Open-Meteo (2026-12-14). El periodo de pico del mar de fondo sale null.
//
// No es un proxy abierto: solo las APIs, parámetros y variables de
// PROXY_PERMITIDO (functions/_lib/proxy-meteo.js), una sola coordenada,
// ventanas de fechas acotadas. El resto -> 400 sin llamar a nadie.
//
// Caché: la Cache API del edge (caches.default), no solo la cabecera
// cache-control — en una Pages Function la cabecera sola NO cachea en
// Cloudflare (descubierto en real con /prevision, 2026-09-14). La clave es la
// consulta canónica con coordenadas a 0,01° y la firma de fuentes, así que
// usuarios cercanos comparten una respuesta durante 30 min (forecast) o 60 min
// (marine); 24 h si la consulta es entera de días pasados. Los errores no se
// cachean.
//
// `libre=1` (2026-12-13, el diario) se sigue aceptando y no cambia nada:
// todo es ya libre. El selector de administrador `fuente=` (comparaba con
// Open-Meteo) se quitó el 2026-12-14: ahora es un parámetro no permitido.
import { validarConsultaProxy, claveCacheProxy } from "../_lib/proxy-meteo.js";
import { pedirDatosMeteo, firmaFuentes } from "../_lib/fuentes.js";

function json(cuerpo, status, extra = {}) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extra },
  });
}

export async function onRequestGet(context) {
  const { request, params } = context;
  const { env } = context;
  const api = String(params.api || "");
  const url = new URL(request.url);
  const consulta = new URLSearchParams(url.searchParams);

  // `libre=1`: aceptado por compatibilidad (el diario lo manda); no cambia nada.
  const libres = consulta.getAll("libre");
  if (libres.length) {
    if (libres.length > 1 || libres[0] !== "1") {
      return json({ error: true, reason: "libre: solo libre=1" }, 400, { "cache-control": "no-store" });
    }
    consulta.delete("libre");
  }

  const v = validarConsultaProxy(api, consulta);
  if (!v.ok) return json({ error: true, reason: v.error }, 400, { "cache-control": "no-store" });

  const cache = typeof caches !== "undefined" ? caches.default : null;
  const firma = firmaFuentes(api, env);
  const consultaCache = firma ? `${v.consulta}&fuentes=${encodeURIComponent(firma)}` : v.consulta;
  const cacheKey = new Request(claveCacheProxy(url.origin, api, consultaCache), { method: "GET" });
  if (cache) {
    const cacheada = await cache.match(cacheKey);
    if (cacheada) return cacheada;
  }

  let datos;
  try {
    datos = await pedirDatosMeteo(api, v.consulta, { env, cache, origen: url.origin });
  } catch (e) {
    // Al navegador solo le llega el código, no la URL de la fuente.
    const status = e.status === 429 ? 503 : 502;
    return json({ error: true, reason: `Datos meteorológicos no disponibles (${e.status || e.codigo || "red"})` }, status, {
      "cache-control": "no-store",
      ...(status === 503 ? { "retry-after": "300" } : {}),
    });
  }

  const respuesta = json(datos, 200, { "cache-control": `public, max-age=${v.ttlSeg}` });
  if (cache) context.waitUntil(cache.put(cacheKey, respuesta.clone()));
  return respuesta;
}

export function onRequest() {
  return json({ error: true, reason: "solo GET" }, 405, { allow: "GET" });
}
