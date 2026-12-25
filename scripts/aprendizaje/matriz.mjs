// scripts/aprendizaje/matriz.mjs
//
// Matriz de momentos (2026-12-04, Mikel: «un mapa de N variables con todas
// las que manejamos y todas nuestras valoraciones; un punto cada vez que
// alguien pesca algo: qué, cuándo y en qué condiciones, lo que pasó los días
// antes, lo que decía el pronóstico y lo que pasó de verdad después»).
//
// Una fila por MOMENTO en la tabla privada matriz_momentos (migración
// 20261204220000): cada captura, cada picada, cada salida sin nada (un
// momento a mitad de la salida) y las observaciones de terceros de
// CALIBRACION.jsonl (tipo captura_observada). Cada momento apunta a la serie
// continua de su spot (scripts/series/; el spot público más cercano a ≤
// radio_spot_km) y de ahí salen «antes / durante / después» con ventanas
// configurables (ventanas.mjs), la climatología del mes, el índice de CADA
// especie de temporada con el motor de ventana-actividad.js, la fase (mes,
// agua, talla) y el objetivo de la salida (objetivo-salida.js: declarado,
// deducido o desconocido). El pronóstico que guardó la app al crear la salida
// va aparte, contra lo medido después.
//
// SIN IA. Lo lanza matriz-momentos.yml cada noche: solo momentos nuevos o
// incompletos. Repo PÚBLICO: este script no imprime nada de ningún usuario
// (ni ids, ni fechas, ni lugares); solo recuentos.
//
// Uso: node scripts/aprendizaje/matriz.mjs [--max-momentos N]

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { calcularVentana, especiesDeTemporada, regionPorCoordenadas, faseLunar, solDelDia } from "../../assets/js/ventana-actividad.js";
import { coeficienteMareaAstronomico } from "../../assets/js/reglas-expertas.js";
import { solLuna } from "../../assets/js/sol-luna.js";
import { msDeEtiqueta, zonaPorCoordenadas } from "../../assets/js/regiones.js";
import { contextoFondo, entradaDeSpot } from "../../assets/js/capa-tipo-fondo.js";
import { deducirObjetivo, especiesDeCebo } from "../../assets/js/objetivo-salida.js";
import { mapaNombres, idsEspecie, MODALIDAD_DE_TIPO, usuariosExcluidos } from "./casos.mjs";
import { normalizarEspecie } from "./momentos.mjs";
import { contextoSerie, climatologia, CONFIG_VENTANAS, percentil } from "./ventanas.mjs";
import { distanciaKm, serieDeMeses, mesSiguiente, sumarDias, caudalDeSpot, riosPorSpot, mesesRiosDe } from "../series/series.mjs";
import "../../assets/js/nivel-indice.js";
import { puntoValido, conPuntoPropio } from "../../assets/js/punto-captura.js";
import { corrienteEnMomento, enCaja, diasUtcDe } from "../../assets/js/corrientes-radar.js";
import { estadoAgua, diariosDeMeses, mesesParaAviso } from "../../assets/js/avisos-agua.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// 2 (2026-12-04): río y caudal del día (momento.rio) desde assets/datos/rios.json
// y la foto diaria de series/rios/. 3 (2026-12-04): horas de la salida
// (datos.salida) para la banda «sin captura» de la línea de tiempo del admin.
// 4 (2026-12-08): avisos del agua (assets/js/avisos-agua.js): ola de calor
// marina o agua fría (Hobday) con su anomalía frente a las mismas fechas de
// los otros años, y río crecido (caudal ≥ umbral alto). Desde el 2026-12-09
// la temperatura sale solo de Copernicus Marine (climatologia-agua/ y
// agua-diaria/ del bucket, avisos-agua.js); mismos campos, sin cambio de
// versión: antes eran siempre null.
// 5 (2026-12-25): río frente a lo normal (assets/js/caudal-nivel.js). Los
// umbrales del SAIH son niveles de aviso/alarma de riada: `rio_crecido` y
// `momento.rio.nivel` salían «bajo»/false en la riada del 21-23/12. Ahora
// rio_crecido = crecido o riada frente al caudal normal histórico de ese mes
// (Anuario de Aforos del CEDEX, assets/datos/caudal-normal.json) o nivel
// oficial alcanzado, y se añaden rio_grado, rio_aviso_oficial y, en
// momento.rio, grado, aviso_oficial, base_m3s, base_fuente y veces_base.
export const VERSION_MATRIZ = 5;
export const CONFIG_MATRIZ = {
  ...CONFIG_VENTANAS,
  radio_spot_km: 15,
  max_momentos_noche: 400,
  max_llamadas_punto: 120,
  factores_por_especie: 5,
};

const r = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : +Number(x).toFixed(d));
const hhmm = (h) => (h ? String(h).slice(0, 5) : null);
const minutos = (h) => { const [a, b] = String(h).split(":").map(Number); return a * 60 + (b || 0); };
const deMinutos = (m) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, "0")}:${String(((m % 60) + 60) % 60).padStart(2, "0")}`;

// Fecha de una hora dentro de la salida: si es anterior a la de inicio, la
// jornada cruzó la medianoche (igual que fechaDePicada de diario.html).
export function fechaDeHora(salida, hora) {
  const inicio = hhmm(salida.hora_inicio);
  return inicio && hora < inicio ? sumarDias(salida.fecha, 1) : salida.fecha;
}

// Hora del momento «nada»: la mitad de la salida (cruza medianoche si fin <
// inicio); sin horas, mediodía y marcada como estimada.
export function mitadSalida(salida) {
  const a = hhmm(salida.hora_inicio), b = hhmm(salida.hora_fin);
  if (a && b) {
    let d = minutos(b) - minutos(a);
    if (d <= 0) d += 1440;
    return { hora: deMinutos(minutos(a) + Math.round(d / 2)), estimada: false };
  }
  if (a) return { hora: deMinutos(minutos(a) + 60), estimada: true };
  return { hora: "12:00", estimada: true };
}

// ---------------------------------------------------------------------------
// 1. Momentos (puro)
// ---------------------------------------------------------------------------
export function momentosDeDiario({ salidas = [], capturas = [], picadas = [], avistamientos = [], excluir = new Set(), propios = new Set(), datos, tabla = null, hoy }) {
  const mapa = mapaNombres(datos);
  const grupos = datos?.reglas_expertas?.grupos_especies || {};
  const capPorSalida = new Map(), picPorSalida = new Map();
  for (const c of capturas) (capPorSalida.get(c.salida_id) || capPorSalida.set(c.salida_id, []).get(c.salida_id)).push(c);
  for (const p of picadas) (picPorSalida.get(p.salida_id) || picPorSalida.set(p.salida_id, []).get(p.salida_id)).push(p);
  // Avistamientos de la salida (2026-12-08): solo tipo y hora, para cruzar
  // lo que se vio (medusas, pájaros comiendo...) con lo que se pescó.
  const avPorSalida = new Map();
  for (const a of avistamientos) {
    const h = hhmm(a.hora);
    if (!a.tipo || !h) continue;
    (avPorSalida.get(a.salida_id) || avPorSalida.set(a.salida_id, []).get(a.salida_id)).push({ tipo: a.tipo, hora: h });
  }
  const out = [];
  const descartes = { excluidos: 0, en_curso: 0, futuro: 0, sin_lugar: 0 };
  for (const s of salidas) {
    if (excluir.has(s.user_id)) { descartes.excluidos++; continue; }
    if (s.concluida === false) { descartes.en_curso++; continue; }
    if (!s.fecha || (hoy && s.fecha > hoy)) { descartes.futuro++; continue; }
    const lat = s.lat === null || s.lat === undefined ? NaN : Number(s.lat), lon = s.lon === null || s.lon === undefined ? NaN : Number(s.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) { descartes.sin_lugar++; continue; }
    const cs = capPorSalida.get(s.id) || [];
    const ps = picPorSalida.get(s.id) || [];
    const modalidad = MODALIDAD_DE_TIPO[s.tipo_salida] || "costa";
    const region = regionPorCoordenadas(lat, lon);
    const mes = Number(s.fecha.slice(5, 7));
    const temporada = datos ? especiesDeTemporada(datos, region, mes, modalidad).map((e) => e.id) : null;
    const capturadas = [...new Set(cs.flatMap((c) => idsEspecie(mapa, c.especie)))];
    const objetivo = deducirObjetivo({
      especiesObjetivo: s.especies_objetivo || [],
      tecnicas: [...(s.tecnicas_objetivo || []), ...cs.map((c) => c.tecnica).filter(Boolean)],
      cebos: [s.cebo_objetivo, ...cs.flatMap((c) => [c.cebo, c.senuelo, c.aparejo])].filter(Boolean),
      capturadas, tabla, grupos, temporada,
    });
    // Lo escrito a mano (cebo) no va a la matriz: solo si delata especies.
    const ceboDelata = s.cebo_objetivo ? especiesDeCebo(tabla, s.cebo_objetivo).length > 0 : null;
    const vistos = (avPorSalida.get(s.id) || []).sort((a, b) => a.hora.localeCompare(b.hora));
    const base = { user_id: s.user_id, propio: propios.has(s.user_id), salida: s, salida_id: s.id, lat, lon, modalidad, region, objetivo, cebo_delata: ceboDelata, avistamientos: vistos.length ? vistos : null };
    const mitad = mitadSalida(s);
    // En barco, cada captura/picada en su punto si lo tiene (capturas.lat/lon,
    // picadas_pesca.lat/lon; 2026-12-06, assets/js/punto-captura.js). Sin
    // punto, el de la salida (el puerto). El momento "nada" va al puerto.
    const enSuPunto = (x) => {
      const p = conPuntoPropio(s) ? puntoValido(x) : null;
      return p ? { lat: p.lat, lon: p.lon, region: regionPorCoordenadas(p.lat, p.lon), punto_propio: true } : {};
    };
    for (const c of cs) {
      const hora = hhmm(c.hora) || mitad.hora;
      const ids = idsEspecie(mapa, c.especie);
      // Devueltas al mar (2026-12-13): un recuento (cantidad) sin talla ni
      // peso; sin hora ni punto es «en toda la salida»: va a la mitad de la
      // salida y a su lugar, marcado como repartido, nunca como un punto.
      const devuelta = c.devuelta === true;
      const cantidad = Number.isInteger(c.cantidad) && c.cantidad > 0 ? c.cantidad : 1;
      out.push({
        ...base, ...enSuPunto(c), clave: `captura:${c.id}`, tipo: "captura", captura_id: c.id, hora, hora_estimada: !hhmm(c.hora) || (!c.hora && mitad.estimada),
        fecha: fechaDeHora(s, hora), especie: ids[0] || normalizarEspecie(c.especie), especie_en_indice: !!ids[0], cantidad,
        ...(devuelta ? { devuelta: true, repartida: !hhmm(c.hora) && !puntoValido(c) } : {}),
        que: devuelta ? { talla_cm: null, talla_medida: null, peso_g: null, tecnica: c.tecnica || null } : { talla_cm: r(c.talla_cm ?? c.talla_estimada_cm, 1), talla_medida: c.talla_medida ?? null, peso_g: r(c.peso_g ?? c.peso_estimado_g, 0), tecnica: c.tecnica || null },
        app: c.condiciones && typeof c.condiciones === "object" ? c.condiciones : null,
      });
    }
    for (const p of ps) {
      const hora = hhmm(p.hora);
      if (!hora) continue;
      out.push({ ...base, ...enSuPunto(p), clave: `picada:${p.id}`, tipo: "picada", picada_id: p.id, hora, hora_estimada: false, fecha: fechaDeHora(s, hora), especie: null, cantidad: 1, que: {}, app: p.condiciones && typeof p.condiciones === "object" ? p.condiciones : null });
    }
    if (!cs.length) {
      out.push({ ...base, clave: `nada:${s.id}`, tipo: "nada", hora: mitad.hora, hora_estimada: mitad.estimada, fecha: fechaDeHora(s, mitad.hora), especie: null, cantidad: 0, que: {}, app: null });
    }
  }
  return { momentos: out, descartes };
}

// Observaciones de terceros (CALIBRACION.jsonl, tipo captura_observada): las
// apunta el dueño en persona; cuentan como suyas para la privacidad.
export function momentosObservados(lineas = []) {
  const out = [];
  for (const l of lineas) {
    if (l?.tipo !== "captura_observada" || !l.spot || !Number.isFinite(l.spot.lat)) continue;
    const zona = zonaPorCoordenadas(l.spot.lat, l.spot.lon);
    const rango = String(l.pico?.momento_utc || l.momento_utc || "").split("/");
    const a = Date.parse(rango[0]), b = Date.parse(rango[1] || rango[0]);
    if (!Number.isFinite(a)) continue;
    const ms = Number.isFinite(b) ? (a + b) / 2 : a;
    const local = new Intl.DateTimeFormat("sv-SE", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms)).replace(" ", "T");
    out.push({
      clave: `obs:${String(l.fecha || "").slice(0, 16)}:${normalizarEspecie(l.especie)}`.slice(0, 120), tipo: "observada", user_id: null, propio: true,
      lat: l.spot.lat, lon: l.spot.lon, modalidad: l.modalidad || "costa", region: l.spot.region || regionPorCoordenadas(l.spot.lat, l.spot.lon),
      fecha: local.slice(0, 10), hora: local.slice(11, 16), hora_estimada: !l.pico, especie: normalizarEspecie(l.especie), especie_en_indice: true,
      cantidad: Number.isFinite(l.cantidad) ? l.cantidad : 1, que: { talla_texto: null, cantidad_pico: l.cantidad_pico ?? null },
      objetivo: { especies: [normalizarEspecie(l.especie)], lo_que_salga: false, origen: "observado", por: ["observacion"], tecnicas: [] }, app: null, salida: null,
    });
  }
  return out;
}

// Spot público con serie más cercano (≤ radio). null: el momento se calcula
// con una petición propia a las fuentes libres si es reciente (los sitios de
// usuarios nunca tienen serie pública: diría dónde pesca alguien).
export function spotDeSerie(lat, lon, spots, radioKm = CONFIG_MATRIZ.radio_spot_km) {
  let mejor = null;
  for (const s of spots) {
    const d = distanciaKm({ lat, lon }, s);
    if (d <= radioKm && (!mejor || d < mejor.d)) mejor = { slug: s.slug, d };
  }
  return mejor ? { slug: mejor.slug, km: r(mejor.d, 1) } : null;
}

// Meses que hacen falta para un momento: 31 días antes y 3 después.
export function mesesNecesarios(fecha, cfg = CONFIG_MATRIZ) {
  const maxAntes = Math.ceil(Math.max(...cfg.ventanas_antes_h) / 24) + 1;
  const maxDespues = Math.ceil(Math.max(...cfg.ventanas_despues_h) / 24) + 1;
  const desde = sumarDias(fecha, -maxAntes).slice(0, 7), hasta = sumarDias(fecha, maxDespues).slice(0, 7);
  const out = [];
  for (let m = desde; m <= hasta; m = mesSiguiente(m)) out.push(m);
  return out;
}

// Etiqueta de turbidez como /prevision (clasificarTurbidez): percentil de la
// lectura del día entre las de los 90 días anteriores de esa cámara.
export function turbidezDelDia(serie, i, minLecturas = 14) {
  const dia = serie[i]?.hora.slice(0, 10);
  const lect = [];
  for (let k = i; k >= 0 && k > i - 90 * 24; k -= 24) {
    const v = serie[k]?.dia?.turbidez_sat;
    if (Number.isFinite(v)) lect.push({ dia: serie[k].hora.slice(0, 10), v });
  }
  const hoy = lect.find((x) => x.dia === dia);
  if (!hoy || lect.length < minLecturas) return hoy ? { saturacion: hoy.v, etiqueta: null, lecturas: lect.length } : null;
  const pos = lect.filter((x) => x.v <= hoy.v).length / lect.length;
  return { saturacion: hoy.v, etiqueta: pos >= 0.66 ? "no turbia" : pos >= 0.33 ? "turbia" : "muy turbia", percentil: r(pos), lecturas: lect.length };
}

// ---------------------------------------------------------------------------
// 2. Índice de CADA especie (motor de ventana-actividad.js)
// ---------------------------------------------------------------------------
export function indicesEspecies(datos, serie, i, ctx, extraIds = [], max = CONFIG_MATRIZ.factores_por_especie) {
  const mes = Number(serie[i].hora.slice(5, 7));
  const cand = especiesDeTemporada(datos, ctx.region, mes, ctx.modalidad);
  const ids = new Set(cand.map((e) => e.id));
  const deTemporada = new Set(ids);
  for (const id of extraIds) { if (id && !ids.has(id)) { const e = datos.especies.find((x) => x.id === id); if (e) { cand.push(e); ids.add(id); } } }
  const c = {
    ...ctx, soloIndice: i,
    reglasModalidad: datos.reglas_por_modalidad, reglasExpertas: datos.reglas_expertas, b0: datos.indice?.b0_logodds ?? 0,
  };
  const out = {};
  for (const e of cand) {
    try {
      const res = calcularVentana(e, datos.reglas_por_defecto, serie, c)[i];
      if (!res || !Number.isFinite(res.puntuacion)) continue;
      out[e.id] = {
        p: res.puntuacion, nivel: globalThis.NivelIndice?.nivelPesca(res.puntuacion) ?? null, de_temporada: deTemporada.has(e.id),
        factores: (res.razones || []).filter((x) => x.factor && x.factor !== "tope" && Number.isFinite(x.aporte)).slice(0, max).map((x) => ({ f: x.factor, a: r(x.aporte, 1) })),
      };
    } catch { /* una especie que falla no tumba el resto */ }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 3. Una fila (puro)
// ---------------------------------------------------------------------------
// ctx: { serie, fuenteSerie ("spot:<slug>" | "punto"), clima, datos, extras,
// hoy, cfg }. extras.rios: riosPorSpot(rios.json); extras.mesesRios: Map
// "AAAA-MM" -> mes de series/rios/; extras.spotRio: spot cuyo río se usa (por
// defecto el de la serie). Sin extras.rios no se sabe si hay río: «caudal» en
// faltan, como antes.
export function construirFila(m, { serie, fuenteSerie = null, clima = null, datos, extras = {}, hoy, cfg = CONFIG_MATRIZ }) {
  const zona = zonaPorCoordenadas(m.lat, m.lon);
  const etiqueta = `${m.fecha}T${m.hora.slice(0, 2)}:00`;
  const i = serie ? serie.findIndex((h) => h.hora === etiqueta) : -1;
  const faltan = [];
  const ms = msDeEtiqueta(`${m.fecha}T${m.hora}`, zona);
  const sl = solLuna(ms, m.lat, m.lon);
  const luna = faseLunar(ms);
  const sol = solDelDia(m.fecha, m.lat, m.lon);
  const astro = {
    sol_momento: sl.sol_momento ?? null, sol_altura: sl.sol_altura ?? null, sol_min_amanecer: sl.sol_min_amanecer ?? null, sol_min_anochecer: sl.sol_min_anochecer ?? null,
    luna_fase: luna?.nombre ?? null, luna_fraccion: luna?.fraccion ?? null, luna_visible: sl.luna_visible ?? null, luna_altura: sl.luna_altura ?? null, solunar: sl.solunar ?? null,
    coeficiente: r(coeficienteMareaAstronomico(ms), 0),
    horas_luz: sol ? r((sol.anochecer - sol.amanecer) / 3600e3, 1) : null,
  };
  let ctxSerie = null, indices = {}, turbidez = null, frentes = null;
  if (i < 0) faltan.push("serie");
  else {
    ctxSerie = contextoSerie(serie, i, { clima, cfg });
    faltan.push(...ctxSerie.faltan);
    turbidez = turbidezDelDia(serie, i);
    const d = serie[i].dia;
    frentes = d && (d.frente_km !== undefined || d.clorofila_nivel !== undefined)
      ? { fecha: m.fecha, frente_km: d.frente_km ?? null, frente_clorofila_km: d.frente_clorofila_km ?? null, clorofila_nivel: d.clorofila_nivel ?? null, corriente_ms: d.corriente_capa_ms ?? null } : null;
    if (!turbidez) faltan.push("turbidez");
    if (!frentes) faltan.push("frentes");
    if (datos) {
      const fondo = extras.tipoFondo && m.modalidad !== "embarcacion" ? contextoFondo(entradaDeSpot(extras.tipoFondo, { lat: m.lat, lon: m.lon, esUsuario: true }), m.modalidad) : null;
      indices = indicesEspecies(datos, serie, i, {
        lat: m.lat, lon: m.lon, zona, modalidad: m.modalidad, region: m.region, fondo,
        turbidez: turbidez?.etiqueta || null, frentes,
      }, [m.especie, ...(m.objetivo?.especies || [])]);
    }
  }
  // Río del spot y caudal del día (foto nocturna de series/rios/; no hay
  // histórico de aforos anterior). Spot sin río: null, no aplica. Río sin
  // aforo real (los vascos) o día sin foto: caudal null y «caudal» en faltan.
  const spotRio = extras.spotRio ?? (fuenteSerie?.startsWith("spot:") ? fuenteSerie.slice(5) : null);
  const rio = extras.rios && spotRio ? caudalDeSpot({ slug: spotRio, lat: m.lat, lon: m.lon }, m.fecha, extras.rios, extras.mesesRios) : null;
  if (!extras.rios || (rio && rio.caudal_m3s === null)) faltan.push("caudal");
  // Corriente MEDIDA por radar HF (2026-12-08): solo si el punto cae en la
  // caja de alguna red; celda buena a ≤ 6 km y hora a ± 3 h (edad_h > 0:
  // medida antes del momento). extras.radarDias: ficheros diarios de
  // corrientes-radar/<RED>/<día>.json. Sin dato dentro de la red: «faltan».
  const radar = extras.radarDias?.length ? corrienteEnMomento(extras.radarDias, m, ms) : null;
  const corriente_radar = radar ? { kn: radar.kn, hacia_grados: radar.hacia_grados, edad_h: radar.edad_h } : null;
  if (!radar && extras.radarDias?.some((d) => enCaja(d.caja, m))) faltan.push("corriente_radar");
  // Avisos del agua (assets/js/avisos-agua.js). extras.agua: { diarios: Map
  // fecha -> °C del día (agua-diaria/ de Copernicus), clima: climatología del
  // spot (climatologia-agua/, reanálisis de Copernicus 2016-2025) }. null =
  // sin dato de ese día o sin climatología (no se adivina).
  const ea = extras.agua?.diarios && extras.agua?.clima ? estadoAgua(extras.agua.diarios, m.fecha, extras.agua.clima) : null;
  const avisosAgua = {
    ola_calor_marina: ea?.estado ?? null,
    anomalia_temp_agua: ea?.anomalia_c ?? null,
    dias_extremo_agua: ea ? ea.dias_seguidos : null,
    rio_crecido: rio && Number.isFinite(rio.caudal_m3s) && rio.nivel ? rio.nivel === "alto" : null,
    rio_grado: rio?.grado ?? null,
    rio_aviso_oficial: rio?.aviso_oficial ?? null,
  };
  // Pronóstico que guardó la app al crear la salida, frente a lo medido.
  let prevision = null;
  if (m.salida) {
    const s = m.salida;
    const real = s.indice_factores?.real || null;
    const ini = hhmm(s.hora_inicio);
    const iIni = serie && ini ? serie.findIndex((h) => h.hora === `${s.fecha}T${ini.slice(0, 2)}:00`) : -1;
    const medido = iIni >= 0 ? serie[iIni] : null;
    const inicio = ini ? msDeEtiqueta(`${s.fecha}T${ini}`, zona) : NaN, creada = Date.parse(s.creado_en || "");
    prevision = {
      horas_antes: Number.isFinite(inicio) && Number.isFinite(creada) ? r((inicio - creada) / 3600e3, 1) : null,
      app: { viento_kmh: r(s.viento_kmh, 0), ola_max_m: r(s.oleaje_altura_max), presion_hpa: r(s.presion_valor, 0), agua_c: r(s.temp_agua, 1), nubes_pct: r(s.nubosidad, 0), lluvia_mm: r(s.precipitacion, 1), boya: s.boya_usada || null },
      al_concluir: real ? { viento_kmh: r(real.viento_kmh, 0), ola_max_m: r(real.oleaje_altura_max), presion_hpa: r(real.presion_valor, 0), agua_c: r(real.temp_agua, 1) } : null,
      serie: medido ? { viento_kmh: r(medido.viento, 0), ola_max_m: r(medido.ola), presion_hpa: r(medido.presion, 0), agua_c: r(medido.tempAgua, 1), nubes_pct: r(medido.nubes, 0), lluvia_mm: r(medido.lluvia, 1) } : null,
    };
    if (prevision.serie) {
      prevision.error = {};
      for (const k of ["viento_kmh", "ola_max_m", "presion_hpa", "agua_c"]) {
        if (Number.isFinite(prevision.app[k]) && Number.isFinite(prevision.serie[k])) prevision.error[k] = r(prevision.app[k] - prevision.serie[k]);
      }
    }
  }
  const agua = ctxSerie?.durante?.agua_c ?? null;
  const fila = {
    clave: m.clave, tipo: m.tipo, user_id: m.user_id ?? null, salida_id: m.salida_id ?? null, captura_id: m.captura_id ?? null, picada_id: m.picada_id ?? null,
    fecha: m.fecha, hora_local: m.hora, region: m.region, modalidad: m.modalidad, spot_serie: fuenteSerie?.startsWith("spot:") ? fuenteSerie.slice(5) : null,
    especie: m.especie ?? null, cantidad: m.cantidad ?? null, objetivo_origen: m.objetivo?.origen ?? null,
    datos: {
      que: { ...m.que, hora_estimada: !!m.hora_estimada, especie_en_indice: m.especie_en_indice ?? null, punto_propio: !!m.punto_propio },
      objetivo: m.objetivo ? { especies: m.objetivo.especies, lo_que_salga: m.objetivo.lo_que_salga, origen: m.objetivo.origen, por: m.objetivo.por, tecnicas: m.objetivo.tecnicas, cebo_delata: m.cebo_delata ?? null } : null,
      momento: { ...(ctxSerie ? { ...ctxSerie.durante, astro, turbidez, frentes, rio, ...avisosAgua } : { astro, rio, ...avisosAgua }), ...(corriente_radar ? { corriente_radar } : {}) },
      antes: ctxSerie?.antes || null,
      despues: ctxSerie?.despues || null,
      anomalia: ctxSerie?.anomalia || null,
      dias_desde_temporal: ctxSerie?.dias_desde_temporal ?? null,
      prevision,
      salida: horasSalida(m.salida),
      avistamientos: m.avistamientos || null,
      app: m.app ? Object.fromEntries(Object.entries(m.app).filter(([, v]) => typeof v !== "object")) : null,
      indices,
      fase: { mes: Number(m.fecha.slice(5, 7)), agua_c: agua, agua_anomalia: ctxSerie?.anomalia?.agua_c ?? null, agua_cambio_5d: ctxSerie?.antes?.["5d"]?.tempAgua_cambio ?? null, talla_cm: m.que?.talla_cm ?? null, peso_g: m.que?.peso_g ?? null, horas_luz: astro.horas_luz },
      fuente_serie: fuenteSerie,
      faltan: [...new Set(faltan)],
    },
    completo: false, version: VERSION_MATRIZ, calculado_en: new Date().toISOString(),
  };
  // Completo: la serie cubre todas las ventanas (antes y después) o ya no
  // puede mejorar (el momento es de hace más de 40 días).
  const pendientesDeDatos = fila.datos.faltan.filter((f) => f === "serie" || f.startsWith("despues_") || f.startsWith("antes_"));
  const viejo = hoy && sumarDias(m.fecha, 40) < hoy;
  fila.completo = pendientesDeDatos.length === 0 || !!viejo;
  return fila;
}

// Inicio y fin de la salida (línea de tiempo del admin: la banda gris de un
// intento sin captura dura lo que la salida). fin_fecha: el día siguiente si
// la jornada cruzó la medianoche.
export function horasSalida(s) {
  if (!s?.fecha) return null;
  const inicio = hhmm(s.hora_inicio), fin = hhmm(s.hora_fin);
  if (!inicio && !fin) return null;
  return { fecha: s.fecha, inicio, fin, fin_fecha: fin ? (inicio && fin <= inicio ? sumarDias(s.fecha, 1) : s.fecha) : null };
}

// Qué momentos hay que (re)calcular esta noche.
export function pendientes(momentos, existentes = [], { hoy, max = CONFIG_MATRIZ.max_momentos_noche } = {}) {
  const porClave = new Map(existentes.map((e) => [e.clave, e]));
  const ayer = hoy ? Date.parse(`${sumarDias(hoy, -1)}T00:00:00Z`) : 0;
  const lista = momentos.filter((m) => {
    const e = porClave.get(m.clave);
    if (!e) return true;
    if ((e.version || 0) < VERSION_MATRIZ) return true;
    return !e.completo && Date.parse(e.calculado_en || 0) < ayer;
  });
  // Primero los nuevos y los más recientes.
  lista.sort((a, b) => Number(porClave.has(a.clave)) - Number(porClave.has(b.clave)) || b.fecha.localeCompare(a.fecha) || a.clave.localeCompare(b.clave));
  return lista.slice(0, max);
}

// Filas que sobran: momentos que ya no existen (la salida tiene ahora
// capturas, una captura borrada...) o de quien se opuso a las estadísticas.
export function sobrantes(existentes = [], momentos = [], excluir = new Set()) {
  const vivas = new Set(momentos.map((m) => m.clave));
  return existentes.filter((e) => !vivas.has(e.clave) || (e.user_id && excluir.has(e.user_id))).map((e) => e.clave);
}

export { percentil };

// ---------------------------------------------------------------------------
// 4. Red (solo main)
// ---------------------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  const { fetchConTiempo, TIEMPO } = await import("../../functions/_lib/fetch-con-tiempo.js");
  const { SPOTS } = await import("../../functions/prevision.js");
  const { leerMes, leerIndice, spotsConSerie, pedirTramo, mesesDeRespuesta, leerRios, leerRiosMes, SUPABASE_URL, DIAS_LIBRES } = await import("../series/actualizar.mjs");
  const { leerJSONL } = await import("./datos.mjs");
  const { fechaLocalISO, ZONA_NEGOCIO } = await import("../../assets/js/regiones.js");
  const url = process.env.SUPABASE_URL || SUPABASE_URL;
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!key) { console.log("::error::Falta SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
  const leerJ = (ruta, def) => { try { return JSON.parse(readFileSync(join(RAIZ, ruta), "utf8")); } catch { return def; } };
  const config = leerJ("aprendizaje/config.json", {});
  const cfg = { ...CONFIG_MATRIZ, ...(config.matriz || {}) };
  const i = args.indexOf("--max-momentos");
  if (i >= 0) cfg.max_momentos_noche = Number(args[i + 1]) || cfg.max_momentos_noche;
  const hoy = fechaLocalISO(ZONA_NEGOCIO);
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  const get = async (ruta) => {
    const filas = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetchConTiempo(`${url}/rest/v1/${ruta}${ruta.includes("?") ? "&" : "?"}limit=1000&offset=${off}`, { headers: H }, TIEMPO.lote);
      if (!r.ok) { const e = new Error(`${ruta.split("?")[0]}: HTTP ${r.status}`); e.status = r.status; e.texto = await r.text(); throw e; }
      const p = await r.json();
      filas.push(...p);
      if (p.length < 1000) return filas;
    }
  };
  // ¿Existe la tabla? (migración 20261204220000 sin aplicar -> nada que hacer)
  let existentes;
  try { existentes = await get("matriz_momentos?select=clave,completo,version,calculado_en,user_id"); }
  catch (e) {
    if (e.status === 404 || /matriz_momentos/.test(e.texto || "")) { console.log("::notice::La tabla matriz_momentos aún no existe (migración 20261204220000 sin aplicar): no se hace nada."); return; }
    throw e;
  }
  const COLS_S = "id,user_id,fecha,hora_inicio,hora_fin,tipo_salida,lat,lon,spot_slug,concluida,creado_en,viento_kmh,oleaje_altura_max,presion_valor,temp_agua,nubosidad,precipitacion,boya_usada,indice_factores";
  let salidas;
  try { salidas = await get(`salidas_pesca?select=${COLS_S},especies_objetivo,tecnicas_objetivo,cebo_objetivo&order=fecha.asc`); }
  catch (e) { if (e.status !== 400) throw e; salidas = await get(`salidas_pesca?select=${COLS_S}&order=fecha.asc`); }
  let capturas;
  const COLS_C = "id,salida_id,especie,hora,talla_cm,talla_estimada_cm,talla_medida,peso_g,peso_estimado_g,tecnica,cebo,senuelo,aparejo,condiciones";
  // devuelta/cantidad (migración 20261213120000): sin ellas, como antes.
  try { capturas = await get(`capturas?select=${COLS_C},lat,lon,devuelta,cantidad`); }
  catch (e00) { if (e00.status !== 400) throw e00; capturas = null; }
  if (!capturas) try { capturas = await get(`capturas?select=${COLS_C},lat,lon`); }
  catch (e) {
    if (e.status !== 400) throw e;
    try { capturas = await get(`capturas?select=${COLS_C}`); }
    catch (e2) { if (e2.status !== 400) throw e2; capturas = await get("capturas?select=id,salida_id,especie,hora,talla_cm,peso_g,tecnica,cebo,aparejo"); }
  }
  let picadas = [];
  let avistamientos = [];
  try { avistamientos = await get("avistamientos_pesca?select=salida_id,tipo,hora"); } catch (e) { if (e.status !== 400 && e.status !== 404) throw e; }
  try { picadas = await get("picadas_pesca?select=id,salida_id,hora,condiciones,lat,lon"); }
  catch (e) {
    if (e.status !== 400 && e.status !== 404) throw e;
    try { picadas = await get("picadas_pesca?select=id,salida_id,hora,condiciones"); } catch (e2) { if (e2.status !== 400 && e2.status !== 404) throw e2; }
  }
  let perfiles;
  try { perfiles = await get("perfiles?select=id,email,consiente_uso_datos_capturas"); } catch { perfiles = await get("perfiles?select=id,email"); }
  const propios = new Set((await get("administradores?select=user_id").catch(() => [])).map((x) => x.user_id));
  const excluir = usuariosExcluidos({ perfiles, emailsPrueba: [process.env.TEST_USER_A_EMAIL, process.env.TEST_USER_B_EMAIL].filter(Boolean), propios });
  const datos = leerJ("assets/datos/especies.json", null);
  const tabla = leerJ("assets/datos/objetivo-tecnica.json", null);
  // Ríos: la misma lista de index.html (assets/datos/rios.json) y la foto
  // diaria de caudales (series/rios/<AAAA-MM>.json), por mes.
  const extras = { tipoFondo: leerJ("assets/datos/tipo-fondo.json", null), rios: riosPorSpot(leerRios()), mesesRios: new Map() };
  const cargarRiosMes = async (mes) => { if (!extras.mesesRios.has(mes)) extras.mesesRios.set(mes, await leerRiosMes(mes).catch(() => null)); };
  const { momentos, descartes } = momentosDeDiario({ salidas, capturas, picadas, avistamientos, excluir, propios, datos, tabla, hoy });
  momentos.push(...momentosObservados(leerJSONL(join(RAIZ, "CALIBRACION.jsonl"))));

  // Borrar lo que sobra (oposiciones, momentos que ya no existen).
  const fuera = sobrantes(existentes, momentos, excluir);
  for (let k = 0; k < fuera.length; k += 100) {
    const lote = fuera.slice(k, k + 100).map((c) => `"${c.replace(/"/g, "")}"`).join(",");
    const r = await fetchConTiempo(`${url}/rest/v1/matriz_momentos?clave=in.(${encodeURIComponent(lote)})`, { method: "DELETE", headers: H }, TIEMPO.lote);
    if (!r.ok) throw new Error(`borrar sobrantes: HTTP ${r.status}`);
  }

  const lista = pendientes(momentos, existentes, { hoy, max: cfg.max_momentos_noche });
  const spots = spotsConSerie(SPOTS);
  const indice = await leerIndice();
  const cacheMes = new Map();
  const mesDeSpot = async (slug, mes) => {
    const k = `${slug}|${mes}`;
    if (!cacheMes.has(k)) cacheMes.set(k, indice?.spots?.[slug]?.[mes] !== undefined ? await leerMes(slug, mes).catch(() => null) : null);
    return cacheMes.get(k);
  };
  // Radar HF: índice de redes y ficheros diarios del bucket público (los
  // deja corrientes-radar.yml; antes del 2026-12-08 no hay nada).
  const RADAR = `${url}/storage/v1/object/public/fuentes-gratuitas/corrientes-radar`;
  const pedirRadar = (ruta) => fetchConTiempo(`${RADAR}/${ruta}`, {}, TIEMPO.lote).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const radarIndice = await pedirRadar("indice.json");
  const cacheRadar = new Map();
  const radarDias = async (m) => {
    const redes = Object.entries(radarIndice?.redes || {}).filter(([, x]) => enCaja(x.caja, m)).map(([r]) => r);
    if (!redes.length) return null;
    const ms = msDeEtiqueta(`${m.fecha}T${m.hora}`, zonaPorCoordenadas(m.lat, m.lon));
    const rutas = redes.flatMap((r) => diasUtcDe(ms).map((d) => `${encodeURIComponent(r)}/${d}.json`));
    for (const x of rutas) if (!cacheRadar.has(x)) cacheRadar.set(x, await pedirRadar(x));
    return rutas.map((x) => cacheRadar.get(x)).filter(Boolean);
  };
  // Agua del spot frente a lo normal (avisos-agua.js): climatología de
  // Copernicus por spot y meses de agua-diaria/<region>/ (los deja
  // fuentes-gratuitas.yml; antes del 2026-12-09 no hay nada).
  const FG = `${url}/storage/v1/object/public/fuentes-gratuitas`;
  const pedirFG = (ruta) => fetchConTiempo(`${FG}/${ruta}`, {}, TIEMPO.lote).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const cacheFG = new Map();
  const leerFG = async (ruta) => { if (!cacheFG.has(ruta)) cacheFG.set(ruta, await pedirFG(ruta)); return cacheFG.get(ruta); };
  const aguaDe = async (slug, fecha) => {
    const clima = await leerFG(`climatologia-agua/${encodeURIComponent(slug)}.json`);
    if (!clima || !/^[a-z]{2}$/.test(clima.region || "")) return null;
    const meses = (await Promise.all(mesesParaAviso(fecha).map((x) => leerFG(`agua-diaria/${clima.region}/${x}.json`)))).filter(Boolean);
    return { clima, diarios: diariosDeMeses(meses, slug) };
  };
  let llamadas = 0, conSerie = 0, sinSerie = 0, conCaudal = 0, conRadar = 0, conAgua = 0;
  const filas = [];
  for (const m of lista) {
    const meses = mesesNecesarios(m.fecha, cfg);
    let serie = null, fuente = null, clima = null, aguaSpot = null;
    const sp = spotDeSerie(m.lat, m.lon, spots, cfg.radio_spot_km);
    if (sp) {
      const ms = (await Promise.all(meses.map((x) => mesDeSpot(sp.slug, x)))).filter(Boolean);
      if (ms.length) {
        serie = serieDeMeses(ms, ms[0].factor_ola ?? 1);
        fuente = `spot:${sp.slug}`;
        // Climatología: el mismo mes de todos los años guardados.
        const mesAno = m.fecha.slice(5, 7);
        const otros = Object.keys(indice?.spots?.[sp.slug] || {}).filter((x) => x.slice(5, 7) === mesAno);
        const delMes = (await Promise.all(otros.map((x) => mesDeSpot(sp.slug, x)))).filter(Boolean).map((x) => serieDeMeses([x]));
        clima = climatologia(delMes, cfg);
      }
      // Agua frente a lo normal para esas fechas (Copernicus; avisos-agua.js).
      aguaSpot = await aguaDe(sp.slug, m.fecha);
    }
    const hastaPunto = sumarDias(m.fecha, 3) < hoy ? sumarDias(m.fecha, 3) : sumarDias(hoy, -1);
    const desdePunto = sumarDias(m.fecha, -5);
    if (!serie && desdePunto >= sumarDias(hoy, -DIAS_LIBRES) && llamadas + 2 <= cfg.max_llamadas_punto) {
      // Sin serie pública cerca: una petición propia en el punto a las
      // fuentes libres (nunca se guarda en Storage). Solo momentos recientes:
      // las fuentes libres guardan ~8 días hacia atrás (DIAS_LIBRES).
      const zona = zonaPorCoordenadas(m.lat, m.lon);
      try {
        const punto = { slug: "punto", lat: m.lat, lon: m.lon };
        const rr = await pedirTramo([punto], zona, desdePunto, hastaPunto);
        llamadas += 2;
        const mm = mesesDeRespuesta(punto, zona, rr.mar[0], rr.atm[0], rr.fuenteAtm, rr.fuenteMar);
        serie = serieDeMeses([...mm.values()]);
        fuente = "punto";
      } catch { llamadas += 2; }
    }
    if (serie) conSerie++; else sinSerie++;
    for (const mes of mesesRiosDe(m.fecha)) await cargarRiosMes(mes);
    const fila = construirFila(m, { serie, fuenteSerie: fuente, clima, datos, extras: { ...extras, spotRio: sp?.slug ?? null, agua: aguaSpot, radarDias: await radarDias(m) }, hoy, cfg });
    if (Number.isFinite(fila.datos.momento?.rio?.caudal_m3s)) conCaudal++;
    if (fila.datos.momento?.corriente_radar) conRadar++;
    if (fila.datos.momento?.ola_calor_marina) conAgua++;
    filas.push(fila);
  }
  for (let k = 0; k < filas.length; k += 200) {
    const r = await fetchConTiempo(`${url}/rest/v1/matriz_momentos?on_conflict=clave`, {
      method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(filas.slice(k, k + 200)),
    }, TIEMPO.lote);
    if (!r.ok) throw new Error(`guardar matriz_momentos: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
  // Solo recuentos (repo público).
  const resumen = `Matriz de momentos ${hoy}: ${momentos.length} momentos, ${filas.length} calculados (${conSerie} con serie, ${sinSerie} sin, ${conCaudal} con caudal del río, ${conRadar} con corriente de radar HF, ${conAgua} con aviso del agua de Copernicus), ${fuera.length} borrados, ${llamadas} llamadas a las fuentes libres. Fuera: ${JSON.stringify(descartes)}.`;
  console.log(resumen);
  if (process.env.GITHUB_STEP_SUMMARY) { const { appendFileSync } = await import("node:fs"); appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumen}\n`); }
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
