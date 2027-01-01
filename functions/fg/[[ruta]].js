// functions/fg/[[ruta]].js
// /fg/<ruta>: los ficheros públicos del bucket "fuentes-gratuitas" de
// Supabase servidos desde costaviva.org (2026-12-14, egress de Supabase:
// 8,8 GB de 5 GB en el ciclo, restricción anunciada para el 21 dic).
// Antes el navegador los pedía directamente a supabase.co y cada visita
// contaba como egress. Ahora pasan por leerConCache: copia en la Cache API de
// Cloudflare con su ETag, revalidada con If-None-Match (304 sin cuerpo) al
// caducar. Sin parsear nada (CPU mínima, plan gratis de 10 ms).
// Con env.FUENTES_KV, segundo nivel global (no para las teselas de
// relieve: miles de ficheros, gastarían las escrituras del día).
// Solo GET, solo ese bucket, rutas sin "..". Son datos públicos de
// previsión (ningún dato de usuarios). test/egress-supabase.test.js impide
// volver a leer el bucket directamente desde el navegador.
import { baseInstantaneas, leerConCache, ttlEdge, kvFuentes } from "../_lib/instantaneas.js";

// Frescura de la copia (s): la de las Functions para mar/ y rachas; 5 min el
// resto (capas, series, boyas: los robots las rehacen cada 30 min o más).
export const FRESCO_FG_S = 300;
// Lo que el navegador puede guardar sin volver a preguntar.
export const MAX_AGE_NAVEGADOR_S = 120;

export function rutaValida(ruta) {
  if (!ruta || ruta.length > 300) return false;
  if (!/^[A-Za-z0-9._~%\-/]+$/.test(ruta)) return false;
  return ruta.split("/").every((s) => s && s !== "." && s !== ".." && !/%2e%2e|%2f/i.test(s));
}

export async function onRequestGet({ request, env }) {
  const ruta = new URL(request.url).pathname.replace(/^\/fg\//, "");
  if (!rutaValida(ruta)) return new Response("no encontrado", { status: 404 });
  let r;
  try {
    r = await leerConCache(`${baseInstantaneas(env)}/${ruta}`, { frescoS: ttlEdge(ruta, FRESCO_FG_S), binario: true, kv: ruta.startsWith("relieve-emodnet/") ? null : kvFuentes(env) });
  } catch (e) {
    return new Response("almacén no disponible", { status: 502, headers: { "cache-control": "no-store" } });
  }
  if (r.estado !== 200) return new Response("no encontrado", { status: 404, headers: { "cache-control": "public, max-age=60" } });
  return new Response(r.cuerpo, {
    headers: {
      "content-type": r.tipo || "application/octet-stream",
      "cache-control": `public, max-age=${MAX_AGE_NAVEGADOR_S}`,
      "x-fg": r.origen,
    },
  });
}
