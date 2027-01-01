// functions/borrar-cuenta.js
// POST /borrar-cuenta: «Borrar mi cuenta» de «Tu cuenta» (suscripcion.html),
// RGPD derecho de supresión (comun estandares/datos-personales.md R5,
// 2026-12-02, aprobado por Mikel).
//
// Seguridad (comun auth.md A1, supabase.md D12): la sesión se valida contra
// Supabase Auth ANTES de usar service_role, y solo se borra la cuenta del
// token, nunca otra (el id no viaja en el cuerpo). Además el cuerpo tiene que
// traer la palabra tecleada (BORRAR / DELETE / APAGAR): un POST suelto con un
// token robado de una pestaña no basta con un clic.
//
// Cuerpo: { confirmacion: "BORRAR", idioma: "es" }
// Respuesta: { ok: true } | { ok: false, codigo } con codigo en
// sin_sesion | sin_confirmar | sin_configurar | admin | stripe | grupos |
// storage | auth | fallo. El cliente lo traduce (susc.borrar.error.*).
// La lógica vive en _lib/borrar-cuenta.js (la usa también cuentas-inactivas.js).
import { requireSesion } from "./_lib/admin.js";
import { borrarCuenta, confirmacionValida, idiomaDe, ErrorBorrado } from "./_lib/borrar-cuenta.js";

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

const STATUS = { sin_configurar: 501, admin: 403, stripe: 502, grupos: 502, storage: 502, auth: 502 };

export async function manejarBorrado({ request, env, requerirSesion = requireSesion, borrar = borrarCuenta }) {
  const sesion = await requerirSesion(request);
  if (!sesion.ok) return json({ ok: false, codigo: "sin_sesion" }, sesion.status || 401);
  let cuerpo = {};
  try { cuerpo = await request.json(); } catch { cuerpo = {}; }
  if (!confirmacionValida(cuerpo?.confirmacion)) return json({ ok: false, codigo: "sin_confirmar" }, 400);
  const user = sesion.user;
  const idioma = idiomaDe(cuerpo?.idioma || user.user_metadata?.idioma);
  try {
    await borrar({ env, userId: user.id, email: user.email, idioma, motivo: "usuario" });
    console.log(`borrar-cuenta: cuenta borrada a petición propia (${user.id})`);
    return json({ ok: true });
  } catch (e) {
    const codigo = e instanceof ErrorBorrado ? e.codigo : "fallo";
    // El detalle (Stripe, Supabase) solo al log, nunca al cliente.
    console.error(`borrar-cuenta: ${user.id}: ${String(e.message || e)}`);
    return json({ ok: false, codigo }, STATUS[codigo] || 500);
  }
}

export async function onRequestPost({ request, env }) {
  return manejarBorrado({ request, env });
}
