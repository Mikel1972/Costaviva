// functions/_lib/mar-bueno-si.js
// Experimento 1 (2026-12-24, Mikel: «Lanza todo»): el botón del final del
// email de bienvenida «¿Te avisamos cuando haya buena mar en tu spot?».
// Lógica pura y páginas (es/en/pt); la red va en functions/mar-bueno-si.js.
// Test: test/mar-bueno-si.test.js.
//
// Enlace: /mar-bueno-si?t=<perfiles.aviso_mar_bueno_token>&l=es|en|pt. El
// token es el UUID aleatorio por perfil del aviso de mar bueno (el mismo de
// su baja): basta para saber de quién es y no se puede adivinar.
//
// CONSENTIMIENTO: abrir el enlace (GET) solo ENSEÑA qué se va a activar y en
// qué spot; se activa únicamente al pulsar «Sí, avisadme» (POST del
// formulario), con el mismo texto que la casilla de «Mi suscripción» (24 h,
// mar tranquilo, como mucho 1 por semana, baja en un clic). Así, ni el
// antivirus del correo que abre los enlaces ni un clic sin querer lo
// encienden.
//
// Spot: su primer favorito fijo; si no tiene, el más cercano a su base a ≤ 40
// km (sugerirSpot, el mismo criterio del spot gratis), que se guarda como
// favorito al aceptar (el aviso solo mira spots_favoritos). Sin ninguno de
// los dos: la página le manda a elegirlo en la app.

import { sugerirSpot, spotPorSlug } from "./spot-gratis.js";
import { idiomaAviso } from "./mar-bueno.js";
import { esc } from "./email.js";

export const ORIGEN = "https://costaviva.org";
export const ORIGEN_EVENTO = "email_bienvenida";

export function enlaceActivarMarBueno(token, idioma = "es", origen = ORIGEN) {
  return `${origen}/mar-bueno-si?t=${encodeURIComponent(token)}&l=${idiomaAviso(idioma)}`;
}

// Qué spot se le propone: { spot, nuevoFavorito } o { spot: null }.
export function spotParaAviso({ favorito_slug = null, base_lat = null, base_lon = null } = {}) {
  const fav = spotPorSlug(favorito_slug);
  if (fav) return { spot: fav, nuevoFavorito: false };
  const cerca = sugerirSpot({ base_lat, base_lon });
  return cerca ? { spot: cerca, nuevoFavorito: true } : { spot: null, nuevoFavorito: false };
}

const T = {
  es: {
    titulo: "Aviso de mar bueno",
    pregunta: (n) => `¿Te avisamos cuando haya buena mar en ${n}?`,
    explica: "Te enviaremos un email cuando en las próximas 24 horas se venga una ventana de mar tranquilo (índice de mar de 80 o más durante al menos 6 horas de luz) en tu spot favorito. Como mucho uno por semana, y cada email trae un enlace para darte de baja en un clic.",
    nuevoFav: (n) => `Guardaremos ${n} como tu spot favorito (el más cercano a tu base). Puedes cambiarlo cuando quieras en el mapa.`,
    si: "Sí, avisadme",
    no: "Más tarde",
    hecho: (n) => `Hecho: te avisaremos cuando haya buena mar en ${n}.`,
    baja: "Puedes apagarlo cuando quieras en «Mi suscripción» o con el enlace de cualquier aviso.",
    ver: (n) => `Ver la previsión de ${n}`,
    ya: (n) => `Ya tienes activado el aviso de mar bueno${n ? ` (${n})` : ""}.`,
    sinSpot: "Primero necesitamos saber dónde pescas: elige tu spot favorito en el mapa y activa el aviso en la bienvenida o en «Mi suscripción».",
    elegir: "Elegir mi spot",
    mal: "Este enlace ha caducado o está incompleto. Puedes activar el aviso en «Mi suscripción».",
    cuenta: "Ir a mi cuenta",
  },
  en: {
    titulo: "Good-sea alert",
    pregunta: (n) => `Shall we tell you when the sea is good at ${n}?`,
    explica: "We'll email you when a calm-sea window is coming in the next 24 hours (sea index of 80 or more for at least 6 daylight hours) at your favourite spot. At most one a week, and every email has a one-click unsubscribe link.",
    nuevoFav: (n) => `We'll save ${n} as your favourite spot (the closest to your base). You can change it any time on the map.`,
    si: "Yes, tell me",
    no: "Maybe later",
    hecho: (n) => `Done: we'll tell you when the sea is good at ${n}.`,
    baja: "You can turn it off any time in \"My subscription\" or with the link in any alert.",
    ver: (n) => `See the forecast for ${n}`,
    ya: (n) => `You already have the good-sea alert on${n ? ` (${n})` : ""}.`,
    sinSpot: "First we need to know where you fish: choose your favourite spot on the map and turn the alert on in the welcome steps or in \"My subscription\".",
    elegir: "Choose my spot",
    mal: "This link has expired or is incomplete. You can turn the alert on in \"My subscription\".",
    cuenta: "Go to my account",
  },
  pt: {
    titulo: "Aviso de mar bom",
    pregunta: (n) => `Avisamos quando houver mar bom em ${n}?`,
    explica: "Enviamos-lhe um email quando nas próximas 24 horas se aproximar uma janela de mar calmo (índice de mar de 80 ou mais durante pelo menos 6 horas de luz) no seu pesqueiro favorito. No máximo um por semana, e cada email traz um link para cancelar num clique.",
    nuevoFav: (n) => `Guardamos ${n} como o seu pesqueiro favorito (o mais perto da sua base). Pode mudá-lo quando quiser no mapa.`,
    si: "Sim, avisem-me",
    no: "Mais tarde",
    hecho: (n) => `Feito: avisamos quando houver mar bom em ${n}.`,
    baja: "Pode desligá-lo quando quiser em «A minha subscrição» ou com o link de qualquer aviso.",
    ver: (n) => `Ver a previsão de ${n}`,
    ya: (n) => `Já tem o aviso de mar bom ativado${n ? ` (${n})` : ""}.`,
    sinSpot: "Primeiro precisamos de saber onde pesca: escolha o seu pesqueiro favorito no mapa e ative o aviso nas boas-vindas ou em «A minha subscrição».",
    elegir: "Escolher o meu pesqueiro",
    mal: "Este link expirou ou está incompleto. Pode ativar o aviso em «A minha subscrição».",
    cuenta: "Ir para a minha conta",
  },
};

const ESTILO = "body{font-family:system-ui,-apple-system,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:32px 16px}"
  + "main{max-width:480px;margin:0 auto}h1{font-size:1.5rem;line-height:1.25;margin:0 0 16px}p{line-height:1.5;margin:0 0 14px}"
  + "a{color:#ffc24b}.nota{color:#b9c6d8;font-size:.92rem}.acciones{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:22px 0}"
  + "button,.boton{display:inline-block;background:#ffc24b;color:#1b1300;border:0;border-radius:999px;padding:14px 24px;font:700 1rem system-ui,sans-serif;text-decoration:none;cursor:pointer}"
  + ".secundario{color:#d6e4f5}";

function pagina(l, cuerpo) {
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(T[l].titulo)}</title>`
    + `<style>${ESTILO}</style></head><body><main><p class="nota">🌊 ${esc(T[l].titulo)} · Costaviva</p>${cuerpo}</main></body></html>`;
}

// Rutas de la app con los utm del email (consulta ya validada).
function rutaApp(slug, consulta) {
  const base = slug ? `/?spot=${encodeURIComponent(slug)}` : "/";
  return consulta ? `${base}${base.includes("?") ? "&" : "?"}${consulta}` : base;
}

// Página del GET: la pregunta con el botón (formulario POST, sin JS).
export function paginaPregunta({ idioma, token, spot, nuevoFavorito, consulta = "" }) {
  const l = idiomaAviso(idioma);
  const t = T[l];
  return pagina(l, `<h1>${esc(t.pregunta(spot.nombre))}</h1>`
    + `<p>${esc(t.explica)}</p>`
    + (nuevoFavorito ? `<p class="nota">${esc(t.nuevoFav(spot.nombre))}</p>` : "")
    + `<form method="post" action="/mar-bueno-si${consulta ? `?${esc(consulta)}` : ""}" class="acciones">`
    + `<input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="s" value="${esc(spot.slug)}"><input type="hidden" name="l" value="${l}">`
    + `<button type="submit">${esc(t.si)}</button>`
    + `<a class="secundario" href="${esc(rutaApp(null, consulta))}">${esc(t.no)}</a></form>`);
}

export function paginaHecho({ idioma, spot, consulta = "" }) {
  const l = idiomaAviso(idioma);
  const t = T[l];
  return pagina(l, `<h1>✅ ${esc(t.hecho(spot.nombre))}</h1><p class="nota">${esc(t.baja)}</p>`
    + `<p class="acciones"><a class="boton" href="${esc(rutaApp(spot.slug, consulta))}">${esc(t.ver(spot.nombre))}</a></p>`);
}

export function paginaYaActivo({ idioma, spot = null, consulta = "" }) {
  const l = idiomaAviso(idioma);
  const t = T[l];
  return pagina(l, `<h1>✅ ${esc(t.ya(spot?.nombre))}</h1><p class="nota">${esc(t.baja)}</p>`
    + `<p class="acciones"><a class="boton" href="${esc(rutaApp(spot?.slug, consulta))}">${esc(spot ? t.ver(spot.nombre) : "Costaviva")}</a></p>`);
}

export function paginaSinSpot({ idioma, consulta = "" }) {
  const l = idiomaAviso(idioma);
  const t = T[l];
  return pagina(l, `<h1>${esc(t.titulo)}</h1><p>${esc(t.sinSpot)}</p>`
    + `<p class="acciones"><a class="boton" href="${esc(rutaApp(null, consulta))}">${esc(t.elegir)}</a></p>`);
}

export function paginaNoValido(idioma) {
  const l = idiomaAviso(idioma);
  const t = T[l];
  return pagina(l, `<h1>${esc(t.titulo)}</h1><p>${esc(t.mal)}</p><p><a href="/suscripcion#mar-bueno">${esc(t.cuenta)}</a></p>`);
}
