// functions/_lib/algoritmo/modulos.js — marco común del algoritmo de
// Costaviva (2027-01-01, Mikel nombra un dueño del algoritmo entero: olas,
// viento, corrientes, marea, temperatura, turbidez, índice de pesca). Puro.
//
// Cada VARIABLE es un módulo con el mismo contrato:
//   id, variables (entradas que usa), salida (qué estima y en qué unidad)
//   predecir(estado, punto)  -> { valor, min, max, fiabilidad }   pata A: de fuera a la costa
//   invertir(observado, estado, punto) -> estado parcial           pata B: de la costa a fuera
//   verdad: de dónde sale la verdad del terreno (cámaras, boyas, usuarios)
//   benchmark / aprendizaje: robot y fichero donde se mide y se aprende
// y todos leen y escriben un ESTADO por punto y hora compartido (estadoPunto),
// para que un módulo nuevo (viento, corrientes…) se enchufe sin tocar los
// demás y se puedan medir RESIDUOS CRUZADOS entre variables (viento ↔ mar de
// viento, marea ↔ corriente y rotura, caudal del río ↔ turbidez).
// Hoy están la ola que rompe (etapa 1), el viento (viento.js) y la
// temperatura del agua (agua.js), 2027-01-01.
import { olaRompiente, VARIABLES_MODELO } from "../ola-rompiente.js";
import { MODULO_VIENTO } from "./viento.js";
import { MODULO_AGUA } from "./agua.js";

// Estado físico de un punto a una hora: lo que se sabe de fuera y de la costa.
export function estadoPunto({ punto, hora, ...campos }) {
  return {
    punto, hora,
    mar: { hs: null, periodo: null, dir: null, ...campos.mar },
    marea: campos.marea ?? null,
    viento: { velocidad: null, dir: null, ...campos.viento },
    corriente: { velocidad: null, dir: null, ...campos.corriente },
    agua: { temperatura: null, turbidez: null, ...campos.agua },
    rio: { caudal: null, ...campos.rio },
  };
}

// Inversión genérica por bisección de una salida monótona en una entrada.
export function invertirMonotona(f, objetivo, lo, hi, iter = 40) {
  let a = lo, b = hi;
  const fa = f(a), fb = f(b);
  if (!(Number.isFinite(fa) && Number.isFinite(fb)) || objetivo < Math.min(fa, fb) || objetivo > Math.max(fa, fb)) return null;
  const sube = fb >= fa;
  for (let i = 0; i < iter; i++) {
    const m = (a + b) / 2;
    if ((f(m) < objetivo) === sube) a = m; else b = m;
  }
  return (a + b) / 2;
}

export const MODULO_OLA = {
  id: "ola_rompiente",
  variables: VARIABLES_MODELO,
  salida: { nombre: "ola que rompe en la orilla", unidad: "m" },
  predecir(estado, { expo, par }) {
    const r = olaRompiente({ hs: estado.mar.hs, periodo: estado.mar.periodo, dir: estado.mar.dir, marea: estado.marea }, expo, par);
    return r && { valor: r.altura, min: r.min, max: r.max };
  },
  // Pata B: qué Hs de fuera haría falta para ver `observado` en la orilla
  // (mismo periodo, dirección y marea). null si ninguna lo explica (la
  // orilla está saturada por el fondo: la observación no informa de fuera).
  invertir(observado, estado, { expo, par }) {
    const f = (hs) => olaRompiente({ hs, periodo: estado.mar.periodo, dir: estado.mar.dir, marea: estado.marea }, expo, par)?.altura;
    const hs = invertirMonotona(f, observado, 0.01, 20);
    return hs === null ? null : { mar: { hs: +hs.toFixed(2) } };
  },
  verdad: ["lecturas ok de cámaras calibradas", "etiquetas de Mikel", "«🌊 Ola real que veo»", "etiquetas de Claude"],
  benchmark: "datos-robots/oleaje-reglas/BENCHMARK.md",
  aprendizaje: ".github/workflows/aprender-ola-rompiente.yml",
};

// Residuos cruzados entre módulos (se rellenan al enchufar cada variable).
export const RESIDUOS_CRUZADOS = [
  { entre: ["viento", "ola_rompiente"], que: "el mar de viento que explica el viento local frente a la parte corta del espectro" },
  { entre: ["marea", "corriente"], que: "la corriente de marea que predice la marea frente a la medida (radar HF)" },
  { entre: ["marea", "ola_rompiente"], que: "la rotura con marea alta y baja en el mismo mar" },
  { entre: ["rio", "turbidez"], que: "el caudal del río frente a la turbidez de la costa" },
];

export { MODULO_VIENTO, MODULO_AGUA };
export const MODULOS = { [MODULO_OLA.id]: MODULO_OLA, [MODULO_VIENTO.id]: MODULO_VIENTO, [MODULO_AGUA.id]: MODULO_AGUA };

// COMITÉ DE MÓDULOS (2027-01-01, Mikel: «deben llegar a un acuerdo; si no,
// entra el vicepresidente y, si no, el comité»). Cuando un residuo cruzado
// pasa de la incertidumbre, cada módulo implicado propone hipótesis (qué
// entrada, parámetro o fuente está mal) y se prueban TODAS sobre datos que
// no vieron: `evaluar(h)` devuelve el error fuera de muestra de cada módulo
// con la hipótesis aplicada ({ modulo: error }); `base` el de ahora.
// Acuerdo = la hipótesis que no empeora a ningún módulo y mejora la suma de
// errores relativos; si ninguna, se escala (nivel «vicepresidente»; si ya
// estaba ahí, «comité»). Sin IA: solo datos.
export const NIVELES_DESACUERDO = ["módulos", "vicepresidente", "comité"];
export function resolverDesacuerdo({ fecha, modulos, tema, hipotesis, evaluar, base, nivel = "módulos" }) {
  let mejor = null;
  for (const h of hipotesis || []) {
    const e = evaluar(h);
    if (!e) continue;
    const ok = modulos.every((m) => Number.isFinite(e[m]) && Number.isFinite(base[m]) && e[m] <= base[m]);
    const ganancia = modulos.reduce((s, m) => s + (base[m] - e[m]) / Math.max(base[m], 1e-6), 0);
    if (ok && ganancia > 0 && (!mejor || ganancia > mejor.ganancia)) mejor = { h, e, ganancia };
  }
  if (mejor) return { fecha, modulos, tema, nivel, acuerdo: { hipotesis: mejor.h.id, errores: mejor.e, ganancia: +mejor.ganancia.toFixed(3) }, estado: "acordado" };
  const siguiente = NIVELES_DESACUERDO[Math.min(NIVELES_DESACUERDO.indexOf(nivel) + 1, NIVELES_DESACUERDO.length - 1)];
  return { fecha, modulos, tema, nivel: siguiente, acuerdo: null, estado: "abierto" };
}
