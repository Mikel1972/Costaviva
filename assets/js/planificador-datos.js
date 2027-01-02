// assets/js/planificador-datos.js
//
// Orquesta el planificador (assets/js/planificador.js) con datos de verdad:
// lo comparten el CLI (scripts/planificador/planificar.mjs) y la vista del
// admin (assets/js/planificador-vista.js), para no tener dos copias.
// La red se INYECTA (`io`):
//   io.pedir(ruta)   -> JSON o null; ruta empieza por "/" (/prevision,
//                       /meteo/marine?…, /meteo/forecast?…): endpoints
//                       públicos de costaviva.org, sin secretos.
//   io.asset(ruta)   -> JSON de assets/datos/… (disco en el CLI, fetch en web).
//   io.externo(url)  -> JSON de Supabase público (flota_zonas_dia con la
//                       clave publicable; capas/frentes.json del bucket
//                       público) o null. Opcional.
// Sin IA y sin API de pago: /meteo/* es el proxy de la app (caché en el
// edge; cada coordenada nueva gasta cuota de Open-Meteo de la app).

import * as P from "./planificador.js";
import * as C from "./planificador-candidatos.js";
import * as R from "./corrientes-radar.js";
import { zonaPorCoordenadas, fechaLocalISO, paramZona, msDeEtiqueta, isoLocal, ZONA_NEGOCIO } from "./regiones.js";
import { URL_FG } from "./fuentes-url.js";
import { turbidezDeUsuario } from "./agua-camaras.js";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const SUPABASE_PUBLICA = "sb_publishable_lejW5ahh4yJ581PsI4ES4g_blUIkhLG";
const MARINO = ["wave_height", "wave_direction", "wave_period", "swell_wave_height", "swell_wave_period", "swell_wave_peak_period", "sea_surface_temperature", "sea_level_height_msl"];
const ATMOSFERA = ["windspeed_10m", "winddirection_10m", "pressure_msl", "precipitation"];

export async function cargarComunes(io) {
  const [prevision, datos, tipoFondo, profundidad, isobatas, tierra, zonasEs, zonasPt, rios, puertos] = await Promise.all([
    io.pedir("/prevision"),
    io.asset("especies.json"), io.asset("tipo-fondo.json"), io.asset("profundidad-spots.json"),
    io.asset("isobatas.json"), io.asset("tierra/es.geojson"),
    io.asset("zonas-sin-pesca/es.geojson"), io.asset("zonas-sin-pesca/pt.geojson"),
    io.asset("rios.json"), io.asset("puertos.json"),
  ]);
  if (!prevision?.spots) throw new Error("/prevision no respondió");
  if (!datos?.especies) throw new Error("falta especies.json");
  return {
    prevision, datos, tipoFondo, profundidad, isobatas: isobatas?.features || [], tierra,
    zonas: [...(zonasEs?.features || []), ...(zonasPt?.features || [])], rios, puertos: puertos?.puertos || [],
  };
}

// Flota de los últimos 14 días (tabla pública flota_zonas_dia, ≥ 3 barcos).
export async function cargarFlota(io, hoy) {
  if (!io.externo) return [];
  const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - 14 * 864e5).toISOString().slice(0, 10);
  const r = await io.externo(`${SUPABASE_URL}/rest/v1/flota_zonas_dia?select=dia,celda_lat,celda_lon,clase,n_barcos&clase=eq.todas&dia=gte.${desde}&limit=5000`, { apikey: SUPABASE_PUBLICA }).catch(() => null);
  return Array.isArray(r) ? r : [];
}
// Corrientes medidas por radares HF (2026-12-08): solo las redes cuya caja
// toca la ruta. Sin índice o sin red: [] (el planificador sigue igual).
export async function cargarRadar(io, puntos) {
  if (!io.externo) return [];
  const base = `${URL_FG}corrientes-radar`;
  const indice = await io.externo(`${base}/indice.json`).catch(() => null);
  const redes = R.redesCerca(indice, puntos);
  const ultimos = await Promise.all(redes.map((r) => io.externo(`${base}/${encodeURIComponent(r)}/ultimo.json`).catch(() => null)));
  return ultimos.filter((u) => Array.isArray(u?.puntos));
}
// A cada tramo, la corriente medida más cercana (≤ 6 km) a su inicio, su
// mitad o su final, si es reciente. Devuelve las instituciones citadas.
export function radarEnTramos(p, ultimos, ahora = Date.now()) {
  const usadas = [];
  if (!p?.tramos || !ultimos.length) return usadas;
  p.tramos.forEach((t, i) => {
    const a = p.pasos[i]?.mar || p.pasos[i], b = p.pasos[i + 1]?.mar || p.pasos[i + 1];
    if (!a || !b) return;
    const mitad = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
    const c = [a, mitad, b].map((x) => R.corrienteReciente(ultimos, x, { ahora })).filter(Boolean).sort((x, y) => x.km - y.km)[0];
    if (!c) return;
    t.corriente_radar = { kn: c.kn, hacia_grados: c.hacia_grados, hacia: c.hacia, edad_h: c.edad_h, hora: c.hora, km: c.km, red: c.red, texto: R.textoCorriente(c) };
    usadas.push(c.institucion);
  });
  return usadas;
}

export async function cargarFrentes(io, base64) {
  if (!io.externo) return null;
  const d = await io.externo(`${URL_FG}capas/frentes.json`).catch(() => null);
  if (!d?.datos || !base64) return null;
  const bytes = base64(d.datos);
  return bytes?.length === d.filas * d.columnas ? { d, bytes } : null;
}

// Serie de /meteo/* de un punto, con los mismos respaldos que la app (si una
// variable no la admite el proxy, se pide sin ella).
export async function meteoPunto(io, p, { dias }) {
  const zona = zonaPorCoordenadas(p.lat, p.lon);
  const coord = `latitude=${p.lat}&longitude=${p.lon}&${paramZona(zona)}`;
  const intentar = async (api, listas, extra) => {
    for (const vars of listas) {
      const d = await io.pedir(`/meteo/${api}?${coord}&${extra}&hourly=${vars.join(",")}`).catch(() => null);
      if (d?.hourly?.time?.length) return d;
    }
    return null;
  };
  const [marino, tiempo] = await Promise.all([
    intentar("marine", [[...MARINO, "swell_wave_direction"], MARINO, MARINO.filter((v) => !v.startsWith("swell"))], `past_days=1&forecast_days=${dias}`),
    intentar("forecast", [[...ATMOSFERA, "wind_gusts_10m"], ATMOSFERA], `past_days=5&forecast_days=${dias}&windspeed_unit=kmh`),
  ]);
  return { marino, tiempo };
}

async function enParalelo(lista, n, fn) {
  const out = new Array(lista.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => {
    while (i < lista.length) { const k = i++; out[k] = await fn(lista[k], k); }
  }));
  return out;
}
const diasHasta = (hoy, fecha) => Math.min(16, Math.max(1, Math.round((Date.parse(`${fecha.slice(0, 10)}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 864e5) + 2));

// Series de varios puntos, una sola vez por coordenada (0,01°).
async function seriesDe(io, puntos, dias, { orillaDe = () => false } = {}) {
  const porCoord = new Map();
  for (const p of puntos) { const k = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`; if (!porCoord.has(k)) porCoord.set(k, p); }
  const claves = [...porCoord.keys()];
  const res = await enParalelo(claves, 4, (k) => meteoPunto(io, porCoord.get(k), { dias }));
  const meteo = new Map(claves.map((k, i) => [k, res[i]]));
  for (const p of puntos) {
    const m = meteo.get(`${p.lat.toFixed(2)},${p.lon.toFixed(2)}`);
    p.horasPor = {
      embarcacion: m?.marino || m?.tiempo ? P.serieHoraria(p, m.marino, m.tiempo, { orilla: false }) : [],
      costa: orillaDe(p) && (m?.marino || m?.tiempo) ? P.serieHoraria(p, m.marino, m.tiempo, { orilla: true }) : undefined,
    };
    if (!p.horasPor.costa) p.horasPor.costa = p.horasPor.embarcacion;
    p.horasPor.submarina = p.horasPor.costa;
  }
  return { llamadas: claves.length * 2 };
}

function puntoDeSpot(s, comunes) {
  const prev = comunes.prevision;
  return {
    id: s.slug, slug: s.slug, nombre: s.nombre, tipo: "spot", lat: s.lat, lon: s.lon, km: s.km ?? null, zonaOleaje: s.zonaOleaje || null,
    fondo: comunes.tipoFondo?.spots?.[s.slug] || null, batimetria: comunes.profundidad?.spots?.[s.slug] || null,
    turbidez: turbidezDeUsuario(prev.turbidez)[s.slug]?.etiqueta || null,
  };
}

// Lugar + radio: todos los spots y, en embarcación, puntos de mar.
export async function planificarLugar(opc, io) {
  const comunes = opc.comunes || await cargarComunes(io);
  const hoy = fechaLocalISO(ZONA_NEGOCIO); // «hoy» del negocio, solo para contar días de previsión
  const spots = comunes.prevision.spots;
  const s0 = opc.spot ? spots.find((s) => s.slug === opc.spot) : null;
  if (opc.spot && !s0) throw new Error(`spot desconocido: ${opc.spot}`);
  const centro = s0 ? { lat: s0.lat, lon: s0.lon, nombre: s0.nombre } : { lat: opc.lat, lon: opc.lon, nombre: opc.nombre || `${opc.lat}, ${opc.lon}` };
  const radio = opc.radioKm ?? P.CONFIG_PLAN.radio_km;
  const modalidades = opc.modalidades?.length ? opc.modalidades : ["costa"];
  const puntos = P.spotsEnRadio(spots, centro, radio).map((s) => puntoDeSpot(s, comunes));
  let mar = [];
  if (modalidades.includes("embarcacion")) {
    const flota = await cargarFlota(io, hoy);
    mar = P.puntosDeMar({ centro, radioKm: radio, isobatas: comunes.isobatas, flota });
  }
  const todos = [...puntos, ...mar];
  const { llamadas } = await seriesDe(io, todos, diasHasta(hoy, opc.hasta), { orillaDe: (p) => p.tipo === "spot" });
  const plan = P.planificar({ datos: comunes.datos, puntos: todos, desde: opc.desde, hasta: opc.hasta, modalidades, especies: opc.especies, perfil: opc.perfil, zonas: comunes.zonas, matriz: opc.matriz || [], max: opc.max });
  return { tipo: "lugar", lugar: centro.nombre, radio_km: radio, puntos: todos.map(({ horasPor, ...p }) => p), llamadas_meteo: llamadas, plan, texto: P.textoPlan(plan, { lugar: `${centro.nombre} y ${radio} km alrededor` }) };
}

// ---------------------------------------------------------------------------
// Ruta en barco: origen → destino (ida) y, si se pide, vuelta.
// opc: { origen, destino (id de puerto o slug de spot), ida ("AAAA-MM-DD" o
// "AAAA-MM-DDTHH:MM"), vuelta (ídem o null), velocidad, horasParada (fija;
// si no, según la técnica), maxParadas, especies, perfil, matriz }
// ---------------------------------------------------------------------------
export function buscarSitio(id, comunes) {
  const k = String(id || "").toLowerCase();
  const p = comunes.puertos.find((x) => x.id === k) || comunes.prevision.spots.find((s) => s.slug === k);
  if (!p) return null;
  return { id: p.id || p.slug, slug: p.slug || null, nombre: p.nombre, lat: p.lat, lon: p.lon };
}

export async function planificarRuta(opc, io) {
  const comunes = opc.comunes || await cargarComunes(io);
  const { datos } = comunes;
  const hoy = fechaLocalISO(ZONA_NEGOCIO); // «hoy» del negocio, solo para contar días de previsión
  const origen = buscarSitio(opc.origen, comunes), destino = buscarSitio(opc.destino, comunes);
  if (!origen || !destino) throw new Error(`no conozco ${!origen ? opc.origen : opc.destino} (puertos de assets/datos/puertos.json o spots de la app)`);
  const zona = zonaPorCoordenadas(origen.lat, origen.lon);
  const velocidad = opc.velocidad || P.CONFIG_PLAN.velocidad_nudos;
  const spots = comunes.prevision.spots.filter((s) => !s.error);
  const pasosIda = P.puntosDePaso({ origen, destino, puertos: comunes.puertos, spots, isobatas: comunes.isobatas });
  const pasosVuelta = opc.vuelta ? P.puntosDePaso({ origen: destino, destino: origen, puertos: comunes.puertos, spots, isobatas: comunes.isobatas }) : null;
  const [flota, frentes] = await Promise.all([cargarFlota(io, hoy), cargarFrentes(io, io.base64)]);
  const nombres = [...comunes.puertos.map((p) => ({ nombre: p.nombre, lat: p.lat, lon: p.lon })), ...spots.map((s) => ({ nombre: s.nombre, lat: s.lat, lon: s.lon, slug: s.slug }))];
  const { candidatos, excluidos, limites } = C.candidatosRuta({ ruta: pasosIda, isobatas: comunes.isobatas, tierra: comunes.tierra, rios: comunes.rios, tipoFondo: comunes.tipoFondo, zonas: comunes.zonas, frentes, nombres });
  if (!frentes) limites.push("sin la capa de frentes del día: no se miran frentes");
  // Zonas donde faenó la flota (14 días) en el corredor: también candidatos.
  const flotaPts = P.puntosDeMar({ centro: { lat: (origen.lat + destino.lat) / 2, lon: (origen.lon + destino.lon) / 2 }, radioKm: P.distanciaKm(origen, destino) / 2 + 6, isobatas: [], flota, maxFlota: 4 })
    .map((x) => ({ ...x, tipo: "flota", candidato: true, que: "zona donde faenó la flota profesional (AIS, 3 barcos o más)" }));
  // Puntos con previsión: pasos (en el mar) y candidatos.
  const alPunto = (p) => ({ ...p, lat: p.mar.lat, lon: p.mar.lon });
  const pasosMeteo = [...pasosIda, ...(pasosVuelta || [])].map(alPunto);
  const todosCand = [...candidatos, ...flotaPts].map((c) => ({ ...c, tipoCandidato: c.tipo, tipo: "mar" }));
  const fechaFin = opc.vuelta || opc.ida;
  const { llamadas } = await seriesDe(io, [...pasosMeteo, ...todosCand], diasHasta(hoy, fechaFin));
  const series = new Map(pasosMeteo.map((p) => [p.id, p.horasPor.embarcacion]));
  const horasDe = (id) => series.get(id) || [];
  // Puntos de pesca de cada paso: el spot del paso (desde el barco, en su
  // punto de mar) y los candidatos más cercanos a ese paso.
  const pesca = (pasos) => {
    const deSpots = pasos.filter((p) => p.slug && !p.extremo).map((p) => {
      const pm = pasosMeteo.find((x) => x.id === p.id);
      return { ...puntoDeSpot({ ...spots.find((s) => s.slug === p.slug) }, comunes), id: `spot-${p.slug}`, lat: p.mar.lat, lon: p.mar.lon, horasPor: pm?.horasPor, paso: p.id, que: "frente al spot, desde el barco" };
    });
    return [...deSpots, ...C.asignarPaso(todosCand, pasos)];
  };
  const tramo = (pasos, fechaHora, ultimaHora) => {
    const fecha = fechaHora.slice(0, 10);
    const conHora = fechaHora.length >= 16;
    const base = conHora ? P.pasada(pasos, fechaHora, { horasDe, datos, zona, velocidad })
      : P.mejorSalida(pasos, fecha, { horasDe, datos, zona, velocidad, ultima: ultimaHora }).mejor;
    const pts = pesca(pasos);
    const { p, paradas } = P.paradasEnRuta(pasos, base.salida, { horasDe, datos, zona, velocidad, puntosPesca: pts, matriz: opc.matriz || [], zonas: comunes.zonas, perfil: opc.perfil, especies: opc.especies, max: opc.maxParadas ?? 4, horasParada: opc.horasParada });
    const quitadas = 0;
    return { p, paradas, quitadas, auto: !conHora, pts };
  };
  const ida = tramo(pasosIda, opc.ida, 13);
  const vuelta = pasosVuelta ? tramo(pasosVuelta, opc.vuelta, 15) : null;
  // Corriente MEDIDA por radar HF junto a cada tramo (no es previsión).
  const radar = await cargarRadar(io, pasosMeteo).catch(() => []);
  const ahora = opc.ahora ?? Date.now();
  const instRadar = [...radarEnTramos(ida.p, radar, ahora), ...(vuelta ? radarEnTramos(vuelta.p, radar, ahora) : [])];
  // En destino, desde la llegada hasta la salida de vuelta (o fin del día).
  const cercaDestino = [
    ...spots.filter((s) => P.distanciaKm(s, destino) <= 6).map((s) => puntoDeSpot(s, comunes)),
    ...todosCand.filter((c) => P.distanciaKm(c, destino) <= 8),
  ];
  await seriesDe(io, cercaDestino.filter((p) => !p.horasPor), diasHasta(hoy, fechaFin), { orillaDe: (p) => p.tipo === "spot" });
  const hastaDestino = vuelta ? vuelta.p.salida : `${opc.ida.slice(0, 10)}T23:59`;
  const planDestino = P.planificar({ datos, puntos: cercaDestino, desde: ida.p.llegada, hasta: hastaDestino, modalidades: ["embarcacion", "costa"], especies: opc.especies, perfil: opc.perfil, zonas: comunes.zonas, matriz: opc.matriz || [], max: 6 });
  // Plan B con mal tiempo: abrigos del mar dominante de cada día (8-18 h).
  const dirDominante = (fecha) => {
    const dirs = pasosMeteo.flatMap((p) => horasDe(p.id).filter((h) => h.hora.startsWith(fecha) && h.hora.slice(11, 13) >= "08" && h.hora.slice(11, 13) <= "18").map((h) => h.dirOla)).filter(Number.isFinite);
    if (!dirs.length) return null;
    const x = dirs.reduce((s, d) => s + Math.cos(d * Math.PI / 180), 0), y = dirs.reduce((s, d) => s + Math.sin(d * Math.PI / 180), 0);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  };
  const planBDia = (fecha) => {
    const dir = dirDominante(fecha);
    const lista = C.planB(todosCand, dir, 3);
    return lista.map((c) => {
      const pl = P.planificar({ datos, puntos: [c], desde: `${fecha}T07:00`, hasta: `${fecha}T21:00`, modalidades: ["embarcacion"], zonas: comunes.zonas, matriz: opc.matriz || [], cfg: { ...P.CONFIG_PLAN, umbral_bueno: 0 }, max: 1 });
      const { horasPor, ...limpio } = c;
      return { ...limpio, mar_del: dir === null ? null : P.rumbo16(dir), mejor: pl.resultados[0] || null };
    });
  };
  // «Lo que se comenta (sin comprobar)»: especies que le han llegado a
  // Mikel (opc.comentadas, p. ej. ["jurel", "besugo"]).
  const dias = [opc.ida.slice(0, 10), ...(opc.vuelta ? [opc.vuelta.slice(0, 10)] : [])];
  const puntosComentario = [...todosCand, ...pesca(pasosIda).filter((p) => p.tipo === "spot")];
  const region = P.regionDe(origen);
  const comentarios = opc.comentadas?.length ? P.loQueSeComenta({ datos, ids: opc.comentadas, puntos: puntosComentario, dias, region, euskadi: P.enEuskadi(origen), zonas: comunes.zonas, matriz: opc.matriz || [] }) : [];
  const sinRachas = !pasosMeteo.some((p) => horasDe(p.id).some((h) => Number.isFinite(h.rachas)));
  const ruta = {
    tipo: "ruta", version: P.VERSION_PLAN, origen, destino, velocidad,
    ida: ida.p, vuelta: vuelta?.p || null, paradas_ida: ida.paradas, paradas_vuelta: vuelta?.paradas || [],
    nota_paradas: "Las paradas solo se proponen si la ventana buena empieza mientras estás parado y si aun así llegas a puerto antes del anochecer.",
    nota_ida: ida.auto ? `Hora de salida propuesta por seguridad (sin hora dada): la de menos riesgo entre las 06:00 y las 13:00${ida.p.seguridad === "no" ? "; aun así hay tramos no recomendables" : ""}.` : null,
    nota_vuelta: vuelta?.auto ? `Hora de salida propuesta por seguridad (sin hora dada): la de menos riesgo entre las 06:00 y las 15:00${vuelta.p.seguridad === "no" ? "; aun así hay tramos no recomendables" : ""}.` : null,
    plan_destino: planDestino,
    plan_b: { ida: planBDia(opc.ida.slice(0, 10)), vuelta: opc.vuelta ? planBDia(opc.vuelta.slice(0, 10)) : [] },
    candidatos: todosCand.map(({ horasPor, ...c }) => c), excluidos, limites,
    comentarios, flota: P.flotaEnRuta(flota, pasosIda),
    sin_rachas: sinRachas, llamadas_meteo: llamadas,
    radar_atribucion: instRadar.length ? R.atribucionRadar(instRadar) : null,
  };
  ruta.resumen = P.resumenRuta({ ida: ruta.ida, vuelta: ruta.vuelta, paradasIda: ruta.paradas_ida, paradasVuelta: ruta.paradas_vuelta, planDestino });
  ruta.texto = P.textoRuta(ruta);
  ruta.geojson = P.geojsonRuta(ruta);
  return ruta;
}

export { msDeEtiqueta, isoLocal };
