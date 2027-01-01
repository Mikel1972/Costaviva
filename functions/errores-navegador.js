// functions/errores-navegador.js — POST /errores-navegador
// Recibe los errores de JavaScript que assets/js/errores-navegador.js ve en
// el navegador de los usuarios y los suma en public.errores_navegador
// (2026-12-02). Ver functions/_lib/errores-navegador.js (qué se guarda y qué
// se quita).
//
// Público y sin sesión a propósito (también interesan los errores del mapa
// sin cuenta y del login). Se protege con: solo POST same-origin (cabecera
// Origin), cuerpo <= 4 KB, limpieza en el servidor y un tope en la propia
// función SQL (200 errores distintos al día, contador por error). Una sola
// subpetición, en segundo plano. Siempre sin cuerpo y sin caché.
import { errorAGuardar } from "./_lib/errores-navegador.js";
import { SUPABASE_URL } from "../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";

const SIN_CACHE = { "cache-control": "no-store" };

export async function onRequestPost(context) {
  const { request, env } = context;
  const texto = await request.text().catch(() => "");
  const r = errorAGuardar(request, texto, env);
  if (r.rechazo) return new Response(null, { status: r.rechazo, headers: SIN_CACHE });
  const K = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!K) {
    console.error("[errores-navegador] falta SUPABASE_SERVICE_ROLE_KEY");
    return new Response(null, { status: 503, headers: SIN_CACHE });
  }
  const guardar = fetchConTiempo(`${SUPABASE_URL}/rest/v1/rpc/registrar_error_navegador`, {
    method: "POST",
    headers: { apikey: K, Authorization: `Bearer ${K}`, "Content-Type": "application/json" },
    body: JSON.stringify(r.datos),
  }, TIEMPO.usuario).then((res) => {
    if (!res.ok) console.error(`[errores-navegador] registrar_error_navegador HTTP ${res.status}`);
  }).catch((e) => console.error("[errores-navegador] no se pudo guardar:", e?.message || e));
  if (context.waitUntil) context.waitUntil(guardar);
  else await guardar;
  return new Response(null, { status: 204, headers: SIN_CACHE });
}
