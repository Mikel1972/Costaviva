// functions/avisar-mar-bueno.js
// Aviso de «mar bueno» (2026-12-01, CLAUDE.md "Aviso de mar bueno"). Sin IA
// y sin APIs de pago: lee la previsión precalculada de /prevision
// (Storage, la deja prevision-precalculada.yml) y decide con
// _lib/mar-bueno.js. Lo llama una vez al día
// .github/workflows/aviso-mar-bueno.yml con X-Cron-Secret.
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Interruptor global AVISO_MAR_BUENO_ACTIVO (Cloudflare Pages, solo el
//     texto "true"). Apagado: responde 200 "apagado" sin leer nada.
//   - Solo a quien marcó la casilla (opt-in; perfiles.aviso_mar_bueno), con
//     el email confirmado: lo decide usuarios_aviso_mar_bueno_pendientes().
//   - Como mucho 1 email cada 7 días: reservar_aviso_mar_bueno() pone la
//     marca ANTES de enviar (dos pasadas a la vez no envían dos veces) y, si
//     Resend no confirma el envío, anular_reserva_aviso_mar_bueno() la
//     quita (E8 de comun: lo que queda marcado es lo que salió).
//   - Guarda de volumen: más de LIMITE_POR_PASADA avisos de golpe = no se
//     envía ninguno y la ejecución sale en rojo.
//   - Sin previsión precalculada reciente (≤ 75 min), no se envía nada.
//   - Sin la migración 20261201090000 aplicada, 200 "migracion_pendiente".

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { leerPrevisionPrecalculada } from "./prevision.js";
import { avisoMarBuenoActivo, spotsConMarBueno, emailMarBueno, TOKEN_RE } from "./_lib/mar-bueno.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE_POR_PASADA = 100;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

async function leerPrevisionPorDefecto(env) {
  const r = await leerPrevisionPrecalculada(env);
  return r ? JSON.parse(r.texto) : null;
}

// Lógica del endpoint con la red inyectable (test/mar-bueno.test.js).
export async function ejecutarAvisoMarBueno({ env, ahora = Date.now(), fetchImpl = fetchConTiempo, leerPrevision = leerPrevisionPorDefecto, enviar = enviarEmail }) {
  if (!avisoMarBuenoActivo(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const rpc = (nombre, args = {}) => fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, { method: "POST", headers: cab, body: JSON.stringify(args) });

  const r = await rpc("usuarios_aviso_mar_bueno_pendientes");
  if (!r.ok) {
    const detalle = await r.text();
    if (/PGRST202|42883|42703|does not exist|Could not find/.test(detalle)) return { status: 200, cuerpo: { omitido: "migracion_pendiente" } };
    console.error(`avisar-mar-bueno: candidatos HTTP ${r.status}: ${detalle}`);
    return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
  }
  const candidatos = await r.json();
  if (!candidatos.length) return { status: 200, cuerpo: { candidatos: 0, enviados: 0 } };

  const prevision = await leerPrevision(env);
  if (!prevision?.spots) {
    console.error("avisar-mar-bueno: sin previsión precalculada reciente; no se envía nada");
    return { status: 502, cuerpo: { error: "sin_prevision" } };
  }

  const pendientes = candidatos
    .filter((c) => c.email && TOKEN_RE.test(String(c.token || "")))
    .map((c) => ({ c, spots: spotsConMarBueno(c.spots, prevision) }))
    .filter((x) => x.spots.length);
  if (pendientes.length > LIMITE_POR_PASADA) {
    console.error(`avisar-mar-bueno: ${pendientes.length} avisos, por encima del límite; no se envía ninguno`);
    return { status: 502, cuerpo: { error: "por encima del límite", pendientes: pendientes.length } };
  }

  const resultado = { candidatos: candidatos.length, con_mar_bueno: pendientes.length, enviados: 0, ya_avisados: 0, fallos: 0 };
  for (const { c, spots } of pendientes) {
    try {
      const rr = await rpc("reservar_aviso_mar_bueno", { p_user_id: c.id });
      if (!rr.ok) throw new Error(`reservar HTTP ${rr.status}`);
      const reserva = await rr.json();
      if (!reserva) { resultado.ya_avisados++; continue; }
      const { asunto, cuerpo, cabeceras } = emailMarBueno(spots, { idioma: c.idioma, token: c.token, ahora });
      const envio = await enviar(env, { to: c.email, subject: asunto, text: cuerpo, headers: cabeceras });
      if (!envio.ok) {
        // El detalle de Resend se queda en el log de email.js (puede llevar el email).
        const a = await rpc("anular_reserva_aviso_mar_bueno", { p_user_id: c.id, p_reserva: reserva });
        if (!a.ok) console.error(`avisar-mar-bueno: ${c.id}: no se pudo anular la reserva (HTTP ${a.status})`);
        throw new Error(envio.error || "envío fallido");
      }
      resultado.enviados++;
    } catch (e) {
      console.error(`avisar-mar-bueno: ${c.id}: ${String(e)}`);
      resultado.fallos++;
    }
  }
  return { status: resultado.fallos ? 502 : 200, cuerpo: resultado };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) {
    return json({ error: "no autorizado" }, 401);
  }
  const { status, cuerpo } = await ejecutarAvisoMarBueno({ env });
  return json(cuerpo, status);
}
