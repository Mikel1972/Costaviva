// scripts/aprendizaje/matriz-exportar.mjs
//
// Exportación ANÓNIMA de la matriz de momentos para el agente analista
// (rutina «Costaviva - Matriz semanal», rutinas/matriz-semanal.md) y análisis
// sin IA. El repo es PÚBLICO: aquí se decide qué sale de la tabla privada
// matriz_momentos a aprendizaje/matriz-anonima.json.
//
// Qué se publica y por qué es anónimo:
//   - Filas sin usuario, sin id, sin spot ni coordenadas (como mucho la
//     región), sin fecha ni hora (solo mes y franja de 3 h), con las
//     variables redondeadas a rejillas gruesas (ola de 0,25 en 0,25 m,
//     viento de 5 en 5 km/h, presión de 2 en 2 hPa, agua de 0,5 en 0,5 °C,
//     talla de 5 en 5 cm...), la cantidad topada en 10 y en un orden que no
//     depende del tiempo (huella del contenido).
//   - Filas de usuarios que no son el dueño: solo si las forman K_USUARIOS
//     (5) personas distintas o más (privacidad.mjs). Las del dueño
//     (administradores) y las observaciones que apunta él salen siempre que
//     `publicar_filas_del_dueno` sea true (privacidad.mjs: «solo datos del
//     dueño»; lo suyo ya lo publica él en CALIBRACION.jsonl con más detalle).
//   - Agregados (medianas por especie y estación): solo grupos de
//     CONFIG_MOMENTOS.min_personas (3) personas o más, o solo del dueño.
//   - comprobarPublicable() revisa todo antes de escribir y aborta si ve un
//     id, un email o una clave prohibida.
//
// Análisis sin IA (para que la rutina parta de números): por especie y
// estación, mediana de cada variable en los momentos CON captura frente a
// (a) los momentos de esfuerzo SIN captura en que se buscaba esa especie
// (nunca los de objetivo «desconocido») y (b) la LÍNEA BASE: todas las horas
// de las series de los mismos spots y meses (scripts/series/).
//
// Test: test/matriz-exportar.test.js.

import { createHash } from "node:crypto";
import { writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { K_USUARIOS, comprobarPublicable } from "./privacidad.mjs";
import { CONFIG_MOMENTOS, franja } from "./momentos.mjs";
import { buscoEspecie } from "../../assets/js/objetivo-salida.js";
import { percentil } from "./ventanas.mjs";
import { buscarRelaciones, relacionesPublicables, cargarBases } from "./matriz-relaciones.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const RUTA = "aprendizaje/matriz-anonima.json";

const rej = (x, paso, d = 2) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : +(Math.round(Number(x) / paso) * paso).toFixed(d));

// Variables publicadas: id -> [lector de la fila privada, rejilla].
export const VARIABLES = {
  ola: [(d) => d.momento?.ola_m, 0.25],
  ola_periodo: [(d) => d.momento?.ola_periodo_s, 1],
  fondo: [(d) => d.momento?.fondo_m, 0.25],
  fondo_periodo: [(d) => d.momento?.fondo_periodo_s, 1],
  viento: [(d) => d.momento?.viento_kmh, 5],
  racha: [(d) => d.momento?.racha_kmh, 5],
  presion: [(d) => d.momento?.presion_hpa, 2],
  presion_3h: [(d) => d.momento?.presion_cambio_3h, 0.5],
  presion_72h: [(d) => d.antes?.["72h"]?.presion_cambio, 1],
  agua: [(d) => d.momento?.agua_c, 0.5],
  agua_anomalia: [(d) => d.anomalia?.agua_c, 0.5],
  agua_5d: [(d) => d.fase?.agua_cambio_5d, 0.5],
  // Agua frente a lo normal para esas fechas (avisos-agua.js, Copernicus Marine 2016-2025).
  anomalia_temp_agua: [(d) => d.momento?.anomalia_temp_agua, 0.5],
  aire: [(d) => d.momento?.aire_c, 1],
  nubes: [(d) => d.momento?.nubes_pct, 10],
  corriente: [(d) => d.momento?.corriente_ms, 0.1],
  marea_altura: [(d) => d.momento?.marea?.altura_m, 0.25],
  a_pleamar: [(d) => d.momento?.marea?.horas_a_pleamar, 1],
  a_bajamar: [(d) => d.momento?.marea?.horas_a_bajamar, 1],
  coeficiente: [(d) => d.momento?.astro?.coeficiente, 10],
  luna: [(d) => d.momento?.astro?.luna_fraccion, 0.1],
  sol_altura: [(d) => d.momento?.astro?.sol_altura, 10],
  horas_luz: [(d) => d.fase?.horas_luz, 1],
  turbidez: [(d) => d.momento?.turbidez?.percentil, 0.1],
  frente_km: [(d) => d.momento?.frentes?.frente_km, 2],
  ola_max_72h: [(d) => d.antes?.["72h"]?.ola_max, 0.25],
  ola_max_5d: [(d) => d.antes?.["5d"]?.ola_max, 0.25],
  ola_max_10d: [(d) => d.antes?.["10d"]?.ola_max, 0.25],
  ola_max_30d: [(d) => d.antes?.["30d"]?.ola_max, 0.25],
  lluvia_72h: [(d) => d.antes?.["72h"]?.lluvia_mm, 5],
  lluvia_5d: [(d) => d.antes?.["5d"]?.lluvia_mm, 5],
  lluvia_30d: [(d) => d.antes?.["30d"]?.lluvia_mm, 10],
  dias_desde_temporal: [(d) => d.dias_desde_temporal, 1],
  ola_despues_24h: [(d) => d.despues?.["24h"]?.ola_max, 0.25],
  error_prevision_viento: [(d) => d.prevision?.error?.viento_kmh, 5],
  error_prevision_ola: [(d) => d.prevision?.error?.ola_max_m, 0.25],
};
// Las mismas variables en la serie (para la línea base de todas las horas).
export const EN_SERIE = { ola: "ola", ola_periodo: "olaPeriodo", fondo: "fondo", fondo_periodo: "fondoPeriodo", viento: "viento", racha: "racha", presion: "presion", agua: "tempAgua", aire: "aire", nubes: "nubes", corriente: "corrienteMs" };
const CATEGORIAS = {
  sol: (d) => d.momento?.astro?.sol_momento,
  solunar: (d) => d.momento?.astro?.solunar,
  marea: (d) => d.momento?.marea?.tendencia,
  clorofila: (d) => d.momento?.frentes?.clorofila_nivel,
  turbidez_etiqueta: (d) => d.momento?.turbidez?.etiqueta,
  // Solo el nivel (bajo/normal/alto con umbral oficial): el número en m³/s
  // diría de qué río es, y la exportación no lleva lugar.
  caudal_nivel: (d) => d.momento?.rio?.nivel,
  // calor / frio / normal (Hobday, avisos-agua.js, Copernicus); sin dato, nada.
  ola_calor_marina: (d) => d.momento?.ola_calor_marina,
};
export const ESTACION = (mes) => (mes === 12 || mes <= 2 ? "invierno" : mes <= 5 ? "primavera" : mes <= 8 ? "verano" : "otoño");

export function anonimizarFila(f) {
  const d = f.datos || {};
  const v = {};
  for (const [k, [leer, paso]] of Object.entries(VARIABLES)) { const x = rej(leer(d), paso); if (x !== null) v[k] = x; }
  const c = {};
  for (const [k, leer] of Object.entries(CATEGORIAS)) { const x = leer(d); if (x !== null && x !== undefined) c[k] = String(x); }
  const idx = {};
  for (const [id, x] of Object.entries(d.indices || {})) if (Number.isFinite(x?.p)) idx[id] = rej(x.p, 5, 0);
  const mes = Number(d.fase?.mes) || null;
  return {
    tipo: f.tipo, especie: f.especie || null, cantidad: Number.isFinite(f.cantidad) ? Math.min(10, f.cantidad) : null,
    modalidad: f.modalidad || null, region: f.region || null, mes, estacion: mes ? ESTACION(mes) : null, franja: franja(f.hora_local),
    objetivo: d.objetivo ? { origen: d.objetivo.origen, especies: d.objetivo.especies || [], lo_que_salga: !!d.objetivo.lo_que_salga } : { origen: f.objetivo_origen || "desconocido", especies: [], lo_que_salga: false },
    tecnica: d.que?.tecnica || null,
    talla_cm: rej(d.fase?.talla_cm, 5, 0), peso_g: rej(d.fase?.peso_g, 100, 0),
    v, c, indices: idx,
  };
}

const huella = (o) => createHash("sha256").update(JSON.stringify(o)).digest("hex");
const mediana = (xs) => (xs.length ? +percentil(xs, 0.5).toFixed(2) : null);

// Qué filas se pueden publicar (ver cabecera).
export function filasPublicables(filas, propios, { k = K_USUARIOS, publicarDueno = true } = {}) {
  const esDueno = (f) => f.tipo === "observada" || (f.user_id && propios.has(f.user_id));
  const dueno = filas.filter(esDueno), otros = filas.filter((f) => !esDueno(f));
  const personasOtros = new Set(otros.map((f) => f.user_id)).size;
  const sale = [...(publicarDueno ? dueno : []), ...(personasOtros >= k ? otros : [])];
  return { sale, retenidas: filas.length - sale.length, personas_otros_suficientes: personasOtros >= k };
}

// Un grupo de agregados sale si lo forman min_personas o más, o solo el dueño.
function grupoPublicable(filas, propios, min) {
  if (!filas.length) return false;
  const esDueno = (f) => f.tipo === "observada" || (f.user_id && propios.has(f.user_id));
  if (filas.every(esDueno)) return true;
  return new Set(filas.map((f) => (esDueno(f) ? "dueño" : f.user_id))).size >= min;
}

// Análisis sin IA por especie y estación. lineaBase: Map especie|estacion ->
// { variable: [valores de todas las horas] } (de las series).
export function analisisSinIA(filas, propios, { lineaBase = new Map(), min = CONFIG_MOMENTOS.min_personas } = {}) {
  const especies = [...new Set(filas.filter((f) => (f.tipo === "captura" || f.tipo === "observada") && f.especie).map((f) => f.especie))].sort();
  const out = [];
  for (const e of especies) {
    for (const est of [null, "invierno", "primavera", "verano", "otoño"]) {
      const enEst = (f) => !est || ESTACION(Number(f.datos?.fase?.mes)) === est;
      const con = filas.filter((f) => enEst(f) && (f.tipo === "captura" || f.tipo === "observada") && f.especie === e);
      // Esfuerzo sin captura de ESA especie: salidas sin nada y capturas de
      // otra especie, siempre que se buscara esa (nunca «desconocido»).
      const sin = filas.filter((f) => enEst(f) && (f.tipo === "nada" || ((f.tipo === "captura" || f.tipo === "observada") && f.especie !== e))
        && buscoEspecie(f.datos?.objetivo || { origen: f.objetivo_origen }, e) === "si");
      const excluidos = filas.filter((f) => enEst(f) && f.tipo === "nada" && buscoEspecie(f.datos?.objetivo || { origen: f.objetivo_origen }, e) === "desconocido").length;
      if (!con.length) continue;
      if (!grupoPublicable(con, propios, min)) { out.push({ especie: e, estacion: est || "todo el año", oculto: true, motivo: `menos de ${min} personas` }); continue; }
      const sinOk = sin.length && grupoPublicable(sin, propios, min);
      const base = lineaBase.get(`${e}|${est || "todo"}`) || null;
      const variables = {};
      for (const [k, [leer]] of Object.entries(VARIABLES)) {
        const a = con.map((f) => leer(f.datos || {})).filter(Number.isFinite);
        if (!a.length) continue;
        const b = sinOk ? sin.map((f) => leer(f.datos || {})).filter(Number.isFinite) : [];
        const lb = base?.[k] || [];
        variables[k] = {
          con_captura: { mediana: mediana(a), n: a.length },
          ...(b.length ? { esfuerzo_sin_captura: { mediana: mediana(b), n: b.length } } : {}),
          ...(lb.length ? { todas_las_horas: { mediana: mediana(lb), p25: +percentil(lb, 0.25).toFixed(2), p75: +percentil(lb, 0.75).toFixed(2), n: lb.length } } : {}),
        };
      }
      out.push({
        especie: e, estacion: est || "todo el año",
        n_con_captura: con.length, n_esfuerzo_sin_captura: sinOk ? sin.length : 0, n_sin_saber_que_se_buscaba: excluidos,
        variables,
      });
    }
  }
  return out;
}

export function exportar(filas, propios, { lineaBase = new Map(), relaciones = [], hoy, cfg = {} } = {}) {
  const { sale, retenidas, personas_otros_suficientes } = filasPublicables(filas, propios, { publicarDueno: cfg.publicar_filas_del_dueno !== false });
  const anon = sale.map(anonimizarFila).map((x) => ({ x, h: huella(x) })).sort((a, b) => a.h.localeCompare(b.h)).map((o) => o.x);
  const salida = {
    generado: hoy,
    nota: "Matriz de momentos ANÓNIMA (scripts/aprendizaje/matriz-exportar.mjs): sin usuario, sin lugar (solo región), sin fecha ni hora (mes y franja de 3 h), variables redondeadas, orden sin relación con el tiempo. Filas de otros usuarios solo con 5 personas o más; agregados con 3 o más. objetivo.origen «desconocido» = no se sabe qué se buscaba: un momento sin captura así NO es un intento fallido de ninguna especie. Lo lee la rutina de rutinas/matriz-semanal.md.",
    variables: Object.keys(VARIABLES), categorias: Object.keys(CATEGORIAS),
    totales: { momentos: filas.length, publicados: anon.length, retenidos: retenidas, filas_de_otros_usuarios: personas_otros_suficientes ? "publicadas" : "retenidas (menos de 5 personas): solo agregados" },
    analisis_sin_ia: analisisSinIA(filas, propios, { lineaBase }),
    // Relaciones del robot nocturno (matriz-relaciones.mjs), solo las de 3
    // personas o más (o solo del dueño), sin spot, fecha ni enlace.
    relaciones_sin_ia: relacionesPublicables(relaciones, { min: CONFIG_MOMENTOS.min_personas }),
    filas: anon,
  };
  const problemas = comprobarPublicable(salida);
  if (problemas.length) throw new Error(`matriz-anonima: no publicable: ${problemas.slice(0, 5).join("; ")}`);
  return salida;
}

// Línea base desde las series: para cada especie (y estación), todas las
// horas de los meses del año en que hubo capturas, en los spots de esas
// capturas. series: Map slug -> [serie de un mes (serieDeMeses)].
export function lineaBaseDe(filas, seriesPorSpotMes) {
  const out = new Map();
  const con = filas.filter((f) => (f.tipo === "captura" || f.tipo === "observada") && f.especie && f.spot_serie);
  for (const f of con) {
    const mes = Number(f.datos?.fase?.mes);
    for (const clave of [`${f.especie}|todo`, `${f.especie}|${ESTACION(mes)}`]) {
      if (!out.has(clave)) out.set(clave, { _vistos: new Set() });
      const g = out.get(clave);
      const k = `${f.spot_serie}|${mes}`;
      if (g._vistos.has(k)) continue;
      g._vistos.add(k);
      for (const serie of seriesPorSpotMes.get(k) || []) {
        for (const [v, campo] of Object.entries(EN_SERIE)) {
          for (const h of serie) if (Number.isFinite(h[campo])) (g[v] ||= []).push(h[campo]);
        }
      }
    }
  }
  for (const g of out.values()) delete g._vistos;
  return out;
}

async function main() {
  const { fetchConTiempo, TIEMPO } = await import("../../functions/_lib/fetch-con-tiempo.js");
  const { leerMes, leerIndice, SUPABASE_URL } = await import("../series/actualizar.mjs");
  const { serieDeMeses } = await import("../series/series.mjs");
  const { fechaLocalISO, ZONA_NEGOCIO } = await import("../../assets/js/regiones.js");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!key) { console.log("::error::Falta SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  const get = async (ruta) => {
    const filas = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/${ruta}&limit=1000&offset=${off}`, { headers: H }, TIEMPO.lote);
      if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; }
      const p = await r.json();
      filas.push(...p);
      if (p.length < 1000) return filas;
    }
  };
  let filas;
  try { filas = await get("matriz_momentos?select=tipo,user_id,fecha,hora_local,region,modalidad,spot_serie,especie,cantidad,objetivo_origen,datos&order=id.asc"); }
  catch (e) { if (e.status === 404) { console.log("::notice::La tabla matriz_momentos aún no existe: no se exporta nada."); return; } throw e; }
  const propios = new Set((await get("administradores?select=user_id&order=user_id.asc").catch(() => [])).map((x) => x.user_id));
  let cfg = {};
  try { cfg = JSON.parse(readFileSync(join(RAIZ, "aprendizaje/config.json"), "utf8")).matriz || {}; } catch { /* por defecto */ }
  // Línea base: todos los años guardados de los meses y spots con capturas.
  const indice = await leerIndice();
  const series = new Map();
  for (const f of filas) {
    if (!f.spot_serie || !(f.tipo === "captura" || f.tipo === "observada")) continue;
    const mes = Number(f.datos?.fase?.mes);
    const k = `${f.spot_serie}|${mes}`;
    if (series.has(k)) continue;
    const meses = Object.keys(indice?.spots?.[f.spot_serie] || {}).filter((m) => Number(m.slice(5, 7)) === mes);
    series.set(k, (await Promise.all(meses.map((m) => leerMes(f.spot_serie, m).catch(() => null)))).filter(Boolean).map((m) => serieDeMeses([m], m.factor_ola ?? 1)));
  }
  const hoy = fechaLocalISO(ZONA_NEGOCIO);
  let relaciones = [];
  try {
    const bases = await cargarBases(filas, { leerMes, leerIndice, serieDeMeses });
    relaciones = buscarRelaciones(filas, { bases, propios });
  } catch (e) { console.log(`::warning::Relaciones no calculadas: ${e.message}`); }
  const salida = exportar(filas, propios, { lineaBase: lineaBaseDe(filas, series), relaciones, hoy, cfg });
  writeFileSync(join(RAIZ, RUTA), JSON.stringify(salida, null, 1) + "\n");
  console.log(`Matriz anónima ${hoy}: ${salida.totales.publicados} filas publicadas, ${salida.totales.retenidos} retenidas, ${salida.analisis_sin_ia.length} grupos de análisis, ${salida.relaciones_sin_ia.length} relaciones publicables.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error(e.message); process.exit(1); });
