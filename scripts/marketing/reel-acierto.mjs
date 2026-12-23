// scripts/marketing/reel-acierto.mjs — reel «Acertamos… otra vez!!» (2026-12-04,
// Mikel: «un reel sobre "ayer acertamos que era un buen día para txipirón",
// algo que transmita que gracias a nuestros datos se pescó lo que decíamos»).
//
// Cada acierto es un JSON de scripts/marketing/aciertos/ (hechos reales + los
// datos de ese día guardados al lado: ERA5 y Copernicus IBI, nunca Open-Meteo,
// aciertos/datos-acierto.mjs). La nota NO se escribe a
// mano: sale del motor de la app (calcularVentana de
// assets/js/ventana-actividad.js sobre serieHoraria, como pieza-datos.mjs) y
// se guarda en <id>.resultado.json para poder comprobarla
// (test/reel-acierto.test.js la recalcula y la compara).
//
// Tres idiomas con el mismo código (--idioma es|en|pt):
//   - es: España, mercado "es", con borrador e Issue como los demás reels.
//   - en: Nueva Zelanda, mercado "nz", 07:00 de NZ. Se dice que el spot está
//     en la costa vasca, en España, y se invita a mirar el suyo en NZ.
//   - pt: Portugal. El robot no tiene mercado ni cuenta portuguesa: deja el
//     MP4 y el texto para subirlos a mano (artefacto del workflow), sin
//     borrador ni Issue.
//
// Reglas (Mikel, 2026-12-04):
//   - «Acertamos» SOLO si la nota de la especie a la hora del pico fue de
//     nivel «bueno» (NivelIndice.nivelPesca, ≥ 60). Si no, la versión honesta.
//     «Otra vez» / «again» / «outra vez», solo con un acierto anterior
//     comprobable (`anterior` del JSON, índice guardado por la app ≥ 60).
//   - Nada que no se pueda demostrar: nunca «gracias a la app se pescó» (el
//     pescador es un tercero), solo «nuestro índice le daba un N».
//   - Sin el nombre del sitio, coordenadas ni personas en nada que se vea.
//   - La clasificación es la de la ventana de actividad de la app (index.html,
//     pintarVentanaActividad): especies de la modalidad, de temporada y sin
//     veda, por su nota a esa hora. Solo se resaltan las pescadas que salen
//     arriba (puesto ≤ resaltar_puesto_maximo y nivel no «malo»).
//
// Plantilla (2026-12-04, datos de Instagram NZ a las 4 h: 3 s de media
// vistos de 15 y la retención a cero al salir la lista de 10 especies):
// 9 s, el resultado o la pregunta primero, la prueba en 3 tarjetas (nota con
// la barra, marea/luna/agua y el pico) y «¿Y en TU spot esta noche?».
// Variantes de gancho para A/B: B (por defecto) «¿Cómo sabíamos que hoy salía
// el txipirón?» y A «10 txipirones en 3 h 🦑». «lista» es la de 15 s de antes.
// La variante va al reel-pendiente.json, a la campaña (UTM) y a
// posts-publicados.jsonl, y de ahí a la medida de las 48 h.
//
// Uso:  node reel-acierto.mjs --acierto 2026-12-03-lemoiz-calamar.json
//         [--idioma es|en|pt] [--variante B|A|lista|lista-2|lista-3] [--fecha AAAA-MM-DD] [--hora HH:MM]
//         [--sin-apuntar] [--solo-calculo]
//   --sin-apuntar: solo el MP4 (sin reel-pendiente.json ni calendario), para probar en local.
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as VA from "../../assets/js/ventana-actividad.js";
import { serieHoraria } from "../../assets/js/condiciones-salida.js";
import "../../assets/js/nivel-indice.js";
import { campanaDePieza, MARCA_ENLACE, hoyMadrid, hoyEn, MERCADOS, enlaceCampana } from "./calendario.mjs";
import { campanaDe } from "./campana-temporal.mjs";
import { conAvisoMusica, esDeAce } from "./musica-ace/aviso.mjs";

const { nivelPesca } = globalThis.NivelIndice;
const __dirname = dirname(fileURLToPath(import.meta.url));
export const DIR_ACIERTOS = join(__dirname, "aciertos");
const RUTA_CALIBRACION = join(__dirname, "..", "..", "CALIBRACION.jsonl");
// Plantilla corta (2026-12-04, variantes A y B): 9 s, el resultado o la
// pregunta primero y la prueba en 3 tarjetas. La de 15 s con la lista de
// especies queda como variante «lista» (lista, lista-2, lista-3: los ganchos
// 1-3 de antes) por si se quiere volver.
export const PLANTILLA_ACIERTO = pathToFileURL(join(__dirname, "plantillas", "reel-acierto.html")).href;
export const PLANTILLA_ACIERTO_LISTA = pathToFileURL(join(__dirname, "plantillas", "reel-acierto-lista.html")).href;
export const CLIP_ACIERTO = "pexels-calamar.mp4";
// 17 s desde el 2026-12-21 (lecciones de los reels: 15-25 s, gancho desde el
// fotograma 0, cierre de 2 s como mucho, portada elegida, música «pesca»).
export const DURACION_ACIERTO = 17;
export const PORTADA_ACIERTO_MS = 1500;
export const DURACION_ACIERTO_LISTA = 15;
export const IDIOMAS = ["es", "en", "pt"];
// B (la pregunta) es la de por defecto: la eligió Mikel para probar (2026-12-04).
export const VARIANTES = ["B", "A", "lista", "lista-2", "lista-3"];
export const VARIANTE_POR_DEFECTO = "B";
export const esLista = (variante) => String(variante).startsWith("lista");
const numeroLista = (variante) => Number(String(variante).split("-")[1] || 1);
// «a» → «A»; 1, 2 o 3 (los números de antes) → lista, lista-2, lista-3.
export function normalizarVariante(v) {
  const t = String(v ?? "").trim();
  if (!t) return VARIANTE_POR_DEFECTO;
  if (/^[ab]$/i.test(t)) return t.toUpperCase();
  if (/^[123]$/.test(t)) return t === "1" ? "lista" : `lista-${t}`;
  if (VARIANTES.includes(t.toLowerCase())) return t.toLowerCase();
  throw new Error(`Variante ${t}: solo ${VARIANTES.join(", ")} (o 1-3, que son las de la lista)`);
}

const hh = (n) => String(n).padStart(2, "0");

// ---------------------------------------------------------------------------
// Datos del acierto: el JSON, los dos ficheros de datos de su carpeta (ERA5 y Copernicus IBI) y
// la posición (de la entrada de CALIBRACION.jsonl: no se copia al JSON).
export function posicionDe(acierto, rutaCalibracion = RUTA_CALIBRACION) {
  const ref = acierto.lugar_interno.calibracion;
  for (const linea of readFileSync(rutaCalibracion, "utf8").split("\n")) {
    if (!linea.trim()) continue;
    let d; try { d = JSON.parse(linea); } catch { continue; }
    if (d.tipo === ref.tipo && d.fecha === ref.fecha && Number.isFinite(d.spot?.lat)) return { lat: d.spot.lat, lon: d.spot.lon };
  }
  throw new Error(`No está la entrada ${ref.tipo} ${ref.fecha} en CALIBRACION.jsonl`);
}
export function cargarAcierto(fichero) {
  const ruta = fichero.includes("/") ? fichero : join(DIR_ACIERTOS, fichero);
  const acierto = JSON.parse(readFileSync(ruta, "utf8"));
  const dir = dirname(ruta);
  const marino = JSON.parse(readFileSync(join(dir, acierto.datos.marino), "utf8"));
  const tiempo = JSON.parse(readFileSync(join(dir, acierto.datos.tiempo), "utf8"));
  return { acierto, marino, tiempo, ruta, posicion: posicionDe(acierto) };
}
export const rutaResultado = (rutaAcierto) => rutaAcierto.replace(/\.json$/, ".resultado.json");

function siguienteDia(fecha) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// El cálculo, con el motor de la app. Devuelve solo números e ids de especies
// (nada del sitio): es lo que se guarda en <id>.resultado.json.
export function calcularAcierto(acierto, especiesDatos, marino, tiempo, { lat, lon }) {
  const modalidad = acierto.modalidad || "costa";
  const horas = serieHoraria(marino, tiempo);
  const region = VA.regionPorCoordenadas(lat, lon);
  const ctx = {
    lat, lon, zona: acierto.zona, modalidad, region,
    reglasModalidad: especiesDatos.reglas_por_modalidad, reglasExpertas: especiesDatos.reglas_expertas,
    b0: especiesDatos.indice?.b0_logodds ?? 0,
  };
  const idx = (h) => {
    const i = horas.findIndex((x) => x.hora === `${acierto.fecha}T${hh(h)}:00`);
    if (i < 0) throw new Error(`Faltan datos de las ${hh(h)}:00 del ${acierto.fecha}`);
    return i;
  };
  const especie = especiesDatos.especies.find((e) => e.id === acierto.especie);
  if (!especie) throw new Error(`Especie desconocida: ${acierto.especie}`);
  const ventana = VA.calcularVentana(especie, especiesDatos.reglas_por_defecto, horas, ctx);

  const [desde, hasta] = acierto.hechos.franja_local;
  const franja = [];
  for (let h = desde; h < hasta; h++) {
    const i = idx(h), r = ventana[i];
    franja.push({
      hora: hh(h), nota: Math.round(r.puntuacion), nivel: nivelPesca(r.puntuacion), luz: r.luz,
      marea: r.marea?.tendencia ?? null, nivelMar: horas[i].nivelMar, tempAgua: horas[i].tempAgua, ola: horas[i].ola,
    });
  }
  // Curva de la marea: 2 h antes y 1 h después de la franja (bajamar y pleamar).
  const curva = [];
  for (let h = desde - 2; h <= hasta + 1; h++) {
    const fecha = h >= 24 ? siguienteDia(acierto.fecha) : acierto.fecha;
    const x = horas.find((y) => y.hora === `${fecha}T${hh(h % 24)}:00`);
    curva.push({ h, nivelMar: x?.nivelMar ?? null });
  }

  // Clasificación de la app a la hora de referencia (pintarVentanaActividad).
  const iRef = idx(Number(acierto.hora_referencia));
  const mes = Number(acierto.fecha.slice(5, 7));
  const utiles = VA.especiesParaModalidad(especiesDatos, region, modalidad)
    .filter((e) => e.presencia[region].meses.includes(mes) && !VA.vedaActiva(e, region, mes));
  const clasificacion = utiles
    .map((e) => ({ e, p: VA.calcularVentana(e, especiesDatos.reglas_por_defecto, horas, ctx)[iRef].puntuacion }))
    .sort((a, b) => b.p - a.p || especiesDatos.especies.indexOf(a.e) - especiesDatos.especies.indexOf(b.e))
    .map(({ e, p }, k) => ({ puesto: k + 1, id: e.id, nota: Math.round(p), nivel: nivelPesca(p) }));

  const max = acierto.resaltar_puesto_maximo ?? 10;
  const resaltadas = (acierto.resaltar || []).map((r) => {
    const fila = clasificacion.find((c) => c.id === r.id);
    const sale = !!fila && fila.puesto <= max && fila.nivel !== "malo";
    return { id: r.id, puesto: fila?.puesto ?? null, nota: fila?.nota ?? null, nivel: fila?.nivel ?? null, resaltada: sale };
  });

  const ref = ventana[iRef];
  const motivos = VA.paraUsuario(ref.razones).motivos;
  // Lo que bajaba la nota a esa hora, en claves que se traducen (pieza y post).
  const enContra = motivos.filter((m) => !m.sube).map((m) => (/levante/i.test(m.texto) ? "levante" : /\bmar de\b/i.test(m.texto) ? "mar" : null)).filter(Boolean);
  // Mar de fondo a la hora de referencia y el mar de los 5 días anteriores,
  // de los mismos datos (Copernicus IBI: periodo MEDIO, no de pico).
  const iMar = marino.hourly.time.indexOf(`${acierto.fecha}T${hh(acierto.hora_referencia)}:00`);
  const marFondo = iMar < 0 ? null : {
    altura_m: marino.hourly.swell_wave_height?.[iMar] ?? null,
    dir: rumbo8(marino.hourly.swell_wave_direction?.[iMar]),
    periodo_medio_s: marino.hourly.swell_wave_period?.[iMar] ?? null,
  };
  const desdePrevio = (() => { const d = new Date(`${acierto.fecha}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 5); return d.toISOString().slice(0, 10); })();
  const olasPrevias = marino.hourly.time.map((x, i) => (x >= desdePrevio && x < acierto.fecha ? marino.hourly.wave_height[i] : null)).filter(Number.isFinite);
  // Fase de la luna ese día (el nombre no cambia en unas horas).
  const luna = VA.faseLunar(Date.parse(`${acierto.fecha}T12:00:00Z`));
  return {
    version_indice: VA.INDICE_VERSION,
    region, modalidad, especie: acierto.especie,
    hora_referencia: hh(acierto.hora_referencia),
    nota_referencia: Math.round(ref.puntuacion),
    nivel_referencia: nivelPesca(ref.puntuacion),
    acertamos: nivelPesca(ref.puntuacion) === "bueno",
    motivos_referencia: motivos.map((m) => `${m.flecha} ${m.texto}`),
    en_contra: enContra,
    ola_referencia: horas[iRef].ola,
    mar_fondo: marFondo,
    ola_max_5_dias_antes: olasPrevias.length ? Math.max(...olasPrevias) : null,
    franja, curva, clasificacion, resaltadas,
    luna_motor: luna.nombre,
    marea_subiendo_toda_la_franja: franja.every((f, k) => k === 0 || f.nivelMar > franja[k - 1].nivelMar),
    temp_agua: [...new Set(franja.map((f) => f.tempAgua))],
  };
}

// 314° -> «NO» (de donde viene).
export function rumbo8(grados) {
  if (!Number.isFinite(grados)) return null;
  return ["N", "NE", "E", "SE", "S", "SO", "O", "NO"][Math.round((((grados % 360) + 360) % 360) / 45) % 8];
}

// ¿Hay un acierto anterior comprobable? `anterior` del JSON: índice guardado
// por la app en el momento de la captura, de nivel bueno, en una fecha previa.
export function hayAciertoPrevio(acierto) {
  const a = acierto.anterior;
  return !!a && /^\d{4}-\d{2}-\d{2}$/.test(a.fecha || "") && a.fecha < acierto.fecha
    && Number.isFinite(a.indice) && nivelPesca(a.indice) === "bueno" && (a.capturas || []).length > 0;
}

// ---------------------------------------------------------------------------
// Textos por idioma. No es una traducción palabra por palabra: cada mercado
// tiene su mensaje (NZ: «mira qué dice para tu spot de NZ»).
const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
const DIAS = {
  es: ["el domingo", "el lunes", "el martes", "el miércoles", "el jueves", "el viernes", "el sábado"],
  pt: ["no domingo", "na segunda-feira", "na terça-feira", "na quarta-feira", "na quinta-feira", "na sexta-feira", "no sábado"],
};
const RUMBO = {
  es: { N: "del N", NE: "del NE", E: "del E", SE: "del SE", S: "del S", SO: "del SO", O: "del O", NO: "del NO" },
  en: { N: "N", NE: "NE", E: "E", SE: "SE", S: "S", SO: "SW", O: "W", NO: "NW" },
  pt: { N: "de norte", NE: "de nordeste", E: "de leste", SE: "de sudeste", S: "de sul", SO: "de sudoeste", O: "de oeste", NO: "de noroeste" },
};
const NIVEL = { es: { bueno: "bueno", medio: "regular", malo: "malo" }, en: { bueno: "good", medio: "fair", malo: "poor" }, pt: { bueno: "bom", medio: "razoável", malo: "fraco" } };
const decimal = (n, idioma, d = 1) => (idioma === "en" ? Number(n).toFixed(d) : Number(n).toFixed(d).replace(".", ","));
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// 22 -> «10 pm»; 24 -> «midnight».
const horaEn = (h) => (h % 24 === 0 ? "midnight" : h % 12 === 0 ? "noon" : `${h % 12} ${h >= 12 && h < 24 ? "pm" : "am"}`);
const minutoEn = (hm) => { const [h, m] = hm.split(":").map(Number); return `${h % 12 || 12}:${hh(m)} ${h >= 12 ? "pm" : "am"}`; };

// «Ayer», «El jueves», «El 3 de diciembre» (en inglés, siempre la fecha: en
// NZ «yesterday» depende de la hora a la que se mire).
export function cuandoFue(fechaAcierto, fechaPublicacion, idioma = "es") {
  const dias = Math.round((Date.parse(`${fechaPublicacion}T12:00:00Z`) - Date.parse(`${fechaAcierto}T12:00:00Z`)) / 86400000);
  const d = new Date(`${fechaAcierto}T12:00:00Z`);
  const dia = d.getUTCDate(), mes = MESES[idioma][d.getUTCMonth()];
  if (idioma === "en") return `On ${dia} ${mes}`;
  if (dias === 1) return idioma === "pt" ? "Ontem" : "Ayer";
  if (dias >= 2 && dias <= 6) return capital(DIAS[idioma][d.getUTCDay()]);
  return idioma === "pt" ? `A ${dia} de ${mes}` : `El ${dia} de ${mes}`;
}

export const TEXTOS = {
  es: {
    mercado: "es", hora: "13:00",
    lema: (otraVez) => (otraVez ? "¡Acertamos… otra vez!" : "¡Acertamos!"),
    honesto: (n) => ({ lema: "Esto decían los datos…", linea: `…y salieron ${n}` }),
    v2: (n) => ({ lema: "Nuestro índice lo marcaba…", linea: `…y salieron ${n}` }),
    v3: () => ({ lema: "¿Dónde? No te lo decimos", linea: "¿Cuándo? Lo marcaba nuestro índice" }),
    lineaV1: (cuando) => `${cuando} en el spot`,
    frase: (n, h, remate) => `${n} en ${h} ${h === 1 ? "hora" : "horas"}… ${remate}`,
    spot: "Captura real · costa vasca",
    marca: "✓ Se pescó esa noche",
    clasifTitulo: (r) => `Nuestro índice esa noche, a las ${r} h`,
    clasifSub: "Desde costa · de mayor a menor nota",
    resto: (n) => `… y ${n} especies más`,
    capturas: (t) => `Esa noche en el spot: ${t}`,
    franjaTitulo: (esp, d, h) => `${capital(esp)} · de ${hh(d)}:00 a ${hh(h)}:00`,
    notaTexto: (r, nivel) => `Nuestro índice a las ${r} h, la del pico: ${NIVEL.es[nivel]}`,
    marea: "MAREA SUBIENDO ↑", pico: (n) => `${n} en 10 min`,
    chips: ({ sinLuna, luna, subiendo, temp }) => [sinLuna ? "Sin luna" : `Luna al ${luna} %`, subiendo ? "Marea subiendo" : "Marea", `Agua a ${temp} °C`],
    curiosidad: "¿Dónde? En un spot de la costa vasca. <b>¿Cuándo en el tuyo?</b> Eso te lo dice la app.",
    lemaCierre: "Tu spot, hora a hora: mareas, olas, luna y el índice de pesca. <em>Antes de salir.</em>",
    cta: "Enlace en la bio · 14 días gratis",
    // Plantilla corta (variantes A y B). *TU* sale resaltado.
    corto: {
      pregunta: "¿Lo marcaba nuestro índice?",
      noche: "Esa noche, en la costa vasca",
      resultado: (unidad, horas) => `${unidad} en ${horas} h`,
      franjaTitulo: (esp) => `${capital(esp)}: nuestro índice hora a hora`,
      pico: (n, min) => `Pico: ${n} en ${min} min`,
      favor: "A favor", contra: "En contra",
      marea: "Marea subiendo", sinLuna: "Sin luna", luna: (p) => `Luna al ${p} %`, agua: (t) => `Agua a ${t} °C`,
      levante: "Viento de levante", mar: (h) => `Mar de ${h} m`,
      notaAntes: (r) => `A las ${r} h, la hora del pico`,
      puesto: (p, total) => `${p}.º de ${total} especies a esa hora`,
      compartir: "Mándaselo a quien pesca contigo",
      cierre: "¿Sales *esta noche*?", cta: "Luego dinos si hemos acertado 🎣",
      datos: "Datos: ERA5 (Copernicus C3S) y Copernicus Marine",
      caption: "❓ ¿A qué hora te salen a ti los txipirones? Cuéntanoslo en los comentarios.",
    },
    credito: "Vídeo",
  },
  en: {
    mercado: "nz", hora: "07:00",
    lema: (otraVez) => (otraVez ? "We nailed it… again!" : "We nailed it!"),
    honesto: (n) => ({ lema: "What the data said…", linea: `…and ${n} came out` }),
    v2: (n) => ({ lema: "Our index called it…", linea: `…and ${n} came out` }),
    v3: () => ({ lema: "Where? We're not telling", linea: "When? Our index had it" }),
    lineaV1: (cuando) => `${cuando} · a spot in Spain`,
    frase: (n, h, remate) => `${n} in ${h} ${h === 1 ? "hour" : "hours"}… ${remate}`,
    spot: "Real catch · Basque coast, Spain",
    marca: "✓ Caught that night",
    clasifTitulo: (r) => `Our index that night, at ${horaEn(Number(r))}`,
    clasifSub: "Shore fishing · highest score first",
    resto: (n) => `… and ${n} more species`,
    capturas: (t) => `That night on the spot: ${t}`,
    franjaTitulo: (esp, d, h) => `${capital(esp)} · ${horaEn(d)} to ${horaEn(h)} (Spain)`,
    notaTexto: (r, nivel) => `Our index at ${horaEn(Number(r))}, the peak hour: ${NIVEL.en[nivel]}`,
    marea: "RISING TIDE ↑", pico: (n) => `${n} in 10 min`,
    chips: ({ sinLuna, luna, subiendo, temp }) => [sinLuna ? "No moon" : `Moon ${luna} %`, subiendo ? "Rising tide" : "Tide", `Water ${temp} °C`],
    curiosidad: "Where? A spot on Spain's Basque coast. <b>And your spot in New Zealand?</b> See what the app says.",
    lemaCierre: "Your spot, hour by hour: tides, swell, moon and the fishing index. <em>Before you go.</em>",
    cta: "Link in bio · 14-day free trial",
    corto: {
      pregunta: "Did our index call it?",
      noche: "That night, on Spain's Basque coast",
      resultado: (unidad, horas) => `${unidad} in ${horas} h`,
      franjaTitulo: (esp) => `${capital(esp)}: our index hour by hour`,
      pico: (n, min) => `Peak: ${n} in ${min} min`,
      favor: "For", contra: "Against",
      marea: "Rising tide", sinLuna: "No moon", luna: (p) => `Moon ${p} %`, agua: (t) => `Water ${t} °C`,
      levante: "Easterly wind", mar: (h) => `${h} m sea`,
      notaAntes: (r) => `At ${horaEn(Number(r))}, the peak hour`,
      puesto: (p, total) => `${p}${[, "st", "nd", "rd"][p % 100 >= 11 && p % 100 <= 13 ? 0 : p % 10] || "th"} of ${total} species at that hour`,
      compartir: "Send this to your fishing buddy",
      cierre: "Heading out *tonight*?", cta: "Then tell us how it went 🎣",
      datos: "Data: ERA5 (Copernicus C3S) and Copernicus Marine",
      caption: "❓ What time do the squid come on at your spot? Tell us in the comments.",
    },
    credito: "Video",
  },
  pt: {
    mercado: null, hora: "13:00",
    lema: (otraVez) => (otraVez ? "Acertámos… outra vez!" : "Acertámos!"),
    honesto: (n) => ({ lema: "O que diziam os dados…", linea: `…e saíram ${n}` }),
    v2: (n) => ({ lema: "O nosso índice marcava…", linea: `…e saíram ${n}` }),
    v3: () => ({ lema: "Onde? Não dizemos", linea: "Quando? O nosso índice marcava" }),
    lineaV1: (cuando) => `${cuando}, num spot da costa basca`,
    frase: (n, h, remate) => `${n} em ${h} ${h === 1 ? "hora" : "horas"}… ${remate}`,
    spot: "Captura real · costa basca",
    marca: "✓ Pescou-se nessa noite",
    clasifTitulo: (r) => `O nosso índice nessa noite, às ${r}h`,
    clasifSub: "Pesca de costa · da nota mais alta à mais baixa",
    resto: (n) => `… e mais ${n} espécies`,
    capturas: (t) => `Nessa noite no spot: ${t}`,
    franjaTitulo: (esp, d, h) => `${capital(esp)} · das ${hh(d)}h00 às ${hh(h)}h00 (hora de Espanha)`,
    notaTexto: (r, nivel) => `O nosso índice às ${r}h, a hora do pico: ${NIVEL.pt[nivel]}`,
    marea: "MARÉ A ENCHER ↑", pico: (n) => `${n} em 10 min`,
    chips: ({ sinLuna, luna, subiendo, temp }) => [sinLuna ? "Sem lua" : `Lua a ${luna} %`, subiendo ? "Maré a encher" : "Maré", `Água a ${temp} °C`],
    curiosidad: "Onde? Num spot da costa basca. <b>E no seu?</b> Isso diz-lhe a app.",
    lemaCierre: "O seu spot, hora a hora: marés, ondulação, lua e o índice de pesca. <em>Antes de sair.</em>",
    cta: "Link na bio · 14 dias grátis",
    corto: {
      pregunta: "O nosso índice marcava?",
      noche: "Nessa noite, na costa basca",
      resultado: (unidad, horas) => `${unidad} em ${horas} h`,
      franjaTitulo: (esp) => `${capital(esp)}: o nosso índice hora a hora`,
      pico: (n, min) => `Pico: ${n} em ${min} min`,
      favor: "A favor", contra: "Contra",
      marea: "Maré a encher", sinLuna: "Sem lua", luna: (p) => `Lua a ${p} %`, agua: (t) => `Água a ${t} °C`,
      levante: "Vento de levante", mar: (h) => `Mar de ${h} m`,
      notaAntes: (r) => `Às ${r}h, a hora do pico`,
      puesto: (p, total) => `${p}.ª de ${total} espécies a essa hora`,
      compartir: "Envie a quem pesca consigo",
      cierre: "Vai sair *esta noite*?", cta: "Depois conte-nos como correu 🎣",
      datos: "Dados: ERA5 (Copernicus C3S) e Copernicus Marine",
      caption: "❓ A que horas lhe saem as lulas? Conte-nos nos comentários.",
    },
    credito: "Vídeo",
  },
};

const nombreDe = (acierto, idioma) => acierto.nombres[idioma] || acierto.nombres.es;
const cantidadCon = (c, nombres) => `${c} ${c === 1 ? nombres[0] : nombres[1]}`;
// «10 txipirones · 2 pintarrojas · 1 pulpo» (capturas_noche).
export function textoCapturas(acierto, idioma = "es") {
  return (acierto.capturas_noche?.lista || []).map((c) => cantidadCon(c.cantidad, c.nombres[idioma] || c.nombres.es)).join(" · ");
}
// Frase de Mikel bajo el lema (frase_lema del JSON).
export function fraseLema(acierto, idioma = "es") {
  const f = acierto.frase_lema;
  if (!f) return "";
  const n = nombreDe(acierto, idioma);
  return TEXTOS[idioma].frase(cantidadCon(acierto.hechos.cantidad, [n.singular, n.plural]), f.horas, f.remate[idioma] ?? f.remate.es).trim();
}

// Lema, línea y frase del gancho de una variante (sin nota buena, la honesta).
// Variantes A y B (plantilla corta): lema = la línea pequeña de arriba,
// linea = lo enorme (A, el resultado; B, la pregunta).
export function textosVariante(acierto, res, { idioma = "es", variante = VARIANTE_POR_DEFECTO, fechaPublicacion }) {
  const T = TEXTOS[idioma];
  const n = nombreDe(acierto, idioma);
  const cuantos = cantidadCon(acierto.hechos.cantidad, [n.singular, n.plural]);
  const v = normalizarVariante(variante);
  if (!esLista(v)) {
    const resultado = T.corto.resultado(cuantos, acierto.frase_lema?.horas ?? (acierto.hechos.franja_local[1] - acierto.hechos.franja_local[0]));
    // B: la pregunta arriba, que no da nada por hecho (la respuesta, en las
    // tarjetas, sale como la dé el motor). A: «¡Acertamos!» solo con nota
    // buena; si no, solo cuándo y dónde. Lo enorme, siempre el resultado.
    const lema = v === "B" ? T.corto.pregunta : res.acertamos ? T.lema(hayAciertoPrevio(acierto)) : T.corto.noche;
    return { lema, linea: resultado, resultado, pregunta: v === "B" ? T.corto.pregunta : "", frase: fraseLema(acierto, idioma) };
  }
  const k = numeroLista(v);
  if (!res.acertamos) return { ...T.honesto(cuantos), frase: "" };
  if (k === 2) return { ...T.v2(cuantos), frase: "" };
  if (k === 3) return { ...T.v3(cuantos), frase: fraseLema(acierto, idioma) };
  return { lema: T.lema(hayAciertoPrevio(acierto)), linea: T.lineaV1(cuandoFue(acierto.fecha, fechaPublicacion, idioma)), frase: fraseLema(acierto, idioma) };
}

// Agua a la hora de referencia (la del pico), con un decimal.
const tempRef = (res) => res.franja.find((f) => f.hora === res.hora_referencia)?.tempAgua ?? res.temp_agua[0];
const tempTexto = (res, idioma) => decimal(tempRef(res), idioma);
const aMinutos = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

// Plantilla corta (variantes A y B): 3 tarjetas como máximo y nada de la
// lista de especies (solo una línea con el puesto de la pescada).
export function piezaCorta(acierto, res, { fechaPublicacion, variante = VARIANTE_POR_DEFECTO, idioma = "es" }) {
  const T = TEXTOS[idioma], C = T.corto;
  const h = acierto.hechos;
  const v = normalizarVariante(variante);
  const t = textosVariante(acierto, res, { idioma, variante: v, fechaPublicacion });
  const n = nombreDe(acierto, idioma);
  const nombreCantidad = h.cantidad === 1 ? n.singular : n.plural;
  const restoResultado = t.resultado.replace(/^\d+\s*/, "");
  // A favor y en contra: lo que el motor y los hechos dan por cierto a esa hora.
  const favor = [
    ...(res.marea_subiendo_toda_la_franja ? [{ emoji: "🌊", texto: C.marea }] : []),
    h.luna?.sin_luna_en_la_franja ? { emoji: "🌑", texto: C.sinLuna } : { emoji: "🌙", texto: C.luna(h.luna?.iluminada_pct ?? 0) },
    { emoji: "🌡", texto: C.agua(tempTexto(res, idioma)) },
  ].slice(0, 3);
  const contra = res.en_contra.map((c) => (c === "levante" ? { emoji: "💨", texto: C.levante } : { emoji: "〰", texto: C.mar(decimal(res.ola_referencia, idioma)) })).slice(0, 2);
  const minutos = h.pico.hasta ? aMinutos(h.pico.hasta) - aMinutos(h.pico.desde) : 10;
  const fila = res.clasificacion.find((c) => c.id === acierto.especie);
  return {
    idioma, variante: v, plantilla: "corta",
    cinta: idioma === "es" ? campanaDe(fechaPublicacion)?.cinta || "" : "",
    spot: T.spot,
    arriba: t.lema,
    gancho: {
      tipo: t.pregunta ? "pregunta" : "resultado",
      pregunta: t.pregunta,
      resultado: { numero: h.cantidad, resto: restoResultado, texto: t.resultado },
      emoji: acierto.emoji || "🎣",
      nombre: nombreCantidad,
    },
    tarjetas: {
      franja: {
        titulo: C.franjaTitulo(n.singular),
        horas: res.franja.map((f) => ({ hora: f.hora, nota: f.nota, nivel: f.nivel })),
        referencia: res.hora_referencia,
        pico: { numero: h.pico.cantidad, texto: C.pico(h.pico.cantidad, minutos) },
      },
      factores: { favor: { titulo: C.favor, items: favor }, contra: { titulo: C.contra, items: contra } },
      nota: { valor: res.nota_referencia, nivel: res.nivel_referencia, nivelTexto: NIVEL[idioma][res.nivel_referencia], antes: C.notaAntes(res.hora_referencia) },
    },
    puesto: fila ? C.puesto(fila.puesto, res.clasificacion.length) : "",
    compartir: C.compartir,
    datos: C.datos,
    cierre: { pregunta: C.cierre, cta: C.cta, web: "costaviva.org" },
  };
}

// Datos que pinta la plantilla (todo lo visible del vídeo).
export function piezaAcierto(acierto, res, especiesDatos, { fechaPublicacion, variante = VARIANTE_POR_DEFECTO, idioma = "es" }) {
  if (!esLista(normalizarVariante(variante))) return piezaCorta(acierto, res, { fechaPublicacion, variante, idioma });
  const T = TEXTOS[idioma];
  const h = acierto.hechos;
  const t = textosVariante(acierto, res, { idioma, variante, fechaPublicacion });
  const n = nombreDe(acierto, idioma);
  const resaltadas = new Set(res.resaltadas.filter((r) => r.resaltada).map((r) => r.id));
  const top = res.clasificacion.slice(0, acierto.resaltar_puesto_maximo ?? 10);
  const nombreEspecie = (id) => {
    const e = especiesDatos.especies.find((x) => x.id === id);
    const nom = e?.nombres?.[idioma] || e?.nombres?.es || id;
    return idioma === "es" && id === acierto.especie ? `${nom} (${n.singular})` : nom;
  };
  const temp = tempTexto(res, idioma);
  const capturas = textoCapturas(acierto, idioma);
  return {
    idioma, variante: normalizarVariante(variante), plantilla: "lista",
    cinta: idioma === "es" ? campanaDe(fechaPublicacion)?.cinta || "" : "",
    spot: T.spot,
    gancho: { lema: t.lema, linea: t.linea, frase: t.frase },
    clasificacion: {
      titulo: T.clasifTitulo(res.hora_referencia),
      sub: T.clasifSub,
      lista: top.map((c) => ({ puesto: c.puesto, nombre: nombreEspecie(c.id), nota: c.nota, nivel: c.nivel, marca: resaltadas.has(c.id) ? T.marca : "" })),
      resto: res.clasificacion.length > top.length ? T.resto(res.clasificacion.length - top.length) : "",
      capturas: capturas ? T.capturas(capturas) : "",
    },
    franja: {
      titulo: T.franjaTitulo(n.singular, h.franja_local[0], h.franja_local[1]),
      etiquetaMarea: T.marea,
      horas: res.franja.map((f) => ({ hora: f.hora, nota: f.nota, nivel: f.nivel })),
      curva: res.curva,
      desde: h.franja_local[0], hasta: h.franja_local[1],
      pico: { texto: T.pico(h.pico.cantidad), hora: h.pico.desde, minutos: Number(h.pico.desde.slice(0, 2)) * 60 + Number(h.pico.desde.slice(3, 5)) + 5 },
      chips: T.chips({ sinLuna: h.luna.sin_luna_en_la_franja, luna: h.luna.iluminada_pct, subiendo: res.marea_subiendo_toda_la_franja, temp }),
      nota: { valor: res.nota_referencia, nivel: res.nivel_referencia, texto: T.notaTexto(res.hora_referencia, res.nivel_referencia) },
    },
    cierre: { curiosidad: T.curiosidad, lema: T.lemaCierre, cta: T.cta },
  };
}

// Campaña (UTM) del reel: lleva la variante para comparar A/B en las métricas.
// «20261205-reel-acierto-b-calamar», «20261205-reel-acierto-nz-a-calamar».
export function campanaDeAcierto(fecha, especie, idioma, variante) {
  const sufijo = idioma === "es" ? "" : `-${idioma === "en" ? "nz" : idioma}`;
  return campanaDePieza(fecha, `reel-acierto${sufijo}-${normalizarVariante(variante).toLowerCase()}-${especie}`);
}

// Atribución de los datos (obligatoria: ERA5 CC BY 4.0 y Copernicus Marine, cláusula 2.4).
export const CREDITO_DATOS = "Datos/Data: ERA5, Copernicus Climate Change Service (CC BY 4.0) · Generated using E.U. Copernicus Marine Service Information";

// Crédito del clip en el idioma («Vídeo: pexels.com» / «Video: pexels.com»).
export const creditoEn = (credito, idioma) => String(credito).replace(/^V[íi]deo:/, `${TEXTOS[idioma].credito}:`);

// Texto del post (caption). Sin el nombre del sitio.
export function captionAcierto(acierto, res, { fechaPublicacion, variante = VARIANTE_POR_DEFECTO, idioma = "es", credito }) {
  const h = acierto.hechos;
  const v = normalizarVariante(variante);
  const corta = !esLista(v);
  const k = corta ? 1 : numeroLista(v);
  const t = textosVariante(acierto, res, { idioma, variante: v, fechaPublicacion });
  const n = nombreDe(acierto, idioma);
  const cuantos = cantidadCon(h.cantidad, [n.singular, n.plural]);
  const cuando = cuandoFue(acierto.fecha, fechaPublicacion, idioma);
  const temp = tempTexto(res, idioma);
  const r = res.hora_referencia, nota = res.nota_referencia;
  // Horas de la franja en nivel bueno ANTES de la de referencia («al empezar»).
  const buenasAntes = res.franja.filter((f) => f.nivel === "bueno" && Number(f.hora) < Number(r));
  const yLista = (xs, y) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${y} ${xs[xs.length - 1]}`);
  const [d0, d1] = h.franja_local;
  const capturas = textoCapturas(acierto, idioma);
  const mf = res.mar_fondo;
  const marFuerte = Number.isFinite(res.ola_max_5_dias_antes) && res.ola_max_5_dias_antes >= 2;
  const contraTxt = (y) => yLista(res.en_contra.map((c) => (c === "levante" ? { es: "viento de levante", en: "easterly wind", pt: "vento de levante" } : { es: `mar de ${decimal(res.ola_referencia, "es")} m`, en: `${decimal(res.ola_referencia, "en")} m of sea`, pt: `mar de ${decimal(res.ola_referencia, "pt")} m` })[idioma]), y);
  const otraVez = res.acertamos && hayAciertoPrevio(acierto);
  const ant = acierto.anterior;
  const fAnt = ant ? new Date(`${ant.fecha}T12:00:00Z`) : null;
  // Corta: la línea de arriba y el gancho (B: la pregunta, y debajo el resultado).
  const emoji = acierto.emoji || "🎣";
  const titular = corta ? (t.frase ? t.lema : `${t.lema} ${t.linea} ${emoji}`) : [t.lema, k !== 1 ? t.linea.replace(/^…/, "") : ""].filter(Boolean).join(" ");
  // Sin repetir el resultado: si hay frase de Mikel («10 txipirones en 3 horas…
  // no está mal 😉»), ya lo dice; la línea corta solo va sin ella (2026-12-05).
  const bajoTitular = t.frase ? [t.frase] : (corta && t.pregunta ? [`${t.resultado} ${emoji}`] : []);
  const nivelTxt = NIVEL[idioma][res.nivel_referencia];
  const b = {
    es: {
      intro: `${cuando}, en un spot de la costa vasca, salieron ${cuantos} entre las ${hh(d0)}:00 y las ${hh(d1)}:00. Lo más fuerte, hacia las ${h.pico.desde}: ${h.pico.cantidad} en unos 10 minutos.`,
      cuerpo: res.acertamos
        ? `Con los datos de esa noche, nuestro índice de pesca le daba al ${n.singular} un ${nota} sobre 100 (nivel ${nivelTxt}) a las ${r} h, la hora del pico.`
        : `Con los datos de esa noche, nuestro índice de pesca le daba al ${n.singular} un ${nota} sobre 100 (nivel ${nivelTxt}) a las ${r} h, la hora del pico${buenasAntes.length ? `; antes, a las ${yLista(buenasAntes.map((f) => Number(f.hora)), "y")} h, un ${yLista(buenasAntes.map((f) => f.nota), "y un")} (bueno)` : ""}.${res.en_contra.length ? ` Lo que lo bajaba: ${contraTxt("y")}.` : ""}`,
      capturas: `🎣 Esa noche en el spot: ${capturas}.`,
      luna: h.luna.sin_luna_en_la_franja ? "🌑 Sin luna: salió pasada la medianoche" : `🌑 Luna al ${h.luna.iluminada_pct} %`,
      marea: "🌊 Marea subiendo toda la franja", agua: `🌡 Agua a ${temp} °C`,
      mar: mf ? `〰 Mar de fondo de ${decimal(mf.altura_m, idioma)} m ${RUMBO.es[mf.dir] || mf.dir} (periodo medio de ${Math.round(mf.periodo_medio_s)} s)${marFuerte ? `, después de varios días de mar fuerte (hasta ${decimal(res.ola_max_5_dias_antes, idioma)} m)` : ""}` : "",
      datos: "📊 Datos de esa noche, calculados después: reanálisis ERA5 (Copernicus C3S) y modelo IBI de Copernicus Marine.",
      anterior: ant ? `🔁 Y no es la primera: el ${fAnt.getUTCDate()} de ${MESES.es[fAnt.getUTCMonth()]}, en el mismo spot, salió un pulpo de ${ant.destacada.peso_g} g con el índice de la app en ${ant.indice}/100.` : "",
      cierre: ["❓ ¿Dónde? Eso no te lo decimos 😉 ¿Cuándo en tu spot? Eso te lo dice la app, hora a hora.", "❓ El sitio es nuestro secreto. La hora buena de tu spot, no: está en la app.", "❓ ¿Dónde? En un spot de la costa vasca. ¿Cómo y cuándo en el tuyo? Míralo en la app."][(k - 1) % 3],
      cta: `🔗 Pruébala 14 días gratis: ${MARCA_ENLACE}`,
      hashtags: "#txipiron #chipiron #calamar #eging #pescanocturna #pesca #costaviva",
    },
    en: {
      intro: `${cuando}, on a spot on the Basque coast of Spain, ${cuantos} came out between ${horaEn(d0)} and ${horaEn(d1)} (Spanish time). The best bit, around ${minutoEn(h.pico.desde)}: ${h.pico.cantidad} in about 10 minutes.`,
      cuerpo: res.acertamos
        ? `With that night's data, our fishing index gave the ${n.singular} ${nota} out of 100 (${nivelTxt}) at ${horaEn(Number(r))}, the peak hour.`
        : `With that night's data, our fishing index gave the ${n.singular} ${nota} out of 100 (${nivelTxt}) at ${horaEn(Number(r))}, the peak hour${buenasAntes.length ? `; earlier, at ${yLista(buenasAntes.map((f) => horaEn(Number(f.hora))), "and")}, ${yLista(buenasAntes.map((f) => f.nota), "and")} (good)` : ""}.${res.en_contra.length ? ` What pulled it down: ${contraTxt("and")}.` : ""}`,
      capturas: `🎣 That night on the spot: ${capturas}.`,
      luna: h.luna.sin_luna_en_la_franja ? "🌑 No moon: it rose after midnight" : `🌑 Moon ${h.luna.iluminada_pct} % lit`,
      marea: "🌊 Rising tide the whole time", agua: `🌡 Water at ${temp} °C`,
      mar: mf ? `〰 ${decimal(mf.altura_m, idioma)} m ${RUMBO.en[mf.dir] || mf.dir} swell (mean period ${Math.round(mf.periodo_medio_s)} s)${marFuerte ? `, after several days of big seas (up to ${decimal(res.ola_max_5_dias_antes, idioma)} m)` : ""}` : "",
      datos: "📊 That night's data, worked out afterwards: ERA5 reanalysis (Copernicus C3S) and the Copernicus Marine IBI model.",
      anterior: ant ? `🔁 Not the first time: on ${fAnt.getUTCDate()} ${MESES.en[fAnt.getUTCMonth()]}, on the same spot, an ${ant.destacada.peso_g} g octopus came out with the app's index at ${ant.indice}/100.` : "",
      cierre: ["❓ Same app, your spot: see what it says for your bit of New Zealand coast, hour by hour.", "❓ We keep the spot to ourselves. The best hours for yours are in the app.", "❓ Where? Spain's Basque coast. When on your NZ spot? Have a look in the app."][(k - 1) % 3],
      cta: `🔗 Check your spot and try it free for 14 days: ${MARCA_ENLACE}`,
      hashtags: "#squidfishing #eging #nzfishing #fishingnz #newzealand #kiwifishing #landbasedfishing #costaviva",
    },
    pt: {
      intro: `${cuando}, num spot da costa basca (Espanha), saíram ${cuantos} entre as ${hh(d0)}h00 e as ${hh(d1)}h00 (hora de Espanha). O melhor, por volta das ${h.pico.desde.replace(":", "h")}: ${h.pico.cantidad} em cerca de 10 minutos.`,
      cuerpo: res.acertamos
        ? `Com os dados dessa noite, o nosso índice de pesca dava à ${n.singular} ${nota} em 100 (${nivelTxt}) às ${r}h, a hora do pico.`
        : `Com os dados dessa noite, o nosso índice de pesca dava à ${n.singular} ${nota} em 100 (${nivelTxt}) às ${r}h, a hora do pico${buenasAntes.length ? `; antes, às ${yLista(buenasAntes.map((f) => `${Number(f.hora)}h`), "e")}, ${yLista(buenasAntes.map((f) => f.nota), "e")} (bom)` : ""}.${res.en_contra.length ? ` O que a baixava: ${contraTxt("e")}.` : ""}`,
      capturas: `🎣 Nessa noite no spot: ${capturas}.`,
      luna: h.luna.sin_luna_en_la_franja ? "🌑 Sem lua: só nasceu depois da meia-noite" : `🌑 Lua a ${h.luna.iluminada_pct} %`,
      marea: "🌊 Maré a encher durante todo o período", agua: `🌡 Água a ${temp} °C`,
      mar: mf ? `〰 Ondulação de ${decimal(mf.altura_m, idioma)} m ${RUMBO.pt[mf.dir] || mf.dir} (período médio de ${Math.round(mf.periodo_medio_s)} s)${marFuerte ? `, depois de vários dias de mar forte (até ${decimal(res.ola_max_5_dias_antes, idioma)} m)` : ""}` : "",
      datos: "📊 Dados dessa noite, calculados depois: reanálise ERA5 (Copernicus C3S) e modelo IBI do Copernicus Marine.",
      anterior: ant ? `🔁 E não é a primeira vez: a ${fAnt.getUTCDate()} de ${MESES.pt[fAnt.getUTCMonth()]}, no mesmo spot, saiu um polvo de ${ant.destacada.peso_g} g com o índice da app em ${ant.indice}/100.` : "",
      cierre: ["❓ Onde? Isso não dizemos 😉 Quando no seu spot? Isso diz-lhe a app, hora a hora.", "❓ O sítio é segredo nosso. As melhores horas do seu spot estão na app.", "❓ Onde? Num spot da costa basca. Como e quando no seu? Veja na app."][(k - 1) % 3],
      cta: `🔗 Experimente 14 dias grátis: ${MARCA_ENLACE}`,
      hashtags: "#pescaportugal #pescadelula #lula #eging #pescanoturna #pesca #costaviva",
    },
  }[idioma];
  return [
    `🎯 ${titular}`,
    ...bajoTitular,
    "",
    b.intro,
    "",
    b.cuerpo,
    "",
    ...(capturas ? [b.capturas] : []),
    b.luna,
    ...(res.marea_subiendo_toda_la_franja ? [b.marea] : []),
    b.agua,
    ...(b.mar ? [b.mar] : []),
    b.datos,
    ...(otraVez && b.anterior ? ["", b.anterior] : []),
    "",
    ...(idioma === "es" && campanaDe(fechaPublicacion)?.texto ? [campanaDe(fechaPublicacion).texto, ""] : []),
    corta ? TEXTOS[idioma].corto.caption : b.cierre,
    ...(corta ? [`${TEXTOS[idioma].corto.compartir} 🎣`] : []),
    b.cta,
    "",
    creditoEn(credito, idioma),
    CREDITO_DATOS,
    "",
    b.hashtags,
  ].join("\n");
}

// Todo lo que se ve (vídeo + post): para el test del sitio y las personas.
export function textosVisibles(pieza, caption) {
  const sueltos = [];
  const recorre = (v) => {
    if (typeof v === "string") sueltos.push(v);
    else if (Array.isArray(v)) v.forEach(recorre);
    else if (v && typeof v === "object") Object.values(v).forEach(recorre);
  };
  recorre(pieza);
  return `${sueltos.join("\n")}\n${caption}`;
}

// ---------------------------------------------------------------------------
async function main() {
  const arg = (n) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : "");
  const fichero = arg("acierto") || process.env.ACIERTO_REEL;
  if (!fichero) throw new Error("Falta --acierto <fichero de scripts/marketing/aciertos/>");
  const idioma = arg("idioma") || process.env.IDIOMA_ACIERTO || "es";
  if (!IDIOMAS.includes(idioma)) throw new Error(`Idioma ${idioma}: solo es, en o pt`);
  const { acierto, marino, tiempo, ruta, posicion } = cargarAcierto(fichero);
  const especiesDatos = JSON.parse(readFileSync(new URL("../../assets/datos/especies.json", import.meta.url), "utf8"));
  const res = calcularAcierto(acierto, especiesDatos, marino, tiempo, posicion);
  writeFileSync(rutaResultado(ruta), JSON.stringify(res, null, 2) + "\n");
  console.log(`Nota del ${acierto.especie} a las ${res.hora_referencia} h: ${res.nota_referencia} (${res.nivel_referencia}) → ${res.acertamos ? `«${TEXTOS.es.lema(hayAciertoPrevio(acierto))}»` : "versión honesta"}`);
  if (process.argv.includes("--solo-calculo")) return;

  const { elegirClip, montarVideo, apuntarReel, leerJson, RUTA_ESTADO, RAIZ_REPO } = await import("./reel-comun.mjs");
  const T = TEXTOS[idioma];
  const hoy = T.mercado === "nz" ? hoyEn(MERCADOS.nz.zona) : hoyMadrid();
  const manana = siguienteDia(acierto.fecha);
  const fecha = arg("fecha") || process.env.FECHA_PIEZA || (manana >= hoy ? manana : hoy);
  const hora = arg("hora") || T.hora;
  const pedida = normalizarVariante(arg("variante") || process.env.VARIANTE_ACIERTO);
  // B («¿Lo marcaba nuestro índice?») no da nada por hecho: vale con cualquier nota.
  const variante = pedida;
  const clip = elegirClip(process.env.CLIP_REEL || CLIP_ACIERTO);
  const credito = creditoEn(clip.credito, idioma);
  const pieza = { ...piezaAcierto(acierto, res, especiesDatos, { fechaPublicacion: fecha, variante, idioma }), credito };
  const sufijo = idioma === "es" ? "" : `-${idioma === "en" ? "nz" : idioma}`;
  const sufijoVariante = variante === VARIANTE_POR_DEFECTO ? "" : `-${variante.toLowerCase()}`;
  const rutaRelativa = `assets/marketing/reels/${fecha}-acierto-${acierto.especie}${sufijo}${sufijoVariante}.mp4`;
  const lista = esLista(variante);
  const montado = await montarVideo({ datos: pieza, clip, rutaRelativa, plantilla: lista ? PLANTILLA_ACIERTO_LISTA : PLANTILLA_ACIERTO, duracion: lista ? DURACION_ACIERTO_LISTA : DURACION_ACIERTO, musica: lista ? null : "pesca" });
  // Música de ACE-Step: aviso discreto al final del texto (musica-ace/aviso.mjs).
  const captionBase = captionAcierto(acierto, res, { fechaPublicacion: fecha, variante, idioma, credito: clip.credito });
  const caption = esDeAce(montado?.musica) ? conAvisoMusica(captionBase, idioma) : captionBase;
  // La variante va en la campaña (UTM) y aparte en el reel-pendiente.json.
  const campana = campanaDeAcierto(fecha, acierto.especie, idioma, variante);
  if (process.argv.includes("--sin-apuntar")) {
    console.log(`Solo el MP4 (--sin-apuntar): ${rutaRelativa}\n\n${caption}`);
    return;
  }

  if (!T.mercado) {
    // Portugal: sin mercado ni cuenta en el robot. MP4 + texto para subir a
    // mano (el workflow los sube como artefacto); nada de borrador ni Issue.
    const enlace = `${enlaceCampana("instagram", campana).replace(/^https:\/\//, "")} (ou no link da bio)`;
    const rutaTexto = rutaRelativa.replace(/\.mp4$/, ".txt");
    writeFileSync(join(RAIZ_REPO, rutaTexto), caption.split(MARCA_ENLACE).join(enlace) + "\n");
    console.log(`Portugal: para subir a mano ${rutaRelativa} y ${rutaTexto}.`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `generada=false\nmanual=true\nmp4=${rutaRelativa}\ntexto=${rutaTexto}\n`);
  } else {
    const estado = leerJson(RUTA_ESTADO);
    apuntarReel({
      tipo: `reel-acierto${sufijo}-${acierto.especie}`, caption, rutaRelativa, baseUrl: (await import("./obtener-datos.mjs")).BASE_URL,
      fecha, hora, campana, clip, estado, clave: `${fecha}-reel-acierto${sufijo}`, sinRotacionPeces: true, mercado: T.mercado, idioma, variante,
      ...(lista ? {} : { portadaMs: PORTADA_ACIERTO_MS }),
    });
  }
  console.log(`Acierto ${basename(ruta)}, ${idioma}, variante ${variante}:\n\n${caption}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error("Fallo montando el reel del acierto:", e); process.exit(1); });
}
