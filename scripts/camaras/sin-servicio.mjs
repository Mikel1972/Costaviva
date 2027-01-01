// scripts/camaras/sin-servicio.mjs
//
// Cámaras sin servicio: diagnóstico, reserva y búsqueda de sustituta
// (2026-12-17, Mikel, tras Mundaka). Sin IA y sin red: todo sale de las filas
// de camara_estado que ya vuelca camaras-salud.yml.
//
// Caso real: la cámara de Mundaka (KOSTASystem) llevaba la misma foto desde
// el 2026-10-25. El robot de salud la escondió bien, pero el volcado de las
// 03:00 UTC no traía hash_desde y la rutina de cámaras caídas la leyó como
// «congelada de noche» día tras día: nadie se enteró y nadie buscó sustituta
// en casi dos meses.
//
// 1. Noche frente a avería: «de noche» solo si la imagen dejó de cambiar con
//    poca luz de por medio (sol por debajo de -6°, crepúsculo civil, en las
//    coordenadas del spot; sin coordenadas, 21-07 en su hora local). Si con
//    la misma imagen han pasado más de HORAS_LUZ_AVERIA horas de día, es
//    avería, con la fecha desde la que no cambia (hash_desde o el
//    Last-Modified del dueño).
// 2. A los DIAS_AVISO días sin servicio: sale en el informe diario, pasa a la
//    RESERVA (oculta, solo se vuelve a mirar una vez al mes o si la otra
//    cámara del spot también cae) y, si el spot no tiene otra que funcione,
//    entra en la cola de reemplazo que lee primero la rutina buscadora.
// 3. A los MESES_BORRAR meses en la reserva sin volver: «para borrar».

import {
  CAMARAS_EXTERNAS, claveSalud, esNoVerificable, estadoCamaraSpot, inicioSinSenal, nombreCamara,
} from "../../assets/js/camaras-externas.js";
import { minutosLocales, zonaDeSpot } from "../../assets/js/regiones.js";

export const DIAS_AVISO = 3; // informe, reserva y búsqueda de sustituta
export const HORAS_LUZ_AVERIA = 2; // horas de día con la misma imagen = avería
export const DIAS_REVISION_RESERVA = 30; // la reserva se mira una vez al mes
export const HORAS_REVISION_URGENTE = 24; // si la otra cámara del spot cae: como mucho una vez al día
export const MESES_BORRAR = 5;
const DIA_MS = 86400000;

// --- Luz del día -----------------------------------------------------------

// Altura del sol en grados (aproximación del Almanaque Náutico, error < 1°).
export function alturaSol(ms, lat, lon) {
  const rad = Math.PI / 180;
  const d = ms / DIA_MS + 2440587.5 - 2451545.0;
  const g = ((357.529 + 0.98560028 * d) % 360) * rad;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const h = (gmst * 15 + lon - ra) * rad;
  const la = lat * rad;
  return Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h)) / rad;
}

// lugar: { lat, lon, zona }.
export function esDeDia(ms, lugar = {}) {
  if (Number.isFinite(lugar.lat) && Number.isFinite(lugar.lon)) return alturaSol(ms, lugar.lat, lugar.lon) > -6;
  const m = minutosLocales(ms, lugar.zona || "Europe/Madrid"); // a propósito: zona por defecto de España
  return m >= 7 * 60 && m < 21 * 60;
}

// Horas de día entre dos instantes, en pasos de 10 min; para en `limite`.
export function horasDeLuzEntre(desdeMs, hastaMs, lugar, limite = Infinity) {
  const paso = 10 * 60000;
  let horas = 0;
  for (let t = desdeMs; t < hastaMs && horas <= limite; t += paso) if (esDeDia(t, lugar)) horas += 1 / 6;
  return horas;
}

// «noche» si la imagen cambió durante la última luz del día; «averia» si ya
// ha pasado más de HORAS_LUZ_AVERIA de día sin cambiar.
export function nocheOAveria(desdeISO, ahoraMs, lugar) {
  const desde = Date.parse(desdeISO || "");
  if (!Number.isFinite(desde)) return "averia";
  return horasDeLuzEntre(desde, ahoraMs, lugar, HORAS_LUZ_AVERIA) > HORAS_LUZ_AVERIA ? "averia" : "noche";
}

// --- Spots ---------------------------------------------------------------

// Spots de España/Portugal (functions/prevision.js) y NZ, con coordenadas y zona.
export function lugaresDeSpots(textoPrevision, spotsNz = []) {
  const lugares = new Map();
  for (const m of String(textoPrevision).matchAll(/\{ slug: "([a-z0-9]+)", nombre: "([^"]+)", lat: (-?[\d.]+), lon: (-?[\d.]+)/g)) {
    const s = { slug: m[1], nombre: m[2], lat: Number(m[3]), lon: Number(m[4]) };
    if (!lugares.has(s.slug)) lugares.set(s.slug, { ...s, zona: zonaDeSpot(s) });
  }
  for (const s of spotsNz) if (!lugares.has(s.slug)) lugares.set(s.slug, { slug: s.slug, nombre: s.nombre, lat: s.lat, lon: s.lon, zona: zonaDeSpot(s) });
  return lugares;
}

const EXTERNA_POR_CLAVE = new Map(CAMARAS_EXTERNAS.map((c) => [claveSalud(c), c]));
export const spotDeClave = (clave, externas = EXTERNA_POR_CLAVE) =>
  String(clave).startsWith("ext-") ? externas.get(clave)?.spot ?? null : clave;

// --- Diagnóstico de una fila de camara_estado -----------------------------

const TEXTOS = {
  frame_congelado: "la imagen no cambia",
  frame_plano: "imagen en negro o plana",
  imagen_parada: "el dueño no renueva la imagen",
  youtube_sin_directo: "el directo de YouTube terminó",
  youtube_no_existe: "el vídeo de YouTube ya no existe",
  windy_no_existe: "ya no existe en Windy",
  windy_inactiva: "Windy la da por inactiva",
  windy_congelada: "Windy no tiene imagen nueva",
  sin_respuesta: "no responde",
  error_descarga: "no se pudo descargar",
  no_es_imagen: "el dueño ya no sirve una imagen",
  caida_comprobada: "caída comprobada a mano",
};
export function textoMotivo(motivo) {
  if (TEXTOS[motivo]) return TEXTOS[motivo];
  const m = String(motivo || "").match(/^(origen|http)_(\d{3}|sin_respuesta)$/);
  if (m) return m[2] === "sin_respuesta" ? "el servidor del dueño no responde" : `error ${m[2]} del servidor`;
  return String(motivo || "desconocido");
}

// fila: { spot_slug, sin_senal, motivo, fallos_seguidos, ultima_senal_en, hash_desde }.
// Devuelve null si funciona (o no se puede verificar por decisión del dueño) o
// { estado: "noche" | "averia" | "caida", desde, dias, motivo }.
export function diagnosticar(fila, lugar, ahoraMs, camaraExterna = null) {
  if (camaraExterna?.caida_comprobada) {
    const desde = camaraExterna.caida_comprobada.fecha ? new Date(camaraExterna.caida_comprobada.fecha).toISOString() : null;
    return { estado: "caida", motivo: "caida_comprobada", desde, dias: dias(desde, ahoraMs) };
  }
  if (!fila || !fila.sin_senal) return null; // ok, reserva del proxy o un fallo suelto aún sin confirmar
  if (esNoVerificable(fila.motivo)) return null;
  const desde = fila.motivo === "frame_congelado"
    ? (fila.hash_desde || fila.ultima_senal_en || null)
    : inicioSinSenal({ ultimaSenalEn: fila.ultima_senal_en, congeladaDesde: fila.hash_desde });
  let estado = "caida";
  if (fila.motivo === "frame_congelado" || fila.motivo === "frame_plano") estado = nocheOAveria(desde, ahoraMs, lugar);
  return { estado, motivo: fila.motivo, desde, dias: dias(desde, ahoraMs) };
}

function dias(desdeISO, ahoraMs) {
  const t = Date.parse(desdeISO || "");
  return Number.isFinite(t) ? Math.floor((ahoraMs - t) / DIA_MS) : null;
}

// Sin servicio de verdad durante más de DIAS_AVISO días (o nunca emitió).
export const sinServicioLargo = (d) => !!d && d.estado !== "noche" && (d.dias === null || d.dias >= DIAS_AVISO);

// --- Reserva, cola de reemplazo y para borrar -----------------------------

const sumarDias = (iso, n) => new Date(Date.parse(iso) + n * DIA_MS).toISOString();
const sumarMeses = (iso, n) => { const d = new Date(iso); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString(); };

// filas: las de camara_estado ya filtradas a las vigiladas. previo: el
// fichero camaras-reserva.json anterior (para conservar las fechas).
export function calcularReserva(filas, { lugares = new Map(), previo = null, ahoraMs = Date.now(), externas = CAMARAS_EXTERNAS } = {}) {
  const ahora = new Date(ahoraMs).toISOString();
  const porClave = new Map(externas.map((c) => [claveSalud(c), c]));
  const previoReserva = new Map((previo?.reserva || []).map((r) => [r.clave, r]));
  const previoCola = new Map((previo?.buscar_reemplazo || []).map((r) => [r.spot, r]));

  // Estado como lo lee la app, para saber si el spot tiene otra cámara que funcione.
  const camaras = {};
  for (const f of filas) camaras[f.spot_slug] = { sinSenal: !!f.sin_senal, motivo: f.motivo };
  const propias = new Set(filas.map((f) => f.spot_slug).filter((k) => !k.startsWith("ext-")));

  const diagnosticos = [];
  const reserva = [];
  for (const f of filas) {
    const camara = porClave.get(f.spot_slug) ?? null;
    if (f.spot_slug.startsWith("ext-") && !camara) continue; // ya retirada del código
    const spot = spotDeClave(f.spot_slug, porClave);
    const lugar = lugares.get(spot) || {};
    const d = diagnosticar(f, lugar, ahoraMs, camara);
    if (!d) continue;
    const item = {
      clave: f.spot_slug, spot, spot_nombre: lugar.nombre || spot,
      camara: camara ? nombreCamara(camara) : "cámara propia", ...d, texto: textoMotivo(d.motivo),
    };
    diagnosticos.push(item);
    if (!sinServicioLargo(d)) continue;
    const antes = previoReserva.get(f.spot_slug);
    const reservaDesde = antes?.reserva_desde
      || (d.desde ? new Date(Math.min(ahoraMs, Date.parse(d.desde) + DIAS_AVISO * DIA_MS)).toISOString() : ahora);
    const revisada = Date.parse(f.comprobado_en || "") || ahoraMs;
    reserva.push({
      clave: item.clave, spot, spot_nombre: item.spot_nombre, camara: item.camara, motivo: d.motivo, texto: item.texto,
      desde: d.desde, dias: d.dias, reserva_desde: reservaDesde,
      proxima_revision: sumarDias(new Date(revisada).toISOString(), DIAS_REVISION_RESERVA),
      borrar_desde: sumarMeses(reservaDesde, MESES_BORRAR),
      sin_robot: !!camara?.sin_robot,
    });
  }

  // Cola de reemplazo: spots con una cámara en reserva y ninguna otra que funcione.
  const buscar = new Map();
  for (const r of reserva) {
    if (buscar.has(r.spot) || estadoCamaraSpot(r.spot, propias.has(r.spot), camaras) === "verde") continue;
    buscar.set(r.spot, {
      spot: r.spot, spot_nombre: r.spot_nombre, camara: r.clave, motivo: r.motivo, desde: r.desde,
      en_cola_desde: previoCola.get(r.spot)?.en_cola_desde || ahora,
    });
  }
  const para_borrar = reserva.filter((r) => Date.parse(r.borrar_desde) <= ahoraMs).map((r) => r.clave);
  const orden = (a, b) => String(a.desde || "").localeCompare(String(b.desde || ""));
  return {
    generado_en: ahora,
    reserva: reserva.sort(orden),
    buscar_reemplazo: [...buscar.values()].sort(orden),
    para_borrar,
    diagnosticos,
  };
}

// ¿Toca volver a mirar una cámara en reserva en esta pasada del robot de
// salud? Una vez al mes, o (como mucho una vez al día) si el spot tenía otra
// cámara y ahora ninguna funciona. Las sin_robot nunca se piden.
// previo: { comprobadoEn } de la fila de esa clave; camarasApp: estado de
// todas las claves como lo lee la app ({ sinSenal, motivo }).
export function tocaRevisarReserva(entrada, previo, camarasApp, ahoraMs = Date.now(), propias = new Set()) {
  if (entrada.sin_robot) return false;
  const ultima = Date.parse(previo?.comprobadoEn || "");
  if (!Number.isFinite(ultima)) return true;
  const hace = ahoraMs - ultima;
  if (hace >= DIAS_REVISION_RESERVA * DIA_MS) return true;
  if (hace < HORAS_REVISION_URGENTE * 3600 * 1000) return false;
  // ¿El spot tiene otra cámara (fuera de la reserva) y se ha caído también?
  const sinEsta = { ...camarasApp };
  delete sinEsta[entrada.clave];
  const tieneOtraPropia = propias.has(entrada.spot) && entrada.clave !== entrada.spot;
  const otras = CAMARAS_EXTERNAS.filter((c) => c.spot === entrada.spot && claveSalud(c) !== entrada.clave);
  if (!tieneOtraPropia && !otras.length) return false;
  return estadoCamaraSpot(entrada.spot, tieneOtraPropia, sinEsta) === "rojo";
}

// --- Texto del informe diario ----------------------------------------------

const fecha = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "?");

export function lineasInforme(reservaJson, ahoraMs = Date.now()) {
  const r = reservaJson || {};
  const lista = r.reserva || [];
  if (!lista.length) return [];
  const buscando = new Set((r.buscar_reemplazo || []).map((b) => b.camara));
  const borrar = new Set(r.para_borrar || []);
  const out = [];
  for (const c of lista) {
    const d = c.desde ? Math.floor((ahoraMs - Date.parse(c.desde)) / DIA_MS) : null;
    const cuanto = d === null ? "nunca ha emitido" : `desde el ${fecha(c.desde)} (${d} días)`;
    let siguiente;
    if (borrar.has(c.clave)) siguiente = "🗑 para borrar (5 meses en reserva sin volver)";
    else if (buscando.has(c.clave)) siguiente = "🔎 buscando reemplazo";
    else siguiente = "en reserva, el spot tiene otra cámara";
    const revision = c.sin_robot ? "sin robot por condiciones del dueño" : `próxima revisión ${fecha(c.proxima_revision)}`;
    out.push(`  - ${c.camara} (${c.spot_nombre}): ${c.texto} ${cuanto} — ${siguiente}; ${revision}.`);
  }
  return out;
}
