// /nz — enlace corto de la biografía de Instagram de Nueva Zelanda
// (@costaviva.nz, 2026-12-13). Como /ig (functions/ig.js), pero a /empieza
// en INGLÉS (?lang=en: el idioma lo fija el enlace, no el móvil) y con la
// campaña «bio-nz» para medir las altas que vienen de esa cuenta.
export const DESTINO_NZ = "/empieza?lang=en&utm_source=instagram&utm_medium=social&utm_campaign=bio-nz";
export function onRequest(ctx) {
  return Response.redirect(new URL(DESTINO_NZ, ctx.request.url).toString(), 302);
}
