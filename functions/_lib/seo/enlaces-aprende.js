// functions/_lib/seo/enlaces-aprende.js (2026-11-30)
// Enlaces cruzados especies ↔ guías de «Aprende». Search Console (30/11):
// 523 páginas «Descubiertas: sin indexar», entre ellas 35 fichas de especies
// y 31 guías de Aprende que Google nunca había rastreado: casi nadie las
// enlazaba. Cada especie enlaza ahora a sus guías y cada guía a sus especies,
// para que Google llegue desde las páginas que ya visita. Sin IA: la relación
// sale de que la guía nombre a la especie (formacion.json, en español) y,
// para completar, de las modalidades de la especie (especies.json).
import { esc } from "./base.js";
import { slugEspecie } from "./datos.js";
import { rutaIdioma } from "./idiomas.js";

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const MAX_FICHAS = 6, MAX_ESPECIES = 8;

// Guías de respaldo por modalidad, si la especie no sale nombrada en
// suficientes guías (ids de formacion.json; el test comprueba que existen).
export const GUIAS_POR_MODALIDAD = {
  costa: ["equipo-surfcasting", "equipo-spinning-costa", "montaje-clipado"],
  embarcacion: ["equipo-fondo-barco", "pesca-deriva", "ancla-de-deriva"],
  submarina: ["fusil-gomas-neumatico", "apnea-companero", "traje-submarina"],
};

function nombresEspecie(e) {
  return String(e?.nombres?.es || e?.id || "")
    .split(/[\/,()]| o /)
    .map((x) => norm(x).trim())
    .filter((x) => x.length >= 4);
}

function textoFicha(f) {
  const { fuentes, fuente, consultada, id, imagen, ...resto } = f || {};
  return norm(JSON.stringify(resto));
}

const nombra = (texto, nombres) => nombres.some((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}e?s?\\b`).test(texto));

// Especies (de España/Portugal) que nombra una guía, en orden de especies.json.
export function especiesDeFicha(fichaEs, especies) {
  const texto = textoFicha(fichaEs);
  return (especies || []).filter((e) => !String(e.id).startsWith("nz") && nombra(texto, nombresEspecie(e))).slice(0, MAX_ESPECIES);
}

// Ids de guías para una especie: primero las que la nombran, luego las de
// sus modalidades, sin repetir.
export function fichasDeEspecie(especie, formacionEs) {
  const fichas = formacionEs?.fichas || [];
  const nombres = nombresEspecie(especie);
  const ids = fichas.filter((f) => nombra(textoFicha(f), nombres)).map((f) => f.id);
  for (const [mod, guias] of Object.entries(GUIAS_POR_MODALIDAD)) {
    if (especie?.modalidades?.[mod]?.aplica) ids.push(...guias);
  }
  const existen = new Set(fichas.map((f) => f.id));
  return [...new Set(ids)].filter((id) => existen.has(id)).slice(0, MAX_FICHAS);
}

const TXT = {
  es: { guias: (n) => `Equipo y montajes para pescar ${n}`, especies: "Especies para las que sirve", ruta: (s) => `/especies/${s}` },
  pt: { guias: (n) => `Material e montagens para pescar ${n}`, especies: "Espécies para que serve", ruta: (s) => `/pt/especies/${s}` },
  en: { guias: (n) => `Tackle and rigs for ${n}`, especies: "Species it is used for", ruta: (s) => `/en/species/${s}` },
};

// Sección para la ficha de una especie (fichas ya en el idioma de la página).
export function seccionGuiasHtml(nombreEspecie, fichas, idioma = "es") {
  if (!fichas?.length) return "";
  const t = TXT[idioma] || TXT.es;
  return `<section aria-labelledby="t-guias"><h2 id="t-guias">${esc(t.guias(nombreEspecie))}</h2><ul class="chips">${fichas.map((f) => `<li><a href="${esc(rutaIdioma(`/aprende/${f.id}`, idioma))}">${esc(f.nombre)}</a></li>`).join("")}</ul></section>`;
}

// Sección para una guía de Aprende.
export function seccionEspeciesHtml(especies, idioma = "es") {
  if (!especies?.length) return "";
  const t = TXT[idioma] || TXT.es;
  return `<section aria-labelledby="t-esp"><h2 id="t-esp">${esc(t.especies)}</h2><ul class="chips">${especies.map((e) => `<li><a href="${esc(t.ruta(slugEspecie(e.id)))}">${esc(e.nombres?.[idioma] || e.nombres?.es || e.id)}</a></li>`).join("")}</ul></section>`;
}

// Mete una sección al final del contenido principal de una página ya hecha.
export function conSeccion(html, seccion) {
  if (!seccion) return html;
  const i = html.lastIndexOf("</main>");
  return i < 0 ? html : `${html.slice(0, i)}${seccion}\n${html.slice(i)}`;
}

const FORMACION = { es: "/assets/datos/formacion.json", en: "/assets/datos/formacion.en.json", pt: "/assets/datos/formacion.pt.json" };

// Ficha de especie: añade «Equipo y montajes para pescar X» (fichas en el
// idioma de la página; la relación se calcula siempre con el texto en español).
export async function conGuiasDeEspecie(html, context, cargarJson, especie, idioma = "es") {
  try {
    const es = await cargarJson(context, FORMACION.es);
    const loc = idioma === "es" ? es : await cargarJson(context, FORMACION[idioma]).catch(() => es);
    const ids = fichasDeEspecie(especie, es);
    const fichas = ids.map((id) => loc.fichas.find((f) => f.id === id) || es.fichas.find((f) => f.id === id)).filter(Boolean);
    const nombre = especie.nombres?.[idioma] || especie.nombres?.es || especie.id;
    return conSeccion(html, seccionGuiasHtml(String(nombre).toLowerCase(), fichas, idioma));
  } catch {
    return html; // los enlaces nunca rompen la página
  }
}

// Guía de Aprende: añade «Especies para las que sirve».
export async function conEspeciesDeGuia(html, context, cargarJson, cargarEspecies, idFicha, idioma = "es") {
  try {
    const es = await cargarJson(context, FORMACION.es);
    const ficha = es.fichas.find((f) => f.id === idFicha);
    if (!ficha) return html;
    const especies = (await cargarEspecies(context)).especies;
    return conSeccion(html, seccionEspeciesHtml(especiesDeFicha(ficha, especies), idioma));
  } catch {
    return html;
  }
}
