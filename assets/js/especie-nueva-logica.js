// assets/js/especie-nueva-logica.js — «¿Falta tu especie? Envíanosla y la
// añadimos» (2026-12-24, Mikel: «Si es una especie que no está, botón para
// enviárnosla y la creamos»). Lógica pura compartida por la ventana
// (assets/js/especie-nueva.js), el servidor (functions/especie-nueva.js) y
// los tests (test/especie-nueva.test.js).
//
// Va por el buzón de «💬 Ideas y mejoras» (public.sugerencias), sin SQL
// nuevo: la categoría «especie» es una fila de tipo 'otra' cuyo texto empieza
// por PREFIJO. Así comparte el límite anti-spam del buzón (10 en 24 h, el
// trigger de la tabla), la lista de admin y la línea del informe diario.

export const PREFIJO = "🐟 Especie nueva: ";
export const MAX_NOMBRE = 80;
export const MAX_CIENTIFICO = 100;
export const MAX_ZONA = 80;
// Foto ya recodificada en el navegador (JPEG, ≤ 1000 px, sin EXIF): ~150 KB
// normalmente. Tope en base64 para que el email siga siendo ligero.
export const MAX_FOTO_B64 = 900_000;
export const LADO_FOTO = 1000;

const limpiar = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// ¿Es una fila del buzón de la categoría «especie»?
export function esEspecieNueva(fila) {
  return !!fila && fila.tipo === "otra" && String(fila.texto || "").startsWith(PREFIJO);
}

// El nombre común de una fila «especie» (para el informe y el admin).
export function nombreDeTexto(texto) {
  const t = String(texto || "");
  if (!t.startsWith(PREFIJO)) return "";
  return t.slice(PREFIJO.length).split("\n")[0].trim();
}

// Base64 de un JPEG (sin el «data:image/jpeg;base64,» si viene).
export function fotoJpeg(valor) {
  if (valor == null || valor === "") return { ok: true, foto: null };
  const b64 = String(valor).replace(/^data:image\/jpeg;base64,/, "");
  if (b64.length > MAX_FOTO_B64) return { ok: false, error: "foto_grande" };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || !b64.startsWith("/9j/")) return { ok: false, error: "foto" };
  return { ok: true, foto: b64 };
}

// Lo que manda la ventana → datos limpios, o { ok: false, error }.
export function normalizarEnvio(cuerpo = {}) {
  const nombre = limpiar(cuerpo.nombre, MAX_NOMBRE);
  if (!nombre) return { ok: false, error: "nombre" };
  const foto = fotoJpeg(cuerpo.foto);
  if (!foto.ok) return foto;
  return {
    ok: true,
    datos: {
      nombre,
      cientifico: limpiar(cuerpo.cientifico, MAX_CIENTIFICO) || null,
      zona: limpiar(cuerpo.zona, MAX_ZONA) || null,
      idioma: ["es", "en", "pt"].includes(cuerpo.idioma) ? cuerpo.idioma : null,
      pagina: String(cuerpo.pagina || "").split(/[?#]/)[0].slice(0, 200) || null,
      foto: foto.foto,
    },
  };
}

// Texto de la fila de public.sugerencias (≤ 2.000 caracteres por la tabla).
export function textoSugerencia({ nombre, cientifico = null, zona = null, foto = null }) {
  return [
    `${PREFIJO}${nombre}`,
    cientifico ? `Nombre científico: ${cientifico}` : null,
    zona ? `Zona: ${zona}` : null,
    foto ? "Foto: en el email" : null,
  ].filter(Boolean).join("\n").slice(0, 2000);
}
