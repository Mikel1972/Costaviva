// functions/comunidad-moderar.js — enlaces Publicar/Rechazar del email de
// moderación de la Comunidad (2026-12-23). Sin sesión: el enlace lleva el id
// y el token aleatorio de comunidad_privado (solo service_role lo lee).
// GET enseña la publicación y un botón de confirmar (los antivirus del correo
// abren los enlaces: un GET nunca cambia nada); POST cambia el estado.
import { leerAssetJson } from "./_lib/assets-memo.js";
import { clienteServicio, moderar, paginaModerar } from "./_lib/comunidad.js";

const cab = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };

async function responder(request, env, metodo, p) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return new Response(paginaModerar({ error: "Sin configurar." }), { status: 503, headers: cab });
  try {
    const especiesDatos = await leerAssetJson(env, new URL("/assets/datos/especies.json", request.url).toString());
    const r = await moderar({ db: clienteServicio(env), metodo, id: p.get("id"), token: p.get("t"), accion: p.get("a"), especiesDatos });
    return new Response(r.html, { status: r.status, headers: cab });
  } catch (e) {
    console.error("comunidad-moderar:", String(e.message || e));
    return new Response(paginaModerar({ error: "No se ha podido completar. Inténtalo otra vez." }), { status: 500, headers: cab });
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
