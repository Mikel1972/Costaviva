// scripts/marketing/reels-datos/terminos.mjs — palabras que no salen en los
// textos de los reels (2026-12-14, decisión de Mikel tras el comentario de un
// seguidor): nunca «mar vasco». El mar es el golfo de Bizkaia; si se habla de
// la costa, el Cantábrico. Vale para los rótulos, pies e Issues que se generen
// a partir de ahora (robot de reels de datos y «Vacía el mar»); los Issues ya
// publicados no se tocan. Lógica pura: test/sin-mar-vasco.test.js.

// «mar vasco», «Mar Vasco», «mar  vasco», «mar&nbsp;vasco», «mar<br>vasco»,
// y sus versiones en inglés y portugués.
export const VETADOS = [
  /\bmar(?:\s|&nbsp;|<br\s*\/?>)+vasc[oa]s?\b/i,
  /\bbasque(?:\s|&nbsp;|<br\s*\/?>)+sea\b/i,
  /\bmar(?:\s|&nbsp;|<br\s*\/?>)+basco\b/i,
];

const SEP = "(?:\\s|&nbsp;|<br\\s*\\/?>)+";
const mayus = (s, como) => (como[0] === como[0].toUpperCase() ? s[0].toUpperCase() + s.slice(1) : s);

// Cambia la expresión vetada por la buena. «costa del mar vasco» → «costa del
// Cantábrico»; en lo demás, «golfo de Bizkaia» («Bay of Biscay», «golfo da
// Biscaia»).
export function corregirTerminos(texto) {
  if (typeof texto !== "string") return texto;
  return texto
    .replace(new RegExp(`\\b(costas?${SEP}del${SEP})mar${SEP}vasc[oa]s?\\b`, "gi"), "$1Cantábrico")
    .replace(new RegExp(`\\bmar${SEP}vasc[oa]s?\\b`, "gi"), (m) => mayus("golfo de Bizkaia", m))
    .replace(new RegExp(`\\bthe${SEP}basque${SEP}sea\\b`, "gi"), (m) => mayus("the Bay of Biscay", m))
    .replace(new RegExp(`\\bbasque${SEP}sea\\b`, "gi"), "Bay of Biscay")
    .replace(new RegExp(`\\bmar${SEP}basco\\b`, "gi"), (m) => mayus("golfo da Biscaia", m));
}

export function tieneVetados(texto) {
  return typeof texto === "string" && VETADOS.some((r) => r.test(texto));
}

// Corrige todas las cadenas de un objeto (rótulos, cierre...).
export function corregirTodo(x) {
  if (typeof x === "string") return corregirTerminos(x);
  if (Array.isArray(x)) return x.map(corregirTodo);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, corregirTodo(v)]));
  return x;
}
