// scripts/fuentes/lanzar-radar-hf.mjs
// ¿Toca lanzar corrientes-radar.yml? (2026-12-14, vigía de frescura en rojo.)
// Sin IA, sin dependencias (Node 20).
//
// El `schedule:` de corrientes-radar.yml (4 al día) solo salía 1-2 veces al
// día: del 09/12 al 14/12, huecos de 16-20 h entre pasadas (trampa 15 de
// comun), y el vigía (`corrientes_radar_hf`, 14 h) salía en rojo. Pasarlo a
// pg_cron necesitaría una migración; en su lugar lo lanza este paso de
// prevision-precalculada.yml, que pg_cron ya lanza puntual cada 30 min, igual
// que la instantánea de MET (edad-instantanea-met.mjs): HEAD de
// corrientes-radar/indice.json y, si tiene LANZAR_HORAS o más, un
// workflow_dispatch con el GITHUB_TOKEN del propio run (permiso actions:
// write; los workflow_dispatch del GITHUB_TOKEN sí arrancan otro workflow).
//
// Para no lanzarlo cada 30 min si falla o tarda: nada si hay una ejecución de
// corrientes-radar.yml (de cualquier tipo, también la del schedule) creada en
// los últimos ESPERA_MIN minutos. Así, con el radar caído, un intento cada
// ~1,5 h como mucho.
//
// Uso (en Actions): GH_TOKEN, GITHUB_REPOSITORY.
//   node scripts/fuentes/lanzar-radar-hf.mjs
// Escribe una línea en $GITHUB_STEP_SUMMARY. Sale con 1 solo si el
// dispatch falla (el paso lleva continue-on-error).

import { appendFileSync } from "node:fs";
import { baseInstantaneas } from "../../functions/_lib/instantaneas.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { leerLastModified, formatearEdad } from "./edad-instantanea-met.mjs";

export const RUTA_INDICE_RADAR_HF = "corrientes-radar/indice.json";
// Cada ~6 h, como el schedule (los radares llevan ~4-5 h de retraso).
export const LANZAR_HORAS = 5.75;
export const ESPERA_MIN = 90;
export const WORKFLOW = "corrientes-radar.yml";

// runs: [{ created_at, status }] de la API de GitHub (los más nuevos).
export function decidirLanzamiento({ lastModified, runs = [], ahora = Date.now(), lanzarHoras = LANZAR_HORAS, esperaMin = ESPERA_MIN } = {}) {
  const t = typeof lastModified === "number" ? lastModified : Date.parse(lastModified || "");
  const edadHoras = Number.isFinite(t) ? Math.max(0, (ahora - t) / 3600e3) : null;
  if (edadHoras !== null && edadHoras < lanzarHoras) {
    return { lanzar: false, edadHoras, motivo: `reciente (menos de ${lanzarHoras} h)` };
  }
  const reciente = runs.find((r) => {
    const c = Date.parse(r?.created_at || "");
    return Number.isFinite(c) && ahora - c < esperaMin * 60e3;
  });
  if (reciente) {
    return { lanzar: false, edadHoras, motivo: `ya hay una ejecución de hace menos de ${esperaMin} min (${reciente.status || "?"})` };
  }
  return { lanzar: true, edadHoras, motivo: edadHoras === null ? "edad desconocida" : `${lanzarHoras} h o más: toca` };
}

async function api(ruta, opciones = {}) {
  return fetchConTiempo(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${ruta}`, {
    ...opciones,
    headers: {
      authorization: `Bearer ${process.env.GH_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(opciones.headers || {}),
    },
  }, TIEMPO.lote);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const resumen = (linea) => {
    console.log(linea);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${linea}\n\n`);
  };
  const lastModified = await leerLastModified(`${baseInstantaneas(process.env)}/${RUTA_INDICE_RADAR_HF}`);
  let runs = [];
  try {
    const r = await api(`/actions/workflows/${WORKFLOW}/runs?per_page=5`);
    if (r.ok) runs = (await r.json()).workflow_runs || [];
  } catch {
    // Sin la lista se decide solo por la edad.
  }
  const d = decidirLanzamiento({ lastModified, runs });
  const edad = formatearEdad(d.edadHoras);
  if (!d.lanzar) {
    resumen(`Radar HF (${RUTA_INDICE_RADAR_HF}): edad ${edad}, ${d.motivo}; no se lanza.`);
  } else {
    const r = await api(`/actions/workflows/${WORKFLOW}/dispatches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ref: process.env.GITHUB_REF_NAME || "main" }),
    });
    if (r.status === 204) {
      resumen(`Radar HF (${RUTA_INDICE_RADAR_HF}): edad ${edad}, ${d.motivo}; lanzado ${WORKFLOW}.`);
    } else {
      resumen(`⚠️ Radar HF: edad ${edad}; no se pudo lanzar ${WORKFLOW} (HTTP ${r.status}).`);
      console.log(`::warning title=Radar HF sin lanzar::HTTP ${r.status} al lanzar ${WORKFLOW}`);
      process.exit(1);
    }
  }
}
