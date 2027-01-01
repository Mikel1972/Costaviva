// functions/_lib/algoritmo/viento.js — módulo del VIENTO del algoritmo
// (2027-01-01, CAD). Puro, sin IA, sin red.
//
// Pata A (predecir): el viento del modelo (MET Norway, a 10 m) -> el viento
// que hay de verdad a ras de mar en el punto. Se aprende de las boyas de
// Puertos del Estado con anemómetro (verdad del terreno, uso interno de
// validación: nunca se publica un dato suyo, solo errores agregados y los
// parámetros aprendidos):
//   v = max(0, a + b·v_modelo) · f(sector de donde viene el viento)
// con (a, b) por boya encogidos hacia el global con n/(n + K_BOYA) y un
// factor por boya y sector de 45° encogido hacia 1 con n/(n + K_SECTOR) y
// acotado a LIMITES_SECTOR. Un punto sin boya usa el global (sin sector).
// Pata B (invertir): qué viento del modelo haría falta para ver lo medido
// (la misma función al revés: es monótona en v_modelo).
//
// Por qué no una regla fija de altura (ley logarítmica 10 m -> ~3 m): la
// física sola explica parte del sesgo (ver BENCHMARK.md, columna «ajuste por
// altura»), pero el resto depende de la boya y del sector; se aprende.

export const TOLERANCIA_MS = 2; // acierto = error ≤ 2 m/s (≈ 4 nudos)
export const K_BOYA = 300;
export const K_SECTOR = 60;
export const LIMITES_SECTOR = [0.6, 1.6];
export const MIN_PARES = 30;
// Solo la referencia «tradicional ajustada»: perfil logarítmico neutro con
// z0 = 0,0002 m (mar abierto) de 10 m a 3 m. NO se usa para predecir.
export const FACTOR_ALTURA_3M = Math.log(3 / 0.0002) / Math.log(10 / 0.0002);

export const VARIABLES_VIENTO = ["viento del modelo a 10 m (MET Norway)", "dirección del viento del modelo", "boya más cercana (si hay)"];

export function sectorDe(dir) {
  if (dir === null || dir === undefined || !Number.isFinite(Number(dir))) return null;
  return Math.floor(((((Number(dir) % 360) + 360) % 360 + 22.5) % 360) / 45);
}

// Mínimos cuadrados o = a + b·p.
export function rectaMinimos(pares) {
  const n = pares.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const q of pares) { sx += q.p; sy += q.o; sxx += q.p * q.p; sxy += q.p * q.o; }
  const den = n * sxx - sx * sx;
  if (!(Math.abs(den) > 1e-9)) return { a: sy / n - sx / n, b: 1, n };
  const b = (n * sxy - sx * sy) / den;
  return { a: (sy - b * sx) / n, b, n };
}

const r3 = (x) => +x.toFixed(3);

// pares: [{ boya, p (modelo m/s), dir (modelo °), o (medido m/s) }]
export function entrenarViento(pares, { kBoya = K_BOYA, kSector = K_SECTOR } = {}) {
  const buenos = (pares || []).filter((q) => Number.isFinite(q.p) && Number.isFinite(q.o));
  const g = rectaMinimos(buenos);
  if (!g || buenos.length < MIN_PARES) return null;
  const porBoya = {};
  for (const q of buenos) (porBoya[q.boya] ||= []).push(q);
  const boyas = {};
  for (const [c, ps] of Object.entries(porBoya)) {
    const l = rectaMinimos(ps);
    if (!l) continue;
    const w = ps.length / (ps.length + kBoya);
    const a = w * l.a + (1 - w) * g.a, b = w * l.b + (1 - w) * g.b;
    const sectores = {};
    const porSector = {};
    for (const q of ps) { const s = sectorDe(q.dir); if (s !== null) (porSector[s] ||= []).push(q); }
    for (const [s, qs] of Object.entries(porSector)) {
      let num = 0, den = 0;
      for (const q of qs) { num += q.o; den += Math.max(0, a + b * q.p); }
      if (!(den > 0)) continue;
      const ws = qs.length / (qs.length + kSector);
      sectores[s] = r3(Math.min(LIMITES_SECTOR[1], Math.max(LIMITES_SECTOR[0], 1 + ws * (num / den - 1))));
    }
    boyas[c] = { a: r3(a), b: r3(b), n: ps.length, sectores };
  }
  return { global: { a: r3(g.a), b: r3(g.b), n: buenos.length }, boyas };
}

// Pata A. `boya` = código de la boya del punto (o null: global).
export function corregirViento(ws, dir, par, boya = null) {
  if (!Number.isFinite(ws)) return null;
  if (!par?.global) return ws;
  const pb = (boya !== null && par.boyas?.[boya]) || null;
  const { a, b } = pb || par.global;
  const s = sectorDe(dir);
  const f = pb && s !== null ? (pb.sectores?.[s] ?? 1) : 1;
  return Math.max(0, a + b * ws) * f;
}

export function metricasViento(errores, observados = null) {
  const n = errores.length;
  if (!n) return { n: 0, mae: null, sesgo: null, fiabilidad: null };
  const mae = errores.reduce((s, e) => s + Math.abs(e), 0) / n;
  const sesgo = errores.reduce((s, e) => s + e, 0) / n;
  const fiab = Math.round((100 * errores.filter((e) => Math.abs(e) <= TOLERANCIA_MS).length) / n);
  const r = { n, mae: +mae.toFixed(2), sesgo: +sesgo.toFixed(2), fiabilidad: fiab };
  if (observados) {
    const fuertes = errores.filter((_, i) => observados[i] >= 10);
    r.fuerte_n = fuertes.length;
    r.fiabilidad_fuerte = fuertes.length ? Math.round((100 * fuertes.filter((e) => Math.abs(e) <= TOLERANCIA_MS).length) / fuertes.length) : null;
  }
  return r;
}

export const MODULO_VIENTO = {
  id: "viento",
  variables: VARIABLES_VIENTO,
  salida: { nombre: "viento a ras de mar", unidad: "m/s" },
  // estado.viento = { velocidad (modelo, m/s), dir }; punto = { boya, par }
  predecir(estado, { par, boya = null } = {}) {
    const v = corregirViento(estado?.viento?.velocidad, estado?.viento?.dir, par, boya);
    if (v === null) return null;
    return { valor: +v.toFixed(2), min: Math.max(0, +(v - TOLERANCIA_MS).toFixed(2)), max: +(v + TOLERANCIA_MS).toFixed(2) };
  },
  // Pata B: qué viento del modelo haría falta para medir `observado`.
  invertir(observado, estado, { par, boya = null } = {}) {
    if (!Number.isFinite(observado)) return null;
    const f = (ws) => corregirViento(ws, estado?.viento?.dir, par, boya);
    let lo = 0, hi = 60;
    if (observado < f(lo) || observado > f(hi)) return null;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < observado) lo = m; else hi = m; }
    return { viento: { velocidad: +((lo + hi) / 2).toFixed(2) } };
  },
  verdad: ["anemómetros de las boyas de Puertos del Estado (marca de calidad 1)"],
  benchmark: "datos-robots/viento/BENCHMARK.md",
  aprendizaje: ".github/workflows/fuentes-gratuitas.yml (job comparativa, los domingos)",
};

// --- En la app (/prevision) ---------------------------------------------------
// Verdad y parámetros van referidos a 10 m (la altura estándar a la que dan
// el viento todas las previsiones): la medida de la boya (~3 m) se sube a
// 10 m con el perfil logarítmico antes de aprender (benchmark.mjs), así la
// cifra se compara con lo que enseñan las demás apps y el índice sigue
// leyendo lo mismo. Los parámetros de una boya solo se usan en los spots a
// ≤ RADIO_BOYA_KM de ella y con ≥ MIN_PARES_BOYA pares: con la boya vecina
// a 57 km o más ya acierta menos que la recta global (medido el 1/1,
// validación «con la boya vecina»), y las coordenadas de las boyas de
// fuera son aproximadas.
export const RADIO_BOYA_KM = 10;
export const MIN_PARES_BOYA = 500;
const KMH = 3.6;

export function kmEntre(a, b) {
  const t = Math.PI / 180;
  return 6371 * Math.hypot((b.lon - a.lon) * t * Math.cos(((a.lat + b.lat) / 2) * t), (b.lat - a.lat) * t);
}

// datos = functions/_lib/viento-datos.js; boyas = [{ codigo, lat, lon }].
// -> { boya, fiabilidad } o null si no hay parámetros (la app usa MET tal cual).
export function vientoDeSpot(datos, spot, boyas = []) {
  if (!datos?.global || !spot) return null;
  let mejor = null;
  for (const b of boyas) {
    const pb = datos.boyas?.[String(b.codigo)];
    if (!pb || !(pb.n >= MIN_PARES_BOYA)) continue;
    const d = kmEntre(spot, b);
    if (d <= RADIO_BOYA_KM && (!mejor || d < mejor.d)) mejor = { d, codigo: String(b.codigo) };
  }
  const boya = mejor ? mejor.codigo : null;
  const fiab = boya !== null ? datos.fiabilidad?.boyas?.[boya] : datos.fiabilidad?.global;
  return { boya, fiabilidad: Number.isFinite(fiab) ? fiab : (datos.fiabilidad?.global ?? null) };
}

// km/h del modelo -> km/h corregidos (una cifra decimal), o el mismo valor si
// no hay selección (sin parámetros).
export function corregirKmh(kmh, dir, datos, sel) {
  if (!Number.isFinite(kmh)) return kmh;
  if (!sel || !datos?.global) return kmh;
  const v = corregirViento(kmh / KMH, dir, datos, sel.boya);
  return Math.round(v * KMH * 10) / 10;
}
