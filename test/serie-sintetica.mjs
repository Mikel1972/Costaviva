// Series INVENTADAS para las pruebas de la línea de tiempo (test/linea-tiempo.test.js
// y test/navegador/linea-tiempo.test.mjs). Nada de usuarios ni de Storage:
// marea semidiurna (M2 + S2), presión con borrascas, viento, olas, agua,
// lluvia, nubes, turbidez, frentes, clorofila y corriente sintéticos; el mar
// de fondo con periodo de pico y dirección.
import * as S from "../scripts/series/series.mjs";

const ZONA = "Europe/Madrid";
export function mesSintetico(mes, { slug = "ribadesella", lat = 43.4633, lon = -5.0597, dias = true } = {}) {
  const meses = new Map();
  const n = S.diasDelMes(mes) * 24;
  const time = [], h = {};
  for (const def of [...Object.values(S.VARIABLES_MAR), ...Object.values(S.VARIABLES_ATM)]) h[def.om] = [];
  for (let i = 0; i < n; i++) {
    const t = `${mes}-${String(Math.floor(i / 24) + 1).padStart(2, "0")}T${String(i % 24).padStart(2, "0")}:00`;
    time.push(t);
    const k = Date.parse(`${t}:00Z`) / 3600e3;
    const borrasca = Math.sin(k / 70) + 0.5 * Math.sin(k / 23);
    h.sea_level_height_msl.push(+(1.4 * Math.sin((2 * Math.PI * k) / 12.42) + 0.5 * Math.sin((2 * Math.PI * k) / 12)).toFixed(2));
    h.pressure_msl.push(+(1016 - 9 * borrasca).toFixed(1));
    h.wind_speed_10m.push(Math.round(12 + 10 * Math.max(0, borrasca) + 4 * Math.sin(k / 5)));
    h.wind_gusts_10m.push(Math.round(20 + 18 * Math.max(0, borrasca) + 5 * Math.sin(k / 5)));
    h.wind_direction_10m.push(Math.round((240 + 60 * Math.sin(k / 30) + 360) % 360));
    h.wave_height.push(+(1.1 + 1.2 * Math.max(0, borrasca) + 0.2 * Math.sin(k / 9)).toFixed(2));
    h.wave_period.push(+(8 + 3 * Math.sin(k / 50)).toFixed(1));
    h.wave_direction.push(Math.round(310 + 15 * Math.sin(k / 40)));
    h.swell_wave_height.push(+(0.7 + 0.6 * Math.max(0, Math.sin(k / 90))).toFixed(2));
    // Periodo de 7 a 13 s: tramos «de fondo largo» (≥ 10 s) y tramos cortos.
    const tFondo = 10 + 3 * Math.sin(k / 45);
    h.swell_wave_period.push(+(tFondo / 1.2).toFixed(1));
    h.swell_wave_peak_period.push(+tFondo.toFixed(1));
    h.swell_wave_direction.push(Math.round(300 + 25 * Math.sin(k / 70)));
    h.sea_surface_temperature.push(+(15.5 - (i / n) * 1.2 + 0.1 * Math.sin(k / 12)).toFixed(1));
    h.ocean_current_velocity.push(+(0.6 + 0.4 * Math.sin((2 * Math.PI * k) / 12.42)).toFixed(2));
    h.ocean_current_direction.push(Math.round(Math.sin((2 * Math.PI * k) / 12.42) > 0 ? 80 : 260));
    h.precipitation.push(borrasca > 0.9 && i % 3 === 0 ? +(1 + borrasca).toFixed(1) : 0);
    h.temperature_2m.push(+(11 + 3 * Math.sin((2 * Math.PI * (i % 24 - 9)) / 24)).toFixed(1));
    h.cloud_cover.push(Math.round(Math.min(100, Math.max(0, 50 + 45 * borrasca))));
  }
  const spot = { slug, lat, lon };
  S.volcarRespuesta(meses, spot, ZONA, { hourly: { time, ...h } }, "mar", "sintetico");
  S.volcarRespuesta(meses, spot, ZONA, { hourly: { time, ...h } }, "atm", "sintetico");
  if (dias) {
    for (let d = 1; d <= S.diasDelMes(mes); d++) {
      const f = `${mes}-${String(d).padStart(2, "0")}`;
      S.ponerDia(meses, spot, ZONA, f, {
        turbidez_sat: +(0.35 + 0.15 * Math.sin(d / 3)).toFixed(2), frente_km: +(4 + 3 * Math.sin(d / 4)).toFixed(1),
        // Clorofila por rachas de días, con días sin dato (nubes sobre el satélite).
        clorofila_nivel: d % 9 === 0 ? null : ["baja", "baja", "moderada", "moderada", "alta", "alta", "moderada"][Math.floor(d / 4) % 7],
        frente_clorofila_km: d % 9 === 0 ? null : +(7 + 4 * Math.cos(d / 5)).toFixed(1),
      });
    }
  }
  return meses.get(mes);
}

// Foto diaria de caudales (series/rios/<mes>.json) del Sella, inventada.
export function riosSintetico(mes, clave = "sella") {
  const dias = {};
  for (let d = 1; d <= S.diasDelMes(mes); d++) dias[`${mes}-${String(d).padStart(2, "0")}`] = { [clave]: { caudal: +(18 + 12 * Math.sin(d / 5)).toFixed(1), umbral_bajo: 8, umbral_alto: 40 } };
  return { v: 1, mes, dias };
}
