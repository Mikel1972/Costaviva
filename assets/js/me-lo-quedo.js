// assets/js/me-lo-quedo.js — «¿Me la puedo quedar?» tras identificar una
// captura con una foto (2027-01-03, Mikel: «Sí, hazlo»). Lógica pura, sin
// DOM ni red ni IA: junta la especie identificada, la talla (la que estima
// la foto, con su margen, o la que escribe el usuario), la talla mínima de
// ESA zona (especies.json → talla_minima, elegida con tallasParaRegion) y la
// veda de ese mes (especies.json → vedas, vedaActiva). La usa diario.html.
// Test: test/me-lo-quedo.test.js.
//
// Nunca se inventa un límite: sin talla mínima registrada para la zona, se
// dice. Con la talla de la foto se tiene en cuenta su margen: si el límite
// cae dentro de «talla ± margen», no hay ✅, sino «compruébalo con la regla».

import { tallasParaRegion, vedaActiva, enEuskadi } from "./ventana-actividad.js";

// Margen por defecto de una talla sacada de una foto sin margen: 10 % (como
// mínimo 2 cm). Si el usuario la escribe, se da por medida.
export function margenFoto(talla, margen) {
  if (Number.isFinite(margen) && margen >= 0) return margen;
  return Math.max(2, Math.round(talla * 0.1));
}

// Último día de la veda que empieza (o sigue) en `fecha`: se avanza mes a mes
// mientras el mes esté en `meses`. Todo el año → null (no hay «hasta»).
export function finVeda(meses, fecha = new Date()) {
  const set = new Set((meses || []).map(Number));
  if (set.size >= 12) return null;
  let y = fecha.getFullYear();
  let m = fecha.getMonth() + 1;
  if (!set.has(m)) return null;
  for (let i = 0; i < 12 && set.has(m); i++) {
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  // Día anterior al primer día del primer mes fuera de la veda.
  return new Date(y, m - 1, 0);
}

// Talla mínima y veda de una especie en un punto y una fecha.
//   especie: la de especies.json; region: regionPescaPorCoordenadas.
//   → { minima: { cm, t } | null, veda: { tipo, hasta, todoElAnio, v } | null }
export function normaDe(especie, { region, lat, lon, fecha = new Date() } = {}) {
  if (!especie || !region) return { minima: null, veda: null };
  const t = tallasParaRegion(especie, region, Number.isFinite(lat) && Number.isFinite(lon) && enEuskadi(lat, lon)).find((x) => x.valor_cm != null);
  const v = vedaActiva(especie, region, fecha.getMonth() + 1);
  const todo = !!v && new Set(v.meses || []).size >= 12;
  return {
    minima: t ? { cm: Number(t.valor_cm), t } : null,
    veda: v ? { tipo: v.tipo || "veda", hasta: todo ? null : finVeda(v.meses, fecha), todoElAnio: todo, v } : null,
  };
}

// La decisión. talla en cm (o null); margen: el de la foto (null si la
// escribió el usuario: medida = "usuario").
//   → { estado, talla, margen, minima, hasta }
//   estado: "veda" | "quedar" | "devolver" | "comprobar" | "sin_minima" | "sin_talla"
export function decidir({ talla, margen = null, medida = "foto", minima = null, veda = null } = {}) {
  const tallaOk = Number.isFinite(talla) && talla > 0 ? talla : null;
  const m = tallaOk != null && medida === "foto" ? margenFoto(tallaOk, margen) : 0;
  const base = { talla: tallaOk, margen: medida === "foto" && tallaOk != null ? m : null, minima: minima?.cm ?? null, hasta: veda?.hasta ?? null };
  if (veda) return { ...base, estado: "veda", tipoVeda: veda.tipo, todoElAnio: !!veda.todoElAnio };
  if (!minima || !Number.isFinite(minima.cm)) return { ...base, estado: tallaOk == null ? "sin_talla" : "sin_minima" };
  if (tallaOk == null) return { ...base, estado: "sin_talla" };
  if (tallaOk - m >= minima.cm) return { ...base, estado: "quedar" };
  if (tallaOk + m < minima.cm) return { ...base, estado: "devolver" };
  return { ...base, estado: "comprobar" };
}
