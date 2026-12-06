// scripts/fuentes/edad-instantanea-met.mjs
// ¿Hace falta rehacer la instantánea de MET Norway (atmosfera/todos.json)?
// (2026-12-01, propuesta costaviva-instantanea-met-fiable, sí de Mikel.)
// Sin IA, sin dependencias (Node 20).
//
// GitHub se saltaba muchas ejecuciones del cron `23 */3` de
// fuentes-gratuitas.yml (trampa 15 de comun): 2-4 instantáneas al día y
// huecos de ~14 h, y /prevision volvía a Open-Meteo para el viento. Ahora la
// rehace prevision-precalculada.yml, que pg_cron lanza cada 30 min con
// workflow_dispatch: este script mira la edad con un HEAD (Last-Modified del
// objeto en Supabase Storage, sin bajar los ~850 kB) y dice si toca.
//
//   edad >= REFRESCAR_HORAS (2 h 45 min) o desconocida -> refrescar=true
//     (con el reloj de 30 min sale una instantánea cada 3 h)
//   edad > MAX_EDAD_VIENTO_MET_HORAS (6 h) o desconocida -> aviso
//     (::warning:: en el resumen del run; /prevision estaba en Open-Meteo)
//
// Uso: node scripts/fuentes/edad-instantanea-met.mjs
//   Escribe refrescar=true|false y edad_horas=… en $GITHUB_OUTPUT y una línea
//   en $GITHUB_STEP_SUMMARY. Siempre sale con 0: si no puede mirar, pide
//   refrescar (rehacerla de más no rompe nada; MET se respeta por Expires).

import { appendFileSync } from "node:fs";
import { baseInstantaneas } from "../../functions/_lib/instantaneas.js";
import { RUTA_INSTANTANEA_MET, MAX_EDAD_VIENTO_MET_HORAS } from "../../functions/_lib/viento-metno.js";
import { fetchConTiempo } from "../../functions/_lib/fetch-con-tiempo.js";

export const REFRESCAR_HORAS = 2.75;

export function decidirRefresco({
  lastModified,
  ahora = Date.now(),
  refrescarHoras = REFRESCAR_HORAS,
  alertaHoras = MAX_EDAD_VIENTO_MET_HORAS,
} = {}) {
  const t = typeof lastModified === "number" ? lastModified : Date.parse(lastModified || "");
  if (!Number.isFinite(t)) {
    return { edadHoras: null, refrescar: true, alerta: true, motivo: "edad desconocida (no existe o sin Last-Modified)" };
  }
  // Un reloj algo adelantado no da edades negativas.
  const edadHoras = Math.max(0, (ahora - t) / 3600e3);
  const refrescar = edadHoras >= refrescarHoras;
  const alerta = edadHoras > alertaHoras;
  const motivo = alerta
    ? `más de ${alertaHoras} h: /prevision no podía usar el viento de esta instantánea (sin OPEN_METEO_API_KEY, NZ y el viento-campo se quedan sin datos a las 36 h)`
    : refrescar ? `${refrescarHoras} h o más: toca rehacerla` : "reciente";
  return { edadHoras, refrescar, alerta, motivo };
}

export function formatearEdad(h) {
  if (h === null || h === undefined) return "desconocida";
  const min = Math.round(h * 60);
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}

// HEAD del objeto público. Devuelve Last-Modified (texto) o null.
export async function leerLastModified(url, fetchImpl = fetchConTiempo) {
  try {
    // ?t= evita una copia en caché de algún intermedio.
    const r = await fetchImpl(`${url}?t=${Date.now()}`, { method: "HEAD", signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    return r.headers.get("last-modified");
  } catch {
    return null;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // España (todos.json) y, desde el 2026-12-05, NZ (nz.json): se rehacen
  // juntas, así que manda la más vieja (o la que falte).
  const rutas = [RUTA_INSTANTANEA_MET, "atmosfera/nz.json"];
  const fechas = await Promise.all(rutas.map((r) => leerLastModified(`${baseInstantaneas(process.env)}/${r}`)));
  const ms = fechas.map((f) => Date.parse(f || ""));
  const k = ms.findIndex((x) => !Number.isFinite(x)) >= 0 ? ms.findIndex((x) => !Number.isFinite(x)) : ms.indexOf(Math.min(...ms));
  const d = decidirRefresco({ lastModified: fechas[k] });
  const edad = formatearEdad(d.edadHoras);
  const linea = `Instantánea MET Norway (${rutas[k]}): edad ${edad}, ${d.motivo}; ${d.refrescar ? "se rehace" : "no se toca"}.`;
  console.log(linea);
  if (d.alerta) console.log(`::warning title=Instantánea MET vieja::${linea}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `refrescar=${d.refrescar}\nedad_horas=${d.edadHoras === null ? "" : d.edadHoras.toFixed(2)}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${d.alerta ? "⚠️ " : ""}${linea}\n\n`);
  }
}
