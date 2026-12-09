#!/usr/bin/env node
// scripts/pueblos/generar-pueblos-costa.mjs
//
// Pueblos y ciudades de costa de España, Portugal y Nueva Zelanda para la
// vista de tabla (/tabla, 2026-12-09, Mikel: «todos los pueblos de costa,
// para que la lista cerca de mí sea densa»). Sin IA, sin red en el cálculo,
// se lanza A MANO una vez y el resultado se sube al repo:
//   assets/datos/pueblos-costa.json
//
// De dónde sale:
//   - Lugares: volcados de GeoNames (https://download.geonames.org/export/dump/
//     ES.zip, PT.zip, NZ.zip; licencia CC BY 4.0, atribución «GeoNames»).
//     Se quería OpenStreetMap (Overpass), pero el 2026-12-09 ningún servidor
//     de Overpass respondía desde la sesión que lo generó (overpass-api.de
//     cortaba la conexión; kumi, private.coffee sin base de datos o
//     saturados). Si algún día se rehace con OSM, la forma de salida es la
//     misma y la página no cambia.
//     Clases P con código PPL, PPLA, PPLA2, PPLA3, PPLA4 y PPLC (núcleos de
//     población; fuera barrios PPLX, lugares abandonados, históricos...).
//     Más los MUNICIPIOS (clase A: ADM3 en España, ADM2 —concelhos— en
//     Portugal) que no tienen un núcleo P con su nombre a ≤ 5 km: GeoNames
//     tiene Lemoiz o Santoña solo como municipio (2026-12-09, buscador).
//   - Costa: los polígonos de tierra de OSM simplificados que ya usa la app
//     (assets/datos/tierra/es.geojson y nz.geojson, © OpenStreetMap
//     contributors, ODbL). Un lugar entra si está a ≤ 2 km del borde
//     tierra/mar (dentro o fuera del polígono). Los bordes que coinciden con
//     el recorte del fichero (bbox) no son costa y no cuentan. Azores queda
//     fuera del recorte de es.geojson: sin pueblos allí.
//
// Uso:
//   mkdir -p /tmp/geonames && cd /tmp/geonames
//   for c in ES PT NZ; do curl -sO https://download.geonames.org/export/dump/$c.zip && unzip -o $c.zip $c.txt; done
//   node scripts/pueblos/generar-pueblos-costa.mjs /tmp/geonames
//
// Salida compacta: { generado, fuente, atribucion, km_costa, columnas,
// pueblos: [[nombre, lat, lon, pais], ...] } con 3 decimales (~100 m).
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const KM_COSTA = 2;
const CODIGOS = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"]);
const PAISES = [
  { cc: "ES", tierra: "es", municipio: "ADM3" },
  { cc: "PT", tierra: "es", municipio: "ADM2" },
  { cc: "NZ", tierra: "nz", municipio: null },
];

// Segmentos de costa de un geojson, sin los que caen sobre el recorte.
export function segmentosCosta(geo) {
  const segs = [];
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  const anillos = [];
  for (const f of geo.features) {
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    for (const p of polys) for (const r of p) {
      anillos.push(r);
      for (const [x, y] of r) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    }
  }
  const enBorde = (x, y) => Math.abs(x - b[0]) < 1e-6 || Math.abs(x - b[2]) < 1e-6 || Math.abs(y - b[1]) < 1e-6 || Math.abs(y - b[3]) < 1e-6;
  for (const r of anillos) {
    for (let i = 1; i < r.length; i++) {
      const [x1, y1] = r[i - 1], [x2, y2] = r[i];
      if (enBorde(x1, y1) && enBorde(x2, y2)) continue;
      segs.push([x1, y1, x2, y2]);
    }
  }
  return segs;
}

// Rejilla de 0,1° con los segmentos que tocan cada celda (con margen).
function indice(segs, celda = 0.1) {
  const m = new Map();
  for (const s of segs) {
    const x0 = Math.floor((Math.min(s[0], s[2]) - 0.03) / celda), x1 = Math.floor((Math.max(s[0], s[2]) + 0.03) / celda);
    const y0 = Math.floor((Math.min(s[1], s[3]) - 0.03) / celda), y1 = Math.floor((Math.max(s[1], s[3]) + 0.03) / celda);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const k = `${x},${y}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(s);
    }
  }
  return { m, celda };
}

// Distancia en km de un punto a un segmento (proyección local, vale a < 10 km).
export function kmASegmento(lat, lon, s) {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.57;
  const ax = (s[0] - lon) * kx, ay = (s[1] - lat) * ky, bx = (s[2] - lon) * kx, by = (s[3] - lat) * ky;
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? -(ax * dx + ay * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const px = ax + t * dx, py = ay + t * dy;
  return Math.hypot(px, py);
}

function kmACosta(lat, lon, idx) {
  const cx = Math.floor(lon / idx.celda), cy = Math.floor(lat / idx.celda);
  let min = Infinity;
  for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) {
    for (const s of idx.m.get(`${x},${y}`) || []) min = Math.min(min, kmASegmento(lat, lon, s));
  }
  return min;
}

const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function filtrarCosteros(lineas, idx, { cc, km = KM_COSTA, lonMas360 = false, municipio = null } = {}) {
  const out = [];
  const municipios = [];
  for (const l of lineas) {
    const c = l.split("\t");
    const esMunicipio = municipio && c[6] === "A" && c[7] === municipio;
    if (!esMunicipio && (c[6] !== "P" || !CODIGOS.has(c[7]))) continue;
    const lat = Number(c[4]);
    let lon = Number(c[5]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const lonCalc = lonMas360 && lon < 0 ? lon + 360 : lon;
    if (kmACosta(lat, lonCalc, idx) > km) continue;
    (esMunicipio ? municipios : out).push([c[1], +lat.toFixed(3), +lon.toFixed(3), cc]);
  }
  // Un municipio solo si no hay ya un núcleo con su nombre a ≤ 5 km.
  for (const m of municipios) {
    const igual = out.some((p) => norm(p[0]) === norm(m[0]) && Math.abs(p[1] - m[1]) < 0.045 && Math.abs(p[2] - m[2]) < 0.06);
    if (!igual) out.push(m);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error("uso: node scripts/pueblos/generar-pueblos-costa.mjs <carpeta con ES.txt PT.txt NZ.txt>"); process.exit(1); }
  const idxs = {};
  for (const t of ["es", "nz"]) idxs[t] = indice(segmentosCosta(JSON.parse(readFileSync(join(RAIZ, "assets/datos/tierra", `${t}.geojson`), "utf8"))));
  let pueblos = [];
  for (const p of PAISES) {
    const lineas = readFileSync(join(dir, `${p.cc}.txt`), "utf8").split("\n");
    const r = filtrarCosteros(lineas, idxs[p.tierra], { cc: p.cc, lonMas360: p.cc === "NZ", municipio: p.municipio });
    console.log(`${p.cc}: ${r.length}`);
    pueblos.push(...r);
  }
  // Mismo nombre a menos de 1 km: uno solo.
  const vistos = [];
  pueblos = pueblos.filter((p) => {
    if (vistos.some((v) => v[0] === p[0] && Math.abs(v[1] - p[1]) < 0.01 && Math.abs(v[2] - p[2]) < 0.012)) return false;
    vistos.push(p);
    return true;
  }).sort((a, b) => a[3].localeCompare(b[3]) || a[1] - b[1] || a[2] - b[2]);
  const salida = {
    generado: new Date().toISOString().slice(0, 10),
    fuente: "GeoNames (lugares P: PPL, PPLA-PPLA4, PPLC; municipios ADM3 en ES y ADM2 en PT sin núcleo de su nombre) a ≤ 2 km de la costa de OpenStreetMap (assets/datos/tierra)",
    atribucion: "GeoNames (CC BY 4.0) · © OpenStreetMap contributors (ODbL)",
    km_costa: KM_COSTA,
    columnas: ["nombre", "lat", "lon", "pais"],
    pueblos,
  };
  const f = join(RAIZ, "assets/datos/pueblos-costa.json");
  writeFileSync(f, JSON.stringify(salida).replace(/\],\[/g, "],\n[") + "\n");
  console.log(`total ${pueblos.length} -> ${f}`);
}
