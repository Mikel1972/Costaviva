// scripts/temporal/grabador/lib.mjs
// Grabador del temporal (2026-12-17, TEMPORAL: se quita después del 21/12;
// CLAUDE.md «Grabador del temporal»). Lógica pura, sin red, para
// test/grabador-temporal.test.js. La usan grabar.mjs y fotogramas.mjs.
//
// Qué se guarda y por qué: medidas reales (boyas, estaciones) y lo que
// decía NUESTRA previsión en los mismos puntos y a la misma hora, para
// montar el lunes 21/12 el reel «previsión frente a realidad».

// Fin de la grabación: a partir de aquí el workflow no hace nada.
export const FIN_GRABACION = Date.parse("2026-12-22T00:00:00Z");
// Ventana de la previsión completa que se guarda (lo que predijimos).
export const VENTANA_PREVISION = { desde: Date.parse("2026-12-17T00:00:00Z"), hasta: FIN_GRABACION };
// Cada cuánto se guarda una previsión COMPLETA (además de la inicial).
export const HORAS_ENTRE_PREVISIONES = 6;
export const MINUTOS_PASADA = 30;

export const dentroDeVentana = (ahora = Date.now()) => ahora < FIN_GRABACION;

// Franja de 30 min (ISO) de una hora: la clave de cada pasada.
export function franja(ahora = Date.now()) {
  const ms = MINUTOS_PASADA * 60e3;
  return new Date(Math.floor(ahora / ms) * ms).toISOString().replace(".000Z", "Z");
}

// Puntos donde se compara: posición de cada boya (index_latest.txt de
// Copernicus del 2026-12-17; Nazaré, la de prevision.js). `copernicus` =
// id en boyas.py; sin él, la boya llega por /prevision.
export const PUNTOS = [
  { id: "PasaiaII-coast-buoy", nombre: "Pasaia II", lat: 43.3629, lon: -1.8889 },
  { id: "Donostia-buoy", nombre: "Donostia (exterior)", lat: 43.57, lon: -2.002 },
  { id: "Bilbao-coast-buoy", nombre: "Bilbao II", lat: 43.4, lon: -3.13 },
  { id: "6200024", nombre: "Bilbao-Vizcaya", lat: 43.6477, lon: -3.0321 },
  { id: "Gijon-coast-buoy", nombre: "Gijón", lat: 43.62, lon: -5.66 },
  { id: "6200025", nombre: "Cabo de Peñas", lat: 43.7583, lon: -6.1655 },
  { id: "6200082", nombre: "Estaca de Bares", lat: 44.1337, lon: -7.6537 },
  { id: "6201070", nombre: "Langosteira (A Coruña)", lat: 43.35, lon: -8.55 },
  { id: "6200083", nombre: "Villano-Sisargas", lat: 43.4965, lon: -9.211 },
  { id: "6200084", nombre: "Cabo Silleiro", lat: 42.1206, lon: -9.4293 },
  { id: "Leixoes-coast-buoy", nombre: "Leixões", lat: 41.3167, lon: -8.9833 },
  { id: "PT-nazare-costeira", nombre: "Nazaré", lat: 39.56, lon: -9.21 },
  { id: "Sines-coast-buoy", nombre: "Sines", lat: 37.9211, lon: -8.9289 },
  { id: "Faro-coast-buoy", nombre: "Faro", lat: 36.9047, lon: -7.8983 },
  { id: "6200085", nombre: "Golfo de Cádiz", lat: 36.489, lon: -6.9629 },
];

// Estaciones de AEMET de la costa atlántica y cantábrica (ESTACIONES_AEMET
// de functions/prevision.js; /prevision las sirve en `estacionesAemet`).
export const ESTACIONES = ["1014A", "1082", "1109X", "1212E", "1249X", "1387", "1428", "1495", "4642E", "5960"];

export const VARIABLES_MARINE = ["wave_height", "wave_period", "wave_direction", "swell_wave_peak_period", "ocean_current_velocity", "ocean_current_direction"];
export const VARIABLES_FORECAST = ["wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "pressure_msl"];
// Nombre corto en lo guardado.
export const CORTO = {
  wave_height: "ola", wave_period: "periodo", wave_direction: "dir_ola", swell_wave_peak_period: "periodo_pico_fondo",
  ocean_current_velocity: "corriente_kmh", ocean_current_direction: "corriente_dir",
  wind_speed_10m: "viento_kmh", wind_direction_10m: "viento_dir", wind_gusts_10m: "racha_kmh", pressure_msl: "presion",
};

export const urlMarine = (base, p) => `${base}/meteo/marine?latitude=${p.lat}&longitude=${p.lon}&hourly=${VARIABLES_MARINE.join(",")}&forecast_days=5`;
export const urlForecast = (base, p) => `${base}/meteo/forecast?latitude=${p.lat}&longitude=${p.lon}&hourly=${VARIABLES_FORECAST.join(",")}&forecast_days=5`;

const num = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const kmh = (ms) => (Number.isFinite(ms) ? Number((ms * 3.6).toFixed(1)) : null);
// /meteo devuelve horas UTC sin zona ("2026-12-17T21:00").
const horaUtc = (t) => Date.parse(/Z$|[+-]\d\d:\d\d$/.test(t) ? t : `${t}Z`);

// Lecturas de boya planas desde la salida de boyas.py. Cada fila lleva lo
// que midió ese instante (ola o viento/presión, a veces las dos cosas).
export function lecturasBoyas(raw) {
  const out = [];
  for (const [id, b] of Object.entries(raw || {})) {
    if (id.startsWith("_") || !b || !Array.isArray(b.filas)) continue;
    for (const f of b.filas) {
      if (!f.hora) continue;
      const l = { boya: id, nombre: b.nombre, hora: f.hora };
      for (const [k, v] of Object.entries(f)) if (k !== "hora" && Number.isFinite(v)) l[k] = v;
      if (Number.isFinite(f.viento_ms)) l.viento_kmh = kmh(f.viento_ms);
      if (Number.isFinite(f.racha_ms)) l.racha_kmh = kmh(f.racha_ms);
      if (Number.isFinite(f.corriente_ms)) l.corriente_kmh = kmh(f.corriente_ms);
      out.push(l);
    }
  }
  return out;
}

// Nazaré (MONICAN, Instituto Hidrográfico) llega ya leída en /prevision.
export function lecturaNazare(boyasPrevision) {
  const b = (boyasPrevision || []).find((x) => x && x.codigo === "PT-nazare-costeira");
  if (!b || b.error || !Number.isFinite(b.alturaSignificativa) || !b.actualizado) return null;
  const grados = /(\d+)°/.exec(String(b.dirOla || ""));
  const l = { boya: b.codigo, nombre: b.nombre, hora: b.actualizado, hs: b.alturaSignificativa };
  if (Number.isFinite(b.periodoPico)) l.tp = b.periodoPico;
  if (grados) l.dir = Number(grados[1]);
  if (Number.isFinite(b.tempAgua)) l.t_agua = b.tempAgua;
  return l;
}

// AEMET: vv y vmax en m/s, presiones en hPa.
export function lecturasEstaciones(estacionesAemet, nombres = {}, ids = ESTACIONES) {
  const out = [];
  if (!estacionesAemet || typeof estacionesAemet !== "object") return out;
  for (const id of ids) {
    const e = estacionesAemet[id];
    if (!e || !e.actualizado) continue;
    const hora = new Date(Date.parse(String(e.actualizado).replace(/([+-]\d\d)(\d\d)$/, "$1:$2"))).toISOString().replace(".000Z", "Z");
    out.push({
      estacion: id, nombre: nombres[id] || id, hora,
      viento_kmh: kmh(e.vv), racha_kmh: kmh(e.vmax), viento_dir: Number.isFinite(e.dv) ? e.dv : null,
      presion: Number.isFinite(e.pres) ? e.pres : null, presion_mar: Number.isFinite(e.presNmar) ? e.presNmar : null,
      t_aire: Number.isFinite(e.ta) ? e.ta : null, lluvia_mm: Number.isFinite(e.prec) ? num(e.prec, 1) : null,
    });
  }
  return out;
}

// Quita lo ya guardado (misma boya/estación y misma hora de medida).
export const claveLectura = (l) => `${l.boya || l.estacion}|${l.hora}`;
export function soloNuevas(lecturas, yaGuardadas) {
  const vistas = new Set(yaGuardadas);
  const out = [];
  for (const l of lecturas) {
    const k = claveLectura(l);
    if (vistas.has(k)) continue;
    vistas.add(k);
    out.push(l);
  }
  return out;
}

// Valores de una respuesta de /meteo a la hora en punto que contiene `ahora`.
export function valoresEnHora(respuesta, ahora) {
  const h = respuesta?.hourly;
  if (!h || !Array.isArray(h.time)) return {};
  const objetivo = Math.floor(ahora / 3600e3) * 3600e3;
  const i = h.time.findIndex((t) => horaUtc(t) === objetivo);
  if (i < 0) return {};
  const out = {};
  for (const [k, serie] of Object.entries(h)) {
    if (k === "time" || !Array.isArray(serie)) continue;
    out[CORTO[k] || k] = Number.isFinite(serie[i]) ? serie[i] : null;
  }
  return out;
}

// Serie completa recortada a la ventana del temporal, en columnas.
export function serieEnVentana(marine, forecast, ventana = VENTANA_PREVISION) {
  const porHora = new Map();
  for (const r of [marine, forecast]) {
    const h = r?.hourly;
    if (!h || !Array.isArray(h.time)) continue;
    h.time.forEach((t, i) => {
      const ms = horaUtc(t);
      if (!(ms >= ventana.desde && ms < ventana.hasta)) return;
      const fila = porHora.get(ms) || {};
      for (const [k, serie] of Object.entries(h)) if (k !== "time" && Array.isArray(serie)) fila[CORTO[k] || k] = Number.isFinite(serie[i]) ? serie[i] : null;
      porHora.set(ms, fila);
    });
  }
  const horas = [...porHora.keys()].sort((a, b) => a - b);
  const campos = [...new Set(horas.flatMap((ms) => Object.keys(porHora.get(ms))))];
  const out = { time: horas.map((ms) => new Date(ms).toISOString().slice(0, 13) + ":00Z") };
  for (const c of campos) out[c] = horas.map((ms) => porHora.get(ms)[c] ?? null);
  return out;
}

// Unidades de las respuestas de /meteo, con los nombres cortos.
export function unidades(...respuestas) {
  const out = {};
  for (const r of respuestas) for (const [k, u] of Object.entries(r?.hourly_units || {})) if (k !== "time") out[CORTO[k] || k] = u;
  return out;
}

// ¿Toca guardar una previsión completa? Sí si no hay ninguna o la última
// tiene HORAS_ENTRE_PREVISIONES o más. `nombres`: ficheros de previsiones/.
export function tocaPrevisionCompleta(nombres, ahora = Date.now()) {
  const fechas = (nombres || []).map((n) => /^(\d{4}-\d{2}-\d{2}T\d{2})Z\.json$/.exec(n)).filter(Boolean).map((m) => Date.parse(`${m[1]}:00:00Z`));
  if (!fechas.length) return true;
  return ahora - Math.max(...fechas) >= HORAS_ENTRE_PREVISIONES * 3600e3 - 5 * 60e3;
}
export const nombrePrevision = (ahora = Date.now()) => `${new Date(ahora).toISOString().slice(0, 13)}Z.json`;

// ---------- Cámaras ----------
// 6 cámaras de mar abierto que los robots de la app ya descargan (proxy
// /webcam y oleaje por cámara). Fotogramas SOLO en un artefacto privado de
// Actions (14 días), nunca en el repo: las imágenes son de sus dueños.
// `condiciones`: lo que sabemos de su uso. Nunca cámaras de terceros de
// assets/js/camaras-externas.js (análisis/descarga prohibidos) ni las
// marcadas `sin_robot`.
export const CAMARAS_GRABADOR = [
  { id: "zarautz", region: "Gipuzkoa", tipo: "hls", dueno: "Diputación Foral de Gipuzkoa (camaramar)", condiciones: "sin licencia publicada conocida; uso interno" },
  { id: "sopelana", region: "Bizkaia", dueno: "AZTI (detectia.net); reserva: Ayto. de Sopela vía IPCamLive", condiciones: "sin licencia publicada conocida; uso interno" },
  { id: "bakio", region: "Bizkaia", dueno: "Isurki (pyscada.isurki.com, sirena Bakio)", condiciones: "sin licencia publicada conocida; uso interno" },
  { id: "castrourdiales", region: "Cantabria", dueno: "Gobierno de Cantabria; reserva: webcamsencantabria.com", condiciones: "sin licencia publicada conocida; uso interno" },
  { id: "acoruna", region: "Galicia", dueno: "MeteoGalicia (Xunta de Galicia)", condiciones: "aviso legal de MeteoGalicia: reutilización citando la fuente (sin confirmar para imágenes)" },
  { id: "camarinas", region: "Galicia", dueno: "MeteoGalicia (Xunta de Galicia)", condiciones: "aviso legal de MeteoGalicia: reutilización citando la fuente (sin confirmar para imágenes)" },
];

// URLs de imagen fija de una entrada de WEBCAMS (string, array, objetos).
// Fuera los streams MJPEG (webviewcams: cámara movible por cualquiera) y
// todo lo marcado sin_robot.
export function urlsDeWebcam(entrada) {
  const lista = Array.isArray(entrada) ? entrada : entrada ? [entrada] : [];
  return lista
    .filter((x) => !(x && typeof x === "object" && (x.mjpeg || x.sin_robot)))
    .map((x) => (typeof x === "string" ? x : x?.url))
    .filter((u) => typeof u === "string" && /^https:\/\//.test(u));
}

// Una fila por spot de la costa norte con lo que /prevision dice ahora.
export function filasOrilla(prevision, fr) {
  return (prevision.spots || [])
    .filter((s) => s.lat >= 41.8 && s.lon >= -10 && s.lon <= -1.5)
    .map((s) => {
      const b = (s.bloques || [])[0] || {};
      const o = s.zonaOleaje?.orilla || {};
      return {
        franja: fr, spot: s.slug, lat: s.lat, lon: s.lon, hora: b.horaISO,
        orilla: b.altura ?? null, marAbierto: b.alturaMarAbierto ?? null, periodo: b.periodo ?? null, dirOla: b.dirOla ?? null,
        coefCosta: b.coefCosta ?? null, coefAbrigo: b.coefAbrigo ?? null, factorPlazo: b.factorPlazo ?? null,
        marDeFondo: b.marDeFondo ? { altura: b.marDeFondo.altura, alturaOrilla: b.marDeFondo.alturaOrilla, periodo: b.marDeFondo.periodo, subida: b.marDeFondo.subida, nivel: b.marDeFondo.nivel } : null,
        camara: o.camara ?? null, camaraPropia: o.propia ?? null, nCalibracion: o.n ?? null,
        orillaFiable: b.orillaFiable ?? o.fiable ?? null,
        camaraEstado: prevision.camaras?.[o.camara] ? (prevision.camaras[o.camara].sinSenal ? `sin_senal:${prevision.camaras[o.camara].motivo || ""}` : "ok") : null,
      };
    });
}

