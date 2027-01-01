// assets/js/regiones.js
// Regiones de la app y su zona horaria (2026-10-09, fase 0 de Nueva Zelanda).
//
// Antes, "Europe/Madrid" iba fijo en unas 60 líneas: toda la app etiquetaba y
// leía las horas en hora de Madrid, también en Canarias y Portugal. Ahora cada
// punto (spot fijo, ubicación del usuario, salida del diario, boya) saca su
// zona de su región, y las funciones de hora local reciben la zona.
//
// Módulo ES puro, sin dependencias: lo importan los módulos del navegador
// (ventana-actividad.js, diario.html...), las Functions, los scripts y los
// tests. El <script> clásico de index.html lo usa vía window.Regiones.
//
// Decisiones (no cambiar sin Mikel):
//   - Canarias: Atlantic/Canary. Hasta hoy salía en hora de Madrid (una hora
//     de más en mareas, "hora actual" del índice y diario): era un fallo.
//   - Portugal (Europe/Lisbon), Azores (Atlantic/Azores) y Madeira
//     (Atlantic/Madeira): en su hora desde el 2026-10-09 (Mikel lo autorizó
//     tras la fase 0; hasta entonces iban en hora de Madrid, una hora de más,
//     dos en Azores).
//   - ZONA_NEGOCIO: lo que es del negocio en España (crons, informes, emails
//     de suscripción, cupos mensuales, marketing) va en hora de Madrid sea
//     cual sea la región del usuario.
//   - Hemisferio: los datos "general" de especies.json (freza, vedas sin
//     región) son de la Península y solo valen en el hemisferio norte. En el
//     sur cada región tendrá los suyos; nunca se desplazan 6 meses.

export const ZONA_NEGOCIO = "Europe/Madrid";
export const ZONA_POR_DEFECTO = "Europe/Madrid";

// bbox: [latMin, latMax, lonMin, lonMax] cuando la región es una caja; null
// cuando se decide por reglas (ver regionPorCoordenadas, que es la que manda).
const R = (id, nombre, pais, zona, extra = {}) => ({
  id, nombre, pais, zona, zonaOficial: extra.zonaOficial || zona,
  hemisferio: extra.hemisferio || "norte",
  moneda: extra.moneda || "EUR",
  idioma: extra.idioma || "es",
  bbox: extra.bbox || null,
});

export const REGIONES = {
  cantabrico: R("cantabrico", "Cantábrico", "ES", "Europe/Madrid"),
  atlantico_norte: R("atlantico_norte", "Galicia", "ES", "Europe/Madrid"),
  golfo_cadiz: R("golfo_cadiz", "Golfo de Cádiz", "ES", "Europe/Madrid", { bbox: [35.9, 37.5, -7.4, -5.6] }),
  mediterraneo: R("mediterraneo", "Mediterráneo", "ES", "Europe/Madrid"),
  baleares: R("baleares", "Baleares", "ES", "Europe/Madrid", { bbox: [38.5, 40.3, 1.0, 4.6] }),
  canarias: R("canarias", "Canarias", "ES", "Atlantic/Canary", { bbox: [27, 29.6, -18.5, -13] }),
  // Portugal en su hora desde el 2026-10-09 (autorizado por Mikel).
  // Atlantic/Madeira lleva siempre la misma hora que Europe/Lisbon.
  // Portugal, Azores y Madeira en portugués europeo desde el 2026-10-11.
  portugal: R("portugal", "Portugal", "PT", "Europe/Lisbon", { idioma: "pt" }),
  azores: R("azores", "Azores", "PT", "Atlantic/Azores", { idioma: "pt", bbox: [36.8, 39.8, -31.5, -24.5] }),
  madeira: R("madeira", "Madeira", "PT", "Atlantic/Madeira", { idioma: "pt", bbox: [32.3, 33.2, -17.4, -16.1] }),
  // Nueva Zelanda: la caja del mapa de NZ desde el 2026-10-12 (162-186 E,
  // 54-28 S), con Chatham, Kermadec, Auckland Islands y Campbell. Pasa del
  // antimeridiano: -176,5 es 183,5 (enCaja). Chatham va en su hora
  // (Pacific/Chatham, CHATHAM más abajo). Las regiones de pesca de MPI
  // (nz_auckland_kermadec...) llegan en la fase 3.
  nueva_zelanda: R("nueva_zelanda", "Nueva Zelanda", "NZ", "Pacific/Auckland", {
    hemisferio: "sur", moneda: "NZD", idioma: "en", bbox: [-54.0, -28.0, 162.0, 186.0],
  }),
  // Florida (EE. UU., fase 1, 2026-12-24; región OCULTA, solo admin con
  // USA_ACTIVO). Hora del Este; el Panhandle al oeste del Apalachicola va en
  // la del Centro (FLORIDA_CENTRO, abajo). Inglés de EE. UU. por defecto y
  // castellano a elegir (i18n.js), unidades imperiales.
  florida: R("florida", "Florida", "US", "America/New_York", {
    moneda: "USD", idioma: "en", bbox: [24.3, 31.1, -87.8, -79.8],
  }),
};
// Panhandle oeste de Florida: hora del Centro (condado de Bay y al oeste;
// caja aproximada al oeste de 85,35 W).
const FLORIDA_CENTRO = { bbox: [29.5, 31.1, -87.8, -85.35], zona: "America/Chicago" };
// Islas Chatham: misma región, otra hora (UTC+12:45 / +13:45).
const CHATHAM = { bbox: [-44.8, -43.3, 182.8, 184.5], zona: "Pacific/Chatham" };

// Caja [latMin, latMax, lonMin, lonMax]; si pasa del antimeridiano (lonMax >
// 180), una longitud negativa se mira también una vuelta más allá.
const enCaja = (lat, lon, [a, b, c, d]) => {
  const l = d > 180 && lon < c ? lon + 360 : lon;
  return lat >= a && lat <= b && l >= c && l <= d;
};

// Región de un punto. Cajas aproximadas, no límites oficiales (igual que
// zonaPorCoordenadas() de index.html). Las de Iberia son las de siempre
// (antes en ventana-actividad.js, que la reexporta).
export function regionPorCoordenadas(lat, lon) {
  if (enCaja(lat, lon, REGIONES.nueva_zelanda.bbox)) return "nueva_zelanda";
  if (enCaja(lat, lon, REGIONES.florida.bbox)) return "florida";
  if (enCaja(lat, lon, REGIONES.azores.bbox)) return "azores";
  if (enCaja(lat, lon, REGIONES.madeira.bbox)) return "madeira";
  if (enCaja(lat, lon, REGIONES.canarias.bbox)) return "canarias";
  if (enCaja(lat, lon, REGIONES.baleares.bbox)) return "baleares";
  // Golfo de Cádiz español: del Guadiana (-7.4) a Tarifa (-5.6).
  if (enCaja(lat, lon, REGIONES.golfo_cadiz.bbox)) return "golfo_cadiz";
  // Portugal continental: al sur del Miño (41.87) y al oeste del Guadiana.
  if (lat < 41.87 && lon < -7.4) return "portugal";
  // Cantábrico: de Ribadeo (-7.05) a la frontera francesa (y Baiona).
  if (lat >= 43.0 && lon >= -7.05 && lon <= -1.3) return "cantabrico";
  // Galicia (Rías Altas y Baixas).
  if (lat >= 41.87 && lon < -7.05) return "atlantico_norte";
  if (lon > -5.6 && lat < 43.0) return "mediterraneo";
  return "cantabrico";
}

// Áreas de pesca recreativa de MPI en Nueva Zelanda (fase 2 de NZ,
// 2026-10-09): las claves de `presencia`/`freza` de las especies de NZ en
// especies.json y la `region` de functions/_lib/nz/spots-nz.js. Todas son de
// la región "nueva_zelanda" (hora, idioma, hemisferio, país).
export const AREAS_NZ = [
  "nz_auckland_kermadec", "nz_central", "nz_challenger", "nz_south_east", "nz_kaikoura", "nz_southland", "nz_fiordland",
];
// Áreas de gestión de la FWC en Florida (EE. UU., 2026-12-24): las de
// robalo, corvina roja y corvinata de myfwc.com, más los Cayos aparte (ver
// functions/_lib/us/spots-us.js). Claves de `presencia` y de las normas de
// las especies de datos/us/especies-us.json y `region` de los spots.
export const AREAS_US = [
  "us_fl_panhandle", "us_fl_big_bend", "us_fl_tampa_bay", "us_fl_sarasota_bay", "us_fl_charlotte_harbor",
  "us_fl_southwest", "us_fl_keys", "us_fl_southeast", "us_fl_indian_river_lagoon", "us_fl_northeast",
];
// Costa de la FWC para meros y pargos (Golfo o Atlántico; las aguas
// estatales de Monroe, los Cayos, van con el Atlántico).
export const COSTA_AREA_US = {
  us_fl_panhandle: "gulf", us_fl_big_bend: "gulf", us_fl_tampa_bay: "gulf", us_fl_sarasota_bay: "gulf",
  us_fl_charlotte_harbor: "gulf", us_fl_southwest: "gulf", us_fl_keys: "atlantic", us_fl_southeast: "atlantic",
  us_fl_indian_river_lagoon: "atlantic", us_fl_northeast: "atlantic",
};
const regionBase = (id) => (typeof id === "string" && id.startsWith("nz_") ? "nueva_zelanda"
  : typeof id === "string" && id.startsWith("us_fl_") ? "florida" : id);

// País de una región o área ("es" para España y Portugal, "nz", "us"): el de
// las especies que valen allí (especies.json `pais`, "es" si falta).
export function paisDeRegion(id) {
  const b = regionBase(id);
  return b === "nueva_zelanda" ? "nz" : b === "florida" ? "us" : "es";
}

// Área de la FWC de un punto de Florida por coordenadas. APROXIMADA, con
// los límites de la costa de myfwc.com (2026-12-24): Alligator Point
// (84°20,8' W), Fred Howard Park (28°09,35' N), SR 64 de Manatee (27,495 N),
// aeropuerto de Venice (27°04,727' N), Vanderbilt Beach Rd (26°15,227' N),
// la raya Miami-Dade/Monroe (Cayos), Martin/Palm Beach (26,97 N) y Lytle
// Avenue de New Smyrna Beach (29,03 N). test/us-mareas.test.js la compara
// con la región asignada a mano a los 30 spots.
export function areaPescaUS(lat, lon) {
  if (lat < 25.35 && lon < -80.2) return "us_fl_keys";
  const atlantico = lat >= 26.9 ? lon > -81.7 : lon > -80.9;
  if (atlantico) {
    if (lat >= 29.03) return "us_fl_northeast";
    if (lat >= 26.97) return "us_fl_indian_river_lagoon";
    return "us_fl_southeast";
  }
  if (lon < -84.347) return "us_fl_panhandle";
  if (lat >= 28.156) return "us_fl_big_bend";
  if (lat >= 27.495) return "us_fl_tampa_bay";
  if (lat >= 27.079) return "us_fl_sarasota_bay";
  if (lat >= 26.254) return "us_fl_charlotte_harbor";
  return "us_fl_southwest";
}

// Área de MPI de un punto de NZ por coordenadas. APROXIMADA (como las cajas
// de arriba, no son los límites oficiales: la capa de MPI es "for internal
// use only"): Isla Norte o Sur por el estrecho de Cook; en la Norte,
// Auckland/Kermadec al norte de Tirua Point (38,4 S) por el oeste y de la
// bahía de Plenty hasta Cape Runaway (178 E) por el este; en la Sur, la línea
// entre las dos costas separa oeste (Challenger hasta Awarua Point, 44,26 S;
// Fiordland hasta Sand Hill Point, 46,2 S) y este (Challenger hasta Clarence
// Point, 42,17 S; Kaikōura hasta el río Conway, 42,62 S; South-East hasta
// Slope Point, 169 E; Southland al oeste de Slope Point y Stewart).
// test/nz-especies.test.js la compara con la región asignada a mano a los 60
// spots.
export function areaPescaNZ(lat, lon) {
  // Islas de la caja de 2026-10-12: Kermadec (FMA 1) va con Auckland/
  // Kermadec, Chatham (FMA 4) con South-East y las subantárticas (FMA 6) con
  // Southland. Chatham puede llegar como -176,5.
  if (lon < 0) lon += 360;
  if (lat > -32) return "nz_auckland_kermadec";
  if (lon > 180) return "nz_south_east";
  if (lat < -48) return "nz_southland";
  const norte = lat >= -41.7 && (lon >= 174.4 || lat >= -40.4);
  if (norte) {
    if (lon < 175.5) return lat > -38.4 ? "nz_auckland_kermadec" : "nz_central";
    return lat > -38.1 && lon < 178.0 ? "nz_auckland_kermadec" : "nz_central";
  }
  // Línea entre la costa oeste y la este de la Isla Sur.
  const tramos = [[-41.5, 172.5], [-44.0, 170.0], [-46.0, 168.0], [-47.5, 167.0]];
  let corte = 172.5;
  for (let k = 1; k < tramos.length; k++) {
    const [la0, lo0] = tramos[k - 1], [la1, lo1] = tramos[k];
    if (lat <= la0 && lat >= la1) corte = lo0 + ((lat - la0) / (la1 - la0)) * (lo1 - lo0);
    else if (lat < la1 && k === tramos.length - 1) corte = lo1;
  }
  if (lon < corte) {
    if (lat > -44.26) return "nz_challenger";
    if (lat > -46.2) return "nz_fiordland";
    return "nz_southland";
  }
  if (lat > -42.17) return "nz_challenger";
  if (lat > -42.62) return "nz_kaikoura";
  if (lat < -46.2 && lon < 169.0) return "nz_southland";
  return "nz_south_east";
}

// Región de PESCA de un punto: la de regionPorCoordenadas y, en Nueva
// Zelanda, su área de MPI. Es la que usan las especies (presencia, freza,
// tallas) y las reglas; ventana-actividad.js la reexporta como
// regionPorCoordenadas. En España devuelve exactamente lo mismo.
export function regionPescaPorCoordenadas(lat, lon) {
  const r = regionPorCoordenadas(lat, lon);
  if (r === "florida") return areaPescaUS(lat, lon);
  return r === "nueva_zelanda" ? areaPescaNZ(lat, lon) : r;
}

export function zonaDeRegion(id) {
  return REGIONES[regionBase(id)]?.zona || ZONA_POR_DEFECTO;
}

export function hemisferioDeRegion(id) {
  return REGIONES[regionBase(id)]?.hemisferio || "norte";
}

// ¿Valen en esta región los datos "general" de especies.json (freza, vedas
// sin lista de regiones)? Son de la Península: solo en el hemisferio norte.
export function usaDatosGenerales(id) {
  return hemisferioDeRegion(id) === "norte";
}

export function zonaPorCoordenadas(lat, lon) {
  const la = Number(lat), lo = Number(lon);
  if (lat === null || lat === undefined || lon === null || lon === undefined || !Number.isFinite(la) || !Number.isFinite(lo)) {
    return ZONA_POR_DEFECTO;
  }
  if (enCaja(la, lo, CHATHAM.bbox)) return CHATHAM.zona;
  if (enCaja(la, lo, FLORIDA_CENTRO.bbox)) return FLORIDA_CENTRO.zona;
  return zonaDeRegion(regionPorCoordenadas(la, lo));
}

// Zona de un spot (fijo o del usuario), una boya o una salida: la que traiga
// (/prevision manda `zona`; los spots NZ de functions/_lib/nz/spots-nz.js la
// llevan en `tz`, y allí `zona` es la zona geográfica) o la de sus coordenadas.
export function zonaDeSpot(s) {
  if (s?.zona && ZONAS_HORARIAS.has(s.zona)) return s.zona;
  if (s?.tz && ZONAS_HORARIAS.has(s.tz)) return s.tz;
  return zonaPorCoordenadas(s?.lat, s?.lon);
}

// Zonas que admiten el proxy /meteo/ y los adaptadores (lista cerrada).
export const ZONAS_HORARIAS = new Set([
  ...Object.values(REGIONES).flatMap((r) => [r.zona, r.zonaOficial]), CHATHAM.zona, FLORIDA_CENTRO.zona, "UTC", "GMT",
]);

// ---------------------------------------------------------------------------
// Hora local en una zona
// ---------------------------------------------------------------------------
const formateadores = new Map();
// Memoria de los últimos instantes (2026-12-02): formatToParts es lo más caro
// de la ventana de actividad (se pide el mismo amanecer en cada hora y
// especie). Mismo resultado; se vacía al pasar de MAX_MEMO_PARTES.
const memoPartes = new Map();
const MAX_MEMO_PARTES = 4000;
function partes(ms, zona) {
  const z = zona || ZONA_POR_DEFECTO;
  const clave = `${z}|${ms}`;
  const guardado = memoPartes.get(clave);
  if (guardado) return { ...guardado };
  if (memoPartes.size >= MAX_MEMO_PARTES) memoPartes.clear();
  const p = partesSinMemo(ms, z);
  memoPartes.set(clave, p);
  return { ...p };
}
function partesSinMemo(ms, z) {
  let f = formateadores.get(z);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: z, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    });
    formateadores.set(z, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  if (p.hour === "24") p.hour = "00";
  return p;
}

// "AAAA-MM-DDTHH" (sin minutos, como comparaba horaActualMadridISO()).
export function horaLocalISO(zona, fecha = new Date()) {
  const p = partes(+fecha, zona);
  return `${p.year}-${p.month}-${p.day}T${p.hour}`;
}

// "AAAA-MM-DD" local.
export function fechaLocalISO(zona, fecha = new Date()) {
  return horaLocalISO(zona, fecha).slice(0, 10);
}

// "AAAA-MM-DDTHH:MM" local (formato de las horas del modelo con minutos).
export function isoLocal(ms, zona) {
  const p = partes(ms, zona);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Minutos desde la medianoche local del instante `ms`.
export function minutosLocales(ms, zona) {
  const p = partes(ms, zona);
  return Number(p.hour) * 60 + Number(p.minute);
}

// Minutos que la zona va por delante de UTC en el instante `ms`.
export function desfaseMinutos(ms, zona) {
  const p = partes(ms, zona);
  const comoUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((comoUTC - Math.floor(ms / 60000) * 60000) / 60000);
}

// Instante UTC EXACTO de una etiqueta local "AAAA-MM-DDTHH:MM" en `zona`
// (en la hora que se repite al atrasar el reloj, la primera).
export function msDeEtiqueta(etiqueta, zona) {
  const ingenuo = Date.parse(`${etiqueta.slice(0, 16)}:00Z`);
  const desfases = [desfaseMinutos(ingenuo - 864e5, zona), desfaseMinutos(ingenuo + 864e5, zona), desfaseMinutos(ingenuo, zona)];
  const validos = desfases.map((d) => ingenuo - d * 60000).filter((t) => isoLocal(t, zona) === etiqueta.slice(0, 16));
  // En la hora que no existe (al adelantar el reloj), el desfase de antes.
  return validos.length ? Math.min(...validos) : ingenuo - desfases[0] * 60000;
}

// Desfase de la hora estándar (la de invierno de cada hemisferio): el menor
// de enero y julio. Madrid +60, Canarias 0, Auckland +720.
export function desfaseEstandarMinutos(zona) {
  return Math.min(desfaseMinutos(Date.UTC(2026, 0, 15, 12), zona), desfaseMinutos(Date.UTC(2026, 6, 15, 12), zona));
}

// Instante UTC APROXIMADO de una etiqueta local "AAAA-MM-DDTHH:00": se resta
// el desfase estándar, sin horario de verano (error de 1 h como mucho). Es la
// misma aproximación de siempre ("hora de Madrid - 1 h"), que sobra para la
// fase de la luna y el coeficiente astronómico; en Madrid da lo mismo que antes.
export function msAproxDeEtiqueta(etiqueta, zona) {
  return Date.parse(`${etiqueta.slice(0, 16)}:00Z`) - desfaseEstandarMinutos(zona) * 60000;
}

// Parte una lista (spots...) por zona horaria, para pedir a Open-Meteo una
// consulta por zona (sus horas van etiquetadas con UNA zona por consulta).
// Devuelve [{ zona, items, indices }] en orden de primera aparición.
export function agruparPorZona(lista, zonaDe = zonaDeSpot) {
  const grupos = new Map();
  lista.forEach((x, i) => {
    const z = zonaDe(x);
    if (!grupos.has(z)) grupos.set(z, { zona: z, items: [], indices: [] });
    const g = grupos.get(z);
    g.items.push(x);
    g.indices.push(i);
  });
  return [...grupos.values()];
}

// Parámetro timezone=... para Open-Meteo / el proxy /meteo/.
export function paramZona(zona) {
  return `timezone=${encodeURIComponent(zona || ZONA_POR_DEFECTO)}`;
}
