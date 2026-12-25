// scripts/series/series.mjs
//
// Series históricas continuas por spot (2026-12-04, Mikel: «no basta con
// fijar 5 días: quiero series de todo el año, y de años anteriores si se
// puede, para que el análisis use la ventana que haga falta»). Sin IA.
//
// Qué se guarda, por spot público (functions/prevision.js SPOTS) y por mes:
//   - hora a hora (modelos libres de uso comercial: Copernicus Marine para el
//     mar, MET Norway / ERA5 para la atmósfera, ECMWF Open Data para las
//     rachas; los meses guardados antes del 2026-12-14 venían de Open-Meteo y
//     lo dice su `atribucion`): ola, periodo y dirección,
//     mar de fondo (altura, periodo medio, periodo de pico y dirección; los
//     dos últimos desde 2026-12-04), temperatura del agua, nivel del mar
//     (marea), corriente (velocidad y dirección), presión, lluvia,
//     temperatura del aire, viento (velocidad, dirección y rachas) y nubes;
//   - día a día, lo que tenemos a esa resolución: turbidez de la cámara del
//     spot (saturación media, turbidez_historico), y de la capa 〰 Frentes de
//     su día: distancia al frente más cercano, al de clorofila, nivel de
//     clorofila y corriente de la capa.
// Lo que se puede calcular al leer NO se guarda (no ocupa): sol, luna, fase y
// coeficiente de marea, pleamar/bajamar (sale del nivel del mar).
//
// Dónde: Supabase Storage, bucket público `fuentes-gratuitas` (solo datos del
// mar, nada de usuarios), `series/<spot>/<AAAA-MM>.json`: un JSON por mes
// comprimido (gzip + base64, ver codificar). Índice en `series/indice.json`. Los caudales de los
// ríos (instantánea diaria de /prevision, solo desde que se guardan) van en
// `series/rios/<AAAA-MM>.json`. Por qué así y cuánto ocupa: CLAUDE.md,
// «Series históricas por spot».
//
// Este módulo es puro (sin red): construir, fusionar, codificar y leer un mes.
// La red está en actualizar.mjs.
// Test: test/series-spots.test.js.

import { gzipSync, gunzipSync } from "node:zlib";
import "../../assets/js/caudal-nivel.js";

export const VERSION_SERIE = 1;
export const ATRIBUCION = "Datos de mar: Generated using E.U. Copernicus Marine Service Information. Datos meteorológicos: MET Norway (CC BY 4.0, adaptados); ERA5, contiene información modificada del Servicio de Cambio Climático de Copernicus (C3S) (CC BY 4.0); rachas: ECMWF Open Data (CC BY 4.0). Turbidez y frentes: cálculo propio de Costaviva.";

// Nombre corto en el fichero -> variable de la consulta (formato de la app) y
// decimales que se guardan (redondear es lo que más ahorra al comprimir).
export const VARIABLES_MAR = {
  ola: { om: "wave_height", d: 2 },
  ola_periodo: { om: "wave_period", d: 1 },
  ola_dir: { om: "wave_direction", d: 0 },
  fondo: { om: "swell_wave_height", d: 2 },
  fondo_periodo: { om: "swell_wave_period", d: 1 },
  // 2026-12-04 (Mikel: flechas del mar de fondo en la línea de tiempo).
  // Copernicus no da el periodo de pico del mar de fondo: sale null.
  fondo_dir: { om: "swell_wave_direction", d: 0 },
  fondo_pico: { om: "swell_wave_peak_period", d: 1 },
  agua: { om: "sea_surface_temperature", d: 1 },
  nivel: { om: "sea_level_height_msl", d: 2 },
  corriente: { om: "ocean_current_velocity", d: 2 }, // km/h
  corriente_dir: { om: "ocean_current_direction", d: 0 },
};
export const VARIABLES_ATM = {
  presion: { om: "pressure_msl", d: 1 },
  lluvia: { om: "precipitation", d: 1 },
  aire: { om: "temperature_2m", d: 1 },
  viento: { om: "wind_speed_10m", d: 0 }, // km/h
  viento_dir: { om: "wind_direction_10m", d: 0 },
  racha: { om: "wind_gusts_10m", d: 0 },
  nubes: { om: "cloud_cover", d: 0 },
};
export const VARIABLES_DIA = ["turbidez_sat", "frente_km", "frente_clorofila_km", "clorofila_nivel", "corriente_capa_ms"];

export const HOURLY_MAR = Object.values(VARIABLES_MAR).map((v) => v.om).join(",");
export const HOURLY_ATM = Object.values(VARIABLES_ATM).map((v) => v.om).join(",");

// ---------------------------------------------------------------------------
// Fechas (siempre etiquetas locales "AAAA-MM-DDTHH:00" de la zona del spot)
// ---------------------------------------------------------------------------
export const sumarDias = (iso, d) => new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
export function diasDelMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}
export function mesSiguiente(mes, n = 1) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
export function mesesEntre(desde, hasta) {
  const out = [];
  for (let m = desde; m <= hasta; m = mesSiguiente(m)) out.push(m);
  return out;
}
// Índice de una etiqueta horaria dentro de su mes (0 = día 1 a las 00).
export function horaDelMes(etiqueta) {
  return (Number(etiqueta.slice(8, 10)) - 1) * 24 + Number(etiqueta.slice(11, 13));
}

// ---------------------------------------------------------------------------
// Un mes de un spot
// ---------------------------------------------------------------------------
const redondear = (x, d) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : +Number(x).toFixed(d));

export function mesVacio(spot, mes, zona) {
  const n = diasDelMes(mes) * 24;
  const vars = {};
  for (const k of [...Object.keys(VARIABLES_MAR), ...Object.keys(VARIABLES_ATM)]) vars[k] = new Array(n).fill(null);
  return { v: VERSION_SERIE, spot: spot.slug, lat: spot.lat, lon: spot.lon, zona, mes, n_horas: n, atribucion: ATRIBUCION, fuentes: {}, vars, dias: {} };
}

// Vuelca la respuesta horaria (marine o atmósfera, en hora local
// del spot) en los meses que toque. Devuelve Map mes -> mes actualizado. Un
// valor null de la respuesta NO borra uno que ya hubiera.
export function volcarRespuesta(meses, spot, zona, respuesta, tipo, fuente) {
  const defs = tipo === "mar" ? VARIABLES_MAR : VARIABLES_ATM;
  const h = respuesta?.hourly;
  if (!h?.time?.length) return meses;
  h.time.forEach((t, i) => {
    const mes = t.slice(0, 7);
    if (!meses.has(mes)) meses.set(mes, mesVacio(spot, mes, zona));
    const m = meses.get(mes);
    const j = horaDelMes(t);
    if (j < 0 || j >= m.n_horas) return;
    for (const [k, def] of Object.entries(defs)) {
      const v = redondear(h[def.om]?.[i], def.d);
      if (v !== null) m.vars[k][j] = v;
    }
    m.fuentes[tipo] = fuente;
  });
  return meses;
}

// Variables diarias (turbidez, frentes) de un día en su mes.
export function ponerDia(meses, spot, zona, fecha, valores) {
  const mes = fecha.slice(0, 7);
  if (!meses.has(mes)) meses.set(mes, mesVacio(spot, mes, zona));
  const m = meses.get(mes);
  const limpio = {};
  for (const k of VARIABLES_DIA) {
    const v = valores?.[k];
    if (v === null || v === undefined) continue;
    limpio[k] = typeof v === "number" ? redondear(v, 2) : v;
  }
  if (Object.keys(limpio).length) m.dias[fecha] = { ...(m.dias[fecha] || {}), ...limpio };
  return meses;
}

// Junta un mes ya guardado con uno nuevo: lo nuevo gana donde tiene dato.
export function fusionarMes(previo, nuevo) {
  if (!previo) return nuevo;
  if (!nuevo) return previo;
  const out = { ...previo, ...nuevo, fuentes: { ...previo.fuentes, ...nuevo.fuentes }, vars: {}, dias: { ...previo.dias } };
  // Un mes con horas de antes y de después de cambiar de fuente cita las dos.
  if (previo.atribucion && nuevo.atribucion && previo.atribucion !== nuevo.atribucion && !nuevo.atribucion.includes(previo.atribucion)) {
    out.atribucion = `${previo.atribucion} | ${nuevo.atribucion}`;
  }
  for (const k of new Set([...Object.keys(previo.vars || {}), ...Object.keys(nuevo.vars || {})])) {
    const a = previo.vars?.[k] || [], b = nuevo.vars?.[k] || [];
    const n = Math.max(a.length, b.length, previo.n_horas || 0);
    out.vars[k] = Array.from({ length: n }, (_, i) => (b[i] ?? null) !== null ? b[i] : (a[i] ?? null));
  }
  for (const [d, v] of Object.entries(nuevo.dias || {})) out.dias[d] = { ...(out.dias[d] || {}), ...v };
  return out;
}

// Horas con dato de mar Y de atmósfera (para saber si un mes está completo).
// Desde 2026-12-04 una hora con mar de fondo sin su dirección no cuenta: un
// mes guardado antes de pedir swell_wave_direction vuelve a entrar en el
// relleno y se completa solo (no había ninguno guardado ese día).
export function cobertura(m) {
  if (!m) return 0;
  let ok = 0;
  const fondo = (i) => (m.vars.fondo?.[i] ?? null) === null || (m.vars.fondo_dir?.[i] ?? null) !== null;
  for (let i = 0; i < m.n_horas; i++) if (m.vars.ola?.[i] !== null && m.vars.presion?.[i] !== null && fondo(i)) ok++;
  return +(ok / m.n_horas).toFixed(3);
}

// El bucket solo admite application/json (y PNG): el mes va comprimido con
// gzip y en base64 dentro de un JSON pequeño, como el histórico de 〰 Frentes
// (codigos_zlib). Ocupa un 33 % más que el .gz suelto, pero no hace falta
// tocar el bucket (migración) y cualquiera puede leerlo.
export const FORMATO = "gzip+base64 de un JSON (scripts/series/series.mjs)";
export function codificar(m) {
  const datos = gzipSync(Buffer.from(JSON.stringify(m)), { level: 9 }).toString("base64");
  return Buffer.from(JSON.stringify({ v: VERSION_SERIE, spot: m.spot ?? null, mes: m.mes ?? null, formato: FORMATO, atribucion: ATRIBUCION, datos }));
}
export function decodificar(buf) {
  const envoltorio = JSON.parse(Buffer.from(buf).toString("utf8"));
  return JSON.parse(gunzipSync(Buffer.from(envoltorio.datos, "base64")).toString("utf8"));
}
export const rutaMes = (slug, mes) => `series/${slug}/${mes}.json`;
export const rutaRios = (mes) => `series/rios/${mes}.json`;
export const RUTA_INDICE = "series/indice.json";

// Serie horaria seguida (varios meses) en el formato de calcularVentana /
// serieDesdeOpenMeteo (assets/js/ventana-actividad.js, scripts/aprendizaje/
// datos.mjs), con las variables extra con su nombre corto. factorOla: el
// `factor_ola` guardado en el mes (1,38 en Gipuzkoa en los meses antiguos de
// Open-Meteo; 1 desde el 2026-12-14).
export function serieDeMeses(meses, factorOla = 1) {
  const out = [];
  for (const m of [...meses].filter(Boolean).sort((a, b) => a.mes.localeCompare(b.mes))) {
    for (let i = 0; i < m.n_horas; i++) {
      const dia = String(Math.floor(i / 24) + 1).padStart(2, "0");
      const hora = `${m.mes}-${dia}T${String(i % 24).padStart(2, "0")}:00`;
      const g = (k) => m.vars[k]?.[i] ?? null;
      const ola = g("ola");
      out.push({
        hora, nivelMar: g("nivel"), ola: ola === null ? null : +(ola * factorOla).toFixed(2), tempAgua: g("agua"),
        viento: g("viento"), vientoDir: g("viento_dir"), presion: g("presion"), lluvia: g("lluvia"),
        olaPeriodo: g("ola_periodo"), olaDir: g("ola_dir"), fondo: g("fondo"), fondoPeriodo: g("fondo_periodo"),
        fondoDir: g("fondo_dir"), fondoPico: g("fondo_pico"),
        corrienteMs: g("corriente") === null ? null : +(g("corriente") / 3.6).toFixed(2), corrienteDir: g("corriente_dir"),
        aire: g("aire"), racha: g("racha"), nubes: g("nubes"),
        dia: m.dias?.[hora.slice(0, 10)] || null,
      });
    }
  }
  return out;
}

const RAD = Math.PI / 180;
export function distanciaKm(a, b) {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// El índice: por spot, los meses guardados y su cobertura (0-1).
export function actualizarIndice(indice, slug, mes, cob, hoy) {
  const out = indice && typeof indice === "object" ? { ...indice } : {};
  out.v = VERSION_SERIE;
  out.actualizado = hoy;
  out.spots = { ...(out.spots || {}) };
  out.spots[slug] = { ...(out.spots[slug] || {}), [mes]: cob };
  return out;
}

// ---------------------------------------------------------------------------
// Ríos y caudal diario (2026-12-04). La lista es assets/datos/rios.json (la
// misma de la capa Ríos de index.html): cada río con `spotCosta` (el spot al
// que vierte) y, si tiene aforo en tiempo real, `slugCaudal` en uno de sus
// puntos (la clave de `caudales` en /prevision y en series/rios/<AAAA-MM>.json,
// `dias[fecha][clave] = { caudal, umbral_bajo, umbral_alto }`). No hay
// histórico de aforos: el caudal de un día solo existe si esa noche se guardó
// la foto. Un río sin aforo real (los vascos) da «sin dato»; nunca se inventa.
// ---------------------------------------------------------------------------
export const RUTA_RIOS_JSON = "assets/datos/rios.json";

// slug del spot -> { rio, clave (slugCaudal o null), boca: {lat, lon} }.
export function riosPorSpot(rios = []) {
  const out = new Map();
  for (const r of rios || []) {
    if (!r?.spotCosta || !r.puntos?.length) continue;
    const boca = r.puntos.find((p) => /^desembocadura/i.test(p.tramo || "")) || r.puntos[r.puntos.length - 1];
    const clave = r.puntos.find((p) => p.slugCaudal)?.slugCaudal || null;
    out.set(r.spotCosta, { rio: r.rio, clave, boca: { lat: boca.lat, lon: boca.lon } });
  }
  return out;
}

// Claves de caudal real de la lista (slugCaudal) -> nombre del río y spot.
export function clavesCaudal(rios = []) {
  const out = {};
  for (const r of rios || []) for (const p of r.puntos || []) if (p.slugCaudal) out[p.slugCaudal] = { rio: r.rio, spot: r.spotCosta || null };
  return out;
}

// Foto de un día a partir de `caudales` de /prevision: solo los ríos de la
// lista y con un número real. `fuera`: claves que /prevision trae y la lista
// no conoce (aviso: falta añadirlas a rios.json).
export function fotoCaudales(caudales = {}, rios = []) {
  const conocidas = clavesCaudal(rios);
  const dia = {}, fuera = [];
  for (const [clave, v] of Object.entries(caudales || {})) {
    if (!conocidas[clave]) { fuera.push(clave); continue; }
    if (v && Number.isFinite(v.caudal)) dia[clave] = { caudal: v.caudal, umbral_bajo: v.umbralBajo ?? null, umbral_alto: v.umbralAlto ?? null };
  }
  return { dia, fuera };
}

// Nivel "bajo" | "normal" | "alto" | null (assets/js/caudal-nivel.js, la
// regla de toda la app). `base`: lo normal del río (mediana de los 30 días
// anteriores); bajo/alto: los niveles OFICIALES de aviso y alarma del SAIH.
export function nivelCaudal(caudal, bajo, alto, base = null) {
  return globalThis.CaudalNivel.clasificar({ caudal, umbral_bajo: bajo, umbral_alto: alto, base_m3s: base }).nivel;
}

// series/rios/base.json: lo normal de cada río para `fecha` (la noche lo
// escribe para ese día, sin contar su propia lectura). Fichero plano y pequeño (~1 kB).
export const RUTA_BASE_RIOS = "series/rios/base.json";
export function ficheroBaseRios(dias, fecha, ahora = new Date()) {
  const CN = globalThis.CaudalNivel;
  return {
    v: 1, generado_en: ahora.toISOString(), para: fecha,
    nota: `Mediana del caudal diario (m³/s) de los ${CN.DIAS_BASE} días anteriores a «para», con al menos ${CN.DIAS_BASE_MIN} lecturas (assets/js/caudal-nivel.js).`,
    bases: CN.basesCaudal(dias, fecha),
  };
}

// Los `dias` de varios meses de series/rios/ juntos (fecha -> { clave }).
export function diasRios(mesesRios) {
  const dias = {};
  for (const m of mesesRios?.values?.() || []) Object.assign(dias, m?.dias || {});
  return dias;
}

// Lectura del río para un día: la foto de esa noche (series-spots.yml, antes del
// día de pesca) y, si falta, la de la noche siguiente.
function lecturaRio(clave, fecha, mesesRios) {
  for (const f of [fecha, sumarDias(fecha, 1)]) {
    const v = mesesRios?.get?.(f.slice(0, 7))?.dias?.[f]?.[clave];
    if (v && Number.isFinite(v.caudal)) return { ...v, fecha: f };
  }
  return null;
}

// Río y caudal de un momento en un spot. null = el spot no tiene río
// asociado (no aplica). Con río: `caudal_m3s` null y `sin_dato` con el motivo
// si no hay lectura real. mesesRios: Map "AAAA-MM" -> mes de series/rios/.
export function caudalDeSpot({ slug, lat, lon }, fecha, porSpot, mesesRios) {
  const r = porSpot?.get?.(slug);
  if (!r) return null;
  const base = {
    nombre: r.rio, clave: r.clave,
    distancia_desembocadura_km: Number.isFinite(lat) && Number.isFinite(lon) ? +distanciaKm({ lat, lon }, r.boca).toFixed(2) : null,
    caudal_m3s: null, nivel: null, grado: null, aviso_oficial: null, base_m3s: null, base_dias: null, veces_base: null,
    umbral_bajo: null, umbral_alto: null, cambio_3d_m3s: null, fecha_lectura: null, sin_dato: null,
  };
  if (!r.clave) return { ...base, sin_dato: "sin aforo real" };
  const hoy = lecturaRio(r.clave, fecha, mesesRios);
  if (!hoy) return { ...base, sin_dato: "sin foto de ese día" };
  const antes = lecturaRio(r.clave, sumarDias(hoy.fecha, -3), mesesRios);
  // Lo normal del río: mediana de los 30 días anteriores a la lectura.
  const normal = globalThis.CaudalNivel.basesCaudal(diasRios(mesesRios), hoy.fecha)[r.clave] || null;
  const c = globalThis.CaudalNivel.clasificar({ caudal: hoy.caudal, umbral_bajo: hoy.umbral_bajo, umbral_alto: hoy.umbral_alto, base_m3s: normal?.mediana_m3s });
  return {
    ...base,
    caudal_m3s: hoy.caudal, nivel: c.nivel, grado: c.grado, aviso_oficial: c.oficial,
    base_m3s: c.base_m3s, base_dias: normal?.dias ?? null, veces_base: c.veces,
    umbral_bajo: hoy.umbral_bajo ?? null, umbral_alto: hoy.umbral_alto ?? null,
    cambio_3d_m3s: antes && antes.fecha === sumarDias(hoy.fecha, -3) ? +(hoy.caudal - antes.caudal).toFixed(2) : null,
    fecha_lectura: hoy.fecha,
  };
}

// Meses de series/rios/ que hacen falta para un momento (el día, el
// siguiente, 3 días antes y los 30 de lo normal del río).
export function mesesRiosDe(fecha) {
  return [...new Set([sumarDias(fecha, -30), sumarDias(fecha, -3), fecha, sumarDias(fecha, 1)].map((f) => f.slice(0, 7)))].sort();
}
