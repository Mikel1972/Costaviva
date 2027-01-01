// scripts/marketing/reels-datos/franjas.mjs — el robot aprende CUÁNDO
// publicar (2026-12-17, Mikel: «Que el robot aprenda»). Sin IA ni APIs de
// pago: estadística sencilla sobre las métricas reales. Lógica pura:
// test/reels-franjas.test.js.
//
// Casos reales que lo motivaron:
//   - «Vacía el mar» de la costa vasca, sábado 12:00: 35.900 reproducciones,
//     29.200 de alcance, 150 compartidos (~0,5 %), 18,5 s de 24 de media.
//   - Cantabria v1, jueves 08:42, fotograma 0 sin texto: 8 espectadores en
//     30 min, borrado. v5 (gancho desde el fotograma 0), jueves 09:46: ~1.700
//     en 5 h, 0,1 % de compartidos, 11 s de media.
//
// 1. Cada reel medido (metricas.mjs) lleva su franja de publicación (día de
//    la semana y hora LOCAL de su mercado) y unas medidas comparables: el
//    alcance a las 72 h (la primera medida con 72-120 h; los antiguos, la que
//    haya después de 72 h), la retención (visionado medio / duración) y la
//    tasa de compartidos (compartidos / alcance).
// 2. Puntuación de cada reel contra la mediana de su mercado:
//      log2 del alcance relativo (entre −3 y +3)
//    + log2 de la retención relativa (si se sabe la duración)
//    + ½·log2 de la tasa de compartidos relativa.
//    Un reel borrado (Mikel lo quitó porque no funcionaba) vale RECHAZO (−3).
// 3. Media bayesiana por franja (mercado|día|banda) y por formato×tipo de
//    día×banda: (suma + K·media global) / (n + K), con K = 3 reels
//    «fantasma» en la media. Con 1-2 reels la franja apenas se mueve.
// 4. Elegir hueco: para los próximos días libres, valor = a priori del
//    formato + lo aprendido de la franja + lo aprendido del formato en esa
//    banda − un poco por cada día de espera. Las reglas de calendario.mjs
//    (cuota, cadaDias, nunca dos seguidos) ya han decidido el primer día
//    posible; una fecha u hora pedida a mano manda siempre.

import { diaSemana } from "./formato.mjs";
import { ZONA_HORARIA } from "./pieza.mjs";

export { ZONA_HORARIA };

export const K = 3;
export const RECHAZO = -3;
export const ESPERA = 0.15; // por cada día que se retrasa la publicación
export const DIAS_VENTANA = 7;
export const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
// Bandas horarias (hora local del mercado). La de madrugada se aprende pero
// nunca se propone.
export const BANDAS = [
  { id: "madrugada", desde: 0, hasta: 6 },
  { id: "mañana", desde: 6, hasta: 11 },
  { id: "mediodía", desde: 11, hasta: 15 },
  { id: "tarde", desde: 15, hasta: 20 },
  { id: "noche", desde: 20, hasta: 24 },
];
// Hora que se propone dentro de cada banda (la «tarde» de NZ, 19:30 como hasta ahora).
export const HORA_BANDA = {
  es: { mañana: "09:00", mediodía: "12:00", tarde: "18:30", noche: "21:00" },
  pt: { mañana: "09:00", mediodía: "12:00", tarde: "18:30", noche: "21:00" },
  nz: { mañana: "09:00", mediodía: "12:00", tarde: "19:30", noche: "21:00" },
};
// Duración del vídeo por formato cuando el registro no la trae (s).
export const DURACION_FORMATO = { vacia: 24, sst: 17, temporal: 17, corrientes: 17, frentes: 17, bonito: 17, afloramiento: 17, pluma: 17, viento: 17, faros: 16.5 };

const log2 = (x) => Math.log(x) / Math.LN2;
const acotar = (x, a, b) => Math.max(a, Math.min(b, x));
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : +x.toFixed(3));

export function bandaDeHora(h) {
  return BANDAS.find((b) => h >= b.desde && h < b.hasta)?.id ?? "noche";
}
export const tipoDia = (dia) => (dia === 0 || dia === 6 ? "finde" : "laborable");

// Día de la semana (0 = domingo), hora "HH:MM" y banda en la zona horaria.
export function momentoLocal(iso, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  const dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  const h = +p.hour;
  return { fecha: `${p.year}-${p.month}-${p.day}`, dia, diaTexto: DIAS[dia], hora: `${p.hour}:${p.minute}`, banda: bandaDeHora(h) };
}

// Medidas a una edad fija: la primera medida con edad en [desde, hasta) h.
export const HITOS = { h24: [24, 48], h72: [72, 120] };
export function hitoDe(edadHoras) {
  for (const [k, [a, b]] of Object.entries(HITOS)) if (edadHoras >= a && edadHoras < b) return k;
  return null;
}

// Tasas derivadas (null si falta algo).
export function derivadas(m = {}, duracionS = null) {
  const alc = m.alcance ?? null;
  return {
    tasaCompartidos: alc > 0 && m.compartidos != null ? r3(m.compartidos / alc * 100) : null, // %
    tasaGuardados: alc > 0 && m.guardados != null ? r3(m.guardados / alc * 100) : null, // %
    retencion: m.visionado_medio_ms != null && duracionS > 0 ? r3(Math.min(1.5, m.visionado_medio_ms / 1000 / duracionS)) : null,
  };
}

// Lo comparable de un reel: alcance a 72 h, retención y compartidos. Reels
// sin medida de 72 h aún: null (aún no cuentan), salvo si se borró.
export function comparable(r) {
  // Borrado antes de su medida de 72 h = no funcionó (Cantabria v1).
  if (r.borrado && !r.hitos?.h72) return { borrado: true };
  const h = r.hitos?.h72 || (!r.borrado && r.edadHoras >= 72 && r.medidas ? r.medidas : null);
  if (!h) return null;
  const alcance = h.alcance ?? h.reproducciones ?? null;
  if (alcance == null) return null;
  const d = derivadas({ ...h, alcance }, r.duracionS);
  return { alcance, retencion: d.retencion, tasaCompartidos: d.tasaCompartidos };
}

export function mediana(xs) {
  const v = xs.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

function referencias(filas) {
  const ref = {};
  const de = (lista) => ({
    alcance: mediana(lista.map((f) => f.c.alcance)),
    retencion: mediana(lista.map((f) => f.c.retencion)),
    tasaCompartidos: mediana(lista.map((f) => f.c.tasaCompartidos)),
  });
  const medidos = filas.filter((f) => !f.c.borrado);
  const global = de(medidos);
  for (const m of ["es", "nz", "pt"]) {
    const del = medidos.filter((f) => f.mercado === m);
    ref[m] = del.length >= 3 ? de(del) : global;
  }
  return ref;
}

export function puntuarReel(c, ref) {
  if (c.borrado) return RECHAZO;
  if (!ref?.alcance) return 0;
  let s = acotar(log2((c.alcance + 10) / (ref.alcance + 10)), -3, 3);
  if (c.retencion && ref.retencion) s += acotar(log2(c.retencion / ref.retencion), -1.5, 1.5);
  if (c.tasaCompartidos != null && ref.tasaCompartidos != null) s += 0.5 * acotar(log2((c.tasaCompartidos + 0.05) / (ref.tasaCompartidos + 0.05)), -2, 2);
  return s;
}

function sumar(acc, clave, f) {
  const g = (acc[clave] ||= { n: 0, suma: 0, alcances: [], retenciones: [], compartidos: [] });
  g.n += 1;
  g.suma += f.s;
  if (!f.c.borrado) {
    g.alcances.push(f.c.alcance);
    if (f.c.retencion != null) g.retenciones.push(f.c.retencion);
    if (f.c.tasaCompartidos != null) g.compartidos.push(f.c.tasaCompartidos);
  }
}

// Media bayesiana: (suma + K·mu) / (n + K); `relativa` = esa media − mu.
function cerrar(acc, mu) {
  const out = {};
  for (const [k, g] of Object.entries(acc)) {
    const p = (g.suma + K * mu) / (g.n + K);
    out[k] = { n: g.n, media: r3(g.suma / g.n), puntuacion: r3(p), relativa: r3(p - mu), alcance72: mediana(g.alcances), retencion: r3(mediana(g.retenciones)), tasaCompartidos: r3(mediana(g.compartidos)) };
  }
  return out;
}

// reels: los de reels-metricas.json (con `publicacion`, `hitos`, `duracionS`,
// `borrado`). Devuelve el fichero de aprendizaje.
export function aprender(reels, { ahora = new Date().toISOString() } = {}) {
  const filas = [];
  for (const r of reels) {
    if (!r.formato || !r.publicacion) continue;
    const c = comparable(r);
    if (!c) continue;
    filas.push({ r, c, mercado: r.mercado || "es" });
  }
  const ref = referencias(filas);
  for (const f of filas) f.s = puntuarReel(f.c, ref[f.mercado]);
  const mu = {};
  for (const m of ["es", "nz", "pt"]) {
    const del = filas.filter((f) => f.mercado === m);
    mu[m] = del.length ? del.reduce((a, f) => a + f.s, 0) / del.length : 0;
  }
  const muTodo = filas.length ? filas.reduce((a, f) => a + f.s, 0) / filas.length : 0;
  const franjas = {}, formatos = {}, formatoBanda = {};
  const porMercado = { es: {}, nz: {}, pt: {} };
  for (const f of filas) {
    const p = f.r.publicacion;
    sumar((porMercado[f.mercado] ||= {}), `${f.mercado}|${p.diaTexto}|${p.banda}`, f);
    sumar(formatos, f.r.formato, f);
    sumar(formatoBanda, `${f.r.formato}|${tipoDia(p.dia)}|${p.banda}`, f);
  }
  for (const [m, acc] of Object.entries(porMercado)) Object.assign(franjas, cerrar(acc, mu[m] ?? 0));
  return {
    actualizado: ahora,
    nota: "Aprendizaje de los reels (franjas.mjs, sin IA): medias bayesianas hacia la media global (K=3) del alcance a 72 h, la retención y la tasa de compartidos; los borrados cuentan −3. Lo escribe metricas.mjs.",
    k: K,
    referencias: ref,
    mediaGlobal: Object.fromEntries(Object.entries(mu).map(([k, v]) => [k, r3(v)])),
    reels: filas.map((f) => ({ campana: f.r.campana, postId: f.r.postId, mercado: f.mercado, formato: f.r.formato, franja: `${f.r.publicacion.diaTexto} ${f.r.publicacion.hora}`, puntuacion: r3(f.s), ...(f.c.borrado ? { borrado: true } : { alcance72: f.c.alcance, retencion: f.c.retencion, tasaCompartidos: f.c.tasaCompartidos }) })),
    franjas,
    formatos: cerrar(formatos, muTodo),
    formatoBanda: cerrar(formatoBanda, muTodo),
  };
}

// ── A priori (sin datos) ─────────────────────────────────────────────────
// «Vacía el mar»: fin de semana a mediodía (el vasco, sábado 12:00, fue el
// mejor reel con mucho; Cantabria un jueves por la mañana, el peor). El resto:
// la tarde-noche, la hora fuerte de siempre (18:30). Las mañanas de diario
// (los reels de archivo a las 09:00) dieron poco.
export function aPriori(formato, dia, banda) {
  const finde = tipoDia(dia) === "finde";
  if (formato === "vacia") {
    if (finde) return { mediodía: 1, tarde: 0.4, mañana: 0.2, noche: 0.1 }[banda] ?? -1;
    return { mediodía: 0.2, tarde: 0.3, noche: 0.1, mañana: -0.3 }[banda] ?? -1;
  }
  return { tarde: 0.6, noche: 0.4, mediodía: 0.2, mañana: -0.3 }[banda] ?? -1;
}

const masDias = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diaDe = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const fmt = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1).replace(".", ",")}`;

// Valor de publicar el formato en el mercado ese día (AAAA-MM-DD) en esa banda.
export function valorFranja({ formato, mercado, fecha, banda, aprendido = {}, espera = 0 }) {
  const dia = diaDe(fecha);
  const fr = aprendido.franjas?.[`${mercado}|${DIAS[dia]}|${banda}`];
  const fb = aprendido.formatoBanda?.[`${formato}|${tipoDia(dia)}|${banda}`];
  const prior = aPriori(formato, dia, banda);
  const valor = prior + (fr?.relativa ?? 0) + (fb?.relativa ?? 0) - ESPERA * espera;
  return { valor: +valor.toFixed(3), prior, franja: fr || null, formatoBanda: fb || null, dia };
}

const PROPONIBLES = ["mañana", "mediodía", "tarde", "noche"];
const EN_BANDA = { madrugada: "de madrugada", mañana: "por la mañana", mediodía: "a mediodía", tarde: "por la tarde", noche: "por la noche" };

// Elige fecha y hora de publicación.
//   desde: primer día posible (AAAA-MM-DD; ya respeta cadaDias y antelación)
//   dias: cuántos días mirar (1 = ese día: disparadores, que van antes del pico)
//   ocupadas: [{ fecha, mercado }] (Issues abiertos: un borrador por día y mercado)
//   fecha / hora: pedidas (a mano o la secuencia común): mandan siempre.
// Devuelve { fecha, hora, banda, valor, motivo }.
export function elegirFranja({ formato, mercado = "es", desde, dias = DIAS_VENTANA, ocupadas = [], aprendido = {}, fecha = null, hora = null, nombreFormato = formato }) {
  const horas = HORA_BANDA[mercado] || HORA_BANDA.es;
  if (fecha && hora) {
    const banda = bandaDeHora(+hora.slice(0, 2));
    return { fecha, hora, banda, valor: null, motivo: `Hora elegida: ${diaSemana(fecha, "es")} ${hora} — fecha y hora pedidas a mano (mandan sobre lo aprendido).` };
  }
  const tomadas = new Set(ocupadas.filter((o) => (o.mercado || "es") === mercado).map((o) => o.fecha));
  const fechas = [];
  if (fecha) fechas.push(fecha);
  else for (let i = 0; fechas.length < dias && i < 30; i++) { const f = masDias(desde, i); if (!tomadas.has(f)) fechas.push(f); }
  let mejor = null;
  for (const [i, f] of fechas.entries()) {
    for (const banda of PROPONIBLES) {
      const v = valorFranja({ formato, mercado, fecha: f, banda, aprendido, espera: fecha ? 0 : i });
      if (!mejor || v.valor > mejor.valor + 1e-9) mejor = { fecha: f, banda, ...v };
    }
  }
  const h = horas[mejor.banda];
  const n = mejor.franja?.n ?? 0, nf = mejor.formatoBanda?.n ?? 0;
  const aprendidoTxt = n || nf
    ? `mejor franja aprendida para ${nombreFormato} (franja n=${n}${n ? ` ${fmt(mejor.franja.relativa)}` : ""}; ${nombreFormato} ${tipoDia(mejor.dia) === "finde" ? "en fin de semana" : "entre semana"} ${EN_BANDA[mejor.banda]} n=${nf}${nf ? ` ${fmt(mejor.formatoBanda.relativa)}` : ""}; a priori ${fmt(mejor.prior)})`
    : `aún sin reels medidos en esa franja: manda el a priori de ${nombreFormato} (${fmt(mejor.prior)})`;
  const diaFijo = fecha ? " (día fijado: secuencia común o a mano)" : "";
  return { fecha: mejor.fecha, hora: h, banda: mejor.banda, valor: mejor.valor, motivo: `Hora elegida: ${diaSemana(mejor.fecha, "es")} ${h}${diaFijo} — ${aprendidoTxt}.` };
}

// Línea del informe semanal: mejor y peor franja y formato, con números.
export function lineaSemanal(ap) {
  if (!ap?.franjas || !Object.keys(ap.franjas).length) return "Reels (lo aprendido): aún no hay reels medidos a 72 h.";
  const fr = Object.entries(ap.franjas).sort((a, b) => b[1].relativa - a[1].relativa);
  const fo = Object.entries(ap.formatos || {}).sort((a, b) => b[1].relativa - a[1].relativa);
  const miles = (x) => (x == null ? "—" : Math.round(x).toLocaleString("es-ES"));
  const nombre = (k) => { const p = k.split("|"); return p.length === 3 ? `${p[1]} ${p[2]} (${p[0]})` : k; };
  const f = ([k, g]) => `${nombre(k)} (${fmt(g.relativa)}, n=${g.n}, alcance 72 h ${miles(g.alcance72)})`;
  const partes = [`mejor franja ${f(fr[0])}`];
  if (fr.length > 1) partes.push(`peor ${f(fr.at(-1))}`);
  if (fo.length) partes.push(`mejor formato ${f(fo[0])}`);
  if (fo.length > 1) partes.push(`peor ${f(fo.at(-1))}`);
  return `Reels (lo aprendido, ${ap.reels?.length ?? 0} reels): ${partes.join("; ")}.`;
}
