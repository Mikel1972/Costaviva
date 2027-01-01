// functions/_lib/consejos-prueba.js
// Consejos durante la prueba de 14 días (2026-12-02, Mikel: «haz todo»;
// CLAUDE.md "Consejos durante la prueba"). Dos emails, solo a quien está en
// la prueba que empezó al darse de alta:
//   día 3   cómo sacarle partido: índice de pesca, cámaras y diario.
//   día 10  «te quedan 4 días»: cuándo acaba, qué pasa ese día (no se cobra
//           nada, pasa solo al plan gratuito), qué sigue gratis, qué
//           necesita Premium, que sus datos se quedan y cómo se cancela si
//           se suscribe. Hace de recordatorio: con él ya no sale el del
//           día 11 (marcar_consejo_prueba, migración 20261202201000).
//
// LSSI (regla de Mikel: ningún email comercial): son emails de servicio
// sobre el propio contrato de la persona (su prueba), sin ofertas, sin
// descuentos, sin precios y sin urgencia inventada. Dicen por qué los
// recibe y llevan baja en un clic (enlace + List-Unsubscribe, RFC 8058),
// como el aviso de mar bueno. Quien se da de baja sigue recibiendo los
// avisos de siempre (recordatorio del día 11 y fin de la prueba).

export const ORIGEN = "https://costaviva.org";
export const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PASOS = ["dia3", "dia10"];

// Interruptor global (Cloudflare Pages): solo el texto "true" lo enciende.
export function consejosPruebaActivos(env) {
  return env?.CONSEJOS_PRUEBA_ACTIVO === "true";
}

export function idiomaConsejo(idioma) {
  return idioma === "en" || idioma === "pt" ? idioma : "es";
}

export function enlaceBajaConsejos(token, idioma = "es", origen = ORIGEN) {
  return `${origen}/baja-consejos-prueba?t=${encodeURIComponent(token)}&l=${idiomaConsejo(idioma)}`;
}

const LOCALE = { es: "es-ES", en: "en-GB", pt: "pt-PT" };
// Fecha del fin de la prueba, en la hora de Madrid a propósito (ZONA_NEGOCIO),
// igual que los demás emails de la prueba (avisar-fin-prueba.js).
export function fechaFin(valor, idioma = "es") {
  return new Date(valor).toLocaleDateString(LOCALE[idiomaConsejo(idioma)], {
    weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid", // a propósito (ZONA_NEGOCIO)
  });
}

// Días que quedan, por fecha de calendario en Madrid (a propósito,
// ZONA_NEGOCIO): «te quedan 4 días» el día 10 de 14.
const diaMadrid = (v) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(v)); // a propósito (ZONA_NEGOCIO)
export function diasQuedan(fin, ahora = Date.now()) {
  return Math.max(1, Math.round((Date.parse(`${diaMadrid(fin)}T00:00:00Z`) - Date.parse(`${diaMadrid(ahora)}T00:00:00Z`)) / 86400000));
}

// Portugués: «na quarta-feira», pero «no sábado» / «no domingo».
const conArticuloPt = (f) => `${/^(sábado|domingo)/.test(f) ? "no" : "na"} ${f}`;

const T = {
  es: {
    hola: "Hola,",
    firma: ["— Costaviva", ORIGEN],
    pie: (baja) => [
      "Recibes este email porque estás en la prueba gratuita de 14 días que empezaste al darte de alta en Costaviva. Son dos consejos sobre tu prueba (el del día 3 y el de 4 días antes del final) y no hay más.",
      `No quiero recibir estos consejos: ${baja}`,
    ],
    dia3: (fin) => ({
      asunto: "Tu prueba de Costaviva: tres cosas que ya puedes usar",
      cuerpo: [
        "Llevas unos días con la prueba de Premium de Costaviva. Por si aún no las has probado, tres cosas que entran en tu prueba:",
        "",
        "1. El índice de pesca. Toca un spot en el mapa: verás, hora a hora, cuándo están mejor las condiciones para las especies de la zona (marea, viento y oleaje) y la mejor ventana del día.",
        "2. Las cámaras. En los spots con cámara ves el mar en directo antes de salir.",
        "3. El diario de pesca. Apunta cada salida y cada captura: Costaviva guarda sola la marea, el viento y el oleaje de ese momento, para que con el tiempo veas qué te funciona.",
        "",
        `Tu prueba termina el ${fin}. Después sigues con el plan gratuito: no se cobra nada.`,
        "",
        `Entrar en Costaviva: ${ORIGEN}`,
      ],
    }),
    dia10: (fin, dias) => ({
      asunto: `Tu prueba de Premium termina el ${fin}: qué pasa después`,
      cuerpo: [
        `${dias === 1 ? "Te queda 1 día" : `Te quedan ${dias} días`} de prueba de Premium en Costaviva: termina el ${fin}.`,
        "",
        "Qué pasa ese día:",
        "- No se cobra nada. La prueba no lleva tarjeta, así que no hay nada que cancelar.",
        "- Sigues con tu cuenta gratuita, sin hacer nada. Con ella tienes el mapa, las mareas y las condiciones básicas (oleaje, viento, marea, temperatura del agua, nubes, lluvia, presión e índice de mar), el radar de lluvia y los rayos, el diario de pesca, los grupos, las escamas y su ranking, y el índice de pesca con su ventana de actividad en el spot que elijas.",
        "- Premium es más potente y especializado, para quien pesca de verdad: el índice de pesca y la ventana de actividad en todos los spots, la previsión de 7 días, las cámaras, las capas del mar, la alarma SOS y la identificación por foto.",
        "- Tus salidas, capturas, fotos y spots se quedan guardados. Si algún día te suscribes, lo tienes todo como lo dejaste.",
        "",
        `Si quieres seguir con Premium, los planes están en ${ORIGEN}/suscripcion. Una suscripción se cancela cuando quieras desde «Tu cuenta» y deja de renovarse al final del periodo pagado.`,
        "",
        "Si no, no tienes que hacer nada.",
      ],
    }),
  },
  en: {
    hola: "Hi,",
    firma: ["— Costaviva", ORIGEN],
    pie: (baja) => [
      "You are getting this email because you are on the 14-day free trial you started when you signed up to Costaviva. These are two tips about your trial (day 3 and 4 days before the end) and there are no more.",
      `I don't want these tips: ${baja}`,
    ],
    dia3: (fin) => ({
      asunto: "Your Costaviva trial: three things you can use now",
      cuerpo: [
        "You have been on the Costaviva Premium trial for a few days. In case you haven't tried them yet, three things included in your trial:",
        "",
        "1. The fishing score. Tap a spot on the map: you'll see, hour by hour, when conditions are best for the local species (tide, wind and swell) and the best window of the day.",
        "2. The cameras. At spots with a camera you can watch the sea live before you go.",
        "3. The fishing log. Record each trip and each catch: Costaviva saves the tide, wind and swell at that moment, so over time you can see what works for you.",
        "",
        `Your trial ends on ${fin}. After that you stay on the free plan: nothing is charged.`,
        "",
        `Open Costaviva: ${ORIGEN}`,
      ],
    }),
    dia10: (fin, dias) => ({
      asunto: `Your Premium trial ends on ${fin}: what happens next`,
      cuerpo: [
        `You have ${dias === 1 ? "1 day" : `${dias} days`} left of your Costaviva Premium trial: it ends on ${fin}.`,
        "",
        "What happens that day:",
        "- Nothing is charged. The trial has no card, so there is nothing to cancel.",
        "- You carry on with your free account, without doing anything. It gives you the map, tides and basic conditions (swell, wind, tide, water temperature, clouds, rain, pressure and sea index), the rain radar and lightning, the fishing log, groups, scales and their ranking, and the fishing score with its activity window for the spot you choose.",
        "- Premium is more powerful and specialised, for people who really fish: the fishing score and activity window for every spot, the 7-day forecast, the cameras, the sea layers, the SOS alarm and photo identification.",
        "- Your trips, catches, photos and spots stay saved. If you ever subscribe, everything is as you left it.",
        "",
        `If you'd like to keep Premium, the plans are at ${ORIGEN}/suscripcion. A subscription can be cancelled whenever you like from "Your account" and stops renewing at the end of the paid period.`,
        "",
        "If not, you don't need to do anything.",
      ],
    }),
  },
  pt: {
    hola: "Olá,",
    firma: ["— Costaviva", ORIGEN],
    pie: (baja) => [
      "Recebe este email porque está no período de teste grátis de 14 dias que começou ao registar-se na Costaviva. São duas dicas sobre o seu período de teste (a do dia 3 e a de 4 dias antes do fim) e não há mais.",
      `Não quero receber estas dicas: ${baja}`,
    ],
    dia3: (fin) => ({
      asunto: "O seu teste da Costaviva: três coisas que já pode usar",
      cuerpo: [
        "Está há alguns dias no período de teste Premium da Costaviva. Caso ainda não as tenha experimentado, três coisas incluídas no seu teste:",
        "",
        "1. O índice de pesca. Toque num pesqueiro no mapa: verá, hora a hora, quando as condições são melhores para as espécies da zona (maré, vento e ondulação) e a melhor janela do dia.",
        "2. As câmaras. Nos pesqueiros com câmara vê o mar em direto antes de sair.",
        "3. O diário de pesca. Registe cada saída e cada captura: a Costaviva guarda a maré, o vento e a ondulação desse momento, para com o tempo ver o que resulta consigo.",
        "",
        `O seu teste termina ${conArticuloPt(fin)}. Depois continua com o plano gratuito: não se cobra nada.`,
        "",
        `Entrar na Costaviva: ${ORIGEN}`,
      ],
    }),
    dia10: (fin, dias) => ({
      asunto: `O seu teste Premium termina ${conArticuloPt(fin)}: o que acontece depois`,
      cuerpo: [
        `${dias === 1 ? "Falta 1 dia" : `Faltam ${dias} dias`} do seu teste Premium na Costaviva: termina ${conArticuloPt(fin)}.`,
        "",
        "O que acontece nesse dia:",
        "- Não se cobra nada. O teste não tem cartão, por isso não há nada para cancelar.",
        "- Continua com a sua conta gratuita, sem fazer nada. Com ela tem o mapa, as marés e as condições básicas (ondulação, vento, maré, temperatura da água, nuvens, chuva, pressão e índice de mar), o radar de chuva e as trovoadas, o diário de pesca, os grupos, as escamas e o seu ranking, e o índice de pesca com a janela de atividade no pesqueiro que escolher.",
        "- O Premium é mais potente e especializado, para quem pesca a sério: o índice de pesca e a janela de atividade em todos os pesqueiros, a previsão a 7 dias, as câmaras, as camadas do mar, o alarme SOS e a identificação por foto.",
        "- As suas saídas, capturas, fotos e pesqueiros ficam guardados. Se um dia subscrever, tem tudo como deixou.",
        "",
        `Se quiser continuar com o Premium, os planos estão em ${ORIGEN}/suscripcion. Uma subscrição cancela-se quando quiser em «A sua conta» e deixa de ser renovada no fim do período pago.`,
        "",
        "Se não, não precisa de fazer nada.",
      ],
    }),
  },
};

// Email en texto plano: { asunto, cuerpo, cabeceras }.
export function emailConsejoPrueba({ paso, idioma = "es", fin, token, ahora = Date.now() }) {
  if (!PASOS.includes(paso)) throw new Error(`paso desconocido: ${paso}`);
  const l = idiomaConsejo(idioma);
  const t = T[l];
  const baja = enlaceBajaConsejos(token, l);
  const { asunto, cuerpo } = t[paso](fechaFin(fin, l), diasQuedan(fin, ahora));
  return {
    asunto,
    cuerpo: [t.hola, "", ...cuerpo, "", ...t.firma, "", "—", ...t.pie(baja)].join("\n"),
    cabeceras: {
      "List-Unsubscribe": `<${baja}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

export function paginaBajaConsejos(ok, idioma = "es") {
  const l = idiomaConsejo(idioma);
  const X = {
    es: { t: "Consejos de la prueba", ok: "Hecho: ya no te enviaremos consejos sobre tu prueba.", mal: "Este enlace de baja no es válido.", sigue: "Seguirás recibiendo solo los avisos de tu cuenta (cuándo acaba la prueba).", cuenta: "Ir a Costaviva" },
    en: { t: "Trial tips", ok: "Done: we will not send you tips about your trial any more.", mal: "This unsubscribe link is not valid.", sigue: "You will only get the notices about your account (when the trial ends).", cuenta: "Go to Costaviva" },
    pt: { t: "Dicas do período de teste", ok: "Feito: já não lhe enviaremos dicas sobre o seu período de teste.", mal: "Este link de cancelamento não é válido.", sigue: "Continuará a receber apenas os avisos da sua conta (quando o teste termina).", cuenta: "Ir para a Costaviva" },
  }[l];
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${X.t}</title>`
    + `<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:40px 16px}main{max-width:480px;margin:0 auto}a{color:#ffc24b}</style></head>`
    + `<body><main><h1>🎣 ${X.t}</h1><p>${ok ? X.ok : X.mal}</p>${ok ? `<p>${X.sigue}</p>` : ""}<p><a href="/">${X.cuenta}</a></p></main></body></html>`;
}
