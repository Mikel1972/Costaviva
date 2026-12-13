// assets/js/concluir.js
//
// Qué falta para poder concluir una jornada (2026-11-10, Mikel: "cuando se
// concluye jornada, si algo falta debe ser revisado en el momento y no
// permitir concluir jornada"). Puro, sin DOM: lo usa diario.html y lo
// prueban los tests. Devuelve claves de i18n con sus variables.
//
// Obligatorio: hora de fin, las picadas (un número, también 0 con
// «Ninguna») y la hora de cada captura. Lo demás (talla, peso, cebo...) es
// opcional y no bloquea.
//
// Con capturas, las picadas ya no faltan: cada captura cuenta como una picada
// (picadasMostradas). Las devueltas al mar apuntadas «en toda la salida» (sin
// hora, 2026-12-13) nunca bloquean: son opcionales.
export function pendientesConcluir(salida, capturas = []) {
  const out = [];
  if (!salida?.hora_fin) out.push({ clave: "diario.falta.hora_fin" });
  if (picadasMostradas(salida, cuentaCapturas(capturas)) === null) out.push({ clave: "diario.falta.picadas" });
  capturas.forEach((c, i) => {
    if (!c?.hora && !c?.devuelta) out.push({ clave: "diario.falta.hora_captura", vars: { especie: c?.especie || "?", n: i + 1 } });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Picadas en total (2026-12-13, Mikel: dos brecas sacadas y «0 picadas»).
// Hasta ahora salidas_pesca.picadas eran solo las picadas SIN sacar el pez
// (2026-11-08) y la actividad era picadas + capturas. Desde hoy es el TOTAL de
// picadas: cada captura (también las devueltas al mar, con su `cantidad`)
// implica una picada, así que lo guardado nunca es menor que las capturas,
// sin pisar un número mayor que haya puesto el pescador. Las filas con el
// número nuevo llevan indice_factores.picadas_total = true (jsonb que ya
// existe, sin migración): el aprendizaje (scripts/aprendizaje/casos.mjs) sabe
// así si sumar las capturas (filas antiguas) o no (filas nuevas). Una fila
// antigua se convierte al tocarla: total = sin sacar + capturas (exacto).
export const MARCA_PICADAS_TOTAL = "picadas_total";

// Peces de una lista de capturas: cada fila cuenta 1, o su `cantidad` (las
// devueltas al mar apuntadas de golpe, «unas 25 cabrillas»).
export function cuentaCapturas(capturas = []) {
  return (capturas || []).reduce((n, c) => n + (Number.isInteger(c?.cantidad) && c.cantidad > 0 ? c.cantidad : 1), 0);
}

export function esPicadasTotal(salida) {
  return salida?.indice_factores?.[MARCA_PICADAS_TOTAL] === true;
}

// Picadas en total que se enseñan: null si no se apuntaron y no hay capturas.
export function picadasMostradas(salida, nCapturas = 0) {
  const p = Number.isInteger(salida?.picadas) ? salida.picadas : null;
  const n = Number.isInteger(nCapturas) && nCapturas > 0 ? nCapturas : 0;
  if (p === null) return n > 0 ? n : null;
  return esPicadasTotal(salida) ? Math.max(p, n) : p + n;
}

// Lo que hay que escribir en salidas_pesca para que las picadas queden en
// total y al menos las capturas: { picadas, indice_factores } o null si ya
// está bien. `valor`: el total que pide el pescador (formulario o −/+); sin
// él, el que se enseña.
export function picadasAGuardar(salida, nCapturas = 0, valor = undefined) {
  const n = Number.isInteger(nCapturas) && nCapturas > 0 ? nCapturas : 0;
  const base = valor === undefined ? picadasMostradas(salida, n) : (Number.isInteger(valor) ? valor : null);
  const picadas = base === null ? (n > 0 ? n : null) : Math.min(999, Math.max(base, n));
  if (picadas === null && !Number.isInteger(salida?.picadas)) return null;
  if (esPicadasTotal(salida) && salida.picadas === picadas) return null;
  return { picadas, indice_factores: { ...(salida?.indice_factores || {}), [MARCA_PICADAS_TOTAL]: true } };
}
