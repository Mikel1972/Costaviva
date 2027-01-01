// scripts/robots/metricas-logica.mjs — salud medida de cada robot (sin IA,
// sin red): duración mediana y p90, % de éxito y fallos seguidos en los
// últimos 30 días, a partir de las ejecuciones de la API de GitHub Actions.
// Lo usa scripts/robots/metricas.mjs (que sí baja las ejecuciones) para
// añadir estos campos a los nodos de datos-robots/robots/mapa.json.
// Test: test/mapa-robots.test.js.

const FALLO = new Set(["failure", "timed_out", "startup_failure"]);
const NO_CUENTA = new Set(["skipped", "cancelled", "neutral", "action_required", "stale"]);

// Duración en minutos de una ejecución de la API (run_started_at → updated_at).
export function duracionMin(run) {
  const a = Date.parse(run.run_started_at || run.a || "");
  const u = Date.parse(run.updated_at || run.u || "");
  if (!Number.isFinite(a) || !Number.isFinite(u) || u < a) return null;
  return (u - a) / 60000;
}

export function percentil(valores, p) {
  const v = valores.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!v.length) return null;
  const i = (v.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}

const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

// Mayor timeout-minutes del YAML (el límite que puede cortar la ejecución).
// Sin ninguno, GitHub corta a los 360 min.
export function limiteMin(textoYaml) {
  const v = [...String(textoYaml || "").matchAll(/^\s*timeout-minutes:\s*(\d+)/gm)].map((m) => Number(m[1]));
  return v.length ? Math.max(...v) : 360;
}

// runs: ejecuciones de la API (cualquier orden), de la rama main.
// Devuelve null si no hay ninguna terminada en la ventana.
export function metricasDeEjecuciones(runs, { ahora = Date.now(), dias = 30, limite = null } = {}) {
  const desde = ahora - dias * 86400000;
  const terminadas = (runs || [])
    .filter((r) => (r.status || r.s) === "completed")
    .filter((r) => Date.parse(r.run_started_at || r.a || r.created_at || "") >= desde)
    .sort((x, y) => Date.parse(y.run_started_at || y.a) - Date.parse(x.run_started_at || x.a));
  if (!terminadas.length) return null;
  const concl = (r) => r.conclusion || r.c || "";
  const cuentan = terminadas.filter((r) => !NO_CUENTA.has(concl(r)));
  const exitos = cuentan.filter((r) => concl(r) === "success");
  const fallos = cuentan.filter((r) => FALLO.has(concl(r)));
  let seguidos = 0;
  for (const r of cuentan) { if (FALLO.has(concl(r))) seguidos++; else break; }
  const dur = exitos.concat(fallos).map(duracionMin);
  const p90 = percentil(dur, 0.9);
  // Últimos 7 días: separa una racha vieja ya resuelta de un fallo de ahora.
  const desde7 = ahora - 7 * 86400000;
  const c7 = cuentan.filter((r) => Date.parse(r.run_started_at || r.a) >= desde7);
  const e7 = c7.filter((r) => concl(r) === "success").length;
  const ultimoExito = exitos[0] ? (exitos[0].run_started_at || exitos[0].a) : null;
  const m = {
    ejecuciones_30d: terminadas.length,
    exito_30d_pct: cuentan.length ? Math.round((1000 * exitos.length) / cuentan.length) / 10 : null,
    exito_7d_pct: c7.length ? Math.round((1000 * e7) / c7.length) / 10 : null,
    fallos_30d: fallos.length,
    canceladas_30d: terminadas.filter((r) => concl(r) === "cancelled").length,
    fallos_seguidos: seguidos,
    duracion_mediana_min: r1(percentil(dur, 0.5)),
    duracion_p90_min: r1(p90),
    minutos_30d: Math.round(dur.reduce((s, x) => s + (x || 0), 0)),
    ultimo_exito: ultimoExito,
  };
  if (limite) {
    m.limite_min = limite;
    m.cerca_del_limite = p90 != null && p90 >= 0.8 * limite;
  }
  return m;
}

// Señales para el comité: qué robot está saturado o roto (criterios del
// momento 0, 2027-01-01). Devuelve una lista de textos cortos.
export function alertasDe(m) {
  if (!m) return [];
  const a = [];
  if (m.fallos_seguidos >= 3) a.push(`${m.fallos_seguidos} fallos seguidos`);
  if (m.exito_7d_pct != null && m.exito_7d_pct < 90) a.push(`éxito 7 d ${m.exito_7d_pct} %`);
  else if (m.exito_30d_pct != null && m.exito_30d_pct < 90) a.push(`éxito 30 d ${m.exito_30d_pct} % (7 d bien)`);
  if (m.cerca_del_limite) a.push(`p90 ${m.duracion_p90_min} min, cerca del límite de ${m.limite_min}`);
  else if (m.duracion_p90_min != null && m.duracion_p90_min > 15) a.push(`p90 ${m.duracion_p90_min} min`);
  return a;
}
