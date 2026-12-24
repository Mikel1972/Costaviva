// functions/comunidad-publicar.js — POST: publicar en la Comunidad
// (2026-12-23, CLAUDE.md «Comunidad»). Requiere la sesión del usuario
// (Authorization: Bearer). Mira las condiciones aceptadas, la talla mínima y
// la veda (especies.json) y guarda la publicación como «pendiente» con
// service_role; luego avisa al administrador por email con Publicar/Rechazar.
// Lógica en _lib/comunidad.js.
import { requireSesion } from "./_lib/admin.js";
import { leerAssetJson } from "./_lib/assets-memo.js";
import { clienteServicio, publicar } from "./_lib/comunidad.js";

const cab = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

export async function onRequestPost({ request, env }) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return new Response(JSON.stringify({ error: "sin_configurar" }), { status: 503, headers: cab });
  const sesion = await requireSesion(request);
  if (!sesion.ok) return new Response(JSON.stringify({ error: "sin_sesion" }), { status: sesion.status, headers: cab });
  let cuerpo;
  try { cuerpo = await request.json(); } catch { return new Response(JSON.stringify({ error: "json" }), { status: 400, headers: cab }); }
  try {
    const especiesDatos = await leerAssetJson(env, new URL("/assets/datos/especies.json", request.url).toString());
    // Tierra de OSM para la distancia a la costa de «Verificada ✓» (Escamas).
    const cargarTierra = (region) => leerAssetJson(env, new URL(`/assets/datos/tierra/${region === "nz" ? "nz" : "es"}.geojson`, request.url).toString());
    const r = await publicar({ env, user: sesion.user, cuerpo, db: clienteServicio(env), especiesDatos, origen: new URL(request.url).origin, cargarTierra });
    return new Response(JSON.stringify(r.body), { status: r.status, headers: cab });
  } catch (e) {
    console.error("comunidad-publicar:", String(e.message || e));
    const status = e.status === 404 ? 503 : 500; // 404 de PostgREST: falta la migración
    return new Response(JSON.stringify({ error: status === 503 ? "no_disponible" : "error" }), { status, headers: cab });
  }
}
