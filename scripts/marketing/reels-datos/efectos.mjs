// scripts/marketing/reels-datos/efectos.mjs — «qué reels funcionan»: efecto
// de cada rasgo del reel con su incertidumbre (2027-01-02, Mikel lo aprobó el
// 2/1/2027; dueño: CBD). Sin IA ni APIs de pago. Lógica pura:
// test/reels-efectos.test.js.
//
// Amplía lo que ya aprende el robot (aprendizaje.mjs puntúa formatos y
// ganchos; franjas.mjs, día y hora): aquí se miran TODOS los rasgos a la vez
// en un solo modelo, para que un rasgo no se lleve el mérito de otro (p. ej.
// que los reels de datos llegaran después de que la cuenta creciera), y cada
// efecto sale con su intervalo y su n. Con ~60-150 reels lo honesto es decir
// también lo que NO se sabe.
//
// 1. Datos: datos-robots/marketing/reels-metricas.json (metricas.mjs) unido
//    con el PIEZA de cada Issue `marketing` (por issueNumber; si no, por
//    campana): formato, gancho, zona, duración, portada, persona y el primer
//    renglón del texto (¿pregunta? ¿cifra?).
// 2. Medida comparable, la misma que franjas.mjs: la de 72-120 h (hitos.h72);
//    los antiguos, la última si ya tenían ≥ 72 h. Los más jóvenes esperan.
//    Un reel borrado sin medida de 72 h no entra (su contador se cortó).
// 3. Tres salidas en log2 (1 = el doble): reproducciones, guardados por cada
//    1.000 de alcance y compartidos por cada 1.000 de alcance (con +0,5 y +50
//    de colchón para que un 0 no sea −∞).
// 4. Modelo: regresión ridge bayesiana. Sin encoger: una base por mercado
//    (España y NZ tienen públicos muy distintos) y la tendencia por semana
//    (la cuenta crece). Encogidos hacia 0 (= un reel normal): un coeficiente
//    por cada valor de cada rasgo. La fuerza del encogimiento (λ) se elige con
//    validación cruzada «deja uno fuera» (exacta con la matriz sombrero),
//    nunca por debajo de LAMBDA_MIN. Intervalo del 95 % con la covarianza a
//    posteriori σ²(XᵀX + Λ)⁻¹.
// 5. «claro» = el intervalo del 95 % no toca el 0 y hay ≥ N_MIN reels con
//    ese valor. Todo lo demás es «no claro»: puede ser suerte.
// 6. Recomendación: lo mejor de cada rasgo por valor compuesto (vistas +
//    ½ compartidos + ¼ guardados); explorar ~20 % (formatos con < 3 reels).
//    El robot lo lee como empujón suave (PESO_ROBOT, como mucho ±TOPE_ROBOT
//    en su escala), nunca manda: los reels que Mikel pide a mano no cambian.
//
// Altas y visitas: el embudo del repo (embudo-horario) solo guarda la fuente
// (instagram, google...) por hora, no la campaña, y las altas no van al repo
// (es público). Sin atribución por reel no se estima su efecto: se dice así.

export const LAMBDAS = [1, 2, 4, 8, 16, 32, 64];
export const LAMBDA_MIN = 1;
export const Z95 = 1.96;
export const N_MIN = 3;
export const EXPLORAR = 0.2;
export const POCO_PROBADO = 3;
// Tendencia semanal sin encoger ("libre"): con ella la validación cruzada
// acierta más (error LOO 3,80 frente a 4,42 sin ella, 2/1/2027).
export const TENDENCIA = "libre";
export const Z80 = 1.2816;
export const PESO_ROBOT = 0.5;
export const TOPE_ROBOT = 0.5;
export const PESOS_COMPUESTO = { vistas: 1, compartidos: 0.5, guardados: 0.25 };

export const RASGOS = ["formato", "gancho", "zona", "banda", "dia", "duracion", "pregunta", "cifra", "persona", "portada", "mercado_idioma"];
export const SALIDAS = ["vistas", "guardados", "compartidos"];

const log2 = (x) => Math.log(x) / Math.LN2;
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);

// ---------------------------------------------------------------------------
// Unir métricas y PIEZA.

// issues: [{ number, body }] ; extraer: extraerPieza de ../pieza-issue.mjs.
export function piezasPorIssue(issues = [], extraer) {
  const porNumero = new Map(), porCampana = new Map();
  for (const i of issues) {
    const p = extraer(i.body);
    if (!p) continue;
    porNumero.set(String(i.number), p);
    if (p.campana) porCampana.set(p.campana, p);
  }
  return { porNumero, porCampana };
}

export function unir(reels = [], piezas = { porNumero: new Map(), porCampana: new Map() }) {
  return reels.map((r) => {
    const p = (r.issueNumber != null && piezas.porNumero.get(String(r.issueNumber))) || piezas.porCampana.get(r.campana) || null;
    return { r, p };
  });
}

function bucketDuracion(s) {
  if (!(s > 0)) return null;
  if (s < 20) return "<20 s";
  if (s <= 27) return "20-27 s";
  return ">27 s";
}

// Rasgos de un reel (null = no se sabe: ese rasgo no suma ni resta).
export function rasgos({ r, p }) {
  const mercado = r.mercado || p?.mercado || "es";
  const zonaP = p?.zona ?? r.zona ?? null;
  // «es», «nz»: algunos PIEZA ponen el mercado en zona; eso no es un tema.
  const zona = zonaP && !["es", "nz", "pt"].includes(zonaP) ? zonaP : null;
  const linea = String(p?.captionInstagram || "").split("\n")[0];
  const duracion = p?.duracionS ?? r.duracionS ?? null;
  const persona = p?.clip && typeof p.clip.personaIdentificable === "boolean" ? (p.clip.personaIdentificable ? "con persona" : "sin persona") : null;
  return {
    formato: p?.formato || r.formato || null,
    gancho: p?.gancho || r.gancho || null,
    zona,
    banda: r.publicacion?.banda || null,
    dia: r.publicacion?.diaTexto || null,
    duracion: bucketDuracion(duracion),
    pregunta: linea ? (linea.includes("?") ? "sí" : "no") : null,
    cifra: linea ? (/\d/.test(linea) ? "sí" : "no") : null,
    persona,
    portada: p ? (p.portadaMs != null ? "elegida" : "sin elegir") : null,
    mercado_idioma: mercado,
  };
}

// Medida comparable (la de franjas.mjs): h72, o la última si ya tenía ≥ 72 h.
export function medida(r) {
  if (r.borrado && !r.hitos?.h72) return null;
  const h = r.hitos?.h72 || (!r.borrado && r.edadHoras >= 72 && r.medidas ? r.medidas : null);
  if (!h) return null;
  const vistas = h.reproducciones ?? h.alcance ?? null;
  if (vistas == null) return null;
  const alcance = h.alcance ?? vistas;
  const tasa = (x) => (x == null ? null : log2(((x + 0.5) / (alcance + 50)) * 1000));
  return { vistas: log2(vistas + 10), guardados: tasa(h.guardados), compartidos: tasa(h.compartidos), bruto: { vistas, alcance } };
}

// ---------------------------------------------------------------------------
// Álgebra pequeña (p ≤ ~100): Cholesky.

function cholesky(A) {
  const n = A.length, L = A.map(() => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 1e-12) s = 1e-12; // columnas sin información: se quedan en su a priori
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  }
  return L;
}

function resolver(L, b) {
  const n = L.length, y = new Array(n), x = new Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
  return x;
}

function inversa(L) {
  const n = L.length, inv = [];
  for (let j = 0; j < n; j++) { const e = new Array(n).fill(0); e[j] = 1; inv.push(resolver(L, e)); }
  return inv; // simétrica: columnas = filas
}

// ---------------------------------------------------------------------------
// Diseño: base por mercado + tendencia (sin encoger) + un valor por columna.

export function disenar(filas, { minimo = 1, tendencia = TENDENCIA } = {}) {
  const mercados = [...new Set(filas.map((f) => f.rasgos.mercado_idioma))].sort();
  const semanas = filas.map((f) => f.semana);
  const media = semanas.reduce((a, b) => a + b, 0) / (semanas.length || 1);
  const columnas = mercados.map((m) => ({ tipo: "base", rasgo: "mercado_idioma", valor: m, libre: true }));
  const conTendencia = tendencia !== "no" && new Set(semanas).size > 1;
  if (conTendencia) columnas.push({ tipo: "tendencia", rasgo: "semana", valor: "por semana", libre: tendencia === "libre" });
  const cuenta = {};
  for (const f of filas) for (const k of RASGOS) {
    if (k === "mercado_idioma") continue;
    const v = f.rasgos[k];
    if (v == null) continue;
    (cuenta[k] ||= {})[v] = (cuenta[k][v] || 0) + 1;
  }
  for (const k of RASGOS) for (const [v, n] of Object.entries(cuenta[k] || {}).sort()) {
    // Un valor que tienen todos (o casi ninguno) no se puede separar de la base.
    if (n >= minimo && n < filas.length) columnas.push({ tipo: "rasgo", rasgo: k, valor: v, libre: false, n });
  }
  const X = filas.map((f) => columnas.map((c) => {
    if (c.tipo === "base") return f.rasgos.mercado_idioma === c.valor ? 1 : 0;
    if (c.tipo === "tendencia") return f.semana - media;
    return f.rasgos[c.rasgo] === c.valor ? 1 : 0;
  }));
  return { X, columnas };
}

// Ridge con λ fijo: coeficientes, covarianza a posteriori y error LOO.
export function ridge(X, y, columnas, lambda) {
  const n = X.length, p = columnas.length;
  const A = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => {
    let s = 0;
    for (let k = 0; k < n; k++) s += X[k][i] * X[k][j];
    return s + (i === j ? (columnas[i].libre ? 1e-6 : lambda) : 0);
  }));
  const b = Array.from({ length: p }, (_, i) => { let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * y[k]; return s; });
  const L = cholesky(A);
  const beta = resolver(L, b);
  const Ainv = inversa(L);
  let rss = 0, loo = 0, gl = 0;
  for (let k = 0; k < n; k++) {
    let pred = 0, h = 0;
    for (let i = 0; i < p; i++) {
      pred += X[k][i] * beta[i];
      let t = 0;
      for (let j = 0; j < p; j++) t += Ainv[i][j] * X[k][j];
      h += X[k][i] * t;
    }
    const e = y[k] - pred;
    rss += e * e;
    gl += h;
    loo += (e / Math.max(1e-6, 1 - h)) ** 2;
  }
  const sigma2 = rss / Math.max(1, n - gl);
  return { beta, cov: Ainv.map((f) => f.map((x) => x * sigma2)), sigma2, loo: loo / n, gl };
}

export function ajustar(filas, salida, { lambdas = LAMBDAS, lambdaMin = LAMBDA_MIN, tendencia = TENDENCIA } = {}) {
  const usadas = filas.filter((f) => f.y[salida] != null && Number.isFinite(f.y[salida]));
  if (usadas.length < 5) return { n: usadas.length, efectos: [], nota: "menos de 5 reels medidos" };
  const y = usadas.map((f) => f.y[salida]);
  const { X, columnas } = disenar(usadas, { tendencia });
  let mejor = null;
  for (const l of lambdas.filter((x) => x >= lambdaMin)) {
    const m = ridge(X, y, columnas, l);
    if (!mejor || m.loo < mejor.loo - 1e-9) mejor = { ...m, lambda: l };
  }
  const efectos = columnas.map((c, i) => {
    const media = mejor.beta[i], sd = Math.sqrt(Math.max(0, mejor.cov[i][i]));
    const lo = media - Z95 * sd, hi = media + Z95 * sd;
    const n = c.tipo === "rasgo" ? c.n : usadas.filter((f) => c.tipo !== "base" || f.rasgos.mercado_idioma === c.valor).length;
    return {
      tipo: c.tipo, rasgo: c.rasgo, valor: c.valor, n,
      efecto: r3(media), intervalo95: [r3(lo), r3(hi)],
      claro: c.tipo === "rasgo" ? (lo > 0 || hi < 0) && n >= N_MIN : null,
      // Indicio (intervalo del 80 % sin el 0): orienta, no prueba nada.
      indicio: c.tipo === "rasgo" ? (media - Z80 * sd > 0 || media + Z80 * sd < 0) && n >= N_MIN : null,
    };
  });
  return { n: usadas.length, lambda: mejor.lambda, errorLoo: r3(mejor.loo), sigma: r3(Math.sqrt(mejor.sigma2)), gradosLibertad: r3(mejor.gl), efectos };
}

// ---------------------------------------------------------------------------
// Todo junto.

const SEMANA = 7 * 86400e3;

export function filasDe(reels, piezas) {
  const unidos = unir(reels, piezas);
  const t0 = Math.min(...reels.map((r) => Date.parse(r.publicadoEn)).filter(Number.isFinite));
  const filas = [], fuera = { jovenes: 0, borrados: 0, sinMedida: 0 };
  for (const u of unidos) {
    const y = medida(u.r);
    if (!y) {
      if (u.r.borrado) fuera.borrados++;
      else if (!(u.r.edadHoras >= 72)) fuera.jovenes++;
      else fuera.sinMedida++;
      continue;
    }
    const t = Date.parse(u.r.publicadoEn);
    filas.push({ campana: u.r.campana, conPieza: Boolean(u.p), rasgos: rasgos(u), y, semana: Number.isFinite(t) && Number.isFinite(t0) ? (t - t0) / SEMANA : 0 });
  }
  return { filas, fuera, unidos: unidos.filter((u) => u.p).length, total: reels.length };
}

const clave = (e) => `${e.rasgo}=${e.valor}`;

// Valor compuesto por rasgo=valor, con su varianza aproximada (suma de
// varianzas ponderadas, como si las salidas fueran independientes: es
// conservador si están correladas positivamente).
export function compuesto(modelos) {
  const out = {};
  for (const [s, w] of Object.entries(PESOS_COMPUESTO)) {
    for (const e of modelos[s]?.efectos || []) {
      if (e.tipo !== "rasgo") continue;
      const sd = (e.intervalo95[1] - e.intervalo95[0]) / (2 * Z95);
      const o = (out[clave(e)] ||= { rasgo: e.rasgo, valor: e.valor, n: e.n, media: 0, var: 0 });
      o.media += w * e.efecto;
      o.var += w * w * sd * sd;
    }
  }
  return Object.values(out).map((o) => ({ rasgo: o.rasgo, valor: o.valor, n: o.n, valor_compuesto: r3(o.media), intervalo95: [r3(o.media - Z95 * Math.sqrt(o.var)), r3(o.media + Z95 * Math.sqrt(o.var))] }));
}

export function recomendar(modelos, filas) {
  const comp = compuesto(modelos);
  const vistas = new Map((modelos.vistas?.efectos || []).map((e) => [clave(e), e]));
  const mejores = {};
  for (const r of ["formato", "gancho", "zona", "banda", "dia", "duracion", "pregunta", "cifra", "portada"]) {
    // Con un solo reel no se recomienda: eso es explorar.
    const lista = comp.filter((c) => c.rasgo === r && c.n >= 2).sort((a, b) => b.valor_compuesto - a.valor_compuesto);
    if (!lista.length) continue;
    mejores[r] = lista.slice(0, 3).map((c) => {
      const v = vistas.get(clave(c));
      return { valor: c.valor, n: c.n, valor_compuesto: c.valor_compuesto, claro: Boolean(v?.claro) || (c.intervalo95[0] > 0 && c.n >= N_MIN), vistas_x: v ? r3(2 ** v.efecto) : null };
    });
  }
  const usosFormato = {};
  for (const f of filas) if (f.rasgos.formato) usosFormato[f.rasgos.formato] = (usosFormato[f.rasgos.formato] || 0) + 1;
  const explorar = Object.entries(usosFormato).filter(([, n]) => n < POCO_PROBADO).map(([formato, n]) => ({ formato, n })).sort((a, b) => a.n - b.n || a.formato.localeCompare(b.formato));
  return {
    explotar: 1 - EXPLORAR,
    explorar: EXPLORAR,
    nota_exploracion: `De cada 10 borradores, ~${Math.round((1 - EXPLORAR) * 10)} con lo que mejor sale y ~${Math.round(EXPLORAR * 10)} con formatos poco probados (< ${POCO_PROBADO} reels medidos) o nuevos. El robot de reels ya explora un 30 % (aprendizaje.mjs, EXPLOTAR = 0,7): cumple de sobra.`,
    mejores,
    formatos_poco_probados: explorar,
  };
}

// Empujón suave para el robot (aprendizaje.mjs → elegir): ½ del efecto en
// vistas encogido, como mucho ±0,5 en su escala (log2). Solo formato, zona y gancho.
export function priorRobot(modelos) {
  const out = { formato: {}, zona: {}, gancho: {} };
  for (const e of modelos.vistas?.efectos || []) {
    if (e.tipo !== "rasgo" || !(e.rasgo in out)) continue;
    out[e.rasgo][e.valor] = r3(Math.max(-TOPE_ROBOT, Math.min(TOPE_ROBOT, PESO_ROBOT * e.efecto)));
  }
  return out;
}

export function aprenderEfectos(reels, piezas, { ahora = new Date().toISOString() } = {}) {
  const { filas, fuera, unidos, total } = filasDe(reels, piezas);
  const modelos = {};
  for (const s of SALIDAS) modelos[s] = ajustar(filas, s);
  const claros = [], noClaros = [];
  for (const s of SALIDAS) for (const e of modelos[s].efectos || []) {
    if (e.tipo !== "rasgo") continue;
    (e.claro ? claros : noClaros).push({ salida: s, ...e });
  }
  claros.sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto));
  const indicios = noClaros.filter((e) => e.indicio).sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto));
  const tendencia = Object.fromEntries(SALIDAS.map((s) => [s, (modelos[s].efectos || []).find((e) => e.tipo === "tendencia") || null]));
  return {
    actualizado: ahora,
    nota: "Efecto de cada rasgo del reel (efectos.mjs, sin IA): ridge bayesiana en log2 (1 = el doble) con base por mercado y tendencia semanal sin encoger; el resto encogido hacia 0 con λ por validación cruzada. claro = intervalo 95 % sin el 0 y n ≥ 3. Medida a 72-120 h (franjas.mjs). Solo números de nuestros propios reels públicos.",
    muestra: { reels: total, con_pieza: unidos, usados: filas.length, fuera },
    salidas: {
      vistas: "log2(reproducciones + 10)",
      guardados: "log2((guardados + 0,5) / (alcance + 50) × 1000)",
      compartidos: "log2((compartidos + 0,5) / (alcance + 50) × 1000)",
    },
    no_medible: ["altas y visitas por reel: el embudo del repo no guarda la campaña (solo la fuente por hora) y las altas no van al repo público", "seguidores: Meta casi nunca los da por reel"],
    modelos,
    tendencia,
    claros,
    indicios,
    no_claros: noClaros.length,
    recomendacion: recomendar(modelos, filas),
    prior_robot: priorRobot(modelos),
  };
}

// ---------------------------------------------------------------------------
// Texto para personas.

const NOMBRE = { formato: "Formato", gancho: "Gancho", zona: "Zona/tema", banda: "Franja", dia: "Día", duracion: "Duración", pregunta: "Pregunta en la 1.ª línea", cifra: "Cifra en la 1.ª línea", persona: "Persona en el vídeo", portada: "Portada", mercado_idioma: "Mercado" };
const SAL = { vistas: "reproducciones", guardados: "guardados por alcance", compartidos: "compartidos por alcance" };
const veces = (e) => { const x = 2 ** e; return x >= 1 ? `×${x.toFixed(1).replace(".", ",")}` : `÷${(1 / x).toFixed(1).replace(".", ",")}`; };

export function markdown(ap) {
  const m = ap.muestra;
  const l = [
    "# Aprendizaje de los reels: qué funciona",
    "",
    `_Lo escribe \`scripts/marketing/reels-datos/efectos.mjs\` cada lunes (sin IA). Actualizado: ${String(ap.actualizado).slice(0, 10)}. Datos: \`aprendizaje-reels.json\`._`,
    "",
    `Reels medidos: ${m.reels}; unidos con su pieza: ${m.con_pieza}; con medida comparable (72-120 h): ${m.usados} (esperan por jóvenes: ${m.fuera.jovenes}; borrados antes de medir: ${m.fuera.borrados}).`,
    "",
    "## Lo que está claro (intervalo del 95 % sin el cero, ≥ 3 reels)",
    "",
  ];
  if (!ap.claros.length) l.push("- Nada todavía: con estos reels ningún rasgo se separa de la suerte.");
  for (const e of ap.claros.slice(0, 10)) l.push(`- **${NOMBRE[e.rasgo] || e.rasgo}: ${e.valor}** → ${SAL[e.salida]} ${veces(e.efecto)} frente a un reel normal (n=${e.n}; intervalo ${veces(e.intervalo95[0])} a ${veces(e.intervalo95[1])}).`);
  l.push("", "## Indicios (intervalo del 80 % sin el cero): orientan, no prueban", "");
  if (!ap.indicios?.length) l.push("- Ninguno.");
  for (const e of (ap.indicios || []).slice(0, 8)) l.push(`- ${NOMBRE[e.rasgo] || e.rasgo}: ${e.valor} → ${SAL[e.salida]} ${veces(e.efecto)} (n=${e.n}; 95 %: ${veces(e.intervalo95[0])} a ${veces(e.intervalo95[1])}).`);
  const tv = ap.tendencia?.vistas;
  l.push("", `## Lo que no está claro`, "", `${ap.no_claros} efectos tienen un intervalo del 95 % que cruza el cero: pueden ser suerte. No se deciden con ellos; el robot solo los usa como empujón pequeño (como mucho ±${String(TOPE_ROBOT).replace(".", ",")} en su escala).`);
  if (tv) l.push("", `Contexto: con todo lo demás igual, las reproducciones suben ${veces(tv.efecto)} por semana (95 %: ${veces(tv.intervalo95[0])} a ${veces(tv.intervalo95[1])}). Los formatos nuevos llegaron a la vez que la cuenta crecía: el modelo no puede separar del todo una cosa de la otra, y por eso casi nada sale «claro».`);
  l.push("");
  const rec = ap.recomendacion;
  l.push("## Siguiente: qué probar", "");
  for (const [r, lista] of Object.entries(rec.mejores)) {
    if (["zona"].includes(r) && !lista.length) continue;
    l.push(`- ${NOMBRE[r] || r}: ${lista.map((x) => `${x.valor} (n=${x.n}${x.claro ? ", claro" : ""})`).join(" · ")}`);
  }
  l.push("", `- Explorar: ${rec.nota_exploracion}`);
  if (rec.formatos_poco_probados.length) l.push(`- Formatos poco probados: ${rec.formatos_poco_probados.map((x) => `${x.formato} (n=${x.n})`).join(", ")}.`);
  l.push("", "## Lo que no se puede medir aún", "", ...ap.no_medible.map((x) => `- ${x}.`), "");
  l.push("_Cómo leerlo: «×2» = el doble que un reel normal del mismo mercado y la misma semana, con todo lo demás igual. Ridge bayesiana con base por mercado y tendencia semanal; encogimiento elegido por validación cruzada._", "");
  return l.join("\n");
}

export function lineaSemanal(ap) {
  if (!ap?.muestra) return "Reels (qué funciona): aún sin datos.";
  const c = ap.claros.slice(0, 3).map((e) => `${e.rasgo}=${e.valor} ${SAL[e.salida]} ${veces(e.efecto)} (n=${e.n})`);
  const i = (ap.indicios || []).slice(0, 2).map((e) => `${e.rasgo}=${e.valor} ${SAL[e.salida]} ${veces(e.efecto)} (n=${e.n})`);
  return `Reels (qué funciona, ${ap.muestra.usados} reels): ${c.length ? `claro: ${c.join("; ")}` : "nada claro todavía"}${i.length ? `; indicios: ${i.join("; ")}` : ""}; ${ap.no_claros} efectos sin aclarar.`;
}
