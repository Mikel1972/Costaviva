// functions/_lib/seo/mareas-hoy-ib.js — /pt/mareas/<spot> y /en/tides/<spot>
// de España y Portugal: tabla con TODAS las pleamares y bajamares de hoy y
// mañana y preguntas frecuentes con su FAQPage (2026-12-12, medida
// `seo-20-paginas`). /mareas/<spot> en español ya las tenía (2026-12-02,
// mareas-es-hoy-manana-faq); en inglés y portugués solo salían la próxima
// pleamar y la próxima bajamar, y se busca «baixa mar peniche hoje» (posición
// ~12). Solo datos de /prevision (`marea.hoyManana`): sin ellos no sale nada
// (ni tabla ni preguntas: no se publica una respuesta vacía). Sin horas en el
// título ni en la descripción (regla de mareas-descripcion-fresca). Puro:
// test/seo-20-paginas.test.js.
import { esc } from "./base.js";

const T = {
  en: {
    h2: (n) => `High and low tides today and tomorrow at ${n}`,
    dia: "Day", marea: "Tide", hora: "Time", altura: "Height",
    hoy: "Today", manana: "Tomorrow", pleamar: "High tide", bajamar: "Low tide",
    y: "and",
    q: { pleamar: (n) => `When is high tide at ${n} today?`, bajamar: (n) => `When is low tide at ${n} today?` },
    a: (n, tipo, l, varias) => `Today ${tipo === "pleamar" ? (varias ? "the high tides" : "high tide") : varias ? "the low tides" : "low tide"} at ${n} ${varias ? "are" : "is"} at ${l}.`,
    no: (n, tipo) => `There is no ${tipo === "pleamar" ? "high" : "low"} tide left today at ${n}.`,
    man: (l) => ` Tomorrow: ${l}.`,
    nota: "Local time. Calculated with the same data as the app; a guide only, not for navigation.",
  },
  pt: {
    h2: (n) => `Preia-mar e baixa-mar hoje e amanhã em ${n}`,
    dia: "Dia", marea: "Maré", hora: "Hora", altura: "Altura",
    hoy: "Hoje", manana: "Amanhã", pleamar: "Preia-mar", bajamar: "Baixa-mar",
    y: "e",
    q: { pleamar: (n) => `A que horas é a preia-mar hoje em ${n}?`, bajamar: (n) => `A que horas é a baixa-mar hoje em ${n}?` },
    a: (n, tipo, l, varias) => `Hoje ${tipo === "pleamar" ? (varias ? "as preia-mares" : "a preia-mar") : varias ? "as baixa-mares" : "a baixa-mar"} em ${n} ${varias ? "são" : "é"} às ${l}.`,
    no: (n, tipo) => `Hoje já não há mais ${tipo === "pleamar" ? "preia-mares" : "baixa-mares"} em ${n}.`,
    man: (l) => ` Amanhã: ${l}.`,
    nota: "Hora local. Calculado com os mesmos dados da app; orientativo, não serve para navegar.",
  },
};
const textos = (idioma) => T[idioma] || T.en;

const alt = (x, idioma) => (idioma === "en" ? String(x) : String(x).replace(".", ","));
function lista(eventos, idioma) {
  const L = textos(idioma);
  const t = eventos.map((e) => `${e.hora} (${alt(e.altura, idioma)} m)`);
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} ${L.y} ${t[t.length - 1]}` : t[0];
}

const eventosDe = (marea) => (Array.isArray(marea?.hoyManana) ? marea.hoyManana.filter((e) => e && e.hora && (e.tipo === "pleamar" || e.tipo === "bajamar")) : []);

// Preguntas con respuesta de la misma tabla. [] sin datos.
export function preguntasMareaIB(nombre, marea, idioma = "en") {
  const L = textos(idioma);
  const dia = eventosDe(marea);
  if (!dia.length) return [];
  const pr = [];
  for (const tipo of ["pleamar", "bajamar"]) {
    const hoy = dia.filter((e) => !e.manana && e.tipo === tipo);
    const man = dia.filter((e) => e.manana && e.tipo === tipo);
    if (!hoy.length && !man.length) continue;
    pr.push({
      pregunta: L.q[tipo](nombre),
      respuesta: `${hoy.length ? L.a(nombre, tipo, lista(hoy, idioma), hoy.length > 1) : L.no(nombre, tipo)}${man.length ? L.man(lista(man, idioma)) : ""}`,
    });
  }
  return pr;
}

// Tabla (HTML) o "" sin datos.
export function tablaMareaIB(nombre, marea, idioma = "en") {
  const L = textos(idioma);
  const dia = eventosDe(marea);
  if (!dia.length) return "";
  const filas = dia.map((e) => `<tr><td>${e.manana ? L.manana : L.hoy}</td><td>${e.tipo === "pleamar" ? L.pleamar : L.bajamar}</td><td>${esc(e.hora)}</td><td>${esc(alt(e.altura, idioma))} m</td></tr>`).join("");
  return `<section aria-labelledby="t-hoy-manana"><h2 id="t-hoy-manana">${esc(L.h2(nombre))}</h2>
<div class="tabla-env"><table><thead><tr><th scope="col">${L.dia}</th><th scope="col">${L.marea}</th><th scope="col">${L.hora}</th><th scope="col">${L.altura}</th></tr></thead><tbody>${filas}</tbody></table></div>
<p class="nota">${esc(L.nota)}</p></section>`;
}
