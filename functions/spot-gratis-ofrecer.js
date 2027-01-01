// functions/spot-gratis-ofrecer.js
// POST /spot-gratis-ofrecer (nuevo plan gratis, 2027-01-03, Mikel: «sí»).
//
// El spot gratis (migración 20261224120000, ya en producción) solo deja
// elegir a quien «se le ofreció» (perfiles.spot_gratis_email_en: lo marcaba
// el email del día 14 o el envío único). Ahora se ofrece a TODA cuenta en el
// plan gratis desde la app, sin SQL nuevo: este endpoint, con la sesión del
// usuario, comprueba con spot_gratis_en_plan_gratis() (service_role) que está
// en el plan gratis y, si es así, marca la oferta con
// marcar_spot_gratis_email(). Después la app llama a elegir_mi_spot_gratis
// como siempre. Solo toca la cuenta del token. Nada más: ni emails ni datos.
//
// Respuesta: { ok: true } | { ok: false, motivo: "no_gratis" | "apagado" }.
// Consecuencia conocida: quien pase a gratis y elija en la app antes de que
// salga su email del día 14 ya no lo recibe (el email también lo marca).

import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";
import { spotGratisActivo } from "./_lib/spot-gratis.js";

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

export async function ofrecer({ env, token, fetchImpl = fetchConTiempo }) {
  if (!spotGratisActivo(env)) return { status: 200, cuerpo: { ok: false, motivo: "apagado" } };
  if (!token) return { status: 401, cuerpo: { error: "sin sesión" } };
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { status: 500, cuerpo: { error: "sin configurar" } };
  const ru = await fetchImpl(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` } }, TIEMPO.usuario);
  if (!ru.ok) return { status: 401, cuerpo: { error: "token de sesión inválido o caducado" } };
  const usuario = await ru.json();
  if (!usuario?.id || usuario.is_anonymous) return { status: 401, cuerpo: { error: "sin sesión" } };
  const rpc = (nombre) => fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ p_user_id: usuario.id }),
  }, TIEMPO.usuario);
  const rg = await rpc("spot_gratis_en_plan_gratis");
  if (!rg.ok) return { status: 502, cuerpo: { error: "no disponible" } };
  if ((await rg.json()) !== true) return { status: 200, cuerpo: { ok: false, motivo: "no_gratis" } };
  const rm = await rpc("marcar_spot_gratis_email");
  if (!rm.ok) return { status: 502, cuerpo: { error: "no disponible" } };
  return { status: 200, cuerpo: { ok: true } };
}

export async function onRequestPost({ request, env }) {
  // Solo desde la propia web (como /errores-navegador).
  const origen = request.headers.get("Origin");
  if (origen && origen !== new URL(request.url).origin) return json({ error: "origen no permitido" }, 403);
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  try {
    const r = await ofrecer({ env, token });
    return json(r.cuerpo, r.status);
  } catch (e) {
    console.error("spot-gratis-ofrecer:", e?.message || e);
    return json({ error: "no disponible" }, 502);
  }
}
