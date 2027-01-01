// scripts/temporal/calcular-aviso.mjs
// Robot del aviso de temporal (2026-12-17, CLAUDE.md «Aviso de temporal").
// Sin IA y sin APIs de pago: lo lanza .github/workflows/aviso-temporal.yml
// cada 3 h.
//
// Por cada zona de assets/js/aviso-temporal.js pide a NUESTRA API pública
// (https://costaviva.org/meteo/marine y /meteo/forecast: Copernicus Marine y
// MET Norway, con su caché de 30-60 min en el edge) la ola y el periodo en un
// punto de mar abierto y las rachas en uno de costa, los próximos 5 días, y
// escribe <salida>/temporal.json. El workflow lo sube a
// fuentes-gratuitas/avisos/temporal.json y la app lo lee en
// /fg/avisos/temporal.json.
//
// Uso: node scripts/temporal/calcular-aviso.mjs <directorio_salida>
// Sale en rojo SIN escribir nada si fallan más de la mitad de las zonas.
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { ZONAS, analizarZona, construirAviso } from "../../assets/js/aviso-temporal.js";
import { SPOTS_ES } from "../../functions/prevision.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

const BASE = (process.env.COSTAVIVA_URL || "https://costaviva.org").replace(/\/+$/, "");
const CABECERAS = { "user-agent": "costaviva-robot-aviso-temporal" };

async function pedirJson(url, intentos = 3) {
  let ultimo;
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetchConTiempo(url, { headers: CABECERAS }, TIEMPO.proveedor);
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

export async function leerAnterior(base = BASE) {
  try {
    const r = await fetchConTiempo(`${base}/fg/avisos/temporal.json`, { headers: CABECERAS }, TIEMPO.proveedor);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function calcular({ base = BASE, ahora = Date.now(), pedir = pedirJson, anterior = undefined } = {}) {
  const resultados = [];
  const errores = [];
  for (const z of ZONAS) {
    try {
      const [lat, lon] = z.puntoMar;
      const [latC, lonC] = z.puntoCosta;
      const marine = await pedir(`${base}/meteo/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,wave_period&forecast_days=5`);
      const forecast = await pedir(`${base}/meteo/forecast?latitude=${latC}&longitude=${lonC}&hourly=wind_speed_10m,wind_gusts_10m&forecast_days=5`);
      resultados.push(analizarZona(z, marine, forecast, { ahora }));
    } catch (e) {
      errores.push(`${z.id}: ${String(e?.message || e)}`);
    }
  }
  const prev = anterior === undefined ? await leerAnterior(base) : anterior;
  const aviso = construirAviso(resultados, { ahora, anterior: prev, spots: SPOTS_ES });
  return { aviso, resultados, errores };
}

function tabla(resultados) {
  const filas = resultados.map((r) => `| ${r.id} | ${r.ola ?? "–"} | ${r.racha ?? "–"} | ${r.activo ? `**${r.nivel}**` : "–"} | ${r.pico || ""} |`);
  return ["| Zona | Ola máx (m) | Racha máx (km/h) | Temporal | Pico (UTC) |", "|---|---|---|---|---|", ...filas].join("\n");
}

async function main() {
  const salida = process.argv[2];
  if (!salida) {
    console.log("::error::Uso: node scripts/temporal/calcular-aviso.mjs <directorio_salida>");
    process.exit(1);
  }
  const { aviso, resultados, errores } = await calcular();
  for (const e of errores) console.log(`::warning::${e}`);
  const resumen = [
    `## Aviso de temporal: ${aviso.activo ? `ACTIVO (${aviso.id})` : "sin temporal"}`,
    aviso.activo ? `Lo peor: ${aviso.peor.desde} → ${aviso.peor.hasta} (UTC). Máximos: ${aviso.max.ola} m, ${aviso.max.racha} km/h.` : "",
    "",
    tabla(resultados),
    errores.length ? `\nZonas con error: ${errores.length}` : "",
  ].join("\n");
  console.log(resumen);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumen + "\n");
  if (errores.length > ZONAS.length / 2) {
    console.log(`::error::Fallan ${errores.length} de ${ZONAS.length} zonas: no se publica nada`);
    process.exit(1);
  }
  mkdirSync(salida, { recursive: true });
  writeFileSync(join(salida, "temporal.json"), JSON.stringify(aviso));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
