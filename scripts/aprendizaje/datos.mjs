// scripts/aprendizaje/datos.mjs
//
// Entrada/salida del aprendizaje semanal: lo único que habla con la red o
// con git. Todo lo demás (casos, métricas, ajuste, deriva) es puro.
//
//   - Supabase con la service_role, SOLO LECTURA: salidas_pesca, capturas,
//     perfiles (para quitar las cuentas de prueba y a quien se opuso a las
//     estadísticas anónimas) y administradores (los
//     datos del dueño se pueden publicar agregados aunque sea uno solo).
//   - Fuentes libres de uso comercial (functions/_lib/fuentes.js: Copernicus
//     Marine, MET Norway, ERA5): series horarias de la fecha de cada salida
//     reciente para recalcular el índice. Solo cubren ~8 días hacia atrás;
//     las salidas más antiguas se quedan con los términos que guardó el
//     diario. Nunca Open-Meteo (2026-12-14).
//   - git: fecha del último commit de cada fichero de datos-robots (frescura).

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pedirDatosMeteo } from "../../functions/_lib/fuentes.js";
import { SPOTS } from "../../functions/prevision.js";
import { agruparPorZona, zonaPorCoordenadas } from "../../assets/js/regiones.js";
import { usuariosExcluidos } from "./casos.mjs";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

export function leerJSON(ruta, defecto = null) {
  try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return defecto; }
}

export function leerJSONL(ruta) {
  if (!existsSync(ruta)) return [];
  return readFileSync(ruta, "utf8").split("\n").filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
}

export function ultimoCommit(raiz, ruta) {
  try {
    const r = execFileSync("git", ["-C", raiz, "log", "-1", "--format=%cI", "--", ruta], { encoding: "utf8" }).trim();
    return r || null;
  } catch { return null; }
}

// ---------------------------------------------------------------------------
// Supabase (service_role, solo GET)
// ---------------------------------------------------------------------------
async function leerTodo(url, key, tabla, select, orden = "creado_en.asc") {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const r = await fetchConTiempo(`${url}/rest/v1/${tabla}?select=${select}&order=${orden}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${desde}-${desde + 999}` },
    }, TIEMPO.lote);
    if (!r.ok) {
      const e = new Error(`${tabla}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
      e.status = r.status;
      throw e;
    }
    const pagina = await r.json();
    filas.push(...pagina);
    if (pagina.length < 1000) return filas;
  }
}

const COLS_SALIDA = "id,user_id,fecha,hora_inicio,hora_fin,tipo_salida,lat,lon,spot_slug,concluida,creado_en,luna_fase";
const COLS_INDICE = "indice_version,indice_puntuacion,indice_especie,indice_factores,condiciones_estado,viento_kmh,oleaje_altura_max,presion_valor,temp_agua";

export async function leerDiario({ url, key, emailsPrueba = [] }) {
  const errores = [];
  let salidas;
  try {
    // picadas (migración 20261108230000): si aún no existe, se lee sin ella.
    try {
      salidas = await leerTodo(url, key, "salidas_pesca", `${COLS_SALIDA},picadas,${COLS_INDICE}`);
    } catch (e) {
      if (e.status !== 400) throw e;
      errores.push("salidas_pesca sin la columna picadas (migración 20261108230000)");
      salidas = await leerTodo(url, key, "salidas_pesca", `${COLS_SALIDA},${COLS_INDICE}`);
    }
  } catch (e) {
    // Las columnas indice_* (migración 20261008120000, aplicada): si un día
    // faltaran (trampa 10), se sigue sin ellas y se avisa.
    if (e.status !== 400) throw e;
    errores.push("salidas_pesca sin las columnas indice_* (migración 20261008120000): solo se puede recalcular con series");
    salidas = await leerTodo(url, key, "salidas_pesca", COLS_SALIDA);
  }
  // Talla calculada por la foto y medida (migración 20261109090000): si aún
  // no existen las columnas, se lee sin ellas.
  // Peso calculado y pesado (migración 20261109180000): igual, con su escalón.
  let capturas;
  // hora y marea de cada captura (2026-09-19): momentos de actividad.
  const COLS_CAP = "salida_id,especie,creado_en,hora,marea_altura,marea_tendencia";
  const COLS_TALLA = "talla_cm,talla_estimada_cm,talla_medida,especie_estimada";
  // Devueltas al mar (migración 20261213120000): recuentos con `cantidad`.
  try {
    capturas = await leerTodo(url, key, "capturas", `${COLS_CAP},${COLS_TALLA},peso_g,peso_estimado_g,peso_medido,condiciones,devuelta,cantidad`);
  } catch (e00) {
    if (e00.status !== 400) throw e00;
    errores.push("capturas sin devuelta/cantidad (migración 20261213120000)");
  }
  if (!capturas) try {
    try {
      // condiciones de cada captura (migración 20261116120000).
      capturas = await leerTodo(url, key, "capturas", `${COLS_CAP},${COLS_TALLA},peso_g,peso_estimado_g,peso_medido,condiciones`);
    } catch (e0) {
      if (e0.status !== 400) throw e0;
      errores.push("capturas sin condiciones (migración 20261116120000)");
      capturas = await leerTodo(url, key, "capturas", `${COLS_CAP},${COLS_TALLA},peso_g,peso_estimado_g,peso_medido`);
    }
  } catch (e) {
    if (e.status !== 400) throw e;
    try {
      capturas = await leerTodo(url, key, "capturas", `${COLS_CAP},${COLS_TALLA}`);
      errores.push("capturas sin peso_medido (migración 20261109180000)");
    } catch (e2) {
      if (e2.status !== 400) throw e2;
      errores.push("capturas sin talla_estimada_cm / talla_medida (migración 20261109090000)");
      capturas = await leerTodo(url, key, "capturas", COLS_CAP);
    }
  }
  // consiente_uso_datos_capturas: quien se opuso a las estadísticas anónimas
  // (suscripcion.html, "Tus datos") no entra (usuariosExcluidos). Si la
  // columna faltara (trampa 10), se sigue sin ella y se avisa.
  let perfiles;
  try {
    perfiles = await leerTodo(url, key, "perfiles", "id,email,creado_en,consiente_uso_datos_capturas");
  } catch (e) {
    if (e.status !== 400) throw e;
    errores.push("perfiles sin consiente_uso_datos_capturas: no se pueden quitar las oposiciones");
    perfiles = await leerTodo(url, key, "perfiles", "id,email,creado_en");
  }
  let propios = new Set();
  try {
    propios = new Set((await leerTodo(url, key, "administradores", "user_id,creado_en")).map((x) => x.user_id));
  } catch (e) { errores.push(`administradores: ${e.message}`); }
  const excluir = usuariosExcluidos({ perfiles, emailsPrueba, propios });
  // Cada picada con hora, marea y condiciones (migración 20261116090000).
  let picadas = [];
  try {
    picadas = await leerTodo(url, key, "picadas_pesca", "salida_id,hora,marea_altura,marea_tendencia,condiciones,creado_en");
  } catch (e) {
    if (e.status !== 400 && e.status !== 404) throw e;
    errores.push("sin la tabla picadas_pesca (migración 20261116090000)");
  }
  return { salidas, capturas, picadas, excluir, propios, errores };
}

// Agregados k ≥ 5 de "Comparte tu captura" (función de la migración
// 20261008150000; sin aplicar todavía → lista vacía y un aviso).
export async function leerComunidad({ url, key }) {
  const r = await fetchConTiempo(`${url}/rest/v1/rpc/comunidad_capturas_por_condiciones`, {
    method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: "{}",
  }, TIEMPO.lote);
  if (!r.ok) return { filas: [], error: `comunidad_capturas_por_condiciones: HTTP ${r.status}` };
  return { filas: await r.json(), error: null };
}

// Última marca de tiempo de una tabla (frescura de las fuentes en Supabase).
export async function ultimaFila({ url, key }, tabla, columna) {
  const r = await fetchConTiempo(`${url}/rest/v1/${tabla}?select=${columna}&order=${columna}.desc&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }, TIEMPO.lote);
  if (!r.ok) return { ultima: null, error: `HTTP ${r.status}` };
  const f = await r.json();
  return { ultima: f[0]?.[columna] ?? null, error: null };
}

// ---------------------------------------------------------------------------
// Serie horaria de las fuentes libres (hora local del punto, ver assets/js/regiones.js:
// Madrid en la Península, Canarias, Lisboa, Azores o Madeira) de la fecha de un
// caso. Es la misma zona con la que el diario busca la hora de la salida.
// ---------------------------------------------------------------------------
const sumarDias = (iso, d) => new Date(Date.parse(`${iso}T12:00:00Z`) + d * 86400e3).toISOString().slice(0, 10);

export function serieDesdeOpenMeteo(marino, atm, factorOla = 1) {
  const mar = {}, at = {};
  const hm = marino?.hourly, ha = atm?.hourly;
  (hm?.time || []).forEach((t, i) => {
    const ola = hm.wave_height?.[i];
    mar[t] = { nivelMar: hm.sea_level_height_msl?.[i] ?? null, ola: ola == null ? null : ola * factorOla, tempAgua: hm.sea_surface_temperature?.[i] ?? null };
  });
  (ha?.time || []).forEach((t, i) => {
    at[t] = {
      viento: (ha.wind_speed_10m || ha.windspeed_10m)?.[i] ?? null, vientoDir: (ha.wind_direction_10m || ha.winddirection_10m)?.[i] ?? null,
      presion: ha.pressure_msl?.[i] ?? null, lluvia: ha.precipitation?.[i] ?? null,
    };
  });
  return [...new Set([...Object.keys(mar), ...Object.keys(at)])].sort().map((t) => ({
    hora: t, nivelMar: mar[t]?.nivelMar ?? null, ola: mar[t]?.ola ?? null, tempAgua: mar[t]?.tempAgua ?? null,
    viento: at[t]?.viento ?? null, vientoDir: at[t]?.vientoDir ?? null, presion: at[t]?.presion ?? null, lluvia: at[t]?.lluvia ?? null,
  }));
}

// Pide a las fuentes libres con el formato de siempre.
export function pedirLibre(api, consulta) {
  return pedirDatosMeteo(api, new URLSearchParams(consulta).toString().replace(/%2C/gi, ","), { env: {} });
}

// Días hacia atrás que cubren las fuentes libres (~8: mar de Copernicus y lo
// guardado de MET; ERA5 llega con ~6 días de retraso).
export const DIAS_LIBRES = 8;

// ¿La serie tiene algún dato? (una ventana sin nada no sirve para recalcular)
const conDato = (serie) => Array.isArray(serie) && serie.some((h) => h.ola !== null || h.viento !== null);

// Agrupa casos por punto (~1 km) y fecha: una llamada de mar y otra de
// atmósfera por grupo, UNA coordenada cada una. Solo casos recientes (las
// fuentes libres no guardan más atrás). Devuelve Map ref -> serie.
export async function seriesDeCasos(casos, { hoy, maxLlamadas = 120, pedir = pedirLibre, log = console.log } = {}) {
  const series = new Map();
  const limite = sumarDias(hoy, -DIAS_LIBRES);
  const grupos = new Map();
  for (const c of casos) {
    if (sumarDias(c.fecha, -1) < limite) continue;
    const k = `${c.lat.toFixed(2)}|${c.lon.toFixed(2)}|${c.fecha}`;
    (grupos.get(k) || grupos.set(k, []).get(k)).push(c);
  }
  let llamadas = 0;
  for (const [k, lista] of grupos) {
    if (llamadas + 2 > maxLlamadas) { log(`fuentes libres: tope de ${maxLlamadas} llamadas; el resto, la semana que viene.`); break; }
    const fecha = lista[0].fecha;
    const ini = [sumarDias(fecha, -5), limite].sort()[1];
    const fin = [sumarDias(fecha, 1), sumarDias(hoy, -1)].sort()[0];
    const { lat, lon } = lista[0];
    const comun = { latitude: lat, longitude: lon, start_date: ini, end_date: fin, timezone: zonaPorCoordenadas(lat, lon) };
    let marino = null, atm = null;
    try { marino = await pedir("marine", { ...comun, hourly: "wave_height,sea_level_height_msl,sea_surface_temperature" }); } catch (e) { log(`marine ${k}: ${e.message}`); }
    try { atm = await pedir("forecast", { ...comun, hourly: "wind_speed_10m,wind_direction_10m,pressure_msl,precipitation", wind_speed_unit: "kmh" }); } catch (e) { log(`forecast ${k}: ${e.message}`); }
    llamadas += 2;
    const serie = marino || atm ? serieDesdeOpenMeteo(marino, atm) : null;
    if (conDato(serie)) for (const c of lista) series.set(c.ref, serie);
  }
  return { series, llamadas, aviso: null };
}

// Spots fijos para vigilar la distribución del índice en vivo (48 h).
export const SLUGS_VIGIA = ["mundaka", "zarautz", "llanes", "cangas", "cadiz", "valencia", "palma", "laspalmas", "peniche"];
export const SPOTS_VIGIA = SPOTS.filter((s) => SLUGS_VIGIA.includes(s.slug));

// Una consulta por zona horaria (Las Palmas va en hora de Canarias), a las
// fuentes libres (varios puntos: instantáneas de MET y de Copernicus).
export async function seriesVigia({ pedir = pedirLibre } = {}) {
  const salida = new Array(SPOTS_VIGIA.length);
  for (const g of agruparPorZona(SPOTS_VIGIA)) {
    const lat = g.items.map((s) => s.lat).join(","), lon = g.items.map((s) => s.lon).join(",");
    const comun = { latitude: lat, longitude: lon, timezone: g.zona, past_days: 5, forecast_days: 2 };
    const [mar, atm] = await Promise.all([
      pedir("marine", { ...comun, hourly: "wave_height,sea_level_height_msl,sea_surface_temperature" }),
      pedir("forecast", { ...comun, hourly: "wind_speed_10m,wind_direction_10m,pressure_msl,precipitation", wind_speed_unit: "kmh" }),
    ]);
    const lm = Array.isArray(mar) ? mar : [mar], la = Array.isArray(atm) ? atm : [atm];
    g.items.forEach((s, j) => { salida[g.indices[j]] = { ...s, serie: serieDesdeOpenMeteo(lm[j], la[j]) }; });
  }
  return salida;
}

// Filas de observaciones abiertas con licencia comercial (CC0 / CC BY).
export function leerObservaciones(raiz) {
  const dir = join(raiz, "datos-robots/observaciones/comercial");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)).flatMap((f) => {
    const d = leerJSON(join(dir, f));
    return Array.isArray(d?.filas) ? d.filas : Array.isArray(d) ? d : [];
  });
}

// ---------------------------------------------------------------------------
// 〰 Frentes: copia diaria de la capa (bucket público fuentes-gratuitas, sin
// clave; la deja scripts/fuentes/descargar-capas.py desde el 2026-10-09).
// Una petición por fecha distinta de salida, con tope. Devuelve
// Map fecha -> histórico decodificado (frentes-sombra.mjs) y un aviso.
// ---------------------------------------------------------------------------
export const URL_HISTORICO_FRENTES = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas/capas/historico/";
export async function leerHistoricoFrentes(fechas, { maxPeticiones = 200, pedir = fetchConTiempo, decodificar } = {}) {
  const mapa = new Map();
  let faltan = 0, peticiones = 0;
  for (const f of [...new Set(fechas)].sort().reverse()) {
    if (peticiones >= maxPeticiones) { faltan++; continue; }
    peticiones++;
    try {
      const r = await pedir(`${URL_HISTORICO_FRENTES}frentes-${f}.json`);
      if (!r.ok) { faltan++; continue; }
      const h = decodificar(await r.json());
      if (h) mapa.set(f, h); else faltan++;
    } catch { faltan++; }
  }
  const aviso = faltan ? `${faltan} fechas de salida sin capa de frentes (la copia diaria empezó el 2026-10-09 o falló ese día): esas salidas no cuentan en la sombra de frentes` : null;
  return { mapa, aviso };
}
