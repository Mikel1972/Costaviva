// functions/_lib/novedades-2027.js
// Email «Costaviva 2027» (ID 2027-01; Mikel, 1/1/2027: nuevo plan gratis y
// lanzamiento el domingo 3/1). Envío ÚNICO y a mano
// (.github/workflows/novedades-2027-envio.yml: contar → enviar). Lógica pura:
// a quién, textos es/en/pt y qué bloques salen. La red va en
// functions/novedades-2027-envio.js. Test: test/novedades-2027.test.js.
//
// A quién: TODAS las cuentas con el email confirmado (prueba, Premium y
// gratis o con la prueba ya acabada). Mismas exclusiones que las novedades de
// 2026-12: borradas, anónimas, bloqueadas, pausadas, el admin y sus alias,
// quien se dio de baja de cualquier email nuestro y quien ya lo recibió. Y
// además quien recibe el email personal de fundador (app_metadata.
// email_fundador_2027, PR #1179).
//
// Dos versiones:
//   gratis   (prueba, gratis): «Con tu cuenta gratis tienes: …» y la lista
//            Premium («más potente y especializado, para quien pesca de
//            verdad»).
//   premium  (quien paga): solo Premium y gracias. Nunca le dice que algo
//            es gratis.
// Regla de palabras de Mikel (hay quien pagó): nunca «ahora es gratis»,
// «pasa a ser gratis», «antes de pago»; ni «cuadrilla» (amigos); ni cifras de
// usuarios. Vale para costa, barco y pesca submarina.
//
// Solo se cuenta lo que está en producción el día del envío: cada bloque
// opcional depende de `hay` (lo comprueba el endpoint contra la web y la base
// de datos): voz (diario por voz), voyAPor («Hoy voy a por…»), muro
// (reacciones en los grupos), escamas (ESCAMAS_ACTIVO), spot (spot gratis).

import { ORIGEN } from "./spot-gratis.js";
// «agua turbia» = el color del agua de las cámaras: solo con su interruptor.
import { AGUA_CAMARAS_VISIBLE } from "../../assets/js/agua-camaras.js";
import { esAdmin, pagando, BAJAS, idiomaNovedades } from "./novedades.js";

export const ID_2027 = "2027-01";
export const CAMPANA_2027 = `novedades-${ID_2027}`;

// usuarios: /auth/v1/admin/users; perfiles y suscripciones: filas de REST.
// → [{ id, email, idioma, tipo: "gratis"|"premium", novedades }]
export function elegir2027({ usuarios = [], perfiles = [], suscripciones = [], ahora = Date.now(), adminEmail = "", id = ID_2027 } = {}) {
  const perfilDe = new Map(perfiles.map((p) => [p.id, p]));
  const subDe = new Map(suscripciones.map((s) => [s.user_id, s]));
  const out = [];
  for (const u of usuarios) {
    if (!u?.id || !u.email || !(u.email_confirmed_at || u.confirmed_at)) continue;
    if (u.deleted_at || u.is_anonymous) continue;
    if (u.banned_until && Date.parse(u.banned_until) > ahora) continue;
    if (esAdmin(u.email, adminEmail)) continue;
    const p = perfilDe.get(u.id);
    if (!p || p.aprobado === false) continue;
    if (BAJAS.some((c) => p[c])) continue;
    const app = u.app_metadata || {};
    if (app.baja_novedades || app.email_fundador_2027) continue;
    if (app.novedades && app.novedades[id]) continue;
    out.push({
      id: u.id, email: u.email, idioma: idiomaNovedades(u.user_metadata?.idioma),
      tipo: pagando(subDe.get(u.id), ahora) ? "premium" : "gratis",
      novedades: app.novedades && typeof app.novedades === "object" ? app.novedades : {},
    });
  }
  return out;
}

const T = {
  es: {
    asunto: { gratis: "¿Eres de los que pescan de verdad? 🎣 Costaviva 2027 ya está aquí", premium: "¿Eres de los que pescan de verdad? 🎣 Costaviva 2027 ya está aquí" },
    previa: { gratis: "Diario, grupos con tus amigos, escamas y el índice de pesca en tu spot, con tu cuenta gratis.", premium: "Más herramientas para quien pesca de verdad, en costa, barco y pesca submarina." },
    hola: "Hola:",
    intro: { gratis: "Este año queremos que sea tu mejor año de pesca. Y queremos ayudarte. Costaviva 2027 es más completa que nunca, para costa, barco y pesca submarina", premium: "Este año queremos que sea tu mejor año de pesca. Y queremos ayudarte. Costaviva 2027 es más completa que nunca, para costa, barco y pesca submarina, con mejoras en tu Premium" },
    introEscamas: ", y puedes competir con tus amigos cada mes con las escamas.",
    gracias: "Gracias por apoyar Costaviva desde el principio.",
    tituloGratis: "# 🎁 Con tu cuenta gratis tienes",
    gratis: {
      base: "- El mapa, las mareas y las condiciones del mar (ola, viento, temperatura del agua), el índice de mar, el radar y los rayos.",
      diario: "- 📓 Tu diario de pesca: cada salida y cada captura, con la marea y el mar de ese momento.",
      voz: "- 🎙 Apunta tus capturas por voz: «dos sargos y una lubina de 45», y listo.",
      grupos: "- 👥 Grupos con tus amigos: compartís capturas, salidas y sitios, solo entre vosotros.",
      muro: "- 👏 El muro de tus amigos: aplaude sus capturas.",
      escamas: "- 🐟 Escamas y ranking: tus capturas suman y puedes ganar meses de Premium.",
      spot: "- 📍 El índice de pesca y la ventana de actividad de tu spot, hoy y mañana.",
      voyAPor: "- 🎯 «Hoy voy a por…»: eliges el pez y te decimos el mejor spot de hoy.",
    },
    tituloPremium: { gratis: "# ⭐ Premium, para quien pesca de verdad: más potente y especializado", premium: "# ⭐ Tu Premium, para quien pesca de verdad: más potente y especializado" },
    premium: {
      spots: "- El índice de pesca y la ventana de actividad por horas en todos los spots y en tus ubicaciones.",
      voyAPor: "- 🎯 «Hoy voy a por…» completo: todos los spots cercanos con su mejor hora, cebos y técnica.",
      dias: "- La previsión de 7 días.",
      camaras: `- Las webcams y las capas del mar (${AGUA_CAMARAS_VISIBLE ? "agua turbia, " : ""}temperatura, clorofila, frentes, corrientes y batimetría).`,
      foto: "- La identificación de capturas por foto y la alarma SOS.",
    },
    novedadesPremium: "# 🆕 Y además, en tu cuenta",
    boton: "Abrir Costaviva",
    planes: "Ver Premium",
    reto: { escamas: "Reta a tus amigos: crea tu grupo y a ver quién suma más escamas este mes.", grupos: "Reta a tus amigos: crea tu grupo y a ver quién pesca más este mes." },
    botonReto: "Crear mi grupo",
    opinion: "¿Qué te gustaría que tuviera Costaviva? Responde a este email; lo leo yo.",
    adios: "¡Buena pesca!",
    firma: "Mikel — Costaviva",
    por: { gratis: "Recibes este email porque tienes una cuenta de Costaviva y te contamos las novedades de tu propio servicio. Es un envío puntual.", premium: "Recibes este email porque tienes Costaviva Premium y te contamos las novedades de tu propio servicio. Es un envío puntual." },
    baja: "Darme de baja de las novedades",
  },
  en: {
    asunto: { gratis: "Are you one of those who really fish? 🎣 Costaviva 2027 is here", premium: "Are you one of those who really fish? 🎣 Costaviva 2027 is here" },
    previa: { gratis: "Fishing log, groups with your friends, scales and the fishing index for your spot, with your free account.", premium: "More tools for people who really fish, from the shore, by boat and spearfishing." },
    hola: "Hi,",
    intro: { gratis: "This year we want it to be your best fishing year. And we want to help you. Costaviva 2027 is more complete than ever, for shore, boat and spearfishing", premium: "This year we want it to be your best fishing year. And we want to help you. Costaviva 2027 is more complete than ever, for shore, boat and spearfishing, with improvements to your Premium" },
    introEscamas: ", and you can compete with your friends every month with scales.",
    gracias: "Thank you for backing Costaviva from the start.",
    tituloGratis: "# 🎁 With your free account you have",
    gratis: {
      base: "- The map, tides and sea conditions (swell, wind, water temperature), the sea index, radar and lightning.",
      diario: "- 📓 Your fishing log: every trip and every catch, with the tide and sea at that moment.",
      voz: "- 🎙 Log your catches by voice: “two bream and a 45 cm sea bass”, done.",
      grupos: "- 👥 Groups with your friends: share catches, trips and places, just among yourselves.",
      muro: "- 👏 Your friends' wall: applaud their catches.",
      escamas: "- 🐟 Scales and ranking: your catches add up and you can win months of Premium.",
      spot: "- 📍 The fishing index and activity window for your spot, today and tomorrow.",
      voyAPor: "- 🎯 “Today I'm after…”: pick the fish and we'll tell you today's best spot.",
    },
    tituloPremium: { gratis: "# ⭐ Premium, for people who really fish: more powerful and specialised", premium: "# ⭐ Your Premium, for people who really fish: more powerful and specialised" },
    premium: {
      spots: "- The hourly fishing index and activity window for every spot and for your own locations.",
      voyAPor: "- 🎯 The full “Today I'm after…”: every nearby spot with its best hour, baits and technique.",
      dias: "- The 7-day forecast.",
      camaras: `- Webcams and sea layers (${AGUA_CAMARAS_VISIBLE ? "murky water, " : ""}temperature, chlorophyll, fronts, currents and bathymetry).`,
      foto: "- Catch identification by photo and the SOS alarm.",
    },
    novedadesPremium: "# 🆕 Also in your account",
    boton: "Open Costaviva",
    planes: "See Premium",
    reto: { escamas: "Challenge your friends: create your group and see who earns the most scales this month.", grupos: "Challenge your friends: create your group and see who catches the most this month." },
    botonReto: "Create my group",
    opinion: "What would you like Costaviva to have? Reply to this email; I read them myself.",
    adios: "Tight lines!",
    firma: "Mikel — Costaviva",
    por: { gratis: "You're getting this email because you have a Costaviva account and we're telling you what's new in your own service. It's a one-off email.", premium: "You're getting this email because you have Costaviva Premium and we're telling you what's new in your own service. It's a one-off email." },
    baja: "Unsubscribe from news emails",
  },
  pt: {
    asunto: { gratis: "É dos que pescam a sério? 🎣 A Costaviva 2027 já chegou", premium: "É dos que pescam a sério? 🎣 A Costaviva 2027 já chegou" },
    previa: { gratis: "Diário, grupos com os seus amigos, escamas e o índice de pesca no seu pesqueiro, com a sua conta grátis.", premium: "Mais ferramentas para quem pesca a sério, na costa, de barco e na pesca submarina." },
    hola: "Olá,",
    intro: { gratis: "Este ano queremos que seja o seu melhor ano de pesca. E queremos ajudar. A Costaviva 2027 está mais completa do que nunca, para costa, barco e pesca submarina", premium: "Este ano queremos que seja o seu melhor ano de pesca. E queremos ajudar. A Costaviva 2027 está mais completa do que nunca, para costa, barco e pesca submarina, com melhorias no seu Premium" },
    introEscamas: ", e pode competir com os seus amigos todos os meses com as escamas.",
    gracias: "Obrigado por apoiar a Costaviva desde o início.",
    tituloGratis: "# 🎁 Com a sua conta grátis tem",
    gratis: {
      base: "- O mapa, as marés e as condições do mar (onda, vento, temperatura da água), o índice de mar, o radar e as trovoadas.",
      diario: "- 📓 O seu diário de pesca: cada saída e cada captura, com a maré e o mar desse momento.",
      voz: "- 🎙 Registe as suas capturas por voz: «dois sargos e um robalo de 45», e pronto.",
      grupos: "- 👥 Grupos com os seus amigos: partilham capturas, saídas e locais, só entre vocês.",
      muro: "- 👏 O mural dos seus amigos: aplauda as capturas deles.",
      escamas: "- 🐟 Escamas e ranking: as suas capturas somam e pode ganhar meses de Premium.",
      spot: "- 📍 O índice de pesca e a janela de atividade do seu pesqueiro, hoje e amanhã.",
      voyAPor: "- 🎯 «Hoje vou ao…»: escolhe o peixe e dizemos-lhe o melhor pesqueiro de hoje.",
    },
    tituloPremium: { gratis: "# ⭐ Premium, para quem pesca a sério: mais potente e especializado", premium: "# ⭐ O seu Premium, para quem pesca a sério: mais potente e especializado" },
    premium: {
      spots: "- O índice de pesca e a janela de atividade por horas em todos os pesqueiros e nas suas localizações.",
      voyAPor: "- 🎯 «Hoje vou ao…» completo: todos os pesqueiros próximos com a melhor hora, iscos e técnica.",
      dias: "- A previsão a 7 dias.",
      camaras: `- As webcams e as camadas do mar (${AGUA_CAMARAS_VISIBLE ? "água turva, " : ""}temperatura, clorofila, frentes, correntes e batimetria).`,
      foto: "- A identificação de capturas por foto e o alarme SOS.",
    },
    novedadesPremium: "# 🆕 E ainda, na sua conta",
    boton: "Abrir a Costaviva",
    planes: "Ver o Premium",
    reto: { escamas: "Desafie os seus amigos: crie o seu grupo e veja quem soma mais escamas este mês.", grupos: "Desafie os seus amigos: crie o seu grupo e veja quem pesca mais este mês." },
    botonReto: "Criar o meu grupo",
    opinion: "O que gostaria que a Costaviva tivesse? Responda a este email; sou eu que leio.",
    adios: "Boas pescarias!",
    firma: "Mikel — Costaviva",
    por: { gratis: "Recebe este email porque tem uma conta Costaviva e contamos-lhe as novidades do seu próprio serviço. É um envio pontual.", premium: "Recebe este email porque tem o Costaviva Premium e contamos-lhe as novidades do seu próprio serviço. É um envio pontual." },
    baja: "Cancelar a receção das novidades",
  },
};

// hay: { voz, voyAPor, muro, escamas, spot } (true = en producción).
// → { asunto, previa, lineas, cabeceras }
export function email2027({ idioma = "es", tipo = "gratis", hay = {}, baja }) {
  if (!/^https:\/\/costaviva\.org\/baja-novedades\?/.test(String(baja || ""))) throw new Error("falta el enlace de baja");
  const l = idiomaNovedades(idioma);
  const t = T[l];
  const v = tipo === "premium" ? "premium" : "gratis";
  const g = t.gratis;
  const p = t.premium;
  const listaPremium = [p.spots, ...(hay.voyAPor ? [p.voyAPor] : []), p.dias, p.camaras, p.foto];
  // A quien paga, solo lo nuevo que también tiene él (diario por voz, muro,
  // escamas), como novedades de su cuenta: nunca «gratis».
  const nuevasPremium = [...(hay.voz ? [g.voz] : []), ...(hay.muro ? [g.muro] : []), ...(hay.escamas ? [g.escamas] : [])];
  const cuerpo = v === "gratis"
    ? [
        t.tituloGratis,
        g.base, g.diario, ...(hay.voz ? [g.voz] : []), g.grupos, ...(hay.muro ? [g.muro] : []),
        ...(hay.escamas ? [g.escamas] : []), ...(hay.spot ? [g.spot] : []), ...(hay.voyAPor ? [g.voyAPor] : []),
        "",
        `👉 ${t.boton}: ${ORIGEN}/`,
        "",
        t.tituloPremium.gratis,
        ...listaPremium,
        "",
        `${t.planes}: ${ORIGEN}/suscripcion`,
      ]
    : [
        t.tituloPremium.premium,
        ...listaPremium,
        ...(nuevasPremium.length ? ["", t.novedadesPremium, ...nuevasPremium] : []),
        "",
        `👉 ${t.boton}: ${ORIGEN}/`,
      ];
  // Reto y pertenencia (Mikel, 1/1/2027): «tu mejor año de pesca», competir
  // con tus amigos con las escamas (si están en producción) y cerrar con el
  // reto de crear tu grupo.
  const intro = t.intro[v] + (hay.escamas ? t.introEscamas : ".") + (v === "premium" ? ` ${t.gracias}` : "");
  const reto = ["", t.reto[hay.escamas ? "escamas" : "grupos"], `👉 ${t.botonReto}: ${ORIGEN}/grupos`];
  const lineas = [
    t.hola, "",
    intro, "",
    ...cuerpo,
    ...reto, "",
    t.opinion, "",
    t.adios,
    t.firma,
    ORIGEN,
    "",
    "—",
    t.por[v],
    `${t.baja}: ${baja}`,
  ];
  return {
    asunto: t.asunto[v],
    previa: t.previa[v],
    lineas,
    cabeceras: { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

// Palabras que este email no puede llevar nunca (regla de Mikel).
export const PROHIBIDAS = [/ahora (es )?gratis/i, /pasa(n)? a ser gratis/i, /antes (era|eran) de pago/i, /ya no (hace falta|tienes que) pagar/i, /now free/i, /agora (é )?grátis/i, /cuadrilla/i, /\bcrew\b/i];
