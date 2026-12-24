// functions/_middleware.js
// Cloudflare Pages sirve TODO lo que hay en el árbol de git, incluidos los
// directorios que empiezan por punto. Este middleware decide qué se sirve.
//
// Desde el 2026-09-25 usa una lista BLANCA (ver functions/_lib/rutas-publicas.js
// para la lista y el razonamiento completo). Antes era una lista negra, y
// falló tres veces: CLAUDE.md y functions/ (2026-09-13), scripts/
// (2026-09-18) y .github/workflows/ (2026-09-25). Siempre el mismo patrón —
// se añade un fichero nuevo y nadie se acuerda de bloquearlo.
//
// La diferencia real no es cuánto bloquea cada enfoque, sino CÓMO FALLA
// cada uno cuando se te olvida algo: con lista negra, el olvido expone
// información en silencio y puede tardar meses en descubrirse; con lista
// blanca, el olvido rompe una página y se nota en la siguiente prueba.
//
// Patrón tomado de Pólizas.ai, que migró a esto el 2026-09-10 tras haber
// servido sin querer un JSON con datos reales de usuarios.
//
// SI AÑADES UNA PÁGINA, UN ENDPOINT O UNA CARPETA DE ASSETS: tiene que
// entrar en rutas-publicas.js o devolverá 404. Es deliberado.
//
// Además, a toda respuesta HTML le pone la CSP con nonce (abajo, conformidad
// W6, 2026-10-07). Fail-closed: si falla, 500, nunca HTML sin CSP.
import { esRutaPermitida } from "./_lib/rutas-publicas.js";
import { decisionIndexacion } from "./_lib/seo/indexacion.js";
import { htmlNoEncontradaGeneral } from "./_lib/seo/base.js";
import { visitaAContar, conContador, conOrigenEnCta, conScriptVisita } from "./_lib/visitas.js";
import { ORIGENES_IFRAME_NZ } from "../assets/js/camaras-nz.js";
import { ORIGEN_IFRAME_WINDY } from "../assets/js/camaras-externas.js";
import { conClaveLinz } from "./_lib/linz-basemaps.js";
import { redireccionPortada } from "./_lib/portada-sesion.js";
import { sitemapConFechaDelDia } from "./_lib/seo/sitemap.js";
import { decisionUS, conNoindexUS } from "./_lib/us/oculto-us.js";

export async function onRequest(context) {
  const { request, next } = context;
  const { pathname } = new URL(request.url);
  if (!esRutaPermitida(pathname)) return respuestaNoEncontrada(HTMLRewriter);
  // EE. UU. (Florida, 2026-12-24, OCULTO): interruptor USA_ACTIVO y
  // noindex/nofollow en todas sus rutas (_lib/us/oculto-us.js).
  const us = decisionUS(request.url, context.env);
  if (us.noEncontrada) return conNoindexUS(respuestaNoEncontrada(HTMLRewriter));
  if (us.redirigir) return new Response(null, { status: 302, headers: { Location: us.redirigir, "cache-control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  // Un solo dominio para los buscadores (2026-10-08): http -> https y el
  // alias fishnow-59u.pages.dev -> costaviva.org con 301; previews y
  // páginas privadas con X-Robots-Tag: noindex. Ver _lib/seo/indexacion.js.
  const seo = decisionIndexacion(request.url, request.method);
  if (seo.redirigir) return Response.redirect(seo.redirigir, 301);
  // Portada sin sesión → /login sin mandar los 446 KB de index.html
  // (2026-11-23, PageSpeed). Ver _lib/portada-sesion.js.
  const aLogin = redireccionPortada(request);
  if (aLogin) return new Response(null, { status: 302, headers: { Location: aLogin, "cache-control": "no-store" } });
  let original = await next();
  // sitemap.xml con el lastmod de hoy en las páginas que cambian cada día
  // (2026-12-02, _lib/seo/sitemap.js). Si falla, el fichero tal cual.
  if (pathname === "/sitemap.xml") {
    try {
      original = await sitemapDelDia(original);
    } catch { /* el del repo */ }
  }
  // Contador propio de visitas a páginas públicas (2026-10-09): un recuento
  // agregado por día/página/fuente, en segundo plano y sin datos de la
  // persona (ver _lib/visitas.js). Nunca retrasa ni rompe la respuesta.
  try {
    // Desde el 2026-11-20 no se cuenta aquí: se añade el script que la cuenta
    // al cargarse en un navegador (functions/contar-visita.js), para que no
    // cuenten los robots que se hacen pasar por navegadores.
    const visita = visitaAContar(request, original);
    if (visita) original = conOrigenEnCta(original, visita, HTMLRewriter);
    // Desde el 2026-11-26 el script va en toda página contada, también al
    // navegar dentro de la web: el servidor sigue sin contar esa visita,
    // pero así se miden los pasos del embudo (clic en la llamada, alta).
    if (visita || conContador(request, original)) original = conScriptVisita(original, HTMLRewriter);
  } catch { /* el contador nunca rompe la página */ }
  // Clave de LINZ Basemaps (satélite en NZ) desde la variable de Cloudflare
  // Pages, nunca desde el repo (_lib/linz-basemaps.js). Si falla, sin clave.
  try {
    original = conClaveLinz(original, { clave: context.env?.LINZ_BASEMAPS_KEY, pathname, Rewriter: HTMLRewriter });
  } catch { /* sin clave: el mapa sigue como antes */ }
  const respuesta = aplicarCsp(original, HTMLRewriter);
  if (us.us) return conNoindexUS(respuesta);
  return seo.noindex ? conNoindex(respuesta) : respuesta;
}

// Sin ETag ni Last-Modified: los del fichero estático no cambian de un día a
// otro y un 304 dejaría al buscador con el lastmod de ayer.
export async function sitemapDelDia(respuesta, fecha) {
  if (respuesta.status !== 200) return respuesta;
  const headers = new Headers(respuesta.headers);
  headers.delete("etag");
  headers.delete("last-modified");
  headers.delete("content-length");
  headers.set("cache-control", "public, max-age=3600");
  return new Response(sitemapConFechaDelDia(await respuesta.text(), fecha), { status: 200, headers });
}

// 404 con enlaces útiles (2026-10-08), noindex y con la CSP de siempre.
export function respuestaNoEncontrada(Rewriter) {
  const respuesta = new Response(htmlNoEncontradaGeneral(), {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
  return aplicarCsp(respuesta, Rewriter);
}

export function conNoindex(respuesta) {
  const headers = new Headers(respuesta.headers);
  headers.set("X-Robots-Tag", "noindex");
  return new Response(respuesta.body, { status: respuesta.status, statusText: respuesta.statusText, headers });
}

// ---------------------------------------------------------------------------
// Content-Security-Policy con nonce por petición (Mikel1972/comun,
// estandares/web-y-despliegue.md W6). Adaptado de Pólizas.ai
// (su functions/_middleware.js), con tres diferencias deliberadas:
//
// 1. El nonce va en TODOS los <script>, no solo en los inline. Usamos
//    'strict-dynamic', y con él los navegadores modernos ignoran la lista de
//    hosts y 'self': un <script src> sin nonce no cargaría. A cambio, lo que
//    carga un script con nonce (Turnstile, los módulos de esm.sh que importa
//    el <script type="module">, el worker de hls.js) hereda la confianza sin
//    tener que listar cada origen.
// 2. Fail-closed: si preparar la reescritura falla, 500 en vez de servir el
//    HTML sin CSP. La cabecera se fija ANTES de que salga el primer byte, así
//    que un error a mitad del streaming corta la respuesta, pero lo que haya
//    llegado al navegador ya lleva la CSP.
// 3. connect-src, img-src y media-src admiten https: entero. Las webcams
//    (HLS y JPG) vienen de hosts muy variados y el robot de webcams añade
//    hosts nuevos sin tocar este fichero (streamlock.net, sXXX.ipcamlive.com,
//    que además cambia de servidor sin aviso). Una lista cerrada rompería una
//    cámara cada vez que cambie un host. Lo que protege de verdad frente a un
//    XSS es script-src, que sí es estricto.
//
// SI AÑADES UN <script>: no hace falta nada, el middleware le pone el nonce.
// Lo que NO funciona con esta CSP: atributos on*="..." en el HTML (ni en
// cadenas que se metan con innerHTML), URLs javascript: y eval(). Usa
// addEventListener.

// URL y clave publicable de Supabase: un solo sitio, ../assets/js/supabase-publica.js.
// La clave es pública por diseño (va en todas las páginas). Aquí solo se
// usa para contar_visita_publica(), que suma 1 a un recuento agregado.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../assets/js/supabase-publica.js";
export { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };

export function generarNonce() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function construirCsp(nonce) {
  return [
    "default-src 'self'",
    // https: solo lo usan navegadores sin soporte de 'strict-dynamic' (los
    // que sí lo soportan lo ignoran). Nunca 'unsafe-inline' (W6).
    `script-src 'nonce-${nonce}' 'strict-dynamic' https:`,
    // Los estilos inline (atributos style= y <style>) sí pueden quedarse:
    // el estándar solo prohíbe 'unsafe-inline' en scripts.
    "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
    // Letras propias en /assets/fonts (2026-10-08): ya no se usa Google
    // Fonts en ninguna página, así que fuera fonts.googleapis.com y
    // fonts.gstatic.com.
    "font-src 'self'",
    // Teselas raster (EMODnet, EUMETSAT, natural_earth de OpenFreeMap), iconos
    // de Leaflet, fotos firmadas de Supabase Storage, snapshots de webcams.
    "img-src 'self' data: blob: https:",
    // Vídeo de portada (self) y HLS de webcams: hls.js usa MediaSource
    // (blob:); Safari reproduce el .m3u8 directamente desde el host remoto.
    "media-src 'self' blob: https:",
    // fetch/XHR: Supabase (REST, auth, storage y realtime por wss), el mapa
    // base vectorial (estilo, teselas, letras y sprites de
    // tiles.openfreemap.org, pedidos desde el worker de MapLibre),
    // RainViewer, EUMETSAT, playlists y segmentos HLS, beacon de Cloudflare.
    // Datos meteorológicos: el navegador pide a /meteo/<api> ('self',
    // functions/meteo/[api].js), nunca a las fuentes directamente.
    `connect-src 'self' https: ${SUPABASE_URL.replace("https://", "wss://")}`,
    // hls.js y MapLibre GL (mapa base, 2026-10-08) arrancan su worker desde
    // un blob:.
    "worker-src 'self' blob:",
    // Turnstile (login.html) y los iframes oficiales de cámaras de NZ cuyo
    // dueño tiene el interruptor puesto (CoroLive, NZ_EMBED_AUTORIZADO en
    // assets/js/camaras-nz.js, 2026-10-11): si se apaga, sale de aquí solo.
    ["frame-src https://challenges.cloudflare.com", ...ORIGENES_IFRAME_NZ, ORIGEN_IFRAME_WINDY].join(" "),
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

// Devuelve la respuesta con CSP y nonce en cada <script>, o la misma
// respuesta si no es HTML. `Rewriter` es el HTMLRewriter de Cloudflare; se
// pasa como parámetro para poder probarlo en Node (test/csp.test.js). Pages
// solo usa los exports onRequest*; los demás exports son para el test.
export function aplicarCsp(response, Rewriter) {
  const tipo = response.headers.get("content-type") || "";
  if (!tipo.toLowerCase().includes("text/html")) return response;

  try {
    const nonce = generarNonce();
    const reescrita = new Rewriter()
      .on("script", {
        element(el) {
          el.setAttribute("nonce", nonce);
        },
      })
      .transform(response);

    const headers = new Headers(reescrita.headers);
    headers.set("Content-Security-Policy", construirCsp(nonce));
    // Sin ETag: con él, el navegador revalida, recibe un 304 y reutiliza la
    // página de antes con el nonce de antes. Cada carga, nonce nuevo.
    headers.delete("etag");
    headers.delete("content-length");
    return new Response(reescrita.body, {
      status: reescrita.status,
      statusText: reescrita.statusText,
      headers,
    });
  } catch (err) {
    console.error("CSP: no se pudo reescribir el HTML, se devuelve 500", err);
    return new Response("Error interno", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
}
