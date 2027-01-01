// functions/avisar-consejos-prueba.js
// Consejos durante la prueba de 14 días (2026-12-02, CLAUDE.md "Consejos
// durante la prueba"): email del día 3 (cómo sacarle partido) y del día 10
// («te quedan 4 días»: cuándo acaba y qué pasa). Textos en
// _lib/consejos-prueba.js. Lo llama .github/workflows/notificar-altas.yml
// (el reloj fiable de los emails de la prueba: pg_cron cada 30 min, trampa
// 15 de comun) con X-Cron-Secret, justo después de /avisar-fin-prueba.
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Interruptor global CONSEJOS_PRUEBA_ACTIVO (Cloudflare Pages, solo el
//     texto "true"). Apagado: 200 "apagado" sin leer nada.
//   - A quién le toca lo decide Postgres
//     (usuarios_consejos_prueba_pendientes): solo quien está en la prueba que
//     empezó al darse de alta, con el email confirmado, sin baja de estos
//     consejos y sin suscripción ni acceso por otra vía.
//   - Se marca SOLO tras confirmar Resend el envío (E8 de comun):
//     marcar_consejo_prueba. Nunca dos veces: si otra pasada se adelantó,
//     devuelve false. Un fallo de Resend se reintenta en la pasada siguiente.
//   - Guarda de volumen: más de LIMITE_POR_PASADA de golpe = no se envía
//     ninguno y sale en rojo. Con 2 subpeticiones por persona se queda muy por
//     debajo del límite de 50 de Cloudflare (trampa 16).
//   - Sin la migración 20261202201000 aplicada: 200 "migracion_pendiente".

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { consejosPruebaActivos, emailConsejoPrueba, PASOS, TOKEN_RE } from "./_lib/consejos-prueba.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE_POR_PASADA = 15;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

// Lógica del endpoint con la red inyectable (test/consejos-prueba.test.js).
export async function ejecutarConsejosPrueba({ env, ahora = Date.now(), fetchImpl = fetchConTiempo, enviar = enviarEmail }) {
  if (!consejosPruebaActivos(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const rpc = (nombre, args = {}) => fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, { method: "POST", headers: cab, body: JSON.stringify(args) });

  const r = await rpc("usuarios_consejos_prueba_pendientes");
  if (!r.ok) {
    const detalle = await r.text();
    if (/PGRST202|42883|42703|does not exist|Could not find/.test(detalle)) return { status: 200, cuerpo: { omitido: "migracion_pendiente" } };
    console.error(`avisar-consejos-prueba: lista HTTP ${r.status}: ${detalle}`);
    return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
  }
  const pendientes = (await r.json()).filter((u) => u.email && PASOS.includes(u.paso) && TOKEN_RE.test(String(u.token || "")) && u.prueba_termina_en);
  if (pendientes.length > LIMITE_POR_PASADA) {
    console.error(`avisar-consejos-prueba: ${pendientes.length} emails, por encima del límite; no se envía ninguno`);
    return { status: 502, cuerpo: { error: "por encima del límite", pendientes: pendientes.length } };
  }

  const resultado = { pendientes: pendientes.length, dia3: 0, dia10: 0, ya_enviados: 0, fallos: 0 };
  for (const u of pendientes) {
    try {
      const { asunto, cuerpo, cabeceras } = emailConsejoPrueba({ paso: u.paso, idioma: u.idioma, fin: u.prueba_termina_en, token: u.token, ahora });
      const envio = await enviar(env, { to: u.email, subject: asunto, text: cuerpo, headers: cabeceras, campana: `consejos-${u.paso}` });
      // El detalle de Resend se queda en el log de email.js (puede llevar el email).
      if (!envio.ok) throw new Error(envio.error || "envío fallido");
      const m = await rpc("marcar_consejo_prueba", { p_user_id: u.user_id, p_paso: u.paso, p_fin: u.prueba_termina_en });
      if (!m.ok) throw new Error(`marcar HTTP ${m.status}`);
      if ((await m.json()) === false) { resultado.ya_enviados++; continue; }
      resultado[u.paso]++;
    } catch (e) {
      console.error(`avisar-consejos-prueba: ${u.user_id} ${u.paso}: ${String(e)}`);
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
  const { status, cuerpo } = await ejecutarConsejosPrueba({ env });
  return json(cuerpo, status);
}
