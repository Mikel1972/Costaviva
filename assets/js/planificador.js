// assets/js/planificador.js
//
// Planificador de pesca (2026-12-04, Mikel: «el lunes voy a Getaria y el
// martes vuelvo, ¿dónde tendría que intentar pescar? ¿qué?»). SIN IA: reúne
// lo que la app ya calcula y lo ordena.
//
// Qué hace, en llano:
//   - Para cada punto del radio (spots públicos y, en embarcación, puntos de
//     mar: veriles de las isóbatas y celdas donde faenó la flota), cada
//     especie de temporada (VA.especiesDeTemporada, sin las que el fondo
//     descarta con VA.topeHabitat) y cada hora del rango, la nota del MOTOR
//     DE LA APP (VA.calcularVentana, la misma cuenta que la ficha del spot).
//     Este módulo no puntúa nada por su cuenta.
//   - Ventana = tramo seguido de horas en «bueno» (≥ 60, NivelIndice).
//   - De cada ventana: nota y nivel, el porqué en frases llanas (los motivos
//     del motor que ve el usuario, VA.paraUsuario, y las condiciones de la
//     mejor hora), avisos de seguridad (ola peligrosa, viento fuerte,
//     rachas, mar corta; en embarcación, también para salir y volver), zonas
//     sin pesca cercanas, técnica o cebo de especies.json y la confianza
//     (capturas reales parecidas en la matriz de momentos, o «solo modelo»).
//   - Agrupado por día y franja («Lunes 7 al atardecer: …»).
//   - RUTA en barco (Mikel, 2026-12-04: «salgo de Armintza el lunes, voy a
//     Getaria y vuelvo el martes»): tramos entre puertos y spots de la costa
//     a 1-2 millas de tierra, hora estimada de paso a la velocidad dada,
//     seguridad de cada tramo con el viento y la ola respecto al rumbo,
//     puertos de refugio, paradas de pesca en el camino y, si no se dan
//     horas, la mejor hora para salir según la seguridad.
//
// Puro (sin DOM ni red): la red la ponen scripts/planificador/planificar.mjs
// (CLI) y assets/js/planificador-vista.js (admin). Tests:
// test/planificador.test.js. Umbrales propios (CONFIG_PLAN): criterio de
// diseño, sin norma oficial. NO sustituye a la previsión oficial de
// navegación (AEMET, aviso costero de Euskalmet, Salvamento Marítimo).

import * as VA from "./ventana-actividad.js";
import { iluminacionLunar } from "./reglas-expertas.js";
import { periodoFondoPico } from "./mar-de-fondo.js";
import { zonaPorCoordenadas, isoLocal, msDeEtiqueta } from "./regiones.js";
import { contextoFondo } from "./capa-tipo-fondo.js";
import "./nivel-indice.js";

export const VERSION_PLAN = 1;

export const CONFIG_PLAN = {
  radio_km: 25,
  umbral_bueno: 60, // NivelIndice.nivelPesca: «bueno» desde 60
  // Como VA.mejoresVentanas: dentro de lo «bueno», solo las horas a no más
  // de `margen_dia` puntos de la mejor hora de ese día (si no, con mar en
  // calma, todo el día sale «bueno» y la ventana no dice nada).
  margen_dia: 8,
  max_por_especie_dia: 2,
  max_resultados: 12,
  max_por_franja: 3,
  // Seguridad (criterio de diseño de Costaviva, sin umbral oficial). Los de
  // ola y viento de embarcación salen de especies.json
  // (reglas_por_modalidad.embarcacion.seguridad.niveles); estos completan.
  viento_fuerte_kmh: 30,
  rachas_fuertes_kmh: 40,
  rachas_precaucion_kmh: 30,
  mar_corta: { ola_m: 1.5, periodo_s: 7 },
  fondo_peligroso_m: 3,
  // Ruta
  velocidad_nudos: 11, // tránsito (Mikel: 10-12 nudos)
  velocidad_margen: 1, // horas de paso entre velocidad ± margen
  // Tiempo por parada de pesca, según la técnica (Mikel: 1-2 h).
  parada_horas: { fondo: 1.5, chipiron: 1.5, curricán: 1, jigging: 1, defecto: 1.5 },
  proa_ola_m: 1,
  parada_min_nota: 75, // una parada tiene que merecer la pena
  parada_separacion_mn: 3, // entre dos paradas seguidas // a 9 nudos o más con mar de proa de 1 m o más: aviso
  tramo_max_mn: 5,
  corredor_km: 12, // puertos y spots a menos de esto de la línea origen-destino
  separacion_costa_mn: 1.5,
  // Zonas sin pesca: dentro o a menos de esto.
  zona_cerca_km: 2,
  // Confianza: capturas «parecidas»
  parecido: { ola_m: 0.6, agua_c: 1.5, meses: 1 },
};

const KM_POR_MN = 1.852;
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
const coma = (x, d = 1) => (Number.isFinite(x) ? String(+x.toFixed(d)).replace(".", ",") : "?");
const nivelDe = (p) => globalThis.NivelIndice?.nivelPesca(p) ?? (p >= 60 ? "bueno" : p >= 40 ? "medio" : "malo");

// ---------------------------------------------------------------------------
// Copias literales de functions/ (el navegador no puede importar functions/;
// test/planificador.test.js comprueba que no se desvían, como index.html).
// ---------------------------------------------------------------------------
const CAJA_OLEAJE_GIPUZKOA = { latMin: 43.20, latMax: 43.50, lonMin: -2.40, lonMax: -1.70 };
const FACTOR_OLEAJE_GIPUZKOA = 1.38;
// = factorOleaje() de functions/prevision.js: solo con oleaje de Open-Meteo
// (con Copernicus, por defecto desde el 2026-12-05, es 1).
export function factorOleaje(lat, lon, fuente = "openmeteo") {
  if (fuente !== "openmeteo") return 1;
  const c = CAJA_OLEAJE_GIPUZKOA;
  const dentro = lat >= c.latMin && lat <= c.latMax && lon >= c.lonMin && lon <= c.lonMax;
  return dentro ? FACTOR_OLEAJE_GIPUZKOA : 1;
}
// = coeficienteDesdeParametros() de functions/_lib/oleaje-costero.js
export function coeficienteAbrigo(p, dirGrados) {
  if (!p) return 1;
  if (dirGrados === null || dirGrados === undefined || !Number.isFinite(Number(dirGrados))) return p.coefAbierto;
  const n = (g) => ((g % 360) + 360) % 360;
  let d = Math.abs(n(Number(dirGrados)) - n(p.centro));
  if (d > 180) d = 360 - d;
  if (d <= p.semiancho) return p.coefAbierto;
  if (d >= p.semiancho + 30) return p.coefAbrigado;
  const t = (d - p.semiancho) / 30;
  return +(p.coefAbierto + (p.coefAbrigado - p.coefAbierto) * t).toFixed(3);
}
// = coefOrillaDesdeTabla() de functions/_lib/coef-costa.js
export function coefOrilla(t, hs, periodo) {
  if (!t || !t.tabla || !Number.isFinite(hs)) return null;
  const tam = hs < 1.5 ? "pequeno" : hs < 3 ? "medio" : "grande";
  const per = Number.isFinite(periodo) ? (periodo < 10 ? "corto" : "largo") : "sin";
  return t.tabla[tam]?.[per] ?? null;
}

// ---------------------------------------------------------------------------
// Geografía
// ---------------------------------------------------------------------------
export const distanciaKm = (a, b) => VA.distanciaKm(a.lat, a.lon, b.lat, b.lon);
export function rumbo(a, b) {
  const R = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * R) * Math.cos(b.lat * R);
  const x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lon - a.lon) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
}
const PUNTOS_CARDINALES = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
export const cardinal = (g) => (Number.isFinite(g) ? PUNTOS_CARDINALES[Math.round((((g % 360) + 360) % 360) / 45) % 8] : "?");
export function desplazar(p, rumboGrados, km) {
  const R = Math.PI / 180, d = km / 6371;
  const la = p.lat * R, lo = p.lon * R, th = rumboGrados * R;
  const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(th));
  const lo2 = lo + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
  return { lat: +(la2 / R).toFixed(4), lon: +(lo2 / R).toFixed(4) };
}
// De dónde viene el viento o la ola respecto al rumbo del barco.
export function respectoAlRumbo(desde, rumboBarco) {
  if (!Number.isFinite(desde) || !Number.isFinite(rumboBarco)) return null;
  let d = Math.abs(((desde - rumboBarco) % 360 + 360) % 360);
  if (d > 180) d = 360 - d;
  return d <= 45 ? "de proa" : d >= 135 ? "de popa" : "de través";
}

// Punto en polígono (anillo exterior menos agujeros) y distancia aproximada.
function enAnillo(lon, lat, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}
function poligonos(g) {
  if (!g) return [];
  return g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
}
export function distanciaAZona(p, feature) {
  let min = Infinity;
  for (const pol of poligonos(feature.geometry)) {
    if (enAnillo(p.lon, p.lat, pol[0]) && !pol.slice(1).some((h) => enAnillo(p.lon, p.lat, h))) return 0;
    for (const anillo of pol) for (const [lon, lat] of anillo) { const d = VA.distanciaKm(p.lat, p.lon, lat, lon); if (d < min) min = d; }
  }
  return min;
}
export function zonasCerca(p, features = [], km = CONFIG_PLAN.zona_cerca_km) {
  const out = [];
  for (const f of features) {
    const d = distanciaAZona(p, f);
    if (d <= km) out.push({ nombre: f.properties?.nombre || "Zona protegida", tipo: f.properties?.tipo || null, regla: f.properties?.regla || null, url: f.properties?.url || null, dentro: d === 0, km: r1(d) });
  }
  return out.sort((a, b) => a.km - b.km);
}

// ---------------------------------------------------------------------------
// Puntos
// ---------------------------------------------------------------------------
// Spots públicos (de /prevision) dentro del radio.
export function spotsEnRadio(spots, centro, radioKm = CONFIG_PLAN.radio_km) {
  return (spots || []).filter((s) => !s.error && Number.isFinite(s.lat))
    .map((s) => ({ ...s, km: distanciaKm(centro, s) }))
    .filter((s) => s.km <= radioKm)
    .sort((a, b) => a.km - b.km);
}

// Puntos de mar para la embarcación. La app no tiene marcas ni un mapa de
// fondos de roca mar adentro (tipo-fondo.json es por spot): se usan los
// veriles de las isóbatas (EMODnet, orientativas, no sirven para navegar) y
// las celdas donde faenaron 3 barcos o más (flota_zonas_dia, AIS, públicas).
export function puntosDeMar({ centro, radioKm = CONFIG_PLAN.radio_km, isobatas = [], flota = [], profundidades = [20, 50, 100], maxFlota = 3 } = {}) {
  const out = [];
  for (const prof of profundidades) {
    let mejor = null;
    for (const f of isobatas) {
      if (f.properties?.profundidad_m !== prof) continue;
      const lineas = f.geometry?.type === "MultiLineString" ? f.geometry.coordinates : f.geometry?.type === "LineString" ? [f.geometry.coordinates] : [];
      for (const l of lineas) for (const [lon, lat] of l) {
        const d = VA.distanciaKm(centro.lat, centro.lon, lat, lon);
        if (d <= radioKm && (!mejor || d < mejor.d)) mejor = { lat, lon, d };
      }
    }
    if (mejor) out.push({ id: `veril-${prof}`, tipo: "mar", origen: "isobata", nombre: `Veril de ${prof} m (${coma(mejor.d / KM_POR_MN, 1)} mn al ${cardinal(rumbo(centro, mejor))})`, lat: +mejor.lat.toFixed(4), lon: +mejor.lon.toFixed(4), profundidad_m: prof, km: r1(mejor.d) });
  }
  const celdas = new Map();
  for (const c of flota) {
    if (c.clase && c.clase !== "todas") continue;
    const k = `${c.celda_lat},${c.celda_lon}`;
    const x = celdas.get(k) || { lat: Number(c.celda_lat), lon: Number(c.celda_lon), dias: new Set(), barcos: 0 };
    x.dias.add(c.dia || c.periodo || "?");
    x.barcos = Math.max(x.barcos, Number(c.n_barcos) || 0);
    celdas.set(k, x);
  }
  [...celdas.values()].map((x) => ({ ...x, d: VA.distanciaKm(centro.lat, centro.lon, x.lat, x.lon) }))
    .filter((x) => x.d <= radioKm)
    .sort((a, b) => b.dias.size - a.dias.size || b.barcos - a.barcos || a.d - b.d)
    .slice(0, maxFlota)
    .forEach((x, i) => out.push({ id: `flota-${i + 1}`, tipo: "mar", origen: "flota", nombre: `Zona donde faenó la flota (${x.dias.size} día${x.dias.size === 1 ? "" : "s"}, hasta ${x.barcos} barcos; ${coma(x.d / KM_POR_MN, 1)} mn al ${cardinal(rumbo(centro, x))})`, lat: x.lat, lon: x.lon, km: r1(x.d) }));
  // Sin duplicados a menos de 1,5 km.
  const final = [];
  for (const p of out) if (!final.some((q) => distanciaKm(p, q) < 1.5)) final.push(p);
  return final;
}

// ---------------------------------------------------------------------------
// Serie horaria de un punto (como datosHorariosSpot de index.html): marino +
// atmósfera de /meteo/*. En embarcación la ola es la de MAR ABIERTO (con el
// factor de zona): la de la orilla no es la que se encuentra el barco.
// ---------------------------------------------------------------------------
export function serieHoraria(punto, marino, tiempo, { orilla = true } = {}) {
  const zo = orilla && punto.tipo !== "mar" ? punto.zonaOleaje || null : null;
  const abrigo = zo?.parametros || null, tabla = zo?.orilla || null;
  const factor = factorOleaje(punto.lat, punto.lon, marino?.fuentes_variables?.wave_height || marino?.fuentes_datos?.[0] || "openmeteo");
  const porHora = {};
  const th = tiempo?.hourly || {};
  (th.time || []).forEach((t, i) => {
    porHora[t] = {
      viento: th.windspeed_10m?.[i] ?? th.wind_speed_10m?.[i] ?? null, vientoDir: th.winddirection_10m?.[i] ?? th.wind_direction_10m?.[i] ?? null,
      rachas: th.wind_gusts_10m?.[i] ?? null, presion: th.pressure_msl?.[i] ?? null, lluvia: th.precipitation?.[i] ?? null,
    };
  });
  const mh = marino?.hourly || {};
  const mar = {};
  (mh.time || []).forEach((t, i) => {
    const o = mh.wave_height?.[i];
    const abierta = Number.isFinite(o) ? o * factor : null;
    const coefAbr = coeficienteAbrigo(abrigo, mh.wave_direction?.[i]);
    const coefOri = abierta === null ? null : coefOrilla(tabla, abierta, mh.wave_period?.[i]);
    const coef = coefOri === null ? coefAbr : tabla?.propia || !abrigo ? coefOri : Math.min(coefOri, coefAbr);
    mar[t] = {
      nivelMar: mh.sea_level_height_msl?.[i] ?? null,
      ola: abierta === null ? null : abierta * (zo ? coef : 1),
      olaMarAbierto: abierta, periodo: mh.wave_period?.[i] ?? null, dirOla: mh.wave_direction?.[i] ?? null,
      fondoAltura: Number.isFinite(mh.swell_wave_height?.[i]) ? mh.swell_wave_height[i] * factor : null,
      fondoPeriodo: periodoFondoPico(mh.swell_wave_peak_period?.[i], mh.swell_wave_period?.[i], punto.zonaOleaje?.periodoFondo),
      fondoDir: mh.swell_wave_direction?.[i] ?? null,
      fondoCoef: zo ? (coefOri ?? (abrigo ? coefAbr : null)) : null,
      tempAgua: mh.sea_surface_temperature?.[i] ?? null,
    };
  });
  return [...new Set([...Object.keys(porHora), ...Object.keys(mar)])].sort().map((t) => ({
    hora: t,
    nivelMar: mar[t]?.nivelMar ?? null, ola: mar[t]?.ola ?? null, tempAgua: mar[t]?.tempAgua ?? null,
    olaMarAbierto: mar[t]?.olaMarAbierto ?? null, periodo: mar[t]?.periodo ?? null, dirOla: mar[t]?.dirOla ?? null,
    fondoAltura: mar[t]?.fondoAltura ?? null, fondoPeriodo: mar[t]?.fondoPeriodo ?? null, fondoDir: mar[t]?.fondoDir ?? null, fondoCoef: mar[t]?.fondoCoef ?? null,
    viento: porHora[t]?.viento ?? null, vientoDir: porHora[t]?.vientoDir ?? null, rachas: porHora[t]?.rachas ?? null,
    presion: porHora[t]?.presion ?? null, lluvia: porHora[t]?.lluvia ?? null,
  }));
}

// ---------------------------------------------------------------------------
// Perfil del usuario: lo que suele pescar, cómo y con qué (sus salidas, sus
// especies_objetivo y sus capturas). Solo pondera el ORDEN, nunca la nota.
// ---------------------------------------------------------------------------
const MODALIDAD_DE_TIPO = { costa: "costa", embarcacion: "embarcacion", "embarcación": "embarcacion", barco: "embarcacion", kayak: "embarcacion", buceo: "submarina", submarina: "submarina" };
export function perfilUsuario({ salidas = [], capturas = [], datos = null } = {}) {
  const especies = {}, modalidades = {}, tecnicas = {};
  const ids = new Map();
  for (const e of datos?.especies || []) {
    for (const n of [e.id, e.nombres?.es, ...(String(e.nombres?.es || "").split("/"))]) if (n) ids.set(String(n).trim().toLowerCase(), e.id);
  }
  const idDe = (x) => ids.get(String(x || "").trim().toLowerCase()) || null;
  const suma = (o, k, w) => { if (k) o[k] = (o[k] || 0) + w; };
  for (const s of salidas) {
    suma(modalidades, MODALIDAD_DE_TIPO[s.tipo_salida] || null, 1);
    for (const e of s.especies_objetivo || []) suma(especies, idDe(e) || (e === "lo_que_salga" ? null : e), 1);
    for (const t of s.tecnicas_objetivo || []) suma(tecnicas, String(t).toLowerCase(), 1);
  }
  for (const c of capturas) {
    suma(especies, idDe(c.especie), 2);
    if (c.tecnica) suma(tecnicas, String(c.tecnica).toLowerCase(), 1);
  }
  const norm = (o) => { const m = Math.max(0, ...Object.values(o)); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, m ? +(v / m).toFixed(2) : 0])); };
  return { n_salidas: salidas.length, n_capturas: capturas.length, especies: norm(especies), modalidades: norm(modalidades), tecnicas: norm(tecnicas) };
}

// ---------------------------------------------------------------------------
// Confianza: ¿hay capturas reales en condiciones parecidas en ese spot o
// zona? Filas de la matriz de momentos: privadas (admin_matriz_momentos(),
// con spot_serie y datos.momento) o anónimas (aprendizaje/matriz-anonima.json,
// solo región, mes y valores en rejilla). Sin filas: «solo modelo».
// ---------------------------------------------------------------------------
function leerFila(f) {
  const m = f.datos?.momento;
  return {
    tipo: f.tipo, especie: f.especie || null, modalidad: f.modalidad || null, region: f.region || null, spot: f.spot_serie || null,
    mes: Number(f.mes || f.datos?.fase?.mes || String(f.fecha || "").slice(5, 7)) || null,
    ola: m ? m.ola_m : f.v?.ola, agua: m ? m.agua_c : f.v?.agua,
  };
}
export function confianza(filas, { punto, especie, modalidad, mes, cond = {}, cfg = CONFIG_PLAN.parecido } = {}) {
  const dm = (a, b) => { const d = Math.abs(a - b) % 12; return Math.min(d, 12 - d); };
  const cerca = (a, b, tol) => !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) <= tol;
  const parecidas = (filas || []).map(leerFila).filter((f) => (f.tipo === "captura" || f.tipo === "observada") && f.especie === especie
    && (!modalidad || !f.modalidad || f.modalidad === modalidad) && (!f.mes || !mes || dm(f.mes, mes) <= cfg.meses)
    && cerca(f.ola, cond.ola, cfg.ola_m) && cerca(f.agua, cond.agua, cfg.agua_c));
  const enSpot = punto?.slug ? parecidas.filter((f) => f.spot === punto.slug).length : 0;
  const enZona = parecidas.filter((f) => f.region && f.region === punto?.region).length;
  if (enSpot >= 3) return { nivel: "alta", n_spot: enSpot, n_zona: enZona, texto: `alta: ${enSpot} capturas reales en este spot con condiciones parecidas` };
  if (enSpot >= 1 || enZona >= 3) return { nivel: "media", n_spot: enSpot, n_zona: enZona, texto: enSpot ? `media: ${enSpot} captura${enSpot === 1 ? "" : "s"} real${enSpot === 1 ? "" : "es"} en este spot con condiciones parecidas` : `media: ${enZona} capturas reales en la zona con condiciones parecidas` };
  if (enZona >= 1) return { nivel: "baja", n_spot: 0, n_zona: enZona, texto: `baja: ${enZona} captura${enZona === 1 ? "" : "s"} real${enZona === 1 ? "" : "es"} en la zona con condiciones parecidas` };
  return { nivel: "modelo", n_spot: 0, n_zona: 0, texto: "solo modelo (aún no hay capturas reales parecidas)" };
}

// ---------------------------------------------------------------------------
// Franjas del día y frases
// ---------------------------------------------------------------------------
export function franjaDe(etiqueta, lat, lon, zona) {
  const sol = VA.solDelDia(etiqueta.slice(0, 10), lat, lon);
  const ms = msDeEtiqueta(etiqueta, zona);
  if (!sol) return "día";
  const h = (ms - sol.amanecer) / 3600e3, a = (ms - sol.anochecer) / 3600e3;
  if (h < -1.5) return Number(etiqueta.slice(11, 13)) >= 18 ? "noche" : "madrugada";
  if (h <= 1.5) return "amanecer";
  if (a >= -1.5 && a <= 1.5) return "atardecer";
  if (a > 1.5) return "noche";
  const hh = Number(etiqueta.slice(11, 13));
  return hh < 12 ? "mañana" : hh < 15 ? "mediodía" : "tarde";
}
const PREPOSICION = { madrugada: "de madrugada", amanecer: "al amanecer", "mañana": "por la mañana", "mediodía": "a mediodía", tarde: "por la tarde", atardecer: "al atardecer", noche: "por la noche", "día": "de día" };
export function tituloDia(fecha) {
  const d = new Date(`${fecha}T12:00:00Z`);
  const t = `${DIAS[d.getUTCDay()]} ${d.getUTCDate()}`;
  return t[0].toUpperCase() + t.slice(1);
}
export const tituloFranja = (fecha, franja) => `${tituloDia(fecha)} ${PREPOSICION[franja] || franja}`;

// Frases llanas de las condiciones de una hora (además de los motivos del motor).
export function condicionesEnFrases(h, res, { lat, lon, zona, modalidad }) {
  const out = [];
  if (res?.marea?.tendencia && (res.marea.rango ?? 0) >= 0.5) out.push(res.marea.repunte ? "repunte de marea" : `marea ${res.marea.tendencia}`);
  if (res?.luz === "noche") {
    const il = iluminacionLunar(msDeEtiqueta(h.hora, zona));
    if (Number.isFinite(il)) out.push(il < 0.15 ? "noche sin luna" : il > 0.85 ? "noche de luna llena" : `noche con luna al ${Math.round(il * 100)} %`);
  } else if (res?.luz) out.push(res.luz === "dia" ? "de día" : res.luz);
  if (Number.isFinite(h.tempAgua)) out.push(`agua a ${coma(h.tempAgua)} °C`);
  const ola = modalidad === "embarcacion" ? h.olaMarAbierto ?? h.ola : h.ola;
  if (Number.isFinite(ola)) out.push(`ola de ${coma(ola)} m${Number.isFinite(h.periodo) ? ` cada ${Math.round(h.periodo)} s` : ""}`);
  if (Number.isFinite(h.viento)) out.push(`viento de ${Math.round(h.viento)} km/h del ${cardinal(h.vientoDir)}${Number.isFinite(h.rachas) ? ` (rachas de ${Math.round(h.rachas)})` : ""}`);
  return out;
}

// Avisos de seguridad de una hora. nivel: "no" (no recomendable) | "ojo".
export function seguridadHora(h, { modalidad = "costa", datos = null, rumboBarco = null, cfg = CONFIG_PLAN } = {}) {
  const avisos = [];
  const ola = modalidad === "costa" ? h.ola : h.olaMarAbierto ?? h.ola;
  const niveles = datos?.reglas_por_modalidad?.embarcacion?.seguridad?.niveles || [];
  const pequena = niveles.find((n) => n.id === "embarcacion_pequena") || { viento_max_kmh: 30, ola_max_m: 2.5 };
  const kayak = niveles.find((n) => n.id === "kayak") || { viento_max_kmh: 20, ola_max_m: 1.5 };
  const maxOla = datos?.reglas_por_modalidad?.[modalidad]?.oleaje?.max_seguro_m ?? (modalidad === "submarina" ? 1.5 : 2.5);
  const relV = respectoAlRumbo(h.vientoDir, rumboBarco), relO = respectoAlRumbo(h.dirOla, rumboBarco);
  if (Number.isFinite(ola) && ola > maxOla) avisos.push({ nivel: "no", texto: `ola de ${coma(ola)} m${relO ? ` ${relO}` : ""}: peligrosa` });
  else if (modalidad !== "costa" && Number.isFinite(ola) && ola > kayak.ola_max_m) avisos.push({ nivel: "ojo", texto: `ola de ${coma(ola)} m${relO ? ` ${relO}` : ""}: incómoda, no apta para kayak` });
  if (Number.isFinite(ola) && ola >= cfg.mar_corta.ola_m && Number.isFinite(h.periodo) && h.periodo < cfg.mar_corta.periodo_s) avisos.push({ nivel: ola > maxOla ? "no" : "ojo", texto: `mar corta y picada (${coma(ola)} m cada ${Math.round(h.periodo)} s)` });
  if (Number.isFinite(h.fondoAltura) && h.fondoAltura >= cfg.fondo_peligroso_m) avisos.push({ nivel: "no", texto: `mar de fondo de ${coma(h.fondoAltura)} m${Number.isFinite(h.fondoPeriodo) ? ` y ${Math.round(h.fondoPeriodo)} s` : ""}: rompientes en bajos y bocanas` });
  const vMax = modalidad === "costa" ? cfg.viento_fuerte_kmh : pequena.viento_max_kmh;
  if (Number.isFinite(h.viento) && h.viento > vMax) avisos.push({ nivel: "no", texto: `viento fuerte, ${Math.round(h.viento)} km/h del ${cardinal(h.vientoDir)}${relV ? ` (${relV})` : ""}` });
  else if (modalidad !== "costa" && Number.isFinite(h.viento) && h.viento > kayak.viento_max_kmh) avisos.push({ nivel: "ojo", texto: `viento de ${Math.round(h.viento)} km/h del ${cardinal(h.vientoDir)}${relV ? ` (${relV})` : ""}` });
  if (Number.isFinite(h.rachas) && h.rachas > cfg.rachas_fuertes_kmh) avisos.push({ nivel: "no", texto: `rachas de ${Math.round(h.rachas)} km/h` });
  else if (Number.isFinite(h.rachas) && h.rachas > cfg.rachas_precaucion_kmh) avisos.push({ nivel: "ojo", texto: `rachas de ${Math.round(h.rachas)} km/h` });
  return avisos;
}
// ¿Le llega el mar y el viento de esa hora? abrigadoDe: lista de rumbos
// (cardinales de 16) desde los que hay tierra cerca (candidatos).
const RUMBOS16 = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
export const rumbo16 = (g) => RUMBOS16[Math.round((((g % 360) + 360) % 360) / 22.5) % 16];
export function abrigoEnHora(abrigadoDe, h) {
  const set = new Set(abrigadoDe);
  const ola = Number.isFinite(h.dirOla) ? rumbo16(h.dirOla) : null, vto = Number.isFinite(h.vientoDir) ? rumbo16(h.vientoDir) : null;
  const partes = [];
  if (ola) partes.push(set.has(ola) ? `abrigado del mar del ${ola}` : `expuesto al mar del ${ola}`);
  if (vto) partes.push(set.has(vto) ? `abrigado del viento del ${vto}` : `expuesto al viento del ${vto}`);
  return partes.length ? { mar: ola ? set.has(ola) : null, viento: vto ? set.has(vto) : null, texto: partes.join(", ") } : null;
}
const peorNivel = (avisos) => (avisos.some((a) => a.nivel === "no") ? "no" : avisos.length ? "ojo" : "ok");
function unirAvisos(lista) {
  const m = new Map();
  for (const a of lista) if (!m.has(a.texto.replace(/\d+([,.]\d+)?/g, "#"))) m.set(a.texto.replace(/\d+([,.]\d+)?/g, "#"), a);
  return [...m.values()].sort((a, b) => (a.nivel === "no" ? 0 : 1) - (b.nivel === "no" ? 0 : 1)).slice(0, 4);
}

// Técnica o cebo típico (especies.json), en la modalidad.
export function tecnicaDe(especie, region, modalidad) {
  const cebos = VA.cebosParaRegion(especie, region, 3, modalidad);
  const partes = cebos.map((c) => (c.modalidad && !/^embarcaci/i.test(c.modalidad) ? `${c.modalidad}: ${c.nombre}` : c.nombre));
  const prof = VA.consejoProfundidad(especie, modalidad);
  return [partes.join(" · "), prof].filter(Boolean).join(" — ") || null;
}

// ---------------------------------------------------------------------------
// Núcleo: ventanas buenas de cada punto × modalidad × especie
// ---------------------------------------------------------------------------
// puntos: [{ id, slug?, nombre, tipo: "spot"|"mar", lat, lon, region?, zona?,
//   horasPor: { costa: [...], embarcacion: [...] } (serieHoraria),
//   fondo?: entrada de tipo-fondo.json, batimetria?: entrada de
//   profundidad-spots.json, turbidez?, caudalRio? }]
export function planificar({ datos, puntos = [], desde, hasta, modalidades = ["costa"], especies = null, perfil = null, zonas = [], matriz = [], cfg = CONFIG_PLAN, max = cfg.max_resultados, rumboBarco = null } = {}) {
  const resultados = [];
  const descartes = { habitat: 0, sin_horas: 0 };
  const quiere = especies?.length ? new Set(especies) : null;
  for (const p of puntos) {
    const zona = p.zona || zonaPorCoordenadas(p.lat, p.lon);
    const region = p.region || VA.regionPorCoordenadas(p.lat, p.lon);
    const zonasP = zonasCerca(p, zonas, cfg.zona_cerca_km);
    for (const modalidad of modalidades) {
      if (p.tipo === "mar" && modalidad !== "embarcacion") continue;
      const horas = p.horasPor?.[modalidad] || p.horas || [];
      const idx = horas.map((h, i) => [h, i]).filter(([h]) => h.hora >= desde.slice(0, 13) && h.hora < hasta.slice(0, 16)).map(([, i]) => i);
      if (!idx.length) { descartes.sin_horas++; continue; }
      const meses = [...new Set(idx.map((i) => Number(horas[i].hora.slice(5, 7))))];
      const fondo = p.fondo !== undefined ? contextoFondo(p.fondo, modalidad) : null;
      const batimetria = p.batimetria || (Number.isFinite(p.profundidad_m) ? { zona_m: p.profundidad_m } : null);
      const ctx = {
        lat: p.lat, lon: p.lon, zona, region, modalidad, fondo, batimetria,
        turbidez: modalidad === "embarcacion" ? null : p.turbidez || null, caudalRio: p.caudalRio || null,
        reglasModalidad: datos.reglas_por_modalidad, reglasExpertas: datos.reglas_expertas, b0: datos.indice?.b0_logodds ?? 0,
        soloIndices: new Set(idx),
      };
      const cand = new Map();
      for (const mes of meses) for (const e of VA.especiesDeTemporada(datos, region, mes, modalidad)) cand.set(e.id, e);
      for (const e of cand.values()) {
        if (quiere && !quiere.has(e.id)) continue;
        if (VA.topeHabitat(e, fondo, modalidad, region)) { descartes.habitat++; continue; }
        let res;
        try { res = VA.calcularVentana(e, datos.reglas_por_defecto, horas, ctx); } catch { continue; }
        // Tramos seguidos de horas ≥ umbral dentro del rango.
        let tramo = null;
        const cerrar = () => {
          if (!tramo) return;
          const hs = tramo.map((i) => ({ i, r: res[i], h: horas[i] }));
          const mejor = hs.reduce((a, b) => (b.r.puntuacion > a.r.puntuacion ? b : a));
          const media = Math.round(hs.reduce((s, x) => s + x.r.puntuacion, 0) / hs.length);
          const u = VA.paraUsuario(mejor.r.razones);
          const seg = unirAvisos([
            ...hs.flatMap((x) => seguridadHora(x.h, { modalidad, datos, rumboBarco, cfg })),
            ...hs.filter((x) => x.r.avisoOla).map((x) => ({ nivel: "no", texto: x.r.avisoOla.texto.replace(/^⚠️?\s*/, "") })),
          ]);
          let conf = confianza(matriz, { punto: { ...p, slug: p.slug || p.spot_cercano || null, region }, especie: e.id, modalidad, mes: Number(mejor.h.hora.slice(5, 7)), cond: { ola: mejor.h.ola, agua: mejor.h.tempAgua } });
          if (p.candidato) conf = conf.nivel === "modelo" ? { ...conf, texto: "potencial, por el fondo y la forma (sin capturas reales cerca todavía)" } : { ...conf, texto: `comprobado: ${conf.texto}` };
          const abrigo = p.abrigado_de ? abrigoEnHora(p.abrigado_de, mejor.h) : null;
          const afinidad = perfil ? (perfil.especies?.[e.id] || 0) * 6 + (perfil.modalidades?.[modalidad] || 0) * 2 : 0;
          const prohibida = zonasP.some((z) => z.dentro && z.tipo !== "spa" && z.tipo !== "parcial");
          const fin = horas[tramo[tramo.length - 1]].hora;
          const finH = `${String(Number(fin.slice(11, 13)) + 1).padStart(2, "0")}:00`;
          resultados.push({
            punto: { id: p.id, slug: p.slug || null, nombre: p.nombre, tipo: p.tipo || "spot", lat: p.lat, lon: p.lon, km: p.km ?? null, origen: p.origen || null, que: p.que || null },
            abrigo,
            modalidad, especie: { id: e.id, nombre: e.nombres?.es || e.id, emoji: e.emoji || "" },
            fecha: horas[tramo[0]].hora.slice(0, 10), desde: horas[tramo[0]].hora.slice(11, 16), hasta: finH === "24:00" ? "24:00" : finH,
            horas: tramo.length, mejor_hora: mejor.h.hora.slice(11, 16), nota: Math.round(mejor.r.puntuacion), media, nivel: nivelDe(mejor.r.puntuacion),
            franja: franjaDe(mejor.h.hora, p.lat, p.lon, zona),
            porque: u.motivos.filter((m) => m.sube).slice(0, 4).map((m) => m.texto),
            en_contra: u.motivos.filter((m) => !m.sube).slice(0, 2).map((m) => m.texto),
            condiciones: condicionesEnFrases(mejor.h, mejor.r, { lat: p.lat, lon: p.lon, zona, modalidad }),
            avisos: [...u.avisos.map((t) => ({ nivel: "ojo", texto: t.replace(/^⚠️?\s*/, "") })), ...seg],
            seguridad: peorNivel(seg),
            zonas: zonasP, prohibida,
            tecnica: tecnicaDe(e, region, modalidad),
            confianza: conf,
            freza: VA.estadoFreza(e, region, Number(mejor.h.hora.slice(5, 7)))?.enFreza ? "en freza: si lo pescas, devuélvelo" : null,
            orden: mejor.r.puntuacion * 0.6 + media * 0.4 + afinidad + (conf.nivel === "alta" ? 4 : conf.nivel === "media" ? 2 : 0)
              - (peorNivel(seg) === "no" ? 30 : 0) - (prohibida ? 100 : 0),
          });
          tramo = null;
        };
        const umbralDia = {};
        for (const i of idx) {
          const x = res[i];
          if (!x || !Number.isFinite(x.puntuacion)) continue;
          const d = horas[i].hora.slice(0, 10);
          umbralDia[d] = Math.max(umbralDia[d] ?? 0, x.puntuacion);
        }
        for (const d of Object.keys(umbralDia)) umbralDia[d] = Math.max(cfg.umbral_bueno, umbralDia[d] - (cfg.margen_dia ?? 100));
        for (const i of idx) {
          const x = res[i];
          const d = horas[i].hora.slice(0, 10);
          if (x && Number.isFinite(x.puntuacion) && x.puntuacion >= umbralDia[d]) {
            if (tramo && i === tramo[tramo.length - 1] + 1 && horas[tramo[0]].hora.slice(0, 10) === d) tramo.push(i); else { cerrar(); tramo = [i]; }
          } else cerrar();
        }
        cerrar();
      }
    }
  }
  resultados.sort((a, b) => b.orden - a.orden);
  // Una ventana por punto, especie y día en el top (la mejor).
  const vistos = new Set(), top = [], porEspecie = {};
  for (const r of resultados) {
    const k = `${r.punto.id}|${r.especie.id}|${r.modalidad}|${r.fecha}`;
    const ke = `${r.especie.id}|${r.fecha}`;
    if (vistos.has(k) || r.prohibida || (porEspecie[ke] || 0) >= (cfg.max_por_especie_dia ?? Infinity)) continue;
    vistos.add(k);
    porEspecie[ke] = (porEspecie[ke] || 0) + 1;
    top.push(r);
    if (top.length >= max) break;
  }
  return { version: VERSION_PLAN, desde, hasta, modalidades, total: resultados.length, resultados: top, grupos: agrupar(top, cfg), descartes };
}

const ORDEN_FRANJA = ["madrugada", "amanecer", "mañana", "mediodía", "tarde", "atardecer", "noche", "día"];
export function agrupar(resultados, cfg = CONFIG_PLAN) {
  const g = new Map();
  for (const r of resultados) {
    const k = `${r.fecha}|${r.franja}`;
    if (!g.has(k)) g.set(k, { fecha: r.fecha, franja: r.franja, titulo: tituloFranja(r.fecha, r.franja), items: [] });
    g.get(k).items.push(r);
  }
  return [...g.values()].sort((a, b) => a.fecha.localeCompare(b.fecha) || ORDEN_FRANJA.indexOf(a.franja) - ORDEN_FRANJA.indexOf(b.franja))
    .map((x) => ({ ...x, items: x.items.sort((a, b) => b.orden - a.orden).slice(0, cfg.max_por_franja) }));
}

// ---------------------------------------------------------------------------
// RUTA en barco
// ---------------------------------------------------------------------------
// Puntos de paso entre origen y destino: puertos y spots a menos de
// corredor_km de la línea, en orden, cada uno desplazado separacion_costa_mn
// hacia el mar (hacia el veril de 50 m más cercano; sin isóbatas, hacia el
// lado contrario a la tierra no se sabe: se queda en el punto). Rumbo
// aproximado bordeando la costa: no es cartografía náutica.
export function puntosDePaso({ origen, destino, puertos = [], spots = [], isobatas = [], cfg = CONFIG_PLAN }) {
  const ax = origen, bx = destino;
  const kmLat = 111.32, kmLon = 111.32 * Math.cos(((ax.lat + bx.lat) / 2) * Math.PI / 180);
  const vx = (bx.lon - ax.lon) * kmLon, vy = (bx.lat - ax.lat) * kmLat, L2 = vx * vx + vy * vy;
  const proyeccion = (p) => {
    const px = (p.lon - ax.lon) * kmLon, py = (p.lat - ax.lat) * kmLat;
    const t = L2 ? (px * vx + py * vy) / L2 : 0;
    const dx = px - t * vx, dy = py - t * vy;
    return { t, d: Math.hypot(dx, dy) };
  };
  const cand = [
    ...puertos.map((p) => ({ id: p.id, nombre: p.nombre, lat: p.lat, lon: p.lon, puerto: true })),
    ...spots.map((s) => ({ id: s.slug, slug: s.slug, nombre: s.nombre, lat: s.lat, lon: s.lon, puerto: false })),
  ].map((p) => ({ ...p, ...proyeccion(p) })).filter((p) => p.t > 0.01 && p.t < 0.99 && p.d <= cfg.corredor_km);
  // Spot y puerto del mismo sitio (< 2 km): uno solo, con las dos cosas.
  const unidos = [];
  for (const p of cand.sort((a, b) => a.t - b.t)) {
    const q = unidos.find((x) => distanciaKm(x, p) < 2);
    if (q) { q.puerto ||= p.puerto; q.slug ||= p.slug; if (p.puerto) q.nombre = p.nombre; } else unidos.push({ ...p });
  }
  const veril = (p) => {
    let mejor = null;
    for (const f of isobatas) {
      if (f.properties?.profundidad_m !== 50) continue;
      for (const l of f.geometry?.coordinates || []) for (const [lon, lat] of l) {
        const d = VA.distanciaKm(p.lat, p.lon, lat, lon);
        if (!mejor || d < mejor.d) mejor = { lat, lon, d };
      }
    }
    return mejor;
  };
  const alMar = (p) => {
    const v = veril(p);
    if (!v || v.d > 30) return { lat: p.lat, lon: p.lon };
    return desplazar(p, rumbo(p, v), Math.min(v.d, cfg.separacion_costa_mn * KM_POR_MN));
  };
  const lista = [
    { ...origen, puerto: true, extremo: "origen" },
    ...unidos,
    { ...destino, puerto: true, extremo: "destino" },
  ].map((p) => ({ ...p, mar: alMar(p) }));
  // Tramos de no más de tramo_max_mn: se parten los largos.
  const out = [lista[0]];
  for (let i = 1; i < lista.length; i++) {
    const a = out[out.length - 1], b = lista[i];
    const mn = distanciaKm(a.mar, b.mar) / KM_POR_MN;
    const n = Math.ceil(mn / cfg.tramo_max_mn);
    for (let k = 1; k < n; k++) {
      const f = k / n;
      const m = { lat: +(a.mar.lat + (b.mar.lat - a.mar.lat) * f).toFixed(4), lon: +(a.mar.lon + (b.mar.lon - a.mar.lon) * f).toFixed(4) };
      out.push({ id: `${a.id}-${b.id}-${k}`, nombre: `entre ${a.nombre} y ${b.nombre}`, lat: m.lat, lon: m.lon, mar: m, intermedio: true });
    }
    out.push(b);
  }
  return out;
}

// Pasada de la ruta a una hora de salida: hora de paso por cada punto y
// seguridad de cada tramo con las condiciones de su punto de llegada y de
// salida a la hora de paso (la peor de las dos).
// horasDe(id) -> serie horaria (serieHoraria con orilla: false) del punto.
export function pasada(puntos, salidaEtiqueta, { horasDe, datos, zona, velocidad = CONFIG_PLAN.velocidad_nudos, paradas = {}, cfg = CONFIG_PLAN }) {
  const ms0 = msDeEtiqueta(salidaEtiqueta, zona);
  const vMin = Math.max(1, velocidad - cfg.velocidad_margen), vMax = velocidad + cfg.velocidad_margen;
  // Tiempo acumulado (h) a cada velocidad: navegando + paradas.
  const t = { v: 0, lento: 0, rapido: 0 };
  let mn = 0;
  const hora = (h) => isoLocal(ms0 + h * 3600e3, zona);
  const pasos = [{ ...puntos[0], mn: 0, hora: salidaEtiqueta.slice(0, 16), hora_temprana: salidaEtiqueta.slice(0, 16), hora_tardia: salidaEtiqueta.slice(0, 16) }];
  const tramos = [];
  for (let i = 1; i < puntos.length; i++) {
    const a = puntos[i - 1], b = puntos[i];
    const d = distanciaKm(a.mar, b.mar) / KM_POR_MN;
    const rb = rumbo(a.mar, b.mar);
    const parada = paradas[a.id] || 0;
    t.v += parada; t.lento += parada; t.rapido += parada;
    const hA = hora(t.v);
    t.v += d / velocidad; t.lento += d / vMin; t.rapido += d / vMax;
    mn += d;
    const hB = hora(t.v);
    pasos.push({ ...b, mn: r1(mn), hora: hB, hora_temprana: hora(t.rapido), hora_tardia: hora(t.lento), parada_h: paradas[b.id] || 0 });
    const cond = (id, h) => (horasDe(id) || []).find((x) => x.hora === `${h.slice(0, 13)}:00`) || null;
    const ca = cond(a.id, hA), cb = cond(b.id, hB);
    const lista = [...(ca ? seguridadHora(ca, { modalidad: "embarcacion", datos, rumboBarco: rb, cfg }) : []), ...(cb ? seguridadHora(cb, { modalidad: "embarcacion", datos, rumboBarco: rb, cfg }) : [])];
    const c = cb || ca;
    const olaC = c?.olaMarAbierto ?? c?.ola;
    const relO = respectoAlRumbo(c?.dirOla, rb);
    // A 9 nudos o más, la mar de proa se nota mucho más que a 6 (Mikel).
    if (velocidad >= 9 && relO === "de proa" && Number.isFinite(olaC) && olaC >= cfg.proa_ola_m) {
      const extra = Math.round((d / 7 - d / velocidad) * 60);
      lista.push({ nivel: "ojo", texto: `mar de proa de ${coma(olaC)} m: a ${velocidad} nudos el barco pega; mejor 6-8 nudos (+${extra} min en este tramo)` });
    }
    const avisos = unirAvisos(lista);
    const sinDatos = !ca && !cb;
    tramos.push({
      de: a.nombre, a: b.nombre, mn: r1(d), rumbo: Math.round(rb), rumbo_texto: cardinal(rb), sale: hA.slice(11, 16), llega: hB.slice(11, 16), fecha: hB.slice(0, 10),
      llega_rango: [hora(t.rapido).slice(11, 16), hora(t.lento).slice(11, 16)],
      parada_antes_h: parada,
      ola: r1(olaC), periodo: c?.periodo != null ? Math.round(c.periodo) : null, ola_respecto: relO,
      fondo: r1(c?.fondoAltura), fondo_periodo: c?.fondoPeriodo != null ? Math.round(c.fondoPeriodo) : null,
      viento: c?.viento != null ? Math.round(c.viento) : null, viento_desde: cardinal(c?.vientoDir), viento_respecto: respectoAlRumbo(c?.vientoDir, rb),
      rachas: c?.rachas != null ? Math.round(c.rachas) : null,
      seguridad: sinDatos ? "sin_dato" : peorNivel(avisos), avisos,
      refugio: b.puerto && !b.extremo ? b.nombre : null,
    });
  }
  const llegada = pasos[pasos.length - 1].hora;
  const riesgo = tramos.reduce((s, x) => s + (x.seguridad === "no" ? 10 : x.seguridad === "ojo" ? 1 : x.seguridad === "sin_dato" ? 3 : 0), 0);
  return {
    salida: salidaEtiqueta.slice(0, 16), llegada, llegada_rango: [pasos[pasos.length - 1].hora_temprana.slice(11, 16), pasos[pasos.length - 1].hora_tardia.slice(11, 16)],
    velocidad, mn: r1(mn), horas: r1(t.v), horas_parado: r1(Object.values(paradas).reduce((s, x) => s + x, 0)),
    pasos, tramos, riesgo, seguridad: tramos.some((x) => x.seguridad === "no") ? "no" : tramos.some((x) => x.seguridad === "ojo") ? "ojo" : "ok",
  };
}

// Horas de parada según la técnica de la ventana (CONFIG_PLAN.parada_horas).
export function horasDeParada(r, cfg = CONFIG_PLAN, fija = null) {
  if (Number.isFinite(fija)) return fija;
  const t = String(r?.tecnica || "").toLowerCase();
  const ph = cfg.parada_horas;
  if (/curric/.test(t)) return ph["curricán"];
  if (/jig/.test(t)) return ph.jigging;
  if (/potera|eging|chipir|calamar/.test(t) || /calamar|chipir/.test(r?.especie?.id || "")) return ph.chipiron;
  if (/fondo/.test(t)) return ph.fondo;
  return ph.defecto;
}

// Sin hora dada: la mejor salida del día entre `primera` y `ultima` (en
// punto), la de menos riesgo; a igualdad, la que llega con luz y antes.
export function mejorSalida(puntos, fecha, { horasDe, datos, zona, velocidad, paradas = {}, primera = 6, ultima = 15, cfg = CONFIG_PLAN }) {
  const opciones = [];
  for (let h = primera; h <= ultima; h++) {
    const p = pasada(puntos, `${fecha}T${String(h).padStart(2, "0")}:00`, { horasDe, datos, zona, velocidad, paradas, cfg });
    const sol = VA.solDelDia(fecha, puntos[0].lat, puntos[0].lon);
    const llegaDeNoche = sol ? msDeEtiqueta(p.llegada, zona) > sol.anochecer : false;
    const saleDeNoche = sol ? msDeEtiqueta(p.salida, zona) < sol.amanecer - 1800e3 : false;
    opciones.push({ ...p, nocturna: llegaDeNoche || saleDeNoche, puntuacion: p.riesgo * 10 + (llegaDeNoche ? 5 : 0) + (saleDeNoche ? 2 : 0) + h * 0.01 });
  }
  opciones.sort((a, b) => a.puntuacion - b.puntuacion);
  return { mejor: opciones[0] || null, opciones };
}

// Paradas de pesca en el camino, en orden: se recorre la ruta y en cada
// punto de paso se mira si alguno de sus puntos de pesca (el spot del paso,
// desde el barco, y los candidatos más cercanos, campo `paso`) tiene una
// ventana buena que EMPIECE durante la parada (de la hora de paso a la hora
// de paso + la parada; no se espera horas). Se para si cabe (máximo `max`
// paradas y llegar al destino antes del anochecer con lo que queda) y las
// horas siguientes se recalculan con esa parada.
export function paradasEnRuta(pasos, salida, { horasDe, datos, zona, velocidad, puntosPesca, matriz = [], zonas = [], perfil = null, especies = null, cfg = CONFIG_PLAN, max = 4, horasParada = null, limiteLlegada = null }) {
  const paradas = [], horas = {};
  let p = pasada(pasos, salida, { horasDe, datos, zona, velocidad, paradas: horas, cfg });
  const limite = limiteLlegada ?? (() => { const sol = VA.solDelDia(p.llegada.slice(0, 10), pasos[pasos.length - 1].lat, pasos[pasos.length - 1].lon); return sol ? sol.anochecer : Infinity; })();
  for (let k = 1; k < pasos.length - 1 && paradas.length < max; k++) {
    const paso = p.pasos[k];
    if (paso.intermedio) continue;
    const pts = puntosPesca.filter((x) => x.paso === paso.id);
    if (!pts.length) continue;
    const dur = Number.isFinite(horasParada) ? horasParada : cfg.parada_horas.defecto;
    const hasta = isoLocal(Date.parse(`${paso.hora}:00Z`) + dur * 3600e3, "UTC");
    const plan = planificar({ datos, puntos: pts, desde: paso.hora, hasta, modalidades: ["embarcacion"], especies, perfil, zonas, matriz, cfg, max: 1 });
    const r = plan.resultados.find((x) => x.seguridad !== "no" && x.nota >= cfg.parada_min_nota);
    if (!r) continue;
    const ultima = paradas[paradas.length - 1];
    if (ultima && distanciaKm(ultima.punto, r.punto) / KM_POR_MN < cfg.parada_separacion_mn) continue;
    const h = horasDeParada(r, cfg, horasParada);
    const prueba = pasada(pasos, salida, { horasDe, datos, zona, velocidad, paradas: { ...horas, [paso.id]: h }, cfg });
    if (msDeEtiqueta(prueba.llegada, zona) > limite) continue;
    horas[paso.id] = h;
    p = prueba;
    paradas.push({ ...r, paso: paso.nombre, paso_id: paso.id, hora_paso: paso.hora.slice(11, 16), parada_h: h });
  }
  return { p, paradas, horas };
}

// ---------------------------------------------------------------------------
// Texto en castellano (CLI y copia del admin)
// ---------------------------------------------------------------------------
export const NO_SUSTITUYE = "Orientativo: NO sustituye a la previsión oficial de navegación (AEMET, aviso costero de Euskalmet, Salvamento Marítimo; canal 16 VHF). Consulta también la Capitanía antes de salir.";
const SIMBOLO = { ok: "✅", ojo: "⚠️", no: "⛔", sin_dato: "❔" };
const NOMBRE_MOD = { costa: "desde costa", embarcacion: "en barco", submarina: "submarina" };

export function textoResultado(r) {
  const l = [];
  l.push(`${r.especie.emoji ? `${r.especie.emoji} ` : ""}${r.especie.nombre} ${NOMBRE_MOD[r.modalidad] || r.modalidad} en ${r.punto.nombre}${Number.isFinite(r.punto.km) ? ` (${coma(r.punto.km)} km)` : ""}: de ${r.desde} a ${r.hasta}, nota ${r.nota} (${r.nivel}${r.horas > 1 ? `, media ${r.media}` : ""}).`);
  if (r.punto.que) l.push(`   Qué es: ${r.punto.que}.`);
  if (r.abrigo) l.push(`   ${r.abrigo.texto[0].toUpperCase()}${r.abrigo.texto.slice(1)}.`);
  if (r.porque.length) l.push(`   Por qué: ${r.porque.join("; ")}.`);
  if (r.condiciones.length) l.push(`   Condiciones a las ${r.mejor_hora}: ${r.condiciones.join(", ")}.`);
  if (r.en_contra.length) l.push(`   En contra: ${r.en_contra.join("; ")}.`);
  if (r.tecnica) l.push(`   Técnica / cebo: ${r.tecnica}.`);
  if (r.freza) l.push(`   ${r.freza}.`);
  for (const a of r.avisos) l.push(`   ${a.nivel === "no" ? "⛔" : "⚠️"} ${a.texto}.`);
  for (const z of r.zonas) l.push(`   🚫 ${z.dentro ? "Dentro de" : `A ${coma(z.km)} km de`} ${z.nombre}${z.regla ? `: ${z.regla}` : ""}`);
  l.push(`   Confianza: ${r.confianza.texto}.`);
  return l.join("\n");
}

export function textoPlan(plan, { lugar = "", vacio = "No hay ninguna ventana «buena» (60 o más) en ese rango." } = {}) {
  const l = [];
  l.push(`🧭 Planificador${lugar ? ` — ${lugar}` : ""} (${plan.desde.replace("T", " ")} → ${plan.hasta.replace("T", " ")}, ${plan.modalidades.map((m) => NOMBRE_MOD[m] || m).join(", ")})`);
  if (!plan.grupos.length) l.push(vacio);
  for (const g of plan.grupos) {
    l.push("", `${g.titulo}:`);
    for (const r of g.items) l.push(`• ${textoResultado(r)}`);
  }
  return l.join("\n");
}

export function textoTramos(p) {
  const l = [];
  for (const t of p.tramos) {
    const det = [
      t.ola != null ? `ola ${coma(t.ola)} m${t.periodo ? `/${t.periodo} s` : ""}${t.ola_respecto ? ` ${t.ola_respecto}` : ""}` : null,
      t.fondo != null && t.fondo >= 0.5 ? `mar de fondo ${coma(t.fondo)} m${t.fondo_periodo ? `/${t.fondo_periodo} s` : ""}` : null,
      t.viento != null ? `viento ${t.viento} km/h del ${t.viento_desde}${t.viento_respecto ? ` (${t.viento_respecto})` : ""}` : null,
      t.rachas != null ? `rachas ${t.rachas} km/h` : "rachas sin dato",
    ].filter(Boolean).join(", ");
    const parada = t.parada_antes_h ? `  🎣 parada de pesca en ${t.de}: ${coma(t.parada_antes_h)} h\n` : "";
    l.push(`${parada}  ${SIMBOLO[t.seguridad]} ${t.de} → ${t.a}: sale ${t.sale}, paso hacia las ${t.llega} (entre ${t.llega_rango[0]} y ${t.llega_rango[1]}), ${coma(t.mn)} mn rumbo ${t.rumbo_texto}. ${det}.${t.avisos.length ? ` ${t.avisos.map((a) => a.texto).join("; ")}.` : ""}${t.refugio ? ` ⚓ refugio: ${t.refugio}.` : ""}`);
    // Radar HF (2026-12-08): lo MEDIDO hace poco junto al tramo; la previsión
    // sigue siendo la del modelo.
    if (t.corriente_radar?.texto) l.push(`      〰 ${t.corriente_radar.texto}.`);
  }
  return l.join("\n");
}

// Normativa que tiene la app de una especie (especies.json): talla mínima,
// vedas y normas de la modalidad. Cupos: la app no los tiene. Nunca se
// inventa: sin dato verificado, «normativa sin verificar: compruébala».
export function normativaEspecie(e, region, { euskadi = false, modalidad = "embarcacion", mes = null } = {}) {
  const out = [];
  let dudas = false;
  const tallas = VA.tallasParaRegion(e, region, euskadi);
  if (tallas.length) {
    const t = tallas[0];
    out.push(`talla mínima ${t.valor_cm} cm (${t.ambito_corto || t.jurisdiccion})`);
    if (t.nota) { out.push(`ojo: ${t.nota}`); if (/discrepancia|pendiente|por resolver/i.test(t.nota)) dudas = true; }
  } else { out.push("talla mínima: sin dato verificado en la app"); dudas = true; }
  const veda = mes ? VA.vedaActiva(e, region, mes) : null;
  if (veda) out.push(`EN VEDA este mes${veda.texto ? `: ${veda.texto}` : ""}`);
  for (const n of e.modalidades?.[modalidad]?.normativa || []) out.push(n.texto);
  out.push("cupo: la app no tiene el dato");
  if (dudas) out.push("normativa sin verificar del todo: compruébala antes de salir");
  return out;
}

// «Lo que se comenta (sin comprobar)»: especies que alguien dice que entran.
// Dónde tendría sentido buscarlas según el motor y el tipo de sitio, con qué
// técnica, la mejor hora de cada día y la normativa de la app.
const DONDE_COMENTARIO = {
  jurel: { tipos: ["cala", "punta", "boca", "spot"], texto: "en calas y abrigos cerca de la costa, a media agua o junto al fondo" },
  besugo: { tipos: ["cantil", "flota"], texto: "en fondos de roca y veriles más profundos (la app no tiene mapa de fondos de roca mar adentro: se usan cantiles y veriles)" },
};
export function loQueSeComenta({ datos, ids, puntos, dias, region, euskadi = false, zonas = [], matriz = [] }) {
  const out = [];
  for (const id of ids) {
    const e = datos.especies.find((x) => x.id === id);
    if (!e) { out.push({ id, falta: true, texto: `${id}: no está en especies.json; no se puede calcular nada ni dar normativa` }); continue; }
    const donde = DONDE_COMENTARIO[id] || { tipos: null, texto: "donde el motor la ve mejor" };
    const pts = puntos.filter((p) => !donde.tipos || donde.tipos.includes(p.tipoCandidato || p.tipo));
    const porDia = dias.map((d) => {
      const pl = planificar({ datos, puntos: pts, desde: `${d}T00:00`, hasta: `${d}T23:59`, modalidades: ["embarcacion"], especies: [id], zonas, matriz, cfg: { ...CONFIG_PLAN, umbral_bueno: 0 }, max: 1 });
      return { fecha: d, mejor: pl.resultados[0] || null };
    });
    const mes = Number(dias[0]?.slice(5, 7)) || null;
    out.push({
      id, nombre: e.nombres?.es || id, donde: donde.texto, tecnica: tecnicaDe(e, region, "embarcacion"),
      de_temporada: mes ? VA.especiesDeTemporada(datos, region, mes, "embarcacion").some((x) => x.id === id) : null,
      presencia_verificada: e.presencia?.[region]?.verificado === true,
      dias: porDia, normativa: normativaEspecie(e, region, { euskadi, mes }),
    });
  }
  return out;
}

// Actividad de barcos profesionales vista por AIS en el corredor (sin
// identificar barcos: solo celdas con 3 barcos o más, flota_zonas_dia).
export function flotaEnRuta(flota, pasos, km = 8) {
  const pts = pasos.map((p) => p.mar || p);
  const cerca = (flota || []).filter((c) => (!c.clase || c.clase === "todas") && pts.some((p) => VA.distanciaKm(p.lat, p.lon, Number(c.celda_lat), Number(c.celda_lon)) <= km));
  if (!cerca.length) return { celdas: 0, texto: "Actividad de barcos profesionales vista por AIS: ninguna celda con 3 barcos o más cerca de la ruta en los últimos 14 días." };
  const dias = [...new Set(cerca.map((c) => c.dia))].sort();
  return { celdas: cerca.length, ultimo: dias[dias.length - 1], texto: `Actividad de barcos profesionales vista por AIS: ${cerca.length} celda${cerca.length === 1 ? "" : "s"} con 3 barcos o más cerca de la ruta en los últimos 14 días (último día: ${dias[dias.length - 1]}).` };
}
export const SIN_LONJA_VASCA = "Lonjas: en la costa vasca no hay datos diarios públicos de primera venta (solo la estadística anual del Gobierno Vasco), así que no hay cruce lonja→especie como en Galicia.";

// Ruta completa (ida y vuelta) en orden cronológico.
export function textoRuta(ruta) {
  const l = [];
  const { ida, vuelta } = ruta;
  const tramosMal = [...(ida?.tramos || []), ...(vuelta?.tramos || [])].filter((t) => t.seguridad === "no");
  const avisosTop = [...new Set(tramosMal.map((t) => `${tituloDia(t.fecha)} ${t.sale}-${t.llega}, ${t.de} → ${t.a}: ${t.avisos.filter((a) => a.nivel === "no").map((a) => a.texto).join("; ")}`))];
  l.push(`🚤 Ruta ${ruta.origen.nombre} → ${ruta.destino.nombre}${vuelta ? " y vuelta" : ""}, tránsito a ${ruta.velocidad} nudos (horas de paso entre ${ruta.velocidad - CONFIG_PLAN.velocidad_margen} y ${ruta.velocidad + CONFIG_PLAN.velocidad_margen})`);
  l.push("", "RESUMEN");
  for (const x of ruta.resumen) l.push(`  ${x}`);
  l.push("", "AVISOS DE SEGURIDAD");
  if (avisosTop.length) for (const a of avisosTop.slice(0, 8)) l.push(`  ⛔ ${a}`);
  else l.push("  Ningún tramo marcado como no recomendable con la previsión de hoy.");
  const ojos = [...new Set([...(ida?.tramos || []), ...(vuelta?.tramos || [])].flatMap((t) => t.avisos.filter((a) => a.nivel === "ojo").map((a) => a.texto.replace(/\d+([,.]\d+)?/g, "#"))))];
  if (ojos.length) l.push(`  ⚠️ Con precaución en algún tramo: ${ojos.length} tipo${ojos.length === 1 ? "" : "s"} de aviso (detalle tramo a tramo).`);
  if (ruta.nota_paradas) l.push(`  ⚠️ ${ruta.nota_paradas}`);
  if (ruta.sin_rachas) l.push("  ❔ Rachas: sin dato en la previsión (ECMWF Open Data no disponible ahora); míralas en el aviso costero.");
  l.push(`  ${NO_SUSTITUYE}`);
  const bloque = (titulo, p, paradas, nota, planB) => {
    if (!p) return;
    l.push("", titulo);
    if (nota) l.push(`  ${nota}`);
    l.push(`  Salida de ${p.pasos[0].nombre} a las ${p.salida.slice(11, 16)} · ${coma(p.mn)} mn · llegada a ${p.pasos[p.pasos.length - 1].nombre} hacia las ${p.llegada.slice(11, 16)} (entre ${p.llegada_rango[0]} y ${p.llegada_rango[1]}; ${coma(p.horas - p.horas_parado)} h navegando${p.horas_parado ? ` + ${coma(p.horas_parado)} h de paradas` : ""}).`);
    l.push("  Tramo a tramo:");
    l.push(textoTramos(p));
    const refugios = p.tramos.filter((t) => t.refugio).map((t) => t.refugio);
    if (refugios.length) l.push(`  ⚓ Puertos de refugio en el camino: ${refugios.join(", ")}.`);
    l.push("  Paradas de pesca sugeridas (en el orden del camino):");
    if (!paradas.length) l.push("    Ninguna parada con ventana «buena» (60 o más) al paso.");
    paradas.forEach((r, k) => l.push(`    ${k + 1}. Al pasar por ${r.paso} (${r.hora_paso}), ${coma(r.parada_h)} h: ${textoResultado(r).replace(/\n/g, "\n    ")}`));
    if (planB?.length) {
      l.push(`  Plan B con mal tiempo (abrigos del mar del ${planB[0].mar_del}):`);
      for (const c of planB) l.push(`    • ${c.nombre} (${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}): ${c.que}.${c.mejor ? ` Lo mejor: ${c.mejor.especie.nombre.toLowerCase()} de ${c.mejor.desde} a ${c.mejor.hasta}, nota ${c.mejor.nota}.` : ""}`);
    }
  };
  bloque(`${tituloDia(ida.salida.slice(0, 10)).toUpperCase()} — IDA`, ida, ruta.paradas_ida || [], ruta.nota_ida, ruta.plan_b?.ida);
  if (ruta.plan_destino) {
    l.push(`  En ${ruta.destino.nombre} después de llegar:`);
    if (!ruta.plan_destino.grupos.length) l.push("    Ninguna ventana «buena» (60 o más).");
    for (const g of ruta.plan_destino.grupos) {
      l.push(`    ${g.titulo}:`);
      for (const r of g.items) l.push(`    • ${textoResultado(r).replace(/\n/g, "\n    ")}`);
    }
  }
  if (vuelta) bloque(`${tituloDia(vuelta.salida.slice(0, 10)).toUpperCase()} — VUELTA`, vuelta, ruta.paradas_vuelta || [], ruta.nota_vuelta, ruta.plan_b?.vuelta);
  if (ruta.comentarios?.length) {
    l.push("", "LO QUE SE COMENTA (SIN COMPROBAR)");
    for (const c of ruta.comentarios) {
      if (c.falta) { l.push(`  • ${c.texto}.`); continue; }
      l.push(`  • ${c.nombre}: tendría sentido ${c.donde}.${c.de_temporada === false ? " Según la app NO es de temporada este mes." : ""}${c.presencia_verificada ? "" : " Presencia en la zona sin verificar en la app."}`);
      if (c.tecnica) l.push(`    Técnica de barco: ${c.tecnica}.`);
      for (const d of c.dias) l.push(`    ${tituloDia(d.fecha)}: ${d.mejor ? `mejor en ${d.mejor.punto.nombre}, de ${d.mejor.desde} a ${d.mejor.hasta}, nota ${d.mejor.nota} (${d.mejor.nivel})` : "sin cálculo (sin previsión o fuera de temporada)"}.`);
      l.push(`    Normativa (app): ${c.normativa.join("; ")}.`);
    }
  }
  l.push("", "PUNTOS CANDIDATOS DEL CAMINO");
  for (const c of ruta.candidatos || []) l.push(`  · ${c.nombre} (${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}): ${c.que}.`);
  for (const c of ruta.excluidos || []) l.push(`  🚫 Excluido: ${c.nombre}: ${c.motivo}.`);
  if (ruta.limites?.length) l.push(`  Límites de los datos: ${ruta.limites.join("; ")}.`);
  if (ruta.flota) l.push("", ruta.flota.texto);
  l.push(SIN_LONJA_VASCA);
  l.push(`Previsión: MET Norway (CC BY 4.0), rachas de ECMWF Open Data (CC BY 4.0) y E.U. Copernicus Marine Service vía la app; batimetría EMODnet (CC BY 4.0); costa OpenStreetMap (ODbL)${ruta.radar_atribucion ? `; ${ruta.radar_atribucion}` : ""}. ${ruta.llamadas_meteo} consultas a /meteo.`);
  return l.join("\n");
}

// Resumen de 3 líneas de una ruta.
export function resumenRuta({ ida, vuelta, paradasIda = [], paradasVuelta = [], planDestino = null }) {
  const est = (p) => (p.seguridad === "no" ? "con tramos NO recomendables" : p.seguridad === "ojo" ? "navegable con precaución" : "sin avisos");
  const l = [`Ida ${tituloDia(ida.salida.slice(0, 10)).toLowerCase()}: salir a las ${ida.salida.slice(11, 16)}, llegar hacia las ${ida.llegada.slice(11, 16)} (${coma(ida.mn)} mn${paradasIda.length ? `, ${paradasIda.length} parada${paradasIda.length === 1 ? "" : "s"}` : ""}), ${est(ida)}.`];
  if (vuelta) l.push(`Vuelta ${tituloDia(vuelta.salida.slice(0, 10)).toLowerCase()}: salir a las ${vuelta.salida.slice(11, 16)}, llegar hacia las ${vuelta.llegada.slice(11, 16)}${paradasVuelta.length ? ` (${paradasVuelta.length} parada${paradasVuelta.length === 1 ? "" : "s"})` : ""}, ${est(vuelta)}.`);
  const mejores = [...paradasIda, ...paradasVuelta, ...(planDestino?.resultados || [])].sort((a, b) => b.orden - a.orden).slice(0, 2);
  l.push(mejores.length ? `Lo mejor para pescar: ${mejores.map((r) => `${r.especie.nombre.toLowerCase()} en ${r.punto.nombre} (${tituloDia(r.fecha).toLowerCase()} ${r.desde}-${r.hasta}, nota ${r.nota})`).join("; ")}.` : "No sale ninguna ventana «buena» (60 o más) en la ruta ni en destino.");
  return l;
}

// GeoJSON de la ruta (para otra app o un plotter): tramos coloreados por
// seguridad, paradas numeradas, candidatos, plan B, refugios y excluidos.
// Coordenadas de candidatos a 0,01°: guía, no punto exacto.
export const COLOR_SEGURIDAD = { ok: "#2E9E4F", ojo: "#E0A100", no: "#D0342C", sin_dato: "#8A94A6" };
export function geojsonRuta(ruta) {
  const f = [];
  const tramos = (p, sentido) => p?.tramos.forEach((t, i) => {
    const a = p.pasos[i].mar || p.pasos[i], b = p.pasos[i + 1].mar || p.pasos[i + 1];
    f.push({ type: "Feature", geometry: { type: "LineString", coordinates: [[a.lon, a.lat], [b.lon, b.lat]] }, properties: { tipo: "tramo", sentido, de: t.de, a: t.a, fecha: t.fecha, sale: t.sale, llega: t.llega, llega_rango: t.llega_rango, seguridad: t.seguridad, color: COLOR_SEGURIDAD[t.seguridad], avisos: t.avisos.map((x) => x.texto), ola: t.ola, viento: t.viento, rachas: t.rachas } });
  });
  tramos(ruta.ida, "ida");
  tramos(ruta.vuelta, "vuelta");
  const parada = (r, n, sentido) => f.push({ type: "Feature", geometry: { type: "Point", coordinates: [+r.punto.lon.toFixed(2), +r.punto.lat.toFixed(2)] }, properties: { tipo: "parada", sentido, numero: n, nombre: r.punto.nombre, que: r.punto.que, especie: r.especie.nombre, emoji: r.especie.emoji, tecnica: r.tecnica, fecha: r.fecha, desde: r.desde, hasta: r.hasta, nota: r.nota, nivel: r.nivel, confianza: r.confianza.texto, parada_h: r.parada_h } });
  (ruta.paradas_ida || []).forEach((r, k) => parada(r, k + 1, "ida"));
  (ruta.paradas_vuelta || []).forEach((r, k) => parada(r, k + 1, "vuelta"));
  const elegidos = new Set([...(ruta.paradas_ida || []), ...(ruta.paradas_vuelta || [])].map((r) => r.punto.id));
  const enB = new Set([...(ruta.plan_b?.ida || []), ...(ruta.plan_b?.vuelta || [])].map((c) => c.id));
  for (const c of ruta.candidatos || []) {
    if (elegidos.has(c.id)) continue;
    f.push({ type: "Feature", geometry: { type: "Point", coordinates: [c.lon, c.lat] }, properties: { tipo: enB.has(c.id) ? "plan_b" : "candidato", nombre: c.nombre, que: c.que } });
  }
  for (const c of ruta.excluidos || []) f.push({ type: "Feature", geometry: { type: "Point", coordinates: [c.lon, c.lat] }, properties: { tipo: "excluido", nombre: c.nombre, motivo: c.motivo } });
  const refugios = new Map();
  for (const p of [...(ruta.ida?.pasos || []), ...(ruta.vuelta?.pasos || [])]) if (p.puerto) refugios.set(p.nombre, p);
  for (const [nombre, p] of refugios) f.push({ type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] }, properties: { tipo: "refugio", nombre } });
  return { type: "FeatureCollection", properties: { origen: ruta.origen.nombre, destino: ruta.destino.nombre, velocidad_nudos: ruta.velocidad, aviso: NO_SUSTITUYE }, features: f };
}

export const regionDe = (p) => VA.regionPorCoordenadas(p.lat, p.lon);
export const enEuskadi = (p) => VA.enEuskadi(p.lat, p.lon);
export const solDe = (fecha, p) => VA.solDelDia(fecha, p.lat, p.lon);
