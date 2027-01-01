#!/usr/bin/env node
// scripts/puertos/generar-puertos-salida.mjs
//
// Puertos y marinas de los que sale una embarcación, para el «Puerto de
// salida» del diario (2026-12-13, Mikel: «En el diario, cuando le doy a
// puerto de salida no me aparece el menú de puertos. Debiera sugerir los más
// cercanos al GPS del momento.»). Sin IA, se lanza A MANO y el resultado se
// sube al repo:
//   assets/datos/puertos-salida.json
// Lo lee assets/js/puertos-salida.js (lógica pura) desde diario.html.
//
// De dónde sale: OpenStreetMap por Overpass (nunca Open-Meteo), solo puntos
// con nombre: leisure=marina, harbour=*, landuse=harbour,
// seamark:type=harbour y, SOLO en Nueva Zelanda (donde se sale de una rampa
// con el remolque), leisure=slipway. Licencia: ODbL 1.0 (© OpenStreetMap
// contributors, https://www.openstreetmap.org/copyright): el JSON es base de
// datos derivada y lo dice él mismo; la app enseña la atribución bajo el
// desplegable.
//
// Cajas: costa de España (con Baleares, Canarias, Ceuta y Melilla), Portugal
// (con Azores y Madeira) y Nueva Zelanda, sin Francia, Gibraltar, Marruecos
// ni Argelia. Filtros:
//   - Tierra adentro fuera (embalses, ríos): con los polígonos de tierra de
//     OSM que ya usa la app (assets/datos/tierra/*.geojson), un punto dentro
//     de tierra a más de KM_COSTA de la orilla no entra. Fuera de esas
//     máscaras (Azores) entra tal cual.
//   - Nombres que no son de salida (astillero, salvamento, industrial,
//     ferry…) fuera.
//   - Repetidos: dos puntos a ≤ 0,25 km, o a ≤ 0,6 km con el mismo nombre
//     (o uno dentro del otro, o uno genérico), quedan en uno.
//   - Nombre genérico («Club Náutico», «Marina», «Rampa»…): se le pone
//     entre paréntesis el pueblo de costa más cercano a ≤ 8 km
//     (assets/datos/pueblos-costa.json, GeoNames CC BY 4.0); sin pueblo, fuera.
//
// Uso:
//   node scripts/puertos/generar-puertos-salida.mjs [--cache DIR]
//   OVERPASS_URL=... para otra réplica (por defecto la de mail.ru, que es la
//   que respondía desde la nube el 2026-12-13; overpass-api.de no).
// Con --cache guarda/reutiliza la respuesta de cada caja (reintentos de 504).

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const RAIZ = new URL("../../", import.meta.url);
const OVERPASS = process.env.OVERPASS_URL || "https://maps.mail.ru/osm/tools/overpass/api/interpreter";
const KM_COSTA = 3;
const KM_REPETIDO = 0.6;
const KM_MISMO_SITIO = 0.25; // a esta distancia es el mismo sitio aunque se llame distinto (Puerto de Luanco / Puertu de Lluanco)
const KM_PUEBLO = 8;

// [nombre, sur, oeste, norte, este, país]
export const CAJAS = [
  ["cantabrico-galicia", 41.8, -10, 44, -1.7, "ES"],
  ["portugal", 36.9, -10, 41.95, -7.3, "PT"],
  ["sur", 35.95, -7.5, 37.75, -0.9, "ES"],
  ["levante-cataluna", 37.3, -0.9, 42.435, 3.4, "ES"],
  ["baleares", 38.6, 1.1, 40.2, 4.4, "ES"],
  ["canarias", 27.5, -18.3, 29.5, -13.3, "ES"],
  ["madeira", 32.3, -17.4, 33.2, -16.2, "PT"],
  ["azores", 36.8, -31.5, 39.8, -24.9, "PT"],
  ["ceuta", 35.86, -5.38, 35.92, -5.27, "ES"],
  ["melilla", 35.26, -2.97, 35.32, -2.92, "ES"],
  ["nz", -47.5, 166, -34, 179, "NZ"],
];

// Fuera aunque caigan en una caja: Francia (País Vasco francés) y Gibraltar.
export function fueraDeAmbito(lat, lon) {
  if (lat > 43.35 && lon > -1.785 && lon < 0) return true; // Hendaia, Donibane Lohizune...
  if (lat > 36.1 && lat < 36.16 && lon > -5.37 && lon < -5.33) return true; // Gibraltar
  return false;
}

const NO_SALIDA = /astiller|estaleiro|shipyard|salvamento|rescue|coastguard|guardia civil|industrial|ferry|terminal|naval|militar|military|petrol|\boil\b|cement|cemento|contenedor|container|lonja|llotja|lota\b|fish market|varadero|boatyard|dry ?dock|dique seco|carenero|remolcador|tug|charter|alquiler|rental|hire|trailer|anh[äa]nger|parking|aparcamiento|compartimento|tri[áa]ngulo|ice wharf|cargo|granel|bulk|^\d+\.|^(cais|muelle|moll|berth|wharf|pier|pantal[aá]n)\s*n?º?\s*\d+\s*$/i;
const GENERICO = /^(real )?(club )?(n[aá]utic[oa]?|nàutic|nautico|de vela|mar[ií]timo)?\s*$|^(marina|puerto|port|porto|harbou?r|muelle|moll|mollet|dársena|darsena|embarcadero|rampa|boat ramp|slipway|boat harbou?r|wharf|jetty|pantal[aá]n|es port|el port|o porto|club de mar|club náutico|club nàutic|real club náutico|clube naval|marina seca|puerto deportivo|port esportiu|porto de recreio)$/i;

const km = (a, b) => {
  const R = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, s)));
};

export function slug(t) {
  return String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "puerto";
}

// ¿El nombre b va entero (por palabras) dentro de a? «Armintza Portua» ⊃ «Armintza».
const contiene = (a, b) => `-${slug(a)}-`.includes(`-${slug(b)}-`);

function consulta([, s, w, n, e, pais]) {
  const b = `${s},${w},${n},${e}`;
  const rampas = pais === "NZ" ? `nwr["leisure"="slipway"]["name"](${b});` : "";
  return `[out:json][timeout:180];(nwr["leisure"="marina"]["name"](${b});nwr["harbour"]["name"](${b});nwr["landuse"="harbour"]["name"](${b});nwr["seamark:type"="harbour"]["name"](${b});${rampas});out center tags;`;
}

async function descargar(caja, dirCache) {
  const fichero = dirCache ? `${dirCache}/${caja[0]}.json` : null;
  if (fichero && existsSync(fichero)) {
    try { return JSON.parse(readFileSync(fichero, "utf8")); } catch { /* se baja otra vez */ }
  }
  for (let i = 0; i < 8; i++) {
    try {
      const r = await fetch(OVERPASS, { method: "POST", body: new URLSearchParams({ data: consulta(caja) }), signal: AbortSignal.timeout(240000) });
      const txt = await r.text();
      if (r.ok && txt.trim().startsWith("{")) {
        const json = JSON.parse(txt);
        if (json.remark && /runtime error/i.test(json.remark)) throw new Error(json.remark);
        if (fichero) writeFileSync(fichero, txt);
        return json;
      }
      console.warn(`${caja[0]}: HTTP ${r.status}, reintento`);
    } catch (e) {
      console.warn(`${caja[0]}: ${e.message}, reintento`);
    }
    await new Promise((res) => setTimeout(res, 5000 * (i + 1)));
  }
  throw new Error(`${caja[0]}: Overpass no respondió`);
}

// ---- tierra (polígonos de OSM simplificados) ----
function anillosDe(geojson) {
  const anillos = [];
  for (const f of geojson.features || []) {
    const g = f.geometry;
    const polis = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const p of polis) for (const a of p) anillos.push(a);
  }
  return anillos;
}
function dentro(anillos, lat, lon) {
  let n = 0;
  for (const a of anillos) {
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const [xi, yi] = a[i], [xj, yj] = a[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) n++;
    }
  }
  return n % 2 === 1;
}
function kmAOrilla(anillos, lat, lon) {
  const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
  let mejor = Infinity;
  for (const a of anillos) {
    for (let i = 1; i < a.length; i++) {
      const ax = (a[i - 1][0] - lon) * kx, ay = (a[i - 1][1] - lat) * ky;
      const bx = (a[i][0] - lon) * kx, by = (a[i][1] - lat) * ky;
      if (Math.min(ax, bx) > mejor || Math.max(ax, bx) < -mejor || Math.min(ay, by) > mejor || Math.max(ay, by) < -mejor) continue;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < mejor) mejor = d;
    }
  }
  return mejor;
}

function prioridad(t) {
  if (t["seamark:harbour:category"] === "fishing" || /pesquer|pesca|fishing/i.test(t.name)) return 4;
  if (t.leisure === "marina") return 3;
  if (t.harbour || t["seamark:type"] === "harbour" || t.landuse === "harbour") return 2;
  return 1;
}

async function main() {
  const args = process.argv.slice(2);
  const dirCache = args.includes("--cache") ? args[args.indexOf("--cache") + 1] : null;
  if (dirCache) mkdirSync(dirCache, { recursive: true });
  const leer = (p) => JSON.parse(readFileSync(new URL(p, RAIZ), "utf8"));
  const tierra = { es: anillosDe(leer("assets/datos/tierra/es.geojson")), nz: anillosDe(leer("assets/datos/tierra/nz.geojson")) };
  const pc = leer("assets/datos/pueblos-costa.json");
  const iN = pc.columnas.indexOf("nombre"), iLa = pc.columnas.indexOf("lat"), iLo = pc.columnas.indexOf("lon");
  const pueblos = pc.pueblos.map((p) => ({ nombre: p[iN], lat: p[iLa], lon: p[iLo] }));

  const candidatos = [];
  const descartes = { ambito: 0, tierra_adentro: 0, no_salida: 0, generico_sin_pueblo: 0, repetido: 0 };
  for (const caja of CAJAS) {
    const json = await descargar(caja, dirCache);
    const pais = caja[5];
    for (const e of json.elements || []) {
      const t = e.tags || {};
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      let nombre = String(t.name || "").replace(/\s+/g, " ").trim();
      if (!nombre || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (lat < caja[1] || lat > caja[3] || lon < caja[2] || lon > caja[4]) continue;
      if (t.leisure === "slipway" && !t.harbour && t["seamark:type"] !== "harbour" && pais !== "NZ") continue;
      if (fueraDeAmbito(lat, lon)) { descartes.ambito++; continue; }
      if (NO_SALIDA.test(nombre) || ["industrial", "ferry", "naval", "military"].includes(t["seamark:harbour:category"] || t.harbour)) { descartes.no_salida++; continue; }
      const anillos = pais === "NZ" ? tierra.nz : tierra.es;
      if (dentro(anillos, lat, lon) && kmAOrilla(anillos, lat, lon) > KM_COSTA) { descartes.tierra_adentro++; continue; }
      candidatos.push({ nombre, lat: +lat.toFixed(4), lon: +lon.toFixed(4), pais, prio: prioridad({ ...t, name: nombre }), generico: GENERICO.test(nombre) });
    }
  }
  // Puertos pesqueros que el repo ya tenía puestos a mano (~1 km, mismo
  // nombre del pueblo): los de la flota (assets/datos/puertos.json, Asturias
  // a Gipuzkoa) y las lonxas de Galicia (scripts/lonjas/lonjas-galicia.json,
  // sin las antiguas). OSM no tiene con nombre todos los pesqueros (Bermeo,
  // Lekeitio, Elantxobe solo salen como área sin nombre o como la marina).
  const flota = leer("assets/datos/puertos.json").puertos;
  const lonjas = leer("scripts/lonjas/lonjas-galicia.json").lonjas.filter((l) => !l.antigua && !(l.id >= 9000));
  for (const p of [...flota, ...lonjas]) {
    const nombre = String(p.nombre).replace(/\.$/, "").trim();
    if (!nombre || fueraDeAmbito(p.lat, p.lon)) continue;
    candidatos.push({ nombre, lat: +(+p.lat).toFixed(4), lon: +(+p.lon).toFixed(4), pais: "ES", prio: 5, generico: false });
  }
  // Repetidos (el mismo puerto como nodo de seamark, área de marina y
  // landuse=harbour): se queda el de más prioridad, y entre iguales el de
  // nombre no genérico.
  candidatos.sort((a, b) => b.prio - a.prio || Number(a.generico) - Number(b.generico));
  const elegidos = [];
  for (const c of candidatos) {
    const rep = elegidos.find((x) => km(x, c) <= KM_MISMO_SITIO || (km(x, c) <= KM_REPETIDO && (contiene(x.nombre, c.nombre) || contiene(c.nombre, x.nombre) || c.generico || x.generico)));
    if (rep) { descartes.repetido++; continue; }
    elegidos.push(c);
  }
  const puertos = [];
  for (const c of elegidos) {
    let nombre = c.nombre;
    if (c.generico || !/[A-Za-zÀ-ÿ]{4,}/.test(nombre.replace(/club|n[aá]utic[oa]?|nàutic|marina|puerto|port[ou]?|real|pesquer[oa]|pesqueiro|deportivo|esportiu|recreio|fishing|boat|harbou?r|dársena|darsena|muelle|peirao|cais|de|del|da|do/gi, ""))) {
      let mejor = null;
      for (const p of pueblos) {
        if (Math.abs(p.lat - c.lat) > 0.1 || Math.abs(p.lon - c.lon) > 0.15) continue;
        const d = km(p, c);
        if (d <= KM_PUEBLO && (!mejor || d < mejor.d)) mejor = { d, nombre: p.nombre };
      }
      if (!mejor) { descartes.generico_sin_pueblo++; continue; }
      if (!slug(nombre).includes(slug(mejor.nombre))) nombre = `${nombre} (${mejor.nombre})`;
    }
    nombre = nombre.charAt(0).toUpperCase() + nombre.slice(1);
    puertos.push({ nombre, lat: c.lat, lon: c.lon, pais: c.pais });
  }
  // id estable: slug del nombre; si se repite, + coordenadas redondeadas.
  puertos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.lat - b.lat);
  const usados = new Set();
  const filas = puertos.map((p) => {
    let id = slug(p.nombre);
    if (usados.has(id)) id = `${id}-${p.lat.toFixed(2)}${p.lon.toFixed(2)}`.replace(/\./g, "");
    usados.add(id);
    return [id, p.nombre, p.lat, p.lon, p.pais];
  });
  const salida = {
    generado: new Date().toISOString().slice(0, 10),
    descripcion: "Puertos, marinas y (en NZ) rampas con nombre para el «Puerto de salida» del diario (scripts/puertos/generar-puertos-salida.mjs). Posición aproximada; no sirve para navegar.",
    fuente: "OpenStreetMap (Overpass): leisure=marina, harbour=*, landuse=harbour, seamark:type=harbour; leisure=slipway solo en NZ. Más los puertos pesqueros puestos a mano en el repo (assets/datos/puertos.json y las lonxas de scripts/lonjas/lonjas-galicia.json). Nombres genéricos con el pueblo de costa más cercano (GeoNames, CC BY 4.0, assets/datos/pueblos-costa.json)",
    licencia: "ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/); base de datos derivada de OpenStreetMap",
    atribucion: "© OpenStreetMap contributors (ODbL) · GeoNames (CC BY 4.0)",
    columnas: ["id", "nombre", "lat", "lon", "pais"],
    puertos: filas,
  };
  writeFileSync(new URL("assets/datos/puertos-salida.json", RAIZ), JSON.stringify(salida).replace(/\],\[/g, "],\n["));
  const porPais = filas.reduce((m, f) => ((m[f[4]] = (m[f[4]] || 0) + 1), m), {});
  console.log(`puertos-salida.json: ${filas.length} puertos`, porPais, "descartes:", descartes);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
