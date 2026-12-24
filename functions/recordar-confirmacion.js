// functions/recordar-confirmacion.js
// Recordatorio a las altas por email sin confirmar (2026-12-22). Lógica y
// textos en _lib/recordar-confirmacion.js. Lo llama
// .github/workflows/notificar-altas.yml cada 30 min (pg_cron) con
// X-Cron-Secret.
//
// ESTO ESCRIBE A USUARIOS REALES:
//   - Interruptor RECORDATORIO_CONFIRMACION_ACTIVO=false en Cloudflare Pages
//     (y redeploy): 200 "apagado" sin leer nada. AUTOMATION_PAUSED=true
//     (variable del repo) para el workflow entero.
//   - Como mucho 2 por persona, apuntados en app_metadata SOLO tras
//     confirmar Resend el envío (E8 de comun).
//   - Guarda de volumen: más de LIMITE_POR_PASADA de golpe (oleada de altas
//     falsas) = no se envía ninguno y sale en rojo.
//   - La respuesta y el log solo llevan recuentos e ids, nunca emails.
import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { recordatorioActivo, elegirRecordatorios, emailRecordatorio, diasMaximoValido } from "./_lib/recordar-confirmacion.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const LIMITE_POR_PASADA = 15;
const POR_PAGINA = 200;
const MAX_PAGINAS = 10;

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

export async function ejecutarRecordatorio({ env, diasMaximo, ahora = Date.now(), fetchImpl = fetchConTiempo, enviar = enviarEmail, pausa = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  if (!recordatorioActivo(env)) return { status: 200, cuerpo: { omitido: "apagado" } };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !env.RESEND_API_KEY) return { status: 501, cuerpo: { error: "no configurado todavía" } };
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };

  const usuarios = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users?page=${pagina}&per_page=${POR_PAGINA}`, { headers: cab });
    if (!r.ok) {
      console.error(`recordar-confirmacion: lista HTTP ${r.status}`);
      return { status: 502, cuerpo: { error: "no se pudo leer la lista" } };
    }
    const lote = (await r.json())?.users || [];
    usuarios.push(...lote);
    if (lote.length < POR_PAGINA) break;
  }

  const pendientes = elegirRecordatorios(usuarios, ahora, diasMaximo);
  if (pendientes.length > LIMITE_POR_PASADA) {
    console.error(`recordar-confirmacion: ${pendientes.length} pendientes, por encima del límite; no se envía ninguno`);
    return { status: 502, cuerpo: { error: "por encima del límite", pendientes: pendientes.length } };
  }

  const resultado = { pendientes: pendientes.length, recordatorio1: 0, recordatorio2: 0, fallos: 0 };
  for (const [i, u] of pendientes.entries()) {
    try {
      if (i) await pausa(700); // Resend: 2 peticiones/s
      const g = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
        method: "POST", headers: cab,
        body: JSON.stringify({ type: "magiclink", email: u.email, redirect_to: "https://costaviva.org/login" }),
      });
      if (!g.ok) throw new Error(`generate_link HTTP ${g.status}`);
      const datos = await g.json();
      const enlace = datos?.action_link || datos?.properties?.action_link;
      if (!/^https:\/\//.test(String(enlace || ""))) throw new Error("generate_link sin action_link");
      const { asunto, texto, html } = emailRecordatorio({ idioma: u.idioma, enlace, paso: u.paso });
      const envio = await enviar(env, { to: u.email, subject: asunto, text: texto, html, campana: "recordar-confirmacion" });
      if (!envio.ok) throw new Error(envio.error || "envío fallido");
      const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${u.id}`, {
        method: "PUT", headers: cab,
        body: JSON.stringify({ app_metadata: { recordatorio_confirmacion: [...u.previos, new Date(ahora).toISOString()] } }),
      });
      if (!m.ok) throw new Error(`marcar HTTP ${m.status}`);
      resultado[`recordatorio${u.paso}`]++;
    } catch (e) {
      console.error(`recordar-confirmacion: ${u.id} paso ${u.paso}: ${String(e?.message || e)}`);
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
  const diasMaximo = diasMaximoValido(new URL(request.url).searchParams.get("dias_maximo"));
  const { status, cuerpo } = await ejecutarRecordatorio({ env, diasMaximo });
  return json(cuerpo, status);
}
