// functions/escamas.js — GET: ¿está encendido «Escamas»? (2026-12-24). La app
// lo pregunta antes de enseñar el contador, el ranking, los récords y los
// sellos. Solo dice { activo } (ESCAMAS_ACTIVO de Cloudflare Pages): nada de
// nadie. Los datos los dan las funciones de Supabase con la sesión del usuario.
import { escamasActivo } from "./_lib/escamas.js";

export async function onRequestGet({ env }) {
  return new Response(JSON.stringify({ activo: escamasActivo(env) }), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
