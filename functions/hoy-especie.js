// functions/hoy-especie.js — /hoy-especie, el dato de la página de aterrizaje
// de los reels (2026-12-24): índice de pesca de hoy de una especie en un spot
// y su mejor hora, en JSON, para la tarjeta «Hoy en …» de /empieza.
//
//   /hoy-especie?spot=mundaka&especie=lubina&lang=es
//   /hoy-especie?zona=costa-vasca&especie=lubina[&cerca=bakio]
//
// Misma cuenta y mismos datos que /spots/<slug> (cargarSerieSpot de
// seo/carga.js: /prevision + /meteo/* con caché en el edge, sin llamadas
// nuevas a nadie; nunca Open-Meteo), con una sola especie: menos CPU que la
// ficha. Sin IA. Lógica pura en _lib/seo/hoy-especie.js. Respuesta en la
// Cache API 30 min (5 min si faltó algún dato), por spot, especie, zona e
// idioma; los utm de la página no llegan aquí.
import { SPOTS, cargarEspecies, cargarSerieSpot } from "./_lib/seo/carga.js";
import { pedirConLimite } from "./_lib/seo/base.js";
import { parametros, especieDeParam, spotDeZona, respuestaHoyEspecie } from "./_lib/seo/hoy-especie.js";

export const TTL_S = 1800;
export const TTL_INCOMPLETA_S = 300;
const SLUGS = new Set(SPOTS.map((s) => s.slug));

const json = (cuerpo, status, ttl) => new Response(JSON.stringify(cuerpo), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${ttl}` },
});

export async function calcular(context, p) {
  const especiesDatos = await cargarEspecies(context);
  const especie = p.especie ? especieDeParam(especiesDatos, p.especie) : null;
  if (p.especie && !especie) return { cuerpo: { error: "especie" }, status: 404, ttl: 3600 };
  let slug = p.spot;
  let elegido = "spot";
  if (!slug) {
    const prevision = await pedirConLimite(new URL("/prevision", context.request.url).toString(), undefined, context);
    const z = spotDeZona(prevision?.spots, p.zonaInfo, { cerca: p.cerca });
    if (!z) return { cuerpo: { zona: p.zonaInfo, spot: null }, status: 200, ttl: TTL_INCOMPLETA_S };
    slug = z.slug;
    elegido = z.elegido;
  }
  const spot = SPOTS.find((s) => s.slug === slug);
  const serie = await cargarSerieSpot(context, spot);
  const cuerpo = respuestaHoyEspecie({ spot, elegido, zona: p.zonaInfo, especie, serie, idioma: p.idioma });
  return { cuerpo, status: 200, ttl: cuerpo.indice || cuerpo.fueraTemporada ? TTL_S : TTL_INCOMPLETA_S };
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const p = parametros(url.searchParams, SLUGS);
  if (p.error) return json({ error: p.error }, 400, 3600);
  const clave = new Request(`${url.origin}/hoy-especie?${p.clave}`, { method: "GET" });
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    const hit = await cache.match(clave).catch(() => null);
    if (hit) return hit;
  }
  let r;
  try {
    r = await calcular(context, p);
  } catch (e) {
    console.warn("hoy-especie:", e?.message || e);
    r = { cuerpo: { error: "datos" }, status: 503, ttl: 60 };
  }
  const resp = json(r.cuerpo, r.status, r.ttl);
  // También los errores, poco tiempo (CLAUDE.md, CPU de Cloudflare): un fallo de
  // fuera no se convierte en un bucle de cálculos.
  if (cache) context.waitUntil?.(cache.put(clave, resp.clone()).catch(() => {}));
  return resp;
}
