// functions/baja-ciclo-vida.js
// Baja en un clic de los emails del ciclo de vida tras el alta (2027-01-02,
// _lib/ciclo-vida.js). Sin sesión ni token en la base de datos: el enlace
// lleva el id de la cuenta y una firma HMAC con CRON_SECRET, que solo sirve
// para APAGAR estos emails de esa cuenta (app_metadata.baja_ciclo_vida =
// fecha, API de admin). Los avisos que tenga activados siguen igual.
//
// GET  /baja-ciclo-vida?u=<uid>&f=<firma>&l=es|en|pt → apaga y enseña una página.
// POST /baja-ciclo-vida?u=<uid>&f=<firma>             → RFC 8058 (List-Unsubscribe-Post).

import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { firmaBajaValida, paginaBaja, MARCA_BAJA } from "./_lib/ciclo-vida.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function darDeBajaCicloVida(env, uid, firma, fetchImpl = fetchConTiempo, ahora = Date.now()) {
  if (!(await firmaBajaValida(uid, firma, env.CRON_SECRET))) return false;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, {
      method: "PUT",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ app_metadata: { [MARCA_BAJA]: new Date(ahora).toISOString() } }),
    });
    if (!r.ok) {
      console.error(`baja-ciclo-vida: HTTP ${r.status}`);
      return false;
    }
    return true;
  } catch (e) {
    console.error(`baja-ciclo-vida: ${String(e)}`);
    return false;
  }
}

export async function onRequestGet({ env, request }) {
  const p = new URL(request.url).searchParams;
  const ok = await darDeBajaCicloVida(env, p.get("u"), p.get("f"));
  return new Response(paginaBaja(ok, p.get("l")), { status: ok ? 200 : 400, headers: CABECERAS_HTML });
}

export async function onRequestPost({ env, request }) {
  const p = new URL(request.url).searchParams;
  const ok = await darDeBajaCicloVida(env, p.get("u"), p.get("f"));
  return new Response(ok ? "ok" : "enlace no válido", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
