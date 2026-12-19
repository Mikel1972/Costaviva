// Formato «temporal» (2026-12-12, a partir del reel «Así llega un temporal a
// la costa»): la PREVISIÓN de oleaje de Copernicus Marine animada hora a
// hora, con estelas hacia donde avanzan las olas. Solo sale cuando hay
// temporal de verdad en la previsión (disparador): ola en la franja de costa
// ≥ 4 m (≥ 3 m en el Mediterráneo), frente a un pueblo rotulado, y con el
// pico después de la hora de publicación, para que llegue a tiempo.
// Lógica pura: test/reels-datos.test.js.
//
// Temporal de costa (2026-12-17, «Así creemos que va a llegar el temporal»;
// zonas con `temporal.<id>` en formatos-zonas.json, hoy `costa-norte`, solo a
// mano): toda la costa norte de Galicia a Gipuzkoa, la cámara que se acerca
// al golfo de Bizkaia, las boyas de mar abierto (con su nombre) y la «hora peligrosa» de
// cada ciudad: cuando la ola prevista pasa del umbral a la vez que la
// pleamar (nivel del mar de IBI). `guionCosta`, abajo.
import { num, horaLocal, metros } from "../formato.mjs";
import { cierre } from "./textos.mjs";
import { LINEA_MAS_DATOS } from "../../pieza-issue.mjs";

export const UMBRAL = { atlantico: 4.0, mediterraneo: 3.0, kmPueblo: 25, margenHoras: 3 };
const COPERNICUS = "Generated using E.U. Copernicus Marine Service Information";
const GEBCO = "GEBCO Compilation Group (2026) GEBCO 2026 Grid";
// Cierre del temporal de costa (Mikel, 2026-12-18: nada de «el lunes te
// enseñamos si acertamos», que parece un juego): en el vídeo y en el texto.
export const CIERRE_COSTA = "Este fin de semana, disfruta de la belleza del mar… desde lejos.";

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

// Portugués europeo (2026-12-19, temporal en Portugal, cuenta @costaviva.pt):
// «à Nazaré» (la Nazaré lleva artículo; Peniche y São Martinho, no).
const ARTIGO_PT = { "Nazaré": "a" };
const aPt = (lugar) => `a ${lugar}`.replace(/^a a /, "à ").replace(/^a o /, "ao ");
const frentePt = (pueblo) => (ARTIGO_PT[pueblo] === "a" ? `frente à ${pueblo}` : `frente a ${pueblo}`);
// Cierre de seguridad, como CIERRE_COSTA (Mikel, 2026-12-18): en el texto; en
// el vídeo, la versión corta (una línea en el cierre).
export const CIERRE_PT = "Este fim de semana, desfrute da beleza do mar… à distância.";
const CIERRE_PT_CORTO = "Desfrute do mar… à distância";

export function guion(cifras, zona, opciones = {}) {
  if (cifras?.modo === "costa") return guionCosta(cifras, zona, opciones);
  if (!hayTemporal(cifras, zona, opciones.publicacion || null)) return null;
  const idioma = zona.idioma;
  const es = idioma === "es";
  const pt = idioma === "pt";
  const tz = zonaHoraria(zona);
  const p = cifras.pico;
  const loc = horaLocal(p.hora, tz, idioma);
  const n = cifras.horas.length;
  const Dia = `${loc.dia[0].toUpperCase()}${loc.dia.slice(1)}`;
  const t = (txEs, txEn, txPt) => (es ? txEs : pt ? txPt : txEn);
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
    etiquetaValor: t(`Ola frente a ${p.pueblo}`, `Swell off ${p.pueblo}`, `Ondulação ${frentePt(p.pueblo)}`),
    pregunta: t(`¿Cuándo llega el temporal ${a(zona.lugar)}?`, `When does the big swell hit ${zona.lugar}?`, `Quando chega o temporal ${aPt(zona.lugar)}?`),
    respuesta: t(`${Dia}, ${loc.hora}: ${metros(p.valor, idioma)}`, `${loc.dia} ${loc.hora}: ${metros(p.valor, idioma)}`, `${Dia}, ${loc.hora}: ${metros(p.valor, idioma)}`),
    respuestaSub: t(`frente a ${p.pueblo} · previsión del modelo`, `off ${p.pueblo} · model forecast`, `${frentePt(p.pueblo)} · previsão do modelo`),
    marcadores: [{ lon: p.lon, lat: p.lat, tipo: "calida", siempre: true }],
    cierre: cierre(es ? "es" : pt ? "pt" : "en", { es: "El mar cambia cada hora", en: "The sea changes every hour", pt: CIERRE_PT_CORTO }),
    creditos: [t(`Previsión: ${COPERNICUS}`, `Forecast: ${COPERNICUS}`, `Previsão: ${COPERNICUS}`), `doi.org/${cifras.doi} · ${t("Costa", "Coastline", "Costa")}: GEBCO`],
    datos: { ...p, local: loc, max_mar_adentro: cifras.max_mar_adentro, desde: horaLocal(cifras.horas[0], tz, idioma), hasta: horaLocal(cifras.horas.at(-1), tz, idioma) },
  };
}

// ── Temporal de costa ─────────────────────────────────────────────────────
// Pleamar: máximo local del nivel del mar (±3 h). Hora peligrosa: las horas
// alrededor de una pleamar con el nivel a ≤ `margen` m de ese máximo, si en
// ellas la ola pasa del umbral. La de ola más alta (empate: la primera).
// Índices de `ola`/`nivel` (las mismas horas); solo dentro de [i0, i1].
export function horaPeligrosa({ ola, nivel }, i0, i1, { umbral: u = UMBRAL.atlantico, margen = 0.35 } = {}) {
  const ok = (k) => k >= 0 && k < nivel.length && Number.isFinite(nivel[k]);
  let mejor = null;
  for (let k = Math.max(0, i0 - 3); k <= Math.min(nivel.length - 1, i1 + 3); k++) {
    if (!ok(k)) continue;
    let pico = true;
    for (let j = k - 3; j <= k + 3; j++) if (j !== k && ok(j) && nivel[j] > nivel[k]) pico = false;
    if (!pico || (ok(k - 1) && nivel[k - 1] === nivel[k])) continue;
    let a = k, b = k;
    while (ok(a - 1) && nivel[a - 1] >= nivel[k] - margen) a--;
    while (ok(b + 1) && nivel[b + 1] >= nivel[k] - margen) b++;
    a = Math.max(a, i0);
    b = Math.min(b, i1);
    if (a > b) continue;
    const olas = ola.slice(a, b + 1).filter(Number.isFinite);
    const max = olas.length ? Math.max(...olas) : -Infinity;
    if (max < u) continue;
    if (!mejor || max > mejor.ola) mejor = { a, b, ola: max, pleamar: k, nivel: nivel[k] };
  }
  return mejor;
}

// Texto de la ventana: «dom 10–13 h» (horas locales de inicio y fin; si
// pasa de medianoche, «sáb 23–1 h», con el día del inicio).
export function textoVentana(horas, a, b, tz) {
  const ha = horaLocal(horas[a], tz, "es");
  const hb = horaLocal(horas[b], tz, "es");
  const dia = ha.corto.split(" ")[0];
  const h = (x) => String(+x.hora.slice(0, 2));
  return a === b ? `${dia} ${h(ha)} h` : `${dia} ${h(ha)}–${h(hb)} h`;
}

// Tramos del vídeo (s): gancho, olas mar adentro y boyas, hora peligrosa en
// toda la costa, acercamiento, hora peligrosa en el golfo, final y cierre.
export const TRAMOS_COSTA = { gancho: 3, boyas: 7.5, norte: 10.5, zoom: 12, golfo: 15.5, final: 17.5, cierre: 2 };

export function guionCosta(cifras, zona, opciones = {}) {
  const tz = zonaHoraria(zona);
  const todas = cifras.horas_todas;
  const pub = opciones.publicacion ? opciones.publicacion.getTime() : null;
  const t = (h) => new Date(`${h.slice(0, 16)}:00Z`).getTime();
  const desde = pub == null ? 0 : todas.findIndex((h) => t(h) >= pub);
  if (desde < 0) return null;
  const hasta = Math.min(todas.length - 1, desde + (cifras.horas_video || 32));
  if (hasta - desde < 12) return null;
  const u = umbral(zona);
  const ciudades = cifras.ciudades.map((c) => {
    const p = horaPeligrosa(c, desde, hasta, { umbral: u, margen: cifras.margen_pleamar ?? 0.35 });
    return { nombre: c.nombre, lon: c.lon, lat: c.lat, vista: c.vista, etiqueta: c.etiqueta,
      peligro: p ? { a: p.a - desde, b: p.b - desde, ola: p.ola, nivel: p.nivel, texto: textoVentana(todas, p.a, p.b, tz), olaTexto: metros(p.ola, "es") } : null };
  });
  const conPeligro = ciudades.filter((c) => c.peligro);
  // Sin ninguna ciudad con ola grande en pleamar no hay reel (salvo ensayo).
  if (!conPeligro.length && !opciones.ignorarDisparador) return null;
  const maxVista = cifras.max_vista.slice(desde, hasta + 1);
  const tope = Math.max(...maxVista);
  if (!(tope >= u) && !opciones.ignorarDisparador) return null;
  const n = hasta - desde + 1;
  // Reloj (segundo del vídeo → hora de la previsión, fraccionaria), siempre
  // hacia delante: cada tramo de «hora peligrosa» recorre la de sus ciudades
  // (costa norte y golfo; la del norte, hasta que empieza la del golfo, que
  // es el final); entre medias, el reloj corre más deprisa.
  const T = TRAMOS_COSTA;
  const grupo = (vista, def) => {
    const cs = conPeligro.filter((c) => c.vista === vista);
    return cs.length ? [Math.min(...cs.map((c) => c.peligro.a)), Math.max(...cs.map((c) => c.peligro.b))] : def;
  };
  const mitad = Math.round(n / 2);
  const [aN, bN] = grupo("norte", [mitad - 3, mitad - 1]);
  const [aG, bG] = grupo("golfo", [mitad, mitad + 2]);
  const reloj = [[0, 0], [T.gancho, Math.max(1, (aN - 1) * 0.35)], [T.boyas, aN - 1], [T.norte, Math.min(bN + 1, aG - 1)], [T.zoom, aG - 1], [T.golfo, bG + 1], [T.final, n - 1]]
    .map(([s, h]) => [s, Math.min(n - 1, Math.max(0, h))]);
  for (let i = 1; i < reloj.length; i++) reloj[i][1] = Math.max(reloj[i][1], reloj[i - 1][1]);
  const golfo = conPeligro.filter((c) => c.vista === "golfo");
  const pico = cifras.pico;
  return {
    formato: "temporal",
    modo: "costa",
    zona: zona.id,
    idioma: "es",
    gancho: "costa",
    paleta: "temporal",
    unidad: "m",
    escala: cifras.escala,
    ventana: { desde: todas[desde], hasta: todas[hasta], dias: n },
    relojTexto: todas.slice(desde, hasta + 1).map((h) => horaLocal(h, tz, "es").corto),
    maxVista,
    reloj,
    tramos: T,
    pregunta: "¿Cuándo pega más fuerte el temporal en tu costa?",
    cifraGancho: `Olas de hasta ${metros(tope, "es")}`,
    textos: { olasMar: "Olas mar adentro", peligro: "HORA PELIGROSA", peligroSub: "ola grande + marea alta", golfoSub: "Golfo de Bizkaia · ola grande + marea alta" },
    ciudades,
    boyas: cifras.boyas,
    zoom: cifras.zoom,
    cierreSegundos: T.cierre,
    cierre: { arriba: "Así creemos que va a llegar el temporal", grande: CIERRE_COSTA, web: "costaviva.org", pie: "Mándaselo a quien pesca contigo" },
    creditos: [`Previsión: ${COPERNICUS}`, `doi.org/${cifras.doi} · doi.org/${cifras.nivel_doi} · Costa: GEBCO`],
    datos: { tope, desde: horaLocal(todas[desde], tz, "es"), hasta: horaLocal(todas[hasta], tz, "es"), golfo: golfo.map((c) => c.nombre), pico },
  };
}

function pieCosta(gu, zona, cifras, { campana, red }) {
  const d = gu.datos;
  const enlace = `costaviva.org/empieza?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const lista = gu.ciudades.filter((c) => c.peligro).map((c) => `· ${c.nombre}: ${c.peligro.texto} (olas de ${c.peligro.olaTexto} frente a la costa)`);
  const tags = ["#temporal", "#oleaje", "#euskadi", "#cantabria", "#galicia", "#asturias", "#cantabrico", "#pesca", "#costaviva"];
  return [
    "Así creemos que va a llegar el temporal 🌊",
    `${gu.pregunta} Es nuestra previsión, hora a hora, con el modelo de oleaje IBI de Copernicus Marine, del ${d.desde.corto} al ${d.hasta.corto}. Mar adentro, olas de hasta ${num(d.tope, "es")} m de altura significativa.`,
    "Lo más peligroso no es solo el tamaño de la ola: es cuando coincide con la marea alta. Hora peligrosa prevista (ola grande + pleamar):",
    lista.join("\n"),
    "La altura significativa es la media del tercio de olas más altas: alguna ola suelta será bastante mayor. Es una previsión: puede cambiar. Consulta los avisos oficiales de AEMET.",
    CIERRE_COSTA,
    "Mándaselo a quien pesca contigo 🎣",
    `🔗 14 días gratis, sin tarjeta: ${enlace}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`,
    `Datos: ${COPERNICUS} (doi.org/${cifras.doi}; nivel del mar, doi.org/${cifras.nivel_doi}). Costa: ${GEBCO}.`,
    [...new Set(tags)].join(" "),
  ].filter(Boolean).join("\n\n");
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  if (gu.modo === "costa") return pieCosta(gu, zona, cifras, { campana, red });
  if (gu.idioma === "pt") return piePt(gu, zona, cifras, { campana, red });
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

// Texto en portugués europeo (2026-12-19). Nunca «dados reais» de la
// previsión: la línea 📊 habla de los datos de la web (boias, marés…).
// No hay /pt/empieza: el alta en portugués es /empieza?lang=pt. La línea 📊
// va ya en el 2.º párrafo (se sube a mano; conMasDatos no la duplica).
function piePt(gu, zona, cifras, { campana, red }) {
  const d = gu.datos;
  const enlace = `costaviva.org/empieza?lang=pt&utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const modelo = cifras.modelo === "IBI" ? "modelo de ondulação IBI" : "modelo global de ondulação";
  const tags = [...(zona.hashtags || []).filter((h) => h !== "#pescaportugal"), "#ondas", "#temporal", "#pesca", "#costaviva"];
  return [
    `${gu.pregunta} 🌊 Pico de ${num(d.valor, "pt")} m ${frentePt(d.pueblo)}, ${d.local.dia} por volta das ${d.local.hora}.`,
    LINEA_MAS_DATOS.pt,
    `É a previsão oficial de ondulação, hora a hora, do ${modelo} do Copernicus Marine (UE), de ${d.desde.corto} a ${d.hasta.corto} (hora de Portugal continental). Ao largo, ondas de até ${num(d.max_mar_adentro, "pt")} m de altura significativa.`,
    "A altura significativa é a média do terço das ondas mais altas: algumas ondas isoladas serão bem maiores. É uma previsão e pode mudar: consulte os avisos oficiais do IPMA antes de sair.",
    CIERRE_PT,
    "Envie isto a quem pesca consigo 🎣",
    `🔗 Veja quando o mar está bom no seu pesqueiro · 14 dias grátis, sem cartão: ${enlace}${red === "instagram" ? " (ou no link da bio)" : ""}`,
    `Previsão: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}.`,
    [...new Set(tags)].join(" "),
  ].join("\n\n");
}

export function porque(gu, cifras) {
  if (gu.modo === "costa") {
    return [
      `Previsión: ${cifras.dataset} (ola) y ${cifras.nivel_dataset} (nivel del mar, con la marea), de ${gu.ventana.desde} a ${gu.ventana.hasta} UTC. Ola más alta a la vista: ${num(gu.datos.tope, "es")} m.`,
      `Hora peligrosa (ola ≥ ${num(umbral({ producto: "atl" }), "es")} m a ≤ ${cifras.km_ola ?? 5} km de la ciudad con el nivel a ≤ ${num(cifras.margen_pleamar ?? 0.35, "es", 2)} m de la pleamar): ${gu.ciudades.map((c) => `${c.nombre} ${c.peligro ? `${c.peligro.texto}, ${c.peligro.olaTexto}, pleamar ${num(c.peligro.nivel, "es", 2)} m` : "ninguna"}`).join("; ")}.`,
    ];
  }
  const p = cifras.pico;
  return [
    `Previsión: ${cifras.dataset}, de ${cifras.horas[0]} a ${cifras.horas.at(-1)} UTC (cada ${cifras.paso_horas} h). Pico en la franja de costa: ${num(p.valor, "es")} m a las ${p.hora} UTC, celda a ${num(p.km, "es")} km de ${p.pueblo}. Mar adentro, ${num(cifras.max_mar_adentro, "es")} m.`,
  ];
}

export default {
  id: "temporal",
  porque,
  nombre: { es: "temporal", en: "storm swell", pt: "temporal" },
  // `soloAMano` (costa-norte): solo si se pide la zona (robot.mjs y aprendizaje.mjs).
  zonas: (z) => (z.formatos || ["sst", "temporal"]).includes("temporal"),
  // Solo cuando la previsión trae temporal: el robot mira todas las zonas del
  // mercado antes de elegir y, si alguna pasa el umbral, va primero.
  disparador: true,
  antelacionDias: 1,
  guion,
  pie,
  scripts: { descargar: "temporal/descargar.py", analizar: "temporal/analizar.py", render: "temporal/render.py" },
};
