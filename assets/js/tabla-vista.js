// assets/js/tabla-vista.js
//
// Pinta /tabla (tabla.html): la lista de sitios (cerca de ti, favoritos y
// puntos propios) y, al tocar uno, su tabla de horas de −4 h a +7 días.
// La lógica pura (columnas, colores, medido/estimado, pasado solo medido)
// está en assets/js/tabla.js; aquí, la red y el DOM.
//
// Datos: SOLO lo que ya usa la app y por sus propios caminos.
//   - /prevision (spots públicos: nombre, posición, abrigo y orilla, cámara)
//     y /prevision?region=nz si el centro está en Nueva Zelanda.
//   - /meteo/marine y /meteo/forecast (proxy de la app: MET Norway, ECMWF
//     y Copernicus Marine; nunca Open-Meteo sin clave), una coordenada por
//     petición, con caché en memoria y en sessionStorage (30 min).
//   - Bucket público fuentes-gratuitas: boyas/copernicus.json (medidas de
//     las últimas horas) y corrientes-radar/ (radares HF).
//   - assets/datos/pueblos-costa.json y especies.json; mar-abierto.json
//     solo si hay puntos de usuario (¿su punto está en mar abierto o toma
//     los datos del pueblo de costa más cercano?).
//   - Supabase: spots_usuario y spots_favoritos (tablas de siempre, RLS).
//   - Ficha del sitio encima de la tabla (assets/js/ficha-lugar.js): cámara
//     (/webcam/<slug>, HLS y las de terceros, como el mapa), especies de
//     especies.json, zonas sin pesca (assets/datos/zonas-sin-pesca/) y
//     avisos del agua (los mismos que la fila «Agua vs normal» y el río).
// Sin IA, sin API de pago. Sin on*= (CSP): addEventListener.

import * as T from "./tabla.js";
import * as VA from "./ventana-actividad.js";
import * as R from "./corrientes-radar.js";
import * as CM from "./capas-mar.js";
import { claseCelda, posicionCelda, fondosFila } from "./tabla-escalas.js";
import * as F from "./frentes.js";
import { zonaPorCoordenadas, horaLocalISO, isoLocal, paramZona, msAproxDeEtiqueta, msDeEtiqueta } from "./regiones.js";
import { solLuna } from "./sol-luna.js";
import { iluminacionLunar, coeficienteMareaAstronomico } from "./reglas-expertas.js";
import { cargarSimulacion, atribucionSimulacion } from "./simulaciones.js";
import * as FL from "./ficha-lugar.js";
import { montarDesplazamientoHorizontal } from "./desplazamiento-horizontal.js";
import { camarasExternasVisibles, htmlCamarasTerceros, htmlCamarasWindy, esCamaraWindy } from "./camaras-externas.js";
import { REGIONES_ZONAS, regionZonasDe, zonasCercaDe } from "./zonas-sin-pesca.js";
import { URL_FG } from "./fuentes-url.js";
import { turbidezDeUsuario } from "./agua-camaras.js";
import { pescaEn, premiumEn } from "./plan.js";
import { paisDeRegion, regionPorCoordenadas } from "./regiones.js";

const I18n = globalThis.I18n;
const t = (k, v) => I18n.t(k, v);
const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const BUCKET = URL_FG.replace(/\/$/, "");
const CLAVE_VARS = "cv-tabla-variables";
const CLAVE_LISTA = "cv-tabla-lista";
const CLAVE_CENTRO = "cv-tabla-centro";
const CLAVE_MOD = "cv-tabla-modalidad";
const TTL_SERIE_MS = 30 * 60e3;
const MARINO = ["wave_height", "wave_direction", "wave_period", "swell_wave_height", "swell_wave_period", "swell_wave_direction", "sea_surface_temperature", "sea_level_height_msl", "ocean_current_velocity", "ocean_current_direction"];
const MARINO_SIN_CORRIENTE = MARINO.filter((v) => !v.startsWith("ocean_current"));
const MARINO_BASICO = ["wave_height", "wave_direction", "wave_period", "sea_surface_temperature", "sea_level_height_msl"];
const ATMOSFERA = ["windspeed_10m", "winddirection_10m", "wind_gusts_10m", "pressure_msl", "precipitation", "cloudcover", "temperature_2m"];
const ATMOSFERA_BASICA = ["windspeed_10m", "winddirection_10m", "pressure_msl", "precipitation"];
const MODALIDAD_A_TIPO = { costa: "costa", embarcacion: "embarcacion", submarina: "buceo" };

// Zonas para elegir a mano si no hay ubicación (centros aproximados).
const ZONAS = [
  ["Euskadi", 43.38, -2.6], ["Cantabria", 43.46, -3.8], ["Asturias", 43.55, -5.9], ["Galicia (A Coruña)", 43.37, -8.4],
  ["Rías Baixas", 42.3, -8.8], ["Portugal (Porto)", 41.15, -8.68], ["Portugal (Lisboa)", 38.7, -9.3], ["Algarve", 37.05, -8.2],
  ["Golfo de Cádiz", 36.5, -6.3], ["Málaga", 36.7, -4.4], ["Almería", 36.8, -2.4], ["Murcia / Alicante", 38.0, -0.7],
  ["Valencia", 39.45, -0.32], ["Catalunya", 41.38, 2.19], ["Baleares", 39.57, 2.65], ["Canarias", 28.3, -15.6],
  ["Madeira", 32.65, -16.9], ["Auckland (NZ)", -36.85, 174.76], ["Wellington (NZ)", -41.29, 174.78], ["Christchurch (NZ)", -43.53, 172.64],
];

const E = {
  modalidad: "costa", especie: "", centro: null,
  spots: [], pueblos: [], propios: [], otrosPublicos: [], favoritos: new Set(), favFilas: [],
  boyas: null, radar: [], datos: null, lugares: [], vars: T.variablesActivas(null), lista: T.camposLista(null),
  rios: [], caudales: {}, capas: {}, sims: {}, camaras: {}, mascara: null,
  abierto: null, puntoNuevo: null, mapa: null, marcador: null,
  dAbierto: null, ficha: FL.bloquesAbiertos(null), zonas: {}, camaraDe: null,
};
let supabase = null, usuario = null;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const leerLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardarLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

// ---------------------------------------------------------------------------
// Red
// ---------------------------------------------------------------------------
async function json(url, init) {
  try {
    const r = await fetch(url, init);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

async function cargarPrevision(region = null) {
  let headers = {};
  if (region) {
    try { const { data } = await supabase.auth.getSession(); if (data?.session?.access_token) headers = { Authorization: `Bearer ${data.session.access_token}` }; } catch {}
  }
  const d = await json(region ? `/prevision?region=${region}` : "/prevision", { headers });
  // EE. UU. (2026-12-24, oculto): sin permiso (no admin o USA_ACTIVO
  // apagado) no se ve nada: a la portada.
  if (region === "us" && !d?.spots) { window.location.replace("/"); return []; }
  if (!d?.spots) return [];
  if (d.especies?.especies) E.especiesUS = d.especies.especies;
  if (window.registrarFuentesMeteo) window.registrarFuentesMeteo(d.fuentesDatos);
  if (d.caudales) Object.assign(E.caudales, d.caudales);
  if (d.camaras) Object.assign(E.camaras, d.camaras);
  return d.spots.filter((s) => !s.error && Number.isFinite(s.lat) && Number.isFinite(s.lon)).map((s) => ({
    id: s.slug, slug: s.slug, tipo: "spot", nombre: s.nombre, lat: s.lat, lon: s.lon,
    zona: s.zona || null, zonaOleaje: s.zonaOleaje || null, oleajeCamara: s.oleajeCamara || null,
    // Color del agua de la cámara: solo con el interruptor (agua-camaras.js).
    turbidez: turbidezDeUsuario(d.turbidez)[s.slug]?.etiqueta || null, turbidezDato: turbidezDeUsuario(d.turbidez)[s.slug] || null,
    coefHoy: Number.isFinite(s.marea?.coeficiente) ? s.marea.coeficiente : null,
    pais: s.pais || null, region: s.region || null,
    camaraVivo: T.camaraEnVivo(s.slug, d.camaras || {}),
  }));
}

async function cargarPropios() {
  if (!supabase) return;
  try {
    // Las propias, de la tabla (RLS: solo las mías); las públicas de los
    // demás, de ubicaciones_publicas_otros(): sin dueño y con la posición
    // redondeada a ~1 km (2027-01-01, Mikel: «Sí. Si son públicos»).
    const [{ data: filas, error }, { data: otras, error: errOtras }, { data: fav }] = await Promise.all([
      supabase.from("spots_usuario").select("id, nombre, tipo, lat, lon, publica").eq("user_id", usuario.id),
      supabase.rpc("ubicaciones_publicas_otros"),
      supabase.from("spots_favoritos").select("*").eq("user_id", usuario.id),
    ]);
    if (error) throw error;
    if (errOtras) console.warn("Tabla: sin las ubicaciones públicas de los demás:", errOtras.message);
    const aLugar = (tipo) => (f) => ({ id: f.id, tipo, nombre: f.nombre, lat: f.lat, lon: f.lon, tipoUbicacion: f.tipo });
    E.propios = (filas || []).map(aLugar("propio"));
    E.otrosPublicos = (errOtras ? [] : otras || []).map(aLugar("publico_usuario"));
    E.favFilas = fav || [];
    E.favoritos = new Set(E.favFilas.map((f) => f.spot_slug || f.spot_usuario_id));
  } catch (e) {
    console.warn("Tabla: sin puntos propios ni favoritos:", e?.message || e);
  }
}

// Serie de un punto: /meteo/* con los mismos respaldos que la ficha del spot
// (si el proxy no admite una variable, se pide sin ella).
const memoria = new Map();
function pedirSerie(lugar) {
  const zona = lugar.zona || zonaPorCoordenadas(lugar.lat, lugar.lon);
  const clave = `cv-tabla:${lugar.lat.toFixed(2)},${lugar.lon.toFixed(2)}:${zona}`;
  const m = memoria.get(clave);
  if (m && Date.now() - m.t < TTL_SERIE_MS) return m.p;
  try {
    const g = JSON.parse(sessionStorage.getItem(clave) || "null");
    if (g && Date.now() - g.t < TTL_SERIE_MS) {
      const p = Promise.resolve(g.d);
      memoria.set(clave, { t: g.t, p });
      return p;
    }
  } catch { /* sin sessionStorage */ }
  const coord = `latitude=${lugar.lat.toFixed(4)}&longitude=${lugar.lon.toFixed(4)}&${paramZona(zona)}`;
  const intentar = async (api, listas, extra) => {
    for (const vars of listas) {
      let d = null;
      try { d = await window.pedirMeteo(api, `${coord}&${extra}&hourly=${vars.join(",")}`); } catch { d = null; }
      if (d?.hourly?.time?.length) return d;
    }
    return null;
  };
  const p = (async () => {
    const [marino, tiempo] = await Promise.all([
      intentar("marine", [MARINO, MARINO_SIN_CORRIENTE, MARINO_BASICO], "past_days=1&forecast_days=8"),
      intentar("forecast", [ATMOSFERA, ATMOSFERA_BASICA], "past_days=5&forecast_days=8&windspeed_unit=kmh"),
    ]);
    if (!marino && !tiempo) throw new Error("sin datos");
    const d = { marino, tiempo };
    try { sessionStorage.setItem(clave, JSON.stringify({ t: Date.now(), d })); } catch { /* lleno o sin almacenamiento */ }
    return d;
  })();
  memoria.set(clave, { t: Date.now(), p });
  p.catch(() => memoria.delete(clave));
  return p;
}

async function cargarRadar(lugares) {
  const indice = await json(`${BUCKET}/corrientes-radar/indice.json`);
  if (!indice) return [];
  const redes = R.redesCerca(indice, lugares.filter((l) => l.tipo === "spot"));
  const ultimos = await Promise.all(redes.map((r) => json(`${BUCKET}/corrientes-radar/${encodeURIComponent(r)}/ultimo.json`)));
  return ultimos.filter((u) => Array.isArray(u?.puntos));
}

// Capas diarias del mapa (las mismas que 🌿 Clorofila y 〰 Frentes):
// capas/<nombre>.json o capas/nz/<nombre>.json del bucket público. Se piden
// una vez por visita y solo si alguna fila o campo de la lista las usa.
function cargarCapa(nombre, nz) {
  const clave = `${nz ? "nz/" : ""}${nombre}`;
  E.capas[clave] ||= (async () => {
    const d = await json(`${BUCKET}/capas/${clave}.json`);
    if (!d?.datos) return null;
    const bytes = CM.bytesDeBase64(d.datos);
    if (bytes.length !== d.filas * d.columnas) return null;
    if (nombre === "frentes") d.velIndice = F.bytesVelocidadDia(d, CM.bytesDeBase64);
    return { d, bytes };
  })().catch(() => null);
  return E.capas[clave];
}
const quiere = (id) => !!(E.vars[id] || E.lista[id]);
// Días de antigüedad de un dato diario frente a hoy (los de más de 7 días
// no se enseñan, como maxDias de las capas del mapa).
const diasDesde = (fecha, hoy) => Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${fecha}T12:00:00Z`)) / 864e5);

let avisosAgua = null;
const avisosCache = new Map();
// Agua frente a lo normal de un spot público (avisos-agua.js, como el mapa):
// una vez por spot y día; null sin climatología o sin dato.
async function avisoAguaDe(lugar, hoy) {
  if (lugar?.tipo !== "spot" || !lugar.slug) return null;
  avisosAgua ||= import("./avisos-agua.js");
  const A = await avisosAgua;
  const k = `${lugar.slug}|${hoy}`;
  if (!avisosCache.has(k)) avisosCache.set(k, A.avisoAguaDeSpot(lugar.slug, hoy).catch(() => null));
  return avisosCache.get(k);
}

async function diariosDe(lugar, zona, ahora) {
  const hoy = ahora.slice(0, 10);
  const nz = lugar.lat < 0;
  const out = {};
  const tareas = [];
  if (quiere("clorofila")) tareas.push(cargarCapa("clorofila", nz).then((c) => {
    if (!c || diasDesde(c.d.fecha, hoy) > 7) return;
    const v = CM.valorCercano(c.d, c.bytes, lugar.lat, lugar.lon);
    if (v) out.clorofila = { v: v.v, km: v.km, fecha: c.d.fecha, doi: c.d.doi };
  }));
  if (quiere("frentes") || E.modalidad !== "costa") tareas.push(cargarCapa("frentes", nz).then((c) => {
    if (!c || diasDesde(c.d.fecha, hoy) > 3) return;
    const x = F.contextoFrentes(c.d, c.bytes, lugar.lat, lugar.lon, { vel: c.d.velIndice ?? null });
    out.contextoFrentes = { fecha: c.d.fecha, ...x };
    if (x.frente_km !== null) out.frentes = { km: x.frente_km, nivel: x.clorofila_nivel, fecha: c.d.fecha, dois: c.d.dois || [c.d.doi] };
  }));
  if (lugar.tipo === "spot") {
    const tv = T.turbidezVigente(lugar.turbidezDato, hoy);
    if (tv) out.turbidez = tv;
    if (quiere("aguaNormal")) tareas.push((async () => {
      const e = await avisoAguaDe(lugar, hoy);
      if (e) out.aguaNormal = { anomalia: e.anomalia_c, estado: e.estado, dias: e.dias_seguidos, tope: e.racha_tope, fecha: e.fecha, media: e.media_c, periodo: e.periodo, dois: e.dois };
    })());
  }
  const rio = T.rioDeLugar(E.rios, E.caudales, lugar);
  if (rio) out.rio = rio;
  out.coefMarea = lugar.coefHoy ?? coeficienteMareaAstronomico(msDeEtiqueta(ahora, zona));
  await Promise.all(tareas);
  return out;
}

// Predicción de las filas del día en los días siguientes: el fichero de
// simulaciones por variable de la región (fuentes-gratuitas/simulaciones/
// <es|nz>/ultimo.json, robot simulaciones.yml), una vez por visita y solo si
// alguna de esas filas está encendida. T.diariosFuturos decide qué spot vale
// para cada sitio.
function cargarSim(region) {
  E.sims[region] ||= cargarSimulacion(region).catch(() => null);
  return E.sims[region];
}
async function futurosDe(lugar, ahora) {
  if (!Object.keys(T.FILAS_SIMULADAS).some((id) => E.vars[id])) return { futuros: {}, sim: null };
  const sim = await cargarSim(lugar.lat < 0 ? "nz" : "es");
  if (!sim) return { futuros: {}, sim: null };
  return { futuros: T.diariosFuturos(sim, lugar, E.spots, { hoy: ahora.slice(0, 10) }), sim };
}

// ---------------------------------------------------------------------------
// Un sitio: serie, medidas, clase y notas del índice.
// ---------------------------------------------------------------------------
function medidasDe(lugar) {
  const esSpot = lugar.tipo === "spot";
  const boya = esSpot ? T.boyaCercana(E.boyas, lugar) : null;
  const camara = esSpot ? T.camaraReciente(lugar.oleajeCamara) : null;
  const radar = esSpot && E.radar.length ? R.corrienteReciente(E.radar, lugar, { maxEdadH: 6 }) : null;
  return { boya, camara, radar, clase: T.clasificarLugar(lugar, { boya, camara, radar }) };
}

async function datosLugar(lugar) {
  // Punto de usuario fuera del mar abierto: los datos del pueblo de costa o
  // spot más cercano (T.conFuenteDeDatos).
  if (lugar.datosDe?.lugar) return datosLugar(lugar.datosDe.lugar);
  const zona = lugar.zona || zonaPorCoordenadas(lugar.lat, lugar.lon);
  const { marino, tiempo } = await pedirSerie(lugar);
  const med = medidasDe(lugar);
  const orilla = lugar.tipo === "spot" && !!lugar.zonaOleaje;
  const ahora = `${horaLocalISO(zona)}:00`;
  // Corrección de la ola, como la ficha del spot: la cámara manda; si no,
  // la boya; y el sesgo aprendido por plazo en los spots con orilla propia.
  let correccion = null;
  if (med.clase.tipo === "medido") {
    const cam = med.camara && Number.isFinite(med.camara.cociente) ? med.camara : null;
    const horaCam = cam ? isoLocal(Date.parse(cam.fecha), zona) : null;
    let corrBoya = null, horaBoya = null;
    if (!cam && med.boya && window.CorreccionBoya) {
      const sinCorregir = T.serieModelo(lugar, marino, tiempo, { orilla });
      const abierto = new Map(sinCorregir.map((h) => [h.hora, h.olaMarAbierto]));
      const horaLocalDe = (iso) => `${isoLocal(Date.parse(iso) + 30 * 60e3, zona).slice(0, 13)}:00`;
      corrBoya = window.CorreccionBoya.correccionBoya({
        lat: lugar.lat, lon: lugar.lon,
        boyas: [{ nombre: med.boya.nombre, lat: med.boya.lat, lon: med.boya.lon, alturaSignificativa: med.boya.ultima.hs, actualizado: med.boya.ultima.hora }],
        modeloEnHora: (iso) => abierto.get(horaLocalDe(iso)) ?? null,
      });
      horaBoya = corrBoya ? horaLocalDe(corrBoya.actualizado) : null;
    }
    const sp = lugar.zonaOleaje?.orilla ? lugar.zonaOleaje?.sesgoPlazo : null;
    correccion = (hora) => {
      let f = 1;
      if (cam) f *= T.factorCamara(cam.cociente, T.horasEntreLocales(horaCam, hora), cam.peso, cam.decaimientoHoras);
      else if (corrBoya) f *= window.CorreccionBoya.factorBoya(corrBoya, T.horasEntreLocales(horaBoya, hora));
      if (sp) {
        const plazo = T.horasEntreLocales(ahora, hora);
        if (plazo >= 0) f *= sp[plazo < 6 ? 0 : plazo < 24 ? 1 : plazo < 48 ? 2 : 3] ?? 1;
      }
      return f;
    };
  }
  const horas = T.serieModelo(lugar, marino, tiempo, { orilla, correccion });
  const medidas = med.clase.tipo === "medido" ? T.medidasPasadas({ boya: med.boya, camara: med.camara, radar: med.radar, zona, isoLocal }) : {};
  const [diarios, { futuros, sim }] = await Promise.all([
    diariosDe(lugar, zona, ahora).catch(() => ({})),
    futurosDe(lugar, ahora).catch(() => ({ futuros: {}, sim: null })),
  ]);
  return { zona, ahora, horas, medidas, diarios, futuros, sim, ...med };
}

// Contexto del motor del índice para un sitio (el mismo para la tabla y la
// lista de especies de la ficha).
function contextoIndice(lugar, d) {
  const region = VA.regionPorCoordenadas(lugar.lat, lugar.lon);
  return {
    lat: lugar.lat, lon: lugar.lon, modalidad: E.modalidad, zona: d.zona, region,
    reglasModalidad: E.datos.reglas_por_modalidad, reglasExpertas: E.datos.reglas_expertas,
    b0: E.datos.indice?.b0_logodds ?? 0,
    turbidez: E.modalidad === "embarcacion" ? null : lugar.turbidez || null,
    horaActual: d.ahora, datosMedidos: d.clase.tipo === "medido",
  };
}

// Plan (2026-12-24): sin Premium, el índice de pesca solo en su spot gratis;
// en los demás, candado en cada hora. Sin estado (RPC caída) se ve todo.
const regionDeLugar = (l) => paisDeRegion(regionPorCoordenadas(l.lat, l.lon));
export function pescaPermitida(l) {
  return pescaEn(E.estadoPlan, regionDeLugar(l), { slug: l.tipo === "propio" ? l.id : l.slug, tipo: l.tipo });
}
const premiumAqui = (l) => premiumEn(E.estadoPlan, regionDeLugar(l));

function notasIndice(lugar, d, horasPedidas) {
  if (!E.datos) return {};
  const idx = horasPedidas.map((h) => d.horas.findIndex((x) => x.hora === h)).filter((i) => i >= 0);
  if (!idx.length) return {};
  if (!pescaPermitida(lugar)) {
    lugar.pescaBloqueada = true;
    return Object.fromEntries(idx.map((i) => [d.horas[i].hora, { nota: null, especie: "🔒" }]));
  }
  lugar.pescaBloqueada = false;
  const ctx = contextoIndice(lugar, d);
  const region = ctx.region;
  // 〰 Frentes en el índice (embarcación y submarina), como el mapa: solo
  // para las horas de hoy (la capa es del día).
  const hoy = d.ahora.slice(0, 10);
  const conFrentes = E.modalidad !== "costa" && d.diarios?.contextoFrentes;
  if (conFrentes && idx.some((i) => d.horas[i].hora.slice(0, 10) !== hoy)) {
    const deHoy = horasPedidas.filter((h) => h.slice(0, 10) === hoy), resto = horasPedidas.filter((h) => h.slice(0, 10) !== hoy);
    return { ...notasIndice(lugar, { ...d, diarios: { ...d.diarios, contextoFrentes: null } }, resto), ...notasIndice(lugar, d, deHoy) };
  }
  if (conFrentes) ctx.frentes = d.diarios.contextoFrentes;
  const out = {};
  try {
    if (E.especie) {
      const e = E.datos.especies.find((x) => x.id === E.especie);
      if (!e || !VA.aplicaModalidad(e, E.modalidad, region)) return {};
      const res = VA.calcularVentana(e, E.datos.reglas_por_defecto, d.horas, { ...ctx, soloIndices: new Set(idx) });
      for (const i of idx) {
        const mes = Number(d.horas[i].hora.slice(5, 7));
        if (VA.vedaActiva(e, region, mes)) { out[d.horas[i].hora] = { nota: null, especie: t("tabla.veda") }; continue; }
        if (res[i]) out[d.horas[i].hora] = { nota: Math.round(res[i].puntuacion), especie: I18n.nombre(e) };
      }
    } else {
      const res = VA.indiceSpotHoras(E.datos, d.horas, idx, ctx);
      idx.forEach((i, k) => { if (res[k]) out[d.horas[i].hora] = { nota: Math.round(res[k].puntuacion), especie: res[k].especie?.nombre || "" }; });
    }
  } catch (e) {
    console.warn("Tabla: índice no calculado:", e?.message || e);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Formato
// ---------------------------------------------------------------------------
const alt = (m) => (Number.isFinite(m) ? I18n.metros(m, 1).replace(/ (m|ft)$/, "") : "");
const vel = (kmh) => (Number.isFinite(kmh) ? I18n.velocidad(kmh).replace(/ \S+$/, "") : "");
const grados = (c) => (Number.isFinite(c) ? I18n.temp(c, 0).replace(/ °[CF]$/, "") : "");
const unidadTemp = () => (I18n.temp(10, 0).endsWith("°F") ? "°F" : "°C");
const flecha = (desde) => (Number.isFinite(desde) ? `<span class="fl" aria-hidden="true" style="display:inline-block;transform:rotate(${Math.round(desde)}deg)">↓</span>` : "");
const flechaHacia = (hacia) => (Number.isFinite(hacia) ? `<span class="fl" aria-hidden="true" style="display:inline-block;transform:rotate(${Math.round(hacia)}deg)">↑</span>` : "");
const nivelDe = (n) => (Number.isFinite(n) ? (n >= 60 ? "bueno" : n >= 40 ? "medio" : "malo") : "sd");
const punto = (n) => (n >= 70 ? "🟢" : n >= 55 ? "🟡" : n >= 40 ? "🟠" : "⚪");

// Lo único que se rotula de la fuente (Mikel, 2026-12-09: «pon "cámara en
// vivo" o nada»): la cámara en vivo del spot y, en un punto de usuario fuera
// del mar abierto, de dónde salen sus datos.
function sellos(l) {
  let h = l.camaraVivo ? `<span class="sello camara">${esc(t("tabla.camara_vivo"))}</span>` : "";
  if (l.datosDe) h += `<span class="datos-de">${esc(t("tabla.datos_de", { lugar: l.datosDe.nombre, distancia: I18n.distancia(l.datosDe.km, l.datosDe.km < 10 ? 1 : 0) }))}</span>`;
  return h;
}

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------
// Trozos de la fila de la lista, según «En la lista» del panel ⚙️.
function camposFila(c) {
  if (!c) return [];
  const sale = [];
  const k = E.lista;
  if (k.ola && Number.isFinite(c.ola)) sale.push(`🌊 ${alt(c.ola)} ${I18n.unidadMetros()}${Number.isFinite(c.periodo) ? ` · ${Math.round(c.periodo)} s` : ""} ${T.rumbo16(c.dirOla)}`);
  if (k.fondo && Number.isFinite(c.fondo)) sale.push(`${esc(t("tabla.lista_fondo"))} ${alt(c.fondo)} ${I18n.unidadMetros()}${Number.isFinite(c.fondoPeriodo) ? ` · ${Math.round(c.fondoPeriodo)} s` : ""}`);
  if (k.viento && Number.isFinite(c.viento)) sale.push(`💨 ${esc(I18n.viento(c.viento, T.rumbo16(c.dirViento)))}${k.rachas && Number.isFinite(c.rachas) ? ` (${esc(t("tabla.rachas_corto"))} ${vel(c.rachas)})` : ""}`);
  else if (k.rachas && Number.isFinite(c.rachas)) sale.push(`💨 ${esc(t("tabla.rachas_corto"))} ${esc(I18n.velocidad(c.rachas))}`);
  if (k.tempAgua && Number.isFinite(c.tempAgua)) sale.push(`🌡 ${esc(I18n.temp(c.tempAgua, 1))}`);
  if (k.aguaNormal && Number.isFinite(c.aguaNormal?.anomalia)) sale.push(`${esc(t("tabla.lista_normal"))} ${valorCelda("aguaNormal", c, {}, null, null)}`);
  if (k.clorofila && Number.isFinite(c.clorofila?.v)) sale.push(`🌿 ${valorCelda("clorofila", c, {}, null, null)} mg/m³`);
  if (k.frentes && c.frentes) sale.push(c.frentes.km >= F.SIN_FRENTE_KM ? `〰 ${esc(t("tabla.frente_no"))}` : `〰 ${esc(I18n.distancia(c.frentes.km, 0))}`);
  if (k.turbidez && c.turbidez) sale.push(`💧 ${valorCelda("turbidez", c, {}, null, null)}`);
  if (k.marea && Number.isFinite(c.nivelMar)) sale.push(`${esc(t("tabla.lista_marea"))} ${alt(c.nivelMar)} ${I18n.unidadMetros()}${c.mareaTend === "sube" ? " ↑" : c.mareaTend === "baja" ? " ↓" : ""}`);
  if (k.presion && Number.isFinite(c.presion)) sale.push(`${Math.round(c.presion)} hPa${c.presionTend === "sube" ? " ↗" : c.presionTend === "baja" ? " ↘" : ""}`);
  if (k.lluvia && Number.isFinite(c.lluvia)) sale.push(`🌧 ${I18n.lluvia(c.lluvia, I18n.unidadLluvia() === "in" ? 2 : 1)}`);
  if (k.corriente && Number.isFinite(c.corriente)) sale.push(`${esc(t("tabla.lista_corriente"))} ${I18n.num(c.corriente, 1)} ${esc(I18n.unidadVelocidad("nudos"))}`);
  return sale;
}

function htmlFila(l) {
  const marcas = `${l.motivos?.has("favorito") ? "★ " : ""}${l.motivos?.has("propio") ? "📌 " : ""}`;
  const km = Number.isFinite(l.km) ? I18n.distancia(l.km, l.km < 10 ? 1 : 0) : "";
  const nombre = l.tipo === "pueblo" ? `${l.nombre}` : l.nombre;
  let l2 = `<span class="cargando">${esc(t("tabla.cargando_datos"))}</span>`, l3 = "";
  if (l.error) l2 = `<span class="cargando">${esc(t("tabla.sin_datos"))}</span>`;
  else if (l.resumen) {
    const r = l.resumen;
    const nota = Number.isFinite(r.notaAhora) ? r.notaAhora : null;
    l2 = "";
    if (E.lista.indice && l.pescaBloqueada) l2 += `<span class="candado">🔒 ${esc(t("tabla.pesca_premium"))}</span>`;
    else if (E.lista.indice) l2 += `<span>${esc(t("tabla.ahora"))} <span class="nota" data-nivel="${nivelDe(nota)}">${nota ?? esc(t("comun.sd"))}</span></span>`;
    if (E.lista.ventana && r.ventana && !l.pescaBloqueada) {
      l2 += `<span>${esc(t("tabla.mejor_hoy", { desde: r.ventana.desde, hasta: r.ventana.hasta }))} ${punto(r.ventana.nota)} <strong>${r.ventana.nota}</strong></span>`;
    }
    l3 = camposFila(r.c).map((x) => `<span>${x}</span>`).join("");
  }
  return `<button type="button" class="lugar" data-id="${esc(l.id)}">
    <span class="l1"><span class="nombre">${esc(marcas)}${esc(nombre)}</span>${sellos(l)}<span class="km">${esc(km)}</span></span>
    <span class="l2">${l2}</span>${l3 ? `<span class="l3">${l3}</span>` : ""}
  </button>`;
}

function pintarLista() {
  const lista = $("lista");
  lista.innerHTML = E.lugares.map(htmlFila).join("");
  $("listaVacia").hidden = E.lugares.length > 0;
  if (!E.lugares.length) $("listaVacia").textContent = E.centro ? t("tabla.nada_cerca") : t("tabla.elige_zona");
}

async function rellenarResumen(l) {
  try {
    const d = await datosLugar(l);
    l.clase = d.clase;
    const hoy = T.horasRestantesHoy(d.ahora);
    const notas = notasIndice(l, d, hoy);
    const [c] = T.celdas([{ hora: d.ahora, ahora: true, pasada: false, paso: 1 }], d.horas, { diarios: d.diarios });
    l.resumen = {
      notaAhora: notas[d.ahora]?.nota ?? null,
      ventana: T.mejorVentana(hoy.map((x) => ({ hora: x, nota: notas[x]?.nota ?? null }))),
      c,
    };
  } catch (e) {
    l.error = true;
  }
  const el = $("lista").querySelector(`[data-id="${CSS.escape(l.id)}"]`);
  if (el) el.outerHTML = htmlFila(l);
}

async function enParalelo(lista, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => {
    while (i < lista.length) await fn(lista[i++]);
  }));
}

// Máscara de mar abierto: solo si hay puntos de usuario que mirar.
async function fijarFuentes() {
  if (!E.propios.length && !E.otrosPublicos.length) return;
  E.mascara ||= await json("/assets/datos/mar-abierto.json");
  if (!E.mascara) return;
  const opc = { mascara: E.mascara, pueblos: E.pueblos, spots: E.spots };
  E.propios = T.conFuenteDeDatos(E.propios, opc);
  E.otrosPublicos = T.conFuenteDeDatos(E.otrosPublicos, opc);
}

async function recalcularLista() {
  await fijarFuentes().catch(() => {});
  E.lugares = T.lugaresLista({ centro: E.centro, spots: E.spots, pueblos: E.pueblos, propios: E.propios, favoritos: E.favoritos, extras: E.otrosPublicos })
    .map((l) => ({ ...l, clase: medidasDe(l).clase }));
  pintarLista();
  await enParalelo(E.lugares, 3, rellenarResumen);
  if (E.lugares.length && E.lugares.every((l) => l.error)) mostrarAvisoDatos(t("tabla.sin_datos_todos"));
}

function mostrarAvisoDatos(texto) {
  const a = $("avisoDatos");
  a.textContent = texto || "";
  a.hidden = !texto;
}

// ---------------------------------------------------------------------------
// Detalle: tabla de horas
// ---------------------------------------------------------------------------
function cabeceraFila(id) {
  const u = { ola: I18n.unidadMetros(), olaAbierto: I18n.unidadMetros(), fondo: I18n.unidadMetros(), marea: I18n.unidadMetros(),
    viento: I18n.unidadVelocidad(), rachas: I18n.unidadVelocidad(), tempAgua: unidadTemp(), tempAire: unidadTemp(),
    periodo: "s", fondoPeriodo: "s", presion: "hPa", lluvia: I18n.unidadLluvia(), nubes: "%", corriente: I18n.unidadVelocidad("nudos"),
    clorofila: "mg/m³", rio: "m³/s", aguaNormal: unidadTemp(), frentes: I18n.distancia(1, 0).replace(/^\S+ /, "") }[id];
  return `${esc(t(`tabla.var.${id}`))}${u ? ` <small>(${esc(u)})</small>` : ""}${botonInfo(id)}`;
}

// ---------------------------------------------------------------------------
// ⓘ de cada fila (2026-12-09, Mikel: «explicar qué es cada concepto al
// posicionar el cursor encima»). Desde el 2026-12-17 es el componente común
// assets/js/info-pop.js (un solo globo #infoPop, eventos delegados): aquí
// solo se pinta el botón. Textos: tabla.info.<id>, título tabla.var.<id>.
// ---------------------------------------------------------------------------
function botonInfo(id) {
  return window.InfoPop.boton(`tabla.info.${id}`, { titulo: `tabla.var.${id}`, etiqueta: t("tabla.info_que_es", { variable: t(`tabla.var.${id}`) }) });
}
function cerrarInfo() { window.InfoPop?.cerrar(); }
// Contenido de una ⓘ con HTML nuestro (ya escapado), p. ej. con enlaces.
function infoHtml(clave, html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  window.InfoPop.poner(clave, tpl.content);
}

function valorCelda(id, c, col, l, d) {
  switch (id) {
    case "indice": return Number.isFinite(c.indice) ? String(c.indice) : (c.especie ? esc(c.especie) : "");
    case "mar": return Number.isFinite(c.mar) ? String(c.mar) : "";
    case "ola": return alt(c.ola);
    case "olaAbierto": return alt(c.olaAbierto);
    case "fondo": return alt(c.fondo);
    case "periodo": return Number.isFinite(c.periodo) ? String(Math.round(c.periodo)) : "";
    case "fondoPeriodo": return Number.isFinite(c.fondoPeriodo) ? String(Math.round(c.fondoPeriodo)) : "";
    case "dirOla": return Number.isFinite(c.dirOla) ? `${flecha(c.dirOla)} ${T.rumbo16(c.dirOla)}` : "";
    case "fondoDir": return Number.isFinite(c.fondoDir) ? `${flecha(c.fondoDir)} ${T.rumbo16(c.fondoDir)}` : "";
    case "dirViento": return Number.isFinite(c.dirViento) ? `${flecha(c.dirViento)} ${T.rumbo16(c.dirViento)}` : "";
    case "viento": return vel(c.viento);
    case "rachas": return vel(c.rachas);
    case "tempAgua": return Number.isFinite(c.tempAgua) ? I18n.temp(c.tempAgua, 1).replace(/ °[CF]$/, "") : "";
    case "tempAire": return grados(c.tempAire);
    case "marea": {
      if (!Number.isFinite(c.nivelMar)) return "";
      const marca = c.mareaMarca === "pleamar" ? `<span title="${esc(t("tabla.pleamar"))}">🔺</span>` : c.mareaMarca === "bajamar" ? `<span title="${esc(t("tabla.bajamar"))}">🔻</span>` : "";
      const tend = c.mareaTend === "sube" ? "↑" : c.mareaTend === "baja" ? "↓" : "";
      return `${marca}${alt(c.nivelMar)}${tend}`;
    }
    case "corriente": return Number.isFinite(c.corriente) ? `${I18n.num(c.corriente, 1)} ${flechaHacia(c.dirCorriente)}` : "";
    case "presion": return Number.isFinite(c.presion) ? `${Math.round(c.presion)}${c.presionTend === "sube" ? "↗" : c.presionTend === "baja" ? "↘" : ""}` : "";
    // Número sin unidad (va en la cabecera): mm, o pulgadas con 2 decimales en imperial.
    case "lluvia": return Number.isFinite(c.lluvia) ? (c.lluvia > 0 ? I18n.lluvia(c.lluvia, I18n.unidadLluvia() === "in" ? 2 : 1).replace(/ (mm|in)$/, "") : "·") : "";
    case "nubes": return Number.isFinite(c.nubes) ? String(Math.round(c.nubes)) : "";
    case "sol": return { dia: "☀️", alba: "🌅", ocaso: "🌇", noche: "🌙" }[c.luz] || "";
    case "luna": {
      const ms = msAproxDeEtiqueta(col.hora, d.zona);
      return `${T.emojiLuna(VA.faseLunar(ms).fraccion)}${Number.isFinite(c.lunaPct) ? ` ${c.lunaPct}%` : ""}`;
    }
    case "solunar": return c.solunar === "mayor" ? "★★" : c.solunar === "menor" ? "★" : "";
    case "coefMarea": return Number.isFinite(c.coefMarea) ? String(Math.round(c.coefMarea)) : "";
    case "aguaNormal": {
      const a = c.aguaNormal;
      if (!a || !Number.isFinite(a.anomalia)) return "";
      const icono = a.estado === "calor" ? "🔥" : a.estado === "frio" ? "🧊" : "";
      return `${icono}${a.anomalia > 0 ? "+" : a.anomalia < 0 ? "−" : ""}${I18n.difTemp(Math.abs(a.anomalia)).replace(/ °[CF]$/, "")}`;
    }
    case "clorofila": {
      const v = c.clorofila?.v;
      return Number.isFinite(v) ? I18n.num(v, v < 1 ? 2 : 1) : "";
    }
    case "frentes": {
      const f = c.frentes;
      if (!f) return "";
      // Ninguno cerca: «—» (el texto largo repetido en cada hora no se leía);
      // «ninguno a 30/50 km» va en el título de la casilla (textoSinFrente).
      if (textoSinFrente(f)) return `<span aria-hidden="true">—</span><span class="solo-lector">${esc(textoSinFrente(f))}</span>`;
      if (!Number.isFinite(f.km)) return "";
      return `〰 ${I18n.distancia(f.km, 0).replace(/ \S+$/, "")}`;
    }
    case "turbidez": return c.turbidez ? esc(t(`tabla.turbidez.${{ "no turbia": "clara", turbia: "normal", "muy turbia": "turbia" }[c.turbidez.etiqueta] || "normal"}`)) : "";
    case "rio": return c.rio ? `${I18n.num(c.rio.caudal, c.rio.caudal < 10 ? 1 : 0)}${c.rio.nivel === "alto" ? "⚠️" : ""}` : "";
    default: return "";
  }
}

// «ninguno a X km» de la fila de frentes, o "" si hay un frente cerca.
function textoSinFrente(f) {
  if (!f) return "";
  // Predicción sin frente a menos de maxKm (50 km en el fichero).
  if (f.prediccion && f.km === null) return t("tabla.frente_no_pred", { distancia: I18n.distancia(f.maxKm ?? 50, 0) });
  return Number.isFinite(f.km) && f.km >= F.SIN_FRENTE_KM ? t("tabla.frente_no") : "";
}

function tituloDia(dia, diaN) {
  if (diaN === 0) return t("tabla.hoy");
  if (diaN === 1) return t("tabla.manana");
  const f = I18n.fecha(`${dia}T12:00:00Z`, { weekday: "short", day: "numeric", timeZone: "UTC" });
  return f;
}

// Datos astronómicos de una columna (también en el pasado): luz, luna,
// solunar y coeficiente de marea del día.
function astroDe(col, l, d) {
  const sol = VA.solDelDia(col.dia, l.lat, l.lon);
  const ms = msDeEtiqueta(col.hora, d.zona) + 30 * 60e3;
  const il = iluminacionLunar(ms);
  return {
    luz: VA.estadoLuz(col.h * 60 + 30, sol, d.zona),
    lunaPct: Number.isFinite(il) ? Math.round(il * 100) : null,
    solunar: solLuna(ms, l.lat, l.lon).solunar,
  };
}

function ctxColor(l, col) {
  const e = E.especie && E.datos ? E.datos.especies.find((x) => x.id === E.especie) : null;
  return { modalidad: E.modalidad, rango: e?.temperatura_agua?.excluir_del_calculo ? null : e?.temperatura_agua?.rango || null, abrigo: l.zonaOleaje?.parametros || null, paso: col.paso };
}

function htmlTabla(l, d, notas) {
  const cols = T.columnasHoras(d.ahora);
  const celdas = T.celdas(cols, d.horas, { medidas: d.medidas, notas, diarios: d.diarios, futuros: d.futuros || {} });
  const activas = T.VARIABLES.filter((v) => E.vars[v.id]);
  // Coeficiente de los días siguientes: el astronómico, a mediodía.
  const coefDia = new Map();
  for (const c of cols) if (c.diaN > 0 && !coefDia.has(c.dia)) coefDia.set(c.dia, coeficienteMareaAstronomico(msDeEtiqueta(`${c.dia}T12:00`, d.zona)));
  const celdasCol = cols.map((c, k) => {
    const cel = { ...celdas[k], ...astroDe(c, l, d) };
    if (c.diaN > 0) cel.coefMarea = coefDia.get(c.dia);
    return cel;
  });
  // Fila de días.
  const dias = [];
  for (const c of cols) {
    const u = dias[dias.length - 1];
    if (u && u.dia === c.dia) u.n++; else dias.push({ dia: c.dia, diaN: c.diaN, n: 1 });
  }
  const clasesCol = (c) => [c.pasada ? "pasada" : "", c.ahora ? "ahora" : "", c.nuevoDia ? "nuevo-dia" : ""].filter(Boolean).join(" ");
  const ASTRO = new Set(["sol", "luna", "solunar", "coefMarea"]);
  const filas = [], sinDato = [];
  for (const v of activas) {
    let algo = false;
    const valores = cols.map((c, k) => valorCelda(v.id, celdasCol[k], c, l, d));
    // Color continuo y fundido con las horas de al lado (solo desde ahora:
    // el pasado sigue liso en --pasada y no se funde con el futuro).
    const fondos = fondosFila(cols.map((c, k) => (valores[k] && !c.pasada ? posicionCelda(v.id, celdasCol[k], ctxColor(l, c)) : null)),
      (k) => cols[k].pasada !== cols[k - 1].pasada);
    const tds = cols.map((c, k) => {
      const cel = celdasCol[k];
      const valor = valores[k];
      if (valor) algo = true;
      const nivel = valor ? claseCelda(v.id, cel, ctxColor(l, c)) : null;
      const fondo = fondos[k];
      // Pasado: en negrita lo medido; en gris lo que daba el modelo.
      const medido = c.pasada && (cel.medidos || []).includes(v.id);
      const estilo = !c.pasada || ASTRO.has(v.id) || !valor ? "" : medido ? "medida" : "modelo";
      const clases = [clasesCol(c), nivel || "", fondo ? `deg ${fondo.escala === "secuencial" ? "r-sec" : fondo.escala === "semaforo4" ? "r-sem4" : "r-sem"}` : "", estilo, v.id === "sol" && valor === "🌙" ? "noche" : ""].filter(Boolean).join(" ");
      const r3 = (x) => String(Math.round(x * 1000) / 1000);
      const estiloFondo = fondo ? ` style="--ti:${r3(fondo.ti)};--t:${r3(fondo.t)};--td:${r3(fondo.td)}"` : "";
      let titulo = "";
      if (medido) {
        const f = cel.fuente || cel.fuenteOla || cel.fuenteCorriente;
        titulo = f?.boya ? t("tabla.medido_boya", { boya: f.boya, distancia: I18n.distancia(f.km, 0) }) : f?.camara ? t("tabla.medido_camara", { camara: f.camara }) : f?.radar ? t("tabla.medido_radar") : "";
      } else if (estilo === "modelo") titulo = t("tabla.modelo_pasado");
      else if (v.id === "indice" && cel.especie) titulo = cel.especie;
      else if (valor && c.diaN === 0) titulo = tituloDiario(v.id, cel);
      else if (valor && c.diaN > 0 && cel[v.id]?.prediccion) titulo = tituloPrediccion(v.id, cel[v.id]);
      // Frentes sin ninguno cerca: «—» en la casilla y la explicación aquí.
      const sinFrente = v.id === "frentes" ? textoSinFrente(cel.frentes) : "";
      if (sinFrente) titulo = titulo ? `${sinFrente}. ${titulo}` : sinFrente;
      return `<td class="${clases}"${estiloFondo}${titulo ? ` title="${esc(titulo)}"` : ""}>${valor}</td>`;
    });
    // Fila sin ningún dato en este sitio: fuera, y se dice debajo.
    if (!algo) { sinDato.push(t(`tabla.var.${v.id}`)); continue; }
    filas.push(`<tr><th scope="row">${cabeceraFila(v.id)}</th>${tds.join("")}</tr>`);
  }
  let h = `<table class="horas" data-sin-dato="${esc(sinDato.join(", "))}"><thead><tr class="dias"><th scope="col"></th>`;
  h += dias.map((x) => `<th colspan="${x.n}" class="nuevo-dia"><span class="dia-txt">${esc(tituloDia(x.dia, x.diaN))}</span></th>`).join("");
  h += `</tr><tr class="hh"><th scope="col">${esc(t("tabla.hora"))}</th>`;
  h += cols.map((c) => `<th scope="col" class="${clasesCol(c)}">${c.ahora ? esc(t("tabla.ahora_corto")) : String(c.h).padStart(2, "0")}</th>`).join("");
  h += `</tr></thead><tbody>${filas.join("")}</tbody></table>`;
  // «Sin dato aquí: …» ya no se pinta (2026-12-17); queda en data-sin-dato.
  return h;
}

// Título (de dónde sale y de qué día) de las casillas del día.
function tituloDiario(id, c) {
  const dia = (f) => I18n.fecha(`${f}T12:00:00Z`, { day: "numeric", month: "short", timeZone: "UTC" });
  switch (id) {
    case "clorofila": return t("tabla.tit.clorofila", { fecha: dia(c.clorofila.fecha) });
    case "frentes": return t("tabla.tit.frentes", { fecha: dia(c.frentes.fecha) });
    case "turbidez": return t("tabla.tit.turbidez", { fecha: dia(c.turbidez.fecha) });
    case "rio": return t("tabla.tit.rio", { rio: c.rio.rio, nivel: c.rio.nivel ? t(`tabla.rio.${c.rio.nivel}`) : "" });
    case "aguaNormal": return t("tabla.tit.agua_normal", { fecha: dia(c.aguaNormal.fecha), normal: I18n.temp(c.aguaNormal.media, 1), desde: String(c.aguaNormal.periodo?.[0] ?? ""), hasta: String(c.aguaNormal.periodo?.[1] ?? "") });
    default: return "";
  }
}

// Título de una casilla de predicción (días siguientes): de dónde sale y,
// si no es la del propio spot, de qué spot y a qué distancia.
function tituloPrediccion(id, x) {
  const clave = { clorofila: "clorofila", frentes: "frentes", turbidez: "turbidez", aguaNormal: "agua_normal" }[id];
  if (!clave) return "";
  let s = t(`tabla.pred.${clave}`);
  if (id === "turbidez" && Number.isFinite(x.probabilidad)) s += ` ${t("tabla.pred.probabilidad", { pct: String(Math.round(x.probabilidad * 100)) })}`;
  if (id === "aguaNormal" && (x.estado === "calor" || x.estado === "frio") && Number.isFinite(x.dias)) s += ` ${t(`tabla.pred.racha_${x.estado}`, { n: x.dias })}`;
  const p = x.prediccion;
  if (p && !p.propio) s += ` ${t("tabla.pred.de_spot", { spot: p.nombre, distancia: I18n.distancia(p.km, p.km < 10 ? 1 : 0) })}`;
  return s;
}

// Atribución de lo simulado (texto de Copernicus Marine y DOIs del fichero;
// MET Norway si sale la cámara), solo si la tabla enseña alguna predicción.
function htmlAtribucionSim(d) {
  const usadas = new Set();
  for (const dia of Object.values(d.futuros || {})) for (const [id, x] of Object.entries(dia)) if (x && E.vars[id]) usadas.add(id);
  const a = usadas.size ? atribucionSimulacion(d.sim) : null;
  if (!a) return "";
  const enlace = (href, texto) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(texto)}</a>`;
  const dois = a.dois.map((x) => enlace(`https://doi.org/${x}`, x)).join(", ");
  return `<p class="atribucion-extra" id="atribucionSim">${esc(t("tabla.atrib_sim"))} ${enlace("https://marine.copernicus.eu/", a.texto)}${dois ? `; ${dois}` : ""}${usadas.has("turbidez") ? ` · ${esc(t("tabla.atrib_sim_met"))}` : ""}</p>`;
}

// Todos los sitios que se pueden buscar o abrir (sin red: lo ya cargado).
// En la vista oculta de EE. UU. (/tabla?region=us, 2026-12-24) el buscador
// solo sugiere sitios de Florida: ni pueblos ni puntos propios de España.
const vistaUS = () => Boolean(I18n.pais && I18n.pais() === "us");
export const enFlorida = (l) => Number.isFinite(l?.lat) && Number.isFinite(l?.lon) && regionPorCoordenadas(l.lat, l.lon) === "florida";
function todosLosLugares() {
  const todos = [...E.propios, ...E.spots, ...E.otrosPublicos.filter((x) => E.favoritos.has(x.id)), ...E.pueblos];
  return vistaUS() ? todos.filter(enFlorida) : todos;
}

async function abrirDetalle(id) {
  let l = E.lugares.find((x) => x.id === id);
  if (!l) {
    const otro = (E.encontrados || []).find((x) => x.id === id) || todosLosLugares().find((x) => x.id === id);
    if (!otro) return;
    l = { ...otro, km: E.centro ? T.distanciaKm(E.centro, otro) : null, motivos: new Set(), clase: medidasDe(otro).clase };
  }
  cerrarInfo();
  E.abierto = l;
  E.dAbierto = null;
  $("detalleNombre").textContent = l.nombre;
  $("detalleSello").innerHTML = sellos(l);
  $("detalleInfo").textContent = t("tabla.cargando_datos");
  $("detalleTabla").innerHTML = "";
  $("detallePie").innerHTML = "";
  actualizarBotonFavorito();
  $("btnBorrarPunto").hidden = l.tipo !== "propio";
  const otro = E.fichaDe !== l.id;
  pintarFichaInicial(l);
  if (otro) $("hojaScroll").scrollTop = 0;
  $("hojaDetalle").classList.add("visible");
  try {
    const d = await datosLugar(l);
    if (E.abierto !== l) return;
    E.dAbierto = d;
    $("detalleInfo").textContent = textoInfo(l, d);
    pintarTablaDetalle(l, d);
    pintarEspeciesFicha(l, d);
    pintarAvisosFicha(l, d);
  } catch (e) {
    if (E.abierto !== l) return;
    $("detalleInfo").textContent = t("tabla.sin_datos");
    pintarEspeciesFicha(l, null);
    pintarAvisosFicha(l, null);
  }
}

// La tabla de horas del sitio abierto (también al elegir una especie en la
// ficha: solo cambia la fila del índice, sin volver a pedir nada).
function pintarTablaDetalle(l, d) {
  const cols = T.columnasHoras(d.ahora);
  const notas = notasIndice(l, d, cols.map((c) => c.hora));
  const caja = $("detalleTabla");
  const izquierda = caja.scrollLeft, arriba = caja.scrollTop, habia = !!caja.querySelector("table");
  caja.innerHTML = htmlTabla(l, d, notas);
  // Atribuciones plegadas en «ⓒ Fuentes» (2026-12-17); se repinta al elegir
  // especie, así que se respeta si el usuario la había abierto.
  const fuentesAbiertas = !!$("detallePie").querySelector("details.fuentes[open]");
  $("detallePie").innerHTML = `<details class="fuentes"${fuentesAbiertas ? " open" : ""}><summary>${esc(t("creditos.boton"))}</summary><div class="atribucion-meteo">${window.ATRIBUCION_METEO_HTML || ""}</div>${htmlAtribucionSim(d)}</details>`;
  if (habia) { caja.scrollLeft = izquierda; caja.scrollTop = arriba; actualizarDesplazamiento(); return; }
  // Que se vea la columna de «ahora» al abrir.
  const ahora = caja.querySelector("th.ahora");
  if (ahora) caja.scrollLeft = Math.max(0, ahora.offsetLeft - 140);
  actualizarDesplazamiento();
}
// ‹ › y barra pegada al pie para mover la tabla sin bajar hasta su final.
let actualizarDesplazamiento = () => {};

// ---------------------------------------------------------------------------
// Ficha del sitio (assets/js/ficha-lugar.js): cámara, qué se pesca aquí
// ahora, avisos y «Ver en el mapa», encima de la tabla de horas.
// ---------------------------------------------------------------------------
function pintarFichaInicial(l) {
  if (E.fichaDe !== l.id) E.especiesTodas = false;
  E.fichaDe = l.id;
  $("detalleFicha").hidden = false;
  $("fichaVerMapa").href = FL.enlaceMapa(l);
  for (const el of document.querySelectorAll("#detalleFicha details[data-bloque]")) el.open = E.ficha[el.dataset.bloque] !== false;
  if (E.camaraDe !== l.id) pintarCamaraFicha(l);
  $("fichaEspecies").hidden = true;
  $("fichaAvisos").hidden = true;
}

let camTimer = null, camHls = null;
function pararCamara() {
  if (camTimer) { clearInterval(camTimer); camTimer = null; }
  if (camHls) { try { camHls.destroy(); } catch {} camHls = null; }
  cerrarZoomCam();
  E.camaraDe = null;
  $("fichaCamaraCuerpo").innerHTML = "";
  $("fichaCamara").hidden = true;
}

// Solo con «📷 cámara en vivo» (la regla del punto verde del mapa): la propia
// (vídeo o la imagen de /webcam/<slug>, que se refresca cada minuto) y las de
// terceros que el mapa enseña, con su dueño y su enlace.
function pintarCamaraFicha(l) {
  pararCamara();
  if (l.tipo !== "spot" || !l.camaraVivo || !premiumAqui(l)) return;
  E.camaraDe = l.id;
  const idioma = I18n.idioma();
  const propia = T.camaraPropiaViva(l.slug, E.camaras) ? FL.camaraPropia(l.slug) : null;
  const terceros = camarasExternasVisibles(l.slug, E.camaras);
  const alt = t("mapa.cam.alt", { nombre: l.nombre });
  let html = "";
  if (propia?.tipo === "imagen") {
    html += `<figure class="cam-propia"><button type="button" class="cam-ampliar" aria-label="${esc(t("tabla.ficha.ampliar"))}"><img id="fichaCamImg" src="${esc(propia.url)}" alt="${esc(alt)}"></button><figcaption>${esc(t("mapa.cam.cada_minuto"))}</figcaption></figure>`;
  } else if (propia?.tipo === "hls") {
    html += `<figure class="cam-propia"><video id="fichaCamVideo" class="cam-video" muted autoplay playsinline aria-label="${esc(alt)}"></video><figcaption>${esc(t("mapa.cam.video", { fuente: propia.fuente || t("mapa.cam.fuente_externa") }))}</figcaption></figure>`;
  }
  const otras = terceros.filter((c) => !esCamaraWindy(c));
  const windy = terceros.filter((c) => esCamaraWindy(c));
  if (otras.length) html += htmlCamarasTerceros(otras, idioma, t);
  if (windy.length) html += htmlCamarasWindy(windy, idioma, t);
  if (otras.length || windy.length) html += `<p class="nota-ficha">${esc(t("mapa.cam.terceros"))}</p>`;
  if (!html) return;
  $("fichaCamaraCuerpo").innerHTML = html;
  $("fichaCamara").hidden = false;
  const quitarPropia = () => {
    $("fichaCamaraCuerpo").querySelector(".cam-propia")?.remove();
    if (camTimer) { clearInterval(camTimer); camTimer = null; }
    if (!$("fichaCamaraCuerpo").querySelector("img, video, iframe, a")) $("fichaCamara").hidden = true;
  };
  const img = $("fichaCamImg");
  if (img) {
    img.addEventListener("error", quitarPropia);
    camTimer = setInterval(() => {
      const el = $("fichaCamImg");
      if (!el || E.camaraDe !== l.id) { clearInterval(camTimer); camTimer = null; return; }
      el.src = FL.camaraPropia(l.slug).url;
    }, FL.REFRESCO_WEBCAM_MS);
  }
  const video = $("fichaCamVideo");
  if (video) arrancarHls(video, propia.url, quitarPropia);
}

// hls.js (la misma versión que el mapa, alojada aquí desde 2027-01-01), solo cuando hay un vídeo que ver.
const HLS_JS = "/assets/vendor/hls.js-1.6.15/hls.min.js";
const HLS_SRI = "sha384-iZBI1/lW9u8FcBjxuQ8nPTsU7TXhZNtzkV8H3gQHSTgz+VYQoKWqGlBHqhO84alJ";
async function arrancarHls(video, url, fallo) {
  try {
    if (!window.Hls) await cargarScript(HLS_JS, HLS_SRI);
  } catch { /* sin hls.js: el nativo de Safari, o nada */ }
  if (!video.isConnected) return;
  if (window.Hls && window.Hls.isSupported()) {
    camHls = new window.Hls();
    camHls.loadSource(url);
    camHls.attachMedia(video);
    camHls.on(window.Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
    camHls.on(window.Hls.Events.ERROR, (_e, data) => { if (data.fatal) { try { camHls.destroy(); } catch {} camHls = null; fallo(); } });
  } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
    video.src = url;
    video.addEventListener("error", fallo, { once: true });
  } else fallo();
}

// Ampliar la cámara (assets/js/zoom-foto.js, como el mapa): la imagen se
// clona; el vídeo se mueve al visor y vuelve a su sitio al cerrar.
let zoomCam = null, videoOrigen = null;
async function abrirZoomCam(media) {
  const caja = $("contenidoZoomCam");
  caja.innerHTML = "";
  let el;
  if (media.tagName === "VIDEO") {
    videoOrigen = media.parentElement;
    el = media;
  } else {
    el = document.createElement("img");
    el.src = media.src; el.alt = media.alt;
  }
  caja.appendChild(el);
  $("zoomCam").classList.add("visible");
  $("btnCerrarZoomCam").focus();
  try {
    const Z = await import("./zoom-foto.js");
    if ($("zoomCam").classList.contains("visible")) zoomCam = Z.montarZoom(caja, el, { alClicFuera: cerrarZoomCam });
  } catch { /* sin zoom: se ve grande igual */ }
}
function cerrarZoomCam() {
  const z = $("zoomCam");
  if (!z?.classList.contains("visible")) return false;
  z.classList.remove("visible");
  zoomCam?.desmontar?.();
  zoomCam = null;
  const v = $("contenidoZoomCam").querySelector("video");
  if (v && videoOrigen) { v.style.transform = ""; videoOrigen.prepend(v); }
  videoOrigen = null;
  $("contenidoZoomCam").innerHTML = "";
  return true;
}

// 🐟 Qué se pesca aquí ahora: especies del mes en la región del sitio con la
// modalidad elegida, con talla mínima y veda; tocar una la pone en la tabla.
function notasEspeciesAhora(l, d, especies) {
  const out = {};
  if (!E.datos || !d?.horas?.length) return out;
  let i = d.horas.findIndex((h) => h.hora === d.ahora);
  if (i < 0) i = d.horas.findIndex((h) => h.hora > d.ahora);
  if (i < 0) return out;
  const ctx = contextoIndice(l, d);
  if (E.modalidad !== "costa" && d.diarios?.contextoFrentes) ctx.frentes = d.diarios.contextoFrentes;
  for (const e of especies) {
    try {
      const r = VA.calcularVentana(e, E.datos.reglas_por_defecto, d.horas, { ...ctx, soloIndices: new Set([i]) })[i];
      if (r && !r.prohibida && Number.isFinite(r.puntuacion)) out[e.id] = r.puntuacion;
    } catch { /* sin nota: detrás de las que la tienen */ }
  }
  return out;
}

function textoTalla(x) {
  if (!x) return "";
  if (Number.isFinite(Number(x.cm)) && x.cm !== null) return I18n.centimetros(x.cm, Number.isInteger(Number(x.cm)) ? undefined : 1);
  if (Number.isFinite(x.g)) return I18n.preferencias().unidades === "imperial" ? I18n.kilos(x.g / 1000) : `${x.g} g`;
  return "";
}

function htmlEspecieFicha(x) {
  const e = x.especie;
  const nota = x.nota !== null ? `<span class="nota" data-nivel="${nivelDe(x.nota)}">${x.nota}</span>` : "";
  const veda = x.veda ? `<span class="sello veda">${esc(t(`tabla.ficha.${x.veda.tipo}`))}</span>` : "";
  const talla = textoTalla(x.talla);
  const htmlTalla = talla ? `<span class="talla" title="${esc(t("tabla.ficha.talla", { talla }))}"><span aria-hidden="true">📏 ${esc(talla)}</span><span class="solo-lector">${esc(t("tabla.ficha.talla", { talla }))}</span></span>` : "";
  return `<li><button type="button" class="esp" data-especie="${esc(e.id)}" aria-pressed="${E.especie === e.id}">${nota}<span class="n">${esc(`${e.emoji || "🐟"} ${I18n.nombre(e)}`)}</span>${veda}${htmlTalla}</button></li>`;
}

const MAX_ESPECIES_FICHA = 6;
function pintarEspeciesFicha(l, d) {
  const caja = $("fichaEspecies");
  if (!E.datos) { caja.hidden = true; return; }
  const zona = d?.zona || l.zona || zonaPorCoordenadas(l.lat, l.lon);
  const ahora = d?.ahora || `${horaLocalISO(zona)}:00`;
  const opc = { region: VA.regionPorCoordenadas(l.lat, l.lon), mes: Number(ahora.slice(5, 7)), modalidad: E.modalidad, euskadi: VA.enEuskadi(l.lat, l.lon) };
  let lista = FL.especiesAqui(E.datos, opc);
  if (d) lista = FL.especiesAqui(E.datos, { ...opc, notas: notasEspeciesAhora(l, d, lista.filter((x) => !x.veda).map((x) => x.especie)) });
  $("fichaEspeciesResumen").textContent = `· ${t(`tabla.mod.${E.modalidad}`)} · ${t("tabla.ficha.especies_n", { n: lista.length })}`;
  // Compacta: las MAX_ESPECIES_FICHA mejores y todas las vedadas (lo que no
  // se puede coger siempre a la vista); el resto, con «Ver N más». La
  // elegida en la tabla también se ve siempre.
  const ver = E.especiesTodas || lista.length <= MAX_ESPECIES_FICHA + 2
    ? lista : lista.filter((x, i) => i < MAX_ESPECIES_FICHA || x.veda || x.id === E.especie);
  const ocultas = lista.length - ver.length;
  $("fichaEspeciesLista").innerHTML = lista.length
    ? ver.map(htmlEspecieFicha).join("") + (ocultas ? `<li><button type="button" class="boton ver-mas" id="fichaVerMas">${esc(t("tabla.ficha.ver_mas", { n: ocultas }))}</button></li>` : "")
    : `<li class="nota-ficha">${esc(t("tabla.ficha.especies_nada"))}</li>`;
  // NZ: el enlace de MPI del área UNA vez (antes, debajo de cada especie).
  // La ayuda («toca una especie…») y «Tallas y vedas oficiales…», en la ⓘ.
  const nz = lista.find((x) => x.talla?.nz)?.talla;
  window.InfoPop.poner("tabla.ficha.ayuda", `${t("tabla.ficha.especies_ayuda")} ${t("tabla.ficha.nota_norma")}`);
  $("fichaEspeciesNota").innerHTML = lista.length
    ? `${nz ? `<a class="talla-nz" href="${esc(nz.url)}" target="_blank" rel="noopener">${esc(t("mapa.va.normas_nz", { area: nz.area }))}</a> ` : ""}${window.InfoPop.boton("tabla.ficha.ayuda", { etiqueta: t("tabla.ficha.ayuda_etq") })}`
    : "";
  caja.hidden = false;
}

// Tocar una especie de la ficha = elegirla en el selector (otra vez: todas).
function elegirEspecieFicha(id) {
  const nuevo = E.especie === id ? "" : id;
  const sel = $("selEspecie");
  const e = nuevo ? E.datos?.especies.find((x) => x.id === nuevo) : null;
  if (nuevo && !e) return;
  if (e && ![...sel.options].some((o) => o.value === nuevo)) {
    sel.insertAdjacentHTML("beforeend", `<option value="${esc(nuevo)}">${esc(`${e.emoji || ""} ${I18n.nombre(e)}`.trim())}</option>`);
  }
  sel.value = nuevo;
  E.especie = nuevo;
  document.querySelectorAll("#fichaEspeciesLista [data-especie]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.especie === nuevo)));
  if (E.abierto && E.dAbierto) pintarTablaDetalle(E.abierto, E.dAbierto);
  recalcularLista();
}

// ⚠️ Avisos y normas: agua frente a lo normal y río crecido (del sitio que da
// los datos), zonas sin pesca dentro o a ≤ 3 km (del punto mismo) y la
// licencia de la zona.
function cargarZonas(region) {
  if (!region || !REGIONES_ZONAS[region]) return Promise.resolve(null);
  E.zonas[region] ||= json(REGIONES_ZONAS[region].url);
  return E.zonas[region];
}

async function pintarAvisosFicha(l, d) {
  const fuente = l.datosDe?.lugar || l;
  const zona = d?.zona || fuente.zona || zonaPorCoordenadas(fuente.lat, fuente.lon);
  const hoy = (d?.ahora || horaLocalISO(zona)).slice(0, 10);
  const region = VA.regionPorCoordenadas(l.lat, l.lon);
  const idioma = I18n.idioma();
  const enlace = (url, texto) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(texto)}</a>`;
  const [agua, geo] = await Promise.all([
    d?.diarios?.aguaNormal ? null : avisoAguaDe(fuente, hoy).catch(() => null),
    cargarZonas(regionZonasDe(l.lat, l.lon)).catch(() => null),
  ]);
  if (E.abierto !== l) return;
  const items = [];
  const a = d?.diarios?.aguaNormal || (agua && { anomalia: agua.anomalia_c, estado: agua.estado, dias: agua.dias_seguidos, tope: agua.racha_tope });
  if (a && (a.estado === "calor" || a.estado === "frio")) {
    items.push({ texto: esc(t(a.estado === "calor" ? "mapa.avisos_agua.calor" : "mapa.avisos_agua.frio", { anomalia: I18n.difTemp(Math.abs(a.anomalia)), dias: a.tope ? `${a.dias}+` : String(a.dias) })) });
  }
  const rio = d?.diarios?.rio || T.rioDeLugar(E.rios, E.caudales, fuente);
  // Río crecido (assets/js/caudal-nivel.js): frente a lo normal del río o,
  // sin esa base, frente al nivel oficial alcanzado.
  if (rio?.nivel === "alto") {
    const caudal = `${I18n.num(rio.caudal)} m³/s`;
    if (rio.veces_base != null) items.push({ texto: esc(t("mapa.avisos_agua.rio_base", { rio: rio.rio, caudal, veces: I18n.num(rio.veces_base, 0) })) });
    else if (Number.isFinite(rio.umbralOficial ?? rio.umbralAlto)) items.push({ texto: esc(t("mapa.avisos_agua.rio", { rio: rio.rio, caudal, umbral: `${I18n.num(rio.umbralOficial ?? rio.umbralAlto)} m³/s` })) });
  }
  for (const z of zonasCercaDe(geo, l.lat, l.lon, { idioma }).slice(0, 3)) {
    const clave = `tabla.ficha.${z.sinPesca ? "zona" : "fondo"}_${z.dentro ? "dentro" : "cerca"}`;
    items.push({
      grave: z.sinPesca,
      texto: `${esc(t(clave, { nombre: z.nombre, distancia: I18n.distancia(z.km, z.km < 10 ? 1 : 0) }))}<span class="detalle">${z.regla ? esc(z.regla) : ""}${z.url ? ` ${enlace(z.url, z.norma || "↗")}` : ""} ${esc(t("mapa.zonas.aproximado"))}</span>`,
    });
  }
  const lic = FL.licenciaDe(region, idioma);
  if (lic) {
    const pie = [lic.oficial ? enlace(lic.oficial, t("tabla.ficha.licencia_dgrm")) : "", `<a href="${esc(lic.pagina)}">${esc(t("tabla.ficha.licencia_donde"))}</a>`].filter(Boolean).join(" · ");
    // «🪪 Licencia obligatoria ⓘ» a la vista; el texto y los enlaces, dentro.
    infoHtml("tabla.ficha.licencia_info", `${esc(t(`tabla.ficha.licencia_${lic.pais}`))} ${pie}`);
    items.push({ licencia: true, texto: `<span class="sello licencia">${esc(t("tabla.ficha.licencia_chip"))}</span> ${window.InfoPop.boton("tabla.ficha.licencia_info", { etiqueta: t("tabla.ficha.licencia_etq") })}` });
  }
  const caja = $("fichaAvisos");
  if (!items.length) { caja.hidden = true; return; }
  const avisos = items.filter((x) => !x.licencia).length;
  // La licencia, también en el resumen: se ve aunque el bloque esté plegado.
  $("fichaAvisosResumen").textContent = `${avisos ? `· ${avisos}` : ""}${lic ? " · 🪪" : ""}`;
  $("fichaAvisosLista").innerHTML = items.map((x) => `<li${x.grave ? ' class="grave"' : ""}>${x.texto}</li>`).join("");
  caja.hidden = false;
}

function textoInfo(l, d) {
  if (l.datosDe) return `${t("tabla.info_datos_de", { lugar: l.datosDe.nombre })} ${textoInfo(l.datosDe.lugar, d)}`;
  const partes = [];
  if (d.clase.tipo === "medido") {
    if (d.camara) partes.push(t("tabla.fuente_camara", { camara: d.camara.nombre || d.camara.camara }));
    if (d.boya) partes.push(t("tabla.fuente_boya", { boya: d.boya.nombre, distancia: I18n.distancia(d.boya.km, 0) }));
    if (d.radar) partes.push(t("tabla.fuente_radar", { distancia: I18n.distancia(d.radar.km, 1) }));
    return `${t("tabla.info_medido")} ${partes.join(" · ")}`;
  }
  // Spot sin medida cerca: nada (2026-12-17; «Hoy no hay boya, cámara ni
  // radar…» chocaba con el sello «📷 cámara en vivo»). El hueco se esconde (CSS :empty).
  return l.tipo === "spot" ? "" : t("tabla.info_estimado");
}

function cerrarDetalle() {
  cerrarInfo();
  pararCamara();
  E.abierto = null;
  E.dAbierto = null;
  E.fichaDe = null;
  $("hojaDetalle").classList.remove("visible");
}

function actualizarBotonFavorito() {
  const l = E.abierto;
  const b = $("btnFavorito");
  if (!l || l.tipo === "pueblo") { b.hidden = true; return; }
  b.hidden = false;
  const es = E.favoritos.has(l.id);
  b.textContent = es ? t("tabla.favorito_si") : t("tabla.favorito");
  b.setAttribute("aria-pressed", es ? "true" : "false");
}

async function alternarFavorito() {
  const l = E.abierto;
  if (!l || !supabase || l.tipo === "pueblo") return;
  try {
    if (E.favoritos.has(l.id)) {
      const fila = E.favFilas.find((f) => (f.spot_slug || f.spot_usuario_id) === l.id);
      if (fila) await supabase.from("spots_favoritos").delete().eq("id", fila.id);
      E.favoritos.delete(l.id);
      E.favFilas = E.favFilas.filter((f) => f !== fila);
    } else {
      const campo = l.tipo === "spot" ? { spot_slug: l.id } : { spot_usuario_id: l.id };
      const { data, error } = await supabase.from("spots_favoritos").insert({ user_id: usuario.id, ...campo }).select().single();
      if (error) throw error;
      E.favoritos.add(l.id);
      if (data) E.favFilas.push(data);
    }
  } catch (e) {
    alert(t("tabla.error_guardar"));
  }
  actualizarBotonFavorito();
}

async function borrarPunto() {
  const l = E.abierto;
  if (!l || l.tipo !== "propio" || !supabase) return;
  if (!confirm(t("tabla.confirmar_borrar", { nombre: l.nombre }))) return;
  const { error } = await supabase.from("spots_usuario").delete().eq("id", l.id);
  if (error) { alert(t("tabla.error_guardar")); return; }
  cerrarDetalle();
  await cargarPropios();
  recalcularLista();
}

// ---------------------------------------------------------------------------
// Variables
// ---------------------------------------------------------------------------
function pintarVariables() {
  const caja = (tipo, id, si, texto) => `<label><input type="checkbox" data-${tipo}="${id}"${si ? " checked" : ""}> ${esc(texto)}</label>`;
  $("listaVariables").innerHTML =
    `<h3 class="sub-variables">${esc(t("tabla.en_la_tabla"))}</h3>` +
    T.VARIABLES.map((v) => `<div class="var-fila">${caja("var", v.id, E.vars[v.id], `${t(`tabla.var.${v.id}`)}${v.diaria ? ` (${t("tabla.del_dia")})` : ""}`)}${botonInfo(v.id)}</div>`).join("") +
    `<h3 class="sub-variables">${esc(t("tabla.en_la_lista"))}</h3>` +
    T.CAMPOS_LISTA.map((v) => caja("campo", v.id, E.lista[v.id], t(`tabla.campo.${v.id}`))).join("");
}
let listaCambiada = false;
function guardarVariables() {
  guardarLS(CLAVE_VARS, JSON.stringify(E.vars));
  guardarLS(CLAVE_LISTA, JSON.stringify(E.lista));
  if (listaCambiada) { listaCambiada = false; recalcularLista(); }
  else if (E.abierto) abrirDetalle(E.abierto.id);
}

// ---------------------------------------------------------------------------
// Añadir punto: con el GPS o tocando el mapa (obligatorio uno de los dos).
// ---------------------------------------------------------------------------
function cargarScript(src, integrity) {
  return new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = src;
    if (integrity) { s.integrity = integrity; s.crossOrigin = "anonymous"; s.referrerPolicy = "no-referrer"; }
    s.addEventListener("load", ok); s.addEventListener("error", () => mal(new Error(src)));
    document.head.appendChild(s);
  });
}
function cargarCss(href, integrity) {
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = href;
  if (integrity) { l.integrity = integrity; l.crossOrigin = "anonymous"; l.referrerPolicy = "no-referrer"; }
  document.head.appendChild(l);
}
let leafletListo = null;
function cargarLeaflet() {
  leafletListo ||= (async () => {
    cargarCss("/assets/vendor/leaflet-1.9.4/leaflet.min.css", "sha384-c6Rcwz4e4CITMbu/NBmnNS8yN2sC3cUElMEMfP3vqqKFp7GOYaaBBCqmaWBjmkjb");
    cargarCss("/assets/vendor/maplibre-gl-5.24.0/maplibre-gl.min.css", "sha512-KIMsMWIdnoG9OwZa+oaIafmbDonqck1UCmq+/zcUi2aaZ97N9QE6TqpTM+n36EO40HGh64hU/375zxtjx7WTyQ==");
    await cargarScript("/assets/vendor/leaflet-1.9.4/leaflet.min.js", "sha384-NElt3Op+9NBMCYaef5HxeJmU4Xeard/Lku8ek6hoPTvYkQPh3zLIrJP7KiRocsxO");
    try {
      await cargarScript("/assets/vendor/maplibre-gl-5.24.0/maplibre-gl.min.js", "sha512-hoXlvOdSmh58mppUyZHZsscHkR/yXl6zLpTMTNwA6IZ61DpeaCNjosRu1WJ2DeIpkfW5MsJJ9H89zjV4IBGqRw==");
      await cargarScript("/assets/vendor/maplibre-gl-leaflet-0.1.4/leaflet-maplibre-gl.js", "sha384-tXYNKOHx4T02jMP7YYCtBxPIv1B5gaA5mcVPBzqMp6d7VzWzxJgI2aWF/nJLrQdS");
    } catch { /* sin vectorial: el relieve de EMODnet hace de mapa base */ }
    await cargarScript("/assets/js/mapa-base.js");
  })();
  leafletListo.catch(() => { leafletListo = null; });
  return leafletListo;
}

function ponerPunto(lat, lon, origen) {
  E.puntoNuevo = { lat: +lat.toFixed(5), lon: +lon.toFixed(5), origen };
  $("puntoElegido").textContent = t(origen === "gps" ? "tabla.punto_gps" : "tabla.punto_mapa", { lat: I18n.num(E.puntoNuevo.lat, 4), lon: I18n.num(E.puntoNuevo.lon, 4) });
  $("btnGuardarPunto").disabled = false;
  if (E.mapa && window.L) {
    if (E.marcador) E.marcador.setLatLng([lat, lon]);
    else E.marcador = window.L.circleMarker([lat, lon], { radius: 8, color: "#BE185D", weight: 3, fillOpacity: 0.4 }).addTo(E.mapa);
  }
}

function abrirAnadir() {
  E.puntoNuevo = null;
  $("btnGuardarPunto").disabled = true;
  $("puntoElegido").textContent = t("tabla.sin_punto");
  $("errorPunto").hidden = true;
  $("nombrePunto").value = "";
  $("nombrePunto").placeholder = t("tabla.punto_defecto", { n: E.propios.length + 1 });
  $("modalAnadir").classList.add("visible");
}

function errorPunto(texto) {
  const e = $("errorPunto");
  e.textContent = texto;
  e.hidden = false;
}

async function guardarPunto() {
  if (!E.puntoNuevo || !supabase) return;
  const nombre = ($("nombrePunto").value || "").trim().slice(0, 60) || t("tabla.punto_defecto", { n: E.propios.length + 1 });
  $("btnGuardarPunto").disabled = true;
  let pais = null, ccaa = null;
  try {
    const g = await json(`/geocodificar?lat=${E.puntoNuevo.lat}&lon=${E.puntoNuevo.lon}`);
    pais = g?.pais || null; ccaa = g?.ccaa || null;
  } catch { /* sin país: no pasa nada */ }
  const { error } = await supabase.from("spots_usuario").insert({
    user_id: usuario.id, nombre, tipo: MODALIDAD_A_TIPO[E.modalidad] || "costa",
    pais, ccaa, lat: E.puntoNuevo.lat, lon: E.puntoNuevo.lon, publica: false,
  });
  if (error) { errorPunto(t("tabla.error_guardar")); $("btnGuardarPunto").disabled = false; return; }
  try { await supabase.from("eventos_uso").insert({ user_id: usuario.id, tipo: "crear_ubicacion_personalizada", detalle: { tipo: MODALIDAD_A_TIPO[E.modalidad], publica: false, origen: `tabla_${E.puntoNuevo.origen}` } }); } catch {}
  $("modalAnadir").classList.remove("visible");
  await cargarPropios();
  recalcularLista();
}

async function abrirMapaPunto() {
  const div = $("mapaPunto");
  div.hidden = false;
  try {
    await cargarLeaflet();
    if (!E.mapa) {
      const c = E.puntoNuevo || E.centro || { lat: 43.4, lon: -3 };
      E.mapa = window.L.map(div, { zoomControl: true }).setView([c.lat, c.lon], E.centro ? 11 : 6);
      if (window.MapaBase) window.MapaBase.montar(E.mapa, window.L);
      E.mapa.on("click", (ev) => ponerPunto(ev.latlng.lat, ((ev.latlng.lng + 540) % 360) - 180, "mapa"));
    }
    setTimeout(() => E.mapa.invalidateSize(), 50);
  } catch (e) {
    errorPunto(t("tabla.sin_mapa"));
  }
}

// ---------------------------------------------------------------------------
// Ubicación: GPS, la guardada, la base del perfil o una zona elegida.
// ---------------------------------------------------------------------------
function ponerCentro(c, origen) {
  E.centro = c ? { lat: c.lat, lon: c.lon } : null;
  if (c) guardarLS(CLAVE_CENTRO, JSON.stringify({ lat: c.lat, lon: c.lon, origen }));
  $("avisoZona").hidden = !!c;
}

function pedirGps() {
  return new Promise((ok) => {
    if (!navigator.geolocation) { ok(null); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => ok(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60e3 }
    );
  });
}

async function centroInicial() {
  try {
    const p = await navigator.permissions?.query({ name: "geolocation" });
    if (p?.state === "granted") { const g = await pedirGps(); if (g) return { ...g, origen: "gps" }; }
  } catch { /* sin Permissions API */ }
  try { const g = JSON.parse(leerLS(CLAVE_CENTRO) || "null"); if (Number.isFinite(g?.lat) && Number.isFinite(g?.lon)) return g; } catch {}
  try {
    const { data } = await supabase.from("perfiles").select("base_lat, base_lon").eq("id", usuario.id).single();
    if (Number.isFinite(data?.base_lat) && Number.isFinite(data?.base_lon)) return { lat: data.base_lat, lon: data.base_lon, origen: "perfil" };
  } catch {}
  return null;
}

async function asegurarNZ() {
  if (!E.centro || E.centro.lat >= 0 || E.spots.some((s) => s.lat < 0)) return;
  E.spots.push(...await cargarPrevision("nz"));
}

// ---------------------------------------------------------------------------
// Especies
// ---------------------------------------------------------------------------
function pintarEspecies() {
  const sel = $("selEspecie");
  const actual = E.especie;
  const region = E.centro ? VA.regionPorCoordenadas(E.centro.lat, E.centro.lon) : "cantabrico";
  const lista = E.datos ? VA.especiesParaModalidad(E.datos, region, E.modalidad) : [];
  sel.innerHTML = `<option value="">${esc(t("tabla.especie_todas"))}</option>` +
    lista.map((e) => `<option value="${esc(e.id)}">${esc(`${e.emoji || ""} ${I18n.nombre(e)}`.trim())}</option>`).join("");
  sel.value = lista.some((e) => e.id === actual) ? actual : "";
  E.especie = sel.value;
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------
export async function iniciarTabla(opc = {}) {
  supabase = opc.supabase || null;
  usuario = opc.usuario || null;
  E.estadoPlan = opc.estadoPlan || null;
  E.vars = T.variablesActivas(leerLS(CLAVE_VARS));
  E.lista = T.camposLista(leerLS(CLAVE_LISTA));
  E.ficha = FL.bloquesAbiertos(leerLS(FL.CLAVE_BLOQUES));
  const mod = leerLS(CLAVE_MOD);
  if (VA.MODALIDADES.includes(mod)) E.modalidad = mod;
  document.querySelectorAll("#modalidades [data-modalidad]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.modalidad === E.modalidad)));
  const selZona = $("selZona");
  selZona.insertAdjacentHTML("beforeend", ZONAS.map(([n], i) => `<option value="${i}">${esc(n)}</option>`).join(""));

  enganchar();

  // Florida (EE. UU., fase 1, 2026-12-24; OCULTA): /tabla?region=us pide
  // solo los spots de Florida (admin y USA_ACTIVO; si no, a la portada),
  // sin pueblos de España, y suma sus especies (normas de la FWC).
  const enUS = Boolean(I18n.pais && I18n.pais() === "us");
  const [spots, pueblos, datos, boyas, rios] = await Promise.all([
    enUS ? cargarPrevision("us") : cargarPrevision(),
    enUS ? Promise.resolve([]) : json("/assets/datos/pueblos-costa.json").then(T.lugaresDePueblos),
    json("/assets/datos/especies.json"),
    json(`${BUCKET}/boyas/copernicus.json`),
    json("/assets/datos/rios.json"),
    cargarPropios(),
  ]);
  E.rios = Array.isArray(rios?.rios) ? rios.rios : [];
  E.spots = spots; E.pueblos = pueblos; E.datos = datos?.especies ? datos : null; E.boyas = boyas || {};
  if (enUS) { $("buscar").setAttribute("data-i18n-placeholder", "tabla.buscar_ph_us"); $("buscar").placeholder = t("tabla.buscar_ph_us"); }
  if (enUS && E.datos && E.especiesUS) E.datos = { ...E.datos, especies: [...E.datos.especies, ...E.especiesUS] };
  if (!spots.length) mostrarAvisoDatos(t("tabla.sin_prevision"));
  // En EE. UU. se centra en Tampa Bay (el GPS o el centro guardado son de España).
  // Sin guardarlo: el centro guardado es el de la vista de España.
  if (enUS) { E.centro = { lat: 27.77, lon: -82.64 }; $("avisoZona").hidden = true; } else {
    const c = await centroInicial();
    ponerCentro(c, c?.origen);
  }
  await asegurarNZ();
  pintarEspecies();
  E.radar = await cargarRadar(T.lugaresLista({ centro: E.centro, spots: E.spots, pueblos: [], propios: [], favoritos: E.favoritos })).catch(() => []);
  recalcularLista();
}

// ---------------------------------------------------------------------------
// Buscador: sobre las listas ya cargadas, sin pedir nada hasta abrir un sitio.
// ---------------------------------------------------------------------------
// En el buscador el tipo sí ayuda (un spot y un pueblo pueden llamarse igual).
function etiquetaTipo(l) {
  if (l.tipo === "pueblo") return `<span class="sello tipo">${esc(t("tabla.pueblo"))}</span>`;
  if (l.tipo === "propio") return `<span class="sello tipo">${esc(t("tabla.mi_punto"))}</span>${sellos(l)}`;
  return sellos(l);
}
function pintarBusqueda() {
  const q = $("buscar").value;
  const res = T.buscarLugares(q, todosLosLugares(), { centro: E.centro });
  E.encontrados = res;
  const caja = $("resultadosBusqueda");
  if (T.normalizar(q).length < 2) { caja.innerHTML = ""; caja.hidden = true; return; }
  caja.hidden = false;
  caja.innerHTML = res.length
    ? res.map((l) => `<li><button type="button" class="resultado" data-id="${esc(l.id)}"><span class="nombre">${E.favoritos.has(l.id) ? "★ " : ""}${esc(l.nombre)}</span>${etiquetaTipo(l)}<span class="km">${Number.isFinite(l.km) ? esc(I18n.distancia(l.km, l.km < 10 ? 1 : 0)) : ""}</span></button></li>`).join("")
    : `<li class="sin-resultados">${esc(t("tabla.buscar_nada"))}</li>`;
}

// «ℹ️ Qué significan los colores»: una línea por fila de la tabla.
const GRUPO_COLOR = { dirOla: "dir", dirViento: "dir", fondoDir: "dir", fondoPeriodo: "periodo", solunar: "luna" };
function pintarColores() {
  const vistos = new Set();
  $("listaColores").innerHTML = T.VARIABLES.map((v) => {
    const k = GRUPO_COLOR[v.id] || v.id;
    const nombres = T.VARIABLES.filter((x) => (GRUPO_COLOR[x.id] || x.id) === k).map((x) => t(`tabla.var.${x.id}`)).join(" · ");
    if (vistos.has(k)) return "";
    vistos.add(k);
    return `<dt>${esc(nombres)}</dt><dd>${esc(t(`tabla.esc.${k}`))}</dd>`;
  }).join("");
}

function enganchar() {
  $("buscar").addEventListener("input", pintarBusqueda);
  $("btnColores").addEventListener("click", () => { pintarColores(); $("modalColores").classList.add("visible"); });
  $("btnColoresListo").addEventListener("click", () => $("modalColores").classList.remove("visible"));
  $("buscar").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); const p = E.encontrados?.[0]; if (p) abrirDetalle(p.id); }
    if (e.key === "ArrowDown") { e.preventDefault(); $("resultadosBusqueda").querySelector("button")?.focus(); }
    if (e.key === "Escape") { $("buscar").value = ""; pintarBusqueda(); }
  });
  $("resultadosBusqueda").addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]");
    if (b) abrirDetalle(b.dataset.id);
  });
  $("resultadosBusqueda").addEventListener("keydown", (e) => {
    const bs = [...$("resultadosBusqueda").querySelectorAll("button")];
    const i = bs.indexOf(document.activeElement);
    if (e.key === "ArrowDown" && i >= 0) { e.preventDefault(); bs[Math.min(bs.length - 1, i + 1)].focus(); }
    if (e.key === "ArrowUp" && i >= 0) { e.preventDefault(); (i === 0 ? $("buscar") : bs[i - 1]).focus(); }
  });
  $("lista").addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]");
    if (b) abrirDetalle(b.dataset.id);
  });
  $("btnCerrarDetalle").addEventListener("click", cerrarDetalle);
  actualizarDesplazamiento = montarDesplazamientoHorizontal({ caja: $("detalleTabla"), vista: $("hojaScroll"), fila: $("desplazaTabla") });
  // Ficha del sitio: bloques plegables recordados, especies y cámara.
  document.querySelectorAll("#detalleFicha details[data-bloque]").forEach((el) => el.addEventListener("toggle", () => {
    if (E.ficha[el.dataset.bloque] === el.open) return;
    E.ficha[el.dataset.bloque] = el.open;
    guardarLS(FL.CLAVE_BLOQUES, JSON.stringify(E.ficha));
  }));
  $("fichaEspeciesLista").addEventListener("click", (e) => {
    const b = e.target.closest("[data-especie]");
    if (b) elegirEspecieFicha(b.dataset.especie);
    if (e.target.closest("#fichaVerMas") && E.abierto) { E.especiesTodas = true; pintarEspeciesFicha(E.abierto, E.dAbierto); }
  });
  $("fichaCamaraCuerpo").addEventListener("click", (e) => {
    const b = e.target.closest(".cam-ampliar");
    if (b?.querySelector("img")) abrirZoomCam(b.querySelector("img"));
    else if (e.target.id === "fichaCamVideo") abrirZoomCam(e.target);
  });
  $("btnCerrarZoomCam").addEventListener("click", cerrarZoomCam);
  $("fichaIrTabla").addEventListener("click", (e) => { e.preventDefault(); $("detalleTabla").scrollIntoView({ block: "start", behavior: "smooth" }); });
  $("contenidoZoomCam").addEventListener("click", (e) => { if (!zoomCam && e.target.id === "contenidoZoomCam") cerrarZoomCam(); });
  $("btnFavorito").addEventListener("click", alternarFavorito);
  $("btnBorrarPunto").addEventListener("click", borrarPunto);
  $("modalidades").addEventListener("click", (e) => {
    const b = e.target.closest("[data-modalidad]");
    if (!b) return;
    E.modalidad = b.dataset.modalidad;
    guardarLS(CLAVE_MOD, E.modalidad);
    document.querySelectorAll("#modalidades [data-modalidad]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    pintarEspecies();
    recalcularLista();
  });
  $("selEspecie").addEventListener("change", (e) => { E.especie = e.target.value; recalcularLista(); });
  $("btnCerca").addEventListener("click", async () => {
    const b = $("btnCerca");
    b.disabled = true;
    const g = await pedirGps();
    b.disabled = false;
    if (!g) { $("avisoZona").hidden = false; return; }
    ponerCentro(g, "gps");
    await asegurarNZ();
    pintarEspecies();
    recalcularLista();
  });
  $("selZona").addEventListener("change", async (e) => {
    const z = ZONAS[Number(e.target.value)];
    if (!z) return;
    ponerCentro({ lat: z[1], lon: z[2] }, "zona");
    await asegurarNZ();
    pintarEspecies();
    recalcularLista();
  });
  $("btnVariables").addEventListener("click", () => { pintarVariables(); $("modalVariables").classList.add("visible"); });
  $("listaVariables").addEventListener("change", (e) => {
    const id = e.target?.dataset?.var, campo = e.target?.dataset?.campo;
    if (id) { E.vars[id] = e.target.checked; guardarLS(CLAVE_VARS, JSON.stringify(E.vars)); }
    if (campo) { E.lista[campo] = e.target.checked; guardarLS(CLAVE_LISTA, JSON.stringify(E.lista)); listaCambiada = true; }
  });
  $("btnVariablesListo").addEventListener("click", () => { cerrarInfo(); $("modalVariables").classList.remove("visible"); guardarVariables(); });
  $("btnVariablesDefecto").addEventListener("click", () => { E.vars = T.variablesActivas(null); E.lista = T.camposLista(null); listaCambiada = true; pintarVariables(); guardarVariables(); });
  $("btnAnadir").addEventListener("click", abrirAnadir);
  $("btnCancelarPunto").addEventListener("click", () => $("modalAnadir").classList.remove("visible"));
  $("btnAquiGps").addEventListener("click", async () => {
    $("btnAquiGps").disabled = true;
    const g = await pedirGps();
    $("btnAquiGps").disabled = false;
    if (g) ponerPunto(g.lat, g.lon, "gps"); else errorPunto(t("tabla.sin_gps"));
  });
  $("btnEnMapa").addEventListener("click", abrirMapaPunto);
  $("btnGuardarPunto").addEventListener("click", guardarPunto);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (cerrarZoomCam()) return;
    document.querySelectorAll(".modal.visible").forEach((m) => m.classList.remove("visible"));
    if (E.abierto) cerrarDetalle();
  });
}

// Para scripts/tabla/rellenos.mjs (recuento de casillas con datos reales,
// sin DOM): el estado y las piezas que montan la tabla de un sitio.
// Para la bienvenida de las cuentas nuevas (assets/js/bienvenida.js): los
// spots ya cargados, el centro, abrir un sitio y pintar la ★ del favorito
// que acaba de guardar sin volver a pedir nada.
export const spotsCargados = () => E.spots;
export const centroActual = () => E.centro;
export function abrirSitio(id) {
  if (!todosLosLugares().some((x) => x.id === id) && !E.lugares.some((x) => x.id === id)) return false;
  abrirDetalle(id);
  return true;
}
export function anotarFavorito(fila) {
  const id = fila?.spot_slug || fila?.spot_usuario_id;
  if (!id || E.favoritos.has(id)) return;
  E.favoritos.add(id);
  E.favFilas.push(fila);
  recalcularLista();
}

export const _paraScripts = { E, cargarPrevision, datosLugar, notasIndice, htmlTabla, cargarRadar };
