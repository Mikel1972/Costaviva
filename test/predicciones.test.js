// test/predicciones.test.js — verificador de aciertos del índice (2026-12-04,
// fase 2 del planificador): qué se guarda, cómo se cruza con lo que pasó y
// que la tabla es privada (solo el admin la lee). Datos INVENTADOS, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { tramos, dentroDe, spotsConActividad, verificar, porcentajes, prediccionDia } from "../scripts/aprendizaje/predicciones.mjs";
import { filasAciertos } from "../assets/js/planificador-vista.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");
const MIG = "supabase/migrations/20261205100000_predicciones_guardadas.sql";

test("tramos: horas seguidas por encima del umbral, con su nota y media", () => {
  const v = tramos({ "06": 50, "07": 66, "08": 70, "09": 55, "21": 61, "22": 64, "23": 63 }, 60);
  assert.deepEqual(v, [{ desde: "07:00", hasta: "09:00", nota: 70, media: 68 }, { desde: "21:00", hasta: "24:00", nota: 64, media: 63 }]);
  assert.equal(dentroDe(v, "07:30"), true);
  assert.equal(dentroDe(v, "09:00"), false);
  assert.equal(dentroDe(v, "23:59"), true);
});

test("spots con actividad: el público más cercano a ≤ 15 km de cada salida, por número de salidas", () => {
  const spots = [{ slug: "a", lat: 43.4, lon: -2.9 }, { slug: "b", lat: 43.3, lon: -2.2 }, { slug: "c", lat: 36.5, lon: -6.3 }];
  const lugares = [{ lat: 43.41, lon: -2.9 }, { lat: 43.31, lon: -2.21 }, { lat: 43.3, lon: -2.2 }, { lat: 40, lon: 0 }];
  assert.deepEqual(spotsConActividad(spots, lugares), ["b", "a"]);
});

test("prediccionDia: solo guarda especies con ventana buena y con la nota del motor", () => {
  const datos = JSON.parse(leer("assets/datos/especies.json"));
  const horas = [];
  for (let h = 0; h < 72; h++) {
    const d = new Date(Date.UTC(2026, 11, 6, 0) + h * 3600e3).toISOString().slice(0, 13);
    horas.push({ hora: `${d}:00`, nivelMar: 1.5 * Math.sin((2 * Math.PI * h) / 12.42), ola: 0.6, olaMarAbierto: 0.6, periodo: 11, tempAgua: 15, viento: 8, vientoDir: 200, presion: 1015, lluvia: 0 });
  }
  const filas = prediccionDia({ datos, punto: { slug: "getaria", lat: 43.305, lon: -2.2017, horasPor: { costa: horas, embarcacion: horas } }, fecha: "2026-12-07" });
  assert.ok(filas.length > 0);
  for (const f of filas) {
    assert.equal(f.fecha, "2026-12-07");
    assert.ok(f.ventanas.length > 0 && f.ventanas.every((v) => v.nota >= 60));
    assert.equal(Object.keys(f.horas).length, 24);
    assert.ok(["costa", "embarcacion"].includes(f.modalidad));
  }
});

test("verificar: acierto, captura fuera de ventana, intento sin captura en ventana buena y sin dato", () => {
  const spots = [{ slug: "getaria", lat: 43.305, lon: -2.2017 }, { slug: "bakio", lat: 43.43, lon: -2.81 }];
  const pred = (spot, especie, ventanas, modalidad = "costa") => ({ fecha: "2026-12-07", spot, modalidad, especie, horas: {}, ventanas, nota_max: 70 });
  const predicciones = [
    pred("getaria", "calamar", [{ desde: "18:00", hasta: "22:00", nota: 75 }]),
    pred("getaria", "lubina", [{ desde: "06:00", hasta: "08:00", nota: 70 }]),
    pred("bakio", "calamar", [{ desde: "18:00", hasta: "22:00", nota: 75 }]),
  ];
  const salida = { id: "s1", hora_inicio: "17:30", hora_fin: "23:00" };
  const base = { lat: 43.31, lon: -2.2, fecha: "2026-12-07", modalidad: "costa", salida, salida_id: "s1", objetivo: { origen: "declarado", especies: ["calamar", "lubina"] } };
  const momentos = [
    { ...base, tipo: "captura", hora: "20:10", especie: "calamar", cantidad: 1 },
    { ...base, tipo: "captura", hora: "23:30", especie: "calamar", cantidad: 1 },
    { ...base, tipo: "captura", hora: "12:00", especie: "sargo", cantidad: 1 },
    { ...base, tipo: "captura", hora: "12:00", especie: "sargo", cantidad: 1, hora_estimada: true },
    // Otro día: no cuenta.
    { ...base, fecha: "2026-11-01", tipo: "captura", hora: "20:00", especie: "calamar" },
  ];
  const v = verificar({ predicciones, momentos, spots, fechas: ["2026-12-07"] });
  const de = (s, e) => [...v.filas, ...v.nuevas].find((f) => f.spot === s && f.especie === e);
  assert.equal(de("getaria", "calamar").resultado.aciertos, 1);
  assert.equal(de("getaria", "calamar").resultado.fallos_fuera, 1);
  assert.equal(de("getaria", "calamar").resultado.estado, "mixto");
  // Buscaba lubina, su ventana (06-08) no solapa la salida (17:30-23): no es fallo.
  assert.equal(de("getaria", "lubina").resultado.estado, "sin_dato");
  // Sargo sin predicción: fila sin ventanas y fallo (el índice no lo vio).
  assert.equal(de("getaria", "sargo").resultado.estado, "fallo");
  assert.equal(de("getaria", "sargo").resultado.eventos.length, 1, "la captura sin hora no se cuenta");
  assert.equal(de("bakio", "calamar").resultado.estado, "sin_dato", "nadie fue a Bakio");
  // Intento: buscaba calamar en ventana buena y no salió ninguno.
  const sinNada = verificar({ predicciones, momentos: [{ ...base, tipo: "nada", hora: "20:00", especie: null }], spots, fechas: ["2026-12-07"] });
  const f = sinNada.filas.find((x) => x.spot === "getaria" && x.especie === "calamar");
  assert.equal(f.resultado.fallos_vacia, 1);
  assert.equal(f.resultado.estado, "fallo");
  // «desconocido»: un rato sin nada no es un fallo de ninguna especie.
  const desc = verificar({ predicciones, momentos: [{ ...base, objetivo: { origen: "desconocido", especies: [] }, tipo: "nada", hora: "20:00" }], spots, fechas: ["2026-12-07"] });
  assert.equal(desc.filas.find((x) => x.especie === "calamar" && x.spot === "getaria").resultado.estado, "sin_dato");
  // Sin datos personales en el resultado.
  assert.doesNotMatch(JSON.stringify([...v.filas, ...v.nuevas]), /user_id|s1|43\.31/);
  const pct = porcentajes([...v.filas, ...v.nuevas]);
  assert.deepEqual(pct.find((x) => x.especie === "calamar"), { especie: "calamar", modalidad: "costa", aciertos: 1, fallos: 1, pct: 50 });
  assert.deepEqual(filasAciertos([{ especie: "calamar", modalidad: "costa", aciertos: 3, fallos: 1 }], { calamar: "Calamar" })[0], { especie: "Calamar", modalidad: "costa", aciertos: 3, fallos: 1, pct: 75, n: 4 });
});

test("SQL: tabla privada (RLS sin policies, revoke), lectura del admin con es_admin() y pg_cron", () => {
  const sql = leer(MIG);
  assert.match(sql, /create table if not exists public\.predicciones_guardadas/);
  assert.match(sql, /alter table public\.predicciones_guardadas enable row level security/);
  assert.match(sql, /revoke all on public\.predicciones_guardadas from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create policy|grant [^;]* on public\.predicciones_guardadas/i);
  assert.doesNotMatch(sql, /user_id/, "sin user_id");
  assert.match(sql, /function public\.admin_aciertos_indice[\s\S]*security definer\s+set search_path = public, pg_temp[\s\S]*if not public\.es_admin\(\) then\s+raise exception/);
  assert.match(sql, /revoke all on function public\.admin_aciertos_indice\(int\) from public, anon/);
  assert.match(sql, /'predicciones-indice\.yml'\) then/);
  assert.match(sql, /cron\.schedule\('lanzar-predicciones-indice', '41 17 \* \* \*'/);
  assert.doesNotMatch(sql, /\bbegin;|\bcommit;/i);
  const base = JSON.parse(leer("supabase/baseline-seguridad.json"));
  assert.deepEqual(base.tablas.find((x) => x.tablename === "predicciones_guardadas"), { tablename: "predicciones_guardadas", rls_enabled: true, policies: [] });
  assert.match(leer(".github/scripts/pruebas-rls/config.sql"), /public\.predicciones_guardadas/);
});

test("solo el admin: admin.html usa la RPC, ningún endpoint ni otra página toca la tabla", () => {
  const admin = leer("admin.html");
  assert.match(leer("assets/js/planificador-vista.js"), /supabase\.rpc\("admin_aciertos_indice"/);
  assert.doesNotMatch(admin + leer("assets/js/planificador-vista.js"), /from\("predicciones_guardadas"\)/);
  assert.match(admin, /id="aciertos">🎯 Aciertos del índice/);
  const recorrer = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? recorrer(p) : [p]; });
  for (const p of recorrer(join(RAIZ, "functions"))) assert.doesNotMatch(readFileSync(p, "utf8"), /predicciones_guardadas|admin_aciertos_indice/, relative(RAIZ, p));
  for (const f of readdirSync(RAIZ).filter((x) => x.endsWith(".html") && x !== "admin.html")) assert.doesNotMatch(leer(f), /predicciones_guardadas|Aciertos del índice/, f);
});

test("robot: sin IA, solo recuentos, sin tabla termina en verde, y el workflow con pausa, main y respaldo", () => {
  const src = leer("scripts/aprendizaje/predicciones.mjs");
  assert.match(src, /predicciones_guardadas aún no existe/);
  assert.doesNotMatch(src, /anthropic|claude-[0-9]/i);
  for (const m of src.matchAll(/console\.log\(([^;]+)\);/g)) assert.doesNotMatch(m[1], /user_id|email|\.lat|\.lon/, m[1]);
  const yml = leer(".github/workflows/predicciones-indice.yml");
  assert.match(yml, /vars\.AUTOMATION_PAUSED != 'true' && github\.ref == 'refs\/heads\/main'/);
  assert.ok(yml.includes('- cron: "7 19 * * *" # respaldo'));
  assert.match(yml, /actions\/workflows\/predicciones-indice\.yml\/runs\?event=workflow_dispatch/);
  assert.doesNotMatch(yml, /actions\/cache/);
  assert.doesNotMatch(yml, /ANTHROPIC/);
});
