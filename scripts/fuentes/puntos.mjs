// scripts/fuentes/puntos.mjs
// Lista de puntos para descargar-ibi.py: los SPOTS de la app y las boyas de
// Puertos del Estado (estas solo para la comparativa). Sin IA.
// Uso: node scripts/fuentes/puntos.mjs [--region nz] > puntos.json
// Sin --region: España y Portugal (SPOTS_ES, modelo IBI). Con --region nz
// (2026-12-05): los spots de Nueva Zelanda, para Copernicus GLOBAL
// (descargar-ibi.py --region nz). Con --region us (2026-12-24), los de Florida.
import { SPOTS_ES as SPOTS, BOYAS } from "../../functions/prevision.js";
import { SPOTS_NZ } from "../../functions/_lib/nz/spots-nz.js";
import { SPOTS_US } from "../../functions/_lib/us/spots-us.js";

export function puntosMar(region = "es") {
  if (region === "nz") return SPOTS_NZ.map((s) => ({ id: s.slug, tipo: "spot", lat: s.lat, lon: s.lon }));
  // Florida (2026-12-24, oculta): Copernicus GLOBAL, como NZ.
  if (region === "us") return SPOTS_US.map((s) => ({ id: s.slug, tipo: "spot", lat: s.lat, lon: s.lon }));
  return [
    ...SPOTS.map((s) => ({ id: s.slug, tipo: "spot", lat: s.lat, lon: s.lon })),
    ...BOYAS.map((b) => ({ id: `boya-${b.codigo}`, tipo: "boya", lat: b.lat, lon: b.lon })),
  ];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf("--region");
  const region = i > 0 ? process.argv[i + 1] : "es";
  if (!["es", "nz", "us"].includes(region)) {
    console.error(`región desconocida: ${region}`);
    process.exit(1);
  }
  process.stdout.write(JSON.stringify(puntosMar(region), null, 1) + "\n");
}
