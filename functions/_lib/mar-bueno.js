// functions/_lib/mar-bueno.js
// Aviso de «mar bueno» (2026-12-01, CLAUDE.md "Aviso de mar bueno"). Lógica
// pura, sin red ni IA: la usa functions/avisar-mar-bueno.js y la prueba
// test/mar-bueno.test.js.
//
// «Mar bueno» = en las próximas 24 h de /prevision (los 8 bloques de 3 h de
// la previsión precalculada) hay al menos 2 bloques SEGUIDOS de día (empiezan
// entre las 6:00 y las 18:00, hora del spot) con el índice de mar de 80 o
// más. Es el mismo índice de mar de la app (assets/js/indice-mar.js; 0 = no
// salgas, 100 = perfecta) y el mismo corte que pinta el spot en verde,
// «perfecta» (nivelMar() de assets/js/nivel-indice.js; Mikel, 23/12: «80 o
// más»). Hasta el 2026-12-23, índice viejo (al revés) < 34. 2 bloques = una
// ventana de al menos 6 h de luz.

import { zonaDeSpot } from "../../assets/js/regiones.js";
import "../../assets/js/indice-mar.js";

export const UMBRAL_INDICE_MAR = 80; // ≥ 80 = «perfecta» (verde) en la app
export const MIN_BLOQUES_SEGUIDOS = 2; // 2 bloques de 3 h = 6 h
export const HORA_LUZ_DESDE = 6; // bloques que empiezan de 6:00...
export const HORA_LUZ_HASTA = 18; // ...a 18:00 (hora local del spot)
export const DIAS_ENTRE_AVISOS = 7; // como mucho 1 email por semana
export const MAX_SPOTS_EMAIL = 3;
export const ENLACE_APP = "https://costaviva.org/";
export const ENLACE_CUENTA = "https://costaviva.org/suscripcion#mar-bueno";
// «El mar de tu finde» (2026-12-24): el email del aviso lo ofrece.
export const ENLACE_FINDE = "https://costaviva.org/suscripcion#finde";
const DIA_MS = 24 * 60 * 60 * 1000;

// Interruptor global (Cloudflare Pages): solo el texto "true" lo enciende.
export function avisoMarBuenoActivo(env) {
  return env?.AVISO_MAR_BUENO_ACTIVO === "true";
}

// ¿Puede recibir otro aviso? (la base de datos lo vuelve a comprobar al
// reservar; esto es la misma regla en JS, con test).
export function puedeAvisar(ultimoEn, ahora = Date.now()) {
  if (!ultimoEn) return true;
  const t = Date.parse(ultimoEn);
  return !Number.isFinite(t) || ahora - t >= DIAS_ENTRE_AVISOS * DIA_MS;
}

// Índice de mar de un bloque de /prevision: assets/js/indice-mar.js, la
// misma fórmula que el mapa (sin copia). null sin ola o viento.
export function indiceMarBloque(b) {
  if (!b || !Array.isArray(b.altura) || !Number.isFinite(b.altura[0]) || !Number.isFinite(b.altura[1]) || !Number.isFinite(b.viento)) return null;
  return globalThis.IndiceMar.desdeBloque(b);
}

function horaLocal(horaISO) {
  const h = Number(String(horaISO || "").slice(11, 13));
  return Number.isFinite(h) ? h : null;
}
function minutosISO(horaISO) {
  const t = Date.parse(`${String(horaISO).slice(0, 16)}:00Z`);
  return Number.isFinite(t) ? t / 60000 : NaN;
}
function esBueno(b) {
  const h = horaLocal(b?.horaISO);
  if (h === null || h < HORA_LUZ_DESDE || h > HORA_LUZ_HASTA) return false;
  const i = indiceMarBloque(b);
  return i !== null && i >= UMBRAL_INDICE_MAR;
}

// La ventana de mar bueno más larga (la primera si empatan) de un spot de
// /prevision, o null. Los bloques tienen que ir seguidos de 3 en 3 horas.
export function ventanaMarBueno(spotPrev) {
  if (!spotPrev || spotPrev.error || !Array.isArray(spotPrev.bloques)) return null;
  const bloques = spotPrev.bloques.slice(0, 8);
  let mejor = null;
  let racha = [];
  const cerrar = () => {
    if (racha.length >= MIN_BLOQUES_SEGUIDOS && (!mejor || racha.length > mejor.length)) mejor = racha;
    racha = [];
  };
  for (const b of bloques) {
    if (!esBueno(b)) { cerrar(); continue; }
    const previo = racha[racha.length - 1];
    if (previo && minutosISO(b.horaISO) - minutosISO(previo.horaISO) !== 180) cerrar();
    racha.push(b);
  }
  cerrar();
  if (!mejor) return null;
  const ultimo = mejor[mejor.length - 1];
  const finMin = minutosISO(ultimo.horaISO) + 180;
  const fin = new Date(finMin * 60000).toISOString().slice(0, 16);
  return {
    desde: mejor[0].horaISO.slice(0, 16),
    hasta: fin,
    bloques: mejor.length,
    olaMax: Math.max(...mejor.map((b) => b.altura[1])),
    vientoMax: Math.max(...mejor.map((b) => b.viento)),
    // El peor bloque de la ventana (el índice más bajo).
    indiceMin: Math.min(...mejor.map(indiceMarBloque)),
  };
}

// Spots favoritos (slugs, en el orden en que los marcó) con mar bueno según
// la previsión. Como mucho MAX_SPOTS_EMAIL.
export function spotsConMarBueno(slugs, prevision) {
  const porSlug = new Map((prevision?.spots || []).map((s) => [s.slug, s]));
  const out = [];
  for (const slug of slugs || []) {
    const s = porSlug.get(slug);
    const v = ventanaMarBueno(s);
    if (v) out.push({ slug, nombre: s.nombre || slug, zona: s.zona || zonaDeSpot(s), ventana: v });
    if (out.length >= MAX_SPOTS_EMAIL) break;
  }
  return out;
}

export function idiomaAviso(idioma) {
  return idioma === "en" || idioma === "pt" ? idioma : "es";
}

export function enlaceBaja(token, idioma = "es", origen = "https://costaviva.org") {
  return `${origen}/baja-mar-bueno?t=${encodeURIComponent(token)}&l=${idiomaAviso(idioma)}`;
}

const LOCALE = { es: "es-ES", en: "en-GB", pt: "pt-PT" };
function fechaLocal(ms, zona) {
  // YYYY-MM-DD del instante en la zona del spot.
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
function diaTexto(desdeISO, zona, idioma, ahora) {
  const dia = desdeISO.slice(0, 10);
  const hoy = fechaLocal(ahora, zona);
  const manana = fechaLocal(ahora + DIA_MS, zona);
  if (dia === hoy) return { es: "hoy", en: "today", pt: "hoje" }[idioma];
  const nombre = new Date(`${dia}T12:00:00Z`).toLocaleDateString(LOCALE[idioma], { weekday: "long", day: "numeric", timeZone: "UTC" });
  if (dia === manana) return `${{ es: "mañana", en: "tomorrow", pt: "amanhã" }[idioma]} (${nombre})`;
  return nombre;
}
const hhmm = (iso) => `${Number(iso.slice(11, 13))}:${iso.slice(14, 16)}`;
const num = (x, idioma) => (idioma === "en" ? String(Math.round(x * 10) / 10) : String(Math.round(x * 10) / 10).replace(".", ","));

// Email en texto plano, es/en/pt. Dice por qué lo recibe y cómo darse de
// baja en un clic (LSSI: es un aviso que la persona pidió).
export function emailMarBueno(spots, { idioma = "es", token, ahora = Date.now() } = {}) {
  const l = idiomaAviso(idioma);
  const T = {
    es: {
      asunto: (n) => `🌊 Mar bueno en ${n}`,
      hola: "Hola,",
      intro: "Se viene una buena ventana de mar tranquilo en tu spot favorito:",
      linea: (s, d, a, b, ola, vto) => `- ${s}: ${d}, de ${a} a ${b} (ola hasta ${ola} m, viento hasta ${vto} km/h)`,
      ver: "Mira la previsión hora a hora en la app:",
      por: "Te llega este email porque activaste «Avísame por email cuando el mar esté bueno en mi spot favorito» en tu cuenta de Costaviva. Como mucho te enviamos uno por semana. Es una previsión: confirma siempre las condiciones antes de salir.",
      baja: "Para no recibir más estos avisos (un clic):",
      gracias: "¡Buena pesca!",
      finde: "¿Quieres además «El mar de tu finde» cada jueves, por email o en el móvil? Actívalo en tu cuenta:",
    },
    en: {
      asunto: (n) => `🌊 Good sea at ${n}`,
      hola: "Hi,",
      intro: "A good calm-sea window is coming up at your favourite spot:",
      linea: (s, d, a, b, ola, vto) => `- ${s}: ${d}, from ${a} to ${b} (waves up to ${ola} m, wind up to ${vto} km/h)`,
      ver: "See the hour-by-hour forecast in the app:",
      por: "You are getting this email because you turned on \"Email me when the sea is good at my favourite spot\" in your Costaviva account. We send at most one a week. It is a forecast: always check the conditions before you go out.",
      baja: "To stop these alerts (one click):",
      gracias: "Tight lines!",
      finde: "Want \"Your weekend sea\" every Thursday too, by email or on your phone? Turn it on in your account:",
    },
    pt: {
      asunto: (n) => `🌊 Mar bom em ${n}`,
      hola: "Olá,",
      intro: "Aproxima-se uma boa janela de mar calmo no seu pesqueiro favorito:",
      linea: (s, d, a, b, ola, vto) => `- ${s}: ${d}, das ${a} às ${b} (ondulação até ${ola} m, vento até ${vto} km/h)`,
      ver: "Veja a previsão hora a hora na app:",
      por: "Recebe este email porque ativou «Avise-me por email quando o mar estiver bom no meu pesqueiro favorito» na sua conta Costaviva. Enviamos no máximo um por semana. É uma previsão: confirme sempre as condições antes de sair.",
      baja: "Para deixar de receber estes avisos (um clique):",
      gracias: "Boa pesca!",
      finde: "Quer também «O mar do seu fim de semana» todas as quintas-feiras, por email ou no telemóvel? Ative-o na sua conta:",
    },
  }[l];
  const lineas = spots.map((s) => T.linea(
    s.nombre, diaTexto(s.ventana.desde, s.zona, l, ahora), hhmm(s.ventana.desde), hhmm(s.ventana.hasta),
    num(s.ventana.olaMax, l), Math.round(s.ventana.vientoMax),
  ));
  const baja = enlaceBaja(token, l);
  return {
    asunto: T.asunto(spots[0].nombre),
    cuerpo: [T.hola, "", T.intro, ...lineas, "", T.ver, ENLACE_APP, "", T.gracias, "", T.finde, ENLACE_FINDE, "", "—", T.por, "", T.baja, baja, ""].join("\n"),
    // RFC 8058: baja en un clic desde el propio cliente de correo.
    cabeceras: { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

// Notificación push del aviso (2026-12-24, la pinta sw.js): el primer spot.
export function pushMarBueno(spots, { idioma = "es", ahora = Date.now() } = {}) {
  const l = idiomaAviso(idioma);
  const s = spots[0];
  const T = {
    es: { t: (n) => `🌊 Mar bueno en ${n}`, c: (d, a, b) => `${d}, de ${a} a ${b}. Mira la previsión hora a hora.` },
    en: { t: (n) => `🌊 Good sea at ${n}`, c: (d, a, b) => `${d}, ${a} to ${b}. See the hour-by-hour forecast.` },
    pt: { t: (n) => `🌊 Mar bom em ${n}`, c: (d, a, b) => `${d}, das ${a} às ${b}. Veja a previsão hora a hora.` },
  }[l];
  const d = diaTexto(s.ventana.desde, s.zona, l, ahora);
  return {
    titulo: T.t(s.nombre),
    cuerpo: T.c(d.charAt(0).toUpperCase() + d.slice(1), hhmm(s.ventana.desde), hhmm(s.ventana.hasta)),
    url: `/?spot=${encodeURIComponent(s.slug)}&utm_source=push&utm_medium=push&utm_campaign=mar_bueno`,
    etiqueta: `mar-bueno-${s.slug}`,
  };
}

// Página que ve quien pulsa el enlace de baja.
export function paginaBaja(ok, idioma = "es") {
  const l = idiomaAviso(idioma);
  const T = {
    es: { t: "Aviso de mar bueno", ok: "Hecho: ya no te enviaremos el aviso de mar bueno.", mal: "Este enlace de baja no es válido. Puedes apagar el aviso en tu cuenta.", vuelve: "Puedes volver a activarlo cuando quieras en tu cuenta.", cuenta: "Ir a mi cuenta" },
    en: { t: "Good-sea alert", ok: "Done: we will not send you the good-sea alert any more.", mal: "This unsubscribe link is not valid. You can turn the alert off in your account.", vuelve: "You can turn it back on at any time in your account.", cuenta: "Go to my account" },
    pt: { t: "Aviso de mar bom", ok: "Feito: já não lhe enviaremos o aviso de mar bom.", mal: "Este link de cancelamento não é válido. Pode desligar o aviso na sua conta.", vuelve: "Pode voltar a ativá-lo quando quiser na sua conta.", cuenta: "Ir para a minha conta" },
  }[l];
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${T.t}</title>`
    + `<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:40px 16px}main{max-width:480px;margin:0 auto}a{color:#ffc24b}</style></head>`
    + `<body><main><h1>🌊 ${T.t}</h1><p>${ok ? T.ok : T.mal}</p>${ok ? `<p>${T.vuelve}</p>` : ""}<p><a href="/suscripcion#mar-bueno">${T.cuenta}</a></p></main></body></html>`;
}

export const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
