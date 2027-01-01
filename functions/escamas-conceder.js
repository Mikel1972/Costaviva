// functions/escamas-conceder.js — enlaces «Revisar y conceder» / «Rechazar»
// del email de premios de Escamas (2026-12-24). Sin sesión: el enlace lleva
// el id y el token aleatorio del premio (escamas_premios.token, solo
// service_role lo lee). GET enseña el premio y las capturas de quien lo gana
// con un botón de confirmar (un GET nunca cambia nada: los antivirus del correo
// abren los enlaces); POST concede (escamas_conceder) o rechaza.
import { clienteServicio } from "./_lib/comunidad.js";
import { conceder, paginaConceder } from "./_lib/escamas.js";

const cab = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

async function responder(request, env, metodo, p) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return new Response(paginaConceder({ error: "Sin configurar." }), { status: 503, headers: cab });
  try {
    const r = await conceder({ env, db: clienteServicio(env), metodo, id: p.get("id"), token: p.get("t"), accion: p.get("a") });
    return new Response(r.html, { status: r.status, headers: cab });
  } catch (e) {
    console.error("escamas-conceder:", String(e?.message || e));
    return new Response(paginaConceder({ error: "No se ha podido completar. Inténtalo otra vez." }), { status: 500, headers: cab });
  }
}

export async function onRequestGet({ request, env }) {
  return responder(request, env, "GET", new URL(request.url).searchParams);
}

export async function onRequestPost({ request, env }) {
  let p;
  try { p = new URLSearchParams(await request.text()); } catch { p = new URLSearchParams(); }
  return responder(request, env, "POST", p);
}
