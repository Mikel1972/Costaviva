// scripts/series/actualizar.mjs
//
// Mantiene las series históricas por spot de Supabase Storage (series.mjs).
// Sin IA. Lo lanza .github/workflows/series-spots.yml cada noche:
//
//   node scripts/series/actualizar.mjs --al-dia
//       añade los últimos días de cada spot desde las fuentes libres de uso
//       comercial (functions/_lib/fuentes.js: mar de Copernicus Marine, ~9
//       días guardados; atmósfera de ERA5 y de lo guardado de MET Norway,
//       8 días), la turbidez de las cámaras, la capa 〰 Frentes de ayer y la
//       instantánea de caudales.
//   node scripts/series/actualizar.mjs --capas-historicas
//       vuelca en las series la turbidez y los frentes que ya teníamos
//       guardados (turbidez_historico desde 2026-09; frentes desde 2026-10-09).
//
// Sin Open-Meteo (2026-12-14, Mikel: su API gratuita es solo no comercial).
// El antiguo `--relleno` hacia atrás (desde 2022, solo con Open-Meteo) ya no
// existe: los meses que ya están en el bucket se quedan como están; rellenar
// años anteriores con ERA5 + reanálisis de Copernicus está pendiente.
//
// Necesita SUPABASE_SERVICE_ROLE_KEY (subir a Storage; leer la turbidez). Nunca
// imprime nada de usuarios.

import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { pedirDatosMeteo } from "../../functions/_lib/fuentes.js";
import { SPOTS } from "../../functions/prevision.js";
import { zonaDeSpot, agruparPorZona, fechaLocalISO, ZONA_NEGOCIO } from "../../assets/js/regiones.js";
import { contextoFrentes } from "../../assets/js/frentes.js";
import { decodificarHistorico } from "../aprendizaje/frentes-sombra.mjs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import * as S from "./series.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
export const BUCKET = "fuentes-gratuitas";
const PUBLICA = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
const URL_FRENTES = `${PUBLICA}capas/historico/`;

const log = (...a) => console.log(...a);

// Spots con serie: los públicos con coordenadas (no hay spots de usuarios:
// el bucket es público y una serie con nombre de un sitio privado diría que
// alguien pesca allí).
export function spotsConSerie(lista = SPOTS) {
  return lista.filter((s) => s?.slug && Number.isFinite(s.lat) && Number.isFinite(s.lon)).map((s) => ({ slug: s.slug, lat: s.lat, lon: s.lon, zona: zonaDeSpot(s) }));
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------
export async function leerMes(slug, mes, { pedir = fetchConTiempo } = {}) {
  const r = await pedir(`${PUBLICA}${S.rutaMes(slug, mes)}?v=${Date.now()}`, {}, TIEMPO.lote);
  if (r.status === 400 || r.status === 404) return null;
  if (!r.ok) throw new Error(`Storage HTTP ${r.status} leyendo ${S.rutaMes(slug, mes)}`);
  return S.decodificar(Buffer.from(await r.arrayBuffer()));
}

// Lista de ríos (la misma de index.html): assets/datos/rios.json.
export function leerRios(raiz = RAIZ) {
  return JSON.parse(readFileSync(join(raiz, S.RUTA_RIOS_JSON), "utf8")).rios || [];
}

// Foto de caudales de un mes (series/rios/<AAAA-MM>.json). null si no hay.
export async function leerRiosMes(mes, { pedir = fetchConTiempo } = {}) {
  const r = await pedir(`${PUBLICA}${S.rutaRios(mes)}?v=${Date.now()}`, {}, TIEMPO.lote);
  if (r.status === 400 || r.status === 404) return null;
  if (!r.ok) throw new Error(`Storage HTTP ${r.status} leyendo ${S.rutaRios(mes)}`);
  return S.decodificar(Buffer.from(await r.arrayBuffer()));
}

async function subir(ruta, cuerpo, tipo, clave, pedir = fetchConTiempo) {
  for (let intento = 1; intento <= 3; intento++) {
    const r = await pedir(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${ruta}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, apikey: clave, "content-type": tipo, "x-upsert": "true", "cache-control": "max-age=3600" },
      body: cuerpo,
    }, TIEMPO.descarga);
    if (r.ok) return cuerpo.length;
    if (r.status < 500 || intento === 3) throw new Error(`Storage HTTP ${r.status} subiendo ${ruta}`);
    await new Promise((ok) => setTimeout(ok, 3000 * intento));
  }
  return 0;
}

export async function leerIndice({ pedir = fetchConTiempo } = {}) {
  const r = await pedir(`${PUBLICA}${S.RUTA_INDICE}?v=${Date.now()}`, {}, TIEMPO.lote);
  if (!r.ok) return { v: S.VERSION_SERIE, spots: {} };
  try { return await r.json(); } catch { return { v: S.VERSION_SERIE, spots: {} }; }
}

// Guarda los meses tocados (fusionando con lo que ya hubiera) y el índice.
export async function guardarMeses(spot, meses, indice, { clave, hoy, pedir = fetchConTiempo } = {}) {
  let bytes = 0;
  for (const [mes, nuevo] of meses) {
    const previo = await leerMes(spot.slug, mes, { pedir });
    const m = S.fusionarMes(previo, nuevo);
    bytes += await subir(S.rutaMes(spot.slug, mes), S.codificar(m), "application/json", clave, pedir);
    indice = S.actualizarIndice(indice, spot.slug, mes, S.cobertura(m), hoy);
  }
  return { indice, bytes };
}

// ---------------------------------------------------------------------------
// Fuentes libres (functions/_lib/fuentes.js)
// ---------------------------------------------------------------------------
// Pide a las fuentes libres con el formato de siempre (latitude=...,
// hourly=..., start_date/end_date, timezone). `api`: "marine" o "forecast".
export function pedirLibre(api, consulta) {
  return pedirDatosMeteo(api, new URLSearchParams(consulta).toString().replace(/%2C/gi, ","), { env: {} });
}

// Un tramo de fechas de UNA coordenada por petición (ERA5 lee como mucho 5
// puntos y 16 ficheros por petición, era5.js). Devuelve las respuestas en el
// orden de `spots`; la de un spot que falla sale null (no tumba el resto).
export async function pedirTramo(spots, zona, start_date, end_date, { pedir = pedirLibre } = {}) {
  const mar = [], atm = [];
  for (const s of spots) {
    const comun = { latitude: s.lat, longitude: s.lon, start_date, end_date, timezone: zona };
    mar.push(await pedir("marine", { ...comun, hourly: S.HOURLY_MAR }).catch(() => null));
    atm.push(await pedir("forecast", { ...comun, hourly: S.HOURLY_ATM, wind_speed_unit: "kmh" }).catch(() => null));
  }
  if (spots.length && mar.every((x) => !x) && atm.every((x) => !x)) throw new Error("fuentes libres: sin respuesta");
  const fuente = (lista, defecto) => [...new Set(lista.flatMap((x) => x?.fuentes_datos || []))].join("+") || defecto;
  return { mar, atm, fuenteMar: fuente(mar, "copernicus"), fuenteAtm: fuente(atm, "metno") };
}

export function mesesDeRespuesta(spot, zona, mar, atm, fuenteAtm, fuenteMar = "copernicus") {
  const meses = new Map();
  S.volcarRespuesta(meses, spot, zona, mar, "mar", fuenteMar);
  S.volcarRespuesta(meses, spot, zona, atm, "atm", fuenteAtm);
  // Sin factor de oleaje desde el 2026-12-14 (el ×1,38 de Gipuzkoa era solo
  // para Open-Meteo): los meses nuevos guardan la ola tal cual.
  for (const m of meses.values()) m.factor_ola = 1;
  return meses;
}

// ---------------------------------------------------------------------------
// Capas diarias
// ---------------------------------------------------------------------------
// Frentes del día (bucket público, una petición por fecha) -> valores por spot.
export async function frentesDelDia(fecha, spots, { pedir = fetchConTiempo } = {}) {
  const r = await pedir(`${URL_FRENTES}frentes-${fecha}.json`, {}, TIEMPO.descarga);
  if (!r.ok) return null;
  const h = decodificarHistorico(await r.json());
  if (!h) return null;
  const out = new Map();
  for (const s of spots) {
    const c = contextoFrentes(h.d, h.bytes, s.lat, s.lon, { vel: h.vel });
    out.set(s.slug, { frente_km: c.frente_km, frente_clorofila_km: c.frente_clorofila_km, clorofila_nivel: c.clorofila_nivel, corriente_capa_ms: c.corriente_ms });
  }
  return out;
}

// Turbidez de las cámaras (tabla pública turbidez_historico): Map fecha ->
// Map slug -> saturación media (sin clasificar: la etiqueta depende de los
// 90 días anteriores y se calcula al leer, como /prevision).
export async function leerTurbidez({ desde, clave, pedir = fetchConTiempo }) {
  const out = new Map();
  for (let off = 0; off < 200000; off += 1000) {
    const r = await pedir(`${SUPABASE_URL}/rest/v1/turbidez_historico?select=spot_slug,fecha,saturacion_media&fecha=gte.${desde}&order=fecha.asc,spot_slug.asc&limit=1000&offset=${off}`, { headers: { apikey: clave, Authorization: `Bearer ${clave}` } }, TIEMPO.lote);
    if (!r.ok) throw new Error(`turbidez_historico HTTP ${r.status}`);
    const filas = await r.json();
    for (const f of filas) {
      if (!out.has(f.fecha)) out.set(f.fecha, new Map());
      out.get(f.fecha).set(f.spot_slug, f.saturacion_media);
    }
    if (filas.length < 1000) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Pasadas
// ---------------------------------------------------------------------------
// Días hacia atrás que cubren las fuentes libres: mar de Copernicus (9 días
// en la instantánea, fuentes.js) y atmósfera guardada de MET (8 días).
export const DIAS_LIBRES = 8;

async function alDia({ clave, hoy, dias = 3 }) {
  const spots = spotsConSerie();
  let indice = await leerIndice();
  const ayer = S.sumarDias(hoy, -1);
  const desde = S.sumarDias(hoy, -dias);
  // Frentes de ayer y turbidez de los últimos días, para todos los spots.
  const frentes = await frentesDelDia(ayer, spots).catch(() => null);
  const turbidez = await leerTurbidez({ desde, clave }).catch((e) => { log(`::warning::turbidez: ${e.message}`); return new Map(); });
  let bytes = 0, errores = 0;
  for (const g of agruparPorZona(spots, (s) => s.zona)) {
    // Primera noche de un mes sin fichero: se pide desde el día 1, pero
    // nunca más de DIAS_LIBRES atrás (lo que guardan las fuentes libres).
    for (let i = 0; i < g.items.length; i += 50) {
      const lote = g.items.slice(i, i + 50);
      let inicio = desde;
      const primero = S.cobertura(await leerMes(lote[0].slug, ayer.slice(0, 7)).catch(() => null));
      if (primero < 0.5) {
        const dia1 = `${ayer.slice(0, 7)}-01`, tope = S.sumarDias(hoy, -DIAS_LIBRES);
        inicio = [dia1, tope].sort()[1] < desde ? [dia1, tope].sort()[1] : desde;
      }
      let r;
      try { r = await pedirTramo(lote, g.zona, inicio, ayer); } catch (e) { log(`::warning::fuentes libres ${g.zona}: ${e.message}`); errores++; continue; }
      for (let j = 0; j < lote.length; j++) {
        const s = lote[j];
        const meses = mesesDeRespuesta(s, g.zona, r.mar[j], r.atm[j], r.fuenteAtm, r.fuenteMar);
        if (frentes?.get(s.slug)) S.ponerDia(meses, s, g.zona, ayer, frentes.get(s.slug));
        for (const [fecha, porSpot] of turbidez) if (porSpot.has(s.slug)) S.ponerDia(meses, s, g.zona, fecha, { turbidez_sat: porSpot.get(s.slug) });
        try { const x = await guardarMeses(s, meses, indice, { clave, hoy }); indice = x.indice; bytes += x.bytes; } catch (e) { log(`::warning::${s.slug}: ${e.message}`); errores++; }
      }
    }
  }
  // Caudales de los ríos: instantánea de la previsión precalculada, solo de
  // los ríos de assets/datos/rios.json (con su spot en `rios`).
  try {
    const r = await fetchConTiempo(`${PUBLICA}prevision/es.json`, {}, TIEMPO.lote);
    if (r.ok) {
      const p = await r.json();
      const rios = leerRios();
      const { dia, fuera } = S.fotoCaudales(p.caudales, rios);
      if (fuera.length) log(`::warning::caudales sin río en ${S.RUTA_RIOS_JSON}: ${fuera.join(", ")}`);
      const mes = hoy.slice(0, 7);
      const previo = (await leerRiosMes(mes)) || { v: S.VERSION_SERIE, mes, nota: "Caudal (m³/s) de los ríos con aforo en tiempo real, una lectura al día (la de la noche). Solo desde que se guarda. Río y spot de cada clave: `rios` (de assets/datos/rios.json).", dias: {} };
      previo.rios = S.clavesCaudal(rios);
      previo.dias[hoy] = dia;
      bytes += await subir(S.rutaRios(mes), S.codificar(previo), "application/json", clave);
      // Lo normal de cada río hoy (mediana de los 30 días anteriores,
      // assets/js/caudal-nivel.js): lo lee /prevision (functions/prevision.js,
      // basesCaudalDe) para decir si el río baja crecido con una sola lectura.
      const anterior = await leerRiosMes(S.sumarDias(`${mes}-01`, -1).slice(0, 7)).catch(() => null);
      const base = S.ficheroBaseRios(S.diasRios(new Map([["a", anterior], ["b", previo]])), hoy);
      bytes += await subir(S.RUTA_BASE_RIOS, Buffer.from(JSON.stringify(base)), "application/json", clave);
    }
  } catch (e) { log(`::warning::caudales: ${e.message}`); }
  await subir(S.RUTA_INDICE, Buffer.from(JSON.stringify(indice)), "application/json", clave);
  return { spots: spots.length, bytes, errores };
}

async function capasHistoricas({ clave, hoy }) {
  const spots = spotsConSerie();
  let indice = await leerIndice();
  const turbidez = await leerTurbidez({ desde: "2026-01-01", clave });
  const porSpotMes = new Map(); // slug -> Map mes -> mes
  const meter = (s, fecha, v) => {
    if (!porSpotMes.has(s.slug)) porSpotMes.set(s.slug, new Map());
    S.ponerDia(porSpotMes.get(s.slug), s, s.zona, fecha, v);
  };
  for (const [fecha, porSpot] of turbidez) for (const s of spots) if (porSpot.has(s.slug)) meter(s, fecha, { turbidez_sat: porSpot.get(s.slug) });
  for (let f = "2026-10-09"; f < hoy; f = S.sumarDias(f, 1)) {
    const fr = await frentesDelDia(f, spots).catch(() => null);
    if (fr) for (const s of spots) if (fr.get(s.slug)) meter(s, f, fr.get(s.slug));
  }
  let bytes = 0;
  for (const s of spots) {
    const meses = porSpotMes.get(s.slug);
    if (!meses) continue;
    const x = await guardarMeses(s, meses, indice, { clave, hoy });
    indice = x.indice; bytes += x.bytes;
  }
  await subir(S.RUTA_INDICE, Buffer.from(JSON.stringify(indice)), "application/json", clave);
  return { bytes };
}

async function main() {
  const args = process.argv.slice(2);
  const clave = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!clave) { log("::error::Falta SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
  // "Hoy" del negocio (Madrid); cada spot guarda sus horas en su propia zona.
  const hoy = fechaLocalISO(ZONA_NEGOCIO);
  let r;
  if (args.includes("--capas-historicas")) r = await capasHistoricas({ clave, hoy });
  else if (args.includes("--relleno")) {
    log("::notice::El relleno hacia atrás se quitó con Open-Meteo (2026-12-14): nada que hacer.");
    return;
  } else r = await alDia({ clave, hoy });
  const texto = `Series por spot (${hoy}): ${JSON.stringify(r)}`;
  log(texto);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import("node:fs");
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`);
  }
  if (r.errores && r.errores > 10) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error(e.message); process.exit(1); });
