// scripts/fuentes/noaa-mareas.mjs
// Mareas de Florida (EE. UU., fase 1, 2026-12-24): pleamares y bajamares
// previstas por NOAA CO-OPS (api.tidesandcurrents.noaa.gov) para la
// estación de cada spot de functions/_lib/us/spots-us.js. Sin IA.
//
// Datos de NOAA: obra del Gobierno federal de EE. UU., de dominio público
// (17 U.S.C. § 105); se cita la fuente (ATRIBUCION_NOAA de
// functions/_lib/us/mareas-noaa.js). Una petición por estación y año
// (product=predictions, interval=hilo, datum=MLLW, units=metric,
// time_zone=gmt). Las estaciones subordinadas también se piden así: NOAA
// les aplica sus diferencias sobre la de referencia.
//
// Escribe en datos/us/ (NO público: /datos/ no está en la lista blanca de
// functions/_lib/rutas-publicas.js):
//   noaa-estaciones.json    estación de cada spot + rango medio de vivas
//                           (media del 10 % de rangos mayores del año), que
//                           usa el coeficiente propio.
//   noaa-mareas-AAAA.json   extremos de cada estación, formato compacto de
//                           mareas-linz.js ({ t0, d: [dt_min, h_cm, ...] }).
//
// Uso: node scripts/fuentes/noaa-mareas.mjs [--anios 2026,2027] [--salida datos/us]
// Lo lanza a mano el workflow noaa-mareas.yml (deja una PR, no toca main).
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { SPOTS_US } from "../../functions/_lib/us/spots-us.js";
import { comprimirEventos } from "../../functions/_lib/nz/mareas-linz.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { rangoVivas, FUENTE_NOAA, ATRIBUCION_NOAA, URL_NOAA } from "../../functions/_lib/us/mareas-noaa.js";

const API = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter";

export function urlPrediccion(id, anio) {
  const p = new URLSearchParams({
    station: id, product: "predictions", datum: "MLLW", interval: "hilo", units: "metric",
    time_zone: "gmt", format: "json", application: "costaviva", begin_date: `${anio}0101`, end_date: `${anio + 1}0101`,
  });
  return `${API}?${p}`;
}

// Respuesta de NOAA -> [{ t (ms UTC), h (m) }] dentro del año pedido.
export function parsearPrediccion(json, anio) {
  if (!json || !Array.isArray(json.predictions)) throw new Error(json?.error?.message || "respuesta sin predictions");
  const ini = Date.UTC(anio, 0, 1), fin = Date.UTC(anio + 1, 0, 1);
  return json.predictions
    .map((p) => {
      const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(p.t || "");
      return m ? { t: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), h: Number(p.v) } : null;
    })
    .filter((e) => e && Number.isFinite(e.h) && e.t >= ini && e.t < fin)
    .sort((a, b) => a.t - b.t);
}

async function pedir(url, intentos = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetchConTiempo(url, { headers: { "user-agent": "costaviva-mareas (script sin IA)" } }, TIEMPO.lote);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= intentos) throw e;
      await new Promise((ok) => setTimeout(ok, 2000 * i));
    }
  }
}

async function main() {
  const arg = (n, def) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : def; };
  const y = new Date().getUTCFullYear();
  const anios = String(arg("--anios", `${y},${y + 1}`)).split(",").map(Number);
  const salida = arg("--salida", "datos/us");
  mkdirSync(salida, { recursive: true });
  const estaciones = new Map();
  for (const s of SPOTS_US) estaciones.set(s.estacion_noaa.id, s.estacion_noaa);
  const catalogo = { v: 1, fuente: FUENTE_NOAA, atribucion: ATRIBUCION_NOAA, url: URL_NOAA, datum: "MLLW", generado_en: new Date().toISOString(), estaciones: {} };
  for (const anio of anios) {
    const fichero = { v: 1, fuente: FUENTE_NOAA, anio, datum: "MLLW", unidades: "cm", generado_en: new Date().toISOString(), puertos: {} };
    for (const [id, e] of estaciones) {
      const eventos = parsearPrediccion(await pedir(urlPrediccion(id, anio)), anio);
      if (eventos.length < 300) throw new Error(`${id} ${anio}: solo ${eventos.length} extremos`);
      fichero.puertos[id] = comprimirEventos(eventos);
      if (anio === anios[0]) {
        catalogo.estaciones[id] = { nombre: e.nombre, lat: e.lat, lon: e.lon, tipo: e.tipo, rango_vivas_m: rangoVivas(eventos) };
      }
      console.log(`${anio} ${id} ${e.nombre}: ${eventos.length} extremos`);
      await new Promise((ok) => setTimeout(ok, 300));
    }
    writeFileSync(join(salida, `noaa-mareas-${anio}.json`), JSON.stringify(fichero));
  }
  writeFileSync(join(salida, "noaa-estaciones.json"), JSON.stringify(catalogo, null, 1) + "\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
