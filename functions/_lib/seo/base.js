// functions/_lib/seo/base.js
// Piezas comunes de las páginas públicas e indexables (2026-10-08, pedido
// de Mikel: "Costaviva no tiene visibilidad en buscadores; empieza el SEO").
// HTML generado en el servidor, sin JavaScript, sin IA y sin coste: lo que
// cambia cada hora (condiciones de hoy) sale de /prevision y /meteo/*, que
// ya tienen caché en el edge, y la página entera se guarda 30 min en la
// Cache API (`conCache`).
//
// Lo usan functions/spots/** y functions/especies/**. Las páginas de
// functions/mareas/** (2026-09-19) siguen con su propio HTML: las toca el
// robot de SEO y no hay que romperle el terreno.

import { CSS_PUBLICO } from "./estilos.js";
import { tituloAUnPaso } from "./titulos-a-un-paso.js";
import { tituloGscDic } from "./titulos-gsc-dic.js";
import { cintaBfHtml, CSS_CINTA_BF } from "../black-friday.js";
import { IDIOMAS_SEO, rutaIdioma, enlacesHreflang } from "./idiomas.js";
import { fetchConTiempo } from "../fetch-con-tiempo.js";
import { conMasBuscado } from "./mas-buscado.js";
import { enlacesLegales } from "../enlaces-legales.js";

export const DOMINIO = "https://costaviva.org";
// Rendimiento (2026-10-08, PageSpeed móvil de /spots/bakio: 87, "solicitudes
// que bloquean el renderizado, 1,9 s"): nada bloquea el pintado. El CSS
// (costaviva.css + publico.css) va en línea (estilos.js, generado por
// scripts/seo/generar-estilos.mjs) y las letras son propias (/assets/fonts,
// sin Google Fonts). Se precargan los dos ficheros "latin", los que usa
// cualquier página en español; latin-ext solo se baja si hace falta.
export const FUENTES_PRECARGA = ["/assets/fonts/Atkinson-400-latin.woff2", "/assets/fonts/Fraunces-latin.woff2"];
// Imágenes para compartir (1200x630, sin IA): una por sección y una por
// región, hechas con scripts/seo/generar-imagenes.py (assets/og/*.jpg).
export const IMAGEN_OG = `${DOMINIO}/assets/og/costaviva.jpg`;
export const imagenOg = (nombre) => `${DOMINIO}/assets/og/${nombre}.jpg`;
export const imagenOgRegion = (region) => imagenOg(region ? `region-${region.slug}` : "spots");
// Caché de las páginas con datos de hoy (spot) y de las fijas (especies,
// índices). /prevision se refresca cada 30 min: no tiene sentido ir más fresco.
export const TTL_CON_DATOS_S = 1800;
export const TTL_FIJA_S = 3600;
// Si /prevision tarda más que esto (sin caché tarda ~9 s), la página sale sin
// "condiciones de hoy" y se guarda poco tiempo: mejor una página rápida que
// un rastreador esperando.
export const ESPERA_MAX_DATOS_MS = 4000;
export const TTL_SIN_DATOS_S = 300;

// Título para buscadores sin « | Costaviva» al final (2026-11-23, Mikel:
// «quítalo»). Bing avisaba de títulos largos (73-93 caracteres, recomienda
// ~70) y cortaba justo la marca; Google ya enseña el nombre de la web encima
// del resultado. Solo en <title>: og:title, twitter:title y JSON-LD la
// conservan. Si no queda nada delante, se deja como está.
// Cloudflare Web Analytics en las páginas públicas (2026-11-23, Mikel:
// métricas casi en tiempo real sin Google Analytics). El mismo beacon que ya
// llevan index.html y login.html: sin cookies (no hace falta aviso), ~6 KB,
// gratis. El nonce de la CSP se lo pone el middleware.
export const BEACON_CF = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "d398d313ac4e4524a1b89af3c9ad6fda"}'></script>`;

export function tituloBuscador(titulo) {
  const t = String(titulo ?? "");
  const sin = t.replace(/\s*\|\s*Costaviva\s*$/, "");
  return sin.trim() ? acortarTitulo(sin) : t;
}

// Títulos de más de TITULO_MAX caracteres (2026-11-26, Bing Webmaster: 781
// páginas con «Título demasiado largo»; avisa por encima de ~70). Se recorta
// SOLO la cola, por este orden, hasta que quepa; el principio (lo que se
// busca: «Pesca en X», «Mareas hoy en X») no se toca:
//   1. quitar el último elemento de la lista tras «: » («a, b, c y d» →
//      «a, b» → «a»);
//   2. quitar la cola entera tras el último «: »;
//   3. quitar paréntesis del final («(Nueva Zelanda)», «(Stewart Island)»);
//   4. cortar por la última palabra que quepa.
export const TITULO_MAX = 70;
export function acortarTitulo(titulo, max = TITULO_MAX) {
  let t = String(titulo ?? "").trim();
  if (t.length <= max) return t;
  const dos = t.lastIndexOf(": ");
  if (dos > 0) {
    const cabeza = t.slice(0, dos);
    const partes = t.slice(dos + 2).split(", ");
    while (partes.length > 1) {
      partes.pop();
      const c = `${cabeza}: ${partes.join(", ")}`;
      if (c.length <= max) return c;
    }
    t = cabeza;
    if (t.length <= max) return t;
  }
  while (/\s*\([^()]*\)\s*$/.test(t) && t.length > max) t = t.replace(/\s*\([^()]*\)\s*$/, "");
  // Paréntesis en medio (antes de «, NZ»): se quita el último.
  while (t.length > max && /\s*\([^()]*\)/.test(t)) {
    const i = t.lastIndexOf(" (");
    const j = t.indexOf(")", i);
    if (i < 0 || j < 0) break;
    t = (t.slice(0, i) + t.slice(j + 1)).replace(/\s{2,}/g, " ").trim();
  }
  if (t.length <= max) return t;
  const corte = t.slice(0, max + 1).lastIndexOf(" ");
  return t.slice(0, corte > 20 ? corte : max).replace(/[\s,:;·–-]+$/, "");
}

export function esc(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// JSON-LD seguro dentro de <script>: sin "</script>" posible.
export function jsonLd(datos) {
  return `<script type="application/ld+json">${JSON.stringify(datos).replace(/</g, "\\u003c")}</script>`;
}

export function migasJsonLd(migas) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: migas.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: m.nombre, item: `${DOMINIO}${m.ruta}` })),
  };
}

export function migasHtml(migas, idioma = "es") {
  const etiqueta = { en: "Breadcrumb", pt: "Navegação estrutural" }[idioma] || "Migas de pan";
  // «Atrás» (2026-11-20, Mikel: «siempre tiene que haber una de atrás») a la
  // página de arriba en las migas. En la primera no: llevaría al mapa y ya
  // está el botón «🗺️ Mapa» de la cabecera (Mikel: «es redundante»).
  const arriba = migas.length > 1 ? migas[migas.length - 2] : null;
  const atras = { en: "Back", pt: "Voltar" }[idioma] || "Atrás";
  const volver = arriba ? `<p class="volver"><a href="${esc(arriba.ruta)}">← ${atras}: ${esc(arriba.nombre)}</a></p>` : "";
  return `${volver}<nav class="migas" aria-label="${etiqueta}"><ol>${migas
    .map((m, i) => (i === migas.length - 1 ? `<li aria-current="page">${esc(m.nombre)}</li>` : `<li><a href="${esc(m.ruta)}">${esc(m.nombre)}</a></li>`))
    .join("")}</ol></nav>`;
}

const LOGO = `<svg class="marca-logo" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle class="marca-fondo" cx="20" cy="20" r="19"/><path class="marca-pez" d="M9 17c4-6.5 14-6.5 19 0-5 6.5-15 6.5-19 0z"/><path class="marca-pez" d="M27.5 17l6-4.5v9z"/><circle class="marca-ojo" cx="13.5" cy="16" r="1.4"/><path class="marca-ola" d="M5 28c3.5-3.2 6.5-3.2 10 0s6.5 3.2 10 0 6.5-3.2 10 0"/></svg>`;

// Precios que enseñan las llamadas a la app (los mismos en todos los idiomas).
export const PRECIO_MES = "3,99 €";
export const PRECIO_ANO = "34,99 €";
// Nueva Zelanda paga en NZD (zona "nz" de precios-zonas.json, ×1,40 manual;
// CLAUDE.md «Cobro: precios por zonas»: regional 11,99 / 97,99 NZD). Las
// páginas de NZ decían euros (2026-11-28).
export const PRECIO_NZ = { mes: "11,99 NZD", ano: "97,99 NZD", mesEn: "NZ$11.99", anoEn: "NZ$97.99" };

// Llamada a la app en portugués (páginas /pt/, 2026-10-11).
export function ctaPt(titulo = "Experimente a Costaviva 14 dias grátis", precios = { mes: PRECIO_MES, ano: PRECIO_ANO }) {
  return `<section class="cta" aria-label="Experimente a Costaviva">
  <p class="cta-titulo">${esc(titulo)}</p>
  <ul class="cta-lista">
    <li>Índice de pesca hora a hora e a melhor janela do dia</li>
    <li>Alarmes de condições e SOS com a sua localização</li>
    <li>Diário de pesca com os dados do momento de cada captura</li>
    <li>Grupos privados para partilhar pesqueiros e saídas</li>
  </ul>
  <a class="cta-boton" href="/login?alta=1">Comece grátis →</a>
  <p class="cta-sub">Sem cartão. Depois, ${precios.mes}/mês ou ${precios.ano}/ano.</p>
</section>`;
}

// Llamada corta, arriba, junto al dato de hoy (2026-11-26, embudo): la de
// abajo queda tras la tabla de especies y casi nadie llega. Mismo destino.
const TEXTO_CTA_ARRIBA = {
  es: { spot: "Mira el índice de pesca de hoy en este spot · gratis 14 días →", marea: "Mira a qué hora se pesca mejor hoy con esta marea · gratis 14 días →" },
  en: { spot: "See today's fishing score for this spot · free for 14 days →", marea: "See the best time to fish today with this tide · free for 14 days →" },
  pt: { spot: "Veja o índice de pesca de hoje neste pesqueiro · grátis 14 dias →", marea: "Veja a melhor hora para pescar hoje com esta maré · grátis 14 dias →" },
};
// `href`: las páginas de NZ en inglés llevan a /empieza?lang=en (2026-12-14).
export function ctaArriba(idioma = "es", tipo = "spot", href = "/login?alta=1") {
  const t = (TEXTO_CTA_ARRIBA[idioma] || TEXTO_CTA_ARRIBA.es)[tipo] || TEXTO_CTA_ARRIBA.es.spot;
  return `<p class="cta-arriba"><a class="cta-boton" href="${esc(href)}">${esc(t)}</a></p>`;
}

// Llamada a la app: siempre a /login?alta=1 (mismo destino que /mareas).
export function cta(titulo = "Prueba Costaviva 14 días gratis", precios = { mes: PRECIO_MES, ano: PRECIO_ANO }) {
  return `<section class="cta" aria-label="Prueba Costaviva">
  <p class="cta-titulo">${esc(titulo)}</p>
  <ul class="cta-lista">
    <li>Índice de pesca hora a hora y la mejor ventana del día</li>
    <li>Alarmas de condiciones y SOS con tu ubicación</li>
    <li>Diario de pesca con los datos del momento de cada captura</li>
    <li>Grupos privados para compartir spots y salidas</li>
  </ul>
  <a class="cta-boton" href="/login?alta=1">Empieza gratis →</a>
  <p class="cta-sub">Sin tarjeta. Después, ${precios.mes}/mes o ${precios.ano}/año.</p>
</section>`;
}

// Selector de idioma (2026-11-28, Mikel: «todo en los tres idiomas… que te
// deje seleccionar cambiar el idioma»): enlaces a la misma página en los
// otros idiomas que existen (los mismos del hreflang). Sin redirigir por IP:
// Google rastrea desde EE. UU. y dejaría de ver las páginas en español y
// portugués. El aviso «¿Prefieres…?» lo pone assets/js/idioma-sugerido.js.
const NOMBRE_IDIOMA = { es: "Español", en: "English", pt: "Português" };
const ETIQUETA_SELECTOR = { es: "Idioma", en: "Language", pt: "Idioma" };
export function selectorIdioma(ruta, idioma, alternos) {
  const otros = (alternos || []).filter((l) => l !== idioma && NOMBRE_IDIOMA[l]);
  if (!ruta || !otros.length) return "";
  return `<nav class="nav-publica selector-idioma" aria-label="${ETIQUETA_SELECTOR[idioma] || "Idioma"}">${otros.map((l) => `<a href="${esc(rutaIdioma(ruta, l))}" hreflang="${l}" lang="${l}">🌐 ${NOMBRE_IDIOMA[l]}</a>`).join("")}</nav>`;
}
export const SCRIPT_IDIOMA = '<script src="/assets/js/idioma-sugerido.js" defer></script>';

// Cabecera y pie de las páginas en inglés (Nueva Zelanda, 2026-10-11): las
// secciones /en/spots, /en/tides y /en/species, y en el pie los créditos de
// la región (`pie`, lo pone paginas-en.js: Open-Meteo, LINZ, DOC...).
function CABECERA_PIE_EN(cuerpo, pie, selector = "") {
  return `<header class="cabecera-publica">
  <a class="enlace-marca" href="/en/spots" aria-label="Costaviva, home">${LOGO}<span class="logotipo">Costaviva</span></a>
  <nav class="nav-publica" aria-label="Sections">
    <a href="/">🗺️ Map</a><a href="/en/spots">Spots</a><a href="/en/species">Species</a><a href="/en/tides">Tides</a><a href="/en/aprende">Learn</a>
  </nav>${selector}
</header>
<main class="contenido">
${cuerpo}
</main>
<footer class="pie-publico">
  <p><a href="/en/spots">Fishing spots</a> · <a href="/en/species">Species</a> · <a href="/en/tides">Tides today</a> · <a href="/en/aprende">Learn to fish</a> · ${enlacesLegales("en")} · <a href="/login">Log in</a></p>
  ${pie ? `<p class="nota">${pie}</p>` : ""}
</footer>`;
}

// Cabecera y pie de las páginas en portugués (Portugal, 2026-10-11).
function CABECERA_PIE_PT(cuerpo, selector = "") {
  return `<header class="cabecera-publica">
  <a class="enlace-marca" href="/pt/spots/region/portugal" aria-label="Costaviva, início">${LOGO}<span class="logotipo">Costaviva</span></a>
  <nav class="nav-publica" aria-label="Secções">
    <a href="/">🗺️ Mapa</a><a href="/pt/spots/region/portugal">Pesqueiros</a><a href="/pt/especies">Espécies</a><a href="/pt/mareas/region/portugal">Marés</a><a href="/pt/aprende">Aprender</a>
  </nav>${selector}
</header>
<main class="contenido">
${cuerpo}
</main>
<footer class="pie-publico">
  <p><a href="/pt/spots/region/portugal">Pesqueiros em Portugal</a> · <a href="/pt/especies">Espécies</a> · <a href="/pt/mareas/region/portugal">Marés de hoje</a> · <a href="/pt/aprende">Aprender a pescar</a> · <a href="/spots" lang="es">España (español)</a> · ${enlacesLegales("pt")} · <a href="/login">Entrar</a></p>
  <p class="nota">Dados do tempo: MET Norway (CC BY 4.0). Dados do mar: Generated using E.U. Copernicus Marine Service Information. Profundidade: EMODnet Bathymetry (CC BY 4.0). Tipo de fundo: EMODnet Seabed Habitats (CC BY 4.0) e © contribuidores do OpenStreetMap (ODbL). Orientativo: não serve para navegar. Tamanhos mínimos e defesos orientativos: prevalece a norma em vigor publicada no Diário da República.</p>
</footer>`;
}

// Documento completo. `ruta` es la canónica (sin dominio).
// idioma/alternos: mecanismo de /en/ (idiomas.js), apagado: con los valores
// por defecto el HTML es el de siempre.
export function documento({ titulo, descripcion, ruta, cuerpo, ld = [], ogTipo = "website", noindex = false, imagen = IMAGEN_OG, imagenAlt = "Costaviva: condiciones de pesca en tiempo real", idioma = "es", alternos = ["es"], pie = "" }) {
  const cfg = IDIOMAS_SEO[idioma] || IDIOMAS_SEO.es;
  // Título y descripción propios de las páginas «a un paso» (desde el 9/12;
  // functions/_lib/seo/titulos-a-un-paso.js) y de las de titulos-gsc-dic.js
  // (desde el 24/12; no comparten ninguna página).
  const rutaPub = rutaIdioma(ruta, idioma);
  const propio = noindex ? null : (tituloAUnPaso(rutaPub) || tituloGscDic(rutaPub));
  if (propio) { titulo = propio.titulo; if (propio.descripcion) descripcion = propio.descripcion; }
  const url = `${DOMINIO}${rutaIdioma(ruta, idioma)}`;
  const hreflang = noindex ? "" : enlacesHreflang(ruta, DOMINIO, alternos);
  // Cinta del Black Friday (solo en sus fechas). No en las noindex: la 404
  // se copia en /404.html y no puede depender del día.
  const cinta = noindex ? "" : cintaBfHtml(idioma);
  const selector = noindex ? "" : selectorIdioma(ruta, idioma, alternos);
  return `<!doctype html>
<html lang="${cfg.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(tituloBuscador(titulo))}</title>
<meta name="description" content="${esc(descripcion)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(url)}">`}
${hreflang ? `${hreflang}\n` : ""}<meta property="og:type" content="${ogTipo}">
<meta property="og:site_name" content="Costaviva">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:image" content="${esc(imagen)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imagenAlt)}">
<meta property="og:locale" content="${cfg.ogLocale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(descripcion)}">
<meta name="twitter:image" content="${esc(imagen)}">
<meta name="twitter:image:alt" content="${esc(imagenAlt)}">
<meta name="theme-color" content="#0F2A8F">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/iconos/apple-touch-icon.png">
<link rel="manifest" href="/manifest.json">
${FUENTES_PRECARGA.map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join("\n")}
<style>${CSS_PUBLICO}</style>${cinta ? `\n<style>${CSS_CINTA_BF}</style>` : ""}
${ld.map(jsonLd).join("\n")}
</head>
<body class="publica">
${cinta}${idioma === "en" ? CABECERA_PIE_EN(cuerpo, pie, selector) : idioma === "pt" ? CABECERA_PIE_PT(cuerpo, selector) : `<header class="cabecera-publica">
  <a class="enlace-marca" href="/" aria-label="Costaviva, inicio">${LOGO}<span class="logotipo">Costaviva</span></a>
  <nav class="nav-publica" aria-label="Secciones">
    <a href="/">🗺️ Mapa</a><a href="/spots">Spots</a><a href="/especies">Especies</a><a href="/mareas">Mareas</a><a href="/aprende">Aprende</a>
  </nav>${selector}
</header>
<main class="contenido">
${cuerpo}
</main>
<footer class="pie-publico">
  <p><a href="/spots">Spots de pesca</a> · <a href="/especies">Especies</a> · <a href="/mareas">Mareas hoy</a> · <a href="/aprende">Aprende a pescar</a> · <a href="/en/spots" lang="en">New Zealand (English)</a> · <a href="/pt/spots/region/portugal" lang="pt-PT">Portugal (português)</a> · ${enlacesLegales("es")} · <a href="/login">Entrar</a></p>
  <p class="nota">Datos de tiempo: MET Norway (CC BY 4.0). Datos de mar: Generated using E.U. Copernicus Marine Service Information. Profundidad: EMODnet Bathymetry (CC BY 4.0). Tipo de fondo: EMODnet Seabed Habitats (CC BY 4.0) y © colaboradores de OpenStreetMap (ODbL). Orientativo: no sirve para navegar. Tallas y vedas orientativas: manda la norma vigente publicada en el boletín oficial.</p>
</footer>`}
${selector ? SCRIPT_IDIOMA : ""}
${BEACON_CF}
</body>
</html>`;
}

export function respuestaHtml(html, { status = 200, ttl = TTL_FIJA_S, noindex = false } = {}) {
  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": `public, max-age=${ttl}` };
  if (noindex) headers["x-robots-tag"] = "noindex";
  return new Response(html, { status, headers });
}

// Página 404 de verdad (status 404 y noindex), con enlaces útiles.
export function html404({ que = "página", volver = "/spots", volverTexto = "Ver todos los spots" } = {}) {
  // Páginas en portugués (/pt/...): la 404 en portugués.
  if (volver.startsWith("/pt/")) {
    const html = documento({
      titulo: "Página não encontrada | Costaviva",
      descripcion: "Esta página não existe na Costaviva.",
      ruta: volver.slice(3),
      noindex: true,
      idioma: "pt",
      cuerpo: `<h1>Não encontrámos esta página</h1>
<p class="intro">A ligação pode estar mal escrita ou a página pode já não existir.</p>
<p><a class="cta-boton" href="${esc(volver)}">${esc(volverTexto)}</a></p>`,
    });
    return { html, status: 404, ttl: TTL_SIN_DATOS_S, noindex: true };
  }
  // Páginas de Nueva Zelanda (/en/...): la 404 en inglés.
  if (volver.startsWith("/en/")) {
    const html = documento({
      titulo: "Not found | Costaviva",
      descripcion: "This page does not exist on Costaviva.",
      ruta: volver.slice(3),
      noindex: true,
      idioma: "en",
      cuerpo: `<h1>We could not find this page</h1>
<p class="intro">The link may be mistyped or the page may no longer exist.</p>
<p><a class="cta-boton" href="${esc(volver)}">${esc(volverTexto)}</a></p>`,
    });
    return { html, status: 404, ttl: TTL_SIN_DATOS_S, noindex: true };
  }
  const html = documento({
    titulo: `No encontrada | Costaviva`,
    descripcion: `Esta ${que} no existe en Costaviva.`,
    ruta: volver,
    noindex: true,
    cuerpo: `<h1>No encontramos esta ${esc(que)}</h1>
<p class="intro">Puede que el enlace esté mal escrito o que la ${esc(que)} ya no exista.</p>
<p><a class="cta-boton" href="${esc(volver)}">${esc(volverTexto)}</a></p>`,
  });
  return { html, status: 404, ttl: TTL_SIN_DATOS_S, noindex: true };
}
// 404 general del sitio (2026-10-08): la usa el middleware para las rutas
// fuera de la lista blanca y está copiada en /404.html, que Cloudflare Pages
// sirve con status 404 para cualquier fichero que no exista. Sin 404.html,
// Pages trataba el sitio como una SPA y devolvía la portada con 200 (un
// "soft 404" para Google: /assets/no-existe.png daba la app entera).
// scripts/seo/generar-sitemap.mjs reescribe 404.html con esto.
export function htmlNoEncontradaGeneral() {
  return documento({
    titulo: "Página no encontrada | Costaviva",
    descripcion: "Esta página no existe en Costaviva. Mira los spots de pesca, las especies o las mareas de hoy.",
    ruta: "/",
    noindex: true,
    cuerpo: `<h1>No encontramos esta página</h1>
<p class="intro">Puede que el enlace esté mal escrito o que la página ya no exista. Quizá buscabas:</p>
<ul class="chips"><li><a href="/spots">Spots de pesca</a></li><li><a href="/especies">Especies, tallas y vedas</a></li><li><a href="/mareas">Mareas hoy</a></li><li><a href="/">La app de Costaviva</a></li></ul>
${cta()}`,
  });
}

export function pagina404(opciones) {
  const { html, status, ttl, noindex } = html404(opciones);
  return respuestaHtml(html, { status, ttl, noindex });
}

// Redirección 301 de "/spots/" a "/spots" (una sola URL por página).
export function sinBarraFinal(request) {
  const url = new URL(request.url);
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.replace(/\/+$/, "");
    return Response.redirect(url.toString(), 301);
  }
  return null;
}

// JSON estático del propio sitio (assets/datos/...). En Pages, env.ASSETS
// lo sirve sin pasar por las Functions; si no existe (tests), fetch normal.
// Memo por isolate (2026-11-21): los ficheros de assets no cambian dentro de
// un despliegue y especies.json (~0,8 MB) se parseaba en cada petición de
// cada ficha (CPU, cortes 1102). Solo con env.ASSETS (producción); en los
// tests (fetch normal) se pide siempre. Quien lo usa NO debe modificar el
// objeto devuelto (copiar antes: { ...datos }, .slice(), .map()).
const memoJson = new Map();
export function vaciarMemoJson() {
  memoJson.clear();
}
export async function cargarJson(context, ruta) {
  const url = new URL(ruta, context.request.url);
  if (!context.env?.ASSETS) {
    const r = await fetchConTiempo(url);
    if (!r.ok) throw new Error(`${ruta}: HTTP ${r.status}`);
    return r.json();
  }
  let p = memoJson.get(url.pathname);
  if (!p) {
    p = context.env.ASSETS.fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${ruta}: HTTP ${r.status}`);
      return r.json();
    });
    memoJson.set(url.pathname, p);
    p.catch(() => memoJson.delete(url.pathname));
  }
  return p;
}

// Una petición con tiempo máximo; null si falla o tarda. No se aborta: si
// tarda, la página sale sin ese dato pero la petición sigue (waitUntil) y
// deja caliente la caché de /prevision para la siguiente visita.
//
// /prevision (y ?region=nz) pesa ~0,6 MB y cada página de mareas o spots la
// parseaba entera: 5-8 ms de CPU por petición de un plan que corta a los
// 10 ms (aviso de Cloudflare del 2026-12-12, robots rastreando cientos de
// páginas). Ahora se memoriza por isolate MEMO_PREVISION_MS: la previsión
// cambia cada 30 min y la propia /prevision ya se sirve de caché 10 min. Lo
// que se memoriza es el objeto parseado: quien lo usa NO debe modificarlo
// (como cargarJson). Un fallo (null) no se memoriza. Como cargarJson, solo
// con env.ASSETS (producción): en los tests cada petición va a su fetch.
export const MEMO_PREVISION_MS = 5 * 60 * 1000;
const memoPrevision = new Map();
export function vaciarMemoPrevision() {
  memoPrevision.clear();
}
function esPrevision(url) {
  try {
    return new URL(url).pathname === "/prevision";
  } catch {
    return false;
  }
}
export async function pedirConLimite(url, ms = ESPERA_MAX_DATOS_MS, context = null) {
  const memorizar = Boolean(context?.env?.ASSETS) && esPrevision(url);
  const memo = memorizar ? memoPrevision.get(String(url)) : null;
  let peticion;
  if (memo && Date.now() - memo.t < MEMO_PREVISION_MS) {
    peticion = memo.p;
  } else {
    peticion = fetchConTiempo(url)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (memorizar) {
      const entrada = { t: Date.now(), p: peticion };
      memoPrevision.set(String(url), entrada);
      peticion.then((d) => { if (d == null && memoPrevision.get(String(url)) === entrada) memoPrevision.delete(String(url)); });
    }
  }
  context?.waitUntil?.(peticion);
  let t;
  const limite = new Promise((resolve) => { t = setTimeout(() => resolve(null), ms); });
  try {
    return await Promise.race([peticion, limite]);
  } finally {
    clearTimeout(t);
  }
}

// Caché real en el edge (la cabecera cache-control sola no cachea una
// Function, ver functions/prevision.js). `generar` devuelve { html, status,
// ttl }. La clave es la URL sin query: ?utm=... no crea copias.
// `version` (opcional) entra en la clave: si cambian los datos, la caché
// vieja deja de servirse al momento en vez de esperar a que caduque (caso
// real 2026-11-20: /aprende siguió una hora «en preparación» tras publicar
// los sedales, porque la caché de Cloudflare no se borra al desplegar).
//
// Servir la copia vieja y rehacerla detrás (stale-while-revalidate,
// 2026-12-03): la primera visita tras caducar tardaba 2-4 s (regenerar la
// página esperando a /prevision y /meteo, hasta ESPERA_MAX_DATOS_MS) y la
// segunda 0,1-0,2 s. Ahora la copia se guarda `ttl` + VIEJA_MAX y, pasado
// `ttl`, se sirve tal cual (cache-control corto, `x-cv-cache: vieja`) y la
// página se rehace con context.waitUntil, una sola vez por isolate. Las de
// datos de hoy solo se sirven viejas hasta VIEJA_MAX_DATOS_S (como la
// previsión precalculada, que vale hasta 75 min); las fijas, hasta un día.
export const VIEJA_MAX_DATOS_S = 45 * 60;
export const VIEJA_MAX_FIJA_S = 23 * 3600;
export const vidaVieja = (ttl) => (ttl >= TTL_FIJA_S ? VIEJA_MAX_FIJA_S : VIEJA_MAX_DATOS_S);
const regenerando = new Map();

// Edad y ttl de una copia guardada por conCache (null si es de antes del
// 2026-12-03 y no las lleva: se sirve como siempre hasta que caduque).
export function estadoCopia(resp, ahora = Date.now()) {
  const generado = Number(resp?.headers?.get("x-cv-generado"));
  const ttl = Number(resp?.headers?.get("x-cv-ttl"));
  if (!(generado > 0) || !(ttl > 0)) return null;
  const edad = Math.max(0, (ahora - generado) / 1000);
  return { edad, ttl, fresca: edad <= ttl, servible: edad <= ttl + vidaVieja(ttl) };
}

// La copia guardada, con el cache-control que toca para el navegador.
function servirCopia(hit, maxAge, estado) {
  const h = new Headers(hit.headers);
  h.set("cache-control", `public, max-age=${Math.max(60, Math.round(maxAge))}`);
  h.set("x-cv-cache", estado);
  return new Response(hit.body, { status: hit.status, headers: h });
}

export async function conCache(context, generar, version = "") {
  const url = new URL(context.request.url);
  url.search = version ? `?v=${encodeURIComponent(version)}` : "";
  const clave = new Request(url.toString(), { method: "GET" });
  const cache = typeof caches !== "undefined" ? caches.default : null;
  // Genera la página; si sale bien, la guarda (con su hora) y devuelve
  // { resp, guardar } (guardar: la promesa de cache.put, o null).
  const generarYGuardar = async () => {
    const { html, status = 200, ttl = TTL_FIJA_S, noindex = false } = await generar();
    // «Lo más buscado» en los índices y páginas de región (mas-buscado.js).
    const cuerpo = status === 200 ? conMasBuscado(html, url.pathname) : html;
    const resp = respuestaHtml(cuerpo, { status, ttl, noindex });
    resp.headers.set("x-cv-cache", "nueva");
    let guardar = null;
    if (cache && status === 200) {
      const copia = respuestaHtml(cuerpo, { status, ttl: ttl + vidaVieja(ttl), noindex });
      copia.headers.set("x-cv-generado", String(Date.now()));
      copia.headers.set("x-cv-ttl", String(ttl));
      guardar = cache.put(clave, copia);
    }
    return { resp, guardar };
  };
  if (cache) {
    const hit = await cache.match(clave);
    if (hit) {
      const e = estadoCopia(hit);
      if (!e) return hit;
      if (e.fresca) return servirCopia(hit, e.ttl - e.edad, "fresca");
      if (e.servible) {
        if (!regenerando.has(clave.url)) {
          const p = generarYGuardar()
            .then(({ guardar }) => guardar)
            .catch(() => null)
            .finally(() => regenerando.delete(clave.url));
          regenerando.set(clave.url, p);
          context.waitUntil?.(p);
        }
        return servirCopia(hit, 60, "vieja");
      }
    }
  }
  const { resp, guardar } = await generarYGuardar();
  if (guardar) context.waitUntil?.(guardar);
  return resp;
}

// Huella corta de unos datos para usarla como `version` de conCache.
// Memo por objeto (2026-11-21): con cargarJson memorizado, el mismo objeto
// de datos llega en cada petición y su huella (stringify de ~240 KB + hash)
// costaba 3-4 ms aunque la página saliera de la caché.
const memoHuella = new WeakMap();
export function huella(datos) {
  if (Array.isArray(datos)) return datos.map(huellaDe).join(".");
  return huellaDe(datos);
}
function huellaDe(datos) {
  if (datos && typeof datos === "object") {
    let h = memoHuella.get(datos);
    if (!h) { h = huellaTexto(datos); memoHuella.set(datos, h); }
    return h;
  }
  return huellaTexto(datos);
}
function huellaTexto(datos) {
  const t = JSON.stringify(datos);
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return `${t.length.toString(36)}${(h >>> 0).toString(36)}`;
}

// Hora actual de Madrid como "AAAA-MM-DDTHH:00" (formato de Open-Meteo). Solo
// para lo que no es de un spot (el mes de las páginas de especies); el "ahora"
// de un spot va en su zona (carga.js, regiones.js).
// Hora de Madrid a propósito (ver comentario de arriba).
export function ahoraMadridISO(fecha = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(fecha).map((x) => [x.type, x.value])
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:00`;
}

export const fmt1 = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
