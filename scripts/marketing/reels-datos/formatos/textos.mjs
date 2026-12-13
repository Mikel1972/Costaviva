// Piezas de texto comunes a los formatos nuevos (2026-12-13): cierre,
// enlace, créditos y configuración por zona (formatos-zonas.json).
import { readFileSync } from "node:fs";

export const CONFIG = JSON.parse(readFileSync(new URL("../formatos-zonas.json", import.meta.url), "utf8"));

export const COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";
export const GEBCO = "GEBCO Compilation Group (2026) GEBCO 2026 Grid";
export const ECMWF = "ECMWF Open Data (CC BY 4.0)";
export const OSM = "© OpenStreetMap contributors (ODbL)";

export function cierre(idioma, arriba) {
  return idioma === "es"
    ? { arriba: arriba.es, grande: "Mándaselo a quien pesca contigo", web: "costaviva.org", pie: "Costaviva te dice cuándo ir" }
    : { arriba: arriba.en, grande: "Send this to your fishing buddy", web: "costaviva.org", pie: "Costaviva tells you when to go" };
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
