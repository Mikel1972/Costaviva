// scripts/fuentes/instantanea-met.mjs
// Instantánea de MET Norway Locationforecast para todos los SPOTS y una
// rejilla de 1° (2026-10-08). Sin IA, sin dependencias (Node 20).
//
// La lee functions/_lib/fuentes.js cuando FUENTE_ATMOSFERA (o un grupo) vale
// "metno" y la petición trae muchos puntos (prevision.js, viento-campo.js,
// registrar-presion.js, turbidez): MET pide no pasar de 20 peticiones/s en
// total y las Pages Functions cortan a los 50 subrequests, así que esas
// llamadas no pueden ir punto a punto en vivo.
// Desde el 2026-12-01 /prevision la lee SIEMPRE para el viento de los spots
// (functions/_lib/viento-metno.js), que no la pone encima si tiene más de 6 h.
//
// Condiciones de MET (api.met.no/doc/TermsOfService) que se cumplen aquí:
//   - User-Agent "Costaviva/1.0 <METNO_CONTACTO>" (variable obligatoria).
//   - No se repite una petición antes de su Expires: se reaprovecha la serie
//     de la instantánea anterior; al caducar, petición condicional con
//     If-Modified-Since (304 = misma serie).
//   - Como mucho 4 peticiones a la vez y una pausa entre lotes (~5/s).
//
// Uso: METNO_CONTACTO="https://..." node scripts/fuentes/instantanea-met.mjs salida.json
//      (opcional ANTERIOR_URL o FUENTES_GRATUITAS_URL para reaprovechar la anterior)

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
// Solo España/Portugal (SPOTS_ES): la fuente de este script es europea; Nueva Zelanda (activa desde 2026-10-11) no entra.
import { SPOTS_ES as SPOTS } from "../../functions/prevision.js";
import { SPOTS_NZ } from "../../functions/_lib/nz/spots-nz.js";
import { SPOTS_US } from "../../functions/_lib/us/spots-us.js";
import { urlMetNorway, userAgentMetNorway, serieDesdeMet, COLUMNAS_MET } from "../../functions/_lib/met-norway.js";
import { baseInstantaneas } from "../../functions/_lib/instantaneas.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { archivarInstantanea, rutaPasado, diaUTC } from "../../functions/_lib/pasado-met.js";
import { mkdirSync } from "node:fs";

// Rejilla de 1° sobre el mar y la costa de España y Portugal (península y
// Baleares) y Canarias. viento-campo.js interpola sobre ella.
export const CAJAS_REJILLA = [
  { latMin: 35, latMax: 44, lonMin: -10, lonMax: 5 },
  { latMin: 27, latMax: 30, lonMin: -19, lonMax: -13 },
];
const PASO = 1;
const MAX_HORAS = 96;
const CONCURRENCIA = 4;

export function puntosInstantanea(spots = SPOTS, cajas = CAJAS_REJILLA, paso = PASO) {
  const puntos = spots.map((s) => ({ id: s.slug, tipo: "spot", lat: s.lat, lon: s.lon }));
  const vistos = new Set();
  for (const c of cajas) {
    for (let la = c.latMin; la <= c.latMax; la += paso) {
      for (let lo = c.lonMin; lo <= c.lonMax; lo += paso) {
        const id = `r${la}_${lo}`;
        if (vistos.has(id)) continue;
        vistos.add(id);
        puntos.push({ id, tipo: "rejilla", lat: la, lon: lo });
      }
    }
  }
  return puntos;
}

// Nueva Zelanda (2026-12-05: sin Open-Meteo, la atmósfera de NZ sale de
// aquí). Fichero aparte, atmosfera/nz.json: /prevision?region=nz se calcula
// en Cloudflare y parsear también los ~300 puntos de España costaría CPU.
// Spots de NZ y una rejilla de 2° para /viento-campo (su rejilla fija de NZ
// va de 162 a 186 E; lo que pasa de 180 se pide como -180..-174, así que la
// rejilla tiene las dos caras del antimeridiano).
export const RUTA_NZ = "atmosfera/nz.json";
export const PASO_NZ = 2;
export const CAJAS_REJILLA_NZ = [
  { latMin: -50, latMax: -32, lonMin: 162, lonMax: 180 },
  { latMin: -50, latMax: -32, lonMin: -180, lonMax: -174 },
];
export function puntosInstantaneaNZ(spots = SPOTS_NZ) {
  return puntosInstantanea(spots, CAJAS_REJILLA_NZ, PASO_NZ);
}

// Florida (EE. UU., 2026-12-24, región OCULTA): atmosfera/us.json con sus 30
// spots y una rejilla de 1° de la península y el Golfo (80 puntos más). Solo
// se pide con la variable de repositorio USA_ACTIVO = "true" (el workflow la
// pasa como entorno): mientras EE. UU. esté apagado, ni una petición más a
// MET Norway ni un fichero de Florida en el almacenamiento.
export const RUTA_US = "atmosfera/us.json";
export const PASO_US = 1;
export const CAJAS_REJILLA_US = [{ latMin: 24, latMax: 31, lonMin: -88, lonMax: -80 }];
export function puntosInstantaneaUS(spots = SPOTS_US) {
  return puntosInstantanea(spots, CAJAS_REJILLA_US, PASO_US);
}
export const usaActivo = (env = process.env) => String(env.USA_ACTIVO || "").trim().toLowerCase() === "true";

// Recorta la serie a las horas útiles (desde la hora anterior a ahora).
export function recortarSerie(serie, ahora = Date.now()) {
  if (serie.inicio === null) return serie;
  const desde = Math.max(0, Math.floor((ahora - 3600e3 - serie.inicio) / 3600e3));
  const hasta = Math.min(serie.horas, desde + MAX_HORAS);
  const r = { inicio: serie.inicio + desde * 3600e3, horas: hasta - desde };
  for (const k of COLUMNAS_MET) r[k] = serie[k].slice(desde, hasta);
  return r;
}

async function leerAnterior(ruta = "atmosfera/todos.json") {
  const url = (ruta === "atmosfera/todos.json" && process.env.ANTERIOR_URL) || `${baseInstantaneas(process.env)}/${ruta}`;
  try {
    const r = await fetchConTiempo(url, {}, TIEMPO.lote);
    if (!r.ok) return new Map();
    const d = await r.json();
    return new Map((d.puntos || []).map((p) => [p.id, p]));
  } catch {
    return new Map();
  }
}

export async function pedirPunto(p, anterior, ua, ahora, stats) {
  const prev = anterior.get(p.id);
  if (prev && prev.expira && ahora < prev.expira && prev.serie) {
    stats.reutilizados++;
    return { ...p, expira: prev.expira, last_modified: prev.last_modified, elevacion: prev.elevacion ?? null, serie: prev.serie };
  }
  const headers = { "User-Agent": ua, Accept: "application/json" };
  if (prev?.last_modified && prev.serie) headers["If-Modified-Since"] = prev.last_modified;
  let ultimoError = null;
  for (let intento = 1; intento <= 3; intento++) {
    // Cortes de red y cuerpos truncados (2026-11-04: "fetch failed" y
    // "Unterminated string in JSON" en 15 puntos a la vez) se reintentan
    // igual que un 429/5xx.
    let r, json;
    try {
      r = await fetch(urlMetNorway(p.lat, p.lon), { headers, signal: AbortSignal.timeout(30000) });
      if (r.ok) json = await r.json();
    } catch (e) {
      ultimoError = e;
      await new Promise((ok) => setTimeout(ok, 2000 * intento));
      continue;
    }
    const exp = Date.parse(r.headers.get("expires") || "");
    const expira = Number.isFinite(exp) ? exp : ahora + 30 * 60e3;
    if (r.status === 304 && prev?.serie) {
      stats.no_modificados++;
      return { ...p, expira, last_modified: prev.last_modified, elevacion: prev.elevacion ?? null, serie: prev.serie };
    }
    if (r.ok) {
      stats.descargados++;
      return {
        ...p,
        expira,
        last_modified: r.headers.get("last-modified") || "",
        elevacion: json?.geometry?.coordinates?.[2] ?? null,
        serie: recortarSerie(serieDesdeMet(json), ahora),
      };
    }
    if (r.status === 429 || r.status >= 500) {
      await new Promise((ok) => setTimeout(ok, 2000 * intento));
      continue;
    }
    throw new Error(`MET Norway HTTP ${r.status} en ${p.id}`);
  }
  throw new Error(`MET Norway no respondió en ${p.id}${ultimoError ? `: ${ultimoError.message}` : ""}`);
}

// Ficheros de pasado ya subidos (los que haya; 404 = vacío).
async function leerPasados(region, dias) {
  const m = new Map();
  for (const dia of dias) {
    for (const tipo of ["spots", "rejilla"]) {
      try {
        const r = await fetchConTiempo(`${baseInstantaneas(process.env)}/${rutaPasado(region, dia, tipo)}?t=${Date.now()}`, {}, TIEMPO.lote);
        if (r.ok) m.set(`${dia}-${tipo}`, await r.json());
      } catch {
        // Sin el anterior se empieza de cero ese día: solo se pierden horas ya guardadas.
      }
    }
  }
  return m;
}

export async function generarInstantanea({ ahora = Date.now(), puntos = puntosInstantanea(), ruta = "atmosfera/todos.json", rejilla = { paso: PASO, cajas: CAJAS_REJILLA } } = {}) {
  const ua = userAgentMetNorway(process.env);
  const anterior = await leerAnterior(ruta);
  const stats = { descargados: 0, no_modificados: 0, reutilizados: 0, fallos: 0 };
  const salida = [];
  for (let i = 0; i < puntos.length; i += CONCURRENCIA) {
    const lote = puntos.slice(i, i + CONCURRENCIA);
    const res = await Promise.all(
      lote.map((p) =>
        pedirPunto(p, anterior, ua, ahora, stats).catch((e) => {
          stats.fallos++;
          console.log(`::warning::${e.message}`);
          return null;
        })
      )
    );
    salida.push(...res.filter(Boolean));
    await new Promise((ok) => setTimeout(ok, 800));
  }
  return {
    v: 1,
    fuente: "metno",
    atribucion: "Datos meteorológicos: MET Norway (CC BY 4.0)",
    generado_en: new Date(ahora).toISOString(),
    rejilla,
    stats,
    puntos: salida,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // España y Portugal en `destino`; NZ al lado (nz.json), en la misma pasada.
  const destino = process.argv[2] || "todos.json";
  const inst = await generarInstantanea();
  writeFileSync(destino, JSON.stringify(inst));
  console.log(`Instantánea MET Norway: ${inst.puntos.length} puntos`, inst.stats);
  const puntosNZ = puntosInstantaneaNZ();
  const nz = await generarInstantanea({ puntos: puntosNZ, ruta: RUTA_NZ, rejilla: { paso: PASO_NZ, cajas: CAJAS_REJILLA_NZ } });
  writeFileSync(join(dirname(destino), "nz.json"), JSON.stringify(nz));
  console.log(`Instantánea MET Norway NZ: ${nz.puntos.length} puntos`, nz.stats);
  const regionesPasado = [["es", inst], ["nz", nz]];
  let us = null;
  if (usaActivo()) {
    us = await generarInstantanea({ puntos: puntosInstantaneaUS(), ruta: RUTA_US, rejilla: { paso: PASO_US, cajas: CAJAS_REJILLA_US } });
    writeFileSync(join(dirname(destino), "us.json"), JSON.stringify(us));
    console.log(`Instantánea MET Norway US: ${us.puntos.length} puntos`, us.stats);
    regionesPasado.push(["us", us]);
  }
  // Pasado reciente (2026-12-05, functions/_lib/pasado-met.js): lo que MET
  // prevé para la hora anterior a ahora y las 3 siguientes queda guardado por
  // día UTC, para rellenar las horas pasadas sin Open-Meteo.
  const ahora = Date.now();
  for (const [region, datos] of regionesPasado) {
    const dias = [diaUTC(ahora - 2 * 3600e3), diaUTC(ahora), diaUTC(ahora + 4 * 3600e3)];
    const existentes = await leerPasados(region, [...new Set(dias)]);
    const archivo = archivarInstantanea(datos, existentes, ahora);
    for (const [clave, f] of archivo) {
      const [dia, tipo] = [clave.slice(0, 10), clave.slice(11)];
      const ruta = join(dirname(destino), "..", rutaPasado(region, dia, tipo));
      mkdirSync(dirname(ruta), { recursive: true });
      writeFileSync(ruta, JSON.stringify(f));
    }
    console.log(`Pasado MET ${region}: ${[...archivo.keys()].join(", ")}`);
  }
  // Más de un 10 % de fallos: en rojo (no se sube una instantánea a medias
  // sin que se note, comun pruebas-y-alertas.md P4).
  if (inst.stats.fallos > puntosInstantanea().length * 0.1 || nz.stats.fallos > puntosNZ.length * 0.1 || (us && us.stats.fallos > puntosInstantaneaUS().length * 0.1)) {
    console.log("::error::Demasiados fallos pidiendo a MET Norway");
    process.exit(1);
  }
}
