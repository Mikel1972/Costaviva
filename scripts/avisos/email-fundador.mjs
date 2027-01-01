// scripts/avisos/email-fundador.mjs — email PERSONAL «¡Tenemos una buena
// noticia para ti!» a UN suscriptor: plaza de fundador (Premium a 29,99 €/año
// para siempre mientras siga suscrito) para algunos suscriptores de 2026,
// activable hasta el 14/1/2027 desde /suscripcion (el cambio de mensual a
// fundador ya existe en cambiar-plan.js y descuenta lo no disfrutado).
// Texto aprobado por Mikel el 2027-01-01: «seleccionado», nunca «sorteo», ni
// «el primero», ni nada que diga que algo pasa a ser gratis. Sale con el helper
// único de email desde «Mikel — Costaviva <datos@costaviva.org>», respuesta a
// datos@. Lo lanza a mano email-fundador.yml con el uuid; repo público: ni el
// log ni el código llevan el email. Solo con suscripción activa y una vez por
// cuenta (app_metadata.email_fundador_2027).
import { pathToFileURL } from "node:url";
import { enviarEmail } from "../../functions/_lib/email.js";
import { SUPABASE_URL } from "../../functions/_lib/admin.js";
import { fetchConTiempo } from "../../functions/_lib/fetch-con-tiempo.js";
import { REMITENTE_PERSONAL } from "./email-alta-personal.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENLACE = "https://costaviva.org/suscripcion";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function emailFundador() {
  const asunto = "¡Tenemos una buena noticia para ti! 🎣";
  // Cada párrafo: lista de trozos [texto, negrita?].
  const parrafos = [
    [["Hola:"]],
    [["¡Tenemos una buena noticia!", true], [" Al cerrar el año hemos revisado los registros de suscriptores de 2026 y "], ["has sido uno de los seleccionados", true], [" para una "], ["plaza de fundador", true], ["."]],
    [["Con ella tienes Premium por "], ["29,99 € al año, para siempre", true], [", mientras sigas suscrito. Es el mejor precio que tendrá Costaviva."]],
    [["Puedes activarla hasta el "], ["14 de enero", true], [" desde Tu cuenta → Suscripción → Fundador. Se te descuenta la parte del mes que ya tienes pagada. Si prefieres no usarla, pasará a la siguiente persona de la lista hasta completar las plazas."]],
    [["Además, te invitamos a probar las "], ["nuevas funcionalidades", true], [" de 2027, con las que esperamos que tu pesca sea más divertida, más fructífera y más segura."]],
    [["¡Feliz año y buena pesca! Si tienes cualquier idea para mejorar la app, contesta a este email."]],
    [["Mikel — Costaviva"]],
  ];
  const plano = (p) => p.map(([t]) => t).join("");
  const texto = [...parrafos.slice(0, 4).flatMap((p) => [plano(p), ""]),
    `Activar mi plaza de fundador: ${ENLACE}`, "",
    ...parrafos.slice(4).flatMap((p) => [plano(p), ""])].join("\n");
  const ph = (p) => `<p style="margin:0 0 14px">${p.map(([t, b]) => (b ? `<b>${esc(t)}</b>` : esc(t))).join("")}</p>`;
  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b2a33;max-width:520px;margin:0 auto;padding:16px">`
    + parrafos.slice(0, 4).map(ph).join("")
    + `<p style="margin:20px 0"><a href="${esc(ENLACE)}" style="background:#0b5c7a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block;font-weight:bold">Activar mi plaza de fundador</a></p>`
    + parrafos.slice(4).map(ph).join("") + `</body></html>`;
  return { asunto, texto, html };
}

export async function enviarFundador({ id, env = process.env, fetchImpl = fetchConTiempo, enviar = enviarEmail, ahora = new Date() }) {
  if (!UUID.test(String(id || ""))) throw new Error("id de usuario no válido");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const s = await fetchImpl(`${SUPABASE_URL}/rest/v1/suscripciones?user_id=eq.${id}&estado=in.(active,trialing)&select=estado,fundador`, { headers: cab });
  if (!s.ok) throw new Error(`Supabase HTTP ${s.status}`);
  const filas = await s.json();
  if (!filas?.length) return { ok: false, motivo: "sin_suscripcion_activa" };
  if (filas.some((f) => f.fundador)) return { ok: false, motivo: "ya_es_fundador" };
  const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, { headers: cab });
  if (!r.ok) throw new Error(`Supabase HTTP ${r.status}`);
  const u = await r.json();
  if (!u?.email) return { ok: false, motivo: "sin_email" };
  if (u.app_metadata?.email_fundador_2027) return { ok: false, motivo: "ya_enviado" };
  const { asunto, texto, html } = emailFundador();
  const envio = await enviar(env, { from: REMITENTE_PERSONAL, to: u.email, subject: asunto, text: texto, html, replyTo: "datos@costaviva.org", campana: "fundador-2027" });
  if (!envio.ok) return { ok: false, motivo: envio.error || "fallo_envio" };
  const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, {
    method: "PUT", headers: cab, body: JSON.stringify({ app_metadata: { ...(u.app_metadata || {}), email_fundador_2027: ahora.toISOString() } }),
  });
  return { ok: true, marcada: m.ok };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  enviarFundador({ id: process.argv[2] })
    .then((res) => { console.log(JSON.stringify(res)); if (!res.ok) process.exit(1); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
