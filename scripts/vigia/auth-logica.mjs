// scripts/vigia/auth-logica.mjs — puertas de Supabase Auth vistas desde
// fuera (2027-01-01, aviso de Supabase sobre ataques de credenciales).
// Lógica pura; la red va en scripts/vigia/fugas.mjs. Test:
// test/vigia-auth.test.js.
//
// Lo que se puede comprobar sin la API de gestión (no hay token de gestión
// en el repo, y no debe haberlo):
//  - GET /auth/v1/settings: confirmación de email obligatoria, sin usuarios
//    anónimos, solo los proveedores que usa la app (email y Google), sin
//    teléfono ni SAML.
//  - Que el CAPTCHA se exige en el SERVIDOR: /otp (con create_user=false),
//    /token?grant_type=password y /recover sin captcha_token tienen que dar
//    `captcha_failed`. Con un email inventado de un dominio que no existe
//    (.invalid): aunque el CAPTCHA faltara, no se crea nadie ni sale ningún
//    email. /signup NO se prueba: sin CAPTCHA crearía una cuenta.
// Lo que solo se ve en el panel (contraseñas filtradas, límites, MFA,
// restricciones de red) va en la lista de Mikel de CLAUDE.md.

export const PROVEEDORES_PERMITIDOS = ["email", "google"];
export const EMAIL_SONDA = "vigia-captcha@costaviva.invalid";

export function evaluarAjustesAuth(a) {
  const p = [];
  if (!a || typeof a !== "object") return ["/auth/v1/settings no devolvió JSON"];
  if (a.mailer_autoconfirm !== false) p.push("la confirmación de email está APAGADA (mailer_autoconfirm): cualquiera entra con un email ajeno");
  if (a.phone_autoconfirm === true) p.push("la confirmación por teléfono está apagada");
  const ext = a.external || {};
  if (ext.anonymous_users) p.push("las cuentas anónimas están encendidas");
  const activos = Object.entries(ext).filter(([k, v]) => v === true && k !== "anonymous_users").map(([k]) => k);
  const sobran = activos.filter((k) => !PROVEEDORES_PERMITIDOS.includes(k));
  if (sobran.length) p.push(`proveedores de acceso no previstos encendidos: ${sobran.join(", ")}`);
  if (a.saml_enabled) p.push("SAML encendido sin que la app lo use");
  return p;
}

// Respuesta de una llamada de Auth sin captcha_token.
export function evaluarSondaCaptcha(ruta, status, cuerpo) {
  let j = {};
  try { j = JSON.parse(cuerpo); } catch {}
  const codigo = j.error_code || j.code || "";
  if (status === 400 && codigo === "captcha_failed") return null;
  if (status === 429) return null; // límite de frecuencia: también es una puerta cerrada
  return `${ruta}: sin CAPTCHA responde ${status}${codigo ? ` (${codigo})` : ""}: el CAPTCHA no se exige en el servidor`;
}
