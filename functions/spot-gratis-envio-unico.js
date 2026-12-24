// functions/spot-gratis-envio-unico.js
// Envío ÚNICO de la oferta del spot gratis a las cuentas que ya estaban en
// el plan gratuito antes de que existiera (2026-12-24, Mikel: «sí, uno
// solo»). NUNCA lo llama un cron: solo el workflow manual
// .github/workflows/spot-gratis-envio-unico.yml (workflow_dispatch), con
// X-Cron-Secret.
//
// POST /spot-gratis-envio-unico?modo=contar  → cuántas lo recibirían (sin enviar)
// POST /spot-gratis-envio-unico?modo=enviar  → envía y marca
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - Interruptor SPOT_GRATIS_ACTIVO (solo "true"). Apagado: 200 "apagado".
//   - A quién: usuarios_spot_gratis_envio_unico() (Postgres decide: ya en
//     gratis, email confirmado, sin oferta ni spot, fuera de los casos de
//     siempre). Marca spot_gratis_email_en SOLO tras confirmar Resend (E8), así
//     que repetirlo no envía dos veces.
//   - Guarda de volumen: más de LIMITE_POR_PASADA = no se envía ninguno.
//   - Solo recuentos en la respuesta: nunca emails.

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { spotGratisActivo, emailOfertaSpotGratis, sugerirSpot } from "./_lib/spot-gratis.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE_POR_PASADA = 20;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

export async function ejecutarEnvioUnico({ env, modo, fetchImpl = fetchConTiempo, enviar = enviarEmail }) {
  if (!spotGratisActivo(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  if (modo !== "contar" && modo !== "enviar") return { status: 400, cuerpo: { error: "modo: contar o enviar" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const rpc = (nombre, args = {}) => fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, { method: "POST", headers: cab, body: JSON.stringify(args) });

  const r = await rpc("usuarios_spot_gratis_envio_unico");
  if (!r.ok) {
    const detalle = await r.text();
    if (/PGRST202|42883|does not exist|Could not find/.test(detalle)) return { status: 200, cuerpo: { omitido: "migracion_pendiente" } };
    console.error(`spot-gratis-envio-unico: lista HTTP ${r.status}: ${detalle}`);
    return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
  }
  const lista = await r.json();
  const conSpot = lista.filter((u) => sugerirSpot(u)).length;
  if (modo === "contar") return { status: 200, cuerpo: { modo, cuentas: lista.length, con_spot_sugerido: conSpot } };
  if (lista.length > LIMITE_POR_PASADA) {
    return { status: 502, cuerpo: { error: "guarda de volumen", cuentas: lista.length, limite: LIMITE_POR_PASADA, enviados: 0 } };
  }
  let enviados = 0, fallos = 0;
  for (const u of lista) {
    if (!u.email) continue;
    try {
      const e = emailOfertaSpotGratis({ tipo: "unico", idioma: u.idioma, token: u.token, spot: sugerirSpot(u) });
      const envio = await enviar(env, { to: u.email, subject: e.asunto, text: e.cuerpo, html: e.html, headers: e.cabeceras, campana: "spot-gratis-unico" });
      if (!envio.ok) throw new Error(envio.error);
      const m = await rpc("marcar_spot_gratis_email", { p_user_id: u.user_id });
      if (!m.ok) throw new Error(`marcar HTTP ${m.status}`);
      enviados++;
    } catch (err) {
      console.error(`spot-gratis-envio-unico: ${u.user_id}: ${String(err)}`);
      fallos++;
    }
  }
  return { status: fallos ? 502 : 200, cuerpo: { modo, cuentas: lista.length, con_spot_sugerido: conSpot, enviados, fallos } };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) return json({ error: "no autorizado" }, 401);
  const modo = new URL(request.url).searchParams.get("modo");
  const r = await ejecutarEnvioUnico({ env, modo });
  return json(r.cuerpo, r.status);
}
