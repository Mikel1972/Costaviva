// Formato «pluma» (2026-12-13, idea 8): «¿Hasta dónde llega el Miño en el
// mar?». El agua turbia que sale de un río (materia en suspensión del
// satélite, Copernicus Marine) día a día, con la pluma unida a la
// desembocadura resaltada. Enfoque: lubina y robalo en el borde del agua
// turbia, y seguridad en las desembocaduras.
// Disparador (sustituye al caudal de GloFAS, que pide una cuenta del EWDS):
// la pluma del último día con dato pasa de 15 km y dobla la mediana de las
// últimas 4 semanas, con dato de hace ≤ 3 días. Si no, nada.
// Lógica pura: test/reels-formatos.test.js.
import { num, fechaCorta, fechaLarga } from "../formato.mjs";
import { diasEntre } from "../calendario.mjs";
import { COPERNICUS, GEBCO, CONFIG, cierre, finalPie, kmTexto } from "./textos.mjs";

export const UMBRAL = { km: 15, veces: 2, edad: 3 };

export function hayPluma(cifras) {
  const u = cifras?.ultimo;
  if (!u || u.km == null || cifras.mediana_km == null) return false;
  if (diasEntre(u.fecha, cifras.fechas.at(-1)) + (u.edad ?? 0) > UMBRAL.edad) return false;
  return u.km >= UMBRAL.km && u.km >= UMBRAL.veces * Math.max(cifras.mediana_km, 1);
}

// Semana ISO del último dato: una pieza por riada.
export function semanaIso(iso) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  const dia = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dia);
  const inicio = Date.UTC(d.getUTCFullYear(), 0, 1);
  const n = Math.ceil(((d - inicio) / 86400e3 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(n).padStart(2, "0")}`;
}

const DIAS_VIDEO = 21;

// La medida se corta a tope_km de la boca (más lejos suele ser la franja turbia de toda la costa).
const alTope = (km, c) => c.tope_km != null && km >= 0.95 * c.tope_km;

export function guion(cifras, zona, opciones = {}) {
  const hay = hayPluma(cifras);
  if (!hay && !opciones.ignorarDisparador) return null;
  const u = cifras.ultimo;
  if (!u) return null;
  const n = Math.min(DIAS_VIDEO, cifras.fechas.length);
  const fechas = cifras.fechas.slice(-n);
  const km = cifras.km.slice(-n);
  const rio = cifras.rio;
  return {
    formato: "pluma",
    zona: zona.id,
    idioma: "es",
    gancho: hay ? "riada" : "normal",
    paleta: "turbidez",
    unidad: "g/m³",
    boca: cifras.boca,
    escala: cifras.escala,
    ventana: { desde: fechas[0], hasta: fechas.at(-1), dias: n },
    fechasTexto: fechas.map((f) => fechaCorta(f, "es")),
    valoresTexto: km.map((k) => (k == null ? "nubes" : alTope(k, cifras) ? `+${kmTexto(cifras.tope_km)} km` : `${kmTexto(k)} km`)),
    etiquetaValor: `Agua turbia ${cifras.del}`,
    pregunta: `¿Hasta dónde llega el ${rio} en el mar?`,
    respuesta: alTope(u.km, cifras) ? `Más de ${kmTexto(cifras.tope_km)} km de la boca` : `Hasta ${kmTexto(u.km)} km de la boca`,
    respuestaSub: hay
      ? `El ${fechaLarga(u.fecha, "es")}: ${u.area} km² de agua turbia. Lo normal estas semanas, ${kmTexto(cifras.mediana_km)} km`
      : `El ${fechaLarga(u.fecha, "es")}, ${u.area} km² de agua turbia (lo normal estas semanas, ${kmTexto(cifras.mediana_km)} km)`,
    marcadores: [{ lon: cifras.boca[0], lat: cifras.boca[1], texto: rio, tipo: "calida", siempre: true }],
    preguntaPie: `¿Hasta dónde llega el ${rio} en el mar?`,
    cierre: cierre("es", { es: "Tras la lluvia, el río sale al mar", en: "" }),
    creditos: [`Datos: ${COPERNICUS}`, `doi.org/${cifras.doi} · Costa: GEBCO`],
    datos: { hay, rio, del: cifras.del, pueblo: cifras.pueblo, km: u.km, area: u.area, fecha: u.fecha, mediana: cifras.mediana_km },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const d = gu.datos;
  const cuerpo = [
    `${gu.preguntaPie} 🌊`,
    `Es el agua turbia (materia en suspensión) vista desde satélite, día a día, del ${fechaLarga(gu.ventana.desde, "es")} al ${fechaLarga(gu.ventana.hasta, "es")}. El ${fechaLarga(d.fecha, "es")} el agua turbia unida a la desembocadura ${d.del} llegaba ${alTope(d.km, cifras) ? `a más de ${kmTexto(cifras.tope_km)} km (no se mide más lejos)` : `a unos ${kmTexto(d.km)} km`} de la boca y ocupaba ${d.area} km²; lo normal estas semanas, ${kmTexto(d.mediana)} km. Con nubes, cada punto enseña el último dato sin nubes de hasta 4 días; donde no hay, queda oscuro.`,
    "En el borde del agua turbia se suele buscar la lubina (el robalo en Portugal). Con el río crecido, ojo en las desembocaduras: más corriente y troncos.",
    "¿Pescas tú cuando el río viene sucio o esperas a que limpie?",
  ];
  const creditos = `Datos: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}. Pluma calculada por Costaviva (≥ ${num(cifras.umbral_spm, "es", 0)} g/m³ unida a la desembocadura).`;
  const tags = ["#pesca", "#lubina", "#robalo", "#pescadesdecosta", ...zona.hashtags, "#costaviva"];
  return [...cuerpo, ...finalPie({ es: true, campana, red, creditos, tags })].join("\n\n");
}

export function porque(gu, cifras) {
  return [
    `Datos: ${cifras.dataset}, ${cifras.fechas[0]} → ${cifras.fechas.at(-1)}. Pluma del ${cifras.rio} (≥ ${cifras.umbral_spm} g/m³ unida a la boca), km por día: ${cifras.km.map((x) => x ?? "—").join(", ")}.`,
    `Último con dato: ${cifras.ultimo?.fecha} ${cifras.ultimo?.km} km (${cifras.ultimo?.area} km²); mediana ${cifras.mediana_km} km. Disparador: ≥ ${UMBRAL.km} km y ≥ ${UMBRAL.veces}× la mediana.`,
  ];
}

export default {
  id: "pluma",
  porque,
  nombre: { es: "pluma del río", en: "river plume" },
  zonas: (z) => Boolean(CONFIG.pluma?.[z.id]),
  disparador: true,
  clave: (c) => (c.ultimo ? `${c.rio}-${semanaIso(c.ultimo.fecha)}` : null),
  fuerza: (c) => c.ultimo?.km ?? 0,
  unidadFuerza: "km",
  guion,
  pie,
  scripts: { descargar: "pluma/descargar.py", analizar: "pluma/analizar.py", render: "pluma/render.py" },
};
