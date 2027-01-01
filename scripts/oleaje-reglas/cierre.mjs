// scripts/oleaje-reglas/cierre.mjs — CIERRE BIDIRECCIONAL y razonamiento del
// algoritmo de la ola (2027-01-01, etapa 2; Mikel: «ambas dos patas (costa y
// boyas) deben atacarse mutuamente… una propiedad conmutativa»; «no quiero
// reglas sino secuencias lógicas que lleguen a conclusiones válidas»). Puro,
// sin IA.
//
// Para cada observación de la orilla (cámara, etiqueta o «Ola real que veo»):
//   pata A (fuera → costa): la física predice la orilla con su banda;
//   pata B (costa → fuera): se invierte la misma física: qué Hs de fuera haría
//     falta para ver lo que se vio (MODULO_OLA.invertir);
//   CIERRE: A→B→A vuelve a lo medido fuera (modelo y boya) dentro de su
//     incertidumbre, y B→A→B vuelve a lo visto. Si no cierra, se comparan
//     HIPÓTESIS (cuál de los eslabones falla) por su inconsistencia total
//     (suma de z², cada eslabón con su incertidumbre) más lo improbable que es
//     de partida (coste previo): modelo de fuera mal, boya mala, observación
//     mala (cámara con el encuadre o la espuma mal; etiqueta equivocada),
//     parámetro del tramo mal para esa dirección (solo si el error se repite
//     con el mismo signo), o el fondo acota menos de lo que creemos. Gana la
//     de menor inconsistencia; «explicada» si gana con margen, si no
//     «abierta». Nada es un umbral de valor: todo son incertidumbres que el
//     robot recalcula con los datos.
import { MODULO_OLA, estadoPunto } from "../../functions/_lib/algoritmo/modulos.js";
import { olaRompiente } from "../../functions/_lib/ola-rompiente.js";
import { sectorDir } from "../../functions/_lib/ola-rompiente.js";

// Incertidumbre (en log) de cada fuente de la orilla y de fuera. Punto de
// partida; el robot las re-estima con los residuos (reestimarSigmas).
export const SIGMA_OBS = { foto: 0.25, spot: 0.35, claude: 0.3, claude_baja: 0.45, camara: 0.5 };
export const SIGMA_FUERA = { modelo: 0.2, boya: 0.12 };
// Coste previo de cada hipótesis (cuánto cuesta creer que ese eslabón falla):
// una etiqueta de Mikel casi nunca, una lectura de cámara con facilidad.
export const PREVIO = { ninguna: 0, modelo_fuera: 1.5, boya: 2, observacion: { foto: 6, spot: 3, claude: 2.5, claude_baja: 1.5, camara: 1 }, parametro_tramo: 2, fondo: 2 };
export const Z_CIERRE = 1.5;
export const MARGEN_EXPLICADA = 2;
export const MIN_PERSISTENCIA = 8;

const ln = Math.log;
const z = (a, b, s) => (a > 0 && b > 0 ? ln(a / b) / s : 0);

// Persistencia por tramo × sector: fracción de residuos del mismo signo.
export function persistencia(filas) {
  const g = {};
  for (const f of filas) {
    if (!(f.pred > 0) || !(f.m.verdad > 0)) continue;
    const k = `${f.m.camara}|${sectorDir(f.m.dir)}`;
    const x = (g[k] ||= { n: 0, pos: 0, suma: 0 });
    const r = ln(f.pred / f.m.verdad);
    x.n++; if (r > 0) x.pos++; x.suma += r;
  }
  const out = {};
  for (const [k, x] of Object.entries(g)) out[k] = { n: x.n, mismoSigno: Math.max(x.pos, x.n - x.pos) / x.n, medio: x.suma / x.n };
  return out;
}

// Un caso: m (muestra de modelo.mjs), pred (pata A fuera de muestra), par y
// expo del tramo, pers (persistencia). Devuelve el razonamiento.
export function razonar(m, pred, { par, expo, pers = {} }) {
  const sObs = SIGMA_OBS[m.origen] ?? 0.4;
  const sA = Math.hypot(par?.sigma ?? 0.5, sObs);
  const estado = estadoPunto({ punto: m.camara, hora: m.dia, mar: { hs: m.hs, periodo: m.periodo, dir: m.dir }, marea: m.marea });
  const inv = MODULO_OLA.invertir(m.verdad, estado, { expo, par });
  const hsImp = inv?.mar?.hs ?? null;
  // Elasticidad de la orilla frente al mar de fuera (cuánto informa la orilla de fuera).
  const p1 = olaRompiente({ ...m, hs: m.hs * 1.1 }, expo, par)?.altura, p0 = olaRompiente(m, expo, par)?.altura;
  const elas = p1 > 0 && p0 > 0 ? Math.max(0.05, ln(p1 / p0) / ln(1.1)) : 1;
  const sB = sA / elas;
  const zA = z(pred, m.verdad, sA);
  const zBm = hsImp ? z(hsImp, m.hs, Math.hypot(sB, SIGMA_FUERA.modelo)) : null;
  const zBb = hsImp && m.hsBoya > 0 ? z(hsImp, m.hsBoya, Math.hypot(sB, SIGMA_FUERA.boya)) : null;
  const zMB = m.hsBoya > 0 ? z(m.hs, m.hsBoya, Math.hypot(SIGMA_FUERA.modelo, SIGMA_FUERA.boya)) : 0;
  const cierra = Math.abs(zA) <= Z_CIERRE && (zBb === null || Math.abs(zBb) <= Z_CIERRE);
  // Hipótesis: inconsistencia que queda si ese eslabón es el que falla.
  const H = [];
  H.push({ id: "ninguna", coste: zA ** 2 + zMB ** 2 });
  if (m.hsBoya > 0) {
    const pBoya = olaRompiente({ ...m, hs: m.hsBoya }, expo, par)?.altura;
    H.push({ id: "modelo_fuera", coste: PREVIO.modelo_fuera + z(pBoya, m.verdad, sA) ** 2 });
    H.push({ id: "boya", coste: PREVIO.boya + zA ** 2 });
  }
  H.push({ id: "observacion", coste: PREVIO.observacion[m.origen] ?? 3 });
  const ps = pers[`${m.camara}|${sectorDir(m.dir)}`];
  if (ps && ps.n >= MIN_PERSISTENCIA && ps.mismoSigno >= 0.7) H.push({ id: "parametro_tramo", coste: PREVIO.parametro_tramo + ((ln(pred / m.verdad) - ps.medio) / sA) ** 2 + zMB ** 2, sector: sectorDir(m.dir) });
  if (hsImp === null && m.verdad > pred) H.push({ id: "fondo", coste: PREVIO.fondo + zMB ** 2 });
  H.sort((a, b) => a.coste - b.coste);
  const [mejor, segunda] = H;
  const ninguna = H.find((h) => h.id === "ninguna");
  const explicada = !cierra && mejor.id !== "ninguna" && ninguna.coste - mejor.coste >= MARGEN_EXPLICADA && (!segunda || segunda.coste - mejor.coste >= 1);
  return {
    fecha: new Date(m.t).toISOString(), camara: m.camara, origen: m.origen,
    visto: +m.verdad.toFixed(2), previsto: +pred.toFixed(2), hsModelo: m.hs, hsBoya: m.hsBoya ?? null, hsNecesaria: hsImp,
    cierra, estado: cierra ? "cierra" : explicada ? "explicada" : "abierta",
    causa: cierra ? null : mejor.id, sector: mejor.sector ?? null,
    hipotesis: H.slice(0, 3).map((h) => ({ id: h.id, coste: +h.coste.toFixed(2) })),
  };
}

const coma = (v) => (v === null || v === undefined ? "—" : String(+(+v).toFixed(1)).replace(".", ","));
const CAUSA = {
  modelo_fuera: "el modelo de fuera se equivoca (la boya explica lo visto)",
  boya: "la boya no cuadra con el resto",
  observacion: "la observación de la orilla es la sospechosa",
  parametro_tramo: "al tramo le falta ajuste con mar de esa dirección (el error se repite)",
  fondo: "el fondo deja llegar más ola de la que creíamos",
  ninguna: "nada concluyente",
};
// Traza en palabras (cuadro de mando y resumen semanal).
export function traza(r) {
  const base = `${r.camara} ${r.fecha.slice(0, 16)}: visto ${coma(r.visto)} m, previsto ${coma(r.previsto)} m; fuera, modelo ${coma(r.hsModelo)} m y boya ${coma(r.hsBoya)} m; ${r.hsNecesaria === null ? (r.visto > r.previsto ? "lo visto pide más mar del que el fondo deja pasar" : "la orilla está saturada por el fondo: no informa de fuera") : `para ver lo visto harían falta ${coma(r.hsNecesaria)} m fuera`}.`;
  if (r.cierra) return `${base} Cierra.`;
  return `${base} ${r.estado === "explicada" ? "Conclusión" : "Sospecha (abierta)"}: ${CAUSA[r.causa]}${r.sector ? ` (mar del ${r.sector})` : ""}.`;
}

export function cierreDiario(casos) {
  const d = {};
  for (const r of casos) {
    const k = r.fecha.slice(0, 10);
    const x = (d[k] ||= { n: 0, cierran: 0, explicadas: 0, abiertas: 0 });
    x.n++; if (r.cierra) x.cierran++; else if (r.estado === "explicada") x.explicadas++; else x.abiertas++;
  }
  for (const x of Object.values(d)) x.pct = Math.round((100 * x.cierran) / x.n);
  return d;
}

// CORRECCIÓN AUTÓNOMA: de los casos explicados por «parametro_tramo», un
// factor por tramo y sector (encogido hacia 1 con las muestras), validado en
// dos mitades de días (se aprende en una, se mide en la otra, y al revés):
// solo se acepta si mejora en LAS DOS. Acotado para que no se desboque.
export const FACTOR_LIMITES = [0.6, 1.6];
export const ENCOGER_N = 10;
export function correccionesSector(filas) {
  const g = {};
  for (const f of filas) {
    if (!(f.pred > 0)) continue;
    (g[`${f.m.camara}|${sectorDir(f.m.dir)}`] ||= []).push(f);
  }
  const factor = (fs) => {
    const r = fs.map((f) => ln(f.m.verdad / f.pred)).sort((a, b) => a - b);
    const med = r[Math.floor(r.length / 2)];
    const k = fs.length / (fs.length + ENCOGER_N);
    return Math.min(FACTOR_LIMITES[1], Math.max(FACTOR_LIMITES[0], Math.exp(k * med)));
  };
  const mae = (fs, f) => fs.reduce((s, x) => s + x.m.peso * Math.abs(x.pred * f - x.m.verdad), 0) / fs.reduce((s, x) => s + x.m.peso, 0);
  const aplicadas = [], descartadas = [];
  for (const [k, fs] of Object.entries(g)) {
    if (fs.length < MIN_PERSISTENCIA) continue;
    const par = fs.filter((f) => Number(f.m.dia.slice(8, 10)) % 2 === 0), impar = fs.filter((f) => Number(f.m.dia.slice(8, 10)) % 2 === 1);
    if (par.length < 3 || impar.length < 3) continue;
    const fA = factor(par), fB = factor(impar);
    const mejoraA = mae(impar, fA) < mae(impar, 1), mejoraB = mae(par, fB) < mae(par, 1);
    const f = +factor(fs).toFixed(3);
    const [camara, sector] = k.split("|");
    const caso = { camara, sector, factor: f, n: fs.length, antes: +mae(fs, 1).toFixed(3), despues: +mae(fs, f).toFixed(3) };
    if (mejoraA && mejoraB && Math.abs(f - 1) >= 0.03) aplicadas.push(caso); else descartadas.push(caso);
  }
  return { aplicadas, descartadas };
}
