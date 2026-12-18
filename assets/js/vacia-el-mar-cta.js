// assets/js/vacia-el-mar-cta.js — llamada al alta de «Vacía el mar»
// (2026-12-18, Mikel: «haz todo»). El reel de Cantabria hizo 8.190
// reproducciones y llevó 16 visitas a /empieza y 2 altas: la página 3D
// entretiene pero no lleva a la app.
//
// - La llamada fija (#cta-alta, debajo de los mandos) está siempre en la
//   página, también sin JavaScript ni WebGL.
// - La tarjeta flotante (#cta-flota) sale abajo cuando la persona ya ha
//   vaciado el mar o lo ha vuelto a llenar (evento «vacia:nivel» de
//   vacia-el-mar.js), o a los 15 s de mirar la página. Compacta, con ✕ (no
//   vuelve en esta pestaña), nunca en pantalla completa ni al grabar un reel
//   (?grabar=1), y se aparta mientras la llamada fija está a la vista.
// - Primer contacto (origen.js): de dónde llegó (instagram, directo...) con la
//   campaña de la zona (vacia-cantabria), para que el alta diga qué página
//   la trajo. Nunca pisa uno anterior.
// - Al pulsar: si este navegador aún no tiene centro de la tabla, el pueblo
//   de la zona (cv-tabla-centro): la bienvenida del alta propone los spots
//   de allí y la tabla empieza allí. Nada de la persona.
import { origenDeVisita, guardarPrimerContacto } from "/assets/js/origen.js";

export const ESPERA_MS = 15000;
export const TRAS_VACIAR_MS = 1200;
const CLAVE_CERRADA = "cv-vacia-cta-cerrada";
const CLAVE_CENTRO = "cv-tabla-centro";

const $ = (id) => document.getElementById(id);
const main = document.querySelector("main[data-campana]");
const flota = $("cta-flota");
const fija = $("cta-alta");
const grabando = new URLSearchParams(location.search).get("grabar") === "1";
const leer = (ls, k) => { try { return globalThis[ls].getItem(k); } catch { return null; } };
const escribir = (ls, k, v) => { try { globalThis[ls].setItem(k, v); } catch { /* sin almacenamiento */ } };

// Primer contacto con la campaña de la zona.
try {
  const campana = main?.dataset.campana || null;
  const o = origenDeVisita({ search: location.search, referrer: document.referrer || "", pathname: location.pathname, hostPropio: location.hostname });
  if (campana) guardarPrimerContacto({ fuente: o?.fuente || "directo", medio: o?.medio || "directo", campana: o?.campana || campana, pagina: "otra" });
} catch { /* nunca rompe la página */ }

// Centro de la zona para la tabla y la bienvenida, solo si no hay uno.
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a.boton-alta");
  if (!a || !main) return;
  const [lat, lon] = String(main.dataset.centro || "").split(",").map(Number);
  if (Number.isFinite(lat) && Number.isFinite(lon) && !leer("localStorage", CLAVE_CENTRO)) {
    escribir("localStorage", CLAVE_CENTRO, JSON.stringify({ lat, lon, origen: "vacia" }));
  }
});

if (flota && !grabando) {
  let pedida = false, fijaVisible = false;
  const html = document.documentElement;
  const cerrada = () => leer("sessionStorage", CLAVE_CERRADA) === "1";
  const pintar = () => {
    flota.hidden = !pedida || cerrada() || fijaVisible || html.classList.contains("pantalla-completa");
  };
  const pedir = () => { if (!pedida && !cerrada()) { pedida = true; pintar(); } };

  // Tras vaciar o volver a llenar el mar.
  document.addEventListener("vacia:nivel", () => setTimeout(pedir, TRAS_VACIAR_MS));
  // O a los 15 s de tener la página a la vista (una pestaña en segundo plano no cuenta).
  let restante = ESPERA_MS, desde = null, reloj = null;
  const arrancar = () => { if (reloj || pedida) return; desde = Date.now(); reloj = setTimeout(pedir, restante); };
  const parar = () => { if (!reloj) return; clearTimeout(reloj); reloj = null; restante = Math.max(0, restante - (Date.now() - desde)); };
  document.addEventListener("visibilitychange", () => (document.visibilityState === "hidden" ? parar() : arrancar()));
  if (document.visibilityState !== "hidden") arrancar();

  // Pantalla completa: se aparta y vuelve al salir.
  new MutationObserver(pintar).observe(html, { attributes: true, attributeFilter: ["class"] });
  // La llamada fija a la vista: no hace falta la flotante.
  if (fija && "IntersectionObserver" in window) {
    new IntersectionObserver((entradas) => { fijaVisible = entradas.some((x) => x.isIntersecting); pintar(); }, { threshold: 0.4 }).observe(fija);
  }
  $("cta-flota-cerrar")?.addEventListener("click", () => {
    escribir("sessionStorage", CLAVE_CERRADA, "1");
    pintar();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !flota.hidden && !html.classList.contains("pantalla-completa")) { escribir("sessionStorage", CLAVE_CERRADA, "1"); pintar(); }
  });
}
