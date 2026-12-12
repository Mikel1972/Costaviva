// Formato «corrientes» (2026-12-12, a partir del reel del Estrecho): la
// corriente en superficie PREVISTA, con marea, hora a hora, para el día de
// publicación, con miles de partículas (estilo mapped.earth). Solo zonas con
// `lectura` en zonas.json (Estrecho, Cook Strait). Hace falta que el agua
// cambie de sentido al menos una vez y llegue a 0,8 nudos en la lectura.
// Lógica pura: test/reels-datos.test.js.
import { num, horaLocal, nudos, fechaLarga } from "../formato.mjs";

export const UMBRAL = { nudos: 0.8, cambios: 1 };
const COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";
const GEBCO = "GEBCO Compilation Group (2026) GEBCO 2026 Grid";

export function guion(cifras, zona) {
  const L = zona.lectura;
  if (!L || !cifras) return null;
  const maximo = Math.max(cifras.max_positivo, cifras.max_negativo);
  if (cifras.cambios < UMBRAL.cambios || maximo < UMBRAL.nudos) return null;
  const idioma = zona.idioma;
  const es = idioma === "es";
  const tz = cifras.tz;
  const n = cifras.horas.length;
  const dia = horaLocal(cifras.horas[0], tz, idioma).fecha;
  return {
    formato: "corrientes",
    zona: zona.id,
    idioma,
    gancho: "marea",
    paleta: "corrientes",
    unidad: es ? "nudos" : "knots",
    escala: cifras.escala,
    horas: cifras.horas,
    ventana: { desde: cifras.horas[0], hasta: cifras.horas.at(-1), dias: n },
    fechasTexto: cifras.horas.map((h) => horaLocal(h, tz, idioma).corto),
    valoresTexto: cifras.lectura.map((x) => nudos(Math.abs(x), idioma)),
    valoresSub: cifras.lectura.map((x) => (x >= 0 ? L.positivo : L.negativo)),
    etiquetaValor: L.nombre,
    pregunta: es ? `¿Hacia dónde corre el agua ${zona.donde}?` : `Which way does the water run ${zona.donde}?`,
    respuesta: es
      ? (cifras.cambios >= 2 ? `Cambia de sentido ${cifras.cambios} veces en un día` : "Da la vuelta con la marea")
      : (cifras.cambios >= 2 ? `It turns ${cifras.cambios} times in a day` : "It turns with the tide"),
    respuestaSub: es
      ? `Hasta ${nudos(cifras.max_positivo, "es")} ${L.positivo} y ${num(cifras.max_negativo, "es")} ${L.negativo}`
      : `Up to ${nudos(cifras.max_positivo, "en")} ${L.positivo} and ${num(cifras.max_negativo, "en")} ${L.negativo}`,
    marcadores: [],
    cierre: es
      ? { arriba: "El mar cambia cada hora", grande: "Mándaselo a quien pesca contigo", web: "costaviva.org", pie: "Costaviva te dice cuándo ir" }
      : { arriba: "The sea changes every hour", grande: "Send this to your fishing buddy", web: "costaviva.org", pie: "Costaviva tells you when to go" },
    creditos: [es ? `Previsión: ${COPERNICUS}` : `Forecast: ${COPERNICUS}`, `doi.org/${cifras.doi} · ${es ? "Costa" : "Coastline"}: GEBCO`],
    datos: { dia, cambios: cifras.cambios, max_positivo: cifras.max_positivo, max_negativo: cifras.max_negativo, max_vista: cifras.max_vista },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const es = gu.idioma === "es";
  const d = gu.datos;
  const L = zona.lectura;
  const enlace = `costaviva.org/empieza?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const modelo = cifras.modelo === "IBI" ? (es ? "modelo IBI" : "IBI model") : (es ? "modelo global" : "global model");
  const cuantas = es ? (d.cambios === 1 ? "una vez" : `${d.cambios} veces`) : (d.cambios === 1 ? "once" : `${d.cambios} times`);
  const tags = es
    ? ["#pesca", "#mareas", "#corrientes", "#pescaenbarco", ...zona.hashtags, "#costaviva"]
    : ["#fishing", "#tides", "#currents", "#boatfishing", ...zona.hashtags, "#costaviva"];
  const lineas = es
    ? [
        `${gu.pregunta.replace(/\u00a0/g, " ")} 🌊`,
        `Es la previsión de la corriente en superficie, con la marea, hora a hora, para el ${fechaLarga(d.dia, "es")} (${modelo} de Copernicus Marine). ${L.nombre} el agua llega a ${nudos(d.max_positivo, "es")} ${L.positivo} y a ${nudos(d.max_negativo, "es")} ${L.negativo}, y cambia de sentido ${cuantas} en el día.`,
        "Cada línea es agua moviéndose: amarillo, más rápido; azul, más lento. Es una previsión del modelo, no una medida.",
        "Costaviva te dice cuándo ir: mareas, corrientes, viento y ola de tu spot, hora a hora.",
        "Mándaselo a quien pesca contigo 🎣",
        `🔗 14 días gratis, sin tarjeta: ${enlace}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`,
        `Datos: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}.`,
        [...new Set(tags)].join(" "),
      ]
    : [
        `${gu.pregunta.replace(/\u00a0/g, " ")} 🌊`,
        `This is the forecast surface current, tide included, hour by hour, for ${fechaLarga(d.dia, "en")} (Copernicus Marine ${modelo}). ${L.nombre} the water reaches ${nudos(d.max_positivo, "en")} ${L.positivo} and ${nudos(d.max_negativo, "en")} ${L.negativo}, and turns ${cuantas} during the day.`,
        "Every line is water moving: yellow is faster, blue is slower. It is a model forecast, not a measurement.",
        "Costaviva tells you when to go: tides, currents, wind and swell at your spot, hour by hour.",
        "Send this to your fishing buddy 🎣",
        `🔗 Try it free for 14 days, no card: ${enlace}${red === "instagram" ? " (or tap the link in bio)" : ""}`,
        `Data: ${COPERNICUS} (doi.org/${cifras.doi}). Coastline: ${GEBCO}.`,
        [...new Set(tags)].join(" "),
      ];
  return lineas.join("\n\n");
}

export function porque(gu, cifras) {
  return [
    `Previsión: ${cifras.dataset}, ${cifras.horas.length} horas desde ${cifras.horas[0]} UTC. Lectura (${gu.etiquetaValor}): máx. ${num(cifras.max_positivo, "es")} kn en un sentido y ${num(cifras.max_negativo, "es")} kn en el otro, ${cifras.cambios} cambios de sentido; máx. a la vista ${num(cifras.max_vista, "es")} kn.`,
  ];
}

export default {
  id: "corrientes",
  porque,
  nombre: { es: "corrientes de marea", en: "tidal currents" },
  zonas: (z) => !!z.lectura && (z.formatos || []).includes("corrientes"),
  // Necesita el día de publicación para bajar la previsión de ese día.
  necesitaFecha: true,
  guion,
  pie,
  scripts: { descargar: "corrientes/descargar.py", analizar: "corrientes/analizar.py", render: "corrientes/render.py" },
};
