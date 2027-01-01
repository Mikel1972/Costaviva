// functions/_lib/novedades.js
// Email de NOVEDADES, envío único y a mano (2026-12-24, Mikel: «Lanza todo»;
// tono: «Seguimos evolucionando para que te sea aún más útil»). Lógica pura:
// a quién, textos es/en/pt y la baja firmada. La red va en
// functions/novedades-envio-unico.js y functions/baja-novedades.js. Test:
// test/novedades.test.js.
//
// A quién: cuentas con el email confirmado que están en la prueba de 14 días
// o con una suscripción activa (trialing/active; Bizum, con su periodo en
// vigor). Nunca: borradas, anónimas, bloqueadas, pausadas (aprobado=false),
// el admin y sus alias, quien se dio de baja de cualquier email nuestro
// (mar bueno, consejos, temporal, el mar de tu finde, recordatorio del spot gratis o estas
// novedades) ni quien ya lo recibió.
//
// Contenido: SOLO lo que ya está en producción (índice de mar 0-100 con «no
// salgas», la Comunidad; las Escamas solo con ESCAMAS_ACTIVO encendido
// (Mikel, 24/12: «se lanza todo»); y, a quien está en la prueba y con
// SPOT_GRATIS_ACTIVO encendido, que al acabarla podrá quedarse un spot gratis
// para siempre).
// Base legal: clientes informados de su propio servicio; lleva baja en un clic
// (enlace + List-Unsubscribe, RFC 8058).
//
// Lo enviado y las bajas se apuntan en app_metadata (API de admin), sin
// cambio de esquema: novedades.<ID> = fecha y baja_novedades = fecha.

import { ORIGEN } from "./spot-gratis.js";

export const ID_NOVEDADES = "2026-12"; // un envío = un id; otro envío, otro id
export const DIAS_PRUEBA = 14;
const DIA_MS = 86400000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const FIRMA_RE = /^[0-9a-f]{32}$/;

// Interruptor de las Escamas (el mismo de su PR: solo el texto "true").
export function escamasActivo(env) {
  return String(env?.ESCAMAS_ACTIVO || "").trim() === "true";
}

export function idiomaNovedades(idioma) {
  return idioma === "en" || idioma === "pt" ? idioma : "es";
}

export function esAdmin(email, adminEmail) {
  const e = String(email || "").toLowerCase();
  const a = String(adminEmail || "").toLowerCase();
  if (!a || !a.includes("@")) return false;
  const [local, dominio] = a.split("@");
  return e === a || (e.startsWith(`${local}+`) && e.endsWith(`@${dominio}`));
}

export function pagando(s, ahora) {
  if (!s || !["trialing", "active"].includes(s.estado)) return false;
  if (s.metodo_pago === "bizum") return Number.isFinite(Date.parse(s.periodo_actual_fin)) && Date.parse(s.periodo_actual_fin) > ahora;
  return true;
}

export const BAJAS = ["aviso_mar_bueno_baja_en", "consejos_prueba_baja_en", "aviso_temporal_baja_en", "spot_gratis_recordatorio_baja_en", "finde_baja_en"];

// usuarios: los de /auth/v1/admin/users; perfiles y suscripciones, filas de
// REST. Devuelve [{ id, email, idioma, tipo: "prueba"|"premium", novedades }].
export function elegirNovedades({ usuarios = [], perfiles = [], suscripciones = [], ahora = Date.now(), adminEmail = "", id = ID_NOVEDADES } = {}) {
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
    if (app.baja_novedades) continue;
    if (app.novedades && app.novedades[id]) continue;
    let tipo = null;
    if (pagando(subDe.get(u.id), ahora)) tipo = "premium";
    else if (Date.parse(p.creado_en) + DIAS_PRUEBA * DIA_MS > ahora) tipo = "prueba";
    if (!tipo) continue;
    out.push({ id: u.id, email: u.email, idioma: idiomaNovedades(u.user_metadata?.idioma), tipo, novedades: app.novedades && typeof app.novedades === "object" ? app.novedades : {} });
  }
  return out;
}

// --- Baja firmada (sin token en la base de datos) -------------------------
// HMAC-SHA256 de "baja-novedades:<uid>" con CRON_SECRET, 32 hex. Solo sirve
// para APAGAR estas novedades de esa cuenta.
async function hmac(secreto, texto) {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(texto)));
  return [...firma].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
export async function firmaBaja(uid, secreto) {
  if (!secreto) throw new Error("sin secreto");
  return hmac(secreto, `baja-novedades:${uid}`);
}
export async function firmaBajaValida(uid, firma, secreto) {
  if (!secreto || !UUID_RE.test(String(uid || "")) || !FIRMA_RE.test(String(firma || ""))) return false;
  const buena = await firmaBaja(uid, secreto);
  let dif = 0;
  for (let i = 0; i < buena.length; i++) dif |= buena.charCodeAt(i) ^ firma.charCodeAt(i);
  return dif === 0;
}
export function enlaceBajaNovedades(uid, firma, idioma = "es", origen = ORIGEN) {
  return `${origen}/baja-novedades?u=${encodeURIComponent(uid)}&f=${encodeURIComponent(firma)}&l=${idiomaNovedades(idioma)}`;
}

// --- Textos ----------------------------------------------------------------
const T = {
  es: {
    asunto: "Seguimos evolucionando para que Costaviva te sea aún más útil",
    hola: "Hola,",
    intro: "Seguimos evolucionando para que Costaviva te sea aún más útil. Esto es lo nuevo:",
    mar: [
      "# 🌊 Índice de mar de 0 a 100",
      "Cuanto más alto, mejor está el mar: de 80 a 100, perfecto (verde); por debajo de 20, «no salgas» (violeta). Lo ves en el mapa, en la tabla y en cada spot.",
      `👉 Ver el índice de mar: ${ORIGEN}/`,
    ],
    comunidad: [
      "# 🎣 Comunidad",
      "Publica tus capturas desde el diario y mira las de otros pescadores por especie y por zona. Cada publicación se revisa antes de salir.",
      `👉 Abrir la Comunidad: ${ORIGEN}/comunidad`,
    ],
    escamas: [
      "# 🐟 Escamas",
      "Gana escamas compartiendo tus capturas en la Comunidad y sube de nivel con meses de Premium gratis: Marinero, 1 mes; Patrón, 3 meses; Capitán, 1 año. Y además, ranking mensual por país y récord por especie verificado.",
      `Bases de Escamas: ${ORIGEN}/escamas-bases`,
    ],
    spot: [
      "# 📌 Cuando acabe tu prueba",
      "Podrás quedarte un spot gratis para siempre, con su índice de pesca de hoy y mañana. Ese día te lo ofrecemos por email, en un clic.",
    ],
    adios: "¡Buena pesca!",
    por: { prueba: "Recibes este email porque tienes una cuenta de Costaviva en la prueba gratis y te contamos las novedades de tu propio servicio. Es un envío puntual.", premium: "Recibes este email porque tienes una cuenta de Costaviva con Premium y te contamos las novedades de tu propio servicio. Es un envío puntual." },
    baja: "Darme de baja de las novedades",
  },
  en: {
    asunto: "We keep improving Costaviva to make it even more useful for you",
    hola: "Hi,",
    intro: "We keep improving Costaviva to make it even more useful for you. Here's what's new:",
    mar: [
      "# 🌊 A 0–100 sea index",
      "The higher it is, the better the sea: 80 to 100 is perfect (green); below 20 means \"stay home\" (purple). You'll see it on the map, in the table and at every spot.",
      `👉 See the sea index: ${ORIGEN}/`,
    ],
    comunidad: [
      "# 🎣 Community",
      "Post your catches from your log and see other anglers' catches by species and by area. Every post is reviewed before it goes live.",
      `👉 Open the Community: ${ORIGEN}/comunidad`,
    ],
    escamas: [
      "# 🐟 Scales",
      "Earn scales by sharing your catches in the Community and level up for free months of Premium: Sailor, 1 month; Skipper, 3 months; Captain, 1 year. Plus a monthly ranking by country and verified species records.",
      `Scales rules: ${ORIGEN}/en/scales-rules`,
    ],
    spot: [
      "# 📌 When your trial ends",
      "You'll be able to keep one spot free, forever, with its fishing score for today and tomorrow. We'll offer it to you by email that day, in one click.",
    ],
    adios: "Tight lines!",
    por: { prueba: "You're getting this email because you have a Costaviva account on the free trial and we're telling you what's new in your own service. It's a one-off email.", premium: "You're getting this email because you have a Costaviva Premium account and we're telling you what's new in your own service. It's a one-off email." },
    baja: "Unsubscribe from news emails",
  },
  pt: {
    asunto: "Continuamos a evoluir para que a Costaviva lhe seja ainda mais útil",
    hola: "Olá,",
    intro: "Continuamos a evoluir para que a Costaviva lhe seja ainda mais útil. Estas são as novidades:",
    mar: [
      "# 🌊 Índice de mar de 0 a 100",
      "Quanto mais alto, melhor está o mar: de 80 a 100, perfeito (verde); abaixo de 20, «não saia» (violeta). Vê-o no mapa, na tabela e em cada pesqueiro.",
      `👉 Ver o índice de mar: ${ORIGEN}/`,
    ],
    comunidad: [
      "# 🎣 Comunidade",
      "Publique as suas capturas a partir do diário e veja as de outros pescadores por espécie e por zona. Cada publicação é revista antes de sair.",
      `👉 Abrir a Comunidade: ${ORIGEN}/comunidad`,
    ],
    escamas: [
      "# 🐟 Escamas",
      "Ganhe escamas ao partilhar as suas capturas na Comunidade e suba de nível com meses de Premium grátis: Marinheiro, 1 mês; Mestre, 3 meses; Capitão, 1 ano. E ainda ranking mensal por país e recorde por espécie verificado.",
      `Regras das Escamas: ${ORIGEN}/pt/regras-escamas`,
    ],
    spot: [
      "# 📌 Quando a sua experiência terminar",
      "Poderá ficar com um pesqueiro grátis para sempre, com o índice de pesca de hoje e amanhã. Nesse dia oferecemos-lho por email, num clique.",
    ],
    adios: "Boas pescarias!",
    por: { prueba: "Recebe este email porque tem uma conta Costaviva na experiência grátis e contamos-lhe as novidades do seu próprio serviço. É um envio pontual.", premium: "Recebe este email porque tem uma conta Costaviva com Premium e contamos-lhe as novidades do seu próprio serviço. É um envio pontual." },
    baja: "Cancelar a receção das novidades",
  },
};

// { asunto, lineas, cabeceras }: las líneas sirven para el texto
// (textoDesdeLineas) y para el HTML (htmlDesdeLineas).
// conEscamas: solo con ESCAMAS_ACTIVO encendido (escamasActivo).
export function emailNovedades({ idioma = "es", tipo = "prueba", conSpotGratis = false, conEscamas = false, baja }) {
  if (!/^https:\/\/costaviva\.org\/baja-novedades\?/.test(String(baja || ""))) throw new Error("falta el enlace de baja");
  const l = idiomaNovedades(idioma);
  const t = T[l];
  const lineas = [
    t.hola, "",
    t.intro, "",
    ...t.mar, "",
    ...t.comunidad, "",
    ...(conEscamas ? [...t.escamas, ""] : []),
    ...(tipo === "prueba" && conSpotGratis ? [...t.spot, ""] : []),
    t.adios,
    "— Costaviva",
    ORIGEN,
    "",
    "—",
    t.por[tipo === "premium" ? "premium" : "prueba"],
    `${t.baja}: ${baja}`,
  ];
  return {
    asunto: t.asunto,
    lineas,
    cabeceras: { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

const PAGINA = {
  es: { t: "Novedades de Costaviva", ok: "Hecho: te hemos dado de baja de las novedades. Los avisos que tengas activados siguen igual.", mal: "Este enlace de baja ha caducado o está incompleto.", ir: "Ir a Costaviva" },
  en: { t: "Costaviva news", ok: "Done: you are unsubscribed from news emails. Any alerts you have turned on stay as they are.", mal: "This unsubscribe link has expired or is incomplete.", ir: "Go to Costaviva" },
  pt: { t: "Novidades da Costaviva", ok: "Feito: cancelámos a receção das novidades. Os avisos que tiver ativados continuam iguais.", mal: "Este link de cancelamento expirou ou está incompleto.", ir: "Ir para a Costaviva" },
};
export function paginaBajaNovedades(ok, idioma = "es") {
  const l = idiomaNovedades(idioma);
  const t = PAGINA[l];
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${t.t}</title>`
    + `<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:40px 16px}main{max-width:480px;margin:0 auto}a{color:#ffc24b}</style></head>`
    + `<body><main><h1>📬 ${t.t}</h1><p>${ok ? t.ok : t.mal}</p><p><a href="/">${t.ir}</a></p></main></body></html>`;
}
