// functions/_lib/fuentes.js
// Fuente de cada variable meteorológica y de mar, SOLO fuentes libres de uso
// comercial (Costaviva cobra suscripciones):
//   - atmósfera: MET Norway (CC BY 4.0; un punto en vivo, varios desde la
//     instantánea atmosfera/todos.json o nz.json), ERA5 para las horas ya
//     pasadas (era5.js) y lo guardado de MET al vuelo (pasado-met.js);
//   - rachas: ECMWF Open Data (rachas-ecmwf.js; MET no las da fuera de
//     Escandinavia);
//   - mar: Copernicus Marine (IBI en España y Portugal, GLOBAL en NZ).
// Lo que ninguna da sale null (nunca inventado).
//
// Nunca Open-Meteo (2026-12-14, Mikel: su API gratuita es solo para uso no
// comercial y no hay plan de pago). Antes había interruptores FUENTE_* y una
// pata de Open-Meteo con su clave de pago; ya no existen: no hay a qué
// cambiar. test/sin-open-meteo.test.js lo vigila en toda la web y los robots.
//
// Cada respuesta lleva `fuentes_datos` (lista de fuentes usadas) y
// `fuentes_variables` (de dónde salió cada variable) para que la página
// muestre la atribución de lo que de verdad pinta. El formato de consulta y
// de respuesta (latitude=..., hourly.wave_height...) es el que usa toda la
// app desde el principio.

import {
  pedirMetNorway, serieDesdeMet, serieAOpenMeteo, interpolarSerie,
  VARIABLES_MET_NORWAY, ATRIBUCION_MET_NORWAY, ATRIBUCION_MET_NORWAY_HTML,
} from "./met-norway.js";
import { pedirCopernicusMar, VARIABLES_COPERNICUS, ATRIBUCION_COPERNICUS, ATRIBUCION_COPERNICUS_HTML } from "./copernicus-mar.js";
import { leerInstantanea, mismoPunto, regionInstantanea } from "./instantaneas.js";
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
      // VTM01_SW1, VMDR_SW1). Sin periodo de pico propio: null.
      "swell_wave_height", "swell_wave_period", "swell_wave_direction", "swell_wave_peak_period",
    ],
    temp_agua: ["sea_surface_temperature"],
    marea: ["sea_level_height_msl"],
    corriente: ["ocean_current_velocity", "ocean_current_direction"],
  },
};

// Fuente libre (uso comercial permitido) de cada API.
export const FUENTE_LIBRE = { forecast: "metno", marine: "copernicus" };
// Variables que la fuente libre da de verdad (las demás salen null).
export const CUBIERTAS_LIBRE = { forecast: VARIABLES_MET_NORWAY, marine: VARIABLES_COPERNICUS };

export const ATRIBUCIONES = {
  metno: ATRIBUCION_MET_NORWAY,
  ecmwf: ATRIBUCION_ECMWF,
  copernicus: `Datos de mar: ${ATRIBUCION_COPERNICUS}`,
  era5: ATRIBUCION_ERA5,
};
export const ATRIBUCIONES_HTML = {
  metno: ATRIBUCION_MET_NORWAY_HTML,
  ecmwf: ATRIBUCION_ECMWF_HTML,
  copernicus: ATRIBUCION_COPERNICUS_HTML,
  era5: ATRIBUCION_ERA5_HTML,
};

// Fuente de cada variable: la libre de su API; las rachas, de ECMWF. Una API
// que no sea forecast/marine no tiene fuente (null). `env` ya no cambia nada
// (se mantiene en la firma por compatibilidad).
export function fuenteDeVariable(api, variable, env = {}) { // eslint-disable-line no-unused-vars
  if (!GRUPOS[api]) return null;
  const f = FUENTE_LIBRE[api];
  return f === "metno" && VARIABLES_ECMWF.has(variable) ? "ecmwf" : f;
}

// Firma corta de las fuentes en uso para una API (para la clave de caché del
// proxy): cambia si cambia la fuente de algún grupo.
export function firmaFuentes(api, env = {}) {
  const grupos = GRUPOS[api];
  if (!grupos) return "";
  return Object.keys(grupos).map((g) => `${g}:${fuenteDeVariable(api, grupos[g][0], env)}`).join(",");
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

// --- MET Norway: un punto en vivo, varios desde la instantánea -------------

// Instantánea de MET de cada región (2026-12-05): España y Portugal en
// atmosfera/todos.json; Nueva Zelanda (spots y rejilla de 2°) aparte, en
// atmosfera/nz.json, para no hacer más grande lo que parsea /prevision.
// Florida (EE. UU., 2026-12-24, oculta) en atmosfera/us.json.
export function rutaInstantaneaMet(coords) {
  const r = regionInstantanea(coords);
  return r === "es" ? "atmosfera/todos.json" : `atmosfera/${r}.json`;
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
  const region = regionInstantanea(coords);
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

// Marca de qué fuente salió el error.
function marcarFallo(e, fuente) {
  if (e && typeof e === "object" && !e.fuenteFallida) e.fuenteFallida = fuente;
  return e;
}

// Pide `consulta` (formato latitude=...&hourly=...) a las fuentes libres y
// devuelve un objeto (una coordenada) o un array (varias). Opciones: env,
// fetchImpl, ahora, cache + origen (caché de MET en el proxy), pasado (false:
// no rellenar horas pasadas con lo guardado, pasado-met.js; para quien solo
// mira de ahora en adelante, como /viento-campo). Si una fuente falla, el
// error sube con `fuenteFallida` (no hay otra fuente a la que volver).
export async function pedirDatosMeteo(api, consulta, { env = {}, fetchImpl = (url, opts) => fetchConTiempo(url, opts, TIEMPO.datos), ahora = Date.now(), cache = null, origen = "", pasado = true } = {}) {
  const qs = typeof consulta === "string" ? consulta.replace(/^\?/, "") : new URLSearchParams(consulta).toString();
  const sp = new URLSearchParams(qs);
  const hourly = listaVars(sp, "hourly");
  const current = listaVars(sp, "current");

  // Reparto de variables por fuente.
  const reparto = new Map();
  for (const [tipo, vars] of [["hourly", hourly], ["current", current]]) {
    for (const v of vars) {
      const f = fuenteDeVariable(api, v, env);
      if (!f) throw new Error(`${api}: sin fuente para ${v}`);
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

  if (!GRUPOS[api] || reparto.size === 0) throw new Error(`${api}: sin variables que pedir`);

  const coords = coordenadas(sp);
  const opciones = { env, fetchImpl, ahora, cache, origen, pasado };
  const partes = await Promise.all(
    [...reparto.entries()].map(async ([fuente, vars]) => {
      try {
        const r = await pedirAdaptador(api, fuente, coords, sp, vars.hourly, vars.current, opciones);
        // ECMWF devuelve { lista, conDatos }: sin datos no se cita la fuente.
        if (r && !Array.isArray(r) && Array.isArray(r.lista)) return { fuente, vars, lista: r.lista, sinDatos: !r.conDatos };
        return { fuente, vars, lista: r };
      } catch (e) {
        throw marcarFallo(e, fuente);
      }
    })
  );

  // Base: la primera fuente; ECMWF (solo rachas, sin elevación) la última.
  const orden = (f) => (f === "ecmwf" ? 1 : 0);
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
