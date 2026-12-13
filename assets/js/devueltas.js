// assets/js/devueltas.js
//
// Peces devueltos al mar en el diario (2026-12-13). Mikel: «¿Y si ha habido
// picadas pero de cabrillas que hemos devuelto al mar?» y «Que no sea
// obligatorio marcar. Habremos pescado unas 25 cabrillas, en todas partes.»
//
// Un recuento POR SALIDA, no pez a pez: una fila de `capturas` con
// devuelta = true y cantidad = 25 (migración
// 20261213120000_capturas_devueltas.sql), sin talla, peso ni foto. La hora y
// el punto son opcionales: null = «en toda la salida» (el aprendizaje lo
// reparte por la salida, no lo pone en un punto: scripts/aprendizaje/matriz.mjs).
// Nunca obliga a nada ni bloquea el concluir (concluir.js). Cuentan como
// capturas y picadas (cuentaCapturas usa la cantidad).
//
// Puro, sin DOM ni red: lo usa diario.html y lo prueba test/devueltas.test.js.
// Hasta que se aplique la migración las columnas no existen: el diario no
// enseña el botón (columnasDevueltas) y todo lo demás sigue igual.

export const MAX_CANTIDAD = 999;
// Las de siempre al devolver en el Cantábrico; el campo admite cualquier
// especie de la lista (datalist del catálogo).
export const ESPECIES_SUGERIDAS = ["Cabrilla", "Breca", "Faneca", "Pintarroja", "Sargo", "Jurel / chicharro", "Caballa / verdel", "Lubina"];

// «25», «unas 25», «~25», «25 cabrillas» -> 25; vacío o raro -> null.
export function leerCantidad(texto) {
  const m = /(\d{1,4})/.exec(String(texto ?? ""));
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_CANTIDAD) : null;
}

const horaValida = (h) => (/^([01]\d|2[0-3]):[0-5]\d/.test(String(h || "")) ? String(h).slice(0, 5) : null);

// Fila para insertar en capturas (o null si falta la especie o la cantidad).
export function filaDevuelta({ salidaId, especie, cantidad, hora = null, punto = null }) {
  const e = String(especie || "").trim().slice(0, 60);
  const n = Number.isInteger(cantidad) ? Math.min(Math.max(cantidad, 1), MAX_CANTIDAD) : leerCantidad(cantidad);
  if (!salidaId || !e || !n) return null;
  const p = punto && Number.isFinite(punto.lat) && Number.isFinite(punto.lon) ? { lat: +punto.lat.toFixed(5), lon: +punto.lon.toFixed(5) } : { lat: null, lon: null };
  return { salida_id: salidaId, especie: e, devuelta: true, cantidad: n, hora: horaValida(hora), ...p };
}

export const esDevuelta = (c) => c?.devuelta === true;

// Capturas que se quedan y recuentos devueltos, por separado.
export function separarCapturas(lista = []) {
  const guardadas = [], devueltas = [];
  for (const c of lista || []) (esDevuelta(c) ? devueltas : guardadas).push(c);
  return { guardadas, devueltas };
}

// Totales por especie: [{ especie, n }] en el orden en que aparecen.
export function totalesPorEspecie(lista = []) {
  const m = new Map();
  for (const c of lista || []) {
    const e = String(c?.especie || "?").trim();
    const n = Number.isInteger(c?.cantidad) && c.cantidad > 0 ? c.cantidad : 1;
    m.set(e, (m.get(e) || 0) + n);
  }
  return [...m.entries()].map(([especie, n]) => ({ especie, n }));
}

// «2 × Breca · 25 × Cabrilla devueltas» (los textos los pone quien llama:
// `devueltasTxt` es la palabra traducida).
export function textoResumen(guardadas = [], devueltas = [], devueltasTxt = "devueltas") {
  const g = totalesPorEspecie(guardadas).map((x) => `${x.n} × ${x.especie}`);
  const d = totalesPorEspecie(devueltas).map((x) => `${x.n} × ${x.especie} ${devueltasTxt}`);
  return [...g, ...d].join(" · ");
}
