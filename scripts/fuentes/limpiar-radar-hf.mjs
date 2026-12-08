// scripts/fuentes/limpiar-radar-hf.mjs
// Borra del bucket fuentes-gratuitas los ficheros diarios de corrientes de
// radar HF (corrientes-radar/<RED>/<AAAA-MM-DD>.json) con más de DIAS días
// (2026-12-08). La matriz de momentos da por cerrados los momentos a los 40
// días, así que con 45 basta; son ~3-4 MB al día entre todas las redes.
// Sin IA. Lo lanza corrientes-radar.yml después de subir. Borra una ventana
// fija de días (no lista el bucket): si una pasada se salta, la siguiente
// cubre VENTANA días más. Los que no existen no dan error.
//
// Uso: node scripts/fuentes/limpiar-radar-hf.mjs [--dias 45]
// Necesita SUPABASE_SERVICE_ROLE_KEY.

import { pathToFileURL } from "node:url";

export const REDES = ["EUSKOOS", "DeltaEbro", "ICATMAR", "Ibiza", "Gibraltar", "Lisboa", "South", "PLOCAN"];
export const DIAS = 45;
export const VENTANA = 10;

export function rutasViejas(hoy, { redes = REDES, dias = DIAS, ventana = VENTANA } = {}) {
  const base = Date.parse(`${hoy}T00:00:00Z`);
  const out = [];
  for (let k = dias + 1; k <= dias + ventana; k++) {
    const d = new Date(base - k * 864e5).toISOString().slice(0, 10);
    for (const r of redes) out.push(`corrientes-radar/${r}/${d}.json`);
  }
  return out;
}

async function main() {
  const { fetchConTiempo, TIEMPO } = await import("../../functions/_lib/fetch-con-tiempo.js");
  const clave = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!clave) { console.log("::error::Falta SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
  const i = process.argv.indexOf("--dias");
  const dias = i > 0 ? Number(process.argv[i + 1]) : DIAS;
  if (!Number.isInteger(dias) || dias < 41) { console.log("::error::--dias: un entero de 41 o más (la matriz usa 40)"); process.exit(1); }
  const rutas = rutasViejas(new Date().toISOString().slice(0, 10), { dias });
  const r = await fetchConTiempo("https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/fuentes-gratuitas", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${clave}`, apikey: clave, "content-type": "application/json" },
    body: JSON.stringify({ prefixes: rutas }),
  }, TIEMPO.lote);
  if (!r.ok) { console.log(`::error::Storage HTTP ${r.status} al borrar ficheros viejos del radar HF`); process.exit(1); }
  const borrados = await r.json().catch(() => []);
  console.log(`Radar HF: ${Array.isArray(borrados) ? borrados.length : 0} ficheros diarios de más de ${dias} días borrados.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
}
