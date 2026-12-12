// Formato «temperatura del agua» (2026-12-12): la temperatura real del agua
// de Copernicus Marine animada día a día sobre una zona, con una pregunta
// grande arriba y la respuesta con cifras al final. Es el formato del reel
// «¿Por qué el pescado cambia de sitio en invierno?» (767 reproducciones en
// 2 h, 16,8 % de salto): el que mejor ha funcionado.
//
// Lógica pura (test/reels-datos.test.js): elige el gancho con las cifras de
// sst/analizar.py y redacta textos del vídeo y del pie. Nada se inventa: si
// ningún gancho llega a su umbral, no hay reel (null) y el robot prueba otra
// zona.
import { num, grados, gradosAbs, delta, fechaCorta, fechaLarga, semanas } from "../formato.mjs";

export const UMBRALES = { cambio: 1.0, anomalia: 0.8, extremos: 1.5, kmPueblo: 25 };
export const GANCHOS = ["cambio", "anomalia", "extremos"];

const GEBCO = "GEBCO Compilation Group (2026) GEBCO 2026 Grid";
const COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";

// Ganchos posibles con su fuerza (cuántas veces pasa del umbral).
export function candidatos(cifras) {
  const out = [];
  // La ventana (6, 8 o 12 semanas) con el cambio más grande; a igualdad, la más corta.
  const ventanas = ["6", "8", "12"].map((s) => ({ s, c: cifras.cambio?.[s] }))
    .filter(({ c }) => c && Number.isFinite(c.delta) && Math.abs(c.delta) >= UMBRALES.cambio)
    .sort((p, q) => Math.abs(q.c.delta) - Math.abs(p.c.delta) || +p.s - +q.s);
  if (ventanas.length) {
    const { s, c } = ventanas[0];
    out.push({ gancho: "cambio", semanas: +s, fuerza: Math.abs(c.delta) / UMBRALES.cambio, datos: c });
  }
  const a = cifras.anomalia;
  if (a && Number.isFinite(a.delta) && Math.abs(a.delta) >= UMBRALES.anomalia) {
    out.push({ gancho: "anomalia", semanas: 8, fuerza: Math.abs(a.delta) / UMBRALES.anomalia, datos: a });
  }
  const e = cifras.extremos;
  if (e && e.delta >= UMBRALES.extremos && e.calida.km <= UMBRALES.kmPueblo && e.fria.km <= UMBRALES.kmPueblo && e.calida.pueblo !== e.fria.pueblo) {
    out.push({ gancho: "extremos", semanas: 6, fuerza: e.delta / UMBRALES.extremos, datos: e });
  }
  return out;
}

// preferencias: { gancho: puntuación } (aprendizaje.mjs); ultimo: gancho del
// último reel de esta zona (se evita repetirlo si hay otro).
export function elegirGancho(cifras, { preferencias = {}, ultimo = null, forzado = null } = {}) {
  let c = candidatos(cifras);
  if (forzado) c = c.filter((x) => x.gancho === forzado);
  if (!c.length) return null;
  const nota = (x) => (preferencias[x.gancho] ?? 0) + 0.15 * Math.min(x.fuerza, 3) - (x.gancho === ultimo && c.length > 1 ? 1 : 0);
  return [...c].sort((p, q) => nota(q) - nota(p))[0];
}

// En el vídeo, los nombres propios de varias palabras no se parten de línea
// («Rías Baixas», «Bay of Plenty»): espacio duro entre ellas.
export function sinCortes(texto) {
  return String(texto).replace(/(\p{Lu}[\p{L}'’]*)((?: (?:of|de|del|da|do|the) | )\p{Lu}[\p{L}'’]*)+/gu, (m) => m.replace(/ /g, "\u00a0"));
}

function textosVideo(g, zona, idioma) {
  const z = { ...zona, donde: sinCortes(zona.donde) };
  const d = g.datos;
  const es = idioma === "es";
  if (g.gancho === "cambio") {
    const enfria = d.delta < 0;
    return {
      pregunta: es ? `¿Cuánto se ha ${enfria ? "enfriado" : "calentado"} el mar ${z.donde}?` : `How much has the sea ${enfria ? "cooled" : "warmed"} ${z.donde}?`,
      respuesta: es ? `${delta(d.delta, idioma)} en ${semanas(g.semanas, idioma)}` : `${delta(d.delta, idioma)} in ${semanas(g.semanas, idioma)}`,
      respuestaSub: es ? `De ${grados(d.inicio, idioma)} a ${grados(d.fin, idioma)} en la costa` : `From ${grados(d.inicio, idioma)} to ${grados(d.fin, idioma)} along the coast`,
    };
  }
  if (g.gancho === "anomalia") {
    const frio = d.delta < 0;
    return {
      pregunta: es ? `¿Está el mar ${z.donde} más ${frio ? "frío" : "caliente"} que hace un año?` : `Is the sea ${z.donde} ${frio ? "colder" : "warmer"} than a year ago?`,
      respuesta: es ? `Sí: ${gradosAbs(d.delta, idioma)} más ${frio ? "frío" : "caliente"}` : `Yes: ${gradosAbs(d.delta, idioma)} ${frio ? "colder" : "warmer"}`,
      respuestaSub: es ? `${grados(d.ahora, idioma)} hoy · ${grados(d.antes, idioma)} hace un año` : `${grados(d.ahora, idioma)} now · ${grados(d.antes, idioma)} a year ago`,
    };
  }
  return {
    pregunta: es ? `¿Dónde está el agua más templada ${z.donde}?` : `Where is the warmest water ${z.donde}?`,
    respuesta: es ? `Cerca de ${d.calida.pueblo}: ${grados(d.calida.valor, idioma)}` : `Near ${d.calida.pueblo}: ${grados(d.calida.valor, idioma)}`,
    respuestaSub: es ? `y ${grados(d.fria.valor, idioma)} cerca de ${d.fria.pueblo}` : `and ${grados(d.fria.valor, idioma)} near ${d.fria.pueblo}`,
  };
}

// Guion completo para sst/render.py: todos los textos ya formateados.
export function guion(cifras, zona, opciones = {}) {
  const g = elegirGancho(cifras, opciones);
  if (!g) return null;
  const idioma = zona.idioma;
  const es = idioma === "es";
  const n = Math.min(g.semanas * 7 + 1, cifras.serie.length);
  const fechas = cifras.dias_fechas.slice(-n);
  const serie = cifras.serie.slice(-n);
  const t = textosVideo(g, zona, idioma);
  const limpio = (s) => s.replace(/\u00a0/g, " ");
  return {
    formato: "sst",
    zona: zona.id,
    idioma,
    gancho: g.gancho,
    semanas: g.semanas,
    ventana: { desde: fechas[0], hasta: fechas.at(-1), dias: n },
    escala: cifras.escala,
    fechasTexto: fechas.map((f) => fechaCorta(f, idioma)),
    valoresTexto: serie.map((v) => grados(v, idioma)),
    etiquetaValor: es ? "Media de la costa" : "Coastal average",
    ...t,
    marcadores: g.gancho === "extremos"
      ? [{ lon: g.datos.calida.lon, lat: g.datos.calida.lat, texto: grados(g.datos.calida.valor, idioma), tipo: "calida" },
         { lon: g.datos.fria.lon, lat: g.datos.fria.lat, texto: grados(g.datos.fria.valor, idioma), tipo: "fria" }]
      : [],
    preguntaPie: limpio(t.pregunta),
    cierre: es
      ? { arriba: "El mar cambia cada día", grande: "Mándaselo a quien pesca contigo", web: "costaviva.org", pie: "Costaviva te dice cuándo ir" }
      : { arriba: "The sea changes every day", grande: "Send this to your fishing buddy", web: "costaviva.org", pie: "Costaviva tells you when to go" },
    creditos: [es ? `Datos: ${COPERNICUS}` : `Data: ${COPERNICUS}`, `doi.org/${cifras.doi} · ${es ? "Costa" : "Coastline"}: GEBCO`],
    datos: g.datos,
  };
}

// Pie de Instagram/Facebook. `red`: instagram | facebook (cambia la UTM y el
// "o en el enlace de la bio").
export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const es = gu.idioma === "es";
  const d = gu.datos;
  const enlace = `costaviva.org/empieza?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const ventana = es
    ? `del ${fechaLarga(gu.ventana.desde, "es")} al ${fechaLarga(gu.ventana.hasta, "es")}`
    : `from ${fechaLarga(gu.ventana.desde, "en")} to ${fechaLarga(gu.ventana.hasta, "en")}`;
  let cifra;
  if (gu.gancho === "cambio") {
    cifra = es
      ? `En la franja de costa (los primeros ~${cifras.km_costa} km) la media ha pasado de ${grados(d.inicio, "es")} a ${grados(d.fin, "es")}: ${gradosAbs(d.delta, "es")} ${d.delta < 0 ? "menos" : "más"} en ${semanas(gu.semanas, "es")}.`
      : `Along the coast (the first ~${cifras.km_costa} km) the average went from ${grados(d.inicio, "en")} to ${grados(d.fin, "en")}: ${gradosAbs(d.delta, "en")} ${d.delta < 0 ? "cooler" : "warmer"} in ${semanas(gu.semanas, "en")}.`;
  } else if (gu.gancho === "anomalia") {
    cifra = es
      ? `En la franja de costa (los primeros ~${cifras.km_costa} km) el agua está a ${grados(d.ahora, "es")} de media el ${fechaLarga(d.fecha, "es")}; la misma semana del año pasado estaba a ${grados(d.antes, "es")}: ${gradosAbs(d.delta, "es")} ${d.delta < 0 ? "menos" : "más"}.`
      : `Along the coast (the first ~${cifras.km_costa} km) the water averaged ${grados(d.ahora, "en")} on ${fechaLarga(d.fecha, "en")}; the same week last year it was ${grados(d.antes, "en")}: ${gradosAbs(d.delta, "en")} ${d.delta < 0 ? "colder" : "warmer"}.`;
  } else {
    cifra = es
      ? `El ${fechaLarga(gu.ventana.hasta, "es")}, junto a la costa, el agua más templada estaba cerca de ${d.calida.pueblo} (${grados(d.calida.valor, "es")}) y la más fría cerca de ${d.fria.pueblo} (${grados(d.fria.valor, "es")}): ${num(d.delta, "es")} grados de diferencia en la misma zona.`
      : `On ${fechaLarga(gu.ventana.hasta, "en")}, close to the coast, the warmest water was near ${d.calida.pueblo} (${grados(d.calida.valor, "en")}) and the coldest near ${d.fria.pueblo} (${grados(d.fria.valor, "en")}): ${num(d.delta, "en")} degrees apart in the same area.`;
  }
  const tags = es
    ? ["#pesca", "#pescadesdecosta", "#temperaturadelagua", ...zona.hashtags, "#costaviva"]
    : ["#fishing", "#landbasedfishing", "#seatemperature", ...zona.hashtags, "#costaviva"];
  const lineas = es
    ? [
        `${gu.preguntaPie} 🌊`,
        `Es la temperatura real del agua, día a día, ${ventana}, vista desde satélite. ${cifra}`,
        "Cada especie busca su temperatura, y por eso unas se acercan y otras se van. Costaviva mira cada día la temperatura del agua de tu spot, junto con la marea, la ola y el viento, y te dice cuándo ir.",
        "Mándaselo a quien pesca contigo 🎣",
        `🔗 14 días gratis, sin tarjeta: ${enlace}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`,
        `Datos: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}.`,
        [...new Set(tags)].join(" "),
      ]
    : [
        `${gu.preguntaPie} 🌊`,
        `This is the real sea surface temperature, day by day, ${ventana}, seen from satellites. ${cifra}`,
        "Every species looks for its own temperature, so some move in and others move out. Costaviva checks the water temperature at your spot every day, along with tide, swell and wind, and tells you when to go.",
        "Send this to your fishing buddy 🎣",
        `🔗 Try it free for 14 days, no card: ${enlace}${red === "instagram" ? " (or tap the link in bio)" : ""}`,
        `Data: ${COPERNICUS} (doi.org/${cifras.doi}). Coastline: ${GEBCO}.`,
        [...new Set(tags)].join(" "),
      ];
  return lineas.join("\n\n");
}

// Líneas para el «por qué esta pieza» del Issue.
export function porque(gu, cifras) {
  const s = cifras.serie;
  const n = gu.ventana.dias;
  return [
    `Datos: ${cifras.dataset}, ${cifras.dias} días (${cifras.fechas[0]} → ${cifras.fechas[1]}); vídeo ${gu.ventana.desde} → ${gu.ventana.hasta}. Franja de costa: ${cifras.celdas_costa} celdas a menos de ${cifras.km_costa} km de tierra.`,
    `Media de la costa: primer día ${grados(s.at(-n), "es")}, último ${grados(s.at(-1), "es")} (${delta(s.at(-1) - s.at(-n), "es")}). Escala de colores ${cifras.escala[0]}–${cifras.escala[1]} °C.`,
  ];
}

export default {
  id: "sst",
  porque,
  nombre: { es: "temperatura del agua", en: "sea temperature" },
  zonas: (z) => (z.formatos || ["sst", "temporal"]).includes("sst"),
  guion,
  pie,
  // Pasos externos (los lanza robot.mjs): descarga, cifras, vídeo.
  scripts: { descargar: "sst/descargar.py", analizar: "sst/analizar.py", render: "sst/render.py" },
};
