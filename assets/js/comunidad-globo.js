// assets/js/comunidad-globo.js
// Globo «+N» de la pestaña «Comunidad» del menú inferior (2026-12-23, Mikel:
// «que en la pestaña se vea +1, etc... por ejemplo en el último mes»): N =
// publicaciones aprobadas en los últimos 30 días (RPC comunidad_contadores).
// Lo cargan todas las páginas con el menú inferior. Con la sesión guardada
// por supabase-js en el localStorage, por REST (sin otro cliente). 10 minutos
// de memoria en sessionStorage para no preguntar en cada pantalla. Sin la
// migración, sin sesión o sin red: no se enseña nada.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-publica.js";

const CLAVE_SESION = "sb-imncbmizxkorotpeisic-auth-token";
const CLAVE_MEMO = "cv-comunidad-contadores";
const MEMO_MS = 10 * 60e3;

// «+3» (nada si es 0). comunidad-logica.js lo reexporta.
export const textoMas = (n) => (Number(n) > 0 ? `+${Math.min(Number(n), 999)}` : "");

export function tokenGuardado() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE_SESION) || "null");
    return s?.access_token || s?.currentSession?.access_token || null;
  } catch { return null; }
}

// { total, especies: { id: n } } o null.
export async function contadoresComunidad({ fresco = false, fetchImpl = globalThis.fetch } = {}) {
  if (!fresco) {
    try {
      const m = JSON.parse(sessionStorage.getItem(CLAVE_MEMO) || "null");
      if (m && Date.now() - m.t < MEMO_MS) return m.c;
    } catch { /* sin almacenamiento */ }
  }
  const token = tokenGuardado();
  if (!token) return null;
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/comunidad_contadores`, {
      method: "POST",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: "{}",
    });
    if (!r.ok) return null;
    const c = await r.json();
    if (!c || typeof c !== "object") return null;
    try { sessionStorage.setItem(CLAVE_MEMO, JSON.stringify({ t: Date.now(), c })); } catch { /* nada */ }
    return c;
  } catch { return null; }
}

export function pintarGlobo(c, raiz = document) {
  const txt = textoMas(c?.total);
  for (const el of raiz.querySelectorAll("[data-globo-comunidad]")) {
    el.textContent = txt;
    el.hidden = !txt;
    if (txt) el.setAttribute("aria-label", globalThis.I18n?.t ? I18n.t("comunidad.globo_aria", { n: c.total }) : `${c.total} nuevas en el último mes`);
  }
}

if (typeof document !== "undefined" && document.querySelector("[data-globo-comunidad]")) {
  contadoresComunidad().then((c) => pintarGlobo(c)).catch(() => {});
}
