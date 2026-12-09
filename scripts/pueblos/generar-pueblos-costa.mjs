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
//     población; fuera lugares abandonados, históricos...). Barrios de una
//     ciudad (PPLX) solo en primera línea (≤ 1 km del mar abierto: El
//     Sardinero, Foz do Douro, Mission Bay...).
//     Más los MUNICIPIOS (clase A: ADM3 en España, ADM2 —concelhos— en
//     Portugal) que no tienen un núcleo P con su nombre a ≤ 5 km: GeoNames
//     tiene Lemoiz o Santoña solo como municipio (2026-12-09, buscador).
//   - Costa: SOLO MAR ABIERTO (2026-12-09, Mikel: «Hay un fallo gordo.
//     Tienen que ser pueblos con costa. Asua, Astrabudua… no tienen»; la
//     versión anterior contaba la orilla de la ría de Bilbao como costa
//     porque la línea de costa de OSM sube por las rías hasta donde llega
//     la marea). Criterio en scripts/pueblos/mar-abierto.mjs, sobre los
//     polígonos de tierra de OSM simplificados que ya usa la app
//     (assets/datos/tierra/es.geojson y nz.geojson, © OpenStreetMap
//     contributors, ODbL): agua a ≥ 0,6 km de tierra conectada con el mar
//     del recorte por canales de ≥ 1,2 km de ancho, ensanchada otra vez
//     0,6 km (apertura morfológica), menos el estuario interior del Tajo.
//     Un lugar entra si hay agua de ese mar abierto a ≤ 2 km de su punto.
//     Azores queda fuera del recorte de es.geojson: sin pueblos allí.
//
//     Decisiones que salen de la regla (comprobadas el 2026-12-09):
//       - Bizkaia: Getxo, Santurtzi, Zierbena, Sopela, Barrika, Plentzia,
//         Gorliz, Armintza, Lemoiz, Bakio, Bermeo, Mundaka, Elantxobe,
//         Lekeitio y Ondarroa dentro; Barakaldo, Sestao, Asua, Astrabudua,
//         Erandio, Galindo-Salcedillo, Arriaga, Bilbao y Leioa fuera
//         (3,9-12,6 km del agua ancha del Abra). Portugalete (boca de la
//         ría, 3,2 km): fuera; sus datos serían los de Santurtzi o Getxo.
//       - Galicia: las Rías Baixas y las rías anchas son mar (Baiona,
//         Vigo, Cangas, Moaña, Bueu, Marín, Sanxenxo, Vilagarcía, Muros,
//         A Coruña, Ares dentro). Fuera el fondo de las rías estrechas o tras
//         una bocana estrecha: Redondela (tras Rande), Ferrol y Mugardos
//         (tras la bocana), Betanzos, Pontevedra (2,6 km), Noia (2,3 km),
//         Viveiro (2,5 km), Tui (Miño).
//       - Tajo: fuera Lisboa ciudad, Almada, Barreiro, Seixal, Montijo y
//         Alcochete (ESTUARIOS_RIO); dentro Cascais, Oeiras, Paço de Arcos,
//         Trafaria y Costa da Caparica. Porto y Gaia (Douro) fuera;
//         Matosinhos dentro. Ria de Aveiro (Aveiro, Ílhavo): fuera.
//       - Ria Formosa: Faro y Olhão DENTRO (en la tierra de OSM simplificada
//         a 0,003° la laguna y las islas barrera no se separan del mar; sus
//         puertos salen al mar por las barras). Tavira (2,6 km) y Vila Real
//         de Santo António (Guadiana) fuera. Mar Menor (Los Alcázares, San
//         Javier) fuera: laguna.
//       - Nueva Zelanda: Manukau es mar (Huia, Clarks Beach dentro;
//         Onehunga 2,4 km fuera); Waitematā exterior también
//         (Devonport, Takapuna, Mission Bay, St Heliers); el tramo tras el
//         Harbour Bridge (Herne Bay, Ponsonby, Te Atatu, Hobsonville) y el
//         punto de «Auckland» (2,3 km) quedan fuera. Fuera también el
//         puerto interior de Tauranga, Whangarei, Otago Harbour (Dunedin,
//         Port Chalmers), Pelorus y Milford Sound.
//       - Ciudades cuyo punto de GeoNames está tierra adentro (Barcelona
//         3,2 km, Valencia 5 km): fuera; quedan sus barrios de playa si
//         GeoNames los tiene como PPLX y los spots públicos. Santander entra
//         por el punto de su municipio (ADM3).
//
//   - Además deja assets/datos/mar-abierto.json: la misma regla en celdas
//     de 0,005° (≤ 2 km del mar abierto) para el navegador
//     (assets/js/mar-abierto.js): un punto propio fuera de ella toma los
//     datos del pueblo de costa o spot más cercano.
//
// Uso:
//   mkdir -p /tmp/geonames && cd /tmp/geonames
//   for c in ES PT NZ; do curl -sO https://download.geonames.org/export/dump/$c.zip && unzip -o $c.zip $c.txt; done
//   node scripts/pueblos/generar-pueblos-costa.mjs /tmp/geonames
//
// ~45 s y ~1,5 GB de memoria (rejillas de ~220 m de toda la región).
// Salida compacta: { generado, fuente, atribucion, km_mar_abierto, columnas,
// pueblos: [[nombre, lat, lon, pais], ...] } con 3 decimales (~100 m).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { calcularMarAbierto, valorEn, mascaraGruesa, KM_PUEBLO, KM_BARRIO, KM_PUNTO, R_KM, ESTUARIOS_RIO } from "./mar-abierto.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const CODIGOS = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"]);
const PAISES = [
  { cc: "ES", tierra: "es", municipio: "ADM3" },
  { cc: "PT", tierra: "es", municipio: "ADM2" },
  { cc: "NZ", tierra: "nz", municipio: null },
];

const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// kmMar(lat, lon): km del punto al agua de MAR ABIERTO (mar-abierto.mjs).
// Barrios (PPLX) solo si están en primera línea: ≤ kmBarrio.
export function filtrarCosteros(lineas, kmMar, { cc, km = KM_PUEBLO, kmBarrio = KM_BARRIO, lonMas360 = false, municipio = null } = {}) {
  const out = [];
  const municipios = [];
  for (const l of lineas) {
    const c = l.split("\t");
    const esMunicipio = municipio && c[6] === "A" && c[7] === municipio;
    const esBarrio = c[6] === "P" && c[7] === "PPLX";
    if (!esMunicipio && !esBarrio && (c[6] !== "P" || !CODIGOS.has(c[7]))) continue;
    const lat = Number(c[4]);
    let lon = Number(c[5]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const lonCalc = lonMas360 && lon < 0 ? lon + 360 : lon;
    if (!(kmMar(lat, lonCalc) <= (esBarrio ? kmBarrio : km))) continue;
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
  const fSalida = join(RAIZ, "assets/datos/pueblos-costa.json");
  const antes = existsSync(fSalida) ? JSON.parse(readFileSync(fSalida, "utf8")).pueblos : [];
  const mares = {}, mascaras = {};
  for (const t of ["es", "nz"]) {
    console.time(`mar abierto ${t}`);
    mares[t] = calcularMarAbierto(JSON.parse(readFileSync(join(RAIZ, "assets/datos/tierra", `${t}.geojson`), "utf8")));
    mascaras[t] = mascaraGruesa(mares[t]);
    console.timeEnd(`mar abierto ${t}`);
  }
  let pueblos = [];
  for (const p of PAISES) {
    const lineas = readFileSync(join(dir, `${p.cc}.txt`), "utf8").split("\n");
    const kmMar = (lat, lon) => valorEn(mares[p.tierra], lat, lon);
    pueblos.push(...filtrarCosteros(lineas, kmMar, { cc: p.cc, lonMas360: p.cc === "NZ", municipio: p.municipio }));
  }
  // Mismo nombre a menos de 1 km: uno solo.
  const vistos = [];
  pueblos = pueblos.filter((p) => {
    if (vistos.some((v) => v[0] === p[0] && Math.abs(v[1] - p[1]) < 0.01 && Math.abs(v[2] - p[2]) < 0.012)) return false;
    vistos.push(p);
    return true;
  }).sort((a, b) => a[3].localeCompare(b[3]) || a[1] - b[1] || a[2] - b[2]);
  for (const p of PAISES) console.log(`${p.cc}: antes ${antes.filter((x) => x[3] === p.cc).length}, ahora ${pueblos.filter((x) => x[3] === p.cc).length}`);
  const salida = {
    generado: new Date().toISOString().slice(0, 10),
    fuente: `GeoNames (lugares P: PPL, PPLA-PPLA4, PPLC; municipios ADM3 en ES y ADM2 en PT sin núcleo de su nombre) con agua de MAR ABIERTO a ≤ ${KM_PUEBLO} km (tierra de OpenStreetMap de assets/datos/tierra; sin rías-río de < ${2 * R_KM} km de ancho, lagunas ni estuarios de río: scripts/pueblos/mar-abierto.mjs)`,
    atribucion: "GeoNames (CC BY 4.0) · © OpenStreetMap contributors (ODbL)",
    km_mar_abierto: KM_PUEBLO,
    columnas: ["nombre", "lat", "lon", "pais"],
    pueblos,
  };
  writeFileSync(fSalida, JSON.stringify(salida).replace(/\],\[/g, "],\n[") + "\n");
  console.log(`total ${antes.length} -> ${pueblos.length} (${fSalida})`);
  const fMascara = join(RAIZ, "assets/datos/mar-abierto.json");
  writeFileSync(fMascara, JSON.stringify({
    generado: salida.generado,
    descripcion: `Celdas de ${mascaras.es.paso}° a ≤ ${KM_PUNTO} km de agua de mar abierto (scripts/pueblos/mar-abierto.mjs). Tramos por fila: [salto, largo, salto, largo…]. Lo lee assets/js/mar-abierto.js.`,
    atribucion: "© OpenStreetMap contributors (ODbL)",
    estuarios: ESTUARIOS_RIO.map((e) => e.nombre),
    regiones: mascaras,
  }).replace(/\],\[/g, "],\n[") + "\n");
  console.log(`máscara -> ${fMascara}`);
}
