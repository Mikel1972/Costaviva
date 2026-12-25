// test/datos-dato-spot.mjs — datos INVENTADOS para «El dato de tu spot»
// (test/dato-spot.test.js y test/navegador/emails-dato-spot.test.mjs).
// Nada de red: /meteo/*, /prevision y Supabase se contestan aquí.
import { readFileSync } from "node:fs";
import { SPOTS_ES } from "../functions/prevision.js";
import { horaLocalISO } from "../assets/js/regiones.js";

export const ESPECIES = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
// Viernes 25/12/2026, 11:00 en Madrid. Resumen: sábado 26, domingo 27 y lunes 28.
export const AHORA = Date.UTC(2026, 11, 25, 10, 0);
export const spot = (slug) => SPOTS_ES.find((s) => s.slug === slug);

// Serie horaria de hoy a 3 días después (hora local): el domingo, mar en
// calma; el lunes, 2,6 m y 35 km/h (ninguna hora con el mar ≥ 50).
export function meteo(url) {
  const u = new URL(url, "https://costaviva.org");
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const time = [], hourly = {};
  for (let h = 0; h < 96; h++) time.push(new Date(Date.UTC(2026, 11, 25, h)).toISOString().slice(0, 13) + ":00");
  const val = (v, i) => {
    const dia = Math.floor(i / 24);
    const calma = dia === 2, temporal = dia === 3;
    switch (v) {
      case "wave_height": return calma ? 0.6 : temporal ? 2.6 : 1.2;
      case "wave_direction": return 315;
      case "wave_period": return 9;
      case "swell_wave_height": return calma ? 0.4 : temporal ? 2.2 : 1;
      case "swell_wave_peak_period": return 10;
      case "sea_surface_temperature": return 13.5;
      case "sea_level_height_msl": return +(1.6 * Math.cos((2 * Math.PI * (i - 5)) / 12.42)).toFixed(3);
      case "windspeed_10m": return calma ? 8 : temporal ? 35 : 16;
      case "winddirection_10m": return 200;
      case "pressure_msl": return 1022 - i * 0.04;
      case "precipitation": return 0;
      default: return null;
    }
  };
  for (const v of vars) hourly[v] = time.map((_, i) => val(v, i));
  return { hourly: { time, ...hourly } };
}

// Spot de /prevision con su bloque de ahora (para el «mejor mar» de una zona).
export function spotPrev(slug, altura, viento, ahora = AHORA) {
  const s = spot(slug);
  return {
    slug, nombre: s.nombre, lat: s.lat, lon: s.lon, zona: "Europe/Madrid", actualizado: new Date(ahora - 1800e3).toISOString(),
    marea: { proximas: [{ tipo: "pleamar", hora: "23:59", manana: false }] },
    bloques: [{ horaISO: `${horaLocalISO("Europe/Madrid", new Date(ahora))}:00`, altura, alturaMarAbierto: altura, viento, dirViento: "W", dirOla: "NW 315°" }],
  };
}
// Costa vasca: el mejor mar ahora, en Getxo; Portugal: en Nazaré.
export const PREVISION = {
  spots: [spotPrev("getxo", [0.3, 0.4], 6), spotPrev("bakio", [1.5, 2], 30), spotPrev("mundaka", [0.8, 1], 15), spotPrev("nazare", [0.5, 0.6], 10), spotPrev("peniche", [1.6, 2], 25)],
  caudales: null, turbidez: {},
};

export function cargador() {
  const pedidas = [];
  return {
    pedidas,
    prevision: async () => PREVISION,
    meteo: async (ruta) => { pedidas.push(ruta); return meteo(ruta); },
    especies: async () => ESPECIES,
    tipoFondo: async () => null,
    profundidad: async () => null,
  };
}
