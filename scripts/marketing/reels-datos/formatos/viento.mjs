// Formato «viento» (2026-12-13, idea 9): «¿Levante o poniente este finde?»
// (Estrecho), «¿Viene galerna este finde?» (Cantábrico, mayo-octubre) y
// «Northerly or southerly this weekend?» (Cook Strait). Partículas de viento
// de la previsión de ECMWF Open Data (CC BY 4.0) de viernes a domingo.
// Disparador de los jueves (hora del mercado): sale para el viernes. El
// Estrecho y Cook Strait siempre tienen respuesta; la galerna solo si el
// modelo la ve. Es una previsión del modelo, no un aviso: el texto lo dice.
// Lógica pura: test/reels-formatos.test.js.
import { num, horaLocal, nudos, fechaLarga } from "../formato.mjs";
import { enMeses, diaSemanaIso } from "../calendario.mjs";
import { ECMWF, GEBCO, CONFIG, cierre, finalPie } from "./textos.mjs";

export const JUEVES = 4;

// Dominante: una clase con al menos 1,5 veces las horas de la otra.
export function dominante(h, a, b) {
  const x = h[a] || 0;
  const y = h[b] || 0;
  if (x === 0 && y === 0) return null;
  if (x >= 1.5 * y) return a;
  if (y >= 1.5 * x) return b;
  return "las dos";
}

function primerCambio(lectura, horas, tz, idioma) {
  let antes = null;
  for (let k = 0; k < lectura.length; k++) {
    const c = lectura[k].clase;
    if (c === "calma") continue;
    if (antes && c !== antes) return horaLocal(horas[k], tz, idioma);
    antes = c;
  }
  return null;
}

const NOMBRES = { levante: "levante", poniente: "poniente", norte: "northerly", sur: "southerly" };

export function guion(cifras, zona, opciones = {}) {
  const tipo = cifras.tipo;
  const idioma = zona.idioma;
  const es = idioma === "es";
  const tz = cifras.tz;
  const primero = horaLocal(cifras.horas[0], tz, idioma);
  const esFinde = diaSemanaIso(primero.fecha) === 5;
  if (!esFinde && !opciones.ignorarDisparador) return null;
  const cuando = es ? (esFinde ? "este finde" : "estos días") : (esFinde ? "this weekend" : "these days");
  const h = cifras.horas_por_clase;
  const mx = cifras.max;
  const nombre = cifras.nombre;
  let pregunta, respuesta, respuestaSub, gancho;
  if (tipo === "galerna") {
    const g = cifras.galerna;
    const enTemporada = enMeses(cifras.temporada, primero.fecha);
    if ((!g || !enTemporada) && !opciones.ignorarDisparador) return null;
    pregunta = `¿Viene galerna ${cuando}?`;
    gancho = g ? "galerna" : "sin-galerna";
    if (g) {
      const l = horaLocal(cifras.horas[g.indice], tz, "es");
      respuesta = `El modelo la ve el ${l.dia} a las ${l.hora}`;
      respuestaSub = `Frente a ${nombre}, el viento pasa de ${nudos(g.de_kn, "es")} a ${nudos(g.a_kn, "es")} del noroeste en pocas horas`;
    } else {
      respuesta = es ? `${esFinde ? "Este finde" : "Estos días"}, no` : "No";
      respuestaSub = `Frente a ${nombre}, como mucho ${nudos(mx.kn, "es")}, sin giro brusco al noroeste`;
    }
  } else {
    const [a, b] = tipo === "estrecho" ? ["levante", "poniente"] : ["norte", "sur"];
    const dom = dominante(h, a, b);
    gancho = dom === "las dos" ? "cambio" : dom || "calma";
    if (es) {
      pregunta = `¿Levante o poniente ${cuando}?`;
      if (dom === "las dos") {
        const c = primerCambio(cifras.lectura, cifras.horas, tz, "es");
        respuesta = c ? `Los dos: cambia el ${c.dia}` : "Los dos";
      } else if (dom) respuesta = `${dom[0].toUpperCase()}${dom.slice(1)}, hasta ${nudos(mx.kn, "es")}`;
      else respuesta = "Ni uno ni otro: flojo";
      respuestaSub = `Frente a ${nombre}: ${h.levante || 0} h de levante y ${h.poniente || 0} h de poniente, según el modelo`;
    } else {
      pregunta = `Northerly or southerly ${cuando}?`;
      if (dom === "las dos") {
        const c = primerCambio(cifras.lectura, cifras.horas, tz, "en");
        respuesta = c ? `Both: it turns on ${c.dia}` : "Both";
      } else if (dom) respuesta = `Mostly ${NOMBRES[dom]}, up to ${nudos(mx.kn, "en")}`;
      else respuesta = "Neither: light winds";
      respuestaSub = `In ${nombre}: ${h.norte || 0} h northerly and ${h.sur || 0} h southerly, model forecast`;
    }
  }
  const sub = (c) => (es ? { levante: "de levante", poniente: "de poniente", norte: "del norte", sur: "del sur", calma: "flojo", "-": "" }[c] : { norte: "northerly", sur: "southerly", calma: "light", "-": "" }[c]);
  return {
    formato: "viento",
    zona: zona.id,
    idioma,
    gancho,
    paleta: "viento",
    unidad: es ? "nudos" : "knots",
    escala: cifras.escala,
    horas: cifras.horas,
    ventana: { desde: cifras.horas[0], hasta: cifras.horas.at(-1), dias: cifras.horas.length },
    fechasTexto: cifras.horas.map((x) => horaLocal(x, tz, idioma).corto),
    valoresTexto: cifras.lectura.map((x) => nudos(x.kn, idioma)),
    valoresSub: cifras.lectura.map((x) => (tipo === "galerna" ? `${es ? "desde" : "from"} ${x.dir}°` : sub(x.clase))),
    etiquetaValor: es ? `Viento frente a ${nombre}` : `Wind in ${nombre}`,
    pregunta,
    respuesta,
    respuestaSub,
    marcadores: [],
    preguntaPie: pregunta,
    cierre: cierre(idioma, { es: "El viento decide si sale la barca", en: "The wind decides if the boat goes out" }),
    creditos: [es ? `Previsión: ${ECMWF}` : `Forecast: ${ECMWF}`, `${es ? "Ejecución" : "Run"} ${cifras.ejecucion.replace("T", " ")} UTC · ${es ? "Costa" : "Coastline"}: GEBCO`],
    datos: { tipo, nombre, horas: h, max: mx, galerna: cifras.galerna, esFinde, desde: primero.fecha },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const es = gu.idioma === "es";
  const d = gu.datos;
  const desde = fechaLarga(d.desde, gu.idioma);
  const maximo = horaLocal(d.max.hora, cifras.tz, gu.idioma);
  const cuerpo = es
    ? [
        `${gu.preguntaPie} 🌬️`,
        `Es la previsión del viento del modelo de ECMWF (ejecución del ${cifras.ejecucion.replace("T", " ")} UTC), cada 3 horas desde el ${desde}. Cada línea es aire moviéndose: amarillo y rojo, más fuerte. ${d.tipo === "galerna"
          ? (d.galerna ? `Frente a ${d.nombre} el modelo ve un giro brusco al noroeste: de ${nudos(d.galerna.de_kn, "es")} a ${nudos(d.galerna.a_kn, "es")}.` : `Frente a ${d.nombre} no ve ningún giro brusco al noroeste; como mucho ${nudos(d.max.kn, "es")}.`)
          : `Frente a ${d.nombre}: ${d.horas.levante || 0} horas de levante y ${d.horas.poniente || 0} de poniente; el máximo, ${nudos(d.max.kn, "es")} el ${maximo.dia} a las ${maximo.hora}.`}`,
        `Es una previsión del modelo (celdas de unos 25 km), no un aviso oficial: mira los avisos de AEMET antes de salir. ${d.tipo === "galerna" ? "La galerna llega de golpe: si el modelo la ve, no te la juegues." : "El levante enturbia y enfría el agua en la costa de Cádiz; el poniente suele traerla más clara."}`,
        d.tipo === "galerna" ? "¿Te ha pillado alguna galerna pescando?" : "¿Con cuál de los dos sales tú?",
      ]
    : [
        `${gu.preguntaPie} 🌬️`,
        `This is ECMWF's wind forecast (run of ${cifras.ejecucion.replace("T", " ")} UTC), every 3 hours from ${desde}. Every line is air moving: yellow and red are stronger. In ${d.nombre}: ${d.horas.norte || 0} hours northerly and ${d.horas.sur || 0} southerly; the peak, ${nudos(d.max.kn, "en")} on ${maximo.dia} at ${maximo.hora}.`,
        "It is a model forecast (cells about 25 km wide), not an official warning: check MetService before you head out.",
        "Which one keeps you at home?",
      ];
  const creditos = es ? `Previsión: ${ECMWF}. Costa: ${GEBCO}.` : `Forecast: ${ECMWF}. Coastline: ${GEBCO}.`;
  const tags = es
    ? ["#pesca", "#viento", d.tipo === "galerna" ? "#galerna" : "#levante", ...zona.hashtags, "#costaviva"]
    : ["#fishing", "#wind", "#weekendfishing", ...zona.hashtags, "#costaviva"];
  return [...cuerpo, ...finalPie({ es, campana, red, creditos, tags })].join("\n\n");
}

export function porque(gu, cifras) {
  return [
    `Previsión ECMWF IFS 0,25°, ejecución ${cifras.ejecucion} UTC, ${cifras.horas.length} pasos ${cifras.horas[0]} → ${cifras.horas.at(-1)} UTC.`,
    `En ${cifras.nombre} (${cifras.punto.join(", ")}): horas por clase ${JSON.stringify(cifras.horas_por_clase)}; máx ${num(cifras.max.kn, "es")} kn${cifras.galerna ? `; galerna en el paso ${cifras.galerna.indice}` : ""}.`,
  ];
}

export default {
  id: "viento",
  porque,
  nombre: { es: "viento del finde", en: "weekend wind" },
  zonas: (z) => Boolean(CONFIG.viento?.[z.id]),
  disparador: true,
  activo: (z, hoy) => diaSemanaIso(hoy) === JUEVES,
  necesitaFecha: true,
  antelacionDias: 1,
  clave: (c) => c.horas[0].slice(0, 10),
  fuerza: (c) => (c.galerna ? 100 : 0) + c.max.kn,
  unidadFuerza: "kn",
  guion,
  pie,
  scripts: { descargar: "viento/descargar.py", analizar: "viento/analizar.py", render: "viento/render.py" },
};
