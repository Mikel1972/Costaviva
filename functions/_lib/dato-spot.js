// functions/_lib/dato-spot.js
// «El dato de tu spot» (2026-12-25, Mikel: «Monta el email con el dato de su
// spot»; CLAUDE.md «El dato de tu spot»). Lógica PURA, sin red ni IA: a
// quién, qué spot, el resumen de los próximos días y los textos es/en/pt. La
// red va en functions/dato-spot-envio-unico.js (envío único y paso del cron
// de avisar-fin-prueba.js). Test: test/dato-spot.test.js.
//
// Por qué: de las 33 cuentas que acaban la prueba entre el 26/12 y el 5/1,
// 24 solo usaron la app el día del alta. El email les lleva lo que la app
// hace por ellas: el índice de pesca de su spot en los próximos días.
//
// Spot, en este orden (elegirSpotDato):
//   1. su primer favorito (spots_favoritos: fijo o propio);
//   2. su primer spot propio (spots_usuario, de costa);
//   3. la zona de la campaña de su alta (reel-lubina-costa-vasca → el spot
//      con mejor mar ahora de la Costa vasca, spotDeZona de /hoy-especie);
//   4. la región de su base (o, sin base, la de su idioma: pt → Portugal,
//      es → Costa vasca), con el mismo spot de mejor mar.
// En 3 y 4 el spot lo hemos elegido nosotros: el email dice «Spot con mejor
// mar en <zona>» y nunca «tu spot» (como /hoy-especie).
//
// Los números son los de la app, sin cuentas nuevas: serie horaria de
// serieHorariaSpot, índice de mar de indicesMarPorHora (finde.js), índice de
// pesca desde costa de puntuacionesPorHora (mejor-hora.js) y, a la mejor hora
// del mejor día, respuestaHoyEspecie de /hoy-especie (nivel y motivos ▲).
// Mareas: mareasDelDia del email del finde.
//
// Tono: solo en positivo. Nada de «pierdes», «se acaba», cuentas atrás ni
// urgencia: la fecha de fin de la prueba se dice una vez, con lo que puede
// hacer después.

import "../../assets/js/indice-mar.js";
import "../../assets/js/nivel-indice.js";
import { serieHorariaSpot, contextoIndiceSpot } from "./seo/indice-hoy.js";
import { puntuacionesPorHora } from "./seo/mejor-hora.js";
import { respuestaHoyEspecie, zonaDeParam, spotDeZona, especieDeParam, datosSoloEspecie } from "./seo/hoy-especie.js";
import { REGIONES_MAREAS } from "./seo/datos.js";
import { indicesMarPorHora, mareasDelDia, pastilla, colorMar, colorPesca, MAR_MINIMO_MOMENTO } from "./finde.js";
import { isoLocal, zonaDeSpot, regionPorCoordenadas, paisDeRegion } from "../../assets/js/regiones.js";
import { esc } from "./email.js";

export const ORIGEN = "https://costaviva.org";
export const MARCA = "dato_spot_prueba"; // app_metadata.<MARCA> = fecha del envío
export const CAMPANA = "dato-spot-prueba";
export const DIAS_PRUEBA = 14;
export const DIA_ENVIO = 12; // el cron lo manda desde el día 12 de la prueba…
export const DIAS_UNICO = 10; // …y el envío único, a las pruebas que acaban en ≤ 10 días
export const DIAS_RESUMEN = 3; // mañana y los dos días siguientes
export const HORA_DESDE = 6; // horas de luz del resumen (6:00 a 20:59)
export const HORA_HASTA = 21;
export const KM_BASE = 150;
const DIA_MS = 864e5;
const SLUG_RE = /^[a-z0-9_-]{1,64}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Interruptor del paso del cron: solo el texto "true".
export function datoSpotActivo(env) {
  return String(env?.DATO_SPOT_ACTIVO || "").trim() === "true";
}
export function idiomaDato(idioma) {
  return idioma === "en" || idioma === "pt" ? idioma : "es";
}

// A quién ----------------------------------------------------------------

// El admin y sus alias (los de smoke-test/auth-test), como novedades.js y
// fin_prueba_fuera_de_ciclo().
function esAdmin(email, adminEmail) {
  const e = String(email || "").toLowerCase();
  if (e === "admin@costaviva.invalid" || e.startsWith("admin+")) return true;
  const a = String(adminEmail || "").toLowerCase();
  if (!a || !a.includes("@")) return false;
  const [local, dominio] = a.split("@");
  return e === a || (e.startsWith(`${local}+`) && e.endsWith(`@${dominio}`));
}

// Fin de la prueba de un perfil: la fecha que le prometió el recordatorio
// del día 11 (desactivar_previsto_en) o, si aún no salió, el día 14.
export function finPrueba(p) {
  const prevista = Date.parse(p?.desactivar_previsto_en || "");
  if (Number.isFinite(prevista)) return prevista;
  const alta = Date.parse(p?.creado_en || "");
  return Number.isFinite(alta) ? alta + DIAS_PRUEBA * DIA_MS : NaN;
}

const BAJAS = ["consejos_prueba_baja_en", "aviso_mar_bueno_baja_en", "aviso_temporal_baja_en", "finde_baja_en", "spot_gratis_recordatorio_baja_en"];
// Estados de suscripción que NO sacan del ciclo de la prueba (los mismos de
// fin_prueba_fuera_de_ciclo): cualquier otra fila = suscriptor o ex-suscriptor.
const SIN_SUSCRIPCION = new Set(["", "incomplete", "incomplete_expired"]);

// usuarios: /auth/v1/admin/users; perfiles, suscripciones, permanentes
// (emails de accesos_permanentes) e invitados (user_id con invitación del
// 100 % canjeada): filas de REST. modo "cron": desde el día 12 hasta el fin;
// modo "unico": pruebas que acaban en los próximos DIAS_UNICO días.
// Devuelve [{ id, email, idioma, fin, base_lat, base_lon, campana }].
// La comprobación definitiva (fin_prueba_fuera_de_ciclo) la hace la red justo
// antes de enviar.
export function elegirCandidatos({ usuarios = [], perfiles = [], suscripciones = [], permanentes = [], invitados = [], ahora = Date.now(), adminEmail = "", modo = "cron" } = {}) {
  const perfilDe = new Map(perfiles.map((p) => [p.id, p]));
  const conSuscripcion = new Set(suscripciones.filter((s) => !SIN_SUSCRIPCION.has(String(s.estado || ""))).map((s) => s.user_id));
  const perm = new Set(permanentes.map((e) => String(e || "").toLowerCase()));
  const inv = new Set(invitados);
  const out = [];
  for (const u of usuarios) {
    if (!u?.id || !u.email || !(u.email_confirmed_at || u.confirmed_at)) continue;
    if (u.deleted_at || u.is_anonymous) continue;
    if (u.banned_until && Date.parse(u.banned_until) > ahora) continue;
    if (esAdmin(u.email, adminEmail) || perm.has(String(u.email).toLowerCase())) continue;
    if (conSuscripcion.has(u.id) || inv.has(u.id)) continue;
    const app = u.app_metadata || {};
    if (app[MARCA] || app.baja_novedades) continue;
    const p = perfilDe.get(u.id);
    if (!p || p.aprobado === false || p.desactivado_en) continue;
    if (BAJAS.some((c) => p[c])) continue;
    const alta = Date.parse(p.creado_en || "");
    const fin = finPrueba(p);
    if (!Number.isFinite(alta) || !Number.isFinite(fin) || fin <= ahora) continue;
    if (modo === "cron" && ahora < alta + DIA_ENVIO * DIA_MS) continue;
    if (modo === "unico" && fin > ahora + DIAS_UNICO * DIA_MS) continue;
    out.push({
      id: u.id, email: u.email, idioma: idiomaDato(u.user_metadata?.idioma),
      fin, base_lat: Number.isFinite(p.base_lat) ? p.base_lat : null, base_lon: Number.isFinite(p.base_lon) ? p.base_lon : null,
      campana: typeof u.user_metadata?.origen?.campana === "string" ? u.user_metadata.origen.campana : null,
    });
  }
  return out.sort((a, b) => a.fin - b.fin);
}

// Qué spot -----------------------------------------------------------------

// La zona (y la especie, si la trae) de una campaña de reel:
// reel-lubina-costa-vasca → { zona: Costa vasca, especie: "lubina" };
// reel-costa-brava → { zona: Costa Brava, especie: null }. Otra cosa: null.
export function zonaDeCampana(campana) {
  const c = String(campana || "").toLowerCase();
  if (!/^reel-[a-z0-9-]{1,60}$/.test(c)) return null;
  const resto = c.slice(5);
  const trozos = resto.split("-");
  for (let i = 0; i < trozos.length; i++) {
    const zona = zonaDeParam(trozos.slice(i).join("-"));
    if (zona) return { zona, especie: i ? trozos.slice(0, i).join("-") : null };
  }
  return null;
}

function km(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ¿Un punto de España o Portugal? (/hoy-especie solo vale ahí.)
function enEspanaOPortugal(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  const r = regionPorCoordenadas(lat, lon);
  return !!r && paisDeRegion(r) === "es";
}

// La región de /mareas/region de la base (spot fijo más cercano ≤ 150 km).
export function zonaDeBase(base_lat, base_lon, spots) {
  if (!enEspanaOPortugal(base_lat, base_lon)) return null;
  let mejor = null;
  for (const s of spots) {
    const d = km({ lat: base_lat, lon: base_lon }, s);
    if (!mejor || d < mejor.d) mejor = { s, d };
  }
  if (!mejor || mejor.d > KM_BASE) return null;
  const r = REGIONES_MAREAS.find((x) => x.spots.has(mejor.s.slug));
  return r ? zonaDeParam(r.slug) : null;
}

// Spot propio (spots_usuario) válido para el índice desde costa.
function spotPropio(su) {
  if (!su || !UUID_RE.test(String(su.id || "")) || !enEspanaOPortugal(su.lat, su.lon)) return null;
  if (su.tipo && su.tipo !== "costa") return null;
  return { slug: `u-${su.id}`, nombre: String(su.nombre || "").slice(0, 80) || `${su.lat.toFixed(3)}, ${su.lon.toFixed(3)}`, lat: su.lat, lon: su.lon, propio: true };
}

// c: { idioma, base_lat, base_lon, campana }; favoritos: filas de
// spots_favoritos (ordenadas por creado_en); propios: filas de spots_usuario
// suyas (ordenadas); spots: SPOTS de España y Portugal; spotsPrev: los spots
// de /prevision (estado del mar ahora, para el «mejor mar» de una zona).
// { spot, origen: favorito|propio|campana|region, zona, especie } o null.
export function elegirSpotDato({ c = {}, favoritos = [], propios = [], spots = [], spotsPrev = [], ahora = new Date() } = {}) {
  const porSlug = new Map(spots.map((s) => [s.slug, s]));
  const propiosPorId = new Map(propios.map((p) => [p.id, p]));
  for (const f of favoritos) {
    if (f?.spot_slug && porSlug.has(f.spot_slug)) return { spot: porSlug.get(f.spot_slug), origen: "favorito", zona: null, especie: null };
    if (f?.spot_usuario_id) {
      const s = spotPropio(propiosPorId.get(f.spot_usuario_id));
      if (s) return { spot: s, origen: "favorito", zona: null, especie: null };
    }
  }
  for (const p of propios) {
    const s = spotPropio(p);
    if (s) return { spot: s, origen: "propio", zona: null, especie: null };
  }
  const deZona = (zona, origen, especie = null) => {
    const z = zona ? spotDeZona(spotsPrev, zona, { ahora }) : null;
    return z && porSlug.has(z.slug) ? { spot: porSlug.get(z.slug), origen, zona, especie } : null;
  };
  const camp = zonaDeCampana(c.campana);
  const porCampana = camp ? deZona(camp.zona, "campana", camp.especie) : null;
  if (porCampana) return porCampana;
  const especieCampana = camp?.especie || null;
  let zona = zonaDeBase(c.base_lat, c.base_lon, spots);
  // Sin base en España o Portugal: la región del idioma. En inglés no hay
  // ninguna razonable (lo normal es Nueva Zelanda, sin /hoy-especie).
  if (!zona && !Number.isFinite(c.base_lat)) zona = c.idioma === "pt" ? zonaDeParam("portugal") : c.idioma === "en" ? null : zonaDeParam("costa-vasca");
  return deZona(zona, "region", especieCampana);
}

// El resumen -------------------------------------------------------------

const sumarDias = (fecha, n) => new Date(Date.parse(`${fecha}T12:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);

// Los DIAS_RESUMEN días siguientes a hoy (fechas locales del spot).
export function diasResumen(spot, ahora = Date.now()) {
  const hoy = isoLocal(+ahora, zonaDeSpot(spot)).slice(0, 10);
  return Array.from({ length: DIAS_RESUMEN }, (_, i) => sumarDias(hoy, i + 1));
}

// Consultas a /meteo/*: las del email del finde (consultasFinde, de hoy a 3
// días después), que cubren los DIAS_RESUMEN días.
export { consultasFinde as consultasDato } from "./finde.js";

// Resumen de los próximos días de un spot. Por día: la mejor hora de luz
// (la de más pesca con el mar ≥ 50; sin pesca, la de mejor mar), con su
// pesca, especie, mar, ola y viento, y las mareas. El mejor día lleva el
// nivel y los motivos ▲ de /hoy-especie a esa hora.
// opciones: tipoFondoEntrada, batimetria, turbidez, caudalRio (las de la ficha).
export function resumenDato({ spot, spotPrev = null, marino, tiempo, especiesDatos = null, especie = null, dias, opciones = {}, idioma = "es" }) {
  const base = { ...spot, ...(spotPrev || {}), slug: spot.slug, nombre: spot.nombre, lat: spot.lat, lon: spot.lon };
  const horas = serieHorariaSpot(base, marino, tiempo);
  if (!horas.length) return null;
  const mar = indicesMarPorHora(horas, marino);
  const enLuz = (h) => dias.includes(h.hora.slice(0, 10)) && Number(h.hora.slice(11, 13)) >= HORA_DESDE && Number(h.hora.slice(11, 13)) < HORA_HASTA;
  const idx = horas.map((h, i) => [h, i]).filter(([h]) => enLuz(h)).map(([, i]) => i);
  if (!idx.length) return null;
  // Con la especie de la campaña si está de temporada; si no, todas.
  const ficha = especie ? especieDeParam(especiesDatos, especie) : null;
  let datos = ficha ? datosSoloEspecie(especiesDatos, ficha.id) : especiesDatos;
  const pescaCon = (d) => {
    if (!d) return new Map();
    try {
      const ctx = contextoIndiceSpot(d, base, { ahoraISO: horas[idx[0]].hora, ...opciones });
      return new Map(puntuacionesPorHora(d, horas, ctx, idx).map((r) => [r.hora, r]));
    } catch (e) {
      console.error(`dato-spot: índice de pesca: ${String(e?.message || e)}`);
      return new Map();
    }
  };
  let pesca = pescaCon(datos);
  let especieUsada = ficha;
  if (ficha && !pesca.size) { datos = especiesDatos; pesca = pescaCon(datos); especieUsada = null; }

  const resumenDias = dias.map((fecha) => {
    const del = idx.filter((i) => horas[i].hora.slice(0, 10) === fecha);
    let mejor = null;
    for (const i of del) {
      const m = mar[i];
      if (!Number.isFinite(m) || m < MAR_MINIMO_MOMENTO) continue;
      const p = pesca.get(horas[i].hora);
      const nota = p ? p.puntuacion * 1000 + m : m;
      if (!mejor || nota > mejor.nota) mejor = { nota, i, p };
    }
    const hora = mejor ? {
      hora: horas[mejor.i].hora.slice(11, 16), iso: horas[mejor.i].hora,
      pesca: mejor.p ? mejor.p.puntuacion : null, especieId: mejor.p?.especieId || null,
      mar: Math.round(mar[mejor.i]), ola: horas[mejor.i].ola, viento: horas[mejor.i].viento,
    } : null;
    return { fecha, mejor: hora, mareas: mareasDelDia(horas, fecha) };
  });
  if (!resumenDias.some((d) => d.mejor || d.mareas.length)) return null;
  // El mejor día: el de más pesca (o mejor mar) a su mejor hora.
  const nota = (d) => (d.mejor ? (Number.isFinite(d.mejor.pesca) ? d.mejor.pesca * 1000 : 0) + d.mejor.mar : -1);
  const mejorDia = resumenDias.reduce((a, b) => (nota(b) > nota(a) ? b : a));
  // A la mejor hora del mejor día, la respuesta de /hoy-especie: su nivel y
  // sus motivos; en el email, solo los que suben (▲), dos como mucho.
  let motivos = [];
  if (mejorDia.mejor && Number.isFinite(mejorDia.mejor.pesca)) {
    const r = respuestaHoyEspecie({
      spot: base, especie: especieUsada, idioma: idiomaDato(idioma),
      serie: { especiesDatos, spotPrev: base, horas, opciones: { ...opciones, ahoraISO: mejorDia.mejor.iso } },
    });
    motivos = (r.indice?.motivos || []).filter((m) => m.sube).map((m) => m.texto).slice(0, 2);
  }
  return { slug: spot.slug, nombre: spot.nombre, propio: !!spot.propio, dias: resumenDias, mejorDia: mejorDia.mejor ? mejorDia.fecha : null, motivos, especie: especieUsada?.id || null, datos };
}

// Textos -----------------------------------------------------------------
const LOCALE = { es: "es-ES", en: "en-GB", pt: "pt-PT" };
const NIVEL_PESCA = {
  es: { bueno: "buena", medio: "normal", malo: "tranquila" },
  en: { bueno: "good", medio: "normal", malo: "quiet" },
  pt: { bueno: "boa", medio: "normal", malo: "calma" },
};
const NIVEL_MAR = {
  es: { bueno: "perfecta", medio: "con ojo", malo: "movida", nosalgas: "muy movida" },
  en: { bueno: "perfect", medio: "take care", malo: "choppy", nosalgas: "very rough" },
  pt: { bueno: "perfeito", medio: "com cuidado", malo: "agitado", nosalgas: "muito agitado" },
};
export const TEXTOS = {
  es: {
    titulo: "El dato de tu spot",
    tuSpot: "Tu spot",
    adivinado: (z) => `Spot con mejor mar en ${z}`,
    asuntoBueno: (lugar, esp, dia) => `${lugar}: buen día para pescar ${esp} el ${dia}`,
    asuntoNormal: (lugar, esp, dia, h) => `${lugar}: el ${dia} a las ${h}, la mejor hora para pescar ${esp}`,
    asuntoSin: (lugar) => `${lugar}: así viene el mar los próximos días`,
    finde: (n) => `Este finde en ${n}`,
    hola: "Hola,",
    intro: "Esto es lo que dice Costaviva para los próximos días:",
    mejorHora: "Mejor hora", pesca: "Pesca", mar: "Mar", mareas: "Mareas", pleamar: "Pleamar", bajamar: "Bajamar",
    sinMareas: "Sin mareas que contar",
    sinMejor: "Mar movida todo el día: buen día para preparar la próxima salida.",
    por: (m) => `Por qué: ${m}.`,
    boton: (adiv) => (adiv ? "Ver el spot en la app" : "Ver mi spot en la app"),
    fin: (f, gratis) => `Tu prueba termina el ${f}. Después sigues con tu cuenta gratuita${gratis ? ", con el diario, los grupos y el índice de pesca de un spot para siempre" : ", con el mapa, las mareas y las condiciones básicas"}, o con Premium tienes todos los spots, 7 días y las webcams.`,
    planes: "Ver los planes",
    leyenda: "Índice de pesca desde costa (0-100) · Índice de mar (0-100, 100 = perfecta).",
    nota: "Te escribimos porque estás en la prueba gratis de Premium de Costaviva. Es una previsión: confirma siempre las condiciones antes de salir.",
    adios: "¡Buena pesca!",
  },
  en: {
    titulo: "Your spot's forecast",
    tuSpot: "Your spot",
    adivinado: (z) => `Spot with the best sea in ${z}`,
    asuntoBueno: (lugar, esp, dia) => `${lugar}: a good day for ${esp} on ${dia}`,
    asuntoNormal: (lugar, esp, dia, h) => `${lugar}: ${dia} at ${h} is the best time for ${esp}`,
    asuntoSin: (lugar) => `${lugar}: the sea for the next few days`,
    finde: (n) => `${n} this weekend`,
    hola: "Hi,",
    intro: "Here is what Costaviva says for the next few days:",
    mejorHora: "Best time", pesca: "Fishing", mar: "Sea", mareas: "Tides", pleamar: "High", bajamar: "Low",
    sinMareas: "No tides to speak of",
    sinMejor: "Choppy sea all day: a good day to plan your next trip.",
    por: (m) => `Why: ${m}.`,
    boton: (adiv) => (adiv ? "See the spot in the app" : "See my spot in the app"),
    fin: (f, gratis) => `Your trial ends on ${f}. After that you carry on with your free account${gratis ? ", with the log, groups and the fishing score for one spot, for good" : ", with the map, tides and basic conditions"}, or with Premium you get every spot, 7 days and the webcams.`,
    planes: "See the plans",
    leyenda: "Shore fishing index (0-100) · Sea index (0-100, 100 = perfect).",
    nota: "We are writing because you are on the free Costaviva Premium trial. It is a forecast: always check the conditions before you go out.",
    adios: "Tight lines!",
  },
  pt: {
    titulo: "O dado do seu pesqueiro",
    tuSpot: "O seu pesqueiro",
    adivinado: (z) => `Pesqueiro com melhor mar em ${z}`,
    asuntoBueno: (lugar, esp, dia) => `${lugar}: bom dia para pescar ${esp} (${dia})`,
    asuntoNormal: (lugar, esp, dia, h) => `${lugar}: ${dia} às ${h}, a melhor hora para pescar ${esp}`,
    asuntoSin: (lugar) => `${lugar}: assim vem o mar nos próximos dias`,
    finde: (n) => `Este fim de semana em ${n}`,
    hola: "Olá,",
    intro: "Isto é o que a Costaviva diz para os próximos dias:",
    mejorHora: "Melhor hora", pesca: "Pesca", mar: "Mar", mareas: "Marés", pleamar: "Preia-mar", bajamar: "Baixa-mar",
    sinMareas: "Sem marés a assinalar",
    sinMejor: "Mar agitado todo o dia: bom dia para preparar a próxima saída.",
    por: (m) => `Porquê: ${m}.`,
    boton: (adiv) => (adiv ? "Ver o pesqueiro na app" : "Ver o meu pesqueiro na app"),
    fin: (f, gratis) => `A sua experiência termina a ${f}. Depois continua com a sua conta gratuita${gratis ? ", com o diário, os grupos e o índice de pesca de um pesqueiro para sempre" : ", com o mapa, as marés e as condições básicas"}, ou com o Premium tem todos os pesqueiros, 7 dias e as webcams.`,
    planes: "Ver os planos",
    leyenda: "Índice de pesca de terra (0-100) · Índice de mar (0-100, 100 = perfeito).",
    nota: "Escrevemos-lhe porque está na experiência grátis do Premium da Costaviva. É uma previsão: confirme sempre as condições antes de sair.",
    adios: "Boa pesca!",
  },
};

const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nombreDia = (fecha, l, largo = false) => new Date(`${fecha}T12:00:00Z`).toLocaleDateString(LOCALE[l], { weekday: "long", ...(largo ? { day: "numeric", month: "long" } : {}), timeZone: "UTC" });
const esFinde = (fecha) => [0, 6].includes(new Date(`${fecha}T12:00:00Z`).getUTCDay());
const num1 = (x, l) => { const s = String(Math.round(x * 10) / 10); return l === "en" ? s : s.replace(".", ","); };
const lugarCorto = (n) => String(n).split(" (")[0];
function nombreEspecie(datos, id, l) {
  const e = datos?.especies?.find((x) => x.id === id);
  const n = e ? e.nombres?.[l] || e.nombres?.es || id : null;
  // «Jurel / chicharro» → «jurel»: el primer nombre basta en una frase.
  return n ? n.split(" / ")[0].toLowerCase() : null;
}
// Hora de Madrid a propósito (ZONA_NEGOCIO), como los demás emails de la prueba.
function fechaFin(ms, l) {
  return new Date(ms).toLocaleDateString(l === "en" ? "en-GB" : l === "pt" ? "pt-PT" : "es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });
}

// Enlace del botón: la ficha del spot fijo en la app, o /tabla con un spot
// propio. Los utm los pone enviarEmail con la campaña.
export function enlaceApp(r) {
  return !r.propio && SLUG_RE.test(String(r.slug || "")) ? `${ORIGEN}/?spot=${encodeURIComponent(r.slug)}` : `${ORIGEN}/tabla`;
}

// eleccion: la de elegirSpotDato; r: la de resumenDato (en el mismo idioma).
// fin: ms del fin de la prueba; conSpotGratis: SPOT_GRATIS_ACTIVO.
// { asunto, html, texto }.
export function emailDatoSpot(r, { eleccion, idioma = "es", fin, conSpotGratis = false } = {}) {
  const motivos = r.motivos || [];
  const l = idiomaDato(idioma);
  const T = TEXTOS[l];
  const adivinado = eleccion?.origen === "campana" || eleccion?.origen === "region";
  const etiqueta = adivinado ? T.adivinado(eleccion.zona?.nombre || "") : T.tuSpot;
  const lugar = lugarCorto(r.nombre);
  const md = r.mejorDia ? r.dias.find((d) => d.fecha === r.mejorDia) : null;
  const esp = md?.mejor?.especieId ? nombreEspecie(r.datos, md.mejor.especieId, l) : null;
  const nivel = Number.isFinite(md?.mejor?.pesca) ? globalThis.NivelIndice.nivelPesca(md.mejor.pesca) : null;
  const diaAsunto = md ? nombreDia(md.fecha, l) : null;
  const cabeza = md && esFinde(md.fecha) && l !== "pt" ? T.finde(lugar) : lugar;
  const asunto = !md || !esp ? T.asuntoSin(lugar)
    : nivel === "bueno" ? T.asuntoBueno(cabeza, esp, diaAsunto)
      : T.asuntoNormal(cabeza, esp, diaAsunto, md.mejor.hora);
  const app = enlaceApp(r);
  const planes = `${ORIGEN}/suscripcion`;
  const finTxt = Number.isFinite(fin) ? T.fin(fechaFin(fin, l), conSpotGratis) : null;
  const porque = motivos.length ? T.por(motivos.join(" · ")) : null;

  const lineaDia = (d) => {
    if (!d.mejor) return `${T.sinMejor}`;
    const p = Number.isFinite(d.mejor.pesca) ? `${T.pesca} ${d.mejor.pesca} (${NIVEL_PESCA[l][globalThis.NivelIndice.nivelPesca(d.mejor.pesca)]})` : null;
    const e = d.mejor.especieId ? mayus(nombreEspecie(r.datos, d.mejor.especieId, l) || "") : null;
    const m = `${T.mar} ${d.mejor.mar} (${NIVEL_MAR[l][globalThis.NivelIndice.nivelMar(d.mejor.mar)]})`;
    const ov = `${Number.isFinite(d.mejor.ola) ? `${num1(d.mejor.ola, l)} m` : "–"} · ${Number.isFinite(d.mejor.viento) ? `${Math.round(d.mejor.viento)} km/h` : "–"}`;
    return `${T.mejorHora} ${d.mejor.hora}: ${[p, e, m, ov].filter(Boolean).join(" · ")}`;
  };
  const mareasTxt = (d) => (d.mareas.length ? d.mareas.map((x) => `${x.tipo === "pleamar" ? T.pleamar : T.bajamar} ${x.hora}`).join(", ") : T.sinMareas);

  const texto = [
    T.hola, "", `${etiqueta}: ${r.nombre}`, T.intro, "",
    ...r.dias.flatMap((d) => [mayus(nombreDia(d.fecha, l, true)), `  ${lineaDia(d)}`, `  ${T.mareas}: ${mareasTxt(d)}`, ""]),
    ...(porque ? [porque, ""] : []),
    T.leyenda, "",
    `${T.boton(adivinado)}: ${app}`, "",
    ...(finTxt ? [finTxt, `${T.planes}: ${planes}`, ""] : []),
    T.adios, "", "—", T.nota, "", "— Costaviva", ORIGEN,
  ].join("\n");

  const L = "Arial,Helvetica,sans-serif";
  const tarjeta = (d) => {
    const cab = `<div style="font:700 15px/1.3 ${L};color:#0A1745;margin:0 0 8px;">${esc(mayus(nombreDia(d.fecha, l, true)))}${d.fecha === r.mejorDia ? ` <span style="font:700 11px/1 ${L};color:#1F7A4A;background:#E9F8F0;border-radius:999px;padding:3px 8px;vertical-align:2px;">★</span>` : ""}</div>`;
    let cuerpo;
    if (!d.mejor) {
      cuerpo = `<div style="font:14px/1.45 ${L};color:#0A1745;">${esc(T.sinMejor)}</div>`;
    } else {
      const b = d.mejor;
      const e = b.especieId ? mayus(nombreEspecie(r.datos, b.especieId, l) || "") : "";
      cuerpo = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>
<td style="padding:0 10px 0 0;vertical-align:top;width:33%;"><div style="font:700 11px/1.2 ${L};letter-spacing:.05em;text-transform:uppercase;color:#5A6690;margin:0 0 4px;">${esc(T.mejorHora)}</div><div style="font:800 20px/1.2 ${L};color:#0A1745;">${esc(b.hora)}</div></td>
<td style="padding:0 10px 0 0;vertical-align:top;"><div style="font:700 11px/1.2 ${L};letter-spacing:.05em;text-transform:uppercase;color:#5A6690;margin:0 0 4px;">${esc(T.pesca)}</div>${Number.isFinite(b.pesca) ? `${pastilla(b.pesca, colorPesca(b.pesca))} <span style="font:13px/1.3 ${L};color:#0A1745;">${esc(NIVEL_PESCA[l][globalThis.NivelIndice.nivelPesca(b.pesca)])}</span>${e ? `<div style="font:12px/1.4 ${L};color:#5A6690;margin:3px 0 0;">${esc(e)}</div>` : ""}` : "–"}</td>
<td style="vertical-align:top;"><div style="font:700 11px/1.2 ${L};letter-spacing:.05em;text-transform:uppercase;color:#5A6690;margin:0 0 4px;">${esc(T.mar)}</div>${pastilla(b.mar, colorMar(b.mar))} <span style="font:13px/1.3 ${L};color:#0A1745;">${esc(NIVEL_MAR[l][globalThis.NivelIndice.nivelMar(b.mar)])}</span><div style="font:12px/1.4 ${L};color:#5A6690;margin:3px 0 0;">${Number.isFinite(b.ola) ? `${esc(num1(b.ola, l))} m` : "–"} · ${Number.isFinite(b.viento) ? `${Math.round(b.viento)} km/h` : "–"}</div></td>
</tr></table>`;
    }
    const mareas = d.mareas.length
      ? d.mareas.map((x) => `${x.tipo === "pleamar" ? "▲" : "▼"} ${esc(x.tipo === "pleamar" ? T.pleamar : T.bajamar)} ${esc(x.hora)}`).join(" &nbsp;·&nbsp; ")
      : esc(T.sinMareas);
    return `<tr><td style="padding:12px 24px 0;"><div style="border:1px solid #E3E8F5;border-radius:12px;padding:12px 14px;">
${cab}${cuerpo}
<div style="font:13px/1.5 ${L};color:#0A1745;margin:10px 0 0;padding:7px 10px;background:#F4F6FC;border-radius:10px;">🌙 <strong>${esc(T.mareas)}:</strong> ${mareas}</div>
</div></td></tr>`;
  };

  const html = `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:#EEF2FB;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(md?.mejor ? `${mayus(nombreDia(md.fecha, l))} ${md.mejor.hora}${Number.isFinite(md.mejor.pesca) ? ` · ${T.pesca} ${md.mejor.pesca}` : ""} · ${T.mar} ${md.mejor.mar}` : `${etiqueta}: ${r.nombre}`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EEF2FB;">
<tr><td align="center" style="padding:20px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden;">
<tr><td bgcolor="#0D2A4A" style="background:#0D2A4A;background-image:linear-gradient(170deg,#071426 0%,#0D2A4A 60%,#163D63 100%);padding:24px 24px 20px;">
<div style="font:700 13px/1.2 ${L};letter-spacing:.08em;text-transform:uppercase;color:#9FC3EA;margin:0 0 6px;">🎣 ${esc(etiqueta)}</div>
<div style="font:700 26px/1.2 Georgia,'Times New Roman',serif;color:#FFFFFF;margin:0;">${esc(r.nombre)}</div>
</td></tr>
<tr><td style="padding:18px 24px 0;font:15px/1.5 ${L};color:#0A1745;">${esc(T.hola)}<br>${esc(T.intro)}</td></tr>
${r.dias.map(tarjeta).join("\n")}
${porque ? `<tr><td style="padding:14px 24px 0;"><div style="font:14px/1.5 ${L};color:#0A1745;background:#E9F8F0;border-radius:12px;padding:10px 14px;">▲ ${esc(porque)}</div></td></tr>` : ""}
<tr><td style="padding:8px 24px 0;font:12px/1.4 ${L};color:#5A6690;">${esc(T.leyenda)}</td></tr>
<tr><td align="center" style="padding:22px 24px 6px;">
<a href="${esc(app)}" style="display:block;background:#FFC94D;color:#1B1300;font:800 17px/1.2 ${L};text-decoration:none;padding:16px 22px;border-radius:999px;text-align:center;">${esc(T.boton(adivinado))}</a>
</td></tr>
${finTxt ? `<tr><td style="padding:14px 24px 0;font:14px/1.55 ${L};color:#0A1745;">${esc(finTxt)} <a href="${esc(planes)}" style="color:#1636B0;font-weight:700;">${esc(T.planes)}</a></td></tr>` : ""}
<tr><td style="padding:16px 24px 20px;font:12px/1.5 ${L};color:#5A6690;">
<p style="margin:0 0 10px;font:15px/1.5 ${L};color:#0A1745;">${esc(T.adios)}</p>
<p style="margin:0;border-top:1px solid #E3E8F5;padding-top:10px;">${esc(T.nota)}<br>— Costaviva · <a href="${ORIGEN}" style="color:#1636B0;">costaviva.org</a></p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { asunto, html, texto };
}
