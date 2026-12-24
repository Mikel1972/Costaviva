// functions/baja-finde.js
// Baja en un clic del email «El mar de tu finde» (2026-12-24, CLAUDE.md «El
// mar de tu finde y notificaciones push»). Sin sesión: el enlace lleva el
// token aleatorio de perfiles.finde_token y baja_finde() (solo service_role)
// apaga el email de esa fila y nada más (la notificación se apaga en la
// cuenta).
//
// GET  /baja-finde?t=<token>&l=es|en|pt → apaga y enseña una página.
// POST /baja-finde?t=<token>             → RFC 8058 (List-Unsubscribe-Post).
// Sin freno extra: solo puede APAGAR, nunca encender ni enviar nada, y el
// token (UUID aleatorio) no se puede adivinar.

import { paginaBajaFinde, TOKEN_RE } from "./_lib/finde.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";

export async function darDeBajaFinde(env, token, fetchImpl = fetchConTiempo) {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/baja_finde`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_token: token }),
    });
    if (!r.ok) {
      console.error(`baja-finde: HTTP ${r.status}`);
      return false;
    }
    return (await r.json()) === true;
  } catch (e) {
    console.error(`baja-finde: ${String(e)}`);
    return false;
  }
}

const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const ok = await darDeBajaFinde(env, url.searchParams.get("t"));
  return new Response(paginaBajaFinde(ok, url.searchParams.get("l")), { status: ok ? 200 : 400, headers: CABECERAS_HTML });
}

export async function onRequestPost({ env, request }) {
  const ok = await darDeBajaFinde(env, new URL(request.url).searchParams.get("t"));
  return new Response(ok ? "ok" : "token no válido", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
