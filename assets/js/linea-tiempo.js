// assets/js/linea-tiempo.js
//
// «Línea de tiempo» de la matriz de momentos en admin.html (2026-12-04,
// Mikel: «que TODAS las variables, fases lunares, TODO, esté recogido ahí, y
// que se superpongan las capturas, por especialidad»). Solo admin, nunca para
// usuarios (test/linea-tiempo.test.js lo comprueba).
//
// Franjas apiladas con el mismo eje de tiempo (small multiples), una por
// variable: sol (sombreado de fondo en todas), luna, marea, presión, viento,
// oleaje, mar de fondo, agua y aire, lluvia y nubes, turbidez, clorofila y
// frentes, corriente, caudal del río y el índice de las especies elegidas.
// Encima, las capturas: una línea vertical fina que cruza todas las franjas,
// color = especie, forma = modalidad (costa ●, barco ▲, submarina ◆); picadas
// en pequeño; intentos sin captura como banda gris tenue; observaciones de
// terceros con borde discontinuo.
//
// De dónde salen los datos: las series por spot de Supabase Storage
// (scripts/series/series.mjs: un JSON por spot y mes, gzip + base64), que el
// navegador descomprime con DecompressionStream («gzip», nativo, sin
// librerías). Sol, luna, coeficiente y pleamar/bajamar se calculan aquí, como
// en la matriz. Las capturas, de admin_matriz_momentos() (es_admin()).
//
// Puro (sin DOM): devuelve SVG como texto; admin.html lo pinta y escucha los
// toques. Funciona en el navegador y en Node 20 (los tests).

import { faseLunar, solDelDia, calcularVentana } from "./ventana-actividad.js";
import { coeficienteMareaAstronomico } from "./reglas-expertas.js";
import { solLuna } from "./sol-luna.js";
import { msDeEtiqueta } from "./regiones.js";
import { buscoEspecie } from "./objetivo-salida.js";

export const URL_SERIES = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas/series/";

// ---------------------------------------------------------------------------
// Fechas y periodos
// ---------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, "0");
export const sumarDias = (iso, d) => new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
export function diasDelMes(mes) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}
export function mesSiguiente(mes, n = 1) {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}
const ultimoDia = (mes) => `${mes}-${pad(diasDelMes(mes))}`;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_SEMANA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();

export const PERIODOS = [
  ["semana", "Semana"],
  ["mes", "Mes"],
  ["tres_meses", "3 meses"],
  ["temporada", "Temporada"],
  ["ano", "Año"],
];
const ESTACIONES = [[12, 1, 2, "invierno"], [3, 4, 5, "primavera"], [6, 7, 8, "verano"], [9, 10, 11, "otoño"]];

// Rango [desde, hasta] (días locales, inclusive) del periodo que contiene `ancla`.
export function rangoPeriodo(tipo, ancla) {
  const mes = ancla.slice(0, 7), ano = ancla.slice(0, 4), m = Number(ancla.slice(5, 7));
  if (tipo === "semana") {
    const desde = sumarDias(ancla, -((diaSemana(ancla) + 6) % 7)); // lunes
    return { desde, hasta: sumarDias(desde, 6), etiqueta: `Semana del ${Number(desde.slice(8))} de ${MESES_LARGOS[Number(desde.slice(5, 7)) - 1]} de ${desde.slice(0, 4)}` };
  }
  if (tipo === "tres_meses") {
    const ini = mesSiguiente(mes, -2);
    return { desde: `${ini}-01`, hasta: ultimoDia(mes), etiqueta: `${MESES[Number(ini.slice(5)) - 1]} – ${MESES[m - 1]} ${ano}` };
  }
  if (tipo === "temporada") {
    const [a, , c, nombre] = ESTACIONES.find((e) => e.slice(0, 3).includes(m));
    const anoIni = a === 12 && m !== 12 ? Number(ano) - 1 : Number(ano);
    const ini = `${anoIni}-${pad(a)}`;
    const fin = `${a === 12 ? anoIni + 1 : anoIni}-${pad(c)}`;
    return { desde: `${ini}-01`, hasta: ultimoDia(fin), etiqueta: `${nombre[0].toUpperCase()}${nombre.slice(1)} ${a === 12 ? `${anoIni}-${String(anoIni + 1).slice(2)}` : anoIni}` };
  }
  if (tipo === "ano") return { desde: `${ano}-01-01`, hasta: `${ano}-12-31`, etiqueta: `Año ${ano}` };
  return { desde: `${mes}-01`, hasta: ultimoDia(mes), etiqueta: `${MESES_LARGOS[m - 1][0].toUpperCase()}${MESES_LARGOS[m - 1].slice(1)} de ${ano}` };
}

// La flecha ← (paso -1) o → (paso 1): nueva ancla.
export function moverPeriodo(tipo, ancla, paso) {
  if (tipo === "semana") return sumarDias(ancla, 7 * paso);
  const meses = { mes: 1, tres_meses: 3, temporada: 3, ano: 12 }[tipo] || 1;
  return `${mesSiguiente(ancla.slice(0, 7), meses * paso)}-01`;
}

export function mesesDeRango(desde, hasta) {
  const out = [];
  for (let m = desde.slice(0, 7); m <= hasta.slice(0, 7); m = mesSiguiente(m)) out.push(m);
  return out;
}

// ---------------------------------------------------------------------------
// Series de Storage: un mes de un spot es un JSON pequeño con `datos` = gzip
// en base64 (scripts/series/series.mjs codificar). Se descomprime con
// DecompressionStream, nativo del navegador (y de Node 20).
// ---------------------------------------------------------------------------
export const rutaMes = (slug, mes) => `${slug}/${mes}.json`;
export const rutaRios = (mes) => `rios/${mes}.json`;

export async function decodificarMes(envoltorio) {
  const b64 = typeof envoltorio === "string" ? JSON.parse(envoltorio).datos : envoltorio?.datos;
  if (!b64) return null;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(flujo).text());
}

// Hora a hora entre desde y hasta (incluidos), en el formato de la serie de
// la matriz (serieDeMeses de scripts/series/series.mjs, mismos nombres, para
// que calcularVentana sirva tal cual). Los meses que faltan dan horas vacías:
// el eje de tiempo es siempre continuo.
export function horasDeMeses(meses, desde, hasta, factorOla = 1) {
  const porMes = new Map((meses || []).filter(Boolean).map((m) => [m.mes, m]));
  const out = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) {
    const m = porMes.get(d.slice(0, 7));
    const base = (Number(d.slice(8, 10)) - 1) * 24;
    for (let h = 0; h < 24; h++) {
      const i = base + h;
      const g = (k) => (m?.vars?.[k]?.[i] ?? null);
      const ola = g("ola"), corr = g("corriente");
      out.push({
        hora: `${d}T${pad(h)}:00`, nivelMar: g("nivel"), ola: ola === null ? null : +(ola * factorOla).toFixed(2), tempAgua: g("agua"),
        viento: g("viento"), vientoDir: g("viento_dir"), presion: g("presion"), lluvia: g("lluvia"),
        olaPeriodo: g("ola_periodo"), olaDir: g("ola_dir"), fondo: g("fondo"), fondoPeriodo: g("fondo_periodo"),
        corrienteMs: corr === null ? null : +(corr / 3.6).toFixed(2), corrienteDir: g("corriente_dir"),
        aire: g("aire"), racha: g("racha"), nubes: g("nubes"),
        dia: m?.dias?.[d] || null,
      });
    }
  }
  return out;
}

// Río del spot (assets/datos/rios.json): clave de aforo real o null.
export function rioDeSpot(rios, slug) {
  const r = (rios || []).find((x) => x?.spotCosta === slug);
  if (!r) return null;
  return { rio: r.rio, clave: r.puntos?.find((p) => p.slugCaudal)?.slugCaudal || null };
}

// ---------------------------------------------------------------------------
// Modelo: todas las variables por hora y por día, con lo calculado (sol,
// luna, coeficiente, pleamares y bajamares).
// ---------------------------------------------------------------------------
const num = (x) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? null : Number(x));
const CLOROFILA = { baja: 1, moderada: 2, alta: 3 };

// Altura del sol -12° (fin del crepúsculo náutico): la misma fórmula de
// solDelDia (ventana-actividad.js) con otro umbral.
export function solAUmbral(fechaISO, lat, lon, umbralGrados) {
  const RAD = Math.PI / 180;
  const [a, m, d] = fechaISO.split("-").map(Number);
  const n = Math.round(Date.UTC(a, m - 1, d, 12) / 864e5 + 2440587.5 - 2451545.0 + 0.0008);
  const j = n - lon / 360;
  const M = (357.5291 + 0.98560028 * j) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const jt = 2451545.0 + j + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const decl = Math.asin(Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD));
  const cosW = (Math.sin(umbralGrados * RAD) - Math.sin(lat * RAD) * Math.sin(decl)) / (Math.cos(lat * RAD) * Math.cos(decl));
  if (cosW < -1 || cosW > 1) return null;
  const w = Math.acos(cosW) / RAD;
  const aMs = (x) => (x - 2440587.5) * 864e5;
  return { sube: aMs(jt - w / 360), baja: aMs(jt + w / 360) };
}

// Pleamares y bajamares: máximos y mínimos locales del nivel (±3 h), sin
// repetir el mismo tipo seguido.
export function extremosMarea(niveles) {
  const out = [];
  for (let i = 3; i < niveles.length - 3; i++) {
    const v = niveles[i];
    if (!Number.isFinite(v)) continue;
    let max = true, min = true;
    for (let k = i - 3; k <= i + 3; k++) {
      if (k === i) continue;
      const x = niveles[k];
      if (!Number.isFinite(x)) { max = min = false; break; }
      if (x > v || (x === v && k < i)) max = false;
      if (x < v || (x === v && k < i)) min = false;
    }
    if (!max && !min) continue;
    const tipo = max ? "pleamar" : "bajamar";
    if (out.length && out[out.length - 1].tipo === tipo) {
      const prev = out[out.length - 1];
      if ((tipo === "pleamar" && v > prev.v) || (tipo === "bajamar" && v < prev.v)) out[out.length - 1] = { i, v, tipo };
      continue;
    }
    out.push({ i, v, tipo });
  }
  return out;
}

export const iluminacionLuna = (fraccion) => Math.round(((1 - Math.cos(2 * Math.PI * fraccion)) / 2) * 100);

// horas: horasDeMeses(...). lugar: { lat, lon, zona }. caudales: Map fecha ->
// m³/s (o null). indices: { especieId: [p por hora] }.
export function construirModelo(horas, { lat, lon, zona }, { caudales = null, indices = {}, lunaSalidas = true } = {}) {
  const n = horas.length;
  const dias = [];
  for (let k = 0; k < n; k += 24) {
    const fecha = horas[k].hora.slice(0, 10);
    const ms12 = msDeEtiqueta(`${fecha}T12:00`, zona);
    const media = ms12 - 12 * 3600e3; // medianoche local (aprox. el día del cambio de hora)
    const enHoras = (ms) => (Number.isFinite(ms) ? k + (ms - media) / 3600e3 : null);
    const sol = solDelDia(fecha, lat, lon);
    const nautico = solAUmbral(fecha, lat, lon, -12);
    const fase = faseLunar(ms12);
    const dia = {
      fecha, i: k,
      amanecer: enHoras(sol?.amanecer), anochecer: enHoras(sol?.anochecer),
      alba: enHoras(nautico?.sube), ocaso: enHoras(nautico?.baja),
      luna_pct: iluminacionLuna(fase.fraccion), luna_fase: fase.nombre, luna_fraccion: fase.fraccion,
      coeficiente: coeficienteMareaAstronomico(ms12),
      caudal: caudales?.get?.(fecha) ?? null,
      turbidez: num(horas[k].dia?.turbidez_sat), frente_km: num(horas[k].dia?.frente_km), frente_clorofila_km: num(horas[k].dia?.frente_clorofila_km),
      clorofila: CLOROFILA[horas[k].dia?.clorofila_nivel] ?? null, clorofila_texto: horas[k].dia?.clorofila_nivel ?? null,
    };
    if (lunaSalidas) {
      const sl = solLuna(ms12, lat, lon);
      dia.luna_sale = Number.isFinite(sl.luna_min_salida) ? enHoras(ms12 + sl.luna_min_salida * 60000) : null;
      dia.luna_se_pone = Number.isFinite(sl.luna_min_puesta) ? enHoras(ms12 + sl.luna_min_puesta * 60000) : null;
    }
    dias.push(dia);
  }
  const col = (k) => horas.map((h) => num(h[k]));
  const v = {
    nivel: col("nivelMar"), presion: col("presion"), viento: col("viento"), racha: col("racha"), viento_dir: col("vientoDir"),
    ola: col("ola"), ola_periodo: col("olaPeriodo"), ola_dir: col("olaDir"), fondo: col("fondo"), fondo_periodo: col("fondoPeriodo"),
    agua: col("tempAgua"), aire: col("aire"), lluvia: col("lluvia"), nubes: col("nubes"), corriente: col("corrienteMs"), corriente_dir: col("corrienteDir"),
  };
  v.presion_3h = v.presion.map((p, i) => (p !== null && v.presion[i - 3] !== null && v.presion[i - 3] !== undefined ? +(p - v.presion[i - 3]).toFixed(1) : null));
  // Lo diario, extendido a cada hora del día (para pintarlo como escalón).
  const porHora = (k) => horas.map((_, i) => dias[Math.floor(i / 24)]?.[k] ?? null);
  for (const k of ["luna_pct", "coeficiente", "caudal", "turbidez", "frente_km", "frente_clorofila_km", "clorofila"]) v[k] = porHora(k);
  for (const [id, ps] of Object.entries(indices || {})) v[`indice:${id}`] = ps;
  return { horas: horas.map((h) => h.hora), n, dias, v, extremos: extremosMarea(v.nivel), lugar: { lat, lon, zona } };
}

// Índice de cada especie elegida (motor de la app, ventana-actividad.js).
export function indicesDeEspecies(datos, horas, ids, ctx) {
  const out = {};
  for (const id of ids || []) {
    const e = datos?.especies?.find((x) => x.id === id);
    if (!e) continue;
    try {
      const res = calcularVentana(e, datos.reglas_por_defecto, horas, {
        ...ctx, reglasModalidad: datos.reglas_por_modalidad, reglasExpertas: datos.reglas_expertas, b0: datos.indice?.b0_logodds ?? 0,
      });
      out[id] = res.map((r) => (r && Number.isFinite(r.puntuacion) && !r.prohibida ? r.puntuacion : null));
    } catch { /* una especie que falla no tumba el resto */ }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Franjas: qué se pinta en cada una. `lineas`: [clave, color, estilo]; eje
// propio por línea si `eje: "propio"`. Las que no tienen ningún dato en el
// periodo salen plegadas con «sin datos».
// ---------------------------------------------------------------------------
export const FRANJAS = [
  { id: "luna", titulo: "Luna", unidad: "% iluminada", lineas: [["luna_pct", "#8E7CC3"]], min: 0, max: 100 },
  { id: "marea", titulo: "Marea", unidad: "m · coeficiente", lineas: [["nivel", "#2E86AB"], ["coeficiente", "#9DB4C0", "discontinua", "propio"]] },
  { id: "presion", titulo: "Presión", unidad: "hPa · barras: cambio en 3 h", lineas: [["presion", "#5C4D7D"]], barras: "presion_3h" },
  { id: "viento", titulo: "Viento", unidad: "km/h · rachas · dirección", lineas: [["viento", "#3B8B5A"], ["racha", "#9CCBAA", "fina"]], flechas: "viento_dir", min: 0 },
  { id: "oleaje", titulo: "Oleaje", unidad: "m · periodo (s) · dirección", lineas: [["ola", "#1F6FB2"], ["ola_periodo", "#8FB8DE", "discontinua", "propio"]], flechas: "ola_dir", min: 0 },
  { id: "fondo", titulo: "Mar de fondo", unidad: "m · periodo (s)", lineas: [["fondo", "#2A9D8F"], ["fondo_periodo", "#9AD1C9", "discontinua", "propio"]], min: 0 },
  { id: "temperatura", titulo: "Temperatura", unidad: "agua · aire (°C)", lineas: [["agua", "#E07A5F"], ["aire", "#F2B5A0", "discontinua"]] },
  { id: "lluvia", titulo: "Lluvia y nubes", unidad: "mm · nubes %", lineas: [["nubes", "#B8B8C0", "area", "propio"]], barras_valor: "lluvia", min: 0 },
  { id: "turbidez", titulo: "Turbidez", unidad: "saturación de la cámara", lineas: [["turbidez", "#A0785A", "escalon"]] },
  { id: "frentes", titulo: "Clorofila y frentes", unidad: "km al frente · clorofila 1-3", lineas: [["frente_km", "#6A994E", "escalon"], ["clorofila", "#A7C957", "escalon", "propio"]], min: 0 },
  { id: "corriente", titulo: "Corriente", unidad: "m/s · dirección", lineas: [["corriente", "#4D908E"]], flechas: "corriente_dir", min: 0 },
  { id: "caudal", titulo: "Caudal del río", unidad: "m³/s", lineas: [["caudal", "#277DA1", "escalon"]], min: 0 },
  { id: "indice", titulo: "Índice de la especie", unidad: "0-100", lineas: [], min: 0, max: 100 },
];

export const COLORES_ESPECIE = ["#E4572E", "#1B998B", "#C5283D", "#F2A541", "#6A4C93", "#2E86AB", "#8AC926", "#FF595E", "#3D405B", "#B56576"];
export function colorEspecie(id, orden = []) {
  const k = orden.indexOf(id);
  if (k >= 0) return COLORES_ESPECIE[k % COLORES_ESPECIE.length];
  let h = 0;
  for (const c of String(id || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES_ESPECIE[h % COLORES_ESPECIE.length];
}
export const FORMAS = { costa: "●", embarcacion: "▲", submarina: "◆" };
export const NOMBRE_MODALIDAD = { costa: "costa", embarcacion: "barco", submarina: "submarina" };

const tieneDatos = (arr) => (arr || []).some((x) => x !== null && x !== undefined);
export function franjasDe(modelo, especiesIndice = []) {
  return FRANJAS.map((f) => {
    const lineas = f.id === "indice" ? especiesIndice.map((id, k) => [`indice:${id}`, colorEspecie(id, especiesIndice), k ? "normal" : "normal", null, id]) : f.lineas;
    const claves = [...lineas.map((l) => l[0]), f.barras, f.barras_valor].filter(Boolean);
    const conDatos = claves.some((k) => tieneDatos(modelo.v[k]));
    return { ...f, lineas, conDatos };
  });
}

// ---------------------------------------------------------------------------
// Capturas, picadas, intentos y observaciones encima (de la matriz).
// opciones: { spot, region (si se quieren las de toda la región), especies
// (ids; vacío = todas), modalidad (null = todas) }.
// ---------------------------------------------------------------------------
export function marcadoresDe(filas, horasModelo, { spot = null, region = null, especies = [], modalidad = null } = {}) {
  const indice = new Map(horasModelo.map((h, i) => [h, i]));
  const pos = (fecha, hhmm) => {
    if (!fecha || !hhmm) return null;
    const i = indice.get(`${fecha}T${hhmm.slice(0, 2)}:00`);
    return i === undefined ? null : i + Number(hhmm.slice(3, 5) || 0) / 60;
  };
  const filtroEsp = new Set(especies || []);
  const out = [];
  for (const f of filas || []) {
    if (modalidad && f.modalidad !== modalidad) continue;
    if (region ? f.region !== region : spot && f.spot_serie !== spot) continue;
    const x = pos(f.fecha, f.hora_local);
    if (x === null) continue;
    const obj = f.datos?.objetivo || { origen: f.objetivo_origen || "desconocido", especies: [] };
    const base = { x, clave: f.clave, modalidad: f.modalidad || "costa", especie: f.especie || null };
    if (f.tipo === "captura" || f.tipo === "observada") {
      if (filtroEsp.size && !filtroEsp.has(f.especie)) continue;
      out.push({ ...base, tipo: f.tipo, observada: f.tipo === "observada" });
    } else if (f.tipo === "picada") {
      if (filtroEsp.size && ![...filtroEsp].some((e) => buscoEspecie(obj, e) !== "no")) continue;
      out.push({ ...base, tipo: "picada" });
    } else if (f.tipo === "nada") {
      // Intento sin captura: si se filtra por especie, solo si se buscaba.
      if (filtroEsp.size && ![...filtroEsp].some((e) => buscoEspecie(obj, e) === "si" || buscoEspecie(obj, e) === "generico")) continue;
      const s = f.datos?.salida;
      let a = s?.inicio ? pos(s.fecha || f.fecha, s.inicio) : null, b = s?.fin ? pos(s.fin_fecha || f.fecha, s.fin) : null;
      if (a === null || b === null || b <= a) { a = x - 2; b = x + 2; }
      out.push({ ...base, tipo: "nada", desde: a, hasta: b, desconocido: obj.origen === "desconocido" });
    }
  }
  return out;
}

// Especies de las capturas, de más a menos (para el índice con «Todas»).
export function especiesDeMarcadores(marcadores) {
  const n = new Map();
  for (const m of marcadores || []) if ((m.tipo === "captura" || m.tipo === "observada") && m.especie) n.set(m.especie, (n.get(m.especie) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
}

// ---------------------------------------------------------------------------
// SVG
// ---------------------------------------------------------------------------
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (v) => (v === null || !Number.isFinite(v) ? "–" : (Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(1)).toString().replace(".", ","));

// Reduce una serie horaria a una por columna de píxeles (media del cubo), para
// que un año vaya fluido. Devuelve [{x (hora fraccional), v}] con null en huecos.
export function reducir(valores, horasPorPunto, modo = "media") {
  const out = [];
  const paso = Math.max(1, Math.floor(horasPorPunto));
  for (let i = 0; i < valores.length; i += paso) {
    let s = 0, c = 0, mx = null;
    for (let k = i; k < Math.min(valores.length, i + paso); k++) {
      const v = valores[k];
      if (v === null || v === undefined) continue;
      s += v; c++;
      if (mx === null || v > mx) mx = v;
    }
    out.push({ x: i + Math.min(paso, valores.length - i) / 2, v: c ? (modo === "max" ? mx : modo === "suma" ? s : s / c) : null });
  }
  return out;
}

function rangoDe(arrs, min = null, max = null) {
  let a = Infinity, b = -Infinity;
  for (const arr of arrs) for (const v of arr) if (v !== null && v !== undefined) { if (v < a) a = v; if (v > b) b = v; }
  if (!Number.isFinite(a)) return [0, 1];
  if (min !== null) a = Math.min(a, min);
  if (max !== null) b = Math.max(b, max);
  if (a === b) { a -= 1; b += 1; }
  return [a, b];
}

function camino(puntos, px, py, escalon = false) {
  let d = "", abierto = false, prevY = null;
  for (const p of puntos) {
    if (p.v === null) { abierto = false; continue; }
    const x = px(p.x).toFixed(1), y = py(p.v).toFixed(1);
    if (!abierto) { d += `M${x} ${y}`; abierto = true; }
    else if (escalon) d += `H${x}V${y}`;
    else d += `L${x} ${y}`;
    prevY = y;
  }
  return prevY === null ? "" : d;
}

function flecha(x, y, grados, color, largo = 7) {
  // Dirección meteorológica «de dónde viene»: la flecha apunta hacia donde va.
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(grados + 180) % 360})"><path d="M0 ${-largo / 2}V${largo / 2}M-2.5 ${largo / 2 - 3}L0 ${largo / 2}L2.5 ${largo / 2 - 3}" stroke="${color}" stroke-width="1.2" fill="none"/></g>`;
}

// Marcas del eje de tiempo según la duración.
function marcasTiempo(modelo) {
  const dias = modelo.dias;
  const out = [];
  if (dias.length <= 10) for (const d of dias) out.push({ x: d.i, texto: `${DIAS_SEMANA[diaSemana(d.fecha)]} ${Number(d.fecha.slice(8))}`, fuerte: true });
  else if (dias.length <= 45) for (const d of dias) { const n = Number(d.fecha.slice(8)); if (n === 1 || n % 5 === 0) out.push({ x: d.i, texto: n === 1 ? `1 ${MESES[Number(d.fecha.slice(5, 7)) - 1]}` : String(n), fuerte: n === 1 }); }
  else for (const d of dias) if (d.fecha.endsWith("-01")) out.push({ x: d.i, texto: MESES[Number(d.fecha.slice(5, 7)) - 1], fuerte: true });
  return out;
}

// La línea de tiempo entera: un único SVG (las líneas de las capturas cruzan
// todas las franjas). opciones: { ancho, especiesIndice, marcadores,
// ordenEspecies, altoFranja }.
export function svgLineaTiempo(modelo, { ancho = 360, especiesIndice = [], marcadores = [], ordenEspecies = [], altoFranja = 62 } = {}) {
  const ml = 6, mr = 34, cabecera = 34, titulo = 15, plegada = 20;
  const w = Math.max(200, ancho), util = w - ml - mr;
  const n = Math.max(1, modelo.n);
  const px = (x) => ml + (x / n) * util;
  const horasPorPunto = n / Math.max(60, util); // ~1 punto por píxel
  const franjas = franjasDe(modelo, especiesIndice);
  const partes = [];
  let y = cabecera;
  const zonas = [];
  for (const f of franjas) {
    const alto = f.conDatos ? titulo + altoFranja : plegada;
    zonas.push({ f, y0: y, y1: y + alto });
    y += alto + 4;
  }
  const altoTotal = y + 4;
  partes.push(`<svg viewBox="0 0 ${w} ${altoTotal}" width="100%" role="img" aria-label="Línea de tiempo con todas las variables y las capturas" style="display:block; font-family:inherit; touch-action:pan-y;">`);
  // 1) Sol: noche y crepúsculo como sombreado de fondo en todas las franjas.
  for (const d of modelo.dias) {
    const a = d.alba ?? d.amanecer, b = d.ocaso ?? d.anochecer;
    const rect = (x0, x1, op) => (x1 > x0 ? `<rect x="${px(Math.max(0, x0)).toFixed(1)}" y="${cabecera}" width="${Math.max(0.3, px(Math.min(n, x1)) - px(Math.max(0, x0))).toFixed(1)}" height="${altoTotal - cabecera}" fill="#1A2B4C" fill-opacity="${op}"/>` : "");
    if (d.amanecer === null || d.anochecer === null) continue;
    partes.push(rect(d.i, a, 0.16), rect(a, d.amanecer, 0.08), rect(d.anochecer, b, 0.08), rect(b, d.i + 24, 0.16));
  }
  // 2) Eje de tiempo arriba (debajo de los símbolos de las capturas).
  for (const m of marcasTiempo(modelo)) {
    partes.push(`<line x1="${px(m.x).toFixed(1)}" x2="${px(m.x).toFixed(1)}" y1="${cabecera - 6}" y2="${altoTotal}" stroke="currentColor" stroke-opacity="${m.fuerte ? 0.18 : 0.08}"/>`);
    partes.push(`<text x="${(px(m.x) + 2).toFixed(1)}" y="${cabecera - 8}" font-size="10" fill="currentColor" fill-opacity="0.7">${esc(m.texto)}</text>`);
  }
  // 3) Franjas.
  for (const { f, y0, y1 } of zonas) {
    partes.push(`<line x1="${ml}" x2="${w - mr}" y1="${y1 + 2}" y2="${y1 + 2}" stroke="currentColor" stroke-opacity="0.12"/>`);
    if (!f.conDatos) {
      partes.push(`<text x="${ml + 2}" y="${y0 + 13}" font-size="11" fill="currentColor" fill-opacity="0.55"><tspan font-weight="700">${esc(f.titulo)}</tspan> · sin datos</text>`);
      continue;
    }
    const top = y0 + titulo, bot = y1 - 2;
    partes.push(`<text x="${ml + 2}" y="${y0 + 11}" font-size="11" fill="currentColor"><tspan font-weight="700">${esc(f.titulo)}</tspan><tspan fill-opacity="0.6"> · ${esc(f.unidad)}</tspan></text>`);
    const principales = f.lineas.filter((l) => l[3] !== "propio");
    const [a, b] = rangoDe(principales.map((l) => modelo.v[l[0]] || []), f.min ?? null, f.max ?? null);
    const py = (v) => bot - ((v - a) / (b - a)) * (bot - top);
    if (principales.length) {
      partes.push(`<text x="${w - mr + 3}" y="${top + 8}" font-size="9" fill="currentColor" fill-opacity="0.7">${fmt(b)}</text><text x="${w - mr + 3}" y="${bot}" font-size="9" fill="currentColor" fill-opacity="0.7">${fmt(a)}</text>`);
    }
    // Barras: lluvia (mm, suma por cubo) o cambio de presión en 3 h.
    if (f.barras_valor) {
      const pts = reducir(modelo.v[f.barras_valor], horasPorPunto, "suma");
      const mx = Math.max(0.1, ...pts.map((p) => p.v || 0));
      const bw = Math.max(0.8, util / pts.length - 0.2);
      for (const p of pts) if (p.v) partes.push(`<rect x="${(px(p.x) - bw / 2).toFixed(1)}" y="${(bot - (p.v / mx) * (bot - top)).toFixed(1)}" width="${bw.toFixed(1)}" height="${((p.v / mx) * (bot - top)).toFixed(1)}" fill="#3A6EA5" fill-opacity="0.8"/>`);
      partes.push(`<text x="${w - mr + 3}" y="${top + 8}" font-size="9" fill="#3A6EA5">${fmt(mx)} mm</text>`);
    }
    for (const l of f.lineas) {
      const [clave, color, estilo = "normal", eje] = l;
      const arr = modelo.v[clave];
      if (!tieneDatos(arr)) continue;
      let pyL = py;
      if (eje === "propio") {
        const [c, d] = rangoDe([arr]);
        pyL = (v) => bot - ((v - c) / (d - c)) * (bot - top);
        if (estilo !== "area") partes.push(`<text x="${w - mr + 3}" y="${(top + bot) / 2 + 3}" font-size="9" fill="${color}">${fmt(c)}-${fmt(d)}</text>`);
      }
      const pts = reducir(arr, horasPorPunto, clave === "ola" || clave === "racha" ? "max" : "media");
      const d = camino(pts, px, pyL, estilo === "escalon");
      if (!d) continue;
      if (estilo === "area") {
        const [c, dd] = [0, 100];
        const pyA = (v) => bot - ((v - c) / (dd - c)) * (bot - top);
        partes.push(`<path d="${camino(pts, px, pyA)}" stroke="${color}" stroke-width="1" fill="none" stroke-opacity="0.9"/>`);
        continue;
      }
      partes.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${estilo === "fina" ? 0.9 : 1.6}"${estilo === "discontinua" ? ` stroke-dasharray="3 2"` : ""} stroke-linejoin="round"/>`);
    }
    if (f.barras) {
      const pts = reducir(modelo.v[f.barras], horasPorPunto);
      const mx = Math.max(1, ...pts.map((p) => Math.abs(p.v || 0)));
      const medio = bot - (bot - top) * 0.18, alto = (bot - top) * 0.16;
      const bw = Math.max(0.8, util / pts.length - 0.2);
      for (const p of pts) if (p.v) partes.push(`<rect x="${(px(p.x) - bw / 2).toFixed(1)}" y="${(p.v > 0 ? medio - (p.v / mx) * alto : medio).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Math.abs(p.v / mx) * alto).toFixed(1)}" fill="${p.v > 0 ? "#2E86AB" : "#C5283D"}" fill-opacity="0.75"/>`);
    }
    if (f.flechas && tieneDatos(modelo.v[f.flechas])) {
      const cada = Math.max(3, Math.ceil(n / Math.max(4, Math.floor(util / 26))));
      const col = f.lineas[0][1];
      for (let i = Math.floor(cada / 2); i < n; i += cada) {
        const g = modelo.v[f.flechas][i];
        if (g !== null && g !== undefined) partes.push(flecha(px(i), top + 6, g, col));
      }
    }
    // Extras de cada franja.
    if (f.id === "marea" && n <= 24 * 45) {
      for (const e of modelo.extremos) partes.push(`<circle cx="${px(e.i + 0.5).toFixed(1)}" cy="${py(e.v).toFixed(1)}" r="${n <= 24 * 10 ? 2.6 : 1.6}" fill="${e.tipo === "pleamar" ? "#2E86AB" : "var(--superficie, #fff)"}" stroke="#2E86AB" stroke-width="1"><title>${e.tipo === "pleamar" ? "Pleamar" : "Bajamar"} ${esc(modelo.horas[e.i]?.replace("T", " "))}</title></circle>`);
      if (n <= 24 * 10) for (const d of modelo.dias) partes.push(`<text x="${(px(d.i + 12)).toFixed(1)}" y="${top + 8}" font-size="9" text-anchor="middle" fill="currentColor" fill-opacity="0.65">c${d.coeficiente}</text>`);
    }
    if (f.id === "luna") {
      let prev = null;
      for (const d of modelo.dias) {
        const clave = /nueva|llena|cuarto/.test(d.luna_fase) ? d.luna_fase : null;
        const nueva = prev !== null && d.luna_fase !== prev;
        prev = d.luna_fase;
        if (clave && nueva && (n <= 24 * 100 || /nueva|llena/.test(clave))) partes.push(`<text x="${Math.min(w - mr - 30, Math.max(ml + 30, px(d.i + 12))).toFixed(1)}" y="${top + 8}" font-size="9" text-anchor="middle" fill="currentColor" fill-opacity="0.75">${esc(clave === "luna nueva" ? "● nueva" : clave === "luna llena" ? "○ llena" : clave.replace("cuarto ", "c. "))}</text>`);
        if (n <= 24 * 31) {
          if (d.luna_sale !== null && d.luna_sale !== undefined && d.luna_sale >= d.i && d.luna_sale < d.i + 24) partes.push(`<text x="${px(d.luna_sale).toFixed(1)}" y="${bot}" font-size="8" text-anchor="middle" fill="#8E7CC3"><title>Sale la luna</title>↑</text>`);
          if (d.luna_se_pone !== null && d.luna_se_pone !== undefined && d.luna_se_pone >= d.i && d.luna_se_pone < d.i + 24) partes.push(`<text x="${px(d.luna_se_pone).toFixed(1)}" y="${bot}" font-size="8" text-anchor="middle" fill="#8E7CC3"><title>Se pone la luna</title>↓</text>`);
        }
      }
    }
    if (f.id === "indice" && especiesIndice.length) {
      partes.push(`<text x="${ml + 2}" y="${bot - 2}" font-size="9" fill="currentColor" fill-opacity="0.75">${especiesIndice.map((id) => `<tspan fill="${colorEspecie(id, especiesIndice)}">■</tspan> ${esc(id)}`).join("  ")}</text>`);
    }
  }
  // 4) Intentos sin captura: banda gris tenue durante la salida.
  for (const m of marcadores.filter((x) => x.tipo === "nada")) {
    const x0 = px(Math.max(0, m.desde)), x1 = px(Math.min(n, m.hasta));
    partes.push(`<rect x="${x0.toFixed(1)}" y="${cabecera}" width="${Math.max(1.5, x1 - x0).toFixed(1)}" height="${altoTotal - cabecera}" fill="#8E8E93" fill-opacity="${m.desconocido ? 0.07 : 0.13}" data-clave="${esc(m.clave)}" style="cursor:pointer"><title>Intento sin captura${m.desconocido ? " (no se sabe qué se buscaba)" : ""}</title></rect>`);
  }
  // 5) Capturas y picadas: línea vertical que cruza todas las franjas y su
  //    símbolo arriba. Zona de toque de 14 px.
  const orden = ["picada", "observada", "captura"];
  for (const m of marcadores.filter((x) => x.tipo !== "nada").sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo))) {
    const x = px(m.x);
    const color = m.tipo === "picada" ? "#F2A541" : colorEspecie(m.especie, ordenEspecies);
    const r = m.tipo === "picada" ? 3 : 5.5;
    const yS = m.tipo === "picada" ? 7 : 9;
    const forma = m.modalidad === "embarcacion"
      ? `<path d="M${x.toFixed(1)} ${yS - r}L${(x + r).toFixed(1)} ${yS + r * 0.8}L${(x - r).toFixed(1)} ${yS + r * 0.8}Z"`
      : m.modalidad === "submarina"
        ? `<path d="M${x.toFixed(1)} ${yS - r}L${(x + r).toFixed(1)} ${yS}L${x.toFixed(1)} ${yS + r}L${(x - r).toFixed(1)} ${yS}Z"`
        : `<circle cx="${x.toFixed(1)}" cy="${yS}" r="${r}"`;
    const borde = m.observada ? `stroke="${color}" stroke-width="1.4" stroke-dasharray="2 1.5" fill="var(--superficie, #fff)"` : `stroke="#fff" stroke-width="0.8" fill="${color}"`;
    const texto = m.tipo === "picada" ? "Picada" : `${m.observada ? "Observación de terceros" : "Captura"}${m.especie ? ` · ${m.especie}` : ""} · ${NOMBRE_MODALIDAD[m.modalidad] || m.modalidad}`;
    partes.push(`<g data-clave="${esc(m.clave)}" style="cursor:pointer"><title>${esc(texto)}</title><rect x="${(x - 7).toFixed(1)}" y="0" width="14" height="${altoTotal}" fill="transparent"/>`
      + `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${yS + r}" y2="${altoTotal}" stroke="${color}" stroke-width="${m.tipo === "picada" ? 0.6 : 1}" stroke-opacity="${m.tipo === "picada" ? 0.45 : 0.75}"${m.observada ? ` stroke-dasharray="3 2"` : ""}/>`
      + `${forma} ${borde}/></g>`);
  }
  partes.push("</svg>");
  return partes.join("");
}

// Leyenda de lo que hay encima (HTML).
export function leyendaMarcadores(marcadores, ordenEspecies = []) {
  const especies = [...new Set(marcadores.filter((m) => m.tipo === "captura" || m.tipo === "observada").map((m) => m.especie).filter(Boolean))];
  const cuenta = (t) => marcadores.filter((m) => m.tipo === t).length;
  const sp = (html) => `<span style="display:inline-flex; align-items:center; gap:4px; margin-right:10px; white-space:nowrap;">${html}</span>`;
  return [
    ...especies.map((e) => sp(`<span style="color:${colorEspecie(e, ordenEspecies)}">●</span>${esc(e)} (${marcadores.filter((m) => m.especie === e && m.tipo !== "picada" && m.tipo !== "nada").length})`)),
    sp("● costa · ▲ barco · ◆ submarina"),
    cuenta("picada") ? sp(`<span style="color:#F2A541">•</span>picadas (${cuenta("picada")})`) : "",
    cuenta("nada") ? sp(`<span style="display:inline-block; width:14px; height:10px; background:#8E8E93; opacity:.35"></span>sin captura (${cuenta("nada")})`) : "",
    cuenta("observada") ? sp(`<span style="display:inline-block; width:10px; height:10px; border:1.5px dashed currentColor; border-radius:50%"></span>observaciones de terceros (${cuenta("observada")})`) : "",
    sp(`<span style="display:inline-block; width:14px; height:10px; background:#1A2B4C; opacity:.3"></span>noche y crepúsculo`),
  ].join("");
}

// Estado de la vista desde el enlace (#linea?spot=...&especie=...). Lo usa la
// lista «Lo que va encontrando el robot» para abrir la línea filtrada.
export function leerEnlace(hash) {
  const m = String(hash || "").match(/^#linea\?(.*)$/);
  if (!m) return null;
  const p = new URLSearchParams(m[1]);
  const out = {};
  for (const k of ["spot", "periodo", "fecha", "modalidad", "region"]) if (p.get(k)) out[k] = p.get(k);
  if (p.get("especie")) out.especies = p.get("especie").split(",").filter(Boolean);
  return out;
}
export function enlaceLinea({ spot, especies = [], modalidad = null, periodo = "mes", fecha = null, region = null }) {
  const p = new URLSearchParams();
  if (spot) p.set("spot", spot);
  if (especies.length) p.set("especie", especies.join(","));
  if (modalidad) p.set("modalidad", modalidad);
  if (periodo) p.set("periodo", periodo);
  if (fecha) p.set("fecha", fecha);
  if (region) p.set("region", region);
  return `#linea?${p.toString()}`;
}

// Nombre legible de un spot a partir del slug.
export const nombreSpot = (slug) => String(slug || "").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
