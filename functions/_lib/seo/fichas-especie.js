// functions/_lib/seo/fichas-especie.js — bloques propios de cada ficha de
// especie (2026-12-02, Mikel: «que cada página pública tenga contenido que
// ninguna otra tiene», solo con datos reales). Para /especies/<slug>,
// /en/species/<slug> y /pt/especies/<slug>, de España y Portugal y de Nueva
// Zelanda. Debajo del h1: no cambia título, descripción ni h1 (regla de las
// medidas de SEO).
//
//   - Frase propia añadida al primer párrafo (zonas, temporada más larga y
//     más corta, freza, número de spots).
//   - «Mes a mes»: tira de 12 meses por zona (temporada, freza, veda) con la
//     talla mínima de cada zona y su fuente.
//   - «Dónde se pesca»: 3-6 spots de Costaviva, cada uno con su porqué
//     (temporada ahora en su zona, fondo que prefiere la especie).
//   - «Cómo reconocerla»: SOLO campos que existen (nombre científico,
//     nombres por idioma con su fuente, grupo, fondo preferido, profundidad
//     verificada) y una foto con licencia libre de Wikimedia Commons con su
//     atribución (datos/especies-fotos.json, scripts/especies-fotos/; desde
//     el 2026-12-03). Sin foto válida, lo dice.
//
// Regla de Mikel: nunca inventar y nunca esconder un bloque; sin dato, una
// alternativa real (p. ej. sin talla con fuente → enlace a la norma oficial).
// Puro: test/fichas-especie.test.js / test/fichas-spot.test.js.

import * as VA from "../../../assets/js/ventana-actividad.js";
import { esc } from "./base.js";
import { rutaIdioma } from "./idiomas.js";
import { REGIONES_MAREAS, nombreCortoSpot, esPublico } from "./datos.js";
import { AREAS_MPI } from "../../../assets/js/normativa-nz.js";

const MESES = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  pt: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
};
const MESES_LARGOS = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
export const NOMBRE_ZONA_ESPECIE = {
  es: { cantabrico: "Cantábrico", atlantico_norte: "Galicia", portugal: "Portugal", golfo_cadiz: "Golfo de Cádiz", mediterraneo: "Mediterráneo", baleares: "Baleares", canarias: "Canarias", azores: "Azores", madeira: "Madeira" },
  en: { cantabrico: "Bay of Biscay", atlantico_norte: "Galicia", portugal: "Portugal", golfo_cadiz: "Gulf of Cádiz", mediterraneo: "Mediterranean", baleares: "Balearic Islands", canarias: "Canary Islands", azores: "Azores", madeira: "Madeira" },
  pt: { cantabrico: "Cantábrico", atlantico_norte: "Galiza", portugal: "Portugal", golfo_cadiz: "Golfo de Cádis", mediterraneo: "Mediterrâneo", baleares: "Baleares", canarias: "Canárias", azores: "Açores", madeira: "Madeira" },
};
const esNZ = (e) => e?.pais === "nz" || String(e?.id || "").startsWith("nz-");
export const nombreZona = (z, idioma) => AREAS_MPI[z]?.nombre || NOMBRE_ZONA_ESPECIE[idioma]?.[z] || NOMBRE_ZONA_ESPECIE.es[z] || z;
export const nombreEspecieIdioma = (e, idioma) => e?.nombres?.[idioma] || (esNZ(e) ? e?.nombres?.en : null) || e?.nombres?.es || e?.id;
const listaY = (xs, y) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${y} ${xs[xs.length - 1]}`);

const T = {
  es: {
    y: "y",
    intro: {
      zonas: (n, nombre) => (n === 1 ? `En los datos de Costaviva está en una zona: ${nombre}.` : `En los datos de Costaviva está en ${n} zonas.`),
      larga: (z, n) => (n === 12 ? `En ${z} se pesca todo el año.` : `Su temporada más larga es en ${z} (${n} meses).`),
      corta: (z, n) => `La temporada más corta, en ${z} (${n} ${n === 1 ? "mes" : "meses"}).`,
      freza: (l) => `Freza: ${l}.`,
      spots: (n) => `Se puede buscar en ${n} spots que sigue Costaviva.`,
    },
    tira: "Mes a mes", tiraNota: "✓ temporada · F freza (si la pescas, devuélvela) · V veda. Resaltado, el mes actual.",
    zona: "Zona", talla: "Talla mínima", norma: "norma", sinTalla: (a) => `Consulta la talla mínima en ${a}`,
    autoridad: { es: "la normativa estatal (RD 560/1995, BOE)", pt: "la tabla de tallas de la DGRM (Portugal)", nz: (a) => `las reglas de MPI (${a})` },
    sinZonas: "Sin meses con datos para esta especie.",
    donde: (n) => `Dónde se pesca ${n}`, dondeNota: "Spots de Costaviva donde está esta especie, elegidos por temporada y fondo.",
    temporadaAhora: (z) => `de temporada ahora en ${z}`, fueraTemporada: (z, l) => `en ${z}: ${l}`, fondo: (f) => `fondo de ${f}`,
    sustrato: { roca: "roca", arena: "arena", fango: "fango" },
    sinSpots: "No hay spots de Costaviva en las zonas de esta especie.",
    modos: { costa: "desde costa", embarcacion: "desde embarcación", submarina: "en pesca submarina" },
    dondeRespuesta: (modos, noCosta, zonas) => `${modos ? `Se pesca ${modos}${noCosta ? ", no desde costa," : ""} en` : "Está en"} ${zonas}.`,
    reconocer: (n) => `Cómo reconocer ${n}`, cientifico: "Nombre científico", nombres: "Otros nombres", grupo: "Grupo",
    grupos: { pez: "pez", cefalopodo: "cefalópodo", crustaceo: "crustáceo", molusco: "molusco" },
    prefiere: "Fondo que prefiere", prof: "Profundidad habitual", hasta: (m) => `hasta unos ${m} m`,
    fuenteNombres: "Nombres según", sinFoto: "No tenemos una foto con licencia libre de esta especie.",
    foto: "Foto", fotoFuente: "Wikimedia Commons", fotoLicencias: { "Dominio público": "Dominio público" },
    idiomas: { es: "español", en: "inglés", pt: "portugués", eu: "euskera", gl: "gallego", ca: "catalán", mi: "maorí" },
  },
  en: {
    y: "and",
    intro: {
      zonas: (n, nombre) => (n === 1 ? `In Costaviva's data it is found in one area: ${nombre}.` : `In Costaviva's data it is found in ${n} areas.`),
      larga: (z, n) => (n === 12 ? `In ${z} it is caught all year.` : `Its longest season is in ${z} (${n} months).`),
      corta: (z, n) => `The shortest is in ${z} (${n} ${n === 1 ? "month" : "months"}).`,
      freza: (l) => `Spawning: ${l}.`,
      spots: (n) => `You can look for it at ${n} spots that Costaviva follows.`,
    },
    tira: "Month by month", tiraNota: "✓ season · F spawning (if you catch it, release it) · V closed season. Highlighted: this month.",
    zona: "Area", talla: "Minimum size", norma: "rule", sinTalla: (a) => `Check the minimum size in ${a}`,
    autoridad: { es: "Spain's national rules (RD 560/1995, BOE)", pt: "the DGRM minimum size table (Portugal)", nz: (a) => `the MPI rules (${a})` },
    sinZonas: "No months with data for this species.",
    donde: (n) => `Where to catch ${n}`, dondeNota: "Costaviva spots where this species is found, picked by season and seabed.",
    temporadaAhora: (z) => `in season now in ${z}`, fueraTemporada: (z, l) => `in ${z}: ${l}`, fondo: (f) => `${f} seabed`,
    sustrato: { roca: "rocky", arena: "sandy", fango: "muddy" },
    sinSpots: "There are no Costaviva spots in this species' areas.",
    modos: { costa: "from the shore", embarcacion: "from a boat", submarina: "by spearfishing" },
    dondeRespuesta: (modos, noCosta, zonas) => `${modos ? `Caught ${modos}${noCosta ? ", not from the shore," : ""} in` : "Found in"} ${zonas}.`,
    reconocer: (n) => `How to recognise ${n}`, cientifico: "Scientific name", nombres: "Other names", grupo: "Group",
    grupos: { pez: "fish", cefalopodo: "cephalopod", crustaceo: "crustacean", molusco: "mollusc" },
    prefiere: "Preferred seabed", prof: "Usual depth", hasta: (m) => `down to about ${m} m`,
    fuenteNombres: "Names from", sinFoto: "We don't have a freely licensed photo of this species.",
    foto: "Photo", fotoFuente: "Wikimedia Commons", fotoLicencias: { "Dominio público": "Public domain" },
    idiomas: { es: "Spanish", en: "English", pt: "Portuguese", eu: "Basque", gl: "Galician", ca: "Catalan", mi: "Māori" },
  },
  pt: {
    y: "e",
    intro: {
      zonas: (n, nombre) => (n === 1 ? `Nos dados da Costaviva está numa zona: ${nombre}.` : `Nos dados da Costaviva está em ${n} zonas.`),
      larga: (z, n) => (n === 12 ? `Em ${z} pesca-se todo o ano.` : `A sua época mais longa é em ${z} (${n} meses).`),
      corta: (z, n) => `A mais curta é em ${z} (${n} ${n === 1 ? "mês" : "meses"}).`,
      freza: (l) => `Desova: ${l}.`,
      spots: (n) => `Pode procurá-la em ${n} pesqueiros acompanhados pela Costaviva.`,
    },
    tira: "Mês a mês", tiraNota: "✓ época · F desova (se a apanhar, devolva-a) · V defeso. Em destaque, o mês atual.",
    zona: "Zona", talla: "Tamanho mínimo", norma: "norma", sinTalla: (a) => `Consulte o tamanho mínimo ${a}`,
    autoridad: { es: "na norma estatal espanhola (RD 560/1995, BOE)", pt: "na tabela de tamanhos mínimos da DGRM", nz: (a) => `nas regras do MPI (${a})` },
    sinZonas: "Sem meses com dados para esta espécie.",
    donde: (n) => `Onde se pesca ${n}`, dondeNota: "Pesqueiros da Costaviva onde está esta espécie, escolhidos pela época e pelo fundo.",
    temporadaAhora: (z) => `na época agora em ${z}`, fueraTemporada: (z, l) => `em ${z}: ${l}`, fondo: (f) => `fundo de ${f}`,
    sustrato: { roca: "rocha", arena: "areia", fango: "lodo" },
    sinSpots: "Não há pesqueiros da Costaviva nas zonas desta espécie.",
    modos: { costa: "de terra", embarcacion: "de embarcação", submarina: "na caça submarina" },
    dondeRespuesta: (modos, noCosta, zonas) => `${modos ? `Pesca-se ${modos}${noCosta ? ", não de terra," : ""} em` : "Está em"} ${zonas}.`,
    reconocer: (n) => `Como reconhecer ${n}`, cientifico: "Nome científico", nombres: "Outros nomes", grupo: "Grupo",
    grupos: { pez: "peixe", cefalopodo: "cefalópode", crustaceo: "crustáceo", molusco: "molusco" },
    prefiere: "Fundo preferido", prof: "Profundidade habitual", hasta: (m) => `até cerca de ${m} m`,
    fuenteNombres: "Nomes segundo", sinFoto: "Não temos uma fotografia com licença livre desta espécie.",
    foto: "Fotografia", fotoFuente: "Wikimedia Commons", fotoLicencias: { "Dominio público": "Domínio público" },
    idiomas: { es: "espanhol", en: "inglês", pt: "português", eu: "basco", gl: "galego", ca: "catalão", mi: "maori" },
  },
};
const textos = (idioma) => T[idioma] || T.es;

// Meses en texto ("ene–mar, nov") en el idioma.
export function mesesTexto(meses, idioma = "es") {
  const ms = [...new Set(meses || [])].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
  if (!ms.length) return "";
  if (ms.length === 12) return idioma === "en" ? "all year" : idioma === "pt" ? "todo o ano" : "todo el año";
  // Tramos circulares (oct–mar cruza el año).
  const en = new Set(ms);
  const inicios = ms.filter((m) => !en.has(m === 1 ? 12 : m - 1));
  const N = MESES[idioma] || MESES.es;
  return inicios.map((i) => {
    let f = i;
    while (en.has(f === 12 ? 1 : f + 1) && (f === 12 ? 1 : f + 1) !== i) f = f === 12 ? 1 : f + 1;
    return f === i ? N[i - 1] : `${N[i - 1]}–${N[f - 1]}`;
  }).join(", ");
}

// Zonas de la especie con sus meses (orden de la app; NZ: áreas de MPI).
export function zonasDeEspecie(e) {
  const orden = esNZ(e) ? Object.keys(AREAS_MPI) : VA.REGIONES;
  return orden.filter((r) => e?.presencia?.[r]?.meses?.length).map((r) => ({
    zona: r,
    meses: [...new Set(e.presencia[r].meses)],
    freza: e.freza?.por_region?.[r]?.meses || [],
    vedas: (e.vedas || []).filter((v) => !v.regiones?.length || v.regiones.includes(r)).flatMap((v) => v.meses || []),
  }));
}

// Talla mínima de una zona con su fuente, o la norma oficial donde mirarla.
export function tallaDeZona(e, zona, especiesDatos, idioma = "es") {
  const L = textos(idioma);
  if (AREAS_MPI[zona]) return { cm: null, url: AREAS_MPI[zona].url, texto: L.sinTalla(L.autoridad.nz(AREAS_MPI[zona].nombre)) };
  const t = VA.tallasParaRegion(e, zona, false).find((x) => Number.isFinite(x.valor_cm));
  if (t) {
    const ambito = (idioma !== "es" && t[`ambito_corto_${idioma}`]) || t.ambito_corto || t.ambito || "";
    return { cm: t.valor_cm, url: t.url || null, texto: ambito };
  }
  const pt = ["portugal", "azores", "madeira"].includes(zona);
  const fuente = especiesDatos?.fuentes?.[pt ? "dgrm_tmc_2025" : "boe_rd560"];
  return { cm: null, url: fuente?.url || null, texto: L.sinTalla(pt ? L.autoridad.pt : L.autoridad.es) };
}

// Frase propia para el primer párrafo (texto plano) o "".
export function introExtraEspecie(e, nSpots, idioma = "es") {
  const L = textos(idioma).intro;
  const zonas = zonasDeEspecie(e);
  if (!zonas.length) return nSpots ? L.spots(nSpots) : "";
  const partes = [L.zonas(zonas.length, nombreZona(zonas[0].zona, idioma))];
  if (zonas.length > 1) {
    const orden = [...zonas].sort((a, b) => b.meses.length - a.meses.length);
    const larga = orden[0], corta = orden[orden.length - 1];
    if (larga.meses.length !== corta.meses.length) partes.push(`${L.larga(nombreZona(larga.zona, idioma), larga.meses.length)} ${L.corta(nombreZona(corta.zona, idioma), corta.meses.length)}`);
  }
  const frezas = zonas.filter((z) => z.freza.length).map((z) => `${mesesTexto(z.freza, idioma)} (${nombreZona(z.zona, idioma)})`);
  if (frezas.length) partes.push(L.freza(listaY(frezas.slice(0, 3), textos(idioma).y)));
  if (nSpots) partes.push(L.spots(nSpots));
  return partes.join(" ");
}

export function bloqueTiraMeses(e, especiesDatos, mes, idioma = "es") {
  const L = textos(idioma);
  const zonas = zonasDeEspecie(e);
  const N = MESES[idioma] || MESES.es;
  if (!zonas.length) return `<section class="tarjeta" aria-labelledby="t-mes-a-mes"><h2 id="t-mes-a-mes">${esc(L.tira)}</h2><p class="nota">${esc(L.sinZonas)}</p></section>`;
  const celda = (z, m) => {
    const marcas = [z.meses.includes(m) ? "✓" : "", z.freza.includes(m) ? "F" : "", z.vedas.includes(m) ? "V" : ""].join("");
    return `<td${m === mes ? ' class="ahora"' : ""}>${marcas || "·"}</td>`;
  };
  const filaTalla = (z) => {
    const t = tallaDeZona(e, z.zona, especiesDatos, idioma);
    const enlace = t.url ? ` <a href="${esc(t.url)}" rel="noopener nofollow" target="_blank">${esc(L.norma)}</a>` : "";
    return t.cm != null ? `<strong>${t.cm} cm</strong> <span class="nota">${esc(t.texto)}</span>${enlace}` : `<span class="nota">${t.url ? `<a href="${esc(t.url)}" rel="noopener nofollow" target="_blank">${esc(t.texto)}</a>` : esc(t.texto)}</span>`;
  };
  return `<section class="tarjeta" aria-labelledby="t-mes-a-mes"><h2 id="t-mes-a-mes">${esc(L.tira)}</h2>
<div class="tabla-env"><table class="tira-meses"><thead><tr><th scope="col">${esc(L.zona)}</th>${N.map((n, i) => `<th scope="col"${i + 1 === mes ? ' class="ahora"' : ""}>${esc(n)}</th>`).join("")}<th scope="col">${esc(L.talla)}</th></tr></thead><tbody>
${zonas.map((z) => `<tr><th scope="row">${esc(nombreZona(z.zona, idioma))}</th>${N.map((_, i) => celda(z, i + 1)).join("")}<td>${filaTalla(z)}</td></tr>`).join("\n")}
</tbody></table></div>
<p class="nota">${esc(L.tiraNota)}</p></section>`;
}

// Zona de especies de un spot (NZ: su área de MPI).
const zonaDeSpot = (s) => (s.pais === "nz" ? s.region : VA.regionPorCoordenadas(s.lat, s.lon));
// Grupo para repartir (no más de 2 por grupo): región de /spots o zona de NZ.
const grupoDeSpot = (s) => (s.pais === "nz" ? s.zona || s.region : REGIONES_MAREAS.find((r) => r.spots.has(s.slug))?.slug || "otra");

// Número estable de un texto (FNV-1a), solo para desempatar.
function huella(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ¿El fondo del spot es el que prefiere la especie? (tipo-fondo.json)
function fondoCoincide(pref, entrada) {
  if (!pref?.length || !entrada) return null;
  const f = entrada.fondo_1000 || entrada.fondo_500 || {};
  const orilla = entrada.orilla?.tipo || null;
  if (pref.includes("roca") && ((f.roca || 0) >= 0.3 || ["roca", "acantilado", "escollera"].includes(orilla))) return "roca";
  if (pref.includes("arena") && ((f.arena || 0) >= 0.3 || ["playa_arena", "playa"].includes(orilla))) return "arena";
  if (pref.includes("fango") && (f.fango || 0) >= 0.3) return "fango";
  return null;
}

// 3-6 spots públicos donde está la especie, con su porqué. `spots` = solo
// los que tienen página en este idioma (IB o NZ).
export function spotsDeEspecie(e, spots, mes, tipoFondo = null, max = 6) {
  const presentes = (spots || []).filter((s) => e?.presencia?.[zonaDeSpot(s)]?.meses?.length);
  const cands = presentes.map((s) => {
    const zona = zonaDeSpot(s);
    const meses = e.presencia[zona].meses;
    const veda = !esNZ(e) && VA.vedaActiva(e, zona, mes);
    const ahora = meses.includes(mes) && !veda;
    const fondo = fondoCoincide(VA.sustratoPreferido(e, zona), tipoFondo?.spots?.[s.slug]);
    return { spot: s, zona, meses, ahora, fondo, puntos: (ahora ? 2 : 0) + (fondo ? 2 : 0) };
  // Desempate estable por especie (no alfabético: si no, todas las fichas
  // sacarían los mismos spots de la «A»).
  }).sort((a, b) => b.puntos - a.puntos || huella(`${e.id}/${a.spot.slug}`) - huella(`${e.id}/${b.spot.slug}`));
  const elegidos = [];
  const porGrupo = new Map();
  // Primero uno por región, luego hasta dos.
  for (const tope of [1, 2]) {
    for (const c of cands) {
      if (elegidos.length >= max) break;
      const g = grupoDeSpot(c.spot);
      if (elegidos.includes(c) || (porGrupo.get(g) || 0) >= tope) continue;
      porGrupo.set(g, (porGrupo.get(g) || 0) + 1);
      elegidos.push(c);
    }
  }
  for (const c of cands) {
    if (elegidos.length >= Math.min(3, max)) break;
    if (!elegidos.includes(c)) elegidos.push(c);
  }
  return { total: presentes.length, elegidos };
}

// Respuesta directa a «dónde se pesca X» (2026-12-12, medida
// `seo-20-paginas`: «donde se pesca la merluza» en posición ~5 con una lista
// de spots como única respuesta): modalidades con `aplica: true`, «no desde
// costa» solo si el dato dice `aplica: false`, y las zonas con meses de
// presencia. Solo datos de especies.json.
export function respuestaDondeSePesca(e, idioma = "es") {
  const L = textos(idioma);
  const zonas = zonasDeEspecie(e).map((z) => nombreZona(z.zona, idioma));
  if (!zonas.length) return "";
  const modos = ["costa", "embarcacion", "submarina"].filter((m) => e?.modalidades?.[m]?.aplica === true).map((m) => L.modos[m]);
  const noCosta = e?.modalidades?.costa?.aplica === false && modos.length > 0;
  return L.dondeRespuesta(listaY(modos, L.y), noCosta, listaY(zonas, L.y));
}

export function bloqueDondeSePesca(e, spots, mes, tipoFondo, idioma = "es") {
  const L = textos(idioma);
  const respuesta = respuestaDondeSePesca(e, idioma);
  const n = nombreEspecieIdioma(e, idioma).toLowerCase();
  const { elegidos } = spotsDeEspecie(e, spots, mes, tipoFondo);
  const nombreSpot = (s) => (s.pais === "nz" ? s.nombre : nombreCortoSpot(s.nombre));
  const cuerpo = elegidos.length
    ? `<ul class="cercanos">${elegidos.map((c) => {
      const z = nombreZona(c.zona, idioma);
      const porque = [c.ahora ? L.temporadaAhora(z) : L.fueraTemporada(z, mesesTexto(c.meses, idioma)), c.fondo ? L.fondo(L.sustrato[c.fondo]) : null].filter(Boolean).join(" · ");
      return `<li><a href="${esc(rutaIdioma(`/spots/${c.spot.slug}`, idioma))}">${esc(nombreSpot(c.spot))}</a> <span class="nota">${esc(porque)}</span></li>`;
    }).join("")}</ul><p class="nota">${esc(L.dondeNota)}</p>`
    : `<p class="nota">${esc(L.sinSpots)}</p>`;
  return `<section class="tarjeta" aria-labelledby="t-donde-unico"><h2 id="t-donde-unico">${esc(L.donde(n))}</h2>\n${respuesta ? `<p class="respuesta-donde"><strong>${esc(respuesta)}</strong></p>\n` : ""}${cuerpo}</section>`;
}

// Foto de la especie (datos/especies-fotos.json) válida para publicar: ruta
// propia, autor, licencia libre (sin NC/ND) y página de Commons.
const LICENCIA_LIBRE = /^(CC0|Dominio público|CC BY(-SA)? \d(\.\d)?)$/;
export function fotoValida(f) {
  return Boolean(f && /^\/assets\/img\/especies\/[a-z0-9-]+\.(webp|jpg)$/.test(f.archivo || "") && String(f.autor || "").trim()
    && LICENCIA_LIBRE.test(f.licencia || "") && /^https:\/\//.test(f.licencia_url || "")
    && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(f.fuente_url || "")
    && Number.isFinite(f.ancho) && Number.isFinite(f.alto));
}
const ORGANIZACION = /\b(Ifremer|NOAA|Museum|Museu|Museo|Institut\w*|Agency|Service|Survey|University|Universidad|Government|Department)\b/i;
const licenciaTexto = (f, idioma) => textos(idioma).fotoLicencias[f.licencia] || f.licencia;

export function figuraFoto(e, foto, idioma = "es") {
  if (!fotoValida(foto)) return "";
  const L = textos(idioma);
  const cientifico = foto.taxon || String(e.cientifico || "").split(" (")[0].trim();
  const alt = `${nombreEspecieIdioma(e, idioma)} (${cientifico})`;
  return `<figure class="foto-especie"><img src="${esc(foto.archivo)}" alt="${esc(alt)}" width="${foto.ancho}" height="${foto.alto}" loading="lazy" decoding="async">
<figcaption>${esc(L.foto)}: ${esc(foto.autor)} · <a href="${esc(foto.licencia_url)}" rel="noopener nofollow license" target="_blank">${esc(licenciaTexto(foto, idioma))}</a> · <a href="${esc(foto.fuente_url)}" rel="noopener nofollow" target="_blank">${esc(L.fotoFuente)}</a></figcaption></figure>`;
}

// JSON-LD ImageObject de la foto (o null). `origen` = https://costaviva.org.
export function imagenLd(e, foto, idioma = "es", origen = "https://costaviva.org") {
  if (!fotoValida(foto)) return null;
  const L = textos(idioma);
  const credito = `${L.foto}: ${foto.autor} · ${licenciaTexto(foto, idioma)} · ${L.fotoFuente}`;
  return {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    contentUrl: `${origen}${foto.archivo}`,
    name: `${nombreEspecieIdioma(e, idioma)} (${foto.taxon || String(e.cientifico || "").split(" (")[0].trim()})`,
    width: foto.ancho,
    height: foto.alto,
    creator: { "@type": ORGANIZACION.test(foto.autor) ? "Organization" : "Person", name: foto.autor },
    license: foto.licencia_url,
    acquireLicensePage: foto.fuente_url,
    creditText: credito,
    copyrightNotice: foto.licencia === "CC0" || foto.licencia === "Dominio público" ? licenciaTexto(foto, idioma) : `© ${foto.autor}`,
  };
}

// Añade el ImageObject al <head>, junto al JSON-LD que ya haya.
export function conImagenLd(html, ld) {
  if (!ld) return html;
  const i = html.indexOf("</head>");
  return i < 0 ? html : `${html.slice(0, i)}<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n${html.slice(i)}`;
}

export function bloqueReconocer(e, especiesDatos, idioma = "es", foto = null) {
  const L = textos(idioma);
  const n = nombreEspecieIdioma(e, idioma).toLowerCase();
  const filas = [];
  const cientifico = String(e.cientifico || "").split(" (")[0].trim();
  if (cientifico) filas.push([L.cientifico, `<em>${esc(cientifico)}</em>`]);
  // NZ: los nombres en español y portugués son traducciones nuestras, no
  // nombres en uso: solo el inglés y el maorí.
  const otros = Object.entries(e.nombres || {}).filter(([k, v]) => k !== idioma && v && v !== nombreEspecieIdioma(e, idioma) && (!esNZ(e) || k === "en" || k === "mi"))
    .map(([k, v]) => `${esc(v)} <span class="nota">(${esc(L.idiomas[k] || k)})</span>`);
  if (otros.length) filas.push([L.nombres, otros.join(" · ")]);
  if (L.grupos[e.grupo]) filas.push([L.grupo, esc(L.grupos[e.grupo])]);
  const pref = VA.sustratoPreferido(e);
  if (pref?.length) filas.push([L.prefiere, esc(listaY(pref.map((x) => L.sustrato[x] || x), L.y))]);
  const p = e.profundidad_m;
  if (p?.verificado && (Array.isArray(p.valor) || Number.isFinite(p.maximo))) {
    filas.push([L.prof, esc([Array.isArray(p.valor) ? `${p.valor[0]}–${p.valor[1]} m` : null, Number.isFinite(p.maximo) ? L.hasta(p.maximo) : null].filter(Boolean).join(", "))]);
  }
  const fuentes = (e.nombres_fuentes || []).map((id) => especiesDatos?.fuentes?.[id]).filter((f) => f?.url && esPublico(f.cita || f.titulo || "x"));
  return `<section class="tarjeta" aria-labelledby="t-reconocer"><h2 id="t-reconocer">${esc(L.reconocer(n))}</h2>
<dl class="ficha-datos">${filas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>
${fuentes.length ? `<p class="nota">${esc(L.fuenteNombres)}: ${fuentes.map((f) => `<a href="${esc(f.url)}" rel="noopener nofollow" target="_blank">${esc(f.cita || f.titulo)}</a>`).join(" · ")}.</p>` : ""}
${fotoValida(foto) ? figuraFoto(e, foto, idioma) : `<p class="nota">${esc(L.sinFoto)}</p>`}</section>`;
}

// Mete una frase al final del primer <p class="intro"> y los bloques justo
// después. Si la página no tiene intro, los bloques van tras el h1.
export function insertarTrasIntro(html, fraseExtra, bloques) {
  const i = html.indexOf('<p class="intro">');
  if (i >= 0) {
    const fin = html.indexOf("</p>", i);
    if (fin < 0) return html;
    const extra = fraseExtra ? ` ${esc(fraseExtra)}` : "";
    return `${html.slice(0, fin)}${extra}</p>\n${bloques}${html.slice(fin + 4)}`;
  }
  const h = html.indexOf("</h1>");
  return h < 0 ? html : `${html.slice(0, h + 5)}\n${bloques}${html.slice(h + 5)}`;
}

// Todo junto, sobre el HTML ya hecho de la ficha.
// `extraHtml`: secciones que van detrás (búsquedas, preguntas; carga-fichas.js).
// `foto`: entrada de datos/especies-fotos.json (o null).
export function conBloquesEspecie(html, { e, especiesDatos, spots, mes, tipoFondo = null, idioma = "es", extraHtml = "", foto = null, origen = "https://costaviva.org" }) {
  try {
    const { total } = spotsDeEspecie(e, spots, mes, tipoFondo);
    const bloques = [
      bloqueTiraMeses(e, especiesDatos, mes, idioma),
      bloqueDondeSePesca(e, spots, mes, tipoFondo, idioma),
      bloqueReconocer(e, especiesDatos, idioma, foto),
      extraHtml,
    ].filter(Boolean).join("\n");
    return conImagenLd(insertarTrasIntro(html, introExtraEspecie(e, total, idioma), bloques), imagenLd(e, foto, idioma, origen));
  } catch {
    return html; // nunca rompe la página
  }
}

export { MESES_LARGOS };
