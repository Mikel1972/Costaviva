// functions/baja-consejos-prueba.js
// Baja en un clic de los consejos de la prueba (2026-12-02, CLAUDE.md
// "Consejos durante la prueba"). Sin sesión: el enlace del email lleva el
// token aleatorio de perfiles.consejos_prueba_token, y
// baja_consejos_prueba() (solo service_role) apaga estos consejos de esa
// fila y nada más. Los avisos de la cuenta (recordatorio y fin de la prueba)
// siguen.
//
// GET  /baja-consejos-prueba?t=<token>&l=es|en|pt → apaga y enseña una página.
// POST /baja-consejos-prueba?t=<token>             → RFC 8058 (List-Unsubscribe-Post).
// Sin freno extra: solo puede APAGAR, nunca encender ni enviar nada, y el
// token (UUID aleatorio) no se puede adivinar.

import { paginaBajaConsejos, TOKEN_RE } from "./_lib/consejos-prueba.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";

export async function darDeBajaConsejos(env, token, fetchImpl = fetchConTiempo) {
  if (!TOKEN_RE.test(String(token || ""))) return false;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return false;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/baja_consejos_prueba`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_token: token }),
    });
    if (!r.ok) {
      console.error(`baja-consejos-prueba: HTTP ${r.status}`);
      return false;
    }
    return (await r.json()) === true;
  } catch (e) {
    console.error(`baja-consejos-prueba: ${String(e)}`);
    return false;
  }
}

const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const ok = await darDeBajaConsejos(env, url.searchParams.get("t"));
  return new Response(paginaBajaConsejos(ok, url.searchParams.get("l")), { status: ok ? 200 : 400, headers: CABECERAS_HTML });
}

export async function onRequestPost({ env, request }) {
  const ok = await darDeBajaConsejos(env, new URL(request.url).searchParams.get("t"));
  return new Response(ok ? "ok" : "token no válido", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
