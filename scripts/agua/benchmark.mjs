// scripts/agua/benchmark.mjs — benchmark y fiabilidad del módulo de la
// TEMPERATURA DEL AGUA (2027-01-01, CAD). SIN IA, sin API de pago, sin
// Open-Meteo. Misma maquinaria que scripts/viento/benchmark.mjs:
//   - previsión: lo que Copernicus IBI dio cada mañana para las 24 h
//     siguientes en cada boya (archivo de la comparativa,
//     datos-robots/fuentes/pronosticos/, columna sst).
//   - verdad: el termómetro de las boyas de Puertos del Estado (marca 1),
//     con `observaciones` de comparar-boyas.mjs. Uso interno: aquí solo
//     errores agregados y sesgos aprendidos.
//   - fuera de muestra hacia delante: cada día D con lo aprendido de los días
//     ≤ D−2; «sin su boya» = cada boya con el sesgo global de las demás (lo
//     que tendría un spot de costa); campeón/aspirante en los últimos 7 días.
// Uso: node scripts/agua/benchmark.mjs [--obs portus.json] [--ahora ISO]
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { BOYAS } from "../../functions/prevision.js";
import { parsearBoya, observaciones } from "../fuentes/comparar-boyas.mjs";
import { leerArchivos } from "../viento/benchmark.mjs";
import { entrenarAgua, corregirAgua, metricasAgua, TOLERANCIA_C, DIAS_RECIENTES } from "../../functions/_lib/algoritmo/agua.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DIR = join(RAIZ, "datos-robots", "agua");
const HORA = 3600e3;
const DIA = 86400e3;
export const MIN_DIAS_ENTRENO = 7;
export const DIAS_ASPIRANTE = 7;
export const MIN_PUNTOS_DIA = 20;
const diaNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DIA);
const diaDe = (n) => new Date(n * DIA).toISOString().slice(0, 10);

export function paresAgua(archivos, obsPorBoya, ahora = Date.now()) {
  const pares = [];
  for (const a of archivos) {
    const cop = a.fuentes?.copernicus;
    if (!cop) continue;
    const desde = Date.parse(a.desde);
    for (const [codigo, s] of Object.entries(cop)) {
      const obs = obsPorBoya[codigo];
      if (!obs) continue;
      for (let k = 0; k < (a.horas || 24); k++) {
        const ms = desde + k * HORA;
        if (ms > ahora) break;
        const p = s.sst?.[k], o = obs.get(ms)?.sst;
        if (Number.isFinite(p) && Number.isFinite(o)) pares.push({ dia: a.dia, boya: codigo, k, p, o });
      }
    }
  }
  return pares;
}

export function haciaDelante(pares) {
  const dias = [...new Set(pares.map((q) => q.dia))].sort();
  const out = [];
  for (const d of dias) {
    const n = diaNum(d);
    const tr = pares.filter((q) => diaNum(q.dia) < n - 1);
    if (new Set(tr.map((q) => q.dia)).size < MIN_DIAS_ENTRENO) continue;
    const par = entrenarAgua(tr, { hasta: diaDe(n - 2) });
    if (!par) continue;
    for (const q of pares.filter((x) => x.dia === d)) out.push({ ...q, nuestro: corregirAgua(q.p, par, q.boya), sinBoya: corregirAgua(q.p, par, null) });
  }
  return out;
}

// «Sin su boya» hacia delante: la boya se quita del entreno.
export function sinSuBoya(pares) {
  const dias = [...new Set(pares.map((q) => q.dia))].sort();
  const e = [];
  for (const d of dias) {
    const n = diaNum(d);
    const tr = pares.filter((q) => diaNum(q.dia) < n - 1);
    if (new Set(tr.map((q) => q.dia)).size < MIN_DIAS_ENTRENO) continue;
    for (const c of new Set(pares.filter((q) => q.dia === d).map((q) => q.boya))) {
      const par = entrenarAgua(tr.filter((q) => q.boya !== c), { hasta: diaDe(n - 2) });
      if (!par) continue;
      for (const q of pares.filter((x) => x.dia === d && x.boya === c)) e.push(corregirAgua(q.p, par, null) - q.o);
    }
  }
  return metricasAgua(e);
}

export function fiabilidadDiaria(fuera) {
  const dias = [...new Set(fuera.map((q) => q.dia))].sort();
  const out = [];
  for (const d of dias) {
    let ventana = 1;
    let qs = fuera.filter((q) => q.dia === d);
    if (qs.length < MIN_PUNTOS_DIA) { ventana = 7; const n = diaNum(d); qs = fuera.filter((q) => diaNum(q.dia) > n - 7 && diaNum(q.dia) <= n); }
    if (!qs.length) continue;
    const nu = metricasAgua(qs.map((q) => q.nuestro - q.o));
    const tr = metricasAgua(qs.map((q) => q.p - q.o));
    out.push({ fecha: d, fiabilidad: nu.fiabilidad, fiabilidad_tradicional: tr.fiabilidad, mae_c: nu.mae, mae_tradicional_c: tr.mae, n: qs.length, ventana_dias: ventana });
  }
  return out;
}

export function decidirCampeon(pares, campeon) {
  const dias = [...new Set(pares.map((q) => q.dia))].sort();
  if (dias.length < MIN_DIAS_ENTRENO + DIAS_ASPIRANTE + 1) return { cambiar: false, motivo: "pocos días", aspirante: null, campeon: null };
  const primero = diaNum(dias[dias.length - DIAS_ASPIRANTE]);
  const te = pares.filter((q) => diaNum(q.dia) >= primero);
  const asp = entrenarAgua(pares.filter((q) => diaNum(q.dia) < primero - 1), { hasta: diaDe(primero - 2) });
  const mAsp = metricasAgua(te.map((q) => corregirAgua(q.p, asp, q.boya) - q.o));
  const mCam = campeon?.global ? metricasAgua(te.map((q) => corregirAgua(q.p, campeon, q.boya) - q.o)) : null;
  const cambiar = !!asp && (!mCam || mAsp.mae <= mCam.mae);
  return { cambiar, motivo: cambiar ? (mCam ? "el aspirante no es peor" : "primer campeón") : "el campeón acierta más", aspirante: mAsp, campeon: mCam };
}

const celda = (m) => (m.n ? `${m.fiabilidad} % · ${m.mae.toFixed(2)} · ${m.sesgo >= 0 ? "+" : ""}${m.sesgo.toFixed(2)}` : "—");

export function ejecutar({ archivos, obsPorBoya, ahora = new Date().toISOString(), campeon = null }) {
  const pares = paresAgua(archivos, obsPorBoya, Date.parse(ahora));
  const fuera = haciaDelante(pares);
  const sb = sinSuBoya(pares);
  const nu = metricasAgua(fuera.map((q) => q.nuestro - q.o));
  const tr = metricasAgua(fuera.map((q) => q.p - q.o));
  const porBoya = [...new Set(fuera.map((q) => q.boya))].sort((a, b) => Number(a) - Number(b)).map((c) => {
    const qs = fuera.filter((q) => q.boya === c);
    return { codigo: c, nombre: BOYAS.find((b) => String(b.codigo) === c)?.nombre || "", nuestro: metricasAgua(qs.map((q) => q.nuestro - q.o)), tradicional: metricasAgua(qs.map((q) => q.p - q.o)) };
  });
  const decision = decidirCampeon(pares, campeon);
  let nuevo = campeon;
  if (decision.cambiar) {
    const par = entrenarAgua(pares);
    if (par) nuevo = { version: ahora.slice(0, 10), ...par, anterior: campeon ? { version: campeon.version, global: campeon.global, boyas: campeon.boyas } : null };
  }
  const l = [];
  l.push("# Módulo de la temperatura del agua: benchmark", "");
  l.push(`Generado sin IA por \`scripts/agua/benchmark.mjs\` el ${ahora.slice(0, 16)}Z.`);
  l.push(`Verdad: termómetros de ${new Set(fuera.map((q) => q.boya)).size} boyas de Puertos del Estado (marca 1; uso interno, aquí solo errores agregados).`);
  l.push("Previsión: lo que Copernicus IBI dio cada mañana para las 24 h siguientes (archivo de la comparativa de fuentes).");
  l.push(`Corrección: sesgo por boya (últimos ${DIAS_RECIENTES} días → todo el archivo → global, encogidos). **Acierto** = error ≤ ${TOLERANCIA_C} °C. Celdas: fiabilidad · MAE (°C) · sesgo (previsto − medido).`, "");
  l.push(`## Fuera de muestra hacia delante (${fuera.length} horas-boya, ${new Set(fuera.map((q) => q.dia)).size} días; cada día con lo aprendido hasta 2 días antes)`, "");
  l.push("| Método | Fiabilidad · MAE · sesgo |", "|---|---|");
  l.push(`| **Costaviva** (sesgo de su boya) | ${celda(nu)} |`);
  l.push(`| Costaviva sin su boya (lo que tiene un punto de costa) | ${celda(sb)} |`);
  l.push(`| Copernicus IBI tal cual (tradicional) | ${celda(tr)} |`, "");
  l.push("## Por boya (hacia delante)", "", "| Boya | n | Costaviva | IBI tal cual |", "|---|---:|---|---|");
  for (const b of porBoya) l.push(`| ${b.codigo} ${b.nombre} | ${b.nuestro.n} | ${celda(b.nuestro)} | ${celda(b.tradicional)} |`);
  l.push("", "## Campeón y aspirante", "");
  l.push(decision.aspirante ? `Últimos ${DIAS_ASPIRANTE} días: aspirante MAE ${decision.aspirante.mae} °C (${decision.aspirante.fiabilidad} %), campeón ${decision.campeon ? `${decision.campeon.mae} °C (${decision.campeon.fiabilidad} %)` : "—"}. Decisión: ${decision.cambiar ? "**cambia**" : "se queda el campeón"} (${decision.motivo}).` : `Sin decisión: ${decision.motivo}.`);
  l.push("", "La app aún no usa la corrección (`parametros.json`).", "", "Fuentes: boyas de Puertos del Estado (uso interno de validación); Generated using E.U. Copernicus Marine Service Information (10.48670/moi-00027).");
  return { pares, fuera, sinBoya: sb, nuestro: nu, tradicional: tr, decision, parametros: nuevo, fiabilidad: fiabilidadDiaria(fuera), md: l.join("\n") + "\n" };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const ahora = arg("--ahora") || new Date().toISOString();
  const archivos = leerArchivos();
  if (!archivos.length) { console.log("Sin pronósticos archivados: nada que medir."); process.exit(0); }
  let obsPorBoya = {};
  if (arg("--obs")) obsPorBoya = Object.fromEntries(Object.entries(JSON.parse(readFileSync(arg("--obs"), "utf8"))).map(([c, d]) => [c, parsearBoya(d)]));
  else {
    const desde = Math.min(...archivos.map((a) => Date.parse(a.desde)));
    for (const b of BOYAS) { try { obsPorBoya[b.codigo] = await observaciones(b, desde, Date.parse(ahora)); } catch (e) { console.log(`Boya ${b.codigo}: ${e.message}`); } }
  }
  mkdirSync(DIR, { recursive: true });
  const fPar = join(DIR, "parametros.json");
  const campeon = existsSync(fPar) ? JSON.parse(readFileSync(fPar, "utf8")) : null;
  const r = ejecutar({ archivos, obsPorBoya, ahora, campeon });
  if (!r.fuera.length) { console.log(`Sin pares fuera de muestra (${r.pares.length} pares): no se escribe nada.`); process.exit(0); }
  writeFileSync(join(DIR, "BENCHMARK.md"), r.md);
  writeFileSync(join(DIR, "fiabilidad-diaria.json"), JSON.stringify(r.fiabilidad).replace(/\},\{/g, "},\n{") + "\n");
  if (r.parametros && r.decision.cambiar) writeFileSync(fPar, JSON.stringify(r.parametros, null, 1) + "\n");
  appendFileSync(join(DIR, "historial-benchmark.jsonl"), JSON.stringify({ fecha: ahora.slice(0, 10), n: r.nuestro.n, fiabilidad: r.nuestro.fiabilidad, mae_c: r.nuestro.mae, fiabilidad_tradicional: r.tradicional.fiabilidad, mae_tradicional_c: r.tradicional.mae, sin_su_boya_fiabilidad: r.sinBoya.fiabilidad, sin_su_boya_mae_c: r.sinBoya.mae, cambia_campeon: r.decision.cambiar, motivo: r.decision.motivo }) + "\n");
  console.log(r.md);
}
