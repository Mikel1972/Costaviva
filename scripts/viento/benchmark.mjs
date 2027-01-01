// scripts/viento/benchmark.mjs — benchmark, fiabilidad y aprendizaje del
// módulo del VIENTO (2027-01-01, CAD). SIN IA, sin API de pago, sin
// Open-Meteo.
//
// Entradas:
//   - lo que MET Norway PREVIÓ (24 h) en cada boya, archivado cada mañana por
//     scripts/fuentes/comparar-boyas.mjs en datos-robots/fuentes/pronosticos/
//     (45 días guardados). Es el viento «tradicional»: el que enseñan las apps.
//   - lo que MIDIERON los anemómetros de las boyas de Puertos del Estado
//     (marca 1), con la misma lectura de comparar-boyas.mjs. Uso interno de
//     validación: aquí no se guarda ni se publica ningún dato de las boyas,
//     solo errores agregados y los parámetros aprendidos.
//
// Fuera de muestra de verdad («hacia delante»): cada día D se predice con
// lo aprendido de los días ≤ D−2 (nada de D ni de la víspera, cuyo archivo
// cubre horas de D). Así se calcula fiabilidad-diaria.json. Además, CV por
// días y «sin su boya» (lo que tendría un punto de costa sin boya).
//
// Campeón/aspirante: el aspirante se entrena sin los últimos 7 días (ni la
// víspera) y se mide en esos 7 días contra el campeón vigente (parametros.json);
// solo si no es peor, el aspirante reentrenado con todo pasa a campeón y el
// anterior se guarda en `anterior` (vuelta atrás).
//
// Uso: node scripts/viento/benchmark.mjs [--obs portus.json] [--ahora ISO]
//   --obs: respuestas de Portus guardadas ({codigo: [cabecera, filas]}) para
//   probar en local sin red.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { BOYAS } from "../../functions/prevision.js";
import { parsearBoya, observaciones } from "../fuentes/comparar-boyas.mjs";
import {
  entrenarViento, corregirViento, metricasViento, TOLERANCIA_MS, FACTOR_ALTURA_3M,
  K_BOYA, K_SECTOR,
} from "../../functions/_lib/algoritmo/viento.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIR_PRON = join(RAIZ, "datos-robots", "fuentes", "pronosticos");
export const DIR = join(RAIZ, "datos-robots", "viento");
const HORA = 3600e3;
const DIA = 86400e3;
export const MIN_DIAS_ENTRENO = 7;
export const DIAS_ASPIRANTE = 7;
export const MIN_PUNTOS_DIA = 20;

const diaNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DIA);

export function leerArchivos(dir = DIR_PRON) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().map((n) => {
    try { return { dia: n.slice(0, 10), ...JSON.parse(readFileSync(join(dir, n), "utf8")) }; } catch { return null; }
  }).filter(Boolean);
}

// obsPorBoya: { codigo: Map(ms -> { ws, wd, ... }) }
export function paresViento(archivos, obsPorBoya, ahora = Date.now()) {
  const pares = [];
  for (const a of archivos) {
    const met = a.fuentes?.metno;
    if (!met) continue;
    const desde = Date.parse(a.desde);
    for (const [codigo, s] of Object.entries(met)) {
      const obs = obsPorBoya[codigo];
      if (!obs) continue;
      for (let k = 0; k < (a.horas || 24); k++) {
        const ms = desde + k * HORA;
        if (ms > ahora) break;
        const p = s.ws?.[k], o3 = obs.get(ms)?.ws;
        if (!Number.isFinite(p) || !Number.isFinite(o3)) continue;
        // La boya mide a ~3 m; se sube a 10 m (perfil logarítmico), la altura
        // de todas las previsiones: así lo tradicional y lo nuestro se miden igual.
        pares.push({ dia: a.dia, boya: codigo, k, p, dir: s.wd?.[k] ?? null, o: o3 / FACTOR_ALTURA_3M });
      }
    }
  }
  return pares;
}

const erroresCon = (par, qs, conBoya = true) => qs.map((q) => corregirViento(q.p, q.dir, par, conBoya ? q.boya : null) - q.o);

// Cada día con su predicción fuera de muestra (entrenada con días ≤ D−2).
export function haciaDelante(pares) {
  const dias = [...new Set(pares.map((q) => q.dia))].sort();
  const out = [];
  for (const d of dias) {
    const n = diaNum(d);
    const tr = pares.filter((q) => diaNum(q.dia) < n - 1);
    if (new Set(tr.map((q) => q.dia)).size < MIN_DIAS_ENTRENO) continue;
    const par = entrenarViento(tr);
    if (!par) continue;
    for (const q of pares.filter((x) => x.dia === d)) {
      out.push({ ...q, nuestro: corregirViento(q.p, q.dir, par, q.boya), sinBoya: corregirViento(q.p, q.dir, par, null) });
    }
  }
  return out;
}

// CV por días (sin el día ni sus vecinos) y «sin su boya».
export function validacionCruzada(pares) {
  const dias = [...new Set(pares.map((q) => q.dia))];
  const e = [];
  for (const d of dias) {
    const n = diaNum(d);
    const par = entrenarViento(pares.filter((q) => Math.abs(diaNum(q.dia) - n) > 1));
    if (!par) continue;
    const te = pares.filter((q) => q.dia === d);
    e.push(...erroresCon(par, te));
  }
  const sinBoya = [];
  for (const c of new Set(pares.map((q) => q.boya))) {
    const par = entrenarViento(pares.filter((q) => q.boya !== c));
    if (!par) continue;
    sinBoya.push(...erroresCon(par, pares.filter((q) => q.boya === c), false));
  }
  return { cv: metricasViento(e), sinSuBoya: metricasViento(sinBoya) };
}

// Formato de datos-robots/oleaje-reglas/fiabilidad-diaria.json (mismo cuadro
// de mando): % de horas-boya con |error| ≤ TOLERANCIA_MS, nuestro fuera de
// muestra y el tradicional (MET Norway tal cual). Ventana de 7 días si el día
// tiene < MIN_PUNTOS_DIA.
export function fiabilidadDiaria(fuera) {
  const dias = [...new Set(fuera.map((q) => q.dia))].sort();
  const out = [];
  for (const d of dias) {
    let ventana = 1;
    let qs = fuera.filter((q) => q.dia === d);
    if (qs.length < MIN_PUNTOS_DIA) { ventana = 7; const n = diaNum(d); qs = fuera.filter((q) => diaNum(q.dia) > n - 7 && diaNum(q.dia) <= n); }
    if (!qs.length) continue;
    const nu = metricasViento(qs.map((q) => q.nuestro - q.o));
    const tr = metricasViento(qs.map((q) => q.p - q.o));
    out.push({ fecha: d, fiabilidad: nu.fiabilidad, fiabilidad_tradicional: tr.fiabilidad, mae_ms: nu.mae, mae_tradicional_ms: tr.mae, n: qs.length, ventana_dias: ventana });
  }
  return out;
}

// Campeón/aspirante sobre los últimos DIAS_ASPIRANTE días.
export function decidirCampeon(pares, campeon) {
  const dias = [...new Set(pares.map((q) => q.dia))].sort();
  if (dias.length < MIN_DIAS_ENTRENO + DIAS_ASPIRANTE + 1) return { cambiar: false, motivo: "pocos días", aspirante: null, campeon: null };
  const prueba = new Set(dias.slice(-DIAS_ASPIRANTE));
  const primero = diaNum(dias[dias.length - DIAS_ASPIRANTE]);
  const tr = pares.filter((q) => diaNum(q.dia) < primero - 1);
  const te = pares.filter((q) => prueba.has(q.dia));
  const asp = entrenarViento(tr);
  const mAsp = metricasViento(erroresCon(asp, te));
  const mCam = campeon?.global ? metricasViento(erroresCon(campeon, te)) : null;
  const cambiar = !!asp && (!mCam || mAsp.mae <= mCam.mae);
  return { cambiar, motivo: cambiar ? (mCam ? "el aspirante no es peor" : "primer campeón") : "el campeón acierta más", aspirante: mAsp, campeon: mCam };
}

export function porFuerza(fuera) {
  const tramos = [["< 5 m/s", 0, 5], ["5-10 m/s", 5, 10], ["≥ 10 m/s", 10, Infinity]];
  return tramos.map(([nombre, lo, hi]) => {
    const qs = fuera.filter((q) => q.o >= lo && q.o < hi);
    return { nombre, nuestro: metricasViento(qs.map((q) => q.nuestro - q.o)), tradicional: metricasViento(qs.map((q) => q.p - q.o)) };
  });
}

const celda = (m) => (m.n ? `${m.fiabilidad} % · ${m.mae.toFixed(2)} · ${m.sesgo >= 0 ? "+" : ""}${m.sesgo.toFixed(2)}` : "—");

export function benchmarkMd({ fuera, cv, fuerza, porBoya, decision, ahora }) {
  const nu = metricasViento(fuera.map((q) => q.nuestro - q.o), fuera.map((q) => q.o));
  const sb = metricasViento(fuera.map((q) => q.sinBoya - q.o), fuera.map((q) => q.o));
  const tr = metricasViento(fuera.map((q) => q.p - q.o), fuera.map((q) => q.o));
  const dias = new Set(fuera.map((q) => q.dia));
  const l = [];
  l.push("# Módulo del viento: benchmark");
  l.push("");
  l.push(`Generado sin IA por \`scripts/viento/benchmark.mjs\` el ${ahora.slice(0, 16)}Z.`);
  l.push(`Verdad: anemómetros de ${new Set(fuera.map((q) => q.boya)).size} boyas de Puertos del Estado (marca 1; uso interno, aquí solo errores agregados).`);
  l.push(`Previsión: lo que MET Norway dijo cada mañana para las 24 h siguientes (archivo de la comparativa de fuentes).`);
  l.push("Todo a 10 m: la medida de la boya (~3 m) se sube a 10 m con el perfil logarítmico (mar abierto, z0 = 0,0002 m), la altura a la que dan el viento todas las previsiones.");
  l.push(`**Acierto** = error ≤ ${TOLERANCIA_MS} m/s (≈ 4 nudos). Celdas: fiabilidad · MAE (m/s) · sesgo (previsto − medido).`);
  l.push("");
  l.push(`## Fuera de muestra hacia delante (${fuera.length} horas-boya, ${dias.size} días; cada día con lo aprendido hasta 2 días antes)`);
  l.push("");
  l.push("| Método | Fiabilidad · MAE · sesgo | Con viento ≥ 10 m/s |");
  l.push("|---|---|---|");
  const fu = (m) => (m.fuerte_n ? `${m.fiabilidad_fuerte} % (${m.fuerte_n})` : "—");
  l.push(`| **Costaviva** (por boya y sector) | ${celda(nu)} | ${fu(nu)} |`);
  l.push(`| Costaviva sin su boya (lo que tiene un punto de costa) | ${celda(sb)} | ${fu(sb)} |`);
  l.push(`| MET Norway tal cual (tradicional: lo que enseñan las apps) | ${celda(tr)} | ${fu(tr)} |`);
  l.push("");
  l.push(`Validación cruzada por días (todo el archivo): ${celda(cv.cv)}. Sin su boya (cada boya aprendida solo con las demás, recta global): ${celda(cv.sinSuBoya)}.`);
  l.push("");
  l.push("## Por fuerza del viento medido (hacia delante)");
  l.push("");
  l.push("| Medido | n | Costaviva | MET tal cual |");
  l.push("|---|---:|---|---|");
  for (const f of fuerza) l.push(`| ${f.nombre} | ${f.nuestro.n} | ${celda(f.nuestro)} | ${celda(f.tradicional)} |`);
  l.push("");
  l.push("## Por boya (hacia delante)");
  l.push("");
  l.push("| Boya | n | Costaviva | MET tal cual |");
  l.push("|---|---:|---|---|");
  for (const b of porBoya) l.push(`| ${b.codigo} ${b.nombre} | ${b.nuestro.n} | ${celda(b.nuestro)} | ${celda(b.tradicional)} |`);
  l.push("");
  l.push("## Campeón y aspirante");
  l.push("");
  if (decision.aspirante) l.push(`Últimos ${DIAS_ASPIRANTE} días: aspirante MAE ${decision.aspirante.mae} m/s (${decision.aspirante.fiabilidad} %), campeón ${decision.campeon ? `${decision.campeon.mae} m/s (${decision.campeon.fiabilidad} %)` : "—"}. Decisión: ${decision.cambiar ? "**cambia**" : "se queda el campeón"} (${decision.motivo}).`);
  else l.push(`Sin decisión: ${decision.motivo}.`);
  l.push("");
  l.push(`Parámetros: recta por boya encogida hacia la global con n/(n+${K_BOYA}) y factor por sector de 45° encogido hacia 1 con n/(n+${K_SECTOR}) (\`parametros.json\`). /prevision los usa desde \`functions/_lib/viento-datos.js\` (España y Portugal): recta global en la costa, la de la boya a ≤ 10 km.`);
  l.push("");
  l.push("Fuentes: boyas de Puertos del Estado (uso interno de validación); MET Norway (CC BY 4.0).");
  return l.join("\n") + "\n";
}

export function ejecutar({ archivos, obsPorBoya, ahora = new Date().toISOString(), campeon = null }) {
  const pares = paresViento(archivos, obsPorBoya, Date.parse(ahora));
  const fuera = haciaDelante(pares);
  const cv = validacionCruzada(pares);
  const porBoya = [...new Set(fuera.map((q) => q.boya))].sort((a, b) => Number(a) - Number(b)).map((c) => {
    const qs = fuera.filter((q) => q.boya === c);
    return { codigo: c, nombre: BOYAS.find((b) => String(b.codigo) === c)?.nombre || "", nuestro: metricasViento(qs.map((q) => q.nuestro - q.o)), tradicional: metricasViento(qs.map((q) => q.p - q.o)) };
  });
  const decision = decidirCampeon(pares, campeon);
  let nuevo = campeon;
  if (decision.cambiar) {
    const par = entrenarViento(pares);
    if (par) nuevo = { version: ahora.slice(0, 10), ...par, anterior: campeon ? { version: campeon.version, global: campeon.global, boyas: campeon.boyas } : null };
  }
  return { pares, fuera, cv, porBoya, decision, parametros: nuevo, fiabilidad: fiabilidadDiaria(fuera), md: benchmarkMd({ fuera, cv, fuerza: porFuerza(fuera), porBoya, decision, ahora }) };
}

export const FICHERO_DATOS = join(RAIZ, "functions", "_lib", "viento-datos.js");
const CABECERA_DATOS = "// Generado por scripts/viento/benchmark.mjs (módulo del viento). No editar a mano.\nexport default ";
export const MIN_PUNTOS_FIAB_BOYA = 200;

// Campeón + fiabilidad fuera de muestra: «global» = sin su boya (lo que tiene
// un spot de costa), por boya = hacia delante en esa boya.
export function datosParaApp(campeon, r) {
  if (!campeon?.global || !Number.isFinite(r?.cv?.sinSuBoya?.fiabilidad)) return null;
  const boyas = {};
  for (const [c, pb] of Object.entries(campeon.boyas || {})) boyas[c] = { a: pb.a, b: pb.b, n: pb.n, sectores: pb.sectores };
  const fb = {};
  for (const b of r.porBoya || []) if (b.nuestro.n >= MIN_PUNTOS_FIAB_BOYA) fb[b.codigo] = b.nuestro.fiabilidad;
  return { version: campeon.version, tolerancia_ms: TOLERANCIA_MS, global: campeon.global, boyas, fiabilidad: { global: r.cv.sinSuBoya.fiabilidad, boyas: fb } };
}

function obsDesdeFichero(f) {
  const crudo = JSON.parse(readFileSync(f, "utf8"));
  return Object.fromEntries(Object.entries(crudo).map(([c, d]) => [c, parsearBoya(d)]));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const ahora = arg("--ahora") || new Date().toISOString();
  const archivos = leerArchivos();
  if (!archivos.length) { console.log("Sin pronósticos archivados: nada que medir."); process.exit(0); }
  let obsPorBoya;
  if (arg("--obs")) obsPorBoya = obsDesdeFichero(arg("--obs"));
  else {
    obsPorBoya = {};
    const desde = Math.min(...archivos.map((a) => Date.parse(a.desde)));
    for (const b of BOYAS) {
      try { obsPorBoya[b.codigo] = await observaciones(b, desde, Date.parse(ahora)); } catch (e) { console.log(`Boya ${b.codigo}: ${e.message}`); }
    }
  }
  mkdirSync(DIR, { recursive: true });
  const fPar = join(DIR, "parametros.json");
  const campeon = existsSync(fPar) ? JSON.parse(readFileSync(fPar, "utf8")) : null;
  const r = ejecutar({ archivos, obsPorBoya, ahora, campeon });
  if (!r.fuera.length) { console.log(`Sin pares fuera de muestra (${r.pares.length} pares): no se escribe nada.`); process.exit(0); }
  writeFileSync(join(DIR, "BENCHMARK.md"), r.md);
  writeFileSync(join(DIR, "fiabilidad-diaria.json"), JSON.stringify(r.fiabilidad).replace(/\},\{/g, "},\n{") + "\n");
  if (r.parametros && r.decision.cambiar) writeFileSync(fPar, JSON.stringify(r.parametros, null, 1) + "\n");
  // Lo que lee /prevision: el campeón (no el aspirante) y su fiabilidad.
  const datosApp = datosParaApp(r.parametros, r);
  if (datosApp) {
    const txt = CABECERA_DATOS + JSON.stringify(datosApp, null, 1) + ";\n";
    const previo = existsSync(FICHERO_DATOS) ? readFileSync(FICHERO_DATOS, "utf8") : "";
    if (txt !== previo) writeFileSync(FICHERO_DATOS, txt);
  }
  const nu = metricasViento(r.fuera.map((q) => q.nuestro - q.o));
  const tr = metricasViento(r.fuera.map((q) => q.p - q.o));
  appendFileSync(join(DIR, "historial-benchmark.jsonl"), JSON.stringify({ fecha: ahora.slice(0, 10), altura_m: 10, n: nu.n, fiabilidad: nu.fiabilidad, mae_ms: nu.mae, fiabilidad_tradicional: tr.fiabilidad, mae_tradicional_ms: tr.mae, cv_mae_ms: r.cv.cv.mae, sin_su_boya_mae_ms: r.cv.sinSuBoya.mae, cambia_campeon: r.decision.cambiar, motivo: r.decision.motivo }) + "\n");
  console.log(r.md);
}

