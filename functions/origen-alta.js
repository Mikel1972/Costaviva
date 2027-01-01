// functions/origen-alta.js
// Fuente del alta con Google (2026-12-24, medición; Mikel: «Lanza todo»).
// Con el alta por email, el origen (fuente/medio/campaña) viaja como
// metadato y el trigger registrar_origen_alta() lo copia a origen_altas al
// crearse el perfil. Con Google la cuenta se crea en la vuelta de OAuth SIN
// esos metadatos, así que quedaba «desconocido» (28 de 29 altas con Google
// del último mes). login.html los guarda antes de salir a Google, los escribe
// en user_metadata al volver y llama aquí.
//
// POST /origen-alta  (Authorization: Bearer <sesión>)
//   Lee el origen de user_metadata de ESA cuenta (Supabase Auth, no el
//   cuerpo de la petición), lo limpia con las mismas listas cerradas
//   (assets/js/origen.js) y lo escribe en SU fila de origen_altas solo si
//   sigue como «desconocido» y la cuenta tiene menos de 1 hora. Nada más.
// Sin SQL nuevo: PATCH por REST con service_role tras validar la sesión
// (comun auth.md A1).

import { requireSesion } from "./_lib/admin.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { limpiarOrigen, normalizarRef } from "../assets/js/origen.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const MAX_EDAD_MS = 60 * 60 * 1000;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

// Qué se escribe en origen_altas para esta cuenta, o null.
export function filaOrigen(user, ahora = Date.now()) {
  if (!user?.id) return null;
  const creado = Date.parse(user.created_at);
  if (!Number.isFinite(creado) || ahora - creado > MAX_EDAD_MS) return null;
  const md = user.user_metadata || {};
  const o = limpiarOrigen(md.origen);
  if (o) return { fuente: o.fuente, medio: o.medio ?? (o.fuente === "referido" ? "referido" : null), campana: o.campana, pagina: o.pagina };
  if (normalizarRef(md.ref)) return { fuente: "referido", medio: "referido", campana: null, pagina: null };
  return null;
}

export async function registrarOrigenAlta({ env, user, ahora = Date.now(), fetchImpl = fetchConTiempo }) {
  const fila = filaOrigen(user, ahora);
  if (!fila) return { status: 200, cuerpo: { actualizado: false } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { status: 501, cuerpo: { error: "no configurado" } };
  const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/origen_altas?user_id=eq.${encodeURIComponent(user.id)}&fuente=eq.desconocido`, {
    method: "PATCH",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify(fila),
  });
  if (!r.ok) {
    console.error(`origen-alta: HTTP ${r.status}`);
    return { status: 502, cuerpo: { error: "no se pudo guardar" } };
  }
  const filas = await r.json().catch(() => []);
  return { status: 200, cuerpo: { actualizado: Array.isArray(filas) && filas.length > 0 } };
}

export async function onRequestPost({ env, request }) {
  const sesion = await requireSesion(request);
  if (!sesion.ok) return json({ error: sesion.error }, sesion.status);
  const r = await registrarOrigenAlta({ env, user: sesion.user });
  return json(r.cuerpo, r.status);
}
