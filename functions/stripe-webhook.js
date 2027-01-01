// functions/stripe-webhook.js
// Recibe los eventos de Stripe (checkout completado, suscripción
// creada/actualizada/cancelada, cobro fallido) y actualiza
// public.suscripciones. Alcanzable en /stripe-webhook. Configurar en el
// Dashboard de Stripe (Developers → Webhooks) contra esta URL, eventos:
//   checkout.session.completed, customer.subscription.created,
//   customer.subscription.updated, customer.subscription.deleted,
//   invoice.payment_failed, invoice.upcoming (aviso de renovación anual,
//   2026-10-11: scripts/stripe/crear-precios.mjs --portal lo añade),
//   checkout.session.async_payment_succeeded y
//   checkout.session.async_payment_failed (Bizum, 2026-11-25) e
//   invoice.paid (país de la tarjeta en cada renovación, 2026-11-25)
//
// País de la tarjeta (2026-11-25, CLAUDE.md "Zona de precio por el país de
// la tarjeta"): en checkout.session.completed (suscripción) y en
// invoice.paid se lee card.country de la tarjeta por defecto (un GET de la
// suscripción) y, si su zona no es la cobrada, el mismo plan pasa al precio
// de esa zona desde la próxima factura, con un email antes
// (_lib/corregir-zona.js). Con otra moneda no se toca: queda para revisar.
//
// País de residencia (2026-11-25, CLAUDE.md "País de residencia obligatorio
// antes de pagar"): el checkout lo lleva en metadata.pais_residencia (con
// pais_ip y zona). En checkout.session.completed (tarjeta) y en el pago de
// Bizum se copia a suscripciones.pais_residencia. Sin la migración
// 20261126090000 aplicada no hace nada (y no rompe el evento).
//
// Bizum (2026-11-25, CLAUDE.md "Pagar 1 año con Bizum"): pago único con
// metadata.metodo = "bizum". Al cobrarse, la fila de suscripciones pasa a
// active/anual/bizum y periodo_actual_fin se alarga 12 meses desde hoy o
// desde el fin aún vigente (_lib/bizum.js). Idempotente por event.id y,
// además, por bizum_sesion_id (el mismo pago nunca suma dos años).
//
// Captación (2026-10-09): cuando una suscripción pasa a "active" (primer
// cobro real tras la prueba) se apunta suscripciones.primer_pago_en (métrica
// prueba -> pago) y, si esa persona vino con "Invita a un amigo", se da el
// mes gratis a quien la invitó (_lib/referidos.js). No hace falta ningún
// evento nuevo en Stripe.
//
// Idempotencia (comun, estandares/stripe.md S3, 2026-10-07): cada event.id
// se guarda en public.stripe_eventos antes de procesarlo; un evento repetido
// responde 200 sin hacer nada.
//
// *** SEGUNDA EXCEPCIÓN DEL REPO AL USO DE service_role (la primera es
// aviso-alta.js) ***: aquí no hay sesión de usuario ni secreto
// compartido tipo X-Cron-Secret — la prueba de autenticidad es la
// firma criptográfica que manda Stripe en la cabecera Stripe-Signature
// (HMAC-SHA256 verificado a mano más abajo, sin SDK). Solo una vez
// verificada esa firma se usa SUPABASE_SERVICE_ROLE_KEY para escribir
// en suscripciones, bypassando RLS a propósito — igual razonamiento
// que aviso-alta.js: sin sesión de usuario disponible, se necesita una
// identidad de servidor de confianza en su lugar.
//
// Variables de entorno necesarias en Cloudflare Pages (Settings >
// Environment variables, como "Secret", nunca en el repo):
// STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY (la misma que usa
// aviso-alta.js).

import { CODIGO_BF, MARCA_BF } from "./_lib/black-friday.js";
import { calcularFin, uuidValido } from "./_lib/invitaciones.js";
import { premiarReferido, abonarMesesPendientes } from "./_lib/referidos.js";
import { datosDePrecio, zonaDePais, zonaPorId, precioParaZona } from "./_lib/precios.js";
import { enviarEmail } from "./_lib/email.js";
import { textoAceptacion, textoSiCerramos, VERSION as VERSION_ACEPTACION } from "../assets/js/consentimiento.js";
import { esPagoBizum, filaPagoBizum } from "./_lib/bizum.js";
import { zonaTrasPagoConTarjeta } from "./_lib/corregir-zona.js";
import { paisResidenciaValido } from "./_lib/pais-residencia.js";
import CONFIG_PRECIOS from "./_lib/precios-zonas.json";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";

// Qué compró cada cliente (2026-10-11): periodo, ámbito y fundador salen de
// los metadatos del precio (los pone scripts/stripe/crear-precios.mjs; los
// dos precios antiguos de 2026-09-15 se reconocen por id, ver
// _lib/precios.js), y la zona y la región de contenido, de los metadatos de
// la suscripción (crear-checkout-stripe.js).

async function verificarFirmaStripe(rawBody, header, secret) {
  // La cabecera puede traer varias firmas v1 (rotación del secreto en
  // Stripe, comun stripe.md S1): vale si coincide cualquiera de ellas.
  let t = null;
  const firmasV1 = [];
  for (const parte of header.split(",")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    const clave = parte.slice(0, i).trim();
    const valor = parte.slice(i + 1).trim();
    if (clave === "t") t = valor;
    else if (clave === "v1" && valor) firmasV1.push(valor);
  }
  if (!t || !firmasV1.length) throw new Error("cabecera Stripe-Signature mal formada");

  const payloadFirmado = `${t}.${rawBody}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const firmaBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadFirmado));
  const firmaCalculadaHex = [...new Uint8Array(firmaBuffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const coincide = (v1) => {
    if (firmaCalculadaHex.length !== v1.length) return false;
    let diferencia = 0;
    for (let i = 0; i < firmaCalculadaHex.length; i++) {
      diferencia |= firmaCalculadaHex.charCodeAt(i) ^ v1.charCodeAt(i);
    }
    return diferencia === 0;
  };
  // Se comparan todas (sin cortar en la primera) para no filtrar por tiempo
  // cuál de ellas coincidió.
  let alguna = false;
  for (const v1 of firmasV1) alguna = coincide(v1) || alguna;
  if (!alguna) return false;

  // Protección anti-replay recomendada por Stripe: rechazar timestamps
  // de más de 5 minutos de antigüedad.
  const antiguedadSeg = Math.abs(Date.now() / 1000 - Number(t));
  if (antiguedadSeg > 300) throw new Error("timestamp de la firma demasiado antiguo");

  return true;
}

async function upsertSuscripcion(serviceRoleKey, fila) {
  if (!fila.user_id) {
    console.error("Evento de Stripe sin supabase_user_id, ignorado:", fila);
    return;
  }
  const resp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/suscripciones?on_conflict=user_id`, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "content-type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([fila]),
  });
  if (!resp.ok) {
    const detalle = await resp.text();
    // La cuenta ya no existe (2026-12-02, «Borrar mi cuenta» o cuentas
    // inactivas, _lib/borrar-cuenta.js): Stripe avisa de la cancelación
    // después del borrado y la FK a auth.users lo rechaza (23503). No hay
    // nada que guardar; sin esto Stripe reintentaría el evento días.
    if (/23503/.test(detalle) && /suscripciones_user_id_fkey|auth\.users|users/.test(detalle)) {
      console.log(`stripe-webhook: evento de una cuenta ya borrada (${fila.user_id}); ignorado`);
      return;
    }
    throw new Error(`Supabase respondió ${resp.status} al guardar la suscripción: ${detalle}`);
  }
}

// Fallback si el evento de suscripción no trae supabase_user_id en el
// metadata (no debería pasar si crear-checkout-stripe.js siempre lo
// manda, pero por si Stripe manda un evento de una suscripción creada
// de otra forma) — buscar la fila existente por stripe_customer_id.
async function userIdPorClienteStripe(serviceRoleKey, stripeCustomerId) {
  const resp = await fetchConTiempo(
    `${SUPABASE_URL}/rest/v1/suscripciones?select=user_id&stripe_customer_id=eq.${stripeCustomerId}`,
    { headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` } }
  , TIEMPO.proveedor);
  if (!resp.ok) return null;
  const filas = await resp.json();
  return filas[0]?.user_id || null;
}

// Fila actual de suscripciones (service_role). select=* para no depender de
// columnas que una migración aún sin aplicar no tenga.
async function filaSuscripcion(serviceRoleKey, userId) {
  if (!uuidValido(userId)) return null;
  const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/suscripciones?select=*&user_id=eq.${userId}`, {
    headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
  });
  if (!r.ok) throw new Error(`suscripciones HTTP ${r.status}: ${await r.text()}`);
  return (await r.json())[0] || null;
}

// País de residencia declarado (metadata.pais_residencia del checkout) ->
// suscripciones.pais_residencia. Va aparte del upsert y nunca lanza: sin la
// columna (migración 20261126090000 sin aplicar) PostgREST responde 400 y
// solo queda en el log, así que el evento se procesa igual.
export async function guardarPaisResidencia(serviceRoleKey, userId, metadata) {
  const pais = paisResidenciaValido(String(metadata?.pais_residencia || ""));
  if (!pais || !uuidValido(userId)) return false;
  try {
    const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/suscripciones?user_id=eq.${userId}`, {
      method: "PATCH",
      headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, "content-type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ pais_residencia: pais }),
    });
    if (!r.ok) {
      console.log(`stripe-webhook: pais_residencia sin guardar (HTTP ${r.status}; ¿migración 20261126090000 sin aplicar?)`);
      return false;
    }
    return true;
  } catch (e) {
    console.error("stripe-webhook: pais_residencia sin guardar:", e);
    return false;
  }
}

// Idempotencia por event.id (comun stripe.md S3). Devuelve:
//   "nuevo"       → se ha guardado ahora, hay que procesarlo;
//   "repetido"    → ya estaba, no se vuelve a procesar;
//   "sin_registro"→ no se pudo guardar (p.ej. tabla aún no creada): se
//                   procesa igual, los upserts por user_id son idempotentes.
async function registrarEvento(serviceRoleKey, evento) {
  try {
    const resp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/stripe_eventos?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "content-type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=representation",
      },
      body: JSON.stringify([{ id: evento.id, tipo: evento.type || "?" }]),
    }, TIEMPO.proveedor);
    if (!resp.ok) {
      console.error(`stripe_eventos: Supabase respondió ${resp.status}, se procesa sin idempotencia:`, await resp.text());
      return "sin_registro";
    }
    const filas = await resp.json();
    return Array.isArray(filas) && filas.length ? "nuevo" : "repetido";
  } catch (e) {
    console.error("stripe_eventos: fallo al registrar, se procesa sin idempotencia:", e);
    return "sin_registro";
  }
}

// Invitación con descuento usada en este pago (metadata invitacion_id que pone
// crear-checkout-stripe.js, 2026-10-08). Idempotente: solo marca si aún no
// estaba marcada. descuento_hasta es aproximado (Stripe cuenta los meses del
// cupón desde la creación de la suscripción) y solo sirve para el panel.
async function marcarInvitacionAplicada(serviceRoleKey, invitacionId) {
  if (!uuidValido(invitacionId)) return;
  const cab = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, "content-type": "application/json" };
  const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/invitaciones?id=eq.${invitacionId}&select=*`, { headers: cab });
  if (!r.ok) throw new Error(`invitaciones HTTP ${r.status}: ${await r.text()}`);
  const inv = (await r.json())[0];
  if (!inv || inv.descuento_aplicado_en) return;
  const ahora = new Date();
  const fin = calcularFin(inv, ahora);
  const u = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/invitaciones?id=eq.${invitacionId}&descuento_aplicado_en=is.null`, {
    method: "PATCH",
    headers: cab,
    body: JSON.stringify({ descuento_aplicado_en: ahora.toISOString(), descuento_hasta: fin ? fin.toISOString() : null }),
  });
  if (!u.ok) throw new Error(`marcar invitación HTTP ${u.status}: ${await u.text()}`);
}

// Primer cobro real (2026-10-09, métricas de captación): la primera vez que
// la suscripción está "active" se apunta primer_pago_en. El filtro
// primer_pago_en=is.null hace que solo cuente la primera vez.
async function apuntarPrimerPago(serviceRoleKey, userId) {
  if (!uuidValido(userId)) return;
  const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/suscripciones?user_id=eq.${userId}&primer_pago_en=is.null`, {
    method: "PATCH",
    headers: {
      apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`,
      "content-type": "application/json", Prefer: "return=minimal",
    },
    body: JSON.stringify({ primer_pago_en: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`primer_pago_en HTTP ${r.status}: ${await r.text()}`);
}

// Código promocional usado en el checkout (2026-10-11): el id viene en
// session.discounts[].promotion_code; el texto se pide a Stripe.
async function codigoPromocional(stripeKey, sesion) {
  const id = (sesion.discounts || []).map((d) => (typeof d.promotion_code === "string" ? d.promotion_code : d.promotion_code?.id)).find(Boolean);
  if (!id) return null;
  let codigo = null;
  if (stripeKey) {
    try {
      const r = await fetchConTiempo(`https://api.stripe.com/v1/promotion_codes/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${stripeKey}` } }, TIEMPO.proveedor);
      if (r.ok) codigo = (await r.json()).code || null;
      else console.error(`stripe-webhook: promotion_code ${id} HTTP ${r.status}`);
    } catch (e) {
      console.error("stripe-webhook: no se pudo leer el código promocional", e);
    }
  }
  return { stripe_promotion_code_id: id, codigo_promocional: codigo };
}

// Fundador: la primera vez que tiene ese precio (cuenta para las 500 plazas).
async function marcarFundadorDesde(serviceRoleKey, userId) {
  if (!uuidValido(userId)) return;
  const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/suscripciones?user_id=eq.${userId}&fundador_desde=is.null`, {
    method: "PATCH",
    headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ fundador_desde: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`fundador_desde HTTP ${r.status}: ${await r.text()}`);
}

// Aviso de renovación del plan ANUAL (2026-10-11, confirmación de la
// renovación): Stripe manda invoice.upcoming unos días antes (Dashboard →
// Billing → Subscriptions → "Upcoming renewal events"). Solo anual.
function metadatosSuscripcionDeFactura(inv) {
  return inv.parent?.subscription_details?.metadata || inv.subscription_details?.metadata || {};
}
export function esRenovacionAnual(inv) {
  const linea = inv.lines?.data?.[0];
  const intervalo = linea?.price?.recurring?.interval || linea?.pricing?.price_details?.price?.recurring?.interval;
  if (intervalo) return intervalo === "year";
  const p = linea?.period;
  return !!(p?.start && p?.end && p.end - p.start > 300 * 86400);
}
function textoRenovacion(inv, idioma) {
  const importe = new Intl.NumberFormat(idioma === "en" ? "en-NZ" : "es-ES", { style: "currency", currency: String(inv.currency || "eur").toUpperCase() }).format((inv.amount_due ?? inv.total ?? 0) / 100);
  const cuando = new Date(((inv.next_payment_attempt || inv.period_end || inv.lines?.data?.[0]?.period?.start) ?? 0) * 1000);
  const fecha = cuando.toLocaleDateString(idioma === "en" ? "en-NZ" : "es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }); // a propósito (ZONA_NEGOCIO)
  if (idioma === "en") {
    return {
      subject: `Your Costaviva Premium annual plan renews on ${fecha}`,
      text: [`Hi,`, ``, `This is a reminder that your Costaviva Premium annual subscription renews automatically on ${fecha} for ${importe} (tax included).`, ``, `If you don't want it to renew, cancel before that date from My subscription: https://costaviva.org/suscripcion (Premium stays active until the end of the year you've paid for).`, ``, `— Costaviva`].join("\n"),
    };
  }
  return {
    subject: `Tu plan anual de Costaviva Premium se renueva el ${fecha}`,
    text: [`Hola,`, ``, `Te recordamos que tu suscripción anual a Costaviva Premium se renueva automáticamente el ${fecha} por ${importe} (IVA incluido).`, ``, `Si no quieres que se renueve, cancélala antes de esa fecha desde Mi suscripción: https://costaviva.org/suscripcion (Premium sigue activo hasta el final del año ya pagado).`, ``, `— Costaviva`].join("\n"),
  };
}

// Confirmación en soporte duradero (2026-10-11, decisión de Mikel): tras el
// pago, un email con el plan, el texto de la renuncia que se aceptó y el
// enlace a los términos. Idempotente por el registro de eventos.
const TXT_CONFIRMACION = {
  es: { renovacion_bizum: "Pago único con Bizum: Premium activo hasta el {fin}. No se renueva solo; te avisaremos por email 7 días antes y el último día para que puedas renovarlo.", asunto: "Confirmación de tu suscripción a Costaviva Premium", hola: "Hola,", gracias: "Gracias por suscribirte a Costaviva Premium. Este email es la confirmación de tu contrato.", plan: "Plan", importe: "Importe (IVA incluido)", fecha: "Fecha", aceptaste: "Antes de pagar aceptaste expresamente lo siguiente", version: "versión", renovacion: "La suscripción se renueva automáticamente al final de cada periodo hasta que la canceles desde Mi suscripción (https://costaviva.org/suscripcion). Si cancelas, sigue activa hasta el final del periodo pagado y no se renueva.", terminos: "Términos y condiciones" },
  en: { renovacion_bizum: "One-off payment with Bizum: Premium active until {fin}. It does not renew automatically; we'll email you 7 days before and on the last day so you can renew it.", asunto: "Your Costaviva Premium subscription confirmation", hola: "Hi,", gracias: "Thanks for subscribing to Costaviva Premium. This email confirms your contract.", plan: "Plan", importe: "Amount (tax included)", fecha: "Date", aceptaste: "Before paying you expressly accepted the following", version: "version", renovacion: "The subscription renews automatically at the end of each period until you cancel it from My subscription (https://costaviva.org/suscripcion). If you cancel, it stays active until the end of the paid period and does not renew.", terminos: "Terms and conditions" },
  pt: { renovacion_bizum: "Pagamento único com Bizum: Premium ativo até {fin}. Não se renova sozinho; avisamos-te por email 7 dias antes e no último dia para o poderes renovar.", asunto: "Confirmação da tua subscrição Costaviva Premium", hola: "Olá,", gracias: "Obrigado por subscreveres o Costaviva Premium. Este email confirma o teu contrato.", plan: "Plano", importe: "Montante (IVA incluído)", fecha: "Data", aceptaste: "Antes de pagar aceitaste expressamente o seguinte", version: "versão", renovacion: "A subscrição renova-se automaticamente no fim de cada período até a cancelares em A minha subscrição (https://costaviva.org/suscripcion). Se cancelares, continua ativa até ao fim do período pago e não se renova.", terminos: "Termos e condições" },
};
// finBizum (ISO): con Bizum, la fecha hasta la que queda pagado.
export function emailConfirmacionPago(sesion, finBizum = null) {
  const md = sesion.metadata || {};
  const idioma = TXT_CONFIRMACION[md.aceptacion_idioma] ? md.aceptacion_idioma : (md.idioma === "en" ? "en" : "es");
  const T = TXT_CONFIRMACION[idioma];
  const locale = idioma === "en" ? "en-NZ" : idioma === "pt" ? "pt-PT" : "es-ES";
  const importe = typeof sesion.amount_total === "number"
    ? new Intl.NumberFormat(locale, { style: "currency", currency: String(sesion.currency || "eur").toUpperCase() }).format(sesion.amount_total / 100)
    : "—";
  const fecha = new Date((sesion.created || Date.now() / 1000) * 1000).toLocaleString(locale, { timeZone: "Europe/Madrid" }); // a propósito (ZONA_NEGOCIO)
  const plan = [md.ambito === "mundial" ? "Premium Mundial" : "Premium", md.plan || ""].join(" · ");
  const version = md.aceptacion_version || VERSION_ACEPTACION;
  const conBizum = md.metodo === "bizum";
  const renovacion = conBizum
    ? T.renovacion_bizum.replace("{fin}", finBizum ? new Date(finBizum).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" }) : "—") // a propósito (ZONA_NEGOCIO)
    : T.renovacion;
  return {
    subject: T.asunto,
    text: [
      T.hola, "", T.gracias, "",
      `${T.plan}: ${plan}`, `${T.importe}: ${importe}`, `${T.fecha}: ${fecha}`, "",
      `${T.aceptaste} (${T.version} ${version}, ${md.aceptacion_fecha || fecha}):`,
      `«${textoAceptacion(md.plan, idioma, conBizum ? "bizum" : "tarjeta")}»`, "",
      textoSiCerramos(idioma), "",
      renovacion, "",
      `${T.terminos}: https://costaviva.org/terminos`, "",
      "— Costaviva",
    ].join("\n"),
  };
}

// Si el procesado falla, se borra el registro para que el reintento de
// Stripe no se tome por repetido.
async function olvidarEvento(serviceRoleKey, eventoId) {
  try {
    await fetchConTiempo(`${SUPABASE_URL}/rest/v1/stripe_eventos?id=eq.${encodeURIComponent(eventoId)}`, {
      method: "DELETE",
      headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
    }, TIEMPO.proveedor);
  } catch (e) {
    console.error("stripe_eventos: no se pudo borrar el evento fallido", eventoId, e);
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!webhookSecret || !serviceRoleKey) {
    return new Response("no configurado todavía", { status: 501 });
  }

  const rawBody = await request.text();
  const firmaHeader = request.headers.get("Stripe-Signature") || "";

  let valido;
  try {
    valido = await verificarFirmaStripe(rawBody, firmaHeader, webhookSecret);
  } catch (e) {
    return new Response(`firma inválida: ${e}`, { status: 400 });
  }
  if (!valido) return new Response("firma inválida", { status: 400 });

  let evento;
  try {
    evento = JSON.parse(rawBody);
  } catch {
    return new Response("cuerpo inválido", { status: 400 });
  }

  if (!evento?.id) return new Response("evento sin id", { status: 400 });

  const registro = await registrarEvento(serviceRoleKey, evento);
  if (registro === "repetido") {
    return new Response(JSON.stringify({ received: true, repetido: true }), {
      headers: { "content-type": "application/json" },
    });
  }

  try {
    const obj = evento.data?.object || {};

    if (String(evento.type || "").startsWith("checkout.session.") && obj.mode === "payment" && obj.metadata?.metodo === "bizum") {
      // Pagar 1 año con Bizum. completed con payment_status "unpaid" = pago
      // aún en curso: se espera a async_payment_succeeded.
      if (esPagoBizum(evento)) {
        const userId = obj.client_reference_id || obj.metadata?.supabase_user_id;
        if (!uuidValido(userId)) {
          console.error(`stripe-webhook: pago Bizum ${obj.id} sin supabase_user_id válido`);
        } else {
          const fila = filaPagoBizum(obj, await filaSuscripcion(serviceRoleKey, userId));
          if (!fila) {
            console.log(`stripe-webhook: pago Bizum ${obj.id} ya aplicado`);
          } else {
            await upsertSuscripcion(serviceRoleKey, fila);
            await guardarPaisResidencia(serviceRoleKey, userId, obj.metadata);
            await apuntarPrimerPago(serviceRoleKey, userId);
            const para = obj.customer_details?.email || obj.customer_email;
            if (para) {
              const envio = await enviarEmail(env, { to: para, ...emailConfirmacionPago(obj, fila.periodo_actual_fin), campana: "pago" });
              if (!envio.ok) console.error(`stripe-webhook: confirmación Bizum ${obj.id}: ${envio.error}`);
            }
          }
        }
      } else if (evento.type === "checkout.session.async_payment_failed") {
        console.warn(`stripe-webhook: pago Bizum ${obj.id} fallido`);
      }
    } else if (evento.type === "checkout.session.completed") {
      // Solo vincula cliente/suscripción al user_id — el objeto Session
      // no trae de forma fiable el periodo/estado real de la
      // suscripción, eso llega en customer.subscription.created justo
      // después.
      const userId = obj.client_reference_id || obj.metadata?.supabase_user_id;
      // País de facturación. Si su zona no es la que se cobró (la del país de
      // residencia declarado; antes del 2026-11-25, la de la conexión),
      // queda en el log para revisarlo.
      const paisFact = obj.customer_details?.address?.country || null;
      if (paisFact && obj.metadata?.zona && zonaDePais(CONFIG_PRECIOS, paisFact)?.id !== obj.metadata.zona) {
        console.warn(`stripe-webhook: zona distinta en ${obj.id}: cobrada ${obj.metadata.zona}, facturación ${paisFact}`);
      }
      const promo = await codigoPromocional(env.STRIPE_SECRET_KEY, obj);
      await upsertSuscripcion(serviceRoleKey, {
        user_id: userId,
        stripe_customer_id: obj.customer,
        stripe_subscription_id: obj.subscription,
        ...(paisFact ? { pais_facturacion: paisFact } : {}),
        ...(promo || {}),
        // Black Friday 2x1: lo marca crear-checkout-stripe.js solo si el
        // código era válido en ese momento; da derecho a regalar un año.
        ...(!promo && obj.metadata?.black_friday === MARCA_BF ? { codigo_promocional: CODIGO_BF } : {}),
        actualizado_en: new Date().toISOString(),
      });
      await guardarPaisResidencia(serviceRoleKey, userId, obj.metadata);
      if (obj.metadata?.invitacion_id) {
        await marcarInvitacionAplicada(serviceRoleKey, obj.metadata.invitacion_id);
      }
      // Confirmación del contrato con la renuncia aceptada (soporte duradero).
      const para = obj.customer_details?.email || obj.customer_email;
      if (obj.mode === "subscription" && para) {
        const envio = await enviarEmail(env, { to: para, ...emailConfirmacionPago(obj), campana: "pago" });
        if (!envio.ok && envio.error !== "sin_configurar") throw new Error(`confirmación de pago: ${envio.error}`);
      }
      // Meses de "Invita a un amigo" pendientes (metadata.referidos_dias):
      // sin trial desde el 2026-10-11, se abonan como saldo a favor.
      if (obj.metadata?.referidos_dias && uuidValido(userId)) {
        const zonaId = zonaPorId(CONFIG_PRECIOS, obj.metadata.zona) ? obj.metadata.zona : CONFIG_PRECIOS.zona_por_defecto;
        const ambito = obj.metadata.ambito === "mundial" ? "mundial" : "regional";
        const mes = precioParaZona(CONFIG_PRECIOS, zonaId, ambito, "mensual");
        await abonarMesesPendientes({
          serviceRoleKey, stripeKey: env.STRIPE_SECRET_KEY, userId, customer: obj.customer,
          ids: obj.metadata.referidos_dias, importeMes: mes.importe, moneda: obj.currency || mes.moneda, sesionId: obj.id,
        });
      }
      // País de la tarjeta del primer pago. Si falla no se lanza: el
      // reintento repetiría la confirmación; invoice.paid lo vuelve a mirar.
      if (obj.mode === "subscription" && obj.subscription) {
        try {
          const r = await zonaTrasPagoConTarjeta({
            env, serviceRoleKey, userId, subId: obj.subscription, para: obj.customer_details?.email || obj.customer_email,
            idioma: obj.metadata?.aceptacion_idioma || obj.metadata?.idioma,
          });
          if (r.accion !== "nada") console.log(`stripe-webhook: zona de la tarjeta en ${obj.id}: ${r.accion}${r.motivo ? ` (${r.motivo})` : ""}`);
        } catch (e) {
          console.error(`stripe-webhook: país de la tarjeta en ${obj.id}:`, e);
        }
      }
    } else if (
      evento.type === "customer.subscription.created" ||
      evento.type === "customer.subscription.updated" ||
      evento.type === "customer.subscription.deleted"
    ) {
      let userId = obj.metadata?.supabase_user_id;
      if (!userId) {
        userId = await userIdPorClienteStripe(serviceRoleKey, obj.customer);
      }
      const item = obj.items?.data?.[0];
      const estado = evento.type === "customer.subscription.deleted" ? "canceled" : obj.status;
      // Con un año de Bizum vigente, un evento de una suscripción de tarjeta
      // que no está activa (p. ej. la antigua, ya cancelada) no lo pisa. Si
      // la de tarjeta está activa, manda ella y la fila vuelve a "tarjeta".
      let actual = null;
      try { actual = await filaSuscripcion(serviceRoleKey, userId); } catch (e) { console.error("stripe-webhook: no se pudo leer la fila actual:", e); }
      const bizumVigente = actual?.metodo_pago === "bizum" && Date.parse(actual.periodo_actual_fin) > Date.now();
      if (bizumVigente && !["active", "trialing"].includes(estado)) {
        console.log(`stripe-webhook: ${evento.type} ${obj.id} (${estado}) ignorado: año de Bizum vigente`);
        return new Response(JSON.stringify({ received: true }), { headers: { "content-type": "application/json" } });
      }
      // Verificado en real contra un evento de prueba (2026-09-15): en
      // esta versión de la API de Stripe, current_period_end YA NO vive
      // en el objeto Subscription de nivel superior (venía null) — se
      // movió al subscription_item. trial_end sí sigue en el nivel
      // superior y coincide con el fin del periodo durante el trial.
      const finPeriodoUnix = item?.current_period_end || obj.trial_end || null;
      const precio = datosDePrecio(item?.price);
      const md = obj.metadata || {};
      await upsertSuscripcion(serviceRoleKey, {
        user_id: userId,
        stripe_customer_id: obj.customer,
        stripe_subscription_id: obj.id,
        estado,
        periodo: precio.periodo,
        ambito: precio.ambito,
        region_contenido: precio.ambito === "mundial" ? null : (/^[a-z]{2,12}$/.test(md.region_contenido || "") && md.region_contenido !== "todas" ? md.region_contenido : "es"),
        zona_precio: md.zona || null,
        moneda: obj.currency ? String(obj.currency).toUpperCase() : null,
        fundador: precio.fundador,
        precio_lookup_key: precio.lookup_key,
        periodo_actual_fin: finPeriodoUnix
          ? new Date(finPeriodoUnix * 1000).toISOString()
          : null,
        // Solo si la fila venía de Bizum (así no depende de la columna
        // mientras la migración 20261125200000 no esté aplicada).
        ...(actual?.metodo_pago === "bizum" ? { metodo_pago: "tarjeta" } : {}),
        actualizado_en: new Date().toISOString(),
      });
      if (precio.fundador && estado !== "incomplete" && estado !== "incomplete_expired") {
        await marcarFundadorDesde(serviceRoleKey, userId);
      }
      // Primer cobro real y premio de "Invita a un amigo" (2026-10-09).
      // "active" = la prueba terminó y Stripe cobró. Si el premio falla en
      // Stripe se lanza: 500, Stripe reintenta y el amigo sigue "pendiente"
      // (la clave de idempotencia evita dar dos meses).
      if (estado === "active" && uuidValido(userId)) {
        await apuntarPrimerPago(serviceRoleKey, userId);
        await premiarReferido({ serviceRoleKey, stripeKey: env.STRIPE_SECRET_KEY, userId, customerAmigo: obj.customer });
      }
    } else if (evento.type === "invoice.upcoming") {
      if (esRenovacionAnual(obj) && obj.customer_email) {
        const md = metadatosSuscripcionDeFactura(obj);
        const idioma = md.idioma === "en" ? "en" : "es";
        const envio = await enviarEmail(env, { to: obj.customer_email, ...textoRenovacion(obj, idioma), campana: "renovacion" });
        if (!envio.ok) throw new Error(`aviso de renovación: ${envio.error}`);
      }
    } else if (evento.type === "invoice.paid") {
      // Factura de suscripción cobrada (alta o renovación): país de la
      // tarjeta y, si toca, precio de su zona desde la próxima factura. Si
      // algo falla se lanza (500) y Stripe reintenta solo esto.
      const subId = obj.parent?.subscription_details?.subscription || obj.subscription || null;
      if (subId) {
        const md = metadatosSuscripcionDeFactura(obj);
        const userId = md.supabase_user_id || await userIdPorClienteStripe(serviceRoleKey, obj.customer);
        const r = await zonaTrasPagoConTarjeta({
          env, serviceRoleKey, userId, subId: typeof subId === "string" ? subId : subId.id,
          para: obj.customer_email, idioma: md.aceptacion_idioma || md.idioma,
        });
        if (r.accion !== "nada") console.log(`stripe-webhook: zona de la tarjeta en ${obj.id}: ${r.accion}${r.motivo ? ` (${r.motivo})` : ""}`);
      }
    } else if (evento.type === "invoice.payment_failed") {
      // Cobro fallido (comun stripe.md S4). No se toca el estado aquí: Stripe
      // pasa la suscripción a past_due/unpaid y lo comunica con
      // customer.subscription.updated, que es la fuente de verdad (y el
      // acceso solo se da con trialing/active). Aquí se deja rastro en el
      // log para poder ver en Cloudflare quién falló y cuántas veces.
      console.warn(
        "Stripe invoice.payment_failed:",
        JSON.stringify({
          evento: evento.id,
          customer: obj.customer,
          subscription: obj.subscription || obj.parent?.subscription_details?.subscription || null,
          intento: obj.attempt_count,
          proximo_intento: obj.next_payment_attempt,
        })
      );
    }
    // Cualquier otro tipo de evento: 200 sin acción — Stripe exige
    // confirmación 200 para todo evento entregado, no solo los que nos
    // interesan.

    return new Response(JSON.stringify({ received: true }), {
      headers: { "content-type": "application/json" },
    });
  } catch (e) {
    console.error("Error procesando webhook de Stripe:", e);
    // 500 a propósito: Stripe reintenta los eventos fallidos con
    // backoff, así que un fallo real (p.ej. Supabase caído un momento)
    // se recupera solo en el siguiente reintento.
    if (registro === "nuevo") await olvidarEvento(serviceRoleKey, evento.id);
    // Sin el detalle del error en la respuesta: ya está en el log.
    return new Response("error interno", { status: 500 });
  }
}
