// functions/spot-gratis.js
// Enlace de un clic del email «quédate un spot gratis para siempre»
// (2026-12-24, CLAUDE.md "Plan gratis: tu spot gratis para siempre").
//
// GET /spot-gratis?t=<token>&s=<slug>&l=es|en|pt
//   con s: lo guarda como su spot gratis (elegir_spot_gratis_por_token, solo
//          service_role) y abre la app en ese spot: /?spot=<slug>&spot_gratis=elegido
//   sin s: abre el mapa para que lo elija: /?spot_gratis=elegir
// Va por GET a propósito: elegir un spot gratis no tiene consecuencias para
// la persona (si el antivirus del correo abre el enlace, solo lo elige por
// ella) y se puede cambiar en la app. Idempotente: el mismo spot otra vez no
// cambia nada. Token: UUID aleatorio por perfil (no se puede adivinar);
// slug: formato y lista de spots fijos (regla de endpoints con service_role).
// Con SPOT_GRATIS_ACTIVO apagado, solo abre la app.

import { fetchConTiempo } from "./_lib/fetch-con-tiempo.js";
import { spotGratisActivo, spotPorSlug, TOKEN_RE, paginaEnlaceNoValido } from "./_lib/spot-gratis.js";
import { utmDeConsulta, anadirConsulta } from "./_lib/utm.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const CABECERAS_HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };

function redirigir(origen, ruta) {
  return new Response(null, { status: 302, headers: { location: new URL(ruta, origen).toString(), "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

// Lógica con la red inyectable (test/spot-gratis.test.js): { ruta } o { html, status }.
export async function resolverSpotGratis({ env, token, slug, idioma, fetchImpl = fetchConTiempo }) {
  if (!spotGratisActivo(env)) return { ruta: "/" };
  if (!TOKEN_RE.test(String(token || ""))) return { html: paginaEnlaceNoValido(idioma), status: 400 };
  if (!slug) return { ruta: "/?spot_gratis=elegir" };
  const spot = spotPorSlug(slug);
  if (!spot) return { ruta: "/?spot_gratis=elegir" };
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { ruta: "/" };
  try {
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/elegir_spot_gratis_por_token`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_token: token, p_slug: spot.slug }),
    });
    if (!r.ok) {
      console.error(`spot-gratis: HTTP ${r.status}`);
      return { ruta: "/" };
    }
    const res = await r.json();
    if (res?.ok) return { ruta: `/?spot=${encodeURIComponent(spot.slug)}&spot_gratis=elegido` };
    if (res?.motivo === "espera") return { ruta: `/?spot=${encodeURIComponent(spot.slug)}&spot_gratis=espera` };
    return { html: paginaEnlaceNoValido(idioma), status: 400 };
  } catch (e) {
    console.error(`spot-gratis: ${String(e)}`);
    return { ruta: "/" };
  }
}

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const p = url.searchParams;
  const r = await resolverSpotGratis({ env, token: p.get("t"), slug: p.get("s"), idioma: p.get("l") });
  // Los utm del email pasan a la app (medición, 2026-12-24).
  if (r.ruta) return redirigir(url.origin, anadirConsulta(r.ruta, utmDeConsulta(p)));
  return new Response(r.html, { status: r.status, headers: CABECERAS_HTML });
}
