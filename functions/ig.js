// /ig — enlace corto de la biografía de Instagram (2026-12-13, Mikel: el
// enlace largo con utm se veía feo en el perfil). Redirige a /empieza con la
// campaña «bio» para medir las altas que vienen de ahí.
export function onRequest(ctx) {
  const destino = new URL("/empieza?utm_source=instagram&utm_medium=social&utm_campaign=bio", ctx.request.url);
  return Response.redirect(destino.toString(), 302);
}
