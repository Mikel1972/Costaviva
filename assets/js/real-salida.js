// assets/js/real-salida.js
//
// «Real» de una salida al concluirla, sobre TODA la salida (2026-12-13, Mikel:
// «arregla los tres»). Antes indice_factores.real era una sola hora (la de
// inicio) y del modelo: en su salida del 13/12 (10:05-15:38 frente a
// Armintza) guardó lo mismo que la previsión, con `boya_usada: null`.
//
// Ahora, además de la hora de inicio (que se sigue guardando arriba, con las
// mismas claves de siempre, para que scripts/aprendizaje/sesgo-condiciones.mjs
// y matriz.mjs comparen lo mismo con lo mismo: previsión de la hora de inicio
// frente a lo que hubo a esa hora), se guarda `ventana`: el resumen de
// hora_inicio..hora_fin. Cada variable dice de dónde salió (`fuentes`):
//   - "boya:<nombre>": medido por la boya de Puertos del Estado más cercana
//     (≤ MAX_KM_BOYA), redistribuida por Copernicus Marine In Situ
//     (boyas/serie-24h.json del bucket, scripts/oleaje-camaras/boyas-copernicus.py);
//     solo ola y temperatura del agua (las boyas no dan viento en esa fuente);
//   - "modelo:<fuente>": lo que dio el proxy /meteo/ para esas horas
//     (metno, era5, copernicus, ecmwf; nunca Open-Meteo sin key).
// Puro: sin red ni DOM. Tests: test/real-salida.test.js.
//
// Forma (v 2), dentro de indice_factores.real:
//   { v: 2, guardado_en, horas_antes, fuente, boya_usada,
//     viento_kmh, viento_dir, oleaje_altura_min, oleaje_altura_max,
//     presion_valor, temp_agua, nubosidad, precipitacion,      <- hora de inicio
//     fuentes: { <clave de arriba>: "boya:…" | "modelo:…" },
//     ventana: { desde, hasta, horas, viento_kmh_media, viento_kmh_max,
//       viento_dir, oleaje_altura_min, oleaje_altura_max, nubosidad_media,
//       precipitacion_mm, presion_inicio, presion_fin, presion_tendencia,
//       temp_agua_media, temp_agua_min, temp_agua_max,
//       fuentes: { <clave>: "boya:…" | "modelo:…" },
//       boya: { nombre, km, lecturas } | null } | null }

import { msDeEtiqueta } from "./regiones.js";

export const VERSION_REAL = 2;
// Más lejos, la boya ya no mide el mar de la salida.
export const MAX_KM_BOYA = 40;
// La boya cuenta para la ventana si tiene lecturas en al menos la mitad de
// sus horas; para la hora de inicio, una lectura a ≤ 60 min.
export const COBERTURA_MIN_BOYA = 0.5;
export const MARGEN_INICIO_MIN = 60;

const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const rumbo = (g) => (Number.isFinite(g) ? RUMBOS[Math.round((((g % 360) + 360) % 360) / 22.5) % 16] : null);
const finito = (v) => typeof v === "number" && Number.isFinite(v);
const r = (v, d = 1) => (finito(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function sumarDias(iso, dias) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Etiquetas "AAAA-MM-DDTHH:00" (hora local del punto) de la salida: de la
// hora de inicio (en punto, hacia abajo) a la de fin. Si fin ≤ inicio, la
// salida cruza medianoche. Sin las dos horas, null.
export function limitesVentana(fecha, horaInicio, horaFin) {
  if (!fecha || !/^\d\d:\d\d/.test(horaInicio || "") || !/^\d\d:\d\d/.test(horaFin || "")) return null;
  const hi = horaInicio.slice(0, 5), hf = horaFin.slice(0, 5);
  const fechaFin = hf <= hi ? sumarDias(fecha, 1) : fecha;
  return { desde: `${fecha}T${hi.slice(0, 2)}:00`, hasta: `${fechaFin}T${hf.slice(0, 2)}:00`, inicio: `${fecha}T${hi}`, fin: `${fechaFin}T${hf}` };
}

export function indicesVentana(horas = [], lim) {
  if (!lim) return [];
  const out = [];
  horas.forEach((t, i) => { if (t >= lim.desde && t <= lim.hasta) out.push(i); });
  return out;
}

// Dirección media ponderada por la velocidad (vectores): 350° y 10° dan N,
// no S.
export function direccionMedia(dirs, vels) {
  let x = 0, y = 0;
  dirs.forEach((d, k) => {
    const w = finito(vels?.[k]) ? Math.max(vels[k], 0.1) : 1;
    if (!finito(d)) return;
    x += w * Math.sin((d * Math.PI) / 180);
    y += w * Math.cos((d * Math.PI) / 180);
  });
  if (x === 0 && y === 0) return null;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

export function tendenciaPresion(p0, p1) {
  if (!finito(p0) || !finito(p1)) return null;
  const d = p1 - p0;
  return d <= -1 ? "bajando" : d >= 1 ? "subiendo" : "estable";
}

const fuenteModelo = (resp, variable) => {
  const f = resp?.fuentes_variables?.[variable] || resp?.fuentes_datos?.[0] || null;
  return f ? `modelo:${f}` : "modelo";
};

// Resumen del modelo en la ventana. `marino` y `tiempo`: respuestas del proxy
// /meteo/ (forma de Open-Meteo, series horarias en hora local).
export function resumenModelo({ marino, tiempo, lim, factorOla = 1 }) {
  const hm = marino?.hourly || {}, ht = tiempo?.hourly || {};
  const im = indicesVentana(hm.time || [], lim), it = indicesVentana(ht.time || [], lim);
  const tomar = (serie, idx) => idx.map((i) => serie?.[i]).filter(finito);
  const olas = tomar(hm.wave_height, im).map((v) => v * factorOla);
  const agua = tomar(hm.sea_surface_temperature, im);
  const vel = it.map((i) => ht.windspeed_10m?.[i]);
  const dir = it.map((i) => ht.winddirection_10m?.[i]);
  const velOk = vel.filter(finito);
  const nubes = tomar(ht.cloudcover, it);
  const lluvia = tomar(ht.precipitation, it);
  const pres = it.map((i) => ht.pressure_msl?.[i]);
  const p0 = pres.find(finito), p1 = [...pres].reverse().find(finito);
  const v = {
    horas: Math.max(im.length, it.length),
    viento_kmh_media: r(media(velOk), 0), viento_kmh_max: velOk.length ? r(Math.max(...velOk), 0) : null,
    viento_dir: rumbo(direccionMedia(dir, vel)),
    oleaje_altura_min: olas.length ? r(Math.min(...olas)) : null, oleaje_altura_max: olas.length ? r(Math.max(...olas)) : null,
    nubosidad_media: r(media(nubes), 0), precipitacion_mm: lluvia.length ? r(lluvia.reduce((a, b) => a + b, 0)) : null,
    presion_inicio: r(p0, 0), presion_fin: r(p1, 0), presion_tendencia: tendenciaPresion(p0, p1),
    temp_agua_media: r(media(agua)), temp_agua_min: agua.length ? r(Math.min(...agua)) : null, temp_agua_max: agua.length ? r(Math.max(...agua)) : null,
  };
  const fuentes = {};
  const marca = (claves, resp, variable, hay) => { if (hay) for (const k of claves) fuentes[k] = fuenteModelo(resp, variable); };
  marca(["viento_kmh_media", "viento_kmh_max", "viento_dir"], tiempo, "windspeed_10m", velOk.length > 0);
  marca(["oleaje_altura_min", "oleaje_altura_max"], marino, "wave_height", olas.length > 0);
  marca(["nubosidad_media"], tiempo, "cloudcover", nubes.length > 0);
  marca(["precipitacion_mm"], tiempo, "precipitation", lluvia.length > 0);
  marca(["presion_inicio", "presion_fin", "presion_tendencia"], tiempo, "pressure_msl", finito(p0));
  marca(["temp_agua_media", "temp_agua_min", "temp_agua_max"], marino, "sea_surface_temperature", agua.length > 0);
  return { ...v, fuentes };
}

export function distanciaKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Boyas de boyas/serie-24h.json ({ <id>: { nombre, lat, lon, serie: [{ hora
// ISO UTC, hs, dir, tp, temp }] } }) ordenadas por distancia, ≤ MAX_KM_BOYA.
export function boyasCercanas(fichero, lat, lon, maxKm = MAX_KM_BOYA) {
  if (!fichero || typeof fichero !== "object") return [];
  return Object.entries(fichero)
    .filter(([k, b]) => !k.startsWith("_") && b && typeof b === "object" && finito(b.lat) && finito(b.lon) && Array.isArray(b.serie))
    .map(([id, b]) => ({ id, ...b, km: distanciaKm({ lat, lon }, b) }))
    .filter((b) => b.km <= maxKm)
    .sort((a, b) => a.km - b.km);
}

// Lecturas de una boya entre dos instantes (ms UTC).
export function lecturasEntre(boya, ms0, ms1) {
  return (boya?.serie || []).filter((p) => { const t = Date.parse(p.hora); return Number.isFinite(t) && t >= ms0 && t <= ms1; });
}

// La primera boya cercana con lecturas en al menos la mitad de las horas de
// la ventana. `zona`: zona horaria del punto (las etiquetas son hora local).
export function boyaDeLaVentana(fichero, lat, lon, lim, zona) {
  if (!lim) return null;
  const ms0 = msDeEtiqueta(lim.inicio, zona), ms1 = msDeEtiqueta(lim.fin, zona);
  if (!Number.isFinite(ms0) || !Number.isFinite(ms1) || ms1 <= ms0) return null;
  const horasVentana = Math.max(1, Math.ceil((ms1 - ms0) / 3600e3));
  for (const b of boyasCercanas(fichero, lat, lon)) {
    const ls = lecturasEntre(b, ms0 - 30 * 60e3, ms1 + 30 * 60e3);
    const horas = new Set(ls.map((p) => String(p.hora).slice(0, 13))).size;
    if (horas / horasVentana >= COBERTURA_MIN_BOYA) {
      // La lectura más cercana al inicio (≤ MARGEN_INICIO_MIN).
      let alInicio = null;
      for (const p of ls) {
        const d = Math.abs(Date.parse(p.hora) - ms0);
        if (d <= MARGEN_INICIO_MIN * 60e3 && (!alInicio || d < alInicio.d)) alInicio = { d, p };
      }
      return { id: b.id, nombre: b.nombre || b.id, km: r(b.km), lecturas: ls, alInicio: alInicio?.p || null };
    }
  }
  return null;
}

// Pone lo medido por la boya encima del resumen del modelo.
export function aplicarBoya(v, boya) {
  if (!boya) return { ...v, boya: null };
  const out = { ...v, fuentes: { ...v.fuentes } };
  const etiqueta = `boya:${boya.nombre}`;
  const hs = boya.lecturas.map((p) => p.hs).filter(finito);
  const te = boya.lecturas.map((p) => p.temp).filter(finito);
  if (hs.length) {
    out.oleaje_altura_min = r(Math.min(...hs)); out.oleaje_altura_max = r(Math.max(...hs));
    out.fuentes.oleaje_altura_min = out.fuentes.oleaje_altura_max = etiqueta;
  }
  if (te.length) {
    out.temp_agua_media = r(media(te), 2); out.temp_agua_min = r(Math.min(...te), 2); out.temp_agua_max = r(Math.max(...te), 2);
    out.fuentes.temp_agua_media = out.fuentes.temp_agua_min = out.fuentes.temp_agua_max = etiqueta;
  }
  out.boya = hs.length || te.length ? { nombre: boya.nombre, km: boya.km, lecturas: boya.lecturas.length } : null;
  return out;
}

const numero = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

// Registro completo. `post`: lo que devolvió contextoAmbiental() para la hora
// de inicio (con `series` no enumerable: { marino, tiempo, factorOla }).
// `boyas`: boyas/serie-24h.json (o null). `ahora`: Date.now().
export function registroReal({ salida, post, boyas = null, zona, ahora = Date.now() }) {
  const inicio = salida.hora_inicio ? msDeEtiqueta(`${salida.fecha}T${salida.hora_inicio.slice(0, 5)}`, zona) : NaN;
  const creada = Date.parse(salida.creado_en || "");
  const horasAntes = Number.isFinite(inicio) && Number.isFinite(creada) ? +((inicio - creada) / 3600000).toFixed(1) : null;
  const series = post?.series || {};
  const fuenteInicio = (variable, resp) => fuenteModelo(resp, variable);
  // Hora de inicio: las claves de siempre.
  const real = {
    v: VERSION_REAL,
    guardado_en: new Date(ahora).toISOString(),
    horas_antes: horasAntes,
    fuente: "analisis_modelo",
    viento_kmh: numero(post?.viento_kmh), viento_dir: post?.viento_dir || null,
    oleaje_altura_min: numero(post?.oleaje_altura_min), oleaje_altura_max: numero(post?.oleaje_altura_max),
    presion_valor: numero(post?.presion_valor), temp_agua: numero(post?.temp_agua),
    nubosidad: numero(post?.nubosidad), precipitacion: numero(post?.precipitacion),
    boya_usada: post?.boya_usada || null,
    fuentes: {},
    ventana: null,
  };
  const marcarInicio = (claves, variable, resp) => { for (const k of claves) if (real[k] !== null) real.fuentes[k] = fuenteInicio(variable, resp); };
  marcarInicio(["viento_kmh", "viento_dir"], "windspeed_10m", series.tiempo);
  marcarInicio(["presion_valor"], "pressure_msl", series.tiempo);
  marcarInicio(["nubosidad"], "cloudcover", series.tiempo);
  marcarInicio(["precipitacion"], "precipitation", series.tiempo);
  marcarInicio(["oleaje_altura_min", "oleaje_altura_max"], "wave_height", series.marino);
  marcarInicio(["temp_agua"], "sea_surface_temperature", series.marino);
  if (post?.boya_usada) {
    for (const k of ["oleaje_altura_min", "oleaje_altura_max", "temp_agua"]) real.fuentes[k] = `boya:${post.boya_usada}`;
  }

  const lim = limitesVentana(salida.fecha, salida.hora_inicio, salida.hora_fin);
  const lat = Number(salida.lat), lon = Number(salida.lon);
  // La boya solo en barco: desde costa o buceando, el mar de una boya de
  // mar abierto no es el de la orilla (mismo criterio que contextoAmbiental).
  const boya = salida.tipo_salida === "embarcacion" && lim && Number.isFinite(lat) && Number.isFinite(lon)
    ? boyaDeLaVentana(boyas, lat, lon, lim, zona)
    : null;
  if (boya?.alInicio) {
    const p = boya.alInicio;
    if (finito(p.hs)) {
      real.oleaje_altura_min = real.oleaje_altura_max = r(p.hs);
      real.fuentes.oleaje_altura_min = real.fuentes.oleaje_altura_max = `boya:${boya.nombre}`;
    }
    if (finito(p.temp)) { real.temp_agua = r(p.temp, 2); real.fuentes.temp_agua = `boya:${boya.nombre}`; }
    if (finito(p.hs) || finito(p.temp)) real.boya_usada = boya.nombre;
  }
  if (lim && (series.marino || series.tiempo)) {
    const modelo = resumenModelo({ marino: series.marino, tiempo: series.tiempo, lim, factorOla: series.factorOla ?? 1 });
    real.ventana = { desde: lim.inicio.slice(11), hasta: lim.fin.slice(11), ...aplicarBoya(modelo, boya) };
    if (real.ventana.boya && !real.boya_usada) real.boya_usada = real.ventana.boya.nombre;
  }
  if (real.boya_usada) real.fuente = "analisis_modelo+boya";
  return real;
}

// Valor "real" de la hora de inicio y de dónde salió, para el aprendizaje
// (sesgo-condiciones.mjs): "boya" o "modelo". Registros v1 (sin `fuentes`):
// la boya solo si `fuente` la nombra y la variable es de mar.
export function fuenteRealDe(real, clave) {
  const f = real?.fuentes?.[clave];
  if (f) return f.startsWith("boya") ? "boya" : "modelo";
  const deMar = clave === "oleaje_altura_max" || clave === "oleaje_altura_min" || clave === "temp_agua";
  return deMar && real?.boya_usada && /boya/.test(real?.fuente || "") ? "boya" : "modelo";
}
