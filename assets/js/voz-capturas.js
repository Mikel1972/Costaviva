// assets/js/voz-capturas.js
//
// Apuntar capturas por voz en el diario (2027-01-01, Mikel: «Haz todo»).
// Con las manos mojadas, en la roca o en el barco, es más fácil decir «dos
// sargos y una lubina de 45» que abrir el formulario tres veces.
//
// El reconocimiento lo hace el propio navegador (Web Speech API:
// SpeechRecognition / webkitSpeechRecognition): ni API de pago, ni IA, ni se
// sube audio a ningún sitio nuestro. Si el navegador no lo tiene, el botón
// no sale (hayReconocimiento).
//
// Este módulo es PURO (sin DOM ni red): convierte el texto que devuelve el
// navegador en líneas { nombre, especie_id, cantidad, talla_cm, peso_g,
// devuelta } usando el catálogo del desplegable del diario
// (EspeciesCaptura.catalogoEspecies: nombres de especies.json en todos los
// idiomas, científico, las 7 de siempre, la comunidad) y, si se pasan, los
// sinónimos verificados de `sinonimos_especie`. Nada de nombres inventados:
// «txitxarro» y «berdel» están en especies.json; la grafía vasca «tx» se lee
// también como «ch» (txipirón → chipirón), que es como suena.
//
// Qué entiende:
//   «dos sargos y una lubina»            → sargo ×2, lubina ×1
//   «tres txitxarros»                    → jurel ×3
//   «un sargo de 32»                     → sargo ×1, 32 cm
//   «una lubina de 45 centímetros»       → lubina ×1, 45 cm
//   «una lubina de 2 kilos»              → lubina ×1, 2000 g
//   «25 cabrillas devueltas»             → cabrilla ×25, devuelta
//   números en palabra (uno..veinte, «treinta y dos», «un par de», «media
//   docena») o en cifra; plurales; sin acentos ni mayúsculas; es, pt y en.
// Lo que no reconoce lo devuelve en `sinReconocer` para decirlo en pantalla.
//
// Test: test/voz-capturas.test.js.

import { catalogoEspecies, normNombre } from "./especies-captura.js";

export const MAX_CANTIDAD = 30;
export const TALLA_MIN_CM = 1;
export const TALLA_MAX_CM = 300;
export const PESO_MAX_G = 300000;

// Idioma del reconocimiento del navegador según el de la app.
export function idiomaReconocimiento(idioma, locale = null) {
  if (locale && /^(es|pt|en)-[A-Z]{2}$/.test(locale)) return locale;
  return { es: "es-ES", pt: "pt-PT", en: "en-GB" }[idioma] || "es-ES";
}

// El constructor del navegador, o null (entonces no se enseña el botón).
export function constructorReconocimiento(w = globalThis) {
  return w?.SpeechRecognition || w?.webkitSpeechRecognition || null;
}
export const hayReconocimiento = (w = globalThis) => typeof constructorReconocimiento(w) === "function";

// ---------------------------------------------------------------------------
// Texto → palabras
// ---------------------------------------------------------------------------

// Sin acentos ni mayúsculas, la puntuación fuera. Los decimales («1,5»,
// «1.5») se quedan juntos; «45cm» se separa en «45 cm».
export function normalizarDictado(texto) {
  return String(texto ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/(\d)[.,](\d)/g, "$1\u0000$2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/[^a-z0-9\u0000ñ]+/g, " ")
    .replace(/\u0000/g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

// Formas posibles de una palabra sin plural (y la vasca «tx» como «ch»).
// Se compara por intersección: «lubinas»/«lubina», «jureles»/«jurel»,
// «peces»/«pez», «tainhas»/«tainha», «carapaus»/«carapau»,
// «txitxarroak»/«txitxarro».
export function formas(palabra) {
  const w = String(palabra || "");
  const f = new Set([w]);
  if (w.length > 3) {
    if (w.endsWith("s") && !w.endsWith("ss")) f.add(w.slice(0, -1));
    if (w.endsWith("es")) f.add(w.slice(0, -2));
    if (w.endsWith("ces")) f.add(`${w.slice(0, -3)}z`);
    if (w.endsWith("oes") || w.endsWith("aes")) f.add(`${w.slice(0, -3)}ao`);
    if (w.endsWith("ak")) { f.add(w.slice(0, -1)); f.add(w.slice(0, -2)); }
  }
  for (const x of [...f]) if (x.includes("tx")) f.add(x.replace(/tx/g, "ch"));
  return f;
}
const coinciden = (a, b) => {
  for (const x of a) if (b.has(x)) return true;
  return false;
};

// ---------------------------------------------------------------------------
// Números
// ---------------------------------------------------------------------------

const UNIDADES = {
  es: { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, cien: 100, ciento: 100 },
  pt: { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezasseis: 16, dezesseis: 16, dezassete: 17, dezessete: 17, dezoito: 18, dezanove: 19, dezenove: 19, vinte: 20, cem: 100, cento: 100 },
  en: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, hundred: 100 },
};
const DECENAS = {
  es: { veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 },
  pt: { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 },
  en: { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 },
};
const Y_NUMERO = { es: ["y"], pt: ["e"], en: [] };
// «un par de», «media docena», «una docena» (solo cantidades).
const GRUPOS = {
  es: [[["un", "par", "de"], 2], [["un", "par"], 2], [["media", "docena", "de"], 6], [["media", "docena"], 6], [["una", "docena", "de"], 12], [["una", "docena"], 12], [["docena", "de"], 12]],
  pt: [[["um", "par", "de"], 2], [["um", "par"], 2], [["meia", "duzia", "de"], 6], [["meia", "duzia"], 6], [["uma", "duzia", "de"], 12], [["uma", "duzia"], 12]],
  en: [[["a", "couple", "of"], 2], [["a", "pair", "of"], 2], [["half", "a", "dozen"], 6], [["a", "dozen"], 12]],
};

const lenguaNum = (idioma) => (UNIDADES[idioma] ? idioma : "es");

// Número que empieza en tokens[i]: { valor, fin } (fin = índice siguiente)
// o null. `partirAntesDeEspecie`: en «de treinta y una lubina» el «y una» es
// la siguiente captura, no 31 (se mira con `esEspecieEn`).
function leerNumero(tokens, i, idioma, esEspecieEn = () => false, { grupos = false, partirAntesDeEspecie = false } = {}) {
  const l = lenguaNum(idioma);
  const t = tokens[i];
  if (t == null) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return { valor: Number(t), fin: i + 1 };
  if (grupos) {
    for (const [patron, valor] of GRUPOS[l]) {
      if (patron.every((p, k) => tokens[i + k] === p)) return { valor, fin: i + patron.length };
    }
  }
  const dec = DECENAS[l][t];
  if (dec) {
    // «treinta y dos» / «trinta e dois» / «thirty two»
    const yy = Y_NUMERO[l];
    let j = i + 1;
    if (yy.length) {
      if (!yy.includes(tokens[j])) return { valor: dec, fin: i + 1 };
      j += 1;
    }
    const u = UNIDADES[l][tokens[j]];
    if (u && u < 10 && !(partirAntesDeEspecie && esEspecieEn(j + 1))) return { valor: dec + u, fin: j + 1 };
    return { valor: dec, fin: i + 1 };
  }
  const u = UNIDADES[l][t];
  if (u) {
    // «ciento veinte» no hace falta: una talla de más de 100 se dice en cifra.
    return { valor: u, fin: i + 1 };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Palabras de relleno, unidades y «devueltas»
// ---------------------------------------------------------------------------

const UNIDAD_CM = new Set(["cm", "cms", "centimetro", "centimetros", "centimetre", "centimetres", "centimeter", "centimeters", "centimetro", "centimetros"]);
const UNIDAD_KG = new Set(["kg", "kgs", "kilo", "kilos", "quilo", "quilos", "kilogramo", "kilogramos", "quilograma", "quilogramas", "kilogram", "kilograms", "kilogramme", "kilogrammes"]);
const UNIDAD_G = new Set(["g", "gr", "grs", "gramo", "gramos", "grama", "gramas", "gram", "grams", "gramme", "grammes"]);
const PREP_TALLA = new Set(["de", "com", "of", "con", "a", "around", "unos", "unas", "uns", "umas", "about"]);
const DEVUELTA = new Set(["devuelta", "devueltas", "devuelto", "devueltos", "soltada", "soltadas", "soltado", "soltados", "liberada", "liberadas", "liberado", "liberados", "devolvida", "devolvidas", "devolvido", "devolvidos", "solta", "soltas", "solto", "soltos", "released", "returned", "devolvi", "devolvimos"]);
// Lo que se puede decir sin que sea «no entendido».
const RELLENO = new Set([
  // es
  "y", "e", "o", "con", "de", "del", "la", "el", "los", "las", "lo", "al", "a", "en", "mas", "tambien", "otro", "otra", "otros", "otras", "he", "hemos", "ha", "han", "pescado", "pescados", "pescada", "cogido", "cogida", "cogidos", "sacado", "sacada", "sacados", "capturado", "capturada", "capturados", "tengo", "tenemos", "llevo", "llevamos", "apunta", "apuntame", "anota", "anotame", "pon", "ponme", "anade", "anademe", "mete", "captura", "capturas", "pez", "peces", "hoy", "aqui", "ahora", "un", "una", "uno", "unos", "unas", "pues", "vale", "ok", "venga", "bueno", "agua", "mar", "que", "medida", "mide", "midiendo", "pesa", "pesando", "talla", "grande", "grandes", "pequeno", "pequena", "pequenos", "pequenas", "cada", "uno", "casi", "mas", "menos", "aproximadamente", "medio",
  // pt
  "um", "uma", "uns", "umas", "com", "do", "da", "dos", "das", "o", "os", "as", "no", "na", "mais", "tambem", "outro", "outra", "outros", "outras", "apanhei", "apanhamos", "pesquei", "pescamos", "peguei", "apanhado", "apanhados", "tenho", "temos", "regista", "anota", "poe", "peixe", "peixes", "hoje", "aqui", "agora", "cada", "mede", "pesa", "grande", "pequeno", "ao",
  // en
  "and", "with", "of", "the", "a", "an", "plus", "also", "another", "caught", "got", "have", "has", "we", "i", "ive", "weve", "log", "add", "put", "fish", "today", "here", "now", "each", "about", "around", "big", "small", "measuring", "weighing", "back", "to", "water",
]);

// ---------------------------------------------------------------------------
// Catálogo → nombres para buscar en el texto
// ---------------------------------------------------------------------------

const palabras = (s) => normalizarDictado(s).split(" ").filter(Boolean);

// Los nombres oficiales llevan un calificativo que nadie dice en el muelle:
// «Robalo-legítimo», «Polvo-vulgar», «Lupina arrunta», «European sea bass»,
// «Atlantic mackerel». Se indexa también sin él («robalo», «polvo», «lupina»,
// «sea bass», «mackerel»). Si el nombre corto es de otra especie, gana la que
// va antes en el catálogo (las 7 de siempre y el orden de especies.json).
const CALIFICATIVO_DETRAS = new Set(["legitimo", "legitima", "vulgar", "comum", "arrunta", "verdadeiro", "verdadeira"]);
const CALIFICATIVO_DELANTE = new Set(["european", "atlantic", "common"]);
export function sinCalificativo(nombre) {
  const ps = palabras(String(nombre).replace(/[()/-]/g, " "));
  if (ps.length < 2) return null;
  if (CALIFICATIVO_DETRAS.has(ps[ps.length - 1])) return ps.slice(0, -1).join(" ");
  if (CALIFICATIVO_DELANTE.has(ps[0])) return ps.slice(1).join(" ");
  return null;
}

// Lista de nombres (varias palabras), de más largo a más corto, con la
// entrada del catálogo que nombran. `sinonimos`: [{ sinonimo, especie }]
// (especie = un nombre que ya está en el catálogo).
export function indiceNombres(catalogo, sinonimos = []) {
  const lista = [];
  const visto = new Set();
  const meter = (texto, entrada) => {
    const ps = palabras(String(texto).replace(/[()/]/g, " "));
    if (!ps.length) return;
    const clave = `${ps.join(" ")}|${entrada.nombre}`;
    if (visto.has(clave)) return;
    visto.add(clave);
    lista.push({ palabras: ps, formas: ps.map(formas), entrada });
  };
  for (const e of catalogo || []) {
    meter(e.nombre, e);
    for (const a of e.alias || []) {
      meter(a, e);
      const corto = sinCalificativo(a);
      if (corto) meter(corto, e);
    }
  }
  for (const s of sinonimos || []) {
    const n = normNombre(s?.especie);
    const e = (catalogo || []).find((x) => normNombre(x.nombre) === n || x.alias?.has(n));
    if (e && s?.sinonimo) meter(s.sinonimo, e);
  }
  // Más palabras primero («sargo picudo» antes que «sargo»); a igualdad, el
  // orden del catálogo (el mismo desempate que buscarEspecie).
  return lista.map((x, k) => ({ ...x, k })).sort((a, b) => b.palabras.length - a.palabras.length || a.k - b.k);
}

// Especie que empieza en tokens[i]: { entrada, fin } o null. Con varias
// especies para el mismo nombre («chicharro»: jurel y el de Canarias), la de
// `prioridad` (las del spot) y si no la primera del catálogo.
function leerEspecie(tokens, i, indice, prioridad) {
  let hallada = null;
  for (const n of indice) {
    if (hallada && n.palabras.length < hallada.largo) break;
    if (i + n.palabras.length > tokens.length) continue;
    let ok = true;
    for (let k = 0; k < n.palabras.length; k++) {
      if (!coinciden(formas(tokens[i + k]), n.formas[k])) { ok = false; break; }
    }
    if (!ok) continue;
    if (!hallada) hallada = { entrada: n.entrada, fin: i + n.palabras.length, largo: n.palabras.length };
    else if (prioridad.has(n.entrada.nombre) && !prioridad.has(hallada.entrada.nombre)) hallada.entrada = n.entrada;
  }
  return hallada;
}

// ---------------------------------------------------------------------------
// El dictado entero
// ---------------------------------------------------------------------------

// opts:
//   catalogo   EspeciesCaptura.catalogoEspecies(...) (o datos + comunidad + region)
//   sinonimos  [{ sinonimo, especie }] verificados (opcional)
//   prioridad  nombres de la lista «En este spot» (desempate)
//   idioma     "es" | "pt" | "en" (los números en palabra)
// Devuelve { lineas: [{ nombre, especie_id, cantidad, talla_cm, peso_g, devuelta }], sinReconocer: [texto] }.
export function interpretarDictado(texto, { catalogo = null, datos = null, comunidad = [], region = null, sinonimos = [], prioridad = [], idioma = "es" } = {}) {
  const cat = catalogo || catalogoEspecies(datos, comunidad, { region });
  const indice = indiceNombres(cat, sinonimos);
  const prio = new Set(prioridad || []);
  const tokens = normalizarDictado(texto).split(" ").filter(Boolean);
  const esEspecieEn = (j) => !!leerEspecie(tokens, j, indice, prio);
  const lineas = [];
  const sueltas = [];
  let trozo = [];
  const cerrarTrozo = () => {
    let a = 0, b = trozo.length;
    while (a < b && RELLENO.has(trozo[a])) a += 1;
    while (b > a && RELLENO.has(trozo[b - 1])) b -= 1;
    if (b > a) sueltas.push(trozo.slice(a, b).join(" "));
    trozo = [];
  };
  let cantidadPendiente = null;
  let devueltaPendiente = false;
  let i = 0;
  while (i < tokens.length) {
    // ¿Cantidad? («dos», «25», «un par de»)
    const num = leerNumero(tokens, i, idioma, esEspecieEn, { grupos: true });
    if (num && (esEspecieEn(num.fin) || saltaRelleno(tokens, num.fin, esEspecieEn))) {
      cantidadPendiente = num.valor;
      i = saltaRelleno(tokens, num.fin, esEspecieEn) || num.fin;
      continue;
    }
    const esp = leerEspecie(tokens, i, indice, prio);
    if (esp) {
      cerrarTrozo();
      const linea = {
        nombre: esp.entrada.nombre,
        especie_id: esp.entrada.ids?.[0] || null,
        cantidad: limitarCantidad(cantidadPendiente ?? 1),
        talla_cm: null,
        peso_g: null,
        devuelta: devueltaPendiente,
      };
      cantidadPendiente = null;
      devueltaPendiente = false;
      i = esp.fin;
      // Detrás: talla / peso / «devueltas», en cualquier orden, varias veces.
      for (let vuelta = 0; vuelta < 4; vuelta++) {
        if (DEVUELTA.has(tokens[i])) { linea.devuelta = true; i += 1; continue; }
        if ((tokens[i] === "al" || tokens[i] === "ao" || tokens[i] === "back") && (tokens[i + 1] === "agua" || tokens[i + 1] === "mar" || tokens[i + 1] === "to")) {
          // «devueltas al agua», «released back to the water»
          i += tokens[i + 1] === "to" ? 3 : 2;
          continue;
        }
        let medida = leerMedida(tokens, i, idioma, esEspecieEn);
        // «de 52 cm y 1,5 kg»: tras «y», solo si lleva unidad.
        if (!medida && Y_MEDIDA.has(tokens[i])) {
          const m = leerMedida(tokens, i + 1, idioma, esEspecieEn, { conUnidad: true });
          if (m) medida = m;
        }
        if (!medida) break;
        if (medida.tipo === "cm" && linea.talla_cm == null) linea.talla_cm = medida.valor;
        else if (medida.tipo === "g" && linea.peso_g == null) linea.peso_g = medida.valor;
        i = medida.fin;
      }
      lineas.push(linea);
      continue;
    }
    // «devolvimos tres cabrillas»: la siguiente especie, devuelta.
    if (DEVUELTA.has(tokens[i])) { devueltaPendiente = true; i += 1; continue; }
    if (num) {
      // Un número que no va delante de una especie: «no entendido».
      trozo.push(...tokens.slice(i, num.fin));
      i = num.fin;
      continue;
    }
    if (tokens[i] === "y" || tokens[i] === "e" || tokens[i] === "and" || tokens[i] === "mas" || tokens[i] === "plus") {
      cerrarTrozo();
      i += 1;
      continue;
    }
    trozo.push(tokens[i]);
    i += 1;
  }
  cerrarTrozo();
  return { lineas: juntarLineas(lineas), sinReconocer: sueltas };
}

const ANTES_DE_ESPECIE = new Set(["de", "of", "big", "grandes", "buenos", "buenas", "pequenos", "pequenas", "bons", "boas", "grandes", "nice", "good", "small"]);
// Tras un número, palabras de relleno antes de la especie («dos de esos
// sargos» no; «tres sargos» sí; «un par de sargos» ya lo lee el grupo).
// Devuelve el índice de la especie o 0.
function saltaRelleno(tokens, j, esEspecieEn) {
  let k = j;
  let saltadas = 0;
  while (k < tokens.length && saltadas < 2 && ANTES_DE_ESPECIE.has(tokens[k])) { k += 1; saltadas += 1; }
  return saltadas && esEspecieEn(k) ? k : 0;
}

// «de 32», «de 45 centímetros», «45 cm», «de 2 kilos», «1,5 kg», «de 800
// gramos». Sin unidad y sin «de» delante no es una medida (podría ser la
// cantidad de la especie siguiente).
const Y_MEDIDA = new Set(["y", "e", "and"]);
function leerMedida(tokens, i, idioma, esEspecieEn, { conUnidad = false } = {}) {
  let j = i;
  let conPrep = false;
  while (PREP_TALLA.has(tokens[j]) && j < i + 2) { j += 1; conPrep = true; }
  const num = leerNumero(tokens, j, idioma, esEspecieEn, { partirAntesDeEspecie: true });
  if (!num) return null;
  let k = num.fin;
  const unidad = tokens[k];
  if (UNIDAD_KG.has(unidad)) {
    let valor = num.valor * 1000;
    k += 1;
    // «2 kilos y medio», «kilo y medio»
    if ((tokens[k] === "y" || tokens[k] === "e" || tokens[k] === "and") && (tokens[k + 1] === "medio" || tokens[k + 1] === "meio" || tokens[k + 1] === "half")) { valor += 500; k += 2; }
    return valor > 0 && valor <= PESO_MAX_G ? { tipo: "g", valor: Math.round(valor), fin: k } : null;
  }
  if (UNIDAD_G.has(unidad)) {
    return num.valor > 0 && num.valor <= PESO_MAX_G ? { tipo: "g", valor: Math.round(num.valor), fin: k + 1 } : null;
  }
  const conCm = UNIDAD_CM.has(unidad);
  if (!conCm && (!conPrep || conUnidad)) return null;
  // «de 3 lubinas»: el número es de la especie siguiente, no una talla.
  if (!conCm && esEspecieEn(num.fin)) return null;
  const v = num.valor;
  if (!(v >= TALLA_MIN_CM && v <= TALLA_MAX_CM)) return null;
  return { tipo: "cm", valor: Math.round(v * 10) / 10, fin: conCm ? k + 1 : k };
}

const limitarCantidad = (n) => Math.max(1, Math.min(MAX_CANTIDAD, Math.round(Number(n) || 1)));

// Misma especie, misma talla, mismo peso y mismo «devuelta»: una línea.
export function juntarLineas(lineas) {
  const out = [];
  for (const l of lineas) {
    const igual = out.find((o) => o.nombre === l.nombre && o.talla_cm === l.talla_cm && o.peso_g === l.peso_g && o.devuelta === l.devuelta);
    if (igual) igual.cantidad = limitarCantidad(igual.cantidad + l.cantidad);
    else out.push({ ...l });
  }
  return out;
}

// +/- de la tarjeta de confirmación (0 = quitar la línea).
export function cambiarCantidad(lineas, indice, delta) {
  return lineas
    .map((l, k) => (k === indice ? { ...l, cantidad: Math.max(0, Math.min(MAX_CANTIDAD, l.cantidad + delta)) } : l))
    .filter((l) => l.cantidad > 0);
}

export const totalPeces = (lineas) => (lineas || []).reduce((s, l) => s + (l.cantidad || 0), 0);

// Filas para `capturas`, por el mismo camino que la entrada a mano: una fila
// por pez que se queda (como el formulario) y, para las devueltas, UNA fila
// con cantidad (Devueltas.filaDevuelta, que la pinta quien llama). Sin
// `conDevueltas` (migración sin aplicar), las devueltas no se guardan.
export function filasParaGuardar(lineas, { salidaId, userId, hora = null, marea = null } = {}) {
  const guardadas = [];
  const devueltas = [];
  for (const l of lineas || []) {
    if (!l?.nombre || !(l.cantidad > 0)) continue;
    if (l.devuelta) { devueltas.push({ especie: l.nombre, cantidad: l.cantidad }); continue; }
    for (let n = 0; n < l.cantidad; n++) {
      guardadas.push({
        salida_id: salidaId, user_id: userId, especie: l.nombre, hora: hora || null,
        talla_cm: l.talla_cm ?? null, peso_g: l.peso_g ?? null,
        // Dicho de palabra: no consta que se midiera ni se pesara.
        talla_medida: l.talla_cm != null ? false : null,
        peso_medido: l.peso_g != null ? false : null,
        marea_altura: marea?.altura ?? null, marea_tendencia: marea?.tendencia ?? null,
      });
    }
  }
  return { guardadas, devueltas };
}

// ---------------------------------------------------------------------------
// Reconocimiento del navegador (sin DOM; `Ctor` = constructorReconocimiento())
// ---------------------------------------------------------------------------

// Textos posibles de un evento `result`: el principal y, con varias
// alternativas, cada una (el navegador a veces entiende «dos sargos» como
// «dos argos» en la primera y bien en la segunda).
export function textosDeResultados(results) {
  const lista = Array.from(results || []);
  if (!lista.length) return [];
  const max = Math.max(...lista.map((r) => r.length || 0));
  const out = [];
  for (let j = 0; j < max; j++) {
    const t = lista.map((r) => (r[j] || r[0])?.transcript || "").join(" ").replace(/\s+/g, " ").trim();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

// De las alternativas, la que más peces reconoce (a igualdad, la primera,
// que es la que el navegador da por más probable).
export function mejorAlternativa(textos, opts) {
  let mejor = null;
  for (const texto of textos || []) {
    const r = interpretarDictado(texto, opts);
    const nota = totalPeces(r.lineas) * 10 + r.lineas.length - r.sinReconocer.length;
    if (!mejor || nota > mejor.nota) mejor = { texto, resultado: r, nota };
  }
  return mejor ? { texto: mejor.texto, ...mejor.resultado } : { texto: "", lineas: [], sinReconocer: [] };
}

// Escucha una frase. alParcial(texto) mientras habla; alFin(textos | null,
// error | null) al terminar. Devuelve una función para pararlo.
export function escuchar(Ctor, { lang = "es-ES", alParcial = null, alFin = null } = {}) {
  const r = new Ctor();
  r.lang = lang;
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 3;
  let textos = null;
  let error = null;
  r.onresult = (ev) => {
    const todos = Array.from(ev.results || []);
    if (todos.length && todos.every((x) => x.isFinal)) textos = textosDeResultados(todos);
    else alParcial?.(todos.map((x) => x[0]?.transcript || "").join(" ").trim());
  };
  r.onerror = (ev) => { error = ev?.error || "error"; };
  r.onend = () => alFin?.(textos, textos ? null : error || "sin_voz");
  r.start();
  return () => { try { r.stop(); } catch { /* ya parado */ } };
}
