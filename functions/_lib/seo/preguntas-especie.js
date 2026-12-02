// functions/_lib/seo/preguntas-especie.js — «Preguntas frecuentes» de las
// fichas de especie desde datos/especies-preguntas.json (lo prepara otra rama,
// claude/preguntas-especies: 5-6 candidatas por especie con su "tipo",
// respuestas con fuentes), con ROTACIÓN para medir cuáles funcionan
// (2026-12-02, Mikel).
//
// Sin cloaking: todo el mundo (personas y Googlebot) ve lo mismo en cada
// momento. Se enseñan 3 por especie, elegidas de forma determinista por el
// periodo de 14 días (desde PERIODO_INICIO) y el id de la especie, recorriendo
// todas las candidatas para que cada una tenga sus periodos visible.
// `rotacion(…)` es la única fuente de verdad: la página la usa y
// scripts/seo/preguntas-rotacion.mjs la escribe en
// datos-robots/seo/preguntas-rotacion.json; scripts/seo/preguntas-resultados.mjs
// mide con Search Console cada pregunta en los periodos en que salió.
//
// Si el fichero no existe todavía, no sale el bloque (función pendiente, no
// dato que falte: la excepción a «nunca esconder un bloque»).
// Sin repetir lo que ya dicen las secciones con la redacción de las
// búsquedas (busquedas-especie.js): una pregunta de un `tipo` que ya tiene su
// sección fija no entra en la rotación. Puro: test/busquedas-especie.test.js.

import { esc } from "./base.js";
import { esPublico } from "./datos.js";

export const PERIODO_INICIO = "2026-12-03";
export const PERIODO_DIAS = 14;
export const POR_PAGINA = 3;

// Tipos de pregunta que ya cubre una sección fija (tipo de la sección →
// palabras del "tipo" de la pregunta).
// Tipos del fichero: hora, talla_legal, cuando, como, comer, cebo_senuelo,
// diferencia, donde, otro. «cuando» y «hora» son la sección «Cuándo se pesca
// X: mejor época y hora»; «cebo_senuelo», «Cebos y señuelos para X».
const TIPOS_CUBIERTOS = {
  costa: /^(costa|playa|orilla)$/i,
  cebos: /^(cebo|cebos|cebo_senuelo|senuelo)$/i,
  epoca: /^(cuando|hora|epoca|temporada)$/i,
  embarcacion: /^(embarcacion|barco)$/i,
};

const APP_MPI = /\b(?:la |a |the )?app(?:lication)? oficial NZ Fishing Rules|\bNZ Fishing Rules app\b|\bapp oficial NZ Fishing Rules\b/gi;
const publica = (t) => esPublico(String(t || "").replace(APP_MPI, "NZ Fishing Rules"));

const DESDE_COSTA = /desde (la )?(costa|orilla|playa)|de terra|da costa|from the shore|land[- ]based|shore/i;

export function periodo(fechaISO, inicio = PERIODO_INICIO) {
  const d = Math.floor((Date.parse(`${fechaISO}T12:00:00Z`) - Date.parse(`${inicio}T12:00:00Z`)) / 86400000);
  return Math.max(0, Math.floor(d / PERIODO_DIAS));
}

function huella(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Índices de las candidatas visibles en el periodo `p`. Con n candidatas,
// ventana de 3 que avanza 3 cada periodo desde un desplazamiento propio de la
// especie: en ceil(n/3) periodos han salido todas.
export function rotacion(especieId, n, p, k = POR_PAGINA) {
  if (!Number.isInteger(n) || n <= 0) return [];
  if (n <= k) return Array.from({ length: n }, (_, i) => i);
  const inicio = (huella(String(especieId)) % n + p * k) % n;
  return Array.from({ length: k }, (_, i) => (inicio + i) % n);
}

// Candidatas válidas de una especie en un idioma (con texto en ese idioma) y
// sin las de tipos que ya tienen sección fija.
// El fichero es { version, especies: { id: [...] } } (generado por
// scripts/especies-preguntas/generar.mjs, ordenado por demanda); también vale
// el mapa { id: [...] } directamente.
export const preguntasPorEspecie = (d) => (d?.especies && typeof d.especies === "object" && !Array.isArray(d.especies) ? d.especies : d || {});

export function candidatas(preguntasDatos, especieId, idioma = "es", tiposFijos = []) {
  const mapa = preguntasPorEspecie(preguntasDatos);
  const lista = Array.isArray(mapa?.[especieId]) ? mapa[especieId] : [];
  return lista
    .map((x, i) => ({ ...x, indice: i }))
    .filter((x) => x?.q?.[idioma] && x?.a?.[idioma])
    // Misma regla que todo lo público (TEXTO_INTERNO_PUBLICO de datos.js):
    // una pregunta con una de esas palabras («ojo», «fuente»…) no sale. La
    // única excepción es el nombre de la app oficial de MPI («NZ Fishing
    // Rules»), que no es una nota interna.
    .filter((x) => publica(x.q[idioma]) && publica(x.a[idioma]))
    .filter((x) => !tiposFijos.some((t) => TIPOS_CUBIERTOS[t]?.test(String(x.tipo || ""))))
    // «¿Cómo se pesca X desde costa?» es la sección «Pescar X desde costa».
    .filter((x) => !(tiposFijos.includes("costa") && x.tipo === "como" && DESDE_COSTA.test(x.q[idioma])));
}

export function preguntasActivas(preguntasDatos, especieId, fechaISO, idioma = "es", tiposFijos = []) {
  const c = candidatas(preguntasDatos, especieId, idioma, tiposFijos);
  return rotacion(especieId, c.length, periodo(fechaISO)).map((i) => c[i]);
}

const T = { es: "Preguntas frecuentes", en: "Frequently asked questions", pt: "Perguntas frequentes" };
const FUENTE = { es: "fuente", en: "source", pt: "fonte" };

function enlaceFuente(f, idioma) {
  const url = typeof f === "string" ? f : f?.url;
  if (!/^https:\/\//.test(String(url || ""))) return "";
  let host = null;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    host = null;
  }
  const txt = (typeof f === "object" && (f.titulo || f.cita || f.nombre)) || host || FUENTE[idioma] || FUENTE.es;
  return ` <span class="nota">(<a href="${esc(url)}" rel="noopener nofollow" target="_blank">${esc(txt)}</a>)</span>`;
}

const MAS = { es: "Más preguntas frecuentes", en: "More frequently asked questions", pt: "Mais perguntas frequentes" };

// `hayOtras`: la página ya tiene «Preguntas frecuentes» (especies.json).
export function bloquePreguntas(activas, idioma = "es", hayOtras = false) {
  if (!activas?.length) return "";
  return `<section class="tarjeta" aria-labelledby="t-preguntas-rot"><h2 id="t-preguntas-rot">${esc((hayOtras ? MAS : T)[idioma] || T.es)}</h2>
${activas.map((x) => `<h3>${esc(x.q[idioma])}</h3><p>${esc(x.a[idioma])}${(x.fuentes || []).map((f) => enlaceFuente(f, idioma)).join("")}</p>`).join("\n")}</section>`;
}

// Mete las preguntas visibles en el FAQPage de la página: en el que ya haya
// (preguntas de especies.json) o en uno nuevo antes de </head>.
export function conFaqLd(html, activas, idioma = "es") {
  if (!activas?.length) return html;
  const nuevas = activas.map((x) => ({ "@type": "Question", name: x.q[idioma], acceptedAnswer: { "@type": "Answer", text: x.a[idioma] } }));
  const re = /<script type="application\/ld\+json">(.*?)<\/script>/gs;
  let hecho = false;
  const salida = html.replace(re, (todo, json) => {
    if (hecho) return todo;
    try {
      const d = JSON.parse(json);
      if (d?.["@type"] !== "FAQPage") return todo;
      const ya = new Set((d.mainEntity || []).map((q) => q.name));
      d.mainEntity = [...(d.mainEntity || []), ...nuevas.filter((q) => !ya.has(q.name))];
      hecho = true;
      return `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`;
    } catch {
      return todo;
    }
  });
  if (hecho) return salida;
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: nuevas };
  const i = html.indexOf("</head>");
  return i < 0 ? html : `${html.slice(0, i)}<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n${html.slice(i)}`;
}
