#!/usr/bin/env node
// scripts/planificador/planificar.mjs — el planificador de pesca desde la
// terminal (2026-12-04), para que Claude responda en el chat preguntas como
// «el lunes voy a Getaria y el martes vuelvo, ¿dónde pesco? ¿qué?».
// SIN IA y SIN SECRETOS: usa los endpoints públicos de costaviva.org
// (/prevision y /meteo/*, los mismos que la app) y los datos del repo
// (assets/datos/, aprendizaje/matriz-anonima.json). La cuenta es la del
// motor de la app (assets/js/planificador.js → ventana-actividad.js).
//
// Lugar y radio:
//   node scripts/planificador/planificar.mjs --spot getaria \
//     --desde 2026-12-07T08:00 --hasta 2026-12-08T20:00 [--radio 25] \
//     [--modalidad costa,embarcacion] [--especie calamar] [--json]
// Ruta en barco (ida y vuelta; sin hora, propone la salida más segura):
//   node scripts/planificador/planificar.mjs --ruta armintza,getaria \
//     --ida 2026-12-07 --vuelta 2026-12-08 [--velocidad 11] [--parada 1.5] \
//     [--paradas 4] [--comentadas jurel,besugo] [--geojson ruta.geojson] [--json]
//     [--radar-dir dir]  (corrientes de radar HF de una salida local de
//                         scripts/fuentes/descargar-radar-hf.py, para probar)
// Opcional, con clave: --usuario <uuid> pondera lo que suele pescar esa
// persona (sus salidas y capturas). Necesita SUPABASE_SERVICE_ROLE_KEY (la
// service_role de Supabase, solo en GitHub Actions o en local de Mikel):
// nunca se imprime nada de esa persona, solo cambia el orden.
// --base https://costaviva.org (por defecto) cambia el servidor.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { planificarLugar, planificarRuta, cargarComunes } from "../../assets/js/planificador-datos.js";
import { perfilUsuario } from "../../assets/js/planificador.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";

export function leerArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith("--")) continue;
    const n = argv[i + 1];
    if (n === undefined || n.startsWith("--")) a[k.slice(2)] = true; else { a[k.slice(2)] = n; i++; }
  }
  return a;
}
const lista = (x) => (x && x !== true ? String(x).split(",").map((s) => s.trim()).filter(Boolean) : null);
const MODALIDAD = { costa: "costa", barco: "embarcacion", embarcacion: "embarcacion", "embarcación": "embarcacion", submarina: "submarina" };

async function pedirJson(url, cabeceras = {}, intentos = 2) {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "costaviva-planificador", ...cabeceras }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.json();
      if (r.status === 400 || r.status === 404) return null;
    } catch { /* reintenta */ }
  }
  return null;
}

async function perfilDe(uuid, datos) {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!key) throw new Error("--usuario necesita SUPABASE_SERVICE_ROLE_KEY (service_role de Supabase): sin ella, quita --usuario");
  if (!/^[0-9a-f-]{36}$/i.test(uuid)) throw new Error("--usuario: un uuid");
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  const salidas = await pedirJson(`${SUPABASE_URL}/rest/v1/salidas_pesca?select=id,tipo_salida,especies_objetivo,tecnicas_objetivo&user_id=eq.${uuid}`, H)
    || await pedirJson(`${SUPABASE_URL}/rest/v1/salidas_pesca?select=id,tipo_salida&user_id=eq.${uuid}`, H) || [];
  const ids = salidas.map((s) => s.id);
  const capturas = ids.length ? await pedirJson(`${SUPABASE_URL}/rest/v1/capturas?select=especie,tecnica&salida_id=in.(${ids.join(",")})`, H) || [] : [];
  return perfilUsuario({ salidas, capturas, datos });
}

export async function main(argv = process.argv.slice(2)) {
  const a = leerArgs(argv);
  if (a.ayuda || a.help || (!a.spot && !a.lat && !a.ruta)) {
    console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 26).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
    return 0;
  }
  const base = String(a.base || "https://costaviva.org").replace(/\/$/, "");
  const io = {
    pedir: (ruta) => pedirJson(base + ruta),
    asset: async (ruta) => JSON.parse(readFileSync(join(RAIZ, "assets/datos", ruta), "utf8")),
    externo: (url, cab = {}) => {
      // --radar-dir: corrientes de radar HF de una salida local de
      // descargar-radar-hf.py en vez del bucket (para probar).
      const m = a["radar-dir"] && /\/corrientes-radar\/(.+)$/.exec(url);
      if (m) {
        const f = join(String(a["radar-dir"]), "corrientes-radar", decodeURIComponent(m[1]));
        return Promise.resolve(existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
      }
      return pedirJson(url, cab);
    },
    base64: (s) => new Uint8Array(Buffer.from(s, "base64")),
  };
  const comunes = await cargarComunes(io);
  const rutaMatriz = join(RAIZ, "aprendizaje/matriz-anonima.json");
  const matriz = existsSync(rutaMatriz) ? JSON.parse(readFileSync(rutaMatriz, "utf8")).filas || [] : [];
  const perfil = a.usuario ? await perfilDe(String(a.usuario), comunes.datos) : null;
  const especies = lista(a.especie);
  let salida;
  if (a.ruta) {
    const [origen, destino] = lista(a.ruta);
    if (!origen || !destino || !a.ida) throw new Error("--ruta origen,destino y --ida AAAA-MM-DD[THH:MM] (y --vuelta si vuelves)");
    salida = await planificarRuta({
      comunes, origen, destino, ida: String(a.ida), vuelta: a.vuelta ? String(a.vuelta) : null,
      velocidad: a.velocidad ? Number(a.velocidad) : undefined, horasParada: a.parada ? Number(a.parada) : null,
      maxParadas: a.paradas ? Number(a.paradas) : undefined, especies, perfil, matriz, comentadas: lista(a.comentadas),
    }, io);
    if (a.geojson) writeFileSync(String(a.geojson), JSON.stringify(salida.geojson));
  } else {
    if (!a.desde || !a.hasta) throw new Error("--desde y --hasta (AAAA-MM-DDTHH:MM)");
    const modalidades = (lista(a.modalidad) || ["costa"]).map((m) => MODALIDAD[m] || m);
    salida = await planificarLugar({
      comunes, spot: a.spot ? String(a.spot) : null, lat: a.lat ? Number(a.lat) : null, lon: a.lon ? Number(a.lon) : null, nombre: a.nombre || null,
      radioKm: a.radio ? Number(a.radio) : undefined, desde: String(a.desde), hasta: String(a.hasta), modalidades, especies, perfil, matriz,
      max: a.max ? Number(a.max) : undefined,
    }, io);
  }
  if (a.json) {
    const { texto, ...resto } = salida;
    console.log(JSON.stringify(resto, null, 1));
  } else console.log(salida.texto);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then((c) => process.exit(c)).catch((e) => { console.error(`Error: ${e.message}`); process.exit(1); });
}
