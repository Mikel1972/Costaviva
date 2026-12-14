// scripts/marketing/cuentas.mjs — en qué cuenta de Instagram/Facebook sale
// cada pieza (2026-12-13, decisión de Mikel: «los reels de NZ y de Portugal
// NO se publican desde la cuenta de España»). Lógica pura (test
// test/cuentas-instagram.test.js).
//
// Cada mercado tiene su cuenta y sus credenciales, sin caer NUNCA en las de
// España:
//   es  @costavivaapp          META_PAGE_ACCESS_TOKEN (secret), META_IG_BUSINESS_ACCOUNT_ID, META_PAGE_ID
//   nz  @costaviva.nz          los mismos nombres acabados en _NZ (Página de
//                              Facebook «Costaviva New Zealand»)
//   pt  (cuenta de Portugal,   los mismos nombres acabados en _PT
//       aún por crear)
// Para activar NZ o Portugal basta con crear en GitHub las variables
// META_IG_BUSINESS_ACCOUNT_ID_<X> y META_PAGE_ID_<X> y el secret
// META_PAGE_ACCESS_TOKEN_<X>: los workflows de publicación ya los pasan.
// Mientras falten, publicar-pieza.mjs se niega (código 5) y la publicación
// automática deja la pieza en espera con un aviso en el Issue.

export const CUENTAS = {
  es: { sufijo: "", nombre: "España (@costavivaapp)" },
  nz: { sufijo: "_NZ", nombre: "Nueva Zelanda (@costaviva.nz)" },
  pt: { sufijo: "_PT", nombre: "Portugal (cuenta aún por crear)" },
};

export const SALIDA_SIN_CUENTA = 5;

// La cuenta de una pieza: la que dice la pieza o, en las antiguas, la de su
// mercado o su campaña («-nz-», «-pt-»). Sin nada, España.
export function cuentaDePieza(p = {}) {
  if (p && CUENTAS[p.cuenta]) return p.cuenta;
  const campana = String(p?.campana || "");
  if (p?.mercado === "nz" || /-nz(-|$)/.test(campana)) return "nz";
  if (p?.mercado === "pt" || /-pt(-|$)/.test(campana)) return "pt";
  return "es";
}

// Nombres de las variables de una cuenta.
export function nombresVariables(cuenta) {
  const s = CUENTAS[cuenta]?.sufijo ?? null;
  if (s === null) return null;
  return { token: `META_PAGE_ACCESS_TOKEN${s}`, igId: `META_IG_BUSINESS_ACCOUNT_ID${s}`, pageId: `META_PAGE_ID${s}` };
}

// Credenciales de UNA cuenta, solo con sus propias variables.
export function credenciales(cuenta, env = process.env) {
  const n = nombresVariables(cuenta);
  if (!n) return null;
  return { token: String(env[n.token] || "").trim(), igId: String(env[n.igId] || "").trim(), pageId: String(env[n.pageId] || "").trim() };
}

// Lista para publicar en Instagram: token y cuenta de Instagram propios.
export function cuentaConfigurada(cuenta, env = process.env) {
  const c = credenciales(cuenta, env);
  return Boolean(c && c.token && c.igId);
}

export function textoFaltaCuenta(cuenta) {
  const n = nombresVariables(cuenta) || nombresVariables("es");
  const nombre = CUENTAS[cuenta]?.nombre || cuenta;
  return `pendiente de la cuenta de Instagram de ${nombre}: faltan la variable ${n.igId} (y ${n.pageId} para Facebook) y el secret ${n.token}. No se publica en otra cuenta.`;
}
