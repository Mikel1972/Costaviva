// scripts/oleaje-reglas/exposicion.mjs — exposición al oleaje de CUALQUIER
// punto de la costa, calculada con la batimetría (2027-01-01, Mikel: «todo
// debiera funcionar para cualquier punto de la costa… sin intervención
// humana»). Sin IA; GEBCO_2026 (OPeNDAP de CEDA, público y sin clave).
//
// Para cada punto busca el agua más cercana (≥ PROF_INICIO_M de profundidad)
// y lanza 36 rayos (cada 10°) hasta ALCANCE_KM: la «abertura» de un rumbo es
// cuánto recorre el rayo por mar antes de tocar tierra (fetch), de 0 (tierra
// enseguida: abrigado por un cabo o un dique) a 1 (mar abierto). Además, la
// profundidad a 500 m y 1 km mar adentro en la dirección más abierta (pendiente
// de la playa). Lo usa functions/_lib/ola-rompiente.js para saber cuánto
// oleaje de cada dirección llega a la orilla.
//
// Uso: node scripts/oleaje-reglas/exposicion.mjs          # todos los spots y cámaras
//      node scripts/oleaje-reglas/exposicion.mjs --punto "Nombre,43.32,-1.98"
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { valorRejilla, latFila, lonCol } from "../../assets/js/batimetria-calculo.js";

export const ALCANCE_KM = 25;
export const PASO_KM = 0.2;
export const PROF_INICIO_M = 2;
export const BUSCA_AGUA_KM = 3;
export const SECTORES = 36;
const KM_LAT = 110.57;
const kmLon = (lat) => 111.32 * Math.cos((lat * Math.PI) / 180);

function celda(g, lat, lon) {
  return [Math.round((lat - g.lat0) / g.dlat), Math.round((lon - g.lon0) / g.dlon)];
}
export function elevacion(g, lat, lon) {
  const [f, c] = celda(g, lat, lon);
  return valorRejilla(g, f, c);
}

// Punto de agua (elevación ≤ -PROF_INICIO_M) más cercano, o null.
export function aguaCercana(g, lat, lon, maxKm = BUSCA_AGUA_KM) {
  const e = elevacion(g, lat, lon);
  if (Number.isFinite(e) && e <= -PROF_INICIO_M) return { lat, lon, km: 0 };
  const [f0, c0] = celda(g, lat, lon);
  const rf = Math.ceil(maxKm / (g.dlat * KM_LAT)), rc = Math.ceil(maxKm / (g.dlon * kmLon(lat)));
  let mejor = null;
  for (let f = f0 - rf; f <= f0 + rf; f++) {
    for (let c = c0 - rc; c <= c0 + rc; c++) {
      const v = valorRejilla(g, f, c);
      if (!(v <= -PROF_INICIO_M)) continue;
      const la = latFila(g, f), lo = lonCol(g, c);
      const km = Math.hypot((la - lat) * KM_LAT, (lo - lon) * kmLon(lat));
      if (km <= maxKm && (!mejor || km < mejor.km)) mejor = { lat: la, lon: lo, km };
    }
  }
  return mejor;
}

// Abertura de cada uno de los 36 rumbos (de dónde viene la ola: 0 = N).
export function exposicionDesdeRejilla(g, lat, lon) {
  const a = aguaCercana(g, lat, lon);
  if (!a) return null;
  const abertura = [];
  for (let k = 0; k < SECTORES; k++) {
    const r = (k * 360 / SECTORES) * Math.PI / 180;
    let d = 0;
    for (d = PASO_KM; d <= ALCANCE_KM; d += PASO_KM) {
      const la = a.lat + (Math.cos(r) * d) / KM_LAT, lo = a.lon + (Math.sin(r) * d) / kmLon(a.lat);
      const v = elevacion(g, la, lo);
      if (!Number.isFinite(v)) { d = ALCANCE_KM; break; } // fuera de la caja: abierto
      if (v > 0) break;
    }
    abertura.push(+Math.min(1, d / ALCANCE_KM).toFixed(2));
  }
  // Rumbo más abierto (media circular ponderada) y profundidad delante.
  let sx = 0, sy = 0;
  abertura.forEach((w, k) => { const r = (k * 10 * Math.PI) / 180; sx += w ** 2 * Math.sin(r); sy += w ** 2 * Math.cos(r); });
  const normal = Math.round(((Math.atan2(sx, sy) * 180) / Math.PI + 360) % 360);
  const rn = (normal * Math.PI) / 180;
  const prof = (km) => { const v = elevacion(g, a.lat + (Math.cos(rn) * km) / KM_LAT, a.lon + (Math.sin(rn) * km) / kmLon(a.lat)); return Number.isFinite(v) && v < 0 ? +(-v).toFixed(1) : null; };
  return { normal, abertura, aguaKm: +a.km.toFixed(2), prof500: prof(0.5), prof1000: prof(1) };
}

export function cajaPara(lat, lon, km = ALCANCE_KM + BUSCA_AGUA_KM + 1) {
  const dl = km / KM_LAT, dn = km / kmLon(lat);
  return { sur: lat - dl, norte: lat + dl, oeste: lon - dn, este: lon + dn };
}

async function main() {
  const { rejillaGebco } = await import("../batimetria/batimetria.mjs");
  const iP = process.argv.indexOf("--punto");
  if (iP > 0) {
    const [n, la, lo] = process.argv[iP + 1].split(",");
    const g = await rejillaGebco(cajaPara(+la, +lo));
    console.log(n, JSON.stringify(exposicionDesdeRejilla(g, +la, +lo)));
    return;
  }
  const { SPOTS } = await import("../../functions/prevision.js");
  const { SPOTS_NZ } = await import("../../functions/_lib/nz/spots-nz.js");
  const { CAMARAS_OLEAJE } = await import("../../functions/_lib/oleaje-camaras.js");
  const puntos = new Map();
  for (const s of [...SPOTS, ...SPOTS_NZ]) puntos.set(s.slug, { lat: s.lat, lon: s.lon });
  for (const [id, c] of Object.entries(CAMARAS_OLEAJE)) puntos.set(`camara:${id}`, { lat: c.lat, lon: c.lon });
  const out = {};
  for (const [id, p] of puntos) {
    for (let i = 1; i <= 3; i++) {
      try { out[id] = exposicionDesdeRejilla(await rejillaGebco(cajaPara(p.lat, p.lon)), p.lat, p.lon); break; }
      catch (e) { if (i === 3) console.log(`::warning::${id}: ${e.message}`); await new Promise((r) => setTimeout(r, 2000 * i)); }
    }
    process.stdout.write(".");
  }
  const salida = new URL("../../functions/_lib/exposicion-costa-datos.js", import.meta.url);
  writeFileSync(salida, "// Generado por scripts/oleaje-reglas/exposicion.mjs (GEBCO_2026). No editar a mano.\n" +
    "// abertura: 36 rumbos (0°, 10°… de dónde viene la ola), 0 = tierra enseguida, 1 = mar abierto 25 km.\n" +
    `export default ${JSON.stringify(Object.fromEntries(Object.entries(out).sort()))};\n`);
  console.log(`\n${Object.keys(out).length} puntos`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
