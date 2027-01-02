// functions/_lib/seo/mareas-nz-extra.js — lo que añaden las páginas de mareas
// de Nueva Zelanda (/en/tides/nz-*, /mareas/nz-*, /pt/mareas/nz-*, spots y
// pueblos) para contestar lo que se busca (2026-12-03, páginas «a un paso»:
// «high tide kawakawa bay today», «kawakawa bay low tide today», «bowentown
// tides tomorrow», «high tide gulf harbour»; 203 impresiones en 28 días en
// posición ~10 y ningún clic). Debajo del h1, sin tocar título, descripción ni
// h1 (medida `mareas-nz-hoy-y-manana` hasta el 2026-12-12):
//   - una frase con las pleamares y bajamares de hoy (y las de mañana);
//   - «Sol y luna hoy» (sol-luna-hoy.js, sin red), como las de España;
//   - «Preguntas frecuentes» (pleamar hoy, bajamar hoy, mareas de mañana) con
//     su FAQPage, de la misma tabla de LINZ que ya enseña la página.
// Sin datos de LINZ: la frase dice «Temporalmente no disponible» y no hay
// preguntas (no se publica una respuesta vacía). Puro: test/mareas-nz-extra.test.js.
//
// 2026-12-14 (medida nz-mareas-clics, «tide times today», «… tides
// tomorrow», «kawhia tides next 7 days»): la frase dice la fecha de hoy
// (hora de NZ), tabla de los próximos 7 días detrás de la de hoy y mañana
// (mareasSemanaNZ de paginas-en.js; sin datos, «temporalmente no
// disponible») y una pregunta más: de qué puerto de LINZ salen las horas.
import { esc, jsonLd } from "./base.js";
import { solYLunaHoy, bloqueSolLuna } from "./sol-luna-hoy.js";
import { faqHtml, faqLd } from "./faq-region.js";
import { bloquePescaHoyNZ, bloquePremiumPescaNZ, bloqueAlertaMarNZ } from "./pesca-hoy-nz.js";

export const ZONA_NZ_HORA = "Pacific/Auckland";

const alt = (x, idioma) => (idioma === "en" ? String(x) : String(x).replace(".", ","));
const Y = { es: "y", en: "and", pt: "e" };
const lista = (xs, idioma) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${Y[idioma]} ${xs[xs.length - 1]}`);

const T = {
  en: {
    hoy: "Today", manana: "Tomorrow",
    pl: (h) => `high tide at ${h}`, bj: (h) => `low tide at ${h}`,
    resumen: (n, hoy, man, f) => `<strong>Tides at ${n} today${f ? ` (${f})` : ""}:</strong> ${hoy}.${man ? ` <strong>Tomorrow:</strong> ${man}.` : ""} NZ time, from LINZ predictions.`,
    noDisp: (n) => `Tides at ${n} today: temporarily unavailable.`,
    qPl: (n) => `When is high tide at ${n} today?`, qBj: (n) => `When is low tide at ${n} today?`, qMan: (n) => `What are the tide times at ${n} tomorrow?`,
    aPl: (n, l) => `Today high tide at ${n} is at ${l}, NZ time.`,
    aBj: (n, l) => `Today low tide at ${n} is at ${l}, NZ time.`,
    aMan: (n, pl, bj) => `Tomorrow at ${n}: ${[pl && `high tide at ${pl}`, bj && `low tide at ${bj}`].filter(Boolean).join("; ")}, NZ time.`,
    sinHoy: (n, que) => `There is no ${que} left today at ${n}.`, plW: "high tide", bjW: "low tide",
    qPuerto: (n) => `Where do the ${n} tide times come from?`,
    aPuerto: (n, puerto, km) => `From the official LINZ (Toitū Te Whenua Land Information New Zealand) tide predictions for ${puerto}${km ? `, ${km} km from ${n}` : ""}. Times are NZ time and heights are above chart datum.`,
    semanaT: (n) => `${n} tide times for the next 7 days`, dia: "Day", plCol: "High tides", bjCol: "Low tides",
    semanaNota: "NZ time, from LINZ predictions. Heights above chart datum.", semanaNoDisp: "The 7-day tide table is temporarily unavailable.",
  },
  es: {
    hoy: "Hoy", manana: "Mañana",
    pl: (h) => `pleamar a las ${h}`, bj: (h) => `bajamar a las ${h}`,
    resumen: (n, hoy, man, f) => `<strong>Mareas hoy en ${n}${f ? ` (${f})` : ""}:</strong> ${hoy}.${man ? ` <strong>Mañana:</strong> ${man}.` : ""} Hora de Nueva Zelanda, predicciones de LINZ.`,
    noDisp: (n) => `Mareas hoy en ${n}: temporalmente no disponible.`,
    qPl: (n) => `¿A qué hora es la pleamar hoy en ${n}?`, qBj: (n) => `¿A qué hora es la bajamar hoy en ${n}?`, qMan: (n) => `¿A qué hora son las mareas mañana en ${n}?`,
    aPl: (n, l) => `Hoy la pleamar en ${n} es a las ${l}, hora de Nueva Zelanda.`,
    aBj: (n, l) => `Hoy la bajamar en ${n} es a las ${l}, hora de Nueva Zelanda.`,
    aMan: (n, pl, bj) => `Mañana en ${n}: ${[pl && `pleamar a las ${pl}`, bj && `bajamar a las ${bj}`].filter(Boolean).join("; ")}, hora de Nueva Zelanda.`,
    sinHoy: (n, que) => `Hoy ya no hay más ${que} en ${n}.`, plW: "pleamares", bjW: "bajamares",
    qPuerto: (n) => `¿De dónde salen las horas de las mareas de ${n}?`,
    aPuerto: (n, puerto, km) => `De las predicciones oficiales de mareas de LINZ (Toitū Te Whenua Land Information New Zealand) para ${puerto}${km ? `, a ${km} km de ${n}` : ""}. Las horas son de Nueva Zelanda y las alturas, sobre el cero hidrográfico.`,
    semanaT: (n) => `Mareas de ${n} los próximos 7 días`, dia: "Día", plCol: "Pleamares", bjCol: "Bajamares",
    semanaNota: "Hora de Nueva Zelanda, predicciones de LINZ. Alturas sobre el cero hidrográfico.", semanaNoDisp: "La tabla de los próximos 7 días no está disponible temporalmente.",
  },
  pt: {
    hoy: "Hoje", manana: "Amanhã",
    pl: (h) => `preia-mar às ${h}`, bj: (h) => `baixa-mar às ${h}`,
    resumen: (n, hoy, man, f) => `<strong>Marés hoje em ${n}${f ? ` (${f})` : ""}:</strong> ${hoy}.${man ? ` <strong>Amanhã:</strong> ${man}.` : ""} Hora da Nova Zelândia, previsões da LINZ.`,
    noDisp: (n) => `Marés hoje em ${n}: temporariamente indisponível.`,
    qPl: (n) => `A que horas é a preia-mar hoje em ${n}?`, qBj: (n) => `A que horas é a baixa-mar hoje em ${n}?`, qMan: (n) => `A que horas são as marés amanhã em ${n}?`,
    aPl: (n, l) => `Hoje a preia-mar em ${n} é às ${l}, hora da Nova Zelândia.`,
    aBj: (n, l) => `Hoje a baixa-mar em ${n} é às ${l}, hora da Nova Zelândia.`,
    aMan: (n, pl, bj) => `Amanhã em ${n}: ${[pl && `preia-mar às ${pl}`, bj && `baixa-mar às ${bj}`].filter(Boolean).join("; ")}, hora da Nova Zelândia.`,
    sinHoy: (n, que) => `Hoje já não há mais ${que} em ${n}.`, plW: "preia-mares", bjW: "baixa-mares",
    qPuerto: (n) => `De onde vêm as horas das marés de ${n}?`,
    aPuerto: (n, puerto, km) => `Das previsões oficiais de marés da LINZ (Toitū Te Whenua Land Information New Zealand) para ${puerto}${km ? `, a ${km} km de ${n}` : ""}. As horas são da Nova Zelândia e as alturas, acima do zero hidrográfico.`,
    semanaT: (n) => `Marés de ${n} nos próximos 7 dias`, dia: "Dia", plCol: "Preia-mares", bjCol: "Baixa-mares",
    semanaNota: "Hora da Nova Zelândia, previsões da LINZ. Alturas acima do zero hidrográfico.", semanaNoDisp: "A tabela dos próximos 7 dias está temporariamente indisponível.",
  },
};
const textos = (idioma) => T[idioma] || T.en;

// Fecha de un día «AAAA-MM-DD» (ya en hora de NZ) en el idioma: larga para
// la frase («Monday, 14 December»), corta para la tabla («Mon, 14 Dec»).
// Formateadores creados una vez (CPU).
const LOCALE = { en: "en-NZ", es: "es-ES", pt: "pt-PT" };
const FMT = {};
function fechaTexto(fechaISO, idioma, corta = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fechaISO || ""))) return "";
  const k = `${idioma}${corta ? "c" : "l"}`;
  FMT[k] ||= new Intl.DateTimeFormat(LOCALE[idioma] || LOCALE.en, corta
    ? { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }
    : { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  return FMT[k].format(new Date(`${fechaISO}T12:00:00Z`));
}
export { fechaTexto as fechaMareaTexto };

// "02:55 (2.86 m) and 15:21 (2.96 m)" de los eventos de un día y un tipo.
function horasDe(dias, dia, tipo, idioma) {
  const xs = (dias || []).filter((e) => e.dia === dia && e.tipo === tipo).map((e) => `${e.hora} (${alt(e.altura, idioma)} m)`);
  return xs.length ? lista(xs, idioma) : null;
}

// Frase de debajo del h1 (HTML). Siempre sale.
export function resumenMareasNZ(nombre, dias, idioma = "en") {
  const L = textos(idioma);
  const n = esc(nombre);
  const parte = (dia) => {
    const pl = (dias || []).filter((e) => e.dia === dia && e.tipo === "pleamar").map((e) => e.hora);
    const bj = (dias || []).filter((e) => e.dia === dia && e.tipo === "bajamar").map((e) => e.hora);
    return [pl.length && L.pl(lista(pl, idioma)), bj.length && L.bj(lista(bj, idioma))].filter(Boolean).join("; ");
  };
  const hoy = parte("today");
  if (!hoy) return `<p class="respuesta-mareas">${esc(L.noDisp(nombre))}</p>`;
  const f = fechaTexto((dias || []).find((e) => e.dia === "today")?.fechaISO, idioma);
  return `<p class="respuesta-mareas">${L.resumen(n, esc(hoy), esc(parte("tomorrow")), esc(f))}</p>`;
}

// Tabla de los próximos 7 días (HTML). `semana` de mareasSemanaNZ(); vacía,
// el bloque sale igual con «temporalmente no disponible».
export function semanaMareasNZ(nombre, semana, idioma = "en") {
  const L = textos(idioma);
  const celda = (xs) => (xs.length ? xs.map((e) => `${esc(e.hora)} <span class="nota">(${alt(e.altura, idioma)} m)</span>`).join("<br>") : "–");
  const cuerpo = (semana || []).length
    ? `<div class="tabla-env"><table><thead><tr><th scope="col">${L.dia}</th><th scope="col">${L.plCol}</th><th scope="col">${L.bjCol}</th></tr></thead><tbody>
${semana.map((d) => `<tr><td>${esc(fechaTexto(d.fechaISO, idioma, true))}</td><td>${celda(d.pleamares)}</td><td>${celda(d.bajamares)}</td></tr>`).join("")}
</tbody></table></div>
<p class="nota">${esc(L.semanaNota)}</p>`
    : `<p class="nota">${esc(L.semanaNoDisp)}</p>`;
  return `<section aria-labelledby="t-semana"><h2 id="t-semana">${esc(L.semanaT(nombre))}</h2>
${cuerpo}</section>`;
}

// Preguntas con respuesta de la tabla de LINZ; [] sin datos de hoy.
// `puerto` ({ nombre, km }): el puerto de LINZ de donde salen las horas.
export function preguntasMareasNZ(nombre, dias, idioma = "en", puerto = null) {
  const L = textos(idioma);
  if (!(dias || []).some((e) => e.dia === "today")) return [];
  const plHoy = horasDe(dias, "today", "pleamar", idioma);
  const bjHoy = horasDe(dias, "today", "bajamar", idioma);
  const plMan = horasDe(dias, "tomorrow", "pleamar", idioma);
  const bjMan = horasDe(dias, "tomorrow", "bajamar", idioma);
  const q = [
    { pregunta: L.qPl(nombre), respuesta: plHoy ? L.aPl(nombre, plHoy) : L.sinHoy(nombre, L.plW) },
    { pregunta: L.qBj(nombre), respuesta: bjHoy ? L.aBj(nombre, bjHoy) : L.sinHoy(nombre, L.bjW) },
  ];
  if (plMan || bjMan) q.push({ pregunta: L.qMan(nombre), respuesta: L.aMan(nombre, plMan, bjMan) });
  if (puerto?.nombre) {
    const km = Number(puerto.km) >= 1 ? alt(Math.round(Number(puerto.km) * 10) / 10, idioma) : null;
    q.push({ pregunta: L.qPuerto(nombre), respuesta: L.aPuerto(nombre, puerto.nombre, km) });
  }
  return q;
}

// Todo junto sobre el HTML ya hecho de la página de mareas de NZ. Nunca
// rompe la página: si algo falla, el HTML tal cual.
// `semana` (opcional): los próximos 7 días; null = sin esa tabla.
// `pesca` (opcional, pescaDeMareaNZ de carga-en.js): «Best fishing times
// today» y el Premium encima de la llamada de arriba, y el aviso gratuito de
// mar bueno detrás de la tabla de 7 días (2027-01-02, mareas-nz-pesca-hoy).
export function insertarPescaNZ(html, spot, pesca, idioma = "en") {
  if (!pesca) return html;
  try {
    const arriba = `${bloquePescaHoyNZ(spot.nombre, pesca.ratos, idioma)}\n${bloquePremiumPescaNZ(spot, pesca.especies?.[idioma] || [], idioma)}\n`;
    let out = html;
    const a = out.indexOf('<p class="cta-arriba">');
    const t = out.indexOf('<section aria-labelledby="t-tabla">');
    const i = a >= 0 ? a : t;
    if (i < 0) return html;
    out = `${out.slice(0, i)}${arriba}${out.slice(i)}`;
    const alerta = `${bloqueAlertaMarNZ(spot, idioma)}\n`;
    const c = out.indexOf('<section aria-labelledby="t-cerca">');
    const m = c >= 0 ? c : out.indexOf("</main>");
    if (m >= 0) out = `${out.slice(0, m)}${alerta}${out.slice(m)}`;
    return out;
  } catch {
    return html;
  }
}

export function conExtraMareasNZ(html, spot, dias, idioma = "en", ahoraMs = Date.now(), semana = null, pesca = null) {
  html = insertarPescaNZ(html, spot, pesca, idioma);
  try {
    const preguntas = preguntasMareasNZ(spot.nombre, dias, idioma, spot.puerto_linz || null);
    const solLuna = bloqueSolLuna(solYLunaHoy(spot.lat, spot.lon, ZONA_NZ_HORA, ahoraMs), idioma);
    let out = html;
    // Frase tras el h1 (y tras la intro de los pueblos, si la hay).
    const h = out.indexOf("</h1>");
    if (h < 0) return html;
    let i = h + 5;
    const intro = out.slice(i).match(/^\s*<p class="intro">[\s\S]*?<\/p>/);
    if (intro) i += intro[0].length;
    out = `${out.slice(0, i)}\n${resumenMareasNZ(spot.nombre, dias, idioma)}${out.slice(i)}`;
    // Próximos 7 días, justo detrás de la tabla de hoy y mañana.
    if (Array.isArray(semana)) {
      const t = out.indexOf('id="t-tabla"');
      const fin = t >= 0 ? out.indexOf("</section>", t) : -1;
      const bloque = semanaMareasNZ(spot.nombre, semana, idioma);
      if (fin >= 0) out = `${out.slice(0, fin + 10)}\n${bloque}${out.slice(fin + 10)}`;
      else {
        const c = out.indexOf('<section aria-labelledby="t-cerca">');
        if (c >= 0) out = `${out.slice(0, c)}${bloque}\n${out.slice(c)}`;
      }
    }
    // Sol y luna y preguntas, antes de «mareas cercanas» (o al final del main).
    const extra = `${solLuna}\n${faqHtml(preguntas, idioma)}\n`;
    const c = out.indexOf('<section aria-labelledby="t-cerca">');
    const m = c >= 0 ? c : out.indexOf("</main>");
    if (m >= 0) out = `${out.slice(0, m)}${extra}${out.slice(m)}`;
    const ld = faqLd(preguntas, idioma);
    if (ld && out.includes("</head>")) out = out.replace("</head>", `${jsonLd(ld)}\n</head>`);
    return out;
  } catch {
    return html;
  }
}
