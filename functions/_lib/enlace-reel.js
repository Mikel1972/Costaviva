// functions/_lib/enlace-reel.js — enlaces cortos de la página de aterrizaje
// de los reels (2026-12-24): /ig/<especie>[/<zona>] redirige a /empieza con
// la especie, la zona y la campaña del reel (utm_campaign=reel-<especie>[-<zona>]),
// para las historias con enlace, los posts de Facebook y la bio cuando un
// reel la pide. /ig a secas sigue siendo la bio (functions/ig.js). Solo
// slugs: lo que no valga va a la página de siempre.
//
// /ig/<zona> (2026-12-24, Mikel: «por qué índice del sargo si hablamos de
// varios peces en Creus»): si el único tramo es una zona que acepta
// /hoy-especie (región, alias o zona propia como costa-brava), va a
// /empieza?zona=<z>: «Índice de pesca hoy» con la mejor especie del día en la
// zona. Las especies siguen igual.
import { zonaDeParam } from "./seo/hoy-especie.js";

const SLUG = /^[a-z0-9][a-z0-9-]{0,24}$/;
export const DESTINO_BIO = "/empieza?utm_source=instagram&utm_medium=social&utm_campaign=bio";

// La zona de un tramo suelto (/ig/<zona>), tal como se escribió, o null.
export function zonaSuelta(tramo) {
  const t = String(tramo || "").toLowerCase();
  return SLUG.test(t) && zonaDeParam(t) ? t : null;
}

export function destinoReel(especie, zona = null) {
  const e = String(especie || "").toLowerCase();
  const z = zona == null ? null : String(zona).toLowerCase();
  if (!SLUG.test(e) || (z !== null && !SLUG.test(z))) return DESTINO_BIO;
  if (z === null && zonaSuelta(e)) {
    const q = new URLSearchParams({ zona: e, utm_source: "instagram", utm_medium: "social", utm_campaign: `reel-${e}` });
    return `/empieza?${q}`;
  }
  const q = new URLSearchParams({ especie: e });
  if (z) q.set("zona", z);
  q.set("utm_source", "instagram");
  q.set("utm_medium", "social");
  q.set("utm_campaign", ["reel", e, z].filter(Boolean).join("-"));
  return `/empieza?${q}`;
}

export const redirigirReel = (ctx, especie, zona) => Response.redirect(new URL(destinoReel(especie, zona), ctx.request.url).toString(), 302);
