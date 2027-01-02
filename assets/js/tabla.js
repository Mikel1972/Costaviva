// assets/js/tabla.js
//
// Vista de tabla (/tabla, 2026-12-09, Mikel: «para los móviles sería más
// cómodo una "tabla" de ubicaciones cercanas a la persona (más otras
// elegidas), en la que en cada línea aparezcan todos los datos del mapa, de
// las últimas horas y la proyección a una semana»). Lógica PURA, sin DOM ni
// red: columnas de horas, colores de cada celda, mezcla de lo medido (horas
// pasadas) con el modelo (de ahora en adelante), «medido» frente a
// «estimado» y la lista de lugares cercanos. La página la pinta
// assets/js/tabla-vista.js. Tests: test/tabla.test.js.
//
// Reglas que no se negocian:
//   - Horas PASADAS: lo MEDIDO (boya, cámara, radar HF) manda; sin medida,
//     lo que daba el modelo para esa hora, marcado como «modelo» (gris) para
//     que no se confunda con lo medido (Mikel, 2026-12-09: «hay muchas
//     celdas vacías»).
//   - «medido»: spot público cuya previsión se corrige o se contrasta con
//     una medida cercana y reciente (boya a ≤ 40 km con dato de ≤ 4 h, la
//     cámara del spot o una vecina, o una celda de radar HF a ≤ 6 km). El
//     resto (spots sin medida cerca, pueblos, puntos del usuario) es
//     «estimado»: el modelo en ese punto exacto. Es lógica interna: en
//     pantalla solo se rotula «📷 cámara en vivo» (camaraEnVivo) o nada
//     (Mikel, 2026-12-09).
// Umbrales de color: criterio de diseño de Costaviva (los de seguridad,
// los de CONFIG_PLAN del planificador), sin norma oficial.

import { serieHoraria } from "./planificador.js";
import { claseCelda } from "./tabla-escalas.js";
import "./indice-mar.js";
import { esSimulacion, diasDeAntelacion, fechasSimuladas, valorSimulado } from "./simulaciones.js";
import { estadoCamaraSpot } from "./camaras-externas.js";
import { enMarAbierto, fuenteDeDatos } from "./mar-abierto.js";
import { AGUA_CAMARAS_VISIBLE } from "./agua-camaras.js";
import "./caudal-nivel.js";
import "../datos/caudal-normal.js";

export { enMarAbierto, fuenteDeDatos };

export const VERSION_TABLA = 1;
export const CONFIG_TABLA = {
  horas_antes: 4,
  dias: 7,
  // Hasta el final de mañana, una columna por hora; después, cada 3 h.
  dias_horarios: 2,
  paso_largo_h: 3,
  // Huecos del modelo que se rellenan en línea recta (MET va cada 6 h más
  // allá de ~60 h; las rachas de ECMWF, cada 3 h).
  max_hueco_h: 6,
  cerca_max: 12,
  cerca_km: 60,
  // Un pueblo a menos de esto de un spot público es el mismo sitio.
  pueblo_igual_spot_km: 1.5,
  // Medidas (los mismos de correccion-boya.js y corrientes-radar.js).
  boya_max_km: 40,
  boya_max_edad_h: 4,
  camara_max_edad_h: 12,
  // «📷 cámara en vivo»: la fila de camara_estado de una cámara propia solo
  // cuenta si el robot de salud (cada 30 min) la ha comprobado hace ≤ esto
  // (una fila vieja de una cámara retirada no la enciende).
  camara_estado_max_h: 6,
  // Puntos propios fuera del mar abierto: datos del pueblo de costa o spot
  // público más cercano a ≤ esto.
  fuente_datos_max_km: 60,
  radar_max_km: 6,
  ventana: { umbral: 60, margen: 8 },
  // Predicción de los días siguientes (simulaciones por variable): un sitio
  // sin simulación propia toma la del spot público más cercano a ≤ esto
  // (solo variables del mar); un fichero de más de estos días no se usa.
  sim_max_km: 15,
  sim_max_edad_dias: 3,
};

// ---------------------------------------------------------------------------
// Variables (filas del detalle). `porDefecto`: visible sin tocar nada.
// ---------------------------------------------------------------------------
export const VARIABLES = [
  { id: "indice", grupo: "pesca", porDefecto: true },
  { id: "mar", grupo: "pesca", porDefecto: true },
  { id: "ola", grupo: "mar", porDefecto: true },
  { id: "olaAbierto", grupo: "mar", porDefecto: true },
  { id: "periodo", grupo: "mar", porDefecto: true },
  { id: "dirOla", grupo: "mar", porDefecto: true },
  { id: "fondo", grupo: "mar", porDefecto: true },
  { id: "fondoPeriodo", grupo: "mar", porDefecto: false },
  { id: "fondoDir", grupo: "mar", porDefecto: false },
  { id: "viento", grupo: "viento", porDefecto: true },
  { id: "rachas", grupo: "viento", porDefecto: true },
  { id: "dirViento", grupo: "viento", porDefecto: true },
  { id: "tempAgua", grupo: "agua", porDefecto: true },
  // Del día (un valor por día): hoy, lo que se observó o se midió; los días
  // siguientes, la predicción de las simulaciones por variable
  // (diariosFuturos, más abajo). El río aún no tiene predicción.
  { id: "aguaNormal", grupo: "agua", porDefecto: true, diaria: true },
  { id: "clorofila", grupo: "agua", porDefecto: true, diaria: true },
  { id: "frentes", grupo: "agua", porDefecto: true, diaria: true },
  // «Agua (cámara)»: solo con el interruptor de assets/js/agua-camaras.js.
  ...(AGUA_CAMARAS_VISIBLE ? [{ id: "turbidez", grupo: "agua", porDefecto: true, diaria: true }] : []),
  { id: "rio", grupo: "agua", porDefecto: true, diaria: true },
  { id: "marea", grupo: "mar", porDefecto: true },
  { id: "coefMarea", grupo: "mar", porDefecto: true, diaria: true },
  { id: "corriente", grupo: "mar", porDefecto: true },
  { id: "presion", grupo: "cielo", porDefecto: true },
  { id: "lluvia", grupo: "cielo", porDefecto: true },
  { id: "nubes", grupo: "cielo", porDefecto: true },
  { id: "tempAire", grupo: "cielo", porDefecto: true },
  { id: "sol", grupo: "cielo", porDefecto: true },
  { id: "luna", grupo: "cielo", porDefecto: true },
  { id: "solunar", grupo: "cielo", porDefecto: true },
];

// Qué sale en cada fila de la LISTA (Mikel, 2026-12-09: «faltarían
// clorofilas, las temperaturas de agua, mar de fondo…»). Mismo panel ⚙️,
// sección «En la lista».
export const CAMPOS_LISTA = [
  { id: "indice", porDefecto: true },
  { id: "ventana", porDefecto: true },
  { id: "ola", porDefecto: true },
  { id: "fondo", porDefecto: true },
  { id: "viento", porDefecto: true },
  { id: "tempAgua", porDefecto: true },
  { id: "rachas", porDefecto: false },
  { id: "aguaNormal", porDefecto: false },
  { id: "clorofila", porDefecto: false },
  { id: "frentes", porDefecto: false },
  ...(AGUA_CAMARAS_VISIBLE ? [{ id: "turbidez", porDefecto: false }] : []),
  { id: "marea", porDefecto: false },
  { id: "presion", porDefecto: false },
  { id: "lluvia", porDefecto: false },
  { id: "corriente", porDefecto: false },
];
export function camposLista(guardado) {
  let g = guardado;
  if (typeof g === "string") { try { g = JSON.parse(g); } catch { g = null; } }
  const out = {};
  for (const v of CAMPOS_LISTA) out[v.id] = g && typeof g === "object" && typeof g[v.id] === "boolean" ? g[v.id] : v.porDefecto;
  return out;
}
const IDS = new Set(VARIABLES.map((v) => v.id));

// Lo guardado en localStorage (JSON o null) -> { id: true|false } completo.
// Una variable nueva sale con su valor por defecto; ids viejos se ignoran.
export function variablesActivas(guardado) {
  let g = guardado;
  if (typeof g === "string") { try { g = JSON.parse(g); } catch { g = null; } }
  const out = {};
  for (const v of VARIABLES) out[v.id] = g && typeof g === "object" && typeof g[v.id] === "boolean" ? g[v.id] : v.porDefecto;
  return out;
}

// ---------------------------------------------------------------------------
// Horas
// ---------------------------------------------------------------------------
const msUTC = (etiqueta) => Date.parse(`${etiqueta.slice(0, 13)}:00:00Z`);
const etiquetaDe = (ms) => `${new Date(ms).toISOString().slice(0, 13)}:00`;
const pad = (n) => String(n).padStart(2, "0");

// ahora: hora local "AAAA-MM-DDTHH" (o con ":MM"). Las etiquetas son de
// reloj local, como las del modelo (/meteo/* con timezone=...): se cuenta
// con ellas como si fueran UTC, sin cambios de hora por medio (el día del
// cambio sobra o falta una columna; el modelo hace lo mismo).
// Devuelve [{ hora, dia, diaN, h, pasada, ahora, paso, nuevoDia }].
// (Mikel, 2026-12-09: nada de «menos fiable» en los días lejanos: todo lo
// que va desde ahora es una predicción y así se dice, una vez.)
export function columnasHoras(ahora, cfg = CONFIG_TABLA) {
  const t0 = msUTC(ahora);
  const hoy = ahora.slice(0, 10);
  const msHoy = Date.parse(`${hoy}T00:00:00Z`);
  const finHorario = msHoy + cfg.dias_horarios * 864e5; // 00:00 de pasado mañana
  const fin = t0 + cfg.dias * 864e5;
  const cols = [];
  for (let t = t0 - cfg.horas_antes * 3600e3; t <= fin; ) {
    const hora = etiquetaDe(t);
    const dia = hora.slice(0, 10);
    const diaN = Math.round((Date.parse(`${dia}T00:00:00Z`) - msHoy) / 864e5);
    const paso = t < finHorario ? 1 : cfg.paso_largo_h;
    cols.push({
      hora, dia, diaN, h: Number(hora.slice(11, 13)),
      pasada: t < t0, ahora: t === t0, paso,
      nuevoDia: !cols.length || cols[cols.length - 1].dia !== dia,
    });
    if (t + 3600e3 < finHorario) t += 3600e3;
    else {
      // Primera hora múltiplo de 3 desde el final de lo horario.
      const sig = Math.max(t + 3600e3, finHorario);
      const h = new Date(sig).getUTCHours();
      t = sig + ((cfg.paso_largo_h - (h % cfg.paso_largo_h)) % cfg.paso_largo_h) * 3600e3;
    }
  }
  return cols;
}

// Horas de hoy (desde ahora) para el índice de la lista.
export function horasRestantesHoy(ahora) {
  const hoy = ahora.slice(0, 10);
  const out = [];
  for (let h = Number(ahora.slice(11, 13)); h < 24; h++) out.push(`${hoy}T${pad(h)}:00`);
  return out;
}

// ---------------------------------------------------------------------------
// Colores: todos los cortes y sus fuentes, en assets/js/tabla-escalas.js.
// ---------------------------------------------------------------------------
// Clase de color de un valor suelto (la lista y los tests): delega en
// assets/js/tabla-escalas.js, donde están todos los cortes con su fuente.
export function nivelCelda(id, valor, { modalidad = "costa" } = {}) {
  const c = { turbidez: { turbidez: { etiqueta: valor } }, rio: { rio: { nivel: valor } }, aguaNormal: { aguaNormal: { anomalia: valor } }, clorofila: { clorofila: { v: valor } } }[id] || { [id]: valor };
  return claseCelda(id, c, { modalidad });
}

// Índice de mar de una hora de la serie (assets/js/indice-mar.js, la misma
// fórmula que el mapa; 0 = no salgas, 100 = perfecta). La ola de la orilla
// solo si es fiable (h.orillaFiable, planificador.js serieHoraria); si no,
// la de mar abierto.
export function indiceMar(h) {
  if (!h) return null;
  const ola = h.orillaFiable === false && Number.isFinite(h.olaMarAbierto) ? h.olaMarAbierto : h.ola;
  return globalThis.IndiceMar.calcular({
    ola, olaReferencia: Number.isFinite(h.olaMarAbierto) ? h.olaMarAbierto : ola,
    periodo: h.periodo, fondoAltura: h.fondoAltura, fondoPeriodo: h.fondoPeriodo,
    viento: h.viento, dirOla: h.dirOla, dirViento: h.vientoDir,
  });
}

// Corrección por cámara: copia de factorCamara() y horasEntreLocales() de
// functions/_lib/oleaje-camaras.js (como index.html; el test lo compara).
export function factorCamara(cociente, horas, peso = 1, decaimiento = 18) {
  if (!Number.isFinite(cociente) || !Number.isFinite(horas)) return 1;
  const w = Math.max(0, 1 - Math.abs(horas) / decaimiento) * Math.min(1, Math.max(0, peso));
  return +(1 + (cociente - 1) * w).toFixed(4);
}
export function horasEntreLocales(a, b) {
  const pa = Date.parse(`${a.slice(0, 16)}:00Z`), pb = Date.parse(`${b.slice(0, 16)}:00Z`);
  if (!Number.isFinite(pa) || !Number.isFinite(pb)) return null;
  return (pb - pa) / 3600e3;
}

// ---------------------------------------------------------------------------
// Distancias y lugares
// ---------------------------------------------------------------------------
export function distanciaKm(a, b) {
  const R = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, s)));
}

// Pueblos de assets/datos/pueblos-costa.json -> lugares.
export function lugaresDePueblos(json) {
  const filas = Array.isArray(json?.pueblos) ? json.pueblos : [];
  return filas.filter((p) => Array.isArray(p) && Number.isFinite(p[1]) && Number.isFinite(p[2]))
    .map(([nombre, lat, lon, pais]) => ({ id: `pueblo:${pais}:${lat},${lon}`, tipo: "pueblo", nombre, lat, lon, pais }));
}

// Lista de la pantalla: «cerca de ti» (spots públicos y pueblos, los más
// cercanos), favoritos y puntos propios. Sin duplicados (un pueblo pegado a
// un spot público es ese spot). Devuelve [{ ...lugar, km, motivos: Set }].
//   centro: { lat, lon } o null (sin ubicación: solo favoritos y propios)
//   spots: [{ id, slug, nombre, lat, lon }] (públicos), pueblos: [...],
//   propios: [...], favoritos: Set de ids (slug del spot o id del punto)
export function lugaresLista({ centro = null, spots = [], pueblos = [], propios = [], favoritos = new Set(), extras = [], cfg = CONFIG_TABLA } = {}) {
  const conKm = (l) => ({ ...l, km: centro ? distanciaKm(centro, l) : null });
  const sinDuplicar = pueblos.filter((p) => !spots.some((s) => distanciaKm(s, p) < cfg.pueblo_igual_spot_km));
  const salida = new Map();
  const meter = (l, motivo) => {
    const prev = salida.get(l.id);
    if (prev) { prev.motivos.add(motivo); return; }
    salida.set(l.id, { ...conKm(l), motivos: new Set([motivo]) });
  };
  for (const p of propios) meter(p, "propio");
  for (const s of [...spots, ...propios, ...extras]) if (favoritos.has(s.id)) meter(s, "favorito");
  if (centro) {
    const cerca = [...spots, ...sinDuplicar].map(conKm).filter((l) => l.km <= cfg.cerca_km)
      .sort((a, b) => a.km - b.km).slice(0, cfg.cerca_max);
    for (const l of cerca) meter(l, "cerca");
  }
  const orden = (l) => (l.motivos.has("favorito") ? 0 : l.motivos.has("propio") ? 1 : 2);
  return [...salida.values()].sort((a, b) => orden(a) - orden(b) || (a.km ?? 1e9) - (b.km ?? 1e9));
}

// ---------------------------------------------------------------------------
// Medidas: boya, cámara y radar HF
// ---------------------------------------------------------------------------
// boyas: instantánea boyas/copernicus.json ({ id: { nombre, lat, lon,
// serie: [{ hora ISO UTC, hs, dir, tp, temp }], ultima } }).
// La más cercana a ≤ boya_max_km con su última medida de ≤ boya_max_edad_h.
export function boyaCercana(boyas, lugar, { ahoraMs = Date.now(), cfg = CONFIG_TABLA } = {}) {
  let mejor = null;
  for (const [id, b] of Object.entries(boyas || {})) {
    if (id.startsWith("_") || !b || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) continue;
    const u = b.ultima;
    if (!u || !Number.isFinite(u.hs)) continue;
    const edad = (ahoraMs - Date.parse(u.hora)) / 3600e3;
    if (!(edad <= cfg.boya_max_edad_h) || edad < -0.25) continue;
    const km = distanciaKm(lugar, b);
    if (km <= cfg.boya_max_km && (!mejor || km < mejor.km)) mejor = { id, nombre: b.nombre || id, lat: b.lat, lon: b.lon, km: +km.toFixed(1), serie: b.serie || [], ultima: u };
  }
  return mejor;
}

// ¿Medido o estimado? Solo los spots públicos pueden ser «medidos».
export function clasificarLugar(lugar, { boya = null, camara = null, radar = null } = {}) {
  const fuentes = [];
  if (lugar?.tipo === "spot") {
    if (camara) fuentes.push("camara");
    if (boya) fuentes.push("boya");
    if (radar) fuentes.push("radar");
  }
  return { tipo: fuentes.length ? "medido" : "estimado", fuentes };
}

// Cámara del spot (s.oleajeCamara de /prevision) con lectura reciente.
export function camaraReciente(oleajeCamara, { ahoraMs = Date.now(), cfg = CONFIG_TABLA } = {}) {
  const c = oleajeCamara;
  if (!c || !c.fecha) return null;
  const edad = (ahoraMs - Date.parse(c.fecha)) / 3600e3;
  if (!(edad <= cfg.camara_max_edad_h) || edad < -0.25) return null;
  return c;
}

// ---------------------------------------------------------------------------
// «📷 cámara en vivo» (2026-12-09, Mikel: «en cuanto a medido o estimado, pon
// "cámara en vivo" o nada»). La misma regla que el punto verde del mapa
// (estadoCamaraSpot de camaras-externas.js): cámara propia con señal o una de
// terceros que funciona. La lista de cámaras propias (SPOTS_CON_WEBCAM) vive
// en index.html; aquí cuenta como propia la fila de camara_estado del spot
// (`camaras` de /prevision, clave = slug) comprobada hace ≤
// camara_estado_max_h. Sin el estado de las cámaras: nada.
// ---------------------------------------------------------------------------
export function camaraPropiaViva(slug, camaras, { ahoraMs = Date.now(), cfg = CONFIG_TABLA } = {}) {
  const p = slug && camaras ? camaras[slug] : null;
  const edad = p?.comprobadoEn ? (ahoraMs - Date.parse(p.comprobadoEn)) / 3600e3 : Infinity;
  return !!p && !p.sinSenal && edad <= cfg.camara_estado_max_h;
}
export function camaraEnVivo(slug, camaras, { ahoraMs = Date.now(), cfg = CONFIG_TABLA } = {}) {
  if (!slug || !camaras || !Object.keys(camaras).length) return false;
  const propia = camaraPropiaViva(slug, camaras, { ahoraMs, cfg });
  try { return estadoCamaraSpot(slug, propia, camaras) === "verde"; } catch { return false; }
}

// ---------------------------------------------------------------------------
// Puntos de usuario fuera del mar abierto (2026-12-09, Mikel: «Debiera dejar
// marcar un spot en otro punto, como la ría de Bilbao hasta donde se pesca,
// pero a efectos de mostrar datos, el pueblo costero le debiera valer»).
// Con la máscara assets/datos/mar-abierto.json (mismo criterio que los
// pueblos de costa): un punto en una ría-río, un río, una laguna o tierra
// adentro toma los datos del pueblo de costa o spot público en mar abierto
// más cercano y lo dice («datos de Getxo (a 6 km)»). En mar abierto, o sin
// máscara, sus propios datos. Devuelve los lugares con `datosDe` puesto
// ({ lugar, nombre, km }) o quitado.
// ---------------------------------------------------------------------------
export function conFuenteDeDatos(lugares, { mascara, pueblos = [], spots = [], cfg = CONFIG_TABLA } = {}) {
  return (lugares || []).map((l) => {
    if (l.tipo !== "propio" && l.tipo !== "publico_usuario") return l;
    const f = mascara ? fuenteDeDatos(l, { mascara, pueblos, spots, maxKm: cfg.fuente_datos_max_km }) : null;
    const { datosDe, ...resto } = l;
    return f ? { ...resto, datosDe: f } : resto;
  });
}

// Medidas de las horas pasadas, por etiqueta local de la columna:
// { "AAAA-MM-DDTHH:00": { olaAbierto, periodo, dirOla, tempAgua, ola, corriente, dirCorriente, fuente } }.
//   isoLocal(ms, zona) -> "AAAA-MM-DDTHH:MM" (regiones.js; se inyecta).
export function medidasPasadas({ boya = null, camara = null, radar = null, zona, isoLocal }) {
  const out = {};
  const poner = (ms, datos) => {
    if (!Number.isFinite(ms)) return;
    // A la hora en punto más cercana.
    const k = `${isoLocal(ms + 30 * 60e3, zona).slice(0, 13)}:00`;
    out[k] = { ...(out[k] || {}), ...datos };
  };
  for (const m of boya?.serie || []) {
    if (!Number.isFinite(m.hs)) continue;
    poner(Date.parse(m.hora), {
      olaAbierto: m.hs, periodo: Number.isFinite(m.tp) ? m.tp : undefined, dirOla: Number.isFinite(m.dir) ? m.dir : undefined,
      tempAgua: Number.isFinite(m.temp) ? m.temp : undefined, fuente: { boya: boya.nombre, km: boya.km },
    });
  }
  if (camara && Number.isFinite(camara.estimacion)) {
    poner(Date.parse(camara.fecha), { ola: camara.estimacion, fuenteOla: { camara: camara.nombre || camara.camara } });
  }
  if (radar && Number.isFinite(radar.kn)) {
    const ms = Date.parse(String(radar.hora).endsWith("Z") ? radar.hora : `${radar.hora}Z`);
    poner(ms, { corriente: radar.kn, dirCorriente: radar.hacia_grados, fuenteCorriente: { radar: radar.red, km: radar.km } });
  }
  // Sin undefined: una medida sin ese dato no pisa nada.
  for (const k of Object.keys(out)) for (const c of Object.keys(out[k])) if (out[k][c] === undefined) delete out[k][c];
  return out;
}

// ---------------------------------------------------------------------------
// Serie del modelo (/meteo/marine + /meteo/forecast) con lo que la tabla
// enseña además de lo del índice: rachas, nubes, temperatura del aire y
// corriente. La ola, como el planificador y la ficha del spot.
//   orilla: true solo en spots públicos con zonaOleaje (estimación en la
//   playa); en lo demás, el modelo en el punto (mar abierto).
//   correccion(hora) -> factor de la ola (cámara o boya; 1 sin medida).
// ---------------------------------------------------------------------------
// Rellena en línea recta los huecos de hasta maxHueco horas entre dos
// valores (nunca antes del primero ni después del último). Con `circular`,
// por el camino corto de la rosa (direcciones en grados). Devuelve los
// índices rellenados.
export function interpolarHuecos(valores, { maxHueco = CONFIG_TABLA.max_hueco_h, circular = false } = {}) {
  const hechos = [];
  let previo = -1;
  for (let i = 0; i < valores.length; i++) {
    if (!Number.isFinite(valores[i])) continue;
    const hueco = i - previo - 1;
    if (previo >= 0 && hueco > 0 && hueco < maxHueco) {
      const a = valores[previo], b = valores[i];
      let d = b - a;
      if (circular) d = ((((d + 180) % 360) + 360) % 360) - 180;
      for (let k = previo + 1; k < i; k++) {
        const f = (k - previo) / (i - previo);
        let v = a + d * f;
        if (circular) v = ((v % 360) + 360) % 360;
        valores[k] = +v.toFixed(2);
        hechos.push(k);
      }
    }
    previo = i;
  }
  return hechos;
}
const CONTINUAS = [["viento", false], ["vientoDir", true], ["rachas", false], ["presion", false], ["tempAire", false], ["nubes", false]];

export function serieModelo(lugar, marino, tiempo, { orilla = false, correccion = null } = {}) {
  const base = serieHoraria(lugar, marino, tiempo, { orilla });
  const th = tiempo?.hourly || {}, mh = marino?.hourly || {};
  const it = new Map((th.time || []).map((t, i) => [t, i]));
  const im = new Map((mh.time || []).map((t, i) => [t, i]));
  const serie = base.map((h) => {
    const i = it.get(h.hora), j = im.get(h.hora);
    const f = correccion ? correccion(h.hora) : 1;
    const por = (x) => (Number.isFinite(x) ? x * f : x);
    return {
      ...h,
      ola: por(h.ola), olaMarAbierto: por(h.olaMarAbierto), fondoAltura: por(h.fondoAltura),
      nubes: i === undefined ? null : th.cloudcover?.[i] ?? th.cloud_cover?.[i] ?? null,
      tempAire: i === undefined ? null : th.temperature_2m?.[i] ?? null,
      // Open-Meteo/Copernicus dan la corriente en km/h; en la tabla, nudos.
      corriente: j === undefined || !Number.isFinite(mh.ocean_current_velocity?.[j]) ? null : mh.ocean_current_velocity[j] / 1.852,
      dirCorriente: j === undefined ? null : mh.ocean_current_direction?.[j] ?? null,
    };
  });
  // Huecos del modelo (MET cada 6 h más allá de ~60 h; rachas cada 3 h):
  // en línea recta, marcados en h.interp (la vista no los distingue).
  for (const [campo, circular] of CONTINUAS) {
    const v = serie.map((h) => h[campo]);
    for (const k of interpolarHuecos(v, { circular })) {
      serie[k][campo] = v[k];
      (serie[k].interp ||= []).push(campo);
    }
  }
  return serie;
}

// Marea: tendencia de cada hora y marcas de pleamar/bajamar (máximo o
// mínimo local del nivel del mar del modelo). { hora: { tend, marca } }.
export function marea(horas) {
  const out = {};
  const v = horas.map((h) => (Number.isFinite(h.nivelMar) ? h.nivelMar : null));
  for (let i = 0; i < horas.length; i++) {
    if (v[i] === null) continue;
    const a = v[i - 1] ?? null, b = v[i + 1] ?? null;
    let marca = null;
    if (a !== null && b !== null) {
      if (v[i] > a && v[i] >= b) marca = "pleamar";
      else if (v[i] < a && v[i] <= b) marca = "bajamar";
    }
    const tend = b !== null ? (b > v[i] ? "sube" : b < v[i] ? "baja" : null) : a !== null ? (v[i] > a ? "sube" : v[i] < a ? "baja" : null) : null;
    out[horas[i].hora] = { tend, marca };
  }
  return out;
}

// Tendencia de la presión en 3 h (hPa): «sube» ≥ +1, «baja» ≤ −1.
export function tendenciaPresion(horas, i) {
  const a = horas[i - 3]?.presion, b = horas[i]?.presion;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const d = b - a;
  return { dif: +d.toFixed(1), tend: d >= 1 ? "sube" : d <= -1 ? "baja" : "estable" };
}

// Celdas de una fila de lugar: para cada columna, los valores.
//   Pasadas: SOLO medidas[col.hora] (o vacío). Nunca el modelo.
//   Ahora y futuro: el modelo; en columnas de 3 h, la lluvia es la suma
//   de esas 3 h y las rachas, la máxima.
// notas: { hora: { nota, especie } } del índice de pesca (opcional).
//   diarios: lo del día (clorofila, frentes, turbidez, río, agua frente a lo
//   normal, coeficiente): solo en la columna de «ahora».
//   futuros: { "AAAA-MM-DD": { clorofila, frentes, turbidez, aguaNormal } }
//   (diariosFuturos): la predicción de esas filas en los días siguientes.
export function celdas(columnas, horas, { medidas = {}, notas = {}, diarios = {}, futuros = {} } = {}) {
  const porHora = new Map(horas.map((h, i) => [h.hora, i]));
  const mareas = marea(horas);
  // Altura de la marea sobre el nivel más bajo de la serie (como /prevision:
  // altura − mínimo de la ventana), no sobre el nivel medio del modelo.
  const niveles = horas.map((h) => h.nivelMar).filter(Number.isFinite);
  const minNivel = niveles.length ? Math.min(...niveles) : 0;
  return columnas.map((c) => {
    const delDia = c.diaN === 0 ? diarios : c.diaN > 0 ? futuros[c.dia] || {} : {};
    const i = porHora.get(c.hora);
    // Pasado: lo medido manda; lo demás, el modelo de esa hora («modelo»).
    const m = c.pasada ? medidas[c.hora] || null : null;
    const medidos = m ? Object.keys(m).filter((k) => !k.startsWith("fuente")) : [];
    const extra = c.pasada ? { pasadoModelo: true, medido: !!m, medidos, ...(m || {}) } : {};
    if (i === undefined) return { hora: c.hora, sinDato: true, ...delDia, ...extra };
    const h = horas[i];
    let lluvia = h.lluvia, rachas = h.rachas;
    if (c.paso > 1) {
      const tramo = horas.slice(i, i + c.paso);
      const ll = tramo.map((x) => x.lluvia).filter(Number.isFinite);
      const ra = tramo.map((x) => x.rachas).filter(Number.isFinite);
      lluvia = ll.length ? +ll.reduce((s, x) => s + x, 0).toFixed(1) : null;
      rachas = ra.length ? Math.max(...ra) : null;
    }
    const n = notas[c.hora];
    return {
      hora: c.hora, modelo: true,
      indice: n?.nota ?? null, especie: n?.especie ?? null,
      mar: indiceMar(h),
      ola: h.ola, olaAbierto: h.olaMarAbierto, periodo: h.periodo, dirOla: h.dirOla,
      fondo: h.fondoAltura, fondoPeriodo: h.fondoPeriodo, fondoDir: h.fondoDir,
      viento: h.viento, rachas, dirViento: h.vientoDir,
      tempAgua: h.tempAgua, nivelMar: Number.isFinite(h.nivelMar) ? +(h.nivelMar - minNivel).toFixed(2) : null, mareaTend: mareas[h.hora]?.tend ?? null, mareaMarca: mareas[h.hora]?.marca ?? null,
      corriente: h.corriente ?? null, dirCorriente: h.dirCorriente ?? null,
      presion: h.presion, presionTend: tendenciaPresion(horas, i)?.tend ?? null,
      lluvia, nubes: h.nubes ?? null, tempAire: h.tempAire ?? null,
      ...delDia,
      ...extra,
    };
  });
}

// ---------------------------------------------------------------------------
// Mejor ventana del día (como el planificador y VA.mejoresVentanas): horas
// seguidas ≥ umbral y a ≤ margen de la mejor hora del día. Sin ninguna
// «buena», la mejor hora suelta. notas: [{ hora, nota }] (de un mismo día).
// Devuelve { desde: "HH", hasta: "HH" (exclusiva), nota, buena } o null.
// ---------------------------------------------------------------------------
export function mejorVentana(notas, cfg = CONFIG_TABLA.ventana) {
  const validas = notas.filter((n) => Number.isFinite(n?.nota));
  if (!validas.length) return null;
  const mejor = Math.max(...validas.map((n) => n.nota));
  const corte = Math.max(cfg.umbral, mejor - cfg.margen);
  if (mejor < cfg.umbral) {
    const n = validas.find((x) => x.nota === mejor);
    const h = Number(n.hora.slice(11, 13));
    return { desde: pad(h), hasta: pad(h + 1), nota: Math.round(mejor), buena: false };
  }
  let tramo = null, elegido = null;
  const cerrar = () => {
    if (!tramo) return;
    const max = Math.max(...tramo.map((x) => x.nota));
    if (!elegido || max > elegido.max || (max === elegido.max && tramo.length > elegido.tramo.length)) elegido = { tramo, max };
    tramo = null;
  };
  let anterior = null;
  for (const n of validas) {
    const seguida = anterior && msUTC(n.hora) - msUTC(anterior.hora) === 3600e3;
    if (n.nota >= corte) {
      if (tramo && seguida) tramo.push(n); else { cerrar(); tramo = [n]; }
    } else cerrar();
    anterior = n;
  }
  cerrar();
  const t = elegido.tramo;
  return { desde: t[0].hora.slice(11, 13), hasta: pad(Number(t[t.length - 1].hora.slice(11, 13)) + 1), nota: Math.round(elegido.max), buena: true };
}

// Fase de la luna en emoji (fracción del mes sinódico de VA.faseLunar).
export function emojiLuna(fraccion) {
  if (!Number.isFinite(fraccion)) return "";
  const i = Math.round(fraccion * 8) % 8;
  return ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"][i];
}

// Rumbo de 16 puntos (de dónde viene) y flecha hacia dónde va.
const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const rumbo16 = (g) => (Number.isFinite(g) ? RUMBOS[Math.round((((g % 360) + 360) % 360) / 22.5) % 16] : "");

// Río más cercano a un lugar: el de rios.json cuyo spot de costa es este
// lugar, o cuya desembocadura (último punto) está a ≤ maxKm. Con el caudal
// real de /prevision (`caudales[slugCaudal]`), clasificado con
// assets/js/caudal-nivel.js (frente al caudal normal histórico del mes y sus
// niveles oficiales): { rio, caudal, nivel: "bajo"|"normal"|"alto"|null, grado,
// veces_base, umbralOficial, km }. Sin caudal real, null (no se inventa).
export function rioDeLugar(rios, caudales, lugar, maxKm = 8, { fecha = null } = {}) {
  let mejor = null;
  for (const r of rios || []) {
    const boca = r.puntos?.[r.puntos.length - 1];
    const km = r.spotCosta && r.spotCosta === lugar.id ? 0 : boca && Number.isFinite(boca.lat) ? distanciaKm(lugar, boca) : Infinity;
    if (km > maxKm) continue;
    for (const p of r.puntos || []) {
      const c = p.slugCaudal ? caudales?.[p.slugCaudal] : null;
      const caudal = c && !c.error ? c.caudal ?? c.valor ?? null : null;
      if (!Number.isFinite(caudal)) continue;
      const alto = c.umbralAlto ?? null;
      const k = globalThis.CaudalNivel.clasificar({ ...c, caudal }, { clave: p.slugCaudal, fecha });
      const umbralOficial = k.oficial === "alarma" ? alto : k.oficial === "aviso" ? c.umbralBajo ?? null : null;
      if (!mejor || km < mejor.km) mejor = { rio: r.rio, caudal: +caudal.toFixed(1), nivel: k.nivel, grado: k.grado, veces_base: k.veces, km: +km.toFixed(1), estacion: c.estacion || null, umbralAlto: alto, umbralOficial };
      break;
    }
  }
  return mejor;
}

// Turbidez de la cámara del spot (/prevision turbidez[slug]) solo si la
// lectura es de hoy o de ayer (como «💧 Agua hoy» de las fichas).
export function turbidezVigente(t, hoy) {
  if (!t?.etiqueta || !t.actualizado) return null;
  const dias = Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${String(t.actualizado).slice(0, 10)}T12:00:00Z`)) / 864e5);
  return dias >= 0 && dias <= 1 ? { etiqueta: t.etiqueta, fecha: String(t.actualizado).slice(0, 10) } : null;
}

// ---------------------------------------------------------------------------
// Buscador (2026-12-09, Mikel: «debiera haber un campo para buscar un spot,
// no solo la lista»): sobre las listas que ya están en el navegador (spots
// públicos, pueblos de costa, puntos propios y favoritos), sin red. Sin
// tildes ni mayúsculas: «santona» encuentra Santoña.
// ---------------------------------------------------------------------------
export function normalizar(s) {
  return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
// Orden: empieza por lo escrito > alguna palabra empieza > lo contiene; a
// igualdad, spots y puntos propios antes que pueblos, y luego lo más cercano.
export function buscarLugares(texto, lugares, { centro = null, max = 8 } = {}) {
  const q = normalizar(texto);
  if (q.length < 2) return [];
  const tipoOrden = { propio: 0, spot: 1, publico_usuario: 2, pueblo: 3 };
  const vistos = new Set();
  const out = [];
  for (const l of lugares) {
    if (!l || vistos.has(l.id)) continue;
    const n = normalizar(l.nombre);
    let rango = n.startsWith(q) ? 0 : n.split(/[\s,()/-]+/).some((p) => p.startsWith(q)) ? 1 : n.includes(q) ? 2 : -1;
    if (rango < 0) continue;
    vistos.add(l.id);
    out.push({ ...l, km: centro ? distanciaKm(centro, l) : null, rango });
  }
  return out.sort((a, b) => a.rango - b.rango || (tipoOrden[a.tipo] ?? 9) - (tipoOrden[b.tipo] ?? 9) || (a.km ?? 0) - (b.km ?? 0) || a.nombre.localeCompare(b.nombre)).slice(0, max);
}

// ---------------------------------------------------------------------------
// Predicción de las filas del día en los días siguientes (2026-12-09, Mikel:
// «respecto a la clorofila, agua y demás, debes estimar para los siguientes
// días»). Sale del fichero de simulaciones por variable
// (assets/js/simulaciones.js, robot simulaciones.yml): se enseña SIEMPRE,
// sea o no `publicable` (Mikel quiere ver una estimación; todo lo futuro ya
// se llama «predicción»). La evaluación del robot sigue igual: mide cada
// noche si cada método gana a la persistencia.
//   - Spots públicos: su propia simulación (por slug).
//   - Pueblos, puntos propios o spots sin ella: la del spot público más
//     cercano a ≤ sim_max_km, solo para el mar (agua frente a lo normal,
//     clorofila, frente), y se dice en la casilla («estimación del spot X a
//     N km»). La cámara (claridad) es la de ESE spot: solo en el propio spot.
//   - Río: sin predicción (el robot aún no tiene histórico de caudales).
// sim: el fichero (ultimo.json); spots: [{ slug, nombre, lat, lon }];
// hoy: "AAAA-MM-DD" local del sitio. Devuelve { fecha: { fila: casilla } }
// solo con fechas posteriores a hoy.
// ---------------------------------------------------------------------------
export const FILAS_SIMULADAS = {
  aguaNormal: "anomalia",
  clorofila: "clorofila",
  frentes: "frente",
  // La predicción de la cámara, solo con el interruptor (agua-camaras.js).
  ...(AGUA_CAMARAS_VISIBLE ? { turbidez: "claridad" } : {}),
};
const SOLO_PROPIO_SPOT = new Set(["turbidez"]);

function casillaSimulada(fila, sim, slug, fecha) {
  const x = valorSimulado(sim, slug, fecha, FILAS_SIMULADAS[fila], { soloPublicable: false });
  if (!x) return null;
  switch (fila) {
    case "clorofila": return Number.isFinite(x.valor) ? { v: x.valor, nivel: x.nivel ?? null, fecha } : null;
    case "aguaNormal": {
      if (!Number.isFinite(x.valor)) return null;
      const r = valorSimulado(sim, slug, fecha, "racha", { soloPublicable: false });
      const estado = r && ["calor", "frio", "normal"].includes(r.valor) ? r.valor : null;
      return { anomalia: x.valor, estado, dias: Number.isFinite(r?.dias) ? r.dias : null, fecha };
    }
    case "frentes": {
      // valor null = ningún frente a menos de max_km del fichero (50 km).
      if (x.valor !== null && !Number.isFinite(x.valor)) return null;
      return { km: x.valor, maxKm: sim.variables?.frente?.max_km ?? null, fecha };
    }
    case "turbidez": {
      if (!["no turbia", "turbia", "muy turbia"].includes(x.valor)) return null;
      const p = x.banda && Number.isFinite(x.banda[x.valor]) ? x.banda[x.valor] : null;
      return { etiqueta: x.valor, probabilidad: p, fecha };
    }
    default: return null;
  }
}

export function diariosFuturos(sim, lugar, spots = [], { hoy, cfg = CONFIG_TABLA } = {}) {
  const out = {};
  if (!esSimulacion(sim) || !lugar || !/^\d{4}-\d{2}-\d{2}$/.test(hoy || "")) return out;
  // Fichero viejo (el robot no ha corrido): mejor nada que días pasados.
  const edad = diasDeAntelacion(sim, hoy);
  if (edad === null || edad > cfg.sim_max_edad_dias) return out;
  const propio = lugar.tipo === "spot" && lugar.slug && sim.spots[lugar.slug] ? lugar.slug : null;
  const candidatos = (spots || [])
    .filter((s) => s?.slug && sim.spots[s.slug] && Number.isFinite(s.lat) && Number.isFinite(s.lon))
    .map((s) => ({ slug: s.slug, nombre: s.nombre || s.slug, km: s.slug === propio ? 0 : distanciaKm(lugar, s) }))
    .filter((s) => s.km <= cfg.sim_max_km)
    .sort((a, b) => a.km - b.km);
  if (propio && !candidatos.some((s) => s.slug === propio)) candidatos.unshift({ slug: propio, nombre: lugar.nombre || propio, km: 0 });
  for (const fila of Object.keys(FILAS_SIMULADAS)) {
    const posibles = SOLO_PROPIO_SPOT.has(fila) ? candidatos.filter((s) => s.slug === propio) : candidatos;
    for (const s of posibles) {
      const fechas = fechasSimuladas(sim, s.slug).filter((f) => f > hoy);
      let alguna = false;
      for (const f of fechas) {
        const c = casillaSimulada(fila, sim, s.slug, f);
        if (!c) continue;
        alguna = true;
        (out[f] ||= {})[fila] = { ...c, prediccion: { slug: s.slug, nombre: s.nombre, km: +s.km.toFixed(1), propio: s.slug === propio } };
      }
      // El más cercano con esa variable; si no tiene, el siguiente.
      if (alguna) break;
    }
  }
  return out;
}
