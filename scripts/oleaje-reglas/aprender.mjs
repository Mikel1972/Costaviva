// scripts/oleaje-reglas/aprender.mjs — robot que aprende los parámetros del
// modelo físico de la ola que rompe y publica el BENCHMARK (sin IA, sin API de
// pago; aprender-ola-rompiente.yml).
//
// Lee el histórico del robot de las cámaras (datos-robots/oleaje-camaras/
// espuma.jsonl), las etiquetas de Claude (etiquetas-claude.jsonl) y, con
// SUPABASE_SERVICE_ROLE_KEY, las de Mikel sobre fotos y las «🌊 Ola real que
// veo» de los usuarios (oleaje_etiquetas; solo banda, fecha y cámara: nada de
// quién). Escribe:
//   functions/_lib/ola-rompiente-datos.js   parámetros por tramo (los usa /prevision)
//   datos-robots/oleaje-reglas/BENCHMARK.md  nosotros frente a las apps tradicionales
//   datos-robots/oleaje-reglas/historial-benchmark.jsonl  una línea por pasada
// Sin las etiquetas de Supabase no reescribe los parámetros (un solo dueño con
// todas las fuentes, trampa 22 de comun), salvo --forzar.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BANDAS_OLA, FUENTE_POR_SPOT, CAMARAS_OLEAJE } from "../../functions/_lib/oleaje-camaras.js";
import { coefOrillaSpot, techoOrillaSpot } from "../../functions/_lib/coef-costa.js";
import COEF_COSTA from "../../functions/_lib/coef-costa-datos.js";
import EXPOSICION from "../../functions/_lib/exposicion-costa-datos.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { olaRompiente, sectorDir } from "../../functions/_lib/ola-rompiente.js";
import { razonar, persistencia, cierreDiario, correccionesSector, traza } from "./cierre.mjs";
import { resolverDesacuerdo } from "../../functions/_lib/algoritmo/modulos.js";
import { spotsConCoef, tamanoDiario, reglasFijasVigentes, contarParametros, contarParametrosCoefCosta } from "./tamano.mjs";
import { muestras, ajustar, prediccionesCruzadas, benchmark, benchmarkMd, MARGEN_OK_M, fiabilidadDiaria, puntuarPrevision, previsionMd, ruidoVerdad, ruidoMd } from "./modelo.mjs";
import { tamanoMar } from "../../functions/_lib/coef-costa.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIR = join(RAIZ, "datos-robots", "oleaje-reglas");
const DIR_CAM = join(RAIZ, "datos-robots", "oleaje-camaras");
export const FICHERO_DATOS = join(RAIZ, "functions", "_lib", "ola-rompiente-datos.js");
const centroBanda = (id) => BANDAS_OLA.find((b) => b.id === id)?.centro ?? null;
export const expoDeMuestra = (m) => EXPOSICION[`camara:${m.camara}`] || null;

export function leerJsonl(f) {
  if (!existsSync(f)) return [];
  const out = [];
  for (const l of readFileSync(f, "utf8").split("\n")) { if (!l) continue; try { out.push(JSON.parse(l)); } catch { /* línea rota */ } }
  return out;
}

export function etiquetasClaude(lineas) {
  return (lineas || []).filter((e) => e.camara && e.banda && e.fecha)
    .map((e) => ({ origen: "claude", banda: e.banda, camara: e.camara, fecha: e.fecha, confianza: e.confianza }));
}

export function etiquetasDeSupabase(filas) {
  const out = [];
  for (const f of filas || []) {
    if (f.origen === "foto" && f.lectura?.camara) out.push({ origen: "foto", banda: f.banda, camara: f.lectura.camara, fecha: f.lectura.fecha });
    else if (f.origen === "spot") {
      const fuente = FUENTE_POR_SPOT[f.spot_slug];
      if (fuente?.propia) out.push({ origen: "spot", banda: f.banda, camara: fuente.camara, fecha: f.observado_en });
    }
  }
  return out;
}

export async function leerSupabase() {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!clave) return null;
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const url = "https://imncbmizxkorotpeisic.supabase.co/rest/v1/oleaje_etiquetas?select=origen,banda,spot_slug,observado_en,lectura:oleaje_camara_lecturas(camara,fecha)" +
      `&order=id.asc&limit=1000&offset=${desde}`;
    const r = await fetchConTiempo(url, { headers: { apikey: clave, authorization: `Bearer ${clave}` } }, TIEMPO.lote);
    if (!r.ok) throw new Error(`Supabase HTTP ${r.status}`);
    const p = await r.json();
    filas.push(...p);
    if (p.length < 1000) break;
  }
  return filas;
}

// Lo que enseñaba Costaviva hasta hoy: mar abierto × coeficiente de costa
// (con la guarda: techo o mar abierto fuera de calibración).
export function prediccionApp(m) {
  const spot = CAMARAS_OLEAJE[m.camara]?.spot || m.camara;
  const o = coefOrillaSpot(COEF_COSTA, spot, m.hs, m.periodo, m.dir);
  if (o && o.fiable !== false) return m.hs * o.coef;
  const techo = o ? techoOrillaSpot(COEF_COSTA, spot, m.dir) : null;
  return m.hs * (techo ?? 1);
}

// «Lo que ves en Windy/Windguru»: Hs de cada modelo externo a la hora de la
// muestra (indicio: solo se mide, nunca entra en la física).
export function hsExterna(serie, m) {
  const c = serie?.camaras?.[m.camara];
  if (!c?.t0 || !Array.isArray(c.hs)) return null;
  const k = Math.round((m.t - Date.parse(c.t0)) / 3600e3);
  const v = c.hs[k];
  return k >= 0 && Number.isFinite(v) ? v : null;
}

export function evaluar(ms, { externos = {} } = {}) {
  const metodos = {
    modelo: ms.map((m) => m.hsModelo ?? m.hs),
    boya: ms.map((m) => m.hsBoya),
    app: ms.map(prediccionApp),
    fisico: prediccionesCruzadas(ms, expoDeMuestra),
    sinCamara: prediccionesCruzadas(ms, expoDeMuestra, undefined, { soloGlobal: true }),
    ...Object.fromEntries(Object.entries(externos).map(([k, serie]) => [k, ms.map((m) => hsExterna(serie, m))])),
  };
  return { metodos, etiquetas: benchmark(ms, metodos, { solo: (m) => m.origen !== "camara" }), camaras: benchmark(ms, metodos, { solo: (m) => m.origen === "camara" }) };
}

// Fiabilidad (% de aciertos con error ≤ 0,5 m, fuera de muestra, por tamaño
// de mar) y qué camino gana en cada tramo (física o coeficiente de costa),
// medido con las etiquetas (si el tramo no tiene, con todo).
export const MIN_FIABILIDAD = 10;
export function anotarTramos(par, ms, metodos) {
  const acierto = (idx, pred = metodos.fisico) => {
    const out = {};
    for (const t of ["pequeno", "medio", "grande"]) {
      const f = idx.filter((i) => tamanoMar(ms[i].hs) === t && Number.isFinite(pred[i]));
      const w = f.reduce((s, i) => s + ms[i].peso, 0);
      if (f.length >= MIN_FIABILIDAD) out[t] = Math.round((100 * f.reduce((s, i) => s + (Math.abs(pred[i] - ms[i].verdad) <= MARGEN_OK_M ? ms[i].peso : 0), 0)) / w);
    }
    return out;
  };
  const todos = ms.map((_, i) => i);
  const etq = todos.filter((i) => ms[i].origen !== "camara");
  par.global.fiabilidad = acierto(etq.length ? etq : todos, metodos.sinCamara);
  for (const [c, p] of Object.entries(par.tramos)) {
    const deC = todos.filter((i) => ms[i].camara === c);
    const conEtq = deC.filter((i) => ms[i].origen !== "camara");
    const idx = conEtq.length >= 5 ? conEtq : deC;
    // Con pocos puntos de un tamaño de mar, la del global (la de un punto sin cámara).
    p.fiabilidad = { ...par.global.fiabilidad, ...acierto(idx) };
    const mae = (pred) => { let s = 0, w = 0; for (const i of idx) if (Number.isFinite(pred[i])) { s += ms[i].peso * Math.abs(pred[i] - ms[i].verdad); w += ms[i].peso; } return w ? s / w : Infinity; };
    p.usar = mae(metodos.fisico) <= mae(metodos.app) ? "fisico" : "coef";
  }
}

export const TOLERANCIA_EMPEORAR = 0.1;
const maeEtiquetas = (ms, pred) => {
  let s = 0, w = 0;
  ms.forEach((m, i) => { if (m.origen !== "camara" && Number.isFinite(pred[i])) { s += m.peso * Math.abs(pred[i] - m.verdad); w += m.peso; } });
  return w ? +(s / w).toFixed(3) : null;
};
// Los vigentes no se pueden medir fuera de muestra (ya vieron estos datos):
// se compara el error fuera de muestra de hoy con el de la última pasada que
// subió parámetros (mismo método, con menos datos).
export function decidirCambio(ms, predNuevo, historial) {
  const errorNuevo = maeEtiquetas(ms, predNuevo);
  const ultimo = [...(historial || [])].reverse().find((h) => h.subido && Number.isFinite(h.errorFisico));
  if (!ultimo || errorNuevo === null) return { cambiar: true, errorNuevo, errorVigente: ultimo?.errorFisico ?? null };
  return { cambiar: errorNuevo <= ultimo.errorFisico * (1 + TOLERANCIA_EMPEORAR), errorNuevo, errorVigente: ultimo.errorFisico };
}

// BUCLE AUTÓNOMO (etapa 2): cierre bidireccional de cada observación,
// hipótesis y correcciones por sector validadas en dos mitades; las que
// pasan se meten en los parámetros (par.tramos[c].sectores); los casos que
// nadie explica van al comité (desacuerdos.json).
export function bucleAutonomo(ms, pred, par, ahora = new Date().toISOString()) {
  const filas = ms.map((m, i) => ({ m, pred: pred[i] })).filter((f) => f.pred > 0);
  const pers = persistencia(filas.filter((f) => f.m.origen !== "camara"));
  const casos = filas.map((f) => razonar(f.m, f.pred, { par: par.tramos[f.m.camara] || par.global, expo: expoDeMuestra(f.m), pers }));
  const porDia = cierreDiario(casos);
  const correcciones = correccionesSector(filas.filter((f) => f.m.origen !== "camara"));
  for (const c of correcciones.aplicadas) {
    const t = par.tramos[c.camara];
    if (t) (t.sectores ||= {})[c.sector] = c.factor;
  }
  const predCorregida = ms.map((m, i) => (Number.isFinite(pred[i]) ? pred[i] * (par.tramos[m.camara]?.sectores?.[sectorDir(m.dir)] ?? 1) : pred[i]));
  // Comité: por cámara, si sus propias lecturas no cierran y la causa más
  // probable es la observación (visión) mientras las etiquetas sí cierran
  // con la física, los módulos «visión» y «ola_rompiente» no se ponen de
  // acuerdo: se prueba quitar peso a la cámara (mejora a la ola sin empeorar
  // a la visión, que ya no cuenta) y, si no hay hipótesis que mejore a los
  // dos, se escala.
  const desacuerdos = [];
  const porCam = {};
  for (const r of casos) (porCam[r.camara] ||= []).push(r);
  for (const [cam, rs] of Object.entries(porCam)) {
    const lect = rs.filter((r) => r.origen === "camara"), etq = rs.filter((r) => r.origen !== "camara");
    if (lect.length < MIN_CASOS_COMITE) continue;
    const sospechaCam = lect.filter((r) => r.causa === "observacion").length / lect.length;
    const cierranEtq = etq.length ? etq.filter((r) => r.cierra).length / etq.length : null;
    if (sospechaCam < 0.5) continue;
    const errV = lect.reduce((s, r) => s + Math.abs(r.visto - r.previsto), 0) / lect.length;
    const errO = etq.length ? etq.reduce((s, r) => s + Math.abs(r.visto - r.previsto), 0) / etq.length : null;
    desacuerdos.push(resolverDesacuerdo({
      fecha: ahora.slice(0, 10), modulos: ["vision", "ola_rompiente"],
      tema: `las lecturas de la cámara ${cam} no cierran con la física (${Math.round(sospechaCam * 100)} % apuntan a la imagen; las etiquetas cierran en un ${cierranEtq === null ? "—" : Math.round(cierranEtq * 100)} %)`,
      base: { vision: errV, ola_rompiente: errO ?? errV },
      hipotesis: [{ id: "recalibrar_camara_con_la_fisica" }],
      // Recalibrar la visión con la física no se puede probar aquí (otra
      // cadena, otro robot): sin evaluación no hay acuerdo y se escala.
      evaluar: () => null,
    }));
  }
  const n = casos.length, cierran = casos.filter((r) => r.cierra).length;
  const resumen = { n, cierre_pct: n ? Math.round((100 * cierran) / n) : null, explicadas: casos.filter((r) => r.estado === "explicada").length, abiertas: casos.filter((r) => r.estado === "abierta").length };
  const causas = casos.filter((r) => !r.cierra).reduce((a, r) => ((a[r.causa] = (a[r.causa] || 0) + 1), a), {});
  const md = ["## Cierre costa ↔ boyas (etapa 2)", "",
    `${resumen.cierre_pct ?? "—"} % de las ${n} observaciones cierran (la física de fuera a la orilla y la inversa de la orilla a fuera cuadran dentro de su incertidumbre). Sin cerrar: ${resumen.explicadas} explicadas, ${resumen.abiertas} abiertas.`,
    "", "Causas más probables de lo que no cierra: " + (Object.entries(causas).sort((a, b) => b[1] - a[1]).map(([c, k]) => `${c} ${k}`).join(", ") || "—") + ".",
    "", "Correcciones por sector aceptadas (mejoran en las dos mitades de días): " + (correcciones.aplicadas.map((c) => `${c.camara} ${c.sector} ×${String(c.factor).replace(".", ",")} (${String(c.antes).replace(".", ",")} → ${String(c.despues).replace(".", ",")} m, n=${c.n})`).join("; ") || "ninguna") + ".",
    `Descartadas: ${correcciones.descartadas.length}.`, "",
    `Desacuerdos para el comité: ${desacuerdos.length}.`, ""].join("\n");
  return { casos, porDia, correcciones, desacuerdos, resumen, md, predCorregida };
}
export const MIN_CASOS_COMITE = 8;

// RESUMEN.md (autoauditoría semanal): qué sabe, cuánto acierta, qué aprendió.
export function resumenSemanal({ ahora, bucle, reglas, tamano, ruido = null }) {
  const h = tamano || [];
  const pri = h[0], ult = h.at(-1);
  const L = [`# Autoauditoría semanal del algoritmo de la ola (${ahora.slice(0, 10)})`, "",
    "Sin IA. Lo escribe aprender-ola-rompiente.yml cada domingo.", "",
    `- Observaciones de verdad: ${ult?.n ?? "—"} (primera pasada: ${pri?.n ?? "—"}).`,
    `- Error fuera de muestra (etiquetas): ${ult?.errorFisico ?? "—"} m (primera pasada: ${pri?.errorFisico ?? "—"} m).`,
    `- Fiabilidad de un punto sin cámara (pequeño/mediano/grande): ${["pequeno", "medio", "grande"].map((t) => ult?.fiabilidadGlobal?.[t] ?? "—").join(" / ")} %.`,
    `- Acierto fuera de muestra (etiquetas): ${ult?.etiquetasFisico?.ok ?? "—"} % a ±0,5 m y ${ult?.etiquetasFisico?.ok03 ?? "—"} % a ±0,3 m (modelo tal cual: ${ult?.etiquetasModelo?.ok ?? "—"} % y ${ult?.etiquetasModelo?.ok03 ?? "—"} %).`,
    `- Ruido de la verdad: dos medidas de la misma orilla en ≤ 1 h coinciden a ±0,3 m el ${ruido?.camara_etiqueta?.ok03 ?? "—"} % (cámara-etiqueta) y el ${ruido?.camara_camara?.ok03 ?? "—"} % (cámara-cámara).`,
    `- Cierre costa ↔ boyas: ${bucle.resumen.cierre_pct ?? "—"} %; sin explicar: ${bucle.resumen.abiertas}.`,
    `- Aprendido esta semana: ${bucle.correcciones.aplicadas.length} correcciones por sector aceptadas, ${bucle.correcciones.descartadas.length} descartadas.`,
    `- Reglas fijas que quedan en el camino de la ola: ${reglas.length}${reglas.length ? ` (${reglas.map((r) => r.id).join(", ")})` : ""}.`,
    `- Desacuerdos escalados: ${bucle.desacuerdos.filter((d) => d.estado === "abierto").length}.`, "",
    "## Razonamientos recientes que no cierran", "",
    ...bucle.casos.filter((r) => !r.cierra).slice(-8).map((r) => `- ${traza(r)}`), ""];
  return L.join("\n");
}

// Todas las muestras (lecturas de cámara y etiquetas) con su mar de fuera.
export async function cargarMuestras() {
  const historial = leerJsonl(join(DIR_CAM, "espuma.jsonl"));
  let supa = null;
  try { supa = await leerSupabase(); } catch (e) { console.log(`::warning::Etiquetas de Supabase no disponibles: ${e.message}`); }
  const etq = [...etiquetasClaude(leerJsonl(join(DIR_CAM, "etiquetas-claude.jsonl"))), ...etiquetasDeSupabase(supa || [])];
  const ms = muestras(historial, etq, centroBanda, (id) => BANDAS_OLA.find((b) => b.id === id) || null);
  ms.conSupabase = !!supa;
  return ms;
}

async function main() {
  const ahora = new Date().toISOString();
  const ms = await cargarMuestras();
  const supa = ms.conSupabase;
  const historial = leerJsonl(join(DIR_CAM, "espuma.jsonl"));
  const nEtq = ms.filter((m) => m.origen !== "camara").length;
  const fWw3 = join(RAIZ, "datos-robots", "modelos-externos", "ww3-serie.json");
  const externos = existsSync(fWw3) ? { ww3: JSON.parse(readFileSync(fWw3, "utf8")) } : {};
  const { etiquetas, camaras, metodos } = evaluar(ms, { externos });
  const par = ajustar(ms, expoDeMuestra);
  anotarTramos(par, ms, metodos);
  const bucle = bucleAutonomo(ms, metodos.fisico, par, ahora);
  // Con las correcciones aceptadas se vuelve a decidir en cada tramo (física o
  // coeficiente) y su fiabilidad.
  anotarTramos(par, ms, { ...metodos, fisico: bucle.predCorregida });
  const dirP = join(DIR_CAM, "pronosticos");
  const pronosticos = existsSync(dirP) ? readdirSync(dirP).filter((n) => n.endsWith(".json")).map((n) => { try { return JSON.parse(readFileSync(join(dirP, n), "utf8")); } catch { return null; } }).filter(Boolean) : [];
  const ruido = ruidoVerdad(ms);
  const prevision = puntuarPrevision(pronosticos, ms, (m) => par.tramos[m.camara] || par.global, expoDeMuestra);
  const dirW = join(RAIZ, "datos-robots", "modelos-externos", "ww3-previsiones");
  const prevWw3 = existsSync(dirW) ? readdirSync(dirW).filter((n) => n.endsWith(".json")).map((n) => { try { return JSON.parse(readFileSync(join(dirW, n), "utf8")); } catch { return null; } }).filter(Boolean) : [];
  const previsionWw3 = puntuarPrevision(prevWw3, ms, (m) => par.tramos[m.camara] || par.global, expoDeMuestra);
  const md = [`# Benchmark de la ola en la orilla (${ahora.slice(0, 10)})`, "",
    "Robot aprender-ola-rompiente.yml, sin IA. «Costaviva física» se mide fuera de muestra (validación cruzada por días).",
    supa ? "" : "\n> Sin las etiquetas de Mikel ni de los usuarios (falta SUPABASE_SERVICE_ROLE_KEY): solo etiquetas de Claude y lecturas de cámara.\n",
    benchmarkMd("Contra las etiquetas (personas y Claude mirando la foto)", etiquetas, nEtq),
    benchmarkMd("Contra las lecturas de las cámaras calibradas", camaras, ms.length - nEtq, "Las lecturas de cámara se calibran en parte con la boya: sirven de control, no de verdad principal."),
    "## Parámetros aprendidos", "", `Global: K ${par.global.K}, hb ${par.global.hb} m, sigma ${par.global.sigma} (n=${par.global.n}).`, "",
    "| Tramo | K | hb (m) | sigma | n | días | fiabilidad (peq/med/gra) | se usa |", "|---|---|---|---|---|---|---|---|",
    ...Object.entries(par.tramos).sort().map(([c, p]) => `| ${c} | ${p.K} | ${p.hb} | ${p.sigma} | ${p.n} | ${p.dias} | ${["pequeno", "medio", "grande"].map((t) => p.fiabilidad?.[t] ?? "—").join(" / ")} % | ${p.usar === "fisico" ? "física" : "coeficiente de costa"} |`),
    "", `Fiabilidad global (puntos sin cámara): ${["pequeno", "medio", "grande"].map((t) => par.global.fiabilidad?.[t] ?? "—").join(" / ")} %.`, "",
    bucle.md, previsionMd(prevision), previsionMd(previsionWw3, "Previsión por plazo del modelo WW3 (GFS Wave, lo que ves en Windy/Windguru)", "WW3 tal cual", "Física con el mar de WW3"), ruidoMd(ruido)].join("\n");
  console.log(md);
  if (!supa && !process.argv.includes("--forzar")) return;
  // Guarda contra saltos (sin reglas de valor, solo de seguridad): los
  // parámetros nuevos (medidos fuera de muestra) no pueden ser más de un
  // TOLERANCIA_EMPEORAR peores que los vigentes sobre estos mismos datos (y
  // los vigentes juegan con ventaja: ya vieron parte de ellos).
  const historialB = leerJsonl(join(DIR, "historial-benchmark.jsonl"));
  const d = decidirCambio(ms, metodos.fisico, historialB);
  console.log(`\nÚltima subida: ${d.errorVigente ?? "—"} m · hoy (fuera de muestra): ${d.errorNuevo} m → ${d.cambiar ? "se suben los nuevos" : "se quedan los vigentes"}`);
  mkdirSync(DIR, { recursive: true });
  appendFileSync(join(DIR, "historial-benchmark.jsonl"), JSON.stringify({ fecha: ahora, n: ms.length, nEtiquetas: nEtq, errorFisico: d.errorNuevo, subido: d.cambiar, correcciones: { aplicadas: d.cambiar ? bucle.correcciones.aplicadas.length : 0, descartadas: bucle.correcciones.descartadas.length + (d.cambiar ? 0 : bucle.correcciones.aplicadas.length) }, cierre: bucle.resumen, prevision: Object.fromEntries(Object.entries(prevision).map(([k, r]) => [k, { fisico: r.fisico, tradicional: r.tradicional }])), fiabilidadGlobal: par.global.fiabilidad, etiquetasFisico: etiquetas.general.todas.fisico, etiquetasModelo: etiquetas.general.todas.modelo, ruido, etiquetas: etiquetas.general.todas, camaras: camaras.general.todas }) + "\n");
  writeFileSync(join(DIR, "BENCHMARK.md"), md);
  // Serie para el cuadro de mando (objetivo 90 %): desde el primer día con datos.
  writeFileSync(join(DIR, "fiabilidad-diaria.json"), JSON.stringify(fiabilidadDiaria(ms, metodos.fisico, metodos.modelo), null, 0).replace(/\},\{/g, "},\n{") + "\n");
  const datosVivos = d.cambiar ? { global: par.global, tramos: par.tramos } : existsSync(FICHERO_DATOS) ? (await import(`${FICHERO_DATOS}?t=${Date.now()}`)).default : null;
  const reglas = reglasFijasVigentes(RAIZ, { spotsCoef: spotsConCoef(datosVivos) });
  writeFileSync(join(DIR, "tamano-diario.json"), JSON.stringify(tamanoDiario(historial, ms, {
    puntos: Object.values(EXPOSICION).filter(Boolean).length, parametros: contarParametros(datosVivos),
    parametrosAntes: contarParametrosCoefCosta(COEF_COSTA), reglasFijas: reglas.length,
    pred: metodos.fisico, pasadas: leerJsonl(join(DIR, "historial-benchmark.jsonl")), cierre: bucle.porDia,
  })).replace(/\},\{/g, "},\n{") + "\n");
  console.log(`Reglas fijas en el camino de la ola: ${reglas.length} (${reglas.map((r) => r.id).join(", ")}).`);
  // Razonamiento de los últimos 14 días (solo números y cámaras) y desacuerdos.
  const desde14 = new Date(Date.parse(ahora) - 14 * 86400e3).toISOString();
  writeFileSync(join(DIR, "razonamiento.jsonl"), bucle.casos.filter((r) => r.fecha >= desde14).map((r) => JSON.stringify({ ...r, traza: traza(r) })).join("\n") + "\n");
  mkdirSync(join(RAIZ, "datos-robots", "algoritmo"), { recursive: true });
  writeFileSync(join(RAIZ, "datos-robots", "algoritmo", "desacuerdos.json"), JSON.stringify(bucle.desacuerdos, null, 1) + "\n");
  writeFileSync(join(DIR, "RESUMEN.md"), resumenSemanal({ ahora, md, bucle, reglas, ruido, tamano: leerJsonl(join(DIR, "historial-benchmark.jsonl")) }));
  if (!d.cambiar) { console.log("::warning::Los parámetros nuevos empeoran el error fuera de muestra: se quedan los vigentes."); return; }
  writeFileSync(FICHERO_DATOS, `// Generado por scripts/oleaje-reglas/aprender.mjs. No editar a mano.\nexport default ${JSON.stringify({ generado: ahora, global: par.global, tramos: par.tramos })};\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error("Fallo:", e.message); process.exit(1); });
}
