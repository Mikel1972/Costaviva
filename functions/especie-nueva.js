// functions/especie-nueva.js — POST de «¿Falta tu especie? Envíanosla y la
// añadimos» (2026-12-24, Mikel). Requiere la sesión del usuario
// (Authorization: Bearer). Lógica en _lib/especie-nueva.js: entra en el buzón
// de «Ideas y mejoras» (mismo límite anti-spam) y avisa a ADMIN_EMAIL con la
// foto adjunta.
import { requireSesion } from "./_lib/admin.js";
import { enviarEspecieNueva } from "./_lib/especie-nueva.js";

const cab = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const MAX_CUERPO = 1_200_000;

export async function onRequestPost({ request, env }) {
  const sesion = await requireSesion(request);
  if (!sesion.ok) return new Response(JSON.stringify({ error: "sin_sesion" }), { status: sesion.status, headers: cab });
  const largo = Number(request.headers.get("content-length") || 0);
  if (largo > MAX_CUERPO) return new Response(JSON.stringify({ error: "foto_grande" }), { status: 413, headers: cab });
  let cuerpo;
  try {
    const crudo = await request.text();
    if (crudo.length > MAX_CUERPO) return new Response(JSON.stringify({ error: "foto_grande" }), { status: 413, headers: cab });
    cuerpo = JSON.parse(crudo);
  } catch { return new Response(JSON.stringify({ error: "json" }), { status: 400, headers: cab }); }
  try {
    const r = await enviarEspecieNueva({ env, sesion, cuerpo, ua: request.headers.get("user-agent") || "" });
    return new Response(JSON.stringify(r.body), { status: r.status, headers: cab });
  } catch (e) {
    console.error("especie-nueva:", String(e?.message || e));
    return new Response(JSON.stringify({ error: "error" }), { status: 500, headers: cab });
  }
}
