// scripts/marketing/reels-datos/formato.mjs — números y fechas en español e
// inglés para los reels de datos (lógica pura, test/reels-datos.test.js).
// Español y portugués: coma decimal y «−» de verdad; inglés: punto decimal.

const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
const MESES_CORTOS = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  pt: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
};
const DIAS = {
  es: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  // Portugués europeo (2026-12-19, temporal en Portugal).
  pt: ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"],
};

const MENOS = "−";

// 14.25 -> "14,3" (es) / "14.3" (en). Redondeo simétrico (−0,05 -> "−0,1").
export function num(x, idioma = "es", decimales = 1) {
  if (typeof x !== "number" || !Number.isFinite(x)) throw new Error(`número no válido: ${x}`);
  const f = 10 ** decimales;
  const r = Math.sign(x) * Math.round(Math.abs(x) * f + 1e-9) / f;
  const s = Math.abs(r).toFixed(decimales);
  const t = idioma === "es" || idioma === "pt" ? s.replace(".", ",") : s;
  return (r < 0 ? MENOS : "") + t;
}

export const grados = (x, idioma = "es") => `${num(x, idioma)} °C`;

// Diferencia con signo siempre: "+1,2 °C", "−2,4 °C" ("0,0 °C" sin signo).
export function delta(x, idioma = "es") {
  const s = num(x, idioma);
  const cero = /^[0.,]+$/.test(s.replace(MENOS, ""));
  if (cero) return `${s.replace(MENOS, "")} °C`;
  return `${x > 0 ? "+" : ""}${s} °C`;
}

// Valor absoluto: "1,4 °C".
export const gradosAbs = (x, idioma = "es") => grados(Math.abs(x), idioma);

function partes(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!m) throw new Error(`fecha no válida: ${iso}`);
  return { a: +m[1], m: +m[2], d: +m[3] };
}

// "9 dic" / "9 Dec"
export function fechaCorta(iso, idioma = "es") {
  const { m, d } = partes(iso);
  return `${d} ${MESES_CORTOS[idioma][m - 1]}`;
}

// "9 de diciembre" / "9 December" (con año: "9 de diciembre de 2025" / "9 December 2025")
export function fechaLarga(iso, idioma = "es", conAno = false) {
  const { a, m, d } = partes(iso);
  if (idioma === "es") return `${d} de ${MESES.es[m - 1]}${conAno ? ` de ${a}` : ""}`;
  return `${d} ${MESES.en[m - 1]}${conAno ? ` ${a}` : ""}`;
}

export function diaSemana(iso, idioma = "es") {
  const { a, m, d } = partes(iso);
  return DIAS[idioma][new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
}

// "13/12"
export function ddmm(iso) {
  const { m, d } = partes(iso);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

export function semanas(n, idioma = "es") {
  if (idioma === "es") return n === 1 ? "1 semana" : `${n} semanas`;
  return n === 1 ? "1 week" : `${n} weeks`;
}

const DIAS_CORTOS = { es: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], pt: ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] };

// Hora UTC del modelo ("2026-12-15T17:00") en la hora local de la zona:
// { fecha: "2026-12-15", hora: "18:00", dia: "martes", corto: "mar 15 · 18:00" }
export function horaLocal(isoUtc, tz, idioma = "es") {
  const d = new Date(`${String(isoUtc).slice(0, 16)}:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`hora no válida: ${isoUtc}`);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).map((x) => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  const hora = `${p.hour}:${p.minute}`;
  const dsem = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return { fecha, hora, dia: DIAS[idioma][dsem], corto: `${DIAS_CORTOS[idioma][dsem]} ${+p.day} · ${hora}` };
}

export const nudos = (x, idioma = "es") => `${num(x, idioma)} ${idioma === "es" ? "nudos" : "knots"}`;
export const metros = (x, idioma = "es") => `${num(x, idioma)} m`;
