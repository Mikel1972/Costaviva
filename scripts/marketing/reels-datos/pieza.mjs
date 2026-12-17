// scripts/marketing/reels-datos/pieza.mjs — la pieza y su Issue (lógica
// pura, test/reels-datos.test.js). Mismo formato que los Issues #829/#849
// para que «Publicar post de Instagram» (publicar-pieza.mjs) la publique con
// solo el número del Issue. El robot NUNCA publica: la pieza lleva
// `soloManual: true` y publicar-con-veto.mjs la salta aunque alguien active
// PUBLICACION_AUTOMATICA.
import { incrustarPieza } from "../pieza-issue.mjs";
import { diaSemana, ddmm } from "./formato.mjs";
import { corregirTerminos } from "./terminos.mjs";

// Hora fuerte local de cada mercado. NZ a las 19:30 desde el 2026-12-13 (la
// misma secuencia en los tres países, secuencia.mjs); antes, 07:00.
export const HORA = { es: "18:30", nz: "19:30", pt: "18:30" };
// Madrid a propósito: es la hora del mercado español (la del calendario de
// publicación y de los Issues), no la de un spot.
// Portugal (2026-12-13): mercado propio en portugués, solo a mano hasta que
// exista su cuenta de Instagram.
export const ZONA_HORARIA = { es: "Europe/Madrid", nz: "Pacific/Auckland", pt: "Europe/Lisbon" };
export const CARPETA = "assets/marketing/reels/datos";
export const URL_BASE = "https://costaviva.org";

export function fechaLocal(ahora, zonaHoraria) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zonaHoraria, year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

function masDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Primer día desde pasado mañana (hora del mercado) sin otro Issue de
// marketing abierto del mismo mercado: así Mikel tiene al menos un día para
// verlo y no se pisan dos piezas.
// ocupadas: [{ fecha: "AAAA-MM-DD", mercado }]
// desde: 2 = pasado mañana (lo normal); 1 = mañana (temporal: tiene que salir antes del pico).
export function proponerHueco({ mercado, ahora = new Date(), ocupadas = [], desde = 2 }) {
  const hoy = fechaLocal(ahora, ZONA_HORARIA[mercado]);
  const tomadas = new Set(ocupadas.filter((o) => (o.mercado || "es") === mercado).map((o) => o.fecha));
  for (let i = desde; i < 30; i++) {
    const f = masDias(hoy, i);
    if (!tomadas.has(f)) return { fecha: f, hora: HORA[mercado] };
  }
  return { fecha: masDias(hoy, 30), hora: HORA[mercado] };
}

// "2026-12-15" + "18:30" en Europe/Madrid -> Date (UTC).
export function momentoUtc(fecha, hora, tz) {
  const supuesto = new Date(`${fecha}T${hora}:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(supuesto).map((x) => [x.type, x.value]));
  const visto = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(supuesto.getTime() - (visto - supuesto.getTime()));
}

export function nombreFichero({ fecha, formato, zona }) {
  return `${fecha}-${formato}-${zona}`;
}

export function campana({ fecha, formato, zona }) {
  // Las de NZ llevan «-nz-» (mercadoDePublicada de veto.mjs); las zonas de NZ ya empiezan por «nz-».
  // Las del mercado de Portugal, «-pt-» (zonas «pt-…», 2026-12-13).
  return `${fecha.replace(/-/g, "")}-reel-datos-${formato}-${zona}`;
}

export function construirPieza({ fecha, hora, mercado, formato, zona, gancho, captionInstagram, captionFacebook, clip = "copernicus", creadoEn = new Date().toISOString(), portadaMs = null }) {
  const nombre = nombreFichero({ fecha, formato, zona });
  const c = campana({ fecha, formato, zona });
  return {
    tipo: `reel-datos-${formato}-${zona}`,
    esReel: true,
    publicUrl: `${URL_BASE}/${CARPETA}/${nombre}.mp4`,
    campana: c,
    fecha,
    hora,
    dia: diaSemana(fecha, "es"),
    mercado,
    clip: { carpeta: "datos", fichero: `${clip}-${formato}-${zona}`, personaIdentificable: false },
    // Expresiones vetadas en los textos (2026-12-14, terminos.mjs): golfo de Bizkaia / Cantábrico.
    captionInstagram: corregirTerminos(captionInstagram),
    captionFacebook: corregirTerminos(captionFacebook),
    creadoEn,
    soloManual: true,
    // Cuenta de Instagram/Facebook de la pieza (cuentas.mjs): la de su
    // mercado, nunca la de España para NZ o Portugal.
    cuenta: mercado,
    formato,
    zona,
    gancho,
    hojaUrl: `${URL_BASE}/${CARPETA}/${nombre}-hoja.jpg`,
    // Portada del reel en Instagram (thumb_offset, publicar-pieza.mjs); sin
    // ella, Instagram usa el primer fotograma (2026-12-17, Cantabria v4).
    ...(Number.isFinite(portadaMs) ? { portadaMs } : {}),
  };
}

export function tituloIssue(p) {
  return `🎬 Reel Instagram + Facebook — ${p.tipo} — ${p.dia} ${ddmm(p.fecha)} a las ${p.hora}`;
}

// porque: líneas de texto (elección del robot y cifras), sin datos personales.
// motivoHora: por qué ese día y esa hora (franjas.mjs), a la vista.
export function cuerpoIssue(p, porque = [], { motivoHora = null } = {}) {
  const zona = p.mercado === "nz" ? "hora de Nueva Zelanda" : p.mercado === "pt" ? "hora de Portugal" : "hora de España";
  return [
    `Pieza preparada para **${p.dia} ${ddmm(p.fecha)} a las ${p.hora}** (${zona}). Aún no se ha publicado nada.`,
    "",
    "**Borrador del robot de reels de datos: solo sale a mano, con el sí de Mikel** (la publicación automática lo salta aunque se active).",
    "",
    ...(motivoHora ? [`🕒 ${motivoHora}`, ""] : []),
    ...(p.mercado === "pt" ? ["⏸ **Pendiente de cuenta de Instagram de Portugal**: no se publica en la cuenta de España. «Publicar post de Instagram» la rechaza mientras no existan `META_IG_BUSINESS_ACCOUNT_ID_PT`, `META_PAGE_ID_PT` y el secret `META_PAGE_ACCESS_TOKEN_PT`.", ""] : []),
    ...(p.mercado === "nz" ? ["⏸ **Solo para la cuenta de Nueva Zelanda (@costaviva.nz)**: no se publica en la de España. «Publicar post de Instagram» la rechaza mientras no existan `META_IG_BUSINESS_ACCOUNT_ID_NZ`, `META_PAGE_ID_NZ` y el secret `META_PAGE_ACCESS_TOKEN_NZ`.", ""] : []),
    `🎬 Vídeo: ${p.publicUrl}`,
    "",
    `🖼 Hoja de contactos: ${p.hojaUrl}`,
    "",
    "**Texto para Instagram:**",
    "",
    "```",
    p.captionInstagram,
    "```",
    "",
    "<details><summary>Por qué esta pieza (robot sin IA)</summary>",
    "",
    ...porque.map((l) => `- ${l}`),
    "",
    "</details>",
    "",
    incrustarPieza(p),
  ].join("\n");
}

// Fechas ocupadas por Issues abiertos de marketing (cuerpo con la pieza).
export function ocupadasDeIssues(issues, extraer) {
  const out = [];
  for (const i of issues) {
    const p = extraer(i.body);
    if (p?.fecha) out.push({ fecha: p.fecha, mercado: p.mercado || "es" });
  }
  return out;
}
