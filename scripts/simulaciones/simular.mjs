// scripts/simulaciones/simular.mjs
//
// Robot de simulaciones por variable (2026-12-09; CLAUDE.md «Simulaciones
// por variable»). Sin IA, sin API de pago, sin Open-Meteo. Lo corre
// simulaciones.yml cada noche tras la bajada de Copernicus (job `mar` de
// fuentes-gratuitas.yml para España y Portugal, `capas_nz` para NZ).
//
// 1. Junta lo previsto de cada variable (logica.mjs dice cómo):
//    - agua, anomalía y racha: mar/spots.json (o mar/nz/spots.json) del
//      bucket, climatologia-agua/<slug>.json y agua-diaria/<region>/
//    - clorofila y frente: copernicus-<region>.json de prevision-copernicus.py
//    - claridad (solo España): datos-robots/simulaciones/modelo-claridad.json
//      con el oleaje de mar/spots.json, la lluvia, el viento y las nubes de
//      MET Norway (atmosfera/todos.json y atmosfera/pasado/es/) y la última
//      lectura de turbidez_historico
// 2. Evalúa con el archivo de días anteriores (simulaciones/<region>/
//    <fecha>.json del bucket) y marca publicable y banda.
// 3. Escribe en --salida (para subir-storage.mjs):
//      simulaciones/<region>/<fecha>.json   el del día (queda como archivo)
//      simulaciones/<region>/ultimo.json    copia, lo que lee la app
//      simulaciones/<region>/evaluacion.json
//      simulaciones/rios/<region>/<AAAA-MM>.json  caudales del día (para un
//        futuro modelo del río: hoy no hay histórico con que validarlo)
//    y actualiza su sección de datos-robots/simulaciones/EVALUACION.md.
//
// Uso: node simular.mjs --region es|nz --copernicus <dir>/copernicus-es.json
//        --salida <dir> [--mar ruta] [--hoy AAAA-MM-DD] [--md ruta] [--sin-archivo]

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as L from "./logica.mjs";
import { diariosDeMeses, mesesParaAviso, fuenteAguaComercial, URL_FUENTES, ATRIBUCION_COPERNICUS } from "../../assets/js/avisos-agua.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { leerTurbidez } from "./entrenar-claridad.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = URL_FUENTES.replace(/\/+$/, "");

export const NOMBRES = {
  agua: "Temperatura del agua (°C)",
  anomalia: "Agua más cálida o más fría de lo normal (°C sobre la media de la fecha)",
  racha: "Ola de calor marina / agua más fría de lo normal (Hobday)",
  clorofila: "Clorofila del satélite (mg/m³; error en log10)",
  frente: "Distancia al frente térmico más cercano (km)",
  claridad: "Claridad del agua en la cámara (clases; error en clases)",
};

const DOIS = {
  es: { agua: "10.48670/moi-00027", clima: "10.48670/moi-00029", ola: "10.48670/moi-00025" },
  nz: { agua: "10.48670/moi-00016", clima: "10.48670/moi-00021", ola: "10.48670/moi-00017" },
};

function arg(n, d = null) { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; }

async function json(url, { obligatorio = false } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetchConTiempo(`${url}${url.includes("?") ? "&" : "?"}v=${Date.now()}`, {}, TIEMPO.lote);
      if (r.status === 400 || r.status === 404) {
        if (obligatorio) throw new Error(`no existe ${url}`);
        return null;
      }
      if (r.ok) return await r.json();
      throw new Error(`HTTP ${r.status} en ${url}`);
    } catch (e) {
      if (i >= 3 || /no existe/.test(e.message)) throw e;
      await new Promise((ok) => setTimeout(ok, 2000 * i));
    }
  }
}

// Serie horaria de la atmósfera de un spot desde `desde` (00 UTC): los días
// pasados de atmosfera/pasado/ y la instantánea de MET encima.
export function atmosferaSpot(pasados, instantanea, slug, desde, hasta) {
  const porDia = new Map();
  for (const [d, f] of pasados) {
    const p = (f?.puntos || []).find((x) => x.id === slug);
    if (p) porDia.set(d, { pr: p.pr, ws: p.ws, wd: p.wd, c: p.c });
  }
  const serie = L.unirDias(porDia, desde, hasta);
  const p = (instantanea?.puntos || []).find((x) => x.id === slug && x.serie);
  if (p) {
    const off = Math.round((p.serie.inicio - serie.inicio) / 3600e3);
    for (const v of ["pr", "ws", "wd", "c"]) {
      (p.serie[v] || []).forEach((x, h) => {
        const k = off + h;
        if (k >= 0 && k < serie[v].length && x !== null && x !== undefined && Number.isFinite(Number(x))) serie[v][k] = Number(x);
      });
    }
  }
  return serie;
}

// Claridad prevista de un spot para hoy y los días siguientes.
export function simularClaridad({ modelo, lecturas, ola, atm, emision, slug }) {
  const previsto = {}, observado = {};
  if (!modelo || !lecturas) return { previsto, observado };
  for (let k = 1; k <= 4; k++) {
    const d = L.sumarDias(emision, -k);
    const p = L.posicionTurbidez(lecturas, d);
    if (p !== null) observado[d] = { claridad: L.CLASES_CLARIDAD[L.claseDePosicion(p)] };
  }
  const ult = L.ultimaPosicion(lecturas, L.sumarDias(emision, -1));
  if (!ult || !(modelo.ola_mediana?.[slug] > 0)) return { previsto, observado };
  for (const [lead, m] of Object.entries(modelo.por_lead || {})) {
    if (!m?.w) continue;
    const fecha = L.sumarDias(emision, Number(lead));
    const x = L.forzantesClaridad(ola, atm, fecha, { olaMediana: modelo.ola_mediana[slug], mar: modelo.rumbo_mar?.[slug] ?? 0, posicionUltima: ult.posicion });
    if (!x) continue;
    const p = L.probOrdinal(m, x);
    previsto[fecha] = { valor: L.CLASES_CLARIDAD[L.claseEsperada(p)], probabilidades: Object.fromEntries(L.CLASES_CLARIDAD.map((c, i) => [c, +p[i].toFixed(2)])) };
  }
  return { previsto, observado };
}

// Construye el fichero del día (sin evaluar).
export function construir({ region, emision, mar, climas, diarios, cop, modelo, lecturas, atmPorSpot, prueba = false }) {
  const dois = new Set([DOIS[region].agua, DOIS[region].clima]);
  const spots = {};
  const sp = (slug) => (spots[slug] ||= { observado: {}, dias: {} });
  const dia = (slug, d) => (sp(slug).dias[d] ||= {});
  const obs = (slug, d) => (sp(slug).observado[d] ||= {});
  const metodoAgua = region === "nz" ? "cmems-glo" : "cmems-ibi";

  // 1. Agua, anomalía y racha
  if (mar) {
    for (const p of mar.puntos || []) {
      if ((p.tipo ?? "spot") !== "spot") continue;
      const clima = climas.get(p.id) || null;
      const { observado, previsto } = L.simularAgua({ punto: p, inicio: mar.inicio, emision, diarios: diarios.get(p.id) || new Map(), clima });
      for (const [d, o] of Object.entries(observado)) Object.assign(obs(p.id, d), o);
      for (const [d, x] of Object.entries(previsto)) {
        Object.assign(dia(p.id, d), {
          agua: { valor: x.agua, metodo: metodoAgua },
          ...(x.anomalia === null ? {} : { anomalia: { valor: x.anomalia, metodo: `${metodoAgua}-clima` } }),
          ...(x.racha === null ? {} : { racha: { valor: x.racha, dias: x.dias_racha, metodo: "hobday" } }),
        });
      }
    }
  }

  // 2. Clorofila (persistencia amortiguada del satélite)
  const chl = cop?.clorofila;
  if (chl?.fechas?.length) {
    dois.add(chl.doi);
    const series = new Map();
    for (const [slug, v] of Object.entries(chl.spots || {})) {
      const o = {};
      chl.fechas.forEach((d, i) => { if (v[i] > 0) o[d] = v[i]; });
      series.set(slug, L.serieLog(o));
      // Observado: los últimos 10 días (los anteriores ya están en el archivo).
      for (const [d, x] of Object.entries(o)) if (L.sumarDias(d, 10) >= emision) obs(slug, d).clorofila = x;
    }
    const ultimoGlobal = chl.fechas.at(-1);
    const hMax = L.CONFIG_SIMULACIONES.horizonte.clorofila + Math.max(0, Math.round((Date.parse(emision) - Date.parse(ultimoGlobal)) / 864e5)) + 2;
    const phi = L.ajustarAmortiguamiento(series.values(), ultimoGlobal, hMax);
    for (const [slug, serie] of series) {
      const ult = [...serie.keys()].at(-1);
      if (!ult) continue;
      const c = L.normalLog(serie, ult);
      if (c !== null) Object.assign(sp(slug), { clorofila_normal: +(10 ** c).toFixed(3), clorofila_desde: ult });
      for (let lead = 0; lead <= L.CONFIG_SIMULACIONES.horizonte.clorofila; lead++) {
        const d = L.sumarDias(emision, lead);
        const pr = L.preverClorofila(serie, ult, d, phi);
        if (!pr) continue;
        dia(slug, d).clorofila = { valor: +pr.valor.toFixed(3), nivel: L.nivelClorofila(pr.valor), metodo: "satelite-ar1" };
      }
    }
  }

  // 3. Frente térmico previsto
  const fr = cop?.frentes;
  if (fr?.fechas?.length) {
    dois.add(fr.doi);
    for (const [slug, v] of Object.entries(fr.spots || {})) {
      fr.fechas.forEach((d, i) => {
        const lead = Math.round((Date.parse(d) - Date.parse(emision)) / 864e5);
        if (lead < 0 || lead > L.CONFIG_SIMULACIONES.horizonte.frente) return;
        const km = v[i] === null || v[i] === undefined ? null : Number(v[i]);
        dia(slug, d).frente = { valor: km, metodo: "sst-frente" };
        if (lead === 0) obs(slug, d).frente = km; // lo que enseña hoy la capa
      });
    }
  }

  // 4. Claridad (cámaras de España)
  if (modelo && lecturas && atmPorSpot && mar) {
    for (const p of mar.puntos || []) {
      const lect = lecturas.get(p.id);
      const atm = atmPorSpot.get(p.id);
      if (!lect || !atm) continue;
      const ola = { inicio: Date.parse(mar.inicio), hs: p.wh, tp: p.wpp };
      const { previsto, observado } = simularClaridad({ modelo, lecturas: lect, ola, atm, emision, slug: p.id });
      for (const [d, o] of Object.entries(observado)) Object.assign(obs(p.id, d), o);
      for (const [d, x] of Object.entries(previsto)) dia(p.id, d).claridad = { valor: x.valor, banda: x.probabilidades, metodo: "ordinal" };
    }
    dois.add(DOIS[region].ola);
  }

  const variables = {
    agua: { nombre: NOMBRES.agua, unidad: "°C", metodo: metodoAgua, horizonte_dias: L.CONFIG_SIMULACIONES.horizonte.agua, dataset: mar?.datasets?.fisica ?? null, descripcion: "Media del día de la temperatura de superficie prevista por Copernicus Marine en la celda del spot." },
    anomalia: { nombre: NOMBRES.anomalia, unidad: "°C", metodo: `${metodoAgua}-clima`, horizonte_dias: L.CONFIG_SIMULACIONES.horizonte.anomalia, descripcion: "Agua prevista menos la media de esa fecha en climatologia-agua/ (reanálisis 2016-2025)." },
    racha: { nombre: NOMBRES.racha, metodo: "hobday", horizonte_dias: L.CONFIG_SIMULACIONES.horizonte.racha, descripcion: "Estado de avisos-agua.js con los días observados y los previstos seguidos: calor/frío con 5 días o más por encima del p90 (o por debajo del p10)." },
    clorofila: { nombre: NOMBRES.clorofila, unidad: "mg/m³", metodo: "satelite-ar1", horizonte_dias: L.CONFIG_SIMULACIONES.horizonte.clorofila, dataset: chl?.dataset ?? null, descripcion: "Último dato del satélite (spots[slug].clorofila_desde) que se acerca a lo normal del spot (clorofila_normal: media de 30 días en log10) como un AR(1) con rho ajustado con los días anteriores. Punto a 5 km o más de la costa (8 en NZ). Sin satélite en el Mediterráneo (el producto atlántico no lo cubre, como la capa)." },
    frente: { nombre: NOMBRES.frente, unidad: "km", metodo: "sst-frente", horizonte_dias: L.CONFIG_SIMULACIONES.horizonte.frente, dataset: fr?.dataset ?? null, max_km: L.CONFIG_SIMULACIONES.frente_max_km, descripcion: "Frente térmico de la capa 〰 Frentes calculado sobre la temperatura prevista de cada día; null = ninguno a menos de 50 km." },
    ...(region === "es" ? { claridad: { nombre: NOMBRES.claridad, metodo: "ordinal", horizonte_dias: L.CONFIG_SIMULACIONES.horizonte.claridad, clases: L.CLASES_CLARIDAD, descripcion: "Clase de la cámara (relativa a los 90 días del spot) con la última lectura, el oleaje, la lluvia, el viento hacia tierra y las nubes previstos. banda = probabilidad de cada clase." } } : {}),
  };
  return {
    v: 1, region, fecha: emision, generado_en: new Date().toISOString().slice(0, 19) + "Z", prueba: Boolean(prueba),
    etiqueta: "predicción",
    atribucion: ATRIBUCION_COPERNICUS,
    atribucion_extra: region === "es" ? ["Datos meteorológicos: MET Norway (CC BY 4.0) en la claridad"] : [],
    dois: [...dois].filter(Boolean).sort(),
    variables,
    omitidas: L.OMITIDAS,
    spots,
  };
}

// Sección de una región en EVALUACION.md (entre marcas, la otra no se toca).
export function actualizarMd(md, region, evaluacion, fecha) {
  const ini = `<!-- evaluacion:${region} -->`, fin = `<!-- /evaluacion:${region} -->`;
  const cuerpo = `${ini}\n## ${region === "es" ? "España y Portugal" : "Nueva Zelanda"} — evaluación del ${fecha}\n\n${L.tablaEvaluacion(region, evaluacion, NOMBRES)}\n${fin}`;
  if (md.includes(ini) && md.includes(fin)) return md.slice(0, md.indexOf(ini)) + cuerpo + md.slice(md.indexOf(fin) + fin.length);
  return `${md.trimEnd()}\n\n${cuerpo}\n`;
}

async function main() {
  const region = arg("--region", "es");
  const salidaDir = arg("--salida");
  const emision = arg("--hoy", new Date().toISOString().slice(0, 10));
  if (!["es", "nz"].includes(region) || !salidaDir) {
    console.log("::error::Uso: node simular.mjs --region es|nz --copernicus <json> --salida <dir>");
    process.exit(1);
  }
  const fallos = [];
  // Instantánea de mar
  const rutaMar = region === "nz" ? "mar/nz/spots.json" : "mar/spots.json";
  const mar = arg("--mar") ? JSON.parse(readFileSync(arg("--mar"), "utf8")) : await json(`${BASE}/${rutaMar}`, { obligatorio: true });
  const edadH = (Date.now() - Date.parse(mar?.generado_en || 0)) / 3600e3;
  const marVale = mar && /^copernicus/.test(mar.fuente || "") && edadH < 36;
  if (!marVale) fallos.push(`${rutaMar}: no es de Copernicus o tiene ${edadH.toFixed(0)} h`);
  const prueba = Boolean(mar?.prueba);
  // Copernicus (clorofila y frentes)
  const rutaCop = arg("--copernicus");
  const cop = rutaCop && existsSync(rutaCop) ? JSON.parse(readFileSync(rutaCop, "utf8")) : null;
  if (!cop) fallos.push("sin copernicus-<region>.json (clorofila y frentes)");
  // Climatología y agua diaria
  const slugs = (mar?.puntos || []).filter((p) => (p.tipo ?? "spot") === "spot").map((p) => p.id);
  const climas = new Map();
  await Promise.all(slugs.map(async (s) => { const c = await json(`${BASE}/climatologia-agua/${encodeURIComponent(s)}.json`); if (c && fuenteAguaComercial(c)) climas.set(s, c); }));
  const meses = (await Promise.all(mesesParaAviso(emision).map((m) => json(`${BASE}/agua-diaria/${region}/${m}.json`)))).filter(Boolean);
  const diarios = new Map(slugs.map((s) => [s, diariosDeMeses(meses, s)]));
  console.log(`Agua: ${slugs.length} spots, ${climas.size} con climatología, ${meses.length} meses de agua-diaria`);
  // Claridad (España)
  let modelo = null, lecturas = null, atmPorSpot = null;
  if (region === "es") {
    const rutaModelo = join(RAIZ, "datos-robots", "simulaciones", "modelo-claridad.json");
    modelo = existsSync(rutaModelo) ? JSON.parse(readFileSync(rutaModelo, "utf8")) : null;
    try {
      lecturas = L.lecturasPorSpot(await leerTurbidez({ desde: L.sumarDias(emision, -100) }));
    } catch (e) { fallos.push(`turbidez: ${e.message}`); }
    const inst = await json(`${BASE}/atmosfera/todos.json`);
    const desde = L.sumarDias(emision, -4);
    const pasados = new Map();
    for (let d = desde; d < emision; d = L.sumarDias(d, 1)) pasados.set(d, await json(`${BASE}/atmosfera/pasado/es/${d}-spots.json`));
    atmPorSpot = new Map(Object.keys(modelo?.ola_mediana || {}).map((s) => [s, atmosferaSpot(pasados, inst, s, desde, L.sumarDias(emision, 4))]));
  }
  const salida = construir({ region, emision, mar: marVale ? mar : null, climas, diarios, cop, modelo, lecturas, atmPorSpot, prueba });
  // Archivo de días anteriores
  const archivo = [];
  if (!process.argv.includes("--sin-archivo")) {
    for (let k = 1; k <= L.CONFIG_SIMULACIONES.dias_archivo; k++) {
      const f = await json(`${BASE}/simulaciones/${region}/${L.sumarDias(emision, -k)}.json`).catch(() => null);
      if (f?.spots && f.region === region && !f.prueba) archivo.push(f);
    }
  }
  archivo.push(salida);
  console.log(`Archivo: ${archivo.length - 1} días anteriores`);
  // Retrospectivas: clorofila con todo el satélite visto; claridad del entrenamiento.
  const obsArchivo = L.observadoDelArchivo(archivo);
  const seriesChl = new Map();
  for (const [slug, m] of obsArchivo) {
    const o = {};
    for (const [d, x] of m) if (x.clorofila > 0) o[d] = x.clorofila;
    // + toda la serie de hoy (el observado solo guarda 10 días)
    const v = cop?.clorofila?.spots?.[slug];
    if (v) cop.clorofila.fechas.forEach((d, i) => { if (v[i] > 0) o[d] = v[i]; });
    if (Object.keys(o).length) seriesChl.set(slug, L.serieLog(o));
  }
  const retraso = cop?.clorofila?.fechas?.length ? Math.max(0, Math.round((Date.parse(emision) - Date.parse(cop.clorofila.fechas.at(-1))) / 864e5)) : 2;
  const btChl = L.backtestClorofila(seriesChl, { retraso });
  const retroChl = { por_lead: Object.fromEntries(Object.entries(btChl).map(([l, p]) => [l, L.resumirPares(p)])) };
  const retroCla = modelo ? { por_lead: Object.fromEntries(Object.entries(modelo.por_lead || {}).map(([l, m]) => [l, m.backtest])) } : null;
  const evaluacion = {};
  for (const v of L.VARIABLES) {
    if (v === "claridad" && region !== "es") continue;
    evaluacion[v] = L.evaluarVariable(v, archivo, v === "clorofila" ? retroChl : v === "claridad" ? retroCla : null);
  }
  L.aplicarEvaluacion(salida, evaluacion);
  // Escribir
  const dir = join(salidaDir, "simulaciones", region);
  mkdirSync(dir, { recursive: true });
  const texto = JSON.stringify(salida);
  writeFileSync(join(dir, `${emision}.json`), texto);
  writeFileSync(join(dir, "ultimo.json"), texto);
  writeFileSync(join(dir, "evaluacion.json"), JSON.stringify({ v: 1, region, fecha: emision, generado_en: salida.generado_en, criterio: { min_pares: L.CONFIG_SIMULACIONES.min_pares, min_fechas: L.CONFIG_SIMULACIONES.min_fechas, t_min: L.CONFIG_SIMULACIONES.t_min }, evaluacion }));
  console.log(`Simulaciones ${region} ${emision}: ${Object.keys(salida.spots).length} spots, ${(texto.length / 1e3).toFixed(0)} kB`);
  for (const [v, ev] of Object.entries(evaluacion)) {
    const pub = Object.entries(ev.por_lead).filter(([, x]) => x.publicable).map(([l]) => l);
    console.log(`  ${v}: ${ev.tipo}; se publica en los días ${pub.length ? pub.join(", ") : "ninguno"}`);
  }
  // Ríos: foto del día de los caudales (para entrenar más adelante)
  const prev = await json(`${BASE}/prevision/${region}.json`).catch(() => null);
  if (prev?.caudales && typeof prev.caudales === "object") {
    const mes = emision.slice(0, 7);
    const anterior = (await json(`${BASE}/simulaciones/rios/${region}/${mes}.json`).catch(() => null)) || { v: 1, region, mes, dias: {} };
    const hoy = {};
    for (const [k, x] of Object.entries(prev.caudales)) {
      if (x && typeof x === "object" && Number.isFinite(Number(x.caudal))) hoy[k] = { caudal: Number(x.caudal), umbral_alto: Number.isFinite(Number(x.umbralAlto)) ? Number(x.umbralAlto) : null, base_m3s: Number(x.base_m3s) > 0 ? Number(x.base_m3s) : null, actualizado: x.actualizado ?? null };
    }
    anterior.dias = { ...(anterior.dias || {}), [emision]: hoy };
    mkdirSync(join(salidaDir, "simulaciones", "rios", region), { recursive: true });
    writeFileSync(join(salidaDir, "simulaciones", "rios", region, `${mes}.json`), JSON.stringify(anterior));
    console.log(`Ríos: ${Object.keys(hoy).length} caudales guardados en simulaciones/rios/${region}/${mes}.json`);
  }
  // EVALUACION.md
  const rutaMd = arg("--md");
  if (rutaMd && !prueba) {
    const md = existsSync(rutaMd) ? readFileSync(rutaMd, "utf8") : "# Evaluación de las simulaciones\n";
    writeFileSync(rutaMd, actualizarMd(md, region, evaluacion, emision));
  }
  if (fallos.length) {
    for (const f of fallos) console.log(`::error::${f}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
}
