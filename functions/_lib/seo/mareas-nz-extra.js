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
import { esc, jsonLd } from "./base.js";
import { solYLunaHoy, bloqueSolLuna } from "./sol-luna-hoy.js";
import { faqHtml, faqLd } from "./faq-region.js";

export const ZONA_NZ_HORA = "Pacific/Auckland";

const alt = (x, idioma) => (idioma === "en" ? String(x) : String(x).replace(".", ","));
const Y = { es: "y", en: "and", pt: "e" };
const lista = (xs, idioma) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${Y[idioma]} ${xs[xs.length - 1]}`);

const T = {
  en: {
    hoy: "Today", manana: "Tomorrow",
    pl: (h) => `high tide at ${h}`, bj: (h) => `low tide at ${h}`,
    resumen: (n, hoy, man) => `<strong>Tides at ${n} today:</strong> ${hoy}.${man ? ` <strong>Tomorrow:</strong> ${man}.` : ""} NZ time, from LINZ predictions.`,
    noDisp: (n) => `Tides at ${n} today: temporarily unavailable.`,
    qPl: (n) => `When is high tide at ${n} today?`, qBj: (n) => `When is low tide at ${n} today?`, qMan: (n) => `What are the tide times at ${n} tomorrow?`,
    aPl: (n, l) => `Today high tide at ${n} is at ${l}, NZ time.`,
    aBj: (n, l) => `Today low tide at ${n} is at ${l}, NZ time.`,
    aMan: (n, pl, bj) => `Tomorrow at ${n}: ${[pl && `high tide at ${pl}`, bj && `low tide at ${bj}`].filter(Boolean).join("; ")}, NZ time.`,
    sinHoy: (n, que) => `There is no ${que} left today at ${n}.`, plW: "high tide", bjW: "low tide",
  },
  es: {
    hoy: "Hoy", manana: "Mañana",
    pl: (h) => `pleamar a las ${h}`, bj: (h) => `bajamar a las ${h}`,
    resumen: (n, hoy, man) => `<strong>Mareas hoy en ${n}:</strong> ${hoy}.${man ? ` <strong>Mañana:</strong> ${man}.` : ""} Hora de Nueva Zelanda, predicciones de LINZ.`,
    noDisp: (n) => `Mareas hoy en ${n}: temporalmente no disponible.`,
    qPl: (n) => `¿A qué hora es la pleamar hoy en ${n}?`, qBj: (n) => `¿A qué hora es la bajamar hoy en ${n}?`, qMan: (n) => `¿A qué hora son las mareas mañana en ${n}?`,
    aPl: (n, l) => `Hoy la pleamar en ${n} es a las ${l}, hora de Nueva Zelanda.`,
    aBj: (n, l) => `Hoy la bajamar en ${n} es a las ${l}, hora de Nueva Zelanda.`,
    aMan: (n, pl, bj) => `Mañana en ${n}: ${[pl && `pleamar a las ${pl}`, bj && `bajamar a las ${bj}`].filter(Boolean).join("; ")}, hora de Nueva Zelanda.`,
    sinHoy: (n, que) => `Hoy ya no hay más ${que} en ${n}.`, plW: "pleamares", bjW: "bajamares",
  },
  pt: {
    hoy: "Hoje", manana: "Amanhã",
    pl: (h) => `preia-mar às ${h}`, bj: (h) => `baixa-mar às ${h}`,
    resumen: (n, hoy, man) => `<strong>Marés hoje em ${n}:</strong> ${hoy}.${man ? ` <strong>Amanhã:</strong> ${man}.` : ""} Hora da Nova Zelândia, previsões da LINZ.`,
    noDisp: (n) => `Marés hoje em ${n}: temporariamente indisponível.`,
    qPl: (n) => `A que horas é a preia-mar hoje em ${n}?`, qBj: (n) => `A que horas é a baixa-mar hoje em ${n}?`, qMan: (n) => `A que horas são as marés amanhã em ${n}?`,
    aPl: (n, l) => `Hoje a preia-mar em ${n} é às ${l}, hora da Nova Zelândia.`,
    aBj: (n, l) => `Hoje a baixa-mar em ${n} é às ${l}, hora da Nova Zelândia.`,
    aMan: (n, pl, bj) => `Amanhã em ${n}: ${[pl && `preia-mar às ${pl}`, bj && `baixa-mar às ${bj}`].filter(Boolean).join("; ")}, hora da Nova Zelândia.`,
    sinHoy: (n, que) => `Hoje já não há mais ${que} em ${n}.`, plW: "preia-mares", bjW: "baixa-mares",
  },
};
const textos = (idioma) => T[idioma] || T.en;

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
  return `<p class="respuesta-mareas">${L.resumen(n, esc(hoy), esc(parte("tomorrow")))}</p>`;
}

// Preguntas con respuesta de la tabla de LINZ; [] sin datos de hoy.
export function preguntasMareasNZ(nombre, dias, idioma = "en") {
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
  return q;
}

// Todo junto sobre el HTML ya hecho de la página de mareas de NZ. Nunca
// rompe la página: si algo falla, el HTML tal cual.
export function conExtraMareasNZ(html, spot, dias, idioma = "en", ahoraMs = Date.now()) {
  try {
    const preguntas = preguntasMareasNZ(spot.nombre, dias, idioma);
    const solLuna = bloqueSolLuna(solYLunaHoy(spot.lat, spot.lon, ZONA_NZ_HORA, ahoraMs), idioma);
    let out = html;
    // Frase tras el h1 (y tras la intro de los pueblos, si la hay).
    const h = out.indexOf("</h1>");
    if (h < 0) return html;
    let i = h + 5;
    const intro = out.slice(i).match(/^\s*<p class="intro">[\s\S]*?<\/p>/);
    if (intro) i += intro[0].length;
    out = `${out.slice(0, i)}\n${resumenMareasNZ(spot.nombre, dias, idioma)}${out.slice(i)}`;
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
