// Formato «temporal» (2026-12-12, a partir del reel «Así llega un temporal a
// la costa»): la PREVISIÓN de oleaje de Copernicus Marine animada hora a
// hora, con estelas hacia donde avanzan las olas. Solo sale cuando hay
// temporal de verdad en la previsión (disparador): ola en la franja de costa
// ≥ 4 m (≥ 3 m en el Mediterráneo), frente a un pueblo rotulado, y con el
// pico después de la hora de publicación, para que llegue a tiempo.
// Lógica pura: test/reels-datos.test.js.
import { num, horaLocal, metros } from "../formato.mjs";

export const UMBRAL = { atlantico: 4.0, mediterraneo: 3.0, kmPueblo: 25, margenHoras: 3 };
const COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";
const GEBCO = "GEBCO Compilation Group (2026) GEBCO 2026 Grid";

// Madrid a propósito solo si la zona no trae su `tz` (Portugal y Canarias la traen).
const zonaHoraria = (z) => z.tz || (z.mercado === "nz" ? "Pacific/Auckland" : "Europe/Madrid");
export const umbral = (z) => (z.producto === "med" ? UMBRAL.mediterraneo : UMBRAL.atlantico);

// ¿Hay temporal que contar? publicacion: Date (UTC) en que saldría la pieza.
export function hayTemporal(cifras, zona, publicacion = null) {
  const p = cifras?.pico;
  if (!p || !(p.valor >= umbral(zona)) || !(p.km <= UMBRAL.kmPueblo)) return false;
  if (publicacion) {
    const pico = new Date(`${p.hora.slice(0, 16)}:00Z`).getTime();
    if (pico < publicacion.getTime() + UMBRAL.margenHoras * 3600e3) return false;
  }
  return true;
}

const a = (lugar) => `a ${lugar}`.replace(/^a el /, "al ");

export function guion(cifras, zona, opciones = {}) {
  if (!hayTemporal(cifras, zona, opciones.publicacion || null)) return null;
  const idioma = zona.idioma;
  const es = idioma === "es";
  const tz = zonaHoraria(zona);
  const p = cifras.pico;
  const loc = horaLocal(p.hora, tz, idioma);
  const n = cifras.horas.length;
  return {
    formato: "temporal",
    zona: zona.id,
    idioma,
    gancho: "pico",
    paleta: "olas",
    unidad: "m",
    escala: cifras.escala,
    ventana: { desde: cifras.horas[0], hasta: cifras.horas.at(-1), dias: n },
    fechasTexto: cifras.horas.map((h) => horaLocal(h, tz, idioma).corto),
    valoresTexto: cifras.lectura.map((x) => metros(x, idioma)),
    etiquetaValor: es ? `Ola frente a ${p.pueblo}` : `Swell off ${p.pueblo}`,
    pregunta: es ? `¿Cuándo llega el temporal ${a(zona.lugar)}?` : `When does the big swell hit ${zona.lugar}?`,
    respuesta: es ? `${loc.dia[0].toUpperCase()}${loc.dia.slice(1)}, ${loc.hora}: ${metros(p.valor, idioma)}` : `${loc.dia} ${loc.hora}: ${metros(p.valor, idioma)}`,
    respuestaSub: es ? `frente a ${p.pueblo} · previsión del modelo` : `off ${p.pueblo} · model forecast`,
    marcadores: [{ lon: p.lon, lat: p.lat, tipo: "calida", siempre: true }],
    cierre: es
      ? { arriba: "El mar cambia cada hora", grande: "Mándaselo a quien pesca contigo", web: "costaviva.org", pie: "Costaviva te dice cuándo ir… y cuándo no" }
      : { arriba: "The sea changes every hour", grande: "Send this to your fishing buddy", web: "costaviva.org", pie: "Costaviva tells you when to go… and when not to" },
    creditos: [es ? `Previsión: ${COPERNICUS}` : `Forecast: ${COPERNICUS}`, `doi.org/${cifras.doi} · ${es ? "Costa" : "Coastline"}: GEBCO`],
    datos: { ...p, local: loc, max_mar_adentro: cifras.max_mar_adentro, desde: horaLocal(cifras.horas[0], tz, idioma), hasta: horaLocal(cifras.horas.at(-1), tz, idioma) },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const es = gu.idioma === "es";
  const d = gu.datos;
  const enlace = `costaviva.org/empieza?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const modelo = cifras.modelo === "IBI" ? (es ? "modelo de oleaje IBI" : "the IBI wave model") : (es ? "modelo global de oleaje" : "the global wave model");
  const tags = es
    ? ["#pesca", "#temporal", "#oleaje", "#pescadesdecosta", ...zona.hashtags, "#costaviva"]
    : ["#fishing", "#swell", "#nzweather", "#landbasedfishing", ...zona.hashtags, "#costaviva"];
  const lineas = es
    ? [
        `${gu.pregunta} 🌊`,
        `Es la previsión de oleaje, hora a hora, del ${modelo} de Copernicus Marine, del ${d.desde.corto} al ${d.hasta.corto}. El pico junto a la costa: ${num(d.valor, "es")} m de altura significativa frente a ${d.pueblo}, el ${d.local.dia} hacia las ${d.local.hora} (hora local). Mar adentro, hasta ${num(d.max_mar_adentro, "es")} m.`,
        "La altura significativa es la media del tercio de olas más altas: alguna ola suelta será bastante mayor. Es una previsión y puede cambiar: revísala antes de salir.",
        "Saber cuándo no salir también es saber pescar. Costaviva te dice cuándo ir… y cuándo no.",
        "Mándaselo a quien pesca contigo 🎣",
        `🔗 14 días gratis, sin tarjeta: ${enlace}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`,
        `Datos: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}.`,
        [...new Set(tags)].join(" "),
      ]
    : [
        `${gu.pregunta} 🌊`,
        `This is the hour-by-hour swell forecast from ${modelo} (Copernicus Marine), ${d.desde.corto} to ${d.hasta.corto}. The peak near the coast: ${num(d.valor, "en")} m significant wave height off ${d.pueblo}, ${d.local.dia} around ${d.local.hora} (local time). Further out, up to ${num(d.max_mar_adentro, "en")} m.`,
        "Significant wave height is the average of the highest third of the waves: some single waves will be much bigger. It is a forecast and can change: check it again before you go.",
        "Knowing when not to go is part of fishing too. Costaviva tells you when to go… and when not to.",
        "Send this to your fishing buddy 🎣",
        `🔗 Try it free for 14 days, no card: ${enlace}${red === "instagram" ? " (or tap the link in bio)" : ""}`,
        `Data: ${COPERNICUS} (doi.org/${cifras.doi}). Coastline: ${GEBCO}.`,
        [...new Set(tags)].join(" "),
      ];
  return lineas.join("\n\n");
}

export function porque(gu, cifras) {
  const p = cifras.pico;
  return [
    `Previsión: ${cifras.dataset}, de ${cifras.horas[0]} a ${cifras.horas.at(-1)} UTC (cada ${cifras.paso_horas} h). Pico en la franja de costa: ${num(p.valor, "es")} m a las ${p.hora} UTC, celda a ${num(p.km, "es")} km de ${p.pueblo}. Mar adentro, ${num(cifras.max_mar_adentro, "es")} m.`,
  ];
}

export default {
  id: "temporal",
  porque,
  nombre: { es: "temporal", en: "storm swell" },
  zonas: (z) => (z.formatos || ["sst", "temporal"]).includes("temporal"),
  // Solo cuando la previsión trae temporal: el robot mira todas las zonas del
  // mercado antes de elegir y, si alguna pasa el umbral, va primero.
  disparador: true,
  antelacionDias: 1,
  guion,
  pie,
  scripts: { descargar: "temporal/descargar.py", analizar: "temporal/analizar.py", render: "temporal/render.py" },
};
