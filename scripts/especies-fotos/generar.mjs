#!/usr/bin/env node
// scripts/especies-fotos/generar.mjs — una foto con licencia libre por
// especie para el bloque «Cómo reconocer X» de las fichas (2026-12-03).
// Sin IA. Se ejecuta a mano para rehacer las fotos; NO va en el despliegue.
//
//   node scripts/especies-fotos/generar.mjs            (todas)
//   node scripts/especies-fotos/generar.mjs lubina     (solo esas)
//
// Detrás del proxy de las sesiones en la nube: NODE_USE_ENV_PROXY=1.
//
// De dónde sale cada foto:
//   1. Wikidata: el taxón por su nombre científico (P225) y su imagen (P18),
//      con una sola consulta SPARQL para todas las especies.
//   2. Si no tiene P18 (o no pasa los filtros), se busca el nombre científico
//      en Wikimedia Commons (ficheros) y se coge la primera que pase.
//   3. Filtros (todos obligatorios):
//      - licencia CC0, dominio público, CC BY o CC BY-SA (nada NC/ND, nada
//        dudoso);
//      - autor en texto (sin HTML);
//      - las categorías o la descripción del fichero nombran el mismo
//        nombre científico (identificación comprobada);
//      - foto (JPEG/PNG/WebP), no dibujo, salvo que no haya foto;
//      - sin personas sujetando el pez (categorías de personas/pescadores) ni
//        restricciones de derechos de imagen.
//   4. ELEGIDAS fija un fichero a mano (revisado a ojo) y DESCARTADAS quita
//      los que fallan a la vista (p. ej. una cara reconocible).
//
// Salida:
//   datos/especies-fotos.json  (privado: solo por env.ASSETS)
//     { version, generado, fotos: { <id>: { archivo, autor, licencia,
//       licencia_url, fuente_url, ancho, alto, taxon } }, sin_foto: { <id>: motivo } }
//   assets/img/especies/<slug>.webp  (miniatura de Commons de 960 px a 800 px, WebP
//     calidad ~75, < 80 KB; sin sharp se guarda el JPEG tal cual).
//
// Ritmo: peticiones de una en una, pausa entre ellas, maxlag=5 y Retry-After.
// User-Agent genérico, sin datos personales.

import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UA = "CostavivaFotos/1.0 (https://costaviva.org)";
const SALIDA_JSON = join(RAIZ, "datos", "especies-fotos.json");
const DIR_IMG = join(RAIZ, "assets", "img", "especies");
const RUTA_PUBLICA = "/assets/img/especies";
const ANCHO = 800;
// Commons solo sirve sin límite las miniaturas de anchos estándar (…, 500,
// 960, 1280…): se pide la de 960 y se reduce a 800 aquí.
const ANCHO_MINIATURA = 960;
const CACHE = process.env.FOTOS_CACHE || join(tmpdir(), "costaviva-fotos-cache");
const MAX_BYTES = 80 * 1024;
const PAUSA_MS = 1500;

// Nombre científico que se busca cuando el de especies.json es de género o
// familia («spp.») y el propio dato nombra la especie principal. Sin nombre
// concreto no se elige ninguna especie al azar: sin foto.
export const TAXON_BUSQUEDA = {
  lisa: "Chelon labrosus", // «Mugilidae (Chelon labrosus, Mugil spp.)»
  gallo: "Lepidorhombus whiffiagonis", // «Lepidorhombus spp. (L. whiffiagonis, L. boscii)»
  raya: "Raja clavata", // «Raja spp. (sobre todo Raja clavata)»
  rape: "Lophius piscatorius", // «Lophius spp. (L. piscatorius, L. budegassa)»
  lenguado: "Solea solea", // «Solea spp.»: el lenguado común, especie tipo del género
};

// Sinónimos con los que Commons cataloga la especie (WoRMS), para comprobar
// la identificación cuando el fichero no usa el nombre de especies.json.
export const SINONIMOS = {
  "Dentex filosus": ["Dentex gibbosus"], // WoRMS: D. gibbosus es el nombre aceptado
  "Scophthalmus maximus": ["Psetta maxima"],
  "Chrysophrys auratus": ["Pagrus auratus"], // MPI usa Pagrus auratus
};

// Fichero elegido a mano (tras mirarlo) cuando el P18 no sirve.
export const ELEGIDAS = {
  // 2026-12-17 (Mikel): la cabeza asomando de una grieta parecía una serpiente; congrio entero.
  congrio: "File:Conger conger GB.jpg",
};

// Ficheros descartados a la vista, con su motivo.
export const DESCARTADAS = {
  "File:Atún rojo, thunnus thynnus, pescado a jigging en Cabo de Palos, Murcia..JPG": "persona con la cara reconocible sujetando el pez",
  "File:Haliotis iris shell.jpg": "solo la concha gastada, no sirve para reconocer el animal",
  "File:Tagging of bluefin tuna.jpg": "se ve un barco, no el pez",
};

export const LICENCIAS_OK = [/^CC0/i, /^Public domain$/i, /^PD\b/i, /^CC BY(-SA)? \d(\.\d)?/i, /^CC BY(-SA)?$/i];
export const LICENCIA_PROHIBIDA = /\b(NC|ND)\b|non-?commercial|no ?deriv/i;

// ¿Licencia aceptada? Devuelve { licencia, licencia_url } o null.
export function licenciaValida(corta, urlLicencia) {
  const c = String(corta || "").trim();
  const url = urlLicencia ? String(urlLicencia).replace(/^http:/, "https:") : "";
  if (!c || LICENCIA_PROHIBIDA.test(c)) return null;
  if (!LICENCIAS_OK.some((re) => re.test(c))) return null;
  if (/^CC0/i.test(c)) return { licencia: "CC0", licencia_url: url || "https://creativecommons.org/publicdomain/zero/1.0/" };
  if (/^(Public domain|PD\b)/i.test(c)) return { licencia: "Dominio público", licencia_url: url || "https://creativecommons.org/publicdomain/mark/1.0/" };
  if (!/^https:\/\/creativecommons\.org\/licenses\/by(-sa)?\//.test(url)) return null;
  return { licencia: c.replace(/^cc/i, "CC"), licencia_url: url };
}

// Texto plano de un campo HTML de extmetadata.
export function textoPlano(html) {
  return String(html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

export function taxonDeEspecie(e) {
  if (TAXON_BUSQUEDA[e.id]) return TAXON_BUSQUEDA[e.id];
  const c = String(e.cientifico || "").split(" (")[0].split(" / ")[0].trim();
  if (!c || /spp\.|idae$/.test(c) || !/^[A-Z][a-z]+ [a-z]+$/.test(c)) return null;
  return c;
}

const PERSONAS = /\b(people|men|women|man|woman|fishermen|fisherman|anglers?|holding|persons?|portraits?|children|boys?|girls?)\b/i;
const DIBUJO = /\b(drawings?|illustrations?|lithograph|engraving|paintings?|plates?|Bloch|Naturgeschichte|diagram|stamps?|sketch|line art|svg)\b/i;
const NO_FOTO = /\b(fossils?|skeletons?|otoliths?|dishes?|food|cuisine|cooked|grilled|sushi|recipes?|dried|canned|maps?|distribution|logos?|coins?)\b/i;

// Revisión de un fichero de Commons. Devuelve el motivo del rechazo o null.
export function motivoRechazo(info, taxon) {
  const m = info.extmetadata || {};
  const cats = String(m.Categories?.value || "");
  const desc = textoPlano(m.ImageDescription?.value) + " " + textoPlano(m.ObjectName?.value) + " " + info.title;
  if (!/^image\/(jpeg|png|webp)$/.test(info.mime || "")) return `formato ${info.mime}`;
  if (!licenciaValida(m.LicenseShortName?.value, m.LicenseUrl?.value)) return `licencia ${m.LicenseShortName?.value || "?"}`;
  if (!autorDe(m)) return "sin autor";
  const nombres = [taxon, ...(SINONIMOS[taxon] || [])].map((n) => n.toLowerCase());
  if (!nombres.some((n) => cats.toLowerCase().includes(n) || desc.toLowerCase().includes(n))) return "no nombra el taxón";
  if (PERSONAS.test(cats)) return "personas";
  if (DIBUJO.test(cats) || DIBUJO.test(info.title)) return "dibujo";
  if (NO_FOTO.test(cats) || NO_FOTO.test(info.title)) return "no es el animal vivo o entero";
  if (/personality|derechos de imagen/i.test(String(m.Restrictions?.value || ""))) return "derechos de imagen";
  if ((info.width || 0) < 600) return "demasiado pequeña";
  return null;
}

export function autorDe(m) {
  const a = textoPlano(m.Artist?.value) || "";
  if (!a || /^unknown/i.test(a)) return "";
  return a.length > 120 ? `${a.slice(0, 117)}…` : a;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function pedir(url, { tipo = "json", intentos = 8 } = {}) {
  for (let i = 0; i < intentos; i++) {
    const r = await fetchConTiempo(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA, Accept: tipo === "json" ? "application/json" : "*/*" } }, TIEMPO.lote);
    if (r.ok) {
      if (tipo !== "json") return Buffer.from(await r.arrayBuffer());
      const j = await r.json();
      if (j?.error?.code === "maxlag") { await espera(5000); continue; }
      return j;
    }
    if ((r.status === 429 || r.status >= 500) && i === intentos - 1) throw new Error(`${r.status} ${new URL(url).host}`);
    if (r.status === 429 || r.status >= 500) {
      const ra = Number(r.headers.get("retry-after")) || 0;
      const ms = Math.max(ra * 1000, 2000 * 2 ** i);
      console.error(`  ${r.status} ${new URL(url).host}: espero ${Math.round(ms / 1000)} s`);
      await espera(Math.min(ms, tipo === "json" ? 300000 : 60000));
      continue;
    }
    throw new Error(`${r.status} ${url}`);
  }
  throw new Error(`demasiados reintentos: ${url}`);
}

// API de MediaWiki: Commons primero; si limita, la de Wikipedia en inglés
// (lee los ficheros de Commons con los mismos metadatos).
async function apiFicheros(params) {
  const qs = new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params });
  let ultimo;
  for (const host of ["commons.wikimedia.org", "en.wikipedia.org"]) {
    try {
      return await pedir(`https://${host}/w/api.php?${qs}`, { intentos: 4 });
    } catch (err) {
      ultimo = err;
    } finally {
      await espera(PAUSA_MS);
    }
  }
  throw ultimo;
}

async function p18PorTaxon(taxones) {
  const valores = taxones.map((t) => JSON.stringify(t)).join(" ");
  const q = `SELECT ?n ?item ?img WHERE { VALUES ?n { ${valores} } ?item wdt:P225 ?n . OPTIONAL { ?item wdt:P18 ?img } }`;
  const j = await pedir(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`);
  const out = {};
  for (const b of j.results.bindings) {
    const n = b.n.value;
    out[n] ||= { items: [], imagenes: [] };
    out[n].items.push(b.item.value.split("/").pop());
    if (b.img) out[n].imagenes.push(`File:${decodeURIComponent(b.img.value.split("/").pop()).replace(/_/g, " ")}`);
  }
  await espera(PAUSA_MS);
  return out;
}

const IIPROP = { prop: "imageinfo", iiprop: "url|extmetadata|size|mime", iiurlwidth: String(ANCHO_MINIATURA), iiextmetadatalanguage: "en",
  iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|Categories|ImageDescription|ObjectName|Restrictions" };

async function infoFicheros(titulos) {
  const out = {};
  for (let i = 0; i < titulos.length; i += 50) {
    const j = await apiFicheros({ action: "query", titles: titulos.slice(i, i + 50).join("|"), ...IIPROP });
    const norm = Object.fromEntries((j.query?.normalized || []).map((x) => [x.to, x.from]));
    for (const p of j.query?.pages || []) {
      if (!p.imageinfo?.[0]) continue;
      const info = { title: p.title, ...p.imageinfo[0] };
      out[p.title] = info;
      if (norm[p.title]) out[norm[p.title]] = info;
    }
  }
  return out;
}

async function buscarEnCommons(taxon) {
  const j = await pedir(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    format: "json", formatversion: "2", maxlag: "5", action: "query", generator: "search",
    gsrsearch: `"${taxon}" filetype:bitmap`, gsrnamespace: "6", gsrlimit: "20", ...IIPROP })}`);
  await espera(PAUSA_MS);
  return (j.query?.pages || []).sort((a, b) => a.index - b.index).filter((p) => p.imageinfo?.[0]).map((p) => ({ title: p.title, ...p.imageinfo[0] }));
}

async function convertir(buf) {
  let sharp = null;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    return { buf, ext: "jpg", ancho: null, alto: null };
  }
  // Calidad 75 a 800 px; si pasa de 80 KB, baja la calidad hasta 55 y luego
  // el ancho (fotos con mucho detalle, como arena o algas).
  let ultimo;
  for (const ancho of [ANCHO, 720, 640, 560]) {
    for (const q of [75, 70, 65, 60, 55]) {
      const { data, info } = await sharp(buf).rotate().resize({ width: ancho, withoutEnlargement: true }).webp({ quality: q, effort: 6 }).toBuffer({ resolveWithObject: true });
      ultimo = { buf: data, ext: "webp", ancho: info.width, alto: info.height };
      if (data.length <= MAX_BYTES) return ultimo;
    }
  }
  return ultimo;
}

async function main() {
  const solo = process.argv.slice(2);
  const datos = JSON.parse(readFileSync(join(RAIZ, "assets", "datos", "especies.json"), "utf8"));
  const previo = existsSync(SALIDA_JSON) ? JSON.parse(readFileSync(SALIDA_JSON, "utf8")) : { fotos: {}, sin_foto: {} };
  const fotos = solo.length ? { ...previo.fotos } : {};
  const sinFoto = solo.length ? { ...previo.sin_foto } : {};
  const especies = datos.especies.filter((e) => !solo.length || solo.includes(e.id));
  const taxones = Object.fromEntries(especies.map((e) => [e.id, taxonDeEspecie(e)]));
  for (const e of especies) if (!taxones[e.id]) sinFoto[e.id] = e.cientifico ? `nombre científico de género o familia sin especie concreta (${e.cientifico})` : "especies.json no tiene nombre científico";

  const conTaxon = especies.filter((e) => taxones[e.id]);
  console.error(`Wikidata: ${conTaxon.length} taxones`);
  const p18 = await p18PorTaxon([...new Set(conTaxon.map((e) => taxones[e.id]))]);
  const candidatos = Object.fromEntries(conTaxon.map((e) => [e.id, [...(ELEGIDAS[e.id] ? [ELEGIDAS[e.id]] : []), ...(p18[taxones[e.id]]?.imagenes || [])]]));
  const info = await infoFicheros([...new Set(Object.values(candidatos).flat())]);

  mkdirSync(DIR_IMG, { recursive: true });
  for (const e of conTaxon) {
    const taxon = taxones[e.id];
    let elegido = null;
    const motivos = [];
    const revisar = (inf) => {
      if (!inf || DESCARTADAS[inf.title]) { if (inf) motivos.push(`${inf.title}: ${DESCARTADAS[inf.title]}`); return false; }
      const m = ELEGIDAS[e.id] === inf.title ? (licenciaValida(inf.extmetadata?.LicenseShortName?.value, inf.extmetadata?.LicenseUrl?.value) && autorDe(inf.extmetadata || {}) ? null : "licencia o autor") : motivoRechazo(inf, taxon);
      if (m) motivos.push(`${inf.title}: ${m}`);
      return !m;
    };
    for (const t of candidatos[e.id]) if (!elegido && revisar(info[t])) elegido = info[t];
    if (!elegido) {
      console.error(`  ${e.id}: buscando «${taxon}» en Commons`);
      for (const nombre of [taxon, ...(SINONIMOS[taxon] || [])]) {
        if (elegido) break;
        for (const inf of await buscarEnCommons(nombre)) if (!elegido && revisar(inf)) elegido = inf;
      }
    }
    if (!elegido) {
      sinFoto[e.id] = `ninguna foto válida de ${taxon} en Wikidata/Commons`;
      delete fotos[e.id];
      console.error(`  ${e.id}: SIN FOTO (${motivos.slice(0, 4).join("; ")})`);
      continue;
    }
    const m = elegido.extmetadata;
    const lic = licenciaValida(m.LicenseShortName?.value, m.LicenseUrl?.value);
    let original;
    try {
      original = await descargar(elegido);
    } catch (err) {
      console.error(`  ${e.id}: descarga fallida (${err.message}); se deja lo que había`);
      if (!fotos[e.id]) sinFoto[e.id] = "descarga fallida: volver a ejecutar";
      continue;
    }
    const img = await convertir(original);
    const slug = e.id.replace(/_/g, "-");
    for (const f of readdirSync(DIR_IMG)) if (f.startsWith(`${slug}.`)) unlinkSync(join(DIR_IMG, f));
    writeFileSync(join(DIR_IMG, `${slug}.${img.ext}`), img.buf);
    fotos[e.id] = {
      archivo: `${RUTA_PUBLICA}/${slug}.${img.ext}`,
      autor: autorDe(m),
      licencia: lic.licencia,
      licencia_url: lic.licencia_url,
      fuente_url: elegido.descriptionurl,
      ancho: img.ancho || elegido.thumbwidth,
      alto: img.alto || elegido.thumbheight,
      taxon,
    };
    delete sinFoto[e.id];
    console.error(`  ${e.id}: ${elegido.title} (${lic.licencia}, ${Math.round(img.buf.length / 1024)} KB)`);
    guardar(fotos, sinFoto);
  }
  guardar(fotos, sinFoto);
  // Imágenes que ya no usa ninguna especie, fuera.
  const usadas = new Set(Object.values(fotos).map((f) => f.archivo.split("/").pop()));
  for (const f of readdirSync(DIR_IMG)) if (!usadas.has(f)) unlinkSync(join(DIR_IMG, f));
  console.error(`Fotos: ${Object.keys(fotos).length}; sin foto: ${Object.keys(sinFoto).length}`);
}

function guardar(fotos, sinFoto) {
  const orden = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  writeFileSync(SALIDA_JSON, `${JSON.stringify({
    version: 1,
    descripcion: "Una foto por especie, de Wikimedia Commons (Wikidata P18 o búsqueda por nombre científico), solo CC0, dominio público, CC BY o CC BY-SA. Generado por scripts/especies-fotos/generar.mjs: no editar a mano.",
    generado: new Date().toISOString().slice(0, 10),
    fotos: orden(fotos),
    sin_foto: orden(sinFoto),
  }, null, 2)}\n`);
}

// Descarga con caché local (fuera del repo): volver a ejecutar no vuelve a
// pedir las miniaturas ya bajadas.
// Primero la miniatura de 960 px; si upload.wikimedia.org la limita (429
// con Retry-After de 10 min), la de 500 px, el original si pesa menos de
// 25 MB y al final la de 960 otra vez, esperando lo que pida.
async function descargar(inf) {
  mkdirSync(CACHE, { recursive: true });
  const f = join(CACHE, createHash("sha1").update(inf.thumburl || inf.url).digest("hex"));
  if (existsSync(f)) return readFileSync(f);
  // La de 500 px (otro ancho estándar) suele estar ya hecha en la caché de
  // Wikimedia: sale más pequeña (no se amplía), pero sale.
  const de500 = inf.thumburl && (inf.width || 0) > 500 ? inf.thumburl.replace(/\/\d+px-([^/]+)$/, "/500px-$1") : null;
  const intentos = [[inf.thumburl, 1], [de500, 2], [(inf.size || 0) < 25e6 ? inf.url : null, 2], [inf.thumburl, 6]].filter(([u]) => u);
  let ultimo;
  for (const [url, n] of intentos) {
    try {
      const buf = await pedir(url, { tipo: "bin", intentos: n });
      writeFileSync(f, buf);
      await espera(PAUSA_MS);
      return buf;
    } catch (err) {
      ultimo = err;
    }
  }
  throw ultimo;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
