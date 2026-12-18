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
export const CIERRE_CTA = {
  es: { grande: "Mira cuándo hay buena mar en tu spot", pie: "14 días gratis, sin tarjeta" },
  en: { grande: "See when the sea is good at your spot", pie: "14-day free trial, no card" },
  pt: { grande: "Veja quando o mar está bom no seu pesqueiro", pie: "14 dias grátis, sem cartão" },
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
