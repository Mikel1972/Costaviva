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
import { rutaIdioma } from "./idiomas.js";
import { REGIONES } from "../../mareas/_regiones.js";
import { AGUA_CAMARAS_VISIBLE } from "../../../assets/js/agua-camaras.js";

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
    noDisp: '💧 Agua hoy: temporalmente no disponible (la cámara de este spot no ha dado lectura hoy ni ayer).',
    sinCamara: '💧 Agua hoy: este spot no tiene cámara que mida el color del agua; la más cercana con lectura de hoy está en',
    sinNinguna: '💧 Agua hoy: este spot no tiene cámara que mida el color del agua y hoy no hay ninguna cerca con lectura.',
    nota: "Es el color del agua que ve la cámara, comparado con los últimos 90 días de este spot; no son metros de visibilidad.",
  },
  en: {
    etq: "💧 Water today:",
    clara: "clearer than usual", normal: "usual for this spot", turbia: "murkier than usual",
    masClara: (a, n) => (a >= n ? `clearer than all of its previous ${n} days` : `clearer than ${a} of its previous ${n} days`),
    masTurbia: (b, n) => (b >= n ? `murkier than all of its previous ${n} days` : `murkier than ${b} of its previous ${n} days`),
    fecha: (d, m) => `Camera reading from ${d} ${m}.`,
    noDisp: "💧 Water today: temporarily unavailable (this spot's camera has not given a reading today or yesterday).",
    sinCamara: '💧 Water today: this spot has no camera that measures the water colour; the nearest one with a reading today is at',
    sinNinguna: '💧 Water today: this spot has no camera that measures the water colour and there is no nearby reading today.',
    nota: "This is the water colour seen by the camera, compared with this spot's last 90 days; it is not metres of visibility.",
  },
  pt: {
    etq: "💧 Água hoje:",
    clara: "mais limpa do que o normal", normal: "normal para este pesqueiro", turbia: "mais turva do que o normal",
    masClara: (a, n) => (a >= n ? `mais limpa do que todos os seus ${n} dias anteriores` : `mais limpa do que ${a} dos seus ${n} dias anteriores`),
    masTurbia: (b, n) => (b >= n ? `mais turva do que todos os seus ${n} dias anteriores` : `mais turva do que ${b} dos seus ${n} dias anteriores`),
    fecha: (d, m) => `Leitura da câmara de ${d} de ${m}.`,
    noDisp: '💧 Água hoje: temporariamente indisponível (a câmara deste pesqueiro não deu leitura hoje nem ontem).',
    sinCamara: '💧 Água hoje: este pesqueiro não tem câmara que meça a cor da água; a mais próxima com leitura de hoje está em',
    sinNinguna: '💧 Água hoje: este pesqueiro não tem câmara que meça a cor da água e hoje não há nenhuma perto com leitura.',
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
//
// Con `alt` (aguaCercana, 2026-12-02, regla de Mikel «nunca esconder un
// bloque»): sin lectura vigente, la línea sale igual con «temporalmente no
// disponible» (cámara con lecturas, pero ninguna de hoy ni de ayer) o con la
// cámara más cercana que sí tiene lectura (spot sin lecturas de agua).
// Sin `alt`, como antes: "".
//
// Con el interruptor de assets/js/agua-camaras.js apagado (2027-01-02, la
// lectura no es fiable), "" siempre: la línea no sale, ni siquiera como «no
// disponible». `visible` solo lo cambian los tests.
export function lineaAguaHoy(t, hoy, idioma = "es", alt = null, visible = AGUA_CAMARAS_VISIBLE) {
  if (!visible) return "";
  const x = textoAguaHoy(t, hoy, idioma);
  if (!x && alt) {
    const L = T[idioma] || T.es;
    if (alt.tieneLecturas) return `<p class="agua-hoy">${esc(L.noDisp)}</p>`;
    if (alt.cercana) {
      const km = alt.cercana.km < 10 ? Math.round(alt.cercana.km * 10) / 10 : Math.round(alt.cercana.km);
      return `<p class="agua-hoy">${esc(L.sinCamara)} <a href="${esc(rutaIdioma(`/spots/${alt.cercana.slug}`, idioma))}">${esc(alt.cercana.nombre)}</a> (${idioma === "en" ? km : String(km).replace(".", ",")} km).</p>`;
    }
    return `<p class="agua-hoy">${esc(L.sinNinguna)}</p>`;
  }
  if (!x) return "";
  return `<p class="agua-hoy"><strong>${esc(x.principal)}</strong> <span class="nota">${esc(x.fecha)} ${esc(x.nota)}</span></p>`;
}

// Alternativa para lineaAguaHoy: ¿tiene el spot lecturas de agua? y, si no,
// el spot más cercano (de España y Portugal, con página) con lectura vigente.
export function aguaCercana(spot, spots, turbidez, hoy) {
  if (!spot) return null;
  const tieneLecturas = !!turbidez?.[spot.slug];
  const publicos = (spots || []).filter((s) => s.slug !== spot.slug && s.pais !== "nz" && REGIONES.some((r) => r.spots.has(s.slug)));
  const rad = Math.PI / 180;
  const km = (a, b) => {
    const x = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };
  const c = publicos.filter((s) => lecturaVigente(turbidez?.[s.slug], hoy)).map((s) => ({ s, km: km(spot, s) })).sort((a, b) => a.km - b.km)[0];
  return { tieneLecturas, cercana: c ? { slug: c.s.slug, nombre: String(c.s.nombre).replace(/\s*\(PT\)\s*$/, ""), km: c.km } : null };
}
