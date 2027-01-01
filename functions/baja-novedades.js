// functions/baja-novedades.js
// Baja en un clic del email de novedades (2026-12-24, _lib/novedades.js).
// Sin sesión ni token en la base de datos: el enlace lleva el id de la
// cuenta y una firma HMAC con CRON_SECRET, que solo sirve para APAGAR estas
// novedades de esa cuenta (app_metadata.baja_novedades = fecha, API de admin).
//
// GET  /baja-novedades?u=<uid>&f=<firma>&l=es|en|pt → apaga y enseña una página.
// POST /baja-novedades?u=<uid>&f=<firma>             → RFC 8058 (List-Unsubscribe-Post).

import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { firmaBajaValida, paginaBajaNovedades } from "./_lib/novedades.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function darDeBajaNovedades(env, uid, firma, fetchImpl = fetchConTiempo, ahora = Date.now()) {
  if (!(await firmaBajaValida(uid, firma, env.CRON_SECRET))) return false;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, {
      method: "PUT",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ app_metadata: { baja_novedades: new Date(ahora).toISOString() } }),
    });
    if (!r.ok) {
      console.error(`baja-novedades: HTTP ${r.status}`);
      return false;
    }
    return true;
  } catch (e) {
    console.error(`baja-novedades: ${String(e)}`);
    return false;
  }
}

export async function onRequestGet({ env, request }) {
  const p = new URL(request.url).searchParams;
  const ok = await darDeBajaNovedades(env, p.get("u"), p.get("f"));
  return new Response(paginaBajaNovedades(ok, p.get("l")), { status: ok ? 200 : 400, headers: CABECERAS_HTML });
}

export async function onRequestPost({ env, request }) {
  const p = new URL(request.url).searchParams;
  const ok = await darDeBajaNovedades(env, p.get("u"), p.get("f"));
  return new Response(ok ? "ok" : "enlace no válido", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
