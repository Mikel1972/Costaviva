// functions/en/privacidad.js — la privacidad en inglés vivió aquí del
// 2026-11-20 al 2026-12-17; ahora es /en/privacy (enlaces-legales.js).
// 301 para los enlaces viejos (emails, buscadores). Sin CPU: solo redirige.
import { RUTAS_LEGALES_ANTIGUAS } from "../_lib/enlaces-legales.js";
export function onRequest(context) {
  return Response.redirect(new URL(RUTAS_LEGALES_ANTIGUAS["/en/privacidad"], context.request.url).toString(), 301);
}
