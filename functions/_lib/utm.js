// functions/_lib/utm.js
// Medición de los emails (2026-12-24, Mikel: «Lanza todo»). Todos los
// enlaces a costaviva.org de los emails a usuarios llevan
// utm_source=email&utm_medium=email&utm_campaign=<tipo de email>, para saber
// qué email trae de vuelta a quién (origen.js y visitas.js ya entienden
// utm_source=email). Lo aplica enviarEmail() (functions/_lib/email.js)
// cuando se le pasa `campana`; las plantillas no tienen que acordarse.
//
// No se tocan:
//   - los enlaces de baja (/baja-*): el de List-Unsubscribe tiene que ser
//     exactamente el de la cabecera, y medir bajas no aporta nada;
//   - los enlaces que ya traen utm_source (p. ej. el del temporal);
//   - los de otros dominios (el enlace de acceso de Supabase, fuentes
//     oficiales...).
// Sin datos personales: la campaña es un nombre fijo del código.

export const CAMPANA_RE = /^[a-z0-9][a-z0-9_-]{0,59}$/; // la misma que normalizarCampana (assets/js/origen.js)
const ENLACE_RE = /https:\/\/costaviva\.org(?:\/[^\s<>"'»)]*)?/g;
const PUNTUACION_FINAL = /[.,;:!?]+$/;

export function parametrosUtm(campana) {
  if (!CAMPANA_RE.test(String(campana || ""))) throw new Error(`campaña no válida: ${campana}`);
  return `utm_source=email&utm_medium=email&utm_campaign=${campana}`;
}

function etiquetarUno(url, campana, html) {
  const [sinHash, hash = null] = url.split("#");
  const ruta = sinHash.replace(/^https:\/\/costaviva\.org/, "") || "/";
  if (/^\/baja-/.test(ruta) || /[?&](?:amp;)?utm_source=/.test(sinHash)) return url;
  const base = ruta === "/" && !sinHash.endsWith("/") ? `${sinHash}/` : sinHash;
  const sep = base.includes("?") ? (html ? "&amp;" : "&") : "?";
  const utm = html ? parametrosUtm(campana).replace(/&/g, "&amp;") : parametrosUtm(campana);
  return `${base}${sep}${utm}${hash !== null ? `#${hash}` : ""}`;
}

// Añade los utm a cada enlace a costaviva.org de un texto (o de un HTML con
// `html: true`, que escribe los & como &amp;).
export function etiquetarEnlaces(texto, campana, { html = false } = {}) {
  if (typeof texto !== "string" || !texto) return texto;
  parametrosUtm(campana); // valida antes de tocar nada
  return texto.replace(ENLACE_RE, (m) => {
    const cola = (PUNTUACION_FINAL.exec(m) || [""])[0];
    const url = cola ? m.slice(0, -cola.length) : m;
    return etiquetarUno(url, campana, html) + cola;
  });
}

// Lo que un enlace de un clic (/spot-gratis, /mar-bueno-si) pasa a la página
// a la que redirige: solo los utm_* con valores de formato fijo.
export function utmDeConsulta(searchParams) {
  const out = new URLSearchParams();
  for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
    const v = searchParams?.get?.(k);
    if (v && CAMPANA_RE.test(v)) out.set(k, v);
  }
  return out.toString();
}

export function anadirConsulta(ruta, consulta) {
  if (!consulta) return ruta;
  const [sinHash, hash] = String(ruta).split("#");
  return `${sinHash}${sinHash.includes("?") ? "&" : "?"}${consulta}${hash !== undefined ? `#${hash}` : ""}`;
}
