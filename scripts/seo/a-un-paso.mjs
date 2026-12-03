// scripts/seo/a-un-paso.mjs — páginas «a un paso» de la primera página de
// Google (2026-12-03), SIN IA y sin red. Lee datos-robots/seo/gsc-consultas.json
// (búsqueda + página + país de los últimos 28 días, lo deja gsc-palabras.mjs)
// y escribe:
//   - datos-robots/seo/a-un-paso.json: cada página elegida con sus
//     impresiones, clics, posición media y las búsquedas que la traen
//     (privado: datos-robots/ no se sirve).
//   - functions/_lib/seo/a-un-paso-enlaces.js (GENERADO): solo ruta, idioma
//     y texto del enlace, para el bloque «Lo más buscado» de las páginas
//     fuertes (mas-buscado.js). Sin búsquedas ni cifras: va en el código
//     público de la web.
// Criterio (suma de todas las búsquedas y países de cada página):
//   - posición media 8-20 y al menos 10 impresiones, o
//   - al menos 20 impresiones, CTR < 2 % y posición media <= 20;
//   las MAX_PAGINAS con más impresiones. Solo páginas que existen (el texto
//   del enlace sale de los mismos datos que la página: spots, especies,
//   fichas de Aprende); la portada y los índices no entran.
// Lo corre indexacion-google.yml después de gsc-palabras.mjs (martes y
// viernes). `--check`: falla si el .js no corresponde al .json (lo usa el test).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { nombreCortoSpot } from "../../functions/_lib/seo/datos.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ENTRADA = join(RAIZ, "datos-robots", "seo", "gsc-consultas.json");
export const SALIDA_JSON = join(RAIZ, "datos-robots", "seo", "a-un-paso.json");
export const SALIDA_JS = join(RAIZ, "functions", "_lib", "seo", "a-un-paso-enlaces.js");
export const MAX_PAGINAS = 15;
const MAX_CONSULTAS = 8;

// Suma por página de todas las búsquedas y países. Posición media ponderada
// por impresiones (como la da Search Console por página).
export function agregarPorPagina(filas) {
  const P = new Map();
  for (const f of filas || []) {
    if (!f?.pagina || !(f.impresiones > 0)) continue;
    let p = P.get(f.pagina);
    if (!p) P.set(f.pagina, (p = { ruta: f.pagina, impresiones: 0, clics: 0, sumaPos: 0, consultas: new Map() }));
    p.impresiones += f.impresiones;
    p.clics += f.clics || 0;
    p.sumaPos += (f.posicion || 0) * f.impresiones;
    let q = p.consultas.get(f.query);
    if (!q) p.consultas.set(f.query, (q = { q: f.query, impresiones: 0, clics: 0, sumaPos: 0 }));
    q.impresiones += f.impresiones;
    q.clics += f.clics || 0;
    q.sumaPos += (f.posicion || 0) * f.impresiones;
  }
  const r1 = (x) => Math.round(x * 10) / 10;
  return [...P.values()].map((p) => ({
    ruta: p.ruta,
    impresiones: p.impresiones,
    clics: p.clics,
    posicion: r1(p.sumaPos / p.impresiones),
    ctr: Math.round((p.clics / p.impresiones) * 1000) / 10,
    consultas: [...p.consultas.values()]
      .sort((a, b) => b.impresiones - a.impresiones || a.q.localeCompare(b.q))
      .slice(0, MAX_CONSULTAS)
      .map((q) => ({ q: q.q, impresiones: q.impresiones, clics: q.clics, posicion: r1(q.sumaPos / q.impresiones) })),
  }));
}

export function esAUnPaso(p) {
  const cerca = p.posicion >= 8 && p.posicion <= 20 && p.impresiones >= 10;
  const sinClics = p.impresiones >= 20 && p.ctr < 2 && p.posicion <= 20;
  return cerca || sinClics;
}

export const idiomaDeRuta = (ruta) => (ruta.startsWith("/en/") ? "en" : ruta.startsWith("/pt/") ? "pt" : "es");

// Nombres cortos de las regiones de España y Portugal para el enlace.
const REGION_IB = {
  "pais-vasco": { es: "País Vasco", en: "the Basque Country", pt: "País Basco" },
  cantabria: { es: "Cantabria", en: "Cantabria", pt: "Cantábria" },
  asturias: { es: "Asturias", en: "Asturias", pt: "Astúrias" },
  galicia: { es: "Galicia", en: "Galicia", pt: "Galiza" },
  portugal: { es: "Portugal", en: "Portugal", pt: "Portugal" },
  mediterraneo: { es: "el Mediterráneo", en: "the Mediterranean", pt: "o Mediterrâneo" },
  "golfo-de-cadiz": { es: "el golfo de Cádiz", en: "the Gulf of Cádiz", pt: "o golfo de Cádis" },
  canarias: { es: "Canarias", en: "the Canary Islands", pt: "as Canárias" },
};
const FORMATO = {
  es: { marea: (n) => `Mareas en ${n}`, spot: (n) => `Pesca en ${n}`, regionSpots: (n) => `Pesca en ${n}`, regionMareas: (n) => `Mareas en ${n}` },
  en: { marea: (n) => `${n} tides`, spot: (n) => `Fishing at ${n}`, regionSpots: (n) => `Fishing in ${n}`, regionMareas: (n) => `Tides in ${n}` },
  pt: { marea: (n) => `Marés em ${n}`, spot: (n) => `Pesca em ${n}`, regionSpots: (n) => `Pesca em ${n}`, regionMareas: (n) => `Marés em ${n}` },
};
const mayus = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

// Texto del enlace de una ruta con los datos de la web; null si la página no
// existe (o no se sabe nombrar: entonces no se enlaza).
// fuentes: { spots, pueblos, zonasNZ, especies, formacion: { es, en, pt } }
export function textoEnlace(ruta, fuentes) {
  const idioma = idiomaDeRuta(ruta);
  const F = FORMATO[idioma];
  const sin = idioma === "es" ? ruta : ruta.slice(3);
  let m;
  const spot = (slug) => (fuentes.spots || []).find((s) => s.slug === slug) || (fuentes.pueblos || []).find((s) => s.slug === slug) || null;
  // «Nazaré (PT)» → «Nazaré», como en las páginas (NZ, tal cual).
  const nombre = (s) => (s.pais === "nz" ? s.nombre : nombreCortoSpot(s.nombre));
  if ((m = sin.match(/^\/(mareas|tides)\/region\/([a-z0-9-]+)$/))) {
    const r = REGION_IB[m[2]]?.[idioma] || (fuentes.zonasNZ || []).find((z) => z.slug === m[2])?.nombre;
    return r ? mayus(F.regionMareas(r)) : null;
  }
  if ((m = sin.match(/^\/spots\/region\/([a-z0-9-]+)$/))) {
    const r = REGION_IB[m[1]]?.[idioma] || (fuentes.zonasNZ || []).find((z) => z.slug === m[1])?.nombre;
    return r ? mayus(F.regionSpots(r)) : null;
  }
  if ((m = sin.match(/^\/(mareas|tides)\/([a-z0-9-]+)$/))) {
    const s = spot(m[2]);
    return s ? F.marea(nombre(s)) : null;
  }
  if ((m = sin.match(/^\/spots\/([a-z0-9-]+)$/))) {
    const s = (fuentes.spots || []).find((x) => x.slug === m[1]);
    return s ? F.spot(nombre(s)) : null;
  }
  if ((m = sin.match(/^\/(especies|species)\/([a-z0-9-]+)$/))) {
    const e = (fuentes.especies || []).find((x) => x.id === m[2] || x.id === m[2].replace(/-/g, "_"));
    const n = e?.nombres?.[idioma] || (idioma === "es" ? null : e?.nombres?.es);
    return n || null;
  }
  if ((m = sin.match(/^\/aprende\/([a-z0-9-]+)$/))) {
    const f = (fuentes.formacion?.[idioma] || []).find((x) => x.id === m[1]);
    return f?.nombre || null;
  }
  return null;
}

export function elegir(gsc, fuentes, max = MAX_PAGINAS) {
  return agregarPorPagina(gsc?.consultas)
    .filter(esAUnPaso)
    .map((p) => ({ ...p, idioma: idiomaDeRuta(p.ruta), texto: textoEnlace(p.ruta, fuentes) }))
    .filter((p) => p.texto)
    .sort((a, b) => b.impresiones - a.impresiones || a.ruta.localeCompare(b.ruta))
    .slice(0, max);
}

export function moduloEnlaces(datos) {
  const filas = (datos?.paginas || []).map((p) => ({ ruta: p.ruta, idioma: p.idioma, texto: p.texto }));
  return `// functions/_lib/seo/a-un-paso-enlaces.js — GENERADO por scripts/seo/a-un-paso.mjs
// desde datos-robots/seo/a-un-paso.json (${datos?.hasta || "sin fecha"}). No editar a mano.
// Páginas a un paso de la primera página de Google, para «Lo más buscado».
export const A_UN_PASO = ${JSON.stringify(filas, null, 1)};
`;
}

async function fuentesWeb() {
  const leer = (r) => JSON.parse(readFileSync(join(RAIZ, r), "utf8"));
  const { SPOTS } = await import("../../functions/prevision.js");
  const { PUEBLOS_NZ } = await import("../../functions/_lib/nz/pueblos-nz.js");
  const { ZONAS_NZ } = await import("../../functions/_lib/nz/zonas-nz.js");
  return {
    spots: SPOTS,
    pueblos: PUEBLOS_NZ,
    zonasNZ: ZONAS_NZ,
    especies: leer("assets/datos/especies.json").especies,
    formacion: { es: leer("assets/datos/formacion.json").fichas, en: leer("assets/datos/formacion.en.json").fichas, pt: leer("assets/datos/formacion.pt.json").fichas },
  };
}

async function main() {
  if (process.argv.includes("--check")) {
    const datos = JSON.parse(readFileSync(SALIDA_JSON, "utf8"));
    if (readFileSync(SALIDA_JS, "utf8") !== moduloEnlaces(datos)) {
      console.error("a-un-paso-enlaces.js no corresponde a a-un-paso.json: node scripts/seo/a-un-paso.mjs");
      process.exit(1);
    }
    return console.log("a-un-paso: al día.");
  }
  if (!existsSync(ENTRADA)) return console.log("a-un-paso: no hay gsc-consultas.json; nada que hacer.");
  const gsc = JSON.parse(readFileSync(ENTRADA, "utf8"));
  const paginas = elegir(gsc, await fuentesWeb());
  const datos = {
    descripcion: "Páginas a un paso de la primera página de Google (posición media 8-20 con 10+ impresiones, o 20+ impresiones con CTR < 2 % en posición <= 20), de gsc-consultas.json. Las enlaza el bloque «Lo más buscado» de /spots, /especies, /mareas, regiones e índices en/pt. Lo escribe scripts/seo/a-un-paso.mjs (sin IA).",
    generado: new Date().toISOString(),
    hasta: gsc.hasta || null,
    paginas,
  };
  writeFileSync(SALIDA_JSON, JSON.stringify(datos, null, 1) + "\n");
  writeFileSync(SALIDA_JS, moduloEnlaces(datos));
  console.log(`a-un-paso: ${paginas.length} páginas (${paginas.map((p) => p.ruta).join(", ")}).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    // Nunca rompe el workflow: si falla, se quedan los ficheros de la vez anterior.
    console.log(`a-un-paso: no se pudo calcular (${e.message}); se mantiene la lista anterior.`);
  });
}
