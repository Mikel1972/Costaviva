#!/usr/bin/env node
// scripts/tabla/rellenos.mjs — ¿cuántas casillas de la tabla de horas
// (/tabla) salen con dato, con los datos REALES de costaviva.org?
// (2026-12-09, Mikel: «hay muchas celdas vacías»). Sin IA ni secretos: pide
// lo mismo que la página a los endpoints públicos (/prevision, /meteo/*,
// ficheros públicos de Storage) y monta la tabla con el mismo código
// (assets/js/tabla-vista.js), sin navegador.
// Uso: NODE_USE_ENV_PROXY=1 node scripts/tabla/rellenos.mjs [--json]
//      [--base https://costaviva.org] [--modalidad costa]
import "../../assets/js/i18n-modulo.js";
import "../../assets/js/nivel-indice.js";
import "../../assets/js/correccion-boya.js";
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const BASE = opt("base", "https://costaviva.org");
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (url, init) => {
  const u = String(url);
  if (u.startsWith("/assets/")) {
    try { const t = readFileSync(new URL(`../..${u}`, import.meta.url), "utf8"); return Promise.resolve(new Response(t, { status: 200 })); } catch { return Promise.resolve(new Response("", { status: 404 })); }
  }
  return fetchOriginal(u.startsWith("/") ? BASE + u : u, { signal: AbortSignal.timeout(30000), ...(init || {}) });
};
globalThis.window = globalThis;
// Lo mínimo del navegador que tocan meteo.js y la vista (sin DOM real).
globalThis.document ||= { querySelectorAll: () => [], addEventListener() {}, getElementById: () => null };
globalThis.dispatchEvent ||= () => true;
await import("../../assets/js/meteo.js");

const V = await import("../../assets/js/tabla-vista.js");
const T = await import("../../assets/js/tabla.js");
const { E, cargarPrevision, datosLugar, notasIndice, htmlTabla } = V._paraScripts;

E.modalidad = opt("modalidad", "costa");
E.vars = T.variablesActivas(null);
E.lista = T.camposLista(null);
const BUCKET = "https://imncbmizxkorotpeisic.supabase.co/storage/v1/object/public/fuentes-gratuitas";
const [spots, datos, boyas, rios] = await Promise.all([
  cargarPrevision(),
  fetch("/assets/datos/especies.json", { signal: AbortSignal.timeout(30000) }).then((r) => r.json()),
  fetch(`${BUCKET}/boyas/copernicus.json`, { signal: AbortSignal.timeout(30000) }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  fetch("/assets/datos/rios.json", { signal: AbortSignal.timeout(30000) }).then((r) => r.json()),
]);
E.spots = spots; E.datos = datos; E.boyas = boyas; E.rios = rios.rios || [];
const pueblos = T.lugaresDePueblos(JSON.parse(readFileSync(new URL("../../assets/datos/pueblos-costa.json", import.meta.url), "utf8")));

const LUGARES = [
  spots.find((s) => s.slug === "bakio"),
  pueblos.find((p) => p.nombre === "Plentzia"),
  { id: "mar-armintza", tipo: "propio", nombre: "2 km al norte de Armintza", lat: 43.452, lon: -2.90 },
].filter(Boolean);

const sinEtiquetas = (h) => h.replace(/<[^>]+>/g, "").replace(/&[a-z#0-9]+;/g, "x").trim();
const salida = [];
for (const l of LUGARES) {
  const d = await datosLugar(l);
  const cols = T.columnasHoras(d.ahora);
  const notas = notasIndice(l, d, cols.map((c) => c.hora));
  const html = htmlTabla(l, d, notas);
  const filas = [...html.matchAll(/<tr><th scope="row">([\s\S]*?)<\/th>([\s\S]*?)<\/tr>/g)].map((m) => {
    const celdas = [...m[2].matchAll(/<td class="([^"]*)"[^>]*>([\s\S]*?)<\/td>/g)].map((x) => ({ clase: x[1], v: sinEtiquetas(x[2]) }));
    const pas = celdas.filter((c) => /\bpasada\b/.test(c.clase)), fut = celdas.filter((c) => !/\bpasada\b/.test(c.clase));
    return { fila: sinEtiquetas(m[1].replace(/<small>[\s\S]*?<\/small>/g, "")), pasado: `${pas.filter((c) => c.v).length}/${pas.length}`, futuro: `${fut.filter((c) => c.v).length}/${fut.length}` };
  });
  const ocultas = (html.match(/data-sin-dato="([^"]*)"/) || [])[1] || "";
  salida.push({ lugar: l.nombre, tipo: d.clase.tipo, columnas: cols.length, filas, ocultas });
}
if (args.includes("--json")) console.log(JSON.stringify(salida, null, 2));
else for (const s of salida) {
  console.log(`\n${s.lugar} (${s.tipo}, ${s.columnas} columnas)${s.ocultas ? ` · sin dato aquí: ${s.ocultas}` : ""}`);
  for (const f of s.filas) console.log(`  ${f.fila.padEnd(26)} pasado ${f.pasado.padStart(5)}  futuro ${f.futuro.padStart(6)}`);
}
