// functions/sos-alerta.js
// Recibe el aviso SOS del cliente (alarma.html), busca los contactos de
// emergencia del usuario que llama (respetando RLS, con su propio token —
// nunca con la service_role key) y les manda un email vía Resend.
// Alcanzable en /sos-alerta.
//
// Variable de entorno necesaria en Cloudflare Pages (Settings > Environment
// variables, como "Secret", nunca en el repo): RESEND_API_KEY.
//
// *** LIMITACIÓN CRÍTICA, RESUELTA 2026-09-13 ***
// El dominio "costaviva.app" (que ni siquiera es nuestro — es un
// despliegue de Vercel de otra persona) nunca estuvo verificado en
// Resend, así que este endpoint probablemente no entregó ningún email
// de socorro real en producción durante un tiempo. Se compró un
// dominio propio (costaviva.org, vía Cloudflare Registrar) y se
// verificó en Resend (DKIM/SPF/DMARC, ver CLAUDE.md) — el remitente
// pasa a ser de ese dominio real.

import { enviarEmail as enviarConResend, esc } from "./_lib/email.js";
import { regionPorCoordenadas, zonaPorCoordenadas } from "../assets/js/regiones.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImltbmNibWl6eGtvcm90cGVpc2ljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5MzczMTQsImV4cCI6MjEwNDUxMzMxNH0.QYvtoHQyFRo1SploGPCUyWZqeHNwy6Qdd6IsAbmvHnc";

async function usuarioDesdeToken(token) {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error("token de sesión inválido o caducado");
  return resp.json();
}

// Límites contra el abuso (auditoría 2026-11-30): sin ellos cualquiera con
// cuenta podía mandar emails sin fin desde sos@costaviva.org. Conservadores
// para no frenar una emergencia de verdad: 3 avisos por hora y como mucho 5
// destinatarios (los 5 primeros contactos con email). Los botones de WhatsApp
// de alarma.html no dependen de esto.
export const MAX_AVISOS_HORA = 3;
export const MAX_DESTINATARIOS = 5;

// n: avisos de este usuario en la última hora, sin contar el de ahora.
// null (no se pudo contar) no bloquea: en una emergencia gana enviar.
export function superaLimiteSos(n, max = MAX_AVISOS_HORA) {
  return Number.isFinite(n) && n >= max;
}

const cabeceras = (token, extra = {}) => ({ apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, ...extra });

// Avisos de la última hora (RLS: solo los suyos, con su propio token).
async function avisosUltimaHora(token, userId) {
  try {
    const desde = new Date(Date.now() - 3600 * 1000).toISOString();
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/alertas_sos?select=id&user_id=eq.${encodeURIComponent(userId)}&creado_en=gte.${encodeURIComponent(desde)}`,
      { headers: cabeceras(token) }
    );
    if (!resp.ok) { console.error("SOS: no se pudieron contar los avisos:", resp.status); return null; }
    const filas = await resp.json();
    return Array.isArray(filas) ? filas.length : null;
  } catch (e) {
    console.error("SOS: error contando los avisos:", e);
    return null;
  }
}

// El aviso queda registrado aquí (antes lo insertaba alarma.html, y quien
// llamaba a /sos-alerta sin insertar se saltaba cualquier límite).
async function registrarAviso(token, userId, lat, lon, tipo) {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/alertas_sos`, {
      method: "POST",
      headers: cabeceras(token, { "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify({ user_id: userId, lat, lon, tipo: tipo === "caida_detectada" ? "caida_detectada" : "manual" }),
    });
    if (!resp.ok) console.error("SOS: no se pudo registrar el aviso:", resp.status);
  } catch (e) {
    console.error("SOS: error registrando el aviso:", e);
  }
}

async function contactosDelUsuario(token) {
  const resp = await fetch(
    `${SUPABASE_URL}/rest/v1/contactos_emergencia?select=nombre,email&email=not.is.null&order=creado_en.asc&limit=${MAX_DESTINATARIOS}`,
    { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } }
  );
  if (!resp.ok) throw new Error("no se pudieron leer los contactos de emergencia");
  return resp.json();
}

// 111 en Nueva Zelanda, 112 en el resto (fase 2 de NZ, 2026-10-09). Por la
// posición del SOS, no por el idioma: es donde está la persona.
export function numeroEmergencias(lat, lon) {
  return regionPorCoordenadas(lat, lon) === "nueva_zelanda" ? "111" : "112";
}

async function enviarEmail(env, destinatario, nombreUsuario, lat, lon, tipo, horaLocal) {
  const enlaceMapa = `https://maps.google.com/?q=${lat},${lon}`;
  const motivo = tipo === "caida_detectada" ? "una posible caída detectada por su teléfono" : "un aviso manual";
  const asunto = `🆘 Aviso SOS de ${nombreUsuario} — Costaviva`;
  const cuerpo = `
    <p><b>${esc(nombreUsuario)}</b> ha activado una alarma en Costaviva (${motivo}) a las ${horaLocal}.</p>
    <p>Última ubicación conocida:</p>
    <p><a href="${esc(enlaceMapa)}">${esc(enlaceMapa)}</a></p>
    <p style="color:#888; font-size:12px;">Este es un aviso automático. Si no puedes contactar con ${esc(nombreUsuario)}, considera llamar al ${numeroEmergencias(lat, lon)}.</p>
  `;
  const envio = await enviarConResend(env, {
    from: "Costaviva SOS <sos@costaviva.org>",
    to: destinatario,
    subject: asunto,
    html: cuerpo,
  });
  if (!envio.ok) throw new Error(envio.error);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const resendKey = env.RESEND_API_KEY;
  if (!resendKey) {
    return new Response(JSON.stringify({ error: "SOS por email no configurado todavía (falta RESEND_API_KEY)" }), {
      status: 501,
      headers: { "content-type": "application/json" },
    });
  }

  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) {
    return new Response(JSON.stringify({ error: "falta el token de sesión" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "cuerpo inválido" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }
  const { lat, lon, tipo } = body;
  if (typeof lat !== "number" || typeof lon !== "number") {
    return new Response(JSON.stringify({ error: "faltan coordenadas" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  try {
    const usuario = await usuarioDesdeToken(token);
    const previos = await avisosUltimaHora(token, usuario.id);
    if (superaLimiteSos(previos)) {
      return new Response(JSON.stringify({
        error: `ya se han enviado ${MAX_AVISOS_HORA} avisos por email en la última hora; usa los botones de WhatsApp o llama al ${numeroEmergencias(lat, lon)}`,
        enviados: 0,
      }), { status: 429, headers: { "content-type": "application/json" } });
    }
    await registrarAviso(token, usuario.id, lat, lon, tipo);
    const contactos = (await contactosDelUsuario(token)).slice(0, MAX_DESTINATARIOS);
    if (!contactos.length) {
      return new Response(JSON.stringify({ error: "no tienes ningún contacto de emergencia con email", enviados: 0 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    // Hora local del sitio donde salta la alarma (Madrid en la Península y
    // Portugal, Canarias en Canarias, ver assets/js/regiones.js).
    const horaLocal = new Date().toLocaleString("es-ES", { timeZone: zonaPorCoordenadas(lat, lon) });
    const nombreUsuario = usuario.email || "un usuario de Costaviva";

    const resultados = await Promise.allSettled(
      contactos.map((c) => enviarEmail(env, c.email, nombreUsuario, lat, lon, tipo, horaLocal))
    );
    const enviados = resultados.filter((r) => r.status === "fulfilled").length;
    const fallidos = resultados.filter((r) => r.status === "rejected");
    if (fallidos.length) fallidos.forEach((f) => console.error("Fallo enviando SOS:", f.reason));

    return new Response(JSON.stringify({ enviados, total: contactos.length }), {
      headers: { "content-type": "application/json" },
    });
  } catch (e) {
    console.error("Fallo en /sos-alerta:", e);
    return new Response(JSON.stringify({ error: "no se pudo enviar el aviso por email" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
}
