// functions/lluvia/tomas.js
// GET /lluvia/tomas -> { tomas: ["2026-10-08T10:35:00Z", ...], ultima }
// Tomas de radar EUMETNET OPERA de las últimas 3 h (una cada 5 min), leídas
// del listado del bucket público de 24 h. Ver functions/_lib/radar-opera.js.
// Caché del edge de 60 s: como mucho una consulta al bucket por minuto y
// por zona de Cloudflare, y una toma nueva tarda <= 1 min en aparecer.
import { BUCKETS, HORAS_VENTANA, prefijosDia, parsearListado, tomasVentana, urlListado, siguienteToken } from "../_lib/radar-opera.js";
import { fetchConTiempo } from "../_lib/fetch-con-tiempo.js";

const json = (cuerpo, status, extra = {}) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json; charset=utf-8", ...extra } });

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const clave = new Request(`${url.origin}/lluvia/tomas`, { method: "GET" });
  if (cache) {
    const c = await cache.match(clave);
    if (c) return c;
  }
  // El principal y, si falla o no tiene tomas, el de respaldo (2026-12-14).
  let horas = [];
  for (const base of BUCKETS) {
    try {
      horas = await listarTomas(base, Date.now());
    } catch {
      horas = [];
    }
    if (horas.length) break;
  }
  if (!horas.length) {
    return json({ error: true, reason: "Radar no disponible ahora mismo" }, 502, { "cache-control": "no-store" });
  }
  const tomas = tomasVentana(horas).map((t) => new Date(t).toISOString().replace(".000Z", "Z"));
  const respuesta = json(
    { fuente: "EUMETNET OPERA", licencia: "CC BY 4.0", tomas, ultima: tomas[tomas.length - 1] || null },
    200,
    { "cache-control": "public, max-age=30" }
  );
  if (cache && tomas.length) {
    const guardar = new Response(respuesta.clone().body, respuesta);
    guardar.headers.set("cache-control", "public, max-age=60");
    context.waitUntil(cache.put(clave, guardar));
  }
  return respuesta;
}

// Tomas (ms) de un bucket desde (ahora - HORAS_VENTANA - 1 h). Como mucho 3
// páginas por día (en 4 h hay ~160 claves: una sola página casi siempre).
async function listarTomas(base, ahora) {
  const desde = ahora - (HORAS_VENTANA + 1) * 3600000;
  const horas = [];
  for (const prefijo of prefijosDia(ahora)) {
    let token = null;
    for (let pagina = 0; pagina < 3; pagina++) {
      const r = await fetchConTiempo(urlListado(base, prefijo, desde, token));
      if (!r.ok) throw new Error(`listado ${r.status}`);
      const xml = await r.text();
      horas.push(...parsearListado(xml));
      token = siguienteToken(xml);
      if (!token) break;
    }
  }
  return [...new Set(horas)].sort((a, b) => a - b);
}

export function onRequest() {
  return json({ error: true, reason: "solo GET" }, 405, { allow: "GET" });
}
