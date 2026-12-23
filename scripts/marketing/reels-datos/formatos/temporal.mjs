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
//
// «Después de la tormenta, el miércoles es día de lubina» (2026-12-20, v2; zona `costa-norte-lubina`,
// solo a mano): después del temporal, la ola prevista bajando en la costa que
// lo sufrió, la turbidez MEDIDA por satélite junto a los ríos y los pueblos
// que se encienden al amanecer o al atardecer del primer día bueno.
// `guionLubina`, al final.
//
// «La ola de la previsión no es la que rompe en tu orilla» (2026-12-20, zona
// `costa-norte-fondo`, solo a mano): un vídeo propio del temporal (Armintza,
// 20/12) con la ola que daba la previsión mar adentro en ese momento, y el
// mar de fondo de periodo largo del día de publicación. `guionFondo`.
import { num, horaLocal, metros } from "../formato.mjs";
import { cierre, CIERRE_CTA } from "./textos.mjs";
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
  if (cifras?.modo === "lubina") return guionLubina(cifras, zona, opciones);
  if (cifras?.modo === "fondo") return guionFondo(cifras, zona, opciones);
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
  if (gu.modo === "lubina") return pieLubina(gu, zona, cifras, { campana, red });
  if (gu.modo === "fondo") return pieFondo(gu, zona, cifras, { campana, red });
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
  if (gu.modo === "lubina") return porqueLubina(gu, cifras);
  if (gu.modo === "fondo") return porqueFondo(gu, cifras);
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

// ── «El miércoles es día de lubina» (2026-12-20) ────────────────────────────
// Salida y puesta del sol (ecuación del amanecer de la NOAA, ±1-2 min; con
// el borde del sol y la refracción, −0,833°). Devuelve ms UTC.
export function sol(lat, lon, fecha) {
  const rad = Math.PI / 180;
  const [y, m, d] = fecha.split("-").map(Number);
  const n = Math.round(Date.UTC(y, m - 1, d, 12) / 864e5 + 2440587.5 - 2451545.0);
  const j = n - lon / 360;
  const M = (357.5291 + 0.98560028 * j) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + C + 180 + 102.9372) % 360;
  const tr = 2451545.0 + j + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
  const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
  const w = Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec))) / rad;
  const ms = (jd) => (jd - 2440587.5) * 864e5;
  return { salida: ms(tr - w / 360), puesta: ms(tr + w / 360) };
}

// Tramos del vídeo (s). v2 (2026-12-20, Mikel tras ver la v1: «no dice nada»,
// «no da tiempo a ver los datos», «haría zoom en alguno»): UN mensaje, con
// tiempo para leer (≥ 0,3 s por palabra). v4 (2026-12-20, lo que le dijo un
// amigo pescador a Mikel): el agua turbia en TODA la costa norte, cuánto sube
// el índice de la lubina con el agua algo turbia («de X a Y») y a qué otras
// especies les va bien o mal; música de salir a pescar.
//   0 - video     el vídeo propio de Plentzia (2 s) con la frase entera desde
//                 el fotograma 0 (sigue en la banda hasta `gancho`).
//   gancho-porque «La mar baja y el agua sale turbia: la lubina entra a comer»
//                 sobre la costa norte entera (una imagen del satélite) con las
//                 bocas de río; de `costa` a `zoom`, la cámara baja a UNA boca.
//   porque-rio    la boca del río: «AGUA TURBIA» / «agua limpia», «Ahí busca
//                 la lubina».
//   rio-especies  el índice de pesca de Costaviva en un spot real, agua limpia
//                 → algo turbia, por especie (lubina, sargo ⬆; dorada =; caballa ⬇).
//   especies-final el día bueno: dos pueblos en una tarjeta, ola mar adentro.
//   final         cierre de 2 s.
export const TRAMOS_LUBINA = { video: 2, gancho: 3, costa: 5.4, zoom: 6.2, porque: 6.9, rio: 9.3, especies: 18.1, final: 23, cierre: 2 };
const DIAS_LARGOS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaDe = (f) => new Date(`${f}T12:00:00Z`);
const diaLargo = (f) => DIAS_LARGOS[fechaDe(f).getUTCDay()];
// «16–18 dic» / «30 nov – 2 dic» / «18 dic».
export function rangoFechas(a, b) {
  const [, ma, da] = a.split("-").map(Number);
  const [, mb, db] = b.split("-").map(Number);
  if (a === b) return `${db} ${MESES_CORTOS[mb - 1]}`;
  return ma === mb ? `${da}–${db} ${MESES_CORTOS[mb - 1]}` : `${da} ${MESES_CORTOS[ma - 1]} – ${db} ${MESES_CORTOS[mb - 1]}`;
}

// Ventanas del amanecer y del atardecer de una ciudad un día (local): las
// horas a ≤ 1 h de la salida o la puesta del sol. Buena = ola media ≤ calma y
// más baja que `bajando` horas antes (la mar sigue bajando).
export function ventanasDia(c, horas, fecha, { calma, bajando, desde = 0 }) {
  const t = horas.map((h) => new Date(`${h.slice(0, 16)}:00Z`).getTime());
  const s = sol(c.lat, c.lon, fecha);
  return [["amanecer", s.salida], ["atardecer", s.puesta]].map(([momento, ms]) => {
    const idx = t.map((x, i) => (Math.abs(x - ms) <= 3600e3 ? i : -1)).filter((i) => i >= desde);
    if (!idx.length) return { momento, sol: ms, idx, buena: false, ola: null };
    const olas = idx.map((i) => c.ola[i]).filter(Number.isFinite);
    const ola = olas.length ? olas.reduce((a, b) => a + b, 0) / olas.length : null;
    const antes = c.ola[idx[0] - bajando];
    // Con el número que se enseña (un decimal): «baja de 3,0 m» nunca enseña 3,0.
    const buena = ola != null && Math.round(ola * 10) / 10 < calma && Number.isFinite(antes) && ola < antes;
    return { momento, sol: ms, idx, buena, ola: ola == null ? null : Math.round(ola * 100) / 100, antes: Number.isFinite(antes) ? antes : null };
  });
}

// El primer día (desde la publicación) en que al menos `minimo` de las
// ciudades tienen una ventana buena (amanecer o atardecer), o null.
export function diaBueno(cifras, desde, tz, { minimo = 0.6, maxDias = 4 } = {}) {
  const horas = cifras.horas_todas;
  const fechas = [...new Set(horas.slice(desde).map((h) => horaLocal(h, tz, "es").fecha))].slice(0, maxDias + 1);
  for (const fecha of fechas) {
    const por = cifras.ciudades.map((c) => ({ c, v: ventanasDia(c, horas, fecha, { calma: cifras.calma, bajando: cifras.horas_bajando, desde }) }));
    // Un día solo cuenta si sus dos ventanas caen en la previsión y después de publicar.
    if (por.some((x) => x.v.some((w) => !w.idx.length))) continue;
    const buenas = por.filter((x) => x.v.some((w) => w.buena));
    if (buenas.length >= Math.ceil(minimo * por.length)) return { fecha, por };
  }
  return null;
}

// Tras el día bueno: ¿vuelve a subir la ola con mar de fondo de periodo
// largo? El día siguiente: ola máxima, periodo de pico típico (mediana de las
// ciudades de su máximo diurno) y si sube ≥ 0,4 m sobre el mínimo del día bueno.
export function retorno(cifras, fecha, tz) {
  const horas = cifras.horas_todas;
  const sig = new Date(fechaDe(fecha).getTime() + 864e5).toISOString().slice(0, 10);
  const idx = horas.map((h, i) => (horaLocal(h, tz, "es").fecha === sig && +horaLocal(h, tz, "es").hora.slice(0, 2) >= 8 && +horaLocal(h, tz, "es").hora.slice(0, 2) <= 19 ? i : -1)).filter((i) => i >= 0);
  const hoy = horas.map((h, i) => (horaLocal(h, tz, "es").fecha === fecha ? i : -1)).filter((i) => i >= 0);
  if (!idx.length || !hoy.length) return null;
  const sube = cifras.ciudades.map((c) => Math.max(...idx.map((i) => c.ola[i])) - Math.min(...hoy.map((i) => c.ola[i])));
  const per = cifras.ciudades.map((c) => Math.max(...idx.map((i) => c.periodo?.[i] ?? -Infinity))).filter(Number.isFinite).sort((a, b) => a - b);
  const olaMax = Math.max(...cifras.ciudades.map((c) => Math.max(...idx.map((i) => c.ola[i]))));
  return { fecha: sig, dia: diaLargo(sig), sube: Math.max(...sube) >= 0.4, olaMax: Math.round(olaMax * 10) / 10,
    periodo: per.length ? Math.round(per[Math.floor((per.length - 1) / 2)]) : null };
}

// Los pueblos del día bueno: hasta 2 (`tarjetas` de la config: grupos; de cada
// grupo, el primero con su ventana buena), cada uno con su mejor ventana (la
// ola más baja; al atardecer si las dos son buenas e iguales).
export function tarjetasLubina(por, grupos, max = 2) {
  const lista = grupos?.length ? grupos : por.map(({ c }) => [c.nombre]);
  const out = [];
  for (const grupo of lista) {
    for (const nombre of grupo) {
      const x = por.find(({ c }) => c.nombre === nombre);
      const buenas = x ? x.v.filter((w) => w.buena) : [];
      if (!buenas.length) continue;
      const w = buenas.sort((a, b) => a.ola - b.ola || (a.momento === "atardecer" ? -1 : 1))[0];
      out.push({ c: x.c, w });
      break;
    }
    if (out.length === max) break;
  }
  return out;
}

// Especies del cartel del índice, en este orden (v5, Mikel: sin calamar ni sepia); flecha = lo que mueve el
// agua algo turbia frente a la limpia en el índice de Costaviva.
const ESPECIES_INDICE = [["lubina", "Lubina"], ["sargo", "Sargo"], ["dorada", "Dorada"], ["caballa", "Caballa"]];
export function filasIndice(it) {
  return ESPECIES_INDICE.filter(([id]) => it?.indices?.[id]).map(([id, nombre]) => {
    const x = it.indices[id];
    const limpia = x["no turbia"], turbia = x["turbia"], muy = x["muy turbia"];
    return { id, nombre, limpia, turbia, muy, flecha: turbia > limpia ? "sube" : turbia < limpia ? "baja" : "igual" };
  });
}

// «Muy turbia: todas bajan» solo si bajan todas frente al agua algo turbia;
// si no, las que bajan (una especie sin regla de turbidez no cambia).
const enumeraY = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}` : xs[0]);
export function textoMuyTurbia(filas) {
  const bajan = filas.filter((x) => x.muy < x.turbia).map((x) => x.nombre.toLowerCase());
  if (bajan.length === filas.length) return "Muy turbia: todas bajan";
  const iguales = filas.filter((x) => x.muy === x.turbia).map((x) => x.nombre.toLowerCase());
  // Corto (tiempo de lectura): «Muy turbia: bajan; dorada, igual».
  if (bajan.length && bajan.length + iguales.length === filas.length) return `Muy turbia: bajan; ${enumeraY(iguales)}, igual`;
  return bajan.length ? `Muy turbia: bajan ${enumeraY(bajan)}` : "Muy turbia: no cambian";
}

export function guionLubina(cifras, zona, opciones = {}) {
  const tz = zonaHoraria(zona);
  const todas = cifras.horas_todas;
  const pub = opciones.publicacion ? opciones.publicacion.getTime() : null;
  const tt = (h) => new Date(`${h.slice(0, 16)}:00Z`).getTime();
  const desde = pub == null ? 0 : todas.findIndex((h) => tt(h) >= pub);
  if (desde < 0) return null;
  // Tiene que venir de un temporal: ola ≥ olaTemporal a la vista al publicar (o en las 12 h siguientes).
  const inicio = Math.max(...cifras.max_vista.slice(desde, desde + 13));
  if (!(inicio >= (cifras.ola_temporal ?? 4)) && !opciones.ignorarDisparador) return null;
  const sp = cifras.spm;
  if (!sp || !(sp.cobertura >= sp.cobertura_min)) return null;
  // Hace falta: la costa con bocas turbias y una boca clara el MISMO día del satélite, el vídeo propio y el índice.
  const rio = sp.rio;
  const costa = sp.costa;
  if (!rio || !costa || rio.fecha !== costa.fecha || !cifras.clip) return null;
  const bueno = diaBueno(cifras, desde, tz);
  if (!bueno) return null;
  const { fecha, por } = bueno;
  const it = cifras.indice_turbidez;
  const filas = filasIndice(it);
  // El índice tiene que ser del día bueno y la lubina tiene que subir con el agua algo turbia.
  if (!it || !it.hora?.startsWith(fecha) || filas[0]?.id !== "lubina" || filas[0].flecha !== "sube") return null;
  const dia = diaLargo(fecha);
  const nDia = +fecha.slice(8, 10);
  const tarjetas = tarjetasLubina(por, cifras.tarjetas);
  if (!tarjetas.length) return null;
  const T = { ...TRAMOS_LUBINA };
  const ventanas = por.flatMap(({ c, v }) => v.filter((w) => w.buena).map((w) => ({ c, w })));
  const pm = por.flatMap(({ v }) => v).filter((w) => w.momento === "atardecer").flatMap((w) => w.idx);
  const fin = Math.min(todas.length - 1, Math.max(...pm, ...tarjetas.flatMap((x) => x.w.idx)) + 1);
  const n = fin - desde + 1;
  const r = (i) => i - desde;
  const hora = (ms) => horaLocal(new Date(ms).toISOString().slice(0, 16), tz, "es").hora.replace(/^0/, "");
  // El mapa del día bueno, quieto en una hora (sin números que cambian): la de la ventana del primer pueblo.
  const w0 = tarjetas[0].w;
  const hTarjetas = r(w0.idx[Math.floor((w0.idx.length - 1) / 2)]);
  const reloj = [[0, hTarjetas], [T.final, hTarjetas]];
  const fechaSat = rangoFechas(costa.fecha, costa.fecha);
  const antesTemporal = Boolean(cifras.pico?.hora) && costa.fecha < cifras.pico.hora.slice(0, 10);
  const ret = retorno(cifras, fecha, tz);
  const pregunta = `Después de la tormenta, el ${dia} es día de lubina`;
  const clip = cifras.clip;
  const [, mc, dc] = clip.fecha.split("-").map(Number);
  const momentos = [...new Set(tarjetas.map((x) => x.w.momento))];
  const horaIndice = it.hora.slice(11, 16).replace(/^0/, "");
  return {
    formato: "temporal",
    modo: "lubina",
    version: 4,
    zona: zona.id,
    idioma: "es",
    gancho: "lubina",
    paleta: "temporal",
    unidad: "m",
    escala: cifras.escala,
    ventana: { desde: todas[desde], hasta: todas[fin], dias: n },
    relojTexto: todas.slice(desde, fin + 1).map((h) => horaLocal(h, tz, "es").corto),
    maxVista: cifras.max_vista.slice(desde, fin + 1),
    reloj,
    tramos: T,
    pregunta,
    // El vídeo propio del gancho (observación: sin sello, solo «Vídeo: lugar, fecha»).
    clip: { ruta: clip.ruta, recorte: clip.recorte, inicio: clip.inicio ?? 0, etiqueta: `Vídeo: ${clip.lugar}, ${dc} ${MESES_CORTOS[mc - 1]}` },
    textos: {
      porque: ["La mar baja y el agua sale turbia:", "la lubina entra a comer"],
      rio: `Río ${rio.nombre}${rio.pueblo ? `, en ${rio.pueblo}` : ""}`,
      rioSub: "Ahí busca la lubina",
      turbia: "AGUA TURBIA",
      limpia: "agua limpia",
      turbiaFecha: `Satélite · ${fechaSat}${antesTemporal ? ", antes del pico del temporal" : ""}`,
      leyendaSpm: ["agua limpia", "agua turbia"],
      especies: ["Ni limpia ni chocolate:", "algo turbia es el agua de la lubina"],
      indiceTitulo: `Índice · ${it.nombre}, ${dia} ${horaIndice}`,
      indicePie: `Índice de pesca de Costaviva (0-100) con la previsión del ${diaLargo(it.calculado.slice(0, 10))} ${+it.calculado.slice(8, 10)}: no es una garantía de captura.`,
      indiceColumnas: ["agua limpia", "algo turbia"],
      muyTurbia: textoMuyTurbia(filas),
      dia: `${dia.toUpperCase()} ${nDia}`,
      diaSub: "¡Es el momento, aprovéchalo!",
      diaPie: `mar adentro, al ${momentos.length === 1 ? momentos[0] : "amanecer o atardecer"}`,
    },
    costa: { fecha: costa.fecha, indice: costa.indice, rios: costa.rios },
    rio: { nombre: rio.nombre, pueblo: rio.pueblo, lon: rio.lon, lat: rio.lat, fecha: rio.fecha, indice: rio.indice, caja: rio.caja, tomada: rio.tomada, limpia: rio.limpia, mar_adentro: rio.mar_adentro },
    indice: { spot: it.spot, nombre: it.nombre, rio: it.rio, hora: it.hora, calculado: it.calculado, filas },
    tarjetas: tarjetas.map(({ c, w }) => ({ nombre: c.nombre, lon: c.lon, lat: c.lat, momento: w.momento, hora: hora(w.sol), ola: w.ola,
      olaTexto: metros(w.ola, "es") })),
    // Para el texto (todas las ventanas buenas).
    ciudades: por.map(({ c, v }) => ({ nombre: c.nombre, ventanas: v.filter((w) => w.buena).map((w) => ({ momento: w.momento, a: r(w.idx[0]), b: r(w.idx.at(-1)), ola: w.ola, olaTexto: metros(w.ola, "es"), hora: hora(w.sol) })) })),
    zoom: cifras.zoom,
    // log10 g/m³: de 0,06 (limpia) a 5 (turbia), para que las plumas de 1-5 g/m³ se vean.
    turbidez: { escala: [-1.2, 0.7] },
    portadaMs: 1000,
    // La turbidez es medida por satélite («DATOS REALES», arriba a la izquierda); las olas, previsión.
    // El vídeo propio y el cartel del índice (una cuenta de Costaviva), sin sello.
    selloTramos: [
      { desde: T.video, hasta: T.rio, tipo: "medido", fuente: "satelite" },
      { desde: T.especies, tipo: "prevision", fuente: "copernicus" },
    ],
    // Compartir en el momento fuerte, no en el cierre.
    compartir: { texto: "Mándaselo a quien pesca contigo", desde: 4.5, hasta: 7 },
    musica: "pesca",
    cierreSegundos: T.cierre,
    cierre: { arriba: `¿Sales el ${dia}? Luego dinos si hemos acertado`, grande: CIERRE_CTA.es.grande, web: "costaviva.org", pie: CIERRE_CTA.es.pie },
    creditos: [`Previsión: ${COPERNICUS}`, `doi.org/${cifras.doi} · Satélite: doi.org/${sp.doi} · Costa: GEBCO`],
    datos: { fecha, dia, nDia, inicio, fechaSat, antesTemporal, rio, costa, retorno: ret, desde: horaLocal(todas[desde], tz, "es"), clip: { lugar: clip.lugar, fecha: clip.fecha },
      encendidas: ventanas.map(({ c, w }) => `${c.nombre} ${w.momento} ${metros(w.ola, "es")}`) },
  };
}

function pieLubina(gu, zona, cifras, { campana, red }) {
  const d = gu.datos;
  const enlace = `costaviva.org/empieza?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const lista = gu.tarjetas.map((x) => `· ${x.nombre}: al ${x.momento} (${x.hora}), ${x.olaTexto} y bajando`);
  const otras = gu.ciudades.filter((c) => c.ventanas.length && !gu.tarjetas.some((x) => x.nombre === c.nombre))
    .map((c) => `${c.nombre} (${c.ventanas.map((w) => `${w.momento} ${w.olaTexto}`).join(", ")})`);
  const ret = d.retorno;
  const aviso = ret && ret.sube
    ? `⚠️ Ojo el ${ret.dia} ${+ret.fecha.slice(8, 10)}: vuelve a entrar mar de fondo de periodo largo${ret.periodo ? ` (unos ${ret.periodo} s)` : ""} y la ola sube otra vez, hasta ${num(ret.olaMax, "es")} m mar adentro. Con periodo largo llegan series mucho más grandes de lo que parece desde la orilla: no te pongas en rocas ni espigones expuestos. Es una previsión y puede cambiar: mira los avisos de AEMET antes de salir.`
    : "Es una previsión y puede cambiar: mira los avisos de AEMET antes de salir.";
  const tags = [...(zona.hashtags || []), "#pesca", "#costaviva"];
  const r = d.rio;
  const de = (e) => d.costa.rios.filter((x) => x.estado === e).map((x) => x.nombre);
  const turbias = de("turbia"), algo = de("algo"), limpias = de("limpia"), nubes = de("nubes");
  const [, mc, dc] = d.clip.fecha.split("-").map(Number);
  const ix = gu.indice;
  const f = Object.fromEntries(ix.filas.map((x) => [x.id, x]));
  const flecha = (x) => (x.flecha === "sube" ? "⬆" : x.flecha === "baja" ? "⬇" : "=");
  const filasTxt = ix.filas.map((x) => (x.flecha === "igual" ? `= ${x.nombre}: ${x.limpia}, igual` : `${flecha(x)} ${x.nombre}: de ${x.limpia} a ${x.turbia}`)).join("; ");
  const enumera = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}` : xs[0]);
  return [
    `${gu.pregunta} 🎣`,
    `Después del temporal, el ${d.dia} la mar baja. Al amanecer y al atardecer, con algo de espuma y el agua turbia junto a las desembocaduras, la lubina entra a comer.`,
    `Agua turbia en toda la costa norte: en una sola imagen del satélite de Copernicus Marine (${rangoFechas(d.costa.fecha, d.costa.fecha)}${d.antesTemporal ? ", antes del pico del temporal" : ""}), de Galicia a Euskadi, el agua salía turbia o algo turbia en la boca de ${turbias.length + algo.length} de ${turbias.length + algo.length + limpias.length} ríos: turbia en ${enumera(turbias)}${algo.length ? `; algo turbia en ${enumera(algo)}` : ""}${limpias.length ? `; limpia en ${enumera(limpias)}` : ""}${nubes.length ? `; en ${enumera(nubes)} las nubes no dejaron ver el mar` : ""}. En la boca del ${r.nombre}${r.pueblo ? `, en ${r.pueblo}` : ""}, hasta ${Math.floor(r.tomada.spm / Math.max(r.mar_adentro ?? r.limpia.spm, 0.01))} veces más turbia que mar adentro. Ahí busca la lubina.`,
    `Ni limpia ni chocolate: algo turbia es el agua de la lubina. En el índice de pesca de Costaviva para ${ix.nombre} el ${d.dia} a las ${ix.hora.slice(11, 16).replace(/^0/, "")}, con el agua algo turbia en vez de limpia: ${filasTxt}. ${ix.filas.every((x) => x.muy < x.turbia) ? "Con el agua muy turbia bajan todas" : `Con el agua muy turbia bajan ${enumera(ix.filas.filter((x) => x.muy < x.turbia).map((x) => x.nombre.toLowerCase()))}${ix.filas.some((x) => x.muy === x.turbia) ? `; ${enumera(ix.filas.filter((x) => x.muy === x.turbia).map((x) => `la ${x.nombre.toLowerCase()}`))}, igual` : ""}`} (la lubina, a ${f.lubina.muy}). Es nuestro índice (de 0 a 100) con la previsión del ${diaLargo(ix.calculado.slice(0, 10))} ${+ix.calculado.slice(8, 10)}, no una garantía de captura.`,
    `El ${d.dia} ${d.nDia}, previsión oficial de oleaje (modelo IBI de Copernicus Marine), altura significativa mar adentro (en la orilla rompe distinto), con la mar aún bajando:`,
    lista.join("\n") + (otras.length ? `\n· Y también: ${otras.join("; ")}` : ""),
    "Es el momento: aprovéchalo.",
    aviso,
    "Mándaselo a quien pesca contigo 🎣",
    `🔗 Mira cuándo hay buena mar en tu spot · 14 días gratis, sin tarjeta: ${enlace}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`,
    `Vídeo propio: ${d.clip.lugar}, ${dc} ${MESES_CORTOS[mc - 1]}. Previsión: ${COPERNICUS} (doi.org/${cifras.doi}). Turbidez: ${COPERNICUS} (doi.org/${cifras.spm.doi}). Costa: ${GEBCO}.`,
    [...new Set(tags)].join(" "),
    `¿Sales el ${d.dia}? Luego dinos si hemos acertado 🎣`,
  ].join("\n\n");
}

function porqueLubina(gu, cifras) {
  const d = gu.datos;
  const r = d.rio;
  const ix = gu.indice;
  return [
    `Previsión: ${cifras.dataset} (ola y periodo de pico), de ${gu.ventana.desde} a ${gu.ventana.hasta} UTC. Ola a la vista al publicar: ${num(d.inicio, "es")} m (umbral de temporal ${num(cifras.ola_temporal, "es")} m).`,
    `Día bueno = el primero en que al menos el 60 % de las ciudades tiene el amanecer o el atardecer con la ola (a ≤ ${cifras.km_ola} km) ≤ ${num(cifras.calma, "es")} m y más baja que ${cifras.horas_bajando} h antes: ${d.dia} ${d.fecha}. Encendidas: ${d.encendidas.join("; ")}. En el vídeo: ${gu.tarjetas.map((x) => `${x.nombre} ${x.momento} ${x.olaTexto}`).join("; ")}.`,
    `Turbidez medida: ${cifras.spm.dataset} (SPM), una sola imagen: ${d.costa.fecha}, el día con más bocas turbias (≥ ${num(cifras.spm.umbral, "es")} g/m³ a ≤ ${cifras.spm.km_rio} km) o algo turbias (≥ 1 g/m³; mar adentro ~0,1): ${d.costa.rios.map((x) => `${x.nombre} ${x.spm == null ? "nubes" : `${num(x.spm, "es")} g/m³`}`).join(", ")}. Boca del acercamiento: ${r.nombre}${r.pueblo ? ` (${r.pueblo})` : ""}, ${r.celdas} celdas turbias a ≤ 10 km, mar del encuadre sin nubes ${Math.round(r.cobertura * 100)} %; agua turbia ${num(r.tomada.spm, "es")} g/m³, mar adentro (mediana) ${num(r.mar_adentro ?? r.limpia.spm, "es", 2)} g/m³.`,
    `Índice por turbidez: el de la ficha del spot en la app (${ix.nombre}, spot «${ix.spot}», río ${ix.rio}), ${ix.hora} hora local, desde costa, calculado el ${ix.calculado} con /prevision y /meteo de costaviva.org, fondo y batimetría del spot y la misma cuenta que la app (assets/js/ventana-actividad.js, calcularVentana, especies.json; temporal/indice-turbidez.mjs). Solo cambia contexto.turbidez: ${ix.filas.map((x) => `${x.nombre} ${x.limpia} (no turbia) / ${x.turbia} (turbia) / ${x.muy} (muy turbia)`).join("; ")}. Regla de turbidez de cada especie: heurística experta de especies.json. Es el índice de Costaviva, no una garantía de captura; con la previsión de otro día cambia.`,
    d.retorno ? `Día siguiente (${d.retorno.fecha}): ola hasta ${num(d.retorno.olaMax, "es")} m, periodo de pico típico ${d.retorno.periodo} s, ${d.retorno.sube ? "sube" : "no sube"}.` : "Día siguiente: sin datos.",
  ];
}
// --- «La ola de la previsión no es la que rompe en tu orilla» (2026-12-20) ---
// Tramos (s): gancho con el vídeo propio y la ola prevista mar adentro en ese
// momento → «aquí rompían unos 2–3 m» → fundido al mapa → el mar de fondo del
// día de publicación (ola y periodo por ciudad) → aviso → cierre de 2 s.
export const TRAMOS_FONDO = { gancho: 3.8, video: 7.5, mapa: 8.3, aviso: 15.5, final: 19, cierre: 2 };
// Con un tercer sitio (2026-12-23: la foto de Bakio, ~2 s tras Armintza, sin
// cifra de ola): `rompia` = fin de Armintza; el resto se corre 2 s.
export const TRAMOS_FONDO_3 = { gancho: 3.8, rompia: 7.5, video: 9.5, mapa: 10.3, aviso: 17.5, final: 21, cierre: 2 };
// Hasta dónde se mira el día (hora local): de 7 a 21 h.
const HORAS_DIA = [7, 21];

// Mar de fondo del día `fecha` (local) por ciudad: ola más alta de 7 a 21 h y
// periodo de pico más largo; `largo` = periodo ≥ periodoLargo con ola ≥ olaMin.
export function marDeFondo(cifras, fecha, tz) {
  const horas = cifras.horas_todas;
  const idx = horas.map((h, i) => {
    const l = horaLocal(h, tz, "es");
    const hh = +l.hora.slice(0, 2);
    return l.fecha === fecha && hh >= HORAS_DIA[0] && hh <= HORAS_DIA[1] ? i : -1;
  }).filter((i) => i >= 0);
  if (idx.length < 8) return null;
  const ciudades = cifras.ciudades.map((c) => {
    const ola = Math.max(...idx.map((i) => c.ola[i]));
    const periodo = Math.max(...idx.map((i) => c.periodo?.[i] ?? -Infinity));
    return { nombre: c.nombre, ola: Math.round(ola * 10) / 10, periodo: Number.isFinite(periodo) ? Math.round(periodo) : null,
      largo: periodo >= (cifras.periodo_largo ?? 16) && ola >= (cifras.ola_min ?? 2.5) };
  });
  const periodos = ciudades.map((c) => c.periodo).filter(Number.isFinite).sort((a, b) => a - b);
  return { fecha, idx, ciudades, n: ciudades.filter((c) => c.largo).length,
    olaMax: Math.max(...ciudades.map((c) => c.ola)), periodo: periodos.length ? periodos[Math.floor((periodos.length - 1) / 2)] : null,
    periodoMax: periodos.length ? periodos.at(-1) : null };
}

export function guionFondo(cifras, zona, opciones = {}) {
  const tz = zonaHoraria(zona);
  const todas = cifras.horas_todas;
  const ob = cifras.observacion;
  if (!ob?.modelo?.ola) return null;
  const pubIso = (opciones.publicacion || new Date(`${todas[0]}:00Z`)).toISOString().slice(0, 16);
  const fecha = horaLocal(pubIso, tz, "es").fecha;
  const fondo = marDeFondo(cifras, fecha, tz);
  if (!fondo) return null;
  // Tiene que haber mar de fondo de verdad ese día: periodo largo en al menos la mitad de las ciudades.
  if (fondo.n < Math.ceil(cifras.ciudades.length / 2) && !opciones.ignorarDisparador) return null;
  // Ventana del mapa: desde las 12 h de la víspera (la calma) hasta las 21 h del día.
  const vispera = new Date(fechaDe(fecha).getTime() - 864e5).toISOString().slice(0, 10);
  let desde = todas.findIndex((h) => { const l = horaLocal(h, tz, "es"); return l.fecha === vispera && +l.hora.slice(0, 2) >= 12; });
  if (desde < 0) desde = 0;
  const fin = fondo.idx.at(-1);
  const n = fin - desde + 1;
  const iVisp = todas.map((h, i) => (horaLocal(h, tz, "es").fecha === vispera && i >= desde ? i : -1)).filter((i) => i >= 0);
  const calma = iVisp.length ? Math.round(Math.min(...iVisp.map((i) => cifras.max_vista[i])) * 10) / 10 : null;
  const tercero = ob.clips.length >= 3 ? ob.clips[2] : null;
  const T = tercero ? TRAMOS_FONDO_3 : TRAMOS_FONDO;
  // Dónde empieza y acaba cada sitio: el último llega hasta el fundido al mapa.
  const cortes = tercero ? [0, T.gancho, T.rompia, T.mapa] : ob.clips.length > 1 ? [0, T.gancho, T.mapa] : [0, T.mapa];
  const nDia = +fecha.slice(8, 10);
  const dia = diaLargo(fecha);
  const diaOb = diaLargo(ob.fecha);
  const nOb = +ob.fecha.slice(8, 10);
  const mesOb = MESES_CORTOS[+ob.fecha.slice(5, 7) - 1];
  const horaOb = horaLocal(ob.hora, tz, "es").hora.replace(/^0/, "");
  const periodoHora = todas.slice(desde, fin + 1).map((_, k) => {
    const ps = cifras.ciudades.map((c) => c.periodo?.[desde + k]).filter(Number.isFinite);
    return ps.length ? Math.round(Math.max(...ps)) : null;
  });
  const m = ob.modelo;
  return {
    formato: "temporal",
    modo: "fondo",
    zona: zona.id,
    idioma: "es",
    gancho: "fondo",
    paleta: "temporal",
    unidad: "m",
    escala: cifras.escala,
    ventana: { desde: todas[desde], hasta: todas[fin], dias: n },
    relojTexto: todas.slice(desde, fin + 1).map((h) => horaLocal(h, tz, "es").corto),
    maxVista: cifras.max_vista.slice(desde, fin + 1),
    periodoHora,
    reloj: [[T.video, 0], [T.final, n - 1]],
    tramos: T,
    pregunta: `Mar adentro: ${metros(m.ola, "es")}`,
    cifraGancho: `En ${ob.frente}, esto:`,
    textos: {
      rompia: `En ${ob.estimacionLugar} rompían ${ob.estimacion}`,
      rompiaSub: "La ola de la previsión no es la de tu orilla",
      panel: [`Previsión · ${diaOb.slice(0, 3)} ${nOb}, ${horaOb} · frente a ${ob.frente}`, `${metros(m.ola, "es")} · periodo ${Math.round(m.periodo)} s`, "altura significativa, mar adentro"],
      fondo: `${dia[0].toUpperCase()}${dia.slice(1)} ${nDia}: vuelve el mar de fondo`,
      fondoSub: "periodo de pico",
      aviso: "Con periodo largo llegan series mucho más grandes",
      avisoSub: "Ni rocas ni espigones expuestos",
      // El tercer sitio, sin cifra de ola (una foto no se mide a ojo con fiabilidad).
      ...(tercero ? { tercero: `En ${tercero.lugar.split(" (")[0]}, el ${diaOb}` } : {}),
    },
    // Vídeos propios: el primero con el gancho, el segundo con «En X rompían…»,
    // el tercero (si lo hay, p. ej. una foto) con «En X, el <día>»; el último, hasta el fundido al mapa.
    clips: ob.clips.slice(0, cortes.length - 1).map((c, k) => ({ ruta: c.ruta, recorte: c.recorte, inicio: c.inicio ?? 0,
      desde: cortes[k], hasta: cortes[k + 1],
      etiqueta: `${c.foto ? "Foto" : "Vídeo"}: ${c.lugar.split(" (")[0]}, ${nOb} ${mesOb}` })),
    ciudades: cifras.ciudades.map((c) => ({ nombre: c.nombre, lon: c.lon, lat: c.lat, vista: c.vista, etiqueta: c.etiqueta,
      ola: c.ola.slice(desde, fin + 1), periodo: (c.periodo || []).slice(desde, fin + 1) })),
    zoom: cifras.zoom,
    portadaMs: 1000,
    // El vídeo es una observación, no una medida: sin sello. Solo la cifra del
    // modelo (en su panel, bajo el vídeo) y luego el mapa llevan «PREVISIÓN OFICIAL».
    selloTramos: [
      { desde: 0, hasta: T.video, tipo: "prevision", fuente: "copernicus", y: 1412 },
      { desde: T.video, tipo: "prevision", fuente: "copernicus" },
    ],
    compartir: { texto: "Mándaselo a quien pesca contigo", desde: 5, hasta: 7.5 },
    cierreSegundos: T.cierre,
    cierre: { arriba: `${dia[0].toUpperCase()}${dia.slice(1)} ${nDia}: mira los avisos de AEMET`, grande: CIERRE_CTA.es.grande, web: "costaviva.org", pie: CIERRE_CTA.es.pie },
    creditos: [`Previsión: ${COPERNICUS}`, `doi.org/${cifras.doi} · Costa: GEBCO · Vídeos propios`],
    datos: { fecha, dia, nDia, vispera, diaVispera: diaLargo(vispera), calma, fondo, ob: { ...ob, dia: diaOb, n: nOb, hora: horaOb } },
  };
}

function pieFondo(gu, zona, cifras, { campana, red }) {
  const d = gu.datos;
  const o = d.ob;
  const m = o.modelo;
  const enlace = `costaviva.org/empieza?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const lista = d.fondo.ciudades.map((c) => `· ${c.nombre}: hasta ${num(c.ola, "es")} m${c.periodo ? `, periodo de pico ${c.periodo} s` : ""}`);
  const tags = [...(zona.hashtags || []), "#pesca", "#costaviva"];
  return [
    "La ola de la previsión no es la que rompe en tu orilla ⚠️",
    `El ${o.dia} ${o.n} a mediodía, en pleno temporal, la previsión oficial de oleaje (modelo IBI de Copernicus Marine) daba ${num(m.ola, "es")} m mar adentro frente a ${o.frente}, con periodo de pico de ${Math.round(m.periodo)} s. En la bahía de ${o.frente}, las series reventaban contra el espigón; en el puerto de ${o.estimacionLugar}, lo que rompía junto al espigón eran ${o.estimacion}, a ojo.${o.clips[2]?.pie ? ` ${o.clips[2].pie}` : ""} La cifra de la previsión es la altura significativa mar adentro; en cada orilla rompe distinto según el fondo, la orientación y el abrigo.`,
    `Y ojo con lo contrario. El ${d.dia} ${d.nDia}, después de que la mar baje el ${d.diaVispera}, vuelve a entrar en el golfo de Bizkaia y en toda la costa norte mar de fondo de periodo largo${d.fondo.periodo ? ` (unos ${d.fondo.periodo} s)` : ""}. Previsión de altura significativa mar adentro (no es la ola de la orilla):`,
    lista.join("\n"),
    "Con periodo largo el mar engaña: parece tranquilo y de repente llegan series mucho más grandes de lo que parece, que suben más lejos por las rocas. No te pongas en rocas ni espigones expuestos.",
    "Es una previsión y puede cambiar: mira los avisos de AEMET antes de salir.",
    "Mándaselo a quien pesca contigo 🎣",
    `🔗 Mira cuándo hay buena mar en tu spot · 14 días gratis, sin tarjeta: ${enlace}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`,
    `Previsión: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}. ${propios(o.clips)}, ${o.n} ${MESES_CORTOS[+o.fecha.slice(5, 7) - 1]}.`,
    [...new Set(tags)].join(" "),
    "¿Desde dónde pescas tú cuando entra mar de fondo?",
  ].join("\n\n");
}

// «Vídeos propios: Plentzia y Armintza (Lemoiz)» o, con una foto, «Vídeos y foto propios: Plentzia, Armintza (Lemoiz) y Bakio».
function propios(clips) {
  const l = clips.map((c) => c.lugar);
  const lista = l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l.at(-1)}` : l[0];
  return `${clips.some((c) => c.foto) ? "Vídeos y foto propios" : "Vídeos propios"}: ${lista}`;
}

function porqueFondo(gu, cifras) {
  const d = gu.datos;
  const m = d.ob.modelo;
  return [
    `Observación: ${propios(d.ob.clips).replace(/^V/, "v").replace(":", " (")}, ${d.ob.fecha} hacia las ${d.ob.hora}), sin sello: no son una medida. Ola del modelo mar adentro frente a ${d.ob.frente} a esa hora: ${num(m.ola, "es")} m, periodo ${num(m.periodo, "es")} s (${m.fuente === "datos" ? "de los datos descargados" : "apuntada de /prevision ese día"}). Lo que rompía en ${d.ob.estimacionLugar}: ${d.ob.estimacion}, a ojo.`,
    `Previsión: ${cifras.dataset} (ola y periodo de pico), de ${gu.ventana.desde} a ${gu.ventana.hasta} UTC. Mar de fondo el ${d.dia} ${d.fecha} (7-21 h): ${d.fondo.ciudades.map((c) => `${c.nombre} ${num(c.ola, "es")} m / ${c.periodo} s`).join(", ")}; periodo largo (≥ ${cifras.periodo_largo} s con ola ≥ ${num(cifras.ola_min, "es")} m) en ${d.fondo.n} de ${d.fondo.ciudades.length}. Calma de la víspera: ${d.calma == null ? "sin datos" : `${num(d.calma, "es")} m como mínimo a la vista`}.`,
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
