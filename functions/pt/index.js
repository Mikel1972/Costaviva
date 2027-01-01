// functions/pt/index.js — /pt a secas (2026-12-13): enlace corto de la
// biografía de Instagram de Portugal. Como /ig (functions/ig.js), pero a
// /empieza en PORTUGUÉS (?lang=pt: el idioma lo fija el enlace) y con la
// campaña «bio-pt». Antes era un 301 a /pt/spots/region/portugal, que sigue
// enlazado desde todas las páginas /pt/ (menú «Pesqueiros»).
export const DESTINO_PT = "/empieza?lang=pt&utm_source=instagram&utm_medium=social&utm_campaign=bio-pt";
export function onRequest(context) {
  return Response.redirect(new URL(DESTINO_PT, context.request.url).toString(), 302);
}
