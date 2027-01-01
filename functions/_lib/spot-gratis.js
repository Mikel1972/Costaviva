// functions/_lib/spot-gratis.js
// Plan gratis con un spot (2026-12-24, Mikel: «sí» a las 4 decisiones;
// CLAUDE.md "Plan gratis: tu spot gratis para siempre"). Lógica pura, sin red
// ni IA: textos de los tres emails (es/en/pt), enlaces de un clic y qué spot
// se sugiere. La usan functions/avisar-fin-prueba.js (día 14 y recordatorio
// de los 30 días), functions/spot-gratis-envio-unico.js (envío único, a mano),
// functions/spot-gratis.js y functions/baja-spot-gratis.js. Test:
// test/spot-gratis.test.js.
//
//   día 14       email personal de Mikel (desde 2026-12-26): te regalamos tu
//                spot, gratis para siempre, y ¿qué te ha servido? (responde).
//   envío único  lo mismo a las cuentas que ya estaban en el plan gratis.
//   30 días      UN recordatorio para pasar a Premium, con baja en un clic
//                (LSSI 21.2: cliente con relación previa, producto similar,
//                baja en cada envío; Mikel lo eligió así el 24/12).
//
// Enlace: /spot-gratis?t=<perfiles.spot_gratis_token>&s=<slug>. El token es
// un UUID aleatorio por perfil (como los de mar bueno y consejos de la
// prueba): basta para saber de quién es. El spot no va firmado a propósito:
// cambiarlo solo le da otro spot, que podría elegir igual en la app.

import { SPOTS } from "../prevision.js";
import { htmlDesdeLineas } from "./email-html.js";

export const ORIGEN = "https://costaviva.org";
export const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SLUG_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const DIAS_RECORDATORIO = 30;
export const KM_MAX_SUGERENCIA = 40; // la base más lejos que esto de un spot: no se sugiere ninguno

// Interruptor global (Cloudflare Pages). Desde el 2027-01-03 (nuevo plan
// gratis, Mikel: «sí») está ENCENDIDO por defecto: la migración
// 20261224120000 ya está en producción. Solo SPOT_GRATIS_ACTIVO="false" lo
// apaga (freno de emergencia, con redeploy: trampa 1).
export function spotGratisActivo(env) {
  return String(env?.SPOT_GRATIS_ACTIVO ?? "").trim() !== "false";
}

export function idiomaSpot(idioma) {
  return idioma === "en" || idioma === "pt" ? idioma : "es";
}

export function spotPorSlug(slug, spots = SPOTS) {
  return SLUG_RE.test(String(slug || "")) ? spots.find((s) => s.slug === slug) || null : null;
}

function km(a, b) {
  const r = Math.PI / 180, R = 6371;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Spot que se sugiere en el email: su primer favorito (fijo); si no, el más
// cercano a su base (a ≤ 40 km). Si no, null: el email lleva solo el enlace
// para elegirlo en el mapa.
export function sugerirSpot({ favorito_slug, base_lat, base_lon } = {}, spots = SPOTS) {
  const fav = spotPorSlug(favorito_slug, spots);
  if (fav) return fav;
  if (!Number.isFinite(base_lat) || !Number.isFinite(base_lon)) return null;
  let mejor = null, dMejor = Infinity;
  for (const s of spots) {
    const d = km({ lat: base_lat, lon: base_lon }, s);
    if (d < dMejor) { dMejor = d; mejor = s; }
  }
  return dMejor <= KM_MAX_SUGERENCIA ? mejor : null;
}

export function enlaceElegir(token, slug, idioma = "es", origen = ORIGEN) {
  const s = slug ? `&s=${encodeURIComponent(slug)}` : "";
  return `${origen}/spot-gratis?t=${encodeURIComponent(token)}${s}&l=${idiomaSpot(idioma)}`;
}
export function enlaceBaja(token, idioma = "es", origen = ORIGEN) {
  return `${origen}/baja-spot-gratis?t=${encodeURIComponent(token)}&l=${idiomaSpot(idioma)}`;
}

// Precios del texto de los emails (los de siempre; el inglés, en su moneda).
const PRECIOS = {
  es: "3,99 €/mes o 34,99 €/año, IVA incluido; se cancela cuando quieras",
  en: "prices in your currency, tax included; cancel any time",
  pt: "3,99 €/mês ou 34,99 €/ano, IVA incluído; cancela quando quiser",
};
const SUSCRIPCION = `${ORIGEN}/suscripcion`;
const PLANES = {
  es: `Planes Premium: ${SUSCRIPCION} (${PRECIOS.es})`,
  en: `Premium plans: ${SUSCRIPCION} (${PRECIOS.en})`,
  pt: `Planos Premium: ${SUSCRIPCION} (${PRECIOS.pt})`,
};
const FIRMA = ["— Costaviva", ORIGEN];

const T = {
  es: {
    hola: "Hola,",
    oferta: (spot, elegir, mapa) => [
      "Además, puedes quedarte UN spot con su índice de pesca y su ventana de actividad de hoy y mañana, gratis y para siempre:",
      "",
      ...(spot ? [`👉 Quedarme ${spot.nombre}: ${elegir}`, `Prefiero elegir otro: ${mapa}`] : [`👉 Elegir mi spot gratis: ${mapa}`]),
      "",
      "Es un clic y puedes cambiarlo una vez al mes.",
    ],
    // Envío único a quien no renovó (2026-12-24, estilo de Mikel).
    unico: (o) => ({
      asunto: "¿No quieres seguir gratis, con funciones limitadas, para siempre?",
      cuerpo: [
        "Tu prueba de Costaviva terminó, pero puedes seguir gratis para siempre, con el mapa, las mareas, el índice de mar, el diario de pesca, los grupos, las escamas y tu spot con su índice de pesca de hoy y mañana.",
        "",
        ...o.slice(2),
        "",
        "Tus salidas, capturas, fotos y ubicaciones siguen guardadas.",
        "",
        PLANES.es,
      ],
      pie: (baja) => [
        "Recibes este email porque tu cuenta de Costaviva pasó al plan gratuito al acabar la prueba. Es un envío puntual.",
        `Darme de baja de estos emails: ${baja}`,
      ],
    }),
    recordatorio: (nombre, baja) => ({
      asunto: `Un mes con ${nombre} como tu spot gratis`,
      cuerpo: [
        `Hace un mes elegiste ${nombre} como tu spot gratis en Costaviva. Ahí sigues teniendo, gratis y para siempre, el índice de pesca y la ventana de actividad de hoy y mañana.`,
        "",
        "Si pescas en más sitios, con Premium tienes:",
        "- El índice de pesca en todos los spots y en tus ubicaciones, con 7 días de previsión.",
        "- Las webcams y las capas del mar (temperatura, clorofila, frentes y corriente).",
        "",
        PLANES.es,
        "",
        "Y si te basta con uno, tu spot gratis sigue igual.",
      ],
      pie: [
        "Recibes este email porque elegiste un spot gratis en Costaviva. Es el único recordatorio de este tipo.",
        `Darme de baja de estos emails: ${baja}`,
      ],
    }),
  },
  en: {
    hola: "Hi,",
    oferta: (spot, elegir, mapa) => [
      "You can also keep ONE spot with its fishing score and activity window for today and tomorrow, free forever:",
      "",
      ...(spot ? [`👉 Keep ${spot.nombre}: ${elegir}`, `I'd rather choose another: ${mapa}`] : [`👉 Choose my free spot: ${mapa}`]),
      "",
      "It takes one click and you can change it once a month.",
    ],
    unico: (o) => ({
      asunto: "Want to keep using Costaviva for free, with limited features, forever?",
      cuerpo: [
        "Your Costaviva trial has ended, but you can keep using it for free, forever, with the map, tides, the sea index, the fishing log, groups, scales and your own spot with its fishing score for today and tomorrow.",
        "",
        ...o.slice(2),
        "",
        "Your trips, catches, photos and spots are saved.",
        "",
        PLANES.en,
      ],
      pie: (baja) => [
        "You are getting this email because your Costaviva account moved to the free plan when your trial ended. It is a one-off email.",
        `Unsubscribe from these emails: ${baja}`,
      ],
    }),
    recordatorio: (nombre, baja) => ({
      asunto: `One month with ${nombre} as your free spot`,
      cuerpo: [
        `A month ago you chose ${nombre} as your free spot on Costaviva. You still have its fishing score and activity window for today and tomorrow there, free forever.`,
        "",
        "If you fish in more places, Premium gives you:",
        "- The fishing score in every spot and in your own locations, with 7-day forecasts.",
        "- The cameras and the sea layers (temperature, chlorophyll, fronts and currents).",
        "",
        PLANES.en,
        "",
        "And if one is enough for you, your free spot stays as it is.",
      ],
      pie: [
        "You are getting this email because you chose a free spot on Costaviva. It is the only reminder of this kind.",
        `Unsubscribe from these emails: ${baja}`,
      ],
    }),
  },
  pt: {
    hola: "Olá,",
    oferta: (spot, elegir, mapa) => [
      "Pode ainda ficar com UM pesqueiro com o índice de pesca e a janela de atividade de hoje e amanhã, grátis e para sempre:",
      "",
      ...(spot ? [`👉 Ficar com ${spot.nombre}: ${elegir}`, `Prefiro escolher outro: ${mapa}`] : [`👉 Escolher o meu pesqueiro grátis: ${mapa}`]),
      "",
      "É um clique e pode mudá-lo uma vez por mês.",
    ],
    unico: (o) => ({
      asunto: "Não quer continuar grátis, com funcionalidades limitadas, para sempre?",
      cuerpo: [
        "A sua experiência da Costaviva terminou, mas pode continuar grátis para sempre, com o mapa, as marés, o índice de mar, o diário de pesca, os grupos, as escamas e o seu pesqueiro com o índice de pesca de hoje e amanhã.",
        "",
        ...o.slice(2),
        "",
        "As suas saídas, capturas, fotografias e locais continuam guardados.",
        "",
        PLANES.pt,
      ],
      pie: (baja) => [
        "Recebe este email porque a sua conta da Costaviva passou para o plano grátis no fim da experiência. É um envio pontual.",
        `Cancelar a receção destes emails: ${baja}`,
      ],
    }),
    recordatorio: (nombre, baja) => ({
      asunto: `Um mês com ${nombre} como o seu pesqueiro grátis`,
      cuerpo: [
        `Há um mês escolheu ${nombre} como o seu pesqueiro grátis na Costaviva. Aí continua a ter, grátis e para sempre, o índice de pesca e a janela de atividade de hoje e amanhã.`,
        "",
        "Se pesca em mais sítios, com o Premium tem:",
        "- O índice de pesca em todos os pesqueiros e nos seus locais, com 7 dias de previsão.",
        "- As câmaras e as camadas do mar (temperatura, clorofila, frentes e corrente).",
        "",
        PLANES.pt,
        "",
        "E se um lhe chega, o seu pesqueiro grátis continua igual.",
      ],
      pie: [
        "Recebe este email porque escolheu um pesqueiro grátis na Costaviva. É o único lembrete deste tipo.",
        `Cancelar a receção destes emails: ${baja}`,
      ],
    }),
  },
};

// Email del día 14, versión personal de Mikel (2026-12-26, Mikel: «sí» a
// cambiarlo y a reenviarlo a quien recibió el anterior). Sale desde
// REMITENTE_PERSONAL con respuesta a datos@ (le pide su opinión), en
// positivo (nada de «ha terminado» en el asunto) y con baja en un clic. El
// enlace es siempre el del mapa para elegir (el texto dice «Elegir mi spot
// gratis»); el token, el de siempre de la cuenta.
export const REMITENTE_PERSONAL = "Mikel — Costaviva <datos@costaviva.org>";
export const RESPONDER_A = "datos@costaviva.org";

const FIN = {
  es: {
    asunto: "Te regalamos tu spot, gratis y para siempre 🎣",
    hola: "Hola:",
    antes: [
      "Soy Mikel, de Costaviva. Gracias por probar la app estos 14 días.",
      "",
      "Tu cuenta sigue activa en el plan gratuito, con el mapa, las mareas, el índice de mar, el diario de pesca, los grupos y las escamas. Y como regalo, elige tu spot y tendrás su índice de pesca gratis para siempre:",
      "",
    ],
    boton: "Elegir mi spot gratis",
    despues: [
      "",
      "Es un clic y puedes cambiarlo una vez al mes. Tus salidas, capturas y fotos siguen guardadas.",
      "",
      "Me ayudaría mucho saber tu opinión: ¿qué es lo que más te ha servido y qué te gustaría que tuviera la app? Responde a este email; lo leo yo.",
      "",
    ],
    premium: "Si algún día quieres todos tus spots, 7 días de previsión, webcams y capas del mar, tienes Premium, más potente y especializado, para quien pesca de verdad:",
    planes: "Planes Premium",
    firma: ["¡Buena pesca!", "Mikel — Costaviva"],
    pie: (baja) => [
      "Recibes este email porque tienes una cuenta de Costaviva en el plan gratuito.",
      `Darme de baja de estos emails: ${baja}`,
    ],
  },
  en: {
    asunto: "We're giving you your spot, free forever 🎣",
    hola: "Hi,",
    antes: [
      "I'm Mikel, from Costaviva. Thanks for trying the app over these 14 days.",
      "",
      "Your account is still active on the free plan, with the map, tides, sea index, fishing log, groups and scales. And as a gift, choose your spot and you'll have its fishing score free forever:",
      "",
    ],
    boton: "Choose my free spot",
    despues: [
      "",
      "It takes one click and you can change it once a month. Your trips, catches and photos are still saved.",
      "",
      "Your opinion would help me a lot: what has been most useful to you, and what would you like the app to have? Just reply to this email; I read every reply myself.",
      "",
    ],
    premium: "If one day you want all your spots, 7-day forecasts, cameras and sea layers, there is Premium, more powerful and specialised, for people who really fish:",
    planes: "Premium plans",
    firma: ["Tight lines!", "Mikel — Costaviva"],
    pie: (baja) => [
      "You are getting this email because you have a Costaviva account on the free plan.",
      `Unsubscribe from these emails: ${baja}`,
    ],
  },
  pt: {
    asunto: "Oferecemos-lhe o seu pesqueiro, grátis e para sempre 🎣",
    hola: "Olá,",
    antes: [
      "Sou o Mikel, da Costaviva. Obrigado por ter experimentado a app durante estes 14 dias.",
      "",
      "A sua conta continua ativa no plano grátis, com o mapa, as marés, o índice de mar, o diário de pesca, os grupos e as escamas. E, como presente, escolha o seu pesqueiro e terá o índice de pesca dele grátis para sempre:",
      "",
    ],
    boton: "Escolher o meu pesqueiro grátis",
    despues: [
      "",
      "É um clique e pode mudá-lo uma vez por mês. As suas saídas, capturas e fotografias continuam guardadas.",
      "",
      "A sua opinião ajudava-me muito: o que lhe foi mais útil e o que gostaria que a app tivesse? Responda a este email; sou eu que o leio.",
      "",
    ],
    premium: "Se um dia quiser todos os seus pesqueiros, 7 dias de previsão, câmaras e camadas do mar, tem o Premium, mais potente e especializado, para quem pesca a sério:",
    planes: "Planos Premium",
    firma: ["Boa pesca!", "Mikel — Costaviva"],
    pie: (baja) => [
      "Recebe este email porque tem uma conta da Costaviva no plano grátis.",
      `Cancelar a receção destes emails: ${baja}`,
    ],
  },
};

function emailFinMikel(l, token) {
  const f = FIN[l];
  const mapa = enlaceElegir(token, null, l);
  const baja = enlaceBaja(token, l);
  const antes = [f.hola, "", ...f.antes, `👉 ${f.boton}: ${mapa}`, ...f.despues];
  const pie = ["", "—", ...f.pie(baja)];
  // Texto: la frase de Premium con el enlace y los precios en la misma línea.
  const lineas = [...antes, `${f.premium} ${SUSCRIPCION} (${PRECIOS[l]})`, "", ...f.firma, ...pie];
  // HTML: la frase y, debajo, el enlace con su etiqueta (email-html.js solo
  // enlaza etiquetas cortas).
  const lineasHtml = [...antes, f.premium, `${f.planes}: ${SUSCRIPCION} (${PRECIOS[l]})`, "", ...f.firma, ...pie];
  return {
    asunto: f.asunto,
    cuerpo: lineas.join("\n"),
    html: htmlDesdeLineas(lineasHtml, { idioma: l, titulo: f.asunto }),
    cabeceras: { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    remitente: REMITENTE_PERSONAL,
    responderA: RESPONDER_A,
  };
}

// Email del día 14 (tipo "fin", el personal de Mikel) o del envío único
// ("unico"): { asunto, cuerpo, html, cabeceras, remitente?, responderA? }.
// Los dos llevan baja en un clic (/baja-spot-gratis, con List-Unsubscribe).
// Sin remitente, sale con el de siempre (avisos@).
export function emailOfertaSpotGratis({ tipo = "fin", idioma = "es", token, spot = null }) {
  if (tipo !== "fin" && tipo !== "unico") throw new Error(`tipo desconocido: ${tipo}`);
  if (!TOKEN_RE.test(String(token || ""))) throw new Error("token no válido");
  const l = idiomaSpot(idioma);
  if (tipo === "fin") return emailFinMikel(l, token);
  const t = T[l];
  const oferta = t.oferta(spot, spot ? enlaceElegir(token, spot.slug, l) : null, enlaceElegir(token, null, l));
  const { asunto, cuerpo, pie } = t[tipo](oferta);
  const baja = pie ? enlaceBaja(token, l) : null;
  const lineas = [t.hola, "", ...cuerpo, "", ...FIRMA, ...(pie ? ["", "—", ...pie(baja)] : [])];
  return {
    asunto,
    cuerpo: lineas.join("\n"),
    html: htmlDesdeLineas(lineas, { idioma: l, titulo: asunto }),
    cabeceras: baja ? { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
  };
}

// Recordatorio de los 30 días: { asunto, cuerpo, cabeceras } con baja en un
// clic (enlace + List-Unsubscribe, RFC 8058).
export function emailRecordatorioSpotGratis({ idioma = "es", token, nombre }) {
  if (!TOKEN_RE.test(String(token || ""))) throw new Error("token no válido");
  const l = idiomaSpot(idioma);
  const t = T[l];
  const baja = enlaceBaja(token, l);
  const { asunto, cuerpo, pie } = t.recordatorio(nombre || "📌", baja);
  return {
    asunto,
    cuerpo: [t.hola, "", ...cuerpo, "", ...FIRMA, "", "—", ...pie].join("\n"),
    cabeceras: {
      "List-Unsubscribe": `<${baja}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

// Nombre del spot del recordatorio: el fijo por su slug; una ubicación
// propia, por su nombre.
export function nombreSpotRecordatorio({ spot_slug, ubicacion_nombre } = {}, spots = SPOTS) {
  return spotPorSlug(spot_slug, spots)?.nombre || ubicacion_nombre || spot_slug || "";
}

const PAGINAS = {
  es: { t: "Tu spot gratis", mal: "Este enlace ha caducado o está incompleto.", baja_t: "Recordatorios", baja_ok: "Hecho: te hemos dado de baja de los recordatorios de Premium. Tu spot gratis sigue igual.", baja_mal: "Este enlace de baja ha caducado o está incompleto.", ir: "Ir a Costaviva" },
  en: { t: "Your free spot", mal: "This link has expired or is incomplete.", baja_t: "Reminders", baja_ok: "Done: you are unsubscribed from Premium reminders. Your free spot stays as it is.", baja_mal: "This unsubscribe link has expired or is incomplete.", ir: "Go to Costaviva" },
  pt: { t: "O seu pesqueiro grátis", mal: "Este link expirou ou está incompleto.", baja_t: "Lembretes", baja_ok: "Feito: cancelámos a receção dos lembretes do Premium. O seu pesqueiro grátis continua igual.", baja_mal: "Este link de cancelamento expirou ou está incompleto.", ir: "Ir para a Costaviva" },
};
function pagina(l, titulo, texto) {
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titulo}</title>`
    + `<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:40px 16px}main{max-width:480px;margin:0 auto}a{color:#ffc24b}</style></head>`
    + `<body><main><h1>🎣 ${titulo}</h1><p>${texto}</p><p><a href="/">${PAGINAS[l].ir}</a></p></main></body></html>`;
}
export function paginaEnlaceNoValido(idioma = "es") {
  const l = idiomaSpot(idioma);
  return pagina(l, PAGINAS[l].t, PAGINAS[l].mal);
}
export function paginaBajaSpotGratis(ok, idioma = "es") {
  const l = idiomaSpot(idioma);
  return pagina(l, PAGINAS[l].baja_t, ok ? PAGINAS[l].baja_ok : PAGINAS[l].baja_mal);
}
