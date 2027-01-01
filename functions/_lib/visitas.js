// functions/_lib/visitas.js
// Contador propio de visitas a las páginas públicas (2026-10-09, captación).
//
// Lo llama functions/_middleware.js en segundo plano (waitUntil) para cada
// GET de una página pública que responde 200. Guarda SOLO un recuento por
// día, tipo de página, fuente y campaña (public.visitas_publicas, vía la
// función contar_visita_publica). Nada más: ni IP, ni navegador, ni URL de
// origen, ni cookies, ni identificador de la persona. Sin terceros.
//
// La fuente sale del utm_source de la URL o, si no hay, del DOMINIO de la
// cabecera Referer; ambas pasan por la misma lista cerrada que
// assets/js/origen.js (test/captacion.test.js comprueba que coinciden).
import { fetchConTiempo } from "./fetch-con-tiempo.js";
import { tieneMarcaSesion } from "./portada-sesion.js";

export const FUENTES = [
  "instagram", "facebook", "google", "bing", "duckduckgo", "ecosia", "yahoo",
  "whatsapp", "telegram", "x", "email", "referido", "invitacion", "directo", "otro",
];
// en_*: páginas de Nueva Zelanda en inglés (/en/spots, /en/tides, /en/species),
// para separar las visitas de NZ en KPIS.md (2026-10-11). Necesitan la
// migración 20261011220000_visitas_en.sql; sin ella, la función las ignora.
// pt_*: páginas de Portugal en portugués (/pt/spots, /pt/mareas, /pt/especies,
// 2026-12-13, embudo de Portugal). Necesitan la migración
// 20261214090000_embudo_portugal.sql; sin ella, la función las ignora.
// vacia: páginas 3D de «Vacía el mar» en es/en/pt (2026-12-18, embudo de los
// reels: 8.190 reproducciones del de Cantabria y solo 16 visitas a /empieza).
// La campaña dice la zona (campanaVacia). Necesita la migración
// 20261218120000_visitas_vacia.sql; sin ella, la función la ignora sin error.
export const PAGINA_VACIA = "vacia";
export const PAGINAS_CONTADAS = ["empieza", "mareas", "spots", "especies", "login", "en_spots", "en_tides", "en_species", "pt_spots", "pt_mareas", "pt_especies", PAGINA_VACIA];

// Prefijos de las páginas de «Vacía el mar» y su marca de mercado en la
// campaña: /vacia-el-mar/cantabria → vacia-cantabria,
// /en/drain-the-sea/kaikoura → vacia-nz-kaikoura (las inglesas son de NZ),
// /pt/esvazia-o-mar/nazare → vacia-pt-nazare. La usan el contador (visita y
// clic en la llamada) y el enlace al alta de la propia página
// (functions/_lib/vacia-el-mar.js), así las tres cifras se cruzan por campaña.
// Desde el espejo de idiomas (2027-01-01) también hay inglesas de zonas de
// España y Portugal: esas llevan «en-» (vacia-en-asturias), no «nz-», para
// que /empieza no les enseñe los precios de Nueva Zelanda.
const PREFIJOS_VACIA = [["/vacia-el-mar/", ""], ["/en/drain-the-sea/", "nz-"], ["/pt/esvazia-o-mar/", "pt-"]];
const SLUGS_VACIA_NZ = ["hauraki-gulf", "kaikoura", "cook-strait"];
export function campanaVacia(pathname) {
  const p = String(pathname || "").replace(/\.html$/, "");
  for (const [pre, mercado] of PREFIJOS_VACIA) {
    if (!p.startsWith(pre)) continue;
    const zona = p.slice(pre.length).toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(zona)) return null;
    return `vacia-${mercado === "nz-" && !SLUGS_VACIA_NZ.includes(zona) ? "en-" : mercado}${zona}`;
  }
  return null;
}

const ALIAS = {
  ig: "instagram", insta: "instagram", "instagram.com": "instagram",
  fb: "facebook", "facebook.com": "facebook", meta: "facebook",
  wa: "whatsapp", "whatsapp.com": "whatsapp",
  tg: "telegram", twitter: "x", "t.co": "x",
  newsletter: "email", correo: "email", mail: "email",
  amigo: "referido", ref: "referido",
};

// Visitas internas (2026-10-12): el navegador del administrador lleva la
// cookie cv_interno=1 (la pone index.html al confirmar es_admin()) y no se
// cuenta, para que "directo" refleje solo a usuarios reales.
export const COOKIE_INTERNA = "cv_interno";
export function esVisitaInterna(cookies) {
  return new RegExp(`(?:^|;\\s*)${COOKIE_INTERNA}=1(?:;|$)`).test(String(cookies || ""));
}

// Robots, previsualizaciones de enlaces y comprobaciones propias no cuentan.
// Ampliada el 2026-12-02 (Mikel: «visitas sin robots»): agentes de Google y
// de IA que no dicen «bot» (GoogleOther, Google-InspectionTool,
// Mediapartners-Google, ChatGPT-User, Perplexity-User, Claude-User,
// meta-externalagent), renderizadores (YandexRenderResolver), escáneres y
// librerías HTTP (ZAP, Nuclei, Go, Java, okhttp, axios, Scrapy...), medidores
// de rendimiento (GTmetrix, PageSpeed, WebPageTest) y monitores conocidos.
// Ninguno de estos textos sale en el user-agent de un navegador de verdad
// (test/visitas-sin-robots.test.js lo comprueba con los más comunes).
export const NO_PERSONA = new RegExp([
  "bot", "crawl", "spider", "slurp", "preview", "facebookexternalhit", "whatsapp", "telegram", "discord",
  "curl", "wget", "python", "node-fetch", "undici", "headless", "lighthouse", "pingdom", "uptime", "monitor", "playwright",
  "puppeteer", "selenium", "phantomjs", "googleother", "google-", "mediapartners", "apis-google", "feedfetcher",
  "chatgpt", "openai", "perplexity", "claude-", "anthropic", "meta-external", "yandexrender", "bytespider",
  "ahrefs", "semrush", "screaming frog", "sitebulb", "siteimprove", "dataforseo", "gtmetrix", "pagespeed", "webpagetest", "ptst/",
  "zap", "nuclei", "nikto", "sqlmap", "go-http-client", "java/", "okhttp", "axios", "scrapy", "httpx", "aiohttp", "libwww",
  "cloudflare", "statuscake", "site24x7", "checkly", "datadog", "newrelic", "cypress",
  // Nuestros propios robots (CostaVivaApp, Costaviva-relieve...): todos llevan el nombre.
  "costaviva",
].map((t) => t.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|"), "i");

// Todos los navegadores de verdad (Chrome, Safari, Firefox, Edge, Samsung, los
// navegadores dentro de Instagram o Facebook...) empiezan su user-agent así.
// Un cliente que no lo hace es un programa (2026-12-02).
const NAVEGADOR = /^Mozilla\/5\.0 \(/;
export function esPersona(ua) {
  const t = String(ua || "");
  return NAVEGADOR.test(t) && !NO_PERSONA.test(t);
}

// Solo se cuentan las visitas a la web de verdad (2026-12-02). Las previews
// de Cloudflare Pages (*.pages.dev) usan la misma base de datos que
// producción: las visitas de quien revisa una PR, o de un escáner que la
// recorre, se contaban como «directo».
export const HOSTS_CONTADOS = new Set(["costaviva.org", "www.costaviva.org"]);

export function paginaContada(pathname) {
  const p = String(pathname || "");
  if (p === "/empieza" || p === "/empieza.html") return "empieza";
  if (p === "/login" || p === "/login.html") return "login";
  for (const t of ["mareas", "spots", "especies"]) if (p === `/${t}` || p.startsWith(`/${t}/`)) return t;
  for (const t of ["spots", "tides", "species"]) if (p === `/en/${t}` || p.startsWith(`/en/${t}/`)) return `en_${t}`;
  for (const t of ["spots", "mareas", "especies"]) if (p === `/pt/${t}` || p.startsWith(`/pt/${t}/`)) return `pt_${t}`;
  if (campanaVacia(p)) return PAGINA_VACIA;
  return null;
}

function fuenteDeUtm(texto) {
  const t = String(texto ?? "").trim().toLowerCase();
  if (!t) return null;
  const f = ALIAS[t] || t;
  return FUENTES.includes(f) ? f : "otro";
}

function fuenteDeReferer(referer, hostPropio) {
  let host;
  try { host = new URL(referer).hostname.toLowerCase(); } catch { return "directo"; }
  if (!host || host === hostPropio || host.endsWith(".pages.dev") || host === "costaviva.org") return "interna";
  // Vuelta del propio acceso (2026-12-14): Google (accounts.google.com, al
  // volver de «Continuar con Google») y Supabase (enlace del email) no son
  // una fuente. Antes, las 9 altas con Google del 12-13/12 salían como
  // «google» (buscador) en el embudo.
  if (esVueltaDeAcceso(host)) return "interna";
  const es = (d) => host === d || host.endsWith(`.${d}`);
  if (es("instagram.com")) return "instagram";
  if (es("facebook.com") || es("fb.com") || es("messenger.com")) return "facebook";
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return "google";
  if (es("bing.com")) return "bing";
  if (es("duckduckgo.com")) return "duckduckgo";
  if (es("ecosia.org")) return "ecosia";
  if (es("yahoo.com") || /(^|\.)yahoo\.[a-z.]+$/.test(host)) return "yahoo";
  if (es("whatsapp.com") || es("wa.me")) return "whatsapp";
  if (es("t.me") || es("telegram.org")) return "telegram";
  if (es("t.co") || es("x.com") || es("twitter.com")) return "x";
  return "otro";
}

// Hosts por los que pasa el propio acceso: misma lista que
// assets/js/origen.js (test/embudo-alta.test.js comprueba que coinciden).
export function esVueltaDeAcceso(host) {
  const h = String(host || "").toLowerCase();
  return h === "accounts.google.com" || h.endsWith(".supabase.co");
}

function campanaValida(texto) {
  const t = String(texto ?? "").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,59}$/.test(t) ? t : null;
}

// Decide si esta petición se cuenta y con qué datos. Devuelve null si no.
// `respuesta` solo necesita status y content-type.
export function visitaAContar(request, respuesta) {
  if (request.method !== "GET") return null;
  if (!respuesta || respuesta.status !== 200) return null;
  if (!(respuesta.headers.get("content-type") || "").includes("text/html")) return null;
  const h = request.headers;
  if (!esPersona(h.get("user-agent"))) return null;
  if (esVisitaInterna(h.get("cookie"))) return null;
  // Precargas del navegador: no son visitas.
  if (/prefetch|prerender/i.test(h.get("sec-purpose") || h.get("purpose") || "")) return null;
  const url = new URL(request.url);
  const pagina = paginaContada(url.pathname);
  if (!pagina) return null;
  const q = url.searchParams;
  let fuente = /^[A-HJ-NP-Z2-9]{8}$/.test(String(q.get("ref") || "").toUpperCase()) ? "referido" : fuenteDeUtm(q.get("utm_source"));
  if (!fuente) {
    fuente = fuenteDeReferer(h.get("referer") || "", url.hostname);
    // Navegar dentro de la propia web no es una visita nueva.
    if (fuente === "interna") return null;
  }
  // «Vacía el mar»: casi nadie llega con utm (en Instagram el enlace del pie
  // no se puede pulsar; se teclea el del cierre del reel): sin campaña, la de
  // la zona, para saber qué página trae la gente.
  const campana = campanaValida(q.get("utm_campaign")) || (pagina === PAGINA_VACIA ? campanaVacia(url.pathname) : null);
  return { p_pagina: pagina, p_fuente: fuente, p_campana: campana };
}

// Manda el recuento a Supabase. Nunca lanza: un contador caído no puede
// romper una página.
export async function contarVisita(datos, { url, anonKey, fetchImpl = fetchConTiempo }) {
  try {
    const r = await fetchImpl(`${url}/rest/v1/rpc/contar_visita_publica`, {
      method: "POST",
      headers: { apikey: anonKey, "content-type": "application/json" },
      body: JSON.stringify(datos),
    });
    if (!r.ok && r.status !== 404) console.warn(`contar_visita_publica HTTP ${r.status}`);
  } catch (e) {
    console.warn("contar_visita_publica falló:", e?.message || e);
  }
}

// Primer contacto de quien llega a una página pública desde fuera
// (2026-10-09): el botón "Empieza gratis" de /mareas, /spots y /especies
// lleva a /login?alta=1; aquí se le añaden la fuente y el tipo de página
// como UTM para que login.html sepa de dónde vino (si no, solo vería que
// llega desde costaviva.org). Solo valores de las listas cerradas. La
// respuesta pasa a "private": la copia con UTM no debe guardarse en una
// caché compartida para otra persona.
const MEDIO_DE = {
  google: "organico", bing: "organico", duckduckgo: "organico", ecosia: "organico", yahoo: "organico",
  instagram: "social", facebook: "social", whatsapp: "social", telegram: "social", x: "social",
  email: "email", referido: "referido", invitacion: "email",
};
// 2026-12-14 (medida nz-mareas-clics): también las páginas /en/ y /pt/
// (antes su botón llegaba a /login sin decir de dónde venía la persona) y
// los botones a /empieza (las de NZ en inglés llevan ahí, con su
// utm_campaign): se le añaden la fuente y el medio, y la campaña de la
// visita solo si el enlace no trae la suya.
const PAGINAS_CON_ORIGEN = ["mareas", "spots", "especies", "en_spots", "en_tides", "en_species", "pt_spots", "pt_mareas", "pt_especies"];
const esCta = (href) => href.startsWith("/login?alta=1") || href.startsWith("/empieza?") || href === "/empieza";
export function hrefConOrigen(href, visita) {
  if (!visita || !href || !esCta(href)) return href;
  if (visita.p_fuente === "directo" || !PAGINAS_CON_ORIGEN.includes(visita.p_pagina)) return href;
  if (/[?&]utm_source=/.test(href)) return href;
  const medio = MEDIO_DE[visita.p_fuente] || "otro";
  const conCampana = /[?&]utm_campaign=/.test(href);
  const campana = visita.p_campana || `web-${visita.p_pagina}`;
  const sep = href.includes("?") ? "&" : "?";
  return `${href}${sep}utm_source=${visita.p_fuente}&utm_medium=${medio}${conCampana ? "" : `&utm_campaign=${campana}`}`;
}

export function conOrigenEnCta(respuesta, visita, Rewriter) {
  if (!visita || visita.p_fuente === "directo" || !PAGINAS_CON_ORIGEN.includes(visita.p_pagina)) return respuesta;
  const reescribir = { element(el) { el.setAttribute("href", hrefConOrigen(el.getAttribute("href"), visita)); } };
  const reescrita = new Rewriter()
    .on('a[href^="/login?alta=1"]', reescribir)
    .on('a[href^="/empieza"]', reescribir)
    .transform(respuesta);
  const headers = new Headers(reescrita.headers);
  const cc = headers.get("cache-control");
  if (cc) headers.set("cache-control", cc.replace(/\bpublic\b/, "private"));
  return new Response(reescrita.body, { status: reescrita.status, statusText: reescrita.statusText, headers });
}

// ---------------------------------------------------------------------------
// Solo navegadores de verdad (2026-11-20, Mikel: «sí» a no contar robots).
// Antes se contaba cada GET en el servidor y los robots que se hacen pasar
// por un navegador normal inflaban "directo" (picos de 500-1.100 «visitas»
// el día que se publican páginas nuevas). Ahora el middleware solo añade a
// la página un <script> propio (assets/js/visita.js) y la visita se cuenta
// cuando ese script se ejecuta en un navegador (los robots que no ejecutan
// JavaScript no cuentan; los navegadores automatizados tampoco:
// navigator.webdriver). El script manda solo la ruta y el document.referrer
// a /contar-visita, que los pasa por EXACTAMENTE la misma decisión de
// siempre (visitaAContar): mismas listas cerradas, nada de la persona.
// ¿Lleva el script del contador? Toda página contada (GET, 200, HTML), la
// cuente o no el servidor (al navegar dentro de la web no la cuenta). Sirve
// para los pasos del embudo (2026-11-26).
export function conContador(request, respuesta) {
  if (request.method !== "GET" || !respuesta || respuesta.status !== 200) return false;
  if (!(respuesta.headers.get("content-type") || "").includes("text/html")) return false;
  return !!paginaContada(new URL(request.url).pathname);
}

export const SCRIPT_VISITA = '<script src="/assets/js/visita.js" defer></script>';

export function conScriptVisita(respuesta, Rewriter) {
  return new Rewriter()
    .on("body", { element(el) { el.append(SCRIPT_VISITA, { html: true }); } })
    .transform(respuesta);
}

// Cuerpo de la baliza ({ ruta, referer }) -> datos a contar, o null.
// Solo desde nuestra propia web (cabecera Origin) y con la misma lógica que
// una visita servida.
//
// Además (2026-12-02): solo en costaviva.org (no en las previews), nunca una
// baliza de una página precargada en segundo plano (Sec-Purpose: prerender;
// visita.js ya espera a que se vea) y, en las visitas, nunca la de un
// navegador con la marca de sesión de la app (cv_sesion=1: ya tiene cuenta,
// no es alguien que llega de fuera; p. ej. quien abre /login a diario).
export function balizaContable(request) {
  const url = new URL(request.url);
  if (!HOSTS_CONTADOS.has(url.hostname)) return false;
  if ((request.headers.get("origin") || "") !== url.origin) return false;
  if (/prefetch|prerender/i.test(request.headers.get("sec-purpose") || request.headers.get("purpose") || "")) return false;
  return true;
}

export function visitaDeBaliza(cuerpo, request) {
  const url = new URL(request.url);
  if (!balizaContable(request)) return null;
  if (cuerpo?.paso !== undefined) return pasoDeBaliza(cuerpo, request, url);
  if (tieneMarcaSesion(request.headers.get("cookie") || "")) return null;
  const ruta = String(cuerpo?.ruta || "");
  if (!ruta.startsWith("/") || ruta.startsWith("//") || ruta.length > 600) return null;
  const referer = String(cuerpo?.referer || "").slice(0, 600);
  const cabeceras = { "user-agent": request.headers.get("user-agent") || "", cookie: request.headers.get("cookie") || "" };
  if (referer) cabeceras.referer = referer;
  let pedida;
  try { pedida = new Request(new URL(ruta, url.origin), { headers: cabeceras }); } catch { return null; }
  return visitaAContar(pedida, { status: 200, headers: new Headers({ "content-type": "text/html" }) });
}

// ---------------------------------------------------------------------------
// Pasos del embudo (2026-11-26, Mikel: «haz todo»): del 21 al 26/11 hubo ~45
// visitas desde buscadores, 9 llegaron al alta y 0 se dieron de alta, sin
// saber dónde se pierden. Tres pasos, contados igual que las visitas (mismas
// listas cerradas, sin nada de la persona):
//   paso_cta      clic en «Empieza gratis» de una página pública; campaña =
//                 tipo de página (spots, mareas, en_spots...); fuente = de
//                 dónde llegó a esa página.
//   paso_alta     empieza a escribir el email en el alta (login.html).
//   paso_alta_ok  envía el alta (le llega el email de confirmación).
// Necesitan la migración 20261126230000_visitas_pasos.sql; sin ella, la
// función los ignora sin error.
//
// Alta más corta (2026-12-10, Mikel: «sí, hazlo todo»): en un mes ~190
// visitas de Google y redes llegaron a /empieza o /login y NINGUNA mandó el
// email. Cuatro pasos más, para ver en qué punto exacto se van:
//   paso_alta_vista   se ve el formulario del alta (login.html).
//   paso_alta_error   el envío del email del alta falla (CAPTCHA, límite...).
//   paso_alta_google  pulsa «Continuar con Google» en el alta.
//   paso_alta_enlace  vuelve del enlace del email con la cuenta recién creada.
// (paso_alta_ok sigue siendo «email del alta enviado bien».) Necesitan la
// migración 20261210120000_visitas_pasos_alta.sql (PR aparte, pendiente del
// sí de Mikel); sin ella, contar_visita_publica los ignora sin error.
export const PASOS = {
  cta: "paso_cta", alta: "paso_alta", alta_ok: "paso_alta_ok",
  alta_vista: "paso_alta_vista", alta_error: "paso_alta_error",
  alta_google: "paso_alta_google", alta_enlace: "paso_alta_enlace",
};

function pasoDeBaliza(cuerpo, request, url) {
  const pagina = Object.hasOwn(PASOS, String(cuerpo.paso)) ? PASOS[cuerpo.paso] : null;
  if (!pagina) return null;
  if (!esPersona(request.headers.get("user-agent"))) return null;
  if (esVisitaInterna(request.headers.get("cookie") || "")) return null;
  const ruta = String(cuerpo?.ruta || "");
  if (!ruta.startsWith("/") || ruta.startsWith("//") || ruta.length > 600) return null;
  let r;
  try { r = new URL(ruta, url.origin); } catch { return null; }
  const q = r.searchParams;
  // Primer contacto (2026-12-10): en el alta, login.html manda la fuente y
  // la campaña que origen.js guardó al llegar (o las del metadato de la
  // cuenta al volver del enlace, que puede abrirse en otro navegador y sin
  // UTM). Solo valores de las listas cerradas; si no valen, se ignoran.
  const origen = cuerpo.paso !== "cta" && cuerpo?.origen && typeof cuerpo.origen === "object" ? cuerpo.origen : null;
  const fuenteOrigen = origen && FUENTES.includes(origen.fuente) ? origen.fuente : null;
  let fuente = fuenteOrigen || (/^[A-HJ-NP-Z2-9]{8}$/.test(String(q.get("ref") || "").toUpperCase()) ? "referido" : fuenteDeUtm(q.get("utm_source")));
  if (!fuente) {
    fuente = fuenteDeReferer(String(cuerpo?.referer || "").slice(0, 600), url.hostname);
    if (fuente === "interna") fuente = "directo";
  }
  // Clic en la llamada: la campaña es el tipo de página; en «Vacía el mar»,
  // la zona (vacia-cantabria...), para cruzarla con su visita y su /empieza.
  const campana = cuerpo.paso === "cta" ? (campanaVacia(r.pathname) || paginaContada(r.pathname))
    : fuenteOrigen ? campanaValida(origen.campana) : campanaValida(q.get("utm_campaign"));
  return { p_pagina: pagina, p_fuente: fuente, p_campana: campana || null };
}
