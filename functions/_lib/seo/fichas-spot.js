// functions/_lib/seo/fichas-spot.js — bloques propios de cada ficha de spot
// (2026-12-02, Mikel: «que cada página pública tenga contenido que ninguna
// otra tiene», solo con datos reales). /spots/<slug>, /en/spots/<slug> y
// /pt/spots/<slug>, de España, Portugal y Nueva Zelanda. Debajo del h1: no
// cambia título, descripción ni h1 (regla de las medidas de SEO).
//
//   - Frase propia en el primer párrafo: abrigo del spot (ABRIGO_SPOTS de
//     oleaje-costero.js, la misma tabla con la que la app corrige la ola).
//   - «Mejor hora para pescar hoy» (mejor-hora.js, índice de la app hora a
//     hora sobre la serie que la página ya pide).
//   - «Sol y luna hoy» (sol-luna-hoy.js, sin red).
//   - «Especies de temporada aquí» con la talla mínima de su zona y su
//     fuente (o la norma oficial donde mirarla).
//   - «Cámara»: solo si el spot no tiene, la más cercana con su distancia (si
//     la tiene, ya sale el bloque «Cámaras» de siempre).
// «Spots cercanos» con distancias, «Agua hoy», preguntas y licencia ya
// existían y no se tocan.
//
// Regla de Mikel: nunca inventar y nunca esconder un bloque; sin dato de hoy
// «Temporalmente no disponible», y sin dato estructural una alternativa real.
// Puro: test/fichas-especie.test.js / test/fichas-spot.test.js.

import * as VA from "../../../assets/js/ventana-actividad.js";
import { esc } from "./base.js";
import { rutaIdioma } from "./idiomas.js";
import { especiesDeSpot, nombreCortoSpot, camarasPublicasDeSpot, slugEspecie } from "./datos.js";
import { ABRIGO_SPOTS } from "../oleaje-costero.js";
import { camarasEnlaceNZ } from "./extra-nz.js";
import { bloqueMejorHora } from "./mejor-hora.js";
import { bloqueSolLuna } from "./sol-luna-hoy.js";
import { tallaDeZona, nombreEspecieIdioma, nombreZona, insertarTrasIntro, MESES_LARGOS } from "./fichas-especie.js";

const RUMBOS = {
  es: ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"],
  en: ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"],
  pt: ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"],
};
const rumbo = (g, idioma) => (RUMBOS[idioma] || RUMBOS.es)[Math.round((((g % 360) + 360) % 360) / 22.5) % 16];
const kmTxt = (km, idioma) => {
  const v = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return idioma === "en" ? String(v) : String(v).replace(".", ",");
};

const T = {
  es: {
    nivel: { "muy abrigada": "muy abrigado", semiabrigada: "semiabrigado", abrigada: "abrigado" },
    abrigo: (n, r, a, p) => `Es un spot ${n}: el mar abierto solo le entra de lleno del ${r} (±${a}°); con ola de otras direcciones, a la orilla llega en torno al ${p} % de la de mar abierto (estimación por la forma de la costa).`,
    especies: "Especies de temporada aquí", especiesNota: (m, z) => `En ${m}, en la zona de ${z}. Talla mínima de la zona con su norma; manda siempre la norma vigente.`,
    sinEspecies: (m, m2, l) => `Este mes no hay especies de nuestra lista en temporada aquí; en ${m2} vuelven ${l}.`,
    sinNada: "No tenemos especies con datos para la zona de este spot.",
    talla: "talla mínima", norma: "norma", veda: "en veda",
    camara: "Cámara", sinCamara: (n, href, km) => `Este spot no tiene cámara; la más cercana está en <a href="${href}">${n}</a> (${km} km).`,
    sinCamaraNinguna: "Este spot no tiene cámara y no conocemos ninguna cerca.",
  },
  en: {
    nivel: { "muy abrigada": "very sheltered", semiabrigada: "partly sheltered", abrigada: "sheltered" },
    abrigo: (n, r, a, p) => `It is a ${n} spot: open-sea swell only reaches it fully from the ${r} (±${a}°); with waves from other directions, about ${p}% of the open-sea wave reaches the shore (estimate from the shape of the coast).`,
    especies: "Species in season here", especiesNota: (m, z) => `In ${m}, in the ${z} area. Minimum size for the area with its rule; the rules in force always prevail.`,
    sinEspecies: (m, m2, l) => `No species on our list are in season here this month; in ${m2}, ${l} come back.`,
    sinNada: "We have no species data for this spot's area.",
    talla: "minimum size", norma: "rule", veda: "closed season",
    camara: "Camera", sinCamara: (n, href, km) => `This spot has no camera; the nearest one is at <a href="${href}">${n}</a> (${km} km).`,
    sinCamaraNinguna: "This spot has no camera and we don't know of any nearby.",
  },
  pt: {
    nivel: { "muy abrigada": "muito abrigado", semiabrigada: "semiabrigado", abrigada: "abrigado" },
    abrigo: (n, r, a, p) => `É um pesqueiro ${n}: o mar aberto só lhe entra em cheio de ${r} (±${a}°); com ondulação de outras direções, chega à costa cerca de ${p} % da onda de mar aberto (estimativa pela forma da costa).`,
    especies: "Espécies da época aqui", especiesNota: (m, z) => `Em ${m}, na zona de ${z}. Tamanho mínimo da zona com a sua norma; prevalece sempre a norma em vigor.`,
    sinEspecies: (m, m2, l) => `Este mês não há espécies da nossa lista na época aqui; em ${m2} voltam ${l}.`,
    sinNada: "Não temos espécies com dados para a zona deste pesqueiro.",
    talla: "tamanho mínimo", norma: "norma", veda: "em defeso",
    camara: "Câmara", sinCamara: (n, href, km) => `Este pesqueiro não tem câmara; a mais próxima está em <a href="${href}">${n}</a> (${km} km).`,
    sinCamaraNinguna: "Este pesqueiro não tem câmara e não conhecemos nenhuma perto.",
  },
};
const textos = (idioma) => T[idioma] || T.es;
const Y = { es: "y", en: "and", pt: "e" };
const listaY = (xs, idioma) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${Y[idioma] || "y"} ${xs[xs.length - 1]}`);
const esNZ = (spot) => spot?.pais === "nz";
const zonaDe = (spot) => (esNZ(spot) ? spot.region : VA.regionPorCoordenadas(spot.lat, spot.lon));
const nombreSpot = (s) => (esNZ(s) ? s.nombre : nombreCortoSpot(s.nombre));

// Frase de abrigo (texto plano) o "" si el spot no está en la tabla.
export function fraseAbrigo(slug, idioma = "es") {
  const p = ABRIGO_SPOTS[slug];
  if (!p || !Number.isFinite(p.centro)) return "";
  const L = textos(idioma);
  return L.abrigo(L.nivel[p.nivel] || L.nivel.abrigada, rumbo(p.centro, idioma), p.semiancho, Math.round(p.coefAbrigado * 100));
}

// Especies de la zona del spot con presencia en `mes` (y sin veda).
function especiesEnMes(especiesDatos, spot, mes) {
  const zona = zonaDe(spot);
  const lista = (especiesDatos?.especies || []).filter((e) => {
    if (esNZ(spot) !== (e.pais === "nz")) return false;
    if (!e.presencia?.[zona]?.meses?.includes(mes)) return false;
    if (!VA.MODALIDADES.some((m) => e.modalidades?.[m]?.aplica === true)) return false;
    return esNZ(spot) || !VA.vedaActiva(e, zona, mes);
  });
  return lista;
}

// En temporada este mes; si no hay, el próximo mes con alguna.
export function especiesTemporadaSpot(especiesDatos, spot, mes) {
  const ahora = esNZ(spot) ? especiesEnMes(especiesDatos, spot, mes)
    : (() => {
      // España y Portugal: las mismas que la tabla de la página (especiesDeSpot).
      const ids = new Set();
      const porM = especiesDeSpot(especiesDatos, spot, mes).porModalidad;
      for (const m of VA.MODALIDADES) for (const x of porM[m] || []) if (x.deTemporada) ids.add(x.id);
      return (especiesDatos?.especies || []).filter((e) => ids.has(e.id));
    })();
  if (ahora.length) return { mes, especies: ahora, siguiente: null };
  for (let k = 1; k < 12; k++) {
    const m2 = ((mes - 1 + k) % 12) + 1;
    const vuelven = especiesEnMes(especiesDatos, spot, m2);
    if (vuelven.length) return { mes, especies: [], siguiente: { mes: m2, especies: vuelven } };
  }
  return { mes, especies: [], siguiente: null };
}

export function bloqueEspeciesTemporada(especiesDatos, spot, mes, idioma = "es") {
  const L = textos(idioma);
  const zona = zonaDe(spot);
  const meses = MESES_LARGOS[idioma] || MESES_LARGOS.es;
  const { especies, siguiente } = especiesTemporadaSpot(especiesDatos, spot, mes);
  const href = (e) => rutaIdioma(`/especies/${slugEspecie(e.id)}`, idioma);
  const enlace = (e) => `<a href="${esc(href(e))}">${esc(nombreEspecieIdioma(e, idioma))}</a>`;
  let cuerpo;
  if (especies.length) {
    const euskadi = !esNZ(spot) && VA.enEuskadi(spot.lat, spot.lon);
    const filas = especies
      .map((e) => {
        const t = !esNZ(spot) ? VA.tallasParaRegion(e, zona, euskadi).find((x) => Number.isFinite(x.valor_cm)) : null;
        const ambito = t ? ((idioma !== "es" && t[`ambito_corto_${idioma}`]) || t.ambito_corto || t.ambito || "") : "";
        const talla = t
          ? `${esc(L.talla)}: <strong>${t.valor_cm} cm</strong> <span class="nota">(${esc(ambito)}${t.url ? `, <a href="${esc(t.url)}" rel="noopener nofollow" target="_blank">${esc(L.norma)}</a>` : ""})</span>`
          : (() => {
            const alt = tallaDeZona(e, zona, especiesDatos, idioma);
            return `<span class="nota">${alt.url ? `<a href="${esc(alt.url)}" rel="noopener nofollow" target="_blank">${esc(alt.texto)}</a>` : esc(alt.texto)}</span>`;
          })();
        return { nombre: nombreEspecieIdioma(e, idioma), html: `<li>${enlace(e)} · ${talla}</li>` };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, idioma));
    cuerpo = `<ul class="especies-temporada">${filas.map((f) => f.html).join("")}</ul>
<p class="nota">${esc(L.especiesNota(meses[mes - 1], nombreZona(zona, idioma)))}</p>`;
  } else if (siguiente) {
    const lista = siguiente.especies.slice(0, 6).map(enlace);
    cuerpo = `<p>${L.sinEspecies(esc(meses[mes - 1]), esc(meses[siguiente.mes - 1]), listaY(lista, idioma))}</p>`;
  } else {
    cuerpo = `<p class="nota">${esc(L.sinNada)}</p>`;
  }
  return `<section class="tarjeta" aria-labelledby="t-temporada-aqui"><h2 id="t-temporada-aqui">${esc(L.especies)}</h2>\n${cuerpo}</section>`;
}

// ¿Tiene el spot cámara que se pueda enseñar? (las mismas listas que el
// bloque «Cámaras» de la página).
export function tieneCamara(spot, camarasApp = {}) {
  if (esNZ(spot)) return camarasEnlaceNZ(spot.slug).length > 0;
  const c = camarasPublicasDeSpot(spot.slug, camarasApp);
  return c.externas.length > 0 || c.enApp;
}

// "" si el spot tiene cámara (ya sale «Cámaras»); si no, la más cercana.
// `todos` = los spots con página en este idioma y país.
export function bloqueCamaraCercana(spot, todos, camarasApp = {}, idioma = "es") {
  if (tieneCamara(spot, camarasApp)) return "";
  const L = textos(idioma);
  const cerca = (todos || []).filter((s) => s.slug !== spot.slug && tieneCamara(s, camarasApp))
    .map((s) => ({ s, km: VA.distanciaKm(spot.lat, spot.lon, s.lat, s.lon) }))
    .sort((a, b) => a.km - b.km)[0];
  const txt = cerca
    ? L.sinCamara(esc(nombreSpot(cerca.s)), esc(rutaIdioma(`/spots/${cerca.s.slug}`, idioma)), kmTxt(cerca.km, idioma))
    : esc(L.sinCamaraNinguna);
  return `<section class="tarjeta" aria-labelledby="t-cam"><h2 id="t-cam">${esc(L.camara)}</h2><p>${txt}</p></section>`;
}

// Todo junto, sobre el HTML ya hecho de la ficha del spot.
// opts: { spot, todos, especiesDatos, mes, mejorHora, solLuna, camarasApp, idioma }
export function conBloquesSpot(html, { spot, todos, especiesDatos, mes, mejorHora = null, solLuna = null, camarasApp = {}, idioma = "es" }) {
  try {
    const especie = (id) => {
      const e = (especiesDatos?.especies || []).find((x) => x.id === id);
      return e ? { nombre: nombreEspecieIdioma(e, idioma), href: rutaIdioma(`/especies/${slugEspecie(e.id)}`, idioma) } : null;
    };
    const bloques = [
      bloqueMejorHora(mejorHora, idioma, especie),
      bloqueSolLuna(solLuna, idioma),
      bloqueEspeciesTemporada(especiesDatos, spot, mes, idioma),
      bloqueCamaraCercana(spot, todos, camarasApp, idioma),
    ].filter(Boolean).join("\n");
    return insertarTrasIntro(html, fraseAbrigo(spot.slug, idioma), bloques);
  } catch {
    return html; // nunca rompe la página
  }
}
