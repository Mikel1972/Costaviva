// functions/_lib/seo/licencias.js — licencia de pesca recreativa en la ficha
// de cada spot de España y Portugal (es/en/pt), 2026-11-28.
//
// Por qué: Search Console muestra clics de anglófonos en las fichas en inglés
// de Canarias, la Costa Blanca y Oporto (turistas y residentes extranjeros).
// Lo primero que no saben es que hace falta licencia y dónde se saca.
//
// Fuentes (abiertas el 2026-11-28, solo oficiales):
//  - Real Decreto 347/2011, art. 8 (BOE, consolidado): para pescar desde
//    tierra hace falta la licencia que expide «una comunidad autónoma del
//    litoral o de las ciudades de Ceuta y Melilla»; con embarcación, la de la
//    comunidad de su puerto base (disp. adic. 5ª).
//  - FAQ de MAPA: la licencia es para pescar «ya sea desde tierra, desde
//    embarcación o a través de la modalidad de pesca de recreo submarina».
//  - Página de cada comunidad (abajo). Asturias, Cantabria y Murcia no se
//    pudieron abrir (503 / protección anti-robots): para ellas solo se dice
//    que la expide su gobierno y se enlaza la FAQ de MAPA.
//  - MAPA, red de reservas marinas.
//  - Portugal: DGRM, licença de pesca lúdica («Disponível para cidadãos
//    nacionais não residentes ou estrangeiros»; «Apeada - pesca de terra»);
//    FAQ 2026: no vale en Madeira ni Azores.
// Nada de precios, plazos ni tallas que no salgan de esas páginas.

import { esc, documento, migasHtml, migasJsonLd, cta, ctaPt, DOMINIO } from "./base.js";
import { ctaEn } from "./paginas-en.js";
import { rutaIdioma } from "./idiomas.js";

export const URL_BOE_RD347 = "https://www.boe.es/eli/es/rd/2011/03/11/347/con";
export const URL_MAPA_FAQ = "https://www.mapa.gob.es/es/pesca/temas/pesca-maritima-de-recreo/preguntas-frecuentes";
export const URL_MAPA_RESERVAS = "https://www.mapa.gob.es/es/pesca/temas/proteccion-recursos-pesqueros/reservas-marinas-de-espana";
export const URL_DGRM = "https://www.dgrm.pt/licenca-de-pesca-ludica";

// online: se puede pedir por internet (según su página); ingles: la página
// está en inglés. url null = no verificada.
export const COMUNIDADES = {
  galicia: { nombre: { es: "la Xunta de Galicia", en: "the Galician government (Xunta de Galicia)", pt: "o governo da Galiza (Xunta de Galicia)" }, url: "https://sede.xunta.gal/detalle-procedemento?codtram=PE405A", online: true },
  asturias: { nombre: { es: "el Principado de Asturias", en: "the Asturias regional government", pt: "o governo regional das Astúrias" }, url: null },
  cantabria: { nombre: { es: "el Gobierno de Cantabria", en: "the Cantabria regional government", pt: "o governo regional da Cantábria" }, url: null },
  pais_vasco: { nombre: { es: "el Gobierno Vasco", en: "the Basque government", pt: "o governo basco" }, url: "https://www.euskadi.eus/autorizacion/licencias-de-pesca-maritima-recreativa/web01-a2arraku/es/", online: true },
  cataluna: { nombre: { es: "la Generalitat de Catalunya", en: "the Catalan government (Generalitat de Catalunya)", pt: "o governo da Catalunha (Generalitat)" }, url: "https://tramits.gencat.cat/en/tramits/tramits-temes/3587-llicencia-pesca-recreativa-superficie", online: true, ingles: true },
  valencia: { nombre: { es: "la Generalitat Valenciana", en: "the Valencian regional government (Generalitat Valenciana)", pt: "o governo valenciano (Generalitat Valenciana)" }, url: "https://sede.gva.es/va/detall-tramit?id_proc=647", online: true },
  murcia: { nombre: { es: "la Región de Murcia", en: "the Murcia regional government", pt: "o governo regional de Múrcia" }, url: null },
  andalucia: { nombre: { es: "la Junta de Andalucía", en: "the Andalusian government (Junta de Andalucía)", pt: "o governo da Andaluzia (Junta de Andalucía)" }, url: "https://juntadeandalucia.es/temas/medio-ambiente/caza-pesca/licencias.html", online: true },
  baleares: { nombre: { es: "el Govern de les Illes Balears", en: "the Balearic government (Govern de les Illes Balears)", pt: "o governo das Baleares" }, url: "https://www.caib.es/seucaib/es/tramites/tramite/96401", online: true },
  canarias: { nombre: { es: "el Gobierno de Canarias", en: "the Canary Islands government (Gobierno de Canarias)", pt: "o governo das Canárias" }, url: "https://www.gobiernodecanarias.org/pesca/temas/pesca_recreativa/licencias.html", online: true },
};

// Spots del Mediterráneo que no son de la Comunitat Valenciana (el resto de
// esa región sí lo es).
const MED = {
  cataluna: ["roses", "blanes", "cambrils"],
  murcia: ["cartagena", "aguilas", "cabodepalos"],
  andalucia: ["malaga", "nerja", "almeria", "roquetas"],
  baleares: ["palma", "ciutadella", "formentera", "calamillor", "sonbou", "muro"],
};

// Comunidad (clave de COMUNIDADES), "portugal" o null.
export function comunidadDeSpot(slug, regionSlug) {
  switch (regionSlug) {
    case "galicia": return "galicia";
    case "asturias": return "asturias";
    case "cantabria": return "cantabria";
    case "pais-vasco": return "pais_vasco";
    case "canarias": return "canarias";
    case "golfo-de-cadiz": return "andalucia";
    case "portugal": return "portugal";
    case "mediterraneo":
      for (const [c, lista] of Object.entries(MED)) if (lista.includes(slug)) return c;
      return "valencia";
    default: return null;
  }
}

const T = {
  es: {
    titulo: "Licencia de pesca",
    es: "Para pescar en el mar en España, desde tierra, en embarcación o en submarina, hace falta la licencia de pesca marítima de recreo. La expide cada comunidad autónoma del litoral (Real Decreto 347/2011).",
    aqui: (n, url) => url ? `Aquí la expide ${n}: <a href="${url}" rel="noopener" target="_blank">su página oficial</a>.` : `Aquí la expide ${n}.`,
    online: " Se puede pedir por internet.", ingles: "",
    faq: (u) => `Dudas generales: <a href="${u}" rel="noopener" target="_blank">preguntas frecuentes del Ministerio de Agricultura, Pesca y Alimentación</a>.`,
    reservas: (u) => `En las <a href="${u}" rel="noopener" target="_blank">reservas marinas</a> la pesca está limitada o prohibida. Las tallas mínimas de cada especie están en la tabla de esta página.`,
    pt: (u) => `En Portugal continental hace falta la licença de pesca lúdica, también para pescar desde tierra («apeada»). Los extranjeros pueden sacarla por internet: <a href="${u}" rel="noopener" target="_blank">página oficial de la DGRM</a>. No sirve en Madeira ni en Azores.`,
    nota: "Normas oficiales, resumidas: lo que vale es lo que diga el organismo de cada sitio.",
    todas: "Licencia en todas las zonas de España y Portugal →",
  },
  en: {
    titulo: "Fishing licence",
    es: "To fish in the sea in Spain, from the shore, from a boat or spearfishing, you need a recreational sea fishing licence. Each coastal region issues its own (Royal Decree 347/2011).",
    aqui: (n, url) => url ? `Here it is issued by ${n}: <a href="${url}" rel="noopener" target="_blank">official page</a>.` : `Here it is issued by ${n}.`,
    online: " You can apply online.", ingles: " The page is in English.",
    faq: (u) => `General questions: <a href="${u}" rel="noopener" target="_blank">FAQ of the Spanish Ministry of Agriculture, Fisheries and Food</a> (in Spanish).`,
    reservas: (u) => `Fishing is restricted or banned in <a href="${u}" rel="noopener" target="_blank">marine reserves</a>. Minimum sizes for each species are in the table on this page.`,
    pt: (u) => `In mainland Portugal you need a recreational fishing licence (licença de pesca lúdica), also for shore fishing («apeada»). Foreigners can buy it online: <a href="${u}" rel="noopener" target="_blank">official DGRM page</a>. It is not valid in Madeira or the Azores.`,
    nota: "Official rules, summarised: what counts is what the local authority says.",
    todas: "Fishing licence in every area of Spain and Portugal →",
  },
  pt: {
    titulo: "Licença de pesca",
    es: "Para pescar no mar em Espanha, de terra, de embarcação ou na pesca submarina, é precisa a licença de pesca marítima recreativa. Emite-a cada comunidade autónoma do litoral (Real Decreto 347/2011).",
    aqui: (n, url) => url ? `Aqui emite-a ${n}: <a href="${url}" rel="noopener" target="_blank">página oficial</a>.` : `Aqui emite-a ${n}.`,
    online: " Pode pedir-se pela internet.", ingles: " A página está em inglês.",
    faq: (u) => `Dúvidas gerais: <a href="${u}" rel="noopener" target="_blank">perguntas frequentes do Ministério da Agricultura, Pescas e Alimentação de Espanha</a>.`,
    reservas: (u) => `Nas <a href="${u}" rel="noopener" target="_blank">reservas marinhas</a> a pesca está limitada ou proibida. Os tamanhos mínimos de cada espécie estão na tabela desta página.`,
    pt: (u) => `Em Portugal continental é precisa a licença de pesca lúdica, também para pescar de terra («apeada»). Os estrangeiros podem comprá-la pela internet: <a href="${u}" rel="noopener" target="_blank">página oficial da DGRM</a>. Não é válida na Madeira nem nos Açores.`,
    nota: "Regras oficiais, resumidas: vale o que disser a entidade de cada sítio.",
    todas: "Licença em todas as zonas de Espanha e Portugal →",
  },
};

export function bloqueLicencia(slug, regionSlug, idioma = "es") {
  const t = T[idioma] || T.es;
  const c = comunidadDeSpot(slug, regionSlug);
  if (!c) return "";
  let cuerpo;
  if (c === "portugal") {
    cuerpo = `<p>${t.pt(URL_DGRM)}</p>`;
  } else {
    const com = COMUNIDADES[c];
    const extra = com.url ? `${com.online ? t.online : ""}${com.ingles ? t.ingles : ""}` : "";
    cuerpo = `<p>${t.es} ${t.aqui(com.nombre[idioma] || com.nombre.es, com.url)}${extra}</p>
<p>${t.faq(URL_MAPA_FAQ)}</p>
<p>${t.reservas(URL_MAPA_RESERVAS)}</p>`;
  }
  return `<section class="tarjeta aviso" aria-labelledby="t-licencia"><h2 id="t-licencia">${t.titulo}</h2>
${cuerpo}
<p><a href="${rutaIdioma(`/spots/${SLUG_LICENCIA}`, idioma)}">${t.todas}</a></p>
<p class="nota">${t.nota}</p></section>`;
}

// ---------------------------------------------------------------------------
// Página «licencia de pesca» para visitantes y residentes extranjeros
// (2026-11-28): /spots/fishing-licence (es), /en/spots/fishing-licence,
// /pt/spots/fishing-licence. Mismo slug en los tres idiomas para que el
// hreflang (rutaIdioma) enlace las tres.
// ---------------------------------------------------------------------------

export const SLUG_LICENCIA = "fishing-licence";
const ORDEN = ["galicia", "asturias", "cantabria", "pais_vasco", "cataluna", "valencia", "murcia", "andalucia", "baleares", "canarias"];
const ZONAS = {
  galicia: { es: "Galicia", en: "Galicia", pt: "Galiza" },
  asturias: { es: "Asturias", en: "Asturias", pt: "Astúrias" },
  cantabria: { es: "Cantabria", en: "Cantabria", pt: "Cantábria" },
  pais_vasco: { es: "País Vasco", en: "Basque Country", pt: "País Basco" },
  cataluna: { es: "Cataluña (Costa Brava, Costa Daurada)", en: "Catalonia (Costa Brava, Costa Daurada)", pt: "Catalunha (Costa Brava, Costa Daurada)" },
  valencia: { es: "Comunitat Valenciana (Costa Blanca, Valencia, Castellón)", en: "Valencia region (Costa Blanca, Valencia, Castellón)", pt: "Comunidade Valenciana (Costa Blanca, Valência, Castellón)" },
  murcia: { es: "Región de Murcia (Mar Menor, Cartagena)", en: "Murcia (Mar Menor, Cartagena)", pt: "Múrcia (Mar Menor, Cartagena)" },
  andalucia: { es: "Andalucía (Costa del Sol, Almería, Cádiz, Huelva)", en: "Andalusia (Costa del Sol, Almería, Cádiz, Huelva)", pt: "Andaluzia (Costa del Sol, Almería, Cádiz, Huelva)" },
  baleares: { es: "Islas Baleares (Mallorca, Menorca, Ibiza, Formentera)", en: "Balearic Islands (Mallorca, Menorca, Ibiza, Formentera)", pt: "Ilhas Baleares (Maiorca, Menorca, Ibiza, Formentera)" },
  canarias: { es: "Canarias", en: "Canary Islands", pt: "Canárias" },
};
const P = {
  es: {
    titulo: "Licencia de pesca en el mar en España y Portugal: dónde sacarla | Costaviva",
    desc: "Licencia de pesca recreativa en el mar en España (por comunidades) y en Portugal (DGRM): quién la expide, si se puede pedir por internet y los enlaces oficiales.",
    h1: "Licencia de pesca en el mar en España y Portugal",
    intro: "Para pescar en el mar hace falta licencia, también desde la orilla. Aquí está quién la expide en cada zona, con el enlace oficial.",
    migas: "Spots", es: "España", porZona: "Quién la expide en cada zona", zona: "Zona", organismo: "La expide", enlace: "Página oficial", online: "Por internet",
    si: "sí", no: "–", oficial: "página oficial", noVer: "no la hemos podido comprobar: pregunta en su gobierno o mira la FAQ del ministerio",
    pt: "Portugal", spots: "Spots de pesca en España y Portugal →",
  },
  en: {
    titulo: "Sea fishing licence in Spain and Portugal: where to get it | Costaviva",
    desc: "Recreational sea fishing licence in Spain (by region) and Portugal (DGRM) for visitors and expats: who issues it, whether you can apply online and the official links.",
    h1: "Sea fishing licence in Spain and Portugal",
    intro: "You need a licence to fish in the sea, also from the shore. Here is who issues it in each area, with the official link. Most official pages are in Spanish or Portuguese.",
    migas: "Spots", es: "Spain", porZona: "Who issues it in each area", zona: "Area", organismo: "Issued by", enlace: "Official page", online: "Online",
    si: "yes", no: "–", oficial: "official page", noVer: "we could not check it: ask the regional government or see the ministry FAQ",
    pt: "Portugal", spots: "Fishing spots in Spain and Portugal →",
  },
  pt: {
    titulo: "Licença de pesca no mar em Espanha e Portugal: onde tirá-la | Costaviva",
    desc: "Licença de pesca recreativa no mar em Espanha (por comunidades) e em Portugal (DGRM): quem a emite, se se pode pedir pela internet e as ligações oficiais.",
    h1: "Licença de pesca no mar em Espanha e Portugal",
    intro: "Para pescar no mar é precisa licença, também de terra. Aqui está quem a emite em cada zona, com a ligação oficial.",
    migas: "Pesqueiros", es: "Espanha", porZona: "Quem a emite em cada zona", zona: "Zona", organismo: "Emite-a", enlace: "Página oficial", online: "Pela internet",
    si: "sim", no: "–", oficial: "página oficial", noVer: "não a pudemos confirmar: pergunte ao governo regional ou veja as FAQ do ministério",
    pt: "Portugal", spots: "Pesqueiros em Espanha e Portugal →",
  },
};

export function paginaLicencia(idioma = "es") {
  const t = T[idioma] || T.es;
  const p = P[idioma] || P.es;
  const ruta = `/spots/${SLUG_LICENCIA}`;
  const migas = [{ nombre: p.migas, ruta: rutaIdioma("/spots", idioma) }, { nombre: p.h1, ruta: rutaIdioma(ruta, idioma) }];
  const filas = ORDEN.map((c) => {
    const com = COMUNIDADES[c];
    const enlace = com.url ? `<a href="${esc(com.url)}" rel="noopener" target="_blank">${esc(p.oficial)}</a>${com.ingles ? " (EN)" : ""}` : `<span class="nota">${esc(p.noVer)}</span>`;
    return `<tr><td>${esc(ZONAS[c][idioma] || ZONAS[c].es)}</td><td>${esc(com.nombre[idioma] || com.nombre.es)}</td><td>${enlace}</td><td>${com.url && com.online ? p.si : p.no}</td></tr>`;
  }).join("\n");
  const ctaF = idioma === "en" ? ctaEn : idioma === "pt" ? ctaPt : cta;
  const cuerpo = `${migasHtml(migas, idioma)}
<h1>${esc(p.h1)}</h1>
<p class="intro">${esc(p.intro)}</p>
<section aria-labelledby="t-es"><h2 id="t-es">${esc(p.es)}</h2>
<p>${t.es}</p>
<p>${t.faq(URL_MAPA_FAQ)}</p>
<p>${t.reservas(URL_MAPA_RESERVAS).replace(/ [^.]*tabla[^.]*\.$/, "")}</p>
<h3>${esc(p.porZona)}</h3>
<div class="tabla-env"><table><thead><tr><th scope="col">${esc(p.zona)}</th><th scope="col">${esc(p.organismo)}</th><th scope="col">${esc(p.enlace)}</th><th scope="col">${esc(p.online)}</th></tr></thead><tbody>
${filas}
</tbody></table></div></section>
<section aria-labelledby="t-pt"><h2 id="t-pt">${esc(p.pt)}</h2>
<p>${t.pt(URL_DGRM)}</p></section>
<p class="nota">${esc(t.nota)} <a href="${esc(URL_BOE_RD347)}" rel="noopener" target="_blank">Real Decreto 347/2011 (BOE)</a>.</p>
${ctaF()}
<p><a href="${esc(rutaIdioma("/spots", idioma))}">${esc(p.spots)}</a></p>`;
  const ld = [{ "@context": "https://schema.org", "@type": "WebPage", name: p.h1, url: `${DOMINIO}${rutaIdioma(ruta, idioma)}`, inLanguage: idioma }, migasJsonLd(migas)];
  return { titulo: p.titulo, html: documento({ titulo: p.titulo, descripcion: p.desc, ruta, cuerpo, ld, idioma, alternos: ["es", "en", "pt"] }) };
}
