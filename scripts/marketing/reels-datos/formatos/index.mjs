// Formatos del robot de reels de datos. Un formato nuevo = un módulo en esta
// carpeta con la misma forma que sst.mjs:
//   id                 nombre corto (va en la campaña y en las métricas)
//   zonas(zona)        true si sabe hacer esa zona (zonas.json)
//   scripts            { descargar, analizar, render } (rutas desde reels-datos/)
//                      con los mismos argumentos que los de sst/
//   guion(cifras, zona, { preferencias, ultimo, forzado }) -> guion o null
//                      (null = los datos no dan para un gancho honesto)
//   pie(guion, zona, cifras, { campana, red }) -> texto de Instagram/Facebook
// y añadirlo a la lista de abajo. El aprendizaje lo puntúa solo.
import sst from "./sst.mjs";
import temporal from "./temporal.mjs";
import corrientes from "./corrientes.mjs";
// Formatos nuevos (2026-12-13, ideas de mapped.earth elegidas por Mikel).
import frentes from "./frentes.mjs";
import bonito from "./bonito.mjs";
import afloramiento from "./afloramiento.mjs";
import pluma from "./pluma.mjs";
import viento from "./viento.mjs";
import faros from "./faros.mjs";
// «Vacía el mar» (2026-12-13, prioridad de Mikel con cadencia).
import vacia from "./vacia.mjs";

// disparador: true = solo cuando sus datos lo piden (temporal, afloramiento,
//   pluma de río, viento del finde); se miran en este orden.
// temporada / cadaDias / unaVezPorZona / cuota / activo: ver calendario.mjs.
// clave(cifras) / fuerza(cifras): para no repetir un suceso y ordenar zonas.
// necesitaFecha: true = baja los datos del día de publicación (--fecha).
// antelacionDias: hueco de publicación desde mañana (1) en vez de pasado mañana (2).
// prior: puntuación de partida mientras no tiene métricas propias (vacia).
// cifras(zona) / renderizar({ guion, salida, hoja, semilla }): formatos en JS,
// sin scripts de Python (vacia).
export const FORMATOS = [sst, temporal, corrientes, frentes, bonito, faros, pluma, afloramiento, viento, vacia];

export function formato(id) {
  const f = FORMATOS.find((x) => x.id === id);
  if (!f) throw new Error(`formato desconocido: ${id}`);
  return f;
}
