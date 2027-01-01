// assets/js/aviso-temporal-popup.js
// Ventana del aviso de temporal al entrar (2026-12-17, CLAUDE.md «Aviso de
// temporal»). La cargan index.html (mapa), tabla.html (portada del móvil) y
// empieza.html (portada pública).
//
// - Lee /fg/avisos/temporal.json (lo deja el robot aviso-temporal.yml cada
//   3 h; Supabase Storage servido por /fg/ con su caché). Sin temporal, sin
//   JSON, caducado (> 12 h) o con cualquier error: no enseña nada.
// - Una vez por temporal: localStorage «cv-aviso-temporal» = id del temporal
//   (en try/catch; sin localStorage sale una vez por carga de página, nada
//   más). Se marca al enseñarla.
// - Con sesión, sus spots favoritos (spots_favoritos, RLS) van primero y
//   las cifras grandes son las de sus zonas.
// - Accesible: role=dialog + aria-modal, foco dentro (Tab da la vuelta),
//   Escape cierra, al cerrar vuelve el foco a donde estaba. Olas animadas
//   solo con CSS y quietas con prefers-reduced-motion.
// - No se pisa con la pantalla de inicio (#comprobandoAcceso) ni con la
//   bienvenida de las cuentas nuevas (.bv): espera a que se vayan.
// Sin on*= (CSP): addEventListener. Textos en assets/js/aviso-temporal.js
// (los mismos del email).
import { avisoVigente, resumenAviso, enlaceWhatsApp, enlaceVer } from "./aviso-temporal.js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-publica.js";

export const URL_AVISO = "/fg/avisos/temporal.json";
export const CLAVE_VISTO = "cv-aviso-temporal";
const CLAVE_SESION = "sb-imncbmizxkorotpeisic-auth-token";

const leerLocal = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardarLocal = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin localStorage */ } };

function idioma() {
  try {
    const I = window.I18n;
    const l = I && (typeof I.idioma === "function" ? I.idioma() : I.idioma);
    if (l === "en" || l === "pt" || l === "es") return l;
  } catch { /* sin I18n */ }
  const h = (document.documentElement.lang || "es").slice(0, 2);
  return h === "en" || h === "pt" ? h : "es";
}

function sesion() {
  try {
    const s = JSON.parse(leerLocal(CLAVE_SESION) || "null");
    return s && s.access_token && s.user && s.user.id ? s : null;
  } catch { return null; }
}

async function conTiempo(url, opciones = {}, ms = 5000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...opciones, signal: c.signal }); } finally { clearTimeout(t); }
}

async function favoritos(s) {
  if (!s) return [];
  try {
    const r = await conTiempo(`${SUPABASE_URL}/rest/v1/spots_favoritos?select=spot_slug&user_id=eq.${encodeURIComponent(s.user.id)}`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${s.access_token}` },
    });
    if (!r.ok) return [];
    const filas = await r.json();
    return Array.isArray(filas) ? filas.map((f) => f && f.spot_slug).filter(Boolean) : [];
  } catch { return []; }
}

const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Un periodo de ola (1200 de ancho) que empieza y acaba igual: dos seguidos
// y desplazados la mitad dan una animación sin saltos.
const OLA_1 = "M0 60 C150 20 300 100 450 60 S750 20 900 60 S1050 100 1200 60 V120 H0 Z";
const OLA_2 = "M0 70 C200 30 400 110 600 70 S1000 110 1200 70 V120 H0 Z";

// HTML de la ventana (lógica pura con el resumen ya traducido: la prueban
// test/aviso-temporal.test.js y la del navegador).
export function htmlVentana(r, { conSesion = true } = {}) {
  const zonas = r.zonas.map((z) => `
      <li class="tp-zona" data-nivel="${esc(z.nivel)}">
        <span class="tp-chip" aria-hidden="true"></span>
        <span class="tp-zona-nombre">${esc(z.nombre)}${z.tuya ? ` <span class="tp-tuya">★ ${esc(z.tuyaTexto)}</span>` : ""}<span class="tp-sr"> (${esc(z.nivelTexto)})</span></span>
        <span class="tp-zona-datos">🌊 ${esc(z.ola)}${z.periodo ? ` · ${esc(z.periodo)}` : ""}${z.racha ? ` · 💨 ${esc(z.racha)}` : ""}</span>
        <span class="tp-zona-pico">${esc(z.pico)}</span>
      </li>`).join("");
  const oficiales = r.oficiales.map((o) => `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.nombre)}</a>`);
  const oficialesTxt = oficiales.length > 1 ? `${oficiales.slice(0, -1).join(", ")} ${esc(r.y)} ${oficiales.at(-1)}` : oficiales.join("");
  return `
  <div class="tp-caja" role="document">
    <div class="tp-olas" aria-hidden="true">
      <svg class="tp-ola tp-ola-1" viewBox="0 0 2400 120" preserveAspectRatio="none"><path d="${OLA_1}"/><path d="${OLA_1}" transform="translate(1200 0)"/></svg>
      <svg class="tp-ola tp-ola-2" viewBox="0 0 2400 120" preserveAspectRatio="none"><path d="${OLA_2}"/><path d="${OLA_2}" transform="translate(1200 0)"/></svg>
    </div>
    <button type="button" class="tp-cerrar" data-tp-cerrar aria-label="${esc(r.cerrar)}">✕</button>
    <div class="tp-desliza">
    <h2 class="tp-titulo" id="tpTitulo">${esc(r.titulo)}</h2>
    <p class="tp-grande" id="tpGrande">${esc(r.grande)}</p>
    ${r.peor ? `<p class="tp-peor">${esc(r.peor)}</p>` : ""}
    ${r.general ? `<p class="tp-general">${esc(r.general)}</p>` : ""}
    <p class="tp-texto">${esc(r.casa)}</p>
    <ul class="tp-consejos">
      <li>${esc(r.rocas)}</li>
      <li>${esc(r.barco)}</li>
    </ul>
    <h3 class="tp-zonas-titulo">${esc(r.zonasTitulo)}</h3>
    <ul class="tp-zonas">${zonas}
    </ul>
    <p class="tp-leyenda"><span class="tp-ley" data-nivel="naranja">≥ 4 m</span><span class="tp-ley" data-nivel="rojo">≥ 6 m</span><span class="tp-ley" data-nivel="morado">≥ 8 m</span> ${esc(r.leyenda)}${r.masZonas ? ` · ${esc(r.masZonas)}` : ""}</p>
    <div class="tp-botones">
      <a class="tp-boton tp-principal" href="${esc(enlaceVer(r, { conSesion }))}">${esc(r.ver)}</a>
      <a class="tp-boton tp-compartir" href="${esc(enlaceWhatsApp(r))}" target="_blank" rel="noopener">${esc(r.compartir)}</a>
      <button type="button" class="tp-boton tp-entendido" data-tp-cerrar>${esc(r.entendido)}</button>
    </div>
    <p class="tp-pie">${esc(r.pie)} ${oficialesTxt}.</p>
    </div>
  </div>`;
}

function cargarCss() {
  if (document.querySelector("link[data-tp-css]")) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = "/assets/css/aviso-temporal.css";
  l.dataset.tpCss = "1";
  document.head.appendChild(l);
}

export function abrirVentana(r, { conSesion = true } = {}) {
  cargarCss();
  const antes = document.activeElement;
  const raiz = document.createElement("div");
  raiz.className = "tp";
  raiz.id = "avisoTemporal";
  raiz.setAttribute("role", "dialog");
  raiz.setAttribute("aria-modal", "true");
  raiz.setAttribute("aria-labelledby", "tpTitulo");
  raiz.setAttribute("aria-describedby", "tpGrande");
  raiz.innerHTML = htmlVentana(r, { conSesion });
  document.body.appendChild(raiz);
  document.documentElement.classList.add("tp-abierta");
  const enfocables = () => [...raiz.querySelectorAll("a[href], button")].filter((e) => !e.disabled);
  const cerrar = () => {
    document.removeEventListener("keydown", teclas, true);
    raiz.remove();
    document.documentElement.classList.remove("tp-abierta");
    try { if (antes && typeof antes.focus === "function") antes.focus(); } catch { /* nada */ }
  };
  function teclas(e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); return; }
    if (e.key !== "Tab") return;
    const lista = enfocables();
    if (!lista.length) return;
    const i = lista.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); lista[lista.length - 1].focus(); }
    else if (!e.shiftKey && (i === -1 || i === lista.length - 1)) { e.preventDefault(); lista[0].focus(); }
  }
  document.addEventListener("keydown", teclas, true);
  raiz.addEventListener("click", (e) => {
    if (e.target === raiz || (e.target.closest && e.target.closest("[data-tp-cerrar]"))) cerrar();
  });
  const entendido = raiz.querySelector(".tp-entendido");
  if (entendido) entendido.focus();
  return { raiz, cerrar };
}

// Espera a que se vayan la pantalla de inicio (#comprobandoAcceso, la foto
// de la rompiente) y la bienvenida de las cuentas nuevas (.bv).
function esperarPantallas(maxMs = 120000) {
  return new Promise((ok) => {
    const inicio = Date.now();
    const mirar = () => {
      if (!document.querySelector(".bv, #comprobandoAcceso") || Date.now() - inicio > maxMs) return ok();
      setTimeout(mirar, 800);
    };
    mirar();
  });
}

export async function iniciarAvisoTemporal({ ahora = Date.now() } = {}) {
  let aviso;
  try {
    const r = await conTiempo(URL_AVISO, { headers: { accept: "application/json" } });
    if (!r.ok) return null;
    aviso = await r.json();
  } catch { return null; }
  if (!avisoVigente(aviso, ahora)) return null;
  if (leerLocal(CLAVE_VISTO) === aviso.id) return null;
  const s = sesion();
  const favs = await favoritos(s);
  // Deja pintar la página y no se pone encima de la bienvenida.
  await new Promise((ok) => setTimeout(ok, 600));
  await esperarPantallas();
  if (document.getElementById("avisoTemporal")) return null;
  const resumen = resumenAviso(aviso, { idioma: idioma(), favoritos: favs, ahora });
  guardarLocal(CLAVE_VISTO, aviso.id);
  return abrirVentana(resumen, { conSesion: !!s });
}

if (typeof window !== "undefined" && typeof document !== "undefined" && !window.__sinAvisoTemporal) {
  const arrancar = () => { iniciarAvisoTemporal().catch(() => { /* nunca rompe la página */ }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", arrancar);
  else arrancar();
}
