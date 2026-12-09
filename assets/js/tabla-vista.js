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
//   - assets/datos/pueblos-costa.json y especies.json.
//   - Supabase: spots_usuario y spots_favoritos (tablas de siempre, RLS).
// Sin IA, sin API de pago. Sin on*= (CSP): addEventListener.

import * as T from "./tabla.js";
import * as VA from "./ventana-actividad.js";
import * as R from "./corrientes-radar.js";
import { zonaPorCoordenadas, horaLocalISO, isoLocal, paramZona, msAproxDeEtiqueta } from "./regiones.js";

const I18n = globalThis.I18n;
const t = (k, v) => I18n.t(k, v);
const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const BUCKET = `${SUPABASE_URL}/storage/v1/object/public/fuentes-gratuitas`;
const CLAVE_VARS = "cv-tabla-variables";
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
  boyas: null, radar: [], datos: null, lugares: [], vars: T.variablesActivas(null),
  abierto: null, puntoNuevo: null, mapa: null, marcador: null,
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
  if (!d?.spots) return [];
  if (window.registrarFuentesMeteo) window.registrarFuentesMeteo(d.fuentesDatos);
  return d.spots.filter((s) => !s.error && Number.isFinite(s.lat) && Number.isFinite(s.lon)).map((s) => ({
    id: s.slug, slug: s.slug, tipo: "spot", nombre: s.nombre, lat: s.lat, lon: s.lon,
    zona: s.zona || null, zonaOleaje: s.zonaOleaje || null, oleajeCamara: s.oleajeCamara || null,
    turbidez: d.turbidez?.[s.slug]?.etiqueta || null,
  }));
}

async function cargarPropios() {
  if (!supabase) return;
  try {
    const [{ data: filas, error }, { data: fav }] = await Promise.all([
      supabase.from("spots_usuario").select("id, user_id, nombre, tipo, lat, lon, publica"),
      supabase.from("spots_favoritos").select("*").eq("user_id", usuario.id),
    ]);
    if (error) throw error;
    const aLugar = (f) => ({ id: f.id, tipo: f.user_id === usuario.id ? "propio" : "publico_usuario", nombre: f.nombre, lat: f.lat, lon: f.lon, tipoUbicacion: f.tipo });
    E.propios = (filas || []).filter((f) => f.user_id === usuario.id).map(aLugar);
    E.otrosPublicos = (filas || []).filter((f) => f.user_id !== usuario.id).map(aLugar);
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
  return { zona, ahora, horas, medidas, ...med };
}

function notasIndice(lugar, d, horasPedidas) {
  if (!E.datos) return {};
  const idx = horasPedidas.map((h) => d.horas.findIndex((x) => x.hora === h)).filter((i) => i >= 0);
  if (!idx.length) return {};
  const region = VA.regionPorCoordenadas(lugar.lat, lugar.lon);
  const ctx = {
    lat: lugar.lat, lon: lugar.lon, modalidad: E.modalidad, zona: d.zona, region,
    reglasModalidad: E.datos.reglas_por_modalidad, reglasExpertas: E.datos.reglas_expertas,
    b0: E.datos.indice?.b0_logodds ?? 0,
    turbidez: E.modalidad === "embarcacion" ? null : lugar.turbidez || null,
    horaActual: d.ahora, datosMedidos: d.clase.tipo === "medido",
  };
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

function textoSello(tipo) {
  return `<span class="sello ${tipo}">${esc(t(`tabla.${tipo}`))}</span>`;
}

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------
function htmlFila(l) {
  const tipo = l.clase?.tipo || "estimado";
  const marcas = `${l.motivos?.has("favorito") ? "★ " : ""}${l.motivos?.has("propio") ? "📌 " : ""}`;
  const km = Number.isFinite(l.km) ? I18n.distancia(l.km, l.km < 10 ? 1 : 0) : "";
  const nombre = l.tipo === "pueblo" ? `${l.nombre}` : l.nombre;
  let l2 = `<span class="cargando">${esc(t("tabla.cargando_datos"))}</span>`, l3 = "";
  if (l.error) l2 = `<span class="cargando">${esc(t("tabla.sin_datos"))}</span>`;
  else if (l.resumen) {
    const r = l.resumen;
    const nota = Number.isFinite(r.notaAhora) ? r.notaAhora : null;
    l2 = `<span>${esc(t("tabla.ahora"))} <span class="nota" data-nivel="${nivelDe(nota)}">${nota ?? esc(t("comun.sd"))}</span></span>`;
    if (r.ventana) {
      l2 += `<span>${esc(t("tabla.mejor_hoy", { desde: r.ventana.desde, hasta: r.ventana.hasta }))} ${punto(r.ventana.nota)} <strong>${r.ventana.nota}</strong></span>`;
    }
    const ola = Number.isFinite(r.ola) ? `🌊 ${alt(r.ola)} ${I18n.unidadMetros()}${Number.isFinite(r.periodo) ? ` · ${Math.round(r.periodo)} s` : ""} ${T.rumbo16(r.dirOla)}` : "";
    const viento = Number.isFinite(r.viento) ? `💨 ${I18n.viento(r.viento, T.rumbo16(r.vientoDir))}${Number.isFinite(r.rachas) ? ` (${esc(t("tabla.rachas_corto"))} ${vel(r.rachas)})` : ""}` : "";
    l3 = `<span>${esc(ola)}</span><span>${esc(viento)}</span>`;
  }
  return `<button type="button" class="lugar ${tipo}" data-id="${esc(l.id)}">
    <span class="l1"><span class="nombre">${esc(marcas)}${esc(nombre)}</span>${textoSello(tipo)}${l.tipo === "pueblo" ? `<span class="sello estimado">${esc(t("tabla.pueblo"))}</span>` : ""}<span class="km">${esc(km)}</span></span>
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
    const h = d.horas.find((x) => x.hora === d.ahora);
    l.resumen = {
      notaAhora: notas[d.ahora]?.nota ?? null,
      ventana: T.mejorVentana(hoy.map((x) => ({ hora: x, nota: notas[x]?.nota ?? null }))),
      ola: h?.ola, periodo: h?.periodo, dirOla: h?.dirOla, viento: h?.viento, vientoDir: h?.vientoDir, rachas: h?.rachas,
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

async function recalcularLista() {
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
    periodo: "s", fondoPeriodo: "s", presion: "hPa", lluvia: "mm", nubes: "%", corriente: I18n.unidadVelocidad("nudos") }[id];
  return `${esc(t(`tabla.var.${id}`))}${u ? ` <small>(${esc(u)})</small>` : ""}`;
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
    case "lluvia": return Number.isFinite(c.lluvia) ? (c.lluvia > 0 ? I18n.num(c.lluvia, 1) : "·") : "";
    case "nubes": return Number.isFinite(c.nubes) ? String(Math.round(c.nubes)) : "";
    case "sol": {
      const sol = VA.solDelDia(col.dia, l.lat, l.lon);
      const luz = VA.estadoLuz(col.h * 60 + 30, sol, d.zona);
      return { dia: "☀️", alba: "🌅", ocaso: "🌇", noche: "🌙" }[luz] || "";
    }
    case "luna": return col.nuevoDia || col.ahora ? T.emojiLuna(VA.faseLunar(msAproxDeEtiqueta(col.hora, d.zona)).fraccion) : "";
    default: return "";
  }
}

function tituloDia(dia, diaN) {
  if (diaN === 0) return t("tabla.hoy");
  if (diaN === 1) return t("tabla.manana");
  const f = I18n.fecha(`${dia}T12:00:00Z`, { weekday: "short", day: "numeric", timeZone: "UTC" });
  return f;
}

function htmlTabla(l, d, notas) {
  const cols = T.columnasHoras(d.ahora);
  const celdas = T.celdas(cols, d.horas, { medidas: d.medidas, notas });
  const activas = T.VARIABLES.filter((v) => E.vars[v.id]);
  // Fila de días.
  const dias = [];
  for (const c of cols) {
    const u = dias[dias.length - 1];
    if (u && u.dia === c.dia) u.n++; else dias.push({ dia: c.dia, diaN: c.diaN, n: 1 });
  }
  const clasesCol = (c) => [c.pasada ? "pasada" : "", c.ahora ? "ahora" : "", c.nuevoDia ? "nuevo-dia" : "", c.menosFiable ? "menos-fiable" : ""].filter(Boolean).join(" ");
  let h = `<table class="horas"><thead><tr class="dias"><th scope="col"></th>`;
  h += dias.map((x) => `<th colspan="${x.n}" class="nuevo-dia"><span class="dia-txt">${esc(tituloDia(x.dia, x.diaN))}${x.diaN >= T.CONFIG_TABLA.dia_menos_fiable ? ` · ${esc(t("tabla.menos_fiable"))}` : ""}</span></th>`).join("");
  h += `</tr><tr class="hh"><th scope="col">${esc(t("tabla.hora"))}</th>`;
  h += cols.map((c) => `<th scope="col" class="${clasesCol(c)}">${c.ahora ? esc(t("tabla.ahora_corto")) : String(c.h).padStart(2, "0")}</th>`).join("");
  h += `</tr></thead><tbody>`;
  for (const v of activas) {
    h += `<tr><th scope="row">${cabeceraFila(v.id)}</th>`;
    cols.forEach((c, k) => {
      const cel = celdas[k];
      // Sol y luna son cuentas astronómicas: también en las horas pasadas.
      const astro = v.id === "sol" || v.id === "luna";
      const vacia = c.pasada && !astro && !(v.id in cel);
      const valor = vacia ? "" : valorCelda(v.id, cel, c, l, d);
      const nivel = vacia ? null : T.nivelCelda(v.id, cel[v.id], { modalidad: E.modalidad });
      const clases = [clasesCol(c), nivel || "", c.pasada && !astro && valor ? "medida" : "", v.id === "sol" && valor === "🌙" ? "noche" : ""].filter(Boolean).join(" ");
      let titulo = "";
      if (c.pasada && valor && !astro) {
        const f = cel.fuente || cel.fuenteOla || cel.fuenteCorriente;
        titulo = f?.boya ? t("tabla.medido_boya", { boya: f.boya, distancia: I18n.distancia(f.km, 0) }) : f?.camara ? t("tabla.medido_camara", { camara: f.camara }) : f?.radar ? t("tabla.medido_radar") : "";
      } else if (v.id === "indice" && cel.especie) titulo = cel.especie;
      h += `<td class="${clases}"${titulo ? ` title="${esc(titulo)}"` : ""}>${valor}</td>`;
    });
    h += `</tr>`;
  }
  return `${h}</tbody></table>`;
}

async function abrirDetalle(id) {
  const l = E.lugares.find((x) => x.id === id);
  if (!l) return;
  E.abierto = l;
  $("detalleNombre").textContent = l.nombre;
  $("detalleSello").innerHTML = textoSello(l.clase?.tipo || "estimado");
  $("detalleInfo").textContent = t("tabla.cargando_datos");
  $("detalleTabla").innerHTML = "";
  $("detallePie").innerHTML = "";
  actualizarBotonFavorito();
  $("btnBorrarPunto").hidden = l.tipo !== "propio";
  $("hojaDetalle").classList.add("visible");
  try {
    const d = await datosLugar(l);
    if (E.abierto !== l) return;
    const cols = T.columnasHoras(d.ahora);
    const notas = notasIndice(l, d, cols.filter((c) => !c.pasada).map((c) => c.hora));
    $("detalleInfo").textContent = textoInfo(l, d);
    $("detalleTabla").innerHTML = htmlTabla(l, d, notas);
    $("detallePie").innerHTML = `${esc(t("tabla.pie_pasado"))}<div class="atribucion-meteo">${window.ATRIBUCION_METEO_HTML || ""}</div>`;
    // Que se vea la columna de «ahora» al abrir.
    const ahora = $("detalleTabla").querySelector("th.ahora");
    if (ahora) $("detalleTabla").scrollLeft = Math.max(0, ahora.offsetLeft - 140);
  } catch (e) {
    if (E.abierto === l) $("detalleInfo").textContent = t("tabla.sin_datos");
  }
}

function textoInfo(l, d) {
  const partes = [];
  if (d.clase.tipo === "medido") {
    if (d.camara) partes.push(t("tabla.fuente_camara", { camara: d.camara.nombre || d.camara.camara }));
    if (d.boya) partes.push(t("tabla.fuente_boya", { boya: d.boya.nombre, distancia: I18n.distancia(d.boya.km, 0) }));
    if (d.radar) partes.push(t("tabla.fuente_radar", { distancia: I18n.distancia(d.radar.km, 1) }));
    return `${t("tabla.info_medido")} ${partes.join(" · ")}`;
  }
  return l.tipo === "spot" ? t("tabla.info_spot_estimado") : t("tabla.info_estimado");
}

function cerrarDetalle() {
  E.abierto = null;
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
  $("listaVariables").innerHTML = T.VARIABLES.map((v) =>
    `<label><input type="checkbox" data-var="${v.id}"${E.vars[v.id] ? " checked" : ""}> ${esc(t(`tabla.var.${v.id}`))}</label>`).join("");
}
function guardarVariables() {
  guardarLS(CLAVE_VARS, JSON.stringify(E.vars));
  if (E.abierto) abrirDetalle(E.abierto.id);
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
    cargarCss("https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css");
    cargarCss("https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.24.0/maplibre-gl.min.css", "sha512-KIMsMWIdnoG9OwZa+oaIafmbDonqck1UCmq+/zcUi2aaZ97N9QE6TqpTM+n36EO40HGh64hU/375zxtjx7WTyQ==");
    await cargarScript("https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js");
    try {
      await cargarScript("https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.24.0/maplibre-gl.min.js", "sha512-hoXlvOdSmh58mppUyZHZsscHkR/yXl6zLpTMTNwA6IZ61DpeaCNjosRu1WJ2DeIpkfW5MsJJ9H89zjV4IBGqRw==");
      await cargarScript("https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js", "sha384-tXYNKOHx4T02jMP7YYCtBxPIv1B5gaA5mcVPBzqMp6d7VzWzxJgI2aWF/nJLrQdS");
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
  E.vars = T.variablesActivas(leerLS(CLAVE_VARS));
  const mod = leerLS(CLAVE_MOD);
  if (VA.MODALIDADES.includes(mod)) E.modalidad = mod;
  document.querySelectorAll("#modalidades [data-modalidad]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.modalidad === E.modalidad)));
  const selZona = $("selZona");
  selZona.insertAdjacentHTML("beforeend", ZONAS.map(([n], i) => `<option value="${i}">${esc(n)}</option>`).join(""));

  enganchar();

  const [spots, pueblos, datos, boyas] = await Promise.all([
    cargarPrevision(),
    json("/assets/datos/pueblos-costa.json").then(T.lugaresDePueblos),
    json("/assets/datos/especies.json"),
    json(`${BUCKET}/boyas/copernicus.json`),
    cargarPropios(),
  ]);
  E.spots = spots; E.pueblos = pueblos; E.datos = datos?.especies ? datos : null; E.boyas = boyas || {};
  if (!spots.length) mostrarAvisoDatos(t("tabla.sin_prevision"));
  const c = await centroInicial();
  ponerCentro(c, c?.origen);
  await asegurarNZ();
  pintarEspecies();
  E.radar = await cargarRadar(T.lugaresLista({ centro: E.centro, spots: E.spots, pueblos: [], propios: [], favoritos: E.favoritos })).catch(() => []);
  recalcularLista();
}

function enganchar() {
  $("lista").addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]");
    if (b) abrirDetalle(b.dataset.id);
  });
  $("btnCerrarDetalle").addEventListener("click", cerrarDetalle);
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
    const id = e.target?.dataset?.var;
    if (!id) return;
    E.vars[id] = e.target.checked;
    guardarLS(CLAVE_VARS, JSON.stringify(E.vars));
  });
  $("btnVariablesListo").addEventListener("click", () => { $("modalVariables").classList.remove("visible"); guardarVariables(); });
  $("btnVariablesDefecto").addEventListener("click", () => { E.vars = T.variablesActivas(null); pintarVariables(); guardarVariables(); });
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
    document.querySelectorAll(".modal.visible").forEach((m) => m.classList.remove("visible"));
    if (E.abierto) cerrarDetalle();
  });
}
