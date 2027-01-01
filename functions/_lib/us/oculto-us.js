// functions/_lib/us/oculto-us.js
// Rutas de EE. UU. (Florida, fase 1, 2026-12-24) y su ocultación en el
// middleware. Lógica pura; test en test/us-oculto.test.js.
//
// Rutas de EE. UU.: todo /us y /us/... (ficha de especie /us/species, datos
// /us/datos) y la app con ?region=us (/, /tabla, /prevision).
//   - Siempre X-Robots-Tag "noindex, nofollow" (además de la meta en el HTML
//     y la cabecera de _headers para /us/*).
//   - Con la variable USA_ACTIVO de Cloudflare Pages distinta de "true":
//     /us/... da 404 y la app con ?region=us redirige a la portada; los
//     datos (/prevision?region=us, /us/datos) dan 404 en su propia Function.
//   - Con USA_ACTIVO = "true", las páginas cargan pero los datos solo
//     responden a un administrador (vista-previa.js) y la página manda a la
//     portada a cualquier otro.
import { interruptorRegion } from "../regiones-activas.js";

export const X_ROBOTS_US = "noindex, nofollow";
const PAGINAS_CON_REGION = new Set(["/", "/index.html", "/tabla", "/tabla.html"]);

export function esRutaUS(urlTexto) {
  const url = new URL(urlTexto);
  if (url.pathname === "/us" || url.pathname.startsWith("/us/")) return true;
  return (url.searchParams.get("region") || "").toLowerCase() === "us";
}

// { us: bool, noEncontrada: bool, redirigir: string|null }
export function decisionUS(urlTexto, env) {
  if (!esRutaUS(urlTexto)) return { us: false, noEncontrada: false, redirigir: null };
  const url = new URL(urlTexto);
  if (interruptorRegion("us", env)) return { us: true, noEncontrada: false, redirigir: null };
  if (url.pathname === "/us" || url.pathname.startsWith("/us/")) return { us: true, noEncontrada: true, redirigir: null };
  if (PAGINAS_CON_REGION.has(url.pathname)) return { us: true, noEncontrada: false, redirigir: "/" };
  // /prevision?region=us y demás endpoints: su Function contesta 404.
  return { us: true, noEncontrada: false, redirigir: null };
}

export function conNoindexUS(respuesta) {
  const headers = new Headers(respuesta.headers);
  headers.set("X-Robots-Tag", X_ROBOTS_US);
  return new Response(respuesta.body, { status: respuesta.status, statusText: respuesta.statusText, headers });
}
