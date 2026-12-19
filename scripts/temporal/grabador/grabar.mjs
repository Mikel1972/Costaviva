// scripts/temporal/grabador/grabar.mjs
// Grabador del temporal (2026-12-17, TEMPORAL: se quita después del 21/12;
// CLAUDE.md «Grabador del temporal»). Sin IA ni APIs de pago; nunca
// Open-Meteo: la previsión es la NUESTRA (costaviva.org/meteo: Copernicus
// Marine y MET Norway). Una pasada = una franja de 30 min:
//   - boyas.jsonl: medidas nuevas de las boyas (boyas.py + Nazaré de /prevision)
//   - estaciones.jsonl: AEMET de la costa atlántica y cantábrica (/prevision)
//   - prevision-en-boyas.jsonl: lo que decía nuestra previsión en cada boya
//     a esta hora
//   - previsiones/<AAAA-MM-DDTHH>Z.json: la previsión completa hasta el
//     22/12 en cada boya, cada 6 h (la primera = «lo que predijimos»)
//   - fotogramas.jsonl: qué cámaras dieron fotograma (las imágenes van a un
//     artefacto privado de Actions, nunca al repo)
//   - pasadas.jsonl: resumen de cada pasada (una por franja)
//
// Uso: node grabar.mjs --boyas /tmp/boyas.json --dir datos-robots/temporal-2026-12 [--fotos /tmp/fotogramas]
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fetchConTiempo, TIEMPO } from "../../../functions/_lib/fetch-con-tiempo.js";
import { ESTACIONES_AEMET } from "../../../functions/prevision.js";
import {
  PUNTOS, franja, dentroDeVentana, lecturasBoyas, lecturaNazare, lecturasEstaciones, soloNuevas, claveLectura,
  valoresEnHora, serieEnVentana, unidades, tocaPrevisionCompleta, nombrePrevision, urlMarine, urlForecast, filasOrilla,
} from "./lib.mjs";
import { grabarFotogramas } from "./fotogramas.mjs";

const BASE = (process.env.COSTAVIVA_URL || "https://costaviva.org").replace(/\/+$/, "");
const CABECERAS = { "user-agent": "costaviva-robot-grabador-temporal" };

function argumento(nombre) {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > 0 ? process.argv[i + 1] : null;
}

async function pedirJson(url, intentos = 3, tiempo = TIEMPO.datos) {
  let ultimo;
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetchConTiempo(url, { headers: CABECERAS }, tiempo);
      if (r.ok) return await r.json();
      ultimo = new Error(`HTTP ${r.status}`);
      if (r.status < 500 && r.status !== 429) break;
    } catch (e) {
      ultimo = e;
    }
    await new Promise((ok) => setTimeout(ok, 1500 * i));
  }
  throw ultimo;
}

const leerJsonl = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean) : []);
const anadir = (f, filas) => { if (filas.length) appendFileSync(f, filas.map((x) => JSON.stringify(x)).join("\n") + "\n"); };

async function main() {
  const ahora = Date.now();
  if (!dentroDeVentana(ahora)) {
    console.log("Grabación terminada (después del 21/12): no se hace nada.");
    return;
  }
  const dir = argumento("dir") || "datos-robots/temporal-2026-12";
  const fBoyas = argumento("boyas");
  const dirFotos = argumento("fotos");
  mkdirSync(join(dir, "previsiones"), { recursive: true });
  const fr = franja(ahora);
  const pasadas = leerJsonl(join(dir, "pasadas.jsonl"));
  if (pasadas.some((p) => p.franja === fr)) {
    console.log(`Franja ${fr} ya grabada: no se repite.`);
    return;
  }
  const errores = [];

  // 1) Boyas de Copernicus (boyas.py) + Nazaré y estaciones de /prevision.
  let raw = {};
  try { raw = JSON.parse(readFileSync(fBoyas, "utf8")); } catch (e) { errores.push(`boyas.py: ${e.message}`); }
  let prevision = null;
  try { prevision = await pedirJson(`${BASE}/prevision`, 2, TIEMPO.propia); } catch (e) { errores.push(`/prevision: ${e.message}`); }
  const lecturas = lecturasBoyas(raw);
  const nazare = lecturaNazare(prevision?.boyas);
  if (nazare) lecturas.push(nazare);
  const fB = join(dir, "boyas.jsonl");
  const nuevasBoyas = soloNuevas(lecturas, leerJsonl(fB).map(claveLectura)).map((l) => ({ grabado: fr, ...l }));
  anadir(fB, nuevasBoyas);

  const nombres = Object.fromEntries(ESTACIONES_AEMET.map((e) => [e.idema, e.nombre]));
  const fE = join(dir, "estaciones.jsonl");
  const est = lecturasEstaciones(prevision?.estacionesAemet, nombres);
  if (prevision && !est.length) errores.push("/prevision sin estacionesAemet");
  const nuevasEst = soloNuevas(est, leerJsonl(fE).map(claveLectura)).map((l) => ({ grabado: fr, ...l }));
  anadir(fE, nuevasEst);

  // 1b) Nuestra estimación EN LA ORILLA de cada spot de la costa del temporal
  // (2026-12-19, Mikel: «utilizar este temporal para validar nuestras
  // estimaciones en costa con las reales»). Se compara después con las boyas
  // costeras y las cámaras. Toda la costa del temporal: Galicia entera (desde A Guarda), Asturias, Cantabria y Euskadi (lat ≥ 41,8).
  if (prevision?.spots) anadir(join(dir, "orilla-spots.jsonl"), filasOrilla(prevision, fr));

  // 2) Nuestra previsión en cada boya.
  const enHora = [];
  const completas = {};
  let unid = {};
  for (const p of PUNTOS) {
    try {
      const [marine, forecast] = await Promise.all([pedirJson(urlMarine(BASE, p)), pedirJson(urlForecast(BASE, p))]);
      enHora.push({ franja: fr, punto: p.id, hora: new Date(Math.floor(ahora / 3600e3) * 3600e3).toISOString().slice(0, 13) + ":00Z", ...valoresEnHora(marine, ahora), ...valoresEnHora(forecast, ahora) });
      unid = { ...unid, ...unidades(marine, forecast) };
      completas[p.id] = { nombre: p.nombre, lat: p.lat, lon: p.lon, ...serieEnVentana(marine, forecast) };
    } catch (e) {
      errores.push(`previsión ${p.id}: ${e.message}`);
    }
  }
  anadir(join(dir, "prevision-en-boyas.jsonl"), enHora);
  let previsionCompleta = null;
  const dirPrev = join(dir, "previsiones");
  if (Object.keys(completas).length && tocaPrevisionCompleta(readdirSync(dirPrev), ahora)) {
    previsionCompleta = nombrePrevision(ahora);
    writeFileSync(join(dirPrev, previsionCompleta), JSON.stringify({
      emitida: new Date(ahora).toISOString(),
      fuente: "costaviva.org/meteo (Copernicus Marine IBI y MET Norway; rachas ECMWF Open Data)",
      unidades: unid,
      puntos: completas,
    }));
  }

  // 3) Fotogramas (artefacto privado).
  let camaras = [];
  if (dirFotos) {
    try {
      camaras = await grabarFotogramas(join(dirFotos, fr.replace(/:/g, "")));
      anadir(join(dir, "fotogramas.jsonl"), camaras.map((c) => ({ franja: fr, ...c })));
    } catch (e) {
      errores.push(`fotogramas: ${e.message}`);
    }
  }

  const resumen = {
    franja: fr, inicio: new Date(ahora).toISOString(), fin: new Date().toISOString(),
    boyas_nuevas: nuevasBoyas.length, estaciones_nuevas: nuevasEst.length,
    puntos_prevision: enHora.length, prevision_completa: previsionCompleta,
    camaras_ok: camaras.filter((c) => c.ok).length, errores,
  };
  anadir(join(dir, "pasadas.jsonl"), [resumen]);
  console.log(JSON.stringify(resumen, null, 1));
  if (!nuevasBoyas.length && !enHora.length) {
    console.log("::warning::Pasada sin boyas nuevas ni previsión");
  }
}

await main();
