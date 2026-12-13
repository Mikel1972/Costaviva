// functions/_lib/fuentes.js
// Interruptor de fuente POR VARIABLE (2026-10-08) entre Open-Meteo y las
// fuentes gratuitas válidas para uso comercial: MET Norway (atmósfera) y
// Copernicus Marine IBI (mar).
//
// POR QUÉ: Costaviva tiene suscripciones de pago, y la API gratuita de
// Open-Meteo es solo para uso no comercial. Mikel aprobó ("por ahora
// gratis") montar las fuentes gratuitas EN PARALELO, compararlas contra las
// boyas de Puertos del Estado (scripts/fuentes/comparar-boyas.mjs) y cambiar
// variable a variable solo después de ver la comparativa.
//
// POR DEFECTO, FUENTES LIBRES (2026-12-05, Mikel: no hay plan comercial de
// Open-Meteo): atmósfera de MET Norway y mar de Copernicus Marine (IBI en
// España y Portugal, GLOBAL en Nueva Zelanda). Open-Meteo SOLO con
// OPEN_METEO_API_KEY (host comercial): entonces vale FUENTE_*=openmeteo y,
// sin interruptores, Open-Meteo da lo que las libres no tienen (rachas y
// periodo de pico de la mar de fondo). Sin la key, "openmeteo" en un
// interruptor cuenta como la fuente libre y nunca se llama a Open-Meteo
// (test/sin-open-meteo.test.js). Lo que ninguna fuente libre da sale null.
//
// Rachas (2026-12-06): MET Norway no las da fuera de Escandinavia; salen de
// ECMWF Open Data (rachas-ecmwf.js, instantánea del bucket cada 12 h) cuando
// la atmósfera va por la libre. Si esa instantánea falta, null y la
// petición sigue (nunca tumban el resto).
//
// Variables de entorno (Cloudflare Pages, Production y Preview van por
// separado, y hace falta redeploy; en GitHub Actions, variables del repo):
//   FUENTE_ATMOSFERA = metno (defecto) | openmeteo (solo con key)
//   FUENTE_MAR       = copernicus (defecto) | openmeteo (solo con key)
//   y, por encima de esas, por grupo de variables:
//   FUENTE_VIENTO, FUENTE_PRESION, FUENTE_NUBES_LLUVIA, FUENTE_TEMPERATURA
//   FUENTE_OLEAJE, FUENTE_TEMP_AGUA, FUENTE_MAREA, FUENTE_CORRIENTE
// Un valor que no se entiende se ignora (y se avisa en el log).
//
// Cada respuesta lleva `fuentes_datos` (lista de fuentes usadas) para que la
// página muestre la atribución CC BY / Copernicus de lo que de verdad pinta.

import { pedirOpenMeteo, claveOpenMeteo, ATRIBUCION_OPEN_METEO } from "./open-meteo.js";
export { claveOpenMeteo };
import {
  pedirMetNorway, serieDesdeMet, serieAOpenMeteo, interpolarSerie,
  VARIABLES_MET_NORWAY, ATRIBUCION_MET_NORWAY, ATRIBUCION_MET_NORWAY_HTML,
} from "./met-norway.js";
import { pedirCopernicusMar, VARIABLES_COPERNICUS, ATRIBUCION_COPERNICUS, ATRIBUCION_COPERNICUS_HTML } from "./copernicus-mar.js";
import { leerInstantanea, mismoPunto } from "./instantaneas.js";
import { pedirEra5, ventanaPasada, ATRIBUCION_ERA5, ATRIBUCION_ERA5_HTML } from "./era5.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";
import { rellenarPasadoMet } from "./pasado-met.js";
import { pedirRachasEcmwf, VARIABLES_ECMWF, ATRIBUCION_ECMWF, ATRIBUCION_ECMWF_HTML } from "./rachas-ecmwf.js";

export const GRUPOS = {
  forecast: {
    // Rachas en el grupo del viento: MET Norway no las da fuera de Escandinavia
    // (comprobado el 2026-12-05 en /complete para Bizkaia y Auckland); con
    // la fuente libre salen de ECMWF Open Data (2026-12-06).
    viento: ["windspeed_10m", "wind_speed_10m", "winddirection_10m", "wind_direction_10m", "wind_gusts_10m"],
    presion: ["pressure_msl"],
    nubes_lluvia: ["cloudcover", "cloud_cover", "precipitation"],
    temperatura: ["temperature_2m"],
  },
  marine: {
    oleaje: [
      "wave_height", "wave_direction", "wave_period", "wave_peak_period",
      // Mar de fondo: primer tren de mar de fondo de Copernicus (VHM0_SW1,
      // VTM01_SW1, VMDR_SW1). Sin periodo de pico propio: null sin key.
      "swell_wave_height", "swell_wave_period", "swell_wave_direction", "swell_wave_peak_period",
    ],
    temp_agua: ["sea_surface_temperature"],
    marea: ["sea_level_height_msl"],
    corriente: ["ocean_current_velocity", "ocean_current_direction"],
  },
};

const FUENTES_VALIDAS = { forecast: new Set(["openmeteo", "metno"]), marine: new Set(["openmeteo", "copernicus"]) };
const VARIABLE_GENERAL = { forecast: "FUENTE_ATMOSFERA", marine: "FUENTE_MAR" };
// Fuente libre (uso comercial permitido) de cada API: la de por defecto.
export const FUENTE_LIBRE = { forecast: "metno", marine: "copernicus" };
// Variables que la fuente libre da de verdad. Las demás, con key, de
// Open-Meteo; sin key, null.
const CUBIERTAS_LIBRE = { forecast: VARIABLES_MET_NORWAY, marine: VARIABLES_COPERNICUS };

export function hayClaveOpenMeteo(env) {
  return Boolean(claveOpenMeteo(env));
}

export const ATRIBUCIONES = {
  openmeteo: ATRIBUCION_OPEN_METEO,
  metno: ATRIBUCION_MET_NORWAY,
  ecmwf: ATRIBUCION_ECMWF,
  copernicus: `Datos de mar: ${ATRIBUCION_COPERNICUS}`,
  era5: ATRIBUCION_ERA5,
};
export const ATRIBUCIONES_HTML = {
  openmeteo:
    'Datos meteorológicos: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> ' +
    '(<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)',
  metno: ATRIBUCION_MET_NORWAY_HTML,
  ecmwf: ATRIBUCION_ECMWF_HTML,
  copernicus: ATRIBUCION_COPERNICUS_HTML,
  era5: ATRIBUCION_ERA5_HTML,
};

function leerFuente(env, nombre, api) {
  const v = env && typeof env[nombre] === "string" ? env[nombre].trim().toLowerCase() : "";
  if (!v) return null;
  if (FUENTES_VALIDAS[api].has(v)) return v;
  console.warn(`${nombre}=${v} no es una fuente válida para ${api}; se ignora`);
  return null;
}

// Fuente de cada variable según las variables de entorno (2026-12-05):
//   1. FUENTE_<GRUPO> y luego FUENTE_ATMOSFERA / FUENTE_MAR;
//   2. "openmeteo" solo vale con OPEN_METEO_API_KEY; sin ella, la libre;
//   3. sin interruptor, la libre; con key, lo que la libre no da, Open-Meteo.
// Con una API que no sea forecast/marine (archive...), Open-Meteo con key;
// sin key, null (nadie la pide así desde la web).
// Las rachas, cuando tocaría MET Norway (que no las da), van a "ecmwf".
export function fuenteDeVariable(api, variable, env = {}) {
  const f = fuenteDeVariableBase(api, variable, env);
  return f === "metno" && VARIABLES_ECMWF.has(variable) ? "ecmwf" : f;
}

function fuenteDeVariableBase(api, variable, env) {
  const grupos = GRUPOS[api];
  const clave = hayClaveOpenMeteo(env);
  if (!grupos) return clave ? "openmeteo" : null;
  let elegida = null;
  for (const [grupo, vars] of Object.entries(grupos)) {
    if (vars.includes(variable)) {
      elegida = leerFuente(env, `FUENTE_${grupo.toUpperCase()}`, api);
      break;
    }
  }
  elegida ||= leerFuente(env, VARIABLE_GENERAL[api], api);
  const libre = FUENTE_LIBRE[api];
  if (elegida === "openmeteo") return clave ? "openmeteo" : libre;
  if (elegida) return elegida;
  if (clave && !CUBIERTAS_LIBRE[api].has(variable)) return "openmeteo";
  return libre;
}

// Firma corta de las fuentes en uso para una API (para la clave de caché del
// proxy): cambia si cambia la fuente de algún grupo o si aparece la key.
export function firmaFuentes(api, env = {}) {
  const grupos = GRUPOS[api];
  if (!grupos) return "";
  const partes = Object.keys(grupos).map((g) => `${g}:${fuenteDeVariable(api, grupos[g][0], env)}`);
  if (hayClaveOpenMeteo(env)) partes.push("om");
  return partes.join(",");
}

function listaVars(sp, tipo) {
  const v = sp.get(tipo);
  return v ? v.split(",").filter(Boolean) : [];
}

function coordenadas(sp) {
  const lats = (sp.get("latitude") || "").split(",");
  const lons = (sp.get("longitude") || "").split(",");
  if (!lats[0] || lats.length !== lons.length) throw new Error("latitude/longitude no cuadran");
  return lats.map((la, i) => ({ lat: Number(la), lon: Number(lons[i]) }));
}

function consultaCon(sp, hourly, current) {
  const copia = new URLSearchParams(sp);
  copia.delete("hourly");
  copia.delete("current");
  if (hourly.length) copia.set("hourly", hourly.join(","));
  if (current.length) copia.set("current", current.join(","));
  // Las comas de latitude=a,b,c tal cual, como hacía la app.
  return copia.toString().replace(/%2C/gi, ",");
}

// --- MET Norway: un punto en vivo, varios desde la instantánea -------------

// Instantánea de MET de cada región (2026-12-05): España y Portugal en
// atmosfera/todos.json; Nueva Zelanda (spots y rejilla de 2°) aparte, en
// atmosfera/nz.json, para no hacer más grande lo que parsea /prevision.
export function rutaInstantaneaMet(coords) {
  return coords.length && coords.every((c) => c.lat < 0) ? "atmosfera/nz.json" : "atmosfera/todos.json";
}

async function seriesMetNorway(coords, opciones) {
  if (coords.length === 1) {
    const json = await pedirMetNorway(coords[0].lat, coords[0].lon, opciones);
    return [{ serie: serieDesdeMet(json), elevacion: json?.geometry?.coordinates?.[2] ?? null }];
  }
  const ruta = rutaInstantaneaMet(coords);
  const inst = await leerInstantanea(ruta, opciones);
  if (!inst) throw new Error(`instantánea de MET Norway no disponible (${ruta})`);
  const porId = new Map((inst.puntos || []).map((p) => [p.id, p]));
  const paso = inst.rejilla?.paso || 1;
  return coords.map((c) => {
    const spot = (inst.puntos || []).find((p) => p.tipo === "spot" && mismoPunto(p, c));
    if (spot) return { serie: spot.serie, elevacion: spot.elevacion ?? null };
    const la0 = Math.floor(c.lat / paso) * paso;
    const lo0 = Math.floor(c.lon / paso) * paso;
    const fy = (c.lat - la0) / paso;
    const fx = (c.lon - lo0) / paso;
    const id = (la, lo) => `r${+la.toFixed(3)}_${+lo.toFixed(3)}`;
    const esquinas = [id(la0, lo0), id(la0, lo0 + paso), id(la0 + paso, lo0), id(la0 + paso, lo0 + paso)]
      .map((k) => porId.get(k)?.serie || null);
    const pesos = [(1 - fy) * (1 - fx), (1 - fy) * fx, fy * (1 - fx), fy * fx];
    return { serie: interpolarSerie(esquinas, pesos), elevacion: null };
  });
}

async function pedirAdaptador(api, fuente, coords, sp, hourly, current, opciones) {
  // Horas pasadas que MET no tiene y ERA5 aún no ha publicado (~6 días): lo
  // que MET preveía para ellas, guardado al vuelo (pasado-met.js, 2026-12-05).
  const region = rutaInstantaneaMet(coords) === "atmosfera/nz.json" ? "nz" : "es";
  if (api === "forecast" && fuente === "era5") {
    const lista = await pedirEra5(coords, sp, { ...opciones, hourly, current });
    if (opciones.pasado !== false) await rellenarPasadoMet(Array.isArray(lista) ? lista : [lista], coords, sp, hourly, { ...opciones, region });
    return lista;
  }
  if (api === "forecast" && fuente === "metno") {
    const series = await seriesMetNorway(coords, opciones);
    const lista = coords.map((c, i) =>
      serieAOpenMeteo(series[i].serie, sp, { lat: c.lat, lon: c.lon, elevacion: series[i].elevacion, hourly, current, ahora: opciones.ahora })
    );
    if (opciones.pasado !== false) await rellenarPasadoMet(lista, coords, sp, hourly, { ...opciones, region });
    return lista;
  }
  if (api === "forecast" && fuente === "ecmwf") {
    // Nunca lanza: sin instantánea, null (conDatos = false).
    return pedirRachasEcmwf(coords, sp, { ...opciones, hourly, current });
  }
  if (api === "marine" && fuente === "copernicus") {
    return pedirCopernicusMar(coords, sp, { ...opciones, hourly, current });
  }
  throw new Error(`fuente ${fuente} no disponible para ${api}`);
}

// Mezcla las variables de `otra` en `base` (misma coordenada). Las horas se
// casan por etiqueta, no por índice.
function mezclar(base, otra, hourly, current) {
  if (hourly.length && otra.hourly) {
    base.hourly ||= { time: otra.hourly.time };
    base.hourly_units ||= { time: "iso8601" };
    const idx = new Map(otra.hourly.time.map((t, i) => [t, i]));
    for (const v of hourly) {
      base.hourly[v] = base.hourly.time.map((t) => (idx.has(t) ? otra.hourly[v][idx.get(t)] : null));
      base.hourly_units[v] = otra.hourly_units?.[v] ?? "";
    }
  }
  if (current.length && otra.current) {
    base.current ||= { time: otra.current.time, interval: otra.current.interval };
    base.current_units ||= { time: "iso8601", interval: "seconds" };
    for (const v of current) {
      base.current[v] = otra.current[v] ?? null;
      base.current_units[v] = otra.current_units?.[v] ?? "";
    }
  }
  if (otra.aviso) base.aviso = otra.aviso;
}

// Sustituto de pedirOpenMeteo(api, consulta, { apiKey }) que respeta los
// interruptores. Opciones: env (obligatorio para leer interruptores y
// claves), fetchImpl, ahora, cache + origen (caché de MET en el proxy),
// pasado (false: no rellenar horas pasadas con lo guardado, pasado-met.js;
// para quien solo mira de ahora en adelante, como /viento-campo).
//
// Respaldo entre fuentes (solo si hay a dónde ir):
//   - Open-Meteo (con key) responde 429/5xx o no responde -> fuentes libres
//     (2026-10-20, caso "Sopela"; 2026-11-21 también con varios puntos).
//   - Una fuente libre falla (instantánea que falta o caducada, MET caído) y
//     HAY key -> Open-Meteo comercial (2026-12-05).
//   - Sin key, el error de la fuente libre sube tal cual: nunca Open-Meteo.
// La respuesta de respaldo lleva `aviso_respaldo`. Si el respaldo también
// falla, se devuelve el error ORIGINAL.
// 401/403: key caducada o mal puesta (2026-12-05): mejor las libres que nada.
export const ESTADOS_RESPALDO = new Set([401, 403, 429, 500, 502, 503, 504]);
export async function pedirDatosMeteo(api, consulta, opciones = {}) {
  try {
    return await pedirDatosMeteoSinRespaldo(api, consulta, opciones);
  } catch (e) {
    const env = opciones.env || {};
    if (!GRUPOS[api]) throw e;
    let forzada = null;
    let aviso = "";
    if (e.fuenteFallida === "openmeteo") {
      if (!(ESTADOS_RESPALDO.has(e.status) || e.sinRespuesta)) throw e;
      forzada = "gratuitas";
      aviso = `Open-Meteo ${e.status || "sin respuesta"}: fuentes gratuitas`;
    } else if (e.fuenteFallida && hayClaveOpenMeteo(env)) {
      forzada = "openmeteo";
      aviso = `${e.fuenteFallida} no disponible: Open-Meteo (plan comercial)`;
    }
    if (!forzada) throw e;
    try {
      const datos = await pedirDatosMeteoSinRespaldo(api, consulta, { ...opciones, env: envConFuenteForzada(env, forzada) });
      for (const o of Array.isArray(datos) ? datos : [datos]) {
        if (o && typeof o === "object") o.aviso_respaldo = aviso;
      }
      return datos;
    } catch {
      throw e;
    }
  }
}

// Marca de qué fuente salió el error (para decidir el respaldo).
function marcarFallo(e, fuente) {
  if (e && typeof e === "object" && !e.fuenteFallida) e.fuenteFallida = fuente;
  return e;
}

async function pedirDatosMeteoSinRespaldo(api, consulta, { env = {}, fetchImpl = (url, opts) => fetchConTiempo(url, opts, TIEMPO.datos), ahora = Date.now(), cache = null, origen = "", pasado = true } = {}) {
  const qs = typeof consulta === "string" ? consulta.replace(/^\?/, "") : new URLSearchParams(consulta).toString();
  const sp = new URLSearchParams(qs);
  const hourly = listaVars(sp, "hourly");
  const current = listaVars(sp, "current");

  // Reparto de variables por fuente.
  const reparto = new Map();
  for (const [tipo, vars] of [["hourly", hourly], ["current", current]]) {
    for (const v of vars) {
      const f = fuenteDeVariable(api, v, env);
      if (!f) throw new Error(`${api}: sin fuente para ${v} (sin OPEN_METEO_API_KEY)`);
      if (!reparto.has(f)) reparto.set(f, { hourly: [], current: [] });
      reparto.get(f)[tipo].push(v);
    }
  }

  // Pata "pasado" (2026-10-08, fase 2): MET Norway no tiene pasado. Si la
  // consulta es ENTERA de horas ya pasadas (el diario de otro día), lo que
  // iba a MET sale del reanálisis ERA5 (functions/_lib/era5.js).
  if (api === "forecast" && reparto.has("metno") && ventanaPasada(sp, ahora)) {
    reparto.set("era5", reparto.get("metno"));
    reparto.delete("metno");
  }

  // Fuente de cada variable horaria, para quien necesite saberlo hora a hora
  // (viento-metno.js etiqueta el viento de cada bloque de /prevision).
  const fuentesVariables = {};
  for (const [f, vars] of reparto) for (const v of [...vars.hourly, ...vars.current]) fuentesVariables[v] = f;

  const soloOpenMeteo = !GRUPOS[api] || reparto.size === 0 || (reparto.size === 1 && reparto.has("openmeteo"));
  if (soloOpenMeteo) {
    // Solo con key (fuenteDeVariable no elige Open-Meteo sin ella; y
    // pedirOpenMeteo, sin key, no llama a nadie).
    let datos;
    try {
      datos = await pedirOpenMeteo(api, qs, { apiKey: claveOpenMeteo(env), fetchImpl });
    } catch (e) {
      throw marcarFallo(e, "openmeteo");
    }
    for (const o of Array.isArray(datos) ? datos : [datos]) {
      if (o && typeof o === "object") { o.fuentes_datos = ["openmeteo"]; o.fuentes_variables = fuentesVariables; }
    }
    return datos;
  }

  const coords = coordenadas(sp);
  const opciones = { env, fetchImpl, ahora, cache, origen, pasado };
  const partes = await Promise.all(
    [...reparto.entries()].map(async ([fuente, vars]) => {
      try {
        if (fuente === "openmeteo") {
          const d = await pedirOpenMeteo(api, consultaCon(sp, vars.hourly, vars.current), { apiKey: claveOpenMeteo(env), fetchImpl });
          return { fuente, vars, lista: Array.isArray(d) ? d : [d] };
        }
        const r = await pedirAdaptador(api, fuente, coords, sp, vars.hourly, vars.current, opciones);
        // ECMWF devuelve { lista, conDatos }: sin datos no se cita la fuente.
        if (r && !Array.isArray(r) && Array.isArray(r.lista)) return { fuente, vars, lista: r.lista, sinDatos: !r.conDatos };
        return { fuente, vars, lista: r };
      } catch (e) {
        throw marcarFallo(e, fuente);
      }
    })
  );

  // Base: la respuesta de Open-Meteo si la hay (su eje y metadatos), si no la
  // primera fuente; ECMWF (solo rachas, sin elevación) la última.
  const orden = (f) => (f === "openmeteo" ? 0 : f === "ecmwf" ? 2 : 1);
  partes.sort((a, b) => orden(a.fuente) - orden(b.fuente));
  const [primera, ...resto] = partes;
  const propias = (p) => (p.sinDatos ? [] : [p.fuente]);
  // fuentes_datos: la de cada parte y las que el adaptador añadió (p. ej.
  // "metno" si rellenó horas pasadas de ERA5 con lo guardado).
  const salida = primera.lista.map((o) => ({ ...o, fuentes_datos: [...new Set([...propias(primera), ...(o?.fuentes_datos || [])])], fuentes_variables: fuentesVariables }));
  for (const p of resto) {
    salida.forEach((o, i) => {
      if (p.lista[i]) mezclar(o, p.lista[i], p.vars.hourly, p.vars.current);
      for (const f of [...propias(p), ...(p.lista[i]?.fuentes_datos || [])]) if (!o.fuentes_datos.includes(f)) o.fuentes_datos.push(f);
    });
  }
  if (fuentesVariables.wind_gusts_10m === "ecmwf") for (const o of salida) rachaNoMenorQueViento(o);
  return coords.length === 1 ? salida[0] : salida;
}

// La racha nunca por debajo del viento medio de la misma respuesta
// (2026-12-06). Con ECMWF (0,25°) para la racha y MET Norway para el viento
// medio, en algún spot de costa los dos modelos no casan (Cádiz: viento de
// MET 32 km/h y racha de ECMWF 23 a la misma hora) y la app enseñaría
// "viento 32 (rachas de 23)". Una racha es, por definición, al menos el
// viento medio: se sube hasta él. Solo cuando la respuesta trae los dos y en
// las mismas unidades (la misma consulta); nunca se inventa una racha donde
// ECMWF no da nada.
export function rachaNoMenorQueViento(o) {
  const h = o?.hourly;
  const g = h?.wind_gusts_10m;
  const w = h?.windspeed_10m || h?.wind_speed_10m;
  if (!Array.isArray(g) || !Array.isArray(w)) return;
  for (let i = 0; i < g.length; i++) if (g[i] !== null && w[i] !== null && w[i] !== undefined && w[i] > g[i]) g[i] = w[i];
}

// Fuentes usadas en una respuesta (objeto o array), para la atribución.
export function fuentesUsadas(datos) {
  const s = new Set();
  for (const o of Array.isArray(datos) ? datos : [datos]) for (const f of o?.fuentes_datos || []) s.add(f);
  return [...s];
}

// Sin Open-Meteo pase lo que pase (2026-12-13, el diario): el proxy /meteo/
// con `libre=1` quita la key y cualquier interruptor FUENTE_*=openmeteo, así
// que fuenteDeVariable solo puede elegir MET Norway, ERA5, ECMWF o
// Copernicus; lo que solo daría Open-Meteo sale null. Público (no amplía
// nada: solo quita una fuente). Firma de caché propia (sin "om").
export function envSinOpenMeteo(env = {}) {
  const e = { ...env };
  delete e.OPEN_METEO_API_KEY;
  for (const k of Object.keys(e)) {
    if (k.startsWith("FUENTE_") && typeof e[k] === "string" && e[k].trim().toLowerCase() === "openmeteo") delete e[k];
  }
  return e;
}

// Fuente forzada por el selector de administrador del panel de spot
// (2026-10-08, fase 2): solo la honra el proxy /meteo/ DESPUÉS de comprobar
// en el servidor que quien llama es admin (functions/_lib/admin.js). Quita
// los interruptores por grupo y pone los generales.
export const FUENTES_FORZABLES = new Set(["openmeteo", "gratuitas"]);
export function envConFuenteForzada(env, forzada) {
  if (!FUENTES_FORZABLES.has(forzada)) throw new Error(`fuente forzada no válida: ${forzada}`);
  const e = { ...env };
  for (const api of Object.keys(GRUPOS)) for (const g of Object.keys(GRUPOS[api])) delete e[`FUENTE_${g.toUpperCase()}`];
  e.FUENTE_ATMOSFERA = forzada === "gratuitas" ? "metno" : "openmeteo";
  e.FUENTE_MAR = forzada === "gratuitas" ? "copernicus" : "openmeteo";
  return e;
}
