// scripts/marketing/reels-datos/temporal/indice-turbidez.mjs — cuánto mueve
// la turbidez el índice de pesca de Costaviva en un spot y una hora (lubina
// v4, 2026-12-20, Mikel: «de X a Y»). Sin IA. La MISMA cuenta que la ficha
// del spot en la app y /spots/<slug> (functions/_lib/seo/carga.js e
// indice-hoy.js): /prevision y /meteo/* de costaviva.org, serieHorariaSpot,
// contextoIndiceSpot y calcularVentana de assets/js/ventana-actividad.js con
// especies.json; lo único que cambia entre las tres cuentas es
// contexto.turbidez («no turbia», «turbia», «muy turbia»).
//
// Uso: node indice-turbidez.mjs --spot santander --hora 2026-12-23T18:00 [--especies lubina,sargo,dorada,caballa]
// Escribe el JSON en la salida (va a formatos-zonas.json `indiceTurbidez`).
import { readFileSync } from "node:fs";
import * as VA from "../../../../assets/js/ventana-actividad.js";
import { serieHorariaSpot, contextoIndiceSpot } from "../../../../functions/_lib/seo/indice-hoy.js";
import { rioDeSpot } from "../../../../functions/_lib/seo/datos.js";
import { datosEspeciesDePais } from "../../../../functions/_lib/regiones-activas.js";
import { paramZona, zonaDeSpot, regionPorCoordenadas } from "../../../../assets/js/regiones.js";
import { fetchConTiempo, TIEMPO } from "../../../../functions/_lib/fetch-con-tiempo.js";

const RAIZ = new URL("../../../../", import.meta.url);
const BASE = "https://costaviva.org";
const TURBIDECES = ["no turbia", "turbia", "muy turbia"];

// Puntuación de cada especie en la hora i con cada turbidez (pura: la red la pone main()).
export function indicesPorTurbidez(especiesDatos, horas, i, contextoBase, ids) {
  const region = contextoBase.region || regionPorCoordenadas(contextoBase.lat, contextoBase.lon);
  const ctx = {
    ...contextoBase, modalidad: "costa", region, soloIndice: i,
    mareaSerie: VA.analizarMarea(horas.map((x) => x.nivelMar ?? null)),
  };
  const out = {};
  for (const id of ids) {
    const e = especiesDatos.especies.find((x) => x.id === id);
    if (!e) throw new Error(`sin especie ${id}`);
    out[id] = {};
    for (const tb of TURBIDECES) {
      const r = VA.calcularVentana(e, especiesDatos.reglas_por_defecto, horas, { ...ctx, turbidez: tb })[i];
      out[id][tb] = Math.round(r.puntuacion);
    }
  }
  return out;
}

async function json(url) {
  const r = await fetchConTiempo(url, { headers: { "user-agent": "costaviva-reels-datos" } }, TIEMPO.propia);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

async function main() {
  const a = Object.fromEntries(process.argv.slice(2).map((x, k, v) => (x.startsWith("--") ? [x.slice(2), v[k + 1]] : null)).filter(Boolean));
  const ids = (a.especies || "lubina,sargo,dorada,caballa").split(",");
  const especiesDatos = datosEspeciesDePais(JSON.parse(readFileSync(new URL("assets/datos/especies.json", RAIZ), "utf8")), "es");
  const tipoFondo = JSON.parse(readFileSync(new URL("assets/datos/tipo-fondo.json", RAIZ), "utf8"));
  const profundidad = JSON.parse(readFileSync(new URL("assets/datos/profundidad-spots.json", RAIZ), "utf8"));
  const prevision = await json(`${BASE}/prevision`);
  const spotPrev = prevision.spots.find((s) => s.slug === a.spot && !s.error);
  if (!spotPrev) throw new Error(`sin spot ${a.spot} en /prevision`);
  const dias = Math.max(2, Math.ceil((Date.parse(`${a.hora.slice(0, 10)}T12:00:00Z`) - Date.now()) / 864e5) + 2);
  const coord = `latitude=${spotPrev.lat}&longitude=${spotPrev.lon}&${paramZona(zonaDeSpot(spotPrev))}`;
  const marino = await json(`${BASE}/meteo/marine?${coord}&past_days=1&forecast_days=${dias}&hourly=wave_height,wave_direction,sea_surface_temperature,sea_level_height_msl`);
  const tiempo = await json(`${BASE}/meteo/forecast?${coord}&past_days=5&forecast_days=${dias}&hourly=windspeed_10m,winddirection_10m,pressure_msl,precipitation&windspeed_unit=kmh`);
  const horas = serieHorariaSpot(spotPrev, marino, tiempo);
  const i = horas.findIndex((h) => h.hora.slice(0, 13) === a.hora.slice(0, 13));
  if (i < 0) throw new Error(`la hora ${a.hora} no está en la serie`);
  const rio = rioDeSpot(a.spot, prevision.caudales);
  const ctx = contextoIndiceSpot(especiesDatos, spotPrev, {
    ahoraISO: new Date().toISOString().slice(0, 13) + ":00",
    tipoFondoEntrada: tipoFondo?.spots?.[a.spot] || null,
    batimetria: profundidad?.spots?.[a.spot] || null,
    caudalRio: rio?.caudal?.categoria || null,
  });
  const indices = indicesPorTurbidez(especiesDatos, horas, i, ctx, ids);
  console.log(JSON.stringify({ spot: a.spot, nombre: spotPrev.nombre || a.spot, rio: rio?.nombre || null, hora: horas[i].hora,
    calculado: new Date().toISOString().slice(0, 16) + "Z", ola: horas[i].ola == null ? null : Math.round(horas[i].ola * 100) / 100, indices }, null, 1));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
