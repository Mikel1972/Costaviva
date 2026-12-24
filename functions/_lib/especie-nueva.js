// functions/_lib/especie-nueva.js — «¿Falta tu especie? Envíanosla y la
// añadimos» (2026-12-24, Mikel). Lo llama functions/especie-nueva.js.
//
// 1. Guarda la petición en el buzón de «💬 Ideas y mejoras»
//    (public.sugerencias, tipo 'otra' con el texto «🐟 Especie nueva: …») con
//    el TOKEN DEL USUARIO: la RLS y el trigger de la tabla ponen el mismo
//    límite que el buzón (10 mensajes en 24 h). Sin SQL nuevo.
// 2. Si entra, email a ADMIN_EMAIL (el mismo del buzón y los avisos) con el
//    nombre, el científico, la zona, el email de quien la pide (para avisarle
//    cuando esté) y la foto adjunta, que ya llega recodificada sin EXIF/GPS.
//    Si el email falla, la fila queda y sale en el informe diario.
// Sin IA.

import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../../assets/js/supabase-publica.js";
import { clasificarRespuesta, tipoDispositivo, navegadorCorto } from "../../assets/js/buzon.js";
import { normalizarEnvio, textoSugerencia } from "../../assets/js/especie-nueva-logica.js";
import { enviarEmail, esc } from "./email.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";

const ESTADO_HTTP = { ok: 200, limite: 429, no_disponible: 503, sin_sesion: 401, error: 502 };

export function emailEspecieNueva({ datos, email = null }) {
  const filas = [
    ["Nombre común", datos.nombre],
    ["Nombre científico", datos.cientifico || "—"],
    ["Zona", datos.zona || "—"],
    ["Idioma", datos.idioma ? datos.idioma.toUpperCase() : "—"],
    ["Pantalla", datos.pagina || "—"],
    ["Quién la pide", email || "—"],
    ["Foto", datos.foto ? "adjunta (sin ubicación)" : "—"],
  ];
  const asunto = `🐟 Especie para añadir: ${datos.nombre}`.slice(0, 150);
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#0F2A8F">
<h2 style="margin:0 0 8px">🐟 Especie para añadir: ${esc(datos.nombre)}</h2>
<p style="margin:0 0 12px">Un usuario la ha enviado desde «¿Falta tu especie?». Cuando esté en especies.json, avísale${email ? ` respondiendo a este email (${esc(email)})` : ""}.</p>
<table style="border-collapse:collapse">${filas.map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#33415c">${esc(k)}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`).join("")}</table>
<p style="margin:12px 0 0;color:#33415c;font-size:13px">También está en admin → «💬 Ideas y mejoras».</p></div>`;
  const texto = [`Especie para añadir: ${datos.nombre}`, ...filas.map(([k, v]) => `${k}: ${v}`), "", "También está en admin → «💬 Ideas y mejoras»."].join("\n");
  return { asunto, html, texto };
}

// sesion = { user, token } de requireSesion. Devuelve { status, body }.
export async function enviarEspecieNueva({ env, sesion, cuerpo, ua = "", fetchImpl = (u, o) => fetchConTiempo(u, o, TIEMPO.usuario), enviar = enviarEmail }) {
  const n = normalizarEnvio(cuerpo);
  if (!n.ok) return { status: 400, body: { error: n.error } };
  const { datos } = n;
  const fila = {
    user_id: sesion.user.id,
    tipo: "otra",
    texto: textoSugerencia(datos),
    responder: true,
    pagina: datos.pagina,
    idioma: datos.idioma,
    dispositivo: tipoDispositivo(ua),
    navegador: navegadorCorto(ua) || null,
  };
  let res;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/sugerencias`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${sesion.token}`,
        "content-type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(fila),
    });
    res = clasificarRespuesta(r.status, r.ok ? "" : await r.text().catch(() => ""));
  } catch (e) {
    console.error("especie-nueva: sugerencias:", String(e?.message || e));
    res = "error";
  }
  if (res !== "ok") return { status: ESTADO_HTTP[res] || 502, body: { error: res } };

  let emailOk = false;
  if (env.ADMIN_EMAIL) {
    const m = emailEspecieNueva({ datos, email: sesion.user.email || null });
    const r = await enviar(env, {
      to: env.ADMIN_EMAIL,
      subject: m.asunto,
      html: m.html,
      text: m.texto,
      replyTo: sesion.user.email || undefined,
      attachments: datos.foto ? [{ filename: "especie.jpg", content: datos.foto }] : undefined,
    });
    emailOk = !!r?.ok;
  } else console.error("especie-nueva: falta ADMIN_EMAIL; queda en el buzón");
  return { status: 200, body: { ok: true, email: emailOk } };
}
