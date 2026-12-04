// Series históricas por spot (scripts/series/series.mjs y actualizar.mjs).
// Sin red: Open-Meteo y Storage se simulan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../scripts/series/series.mjs";
import { mesesDeRespuesta, guardarMeses, spotsConSerie, pedirTramo } from "../scripts/series/actualizar.mjs";

const SPOT = { slug: "mundaka", lat: 43.41, lon: -2.7 };
const horas = (desde, n) => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.parse(`${desde}T00:00:00Z`) + i * 3600e3).toISOString();
  return `${d.slice(0, 13)}:00`;
});

function respuestaMar(desde, n) {
  const time = horas(desde, n);
  return { hourly: { time, wave_height: time.map((_, i) => 1 + (i % 10) / 10), wave_period: time.map(() => 11.24), wave_direction: time.map(() => 300), swell_wave_height: time.map(() => 0.9), swell_wave_period: time.map(() => 12), swell_wave_direction: time.map(() => 315), swell_wave_peak_period: time.map(() => 14.04), sea_surface_temperature: time.map(() => 15.46), sea_level_height_msl: time.map((_, i) => Math.sin(i / 2)), ocean_current_velocity: time.map(() => 0.9), ocean_current_direction: time.map(() => 90) } };
}
function respuestaAtm(desde, n) {
  const time = horas(desde, n);
  return { hourly: { time, pressure_msl: time.map(() => 1020.04), precipitation: time.map(() => 0), temperature_2m: time.map(() => 12), wind_speed_10m: time.map(() => 10), wind_direction_10m: time.map(() => 180), wind_gusts_10m: time.map(() => 20), cloud_cover: time.map(() => 30) } };
}

test("un mes: todas las horas, redondeo y cobertura", () => {
  const meses = new Map();
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", respuestaMar("2025-02-01", 28 * 24), "mar", "marine");
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", respuestaAtm("2025-02-01", 28 * 24), "atm", "historical-forecast");
  const m = meses.get("2025-02");
  assert.equal(m.n_horas, 28 * 24);
  assert.equal(m.vars.ola_periodo[5], 11.2);
  assert.equal(m.vars.agua[0], 15.5);
  assert.equal(m.vars.presion[0], 1020);
  assert.equal(S.cobertura(m), 1);
  assert.deepEqual(S.decodificar(S.codificar(m)), m);
});

test("mar de fondo: dirección y periodo de pico se piden y se guardan; la dirección no cuesta cuota", () => {
  assert.match(S.HOURLY_MAR, /swell_wave_direction/);
  assert.match(S.HOURLY_MAR, /swell_wave_peak_period/);
  const meses = new Map();
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", respuestaMar("2025-02-01", 24), "mar", "marine");
  const m = meses.get("2025-02");
  assert.equal(m.vars.fondo_dir[3], 315);
  assert.equal(m.vars.fondo_pico[3], 14);
  const h = S.serieDeMeses([m])[3];
  assert.equal(h.fondoDir, 315);
  assert.equal(h.fondoPico, 14);
  // Cuota: 10 variables marinas cuestan lo mismo que 9; la 11.ª, un 10 % más
  // de la petición marina (+5 % del tramo con la atmósfera).
  assert.equal(S.unidadesOpenMeteo(10, 92), S.unidadesOpenMeteo(9, 92));
  assert.equal(S.N_VARS_MAR, 11);
  const antes = S.unidadesOpenMeteo(9, 92) + S.unidadesOpenMeteo(S.N_VARS_ATM, 92);
  assert.ok(S.unidadesTramo(92) / antes < 1.06, `${S.unidadesTramo(92)} / ${antes}`);
});

test("un mes guardado sin la dirección del mar de fondo no está hecho: el relleno lo vuelve a pedir", () => {
  const meses = new Map();
  const viejo = respuestaMar("2025-02-01", 28 * 24);
  delete viejo.hourly.swell_wave_direction;
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", viejo, "mar", "marine");
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", respuestaAtm("2025-02-01", 28 * 24), "atm", "historical-forecast");
  assert.equal(S.cobertura(meses.get("2025-02")), 0);
  const nuevo = new Map();
  S.volcarRespuesta(nuevo, SPOT, "Europe/Madrid", respuestaMar("2025-02-01", 28 * 24), "mar", "marine");
  assert.equal(S.cobertura(S.fusionarMes(meses.get("2025-02"), nuevo.get("2025-02"))), 1);
  // Sin mar de fondo en el modelo (null), la hora sí cuenta.
  const sinFondo = respuestaMar("2025-02-01", 28 * 24);
  sinFondo.hourly.swell_wave_height = sinFondo.hourly.time.map(() => null);
  delete sinFondo.hourly.swell_wave_direction;
  const m3 = new Map();
  S.volcarRespuesta(m3, SPOT, "Europe/Madrid", sinFondo, "mar", "marine");
  S.volcarRespuesta(m3, SPOT, "Europe/Madrid", respuestaAtm("2025-02-01", 28 * 24), "atm", "historical-forecast");
  assert.equal(S.cobertura(m3.get("2025-02")), 1);
});

test("una respuesta que cruza de mes va a los dos meses", () => {
  const meses = new Map();
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", respuestaMar("2025-01-31", 48), "mar", "marine");
  assert.deepEqual([...meses.keys()], ["2025-01", "2025-02"]);
  assert.equal(meses.get("2025-01").vars.ola[30 * 24], 1);
  assert.equal(meses.get("2025-02").vars.ola[0], 1.4);
});

test("fusionar: lo nuevo gana donde tiene dato y un null no borra", () => {
  const a = S.mesVacio(SPOT, "2025-03", "Europe/Madrid");
  const b = S.mesVacio(SPOT, "2025-03", "Europe/Madrid");
  a.vars.ola[0] = 1; a.vars.ola[1] = 2; b.vars.ola[1] = 3;
  a.dias["2025-03-01"] = { turbidez_sat: 0.3 }; b.dias["2025-03-01"] = { frente_km: 4 };
  const f = S.fusionarMes(a, b);
  assert.equal(f.vars.ola[0], 1);
  assert.equal(f.vars.ola[1], 3);
  assert.deepEqual(f.dias["2025-03-01"], { turbidez_sat: 0.3, frente_km: 4 });
});

test("variables diarias: solo las de la lista", () => {
  const meses = new Map();
  S.ponerDia(meses, SPOT, "Europe/Madrid", "2026-11-05", { turbidez_sat: 0.4567, clorofila_nivel: "alta", otra: 1 });
  assert.deepEqual(meses.get("2026-11").dias["2026-11-05"], { turbidez_sat: 0.46, clorofila_nivel: "alta" });
});

test("serie seguida en el formato del índice, con el factor de ola y la corriente en m/s", () => {
  const meses = new Map();
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", respuestaMar("2025-02-01", 24), "mar", "marine");
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", respuestaAtm("2025-02-01", 24), "atm", "x");
  const s = S.serieDeMeses([...meses.values()], 0.5);
  assert.equal(s.length, 28 * 24);
  assert.equal(s[0].hora, "2025-02-01T00:00");
  assert.equal(s[0].ola, 0.5);
  assert.equal(s[0].corrienteMs, 0.25);
  assert.equal(s[0].presion, 1020);
  assert.equal(s[30].ola, null, "sin dato = null, nunca inventado");
});

test("cuota: fracciones de Open-Meteo (más de 10 variables o de 14 días)", () => {
  assert.equal(S.unidadesOpenMeteo(9, 3), 1);
  assert.equal(S.unidadesOpenMeteo(20, 14), 2);
  assert.equal(S.unidadesOpenMeteo(9, 28), 2);
  assert.ok(S.unidadesTramo(92) > 10 && S.unidadesTramo(92) < 15);
});

test("plan de relleno: primero los spots con salidas y sus vecinos, del tramo más reciente hacia atrás", () => {
  const spots = [
    { slug: "lejos", lat: 36.5, lon: -6.3 },
    { slug: "lemoiz", lat: 43.44, lon: -2.91 },
    { slug: "bakio", lat: 43.43, lon: -2.81 },
  ];
  const plan = S.planRelleno({ spots, actividad: new Map([["lemoiz", 4]]), hasta: "2025-12", desde: "2025-01", maxUnidades: 1000 });
  assert.deepEqual(plan.tareas.slice(0, 3).map((t) => t.slug), ["lemoiz", "bakio", "lejos"]);
  assert.equal(plan.tareas[0].start_date, "2025-10-01");
  assert.equal(plan.tareas[0].end_date, "2025-12-31");
  assert.equal(plan.tareas.length, 12);
  assert.equal(plan.completo, true);
  const corto = S.planRelleno({ spots, actividad: new Map([["lemoiz", 4]]), hasta: "2025-12", desde: "2025-01", maxUnidades: 25 });
  assert.equal(corto.completo, false);
  assert.ok(corto.unidades <= 25);
  const hechos = { lemoiz: ["2025-10", "2025-11", "2025-12"] };
  assert.equal(S.planRelleno({ spots, actividad: new Map([["lemoiz", 4]]), hechos, hasta: "2025-12", desde: "2025-01" }).tareas[0].slug, "bakio");
});

test("el relleno no va antes de 2022 (histórico marino de Open-Meteo)", () => {
  assert.equal(S.PRIMER_MES, "2022-01");
  const t = S.tramosDe("2022-01", "2022-05");
  assert.deepEqual(t, [{ desde: "2022-03", hasta: "2022-05" }, { desde: "2022-01", hasta: "2022-02" }]);
});

test("índice: meses hechos con cobertura suficiente", () => {
  let i = S.actualizarIndice(null, "a", "2025-01", 1, "2026-12-04");
  i = S.actualizarIndice(i, "a", "2025-02", 0.5, "2026-12-04");
  assert.deepEqual(S.hechosDeIndice(i), { a: ["2025-01"] });
  assert.equal(S.relleno_pendiente({ spots: [{ slug: "a" }], hechos: S.hechosDeIndice(i), desde: "2025-01", hasta: "2025-03" }).tramos, 1);
});

test("solo spots públicos (nunca ubicaciones de usuarios en un bucket público)", () => {
  const s = spotsConSerie([{ slug: "a", lat: 43, lon: -3 }, { slug: "b", lat: null, lon: 1 }]);
  assert.deepEqual(s.map((x) => x.slug), ["a"]);
  assert.ok(spotsConSerie().length > 100);
});

test("pedirTramo: una petición por API con todas las coordenadas; archive si falla historical-forecast", async () => {
  const llamadas = [];
  const pedir = async (api, q) => {
    llamadas.push({ api, q });
    if (api === "historical-forecast") throw new Error("HTTP 400");
    return [respuestaMar("2025-01-01", 24), respuestaMar("2025-01-01", 24)];
  };
  const r = await pedirTramo([SPOT, { slug: "b", lat: 43.5, lon: -2.5 }], "Europe/Madrid", "2025-01-01", "2025-01-01", { apiKey: "k", pedir });
  assert.equal(r.fuenteAtm, "archive");
  assert.deepEqual(llamadas.map((l) => l.api), ["marine", "historical-forecast", "archive"]);
  assert.equal(llamadas[0].q.latitude, "43.41,43.5");
  assert.equal(llamadas[0].q.hourly, S.HOURLY_MAR);
});

test("guardar: fusiona con lo que había en Storage y sube gzip con la service_role", async () => {
  const subidas = [];
  const previo = S.mesVacio(SPOT, "2025-02", "Europe/Madrid");
  previo.vars.ola[0] = 9;
  const pedir = async (url, opts = {}) => {
    if (!opts.method) return { ok: true, status: 200, arrayBuffer: async () => S.codificar(previo) };
    subidas.push({ url, opts });
    return { ok: true, status: 200 };
  };
  const meses = mesesDeRespuesta(SPOT, "Europe/Madrid", respuestaMar("2025-02-01", 1), respuestaAtm("2025-02-01", 1), "x");
  const { indice } = await guardarMeses(SPOT, meses, {}, { clave: "k", hoy: "2026-12-04", pedir });
  assert.equal(subidas.length, 1);
  assert.match(subidas[0].url, /\/storage\/v1\/object\/fuentes-gratuitas\/series\/mundaka\/2025-02\.json$/);
  assert.equal(subidas[0].opts.headers["content-type"], "application/json");
  const subido = S.decodificar(subidas[0].opts.body);
  assert.equal(subido.vars.ola[0], 1, "lo nuevo gana");
  assert.equal(subido.factor_ola, 1);
  assert.ok(indice.spots.mundaka["2025-02"] > 0);
});

test("workflow: sin IA, solo main, pausa y sin imprimir datos de usuarios", () => {
  const yml = readFileSync(new URL("../.github/workflows/series-spots.yml", import.meta.url), "utf8");
  assert.match(yml, /AUTOMATION_PAUSED != 'true'/);
  assert.match(yml, /refs\/heads\/main/);
  assert.doesNotMatch(yml, /ANTHROPIC|claude -p/);
  assert.match(yml, /--relleno --max-unidades/);
  const src = readFileSync(new URL("../scripts/series/actualizar.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /log\([^)]*actividad/);
});

// Ríos y caudal diario (2026-12-04): assets/datos/rios.json + series/rios/.
test("caudal diario: foto solo de los ríos de la lista y lectura por momento", () => {
  const rios = JSON.parse(readFileSync(new URL("../assets/datos/rios.json", import.meta.url), "utf8")).rios;
  const { dia, fuera } = S.fotoCaudales({ sella: { caudal: 40, umbralBajo: 10, umbralAlto: 100 }, segura: { caudal: 3 }, jucar: { error: "x" }, inventado: { caudal: 1 } }, rios);
  assert.deepEqual(dia, { sella: { caudal: 40, umbral_bajo: 10, umbral_alto: 100 }, segura: { caudal: 3, umbral_bajo: null, umbral_alto: null } });
  assert.deepEqual(fuera, ["inventado"]);
  const porSpot = S.riosPorSpot(rios);
  const meses = new Map([["2026-12", { dias: { "2026-12-01": { sella: { caudal: 30, umbral_bajo: 10, umbral_alto: 100 } }, "2026-12-04": dia, "2026-12-06": { sella: { caudal: 150, umbral_bajo: 10, umbral_alto: 100 } } } }]]);
  const c = S.caudalDeSpot({ slug: "ribadesella", lat: 43.46, lon: -5.06 }, "2026-12-04", porSpot, meses);
  assert.equal(c.nombre, "Sella");
  assert.equal(c.caudal_m3s, 40);
  assert.equal(c.nivel, "normal");
  assert.equal(c.cambio_3d_m3s, 10);
  assert.equal(c.fecha_lectura, "2026-12-04");
  assert.ok(c.distancia_desembocadura_km < 1);
  // Día sin foto: la de la noche siguiente.
  const c5 = S.caudalDeSpot({ slug: "ribadesella", lat: 43.46, lon: -5.06 }, "2026-12-05", porSpot, meses);
  assert.equal(c5.fecha_lectura, "2026-12-06");
  assert.equal(c5.nivel, "alto");
  assert.equal(c5.cambio_3d_m3s, null, "sin la foto de 3 días antes, no se inventa");
  // Sin ninguna foto: sin dato.
  const sin = S.caudalDeSpot({ slug: "ribadesella", lat: 43.46, lon: -5.06 }, "2026-11-20", porSpot, meses);
  assert.equal(sin.caudal_m3s, null);
  assert.equal(sin.sin_dato, "sin foto de ese día");
  // Vascos: río sin aforo real, nunca un número.
  const vasco = S.caudalDeSpot({ slug: "mundaka", lat: 43.40, lon: -2.70 }, "2026-12-04", porSpot, meses);
  assert.equal(vasco.nombre, "Oka");
  assert.equal(vasco.caudal_m3s, null);
  assert.equal(vasco.sin_dato, "sin aforo real");
  // Spot sin río: no aplica.
  assert.equal(S.caudalDeSpot({ slug: "zarautz", lat: 43.28, lon: -2.17 }, "2026-12-04", porSpot, meses), null);
  // Segura: número real pero sin umbral oficial -> sin nivel.
  assert.equal(S.caudalDeSpot({ slug: "guardamardelsegura", lat: 38.09, lon: -0.65 }, "2026-12-04", porSpot, meses).nivel, null);
  assert.deepEqual(S.mesesRiosDe("2027-01-02"), ["2026-12", "2027-01"]);
});

test("actualizar.mjs guarda la foto con la lista de rios.json", () => {
  const src = readFileSync(new URL("../scripts/series/actualizar.mjs", import.meta.url), "utf8");
  assert.match(src, /S\.fotoCaudales\(p\.caudales, rios\)/);
  assert.match(src, /previo\.rios = S\.clavesCaudal\(rios\)/);
});
