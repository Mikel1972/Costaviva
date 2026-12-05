// scripts/aprendizaje/predicciones.mjs
//
// Verificador de aciertos del índice (2026-12-04, Mikel: «que nos den pautas
// para acertar dónde y cuándo pescar»; fase 2 del planificador). SIN IA.
//
// 1) guardar: cada día, lo que el índice (el motor de la app, vía
//    assets/js/planificador.js) predice para MAÑANA en los spots con
//    actividad: por spot, modalidad y especie, la nota de cada hora y las
//    ventanas «buenas» (≥ 60, a ≤ 8 puntos de la mejor hora del día). Solo se
//    guarda lo que tiene ventana: es lo que la app «afirma». Tabla privada
//    predicciones_guardadas (service_role).
// 2) verificar: con las capturas, picadas, salidas y observaciones de los
//    últimos días, cruza cada predicción por spot (el público más cercano a
//    ≤ 15 km), especie, modalidad y hora:
//      acierto   = captura dentro de una ventana buena;
//      fallo     = captura fuera de ventana (o de una especie sin ventana ese
//                  día: se apunta una fila sin ventanas), o salida que buscaba
//                  esa especie (objetivo declarado o deducido, nunca
//                  «desconocido») durante una ventana buena y sin capturarla;
//      sin dato  = nadie fue.
//    El resultado va a la misma fila (columna resultado), sin user_id: solo
//    horas, tipo y cantidad.
//
// Repo PÚBLICO: no imprime nada de nadie (solo recuentos). Sin la tabla
// (migración 20261205100000 sin aplicar), termina en verde sin hacer nada.
// Previsión: endpoints públicos de costaviva.org (/prevision y /meteo/*,
// los de la app; sin claves). Lo lanza predicciones-indice.yml.
//
// Uso: node scripts/aprendizaje/predicciones.mjs guardar|verificar [--fecha AAAA-MM-DD] [--dias 10]

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as VA from "../../assets/js/ventana-actividad.js";
import * as P from "../../assets/js/planificador.js";
import { contextoFondo } from "../../assets/js/capa-tipo-fondo.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const CONFIG_PRED = {
  radio_spot_km: 15, // momento → spot público más cercano (como la matriz)
  radio_actividad_km: 15, // spot «con actividad»: alguna salida a ≤ esto
  dias_actividad: 365,
  max_spots: 40,
  modalidades: ["costa", "embarcacion"],
  dias_verificar: 10,
  retener_dias: 400,
};

// ---------------------------------------------------------------------------
// Puro
// ---------------------------------------------------------------------------
// Spots con actividad: los públicos con alguna salida (o observación) a
// ≤ radio. Devuelve slugs ordenados por número de salidas (solo para ordenar).
export function spotsConActividad(spots, lugares, { radioKm = CONFIG_PRED.radio_actividad_km, max = CONFIG_PRED.max_spots } = {}) {
  const n = new Map();
  for (const l of lugares) {
    let mejor = null;
    for (const s of spots) { const d = VA.distanciaKm(l.lat, l.lon, s.lat, s.lon); if (d <= radioKm && (!mejor || d < mejor.d)) mejor = { slug: s.slug, d }; }
    if (mejor) n.set(mejor.slug, (n.get(mejor.slug) || 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([slug]) => slug);
}

// Predicción de un día en un punto: filas { fecha, spot, modalidad, especie,
// horas: { "HH": nota }, ventanas: [{ desde, hasta, nota, media }], nota_max }.
export function prediccionDia({ datos, punto, fecha, modalidades = CONFIG_PRED.modalidades, cfg = P.CONFIG_PLAN }) {
  const filas = [];
  const region = punto.region || VA.regionPorCoordenadas(punto.lat, punto.lon);
  const mes = Number(fecha.slice(5, 7));
  for (const modalidad of modalidades) {
    const horas = punto.horasPor?.[modalidad] || [];
    const idx = horas.map((h, i) => [h, i]).filter(([h]) => h.hora.startsWith(fecha)).map(([, i]) => i);
    if (!idx.length) continue;
    const fondo = punto.fondo !== undefined && punto.fondo !== null ? contextoFondo(punto.fondo, modalidad) : null;
    const ctx = {
      lat: punto.lat, lon: punto.lon, modalidad, region, fondo, batimetria: punto.batimetria || null,
      turbidez: modalidad === "embarcacion" ? null : punto.turbidez || null,
      reglasModalidad: datos.reglas_por_modalidad, reglasExpertas: datos.reglas_expertas, b0: datos.indice?.b0_logodds ?? 0, soloIndices: new Set(idx),
    };
    for (const e of VA.especiesDeTemporada(datos, region, mes, modalidad)) {
      if (VA.topeHabitat(e, fondo, modalidad, region)) continue;
      let res;
      try { res = VA.calcularVentana(e, datos.reglas_por_defecto, horas, ctx); } catch { continue; }
      const notas = {};
      for (const i of idx) if (res[i] && Number.isFinite(res[i].puntuacion)) notas[horas[i].hora.slice(11, 13)] = Math.round(res[i].puntuacion);
      if (!Object.keys(notas).length) continue;
      const max = Math.max(...Object.values(notas));
      const ventanas = tramos(notas, Math.max(cfg.umbral_bueno, max - cfg.margen_dia));
      if (ventanas.length) filas.push({ fecha, spot: punto.slug, modalidad, especie: e.id, horas: notas, ventanas, nota_max: max, version: VA.INDICE_VERSION });
    }
  }
  return filas;
}
export function tramos(notas, umbral) {
  const hs = Object.keys(notas).sort();
  const out = [];
  let t = null;
  for (const h of hs) {
    if (notas[h] >= umbral) {
      if (t && Number(h) === Number(t.ultima) + 1) { t.ultima = h; t.notas.push(notas[h]); } else { if (t) out.push(t); t = { primera: h, ultima: h, notas: [notas[h]] }; }
    } else if (t) { out.push(t); t = null; }
  }
  if (t) out.push(t);
  return out.map((x) => ({ desde: `${x.primera}:00`, hasta: `${String(Number(x.ultima) + 1).padStart(2, "0")}:00`, nota: Math.max(...x.notas), media: Math.round(x.notas.reduce((a, b) => a + b, 0) / x.notas.length) }));
}
export const dentroDe = (ventanas, hhmm) => (ventanas || []).some((v) => hhmm >= v.desde && hhmm < v.hasta);
const solapa = (ventanas, a, b) => (ventanas || []).some((v) => a < v.hasta && b > v.desde);

// Verificación. predicciones: filas guardadas. momentos: los de
// momentosDeDiario / momentosObservados (matriz.mjs), con { tipo, lat, lon,
// fecha, hora, especie, modalidad, objetivo, salida, salida_id }.
// spots: públicos [{ slug, lat, lon }]. Devuelve { filas (con resultado),
// nuevas (capturas sin predicción: fila sin ventanas), resumen }.
export function verificar({ predicciones, momentos, spots, fechas, radioKm = CONFIG_PRED.radio_spot_km }) {
  const clave = (f, s, m, e) => `${f}|${s}|${m}|${e}`;
  const filas = new Map(predicciones.map((p) => [clave(p.fecha, p.spot, p.modalidad, p.especie), { ...p, resultado: { estado: "sin_dato", aciertos: 0, fallos_fuera: 0, fallos_vacia: 0, eventos: [] } }]));
  const nuevas = new Map();
  const spotDe = (m) => {
    let mejor = null;
    for (const s of spots) { const d = VA.distanciaKm(m.lat, m.lon, s.lat, s.lon); if (d <= radioKm && (!mejor || d < mejor.d)) mejor = { slug: s.slug, d }; }
    return mejor?.slug || null;
  };
  const conActividad = new Set(); // spot|fecha|modalidad con alguien pescando
  const capturadas = new Map(); // salida_id -> Set(especie)
  const fechasSet = new Set(fechas);
  for (const m of momentos) {
    if (!fechasSet.has(m.fecha)) continue;
    const s = spotDe(m);
    if (!s) continue;
    conActividad.add(`${m.fecha}|${s}|${m.modalidad}`);
    if ((m.tipo === "captura" || m.tipo === "observada") && m.especie) {
      if (m.salida_id) { if (!capturadas.has(m.salida_id)) capturadas.set(m.salida_id, new Set()); capturadas.get(m.salida_id).add(m.especie); }
      if (m.hora_estimada) continue; // sin hora no se puede decir si cayó en la ventana
      const k = clave(m.fecha, s, m.modalidad, m.especie);
      let f = filas.get(k);
      if (!f) {
        f = nuevas.get(k) || { fecha: m.fecha, spot: s, modalidad: m.modalidad, especie: m.especie, horas: {}, ventanas: [], nota_max: null, version: "sin_ventana", resultado: { estado: "fallo", aciertos: 0, fallos_fuera: 0, fallos_vacia: 0, eventos: [] } };
        nuevas.set(k, f);
      }
      const dentro = dentroDe(f.ventanas, m.hora);
      f.resultado.eventos.push({ tipo: m.tipo === "observada" ? "observacion" : "captura", hora: m.hora, dentro, cantidad: m.cantidad ?? 1 });
      if (dentro) f.resultado.aciertos++; else f.resultado.fallos_fuera++;
    }
  }
  // Intentos: salida que buscaba la especie durante una ventana buena y no la sacó.
  const vistas = new Set();
  for (const m of momentos) {
    if (!fechasSet.has(m.fecha) || !m.salida_id || vistas.has(m.salida_id) || !m.salida) continue;
    vistas.add(m.salida_id);
    const o = m.objetivo;
    if (!o || o.origen === "desconocido" || !o.especies?.length) continue;
    const s = spotDe(m);
    if (!s) continue;
    const ini = String(m.salida.hora_inicio || "").slice(0, 5), fin = String(m.salida.hora_fin || "").slice(0, 5);
    if (!ini || !fin) continue;
    const [a, b] = fin > ini ? [ini, fin] : [ini, "24:00"];
    for (const e of o.especies) {
      if (capturadas.get(m.salida_id)?.has(e)) continue;
      const f = filas.get(clave(m.fecha, s, m.modalidad, e));
      if (!f || !solapa(f.ventanas, a, b)) continue;
      f.resultado.fallos_vacia++;
      f.resultado.eventos.push({ tipo: "intento", hora: `${a}-${b}`, dentro: true, cantidad: 0 });
    }
  }
  const estado = (r) => (r.aciertos && (r.fallos_fuera || r.fallos_vacia) ? "mixto" : r.aciertos ? "acierto" : r.fallos_fuera || r.fallos_vacia ? "fallo" : "sin_dato");
  const todas = [...filas.values(), ...nuevas.values()];
  for (const f of todas) f.resultado.estado = estado(f.resultado);
  const resumen = { filas: todas.length, acierto: 0, fallo: 0, mixto: 0, sin_dato: 0, con_actividad: conActividad.size };
  for (const f of todas) resumen[f.resultado.estado]++;
  return { filas: [...filas.values()], nuevas: [...nuevas.values()], resumen };
}

// % de acierto por especie y modalidad (lo mismo que admin_aciertos_indice()).
export function porcentajes(filas) {
  const g = new Map();
  for (const f of filas) {
    const r = f.resultado;
    if (!r || r.estado === "sin_dato") continue;
    const k = `${f.especie}|${f.modalidad}`;
    const x = g.get(k) || { especie: f.especie, modalidad: f.modalidad, aciertos: 0, fallos: 0 };
    x.aciertos += r.aciertos; x.fallos += r.fallos_fuera + r.fallos_vacia;
    g.set(k, x);
  }
  return [...g.values()].map((x) => ({ ...x, pct: x.aciertos + x.fallos ? Math.round((100 * x.aciertos) / (x.aciertos + x.fallos)) : null }));
}

// ---------------------------------------------------------------------------
// Red
// ---------------------------------------------------------------------------
async function main(argv = process.argv.slice(2)) {
  const modo = argv[0];
  const arg = (k, d = null) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
  const { fetchConTiempo, TIEMPO } = await import("../../functions/_lib/fetch-con-tiempo.js");
  const { fechaLocalISO, ZONA_NEGOCIO } = await import("../../assets/js/regiones.js");
  const D = await import("../../assets/js/planificador-datos.js");
  const url = process.env.SUPABASE_URL || "https://imncbmizxkorotpeisic.supabase.co";
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!key) { console.log("::error::Falta SUPABASE_SERVICE_ROLE_KEY."); return 1; }
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  const get = async (ruta) => {
    const out = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetchConTiempo(`${url}/rest/v1/${ruta}${ruta.includes("?") ? "&" : "?"}limit=1000&offset=${off}`, { headers: H }, TIEMPO.lote);
      if (!r.ok) { const e = new Error(`${ruta.split("?")[0]}: HTTP ${r.status}`); e.status = r.status; e.texto = await r.text(); throw e; }
      const p = await r.json(); out.push(...p);
      if (p.length < 1000) return out;
    }
  };
  const subir = async (filas) => {
    for (let i = 0; i < filas.length; i += 500) {
      const r = await fetchConTiempo(`${url}/rest/v1/predicciones_guardadas?on_conflict=fecha,spot,modalidad,especie`, {
        method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(filas.slice(i, i + 500)),
      }, TIEMPO.lote);
      if (!r.ok) throw new Error(`subir: HTTP ${r.status}`);
    }
  };
  try { await get("predicciones_guardadas?select=id&limit=1"); } catch (e) {
    if (e.status === 404 || /predicciones_guardadas/.test(e.texto || "")) { console.log("::notice::La tabla predicciones_guardadas aún no existe (migración 20261205100000 sin aplicar): no se hace nada."); return 0; }
    throw e;
  }
  // «Hoy» del negocio a propósito: el día que se guarda es el de Madrid.
  const hoy = arg("fecha") || fechaLocalISO(ZONA_NEGOCIO);
  const datos = JSON.parse(readFileSync(join(RAIZ, "assets/datos/especies.json"), "utf8"));
  const base = process.env.COSTAVIVA_BASE || "https://costaviva.org";
  const io = {
    pedir: async (ruta) => { try { const r = await fetchConTiempo(base + ruta, {}, TIEMPO.lote); return r.ok ? await r.json() : null; } catch { return null; } },
    asset: async (ruta) => JSON.parse(readFileSync(join(RAIZ, "assets/datos", ruta), "utf8")),
  };
  const prevision = await io.pedir("/prevision");
  if (!prevision?.spots) { console.log("::error::/prevision no respondió."); return 1; }
  const spots = prevision.spots.filter((s) => !s.error);
  const { leerJSONL } = await import("./datos.mjs");
  const obs = leerJSONL(join(RAIZ, "CALIBRACION.jsonl")).filter((l) => l?.tipo === "captura_observada" && Number.isFinite(l.spot?.lat));

  if (modo === "guardar") {
    const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - CONFIG_PRED.dias_actividad * 864e5).toISOString().slice(0, 10);
    const lugares = (await get(`salidas_pesca?select=lat,lon&fecha=gte.${desde}&lat=not.is.null`)).map((s) => ({ lat: Number(s.lat), lon: Number(s.lon) }));
    lugares.push(...obs.map((l) => ({ lat: l.spot.lat, lon: l.spot.lon })));
    const slugs = spotsConActividad(spots, lugares);
    const tipoFondo = await io.asset("tipo-fondo.json").catch(() => null), profundidad = await io.asset("profundidad-spots.json").catch(() => null);
    const manana = new Date(Date.parse(`${hoy}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
    const filas = [];
    for (const slug of slugs) {
      const s = spots.find((x) => x.slug === slug);
      const m = await D.meteoPunto(io, s, { dias: 3 });
      if (!m.marino && !m.tiempo) continue;
      const punto = { ...s, tipo: "spot", fondo: tipoFondo?.spots?.[slug] || null, batimetria: profundidad?.spots?.[slug] || null, turbidez: prevision.turbidez?.[slug]?.etiqueta || null, horasPor: { costa: P.serieHoraria(s, m.marino, m.tiempo, { orilla: true }), embarcacion: P.serieHoraria(s, m.marino, m.tiempo, { orilla: false }) } };
      filas.push(...prediccionDia({ datos, punto, fecha: manana }));
    }
    await subir(filas);
    // Retención: fuera lo de hace más de retener_dias.
    const viejo = new Date(Date.parse(`${hoy}T12:00:00Z`) - CONFIG_PRED.retener_dias * 864e5).toISOString().slice(0, 10);
    await fetchConTiempo(`${url}/rest/v1/predicciones_guardadas?fecha=lt.${viejo}`, { method: "DELETE", headers: H }, TIEMPO.lote);
    console.log(`Predicciones guardadas para ${manana}: ${filas.length} filas en ${slugs.length} spots con actividad.`);
    return 0;
  }
  if (modo === "verificar") {
    const dias = Number(arg("dias", CONFIG_PRED.dias_verificar));
    const fechas = Array.from({ length: dias }, (_, k) => new Date(Date.parse(`${hoy}T12:00:00Z`) - (k + 1) * 864e5).toISOString().slice(0, 10));
    const predicciones = await get(`predicciones_guardadas?select=fecha,spot,modalidad,especie,horas,ventanas,nota_max,version&fecha=gte.${fechas[fechas.length - 1]}&fecha=lte.${fechas[0]}`);
    const { momentosDeDiario, momentosObservados } = await import("./matriz.mjs");
    const { usuariosExcluidos } = await import("./casos.mjs");
    const COLS = "id,user_id,fecha,hora_inicio,hora_fin,tipo_salida,lat,lon,concluida";
    let salidas;
    try { salidas = await get(`salidas_pesca?select=${COLS},especies_objetivo,tecnicas_objetivo,cebo_objetivo&fecha=gte.${fechas[fechas.length - 1]}`); }
    catch (e) { if (e.status !== 400) throw e; salidas = await get(`salidas_pesca?select=${COLS}&fecha=gte.${fechas[fechas.length - 1]}`); }
    const ids = salidas.map((s) => s.id);
    const lote = async (tabla, cols) => { const out = []; for (let i = 0; i < ids.length; i += 100) out.push(...await get(`${tabla}?select=${cols}&salida_id=in.(${ids.slice(i, i + 100).join(",")})`).catch(() => [])); return out; };
    const capturas = ids.length ? await lote("capturas", "id,salida_id,especie,hora,tecnica,cebo,aparejo") : [];
    const picadas = ids.length ? await lote("picadas_pesca", "id,salida_id,hora") : [];
    let perfiles;
    try { perfiles = await get("perfiles?select=id,email,consiente_uso_datos_capturas"); } catch { perfiles = await get("perfiles?select=id,email"); }
    const propios = new Set((await get("administradores?select=user_id").catch(() => [])).map((x) => x.user_id));
    const excluir = usuariosExcluidos({ perfiles, emailsPrueba: [process.env.TEST_USER_A_EMAIL, process.env.TEST_USER_B_EMAIL].filter(Boolean), propios });
    const tabla = JSON.parse(readFileSync(join(RAIZ, "assets/datos/objetivo-tecnica.json"), "utf8"));
    const { momentos } = momentosDeDiario({ salidas, capturas, picadas, excluir, propios, datos, tabla, hoy });
    momentos.push(...momentosObservados(obs));
    const v = verificar({ predicciones, momentos, spots, fechas });
    const ahora = new Date().toISOString();
    await subir([...v.filas, ...v.nuevas].map((f) => ({ ...f, verificado_en: ahora })));
    const r = v.resumen;
    console.log(`Verificadas ${r.filas} predicciones de ${fechas.length} días: ${r.acierto} acierto, ${r.mixto} mixto, ${r.fallo} fallo, ${r.sin_dato} sin dato.`);
    return 0;
  }
  console.log("Uso: node scripts/aprendizaje/predicciones.mjs guardar|verificar [--fecha AAAA-MM-DD] [--dias 10]");
  return 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then((c) => process.exit(c)).catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
}
