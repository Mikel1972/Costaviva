// functions/us/datos.js
// GET /us/datos — especies de Florida con las normas de la FWC (EE. UU.,
// fase 1, 2026-12-24; región OCULTA) para la ficha de especie /us/species.
// Solo un administrador y solo con USA_ACTIVO = "true" en Cloudflare Pages
// (autorizarRegion de functions/_lib/vista-previa.js); a cualquier otro,
// 404 como si no existiera. Nunca se guarda en cachés compartidas.
import { autorizarRegion, noEncontrado } from "../_lib/vista-previa.js";
import { cargarEspeciesUS } from "../_lib/us/prevision-us.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  const auth = await autorizarRegion(request, env, "us");
  if (!auth.ok) return noEncontrado();
  const datos = await cargarEspeciesUS(env, new URL(request.url).origin);
  if (!datos) return noEncontrado();
  return new Response(JSON.stringify(datos), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
