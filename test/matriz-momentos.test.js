// Matriz de momentos (scripts/aprendizaje/matriz.mjs y ventanas.mjs).
// Datos inventados, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../scripts/aprendizaje/matriz.mjs";
import * as V from "../scripts/aprendizaje/ventanas.mjs";
import * as S from "../scripts/series/series.mjs";

const DATOS = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const TABLA = JSON.parse(readFileSync(new URL("../assets/datos/objetivo-tecnica.json", import.meta.url), "utf8"));
const SPOT = { slug: "bakio", lat: 43.43, lon: -2.81 };

// Serie inventada de 2026-10 a 2026-12: temporal (ola 4 m) el 2026-11-10,
// después baja; presión subiendo; marea semidiurna.
function serieInventada() {
  const meses = new Map();
  const time = [];
  for (let t = Date.parse("2026-10-01T00:00:00Z"); t < Date.parse("2027-01-01T00:00:00Z"); t += 3600e3) time.push(new Date(t).toISOString().slice(0, 13) + ":00");
  const dia = (h) => (Date.parse(h + ":00Z") - Date.parse("2026-11-10T00:00:00Z")) / 864e5;
  const ola = time.map((h) => { const d = dia(h); return d >= 0 && d < 1 ? 4 : d > 0 ? Math.max(0.8, 4 - d * 0.3) : 1.2; });
  const mar = { hourly: { time, wave_height: ola, wave_period: time.map(() => 11), wave_direction: time.map(() => 310), swell_wave_height: ola.map((x) => x * 0.9), swell_wave_period: time.map(() => 12), sea_surface_temperature: time.map((h) => 17 - dia(h) * 0.05), sea_level_height_msl: time.map((_, i) => 1.6 * Math.sin((2 * Math.PI * i) / 12.42)), ocean_current_velocity: time.map(() => 0.36), ocean_current_direction: time.map(() => 90) } };
  const atm = { hourly: { time, pressure_msl: time.map((h) => 1010 + dia(h) * 0.5), precipitation: time.map((h) => (dia(h) > -1 && dia(h) < 0 ? 2 : 0)), temperature_2m: time.map(() => 13), wind_speed_10m: time.map(() => 12), wind_direction_10m: time.map(() => 160), wind_gusts_10m: time.map(() => 20), cloud_cover: time.map(() => 10) } };
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", mar, "mar", "marine");
  S.volcarRespuesta(meses, SPOT, "Europe/Madrid", atm, "atm", "historical-forecast");
  S.ponerDia(meses, SPOT, "Europe/Madrid", "2026-11-20", { frente_km: 6, clorofila_nivel: "moderada" });
  return meses;
}

const SALIDA = { id: "s1", user_id: "u1", fecha: "2026-11-20", hora_inicio: "21:00:00", hora_fin: "01:00:00", tipo_salida: "costa", lat: 43.431, lon: -2.809, concluida: true, creado_en: "2026-11-20T08:00:00Z", viento_kmh: 15, oleaje_altura_max: 1.4, presion_valor: 1021, temp_agua: 15, especies_objetivo: null, tecnicas_objetivo: ["Eging"], cebo_objetivo: null };

test("momentos: captura con hora, picada, salida sin nada a mitad, cruce de medianoche", () => {
  const { momentos } = M.momentosDeDiario({
    salidas: [SALIDA, { ...SALIDA, id: "s2", fecha: "2026-11-22", tecnicas_objetivo: null }],
    capturas: [{ id: "c1", salida_id: "s1", especie: "Calamar / chipirón", hora: "22:50:00", talla_cm: 18, tecnica: "Eging" }],
    picadas: [{ id: "p1", salida_id: "s1", hora: "00:30:00" }],
    datos: DATOS, tabla: TABLA, hoy: "2026-12-04",
  });
  const porClave = Object.fromEntries(momentos.map((m) => [m.clave, m]));
  assert.equal(porClave["captura:c1"].especie, "calamar");
  assert.equal(porClave["captura:c1"].objetivo.origen, "deducido");
  assert.deepEqual(porClave["captura:c1"].objetivo.especies, ["calamar", "sepia", "pulpo"]);
  assert.equal(porClave["picada:p1"].fecha, "2026-11-21", "después de medianoche es el día siguiente");
  assert.equal(porClave["nada:s2"].hora, "23:00", "mitad de 21:00 a 01:00");
  assert.equal(porClave["nada:s2"].objetivo.origen, "desconocido");
  assert.equal(porClave["nada:s1"], undefined, "con capturas no hay momento «nada»");
});

test("fuera: oposición a las estadísticas, salidas en curso, futuras y sin lugar", () => {
  const { momentos, descartes } = M.momentosDeDiario({
    salidas: [SALIDA, { ...SALIDA, id: "x", user_id: "op" }, { ...SALIDA, id: "y", concluida: false }, { ...SALIDA, id: "z", fecha: "2027-01-01" }, { ...SALIDA, id: "w", lat: null }],
    excluir: new Set(["op"]), datos: DATOS, tabla: TABLA, hoy: "2026-12-04",
  });
  assert.equal(momentos.length, 1);
  assert.deepEqual(descartes, { excluidos: 1, en_curso: 1, futuro: 1, sin_lugar: 1 });
});

test("observaciones de terceros de CALIBRACION.jsonl", () => {
  const obs = M.momentosObservados([{ fecha: "2026-11-15T10:00:00Z", tipo: "captura_observada", spot: { lat: 43.44, lon: -2.91, region: "cantabrico" }, especie: "calamar", cantidad: 7, momento_utc: "2026-11-14T19:00:00Z/2026-11-14T23:00:00Z" }, { tipo: "otra" }]);
  assert.equal(obs.length, 1);
  assert.equal(obs[0].tipo, "observada");
  assert.equal(obs[0].hora, "22:00");
  assert.equal(obs[0].cantidad, 7);
  assert.equal(obs[0].objetivo.origen, "observado");
});

test("spot de serie: el público más cercano dentro del radio", () => {
  assert.deepEqual(M.spotDeSerie(43.431, -2.809, [SPOT, { slug: "lejos", lat: 36, lon: -6 }]).slug, "bakio");
  assert.equal(M.spotDeSerie(40, 0, [SPOT]), null);
});

test("ventanas configurables: antes, después, tendencias, climatología y días desde el temporal", () => {
  const serie = S.serieDeMeses([...serieInventada().values()]);
  const i = serie.findIndex((h) => h.hora === "2026-11-20T22:00");
  const clima = V.climatologia([serie.filter((h) => h.hora.startsWith("2026-11"))]);
  const c = V.contextoSerie(serie, i, { clima });
  assert.deepEqual(Object.keys(c.antes), ["6h", "24h", "72h", "5d", "10d", "30d"]);
  assert.deepEqual(Object.keys(c.despues), ["6h", "24h", "48h"]);
  assert.equal(c.antes["10d"].ola_max, 4, "el temporal del día 10 entra en la ventana de 10 días");
  assert.ok(c.antes["5d"].ola_max < 4);
  assert.ok(c.antes["72h"].presion_cambio > 0, "presión subiendo");
  // Temporal = ola por encima del p90 de ese spot y mes: la cola del temporal del día 10 (bajando) aún lo pasa unos días.
  assert.ok(c.dias_desde_temporal >= 5 && c.dias_desde_temporal <= 11, String(c.dias_desde_temporal));
  assert.ok(Number.isFinite(c.anomalia.ola_m));
  assert.ok(["subiendo", "bajando"].includes(c.durante.marea.tendencia));
  assert.ok(c.durante.marea.horas_a_pleamar !== null || c.durante.marea.horas_a_bajamar !== null);
  // Otra configuración, otras ventanas (nada fijo a mano).
  const c2 = V.contextoSerie(serie, i, { clima, cfg: { ...V.CONFIG_VENTANAS, ventanas_antes_h: [48], ventanas_despues_h: [12] } });
  assert.deepEqual(Object.keys(c2.antes), ["48h"]);
  assert.deepEqual(Object.keys(c2.despues), ["12h"]);
});

test("fila completa: variables, índice de cada especie, pronóstico contra serie y fase", () => {
  const meses = serieInventada();
  const serie = S.serieDeMeses([...meses.values()]);
  const clima = V.climatologia([serie.filter((h) => h.hora.startsWith("2026-11"))]);
  const { momentos } = M.momentosDeDiario({ salidas: [SALIDA], capturas: [{ id: "c1", salida_id: "s1", especie: "Calamar / chipirón", hora: "22:50:00", talla_cm: 18 }], datos: DATOS, tabla: TABLA, hoy: "2026-12-04" });
  const f = M.construirFila(momentos[0], { serie, fuenteSerie: "spot:bakio", clima, datos: DATOS, hoy: "2026-12-04" });
  assert.equal(f.tipo, "captura");
  assert.equal(f.spot_serie, "bakio");
  assert.equal(f.objetivo_origen, "deducido");
  assert.equal(f.completo, true);
  assert.equal(f.datos.momento.ola_periodo_s, 11);
  assert.equal(f.datos.momento.frentes.frente_km, 6);
  assert.ok(f.datos.momento.astro.luna_fase);
  assert.ok(Number.isFinite(f.datos.momento.astro.coeficiente));
  assert.ok(f.datos.indices.calamar, "índice del calamar");
  assert.ok(Object.keys(f.datos.indices).length > 3, "índice de cada especie de temporada");
  assert.ok(Number.isFinite(f.datos.indices.calamar.p));
  assert.equal(f.datos.prevision.horas_antes, 12);
  assert.equal(f.datos.prevision.error.viento_kmh, 3);
  assert.equal(f.datos.fase.talla_cm, 18);
  assert.equal(f.datos.fase.mes, 11);
  assert.ok(f.datos.faltan.includes("caudal"));
});

test("caudal del río: real donde hay foto, «sin dato» en los vascos, nada si el spot no tiene río", () => {
  const rios = JSON.parse(readFileSync(new URL("../assets/datos/rios.json", import.meta.url), "utf8")).rios;
  const meses = serieInventada();
  const serie = S.serieDeMeses([...meses.values()]);
  const { momentos } = M.momentosDeDiario({ salidas: [SALIDA], capturas: [{ id: "c1", salida_id: "s1", especie: "Lubina", hora: "22:50:00" }], datos: DATOS, tabla: TABLA, hoy: "2026-12-04" });
  const mesesRios = new Map([["2026-11", { dias: { "2026-11-17": { sella: { caudal: 20, umbral_bajo: 10, umbral_alto: 100 } }, "2026-11-20": { sella: { caudal: 120, umbral_bajo: 10, umbral_alto: 100 } } } }]]);
  const extras = { rios: S.riosPorSpot(rios), mesesRios };
  // Sella (caudal real): el momento lleva el número, el nivel y el cambio.
  const f = M.construirFila(momentos[0], { serie, fuenteSerie: "spot:bakio", datos: DATOS, extras: { ...extras, spotRio: "ribadesella" }, hoy: "2026-12-04" });
  assert.equal(f.datos.momento.rio.nombre, "Sella");
  assert.equal(f.datos.momento.rio.caudal_m3s, 120);
  assert.equal(f.datos.momento.rio.nivel, "alto");
  assert.equal(f.datos.momento.rio.cambio_3d_m3s, 100);
  assert.ok(!f.datos.faltan.includes("caudal"));
  // Bakio: río vasco sin aforo real -> sin dato, nunca inventado.
  const v = M.construirFila(momentos[0], { serie, fuenteSerie: "spot:bakio", datos: DATOS, extras, hoy: "2026-12-04" });
  assert.equal(v.datos.momento.rio.nombre, "Estepona (Zarraga)");
  assert.equal(v.datos.momento.rio.caudal_m3s, null);
  assert.equal(v.datos.momento.rio.sin_dato, "sin aforo real");
  assert.ok(v.datos.faltan.includes("caudal"));
  // Spot sin río: no aplica (ni número ni «falta»).
  const n = M.construirFila(momentos[0], { serie, fuenteSerie: "spot:bakio", datos: DATOS, extras: { ...extras, spotRio: "zarautz" }, hoy: "2026-12-04" });
  assert.equal(n.datos.momento.rio, null);
  assert.ok(!n.datos.faltan.includes("caudal"));
  // El caudal no cambia si la fila está completa (solo serie y ventanas).
  assert.equal(f.completo, v.completo);
});

test("sin serie: fila incompleta que se reintenta; vieja de más de 40 días se da por cerrada", () => {
  const { momentos } = M.momentosDeDiario({ salidas: [SALIDA], datos: DATOS, tabla: TABLA, hoy: "2026-12-04" });
  const f = M.construirFila(momentos[0], { serie: null, datos: DATOS, hoy: "2026-12-04" });
  assert.equal(f.completo, false);
  assert.ok(f.datos.faltan.includes("serie"));
  assert.ok(f.datos.momento.astro.sol_momento, "sol y luna siempre (se calculan)");
  assert.equal(M.construirFila(momentos[0], { serie: null, datos: DATOS, hoy: "2027-02-01" }).completo, true);
});

test("pendientes: nuevos, versión vieja e incompletos de ayer; sobrantes y oposiciones", () => {
  const ms = [{ clave: "a", fecha: "2026-11-01" }, { clave: "b", fecha: "2026-11-02" }, { clave: "c", fecha: "2026-11-03" }, { clave: "d", fecha: "2026-11-04" }];
  const ex = [
    { clave: "b", completo: true, version: M.VERSION_MATRIZ, calculado_en: "2026-12-01T00:00:00Z" },
    { clave: "c", completo: false, version: M.VERSION_MATRIZ, calculado_en: "2026-12-01T00:00:00Z" },
    { clave: "d", completo: false, version: M.VERSION_MATRIZ, calculado_en: "2026-12-04T01:00:00Z" },
    { clave: "viejo", completo: true, version: 1, calculado_en: "2026-12-01T00:00:00Z" },
    { clave: "a2", user_id: "op", completo: true, version: 1 },
  ];
  assert.deepEqual(M.pendientes(ms, ex, { hoy: "2026-12-04" }).map((m) => m.clave), ["a", "c"]);
  assert.deepEqual(M.pendientes(ms, [], { hoy: "2026-12-04", max: 2 }).map((m) => m.clave), ["d", "c"]);
  assert.deepEqual(M.sobrantes(ex, [...ms, { clave: "a2" }], new Set(["op"])).sort(), ["a2", "viejo"]);
});

test("turbidez como /prevision: percentil entre las lecturas de 90 días", () => {
  const serie = [];
  for (let d = 0; d < 20; d++) for (let h = 0; h < 24; h++) serie.push({ hora: `2026-11-${String(d + 1).padStart(2, "0")}T${String(h).padStart(2, "0")}:00`, dia: { turbidez_sat: d === 19 ? 0.1 : 0.5 + d / 100 } });
  const t = M.turbidezDelDia(serie, serie.length - 1);
  assert.equal(t.etiqueta, "muy turbia");
  assert.equal(M.turbidezDelDia(serie.slice(0, 24 * 5), 24 * 5 - 1).etiqueta, null, "menos de 14 lecturas: sin etiqueta");
});

test("el robot no imprime nada de usuarios y respeta la tabla sin aplicar", () => {
  const src = readFileSync(new URL("../scripts/aprendizaje/matriz.mjs", import.meta.url), "utf8");
  assert.match(src, /matriz_momentos aún no existe/);
  for (const l of src.split("\n").filter((x) => /console\.log/.test(x))) assert.doesNotMatch(l, /user_id|salida\.id|\.lat|\.lon|email/);
  const yml = readFileSync(new URL("../.github/workflows/matriz-momentos.yml", import.meta.url), "utf8");
  assert.match(yml, /AUTOMATION_PAUSED != 'true'/);
  assert.doesNotMatch(yml, /ANTHROPIC|claude -p/);
  assert.doesNotMatch(yml, /actions\/cache/);
});

test("SQL: tabla solo backend, RLS sin policies y lectura del admin por función", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261204220000_matriz_momentos.sql", import.meta.url), "utf8");
  assert.match(sql, /alter table public\.matriz_momentos enable row level security/);
  assert.match(sql, /revoke all on public\.matriz_momentos from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/);
  assert.match(sql, /if not public\.es_admin\(\) then/);
  assert.match(sql, /security definer\s+set search_path = public, pg_temp/);
  assert.match(sql, /revoke all on function public\.admin_matriz_momentos\(int\) from public, anon/);
  assert.match(sql, /add column if not exists especies_objetivo text\[\]/);
  for (const fk of ["auth.users", "salidas_pesca", "capturas", "picadas_pesca"]) assert.match(sql, new RegExp(`references (public\\.)?${fk.replace(".", "\\.")} \\(id\\) on delete cascade`));
  const base = JSON.parse(readFileSync(new URL("../supabase/baseline-seguridad.json", import.meta.url), "utf8"));
  assert.deepEqual(base.tablas.find((x) => x.tablename === "matriz_momentos"), { tablename: "matriz_momentos", rls_enabled: true, policies: [] });
});

test("la regla de un solo caso del calamar queda retirada (Mikel: un caso no basta)", async () => {
  const { validarPropuesta } = await import("../scripts/aprendizaje/propuestas.mjs");
  const ps = JSON.parse(readFileSync(new URL("../aprendizaje/propuestas.json", import.meta.url), "utf8"));
  const p = ps.find((x) => x.id === "costaviva-calamar-oleaje-fondo-largo");
  assert.equal(p.estado, "retirada");
  assert.equal(p.requiere_si, false);
  assert.equal(p.motivo_retirada, "sustituida por la matriz de momentos: un caso no basta");
  assert.deepEqual(validarPropuesta(p), []);
  assert.ok(validarPropuesta({ ...p, motivo_retirada: undefined }).length);
});

test("horas de la salida para la línea de tiempo (VERSION_MATRIZ 3): cruce de medianoche", () => {
  assert.deepEqual(M.horasSalida(SALIDA), { fecha: "2026-11-20", inicio: "21:00", fin: "01:00", fin_fecha: "2026-11-21" });
  assert.deepEqual(M.horasSalida({ fecha: "2026-11-20", hora_inicio: "07:00:00", hora_fin: "10:30:00" }).fin_fecha, "2026-11-20");
  assert.equal(M.horasSalida({ fecha: "2026-11-20" }), null);
  assert.ok(M.VERSION_MATRIZ >= 3);
});
