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

// disparador: true = solo cuando sus datos lo piden (temporal en la previsión).
// necesitaFecha: true = baja los datos del día de publicación (--fecha).
// antelacionDias: hueco de publicación desde mañana (1) en vez de pasado mañana (2).
export const FORMATOS = [sst, temporal, corrientes];

export function formato(id) {
  const f = FORMATOS.find((x) => x.id === id);
  if (!f) throw new Error(`formato desconocido: ${id}`);
  return f;
}
