// functions/_lib/seo/busquedas-especie.js — secciones de la ficha de especie
// con la redacción de lo que de verdad se busca (2026-12-02, Mikel). La
// demanda sale de datos-robots/seo/palabras-{es,pt,nz}.json y de Search
// Console: «pesca de lubina», «pesca ao robalo», «snapper fishing», más las
// técnicas («spinning», «surfcasting», «jigging», «land based fishing»).
// De ahí los títulos:
//
//   es: «Pescar X desde costa» · «Cebos y señuelos para X» ·
//       «Cuándo se pesca X: mejor época y hora» · «Pescar X desde embarcación»
//   en: «X fishing from the shore» · «Best bait and lures for X» · …
//   pt: «Pescar X de terra» · «Iscos e amostras para X» · …
//
// Cada sección, 2-4 frases SOLO con datos de especies.json (modalidades,
// cebos con su modalidad y su fuente, presencia por zona, freza, actividad
// publicable, consejo de profundidad) más enlaces a las guías de Aprende de
// su modalidad (GUIAS_POR_MODALIDAD de enlaces-aprende.js) y a spots donde se
// aplica. Nada de normas, cifras ni récords que no estén en los datos. Sale
// la sección solo si la especie tiene esa modalidad o esos datos (2-4 por
// especie). Puro: test/busquedas-especie.test.js.

import * as VA from "../../../assets/js/ventana-actividad.js";
import { esc } from "./base.js";
import { rutaIdioma } from "./idiomas.js";
import { esPublico, nombreCortoSpot } from "./datos.js";
import { GUIAS_POR_MODALIDAD } from "./enlaces-aprende.js";
import { zonasDeEspecie, spotsDeEspecie, mesesTexto, nombreZona, nombreEspecieIdioma, MESES_LARGOS } from "./fichas-especie.js";

const TECNICA = {
  es: { surfcasting: "surfcasting", roca: "pesca desde las rocas", spinning: "spinning", flotador: "flotador (boya)", puerto: "pesca en puerto", "embarcación": "fondo desde la embarcación", jigging: "jigging", "curricán": "curricán", fondo: "pesca a fondo", eging: "eging (señuelos para cefalópodos)" },
  en: { surfcasting: "surfcasting", roca: "rock fishing", spinning: "spinning", flotador: "float fishing", puerto: "harbour fishing", "embarcación": "bottom fishing from a boat", jigging: "jigging", "curricán": "trolling", fondo: "bottom fishing", eging: "egi (squid jigs)" },
  pt: { surfcasting: "surfcasting", roca: "pesca nas rochas", spinning: "spinning", flotador: "bóia", puerto: "pesca no porto", "embarcación": "pesca ao fundo de embarcação", jigging: "jigging", "curricán": "corrico", fondo: "pesca ao fundo", eging: "egi (amostras para cefalópodes)" },
};

const T = {
  es: {
    y: "y",
    costa: (n) => `Pescar ${n} desde costa`,
    cebos: (n) => `Cebos y señuelos para ${n}`,
    epoca: (n) => `Cuándo se pesca ${n}: mejor época y hora`,
    barco: (n) => `Pescar ${n} desde embarcación`,
    tecnicas: (l) => `Desde costa se pesca sobre todo con ${l}.`,
    cebosModo: (l) => `Cebos que recogemos para esta modalidad: ${l}.`,
    spots: "Spots donde probar:",
    guias: "Guías:",
    naturales: (l) => `Cebos naturales: ${l}.`,
    senuelos: (l) => `Señuelos: ${l}.`,
    sinSenuelos: "No recogemos señuelos artificiales para esta especie: lo habitual son los cebos naturales de la lista.",
    fuenteCebos: "Cebos citados en:",
    meses: (l, z) => `Los meses con más zonas de temporada son ${l} (de temporada en ${z}).`,
    mesesTodo: "Está de temporada todo el año en todas sus zonas.",
    freza: (l) => `En freza (${l}), si la pescas, devuélvela.`,
    hora: (t) => `Hora: ${t}`,
    horaSpot: "La mejor hora de cada día la da el índice de pesca de cada spot, por ejemplo:",
    prof: (t) => `Profundidad según la época: ${t}.`,
    barcoTecnicas: (l) => `Desde embarcación se pesca con ${l}.`,
  },
  en: {
    y: "and",
    costa: (n) => `${n} fishing from the shore`,
    cebos: (n) => `Best bait and lures for ${n}`,
    epoca: (n) => `When to catch ${n}: best season and time`,
    barco: (n) => `${n} fishing from a boat`,
    tecnicas: (l) => `From the shore it is mostly caught by ${l}.`,
    cebosModo: (l) => `Baits we list for this method: ${l}.`,
    spots: "Spots to try:",
    guias: "Guides:",
    naturales: (l) => `Natural baits: ${l}.`,
    senuelos: (l) => `Lures: ${l}.`,
    sinSenuelos: "We don't list artificial lures for this species: natural baits from the list are the usual choice.",
    fuenteCebos: "Baits cited by:",
    meses: (l, z) => `The months with the most areas in season are ${l} (in season in ${z}).`,
    mesesTodo: "It is in season all year in all its areas.",
    freza: (l) => `While spawning (${l}), release it if you catch it.`,
    hora: (t) => `Time of day: ${t}`,
    horaSpot: "The best time each day comes from each spot's fishing index, for example:",
    prof: (t) => `Depth by season: ${t}.`,
    barcoTecnicas: (l) => `From a boat it is fished by ${l}.`,
  },
  pt: {
    y: "e",
    costa: (n) => `Pescar ${n} de terra`,
    cebos: (n) => `Iscos e amostras para ${n}`,
    epoca: (n) => `Quando se pesca ${n}: melhor época e hora`,
    barco: (n) => `Pescar ${n} de embarcação`,
    tecnicas: (l) => `De terra pesca-se sobretudo com ${l}.`,
    cebosModo: (l) => `Iscos que registamos para esta modalidade: ${l}.`,
    spots: "Pesqueiros onde experimentar:",
    guias: "Guias:",
    naturales: (l) => `Iscos naturais: ${l}.`,
    senuelos: (l) => `Amostras: ${l}.`,
    sinSenuelos: "Não registamos amostras artificiais para esta espécie: o habitual são os iscos naturais da lista.",
    fuenteCebos: "Iscos citados em:",
    meses: (l, z) => `Os meses com mais zonas na época são ${l} (na época em ${z}).`,
    mesesTodo: "Está na época todo o ano em todas as suas zonas.",
    freza: (l) => `Na desova (${l}), se a apanhar, devolva-a.`,
    hora: (t) => `Hora: ${t}`,
    horaSpot: "A melhor hora de cada dia é dada pelo índice de pesca de cada pesqueiro, por exemplo:",
    prof: (t) => `Profundidade consoante a época: ${t}.`,
    barcoTecnicas: (l) => `De embarcação pesca-se com ${l}.`,
  },
};
const textos = (idioma) => T[idioma] || T.es;
const listaY = (xs, y) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${y} ${xs[xs.length - 1]}`);
const nombreCebo = (c, idioma) => (idioma !== "es" && c[`nombre_${idioma}`]) || c.nombre;
// Texto en el idioma de la página: en/pt solo si existe su campo traducido.
const campoIdioma = (o, k, idioma) => (idioma === "es" ? o?.[k] : o?.[`${k}_${idioma}`]) || null;
// «Hora»: solo si el texto de actividad habla de momentos del día o de la marea.
const HABLA_DE_HORA = /amanecer|anochecer|atardecer|noche|madrugada|mediod|marea|dawn|dusk|night|tide|sunrise|sunset|amanhecer|anoitecer|entardecer|noite|maré/i;

// Cebos de una modalidad (sin repetir) y sus técnicas (campo `modalidad`).
function cebosDe(e, modalidad) {
  const vistos = new Set();
  return (e.cebos || []).filter((c) => c?.nombre && VA.modalidadesDeCebo(c).includes(modalidad))
    .filter((c) => !vistos.has(c.nombre.toLowerCase()) && vistos.add(c.nombre.toLowerCase()));
}
const tecnicasDe = (cebos, idioma) => [...new Set(cebos.map((c) => c.modalidad).filter((m) => TECNICA.es[m]))].map((m) => TECNICA[idioma]?.[m] || TECNICA.es[m]);

// Guía de Aprende de cada técnica (ids de formacion.json; el test comprueba
// que existen).
export const GUIA_TECNICA = {
  surfcasting: ["equipo-surfcasting"], spinning: ["equipo-spinning-costa", "senuelo-guia"], flotador: ["boya-fija-corrediza"],
  roca: ["bajo-corredizo"], puerto: ["bajo-boya"], eging: ["jibionera-egi"], jigging: ["equipo-jigging"],
  "curricán": ["equipo-currican"], "embarcación": ["equipo-fondo-barco"], fondo: ["equipo-fondo-barco"],
};
const guiasDeTecnicas = (cebos) => [...new Set(cebos.flatMap((c) => GUIA_TECNICA[c.modalidad] || []))];

const enlacesGuias = (ids, guias, idioma) => ids.map((id) => guias?.[id]).filter(Boolean)
  .map((g) => `<a href="${esc(rutaIdioma(`/aprende/${g.id}`, idioma))}">${esc(g.nombre)}</a>`);
const enlacesSpots = (lista, idioma) => lista.map((c) => `<a href="${esc(rutaIdioma(`/spots/${c.spot.slug}`, idioma))}">${esc(c.spot.pais === "nz" ? c.spot.nombre : nombreCortoSpot(c.spot.nombre))}</a>`);

const seccion = (id, titulo, parrafos) => `<section aria-labelledby="t-${id}"><h2 id="t-${id}">${esc(titulo)}</h2>\n${parrafos.filter(Boolean).map((p) => `<p>${p}</p>`).join("\n")}</section>`;

// Meses en los que la especie está de temporada en más zonas.
export function mesesPico(e) {
  const zonas = zonasDeEspecie(e);
  if (!zonas.length) return null;
  const cuenta = Array.from({ length: 12 }, (_, i) => zonas.filter((z) => z.meses.includes(i + 1)).length);
  const max = Math.max(...cuenta);
  if (!max) return null;
  const meses = cuenta.map((c, i) => (c === max ? i + 1 : null)).filter(Boolean);
  return { meses, zonas: zonas.filter((z) => meses.every((m) => z.meses.includes(m))).map((z) => z.zona), todo: meses.length === 12 && max === zonas.length };
}

// Secciones (2-4) para la especie. `guias` = { id: { id, nombre } } en el
// idioma de la página (formacion*.json); `spots` = spots con página.
export function seccionesBusqueda(e, { spots = [], mes = 1, tipoFondo = null, guias = {}, idioma = "es" } = {}) {
  const L = textos(idioma);
  const n = nombreEspecieIdioma(e, idioma);
  const nMin = n.toLowerCase();
  const tit = (f) => { const t = f(nMin); return t.charAt(0).toUpperCase() + t.slice(1); };
  const { elegidos } = spotsDeEspecie(e, spots, mes, tipoFondo, 6);
  const out = [];

  if (e.modalidades?.costa?.aplica === true) {
    const cebos = cebosDe(e, "costa");
    const tec = tecnicasDe(cebos, idioma);
    const sp = enlacesSpots(elegidos.filter((c) => c.fondo).concat(elegidos.filter((c) => !c.fondo)).slice(0, 3), idioma);
    // Guías de las técnicas de sus cebos (GUIA_TECNICA); si no hay, las de
    // costa de siempre.
    const porTecnica = guiasDeTecnicas(cebos);
    // Moluscos (pāua, 2027-01-02): se cogen a mano, sin caña; las guías de
    // surfcasting o spinning de costa no les valen.
    const gu = e.grupo === "molusco" ? [] : enlacesGuias((porTecnica.length ? porTecnica : GUIAS_POR_MODALIDAD.costa).slice(0, 3), guias, idioma);
    out.push({ tipo: "costa", html: seccion("busq-costa", tit(L.costa), [
      tec.length ? esc(L.tecnicas(listaY(tec, L.y))) : null,
      cebos.length ? esc(L.cebosModo(listaY(cebos.slice(0, 5).map((c) => nombreCebo(c, idioma).toLowerCase()), L.y))) : null,
      sp.length ? `${esc(L.spots)} ${sp.join(", ")}.` : null,
      gu.length ? `${esc(L.guias)} ${gu.join(" · ")}.` : null,
    ]) });
  }

  const cebos = (e.cebos || []).filter((c) => c?.nombre);
  if (cebos.length) {
    const vistos = new Set();
    const unicos = cebos.filter((c) => !vistos.has(c.nombre.toLowerCase()) && vistos.add(c.nombre.toLowerCase()));
    const nat = unicos.filter((c) => c.tipo !== "artificial").map((c) => nombreCebo(c, idioma).toLowerCase());
    const art = unicos.filter((c) => c.tipo === "artificial").map((c) => nombreCebo(c, idioma).toLowerCase());
    const fuentes = [...new Map(unicos.filter((c) => c.url).map((c) => [c.url, c])).values()].slice(0, 2);
    const nota = campoIdioma(e, "cebos_nota", idioma);
    out.push({ tipo: "cebos", html: seccion("busq-cebos", tit(L.cebos), [
      nat.length ? esc(L.naturales(listaY(nat.slice(0, 8), L.y))) : null,
      art.length ? esc(L.senuelos(listaY(art.slice(0, 6), L.y))) : esc(L.sinSenuelos),
      nota && esPublico(nota) ? esc(nota) : null,
      fuentes.length ? `<span class="nota">${esc(L.fuenteCebos)} ${fuentes.map((c) => `<a href="${esc(c.url)}" rel="noopener nofollow" target="_blank">${esc(new URL(c.url).hostname.replace(/^www\./, ""))}</a>`).join(" · ")}</span>` : null,
    ]) });
  }

  const pico = mesesPico(e);
  if (pico) {
    const ML = MESES_LARGOS[idioma] || MESES_LARGOS.es;
    const zonas = zonasDeEspecie(e);
    const frezas = zonas.filter((z) => z.freza.length).map((z) => `${mesesTexto(z.freza, idioma)}, ${nombreZona(z.zona, idioma)}`);
    const act = campoIdioma(e.actividad, "valor", idioma);
    const actHora = act && esPublico(act) && HABLA_DE_HORA.test(act) ? act : null;
    const sp = enlacesSpots(elegidos.filter((c) => c.ahora).slice(0, 2), idioma);
    out.push({ tipo: "epoca", html: seccion("busq-epoca", tit(L.epoca), [
      esc(pico.todo ? L.mesesTodo : L.meses(listaY(pico.meses.length > 4 ? [mesesTexto(pico.meses, idioma)] : pico.meses.map((m) => ML[m - 1]), L.y), listaY(pico.zonas.map((z) => nombreZona(z, idioma)), L.y))),
      frezas.length ? esc(L.freza(frezas.slice(0, 3).join("; "))) : null,
      actHora ? esc(L.hora(actHora)) : null,
      sp.length ? `${esc(L.horaSpot)} ${sp.join(", ")}.` : null,
    ]) });
  }

  if (e.modalidades?.embarcacion?.aplica === true) {
    const cebosB = cebosDe(e, "embarcacion");
    const tec = tecnicasDe(cebosB, idioma);
    const consejo = VA.consejoProfundidad(e, "embarcacion");
    const porTecnica = guiasDeTecnicas(cebosB).filter((id) => !GUIAS_POR_MODALIDAD.costa.includes(id));
    const gu = enlacesGuias([...new Set([...porTecnica, ...GUIAS_POR_MODALIDAD.embarcacion])].slice(0, 3), guias, idioma);
    const parrafos = [
      tec.length ? esc(L.barcoTecnicas(listaY(tec, L.y))) : null,
      cebosB.length ? esc(L.cebosModo(listaY(cebosB.slice(0, 5).map((c) => nombreCebo(c, idioma).toLowerCase()), L.y))) : null,
      consejo && idioma === "es" ? esc(L.prof(consejo)) : null,
      gu.length ? `${esc(L.guias)} ${gu.join(" · ")}.` : null,
    ];
    // Solo si dice algo propio de la especie (técnicas, cebos o profundidad).
    if (parrafos.slice(0, 3).some(Boolean)) out.push({ tipo: "embarcacion", html: seccion("busq-barco", tit(L.barco), parrafos) });
  }
  return out.slice(0, 4);
}

// Guías de Aprende por id con su nombre en el idioma (formacion*.json).
export function guiasPorId(formacionLoc, formacionEs) {
  const out = {};
  for (const f of formacionEs?.fichas || []) out[f.id] = { id: f.id, nombre: f.nombre };
  for (const f of formacionLoc?.fichas || []) if (out[f.id]) out[f.id] = { id: f.id, nombre: f.nombre || out[f.id].nombre };
  return out;
}
