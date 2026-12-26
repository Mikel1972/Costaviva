// functions/informe-diario-email.js
// Manda el informe diario también por EMAIL, no solo como comentario en el
// Issue de GitHub (ver .github/workflows/daily-report.yml).
//
// Motivo (2026-09-19, hallazgo real comparando con Pólizas.ai): el usuario
// esperaba recibir este informe sin tener que hacer nada, como le pasa en
// Pólizas.ai — pero ahí el informe se manda por email de verdad (vía
// avisar.js/Resend, ver la rutina en la nube "Pólizas.ai - Informe diario").
// Aquí en Costaviva solo se posteaba como comentario en un Issue de GitHub,
// que solo llega por email si el usuario está "Watching" ese repo/Issue —
// nada garantiza eso por defecto, así que el informe podía llevar días
// publicándose sin que nadie lo viera nunca. Esto no sustituye el Issue
// (se queda como histórico buscable), lo complementa con la vía que sí
// garantiza que llegue.
//
// Mismo patrón que notificar-altas.js: protegido con el secreto compartido
// (cabecera X-Cron-Secret, variable CRON_SECRET) y reutiliza
// RESEND_API_KEY/ADMIN_EMAIL, ya configurados en Cloudflare Pages — no
// hace falta ningún secreto nuevo.

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { informeAHtml } from "./_lib/informe-html.js";
import { resumenErrores, seccionInforme } from "./_lib/errores-navegador.js";
import { resumenEmbudo, seccionEmbudo, lineaFinPrueba } from "./_lib/embudo.js";
import { leerFinPrueba } from "./_lib/fin-prueba-resultado.js";
import { resumenSugerencias, seccionSugerencias } from "./_lib/sugerencias.js";

export async function onRequestPost(context) {
  const { env } = context;
  const secretoEsperado = env.CRON_SECRET;
  const secretoRecibido = context.request.headers.get("X-Cron-Secret");
  if (!secretoValido(secretoRecibido, secretoEsperado)) {
    return new Response(JSON.stringify({ error: "no autorizado" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  const resendKey = env.RESEND_API_KEY;
  const adminEmail = env.ADMIN_EMAIL;
  if (!resendKey || !adminEmail) {
    return new Response(JSON.stringify({ error: "email de informe diario no configurado todavía" }), {
      status: 501,
      headers: { "content-type": "application/json" },
    });
  }

  let cuerpo;
  try {
    const datos = await context.request.json();
    cuerpo = typeof datos.texto === "string" ? datos.texto : null;
  } catch {
    cuerpo = null;
  }
  if (!cuerpo) {
    return new Response(JSON.stringify({ error: "se esperaba { texto: string } en el cuerpo" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  // Errores en el navegador (24 h), 2026-12-02: solo en el email, nunca en
  // el Issue (el repo es público). Si la consulta falla, la sección lo dice.
  cuerpo = `${cuerpo.trimEnd()}\n${seccionInforme(await resumenErrores(env))}\n`;
  // Embudo de 7 días (2026-12-02): también solo en el email. Ver _lib/embudo.js.
  cuerpo = `${cuerpo.trimEnd()}\n${seccionEmbudo(await resumenEmbudo(env))}\n`;
  // «Fin de prueba: qué hacen» (2026-12-26): una línea, solo recuentos.
  cuerpo = `${cuerpo.trimEnd()}\n${lineaFinPrueba(await leerFinPrueba(env))}\n`;
  // «💬 Ideas y mejoras» (2026-12-06): solo en el email, nunca en el Issue
  // (los mensajes son de personas). Ver _lib/sugerencias.js.
  cuerpo = `${cuerpo.trimEnd()}\n${seccionSugerencias(await resumenSugerencias(env))}\n`;

  const hoy = new Date().toISOString().slice(0, 10);
  const envio = await enviarEmail(env, {
    to: adminEmail,
    subject: `Costaviva: informe diario — ${hoy}`,
    text: cuerpo,
    // Con tablas de verdad (2026-11-23, Mikel: «los temas en cuadros»).
    html: informeAHtml(cuerpo),
  });
  if (!envio.ok) {
    // Sin el detalle de Resend (queda en el log de Cloudflare).
    return new Response(JSON.stringify({ error: envio.error }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
}
