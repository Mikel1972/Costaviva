// functions/_lib/seo/agua-hoy.js — línea «💧 Agua hoy» de las fichas públicas
// de spot de España y Portugal (/spots/<slug>, /en/spots/<slug>,
// /pt/spots/<slug>). 2026-12-02, propuesta `costaviva-visibilidad-visible`
// aceptada por Mikel (la visibilidad bajo el agua importa a quien hace
// submarina o snorkel).
//
// Dato: la turbidez relativa que ya trae /prevision (`turbidez[slug]`,
// clasificarTurbidez de functions/prevision.js): el color del agua en la
// cámara del spot comparado con los últimos 90 días de ESE spot. La página ya
// pedía /prevision (cacheado en el edge): no hay llamada nueva.
//
// Reglas:
//   - Solo con lectura de hoy o de ayer (fecha local del spot). Una cámara
//     caída deja en /prevision su última etiqueta: esa no sale.
//   - Nunca metros de visibilidad (no se miden): siempre lo dice la línea.
//   - Los recuentos salen del percentil (parte de los días del spot con el
//     agua igual o más turbia que la última lectura, la propia incluida); sin
//     percentil o lecturas válidas, solo la etiqueta.
// Puro: test/agua-hoy.test.js.

import { esc } from "./base.js";

const ETIQUETAS = { "no turbia": "clara", turbia: "normal", "muy turbia": "turbia" };

const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};

const T = {
  es: {
    etq: "💧 Agua hoy:",
    clara: "más clara de lo normal", normal: "normal para este spot", turbia: "más turbia de lo normal",
    masClara: (a, n) => (a >= n ? `más clara que todos sus ${n} días anteriores` : `más clara que ${a} de sus ${n} días anteriores`),
    masTurbia: (b, n) => (b >= n ? `más turbia que todos sus ${n} días anteriores` : `más turbia que ${b} de sus ${n} días anteriores`),
    fecha: (d, m) => `Lectura de la cámara del ${d} de ${m}.`,
    nota: "Es el color del agua que ve la cámara, comparado con los últimos 90 días de este spot; no son metros de visibilidad.",
  },
  en: {
    etq: "💧 Water today:",
    clara: "clearer than usual", normal: "usual for this spot", turbia: "murkier than usual",
    masClara: (a, n) => (a >= n ? `clearer than all of its previous ${n} days` : `clearer than ${a} of its previous ${n} days`),
    masTurbia: (b, n) => (b >= n ? `murkier than all of its previous ${n} days` : `murkier than ${b} of its previous ${n} days`),
    fecha: (d, m) => `Camera reading from ${d} ${m}.`,
    nota: "This is the water colour seen by the camera, compared with this spot's last 90 days; it is not metres of visibility.",
  },
  pt: {
    etq: "💧 Água hoje:",
    clara: "mais limpa do que o normal", normal: "normal para este pesqueiro", turbia: "mais turva do que o normal",
    masClara: (a, n) => (a >= n ? `mais limpa do que todos os seus ${n} dias anteriores` : `mais limpa do que ${a} dos seus ${n} dias anteriores`),
    masTurbia: (b, n) => (b >= n ? `mais turva do que todos os seus ${n} dias anteriores` : `mais turva do que ${b} dos seus ${n} dias anteriores`),
    fecha: (d, m) => `Leitura da câmara de ${d} de ${m}.`,
    nota: "É a cor da água vista pela câmara, comparada com os últimos 90 dias deste pesqueiro; não são metros de visibilidade.",
  },
};

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const diaAnterior = (iso) => new Date(Date.parse(`${iso}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);

// ¿La lectura vale para hoy? actualizado = hoy o ayer (fecha local del spot).
export function lecturaVigente(t, hoy) {
  if (!t || !ETIQUETAS[t.etiqueta] || !FECHA_RE.test(String(t.actualizado || "")) || !FECHA_RE.test(String(hoy || ""))) return false;
  return t.actualizado <= hoy && t.actualizado >= diaAnterior(hoy);
}

// Texto de la línea (sin HTML) o null si no hay lectura vigente.
// t = /prevision turbidez[slug]; hoy = "AAAA-MM-DD" local del spot.
export function textoAguaHoy(t, hoy, idioma = "es") {
  if (!lecturaVigente(t, hoy)) return null;
  const L = T[idioma] || T.es;
  const tipo = ETIQUETAS[t.etiqueta];
  let detalle = null;
  const n = Number(t.lecturas);
  if (Number.isInteger(n) && n >= 2 && Number.isFinite(t.percentil) && t.percentil > 0 && t.percentil <= 1) {
    // k = días (de n, el de la lectura incluido) con el agua igual o más turbia.
    const k = Math.min(n, Math.max(1, Math.round(t.percentil * n)));
    const anteriores = n - 1;
    detalle = tipo === "turbia" ? L.masTurbia(n - k, anteriores) : L.masClara(k - 1, anteriores);
  }
  const [, mes, dia] = t.actualizado.split("-").map(Number);
  return {
    principal: `${L.etq} ${L[tipo]}${detalle ? ` (${detalle})` : ""}.`,
    fecha: L.fecha(dia, (MESES[idioma] || MESES.es)[mes - 1]),
    nota: L.nota,
  };
}

// HTML de la línea, para meter en el bloque «Condiciones de hoy»; "" si no
// hay lectura de hoy o de ayer.
export function lineaAguaHoy(t, hoy, idioma = "es") {
  const x = textoAguaHoy(t, hoy, idioma);
  if (!x) return "";
  return `<p class="agua-hoy"><strong>${esc(x.principal)}</strong> <span class="nota">${esc(x.fecha)} ${esc(x.nota)}</span></p>`;
}
