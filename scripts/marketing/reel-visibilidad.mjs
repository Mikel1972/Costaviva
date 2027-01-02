// scripts/marketing/reel-visibilidad.mjs — serie "¿Dónde está el agua más
// clara?" (2026-12-02, Mikel: «es importante lo de la turbidez, destaquémoslo
// de vez en cuando», tras leer en redes que la visibilidad bajo el agua le
// importa a la gente). Sin IA y a coste 0.
//
// Cuándo sale: ocupa el hueco del reel del SÁBADO de España (el de peces, el
// de menos alcance) solo cuando toca (tocaVisibilidad):
//   - cada 14 días de mayo a octubre (temporada de submarina y snorkel) y
//     cada 28 de noviembre a abril;
//   - antes, si el agua está clara en muchos spots a la vez (al menos 8
//     cámaras con lectura y la mitad o más "no turbia"), con un mínimo de 7
//     días (14 en invierno) desde la anterior;
//   - nunca con menos de 3 spots con el agua más clara de lo normal: entonces
//     sale el reel de peces de siempre.
// Si no toca (o falla algo), termina con el código 10 y el workflow monta el
// de peces (robot-reel-instagram.yml).
//
// Dato: la turbidez relativa de /prevision (turbidez_historico: una lectura
// al día del color del agua en la cámara de cada spot, comparada con los
// últimos 90 días de ESE spot; turbidez.yml). Solo lecturas de hoy o de ayer.
// Nunca se inventan ni se dan metros de visibilidad: no se miden.
//
// Uso:  node reel-visibilidad.mjs [--fecha AAAA-MM-DD]   (TIPO_REEL=visibilidad la fuerza)
import { appendFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { piezaAPreparar, campanaDePieza, MARCA_ENLACE, sumarDias, instanteEn } from "./calendario.mjs";
import { comprobarFrescura, FRESCURA } from "./frescura-datos.mjs";
import { SPOTS } from "../../functions/prevision.js";
import { regionPorCoordenadas, REGIONES } from "../../assets/js/regiones.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RUTA_ROTACION = join(__dirname, "rotacion-reels-visibilidad.json");
export const NO_TOCA = 10;

export const MIN_CLAROS = 3;
export const MAX_SPOTS = 4;
// Días entre una pieza y la siguiente según el mes (1-12) de publicación.
export function intervaloDias(mes) {
  return mes >= 5 && mes <= 10 ? 14 : 28;
}
const diasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

// Lecturas de turbidez vigentes: de `fechaRef` (el día que se prepara) o del
// anterior. Una cámara caída deja su última etiqueta en /prevision: esas no
// valen.
// Tampoco las de una cámara sin señal o congelada según camaras-salud
// (Mundaka: congelada desde el 25/10 y turbidez.yml seguía apuntando la misma
// lectura cada día).
export function lecturasFrescas(turbidez, fechaRef, maxDias = 1, camaras = {}) {
  const limite = sumarDias(fechaRef, -maxDias);
  return Object.entries(turbidez || {})
    .filter(([slug]) => !camaras?.[slug]?.sinSenal)
    .filter(([, t]) => t && typeof t.actualizado === "string" && t.actualizado >= limite && t.actualizado <= fechaRef && t.etiqueta)
    .map(([slug, t]) => ({ slug, etiqueta: t.etiqueta, actualizado: t.actualizado, lecturas: t.lecturas, percentil: Number.isFinite(t.percentil) ? t.percentil : null }));
}

const km = (a, b) => {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return 6371 * Math.hypot(x, y);
};
// Los spots con el agua más clara respecto a su propio histórico (solo "no
// turbia", de más a menos clara), separados al menos `separacion` km para que
// no salgan dos playas vecinas con la misma agua.
export function elegirClaros(frescas, spots = SPOTS, n = MAX_SPOTS, separacion = 15) {
  const orden = frescas
    .filter((x) => x.etiqueta === "no turbia")
    .map((x) => ({ ...x, spot: spots.find((s) => s.slug === x.slug) }))
    .filter((x) => x.spot)
    .sort((a, b) => (b.percentil ?? 0) - (a.percentil ?? 0) || a.slug.localeCompare(b.slug));
  const out = [];
  for (const x of orden) {
    if (out.every((y) => km(x.spot, y.spot) >= separacion)) out.push(x);
    if (out.length === n) break;
  }
  return out;
}

// ¿Toca la pieza de visibilidad en la fecha de publicación `fecha`?
// ultima: fecha de publicación de la anterior ("" si nunca).
export function tocaVisibilidad({ fecha, ultima = "", frescas = [] }) {
  const claros = frescas.filter((x) => x.etiqueta === "no turbia").length;
  if (claros < MIN_CLAROS) return { toca: false, motivo: `solo ${claros} spots con el agua más clara de lo normal (mínimo ${MIN_CLAROS})` };
  const mes = Number(fecha.slice(5, 7));
  const intervalo = intervaloDias(mes);
  const dias = ultima ? diasEntre(ultima, fecha) : Infinity;
  if (dias >= intervalo) return { toca: true, motivo: ultima ? `${dias} días desde la anterior (cada ${intervalo})` : "primera pieza de la serie" };
  const excepcional = frescas.length >= 8 && claros / frescas.length >= 0.5;
  if (excepcional && dias >= intervalo / 2) return { toca: true, motivo: `agua clara en ${claros} de ${frescas.length} spots` };
  return { toca: false, motivo: `${dias} días desde la anterior (cada ${intervalo})` };
}

// GUARDA DE PLAUSIBILIDAD (2027-01-02, Mikel vetó #1213: «No me creo que
// esos sean los spots»). La lectura del color del agua de las cámaras NO está
// validada: saturación media del 65 % de abajo del encuadre en UN fotograma a
// las 11:00 UTC, sin separar agua de arena, rocas o edificios y sin corregir
// la luz. Con los datos de oct-dic 2026 (ver CLAUDE.md, «Guarda de frescura y
// plausibilidad de los reels de datos»): Mundaka congelada desde el 25/10
// (misma lectura 61 días seguidos, salió 2.ª «más clara»); en la mayoría de
// cámaras el tono medio cae fuera de los azules/verdes del agua (Baiona en el
// 3 % de los días, Vinaròs en el 11 %); de un día al siguiente cambia casi
// tanto como en 90 días (ruido); Cangas salió «más clara que el 95 % de sus
// días» el 21/12, en pleno temporal y riada.
// Por eso un reel de visibilidad solo sale si OTRA fuente independiente
// (satélite: Kd490 o SPM de Copernicus junto al spot, u otra validada) está de
// acuerdo en CADA spot. Mientras no haya segunda fuente conectada
// (SEGUNDA_FUENTE = null), no hay reel, ni siquiera forzado.
export const SEGUNDA_FUENTE = null;

// claros: [{ slug }]; segundaFuente: { [slug]: { acuerdo: bool, fuente, fecha } } o null.
export function plausibilidadVisibilidad({ claros = [], segundaFuente = SEGUNDA_FUENTE } = {}) {
  if (!segundaFuente) return { ok: false, motivo: "la lectura de las cámaras no está validada y no hay segunda fuente independiente (satélite) con la que contrastarla" };
  const sinAcuerdo = claros.filter((x) => segundaFuente[x.slug]?.acuerdo !== true).map((x) => x.slug);
  if (sinAcuerdo.length) return { ok: false, motivo: `la segunda fuente no confirma el agua clara en: ${sinAcuerdo.join(", ")}` };
  return { ok: true, motivo: "cámara y segunda fuente de acuerdo en todos los spots" };
}

// La fecha real de la lectura más vieja que se cita (no la del día anterior a
// la publicación: #1213 decía «del viernes 1/1» con lecturas del 31/12).
export function fechaDeLecturas(claros = []) {
  return claros.map((x) => x.actualizado).filter(Boolean).sort()[0] || null;
}

// Trucos para leer la visibilidad (conocimiento general, sin cifras que no
// podamos demostrar). Rotan con cada pieza.
export const TRUCOS = [
  "Tras dos o tres días de mar en calma y sin lluvia, el agua se aclara. Después de un temporal o con los ríos crecidos, se enturbia.",
  "El viento de tierra suele dejar el agua más limpia en la orilla; el de mar la remueve y la enturbia.",
  "Con mar de fondo, la arena tarda en asentarse: los fondos de roca se aclaran antes que las playas de arena.",
  "Cerca de una desembocadura, la bajamar saca agua del río (más turbia); con la pleamar entra agua de mar, más limpia.",
];
export function siguienteTruco(ultimo) {
  const i = Number.isInteger(ultimo) ? ultimo : -1;
  return (i + 1) % TRUCOS.length;
}

const nombreCorto = (n) => String(n).replace(/\s*\(.*\)\s*$/, "");
export function nombreRegion(spot) {
  const r = regionPorCoordenadas(spot.lat, spot.lon);
  return REGIONES[r]?.nombre || "";
}
// "Más clara que 70 de sus últimos 72 días" (percentil = parte de los días
// con el agua igual o más turbia, contando el de hoy).
export function textoPercentil(x) {
  if (!Number.isFinite(x.percentil) || !Number.isFinite(x.lecturas) || x.lecturas < 2) return "Más clara de lo normal en este spot";
  const hasta = Math.min(x.lecturas, Math.round(x.percentil * x.lecturas));
  if (hasta >= x.lecturas) return `La más clara de sus últimos ${x.lecturas} días`;
  return `Más clara que ${Math.max(0, hasta - 1)} de sus últimos ${x.lecturas} días`;
}
const fechaCorta = (f) => `${Number(f.slice(8))}/${Number(f.slice(5, 7))}`;
const DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const diaDe = (f) => DIA[new Date(`${f}T12:00:00Z`).getUTCDay()];

export const GANCHO = "¿Dónde está el agua más clara para bucear?";

// Datos de la plantilla reel-lista.html (sin emoji: no se pintan bien).
export function datosReel({ claros, fechaLectura, truco, credito, cinta = null, lema }) {
  return {
    spot: `Agua clara<br>${diaDe(fechaLectura)} ${fechaCorta(fechaLectura)}`,
    gancho: GANCHO,
    cinta,
    tarjetas: [
      ...claros.map((x) => ({ etq: nombreRegion(x.spot) || "Spot", val: nombreCorto(x.spot.nombre), sub: textoPercentil(x) })),
      { etq: "Cómo leerla", val: "Truco", sub: TRUCOS[truco] },
    ],
    lema,
    credito,
  };
}

export function captionVisibilidad({ claros, fechaLectura, truco, creditoClip, campanaTexto = null }) {
  return [
    `${GANCHO} 🤿`,
    "",
    `Lectura de las cámaras del ${diaDe(fechaLectura)} ${fechaCorta(fechaLectura)}: estos spots tenían el agua más clara de lo normal, comparada con sus propios últimos 90 días:`,
    ...claros.map((x) => `💧 ${nombreCorto(x.spot.nombre)}${nombreRegion(x.spot) ? ` (${nombreRegion(x.spot)})` : ""}: ${textoPercentil(x).toLowerCase()}`),
    "",
    `💡 Cómo leer la visibilidad: ${TRUCOS[truco]}`,
    "",
    "Ojo: es el color del agua que ve cada cámara una vez al día, comparado con ese mismo spot (no entre spots), no metros de visibilidad. Antes de meterte, mira el estado del mar.",
    "",
    ...(campanaTexto ? [campanaTexto, ""] : []),
    "📲 En Costaviva: toca en el mapa un spot con cámara y mira la línea «💧 Agua»; también entra en el índice de pesca.",
    `🔗 14 días gratis, sin tarjeta: ${MARCA_ENLACE}`,
    "",
    `${creditoClip} · Agua: lectura diaria de las cámaras de cada spot`,
    "",
    "#pescasubmarina #apnea #snorkel #buceo #visibilidad #costaviva",
  ].join("\n");
}

async function main() {
  // Importes con red o Playwright, solo al montar (los tests no los cargan).
  const { BASE_URL } = await import("./obtener-datos.mjs");
  const { elegirClip, montarVideo, apuntarReel, leerJson, RUTA_ESTADO, LEMA } = await import("./reel-comun.mjs");
  const { campanaDe } = await import("./campana-temporal.mjs");
  const { fetchConTiempo, TIEMPO } = await import("../../functions/_lib/fetch-con-tiempo.js");

  const forzada = process.env.TIPO_REEL === "visibilidad";
  const arg = (n) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : "");
  const estado = leerJson(RUTA_ESTADO);
  const objetivo = piezaAPreparar({ formato: "reel", fechaForzada: arg("fecha") || process.env.FECHA_PIEZA || "", tipoForzado: forzada ? "visibilidad" : "", estado, mercado: "es" });
  if (!objetivo) { console.log("Mañana no toca reel (o ya está preparado)."); process.exit(NO_TOCA); }
  const { fecha, hora, clave } = objetivo;
  const fechaLectura = sumarDias(fecha, -1);

  const r = await fetchConTiempo(`${BASE_URL}/prevision`, {}, TIEMPO.lote);
  if (!r.ok) throw new Error(`/prevision respondió ${r.status}`);
  const prevision = await r.json();
  const frescas = lecturasFrescas(prevision.turbidez, fechaLectura, 1, prevision.camaras);
  const rotacion = leerJson(RUTA_ROTACION);
  const decision = tocaVisibilidad({ fecha, ultima: rotacion.ultima || "", frescas });
  console.log(`Visibilidad: ${decision.toca ? "toca" : "no toca"} (${decision.motivo}); ${frescas.length} cámaras con lectura vigente.`);
  if (!forzada && !decision.toca) process.exit(NO_TOCA);
  const claros = elegirClaros(frescas);
  if (claros.length < (forzada ? 2 : MIN_CLAROS)) {
    if (forzada) throw new Error(`Solo ${claros.length} spots con el agua más clara de lo normal: no se monta.`);
    process.exit(NO_TOCA);
  }
  console.log(JSON.stringify(claros.map((x) => [x.slug, x.percentil, x.actualizado])));
  // Guarda de plausibilidad: sin segunda fuente que confirme, no hay reel.
  const plaus = plausibilidadVisibilidad({ claros });
  if (!plaus.ok) {
    console.log(`Visibilidad: no sale (${plaus.motivo}).`);
    if (forzada) throw new Error(`Reel de visibilidad bloqueado: ${plaus.motivo}`);
    process.exit(NO_TOCA);
  }
  // Guarda de frescura: la lectura más vieja que se cita, frente a la hora de publicación.
  const datosHasta = fechaDeLecturas(claros);
  // Europe/Madrid a propósito: la serie de visibilidad es solo de España y su hora es la de Madrid.
  const fresca = comprobarFrescura({ formato: "visibilidad", datosHasta, publicacion: instanteEn(fecha, hora, "Europe/Madrid") });
  if (!fresca.ok) {
    console.log(`Visibilidad: no sale (${fresca.motivo}).`);
    if (forzada) throw new Error(`Reel de visibilidad bloqueado: ${fresca.motivo}`);
    process.exit(NO_TOCA);
  }

  const truco = siguienteTruco(rotacion.truco);
  const clip = elegirClip(process.env.CLIP_REEL || "");
  const datos = datosReel({ claros, fechaLectura: datosHasta, truco, cinta: campanaDe(fecha)?.cinta || null, lema: LEMA,
    credito: `${clip.credito} · Agua: lectura diaria de la cámara de cada spot, relativa a sus últimos 90 días` });
  const rutaRelativa = `assets/marketing/reels/${fecha}-visibilidad.mp4`;
  await montarVideo({ datos, clip, rutaRelativa });
  const caption = captionVisibilidad({ claros, fechaLectura: datosHasta, truco, creditoClip: clip.credito, campanaTexto: campanaDe(fecha)?.texto || null });
  const campana = campanaDePieza(fecha, "reel-visibilidad");
  apuntarReel({ tipo: "reel-visibilidad", caption, datos: { datosHasta, datosTipo: "observacion", datosMaxHoras: FRESCURA.visibilidad.maxHoras, validadaDosFuentes: plaus.ok }, rutaRelativa, baseUrl: BASE_URL, fecha, hora, campana, clip, estado, clave,
    rotacionPropia: { ruta: RUTA_ROTACION, datos: { ultima: fecha, truco, spots: claros.map((x) => x.slug), motivo: decision.motivo, en: new Date().toISOString() } } });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error("Fallo montando el reel de visibilidad:", e);
    // Sin forzar, que salga el de peces en su lugar.
    process.exit(process.env.TIPO_REEL === "visibilidad" ? 1 : NO_TOCA);
  });
}
