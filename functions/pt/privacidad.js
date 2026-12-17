// functions/pt/privacidad.js — la privacidad en portugués vivió aquí del
// 2026-11-20 al 2026-12-17; ahora es /pt/privacidade (enlaces-legales.js).
// 301 para los enlaces viejos (emails, buscadores). Sin CPU: solo redirige.
import { RUTAS_LEGALES_ANTIGUAS } from "../_lib/enlaces-legales.js";
export function onRequest(context) {
  return Response.redirect(new URL(RUTAS_LEGALES_ANTIGUAS["/pt/privacidad"], context.request.url).toString(), 301);
}
