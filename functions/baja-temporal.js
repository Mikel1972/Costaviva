// functions/baja-temporal.js
// Baja en un clic de los avisos de temporal por email (2026-12-17, CLAUDE.md
// «Aviso de temporal»). Sin sesión: el enlace del email lleva el token
// aleatorio de perfiles.aviso_temporal_token, y baja_aviso_temporal() (solo
// service_role) marca la baja de esa fila y nada más.
//
// GET  /baja-temporal?t=<token>&l=es|en|pt → da de baja y enseña una página.
// POST /baja-temporal?t=<token>             → RFC 8058 (List-Unsubscribe-Post).
// Sin freno extra: solo puede APAGAR un aviso, nunca encenderlo ni enviar
// nada, y el token (UUID aleatorio) no se puede adivinar.

import { paginaBajaTemporal, TOKEN_RE } from "./_lib/aviso-temporal-email.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";

export async function darDeBajaTemporal(env, token, fetchImpl = fetchConTiempo) {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/baja_aviso_temporal`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_token: token }),
    });
    if (!r.ok) {
      console.error(`baja-temporal: HTTP ${r.status}`);
      return false;
    }
    return (await r.json()) === true;
  } catch (e) {
    console.error(`baja-temporal: ${String(e)}`);
    return false;
  }
}

const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const ok = await darDeBajaTemporal(env, url.searchParams.get("t"));
  return new Response(paginaBajaTemporal(ok, url.searchParams.get("l")), { status: ok ? 200 : 400, headers: CABECERAS_HTML });
}

export async function onRequestPost({ env, request }) {
  const ok = await darDeBajaTemporal(env, new URL(request.url).searchParams.get("t"));
  return new Response(ok ? "ok" : "token no válido", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
