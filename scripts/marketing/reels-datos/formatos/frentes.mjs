// Formato «frentes» (2026-12-13, idea 6 de mapped.earth): «¿Dónde se juntan
// dos aguas hoy?». La temperatura del agua de la última semana se apaga y
// solo brillan las líneas de frente térmico (gradiente fuerte), día a día.
// Al final, el frente más largo de hoy con el pueblo más cercano y los °C a
// cada lado. Barato (la misma descarga que sst): uno por semana y mercado.
// Lógica pura: test/reels-formatos.test.js.
import { grados, num, fechaCorta, fechaLarga } from "../formato.mjs";
import { sinCortes } from "./sst.mjs";
import { COPERNICUS, GEBCO, cierre, finalPie, limpio, kmTexto } from "./textos.mjs";

// 2026-12-13, Mikel descartó el primero (Asturias, 0,8 °C, 21 km a 26 km de
// Avilés): «El de frentes no dice nada». Ahora solo sale un frente que se vea
// a la primera: ≥ 1,5 °C de un lado a otro, ≥ 30 km de largo, ≥ 300 px en el
// vídeo (casi un tercio del ancho), con su punto a la vista y a ≤ 15 km de un
// pueblo rotulado. Si no, esa semana no hay frentes.
export const UMBRAL = { km: 30, delta: 1.5, kmPueblo: 15, px: 300 };

export function hayFrente(cifras) {
  const p = cifras?.principal;
  if (!p || !p.calida || !p.fria) return false;
  return p.km >= UMBRAL.km && p.calida.valor - p.fria.valor >= UMBRAL.delta && p.km_pueblo <= UMBRAL.kmPueblo
    && (p.px_largo ?? 0) >= UMBRAL.px && p.a_la_vista === true;
}

export function guion(cifras, zona) {
  if (!hayFrente(cifras)) return null;
  const idioma = zona.idioma;
  const es = idioma === "es";
  const p = cifras.principal;
  const delta = p.calida.valor - p.fria.valor;
  const n = cifras.fechas.length;
  const donde = sinCortes(zona.donde);
  return {
    formato: "frentes",
    zona: zona.id,
    idioma,
    gancho: "frente",
    paleta: "noche",
    umbral: cifras.umbral,
    escala: cifras.escala,
    ventana: { desde: cifras.fechas[0], hasta: cifras.fechas.at(-1), dias: n },
    fechasTexto: cifras.fechas.map((f) => fechaCorta(f, idioma)),
    valoresTexto: cifras.km_frentes.map((k) => `${kmTexto(k)} km`),
    etiquetaValor: es ? "Frentes de temperatura" : "Temperature fronts",
    pregunta: es ? `¿Dónde se juntan dos aguas hoy ${donde}?` : `Where do two waters meet today ${donde}?`,
    respuesta: es ? `Frente a ${sinCortes(p.pueblo)}` : `Off ${sinCortes(p.pueblo)}`,
    respuestaSub: es
      ? `${grados(p.calida.valor, "es")} a un lado y ${grados(p.fria.valor, "es")} al otro`
      : `${grados(p.calida.valor, "en")} on one side, ${grados(p.fria.valor, "en")} on the other`,
    marcadores: [
      { lon: p.calida.lon, lat: p.calida.lat, texto: null, tipo: "calida" },
      { lon: p.fria.lon, lat: p.fria.lat, texto: null, tipo: "fria" },
    ],
    preguntaPie: limpio(es ? `¿Dónde se juntan dos aguas hoy ${zona.donde}?` : `Where do two waters meet today ${zona.donde}?`),
    cierre: cierre(idioma, { es: "Donde se juntan dos aguas, se busca", en: "Where two waters meet, anglers look" }),
    creditos: [es ? `Datos: ${COPERNICUS}` : `Data: ${COPERNICUS}`, `doi.org/${cifras.doi} · ${es ? "Costa" : "Coastline"}: GEBCO`],
    datos: { pueblo: p.pueblo, km: p.km, delta: +delta.toFixed(2), calida: p.calida.valor, fria: p.fria.valor, hoy: cifras.km_frentes.at(-1), semana: cifras.hace_semana_km },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const es = gu.idioma === "es";
  const d = gu.datos;
  const hoy = gu.ventana.hasta;
  const semana = d.semana == null ? "" : es
    ? ` Hace una semana eran ${kmTexto(d.semana)} km.`
    : ` A week earlier there were ${kmTexto(d.semana)} km.`;
  const tags = es
    ? ["#pesca", "#pescaenbarco", "#frentes", "#temperaturadelagua", ...zona.hashtags, "#costaviva"]
    : ["#fishing", "#boatfishing", "#oceanfronts", "#seatemperature", ...zona.hashtags, "#costaviva"];
  const cuerpo = es
    ? [
        `${gu.preguntaPie} 🌊`,
        `Cada línea que brilla es un frente: un sitio donde la temperatura del agua cambia de golpe, medida por satélite (${fechaLarga(gu.ventana.desde, "es")} al ${fechaLarga(hoy, "es")}). El ${fechaLarga(hoy, "es")} el más largo, de unos ${kmTexto(d.km)} km, pasaba frente a ${d.pueblo}: ${grados(d.calida, "es")} a un lado y ${grados(d.fria, "es")} al otro, ${num(d.delta, "es")} grados en pocos kilómetros. En toda la zona había ${kmTexto(d.hoy)} km de frentes.${semana}`,
        "En los frentes se junta el pasto, y por eso muchos pescadores los buscan. No es garantía de pescado: es un sitio donde mirar.",
        "¿Has notado el cambio de agua cuando sales a pescar?",
      ]
    : [
        `${gu.preguntaPie} 🌊`,
        `Every glowing line is a front: a place where the water temperature changes sharply, measured from satellites (${fechaLarga(gu.ventana.desde, "en")} to ${fechaLarga(hoy, "en")}). On ${fechaLarga(hoy, "en")} the longest one, about ${kmTexto(d.km)} km, ran off ${d.pueblo}: ${grados(d.calida, "en")} on one side and ${grados(d.fria, "en")} on the other, ${num(d.delta, "en")} degrees within a few kilometres. Across the area there were ${kmTexto(d.hoy)} km of fronts.${semana}`,
        "Bait gathers along fronts, which is why many anglers look for them. It is not a promise of fish: it is a place to look.",
        "Have you noticed the change of water when you're out fishing?",
      ];
  const creditos = es
    ? `Datos: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}. Frentes calculados por Costaviva (gradiente de temperatura ≥ ${num(cifras.umbral, "es", 2)} °C/km).`
    : `Data: ${COPERNICUS} (doi.org/${cifras.doi}). Coastline: ${GEBCO}. Fronts computed by Costaviva (temperature gradient ≥ ${num(cifras.umbral, "en", 2)} °C/km).`;
  return [...cuerpo, ...finalPie({ es, campana, red, creditos, tags })].join("\n\n");
}

export function porque(gu, cifras) {
  return [
    `Datos: ${cifras.dataset}, ${cifras.fechas[0]} → ${cifras.fechas.at(-1)}. Umbral ${cifras.umbral} °C/km, manchas de ≥ 4 celdas (${cifras.km_celda} km por celda).`,
    `Km de frente por día: ${cifras.km_frentes.join(", ")} (% del mar a la vista: ${cifras.pct_mar.join(", ")}). Frente principal: ${cifras.principal.km} km frente a ${cifras.principal.pueblo} (a ${cifras.principal.km_pueblo} km), ${cifras.principal.calida.valor} / ${cifras.principal.fria.valor} °C.`,
  ];
}

export default {
  id: "frentes",
  porque,
  nombre: { es: "frentes de temperatura", en: "temperature fronts" },
  zonas: (z) => (z.formatos || ["sst", "temporal"]).includes("sst"),
  cadaDias: 7,
  guion,
  pie,
  scripts: { descargar: "frentes/descargar.py", analizar: "frentes/analizar.py", render: "frentes/render.py" },
};
