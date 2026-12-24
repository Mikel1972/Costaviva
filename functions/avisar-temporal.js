// functions/avisar-temporal.js
// Email del aviso de temporal (2026-12-17, CLAUDE.md «Aviso de temporal»).
// Sin IA y sin APIs de pago: lee el aviso que publica el robot
// aviso-temporal.yml (fuentes-gratuitas/avisos/temporal.json) y escribe con
// _lib/aviso-temporal-email.js. Lo llama a mano .github/workflows/
// email-temporal.yml con X-Cron-Secret (sin cron: Mikel aprueba cada envío
// de verdad).
//
// Dos modos (cuerpo JSON):
//   { "prueba": "alguien@ejemplo.com", "idioma": "es" }
//       Envía UN email de muestra solo a esa dirección. No lee usuarios ni
//       toca la base de datos; funciona con el interruptor apagado.
//   {} (envío real)
//       ESTO ESCRIBE A USUARIOS REALES. Por eso:
//       - Interruptor global AVISO_TEMPORAL_ACTIVO (Cloudflare Pages, solo
//         "true"). Apagado: 200 "apagado" sin leer nada.
//       - Solo con temporal fuerte: nivel ≥ AVISO_TEMPORAL_NIVEL_MIN
//         ("rojo" por defecto: ola ≥ 6 m o rachas ≥ 100 km/h en alguna
//         zona) y con lo peor aún por llegar.
//       - Como mucho 1 email por temporal y persona: reservar_aviso_temporal()
//         marca ANTES de enviar (dos pasadas a la vez no envían dos veces) y
//         si Resend no confirma, anular_reserva_aviso_temporal() la quita.
//       - Guarda de volumen: más de AVISO_TEMPORAL_LIMITE (300 por defecto)
//         pendientes = no se envía ninguno y sale en rojo.
//       - Por lotes de LOTE (subrequests del plan gratis de Pages: 50 por
//         invocación); el workflow repite mientras queden `restantes`.
//       - Sin aviso reciente (≤ 8 h) no se envía nada.
//       - Sin la migración 20261217190000 aplicada, 200 "migracion_pendiente".

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { baseInstantaneas, leerConCache, kvFuentes } from "./_lib/instantaneas.js";
import { avisoVigente, NIVELES } from "../assets/js/aviso-temporal.js";
import { avisoTemporalActivo, emailTemporal, TOKEN_RE } from "./_lib/aviso-temporal-email.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE_POR_DEFECTO = 300;
export const LIMITE_MAXIMO = 2000;
export const LOTE = 15;
export const MAX_EDAD_HORAS_EMAIL = 8;
export const PAUSA_ENTRE_ENVIOS_MS = 600; // Resend: 2 peticiones/s
const EMAIL_RE = /^[^\s@<>",;]{1,64}@[^\s@<>",;]{1,190}\.[a-z]{2,24}$/i;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

export function limiteDe(env) {
  const n = Number.parseInt(env?.AVISO_TEMPORAL_LIMITE, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, LIMITE_MAXIMO) : LIMITE_POR_DEFECTO;
}

export function nivelMinimo(env) {
  const v = String(env?.AVISO_TEMPORAL_NIVEL_MIN || "rojo").trim();
  return NIVELES[v] ? v : "rojo";
}

// El temporal es lo bastante fuerte para escribir a todo el mundo.
export function temporalFuerte(aviso, minimo = "rojo") {
  const r = NIVELES[minimo]?.rango ?? 2;
  return (aviso?.zonas || []).some((z) => (NIVELES[z.nivel]?.rango ?? 0) >= r);
}

async function leerAvisoPorDefecto(env) {
  const r = await leerConCache(`${baseInstantaneas(env)}/avisos/temporal.json`, { frescoS: 300, kv: kvFuentes(env) });
  return r.estado === 200 ? JSON.parse(r.cuerpo) : null;
}

const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Lógica del endpoint con la red inyectable (test/aviso-temporal.test.js).
export async function ejecutarAvisoTemporal({
  env, cuerpo = {}, ahora = Date.now(), fetchImpl = fetchConTiempo, leerAviso = leerAvisoPorDefecto, enviar = enviarEmail, esperar = pausa,
}) {
  const prueba = typeof cuerpo?.prueba === "string" ? cuerpo.prueba.trim() : null;
  if (prueba !== null && !EMAIL_RE.test(prueba)) return { status: 400, cuerpo: { error: "email de prueba no válido" } };
  if (prueba === null && !avisoTemporalActivo(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  if (!env?.RESEND_API_KEY || (prueba === null && !env.SUPABASE_SERVICE_ROLE_KEY)) return { status: 501, cuerpo: { error: "no configurado todavía" } };

  let aviso;
  try { aviso = await leerAviso(env); } catch (e) {
    console.error(`avisar-temporal: no se pudo leer el aviso: ${String(e)}`);
    return { status: 502, cuerpo: { error: "sin_aviso" } };
  }
  if (!avisoVigente(aviso, ahora, MAX_EDAD_HORAS_EMAIL)) return { status: 200, cuerpo: { omitido: "sin_temporal" } };

  // Muestra a una sola dirección: ni usuarios ni base de datos.
  if (prueba !== null) {
    const { asunto, html, texto } = emailTemporal(aviso, { idioma: cuerpo.idioma, ahora });
    const envio = await enviar(env, { to: prueba, subject: `[PRUEBA] ${asunto}`, html, text: texto, campana: "temporal" });
    if (!envio.ok) return { status: 502, cuerpo: { prueba: true, enviado: false, id: aviso.id } };
    return { status: 200, cuerpo: { prueba: true, enviado: true, id: aviso.id } };
  }

  const minimo = nivelMinimo(env);
  if (!temporalFuerte(aviso, minimo)) return { status: 200, cuerpo: { omitido: "temporal_flojo", id: aviso.id, nivel_minimo: minimo } };
  if (aviso.peor?.hasta && Date.parse(aviso.peor.hasta) <= ahora) return { status: 200, cuerpo: { omitido: "ya_pasado", id: aviso.id } };

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const rpc = (nombre, args = {}) => fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, { method: "POST", headers: cab, body: JSON.stringify(args) });

  const r = await rpc("usuarios_aviso_temporal_pendientes", { p_temporal: aviso.id });
  if (!r.ok) {
    const detalle = await r.text();
    if (/PGRST202|42883|42703|does not exist|Could not find/.test(detalle)) return { status: 200, cuerpo: { omitido: "migracion_pendiente" } };
    console.error(`avisar-temporal: candidatos HTTP ${r.status}: ${detalle}`);
    return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
  }
  const candidatos = (await r.json()).filter((c) => c && c.email && TOKEN_RE.test(String(c.token || "")));
  const limite = limiteDe(env);
  if (candidatos.length > limite) {
    console.error(`avisar-temporal: ${candidatos.length} pendientes, por encima del límite (${limite}); no se envía ninguno`);
    return { status: 502, cuerpo: { error: "por encima del límite", pendientes: candidatos.length, limite } };
  }

  const lote = candidatos.slice(0, LOTE);
  const resultado = { id: aviso.id, candidatos: candidatos.length, lote: lote.length, enviados: 0, ya_avisados: 0, fallos: 0, restantes: candidatos.length - lote.length };
  for (const [i, c] of lote.entries()) {
    try {
      if (i) await esperar(PAUSA_ENTRE_ENVIOS_MS);
      const rr = await rpc("reservar_aviso_temporal", { p_user_id: c.id, p_temporal: aviso.id });
      if (!rr.ok) throw new Error(`reservar HTTP ${rr.status}`);
      const reserva = await rr.json();
      if (!reserva) { resultado.ya_avisados++; continue; }
      const { asunto, html, texto, cabeceras } = emailTemporal(aviso, { idioma: c.idioma, favoritos: c.spots || [], token: c.token, ahora });
      const envio = await enviar(env, { to: c.email, subject: asunto, html, text: texto, headers: cabeceras, campana: "temporal" });
      if (!envio.ok) {
        // El detalle de Resend se queda en el log de email.js (puede llevar el email).
        const a = await rpc("anular_reserva_aviso_temporal", { p_user_id: c.id, p_temporal: aviso.id, p_reserva: reserva });
        if (!a.ok) console.error(`avisar-temporal: ${c.id}: no se pudo anular la reserva (HTTP ${a.status})`);
        throw new Error(envio.error || "envío fallido");
      }
      resultado.enviados++;
    } catch (e) {
      console.error(`avisar-temporal: ${c.id}: ${String(e)}`);
      resultado.fallos++;
      resultado.restantes++;
    }
  }
  return { status: resultado.fallos ? 502 : 200, cuerpo: resultado };
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!secretoValido(request.headers.get("X-Cron-Secret"), env.CRON_SECRET)) {
    return json({ error: "no autorizado" }, 401);
  }
  let cuerpo = {};
  try {
    const t = await request.text();
    cuerpo = t ? JSON.parse(t) : {};
  } catch {
    return json({ error: "cuerpo no válido" }, 400);
  }
  const { status, cuerpo: salida } = await ejecutarAvisoTemporal({ env, cuerpo });
  return json(salida, status);
}
