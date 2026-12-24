// functions/_lib/recordar-confirmacion.js
// Recordatorio a las altas por email que no confirman (2026-12-22, Mikel:
// «Si»). Del 21 al 22/12, 2 de 3 altas fueron por email y ninguna confirmó.
// A quien se dio de alta con su email (signInWithOtp, shouldCreateUser) y
// no ha pulsado el enlace, se le manda un enlace NUEVO para entrar
// (admin generate_link, tipo magiclink: al abrirlo Supabase confirma el email
// y entra) por Resend, con un texto corto en el idioma de la cuenta.
//
// Cuándo (como mucho dos, y nunca pasados 7 días del alta):
//   1) a las 2 h del alta (el enlace del email de Supabase puede haber
//      caducado ya y es cuando aún se acuerda de que se apuntó);
//   2) 22-24 h después del primero, para quien no lo vio esa tarde. El
//      segundo dice que es el último.
// Lo enviado se apunta en app_metadata.recordatorio_confirmacion (lista de
// fechas) con la API de admin: sin cambio de esquema y sin nada en el repo.
// Sin IA y sin APIs de pago.
import { idiomaDe } from "./borrar-cuenta.js";

export const HORAS_PRIMERO = 2;
export const HORAS_ENTRE = 22;
export const DIAS_MAXIMO = 7;
export const MAX_RECORDATORIOS = 2;
const H = 3600000;

// Interruptor (Cloudflare Pages): encendido salvo RECORDATORIO_CONFIRMACION_ACTIVO=false
// (y redeploy). Encendido por defecto porque Mikel lo aprobó para usarlo ya.
// La variable de repositorio AUTOMATION_PAUSED=true para todo el workflow.
export function recordatorioActivo(env) {
  return String(env?.RECORDATORIO_CONFIRMACION_ACTIVO ?? "").trim().toLowerCase() !== "false";
}

function soloEmail(u) {
  const app = u.app_metadata || {};
  const proveedores = Array.isArray(app.providers) ? app.providers : [app.provider];
  if (app.provider !== "email") return false;
  if (proveedores.some((p) => p !== "email")) return false;
  if (Array.isArray(u.identities) && u.identities.some((i) => i?.provider && i.provider !== "email")) return false;
  return true;
}

// Quién recibe recordatorio en esta pasada y cuál (1 o 2). Función pura.
// diasMaximo: solo para un lanzamiento a mano (workflow_dispatch, entrada
// dias_maximo) que recupera altas algo más antiguas; entre 1 y 30.
export function diasMaximoValido(v) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 1 && n <= 30 ? n : DIAS_MAXIMO;
}

export function elegirRecordatorios(usuarios, ahora = Date.now(), diasMaximo = DIAS_MAXIMO) {
  const fuera = [];
  for (const u of usuarios || []) {
    if (!u?.id || !u.email) continue;
    if (u.email_confirmed_at || u.confirmed_at || u.last_sign_in_at) continue;
    if (u.deleted_at || u.is_anonymous) continue;
    if (u.banned_until && Date.parse(u.banned_until) > ahora) continue;
    if (!soloEmail(u)) continue;
    const creado = Date.parse(u.created_at);
    if (!Number.isFinite(creado)) continue;
    const edad = ahora - creado;
    if (edad < HORAS_PRIMERO * H || edad > diasMaximo * 24 * H) continue;
    const previos = (Array.isArray(u.app_metadata?.recordatorio_confirmacion) ? u.app_metadata.recordatorio_confirmacion : [])
      .map((f) => Date.parse(f)).filter(Number.isFinite);
    if (previos.length >= MAX_RECORDATORIOS) continue;
    if (previos.length === 1 && ahora - Math.max(...previos) < HORAS_ENTRE * H) continue;
    fuera.push({ id: u.id, email: u.email, idioma: idiomaDe(u.user_metadata?.idioma), paso: previos.length + 1, previos: u.app_metadata?.recordatorio_confirmacion || [] });
  }
  return fuera;
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const TEXTOS = {
  es: {
    asunto: "Te falta un paso para entrar en Costaviva",
    hola: "Hola:",
    falta: "Te registraste en Costaviva y te falta un paso para entrar: pulsa aquí.",
    boton: "Entrar en Costaviva",
    ultimo: "Es el último recordatorio que te enviamos.",
    spam: "Consejo: mira también en Spam o en Promociones y marca nuestros emails como «No es spam». Así te llegarán los siguientes.",
    google: "¿Prefieres entrar en un clic? Hazlo con tu cuenta de Google:",
    caduca: "¿Enlace caducado? Pide otro en https://costaviva.org/login con tu email.",
    nofuiste: "¿Te ha llegado por error? Puedes ignorar este email.",
  },
  en: {
    asunto: "One step left to get into Costaviva",
    hola: "Hi,",
    falta: "You signed up for Costaviva and you're one step away from getting in: tap here.",
    boton: "Open Costaviva",
    ultimo: "This is the last reminder we'll send you.",
    spam: "Tip: check your Spam or Promotions folder too and mark our emails as \"Not spam\", so the next ones reach your inbox.",
    google: "Prefer one tap? Sign in with your Google account:",
    caduca: "Link expired? Request a new one at https://costaviva.org/login with your email.",
    nofuiste: "Got this by mistake? You can simply ignore it.",
  },
  pt: {
    asunto: "Falta um passo para entrar na Costaviva",
    hola: "Olá,",
    falta: "Registou-se na Costaviva e falta um passo para entrar: carregue aqui.",
    boton: "Entrar na Costaviva",
    ultimo: "Este é o último lembrete que lhe enviamos.",
    spam: "Dica: veja também a pasta de Spam ou de Promoções e marque os nossos emails como «Não é spam». Assim recebe os próximos.",
    google: "Prefere entrar num clique? Use a sua conta Google:",
    caduca: "Ligação expirada? Peça outra em https://costaviva.org/login com o seu email.",
    nofuiste: "Recebeu isto por engano? Pode ignorar este email.",
  },
};

export function emailRecordatorio({ idioma, enlace, paso = 1 }) {
  const T = TEXTOS[idiomaDe(idioma)];
  const ultimo = paso >= MAX_RECORDATORIOS;
  const lang = idiomaDe(idioma);
  const google = `https://costaviva.org/login?alta=1&continuar=google${lang === "es" ? "" : `&lang=${lang}`}`;
  const texto = [T.hola, "", T.falta, "", enlace, "", T.spam, "", T.google, google, "", ...(ultimo ? [T.ultimo, ""] : []), T.caduca, "", T.nofuiste, "", "Costaviva · https://costaviva.org", ""].join("\n");
  const p = (s) => `<p style="margin:0 0 14px">${esc(s)}</p>`;
  const html = `<!doctype html><html lang="${idiomaDe(idioma)}"><body style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b2a33;max-width:520px;margin:0 auto;padding:16px">`
    + p(T.hola) + p(T.falta)
    + `<p style="margin:20px 0"><a href="${esc(enlace)}" style="background:#0b5c7a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block;font-weight:bold">${esc(T.boton)}</a></p>`
    + p(T.spam)
    + `<p style="margin:0 0 14px">${esc(T.google)} <a href="${esc(google)}" style="color:#0b5c7a;font-weight:bold">${lang === "es" ? "Entrar con Google" : lang === "pt" ? "Entrar com Google" : "Sign in with Google"}</a></p>`
    + (ultimo ? p(T.ultimo) : "") + p(T.caduca) + p(T.nofuiste)
    + `<p style="margin:24px 0 0;color:#5b6b75;font-size:13px">Costaviva · costaviva.org</p></body></html>`;
  return { asunto: T.asunto, texto, html };
}
