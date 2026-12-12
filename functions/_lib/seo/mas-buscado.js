// functions/_lib/seo/mas-buscado.js — bloque «Lo más buscado» (2026-12-03):
// enlaces desde las páginas fuertes (índices /spots, /especies, /mareas,
// /aprende y páginas de región, en es/en/pt) a las páginas que Google ya
// enseña en las posiciones 8-20 («a un paso» de la primera página). La lista
// NO se escribe a mano: la calcula scripts/seo/a-un-paso.mjs (sin IA) con
// Search Console y la deja en a-un-paso-enlaces.js; indexacion-google.yml la
// rehace los martes y viernes. Solo enlaces en el idioma de la página.
// Puro: test/a-un-paso.test.js.
import { A_UN_PASO } from "./a-un-paso-enlaces.js";
import { OBJETIVOS_SEO } from "./objetivos-seo.js";

// 8 → 16 (2026-12-12, medida seo-20-paginas): en inglés ya había 12 páginas a
// un paso y solo salían 8.
export const MAX_ENLACES = 16;

// Primero las de la medida seo-20-paginas (texto escrito como se busca) y
// después las de a-un-paso.js que no estén ya.
export const LISTA_MAS_BUSCADO = [...OBJETIVOS_SEO, ...A_UN_PASO.filter((p) => !OBJETIVOS_SEO.some((o) => o.ruta === p.ruta))];

// Escape propio: base.js importa este módulo (conCache) y así no hay ciclo.
const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Páginas donde sale el bloque (las que más autoridad tienen dentro de la
// web). La portada (/ y /login) no: su HTML es el del login.
export const RE_PAGINAS_FUERTES = /^(?:\/(?:en|pt))?\/(?:spots|especies|species|mareas|tides|aprende)(?:\/region\/[a-z0-9-]+)?$/;

const TITULO = { es: "Lo más buscado", en: "Most searched", pt: "Mais procurado" };

export const idiomaDe = (ruta) => (/^\/en(\/|$)/.test(ruta) ? "en" : /^\/pt(\/|$)/.test(ruta) ? "pt" : "es");

export function enlacesMasBuscado(ruta, lista = LISTA_MAS_BUSCADO, max = MAX_ENLACES) {
  const idioma = idiomaDe(ruta);
  return (lista || []).filter((p) => p.idioma === idioma && p.ruta !== ruta).slice(0, max);
}

// Sección (o "" si no hay enlaces en este idioma). `clase` de la lista: las
// páginas de mareas escritas a mano usan la suya.
export function bloqueMasBuscado(ruta, { lista = LISTA_MAS_BUSCADO, claseLista = "chips" } = {}) {
  const enlaces = enlacesMasBuscado(ruta, lista);
  if (!enlaces.length) return "";
  const idioma = idiomaDe(ruta);
  return `<section class="mas-buscado" aria-labelledby="t-mas-buscado"><h2 id="t-mas-buscado">${esc(TITULO[idioma])}</h2>
<ul class="${esc(claseLista)}">${enlaces.map((p) => `<li><a href="${esc(p.ruta)}">${esc(p.texto)}</a></li>`).join("")}</ul></section>`;
}

// Sobre el HTML ya hecho (páginas de documento(), con <main>): al final del
// contenido. Fuera de las páginas fuertes, el HTML tal cual.
export function conMasBuscado(html, ruta, opciones) {
  try {
    if (!RE_PAGINAS_FUERTES.test(ruta)) return html;
    const bloque = bloqueMasBuscado(ruta, opciones);
    const i = bloque ? html.lastIndexOf("</main>") : -1;
    return i < 0 ? html : `${html.slice(0, i)}${bloque}\n${html.slice(i)}`;
  } catch {
    return html;
  }
}
