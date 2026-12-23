// Piezas de texto comunes a los formatos nuevos (2026-12-13): cierre,
// enlace, créditos y configuración por zona (formatos-zonas.json).
import { readFileSync } from "node:fs";

export const CONFIG = JSON.parse(readFileSync(new URL("../formatos-zonas.json", import.meta.url), "utf8"));

export const COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";
export const GEBCO = "GEBCO Compilation Group (2026) GEBCO 2026 Grid";
export const ECMWF = "ECMWF Open Data (CC BY 4.0)";
export const OSM = "© OpenStreetMap contributors (ODbL)";

// Cierre con llamada útil (2026-12-18, Mikel): los reels entretienen pero no
// llevan a la app (Cantabria: 8.190 reproducciones, 2 altas). Antes
// «Mándaselo a quien pesca contigo / Costaviva te dice cuándo ir»; ahora qué
// da la app y que la prueba es gratis. «Mándaselo…» sigue en el pie del post.
// 2026-12-23 (Mikel): la llamada grande es «Enlace en la bio» (el enlace del
// pie no se puede pulsar en Instagram), con la web y la prueba debajo; menos
// palabras que antes en los 2 s del cierre. Lo ya grabado no se toca.
export const CIERRE_CTA = {
  es: { grande: "Enlace en la bio", pie: "14 días gratis, sin tarjeta" },
  en: { grande: "Link in bio", pie: "14-day free trial, no card" },
  pt: { grande: "Link na bio", pie: "14 dias grátis, sem cartão" },
};
export function cierre(idioma, arriba) {
  const c = CIERRE_CTA[idioma] || CIERRE_CTA.en;
  return { arriba: arriba[idioma] ?? arriba.en, grande: c.grande, web: "costaviva.org", pie: c.pie };
}

export function enlace(campana, red) {
  return `costaviva.org/empieza?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
}

// Las líneas finales del pie, iguales en todos: compartir, enlace, créditos, etiquetas.
export function finalPie({ es, campana, red, creditos, tags }) {
  const e = enlace(campana, red);
  return es
    ? ["Mándaselo a quien pesca contigo 🎣", `🔗 14 días gratis, sin tarjeta: ${e}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`, creditos, [...new Set(tags)].join(" ")]
    : ["Send this to your fishing buddy 🎣", `🔗 Try it free for 14 days, no card: ${e}${red === "instagram" ? " (or tap the link in bio)" : ""}`, creditos, [...new Set(tags)].join(" ")];
}

export const limpio = (s) => String(s).replace(/ /g, " ");

// km redondeados para el texto: 3 -> "3", 14.6 -> "15", 112 -> "110".
export function kmTexto(km) {
  if (km < 10) return String(Math.round(km));
  if (km < 100) return String(Math.round(km));
  return String(Math.round(km / 10) * 10);
}

// Sello visible en todo el reel menos el cierre (2026-12-19, Mikel): qué son
// los datos del mapa. Nunca «datos reales» junto a «previsión»: una
// previsión es una previsión. Según el producto de cada formato:
//   previsión de modelo: temporal y corrientes (IBI/GLO analysis-forecast
//     de Copernicus Marine) y viento (ECMWF IFS);
//   medido por satélite: sst, frentes y bonito (SST L4 NRT de observaciones),
//     afloramiento (SST L4, viento L4 de escaterómetro y clorofila L4) y
//     pluma (turbidez L3).
// Sin sello: faros (luces de OpenStreetMap y luna calculada) y vacia
// (relieve GEBCO, otro montaje): no son ni previsión ni medida del mar.
const SELLO_TEXTOS = {
  prevision: { es: "PREVISIÓN OFICIAL", en: "OFFICIAL FORECAST", pt: "PREVISÃO OFICIAL" },
  medido: { es: "DATOS REALES", en: "REAL DATA", pt: "DADOS REAIS" },
};
const MEDIDO_POR = {
  satelite: { es: "medidos por satélite", en: "measured by satellite", pt: "medidos por satélite" },
  boyas: { es: "medidos por boyas", en: "measured by buoys", pt: "medidos por boias" },
};
const COPERNICUS_UE = { es: "Copernicus (UE)", en: "Copernicus (EU)", pt: "Copernicus (UE)" };
export const SELLO_FORMATO = {
  temporal: { tipo: "prevision", fuente: COPERNICUS_UE },
  corrientes: { tipo: "prevision", fuente: COPERNICUS_UE },
  viento: { tipo: "prevision", fuente: { es: "ECMWF", en: "ECMWF", pt: "ECMWF" } },
  sst: { tipo: "medido", fuente: MEDIDO_POR.satelite },
  frentes: { tipo: "medido", fuente: MEDIDO_POR.satelite },
  bonito: { tipo: "medido", fuente: MEDIDO_POR.satelite },
  afloramiento: { tipo: "medido", fuente: MEDIDO_POR.satelite },
  pluma: { tipo: "medido", fuente: MEDIDO_POR.satelite },
};

// { tipo, titulo, fuente } para video.py, o null si el formato no lleva sello.
export function sello(formatoId, idioma) {
  const s = SELLO_FORMATO[formatoId];
  if (!s) return null;
  const l = ["es", "en", "pt"].includes(idioma) ? idioma : "en";
  return { tipo: s.tipo, titulo: SELLO_TEXTOS[s.tipo][l], fuente: s.fuente[l] };
}

// Reels que mezclan datos medidos y previsión (2026-12-19, Mikel: «si un reel
// tiene datos reales y previsión, debiera cambiar de uno a otro»): el guion
// del formato pone `selloTramos`, una lista de tramos en segundos del vídeo
//   [{ desde: 0, hasta: 6, tipo: "medido", fuente: "satelite" },
//    { desde: 6, tipo: "prevision", fuente: "copernicus" }]
// (`hasta` omitido = hasta el cierre; `panel`: "arriba" | "abajo" |
// "izquierda" | "derecha" si hay pantalla partida y se ven los dos a la vez).
// robot.mjs lo pasa a `sellos` con los textos y video.py (sellos.py) cambia el
// sello con un fundido de 0,3 s; cada tipo en su esquina. Solo cuentan como
// «datos reales» las observaciones de satélite (L3/L4) y las boyas: un
// análisis de modelo no es una medida, va como previsión.
const FUENTES = {
  medido: MEDIDO_POR,
  prevision: { copernicus: COPERNICUS_UE, ecmwf: SELLO_FORMATO.viento.fuente, met: { es: "MET Noruega", en: "MET Norway", pt: "MET Noruega" } },
};
const PANELES = {
  arriba: { es: "Arriba", en: "Top", pt: "Em cima" },
  abajo: { es: "Abajo", en: "Bottom", pt: "Em baixo" },
  izquierda: { es: "Izquierda", en: "Left", pt: "Esquerda" },
  derecha: { es: "Derecha", en: "Right", pt: "Direita" },
};
export function sellos(tramos, idioma) {
  const l = ["es", "en", "pt"].includes(idioma) ? idioma : "en";
  return tramos.map((x) => {
    const fuente = FUENTES[x.tipo]?.[x.fuente];
    if (!fuente) throw new Error(`sello: tipo/fuente no válidos (${x.tipo}/${x.fuente})`);
    if (x.panel && !PANELES[x.panel]) throw new Error(`sello: panel no válido (${x.panel})`);
    const desde = x.desde ?? 0, hasta = x.hasta ?? null;
    if (hasta !== null && !(hasta > desde)) throw new Error(`sello: tramo vacío (${desde}-${hasta})`);
    // `y` (px, opcional; 2026-12-20, mar de fondo): el sello en otro sitio, p. ej. en el panel de la cifra del
    // modelo bajo un vídeo propio, para que el vídeo (una observación) no lleve sello.
    if (x.y != null && !(Number.isFinite(x.y) && x.y >= 0 && x.y <= 1800)) throw new Error(`sello: y no válida (${x.y})`);
    return { desde, hasta, tipo: x.tipo, titulo: SELLO_TEXTOS[x.tipo][l], fuente: fuente[l], ...(x.panel ? { panel: PANELES[x.panel][l] } : {}), ...(x.y != null ? { y: x.y } : {}) };
  });
}
