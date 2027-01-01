// scripts/prevision/precalcular.mjs
// Previsión de España precalculada (2026-11-22, aprobado por Mikel: "si").
// La calcula prevision-precalculada.yml cada 30 min, fuera de Cloudflare,
// con el MISMO código que la Function (calcularPrevisionEs de
// functions/prevision.js), y la deja en Supabase Storage
// fuentes-gratuitas/prevision/es.json. /prevision la sirve tal cual (CPU casi
// nula); si falta o tiene más de 75 min, la calcula como antes. Sin IA.
//
// Nueva Zelanda (2026-12-12, aviso de Cloudflare: más de 100 cortes por CPU
// en 24 h; /prevision?region=nz costaba 40-600 ms en cada cálculo): con
// región, la de /prevision?region=<id> (calcularPrevisionRegion), con los
// datos de LINZ y del DOC leídos del propio repo (en Cloudflare los sirve
// env.ASSETS). Se sube como prevision/nz.json.
//
// Uso: node scripts/prevision/precalcular.mjs <salida.json> [región]
//   generado_en va la PRIMERA clave (la Function lee la edad sin parsear).
//   Sin estacionesAemet: la clave de AEMET solo está en Cloudflare y las
//   estaciones se añaden al servir.
//   Sale en rojo si más de la mitad de los spots vienen con error (no se
//   sube una previsión rota: la Function seguirá calculando la suya).

import { writeFileSync, readFileSync } from "node:fs";
// Antes que nada: copia en disco con revalidación (CV_CACHE_INSTANTANEAS).
import "../fuentes/cache-disco.mjs";
import { calcularPrevisionEs, calcularPrevisionRegion } from "../../functions/prevision.js";

export const ORIGEN = "https://costaviva.org";
const RAIZ = new URL("../../", import.meta.url);

// Doble de env.ASSETS de Pages: los ficheros del repo por su ruta.
export const assetsDelRepo = (raiz = RAIZ) => ({
  async fetch(peticion) {
    const ruta = decodeURIComponent(new URL(peticion instanceof Request ? peticion.url : String(peticion)).pathname).replace(/^\/+/, "");
    if (ruta.split("/").includes("..")) return new Response("no", { status: 404 });
    try {
      return new Response(readFileSync(new URL(ruta, raiz)), { headers: { "content-type": "application/json" } });
    } catch {
      return new Response("no encontrado", { status: 404 });
    }
  },
});

export const MAX_FRACCION_ERROR = 0.5;

export function armarJson(datos, ahora = new Date()) {
  const { estacionesAemet, ...resto } = datos;
  return JSON.stringify({ generado_en: ahora.toISOString(), ...resto });
}

export function demasiadosErrores(spots, max = MAX_FRACCION_ERROR) {
  if (!Array.isArray(spots) || !spots.length) return true;
  return spots.filter((s) => s && s.error).length > spots.length * max;
}

async function principal() {
  const [salida, region] = process.argv.slice(2);
  if (!salida) {
    console.log("::error::Uso: node scripts/prevision/precalcular.mjs <salida.json> [región]");
    process.exit(1);
  }
  const t0 = Date.now();
  const datos = region
    ? await calcularPrevisionRegion(region, { ...process.env, ASSETS: assetsDelRepo() }, ORIGEN)
    : await calcularPrevisionEs(process.env, { conAemet: false, reintentarCaudales: true });
  const conError = datos.spots.filter((s) => s.error);
  console.log(`Spots: ${datos.spots.length}, con error: ${conError.length}, fuentes: ${(datos.fuentesDatos || []).join(", ")}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const s of conError.slice(0, 5)) console.log(`  ${s.slug}: ${String(s.error).slice(0, 160)}`);
  // Sin las tablas de LINZ la marea de NZ saldría vacía en todos los spots:
  // mejor no subir nada (la Function la calculará con las suyas).
  if (region && !datos.atribuciones?.mareaDisponible) {
    console.log("::error::sin datos de marea de LINZ: no se sube la previsión");
    process.exit(1);
  }
  if (demasiadosErrores(datos.spots)) {
    console.log(`::error::${conError.length} de ${datos.spots.length} spots con error: no se sube la previsión`);
    process.exit(1);
  }
  const json = armarJson(datos);
  writeFileSync(salida, json);
  console.log(`Escrito ${salida} (${(json.length / 1e6).toFixed(2)} MB)`);
}

if (import.meta.url === `file://${process.argv[1]}`) await principal();
