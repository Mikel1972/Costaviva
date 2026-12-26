// scripts/avisos/email-alta-personal.mjs — email PERSONAL a UNA alta por
// email que no ha entrado (2026-12-24, Mikel: «envíalo tú», tras el aviso
// «alta sin confirmar» de notificar-altas.js). Sale con el sistema de emails
// de la app (Resend, helper único) desde «Mikel — Costaviva
// <datos@costaviva.org>», con respuesta a esa misma dirección. Lo lanza a
// mano email-alta-personal.yml con el id (uuid) del usuario; repo público:
// ni el log ni el código llevan el email. Una sola vez por cuenta
// (app_metadata.email_alta_personal) y solo si sigue sin confirmar.
import { pathToFileURL } from "node:url";
import { enviarEmail } from "../../functions/_lib/email.js";
import { SUPABASE_URL } from "../../functions/_lib/admin.js";
import { fetchConTiempo } from "../../functions/_lib/fetch-con-tiempo.js";

// El remitente personal vive en functions/_lib/spot-gratis.js (lo usa también
// el email del día 14); aquí se reexporta para los otros scripts.
import { REMITENTE_PERSONAL } from "../../functions/_lib/spot-gratis.js";
export { REMITENTE_PERSONAL };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENLACE = "https://costaviva.org/login?alta=1"; // la campaña la pone enviarEmail (campana)

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function emailAltaPersonal() {
  const asunto = "Tu alta en Costaviva";
  const parrafos = [
    "Hola:",
    "Vimos que empezaste el alta en Costaviva. Te enviamos un enlace para entrar; a veces Gmail lo guarda en Spam o en Promociones, así que échale un vistazo ahí.",
    "La forma más rápida es entrar con tu cuenta de Google, en un clic:",
  ];
  const despues = [
    "Tienes 14 días gratis, sin tarjeta, para ver el estado del mar, las mareas y el índice de pesca de tu spot.",
    "Si tienes cualquier duda, responde a este email y te ayudo.",
    "Un saludo,\nMikel — Costaviva",
  ];
  const texto = [...parrafos.slice(0, 2).flatMap((p) => [p, ""]), parrafos[2], ENLACE, "", ...despues.flatMap((p) => [p, ""])].join("\n");
  const p = (s) => `<p style="margin:0 0 14px">${esc(s).replace(/\n/g, "<br>")}</p>`;
  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b2a33;max-width:520px;margin:0 auto;padding:16px">`
    + parrafos.map(p).join("")
    + `<p style="margin:0 0 18px"><a href="${esc(ENLACE)}" style="color:#0b5c7a;font-weight:bold">Entrar en Costaviva</a></p>`
    + despues.map(p).join("") + `</body></html>`;
  return { asunto, texto, html };
}

export async function enviarAltaPersonal({ id, env = process.env, fetchImpl = fetchConTiempo, enviar = enviarEmail, ahora = new Date() }) {
  if (!UUID.test(String(id || ""))) throw new Error("id de usuario no válido");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, { headers: cab });
  if (!r.ok) throw new Error(`Supabase HTTP ${r.status}`);
  const u = await r.json();
  if (!u?.email) return { ok: false, motivo: "sin_email" };
  if (u.email_confirmed_at || u.last_sign_in_at) return { ok: false, motivo: "ya_entro" };
  if (u.app_metadata?.email_alta_personal) return { ok: false, motivo: "ya_enviado" };
  const { asunto, texto, html } = emailAltaPersonal();
  const envio = await enviar(env, { from: REMITENTE_PERSONAL, to: u.email, subject: asunto, text: texto, html, replyTo: "datos@costaviva.org", campana: "alta-sin-confirmar" });
  if (!envio.ok) return { ok: false, motivo: envio.error || "fallo_envio" };
  const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, {
    method: "PUT", headers: cab, body: JSON.stringify({ app_metadata: { ...(u.app_metadata || {}), email_alta_personal: ahora.toISOString() } }),
  });
  return { ok: true, marcada: m.ok };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  enviarAltaPersonal({ id: process.argv[2] })
    .then((res) => { console.log(JSON.stringify(res)); if (!res.ok) process.exit(1); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
