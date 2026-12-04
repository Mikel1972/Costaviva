// scripts/series/actualizar.mjs
//
// Mantiene las series históricas por spot de Supabase Storage (series.mjs).
// Sin IA. Lo lanza .github/workflows/series-spots.yml cada noche:
//
//   node scripts/series/actualizar.mjs --al-dia
//       añade los últimos días (Open-Meteo, todas las coordenadas de una zona
//       horaria en una petición: cuenta por ubicación), la turbidez de las
//       cámaras, la capa 〰 Frentes de ayer y la instantánea de caudales.
//   node scripts/series/actualizar.mjs --relleno [--max-unidades N]
//       rellena hacia atrás (desde 2022-01) por tramos de 3 meses, primero
//       los spots con salidas en el diario y sus vecinos, hasta gastar N
//       unidades de cuota de Open-Meteo (por defecto 3000) en la pasada.
//   node scripts/series/actualizar.mjs --capas-historicas
//       vuelca en las series la turbidez y los frentes que ya teníamos
//       guardados (turbidez_historico desde 2026-09; frentes desde 2026-10-09).
//
// Necesita OPEN_METEO_API_KEY (plan comercial; sin ella no se pide nada a
// Open-Meteo: el plan gratuito es solo no comercial) y
// SUPABASE_SERVICE_ROLE_KEY (subir a Storage; leer cuántas salidas hay por
// spot, solo para ordenar el relleno: no se escribe ni se imprime). Nunca
// imprime nada de usuarios.

import { pedirOpenMeteo } from "../../functions/_lib/open-meteo.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { SPOTS, factorOleaje } from "../../functions/prevision.js";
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
// Open-Meteo
// ---------------------------------------------------------------------------
// Pasado: marine (MFWAM/SMOC) y, para la atmósfera, historical-forecast (los
// mismos modelos que usa la app) con archive (ERA5) de respaldo.
export async function pedirTramo(spots, zona, start_date, end_date, { apiKey, pedir = pedirOpenMeteo, reciente = false }) {
  const comun = { latitude: spots.map((s) => s.lat).join(","), longitude: spots.map((s) => s.lon).join(","), start_date, end_date, timezone: zona };
  const mar = await pedir("marine", { ...comun, hourly: S.HOURLY_MAR }, { apiKey });
  let atm, fuenteAtm = reciente ? "forecast" : "historical-forecast";
  try {
    atm = await pedir(fuenteAtm, { ...comun, hourly: S.HOURLY_ATM, wind_speed_unit: "kmh" }, { apiKey });
  } catch (e) {
    if (reciente) throw e;
    fuenteAtm = "archive";
    atm = await pedir("archive", { ...comun, hourly: S.HOURLY_ATM, wind_speed_unit: "kmh" }, { apiKey });
  }
  const lista = (x) => (Array.isArray(x) ? x : [x]);
  return { mar: lista(mar), atm: lista(atm), fuenteAtm };
}

export function mesesDeRespuesta(spot, zona, mar, atm, fuenteAtm) {
  const meses = new Map();
  S.volcarRespuesta(meses, spot, zona, mar, "mar", "marine");
  S.volcarRespuesta(meses, spot, zona, atm, "atm", fuenteAtm);
  for (const m of meses.values()) m.factor_ola = factorOleaje(spot.lat, spot.lon);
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

// Salidas por spot (SOLO para ordenar el relleno; no sale de aquí).
export async function actividadPorSpot({ clave, pedir = fetchConTiempo }) {
  const m = new Map();
  try {
    for (let off = 0; off < 100000; off += 1000) {
      const r = await pedir(`${SUPABASE_URL}/rest/v1/salidas_pesca?select=spot_slug&spot_slug=not.is.null&limit=1000&offset=${off}`, { headers: { apikey: clave, Authorization: `Bearer ${clave}` } }, TIEMPO.lote);
      if (!r.ok) break;
      const filas = await r.json();
      for (const f of filas) m.set(f.spot_slug, (m.get(f.spot_slug) || 0) + 1);
      if (filas.length < 1000) break;
    }
  } catch { /* sin actividad: orden alfabético */ }
  return m;
}

// ---------------------------------------------------------------------------
// Pasadas
// ---------------------------------------------------------------------------
async function alDia({ apiKey, clave, hoy, dias = 3 }) {
  const spots = spotsConSerie();
  let indice = await leerIndice();
  const ayer = S.sumarDias(hoy, -1);
  const desde = S.sumarDias(hoy, -dias);
  // Frentes de ayer y turbidez de los últimos días, para todos los spots.
  const frentes = await frentesDelDia(ayer, spots).catch(() => null);
  const turbidez = await leerTurbidez({ desde, clave }).catch((e) => { log(`::warning::turbidez: ${e.message}`); return new Map(); });
  let unidades = 0, bytes = 0, errores = 0;
  for (const g of agruparPorZona(spots, (s) => s.zona)) {
    // Primera noche de un mes sin fichero: se pide desde el día 1.
    for (let i = 0; i < g.items.length; i += 50) {
      const lote = g.items.slice(i, i + 50);
      let inicio = desde;
      const primero = S.cobertura(await leerMes(lote[0].slug, ayer.slice(0, 7)).catch(() => null));
      if (primero < 0.5) inicio = `${ayer.slice(0, 7)}-01` < desde ? `${ayer.slice(0, 7)}-01` : desde;
      const nDias = Math.round((Date.parse(ayer) - Date.parse(inicio)) / 864e5) + 1;
      let r;
      try { r = await pedirTramo(lote, g.zona, inicio, ayer, { apiKey, reciente: true }); } catch (e) { log(`::warning::Open-Meteo ${g.zona}: ${e.message}`); errores++; continue; }
      unidades += S.unidadesTramo(nDias) * lote.length;
      for (let j = 0; j < lote.length; j++) {
        const s = lote[j];
        const meses = mesesDeRespuesta(s, g.zona, r.mar[j], r.atm[j], r.fuenteAtm);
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
    }
  } catch (e) { log(`::warning::caudales: ${e.message}`); }
  await subir(S.RUTA_INDICE, Buffer.from(JSON.stringify(indice)), "application/json", clave);
  return { spots: spots.length, unidades: Math.round(unidades), bytes, errores };
}

async function relleno({ apiKey, clave, hoy, maxUnidades }) {
  const spots = spotsConSerie();
  let indice = await leerIndice();
  const actividad = await actividadPorSpot({ clave });
  const hasta = S.mesSiguiente(hoy.slice(0, 7), -1);
  const plan = S.planRelleno({ spots, actividad, hechos: S.hechosDeIndice(indice), hasta, maxUnidades });
  let bytes = 0, errores = 0, hechas = 0;
  const porSlug = new Map(spots.map((s) => [s.slug, s]));
  for (const t of plan.tareas) {
    const s = porSlug.get(t.slug);
    try {
      const r = await pedirTramo([s], s.zona, t.start_date, t.end_date, { apiKey });
      const meses = mesesDeRespuesta(s, s.zona, r.mar[0], r.atm[0], r.fuenteAtm);
      const x = await guardarMeses(s, meses, indice, { clave, hoy });
      indice = x.indice; bytes += x.bytes; hechas++;
    } catch (e) {
      errores++;
      log(`::warning::relleno ${t.slug} ${t.desde}..${t.hasta}: ${e.message}`);
      if (e.status === 429) break; // cuota del minuto/hora: mañana más
    }
    if (hechas % 20 === 0) await subir(S.RUTA_INDICE, Buffer.from(JSON.stringify(indice)), "application/json", clave);
  }
  await subir(S.RUTA_INDICE, Buffer.from(JSON.stringify(indice)), "application/json", clave);
  const falta = S.relleno_pendiente({ spots, hechos: S.hechosDeIndice(indice), hasta });
  return { tramos: hechas, unidades: plan.unidades, bytes, errores, falta };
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
  const apiKey = (process.env.OPEN_METEO_API_KEY || "").trim();
  const clave = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!clave) { log("::error::Falta SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
  // "Hoy" del negocio (Madrid); cada spot guarda sus horas en su propia zona.
  const hoy = fechaLocalISO(ZONA_NEGOCIO);
  const i = args.indexOf("--max-unidades");
  const maxUnidades = i >= 0 ? Number(args[i + 1]) || 3000 : Number(process.env.SERIES_MAX_UNIDADES) || 3000;
  let r;
  if (args.includes("--capas-historicas")) r = await capasHistoricas({ clave, hoy });
  else {
    // Sin key no se pide nada a Open-Meteo (plan gratuito = no comercial).
    if (!apiKey) { log("::error::Falta OPEN_METEO_API_KEY: las series usan el plan comercial de Open-Meteo."); process.exit(1); }
    r = args.includes("--relleno") ? await relleno({ apiKey, clave, hoy, maxUnidades }) : await alDia({ apiKey, clave, hoy });
  }
  const texto = `Series por spot (${hoy}): ${JSON.stringify(r)}`;
  log(texto);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import("node:fs");
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`);
  }
  if (r.errores && r.errores > 10) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error(e.message); process.exit(1); });
