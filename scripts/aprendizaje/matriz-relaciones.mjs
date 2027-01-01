// scripts/aprendizaje/matriz-relaciones.mjs
//
// «Lo que va encontrando el robot» (2026-12-04, Mikel: «que un robot/agente
// busque permanentemente una relación»). Cada noche, SIN IA, después de
// matriz.mjs (mismo workflow, matriz-momentos.yml): busca relaciones por
// especie, modalidad y estación entre las condiciones de las capturas y dos
// referencias:
//   (a) ESFUERZO: los intentos sin captura en que se buscaba esa especie
//       (salidas sin nada y capturas de otra especie; nunca los de objetivo
//       «desconocido»: no son intentos fallidos de nada). Prueba exacta de
//       Fisher (dos colas).
//   (b) LÍNEA BASE: todas las horas de las series de esos spots en esos
//       meses (todos los años guardados). Prueba binomial exacta (dos colas)
//       frente a la proporción de horas que cumplen la condición.
// Rasgos simples (marea subiendo, noche, luna nueva, mareas vivas, presión
// bajando, tramos de ola y viento, lluvia de 72 h, nubes, agua frente a lo
// normal, turbidez, caudal, días tras un temporal) y pares de rasgos de
// variables distintas (marea subiendo + noche...). Todas las pruebas de la
// noche se corrigen juntas por comparaciones múltiples (Benjamini-Hochberg).
//
// Dónde se guarda: tabla PRIVADA matriz_relaciones (migración
// 20261205090000_matriz_relaciones.sql), igual de cerrada que
// matriz_momentos: la lee el admin con admin_matriz_relaciones() (es_admin()).
// NO va al repo (público): una relación puede ser el caso de una sola
// persona. A la rutina semanal solo llega un resumen anónimo
// (relacionesPublicables, en matriz-exportar.mjs) con los mínimos de
// privacidad. Este script no imprime nada de nadie: solo recuentos.
//
// Test: test/matriz-relaciones.test.js.

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buscoEspecie } from "../../assets/js/objetivo-salida.js";
import { faseLunar, solDelDia } from "../../assets/js/ventana-actividad.js";
import { coeficienteMareaAstronomico } from "../../assets/js/reglas-expertas.js";
import { msDeEtiqueta } from "../../assets/js/regiones.js";
import { extremosMarea, solAUmbral, enlaceLinea } from "../../assets/js/linea-tiempo.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const CONFIG_RELACIONES = {
  min_capturas: 5,        // capturas del grupo para probar nada
  min_k_par: 3,           // capturas que cumplen un par para probarlo
  max_guardadas: 500,     // las más fuertes que se guardan cada noche
  fiable: { alta: { q: 0.01, n: 30, personas: 5, ref: 30 }, media: { q: 0.05, n: 15, personas: 3, ref: 15 } },
};

const ESTACION = (mes) => (mes === 12 || mes <= 2 ? "invierno" : mes <= 5 ? "primavera" : mes <= 8 ? "verano" : "otoño");
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const num = (x) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : Number(x));
const esCaptura = (f) => f.tipo === "captura" || f.tipo === "observada";

// ---------------------------------------------------------------------------
// Variables comunes (de una fila de la matriz o de una hora de la serie)
// ---------------------------------------------------------------------------
export function variablesDeFila(f) {
  const d = f.datos || {};
  const m = d.momento || {}, a = m.astro || {}, ma = m.marea || {};
  return {
    marea: ma.tendencia || null,
    repunte: ma.horas_desde_extremo === undefined && ma.horas_a_extremo === undefined ? null
      : (num(ma.horas_desde_extremo) !== null && ma.horas_desde_extremo <= 1) || (num(ma.horas_a_extremo) !== null && ma.horas_a_extremo <= 1),
    sol: a.sol_momento || null,
    luna_f: num(a.luna_fraccion), coef: num(a.coeficiente), presion3h: num(m.presion_cambio_3h),
    ola: num(m.ola_m), viento: num(m.viento_kmh), lluvia72: num(d.antes?.["72h"]?.lluvia_mm), nubes: num(m.nubes_pct),
    agua_anom: num(d.anomalia?.agua_c), turbidez: m.turbidez?.etiqueta || null, caudal: m.rio?.nivel || null, temporal: num(d.dias_desde_temporal),
  };
}

// horas: serie de un mes (serieDeMeses); lugar: { lat, lon, zona }.
export function variablesDeHoras(horas, { lat, lon, zona }) {
  const nivel = horas.map((h) => num(h.nivelMar));
  const ext = extremosMarea(nivel);
  const cerca = new Uint8Array(horas.length);
  for (const e of ext) for (let k = e.i - 1; k <= e.i + 1; k++) if (k >= 0 && k < cerca.length) cerca[k] = 1;
  const porDia = new Map();
  const out = [];
  for (let i = 0; i < horas.length; i++) {
    const h = horas[i];
    const fecha = h.hora.slice(0, 10);
    if (!porDia.has(fecha)) {
      const ms12 = msDeEtiqueta(`${fecha}T12:00`, zona);
      const media = ms12 - 12 * 3600e3;
      const sol = solDelDia(fecha, lat, lon), n = solAUmbral(fecha, lat, lon, -12);
      const enH = (ms) => (Number.isFinite(ms) ? (ms - media) / 3600e3 : null);
      porDia.set(fecha, { am: enH(sol?.amanecer), an: enH(sol?.anochecer), al: enH(n?.sube), oc: enH(n?.baja), luna: faseLunar(ms12).fraccion, coef: coeficienteMareaAstronomico(ms12) });
    }
    const d = porDia.get(fecha);
    const x = Number(h.hora.slice(11, 13)) + 0.5;
    const sol = d.am === null ? null : x > d.am && x < d.an ? "dia" : (d.al !== null && x > d.al && x < d.oc) ? "crepusculo" : "noche";
    let lluvia = 0, c = 0;
    for (let k = Math.max(0, i - 72); k < i; k++) if (num(horas[k].lluvia) !== null) { lluvia += horas[k].lluvia; c++; }
    out.push({
      marea: nivel[i] !== null && nivel[i + 1] !== null && nivel[i + 1] !== undefined ? (nivel[i + 1] > nivel[i] ? "subiendo" : "bajando") : null,
      repunte: nivel[i] === null ? null : !!cerca[i],
      sol, luna_f: d.luna, coef: d.coef,
      presion3h: num(h.presion) !== null && num(horas[i - 3]?.presion) !== null ? h.presion - horas[i - 3].presion : null,
      ola: num(h.ola), viento: num(h.viento), lluvia72: c >= 72 * 0.6 ? lluvia : null, nubes: num(h.nubes),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rasgos: categorías de cada variable. base: se puede medir en las horas de
// la serie (si no, solo se compara con el esfuerzo).
// ---------------------------------------------------------------------------
const tramo = (v, a, b) => v !== null && v !== undefined && (a === null || v >= a) && (b === null || v < b);
const def = (variable, id, texto, f, base = true) => ({ variable, id, texto, f, base });
const LUNA = (x, fase) => {
  if (x === null) return null;
  const g = x < 0.125 || x >= 0.875 ? "nueva" : x < 0.375 ? "creciente" : x < 0.625 ? "llena" : "menguante";
  return g === fase;
};
const cat = (k, valor) => (v) => (v[k] === null || v[k] === undefined ? null : v[k] === valor);
const rango = (k, a, b) => (v) => (v[k] === null || v[k] === undefined ? null : tramo(v[k], a, b));
export const RASGOS = [
  def("marea", "marea_subiendo", "con marea subiendo", cat("marea", "subiendo")),
  def("marea", "marea_bajando", "con marea bajando", cat("marea", "bajando")),
  def("repunte", "repunte", "en el repunte (±1 h de pleamar o bajamar)", (v) => (v.repunte === null || v.repunte === undefined ? null : v.repunte)),
  def("sol", "dia", "de día", cat("sol", "dia")),
  def("sol", "crepusculo", "al amanecer o al anochecer", cat("sol", "crepusculo")),
  def("sol", "noche", "de noche", cat("sol", "noche")),
  ...["nueva", "creciente", "llena", "menguante"].map((g) => def("luna", `luna_${g}`, `con luna ${g}`, (v) => LUNA(v.luna_f ?? null, g))),
  def("coef", "mareas_vivas", "con mareas vivas (coeficiente ≥ 80)", rango("coef", 80, null)),
  def("coef", "mareas_medias", "con coeficiente de 60 a 80", rango("coef", 60, 80)),
  def("coef", "mareas_muertas", "con mareas muertas (coeficiente < 60)", rango("coef", null, 60)),
  def("presion", "presion_bajando", "con la presión bajando (≥ 1 hPa en 3 h)", rango("presion3h", null, -0.99)),
  def("presion", "presion_estable", "con la presión estable", rango("presion3h", -0.99, 1)),
  def("presion", "presion_subiendo", "con la presión subiendo (≥ 1 hPa en 3 h)", rango("presion3h", 1, null)),
  def("ola", "ola_calma", "con el mar en calma (ola < 0,5 m)", rango("ola", null, 0.5)),
  def("ola", "ola_poca", "con ola de 0,5 a 1,25 m", rango("ola", 0.5, 1.25)),
  def("ola", "ola_media", "con ola de 1,25 a 2,5 m", rango("ola", 1.25, 2.5)),
  def("ola", "ola_grande", "con ola de más de 2,5 m", rango("ola", 2.5, null)),
  def("viento", "viento_flojo", "con viento flojo (< 10 km/h)", rango("viento", null, 10)),
  def("viento", "viento_moderado", "con viento de 10 a 25 km/h", rango("viento", 10, 25)),
  def("viento", "viento_fuerte", "con viento de más de 25 km/h", rango("viento", 25, null)),
  def("lluvia", "lluvia_72h", "después de llover (≥ 5 mm en 72 h)", rango("lluvia72", 5, null)),
  def("nubes", "cubierto", "con el cielo cubierto (≥ 70 %)", rango("nubes", 70, null)),
  def("nubes", "despejado", "con el cielo despejado (≤ 30 %)", rango("nubes", null, 30.01)),
  def("agua", "agua_caliente", "con el agua más caliente de lo normal del mes (≥ 0,5 °C)", rango("agua_anom", 0.5, null), false),
  def("agua", "agua_fria", "con el agua más fría de lo normal del mes (≥ 0,5 °C)", rango("agua_anom", null, -0.49), false),
  ...["no turbia", "turbia", "muy turbia"].map((t) => def("turbidez", `turbidez_${t.replace(" ", "_")}`, `con el agua ${t}`, cat("turbidez", t), false)),
  ...["bajo", "normal", "alto"].map((t) => def("caudal", `rio_${t}`, `con el río ${t}`, cat("caudal", t), false)),
  def("temporal", "tras_temporal", "en los 3 días tras un temporal", rango("temporal", 0, 3), false),
];
const POR_ID = new Map(RASGOS.map((r) => [r.id, r]));

// Rasgo compuesto: un id simple o "a+b". Devuelve true/false/null.
export function evaluar(id, v) {
  const partes = id.split("+").map((x) => POR_ID.get(x));
  let todo = true;
  for (const r of partes) {
    const x = r.f(v);
    if (x === null || x === undefined) return null;
    if (!x) todo = false;
  }
  return todo;
}
export const textoRasgo = (id) => id.split("+").map((x) => POR_ID.get(x)?.texto || x).join(" y ");
export const rasgoEnBase = (id) => id.split("+").every((x) => POR_ID.get(x)?.base);

// ---------------------------------------------------------------------------
// Estadística (exacta, sin librerías)
// ---------------------------------------------------------------------------
const LF = [0];
function logFact(n) {
  for (let k = LF.length; k <= n; k++) LF[k] = LF[k - 1] + Math.log(k);
  return LF[n];
}
const logComb = (n, k) => logFact(n) - logFact(k) - logFact(n - k);

// Binomial exacta, dos colas: suma de las probabilidades ≤ la observada.
export function binomialDosColas(k, n, p) {
  if (n <= 0) return 1;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const lp = (x) => logComb(n, x) + x * Math.log(p) + (n - x) * Math.log(1 - p);
  const obs = lp(k);
  let s = 0;
  for (let x = 0; x <= n; x++) { const l = lp(x); if (l <= obs + 1e-7) s += Math.exp(l); }
  return Math.min(1, s);
}

// Fisher exacta, dos colas, tabla [[a, b], [c, d]].
export function fisherDosColas(a, b, c, d) {
  const n = a + b + c + d, r1 = a + b, c1 = a + c;
  const lp = (x) => logComb(r1, x) + logComb(n - r1, c1 - x) - logComb(n, c1);
  const obs = lp(a);
  let s = 0;
  for (let x = Math.max(0, c1 - (n - r1)); x <= Math.min(r1, c1); x++) { const l = lp(x); if (l <= obs + 1e-7) s += Math.exp(l); }
  return Math.min(1, s);
}

// Benjamini-Hochberg: q de cada p (mismo orden).
export function benjaminiHochberg(ps) {
  const m = ps.length;
  const orden = ps.map((p, i) => [p, i]).sort((x, y) => x[0] - y[0]);
  const q = new Array(m);
  let min = 1;
  for (let j = m - 1; j >= 0; j--) {
    const [p, i] = orden[j];
    min = Math.min(min, (p * m) / (j + 1));
    q[i] = Math.min(1, min);
  }
  return q;
}

export function fiabilidad({ q, n_con, personas, n_ref }, cfg = CONFIG_RELACIONES.fiable) {
  for (const nivel of ["alta", "media"]) {
    const c = cfg[nivel];
    if (q < c.q && n_con >= c.n && personas >= c.personas && n_ref >= c.ref) return nivel;
  }
  return "baja";
}

export function queFalta({ q, n_con, personas, n_ref, comparacion }, cfg = CONFIG_RELACIONES.fiable) {
  const c = cfg.alta, out = [];
  if (n_con < c.n) out.push(`${c.n - n_con} captura${c.n - n_con === 1 ? "" : "s"} más`);
  if (personas < c.personas) out.push(`${c.personas - personas} persona${c.personas - personas === 1 ? "" : "s"} más con capturas`);
  if (comparacion === "esfuerzo" && n_ref < c.ref) out.push(`${c.ref - n_ref} intento${c.ref - n_ref === 1 ? "" : "s"} sin captura más buscando esa especie (que se rellene «¿Qué buscabas?»)`);
  if (q >= c.q) out.push(q >= 0.05 ? "que la diferencia se mantenga: hoy aún puede ser casualidad" : "algo más de diferencia o de datos para descartar la casualidad");
  return out.length ? `Falta: ${out.join("; ")}.` : "Ya cumple los mínimos de fiabilidad: comprobar que se mantiene las próximas semanas.";
}

// ---------------------------------------------------------------------------
// Búsqueda
// ---------------------------------------------------------------------------
const pct = (x) => `${Math.round(x * 100)} %`;
const NOMBRE_MOD = { costa: "desde costa", embarcacion: "desde barco", submarina: "en submarina" };

// filas: matriz_momentos (con user_id). bases: Map "spot|mes(1-12)" -> [vars
// de cada hora de todos los años guardados] (variablesDeHoras). propios: Set
// de user_id del dueño. nombres: Map especie -> nombre.
export function buscarRelaciones(filas, { bases = new Map(), propios = new Set(), nombres = new Map(), cfg = CONFIG_RELACIONES } = {}) {
  const vars = new Map(filas.map((f) => [f, variablesDeFila(f)]));
  const persona = (f) => (f.tipo === "observada" || (f.user_id && propios.has(f.user_id)) ? "dueño" : f.user_id || f.clave);
  const especies = [...new Set(filas.filter((f) => esCaptura(f) && f.especie).map((f) => f.especie))].sort();
  const pruebas = [];
  for (const e of especies) {
    const modalidades = [null, ...new Set(filas.filter((f) => esCaptura(f) && f.especie === e).map((f) => f.modalidad).filter(Boolean))];
    for (const mod of modalidades) {
      for (const est of [null, "invierno", "primavera", "verano", "otoño"]) {
        const enGrupo = (f) => (!mod || f.modalidad === mod) && (!est || ESTACION(Number(f.datos?.fase?.mes || f.fecha?.slice(5, 7))) === est);
        const con = filas.filter((f) => enGrupo(f) && esCaptura(f) && f.especie === e);
        if (con.length < cfg.min_capturas) continue;
        const sin = filas.filter((f) => enGrupo(f) && (f.tipo === "nada" || (esCaptura(f) && f.especie !== e))
          && buscoEspecie(f.datos?.objetivo || { origen: f.objetivo_origen }, e) === "si");
        // Línea base: horas de los spots y meses de las capturas.
        const claves = [...new Set(con.filter((f) => f.spot_serie).map((f) => `${f.spot_serie}|${Number(f.datos?.fase?.mes || f.fecha.slice(5, 7))}`))];
        const horasBase = claves.flatMap((k) => bases.get(k) || []);
        const mesesBase = [...new Set(claves.map((k) => Number(k.split("|")[1])))].sort((a, b) => a - b);
        const spotsBase = new Set(claves.map((k) => k.split("|")[0]));
        // Rasgos simples presentes y pares de variables distintas.
        const simples = RASGOS.filter((r) => con.some((f) => r.f(vars.get(f)) === true)).map((r) => r.id);
        const ids = [...simples];
        for (let i = 0; i < simples.length; i++) for (let j = i + 1; j < simples.length; j++) {
          if (POR_ID.get(simples[i]).variable === POR_ID.get(simples[j]).variable) continue;
          const id = `${simples[i]}+${simples[j]}`;
          if (con.filter((f) => evaluar(id, vars.get(f)) === true).length >= cfg.min_k_par) ids.push(id);
        }
        const grupo = { especie: e, modalidad: mod, estacion: est };
        for (const id of ids) {
          const valCon = con.map((f) => [f, evaluar(id, vars.get(f))]).filter(([, x]) => x !== null);
          const n = valCon.length, cumplen = valCon.filter(([, x]) => x).map(([f]) => f), k = cumplen.length;
          if (n < cfg.min_capturas) continue;
          const quienes = new Set(cumplen.map(persona));
          const personas = quienes.size;
          const soloDueno = [...quienes].every((x) => x === "dueño");
          const extra = { cumplen, solo_dueno: soloDueno, personas_grupo: new Set(con.map(persona)).size, mesesBase, spotsBase: spotsBase.size };
          // (a) esfuerzo sin captura buscándola.
          const filasSin = sin.filter((f) => evaluar(id, vars.get(f)) !== null);
          if (filasSin.length >= 3) {
            const k2 = filasSin.filter((f) => evaluar(id, vars.get(f))).length, n2 = filasSin.length;
            const quienesSin = new Set(filasSin.map(persona));
            pruebas.push({ ...grupo, rasgo: id, comparacion: "esfuerzo", n_con: n, k_con: k, n_ref: n2, k_ref: k2, p_valor: fisherDosColas(k, n - k, k2, n2 - k2), personas, personas_ref: [...quienesSin].length, solo_dueno_ref: [...quienesSin].every((x) => x === "dueño"), ...extra });
          }
          // (b) línea base de todas las horas.
          if (rasgoEnBase(id) && horasBase.length >= 48) {
            let n0 = 0, k0 = 0;
            for (const v of horasBase) { const x = evaluar(id, v); if (x === null) continue; n0++; if (x) k0++; }
            if (n0 >= 48) pruebas.push({ ...grupo, rasgo: id, comparacion: "base", n_con: n, k_con: k, n_ref: n0, k_ref: k0, p_valor: binomialDosColas(k, n, k0 / n0), personas, ...extra });
          }
        }
      }
    }
  }
  const qs = benjaminiHochberg(pruebas.map((p) => p.p_valor));
  const out = pruebas.map((p, i) => {
    const p_con = p.k_con / p.n_con, p_ref = p.n_ref ? p.k_ref / p.n_ref : 0;
    const diferencia = p_con - p_ref;
    const se = p.comparacion === "base" ? Math.sqrt(Math.max(1e-9, p_ref * (1 - p_ref)) / p.n_con)
      : Math.sqrt(Math.max(1e-9, ((p.k_con + p.k_ref) / (p.n_con + p.n_ref)) * (1 - (p.k_con + p.k_ref) / (p.n_con + p.n_ref)) * (1 / p.n_con + 1 / p.n_ref)));
    const q = qs[i];
    const r = {
      clave: [p.especie, p.modalidad || "todas", p.estacion || "todo", p.rasgo, p.comparacion].join("|"),
      especie: p.especie, modalidad: p.modalidad, estacion: p.estacion, rasgo: p.rasgo, rasgo_texto: textoRasgo(p.rasgo), comparacion: p.comparacion,
      n_con: p.n_con, k_con: p.k_con, n_ref: p.n_ref, k_ref: p.k_ref,
      p_con: +p_con.toFixed(4), p_ref: +p_ref.toFixed(4), diferencia: +diferencia.toFixed(4), z: +(diferencia / se).toFixed(2),
      p_valor: +p.p_valor.toPrecision(4), q_valor: +q.toPrecision(4), n_personas: p.personas,
      fuerza: +(Math.abs(diferencia) * -Math.log10(Math.max(q, 1e-12))).toFixed(4),
      // Solo para decidir qué sale a la rutina (no van a la tabla).
      solo_dueno: p.solo_dueno, personas_ref: p.personas_ref ?? null, solo_dueno_ref: p.solo_dueno_ref ?? null,
    };
    r.fiabilidad = fiabilidad({ q, n_con: p.n_con, personas: p.personas, n_ref: p.n_ref });
    r.falta = queFalta({ q, n_con: p.n_con, personas: p.personas, n_ref: p.n_ref, comparacion: p.comparacion });
    r.frase = frase(r, { nombres, meses: p.mesesBase, spots: p.spotsBase });
    // Para abrir la línea de tiempo filtrada: el spot con más capturas que
    // cumplen la condición y el mes de la más reciente (solo lo ve el admin).
    const porSpot = new Map();
    for (const f of p.cumplen) if (f.spot_serie) porSpot.set(f.spot_serie, (porSpot.get(f.spot_serie) || 0) + 1);
    const spot = [...porSpot.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const reciente = p.cumplen.map((f) => f.fecha).filter(Boolean).sort().pop() || null;
    r.filtro = { spot, especie: p.especie, modalidad: p.modalidad, periodo: "mes", fecha: reciente ? `${reciente.slice(0, 7)}-01` : null };
    r.enlace = spot ? enlaceLinea({ spot, especies: [p.especie], modalidad: p.modalidad, periodo: "mes", fecha: r.filtro.fecha }) : null;
    return r;
  });
  return out.sort((a, b) => b.fuerza - a.fuerza || a.clave.localeCompare(b.clave)).slice(0, cfg.max_guardadas);
}

export function frase(r, { nombres = new Map(), meses = [], spots = 1 } = {}) {
  const nombre = nombres.get(r.especie) || r.especie;
  const grupo = [NOMBRE_MOD[r.modalidad] || "", r.estacion ? `en ${r.estacion}` : ""].filter(Boolean).join(" ");
  const cabeza = `${nombre[0].toUpperCase()}${nombre.slice(1)}${grupo ? ` ${grupo}` : ""}`;
  const capt = `${r.k_con} de ${r.n_con} capturas ${r.rasgo_texto}`;
  if (r.comparacion === "base") {
    const cuando = meses.length === 1 ? `de ${MESES[meses[0] - 1]}` : meses.length ? `de ${meses.map((m) => MESES[m - 1]).join(", ").replace(/, ([^,]*)$/, " y $1")}` : "de esos meses";
    return `${cabeza}: ${capt} (${pct(r.p_con)}), frente al ${pct(r.p_ref)} de todas las horas ${cuando} en ${spots === 1 ? "ese spot" : "esos spots"}.`;
  }
  return `${cabeza}: ${capt} (${pct(r.p_con)}), frente a ${r.k_ref} de ${r.n_ref} intentos sin captura buscándola (${pct(r.p_ref)}).`;
}

// Lo que sale hacia la rutina semanal (repo público): solo relaciones de 3
// personas o más (o solo del dueño), sin spot, fecha ni enlace.
export function relacionesPublicables(relaciones, { min = 3, max = 60 } = {}) {
  return (relaciones || [])
    .filter((r) => (r.n_personas >= min || r.solo_dueno)
      && (r.comparacion !== "esfuerzo" || r.personas_ref >= min || r.solo_dueno_ref))
    .slice(0, max)
    .map((r) => ({
      especie: r.especie, modalidad: r.modalidad || "todas", estacion: r.estacion || "todo el año", rasgo: r.rasgo, rasgo_texto: r.rasgo_texto, comparacion: r.comparacion,
      n_con: r.n_con, k_con: r.k_con, n_ref: r.n_ref, k_ref: r.k_ref, p_con: r.p_con, p_ref: r.p_ref, z: r.z, q_valor: r.q_valor, fiabilidad: r.fiabilidad, n_personas: r.n_personas,
    }));
}

// ---------------------------------------------------------------------------
// Red (solo main, matriz-momentos.yml)
// ---------------------------------------------------------------------------
// Bases de horas para las capturas: Map "spot|mes" -> vars de todas las horas
// de ese mes en todos los años guardados.
export async function cargarBases(filas, { leerMes, leerIndice, serieDeMeses, factorOla = () => 1 }) {
  const indice = await leerIndice();
  const bases = new Map();
  for (const f of filas) {
    if (!esCaptura(f) || !f.spot_serie) continue;
    const mes = Number(f.datos?.fase?.mes || f.fecha.slice(5, 7));
    const k = `${f.spot_serie}|${mes}`;
    if (bases.has(k)) continue;
    const meses = Object.keys(indice?.spots?.[f.spot_serie] || {}).filter((m) => Number(m.slice(5, 7)) === mes);
    const vs = [];
    for (const m of meses) {
      const x = await leerMes(f.spot_serie, m).catch(() => null);
      if (!x) continue;
      vs.push(...variablesDeHoras(serieDeMeses([x], x.factor_ola ?? factorOla(x)), { lat: x.lat, lon: x.lon, zona: x.zona }));
    }
    bases.set(k, vs);
  }
  return bases;
}

async function main() {
  const { fetchConTiempo, TIEMPO } = await import("../../functions/_lib/fetch-con-tiempo.js");
  const { leerMes, leerIndice, SUPABASE_URL } = await import("../series/actualizar.mjs");
  const { serieDeMeses } = await import("../series/series.mjs");
  const url = process.env.SUPABASE_URL || SUPABASE_URL;
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!key) { console.log("::error::Falta SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  const get = async (ruta) => {
    const filas = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetchConTiempo(`${url}/rest/v1/${ruta}&limit=1000&offset=${off}`, { headers: H }, TIEMPO.lote);
      if (!r.ok) { const e = new Error(`${ruta.split("?")[0]}: HTTP ${r.status}`); e.status = r.status; e.texto = await r.text(); throw e; }
      const p = await r.json();
      filas.push(...p);
      if (p.length < 1000) return filas;
    }
  };
  const falta = (e, tabla) => e.status === 404 || new RegExp(tabla).test(e.texto || "");
  // ¿Existen las tablas? (migraciones sin aplicar -> nada que hacer, en verde)
  try { await get("matriz_relaciones?select=id"); }
  catch (e) { if (falta(e, "matriz_relaciones")) { console.log("::notice::La tabla matriz_relaciones aún no existe (migración 20261205090000 sin aplicar): no se hace nada."); return; } throw e; }
  let filas;
  try { filas = await get("matriz_momentos?select=clave,tipo,user_id,fecha,hora_local,region,modalidad,spot_serie,especie,objetivo_origen,datos&order=id.asc"); }
  catch (e) { if (falta(e, "matriz_momentos")) { console.log("::notice::La tabla matriz_momentos aún no existe: no se hace nada."); return; } throw e; }
  const propios = new Set((await get("administradores?select=user_id&order=user_id.asc").catch(() => [])).map((x) => x.user_id));
  let nombres = new Map();
  try { nombres = new Map(JSON.parse(readFileSync(join(RAIZ, "assets/datos/especies.json"), "utf8")).especies.map((e) => [e.id, (e.nombres?.es || e.id).toLowerCase()])); } catch { /* ids */ }
  const bases = await cargarBases(filas, { leerMes, leerIndice, serieDeMeses });
  const relaciones = buscarRelaciones(filas, { bases, propios, nombres });
  // Se sustituye todo lo de la noche anterior.
  const del = await fetchConTiempo(`${url}/rest/v1/matriz_relaciones?id=gt.0`, { method: "DELETE", headers: H }, TIEMPO.lote);
  if (!del.ok) throw new Error(`borrar matriz_relaciones: HTTP ${del.status}`);
  const cols = ["clave", "especie", "modalidad", "estacion", "rasgo", "rasgo_texto", "comparacion", "n_con", "k_con", "n_ref", "k_ref", "p_con", "p_ref", "diferencia", "z", "p_valor", "q_valor", "fiabilidad", "n_personas", "fuerza", "frase", "falta", "filtro"];
  const filasTabla = relaciones.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null])));
  for (let k = 0; k < filasTabla.length; k += 200) {
    const r = await fetchConTiempo(`${url}/rest/v1/matriz_relaciones`, {
      method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(filasTabla.slice(k, k + 200)),
    }, TIEMPO.lote);
    if (!r.ok) throw new Error(`guardar matriz_relaciones: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
  // Solo recuentos (repo público).
  const n = (f) => relaciones.filter((r) => r.fiabilidad === f).length;
  const resumen = `Relaciones de la matriz: ${relaciones.length} guardadas (${n("alta")} de fiabilidad alta, ${n("media")} media, ${n("baja")} baja) de ${filas.length} momentos.`;
  console.log(resumen);
  if (process.env.GITHUB_STEP_SUMMARY) { const { appendFileSync } = await import("node:fs"); appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${resumen}\n`); }
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error(e.message); process.exit(1); });
