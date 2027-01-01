// functions/_lib/seo/preguntas-aprende.js — preguntas frecuentes de las fichas
// de Aprende que Google ya enseña en las posiciones 6-20 con 0 clics (2026-12-12,
// medida `seo-20-paginas`): «circle hook», «how to clean fishing rod»,
// «inchiku», «anchor fishing», «nó fg», «nó albright». Las preguntas van con
// la redacción de las búsquedas; las RESPUESTAS salen solo de los campos de la
// ficha (formacion*.json: para, resumen, pasos, como_es, medidas, ojo,
// resistencia), así que no hay texto nuevo que no esté ya en la página. Si a
// una ficha le falta el campo, esa pregunta no sale. En los tres idiomas
// (regla del espejo). Se enseñan a la vista con su FAQPage. Puro:
// test/seo-20-paginas.test.js.

// [pregunta, campos de la respuesta]
export const PREGUNTAS_APRENDE = {
  "anzuelo-circular": {
    es: [["¿Qué es un anzuelo circular (circle hook)?", ["para", "resumen"]], ["¿Cómo se clava un anzuelo circular?", ["ojo"]], ["¿Qué tamaño de anzuelo circular usar?", ["medidas"]]],
    en: [["What is a circle hook?", ["para", "resumen"]], ["How do you set a circle hook?", ["ojo"]], ["What size circle hook should you use?", ["medidas"]]],
    pt: [["O que é um anzol circular (circle hook)?", ["para", "resumen"]], ["Como se ferra um anzol circular?", ["ojo"]], ["Que tamanho de anzol circular usar?", ["medidas"]]],
  },
  "cana-carrete-mantenimiento": {
    es: [["¿Cómo se limpia una caña y un carrete de pesca?", ["como_es"]], ["¿Cada cuánto hay que limpiar y revisar el carrete?", ["medidas"]], ["¿Qué no hay que usar al limpiar el carrete?", ["ojo"]]],
    en: [["How do you clean a fishing rod and reel?", ["como_es"]], ["How often should you clean and service a fishing reel?", ["medidas"]], ["What should you not use when cleaning a reel?", ["ojo"]]],
    pt: [["Como se limpa uma cana e um carreto de pesca?", ["como_es"]], ["De quanto em quanto tempo limpar e rever o carreto?", ["medidas"]], ["O que não se deve usar ao limpar o carreto?", ["ojo"]]],
  },
  inchiku: {
    es: [["¿Qué es un inchiku?", ["para", "resumen"]], ["¿Cómo se pesca con inchiku?", ["pasos"]], ["¿Qué peso de inchiku usar?", ["medidas"]]],
    en: [["What is an inchiku jig?", ["para", "resumen"]], ["How do you fish an inchiku?", ["pasos"]], ["What weight of inchiku should you use?", ["medidas"]]],
    pt: [["O que é um inchiku?", ["para", "resumen"]], ["Como se pesca com inchiku?", ["pasos"]], ["Que peso de inchiku usar?", ["medidas"]]],
  },
  "pesca-fondeado": {
    es: [["¿Qué es pescar fondeado?", ["para", "resumen"]], ["¿Cómo se fondea para pescar?", ["pasos"]], ["¿Cuánto cabo de fondeo hace falta?", ["medidas"]]],
    en: [["What is anchor fishing?", ["para", "resumen"]], ["How do you anchor a boat to fish?", ["pasos"]], ["How much anchor rope do you need?", ["medidas"]]],
    pt: [["O que é pescar fundeado?", ["para", "resumen"]], ["Como se fundeia o barco para pescar?", ["pasos"]], ["Quanto cabo de fundear é preciso?", ["medidas"]]],
  },
  "nudo-fg": {
    es: [["¿Para qué sirve el nudo FG?", ["para", "resumen"]], ["¿Cómo se hace el nudo FG paso a paso?", ["pasos"]], ["¿Cuánto aguanta el nudo FG?", ["resistencia"]]],
    en: [["What is the FG knot used for?", ["para", "resumen"]], ["How do you tie the FG knot step by step?", ["pasos"]], ["How strong is the FG knot?", ["resistencia"]]],
    pt: [["Para que serve o nó FG?", ["para", "resumen"]], ["Como fazer o nó FG passo a passo?", ["pasos"]], ["Qual é a resistência do nó FG?", ["resistencia"]]],
  },
  "nudo-albright": {
    es: [["¿Para qué sirve el nudo Albright?", ["para", "resumen"]], ["¿Cómo se hace el nudo Albright paso a paso?", ["pasos"]], ["¿Cuánto aguanta el nudo Albright?", ["resistencia"]]],
    en: [["What is the Albright knot used for?", ["para", "resumen"]], ["How do you tie the Albright knot step by step?", ["pasos"]], ["How strong is the Albright knot?", ["resistencia"]]],
    pt: [["Para que serve o nó Albright?", ["para", "resumen"]], ["Como fazer o nó Albright passo a passo?", ["pasos"]], ["Qual é a resistência do nó Albright?", ["resistencia"]]],
  },
};

const RESISTENCIA = {
  es: (p, n) => `Aguanta en torno al ${p} % de la resistencia del sedal (media de ${n === 1 ? "una prueba publicada" : `${n} pruebas publicadas`}); depende mucho del estado del sedal y de cómo se ate.`,
  en: (p, n) => `It holds about ${p}% of the line's strength (average of ${n === 1 ? "one published test" : `${n} published tests`}); it depends a lot on the state of the line and how it is tied.`,
  pt: (p, n) => `Aguenta cerca de ${p} % da resistência da linha (média de ${n === 1 ? "um teste publicado" : `${n} testes publicados`}); depende muito do estado da linha e de como se ata.`,
};

const conPunto = (t) => (/[.!?…:]$/.test(t) ? t : `${t}.`);

function parte(f, campo, idioma) {
  const v = f?.[campo];
  if (campo === "resistencia") return v?.media_pct ? (RESISTENCIA[idioma] || RESISTENCIA.es)(v.media_pct, (v.fuentes || []).length || 1) : "";
  if (Array.isArray(v)) {
    if (!v.length) return "";
    return campo === "pasos" ? v.map((x, i) => `${i + 1}. ${conPunto(String(x).trim())}`).join(" ") : v.map((x) => conPunto(String(x).trim())).join(" ");
  }
  return typeof v === "string" && v.trim() ? conPunto(v.trim()) : "";
}

// [{ pregunta, respuesta }] de una ficha, o [] si no tiene preguntas.
export function preguntasFicha(f, idioma = "es") {
  const def = PREGUNTAS_APRENDE[f?.id]?.[idioma];
  if (!def) return [];
  return def
    .map(([pregunta, campos]) => {
      const partes = campos.map((c) => parte(f, c, idioma));
      // Todos los campos pedidos tienen que existir: media respuesta no vale.
      return partes.every(Boolean) ? { pregunta, respuesta: partes.join(" ") } : null;
    })
    .filter(Boolean);
}
