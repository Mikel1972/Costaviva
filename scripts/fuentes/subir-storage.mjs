// scripts/fuentes/subir-storage.mjs
// Sube ficheros JSON al bucket público "fuentes-gratuitas" de Supabase
// Storage (2026-10-08). Lo usa fuentes-gratuitas.yml tras generar las
// instantáneas de MET Norway y de Copernicus Marine. Sin IA.
//
// El bucket lo crea la migración
// supabase/migrations/20261008100000_bucket_fuentes_gratuitas.sql (lectura
// pública: son previsiones, ningún dato de usuarios). Escribe solo quien
// tiene SUPABASE_SERVICE_ROLE_KEY (secret de GitHub Actions que ya existe).
//
// Uso: node subir-storage.mjs <directorio_local> [prefijo_remoto]
//   sube cada .json de <directorio_local> (recursivo) a
//   fuentes-gratuitas/<prefijo_remoto>/<ruta relativa>.
// También .png (2026-11-08, teselas de relieve de EMODnet para la vista 3D):
// con SUBIR_CACHE_SEGUNDOS se cambia el cache-control (las teselas no cambian)
// y van 8 a la vez.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { subidasDe } from "./subidas-gz.mjs";

const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const BUCKET = "fuentes-gratuitas";

function listar(dir) {
  const salida = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) salida.push(...listar(p));
    else if (n.endsWith(".json") || n.endsWith(".png")) salida.push(p);
  }
  return salida;
}

function tipoDe(ruta) {
  if (ruta.endsWith(".png")) return "image/png";
  if (ruta.endsWith(".gz")) return "application/gzip";
  return "application/json";
}

async function subir(rutaRemota, cuerpo, clave) {
  for (let intento = 1; intento <= 3; intento++) {
    const r = await fetchConTiempo(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${rutaRemota}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${clave}`,
        apikey: clave,
        "content-type": tipoDe(rutaRemota),
        "x-upsert": "true",
        // El edge de Cloudflare y el CDN de Supabase pueden guardarlo 15 min.
        "cache-control": `max-age=${Number(process.env.SUBIR_CACHE_SEGUNDOS) || 900}`,
      },
      body: cuerpo,
    }, TIEMPO.descarga);
    if (r.ok) return;
    const texto = (await r.text()).slice(0, 200);
    // 429 (2026-12-14: ~4.000 ficheros de celdas por pasada): reintentar.
    if ((r.status < 500 && r.status !== 429) || intento === 3) throw new Error(`Storage HTTP ${r.status} subiendo ${rutaRemota}: ${texto}`);
    await new Promise((ok) => setTimeout(ok, 3000 * intento));
  }
}

const [dir, prefijo = ""] = process.argv.slice(2);
const clave = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
if (!dir) {
  console.log("::error::Uso: node subir-storage.mjs <directorio> [prefijo]");
  process.exit(1);
}
if (!clave) {
  // Falta el secreto: en rojo, no en verde (comun web-y-despliegue.md W9).
  console.log("::error::Falta SUPABASE_SERVICE_ROLE_KEY: no se puede subir la instantánea");
  process.exit(1);
}
const ficheros = listar(dir);
let bytes = 0;
let subidos = 0;
const cola = [...ficheros];
async function trabajador() {
  while (cola.length) {
    const f = cola.shift();
    const rel = relative(dir, f).split("\\").join("/");
    const remota = prefijo ? `${prefijo.replace(/\/+$/, "")}/${rel}` : rel;
    for (const [ruta, cuerpo] of subidasDe(remota, readFileSync(f))) {
      bytes += cuerpo.length;
      subidos++;
      await subir(ruta, cuerpo, clave);
    }
  }
}
await Promise.all(Array.from({ length: 8 }, trabajador));
console.log(`Subidos ${subidos} ficheros (${(bytes / 1e6).toFixed(1)} MB) a ${BUCKET}/${prefijo}`);
