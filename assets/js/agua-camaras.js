// assets/js/agua-camaras.js
// Interruptor único del color del agua de las cámaras (turbidez relativa de
// `turbidez_historico`, scripts/turbidez/medir-turbidez.mjs).
//
// Apagado el 2027-01-02 (Mikel, tras la auditoría de #1226): la lectura no es
// fiable. Mundaka congelada desde el 25/10 y seguía guardándose; la métrica
// promedia la saturación del 65 % de abajo de UN fotograma (arena, rocas,
// edificios); el ruido de un día a otro es casi todo el rango de 90 días; y
// contradijo el temporal (Cangas «más clara que el 95 %» el 21/12).
//
// Con `false`, nada de lo que ve un usuario usa esa lectura: ni la línea
// «💧 Agua» de la app, ni «💧 Agua hoy» de las fichas públicas, ni la fila
// «Agua (cámara)» de /tabla (tampoco su predicción), ni el índice de pesca
// («agua clara/turbia» en el porqué), ni los emails. La recogida sigue igual
// (turbidez.yml escribe cada día y /prevision la sigue sirviendo a robots,
// vigía de frescura y aprendizaje), así que el histórico se va llenando.
// Se vuelve a poner `true` cuando el CAD valide una métrica nueva.
// Test: test/agua-camaras.test.js.
export const AGUA_CAMARAS_VISIBLE = false;

// `turbidez` de /prevision ({ slug: { etiqueta, actualizado, … } }) -> lo
// que pueden usar las vistas y cálculos que ve un usuario: todo, o nada.
export function turbidezDeUsuario(mapa) {
  return AGUA_CAMARAS_VISIBLE && mapa && typeof mapa === "object" ? mapa : {};
}
