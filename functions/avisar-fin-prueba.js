// functions/avisar-fin-prueba.js
// Emails de la prueba gratis de Premium. Desde el 2026-10-11 (cobro con los
// precios confirmados por Mikel) la prueba dura 14 días sin tarjeta y, al
// acabar, la cuenta sigue con la CUENTA GRATUITA (mapa, mareas, condiciones
// básicas, diario, grupos, escamas e índice en un spot; CLAUDE.md «Nuevo
// plan gratis»): no se bloquea nada. Ver la migración 20261011230000. Contado
// desde el alta:
//
//   alta    bienvenida, con la fecha en que acaba la prueba
//   día 11  recordatorio: la prueba de Premium acaba el día 14
//   día 12+ «El dato de tu spot» (2026-12-25, solo con DATO_SPOT_ACTIVO=true):
//            el índice de pesca de su spot en los próximos días, una vez
//            (app_metadata.dato_spot_prueba; dato-spot-envio-unico.js)
//   día 14  sin suscripción → pasa al plan gratuito, con su email
//            (perfiles.desactivado_en guarda cuándo)
//
// Son emails de servicio sobre la propia cuenta (el alta los anuncia), no
// publicidad. En inglés a quien tiene la app en inglés (user_metadata.idioma).
//
// Mismo patrón que notificar-altas.js: protegido con el secreto compartido
// X-Cron-Secret, llamado por .github/workflows/notificar-altas.yml, y
// reutiliza RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY y ADMIN_EMAIL.
//
// ESTO ESCRIBE A USUARIOS REALES. Por eso:
//   - A quién le toca cada email lo decide Postgres, no este código
//     (usuarios_bienvenida_pendiente_email, usuarios_fin_prueba_pendiente_*).
//     Aquí no se recalcula nada.
//   - Cada paso se marca SOLO tras confirmar Resend el envío. El recordatorio
//     es además el que fija la fecha de fin que se le promete: sin
//     recordatorio enviado no hay paso a gratis. Un fallo de correo retrasa
//     el calendario de esa persona, nunca lo acorta.
//   - Guarda de volumen: si en una pasada salen más de LIMITE_POR_PASADA
//     recordatorios o pasos a gratis, ese paso NO se ejecuta y se avisa al
//     admin.
//
// El tono del email importa: fechas claras, el enlace a los planes, y se
// acabó. Nada de urgencia fabricada.

import { secretoValido } from "./_lib/secreto.js";
import { enviarEmail } from "./_lib/email.js";
import { emailFinInvitacion } from "./_lib/invitaciones.js";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";
import { spotGratisActivo, emailOfertaSpotGratis, emailRecordatorioSpotGratis, nombreSpotRecordatorio, sugerirSpot } from "./_lib/spot-gratis.js";
import { avisoMarBuenoActivo, TOKEN_RE as TOKEN_MAR_BUENO_RE } from "./_lib/mar-bueno.js";
import { enlaceActivarMarBueno } from "./_lib/mar-bueno-si.js";
import { htmlDesdeLineas, textoDesdeLineas } from "./_lib/email-html.js";
import { datoSpotActivo } from "./_lib/dato-spot.js";
import { ejecutarDatoSpot, LIMITE_CRON as LIMITE_DATO_SPOT } from "./dato-spot-envio-unico.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const LIMITE_POR_PASADA = 10;

// Hora de Madrid a propósito (ZONA_NEGOCIO): fechas de la suscripción en los emails.
function fecha(valor, idioma = "es") {
  return new Date(valor).toLocaleDateString(idioma === "en" ? "en-NZ" : idioma === "pt" ? "pt-PT" : "es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid", // a propósito (ZONA_NEGOCIO)
  });
}

const PIE = [``, `— Costaviva`, `https://costaviva.org`];
const PLANES = {
  es: `Planes Premium:  https://costaviva.org/suscripcion  (desde 3,99 €/mes o 34,99 €/año, IVA incluido; se cancela cuando quieras)`,
  en: `Premium plans:  https://costaviva.org/suscripcion  (prices in your currency, tax included; cancel any time)`,
  pt: `Planos Premium:  https://costaviva.org/suscripcion  (desde 3,99 €/mês ou 34,99 €/ano, IVA incluído; cancela quando quiser)`,
};

// Experimento 1 (2026-12-24, Mikel: «Lanza todo»): la bienvenida termina con
// «¿Te avisamos cuando haya buena mar en tu spot?» y un botón que lleva a
// /mar-bueno-si, donde se activa con «Sí, avisadme» (nunca solo por abrir el
// enlace). Solo si el aviso de mar bueno está encendido y la persona aún no
// lo tiene. Medición: eventos email_mar_bueno_vista / aviso_mar_bueno_si con
// origen "email_bienvenida" (CLAUDE.md, «Medición de los emails»).
const PREGUNTA_MAR_BUENO = {
  es: (enlace) => [
    `# 🌊 ¿Te avisamos cuando haya buena mar en tu spot?`,
    `Un toque y te escribimos (como mucho una vez por semana) cuando se venga mar tranquilo en tu spot favorito o en el más cercano a tu base.`,
    `👉 Avisadme cuando haya buena mar: ${enlace}`,
  ],
  en: (enlace) => [
    `# 🌊 Shall we tell you when the sea is good at your spot?`,
    `One tap and we'll email you (at most once a week) when a calm-sea window is coming at your favourite spot or the one closest to your base.`,
    `👉 Tell me when the sea is good: ${enlace}`,
  ],
  pt: (enlace) => [
    `# 🌊 Avisamos quando houver mar bom no seu pesqueiro?`,
    `Um toque e escrevemos-lhe (no máximo uma vez por semana) quando se aproximar mar calmo no seu pesqueiro favorito ou no mais perto da sua base.`,
    `👉 Avisem-me quando houver mar bom: ${enlace}`,
  ],
};

const TEXTOS_BIENVENIDA = {
  pt: {
    asunto: "Bem-vindo à Costaviva: 14 dias de Premium grátis",
    lineas: (fin) => [
      `Olá,`,
      ``,
      `Obrigado por se registar na Costaviva. Tem 14 dias de Premium grátis, sem cartão, até ${fin}.`,
      ``,
      `Com a sua conta gratuita tem: o mapa, as marés, as condições básicas, o índice de mar, o radar, o seu diário de pesca, os grupos, as escamas e o ranking, e o índice de pesca com a janela de atividade num pesqueiro. O Premium é mais potente e especializado: índice e janela em todos os pesqueiros, 7 dias, webcams, camadas do mar, alarme SOS e identificação por fotografia.`,
      ``,
      `Quando a experiência terminar, passa para o plano grátis: é grátis e tudo o que é seu fica guardado. Avisamos uns dias antes.`,
      ``,
      PLANES.pt,
    ],
    adios: `Boas pescarias!`,
  },
  en: {
    asunto: "Welcome to Costaviva: 14 days of Premium, free",
    lineas: (fin) => [
      `Hi,`,
      ``,
      `Thanks for signing up to Costaviva. You have 14 days of Premium for free, no card needed, until ${fin}.`,
      ``,
      `With your free account you get: the map, tides, basic conditions, the sea index, radar, your fishing log, groups, scales and the ranking, and the fishing index with its activity window at one spot. Premium is more powerful and specialised: the index and window at every spot, 7 days, webcams, sea layers, the SOS alarm and photo identification.`,
      ``,
      `When the trial ends you move to the free plan: it's free and everything of yours stays saved. We'll remind you a few days before.`,
      ``,
      PLANES.en,
    ],
    adios: `Tight lines!`,
  },
  es: {
    asunto: "Bienvenido a Costaviva: 14 días de Premium gratis",
    lineas: (fin) => [
      `Hola,`,
      ``,
      `Gracias por darte de alta en Costaviva. Tienes 14 días de Premium gratis, sin tarjeta, hasta el ${fin}.`,
      ``,
      `Con tu cuenta gratuita tienes: el mapa, las mareas, las condiciones básicas, el índice de mar, el radar, tu diario de pesca, los grupos, las escamas y el ranking, y el índice de pesca con su ventana de actividad en un spot. Premium es más potente y especializado: índice y ventana en todos los spots, 7 días, webcams, capas del mar, alarma SOS e identificación por foto.`,
      ``,
      `Cuando acabe la prueba pasas al plan gratuito: es gratis y todo lo tuyo se queda guardado. Te avisaremos unos días antes.`,
      ``,
      PLANES.es,
    ],
    adios: `¡Buena pesca!`,
  },
};

// enlaceMarBueno: el de /mar-bueno-si de esa persona, o null (sin pregunta).
export function emailBienvenida(pruebaTerminaEn, idioma = "es", enlaceMarBueno = null) {
  const l = idioma === "en" || idioma === "pt" ? idioma : "es";
  const T = TEXTOS_BIENVENIDA[l];
  const lineas = [
    ...T.lineas(fecha(pruebaTerminaEn, l)),
    ...(enlaceMarBueno ? [``, ...PREGUNTA_MAR_BUENO[l](enlaceMarBueno)] : []),
    ``,
    T.adios,
    ...PIE,
  ];
  return {
    asunto: T.asunto,
    cuerpo: textoDesdeLineas(lineas),
    html: htmlDesdeLineas(lineas, { idioma: l, titulo: T.asunto }),
  };
}

export function emailRecordatorio(finEn, idioma = "es") {
  if (idioma === "pt") {
    return {
      asunto: `A sua experiência Premium na Costaviva termina a ${fecha(finEn, "pt")}`,
      cuerpo: [
        `Olá,`,
        ``,
        `A sua experiência grátis de Premium termina a ${fecha(finEn, "pt")}. Depois continua com a sua conta gratuita: mapa, marés, condições básicas, diário de pesca, grupos, escamas e o índice de pesca num pesqueiro. Os seus dados ficam guardados.`,
        ``,
        `Se quiser continuar com o Premium, pode subscrever antes:`,
        ``,
        PLANES.pt,
        ``,
        `Se não, não precisa de fazer nada.`,
        ...PIE,
      ].join("\n"),
    };
  }
  if (idioma === "en") {
    return {
      asunto: `Your Costaviva Premium trial ends on ${fecha(finEn, "en")}`,
      cuerpo: [
        `Hi,`,
        ``,
        `Your free Premium trial ends on ${fecha(finEn, "en")}. After that you carry on with your free account: map, tides, basic conditions, fishing log, groups, scales and the fishing index at one spot. Your data stays saved.`,
        ``,
        `If you'd like to keep Premium, you can subscribe before then:`,
        ``,
        PLANES.en,
        ``,
        `If not, you don't need to do anything.`,
        ...PIE,
      ].join("\n"),
    };
  }
  return {
    asunto: `Tu prueba de Premium en Costaviva termina el ${fecha(finEn)}`,
    cuerpo: [
      `Hola,`,
      ``,
      `Tu prueba gratis de Premium termina el ${fecha(finEn)}. Después sigues con tu cuenta gratuita: mapa, mareas, condiciones básicas, diario de pesca, grupos, escamas y el índice de pesca en un spot. Tus datos se guardan.`,
      ``,
      `Si quieres seguir con Premium, puedes suscribirte antes:`,
      ``,
      PLANES.es,
      ``,
      `Si no, no hace falta que hagas nada.`,
      ...PIE,
    ].join("\n"),
  };
}

export function emailPasoAGratis(idioma = "es") {
  if (idioma === "pt") {
    return {
      asunto: "A sua experiência Premium na Costaviva terminou",
      cuerpo: [
        `Olá,`,
        ``,
        `A sua experiência grátis de Premium terminou e continua com a sua conta gratuita. Com ela tem: o mapa, as marés, as condições básicas, o seu diário de pesca, os grupos, as escamas e o índice de pesca num pesqueiro.`,
        ``,
        `As suas saídas, capturas, fotografias e locais continuam guardados. Se subscrever o Premium em qualquer altura, volta a ter o índice em todos os pesqueiros, os 7 dias, as webcams, as camadas do mar, o alarme SOS e a identificação por fotografia.`,
        ``,
        PLANES.pt,
        ``,
        `Obrigado por ter experimentado.`,
        ...PIE,
      ].join("\n"),
    };
  }
  if (idioma === "en") {
    return {
      asunto: "Your Costaviva Premium trial has ended",
      cuerpo: [
        `Hi,`,
        ``,
        `Your free Premium trial has ended, and you carry on with your free account. With it you get: the map, tides, basic conditions, your fishing log, groups, scales and the fishing index at one spot.`,
        ``,
        `Your trips, catches, photos and spots are saved. If you subscribe to Premium at any time, you get the index at every spot, 7 days, webcams, sea layers, the SOS alarm and photo identification again.`,
        ``,
        PLANES.en,
        ``,
        `Thanks for trying it.`,
        ...PIE,
      ].join("\n"),
    };
  }
  return {
    asunto: "Tu prueba de Premium en Costaviva ha terminado",
    cuerpo: [
      `Hola,`,
      ``,
      `Tu prueba gratis de Premium ha terminado y sigues con tu cuenta gratuita. Con ella tienes: el mapa, las mareas, las condiciones básicas, tu diario de pesca, los grupos, las escamas y el índice de pesca en un spot.`,
      ``,
      `Tus salidas, capturas, fotos y ubicaciones siguen guardadas. Si te suscribes a Premium en cualquier momento, vuelves a tener el índice en todos los spots, los 7 días, las webcams, las capas del mar, la alarma SOS y la identificación por foto.`,
      ``,
      PLANES.es,
      ``,
      `Gracias por haberla probado.`,
      ...PIE,
    ].join("\n"),
  };
}

// Cuentas de public.accesos_permanentes (2026-10-01): una vez por email, al
// añadirlas a la lista. Texto pedido por el usuario ("como tienes enchufe...").
function emailAccesoPermanente() {
  return {
    asunto: "¡Tienes enchufe! Costaviva es gratis para ti",
    cuerpo: [
      `¡Hola!`,
      ``,
      `Como tienes enchufe, Costaviva es gratis para ti. Para siempre, sin suscripción y sin tarjeta 🎣`,
      ``,
      `Tienes acceso completo: condiciones del mar en tiempo real, webcams en directo y tu cuaderno de pesca con tus salidas y capturas.`,
      ``,
      `Si aún no tienes cuenta, créala con este mismo email:`,
      `https://costaviva.org/login?alta=1`,
      `Si ya la tienes, entra como siempre: https://costaviva.org`,
      ``,
      `¡Buena pesca!`,
      `— Costaviva`,
    ].join("\n"),
  };
}

function json(cuerpo, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function onRequestPost(context) {
  const { env } = context;
  const secretoEsperado = env.CRON_SECRET;
  const secretoRecibido = context.request.headers.get("X-Cron-Secret");
  if (!secretoValido(secretoRecibido, secretoEsperado)) {
    return json({ error: "no autorizado" }, 401);
  }

  const resendKey = env.RESEND_API_KEY;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const adminEmail = env.ADMIN_EMAIL;
  if (!resendKey || !serviceRoleKey) {
    return json({ error: "aviso de fin de prueba no configurado todavía" }, 501);
  }

  const cabeceras = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "content-type": "application/json",
  };

  async function rpc(nombre, cuerpo = {}) {
    const resp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, {
      method: "POST",
      headers: cabeceras,
      body: JSON.stringify(cuerpo),
    }, TIEMPO.lote);
    if (!resp.ok) throw new Error(`rpc ${nombre} HTTP ${resp.status}: ${await resp.text()}`);
    const texto = await resp.text();
    return texto ? JSON.parse(texto) : null;
  }

  // remitente/responderA: el del día 14 con el spot gratis sale de Mikel
  // (datos@, functions/_lib/spot-gratis.js); los demás, del de siempre.
  async function enviar(para, { asunto, cuerpo, html, cabeceras, remitente, responderA }, campana) {
    const envio = await enviarEmail(env, { from: remitente, replyTo: responderA, to: para, subject: asunto, text: cuerpo, html, headers: cabeceras, campana });
    // El detalle de Resend nunca va a la respuesta: puede traer el email del
    // destinatario. El helper ya lo deja en el log; aquí solo el código.
    if (!envio.ok) throw new Error(envio.error);
  }

  async function avisarAdmin(asunto, lineas) {
    if (!adminEmail) return;
    try {
      await enviar(adminEmail, { asunto: `Costaviva: ${asunto}`, cuerpo: lineas.join("\n") });
    } catch (e) {
      console.error(`avisar-fin-prueba: no se pudo avisar al admin: ${String(e)}`);
    }
  }

  const resultado = { bienvenidas: 0, recordados: 0, dato_spot: 0, desactivados: 0, permanentes: 0, invitaciones: 0, recordatorios_spot: 0, fallos: 0 };
  const errores = [];

  // Un paso: pide la lista a Postgres, aplica la guarda de volumen si toca,
  // y para cada persona manda el email y SOLO entonces marca.
  // argsMarcar: los pasos de prueba marcan por user_id; el de acceso
  // permanente, por email (la persona puede no tener cuenta aún).
  // opcional: si la función de la lista aún no existe (migración sin aplicar,
  // HTTP 404 de PostgREST), se avisa en el log y no se pone en rojo.
  // campana: el utm_campaign de los enlaces de ese email (functions/_lib/utm.js).
  async function paso({ nombre, lista, limitar, email, marcar, contador, campana, argsMarcar = (u) => ({ p_user_id: u.user_id }), opcional = false, despues = null }) {
    try {
      const pendientes = (await rpc(lista)) || [];
      if (limitar && pendientes.length > LIMITE_POR_PASADA) {
        errores.push(`${nombre}: ${pendientes.length} cuentas, por encima del límite; no se ha hecho ninguna`);
        await avisarAdmin(`${nombre} de fin de prueba FRENADO`, [
          `La pasada iba a hacer el paso "${nombre}" con ${pendientes.length} cuentas de golpe (límite: ${LIMITE_POR_PASADA}).`,
          `No se ha hecho ninguna. Si son usuarios reales con la prueba vencida y quieres seguir, sube el límite en functions/avisar-fin-prueba.js.`,
        ]);
        return [];
      }
      const hechos = [];
      for (const u of pendientes) {
        if (!u.email) continue;
        try {
          const e = await email(u);
          await enviar(u.email, e, e.campana || campana);
          const marcado = await rpc(marcar, argsMarcar(u));
          // desactivar devuelve false si se suscribió entre la lista y ahora.
          if (marcado === false) continue;
          if (despues) await despues(u);
          resultado[contador]++;
          hechos.push(u.email);
        } catch (e) {
          console.error(`avisar-fin-prueba: ${nombre} ${u.user_id ?? "(sin cuenta)"}: ${String(e)}`);
          resultado.fallos++;
        }
      }
      return hechos;
    } catch (e) {
      if (opcional && /HTTP 404/.test(String(e))) {
        console.warn(`avisar-fin-prueba: ${nombre}: ${lista}() no existe todavía; paso omitido`);
        return [];
      }
      errores.push(`${nombre}: ${String(e)}`);
      return [];
    }
  }

  // Token del aviso de mar bueno para la pregunta del final (experimento 1).
  // Si no llega o ya lo tiene activado, la bienvenida sale sin la pregunta.
  const conMarBueno = avisoMarBuenoActivo(env);
  async function enlaceMarBueno(u) {
    if (!conMarBueno) return null;
    try {
      const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/perfiles?id=eq.${encodeURIComponent(u.user_id)}&select=aviso_mar_bueno,aviso_mar_bueno_token`, { headers: cabeceras }, TIEMPO.lote);
      if (!r.ok) throw new Error(`perfil HTTP ${r.status}`);
      const [p] = await r.json();
      if (!p || p.aviso_mar_bueno || !TOKEN_MAR_BUENO_RE.test(String(p.aviso_mar_bueno_token || ""))) return null;
      return enlaceActivarMarBueno(p.aviso_mar_bueno_token, u.idioma);
    } catch (e) {
      console.error(`avisar-fin-prueba: token de mar bueno ${u.user_id}: ${String(e)}`);
      return null;
    }
  }
  await paso({
    nombre: "bienvenida",
    lista: "usuarios_bienvenida_pendiente_email",
    limitar: false,
    email: async (u) => emailBienvenida(u.prueba_termina_en, u.idioma, await enlaceMarBueno(u)),
    marcar: "marcar_bienvenida_email",
    contador: "bienvenidas",
    campana: "bienvenida",
  });

  // El recordatorio fija la fecha de fin de la prueba. El primer día incluye a
  // los usuarios de antes de este cambio con la prueba ya vencida: por eso
  // lleva guarda de volumen.
  await paso({
    nombre: "recordatorio",
    lista: "usuarios_fin_prueba_pendiente_recordatorio",
    limitar: true,
    email: (u) => emailRecordatorio(u.desactivar_en, u.idioma),
    marcar: "marcar_fin_prueba_recordatorio",
    contador: "recordados",
    campana: "recordatorio-prueba",
  });

  // «El dato de tu spot» (2026-12-25, Mikel: «Monta el email con el dato de
  // su spot»): del día 12 al fin de la prueba, una vez por cuenta. Apagado
  // salvo DATO_SPOT_ACTIVO=true. Sus guardas (ciclo, volumen, marca tras
  // Resend, de 9 a 21 h) viven en dato-spot-envio-unico.js; aquí, el aviso al
  // admin si la guarda de volumen lo frena.
  if (datoSpotActivo(env)) {
    try {
      const r = await ejecutarDatoSpot({ env, modo: "cron", origen: new URL(context.request.url).origin });
      resultado.dato_spot = r.cuerpo?.enviados || 0;
      resultado.fallos += r.cuerpo?.fallos || 0;
      if (r.cuerpo?.error === "guarda de volumen") {
        errores.push(`dato del spot: ${r.cuerpo.cuentas} cuentas, por encima del límite; no se ha enviado ninguno`);
        await avisarAdmin("dato del spot de la prueba FRENADO", [
          `La pasada iba a mandar «El dato de tu spot» a ${r.cuerpo.cuentas} cuentas de golpe (límite: ${LIMITE_DATO_SPOT}).`,
          `No se ha enviado ninguno. Si son pruebas reales, usa el envío único (dato-spot-envio-unico.yml) o sube el límite en functions/dato-spot-envio-unico.js.`,
        ]);
      } else if (r.status !== 200 && r.cuerpo?.error) {
        errores.push(`dato del spot: ${r.cuerpo.error}`);
      }
    } catch (e) {
      errores.push(`dato del spot: ${String(e)}`);
    }
  }

  // Spot gratis (2026-12-24, migración 20261224120000): con
  // SPOT_GRATIS_ACTIVO=true el email del día 14 es el personal de Mikel «Te
  // regalamos tu spot» (desde el 2026-12-26) con su enlace, y queda marcado como
  // ofrecido (spot_gratis_email_en). Si los datos del spot no llegan (p. ej.
  // sin la migración), sale el email de siempre: nunca se retrasa el paso.
  const conSpotGratis = spotGratisActivo(env);
  const ofrecidos = new Set();
  async function emailFin(u) {
    if (conSpotGratis) {
      try {
        const [d] = (await rpc("spot_gratis_datos_email", { p_user_id: u.user_id })) || [];
        if (d?.token) {
          ofrecidos.add(u.user_id);
          return { ...emailOfertaSpotGratis({ tipo: "fin", idioma: u.idioma, token: d.token, spot: sugerirSpot(d) }), campana: "spot-gratis-fin" };
        }
      } catch (e) {
        console.error(`avisar-fin-prueba: datos del spot gratis ${u.user_id}: ${String(e)}`);
      }
    }
    return emailPasoAGratis(u.idioma);
  }
  const desactivados = await paso({
    nombre: "paso a gratis",
    lista: "usuarios_fin_prueba_pendiente_desactivar",
    limitar: true,
    email: emailFin,
    marcar: "desactivar_usuario_fin_prueba",
    contador: "desactivados",
    campana: "fin-prueba",
    despues: async (u) => {
      if (!ofrecidos.has(u.user_id)) return;
      try { await rpc("marcar_spot_gratis_email", { p_user_id: u.user_id }); } catch (e) { console.error(`avisar-fin-prueba: marcar spot gratis ${u.user_id}: ${String(e)}`); }
    },
  });
  if (desactivados.length) {
    await avisarAdmin(`${desactivados.length} prueba(s) terminada(s) sin suscripción`, [
      `Cuentas que han pasado al plan gratuito (siguen entrando; datos conservados):`,
      ...desactivados.map((e) => `  - ${e}`),
    ]);
  }

  // Sin guarda de volumen: la lista solo la rellena una migración a mano.
  await paso({
    nombre: "acceso permanente",
    lista: "accesos_permanentes_pendiente_aviso",
    limitar: false,
    email: () => emailAccesoPermanente(),
    marcar: "marcar_acceso_permanente_avisado",
    contador: "permanentes",
    campana: "acceso-permanente",
    argsMarcar: (u) => ({ p_email: u.email }),
  });

  // Fin del acceso gratis por invitación (100 %, 2026-10-08, migración
  // 20261008170000): 7 días antes, una vez, invitando a suscribirse. Lo decide
  // invitaciones_pendiente_aviso_fin(). Con guarda de volumen, como el resto
  // de pasos que escriben a usuarios por una fecha.
  await paso({
    nombre: "fin de invitación",
    lista: "invitaciones_pendiente_aviso_fin",
    limitar: true,
    email: (u) => {
      const e = emailFinInvitacion(u);
      return { asunto: e.asunto, cuerpo: e.texto };
    },
    marcar: "marcar_invitacion_aviso_fin",
    contador: "invitaciones",
    campana: "fin-invitacion",
    argsMarcar: (u) => ({ p_id: u.id }),
    opcional: true,
  });

  // Recordatorio del spot gratis a los 30 días de elegirlo (2026-12-24): uno
  // solo, con baja en un clic. Solo con SPOT_GRATIS_ACTIVO=true.
  if (conSpotGratis) {
    await paso({
      nombre: "recordatorio spot gratis",
      lista: "usuarios_spot_gratis_recordatorio",
      limitar: true,
      email: (u) => emailRecordatorioSpotGratis({ idioma: u.idioma, token: u.token, nombre: nombreSpotRecordatorio(u) }),
      marcar: "marcar_spot_gratis_recordatorio",
      contador: "recordatorios_spot",
      opcional: true,
    });
  }

  // Un error de paso (una rpc que no responde, la guarda de volumen) pone el
  // workflow en rojo para que se vea; un fallo con una persona suelta solo
  // cuenta en "fallos" y se reintenta en la pasada siguiente.
  if (errores.length) console.error(`avisar-fin-prueba: ${errores.join(" | ")}`);
  return json({ ...resultado, errores: errores.length }, errores.length ? 502 : 200);
}
