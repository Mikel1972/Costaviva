// scripts/oleaje-reglas/tamano.mjs — cuánto «crece» el algoritmo de la ola en
// la orilla, día a día (2027-01-01, cuadro de mando de Mikel: «cuánto es
// grande el algoritmo y cuántas variables contempla»). Puro salvo
// reglasFijasVigentes, que lee el código.
//
// Por día: variables de entrada del modelo físico, fuentes vivas que lo
// alimentan ese día, puntos de costa cubiertos, observaciones de verdad
// acumuladas, parámetros aprendidos y REGLAS FIJAS que siguen en el camino de
// la ola (objetivo 0). Las reglas fijas se detectan en el código: cada una
// tiene su patrón; cuando el patrón desaparece del fichero, deja de contar.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { VARIABLES_MODELO } from "../../functions/_lib/ola-rompiente.js";

export const REGLAS_FIJAS = [
  { id: "techo_por_tamano", camino: "coef", fichero: "functions/_lib/coef-costa.js", patron: "export function ordenarPorTamano", motivo: "un mar mayor nunca deja llegar más proporción a la orilla (coeficiente de costa)" },
  { id: "techo_fuera_calibracion", camino: "coef", fichero: "functions/_lib/coef-costa.js", patron: "export function techoOrillaSpot", motivo: "fuera de calibración, orilla ≤ mar abierto × coeficiente de mar mediano" },
  { id: "camaras_sin_techo", camino: "coef", fichero: "functions/_lib/coef-costa.js", patron: "CAMARAS_SIN_TECHO", motivo: "lista a mano de cámaras sin techo" },
  { id: "guarda_calibracion", camino: "coef", fichero: "functions/_lib/coef-costa.js", patron: "MARGEN_HS_CALIBRACION", motivo: "coeficiente solo hasta 1,2 × el mayor mar etiquetado" },
  { id: "cociente_camara_pocos_datos", camino: "coef", fichero: "functions/_lib/oleaje-camaras.js", patron: "COCIENTE_POCOS_DATOS", motivo: "lectura de cámara con pocos datos acotada a 0,6–1,6 × el modelo" },
  { id: "cociente_camara", camino: "coef", fichero: "functions/_lib/oleaje-camaras.js", patron: "COCIENTE_MAX", motivo: "lectura de cámara acotada a 0,25–3 × el modelo" },
  { id: "recorte_vecinos", camino: "coef", fichero: "functions/_lib/coherencia-vecinos.js", patron: "export function revisarVecinos", motivo: "un spot no puede pasar de sus vecinos más de un margen (se recorta)" },
  { id: "abrigo_estatico", camino: "coef", fichero: "functions/_lib/oleaje-costero.js", patron: "export const ABRIGO_SPOTS", motivo: "coeficientes de abrigo escritos a mano en puertos y bahías" },
  // Presentación, no predicción: el centro no cambia y la incertidumbre real
  // va en orillaBanda (Mikel 2026-11-20: «margen de 0,3 pero no más»). No cuenta.
  { id: "margen_rango", fichero: "functions/_lib/oleaje-costero.js", patron: "MARGEN_MAX_OLA_M", motivo: "rango enseñado estrechado a 0,3 m", presentacion: true },
];

// Una regla cuenta si sigue en el código y, si es del camino del coeficiente
// de costa (camino "coef"), si algún spot lo usa aún (spotsCoef > 0): los
// spots con la física no pasan por ellas (la cámara es contraste, el abrigo
// sale de la batimetría).
export function reglasFijasVigentes(raiz, { spotsCoef = Infinity } = {}) {
  return REGLAS_FIJAS.filter((r) => {
    if (r.presentacion) return false;
    if (r.camino === "coef" && !(spotsCoef > 0)) return false;
    const f = join(raiz, r.fichero);
    return existsSync(f) && readFileSync(f, "utf8").includes(r.patron);
  });
}
export const spotsConCoef = (datos) => Object.values(datos?.tramos || {}).filter((t) => t.usar === "coef").length;

// Antes del modelo físico la ola salía del coeficiente de costa (coef-costa.js:
// mar abierto, periodo y dirección; un coeficiente por cámara y tamaño de mar).
export const FECHA_MODELO_FISICO = "2027-01-01";
export const VARIABLES_COEF_COSTA = ["hs", "periodo", "dir"];
export const contarParametrosCoefCosta = (m) => Object.values(m?.camaras || {}).reduce((s, c) => s + Object.values(c.tamanos || {}).filter((t) => t?.n > 0).length, 0);
export const contarParametros = (datos) => (datos?.global ? 3 + Object.values(datos.tramos || {}).reduce((n, t) => n + 3 + Object.keys(t.sectores || {}).length, 0) : 0);

// historial: filas de espuma.jsonl; ms: muestras de verdad (modelo.mjs).
// pred: predicción fuera de muestra alineada con ms (error y acierto del día);
// pasadas: historial-benchmark.jsonl (correcciones aplicadas o descartadas).
// discrepancias_* y cierre_pct llegan con la etapa 2 (cierre costa↔boyas):
// null hasta entonces.
export function tamanoDiario(historial, ms, { puntos, parametros, parametrosAntes = 0, reglasFijas, desde = null, pred = null, pasadas = [], cierre = null }) {
  const porDia = new Map();
  const dia = (f) => String(f).slice(0, 10);
  for (const l of historial || []) {
    if (!l?.fecha) continue;
    const d = dia(l.fecha);
    const x = porDia.get(d) || { fuentes: new Set(), camaras: new Set() };
    if (l.marAbierto?.fuente) x.fuentes.add(`modelo:${l.marAbierto.fuente}`);
    if (l.boya?.id) x.fuentes.add(`boya:${l.boya.id}`);
    if (l.estado === "ok") x.fuentes.add(`camara:${l.camara}`);
    x.camaras.add(l.camara);
    porDia.set(d, x);
  }
  for (const m of ms || []) { const x = porDia.get(m.dia); if (x && m.origen !== "camara") x.fuentes.add(`etiqueta:${m.origen}`); }
  const dias = [...porDia.keys()].sort().filter((d) => !desde || d >= desde);
  const obsPorDia = new Map();
  for (const m of ms || []) obsPorDia.set(m.dia, (obsPorDia.get(m.dia) || 0) + 1);
  let acumulado = 0;
  const antes = [...obsPorDia.keys()].filter((d) => desde && d < desde);
  for (const d of antes) acumulado += obsPorDia.get(d);
  const camarasVistas = new Set();
  const errDia = new Map();
  (ms || []).forEach((m, i) => {
    if (!pred || m.origen === "camara" || !Number.isFinite(pred[i])) return;
    const x = errDia.get(m.dia) || { s: 0, w: 0, ok: 0, wg: 0 };
    const e = Math.abs(pred[i] - m.verdad);
    x.s += m.peso * e; x.w += m.peso;
    if (m.hs >= 3) { x.wg += m.peso; if (e <= 0.5) x.ok += m.peso; }
    errDia.set(m.dia, x);
  });
  const pasadasDia = (d, subido) => (pasadas || []).filter((p) => String(p.fecha).slice(0, 10) === d).reduce((n, p) => n + (p.correcciones ? (subido ? p.correcciones.aplicadas : p.correcciones.descartadas) : p.subido === subido ? 1 : 0), 0);
  return dias.map((d) => {
    acumulado += obsPorDia.get(d) || 0;
    for (const c of porDia.get(d).camaras) camarasVistas.add(c);
    const fisico = d >= FECHA_MODELO_FISICO;
    return {
      fecha: d,
      variables: fisico ? VARIABLES_MODELO.length : VARIABLES_COEF_COSTA.length,
      fuentes: porDia.get(d).fuentes.size + (fisico ? 1 : 0), // + la batimetría (GEBCO)
      puntos: fisico ? Math.max(puntos, camarasVistas.size) : camarasVistas.size,
      observaciones: acumulado,
      parametros: fisico ? parametros : parametrosAntes,
      reglas_fijas: reglasFijas,
      correcciones_aplicadas: pasadasDia(d, true),
      correcciones_descartadas: pasadasDia(d, false),
      discrepancias_explicadas: cierre?.[d]?.explicadas ?? null,
      discrepancias_abiertas: cierre?.[d]?.abiertas ?? null,
      cierre_pct: cierre?.[d]?.pct ?? null,
      error_medio_m: errDia.get(d)?.w ? +(errDia.get(d).s / errDia.get(d).w).toFixed(2) : null,
      acierto_temporal_pct: errDia.get(d)?.wg ? Math.round((100 * errDia.get(d).ok) / errDia.get(d).wg) : null,
    };
  });
}
