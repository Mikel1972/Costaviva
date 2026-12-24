// functions/_lib/borrar-cuenta.js
// Borrado definitivo de una cuenta y todos sus datos (RGPD, derecho de
// supresión; comun estandares/datos-personales.md R5/R6, 2026-12-02).
// Un solo camino para los dos casos:
//   - el propio usuario desde «Tu cuenta» (functions/borrar-cuenta.js);
//   - las cuentas inactivas tras los dos avisos (functions/cuentas-inactivas.js).
//
// Orden (cada paso puede repetirse sin daño si el siguiente falla):
//   1. Stripe: se cancela YA toda suscripción viva del cliente (también la
//      que lleva un cambio de plan programado: se cancela su schedule). Si
//      Stripe no responde o no hay clave, NO se borra nada: nunca queda una
//      suscripción cobrando a una cuenta que ya no existe. El cliente de
//      Stripe y sus facturas se quedan (la ley fiscal obliga a guardarlas).
//   2. Grupos: el grupo es de sus miembros, no de quien lo creó
//      (grupos.html: se borra cuando sale el último). grupos.creado_por
//      tiene ON DELETE CASCADE, así que antes de borrar la cuenta se pasa la
//      autoría al miembro más antiguo que queda; si no queda nadie, se borra
//      el grupo dejando su fila anónima en grupos_historico, como
//      eliminar_grupo().
//   3. Storage: las fotos del diario (bucket privado capturas-fotos,
//      `<user_id>/<uuid>.jpg`). Antes que las filas, porque las rutas se
//      pierden con captura_fotos. Es el único bucket con ficheros de
//      usuarios (oleaje-camaras y fuentes-gratuitas son datos públicos).
//   4. auth.users con la API admin: el ON DELETE CASCADE se lleva perfiles,
//      diario, spots, grupos propios ya vacíos, contactos, alertas SOS,
//      suscripción, eventos de uso... y el SET NULL deja sin dueño
//      invitaciones y referidos (comprobado en producción el 2026-12-02:
//      no hay FK a auth.users sin cascade ni set null). uso_claude no tiene
//      FK: la retención le pone user_id a NULL en su pasada semanal.
//   5. Email de confirmación (si falla, la cuenta ya está borrada: solo se
//      registra).
// Las cuentas de administrador no se borran por aquí (se perdería el
// acceso a admin.html): se piden por email.
import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";
import { enviarEmail } from "./email.js";

export const BUCKET_FOTOS = "capturas-fotos";
// Fotos publicadas en la Comunidad (2026-12-23, copia sin EXIF de la del
// diario): se van también con la cuenta.
export const BUCKET_COMUNIDAD = "comunidad-fotos";
// Estados de Stripe en los que una suscripción todavía puede cobrar.
export const ESTADOS_VIVOS = new Set(["active", "trialing", "past_due", "unpaid", "incomplete", "paused"]);
// La palabra que se teclea para confirmar, por idioma (suscripcion.html).
export const PALABRA_CONFIRMAR = { es: "BORRAR", en: "DELETE", pt: "APAGAR" };

export class ErrorBorrado extends Error {
  constructor(codigo, detalle) {
    super(`${codigo}: ${detalle || ""}`);
    this.codigo = codigo;
  }
}

export function idiomaDe(x) {
  return x === "en" || x === "pt" ? x : "es";
}

export function confirmacionValida(texto) {
  const t = String(texto ?? "").trim().toUpperCase();
  return Object.values(PALABRA_CONFIRMAR).includes(t);
}

// Qué hacer con cada grupo en el que está el usuario.
// grupos: [{ id, creado_por, creado_en, max_miembros_alcanzado }]
// miembros: [{ grupo_id, user_id, unido_en }] de esos grupos.
// Devuelve [{ grupo, accion: "transferir", a } | { grupo, accion: "borrar" }].
export function planGrupos(userId, grupos, miembros) {
  const plan = [];
  for (const g of grupos) {
    const otros = miembros
      .filter((m) => m.grupo_id === g.id && m.user_id !== userId)
      .sort((a, b) => String(a.unido_en || "").localeCompare(String(b.unido_en || "")));
    if (!otros.length) plan.push({ grupo: g, accion: "borrar" });
    else if (g.creado_por === userId) plan.push({ grupo: g, accion: "transferir", a: otros[0].user_id });
  }
  return plan;
}

const TEXTOS = {
  es: {
    asunto: "Tu cuenta de Costaviva se ha borrado",
    usuario: "Hola,\n\nHemos borrado tu cuenta de Costaviva como pediste, con tu diario, tus fotos, tus spots, tus contactos de emergencia y el resto de tus datos.",
    inactividad: "Hola,\n\nHemos borrado tu cuenta de Costaviva porque llevaba 3 años sin usarse y no entraste tras los dos avisos que te enviamos. Se han borrado tu diario, tus fotos, tus spots y el resto de tus datos.",
    resto: "Si tenías una suscripción, está cancelada y no se te cobrará nada más. Los datos de facturación los guarda Stripe los años que exige la ley fiscal. Las copias de seguridad se borran solas en 30 días como máximo.\n\nSi no has sido tú, escríbenos a datos@costaviva.org.\n\nGracias por pescar con nosotros.",
  },
  en: {
    asunto: "Your Costaviva account has been deleted",
    usuario: "Hi,\n\nWe have deleted your Costaviva account as you asked, together with your log, your photos, your spots, your emergency contacts and the rest of your data.",
    inactividad: "Hi,\n\nWe have deleted your Costaviva account because it had not been used for 3 years and you did not sign in after the two notices we sent you. Your log, your photos, your spots and the rest of your data have been deleted.",
    resto: "If you had a subscription, it is cancelled and you will not be charged again. Billing data is kept by Stripe for the years required by tax law. Backups are deleted automatically within 30 days at most.\n\nIf this was not you, write to us at datos@costaviva.org.\n\nThanks for fishing with us.",
  },
  pt: {
    asunto: "A sua conta Costaviva foi apagada",
    usuario: "Olá,\n\nApagámos a sua conta Costaviva, como pediu, com o seu diário, as suas fotografias, os seus pesqueiros, os seus contactos de emergência e o resto dos seus dados.",
    inactividad: "Olá,\n\nApagámos a sua conta Costaviva porque estava há 3 anos sem ser usada e não entrou depois dos dois avisos que lhe enviámos. Foram apagados o seu diário, as suas fotografias, os seus pesqueiros e o resto dos seus dados.",
    resto: "Se tinha uma subscrição, está cancelada e não lhe será cobrado mais nada. Os dados de faturação são guardados pela Stripe durante os anos exigidos pela lei fiscal. As cópias de segurança apagam-se sozinhas em 30 dias, no máximo.\n\nSe não foi você, escreva-nos para datos@costaviva.org.\n\nObrigado por pescar connosco.",
  },
};

export function emailCuentaBorrada(idioma, motivo = "usuario") {
  const T = TEXTOS[idiomaDe(idioma)];
  return { subject: T.asunto, text: `${motivo === "inactividad" ? T.inactividad : T.usuario}\n\n${T.resto}\n` };
}

// --- Red (inyectable para los tests) ---------------------------------------

function clienteSupabase(env, fetchImpl) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const cab = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  return async (ruta, { method = "GET", body, prefer } = {}) => {
    const r = await fetchImpl(`${SUPABASE_URL}${ruta}`, {
      method,
      headers: prefer ? { ...cab, Prefer: prefer } : cab,
      body: body === undefined ? undefined : JSON.stringify(body),
    }, TIEMPO.lote);
    const t = await r.text();
    if (!r.ok) {
      const e = new Error(`Supabase ${method} ${ruta.split("?")[0]} HTTP ${r.status}: ${t.slice(0, 300)}`);
      e.status = r.status;
      throw e;
    }
    return t ? JSON.parse(t) : null;
  };
}

function clienteStripe(clave, fetchImpl) {
  return async (metodo, ruta) => {
    const r = await fetchImpl(`https://api.stripe.com/v1${ruta}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${clave}` },
    }, TIEMPO.proveedor);
    let j = null;
    try { j = await r.json(); } catch { j = null; }
    if (!r.ok) {
      const e = new Error(`Stripe ${metodo} ${ruta.split("?")[0]} HTTP ${r.status}: ${j?.error?.message || "?"}`);
      e.status = r.status;
      e.code = j?.error?.code;
      throw e;
    }
    return j;
  };
}

// 1. Cancela ya toda suscripción viva. Lanza ErrorBorrado("stripe") si no
// puede asegurarlo.
export async function cancelarStripe({ env, fila, fetchImpl = fetchConTiempo }) {
  if (!fila?.stripe_customer_id && !fila?.stripe_subscription_id) return { canceladas: 0 };
  const clave = env.STRIPE_SECRET_KEY;
  if (!clave) {
    // Sin clave no se puede comprobar Stripe: solo seguimos si la fila dice
    // que no hay nada vivo.
    if (fila.stripe_subscription_id && ESTADOS_VIVOS.has(fila.estado)) throw new ErrorBorrado("stripe", "sin STRIPE_SECRET_KEY");
    return { canceladas: 0 };
  }
  const stripe = clienteStripe(clave, fetchImpl);
  try {
    const subs = new Map();
    if (fila.stripe_customer_id) {
      const lista = await stripe("GET", `/subscriptions?customer=${encodeURIComponent(fila.stripe_customer_id)}&status=all&limit=100`);
      for (const s of lista?.data || []) subs.set(s.id, s);
    }
    if (fila.stripe_subscription_id && !subs.has(fila.stripe_subscription_id)) {
      try {
        const s = await stripe("GET", `/subscriptions/${encodeURIComponent(fila.stripe_subscription_id)}`);
        if (s?.id) subs.set(s.id, s);
      } catch (e) {
        if (e.code !== "resource_missing") throw e;
      }
    }
    let canceladas = 0;
    for (const s of subs.values()) {
      if (!ESTADOS_VIVOS.has(s.status)) continue;
      const schedule = typeof s.schedule === "string" ? s.schedule : s.schedule?.id;
      if (schedule) {
        // Cancelar el schedule cancela también su suscripción, al momento.
        await stripe("POST", `/subscription_schedules/${encodeURIComponent(schedule)}/cancel`);
      } else {
        await stripe("DELETE", `/subscriptions/${encodeURIComponent(s.id)}`);
      }
      canceladas++;
    }
    return { canceladas };
  } catch (e) {
    if (e instanceof ErrorBorrado) throw e;
    throw new ErrorBorrado("stripe", String(e.message || e));
  }
}

// 3. Fotos del diario. Lista por la carpeta del usuario (y las rutas de
// captura_fotos, por si alguna quedó fuera) y borra por lotes.
export async function borrarFotos({ db, userId, rutasFilas = [], bucket = BUCKET_FOTOS }) {
  const borrar = async (rutas) => {
    if (!rutas.length) return;
    await db(`/storage/v1/object/${bucket}`, { method: "DELETE", body: { prefixes: rutas } });
  };
  await borrar([...new Set(rutasFilas.filter((r) => typeof r === "string" && r.startsWith(`${userId}/`)))]);
  let total = 0;
  for (let vuelta = 0; vuelta < 50; vuelta++) {
    const lista = await db(`/storage/v1/object/list/${bucket}`, {
      method: "POST",
      body: { prefix: userId, limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } },
    });
    const rutas = (lista || []).filter((o) => o?.name && o.id !== null).map((o) => `${userId}/${o.name}`);
    if (!rutas.length) return total;
    await borrar(rutas);
    total += rutas.length;
  }
  throw new ErrorBorrado("storage", "demasiadas vueltas borrando fotos");
}

// Borra la cuenta. `email` e `idioma` se leen antes (después ya no existen).
// Devuelve { ok: true, email_enviado } o lanza ErrorBorrado con `codigo`:
// sin_configurar | admin | stripe | grupos | storage | auth.
export async function borrarCuenta({ env, userId, email, idioma, motivo = "usuario", fetchImpl = fetchConTiempo, enviar = enviarEmail }) {
  if (!env?.SUPABASE_SERVICE_ROLE_KEY) throw new ErrorBorrado("sin_configurar", "falta SUPABASE_SERVICE_ROLE_KEY");
  const db = clienteSupabase(env, fetchImpl);
  const id = encodeURIComponent(userId);

  const admin = await db(`/rest/v1/administradores?user_id=eq.${id}&select=user_id`);
  if (admin?.length) throw new ErrorBorrado("admin", "cuenta de administrador");

  // 1. Stripe
  const fila = (await db(`/rest/v1/suscripciones?user_id=eq.${id}&select=stripe_customer_id,stripe_subscription_id,estado`))?.[0] || null;
  await cancelarStripe({ env, fila, fetchImpl });

  // 2. Grupos
  try {
    const propios = await db(`/rest/v1/miembros_grupo?user_id=eq.${id}&select=grupo_id`);
    const creados = await db(`/rest/v1/grupos?creado_por=eq.${id}&select=id`);
    const ids = [...new Set([...(propios || []).map((m) => m.grupo_id), ...(creados || []).map((g) => g.id)])];
    if (ids.length) {
      const lista = ids.map(encodeURIComponent).join(",");
      const grupos = await db(`/rest/v1/grupos?id=in.(${lista})&select=id,creado_por,creado_en,max_miembros_alcanzado`);
      const miembros = await db(`/rest/v1/miembros_grupo?grupo_id=in.(${lista})&select=grupo_id,user_id,unido_en`);
      for (const paso of planGrupos(userId, grupos || [], miembros || [])) {
        const gid = encodeURIComponent(paso.grupo.id);
        if (paso.accion === "transferir") {
          await db(`/rest/v1/grupos?id=eq.${gid}`, { method: "PATCH", body: { creado_por: paso.a }, prefer: "return=minimal" });
        } else {
          await db("/rest/v1/grupos_historico", {
            method: "POST",
            body: { grupo_id_original: paso.grupo.id, creado_en: paso.grupo.creado_en, max_miembros_alcanzado: paso.grupo.max_miembros_alcanzado },
            prefer: "return=minimal",
          });
          await db(`/rest/v1/grupos?id=eq.${gid}`, { method: "DELETE", prefer: "return=minimal" });
        }
      }
    }
  } catch (e) {
    throw new ErrorBorrado("grupos", String(e.message || e));
  }

  // 3. Fotos
  try {
    const filas = await db(`/rest/v1/captura_fotos?user_id=eq.${id}&select=foto_path`);
    await borrarFotos({ db, userId, rutasFilas: (filas || []).map((f) => f.foto_path) });
  } catch (e) {
    if (e instanceof ErrorBorrado) throw e;
    throw new ErrorBorrado("storage", String(e.message || e));
  }
  // Las de la Comunidad: mientras su migración no esté aplicada el bucket no
  // existe, y eso no debe impedir borrar la cuenta.
  try {
    await borrarFotos({ db, userId, bucket: BUCKET_COMUNIDAD });
  } catch (e) {
    console.error("borrar-cuenta: fotos de la comunidad:", String(e.message || e));
  }

  // 4. La cuenta (cascade)
  try {
    await db(`/auth/v1/admin/users/${id}`, { method: "DELETE" });
  } catch (e) {
    throw new ErrorBorrado("auth", String(e.message || e));
  }

  // 5. Email
  let emailEnviado = false;
  if (email) {
    const envio = await enviar(env, { to: email, ...emailCuentaBorrada(idioma, motivo), campana: "cuenta-borrada" });
    emailEnviado = !!envio?.ok;
  }
  return { ok: true, email_enviado: emailEnviado };
}
