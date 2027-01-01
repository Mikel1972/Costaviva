// assets/js/objetivo-salida.js
//
// A qué se iba en una salida del diario (2026-12-04, Mikel: «que no se pesque
// otro pez puede ser solo porque no se fue a pescar ese pez: el que va al
// chipirón no pesca lubina, porque el aparejo es específico»).
//
// Regla de Mikel cuando «¿Qué buscabas?» se deja en blanco, en este orden:
//   1. Se deduce de lo que sí se apuntó: técnica (eging -> calamar, sepia y
//      pulpo; surfcasting o fondo -> las de fondo y orilla de temporada en el
//      spot; spinning -> depredadores costeros...) y cebo o señuelo (potera ->
//      calamar). Tabla en assets/datos/objetivo-tecnica.json. Origen
//      «deducido».
//   2. Lo que se captura cuenta como buscado en esa salida, aunque no
//      estuviera en la lista.
//   3. Sin técnica, ni cebo, ni nada: origen «desconocido». Las capturas y
//      picadas cuentan como puntos positivos, pero un momento sin captura NO
//      es un intento fallido de ninguna especie (no se sabe qué se buscaba):
//      buscoEspecie() devuelve "desconocido" y el análisis lo excluye.
//   4. Guardar la salida en blanco nunca se bloquea; al concluir, como mucho,
//      un recordatorio suave (faltaObjetivo).
//
// Puro (navegador y Node). Test: test/objetivo-salida.test.js.

export const LO_QUE_SALGA = "lo_que_salga";
export const ORIGENES = ["declarado", "deducido", "desconocido", "observado"];
export const MAX_OPCIONES = 10;

export const normalizarTexto = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9/ ]+/g, " ").replace(/\s+/g, " ").trim();

const unicos = (xs) => [...new Set(xs.filter(Boolean))];

// Especies de una técnica según la tabla. `grupos`: grupos_especies de
// especies.json (reglas_expertas); `temporada`: ids de temporada en el spot
// (VA.especiesDeTemporada) o null si no se sabe.
export function especiesDeTecnica(tabla, tecnica, { grupos = {}, temporada = null } = {}) {
  const t = tabla?.tecnicas?.[tecnica];
  if (!t) return [];
  const lista = unicos([...(t.especies || []), ...(t.grupos || []).flatMap((g) => grupos?.[g]?.especies || [])]);
  if (!t.solo_temporada || !Array.isArray(temporada) || !temporada.length) return lista;
  const cruce = lista.filter((id) => temporada.includes(id));
  return cruce.length ? cruce : lista;
}

// Especies que delata un cebo o señuelo escrito a mano (palabra entera).
export function especiesDeCebo(tabla, texto) {
  const n = ` ${normalizarTexto(texto).replace(/\//g, " ")} `;
  if (!n.trim()) return [];
  const out = [];
  for (const c of tabla?.cebos || []) {
    if ((c.palabras || []).some((p) => n.includes(` ${normalizarTexto(p)} `))) out.push(...c.especies);
  }
  return unicos(out);
}

// especiesObjetivo: lo declarado (ids y/o LO_QUE_SALGA); tecnicas: las de la
// salida y las de sus capturas; cebos: textos de cebo/señuelo/aparejo;
// capturadas: ids de especies.json pescadas en la salida.
export function deducirObjetivo({ especiesObjetivo = [], tecnicas = [], cebos = [], capturadas = [], tabla = null, grupos = {}, temporada = null } = {}) {
  const declaradas = unicos((especiesObjetivo || []).map(String));
  const loQueSalga = declaradas.includes(LO_QUE_SALGA);
  const tec = unicos(tecnicas || []);
  const capt = unicos(capturadas || []);
  let especies = declaradas.filter((x) => x !== LO_QUE_SALGA);
  let origen = "declarado";
  const por = [];
  if (!declaradas.length) {
    const deTecnica = tec.flatMap((t) => especiesDeTecnica(tabla, t, { grupos, temporada }));
    const deCebo = (cebos || []).flatMap((c) => especiesDeCebo(tabla, c));
    if (deTecnica.length) por.push("tecnica");
    if (deCebo.length) por.push("cebo");
    especies = unicos([...deTecnica, ...deCebo]);
    origen = especies.length ? "deducido" : "desconocido";
  } else if (loQueSalga && !especies.length) {
    // «Lo que salga» con técnica: la técnica dice al menos qué podía salir.
    const deTecnica = tec.flatMap((t) => especiesDeTecnica(tabla, t, { grupos, temporada }));
    if (deTecnica.length) por.push("tecnica");
    especies = deTecnica;
  }
  // Regla 2: lo pescado cuenta como buscado.
  const añadidas = capt.filter((id) => !especies.includes(id));
  if (añadidas.length) por.push("captura");
  especies = unicos([...especies, ...capt]);
  return { especies, lo_que_salga: loQueSalga, origen, por, tecnicas: tec };
}

// ¿Se buscaba esta especie? "si" | "generico" (lo que salga, sin saber más) |
// "no" | "desconocido" (no se sabe qué se buscaba: nunca cuenta como intento
// fallido).
export function buscoEspecie(objetivo, especieId) {
  if (!objetivo || objetivo.origen === "desconocido") return (objetivo?.especies || []).includes(especieId) ? "si" : "desconocido";
  if ((objetivo.especies || []).includes(especieId)) return "si";
  if (objetivo.lo_que_salga) return "generico";
  return "no";
}

// Recordatorio suave al concluir: nada declarado ni técnica.
export function faltaObjetivo(salida) {
  const e = Array.isArray(salida?.especies_objetivo) ? salida.especies_objetivo : [];
  const t = Array.isArray(salida?.tecnicas_objetivo) ? salida.tecnicas_objetivo : [];
  return !e.length && !t.length && !String(salida?.cebo_objetivo || "").trim();
}

// Opciones cortas de «¿Qué buscabas?»: las del bloque «En este spot» del
// desplegable de especies (especies-captura.js), con su id de especies.json
// (las de la comunidad sin id no salen: no se pueden cruzar con el índice).
// enSpot: [{ nombre }]; catalogo: catalogoEspecies(); buscar: buscarEspecie.
export function opcionesObjetivo(enSpot, catalogo, buscar, max = MAX_OPCIONES) {
  const out = [];
  const vistos = new Set();
  for (const e of enSpot || []) {
    const c = buscar(catalogo, e.nombre);
    const id = c?.ids?.[0];
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    out.push({ id, nombre: e.nombre });
    if (out.length >= max) break;
  }
  return out;
}

// Lo que se guarda: ids sin repetir, LO_QUE_SALGA al final; null si vacío.
export function limpiarSeleccion(ids = [], validos = null) {
  const lista = unicos(ids.map(String)).filter((x) => x === LO_QUE_SALGA || !validos || validos.has(x));
  if (!lista.length) return null;
  return [...lista.filter((x) => x !== LO_QUE_SALGA), ...(lista.includes(LO_QUE_SALGA) ? [LO_QUE_SALGA] : [])].slice(0, 20);
}
