// functions/escamas-calcular.js — POST: cálculo programado de «Escamas»
// (2026-12-24, CLAUDE.md «Escamas»). Lo llama notificar-altas.yml (pg_cron
// cada 30 min, trampa 15 de comun) con X-Cron-Secret. Sin IA. Con
// ESCAMAS_ACTIVO apagado responde 200 «apagado» sin leer nada; sin la
// migración, 200 «migracion_pendiente». Lógica en _lib/escamas.js.
import { secretoValido } from "./_lib/secreto.js";
import { clienteServicio } from "./_lib/comunidad.js";
import { calcular, escamasActivo } from "./_lib/escamas.js";

const cab = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

export async function onRequestPost({ request, env }) {
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) {
    return new Response(JSON.stringify({ error: "no autorizado" }), { status: 401, headers: cab });
  }
  if (!escamasActivo(env)) return new Response(JSON.stringify({ omitido: "apagado" }), { status: 200, headers: cab });
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return new Response(JSON.stringify({ error: "sin_configurar" }), { status: 501, headers: cab });
  try {
    const r = await calcular({ env, db: clienteServicio(env), origen: new URL(request.url).origin });
    return new Response(JSON.stringify(r.cuerpo), { status: r.status, headers: cab });
  } catch (e) {
    console.error("escamas-calcular:", String(e?.message || e));
    return new Response(JSON.stringify({ error: "error" }), { status: 500, headers: cab });
  }
}
