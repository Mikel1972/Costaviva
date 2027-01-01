// scripts/avisos/email-especie-validada.mjs — email PERSONAL a quien aportó
// una especie desde «¿Falta tu especie?» cuando Mikel la valida (2026-12-27,
// Mikel: «mándale un mensaje diciéndole gracias, que se ha validado y que sus
// escamas aparecen en breve»). Sale desde «Mikel — Costaviva
// <datos@costaviva.org>», respuesta a datos@. Lo lanza a mano
// email-especie-validada.yml con el id de la sugerencia y un párrafo con lo
// que se ve en su foto. Repo público: ni el log ni el código llevan el email.
// Solo si la sugerencia está «hecha» y una sola vez por sugerencia
// (app_metadata.email_especie_validada: [ids]).
import { pathToFileURL } from "node:url";
import { enviarEmail } from "../../functions/_lib/email.js";
import { SUPABASE_URL } from "../../functions/_lib/admin.js";
import { fetchConTiempo } from "../../functions/_lib/fetch-con-tiempo.js";
import { REMITENTE_PERSONAL } from "./email-alta-personal.mjs";

const ENLACE = "https://costaviva.org/comunidad";
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function emailEspecieValidada({ especie, detalle = "" }) {
  const asunto = `¡Gracias por tu ${especie.toLowerCase()}! Validado y con 20 escamas 🐟`;
  const parrafos = [
    "Hola:",
    "Soy Mikel, de Costaviva. Gracias por enviarnos tu especie desde «¿Falta tu especie?»: la hemos revisado y está validada.",
    ...(detalle ? [detalle] : []),
    "Por tu aportación te hemos sumado 20 escamas. Las verás en breve en tu contador y en el ranking de este mes de la Comunidad.",
    "¿Nos cuentas cómo lo pescaste? Respóndeme a este email: lo leo yo.",
    "Un saludo,\nMikel — Costaviva",
  ];
  const texto = [...parrafos.flatMap((p) => [p, ""]), `Ver la Comunidad: ${ENLACE}`].join("\n");
  const p = (s) => `<p style="margin:0 0 14px">${esc(s).replace(/\n/g, "<br>")}</p>`;
  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b2a33;max-width:520px;margin:0 auto;padding:16px">`
    + parrafos.map(p).join("")
    + `<p style="margin:20px 0"><a href="${esc(ENLACE)}" style="background:#0b5c7a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block;font-weight:bold">Ver la Comunidad</a></p></body></html>`;
  return { asunto, texto, html };
}

export async function enviarEspecieValidada({ id, detalle = "", env = process.env, fetchImpl = fetchConTiempo, enviar = enviarEmail, ahora = new Date() }) {
  if (!/^\d{1,9}$/.test(String(id || ""))) throw new Error("id de sugerencia no válido");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY");
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  const s = await fetchImpl(`${SUPABASE_URL}/rest/v1/sugerencias?id=eq.${id}&select=user_id,estado,texto`, { headers: cab });
  if (!s.ok) throw new Error(`Supabase HTTP ${s.status}`);
  const fila = (await s.json())?.[0];
  if (!fila) return { ok: false, motivo: "no_existe" };
  const m = /^🐟 Especie nueva: ([^\n]{1,80})/.exec(fila.texto || "");
  if (!m) return { ok: false, motivo: "no_es_especie" };
  if (fila.estado !== "hecha") return { ok: false, motivo: "sin_validar" };
  if (!fila.user_id) return { ok: false, motivo: "sin_usuario" };
  const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${fila.user_id}`, { headers: cab });
  if (!r.ok) throw new Error(`Supabase HTTP ${r.status}`);
  const u = await r.json();
  if (!u?.email) return { ok: false, motivo: "sin_email" };
  const hechos = Array.isArray(u.app_metadata?.email_especie_validada) ? u.app_metadata.email_especie_validada : [];
  if (hechos.includes(Number(id))) return { ok: false, motivo: "ya_enviado" };
  const especie = m[1].split("/")[0].trim();
  const { asunto, texto, html } = emailEspecieValidada({ especie, detalle: String(detalle).trim().slice(0, 600) });
  const envio = await enviar(env, { from: REMITENTE_PERSONAL, to: u.email, subject: asunto, text: texto, html, replyTo: "datos@costaviva.org", campana: "especie-validada" });
  if (!envio.ok) return { ok: false, motivo: envio.error || "fallo_envio" };
  const put = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users/${fila.user_id}`, {
    method: "PUT", headers: cab, body: JSON.stringify({ app_metadata: { ...(u.app_metadata || {}), email_especie_validada: [...hechos, Number(id)] } }),
  });
  return { ok: true, marcada: put.ok, enviado_en: ahora.toISOString() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  enviarEspecieValidada({ id: process.argv[2], detalle: process.env.DETALLE || "" })
    .then((res) => { console.log(JSON.stringify(res)); if (!res.ok) process.exit(1); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
