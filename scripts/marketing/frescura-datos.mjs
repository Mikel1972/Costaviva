// scripts/marketing/frescura-datos.mjs — guarda de frescura y de
// plausibilidad de los reels de datos (2027-01-02, Mikel vetó #1030 y #1213).
// Lógica pura, sin red: test/frescura-datos.test.js.
//
// Casos reales:
//   - #1030 «¿Cuánto se ha enfriado el mar en el Algarve?»: preparado el 22/12
//     con la temperatura hasta el 21/12 y fechado el sábado 2/1. El robot pone
//     la pieza en el primer día libre de los tres mercados (hasta 30 días
//     después) y los datos se congelan al prepararla: nadie miraba la edad de
//     los datos frente al día de publicación.
//   - #1213 «¿Dónde está el agua más clara para bucear?»: la lectura del color
//     del agua de las cámaras no es fiable (ver CLAUDE.md, «Guarda de frescura
//     y plausibilidad»): Mundaka llevaba congelada desde el 25/10 y salió
//     entre las «más claras».
//
// Regla: un reel de datos lleva en su PIEZA `datosHasta` (el último dato que
// usa; en una previsión, cuándo se emitió), `datosTipo` y `datosMaxHoras`.
// Sin borrador si, el día y la hora de publicación, los datos tienen más de
// `maxHoras`; y publicar-pieza.mjs vuelve a mirarlo al publicar (un borrador
// que espera días en la cola también caduca). El texto dice siempre la fecha
// de los datos (lineaFechaDatos).

const H = 3600e3;

// Umbral por variable: horas máximas entre el dato y la publicación.
//   observacion: satélite L3/L4 o cámara; cuenta desde el mediodía UTC del
//     último día con dato (un campo diario L4 es la media de ese día).
//   prevision: cuenta desde que se bajó/emitió la previsión.
//   perenne: no depende del día (batimetría, faros de OSM + luna calculada).
export const FRESCURA = {
  // Temperatura L4 (un día de retraso; una tendencia de 6-12 semanas no
  // cambia en 4 días, pero 12 días ya es «otra semana»).
  sst: { tipo: "observacion", maxHoras: 96 },
  frentes: { tipo: "observacion", maxHoras: 96 },
  bonito: { tipo: "observacion", maxHoras: 96 },
  // Pluma de un río y afloramiento: duran días; el L3 de color del agua se
  // compone con hasta 4 días sin nubes, así que tampoco aguanta más.
  pluma: { tipo: "observacion", maxHoras: 96 },
  afloramiento: { tipo: "observacion", maxHoras: 96 },
  // Previsiones: más de 72 h desde que se emitió ya no es la que verá la gente.
  temporal: { tipo: "prevision", maxHoras: 72 },
  viento: { tipo: "prevision", maxHoras: 72 },
  corrientes: { tipo: "prevision", maxHoras: 72 },
  // Color del agua de las cámaras: una lectura al día; vale el día siguiente.
  visibilidad: { tipo: "observacion", maxHoras: 36 },
  vacia: { tipo: "perenne" },
  faros: { tipo: "perenne" },
};

// Días de ventana para elegir la fecha de publicación (elegirFranja): con los
// datos de ayer (observación) o de ahora (previsión), hasta qué día desde
// `desde` siguen valiendo a una hora de tarde. Perennes: la ventana de siempre.
export function diasVentana(formato, desde = 2, max = 7) {
  const r = FRESCURA[formato];
  if (!r || r.tipo === "perenne") return max;
  const retraso = r.tipo === "prevision" ? 0 : 36; // dato de ayer a mediodía -> ahora
  const ultimoDia = Math.floor((r.maxHoras - retraso - 12) / 24);
  return Math.max(1, Math.min(max, ultimoDia - desde + 1));
}

const ultima = (x) => (Array.isArray(x) && x.length ? String(x[x.length - 1]) : null);

// "AAAA-MM-DD" (o ISO con hora) -> instante (ms). Un día suelto es su mediodía UTC.
export function instanteDato(v) {
  if (v == null || v === "") return NaN;
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Date.parse(`${s}T12:00:00Z`);
  const t = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s}Z`);
  return t;
}

// El último dato que usa el reel, a partir de las cifras del formato.
// `ahora` = cuándo se bajaron los datos (para las previsiones).
export function datosHastaDe(formato, cifras = {}, { ahora = new Date() } = {}) {
  const regla = FRESCURA[formato];
  if (!regla || regla.tipo === "perenne") return null;
  if (regla.tipo === "prevision") {
    const emitida = formato === "viento" && cifras?.ejecucion ? cifras.ejecucion : null;
    return emitida || new Date(ahora).toISOString();
  }
  switch (formato) {
    case "sst": return ultima(cifras?.fechas) || ultima(cifras?.dias_fechas);
    case "pluma": return cifras?.ultimo?.fecha || ultima(cifras?.fechas);
    default: return ultima(cifras?.fechas);
  }
}

// ¿Valen los datos para publicar en `publicacion` (Date o ms)? Devuelve
// { ok, edadHoras, maxHoras, motivo }. Un formato de datos sin fecha no vale.
export function comprobarFrescura({ formato, datosHasta, publicacion, maxHoras = FRESCURA[formato]?.maxHoras }) {
  const regla = FRESCURA[formato];
  if (regla?.tipo === "perenne") return { ok: true, edadHoras: null, maxHoras: null, motivo: "perenne (no depende del día)" };
  if (!regla && !Number.isFinite(maxHoras)) return { ok: false, edadHoras: null, maxHoras: null, motivo: `formato ${formato} sin umbral de frescura` };
  const t = instanteDato(datosHasta);
  if (!Number.isFinite(t)) return { ok: false, edadHoras: null, maxHoras, motivo: "no se sabe de cuándo son los datos" };
  const p = publicacion instanceof Date ? publicacion.getTime() : Number(publicacion);
  const edadHoras = Math.round(((p - t) / H) * 10) / 10;
  if (edadHoras > maxHoras) return { ok: false, edadHoras, maxHoras, motivo: `los datos (${String(datosHasta).slice(0, 16)}) tendrían ${edadHoras} h al publicar; máximo ${maxHoras} h` };
  return { ok: true, edadHoras, maxHoras, motivo: `datos de ${String(datosHasta).slice(0, 16)}: ${edadHoras} h al publicar (máx. ${maxHoras} h)` };
}

const MES_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fechaTexto(v, idioma) {
  const s = String(v).slice(0, 10);
  const [a, m, d] = s.split("-").map(Number);
  if (idioma === "en") return `${d} ${MES_EN[m - 1]} ${a}`;
  return `${d}/${m}/${a}`;
}

// La línea con la fecha de los datos que va en todo texto de un reel de datos.
export function lineaFechaDatos({ tipo, datosHasta, idioma = "es" }) {
  if (!datosHasta || tipo === "perenne") return null;
  const f = fechaTexto(datosHasta, idioma);
  if (tipo === "prevision") return { es: `📅 Previsión emitida el ${f}.`, pt: `📅 Previsão emitida a ${f}.`, en: `📅 Forecast issued ${f}.` }[idioma] || `📅 Previsión emitida el ${f}.`;
  return { es: `📅 Datos hasta el ${f}.`, pt: `📅 Dados até ${f}.`, en: `📅 Data up to ${f}.` }[idioma] || `📅 Datos hasta el ${f}.`;
}

// Mete la línea de la fecha antes de los créditos («Datos:», «Data:»,
// «Dados:», «Faros:»…) o, si no hay, antes de los hashtags; nunca dos veces.
export function conFechaDatos(texto, linea) {
  if (!linea || !texto) return texto;
  if (texto.includes(linea)) return texto;
  const lineas = texto.split("\n");
  let i = lineas.findIndex((l) => /^(Datos|Data|Dados|Fuente|Source|Fonte)s?:/i.test(l.trim()));
  if (i < 0) i = lineas.findIndex((l) => /^#\S/.test(l.trim()));
  if (i < 0) return `${texto}\n\n${linea}`;
  lineas.splice(i, 0, linea, "");
  return lineas.join("\n");
}

// Tipos de PIEZA que son reels de datos y qué formato de FRESCURA les toca.
export function formatoDePieza(pieza = {}) {
  if (pieza.formato && FRESCURA[pieza.formato]) return pieza.formato;
  const t = String(pieza.tipo || "");
  if (t === "reel-visibilidad") return "visibilidad";
  const m = t.match(/^reel-datos-([a-z]+)-/);
  return m && FRESCURA[m[1]] ? m[1] : null;
}

// Al publicar (publicar-pieza.mjs): una pieza de datos sin fecha de datos o
// con datos caducados no sale. Las que no son reels de datos, sin cambios.
// La de visibilidad, además, necesita la validación de dos fuentes.
export function frescuraAlPublicar(pieza = {}, ahora = new Date()) {
  const formato = formatoDePieza(pieza);
  if (!formato) return { ok: true, motivo: "no es un reel de datos" };
  if (formato === "visibilidad" && pieza.validadaDosFuentes !== true) {
    return { ok: false, motivo: "reel de visibilidad sin validar con una segunda fuente independiente (lectura de cámaras no fiable, 2027-01-02)" };
  }
  if (FRESCURA[formato].tipo === "perenne") return { ok: true, motivo: "perenne" };
  if (!pieza.datosHasta) return { ok: false, motivo: "pieza de datos sin fecha de los datos (anterior a la guarda de frescura): hay que regenerarla" };
  // El umbral es siempre el de FRESCURA (el de la PIEZA es informativo).
  return comprobarFrescura({ formato, datosHasta: pieza.datosHasta, publicacion: ahora });
}
