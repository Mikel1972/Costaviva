// functions/baja-spot-gratis.js
// Baja en un clic del recordatorio de los 30 días del spot gratis
// (2026-12-24). Sin sesión: el token de perfiles.spot_gratis_token y
// baja_spot_gratis_recordatorio() (solo service_role), que solo APAGA ese
// recordatorio. El spot gratis sigue igual.
//
// GET  /baja-spot-gratis?t=<token>&l=es|en|pt → apaga y enseña una página.
// POST /baja-spot-gratis?t=<token>             → RFC 8058 (List-Unsubscribe-Post).

import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { TOKEN_RE, paginaBajaSpotGratis } from "./_lib/spot-gratis.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function darDeBajaSpotGratis(env, token, fetchImpl = fetchConTiempo) {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/baja_spot_gratis_recordatorio`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_token: token }),
    });
    if (!r.ok) {
      console.error(`baja-spot-gratis: HTTP ${r.status}`);
      return false;
    }
    return (await r.json()) === true;
  } catch (e) {
    console.error(`baja-spot-gratis: ${String(e)}`);
    return false;
  }
}

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const ok = await darDeBajaSpotGratis(env, url.searchParams.get("t"));
  return new Response(paginaBajaSpotGratis(ok, url.searchParams.get("l")), { status: ok ? 200 : 400, headers: CABECERAS_HTML });
}

export async function onRequestPost({ env, request }) {
  const ok = await darDeBajaSpotGratis(env, new URL(request.url).searchParams.get("t"));
  return new Response(ok ? "ok" : "token no válido", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
