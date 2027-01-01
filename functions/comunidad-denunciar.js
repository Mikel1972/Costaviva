// functions/comunidad-denunciar.js — POST: botón «Denunciar» de la Comunidad
// (2026-12-23). Requiere sesión. Guarda la denuncia (una por persona y
// publicación) y avisa al administrador con Mantener/Retirar. Con 3 denuncias
// la base de datos la oculta sola (trigger comunidad_tras_denuncia).
import { requireSesion } from "./_lib/admin.js";
import { leerAssetJson } from "./_lib/assets-memo.js";
import { clienteServicio, denunciar } from "./_lib/comunidad.js";

const cab = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

export async function onRequestPost({ request, env }) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return new Response(JSON.stringify({ error: "sin_configurar" }), { status: 503, headers: cab });
  const sesion = await requireSesion(request);
  if (!sesion.ok) return new Response(JSON.stringify({ error: "sin_sesion" }), { status: sesion.status, headers: cab });
  let cuerpo;
  try { cuerpo = await request.json(); } catch { return new Response(JSON.stringify({ error: "json" }), { status: 400, headers: cab }); }
  try {
    const especiesDatos = await leerAssetJson(env, new URL("/assets/datos/especies.json", request.url).toString());
    const r = await denunciar({ env, user: sesion.user, cuerpo, db: clienteServicio(env), especiesDatos, origen: new URL(request.url).origin });
    return new Response(JSON.stringify(r.body), { status: r.status, headers: cab });
  } catch (e) {
    console.error("comunidad-denunciar:", String(e.message || e));
    return new Response(JSON.stringify({ error: "error" }), { status: 500, headers: cab });
  }
}
