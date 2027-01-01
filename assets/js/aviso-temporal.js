// assets/js/aviso-temporal.js
// Aviso de temporal (2026-12-17, Mikel: «el sábado hay prevista una borrasca
// enorme… que cuando se entra a Costaviva saliera un cartel avisando del
// fuerte temporal»). CLAUDE.md, «Aviso de temporal».
//
// Lógica pura, sin red ni IA, compartida por:
//   - el robot scripts/temporal/calcular-aviso.mjs (aviso-temporal.yml, cada
//     3 h): lee NUESTRA previsión (/meteo/marine y /meteo/forecast: Copernicus
//     Marine y MET Norway, nunca Open-Meteo) en un punto de mar abierto y uno
//     de costa por zona, y publica fuentes-gratuitas/avisos/temporal.json;
//   - la ventana de la app (assets/js/aviso-temporal-popup.js), que lo lee en
//     /fg/avisos/temporal.json;
//   - el email (functions/_lib/aviso-temporal-email.js).
// Pruebas: test/aviso-temporal.test.js y test/navegador/aviso-temporal.test.mjs.
//
// Temporal en una zona = en las próximas HORAS_VENTANA horas, ola en mar
// abierto ≥ 4 m (Atlántico y Cantábrico) o ≥ 3 m (Mediterráneo), mismos
// umbrales que el reel «temporal» (scripts/marketing/reels-datos/formatos/
// temporal.mjs), o rachas ≥ 80 km/h en la costa. Colores por ola: naranja
// ≥ 4 m (o el umbral), rojo ≥ 6 m, morado ≥ 8 m; por racha: naranja ≥ 80,
// rojo ≥ 100 km/h. Manda el peor de los dos.

import { ZONA_POR_DEFECTO } from "./regiones.js";

// Hora de la península (zonas de España salvo Canarias), de regiones.js.
const MAD = ZONA_POR_DEFECTO;

export const UMBRAL = { olaAtlantico: 4, olaMediterraneo: 3, racha: 80 };
export const HORAS_VENTANA = 96;
// La ventana de la app no hace caso a un JSON más viejo que esto (el robot
// corre cada 3 h: si falla dos veces seguidas, mejor no enseñar nada viejo).
export const MAX_EDAD_HORAS_APP = 12;
// Margen para seguir llamando igual a un temporal que reaparece en la
// previsión (que no salga otra ventana ni otro email por el mismo).
export const HORAS_MISMO_TEMPORAL = 24;
// Lo peor: horas alrededor del pico con ≥ 85 % del máximo de la zona, en
// las zonas con ≥ 75 % del temporal más fuerte.
const FRACCION_PEOR = 0.85;
const FRACCION_ZONAS_PEOR = 0.75;
const HORA_MS = 3600e3;

export const NIVELES = {
  naranja: { rango: 1, color: "#F28C28", texto: "#3D1F00" },
  rojo: { rango: 2, color: "#D7263D", texto: "#FFFFFF" },
  morado: { rango: 3, color: "#7B2CBF", texto: "#FFFFFF" },
};

// Zonas de costa con un punto de mar abierto (ola, 10-25 km de la costa,
// comprobado que el modelo da dato) y uno en la costa (rachas). Sin Nueva
// Zelanda. Portugal en su hora y Canarias en la suya.
const Z = (id, nombre, pais, tipo, tz, puntoMar, puntoCosta) => ({ id, nombre, pais, tipo, tz, puntoMar, puntoCosta });
const n3 = (es, en = es, pt = es) => ({ es, en, pt });
export const ZONAS = [
  Z("gipuzkoa", n3("Gipuzkoa"), "ES", "atlantico", MAD, [43.45, -2.05], [43.32, -1.98]),
  Z("bizkaia", n3("Bizkaia"), "ES", "atlantico", MAD, [43.55, -2.85], [43.40, -2.95]),
  Z("cantabria", n3("Cantabria", "Cantabria", "Cantábria"), "ES", "atlantico", MAD, [43.6, -3.8], [43.47, -3.79]),
  Z("asturias", n3("Asturias", "Asturias", "Astúrias"), "ES", "atlantico", MAD, [43.7, -5.7], [43.55, -5.66]),
  Z("a_coruna", n3("A Coruña"), "ES", "atlantico", MAD, [43.5, -8.6], [43.37, -8.40]),
  Z("costa_da_morte", n3("Costa da Morte (Fisterra)"), "ES", "atlantico", MAD, [42.9, -9.6], [42.90, -9.27]),
  Z("rias_baixas", n3("Rías Baixas"), "ES", "atlantico", MAD, [42.3, -9.1], [42.12, -8.85]),
  Z("norte_portugal", n3("Norte de Portugal", "Northern Portugal", "Norte (Porto e Minho)"), "PT", "atlantico", "Europe/Lisbon", [41.2, -9.0], [41.18, -8.69]),
  Z("nazare_peniche", n3("Nazaré y Peniche", "Nazaré and Peniche", "Nazaré e Peniche"), "PT", "atlantico", "Europe/Lisbon", [39.6, -9.4], [39.60, -9.07]),
  Z("lisboa", n3("Lisboa y Cascais", "Lisbon and Cascais", "Lisboa e Cascais"), "PT", "atlantico", "Europe/Lisbon", [38.6, -9.6], [38.69, -9.42]),
  Z("alentejo", n3("Alentejo (Sines)"), "PT", "atlantico", "Europe/Lisbon", [37.9, -9.1], [37.95, -8.87]),
  Z("algarve", n3("Algarve"), "PT", "atlantico", "Europe/Lisbon", [36.9, -8.3], [37.01, -7.93]),
  Z("golfo_cadiz", n3("Golfo de Cádiz", "Gulf of Cádiz", "Golfo de Cádis"), "ES", "atlantico", MAD, [36.4, -6.6], [36.53, -6.30]),
  Z("malaga_almeria", n3("Málaga y Almería", "Málaga and Almería", "Málaga e Almería"), "ES", "mediterraneo", MAD, [36.5, -4.2], [36.72, -4.42]),
  Z("murcia_alicante", n3("Murcia y Alicante", "Murcia and Alicante", "Múrcia e Alicante"), "ES", "mediterraneo", MAD, [38.2, -0.2], [38.34, -0.48]),
  Z("valencia_castellon", n3("Valencia y Castellón", "Valencia and Castellón", "Valência e Castellón"), "ES", "mediterraneo", MAD, [39.5, -0.1], [39.46, -0.33]),
  Z("cataluna", n3("Cataluña", "Catalonia", "Catalunha"), "ES", "mediterraneo", MAD, [41.6, 2.9], [41.67, 2.79]),
  Z("baleares", n3("Baleares", "Balearic Islands", "Baleares"), "ES", "mediterraneo", MAD, [40.1, 3.4], [39.57, 2.65]),
  Z("canarias", n3("Canarias", "Canary Islands", "Canárias"), "ES", "atlantico", "Atlantic/Canary", [28.4, -15.5], [28.13, -15.43]),
];

export const umbralOla = (zona) => (zona?.tipo === "mediterraneo" ? UMBRAL.olaMediterraneo : UMBRAL.olaAtlantico);

export function nivelDe(ola, racha, zona) {
  let r = 0;
  if (Number.isFinite(ola)) {
    if (ola >= 8) r = 3;
    else if (ola >= 6) r = 2;
    else if (ola >= umbralOla(zona)) r = 1;
  }
  if (Number.isFinite(racha)) {
    if (racha >= 100) r = Math.max(r, 2);
    else if (racha >= UMBRAL.racha) r = Math.max(r, 1);
  }
  return [null, "naranja", "rojo", "morado"][r];
}

const msDe = (t) => Date.parse(/Z$|[+-]\d\d:\d\d$/.test(t) ? t : `${String(t).slice(0, 16)}:00Z`);
const isoUTC = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
const r1 = (x) => Math.round(x * 10) / 10;
const finito = (x) => typeof x === "number" && Number.isFinite(x);

// Serie horaria de una respuesta de /meteo (horas UTC) → Map(ms → valor).
function serie(resp, variable) {
  const h = resp?.hourly;
  const out = new Map();
  if (!h || !Array.isArray(h.time) || !Array.isArray(h[variable])) return out;
  h.time.forEach((t, i) => { const v = h[variable][i]; if (finito(v)) out.set(msDe(t), v); });
  return out;
}

// Una zona: máximos de las próximas `horas` horas (desde la hora en curso),
// pico, primeras y últimas horas de temporal y lo peor. Lanza si no hay
// ningún dato (el robot lo cuenta como error).
export function analizarZona(zona, marine, forecast, { ahora = Date.now(), horas = HORAS_VENTANA } = {}) {
  const ola = serie(marine, "wave_height");
  const periodo = serie(marine, "wave_period");
  const racha = serie(forecast, "wind_gusts_10m");
  if (!ola.size && !racha.size) throw new Error(`${zona.id}: sin datos de ola ni de rachas`);
  const desde = Math.floor(ahora / HORA_MS) * HORA_MS;
  const hasta = desde + horas * HORA_MS;
  const tiempos = [...new Set([...ola.keys(), ...racha.keys()])].filter((t) => t >= desde && t < hasta).sort((a, b) => a - b);
  const filas = tiempos.map((t) => ({ t, ola: ola.get(t), periodo: periodo.get(t), racha: racha.get(t) }));
  const maxDe = (k) => filas.reduce((m, f) => (finito(f[k]) && (!m || f[k] > m[k]) ? f : m), null);
  const fOla = maxDe("ola");
  const fRacha = maxDe("racha");
  const olaMax = fOla ? fOla.ola : null;
  const rachaMax = fRacha ? fRacha.racha : null;
  const base = { id: zona.id, ola: olaMax === null ? null : r1(olaMax), racha: rachaMax === null ? null : Math.round(rachaMax) };
  const u = umbralOla(zona);
  const enTemporal = (f) => (finito(f.ola) && f.ola >= u) || (finito(f.racha) && f.racha >= UMBRAL.racha);
  const malas = filas.filter(enTemporal);
  const nivel = nivelDe(olaMax, rachaMax, zona);
  if (!malas.length || !nivel) return { ...base, activo: false };
  // Lo que manda: la ola si pasa su umbral; si no, la racha.
  const porOla = olaMax !== null && olaMax >= u;
  const k = porOla ? "ola" : "racha";
  const fPico = porOla ? fOla : fRacha;
  const corte = (porOla ? olaMax : rachaMax) * FRACCION_PEOR;
  const iPico = filas.indexOf(fPico);
  let a = iPico;
  let b = iPico;
  while (a > 0 && filas[a - 1][k] >= corte && filas[a].t - filas[a - 1].t === HORA_MS) a--;
  while (b < filas.length - 1 && filas[b + 1][k] >= corte && filas[b + 1].t - filas[b].t === HORA_MS) b++;
  return {
    ...base,
    activo: true,
    nivel,
    por: k,
    periodo: fOla && finito(fOla.periodo) ? Math.round(fOla.periodo) : null,
    pico: isoUTC(fPico.t),
    desde: isoUTC(malas[0].t),
    hasta: isoUTC(malas[malas.length - 1].t + HORA_MS),
    peor: { desde: isoUTC(filas[a].t), hasta: isoUTC(filas[b].t + HORA_MS) },
    // Fuerza relativa al umbral (para ordenar y elegir «lo peor»).
    fuerza: r1(Math.max(olaMax !== null ? olaMax / u : 0, rachaMax !== null ? rachaMax / UMBRAL.racha : 0) * 100) / 100,
  };
}

// Distancia en km (haversine).
export function distanciaKm(a, b) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Spots fijos ({slug, lat, lon}) → zona más cercana (≤ 200 km; NZ fuera).
// Devuelve Map(zonaId → { spots: [slugs], spot: slug más cercano a la costa }).
export function asignarSpots(spots, zonas = ZONAS, maxKm = 200) {
  const out = new Map(zonas.map((z) => [z.id, { spots: [], spot: null, km: Infinity }]));
  for (const s of spots || []) {
    if (!finito(s?.lat) || !finito(s?.lon) || !s.slug) continue;
    let mejor = null;
    for (const z of zonas) {
      const d = distanciaKm([s.lat, s.lon], z.puntoCosta);
      if (d <= maxKm && (!mejor || d < mejor.d)) mejor = { z, d };
    }
    if (!mejor) continue;
    const e = out.get(mejor.z.id);
    e.spots.push(s.slug);
    if (mejor.d < e.km) { e.km = mejor.d; e.spot = s.slug; }
  }
  return out;
}

// El JSON que publica el robot. `resultados`: salida de analizarZona por
// zona (las que fallaron, fuera). `anterior`: el JSON publicado antes (o
// null), para seguir con el mismo id mientras dure el mismo temporal.
export function construirAviso(resultados, { ahora = Date.now(), anterior = null, spots = null, zonas = ZONAS } = {}) {
  const porId = new Map(zonas.map((z) => [z.id, z]));
  const asignados = spots ? asignarSpots(spots, zonas) : new Map();
  const activas = resultados.filter((r) => r && r.activo && porId.has(r.id))
    .sort((a, b) => NIVELES[b.nivel].rango - NIVELES[a.nivel].rango || b.fuerza - a.fuerza || (b.ola ?? 0) - (a.ola ?? 0));
  const generado_en = new Date(ahora).toISOString();
  const ultimoAnterior = anterior?.activo && anterior.id ? { id: anterior.id, hasta: anterior.hasta } : (anterior?.ultimo || null);
  const comun = { generado_en, version: 1, zonas_vistas: resultados.filter(Boolean).length };
  if (!activas.length) return { generado_en, version: 1, activo: false, id: null, zonas: [], ultimo: ultimoAnterior, zonas_vistas: comun.zonas_vistas };
  const desde = activas.map((z) => z.desde).sort()[0];
  const hasta = activas.map((z) => z.hasta).sort().at(-1);
  const fuerzaMax = activas[0].fuerza;
  const fuertes = activas.filter((z) => z.fuerza >= fuerzaMax * FRACCION_ZONAS_PEOR);
  const peor = peorNucleo(fuertes);
  const mismo = ultimoAnterior && ultimoAnterior.id && msDe(ultimoAnterior.hasta) + HORAS_MISMO_TEMPORAL * HORA_MS >= msDe(desde);
  // El id lleva la fecha en hora de Madrid a propósito: es un nombre, igual
  // para todas las zonas (no una hora que se enseñe).
  const id = mismo ? ultimoAnterior.id : `temporal-${fechaLocal(msDe(desde), MAD)}`;
  const olas = activas.map((z) => z.ola).filter(finito);
  const rachas = activas.map((z) => z.racha).filter(finito);
  return {
    generado_en,
    version: 1,
    activo: true,
    id,
    desde,
    hasta,
    peor,
    max: { ola: olas.length ? Math.max(...olas) : null, racha: rachas.length ? Math.max(...rachas) : null },
    zonas: activas.map((r) => {
      const z = porId.get(r.id);
      const a = asignados.get(r.id) || { spots: [], spot: null };
      return {
        id: r.id, nombre: z.nombre, pais: z.pais, tipo: z.tipo, tz: z.tz, nivel: r.nivel,
        ola: r.ola, periodo: r.periodo, racha: r.racha, pico: r.pico, desde: r.desde, hasta: r.hasta, peor: r.peor,
        spot: a.spot, spots: a.spots,
      };
    }),
    ultimo: { id, hasta },
    zonas_vistas: comun.zonas_vistas,
  };
}

// Lo peor de varias zonas: las horas en que al menos la mitad de ellas están
// en su peor momento (si no hay ninguna, lo peor de la primera, la más fuerte).
export function peorNucleo(zonas) {
  const vs = (zonas || []).filter((z) => z && z.peor && Number.isFinite(msDe(z.peor.desde)) && Number.isFinite(msDe(z.peor.hasta)));
  if (!vs.length) return null;
  if (vs.length === 1) return { ...vs[0].peor };
  const cuenta = new Map();
  for (const z of vs) {
    for (let t = msDe(z.peor.desde); t < msDe(z.peor.hasta); t += HORA_MS) cuenta.set(t, (cuenta.get(t) || 0) + 1);
  }
  const minimo = Math.ceil(vs.length / 2);
  const horas = [...cuenta].filter(([, c]) => c >= minimo).map(([t]) => t).sort((a, b) => a - b);
  if (!horas.length) return { ...vs[0].peor };
  return { desde: isoUTC(horas[0]), hasta: isoUTC(horas[horas.length - 1] + HORA_MS) };
}

// ¿Se enseña? Activo, con zonas y no caducado.
export function avisoVigente(aviso, ahora = Date.now(), maxEdadHoras = MAX_EDAD_HORAS_APP) {
  if (!aviso || aviso.activo !== true || !aviso.id || !Array.isArray(aviso.zonas) || !aviso.zonas.length) return false;
  const g = Date.parse(aviso.generado_en);
  if (!Number.isFinite(g) || ahora - g > maxEdadHoras * HORA_MS) return false;
  if (aviso.hasta && msDe(aviso.hasta) <= ahora) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Textos (es/en/pt): los mismos en la ventana de la app y en el email.
// Copia en español aprobada por Mikel el 2026-12-17.
// ---------------------------------------------------------------------------
export const idiomaValido = (i) => (i === "en" || i === "pt" ? i : "es");
const LOCALE = { es: "es-ES", en: "en-GB", pt: "pt-PT" };

export const TEXTOS = {
  es: {
    titulo: (finde) => (finde ? "🌊 Temporal este fin de semana" : "🌊 Temporal estos días"),
    ola: (m) => `Hasta ${m} m de ola`,
    racha: (k) => `rachas de ${k} km/h`,
    rachaSola: (k) => `Rachas de ${k} km/h`,
    enZona: (n, c) => `En ${n}, ${c}`,
    tusZonas: "tus zonas",
    general: (c) => `En toda la costa: ${c}`,
    peor: (x) => `Lo peor: ${x}`,
    casa: (finde) => `${finde ? "No es un buen fin de semana para el mar." : "No son buenos días para el mar."} Buen momento para quedarte en casa con la familia, comer sin prisas o hacer ese deporte que tenías pendiente.`,
    rocas: "🪨 Ni rocas ni espigones: el mar de fondo barre todo lo que está cerca del agua.",
    barco: "⚓ ¿Tienes barco? Revisa hoy las amarras y las defensas, dobla los cabos y recoge lo que pueda volar de cubierta.",
    zonas: "Zonas afectadas",
    tuyo: "tu spot",
    pico: "pico",
    mas: (n) => `y ${n} zona${n === 1 ? "" : "s"} más`,
    leyenda: "Ola en mar abierto · racha en la costa",
    nivel: { naranja: "fuerte", rojo: "muy fuerte", morado: "extremo" },
    ver: "Ver cómo llega, hora a hora",
    compartir: "📲 Avisa a tus amigos",
    entendido: "Entendido",
    cerrar: "Cerrar",
    pie: "Previsión Costaviva (Copernicus Marine y MET Norway). Consulta también los avisos oficiales de",
    y: "y",
    wa: (r) => `🌊 ${r.titulo.replace(/^🌊 /, "")}: ${r.costa.charAt(0).toLowerCase()}${r.costa.slice(1).replace(" · ", " y ")}. ${r.peor}. Ni rocas ni espigones, y si tienes barco, revisa las amarras. Hora a hora en Costaviva:`,
    // Partes del día
    hoy: "hoy",
    partes: ["madrugada", "mañana", "tarde", "noche"],
    parte: (p, dia, esHoy) => esHoy
      ? ["esta madrugada", "esta mañana", "esta tarde", "esta noche"][p]
      : [`madrugada del ${dia}`, `${dia} por la mañana`, `${dia} por la tarde`, `${dia} por la noche`][p],
    // Email
    asunto: (finde) => (finde ? "🌊 Temporal este fin de semana: mejor en tierra" : "🌊 Temporal estos días: mejor en tierra"),
    hola: "Hola,",
    por: "Te llega este aviso porque tienes cuenta en Costaviva y nuestra previsión marca un temporal fuerte en la costa. Solo lo enviamos con temporal de verdad, como mucho uno por temporal. Es una previsión: confirma siempre las condiciones y los avisos oficiales.",
    baja: "Para no recibir más avisos de temporal (un clic):",
    cuidaos: "Cuidaos mucho.",
  },
  en: {
    titulo: (finde) => (finde ? "🌊 Storm this weekend" : "🌊 Storm in the next few days"),
    ola: (m) => `Waves up to ${m} m`,
    racha: (k) => `gusts of ${k} km/h`,
    rachaSola: (k) => `Gusts of ${k} km/h`,
    enZona: (n, c) => `In ${n}, ${c}`,
    tusZonas: "your areas",
    general: (c) => `Along the whole coast: ${c}`,
    peor: (x) => `At its worst: ${x}`,
    casa: (finde) => `${finde ? "Not a good weekend for the sea." : "Not good days for the sea."} A good time to stay at home with the family, enjoy a long lunch or do that sport you have been putting off.`,
    rocas: "🪨 Stay off rocks and breakwaters: the swell sweeps away everything close to the water.",
    barco: "⚓ Got a boat? Check the mooring lines and fenders today, double up the lines and stow anything on deck that could blow away.",
    zonas: "Affected areas",
    tuyo: "your spot",
    pico: "peak",
    mas: (n) => `and ${n} more area${n === 1 ? "" : "s"}`,
    leyenda: "Open-sea waves · gusts on the coast",
    nivel: { naranja: "strong", rojo: "very strong", morado: "extreme" },
    ver: "See how it arrives, hour by hour",
    compartir: "📲 Warn your friends",
    entendido: "Got it",
    cerrar: "Close",
    pie: "Costaviva forecast (Copernicus Marine and MET Norway). Also check the official warnings from",
    y: "and",
    wa: (r) => `🌊 ${r.titulo.replace(/^🌊 /, "")}: ${r.costa.charAt(0).toLowerCase()}${r.costa.slice(1).replace(" · ", " and ")}. ${r.peor}. Stay off the rocks and, if you have a boat, check the moorings. Hour by hour on Costaviva:`,
    hoy: "today",
    partes: ["early hours", "morning", "afternoon", "night"],
    parte: (p, dia, esHoy) => esHoy
      ? ["early today", "this morning", "this afternoon", "tonight"][p]
      : [`early ${dia}`, `${dia} morning`, `${dia} afternoon`, `${dia} night`][p],
    asunto: (finde) => (finde ? "🌊 Storm this weekend: better stay ashore" : "🌊 Storm in the next few days: better stay ashore"),
    hola: "Hi,",
    por: "You are getting this warning because you have a Costaviva account and our forecast shows a strong storm on the coast. We only send it for real storms, at most one per storm. It is a forecast: always check the conditions and the official warnings.",
    baja: "To stop storm warnings (one click):",
    cuidaos: "Take care.",
  },
  pt: {
    titulo: (finde) => (finde ? "🌊 Temporal este fim de semana" : "🌊 Temporal nos próximos dias"),
    ola: (m) => `Ondulação até ${m} m`,
    racha: (k) => `rajadas de ${k} km/h`,
    rachaSola: (k) => `Rajadas de ${k} km/h`,
    enZona: (n, c) => `Em ${n}, ${c}`,
    tusZonas: "as suas zonas",
    general: (c) => `Em toda a costa: ${c}`,
    peor: (x) => `O pior: ${x}`,
    casa: (finde) => `${finde ? "Não é um bom fim de semana para o mar." : "Não são bons dias para o mar."} Boa altura para ficar em casa com a família, almoçar sem pressas ou fazer aquele desporto que tinha pendente.`,
    rocas: "🪨 Nem rochas nem molhes: o mar de fundo varre tudo o que está perto da água.",
    barco: "⚓ Tem barco? Verifique hoje as amarras e as defensas, dobre os cabos e recolha do convés tudo o que possa voar.",
    zonas: "Zonas afetadas",
    tuyo: "o seu pesqueiro",
    pico: "pico",
    mas: (n) => `e mais ${n} zona${n === 1 ? "" : "s"}`,
    leyenda: "Ondulação em mar aberto · rajada na costa",
    nivel: { naranja: "forte", rojo: "muito forte", morado: "extremo" },
    ver: "Ver como chega, hora a hora",
    compartir: "📲 Avise os seus amigos",
    entendido: "Entendido",
    cerrar: "Fechar",
    pie: "Previsão Costaviva (Copernicus Marine e MET Norway). Consulte também os avisos oficiais do",
    y: "e",
    wa: (r) => `🌊 ${r.titulo.replace(/^🌊 /, "")}: ${r.costa.charAt(0).toLowerCase()}${r.costa.slice(1).replace(" · ", " e ")}. ${r.peor}. Nada de rochas e, se tem barco, verifique as amarras. Hora a hora na Costaviva:`,
    hoy: "hoje",
    partes: ["madrugada", "manhã", "tarde", "noite"],
    parte: (p, dia, esHoy) => esHoy
      ? ["esta madrugada", "esta manhã", "esta tarde", "esta noite"][p]
      : [`madrugada de ${dia}`, `${dia} de manhã`, `${dia} à tarde`, `${dia} à noite`][p],
    asunto: (finde) => (finde ? "🌊 Temporal este fim de semana: melhor em terra" : "🌊 Temporal nos próximos dias: melhor em terra"),
    hola: "Olá,",
    por: "Recebe este aviso porque tem conta na Costaviva e a nossa previsão indica um temporal forte na costa. Só o enviamos quando há temporal a sério, no máximo um por temporal. É uma previsão: confirme sempre as condições e os avisos oficiais.",
    baja: "Para deixar de receber avisos de temporal (um clique):",
    cuidaos: "Cuide-se.",
  },
};

export const AVISOS_OFICIALES = {
  ES: { nombre: "AEMET", url: "https://www.aemet.es/es/eltiempo/prediccion/avisos" },
  PT: { nombre: "IPMA", url: "https://www.ipma.pt/pt/otempo/prev-sam/" },
};

// --- fechas locales -------------------------------------------------------
export function fechaLocal(ms, tz) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
function horaLocalNum(ms, tz) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(ms)));
  return h === 24 ? 0 : h;
}
function diaSemana(ms, tz, idioma) {
  return new Intl.DateTimeFormat(LOCALE[idioma], { timeZone: tz, weekday: "long" }).format(new Date(ms));
}
function diaSemanaNum(ms, tz) {
  const d = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short" }).format(new Date(ms));
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(d);
}
const parteDelDia = (h) => (h < 6 ? 0 : h < 12 ? 1 : h < 20 ? 2 : 3);

export function unir(lista, idioma) {
  const y = TEXTOS[idiomaValido(idioma)].y;
  if (lista.length <= 1) return lista.join("");
  return `${lista.slice(0, -1).join(", ")} ${y} ${lista.at(-1)}`;
}

// «sábado por la noche y domingo» a partir de la ventana de lo peor.
export function textoPeor(peor, { tz = MAD, idioma = "es", ahora = Date.now() } = {}) {
  const l = idiomaValido(idioma);
  const T = TEXTOS[l];
  const a = msDe(peor?.desde);
  const b = msDe(peor?.hasta);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return "";
  const dias = new Map();
  for (let t = a; t < b; t += HORA_MS) {
    const f = fechaLocal(t, tz);
    if (!dias.has(f)) dias.set(f, { t, partes: new Set() });
    dias.get(f).partes.add(parteDelDia(horaLocalNum(t, tz)));
  }
  const hoy = fechaLocal(ahora, tz);
  const trozos = [];
  for (const [f, { t, partes }] of dias) {
    const esHoy = f === hoy;
    const dia = esHoy ? T.hoy : diaSemana(t, tz, l);
    const ps = [...partes].sort();
    if (ps.length >= 3) trozos.push(dia);
    else if (ps.length === 1) trozos.push(T.parte(ps[0], dia, esHoy));
    else trozos.push(`${dia} (${unir(ps.map((p) => T.partes[p]), l)})`);
  }
  if (trozos.length > 3) return unir([trozos[0], trozos.at(-1)], l);
  return unir(trozos, l);
}

// ¿Fin de semana? Si lo peor cae en sábado o domingo, o el viernes desde
// las 18:00 (hora local).
export function esFinDeSemana(peor, tz = MAD) {
  const a = msDe(peor?.desde);
  const b = msDe(peor?.hasta);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  for (let t = a; t < b; t += HORA_MS) {
    const d = diaSemanaNum(t, tz);
    if (d === 0 || d === 6 || (d === 5 && horaLocalNum(t, tz) >= 18)) return true;
  }
  return false;
}

export function num(x, idioma) {
  const s = String(Math.round(x * 10) / 10);
  return idiomaValido(idioma) === "en" ? s : s.replace(".", ",");
}

export function horaCorta(iso, tz, idioma) {
  const d = new Date(msDe(iso));
  const dia = new Intl.DateTimeFormat(LOCALE[idiomaValido(idioma)], { timeZone: tz, weekday: "short" }).format(d).replace(/\.$/, "");
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${dia} ${hm}`;
}

// Zonas ordenadas: las del usuario (sus spots favoritos) primero, marcadas.
export function ordenarZonas(aviso, slugsFavoritos = []) {
  const fav = new Set(slugsFavoritos || []);
  const zonas = (aviso?.zonas || []).map((z) => ({ ...z, tuya: (z.spots || []).some((s) => fav.has(s)) }));
  return [...zonas.filter((z) => z.tuya), ...zonas.filter((z) => !z.tuya)];
}

// Todo lo que se pinta (ventana y email), ya en su idioma.
export function resumenAviso(aviso, { idioma = "es", favoritos = [], ahora = Date.now(), maxZonas = 8 } = {}) {
  const l = idiomaValido(idioma);
  const T = TEXTOS[l];
  const zonas = ordenarZonas(aviso, favoritos);
  const tuyas = zonas.filter((z) => z.tuya);
  // Cifras grandes (2026-12-17, tras ver el email): si alguna de sus zonas
  // está en temporal, la línea grande dice cuál («En Bizkaia, hasta 8,7 m…»,
  // con decimal, como en el cuadro) y debajo va la de toda la costa; así no
  // choca con las zonas más fuertes del cuadro. Sin zonas suyas, la de
  // toda la costa (redondeada hacia abajo, como la escribió Mikel).
  const cifras = (lista, decimal) => {
    const olas = lista.map((z) => z.ola).filter(finito);
    const rachas = lista.map((z) => z.racha).filter(finito);
    const olaMax = olas.length ? Math.max(...olas) : null;
    const rachaMax = rachas.length ? Math.max(...rachas) : null;
    const partes = [];
    const olaTxt = olaMax !== null && olaMax >= UMBRAL.olaMediterraneo ? T.ola(decimal ? num(olaMax, l) : Math.floor(olaMax)) : null;
    const rachaK = rachaMax !== null && rachaMax >= 60 ? Math.floor(rachaMax / 5) * 5 : null;
    if (olaTxt) partes.push(olaTxt);
    if (rachaK) partes.push(olaTxt ? T.racha(rachaK) : T.rachaSola(rachaK));
    return partes.join(" · ");
  };
  const minus = (x) => x.charAt(0).toLowerCase() + x.slice(1);
  const costa = cifras(zonas, false);
  const nombreTuyas = tuyas.length === 1 ? (tuyas[0].nombre?.[l] || tuyas[0].nombre?.es || tuyas[0].id) : T.tusZonas;
  const grande = tuyas.length ? T.enZona(nombreTuyas, minus(cifras(tuyas, true))) : costa;
  const general = tuyas.length ? T.general(minus(costa)) : "";
  const tz = (tuyas[0] || zonas[0])?.tz || MAD;
  const peor = (tuyas.length ? peorNucleo(tuyas) : null) || aviso.peor;
  const finde = esFinDeSemana(peor, tz);
  const peorTxt = textoPeor(peor, { tz, idioma: l, ahora });
  const paises = [...new Set(zonas.map((z) => z.pais))].filter((p) => AVISOS_OFICIALES[p]);
  const orden = l === "pt" ? ["PT", "ES"] : ["ES", "PT"];
  paises.sort((a, b) => orden.indexOf(a) - orden.indexOf(b));
  const visibles = zonas.slice(0, maxZonas);
  const r = {
    idioma: l,
    id: aviso.id,
    finde,
    titulo: T.titulo(finde),
    grande,
    general,
    costa,
    peor: peorTxt ? T.peor(peorTxt) : "",
    casa: T.casa(finde),
    rocas: T.rocas,
    barco: T.barco,
    zonasTitulo: T.zonas,
    zonas: visibles.map((z) => ({
      id: z.id,
      nombre: z.nombre?.[l] || z.nombre?.es || z.id,
      nivel: z.nivel,
      nivelTexto: T.nivel[z.nivel] || "",
      color: NIVELES[z.nivel]?.color || NIVELES.naranja.color,
      colorTexto: NIVELES[z.nivel]?.texto || NIVELES.naranja.texto,
      ola: finito(z.ola) ? `${num(z.ola, l)} m` : "",
      periodo: finito(z.periodo) ? `${z.periodo} s` : "",
      racha: finito(z.racha) ? `${Math.round(z.racha)} km/h` : "",
      pico: z.pico ? `${T.pico} ${horaCorta(z.pico, z.tz, l)}` : "",
      tuya: z.tuya,
      tuyaTexto: z.tuya ? T.tuyo : "",
      spot: z.spot || null,
    })),
    masZonas: zonas.length > visibles.length ? T.mas(zonas.length - visibles.length) : "",
    leyenda: T.leyenda,
    ver: T.ver,
    compartir: T.compartir,
    entendido: T.entendido,
    cerrar: T.cerrar,
    pie: T.pie,
    oficiales: paises.map((p) => AVISOS_OFICIALES[p]),
    y: T.y,
    spot: (tuyas[0] || zonas[0])?.spot || null,
  };
  return r;
}

export const ENLACE_COMPARTIR = "https://costaviva.org/empieza?utm_source=whatsapp&utm_medium=social&utm_campaign=temporal";

export function textoCompartir(resumen) {
  const T = TEXTOS[idiomaValido(resumen.idioma)];
  return `${T.wa(resumen)} ${ENLACE_COMPARTIR}`;
}

export function enlaceWhatsApp(resumen) {
  return `https://wa.me/?text=${encodeURIComponent(textoCompartir(resumen))}`;
}

// «Ver cómo llega»: la ficha del spot de la zona en el mapa (con su hora a
// hora). Sin sesión (portada pública), la página pública del spot.
export function enlaceVer(resumen, { conSesion = true, origen = "" } = {}) {
  const s = resumen.spot;
  if (!s || !/^[a-z0-9_-]{1,64}$/i.test(s)) return `${origen}/`;
  return conSesion ? `${origen}/?spot=${encodeURIComponent(s)}` : `${origen}/spots/${encodeURIComponent(s)}`;
}
