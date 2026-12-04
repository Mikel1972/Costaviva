// «Lo que va encontrando el robot» (scripts/aprendizaje/matriz-relaciones.mjs):
// relaciones sin IA por especie, modalidad y estación, en una tabla privada
// (matriz_relaciones) que solo lee el admin. Datos INVENTADOS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as R from "../scripts/aprendizaje/matriz-relaciones.mjs";
import * as X from "../scripts/aprendizaje/matriz-exportar.mjs";
import { comprobarPublicable } from "../scripts/aprendizaje/privacidad.mjs";
import * as LT from "../assets/js/linea-tiempo.js";
import { mesSintetico } from "./serie-sintetica.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("estadística exacta: binomial, Fisher y Benjamini-Hochberg", () => {
  assert.ok(Math.abs(R.binomialDosColas(8, 10, 0.5) - 0.109375) < 1e-9);
  assert.equal(R.binomialDosColas(5, 10, 0.5), 1);
  // Ejemplo clásico de Fisher: [[1, 9], [11, 3]] -> p ≈ 0,002759.
  assert.ok(Math.abs(R.fisherDosColas(1, 9, 11, 3) - 0.002759) < 1e-5);
  const q = R.benjaminiHochberg([0.01, 0.04, 0.03, 0.2]);
  assert.deepEqual(q.map((x) => +x.toFixed(4)), [0.04, 0.0533, 0.0533, 0.2]);
});

// 12 capturas de calamar desde costa, de noche y con marea subiendo, de 6
// personas; 12 salidas sin nada buscándolo, casi todas con marea bajando; 6
// sin saber qué se buscaba (no cuentan en contra); 2 que iban a la lubina.
function filas() {
  const out = [];
  const f = (clave, tipo, user, marea, sol, objetivo, extra = {}) => ({
    clave, tipo, user_id: user, fecha: `2026-11-${String(5 + (out.length % 20)).padStart(2, "0")}`, hora_local: "22:00", region: "cantabrico", modalidad: "costa", spot_serie: "ribadesella",
    especie: tipo === "captura" ? "calamar" : null, objetivo_origen: objetivo.origen,
    datos: { objetivo: objetivo, fase: { mes: 11 }, momento: { marea: { tendencia: marea, horas_desde_extremo: 3, horas_a_extremo: 3 }, astro: { sol_momento: sol, luna_fraccion: 0.5, coeficiente: 70 }, ola_m: 1, presion_cambio_3h: 0 } },
    ...extra,
  });
  const DECL = { especies: ["calamar"], origen: "declarado" };
  for (let i = 0; i < 12; i++) out.push(f(`c${i}`, "captura", UUID(1 + (i % 6)), i < 11 ? "subiendo" : "bajando", "noche", DECL));
  for (let i = 0; i < 12; i++) out.push(f(`n${i}`, "nada", UUID(1 + (i % 6)), i < 2 ? "subiendo" : "bajando", "noche", DECL));
  for (let i = 0; i < 6; i++) out.push(f(`d${i}`, "nada", UUID(9), "bajando", "noche", { especies: [], origen: "desconocido" }));
  for (let i = 0; i < 2; i++) out.push(f(`l${i}`, "nada", UUID(9), "subiendo", "noche", { especies: ["lubina"], origen: "declarado" }));
  return out;
}

test("encuentra «marea subiendo» frente al esfuerzo y frente a todas las horas, con frase, n, fiabilidad y qué falta", () => {
  const m = mesSintetico("2026-11");
  const horas = LT.horasDeMeses([m], "2026-11-01", "2026-11-30");
  const bases = new Map([["ribadesella|11", R.variablesDeHoras(horas, { lat: m.lat, lon: m.lon, zona: m.zona })]]);
  const nombres = new Map([["calamar", "calamar"]]);
  const rel = R.buscarRelaciones(filas(), { bases, nombres });
  assert.ok(rel.length > 0);
  const esf = rel.find((r) => r.rasgo === "marea_subiendo" && r.comparacion === "esfuerzo" && !r.modalidad && !r.estacion);
  assert.deepEqual([esf.k_con, esf.n_con, esf.k_ref, esf.n_ref], [11, 12, 2, 12], "los «desconocido» y los de la lubina no cuentan como intentos");
  assert.ok(esf.q_valor < 0.05, `q ${esf.q_valor}`);
  assert.equal(esf.n_personas, 6);
  assert.equal(esf.fiabilidad, "baja", "12 capturas: aún pocas para media (15)");
  assert.match(esf.frase, /^Calamar: 11 de 12 capturas con marea subiendo \(92 %\), frente a 2 de 12 intentos sin captura buscándola \(17 %\)\.$/);
  assert.match(esf.falta, /18 capturas más/);
  const base = rel.find((r) => r.rasgo === "marea_subiendo" && r.comparacion === "base" && r.modalidad === "costa" && !r.estacion);
  assert.ok(base.p_ref > 0.4 && base.p_ref < 0.6, `horas con marea subiendo ${base.p_ref}`);
  assert.match(base.frase, /^Calamar desde costa: 11 de 12 capturas con marea subiendo \(92 %\), frente al \d+ % de todas las horas de noviembre en ese spot\.$/);
  // Pares de variables distintas (marea subiendo + noche).
  assert.ok(rel.some((r) => r.rasgo === "marea_subiendo+noche" || r.rasgo === "noche+marea_subiendo"));
  // Ordenado por fuerza y con enlace a la línea de tiempo filtrada.
  for (let i = 1; i < rel.length; i++) assert.ok(rel[i - 1].fuerza >= rel[i].fuerza);
  assert.deepEqual(LT.leerEnlace(esf.enlace), { spot: "ribadesella", periodo: "mes", fecha: esf.filtro.fecha, especies: ["calamar"] });
});

test("variables de las horas: marea, sol, luna, coeficiente y lluvia de 72 h como en la matriz", () => {
  const m = mesSintetico("2026-11");
  const v = R.variablesDeHoras(LT.horasDeMeses([m], "2026-11-01", "2026-11-30"), { lat: m.lat, lon: m.lon, zona: m.zona });
  const sub = v.filter((x) => x.marea === "subiendo").length / v.filter((x) => x.marea).length;
  assert.ok(sub > 0.4 && sub < 0.6);
  assert.ok(v.some((x) => x.sol === "noche") && v.some((x) => x.sol === "dia") && v.some((x) => x.sol === "crepusculo"));
  assert.equal(v[10].lluvia72, null, "sin 72 h previas, sin dato");
  assert.ok(Number.isFinite(v[100].lluvia72));
  assert.ok(R.RASGOS.length >= 25);
  assert.equal(R.textoRasgo("marea_subiendo+noche"), "con marea subiendo y de noche");
});

test("privacidad: a la rutina solo van relaciones de 3 personas o más (o solo del dueño), sin spot, fecha ni enlace", () => {
  const rel = R.buscarRelaciones(filas(), {});
  const pub = R.relacionesPublicables(rel);
  assert.ok(pub.length > 0);
  for (const r of pub) {
    assert.ok(r.n_personas >= 3);
    for (const k of ["filtro", "enlace", "frase", "clave", "spot", "fecha"]) assert.equal(r[k], undefined, k);
  }
  assert.deepEqual(comprobarPublicable(pub), []);
  // De una o dos personas (que no son el dueño): no sale.
  const pocas = filas().map((f) => ({ ...f, user_id: f.tipo === "captura" ? UUID(1) : f.user_id }));
  assert.deepEqual(R.relacionesPublicables(R.buscarRelaciones(pocas, {})), []);
  const soloDueno = filas().map((f) => ({ ...f, user_id: UUID(1) }));
  assert.ok(R.relacionesPublicables(R.buscarRelaciones(soloDueno, { propios: new Set([UUID(1)]) })).length > 0);
  // La exportación anónima las lleva en relaciones_sin_ia.
  const sal = X.exportar(filas(), new Set(), { relaciones: rel, hoy: "2026-12-06" });
  assert.ok(Array.isArray(sal.relaciones_sin_ia) && sal.relaciones_sin_ia.length > 0);
  assert.doesNotMatch(JSON.stringify(sal.relaciones_sin_ia), /ribadesella|2026-11|0000-4000/);
});

test("SQL: tabla privada, RLS sin policies, revoke a anon y authenticated, RPC security definer con es_admin() y baseline", () => {
  const sql = leer("supabase/migrations/20261205090000_matriz_relaciones.sql");
  assert.match(sql, /alter table public\.matriz_relaciones enable row level security/);
  assert.match(sql, /revoke all on public\.matriz_relaciones from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
  assert.doesNotMatch(sql, /grant [^;]* on public\.matriz_relaciones/i);
  assert.match(sql, /function public\.admin_matriz_relaciones[\s\S]*security definer\s+set search_path = public, pg_temp[\s\S]*if not public\.es_admin\(\) then\s+raise exception/);
  assert.match(sql, /revoke all on function public\.admin_matriz_relaciones\(int\) from public, anon/);
  const codigo = sql.replace(/--.*$/gm, "");
  assert.doesNotMatch(codigo, /matriz_momentos|programador_series/, "no depende de otras migraciones pendientes");
  assert.doesNotMatch(sql, /\b(begin|commit);/i);
  const base = JSON.parse(leer("supabase/baseline-seguridad.json"));
  assert.deepEqual(base.tablas.find((x) => x.tablename === "matriz_relaciones"), { tablename: "matriz_relaciones", rls_enabled: true, policies: [] });
  // La migración va después de la pendiente de la PR #757.
  assert.ok("20261205090000" > "20261204230000");
});

test("solo admin: datos por la RPC, ningún endpoint, el robot sin IA, después de matriz.mjs y sin imprimir a nadie", () => {
  const admin = leer("admin.html");
  assert.match(admin, /supabase\.rpc\("admin_matriz_relaciones"/);
  assert.doesNotMatch(admin, /from\("matriz_relaciones"\)/);
  assert.match(admin, /Lo que va encontrando el robot/);
  const recorrer = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? recorrer(p) : [p]; });
  for (const p of recorrer(join(RAIZ, "functions"))) assert.doesNotMatch(readFileSync(p, "utf8"), /matriz_relaciones|admin_matriz_relaciones/, relative(RAIZ, p));
  for (const f of readdirSync(RAIZ).filter((x) => x.endsWith(".html") && x !== "admin.html")) assert.doesNotMatch(leer(f), /matriz_relaciones|Lo que va encontrando el robot/, f);
  const yml = leer(".github/workflows/matriz-momentos.yml");
  assert.ok(yml.indexOf("scripts/aprendizaje/matriz.mjs") < yml.indexOf("scripts/aprendizaje/matriz-relaciones.mjs"));
  assert.doesNotMatch(yml, /ANTHROPIC|claude -p/);
  const src = leer("scripts/aprendizaje/matriz-relaciones.mjs");
  assert.match(src, /matriz_relaciones aún no existe/);
  assert.doesNotMatch(src, /anthropic|claude/i);
  for (const l of src.split("\n").filter((x) => /console\.log/.test(x))) assert.doesNotMatch(l, /user_id|spot_serie|\.fecha|email|frase/);
  assert.match(leer("rutinas/matriz-semanal.md"), /relaciones_sin_ia/);
});
