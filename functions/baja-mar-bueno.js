// functions/baja-mar-bueno.js
// Baja en un clic del aviso de «mar bueno» (2026-12-01, CLAUDE.md "Aviso de
// mar bueno"). Sin sesión: el enlace del email lleva el token aleatorio de
// perfiles.aviso_mar_bueno_token, y la función baja_aviso_mar_bueno() (solo
// service_role) apaga la casilla de esa fila y nada más.
//
// GET  /baja-mar-bueno?t=<token>&l=es|en|pt → apaga y enseña una página.
// POST /baja-mar-bueno?t=<token>             → RFC 8058 (List-Unsubscribe-Post
//                                               del cliente de correo).
// Sin freno extra: solo puede APAGAR un aviso, nunca encenderlo ni enviar
// nada, y el token (UUID aleatorio) no se puede adivinar.

import { paginaBaja, TOKEN_RE } from "./_lib/mar-bueno.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";

export async function darDeBaja(env, token, fetchImpl = fetchConTiempo) {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/baja_aviso_mar_bueno`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_token: token }),
    });
    if (!r.ok) {
      console.error(`baja-mar-bueno: HTTP ${r.status}`);
      return false;
    }
    return (await r.json()) === true;
  } catch (e) {
    console.error(`baja-mar-bueno: ${String(e)}`);
    return false;
  }
}

const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const ok = await darDeBaja(env, url.searchParams.get("t"));
  return new Response(paginaBaja(ok, url.searchParams.get("l")), { status: ok ? 200 : 400, headers: CABECERAS_HTML });
}

export async function onRequestPost({ env, request }) {
  const ok = await darDeBaja(env, new URL(request.url).searchParams.get("t"));
  return new Response(ok ? "ok" : "token no válido", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
