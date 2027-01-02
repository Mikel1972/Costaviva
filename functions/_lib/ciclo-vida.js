// functions/_lib/ciclo-vida.js
// Emails del ciclo de vida tras el alta (2027-01-02, hueco visto por el
// comité: «después del alta no pasa nada»). Lógica pura, sin red ni IA:
// a quién le toca qué, los textos es/en/pt y la baja firmada. La red va en
// functions/avisar-ciclo-vida.js y functions/baja-ciclo-vida.js. Test:
// test/ciclo-vida.test.js. APAGADO hasta que Mikel ponga
// CICLO_VIDA_ACTIVO=true (CLAUDE.md, «Ciclo de vida tras el alta»).
//
// Tres emails, como mucho uno por pasada y persona, y nunca dos en menos de
// HUECO_HORAS entre ellos:
//
//   d1      «Tus primeros pasos» (20-72 h tras el alta, 9-21 h hora local):
//           SOLO los pasos que le faltan de estos tres: guardar su spot, el
//           aviso de mar bueno (solo si está encendido y con su enlace de
//           consentimiento /mar-bueno-si, que activa con «Sí, avisadme») y
//           apuntar su primera salida en el diario. Con los tres hechos, no
//           sale. La bienvenida del alta (avisar-fin-prueba.js) y la de la
//           app (assets/js/bienvenida.js) no se tocan: esto es lo que queda
//           sin hacer al día siguiente.
//   d7      «Lo que Premium te da en <spot>» (días 7-10, 9-21 h local): a
//           quien usó la app después del primer día, sin suscripción ni
//           acceso por otra vía, con el cobro abierto (COBRO_ACTIVO). Precios
//           de su zona desde precios-zonas.json (mensual, anual con su ahorro
//           calculado y, si quedan plazas, fundador). Sin descuentos,
//           pruebas extra ni urgencia inventados.
//   diario  «¿Saliste con la buena mar?» (30-60 h después de un aviso de mar
//           bueno, 17-22 h local): a quien tiene el aviso activado y no ha
//           apuntado ninguna salida desde ese aviso. Como mucho uno cada
//           DIAS_ENTRE_DIARIO días y se deja de mandar tras
//           MAX_DIARIO_SIN_RESPUESTA seguidos sin ninguna salida apuntada.
//
// Nunca: email sin confirmar, borradas, anónimas, bloqueadas, pausadas
// (aprobado=false), el admin y sus alias, ni quien se dio de baja de
// cualquier email nuestro (las columnas *_baja_en de perfiles,
// app_metadata.baja_novedades o app_metadata.baja_ciclo_vida).
// Lo enviado se apunta en app_metadata.ciclo_vida (API de admin), sin cambio
// de esquema y SOLO tras confirmar Resend (E8).

import { ORIGEN, sugerirSpot } from "./spot-gratis.js";
import { enlaceActivarMarBueno } from "./mar-bueno-si.js";
import { TOKEN_RE as TOKEN_MAR_BUENO_RE } from "./mar-bueno.js";
import { tablaZona } from "./precios.js";
// «agua turbia» = el color del agua de las cámaras: solo con su interruptor.
import { AGUA_CAMARAS_VISIBLE } from "../../assets/js/agua-camaras.js";
import { regionPorCoordenadas, zonaPorCoordenadas, zonaDeSpot, ZONA_POR_DEFECTO } from "../../assets/js/regiones.js";

export const MARCA = "ciclo_vida"; // app_metadata.ciclo_vida = { d1, d7, diario: [..], diario_aviso }
export const MARCA_BAJA = "baja_ciclo_vida"; // app_metadata.baja_ciclo_vida = fecha
export const CAMPANAS = Object.freeze({ d1: "vida-d1-primeros-pasos", d7: "vida-d7-premium", diario: "vida-diario-mar-bueno" });
export const TIPOS = Object.freeze(["d1", "d7", "diario"]);
export const HUECO_HORAS = 48; // entre dos emails de este ciclo
export const DIAS_ENTRE_DIARIO = 14;
export const MAX_DIARIO_SIN_RESPUESTA = 3;
export const BAJAS = ["aviso_mar_bueno_baja_en", "consejos_prueba_baja_en", "aviso_temporal_baja_en", "spot_gratis_recordatorio_baja_en", "finde_baja_en"];
// Estados de suscripción que no cuentan como suscriptor (los de fin_prueba_fuera_de_ciclo).
const SIN_SUSCRIPCION = new Set(["", "incomplete", "incomplete_expired"]);
const HORA = 3600000;
const DIA = 24 * HORA;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const FIRMA_RE = /^[0-9a-f]{32}$/;

// Ventanas (horas desde el alta o desde el aviso) y horas locales de envío.
export const VENTANA = Object.freeze({
  d1: { desde: 20 * HORA, hasta: 72 * HORA, hora: [9, 21] },
  d7: { desde: 7 * DIA, hasta: 10 * DIA, hora: [9, 21] },
  diario: { desde: 30 * HORA, hasta: 60 * HORA, hora: [17, 22] },
});

// Interruptor global: solo el texto "true" (apagado por defecto).
export function cicloVidaActivo(env) {
  return String(env?.CICLO_VIDA_ACTIVO || "").trim() === "true";
}
export function idiomaCiclo(idioma) {
  return idioma === "en" || idioma === "pt" ? idioma : "es";
}

export function esAdmin(email, adminEmail) {
  const e = String(email || "").toLowerCase();
  if (e === "admin@costaviva.invalid" || e.startsWith("admin+")) return true;
  const a = String(adminEmail || "").toLowerCase();
  if (!a || !a.includes("@")) return false;
  const [local, dominio] = a.split("@");
  return e === a || (e.startsWith(`${local}+`) && e.endsWith(`@${dominio}`));
}

// Zona horaria de la cuenta: la de su base; sin base, inglés = Nueva Zelanda
// (lo normal en la app en inglés) y el resto, la de por defecto de la app.
export function zonaHorariaCuenta(p, idioma) {
  if (Number.isFinite(p?.base_lat) && Number.isFinite(p?.base_lon)) return zonaPorCoordenadas(p.base_lat, p.base_lon);
  return idioma === "en" ? "Pacific/Auckland" : ZONA_POR_DEFECTO;
}
export function horaLocal(ahora, zona) {
  const h = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: zona }).format(new Date(ahora));
  return Number(h);
}
const enHora = (ahora, zona, [desde, hasta]) => { const h = horaLocal(ahora, zona); return h >= desde && h < hasta; };

export function leerMarca(app) {
  const m = app?.[MARCA];
  const o = m && typeof m === "object" && !Array.isArray(m) ? m : {};
  return { ...o, diario: Array.isArray(o.diario) ? o.diario.filter((x) => Number.isFinite(Date.parse(x))) : [] };
}
export function ultimoEnvio(marca) {
  const fechas = [marca.d1, marca.d7, ...(marca.diario || [])].map((x) => Date.parse(x || "")).filter(Number.isFinite);
  return fechas.length ? Math.max(...fechas) : null;
}
// La marca nueva tras enviar `tipo` (se guarda entera: la API de admin
// sustituye cada clave de primer nivel de app_metadata).
export function marcaTrasEnvio(marca, tipo, ahora, avisoMarBuenoEn = null) {
  const iso = new Date(ahora).toISOString();
  const m = { ...marca, diario: [...(marca.diario || [])] };
  if (tipo === "diario") {
    m.diario = [...m.diario, iso].slice(-5);
    if (avisoMarBuenoEn) m.diario_aviso = avisoMarBuenoEn;
  } else m[tipo] = iso;
  return m;
}

// --- A quién -------------------------------------------------------------

// Filtro común (sin red): cuentas a las que se les puede escribir algo de
// este ciclo. usuarios: /auth/v1/admin/users; perfiles: filas de REST.
export function cuentasBase({ usuarios = [], perfiles = [], ahora = Date.now(), adminEmail = "" } = {}) {
  const perfilDe = new Map(perfiles.map((p) => [p.id, p]));
  const out = [];
  for (const u of usuarios) {
    if (!u?.id || !UUID_RE.test(u.id) || !u.email || !(u.email_confirmed_at || u.confirmed_at)) continue;
    if (u.deleted_at || u.is_anonymous) continue;
    if (u.banned_until && Date.parse(u.banned_until) > ahora) continue;
    if (esAdmin(u.email, adminEmail)) continue;
    const app = u.app_metadata || {};
    if (app[MARCA_BAJA] || app.baja_novedades) continue;
    const p = perfilDe.get(u.id);
    if (!p || p.aprobado === false) continue;
    if (BAJAS.some((c) => p[c])) continue;
    const alta = Date.parse(p.creado_en || u.created_at || "");
    if (!Number.isFinite(alta)) continue;
    const idioma = idiomaCiclo(u.user_metadata?.idioma);
    out.push({ id: u.id, email: u.email, idioma, alta, perfil: p, marca: leerMarca(app), ultimo_login: Date.parse(u.last_sign_in_at || "") || null, zona: zonaHorariaCuenta(p, idioma) });
  }
  return out;
}

// ¿Puede tocarle algo de este ciclo en esta pasada? (para no leer de más:
// favoritos, salidas y eventos solo de estas cuentas).
export function posiblesTipos(c, ahora = Date.now()) {
  const out = [];
  const edad = ahora - c.alta;
  if (!c.marca.d1 && edad >= VENTANA.d1.desde && edad <= VENTANA.d1.hasta) out.push("d1");
  if (!c.marca.d7 && edad >= VENTANA.d7.desde && edad <= VENTANA.d7.hasta) out.push("d7");
  const aviso = Date.parse(c.perfil.aviso_mar_bueno_ultimo_en || "");
  if (c.perfil.aviso_mar_bueno === true && Number.isFinite(aviso)) {
    const desde = ahora - aviso;
    if (desde >= VENTANA.diario.desde && desde <= VENTANA.diario.hasta && c.marca.diario_aviso !== c.perfil.aviso_mar_bueno_ultimo_en) out.push("diario");
  }
  return out;
}

// Qué email le toca a una cuenta ahora (o null y por qué), con lo leído de
// sus tablas: favoritos y propios (spots_favoritos / spots_usuario), salidas
// (creado_en de salidas_pesca), eventos (creado_en de eventos_uso),
// conSuscripcion / excluidaPremium (acceso permanente o invitación del 100 %).
export function decidir(c, { ahora = Date.now(), favoritos = [], propios = [], salidas = [], eventos = [], conSuscripcion = false, excluidaPremium = false, cobroActivo = false, avisoMarBuenoActivo = false } = {}) {
  const ultimo = ultimoEnvio(c.marca);
  if (ultimo && ahora - ultimo < HUECO_HORAS * HORA) return { tipo: null, motivo: "hueco" };
  const tipos = posiblesTipos(c, ahora);
  const tiemposSalidas = salidas.map((s) => Date.parse(s.creado_en || "")).filter(Number.isFinite);
  let motivo = tipos.length ? "fuera_de_hora" : "nada";
  for (const tipo of tipos) {
    if (!enHora(ahora, c.zona, VENTANA[tipo].hora)) continue;
    if (tipo === "d1") {
      const faltan = [];
      if (!favoritos.length && !propios.length) faltan.push("spot");
      if (avisoMarBuenoActivo && c.perfil.aviso_mar_bueno !== true && TOKEN_MAR_BUENO_RE.test(String(c.perfil.aviso_mar_bueno_token || ""))) faltan.push("aviso");
      if (!tiemposSalidas.length) faltan.push("diario");
      if (faltan.length) return { tipo, faltan };
      motivo = "todo_hecho";
    }
    if (tipo === "d7") {
      if (!cobroActivo) { motivo = "cobro_apagado"; continue; }
      if (conSuscripcion || excluidaPremium || c.perfil.desactivado_en) { motivo = "premium"; continue; }
      const despuesDelPrimerDia = c.alta + VENTANA.d1.desde;
      const activo = eventos.some((e) => Date.parse(e.creado_en || "") >= despuesDelPrimerDia) || (c.ultimo_login && c.ultimo_login >= despuesDelPrimerDia);
      if (!activo) { motivo = "inactiva"; continue; }
      return { tipo };
    }
    if (tipo === "diario") {
      const aviso = Date.parse(c.perfil.aviso_mar_bueno_ultimo_en);
      if (tiemposSalidas.some((t) => t >= aviso - 12 * HORA)) { motivo = "ya_apunto"; continue; }
      const previos = c.marca.diario.map((x) => Date.parse(x));
      if (previos.some((t) => ahora - t < DIAS_ENTRE_DIARIO * DIA)) { motivo = "diario_reciente"; continue; }
      const ultimaSalida = tiemposSalidas.length ? Math.max(...tiemposSalidas) : -Infinity;
      if (previos.filter((t) => t > ultimaSalida).length >= MAX_DIARIO_SIN_RESPUESTA) { motivo = "sin_respuesta"; continue; }
      return { tipo, aviso_en: c.perfil.aviso_mar_bueno_ultimo_en };
    }
  }
  return { tipo: null, motivo };
}

// --- Spot y precios del email del día 7 -----------------------------------

// { spot|null, region: "es"|"nz"|null }. Spot: su primer favorito fijo o el
// más cercano a su base (≤ 40 km, sugerirSpot). Región de precios: la del
// spot, la de su base o, sin nada, la del idioma (es/pt → España y Portugal;
// en inglés sin spot ni base no se adivina: null, no se envía).
export function spotYRegion(c, favoritos = []) {
  const fav = favoritos.find((f) => f.spot_slug)?.spot_slug || null;
  const spot = sugerirSpot({ favorito_slug: fav, base_lat: c.perfil.base_lat, base_lon: c.perfil.base_lon });
  const reg = (lat, lon) => {
    const r = regionPorCoordenadas(lat, lon);
    if (r === "nueva_zelanda") return "nz";
    return r === "florida" ? null : "es";
  };
  if (spot) return { spot, region: reg(spot.lat, spot.lon), zona: zonaDeSpot(spot) };
  if (Number.isFinite(c.perfil.base_lat) && Number.isFinite(c.perfil.base_lon)) return { spot: null, region: reg(c.perfil.base_lat, c.perfil.base_lon) };
  return { spot: null, region: c.idioma === "en" ? null : "es" };
}

const ZONA_PRECIOS = { es: "ue_eee", nz: "nz" };
function importe(cent, moneda, idioma) {
  const n = (cent / 100).toFixed(2);
  if (moneda === "NZD") return `NZ$${n}`;
  return idioma === "en" ? `€${n}` : `${n.replace(".", ",")} €`;
}
// Precios de Premium (ámbito regional) de la zona de esa región, de
// precios-zonas.json: los mismos que /suscripcion. Fundador solo si quedan
// plazas (plazasFundador > 0; sin el dato, no se menciona).
export function preciosPremium(config, region, idioma = "es", plazasFundador = null) {
  const zonaId = ZONA_PRECIOS[region];
  if (!zonaId) return null;
  const t = tablaZona(config, zonaId);
  const p = t.planes.regional;
  return {
    moneda: t.moneda,
    mensual: importe(p.mensual, t.moneda, idioma),
    anual: importe(p.anual, t.moneda, idioma),
    ahorro: p.ahorro_anual,
    fundador: Number(plazasFundador) > 0 ? importe(p.fundador_anual, t.moneda, idioma) : null,
  };
}

// --- Baja firmada (sin token en la base de datos) -------------------------
async function hmac(secreto, texto) {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(texto)));
  return [...firma].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
export async function firmaBaja(uid, secreto) {
  if (!secreto) throw new Error("sin secreto");
  return hmac(secreto, `baja-ciclo-vida:${uid}`);
}
export async function firmaBajaValida(uid, firma, secreto) {
  if (!secreto || !UUID_RE.test(String(uid || "")) || !FIRMA_RE.test(String(firma || ""))) return false;
  const buena = await firmaBaja(uid, secreto);
  let dif = 0;
  for (let i = 0; i < buena.length; i++) dif |= buena.charCodeAt(i) ^ firma.charCodeAt(i);
  return dif === 0;
}
export function enlaceBaja(uid, firma, idioma = "es", origen = ORIGEN) {
  return `${origen}/baja-ciclo-vida?u=${encodeURIComponent(uid)}&f=${encodeURIComponent(firma)}&l=${idiomaCiclo(idioma)}`;
}

// --- Textos ----------------------------------------------------------------
function fechaLarga(ms, idioma, zona) {
  return new Date(ms).toLocaleDateString(idioma === "en" ? "en-NZ" : idioma === "pt" ? "pt-PT" : "es-ES", { day: "numeric", month: "long", timeZone: zona });
}

export const T = {
  es: {
    hola: "Hola,",
    adios: "¡Buena pesca!",
    por: "Recibes este email porque te diste de alta en Costaviva. Son unos pocos emails sobre cómo sacarle partido a tu cuenta; como mucho uno cada dos días.",
    baja: "No quiero recibir estos emails",
    d1: {
      asunto: "Tus primeros pasos en Costaviva",
      intro: "Con estos pasos Costaviva te dice cuándo y dónde merece la pena salir a pescar. Te lleva un minuto:",
      spot: (url) => ["# 📍 Guarda tu spot", "Busca el sitio donde pescas y guárdalo como favorito: así ves su índice de pesca y su mejor hora en cuanto abres la app.", `👉 Elegir mi spot: ${url}`],
      aviso: (url) => ["# 🌊 Activa el aviso de mar bueno", "Es gratis: te escribimos (como mucho una vez por semana) cuando se venga mar tranquilo en tu spot.", `👉 Avisadme cuando haya buena mar: ${url}`],
      diario: (url) => ["# 📓 Apunta tu primera salida", "En el diario de pesca guardas dónde fuiste, qué pescaste y con qué condiciones. Con tus salidas, el índice de pesca de tu spot se comprueba y se afina.", `👉 Abrir mi diario: ${url}`],
    },
    d7: {
      asunto: (spot) => (spot ? `Lo que Premium te da en ${spot}` : "Lo que Premium te da en tu costa"),
      intro: (spot, fin) => `Llevas una semana con Costaviva y tu prueba de Premium sigue hasta el ${fin}. Esto es lo que Premium te da${spot ? ` en ${spot}` : ""}:`,
      puntos: (spot, camara) => [
        `- El índice de pesca y la ventana de actividad por horas${spot ? ` en ${spot} y` : ""} en todos tus spots.`,
        "- La previsión de los 7 días, para elegir el mejor día de la semana.",
        `- Las webcams${camara && spot ? `, también la de ${spot},` : ""} y las capas del mar: ${AGUA_CAMARAS_VISIBLE ? "agua turbia, " : ""}clorofila, temperatura, frentes, corrientes y batimetría.`,
        "- La alarma SOS y la identificación de capturas por foto.",
      ],
      precios: (p, zona) => [
        `# Premium en ${zona}`,
        `- ${p.mensual} al mes.`,
        `- ${p.anual} al año (ahorras un ${p.ahorro} % frente a pagar mes a mes).`,
        ...(p.fundador ? [`- Precio de fundador: ${p.fundador} al año, mientras sigas suscrito, para los primeros suscriptores anuales.`] : []),
        `${p.moneda === "EUR" ? "IVA incluido" : "Impuestos incluidos"}; se cancela cuando quieras.`,
      ],
      zonas: { es: "España y Portugal", nz: "Nueva Zelanda" },
      boton: (url) => `👉 Ver los planes: ${url}`,
      gratis: "Si prefieres seguir sin Premium, con tu cuenta gratuita tienes el mapa, las mareas, las condiciones básicas, el índice de mar, el radar, el diario de pesca, los grupos y el índice de pesca con su ventana de actividad en tu spot.",
    },
    diario: {
      asunto: "¿Saliste con la buena mar? Apúntalo en tu diario",
      intro: "Hace poco te avisamos de que venía buena mar en tu spot. Si saliste, apunta la salida en tu diario, aunque no pescaras nada: también cuenta.",
      porque: "Cada salida apuntada nos sirve para comprobar el índice de pesca de tu spot y afinarlo.",
      boton: (url) => `👉 Apuntar mi salida: ${url}`,
    },
  },
  en: {
    hola: "Hi,",
    adios: "Tight lines!",
    por: "You're getting this email because you signed up to Costaviva. It's one of a few emails on getting the most out of your account; at most one every two days.",
    baja: "I don't want these emails",
    d1: {
      asunto: "Your first steps on Costaviva",
      intro: "With these steps Costaviva tells you when and where it's worth going fishing. It takes a minute:",
      spot: (url) => ["# 📍 Save your spot", "Find the place where you fish and save it as a favourite: you'll see its fishing score and best time as soon as you open the app.", `👉 Choose my spot: ${url}`],
      aviso: (url) => ["# 🌊 Turn on the good-sea alert", "It's free: we'll email you (at most once a week) when a calm-sea window is coming at your spot.", `👉 Tell me when the sea is good: ${url}`],
      diario: (url) => ["# 📓 Log your first trip", "Your fishing log keeps where you went, what you caught and the conditions. Your trips are how the fishing score for your spot gets checked and fine-tuned.", `👉 Open my log: ${url}`],
    },
    d7: {
      asunto: (spot) => (spot ? `What Premium gives you at ${spot}` : "What Premium gives you on your coast"),
      intro: (spot, fin) => `You've been on Costaviva for a week and your Premium trial runs until ${fin}. This is what Premium gives you${spot ? ` at ${spot}` : ""}:`,
      puntos: (spot, camara) => [
        `- The hourly fishing score and activity window${spot ? ` at ${spot} and` : ""} at every spot.`,
        "- The 7-day forecast, to pick the best day of the week.",
        `- Webcams${camara && spot ? `, including the one at ${spot},` : ""} and the sea layers: ${AGUA_CAMARAS_VISIBLE ? "murky water, " : ""}chlorophyll, temperature, fronts, currents and bathymetry.`,
        "- The SOS alarm and catch identification by photo.",
      ],
      precios: (p, zona) => [
        `# Premium in ${zona}`,
        `- ${p.mensual} a month.`,
        `- ${p.anual} a year (you save ${p.ahorro}% compared with paying monthly).`,
        ...(p.fundador ? [`- Founder price: ${p.fundador} a year, for as long as you stay subscribed, for the first annual subscribers.`] : []),
        "Tax included; cancel any time.",
      ],
      zonas: { es: "Spain and Portugal", nz: "New Zealand" },
      boton: (url) => `👉 See the plans: ${url}`,
      gratis: "If you'd rather carry on without Premium, your free account gives you the map, tides, basic conditions, the sea index, radar, your fishing log, groups and the fishing score with its activity window at your spot.",
    },
    diario: {
      asunto: "Did you go out with the good sea? Log it",
      intro: "We recently told you a good sea was coming at your spot. If you went out, log the trip, even if you caught nothing: it still counts.",
      porque: "Every trip you log helps us check the fishing score for your spot and fine-tune it.",
      boton: (url) => `👉 Log my trip: ${url}`,
    },
  },
  pt: {
    hola: "Olá,",
    adios: "Boas pescarias!",
    por: "Recebe este email porque se registou na Costaviva. São poucos emails sobre como tirar partido da sua conta; no máximo um a cada dois dias.",
    baja: "Não quero receber estes emails",
    d1: {
      asunto: "Os seus primeiros passos na Costaviva",
      intro: "Com estes passos a Costaviva diz-lhe quando e onde vale a pena ir pescar. Demora um minuto:",
      spot: (url) => ["# 📍 Guarde o seu pesqueiro", "Procure o sítio onde pesca e guarde-o como favorito: assim vê o índice de pesca e a melhor hora assim que abre a app.", `👉 Escolher o meu pesqueiro: ${url}`],
      aviso: (url) => ["# 🌊 Ative o aviso de mar bom", "É grátis: escrevemos-lhe (no máximo uma vez por semana) quando se aproximar mar calmo no seu pesqueiro.", `👉 Avisem-me quando houver mar bom: ${url}`],
      diario: (url) => ["# 📓 Registe a sua primeira saída", "No diário de pesca guarda onde foi, o que pescou e com que condições. Com as suas saídas, o índice de pesca do seu pesqueiro é verificado e afinado.", `👉 Abrir o meu diário: ${url}`],
    },
    d7: {
      asunto: (spot) => (spot ? `O que o Premium lhe dá em ${spot}` : "O que o Premium lhe dá na sua costa"),
      intro: (spot, fin) => `Está há uma semana na Costaviva e a sua experiência Premium continua até ${fin}. Isto é o que o Premium lhe dá${spot ? ` em ${spot}` : ""}:`,
      puntos: (spot, camara) => [
        `- O índice de pesca e a janela de atividade por horas${spot ? ` em ${spot} e` : ""} em todos os seus pesqueiros.`,
        "- A previsão a 7 dias, para escolher o melhor dia da semana.",
        `- As webcams${camara && spot ? `, também a de ${spot},` : ""} e as camadas do mar: ${AGUA_CAMARAS_VISIBLE ? "água turva, " : ""}clorofila, temperatura, frentes, correntes e batimetria.`,
        "- O alarme SOS e a identificação de capturas por foto.",
      ],
      precios: (p, zona) => [
        `# Premium em ${zona}`,
        `- ${p.mensual} por mês.`,
        `- ${p.anual} por ano (poupa ${p.ahorro} % face a pagar mês a mês).`,
        ...(p.fundador ? [`- Preço de fundador: ${p.fundador} por ano, enquanto se mantiver subscrito, para os primeiros subscritores anuais.`] : []),
        `${p.moneda === "EUR" ? "IVA incluído" : "Impostos incluídos"}; cancela quando quiser.`,
      ],
      zonas: { es: "Espanha e Portugal", nz: "Nova Zelândia" },
      boton: (url) => `👉 Ver os planos: ${url}`,
      gratis: "Se preferir continuar sem Premium, com a sua conta grátis tem o mapa, as marés, as condições básicas, o índice de mar, o radar, o diário de pesca, os grupos e o índice de pesca com a janela de atividade no seu pesqueiro.",
    },
    diario: {
      asunto: "Saiu com o mar bom? Registe no seu diário",
      intro: "Há pouco avisámos que vinha mar bom no seu pesqueiro. Se saiu, registe a saída no diário, mesmo que não tenha pescado nada: também conta.",
      porque: "Cada saída registada ajuda-nos a verificar o índice de pesca do seu pesqueiro e a afiná-lo.",
      boton: (url) => `👉 Registar a minha saída: ${url}`,
    },
  },
};

function cerrar(t, baja, lineas, asunto) {
  if (!/^https:\/\/costaviva\.org\/baja-ciclo-vida\?/.test(String(baja || ""))) throw new Error("falta el enlace de baja");
  return {
    asunto,
    lineas: [t.hola, "", ...lineas, "", t.adios, "— Costaviva", ORIGEN, "", "—", t.por, `${t.baja}: ${baja}`],
    cabeceras: { "List-Unsubscribe": `<${baja}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

// faltan: de decidir() (spot, aviso, diario); tokenMarBueno: el de perfiles.
export function emailD1({ idioma = "es", faltan = [], tokenMarBueno = null, baja }) {
  const l = idiomaCiclo(idioma);
  const t = T[l];
  const bloques = [];
  if (faltan.includes("spot")) bloques.push(...t.d1.spot(`${ORIGEN}/tabla`), "");
  if (faltan.includes("aviso") && tokenMarBueno) bloques.push(...t.d1.aviso(enlaceActivarMarBueno(tokenMarBueno, l)), "");
  if (faltan.includes("diario")) bloques.push(...t.d1.diario(`${ORIGEN}/diario`), "");
  if (!bloques.length) throw new Error("sin pasos pendientes");
  return cerrar(t, baja, [t.d1.intro, "", ...bloques.slice(0, -1)], t.d1.asunto);
}

// spot: { nombre, slug } o null; region: es|nz; precios: preciosPremium();
// finPrueba: ms; camara: el spot tiene webcam propia (FUENTE_POR_SPOT).
export function emailD7({ idioma = "es", spot = null, region, precios, finPrueba, zona = ZONA_POR_DEFECTO, camara = false, baja }) {
  const l = idiomaCiclo(idioma);
  const t = T[l];
  if (!precios || !t.d7.zonas[region]) throw new Error("sin precios de la zona");
  const nombre = spot?.nombre || null;
  const lineas = [
    t.d7.intro(nombre, fechaLarga(finPrueba, l, zona)),
    "",
    ...t.d7.puntos(nombre, camara),
    ...(spot?.slug ? ["", `${l === "en" ? "See it" : l === "pt" ? "Ver" : "Verlo"}: ${ORIGEN}/?spot=${encodeURIComponent(spot.slug)}`] : []),
    "",
    ...t.d7.precios(precios, t.d7.zonas[region]),
    "",
    t.d7.boton(`${ORIGEN}/suscripcion`),
    "",
    t.d7.gratis,
  ];
  return cerrar(t, baja, lineas, t.d7.asunto(nombre));
}

export function emailDiario({ idioma = "es", baja }) {
  const l = idiomaCiclo(idioma);
  const t = T[l];
  return cerrar(t, baja, [t.diario.intro, "", t.diario.porque, "", t.diario.boton(`${ORIGEN}/diario`)], t.diario.asunto);
}

const PAGINA = {
  es: { t: "Emails de Costaviva", ok: "Hecho: no te mandaremos más emails de primeros pasos ni de Premium. Los avisos que tengas activados siguen igual.", mal: "Este enlace de baja ha caducado o está incompleto.", ir: "Ir a Costaviva" },
  en: { t: "Costaviva emails", ok: "Done: we won't send you any more first-steps or Premium emails. Any alerts you have turned on stay as they are.", mal: "This unsubscribe link has expired or is incomplete.", ir: "Go to Costaviva" },
  pt: { t: "Emails da Costaviva", ok: "Feito: não lhe enviaremos mais emails de primeiros passos nem do Premium. Os avisos que tiver ativados continuam iguais.", mal: "Este link de cancelamento expirou ou está incompleto.", ir: "Ir para a Costaviva" },
};
export function paginaBaja(ok, idioma = "es") {
  const l = idiomaCiclo(idioma);
  const t = PAGINA[l];
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${t.t}</title>`
    + `<style>body{font-family:system-ui,sans-serif;background:#0b1b2b;color:#f2f5fa;margin:0;padding:40px 16px}main{max-width:480px;margin:0 auto}a{color:#ffc24b}</style></head>`
    + `<body><main><h1>📬 ${t.t}</h1><p>${ok ? t.ok : t.mal}</p><p><a href="/">${t.ir}</a></p></main></body></html>`;
}
