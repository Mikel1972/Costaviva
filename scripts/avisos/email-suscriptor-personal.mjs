// scripts/avisos/email-suscriptor-personal.mjs — email PERSONAL de
// agradecimiento a UN suscriptor (2026-12-25, Mikel: «Sí» al texto, sin «eres
// de los primeros»). Tres pasos para sacarle partido (spot guardado, avisos al
// móvil, «El mar de tu finde») y que responda si echa algo en falta. Sale con
// el helper único de email desde «Mikel — Costaviva <datos@costaviva.org>»,
// respuesta a datos@. Lo lanza a mano email-suscriptor-personal.yml con el uuid
// del usuario; repo público: ni el log ni el código llevan el email. Solo si
// tiene una suscripción activa y una sola vez por cuenta
// (app_metadata.email_suscriptor_personal).
import { pathToFileURL } from "node:url";
import { enviarEmail } from "../../functions/_lib/email.js";
import { SUPABASE_URL } from "../../functions/_lib/admin.js";
import { fetchConTiempo } from "../../functions/_lib/fetch-con-tiempo.js";
import { REMITENTE_PERSONAL } from "./email-alta-personal.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENLACE = "https://costaviva.org/tabla"; // la campaña la pone enviarEmail (campana)
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function emailSuscriptorPersonal() {
  const asunto = "Gracias por confiar en Costaviva 🌊";
  const intro = [
    "Hola:",
    "Soy Mikel, de Costaviva. Quería darte las gracias en persona por suscribirte: cada suscriptor nos ayuda a seguir mejorando la app.",
    "Para que le saques todo el partido, tres cosas que llevan un minuto:",
  ];
  const pasos = [
    ["Guarda tu spot", "(la estrella ⭐ en su ficha): así la app abre directamente en él."],
    ["Avisos al móvil", ": en Mi cuenta, pulsa «🔔 Avisarme en el móvil» y te avisamos cuando haya buena mar en tu spot."],
    ["«El mar de tu finde»", ": cada jueves por la tarde, el mar y la pesca del sábado y el domingo en tu spot, con la mejor hora y las mareas."],
  ];
  const despues = [
    "Y si echas algo en falta, o hay algo que te gustaría que hiciera la app, respóndeme a este email: lo leo yo y lo tenemos muy en cuenta.",
    "Un saludo,\nMikel — Costaviva",
  ];
  const sep = (t, r) => (r.startsWith(":") ? `${t}${r}` : `${t} ${r}`);
  const texto = [...intro.flatMap((p) => [p, ""]),
    ...pasos.map(([t, r], i) => `${i + 1}. ${sep(t, r)}`), "",
    `Entrar en Costaviva: ${ENLACE}`, "",
    ...despues.flatMap((p) => [p, ""])].join("\n");
  const p = (s) => `<p style="margin:0 0 14px">${esc(s).replace(/\n/g, "<br>")}</p>`;
  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b2a33;max-width:520px;margin:0 auto;padding:16px">`
    + intro.map(p).join("")
    + `<ol style="margin:0 0 16px;padding-left:22px">${pasos.map(([t, r]) => `<li style="margin:0 0 8px"><b>${esc(t)}</b>${r.startsWith(":") ? "" : " "}${esc(r)}</li>`).join("")}</ol>`
    + `<p style="margin:20px 0"><a href="${esc(ENLACE)}" style="background:#0b5c7a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block;font-weight:bold">Entrar en Costaviva</a></p>`
    + despues.map(p).join("") + `</body></html>`;
  return { asunto, texto, html };
}

export async function enviarSuscriptorPersonal({ id, env = process.env, fetchImpl = fetchConTiempo, enviar = enviarEmail, ahora = new Date() }) {
  if (!UUID.test(String(id || ""))) throw new Error("id de usuario no válido");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const s = await fetchImpl(`${SUPABASE_URL}/rest/v1/suscripciones?user_id=eq.${id}&estado=in.(active,trialing)&select=estado`, { headers: cab });
  if (!s.ok) throw new Error(`Supabase HTTP ${s.status}`);
  if (!(await s.json())?.length) return { ok: false, motivo: "sin_suscripcion_activa" };
  const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, { headers: cab });
  if (!r.ok) throw new Error(`Supabase HTTP ${r.status}`);
  const u = await r.json();
  if (!u?.email) return { ok: false, motivo: "sin_email" };
  if (u.app_metadata?.email_suscriptor_personal) return { ok: false, motivo: "ya_enviado" };
  const { asunto, texto, html } = emailSuscriptorPersonal();
  const envio = await enviar(env, { from: REMITENTE_PERSONAL, to: u.email, subject: asunto, text: texto, html, replyTo: "datos@costaviva.org", campana: "suscriptor-gracias" });
  if (!envio.ok) return { ok: false, motivo: envio.error || "fallo_envio" };
  const m = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, {
    method: "PUT", headers: cab, body: JSON.stringify({ app_metadata: { ...(u.app_metadata || {}), email_suscriptor_personal: ahora.toISOString() } }),
  });
  return { ok: true, marcada: m.ok };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  enviarSuscriptorPersonal({ id: process.argv[2] })
    .then((res) => { console.log(JSON.stringify(res)); if (!res.ok) process.exit(1); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
