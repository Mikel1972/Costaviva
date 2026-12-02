// functions/_lib/seo/sol-luna-hoy.js — «Sol y luna» de hoy en un punto, para
// las páginas públicas (2026-12-02, fichas con valor propio). COMPARTIDO: lo
// pueden usar las fichas de spot y las de mareas (es/en/pt, España, Portugal
// y Nueva Zelanda).
//
// Sin red: amanecer y anochecer con solDelDia (ventana-actividad.js, la misma
// cuenta que usa el índice para el alba y el ocaso) y la luna con
// lunaCalculada (functions/luna.js, el respaldo propio de /luna: fase,
// iluminación, salida, puesta y paso por lo más alto en el día local).
// Puro: test/fichas-especie.test.js / test/fichas-spot.test.js.

import { solDelDia } from "../../../assets/js/ventana-actividad.js";
import { lunaCalculada } from "../../luna.js";
import { desfaseMinutos, fechaLocalISO, isoLocal } from "../../../assets/js/regiones.js";
import { esc } from "./base.js";

export const FASES_LUNA_IDIOMA = {
  "New Moon": { es: "luna nueva", en: "new moon", pt: "lua nova", emoji: "🌑" },
  "Waxing Crescent": { es: "creciente", en: "waxing crescent", pt: "crescente", emoji: "🌒" },
  "First Quarter": { es: "cuarto creciente", en: "first quarter", pt: "quarto crescente", emoji: "🌓" },
  "Waxing Gibbous": { es: "gibosa creciente", en: "waxing gibbous", pt: "gibosa crescente", emoji: "🌔" },
  "Full Moon": { es: "luna llena", en: "full moon", pt: "lua cheia", emoji: "🌕" },
  "Waning Gibbous": { es: "gibosa menguante", en: "waning gibbous", pt: "gibosa minguante", emoji: "🌖" },
  "Last Quarter": { es: "cuarto menguante", en: "last quarter", pt: "quarto minguante", emoji: "🌗" },
  "Waning Crescent": { es: "menguante", en: "waning crescent", pt: "minguante", emoji: "🌘" },
};

// Datos de hoy (fecha local de `zona`) en lat/lon. Horas "HH:MM" locales.
// null en los campos que no existen ese día (la luna no siempre sale o se
// pone en un día local).
export function solYLunaHoy(lat, lon, zona, ahoraMs = Date.now()) {
  lat = Number(lat);
  lon = Number(lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !zona) return null;
  const fecha = fechaLocalISO(zona, new Date(ahoraMs));
  const sol = solDelDia(fecha, lat, lon);
  const hhmm = (ms) => (Number.isFinite(ms) ? isoLocal(ms, zona).slice(11, 16) : null);
  // Desfase del mediodía local (el de lunaCalculada es en horas enteras).
  const offsetHoras = Math.round(desfaseMinutos(Date.parse(`${fecha}T12:00:00Z`), zona) / 60);
  let luna = null;
  try {
    const l = lunaCalculada(fecha, offsetHoras, lat, lon);
    luna = { fase: l.curphase, iluminacion: l.fracillum, salida: l.horaSalida, puesta: l.horaPuesta, culminacion: l.horaCulminacion };
  } catch {
    luna = null;
  }
  return {
    fecha,
    amanecer: sol ? hhmm(sol.amanecer) : null,
    anochecer: sol ? hhmm(sol.anochecer) : null,
    minutosLuz: sol ? Math.round((sol.anochecer - sol.amanecer) / 60000) : null,
    luna,
  };
}

const T = {
  es: {
    titulo: "Sol y luna hoy", noDisp: "Temporalmente no disponible.",
    sol: (a, b, h, m) => `Amanece a las ${a} y anochece a las ${b}: ${h} h ${m} min de luz.`,
    luna: (f, i) => `Luna: ${f}, iluminada al ${i} %.`,
    horas: (s, p, c) => [s ? `sale a las ${s}` : "no sale hoy", p ? `se pone a las ${p}` : "no se pone hoy", c ? `pasa por lo más alto a las ${c}` : null].filter(Boolean).join(", "),
    nota: "Hora local del spot. Calculado para sus coordenadas; precisión de unos minutos.",
  },
  en: {
    titulo: "Sun and moon today", noDisp: "Temporarily unavailable.",
    sol: (a, b, h, m) => `Sunrise at ${a} and sunset at ${b}: ${h} h ${m} min of daylight.`,
    luna: (f, i) => `Moon: ${f}, ${i}% illuminated.`,
    horas: (s, p, c) => [s ? `rises at ${s}` : "does not rise today", p ? `sets at ${p}` : "does not set today", c ? `highest at ${c}` : null].filter(Boolean).join(", "),
    nota: "Local time at the spot. Calculated for its coordinates; accurate to a few minutes.",
  },
  pt: {
    titulo: "Sol e lua hoje", noDisp: "Temporariamente indisponível.",
    sol: (a, b, h, m) => `O sol nasce às ${a} e põe-se às ${b}: ${h} h ${m} min de luz.`,
    luna: (f, i) => `Lua: ${f}, iluminada a ${i} %.`,
    horas: (s, p, c) => [s ? `nasce às ${s}` : "não nasce hoje", p ? `põe-se às ${p}` : "não se põe hoje", c ? `passa pelo ponto mais alto às ${c}` : null].filter(Boolean).join(", "),
    nota: "Hora local do pesqueiro. Calculado para as suas coordenadas; precisão de alguns minutos.",
  },
};

// Frases (texto plano) o null si no hay nada que decir.
export function textoSolLuna(x, idioma = "es") {
  const L = T[idioma] || T.es;
  if (!x) return null;
  const frases = [];
  if (x.amanecer && x.anochecer && Number.isFinite(x.minutosLuz)) frases.push(L.sol(x.amanecer, x.anochecer, Math.floor(x.minutosLuz / 60), x.minutosLuz % 60));
  if (x.luna?.fase && FASES_LUNA_IDIOMA[x.luna.fase]) {
    const f = FASES_LUNA_IDIOMA[x.luna.fase];
    frases.push(`${f.emoji} ${L.luna(f[idioma] || f.es, x.luna.iluminacion)} ${L.horas(x.luna.salida, x.luna.puesta, x.luna.culminacion).replace(/^./, (c) => c.toUpperCase())}.`);
  }
  return frases.length ? frases : null;
}

// Sección completa. Siempre sale (regla de Mikel: nunca esconder el bloque):
// sin datos, «Temporalmente no disponible».
export function bloqueSolLuna(x, idioma = "es") {
  const L = T[idioma] || T.es;
  const frases = textoSolLuna(x, idioma);
  return `<section class="tarjeta" aria-labelledby="t-sol-luna"><h2 id="t-sol-luna">${esc(L.titulo)}</h2>
${frases ? `${frases.map((f) => `<p>${esc(f)}</p>`).join("")}<p class="nota">${esc(L.nota)}</p>` : `<p class="nota">${esc(L.noDisp)}</p>`}</section>`;
}
