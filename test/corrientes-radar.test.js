// test/corrientes-radar.test.js — corrientes MEDIDAS por radar HF
// (2026-12-08): assets/js/corrientes-radar.js, su uso en el planificador
// (planificador-datos.js, textoTramos/textoRuta) y en la matriz
// (matriz.mjs → corriente_radar), la limpieza de los diarios y el workflow.
// Sin red: datos inventados con el formato de descargar-radar-hf.py.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as R from "../assets/js/corrientes-radar.js";
import { radarEnTramos, cargarRadar } from "../assets/js/planificador-datos.js";
import { textoTramos, textoRuta } from "../assets/js/planificador.js";
import { construirFila } from "../scripts/aprendizaje/matriz.mjs";
import { rutasViejas, REDES } from "../scripts/fuentes/limpiar-radar-hf.mjs";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const AHORA = Date.parse("2026-12-08T16:00:00Z");
// Celdas frente a Bakio (~5 km mar adentro) y una lejana.
const ULTIMO = {
  red: "EUSKOOS", institucion: "AZTI; Ifremer", caja: [43.3, 44.6, -3.2, -1.2],
  horas: ["2026-12-08T02:00Z", "2026-12-08T12:00Z"],
  // [lat, lon, u, v (cm/s), iHora]
  puntos: [[43.48, -2.81, 10, 0, 1], [43.50, -2.81, 0, -30, 1], [44.4, -2.0, 50, 50, 1], [43.46, -2.70, 20, 20, 0]],
};

test("velocidad en nudos, rumbo HACIA el que va el agua y edad", () => {
  const c = R.corrienteReciente(ULTIMO, { lat: 43.45, lon: -2.81 }, { ahora: AHORA });
  assert.ok(c);
  assert.equal(c.lat, 43.48, "la celda más cercana");
  assert.equal(c.kn, +(0.1 * R.KN_POR_MS).toFixed(2));
  assert.equal(c.hacia_grados, 90);
  assert.equal(c.hacia, "E");
  assert.equal(c.edad_h, 4);
  assert.equal(c.institucion, "AZTI; Ifremer");
  assert.equal(R.haciaGrados(0, -1), 180);
  assert.equal(R.haciaGrados(-1, 0), 270);
  assert.equal(R.cardinal(225), "SO");
});

test("sin celda buena a ≤ 6 km: null, nunca se inventa", () => {
  assert.equal(R.corrienteReciente(ULTIMO, { lat: 43.33, lon: -2.81 }, { ahora: AHORA }), null, "pegado a la costa, sin celdas");
  assert.equal(R.corrienteReciente(ULTIMO, { lat: 36.5, lon: -6.3 }, { ahora: AHORA }), null, "fuera de la red");
  assert.equal(R.corrienteReciente([], { lat: 43.48, lon: -2.81 }, { ahora: AHORA }), null);
  assert.equal(R.corrienteReciente(null, { lat: 43.48, lon: -2.81 }, { ahora: AHORA }), null);
});

test("un dato viejo (más de 12 h) no cuenta como reciente", () => {
  // La celda de las 02:00 está a 14 h: no sale, aunque sea la más cercana.
  assert.equal(R.corrienteReciente(ULTIMO, { lat: 43.46, lon: -2.70 }, { ahora: AHORA, maxKm: 1 }), null);
  const tarde = Date.parse("2026-12-09T06:00:00Z");
  assert.equal(R.corrienteReciente(ULTIMO, { lat: 43.48, lon: -2.81 }, { ahora: tarde }), null);
});

test("texto del planificador y atribución", () => {
  assert.equal(R.textoCorriente({ kn: 0.31, hacia: "E", edad_h: 4.2 }), "corriente medida hace 4 h: 0,3 nudos hacia el E (radar HF)");
  assert.equal(R.textoCorriente({ kn: 0.02, hacia: "N", edad_h: 0.4 }), "corriente medida hace menos de 1 h: casi nula (radar HF)");
  assert.equal(R.textoCorriente(null), null);
  const a = R.atribucionRadar(["AZTI; Ifremer", "AZTI; Ifremer", null]);
  assert.match(a, /\(AZTI; Ifremer\)/);
  assert.match(a, /Generated using E\.U\. Copernicus Marine Service Information/);
  assert.match(a, /10\.48670\/moi-00041/);
});

test("redes cuya caja toca la ruta", () => {
  const indice = { redes: { EUSKOOS: { caja: [43.3, 44.6, -3.2, -1.2] }, South: { caja: [36.0, 37.2, -8.9, -6.2] } } };
  assert.deepEqual(R.redesCerca(indice, [{ lat: 43.42, lon: -2.95 }]), ["EUSKOOS"]);
  assert.deepEqual(R.redesCerca(indice, [{ lat: 43.27, lon: -2.95 }]), ["EUSKOOS"], "con margen de 6 km");
  assert.deepEqual(R.redesCerca(indice, [{ lat: 42.0, lon: -9.0 }]), []);
  assert.deepEqual(R.redesCerca(null, [{ lat: 43.4, lon: -2.9 }]), []);
});

test("planificador: cada tramo lleva lo medido cerca y el pie cita Copernicus y la red", async () => {
  const io = { externo: async (url) => (url.endsWith("/indice.json") ? { redes: { EUSKOOS: { caja: ULTIMO.caja } } } : url.endsWith("/EUSKOOS/ultimo.json") ? ULTIMO : null) };
  const pasos = [{ nombre: "Armintza", mar: { lat: 43.47, lon: -2.90 } }, { nombre: "Bakio", mar: { lat: 43.47, lon: -2.82 } }, { nombre: "Getaria", mar: { lat: 43.32, lon: -2.20 } }];
  const ultimos = await cargarRadar(io, pasos.map((p) => p.mar));
  assert.equal(ultimos.length, 1);
  const tramoBase = { de: "", a: "", sale: "09:00", llega: "09:20", llega_rango: ["09:15", "09:25"], mn: 3, rumbo_texto: "E", avisos: [], seguridad: "ok" };
  const p = { pasos, tramos: [{ ...tramoBase, de: "Armintza", a: "Bakio" }, { ...tramoBase, de: "Bakio", a: "Getaria" }] };
  // Los dos tramos tocan Bakio, junto a la celda (43.48, -2.81).
  const inst = radarEnTramos(p, ultimos, AHORA);
  assert.deepEqual(inst, ["AZTI; Ifremer", "AZTI; Ifremer"]);
  assert.equal(p.tramos[0].corriente_radar.texto, "corriente medida hace 4 h: 0,2 nudos hacia el E (radar HF)");
  assert.equal(p.tramos[0].corriente_radar.hacia_grados, 90);
  const txt = textoTramos(p);
  assert.match(txt, /〰 corriente medida hace 4 h: 0,2 nudos hacia el E \(radar HF\)\./);
  // Sin datos de radar: el tramo queda igual.
  const p2 = { pasos, tramos: [{ ...tramoBase }] };
  assert.deepEqual(radarEnTramos(p2, [], AHORA), []);
  assert.equal(p2.tramos[0].corriente_radar, undefined);
  assert.doesNotMatch(textoTramos(p2), /radar/);
  assert.deepEqual(await cargarRadar({}, pasos), [], "sin io.externo, nada");
  assert.deepEqual(await cargarRadar({ externo: async () => null }, pasos), [], "sin índice, nada");
});

test("planificador: el pie «Previsión: …» lleva la atribución solo si se usó el radar", () => {
  const p = { salida: "2026-12-08T09:00", llegada: "2026-12-08T10:00", llegada_rango: ["09:55", "10:05"], mn: 6, horas: 1, horas_parado: 0, pasos: [{ nombre: "Armintza" }, { nombre: "Bakio" }], tramos: [], seguridad: "ok" };
  const base = { origen: { nombre: "Armintza" }, destino: { nombre: "Bakio" }, velocidad: 11, ida: p, vuelta: null, resumen: [], llamadas_meteo: 2 };
  const pie = (r) => textoRuta(r).split("\n").find((l) => l.startsWith("Previsión:"));
  assert.doesNotMatch(pie(base), /radar|10\.48670/);
  assert.match(pie({ ...base, radar_atribucion: R.atribucionRadar(["AZTI; Ifremer"]) }), /corrientes medidas por radares HF \(AZTI; Ifremer\): Generated using E\.U\. Copernicus Marine Service Information \(DOI 10\.48670\/moi-00041\)/);
});

// Fichero diario inventado (formato de descargar-radar-hf.py).
const DIA = {
  red: "EUSKOOS", caja: [43.3, 44.6, -3.2, -1.2], lat: [43.45, 43.5], lon: [-2.85, -2.8],
  horas: ["2026-12-08T08:00Z", "2026-12-08T09:00Z", "2026-12-08T13:00Z"],
  datos: [[0, 0, 0, 0, 20], [1, 1, 1, 30, 0], [2, 0, 0, -40, 0]],
};

test("matriz: medida más cercana en el tiempo, a ± 3 h y ≤ 6 km", () => {
  const p = { lat: 43.46, lon: -2.84 };
  const c = R.corrienteEnMomento([DIA], p, Date.parse("2026-12-08T08:20:00Z"));
  assert.equal(c.hora, "2026-12-08T08:00Z", "la de las 08:00 está más cerca en el tiempo");
  assert.equal(c.hacia, "N");
  assert.equal(c.edad_h, 0.3);
  const d = R.corrienteEnMomento([DIA], p, Date.parse("2026-12-08T12:00:00Z"));
  assert.equal(d.hora, "2026-12-08T13:00Z");
  assert.equal(d.edad_h, -1, "medida después del momento");
  assert.equal(d.hacia_grados, 270);
  assert.equal(R.corrienteEnMomento([DIA], p, Date.parse("2026-12-08T20:00:00Z")), null, "a más de 3 h");
  assert.equal(R.corrienteEnMomento([DIA], { lat: 43.6, lon: -2.84 }, Date.parse("2026-12-08T08:00:00Z")), null, "a más de 6 km");
  assert.deepEqual(R.diasUtcDe(Date.parse("2026-12-08T01:00:00Z")), ["2026-12-07", "2026-12-08"]);
  assert.deepEqual(R.diasUtcDe(Date.parse("2026-12-08T12:00:00Z")), ["2026-12-08"]);
});

test("matriz: construirFila mete corriente_radar en el momento; dentro de la red sin dato, en faltan", () => {
  const m = { clave: "cap:x", tipo: "captura", fecha: "2026-12-08", hora: "09:20", lat: 43.46, lon: -2.84, region: "cantabrico", modalidad: "embarcacion", especie: "lubina", que: {} };
  // 09:20 en Madrid = 08:20 UTC.
  const f = construirFila(m, { serie: null, datos: null, extras: { radarDias: [DIA] }, hoy: "2026-12-09" });
  assert.deepEqual(f.datos.momento.corriente_radar, { kn: +(0.2 * R.KN_POR_MS).toFixed(2), hacia_grados: 0, edad_h: 0.3 });
  assert.ok(!f.datos.faltan.includes("corriente_radar"));
  const lejos = construirFila({ ...m, lat: 43.7, lon: -2.0 }, { serie: null, datos: null, extras: { radarDias: [DIA] }, hoy: "2026-12-09" });
  assert.equal(lejos.datos.momento.corriente_radar, undefined);
  assert.ok(lejos.datos.faltan.includes("corriente_radar"));
  const fuera = construirFila({ ...m, lat: 36.5, lon: -6.3 }, { serie: null, datos: null, extras: {}, hoy: "2026-12-09" });
  assert.equal(fuera.datos.momento.corriente_radar, undefined);
  assert.ok(!fuera.datos.faltan.includes("corriente_radar"), "fuera de toda red no «falta»: no aplica");
});

test("limpieza: borra una ventana de días pasados los 45, nunca los recientes", () => {
  const r = rutasViejas("2026-12-08", { redes: ["EUSKOOS"], dias: 45, ventana: 3 });
  assert.deepEqual(r, ["corrientes-radar/EUSKOOS/2026-10-23.json", "corrientes-radar/EUSKOOS/2026-10-22.json", "corrientes-radar/EUSKOOS/2026-10-21.json"]);
  const todas = rutasViejas("2026-12-08");
  assert.equal(todas.length, REDES.length * 10);
  assert.ok(todas.every((x) => x.slice(-15, -5) <= "2026-10-23"), "nada de los últimos 45 días");
});

test("las redes del robot (Python) y de la limpieza coinciden", () => {
  const py = leer("scripts/fuentes/descargar-radar-hf.py");
  const lista = JSON.parse(py.match(/^REDES = (\[.*\])$/m)[1].replace(/'/g, '"'));
  assert.deepEqual(lista, REDES);
});

test("workflow: sin IA, sin pull_request, programado solo con FUENTES_GRATUITAS y respeta la pausa", () => {
  const yml = leer(".github/workflows/corrientes-radar.yml").replace(/^\s*#.*$/gm, "");
  assert.doesNotMatch(yml, /pull_request/);
  assert.doesNotMatch(yml, /ANTHROPIC|claude -p|OPEN_METEO/);
  assert.match(yml, /vars\.AUTOMATION_PAUSED != 'true'/);
  assert.match(yml, /github\.event_name == 'schedule' && vars\.FUENTES_GRATUITAS == 'true'/);
  assert.match(yml, /requirements-radar\.txt/);
  assert.match(leer("scripts/fuentes/requirements-radar.txt"), /^netCDF4==\d+\.\d+\.\d+$/m);
  // Solo la copia de Copernicus (licencia CMEMS), nunca las de uso no comercial.
  const py = leer("scripts/fuentes/descargar-radar-hf.py").replace(/^\s*#.*$/gm, "");
  assert.match(py, /s3\.waw3-1\.cloudferro\.com\/mdl-native-03/);
  const codigo = py.split('"""')[2];
  assert.doesNotMatch(codigo, /hfrnode|emodnet/i);
});

// 2026-12-14: el schedule de corrientes-radar.yml salía 1-2 veces al día y el
// vigía (14 h) se ponía en rojo. Lo lanza prevision-precalculada.yml (pg_cron
// cada 30 min) cuando indice.json tiene 5 h 45 min o más.
import { decidirLanzamiento, LANZAR_HORAS, ESPERA_MIN } from "../scripts/fuentes/lanzar-radar-hf.mjs";
import { CAMPOS } from "../scripts/vigia/frescura-campos.mjs";

test("lanzar el radar HF: por edad, sin repetir mientras hay una ejecución reciente", () => {
  const ahora = Date.parse("2026-12-14T10:00:00Z");
  const hace = (h) => new Date(ahora - h * 3600e3).toISOString();
  assert.equal(LANZAR_HORAS, 5.75);
  assert.equal(ESPERA_MIN, 90);
  assert.equal(decidirLanzamiento({ lastModified: hace(3), ahora }).lanzar, false);
  assert.equal(decidirLanzamiento({ lastModified: hace(6), ahora }).lanzar, true);
  assert.equal(decidirLanzamiento({ lastModified: null, ahora }).lanzar, true, "sin fecha: lanzar");
  const enCurso = decidirLanzamiento({ lastModified: hace(7), ahora, runs: [{ created_at: hace(0.5), status: "in_progress" }] });
  assert.equal(enCurso.lanzar, false);
  assert.match(enCurso.motivo, /menos de 90 min/);
  assert.equal(decidirLanzamiento({ lastModified: hace(7), ahora, runs: [{ created_at: hace(2), status: "completed" }] }).lanzar, true);
  // Umbral de lanzamiento + espera entre intentos + la pasada (~2 min) caben
  // holgados en las 14 h del vigía.
  assert.ok(LANZAR_HORAS + ESPERA_MIN / 60 + 0.5 < CAMPOS.find((c) => c.id === "corrientes_radar_hf").max_horas);
});

test("prevision-precalculada.yml lanza corrientes-radar.yml con el GITHUB_TOKEN, sin tumbar la previsión", () => {
  const y = readFileSync(new URL("../.github/workflows/prevision-precalculada.yml", import.meta.url), "utf8");
  assert.match(y, /actions: write/);
  const paso = y.slice(y.indexOf("name: Radar HF"));
  assert.match(paso, /continue-on-error: true/);
  assert.match(paso, /!cancelled\(\)/);
  assert.match(paso, /GH_TOKEN: \$\{\{ github\.token \}\}/);
  assert.match(paso, /lanzar-radar-hf\.mjs/);
  const r = readFileSync(new URL("../.github/workflows/corrientes-radar.yml", import.meta.url), "utf8");
  assert.match(r, /workflow_dispatch:/);
});
