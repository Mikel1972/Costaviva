// functions/admin-resumen.js
// GET /admin-resumen: los cuatro números del cuadro de arriba de admin.html
// (2026-12-17, pedido de Mikel): clientes que pagan, altas vivas, no pasan a
// pago y bajas. Definiciones en _lib/admin-resumen.js.
//
// Solo admin, comprobado en el servidor ANTES de tocar service_role
// (_lib/admin.js; comun auth.md A1, supabase.md D12). Solo lee (GET) y solo
// devuelve recuentos: ni emails, ni ids, ni importes.
//
// Secret: SUPABASE_SERVICE_ROLE_KEY (el mismo de /admin-invitaciones).

import { requireAdmin, SUPABASE_URL } from "./_lib/admin.js";
import { resumenAdmin } from "./_lib/admin-resumen.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const PAGINA = 1000;
const MAX_PAGINAS = 20;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function leerTodo(key, tabla, select, filtro = "") {
  const filas = [];
  for (let i = 0; i < MAX_PAGINAS; i++) {
    const desde = i * PAGINA;
    const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/${tabla}?select=${select}${filtro}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${desde}-${desde + PAGINA - 1}` },
    });
    if (!r.ok) throw new Error(`${tabla} HTTP ${r.status}: ${await r.text()}`);
    const lote = await r.json();
    filas.push(...lote);
    if (lote.length < PAGINA) break;
  }
  return filas;
}

export async function onRequestGet({ request, env }) {
  const admin = await requireAdmin(request);
  if (!admin.ok) return json({ error: admin.error }, admin.status);
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return json({ error: "Falta SUPABASE_SERVICE_ROLE_KEY.", codigo: "sin_configurar" }, 501);
  try {
    const [perfiles, admins, permanentes, invitaciones, subs] = await Promise.all([
      leerTodo(key, "perfiles", "id,email,creado_en,desactivado_en", "&order=creado_en.asc"),
      leerTodo(key, "administradores", "user_id"),
      leerTodo(key, "accesos_permanentes", "email"),
      leerTodo(key, "invitaciones", "user_id,descuento", "&user_id=not.is.null"),
      leerTodo(key, "suscripciones", "user_id,estado,primer_pago_en,metodo_pago,periodo_actual_fin,actualizado_en"),
    ]);
    return json({ ...resumenAdmin({ perfiles, admins, permanentes, invitaciones, subs }), generado_en: new Date().toISOString() });
  } catch (e) {
    // El detalle solo al log (trampa 3).
    console.error("admin-resumen:", e);
    return json({ error: "No se han podido contar.", codigo: "fallo_bd" }, 502);
  }
}
