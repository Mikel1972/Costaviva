// functions/_lib/errores-navegador.js
// Errores de JavaScript que ven los usuarios reales en el navegador
// (2026-12-02). Gratis y sin terceros: assets/js/errores-navegador.js los
// manda a /errores-navegador (functions/errores-navegador.js), que los
// limpia aquí y los suma en public.errores_navegador con la función
// registrar_error_navegador (supabase/migrations/
// 20261202120000_errores_navegador.sql). El email del informe diario
// (functions/informe-diario-email.js) añade «Errores en el navegador
// (24 h)». NO va al Issue del informe: el repo es público.
//
// Privacidad (mismo criterio que el contador de visitas, _lib/visitas.js):
// se guarda el mensaje recortado y LIMPIO (sin query strings, emails,
// tokens, ids, números largos), el fichero y la línea, la página sin query,
// la familia del navegador (p. ej. "Safari móvil") y el commit desplegado.
// Nunca IP, User-Agent completo, cookies, usuario ni sesión. El cliente
// limpia lo mismo antes de enviarlo; aquí se vuelve a limpiar porque el
// cuerpo lo puede mandar cualquiera.

import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";

export const MAX_MENSAJE = 300;
export const MAX_RUTA = 150;
export const MAX_CUERPO = 4096;
export const TIPOS = ["error", "promesa", "recurso"];

const NO_PERSONA = /bot|crawl|spider|slurp|preview|facebookexternalhit|curl|wget|python|node-fetch|undici|headless|lighthouse|pingdom|uptime|monitor|playwright|zap/i;

// Limpia un texto libre (mensaje de error) de todo lo que pueda identificar
// a alguien o abrir una sesión.
export function limpiarTexto(s, max = MAX_MENSAJE) {
  let t = String(s ?? "").slice(0, 2000).replace(/[\u0000-\u001f\u007f]+/g, " ");
  // URLs: fuera query string y fragmento (tokens de enlaces, filtros...).
  t = t.replace(/\b([a-z][a-z0-9+.-]*:\/\/[^\s?#'"<>()]*)[?#][^\s'"<>()]*/gi, "$1");
  t = t.replace(/(\/[\w\-.~%/]*)\?[^\s'"<>()]*/g, "$1");
  t = t.replace(/[\w.+%-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g, "[email]");
  t = t.replace(/\beyJ[\w-]*\.[\w-]+\.[\w-]*/g, "[token]");
  t = t.replace(/\bbearer\s+[^\s,;'"]+/gi, "Bearer [oculto]");
  t = t.replace(/\b(access_token|refresh_token|token|apikey|api_key|key|password|contraseña|secret)\s*[=:]\s*[^\s,;'"&]+/gi, "$1=[oculto]");
  t = t.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[id]");
  // Secuencias largas con letras y números (claves, hashes, IBAN).
  t = t.replace(/[A-Za-z0-9_-]{20,}/g, (m) => (/\d/.test(m) && /[A-Za-z]/.test(m) ? "[token]" : m));
  // Números largos (teléfonos, DNI, cuentas, importes con muchos dígitos).
  t = t.replace(/\d[\d .-]{6,}\d/g, "[n]");
  t = t.replace(/\s+/g, " ").trim();
  return t.slice(0, max);
}

// Ruta de un fichero o una página: sin query ni fragmento. Lo del propio
// origen queda como ruta ("/common2.js"); lo de fuera, como host + ruta.
export function limpiarRuta(u, origenPropio) {
  const s = String(u ?? "").trim().slice(0, 500);
  if (!s) return "";
  let salida;
  try {
    const base = origenPropio || "https://origen.invalid";
    const url = new URL(s, base);
    if (!/^https?:$/.test(url.protocol)) return url.protocol.replace(":", "");
    const absoluta = /^[a-z][a-z0-9+.-]*:/i.test(s);
    const propio = !absoluta || (origenPropio && url.origin === new URL(origenPropio).origin);
    salida = propio ? url.pathname : url.host + url.pathname;
  } catch {
    salida = s.split(/[?#]/)[0];
  }
  return limpiarTexto(salida, MAX_RUTA);
}

// Familia del navegador, gruesa: nunca el User-Agent entero.
export function familiaNavegador(ua) {
  const u = String(ua || "");
  let f = "otro";
  if (/Edg(e|A|iOS)?\//.test(u)) f = "Edge";
  else if (/SamsungBrowser\//.test(u)) f = "Samsung";
  else if (/OPR\/|Opera/.test(u)) f = "Opera";
  else if (/Firefox\/|FxiOS\//.test(u)) f = "Firefox";
  else if (/Chrome\/|CriOS\//.test(u)) f = "Chrome";
  else if (/Safari\//.test(u) && /Version\//.test(u)) f = "Safari";
  else if (/iPhone|iPad/.test(u)) f = "Safari";
  return /Mobi|Android|iPhone|iPad/.test(u) ? `${f} móvil` : f;
}

// Comprueba la petición y devuelve los parámetros de la función SQL, o
// { rechazo: <status> } si no se guarda. `texto` es el cuerpo ya leído.
export function errorAGuardar(request, texto, env = {}) {
  const h = request.headers;
  const propio = new URL(request.url).origin;
  // Solo desde las páginas de la propia web (fetch/sendBeacon same-origin
  // mandan Origin en los POST). Sin Origin, no: así no vale un curl suelto
  // copiado de otra web.
  const origen = h.get("origin");
  if (!origen || origen !== propio) return { rechazo: 403 };
  const sitio = h.get("sec-fetch-site");
  if (sitio && sitio !== "same-origin") return { rechazo: 403 };
  const ua = h.get("user-agent") || "";
  if (!ua || NO_PERSONA.test(ua)) return { rechazo: 204 };
  if (!texto || texto.length > MAX_CUERPO) return { rechazo: 413 };
  let b;
  try { b = JSON.parse(texto); } catch { return { rechazo: 400 }; }
  if (!b || typeof b !== "object" || Array.isArray(b)) return { rechazo: 400 };
  const tipo = TIPOS.includes(b.tipo) ? b.tipo : "error";
  const mensaje = limpiarTexto(b.mensaje);
  if (!mensaje) return { rechazo: 400 };
  const fichero = limpiarRuta(b.fichero, propio);
  // Extensiones del navegador: no son errores de la app.
  if (/^(chrome|moz|safari|safari-web|ms-browser)-extension$/.test(fichero)) return { rechazo: 204 };
  const linea = Number.isInteger(b.linea) && b.linea >= 0 && b.linea < 1e7 ? b.linea : null;
  const sha = String(env.CF_PAGES_COMMIT_SHA || "").slice(0, 7);
  return {
    datos: {
      p_tipo: tipo,
      p_mensaje: mensaje,
      p_fichero: fichero || null,
      p_linea: linea,
      p_pagina: limpiarRuta(b.pagina, propio) || null,
      p_navegador: familiaNavegador(ua),
      p_version: /^[0-9a-f]{7}$/.test(sha) ? sha : null,
    },
  };
}

// Junta las filas de varios días (una por día y huella) y devuelve las
// `n` más repetidas.
export function topErrores(filas, n = 5) {
  const por = new Map();
  for (const f of filas || []) {
    const k = [f.tipo, f.mensaje, f.fichero, f.linea, f.pagina].join("|");
    const a = por.get(k);
    if (a) {
      a.veces += Number(f.veces) || 0;
      if (String(f.ultima) > String(a.ultima)) Object.assign(a, { ultima: f.ultima, navegador: f.navegador, version: f.version });
    } else {
      por.set(k, { ...f, veces: Number(f.veces) || 0 });
    }
  }
  const lista = [...por.values()].sort((a, b) => b.veces - a.veces || String(b.ultima).localeCompare(String(a.ultima)));
  return { distintos: lista.length, total: lista.reduce((s, e) => s + e.veces, 0), top: lista.slice(0, n) };
}

// Lee los errores de las últimas `horas` horas para el informe. Nunca
// lanza: si la tabla aún no existe (migración sin aplicar) lo dice.
export async function resumenErrores(env, { horas = 24, ahora = Date.now(), fetchImpl = (url, opts) => fetchConTiempo(url, opts, TIEMPO.usuario) } = {}) {
  const SVC = env.SUPABASE_SERVICE_ROLE_KEY;
  const desde = new Date(ahora - horas * 3600000).toISOString();
  const dia = desde.slice(0, 10);
  try {
    const r = await fetchImpl(
      `${SUPABASE_URL}/rest/v1/errores_navegador?dia=gte.${dia}&ultima=gte.${encodeURIComponent(desde)}&select=tipo,mensaje,fichero,linea,pagina,navegador,version,veces,ultima&order=veces.desc&limit=1000`,
      { headers: { apikey: SVC, Authorization: `Bearer ${SVC}` } },
    );
    if (!r.ok) return { estado: r.status === 404 ? "sin_tabla" : "fallo", distintos: 0, total: 0, top: [] };
    return { estado: "ok", ...topErrores(await r.json()) };
  } catch (e) {
    console.error("[errores-navegador] no se pudo leer:", e?.message || e);
    return { estado: "fallo", distintos: 0, total: 0, top: [] };
  }
}

export const TITULO = "Errores en el navegador (24 h)";
const MOTIVO = { sin_tabla: "falta aplicar la migración 20261202120000_errores_navegador", fallo: "no se pudo consultar la base de datos" };
const donde = (e) => (e.fichero ? ` (${e.fichero}${e.linea != null ? ":" + e.linea : ""})` : "");

// Sección en el Markdown sencillo del informe (functions/_lib/informe-html.js
// lo pasa a HTML y lo escapa): los 5 más repetidos, «ninguno» o el motivo.
export function seccionInforme(r) {
  const titulo = `- ${TITULO}:`;
  if (r.estado !== "ok") return `${titulo} sin datos (${MOTIVO[r.estado] || MOTIVO.fallo}).`;
  if (!r.top.length) return `${titulo} ninguno.`;
  const limpio = (s) => String(s ?? "").replace(/[*`|]/g, " ");
  return [`${titulo} ${r.distintos} distintos, ${r.total} veces.`,
    ...r.top.map((e) => `  - ${e.veces}× ${limpio(e.pagina || "¿página?")}: ${limpio(e.mensaje)}${limpio(donde(e))}${e.navegador ? " · " + e.navegador : ""}`)].join("\n");
}
