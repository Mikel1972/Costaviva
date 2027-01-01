// assets/js/desde-suscripcion.js
// Desde qué muro o pantalla se llega a /suscripcion (2026-12-24, medición;
// Mikel: «Lanza todo»). Va en el detalle del evento ver_suscripcion
// ({ desde }) para saber qué candado o aviso lleva de verdad a los planes.
//
// Orden: ?desde= de la lista (lo ponen los enlaces y botones de la app); si
// no, el email (utm_source=email → «email:<campaña>»); si no, la página de la
// app de la que viene (referrer del mismo sitio); si no, «directo». Nunca se
// guarda la URL ni nada que no esté en estas listas.

export const DESDES = [
  "menu", "aviso-prueba", "cinta-bf", "ficha", "hoja", "hoja-candado", "hoja-7dias", "hoja-pez",
  "popup-bienvenida", "muro-diario", "muro-alarma", "muro-grupos", "amigo", "email", "directo", "otra",
];
const PAGINAS = { "/": "mapa", "/index": "mapa", "/tabla": "tabla", "/diario": "diario", "/alarma": "alarma", "/grupos": "grupos", "/comunidad": "comunidad", "/login": "login", "/empieza": "empieza" };
const CAMPANA_RE = /^[a-z0-9][a-z0-9_-]{0,59}$/;

export function desdeSuscripcion({ search = "", referrer = "", host = "costaviva.org" } = {}) {
  const q = new URLSearchParams(search);
  const d = String(q.get("desde") || "").toLowerCase();
  if (DESDES.includes(d)) return d;
  if (String(q.get("utm_source") || "").toLowerCase() === "email") {
    const c = String(q.get("utm_campaign") || "").toLowerCase();
    return CAMPANA_RE.test(c) ? `email:${c}` : "email";
  }
  try {
    const u = new URL(referrer);
    if (u.hostname === host) {
      const ruta = u.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
      return PAGINAS[ruta] ? `pagina:${PAGINAS[ruta]}` : "otra";
    }
  } catch { /* sin referrer */ }
  return "directo";
}
