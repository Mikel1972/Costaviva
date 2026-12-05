// pg_cron lanza series-spots.yml y matriz-momentos.yml (2026-12-04,
// 20261204230000_programador_series_matriz.sql; trampa 15 de comun). Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../supabase/migrations/", import.meta.url);
const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const MIG = "20261204230000_programador_series_matriz.sql";
const sql = readFileSync(new URL(MIG, DIR), "utf8");
const lista = (texto) => [...texto.match(/if workflow not in \(([\s\S]*?)\) then/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const conFuncion = readdirSync(DIR).filter((f) => f.endsWith(".sql") && readFileSync(new URL(f, DIR), "utf8").includes("create or replace function public.lanzar_workflow_github")).sort();

test("la lista cerrada es la anterior más los dos robots, y sigue sin poder publicar ni migrar", () => {
  const k = conFuncion.indexOf(MIG);
  const anterior = lista(readFileSync(new URL(conFuncion[k - 1], DIR), "utf8"));
  assert.deepEqual(lista(sql), [...anterior, "series-spots.yml", "matriz-momentos.yml"]);
  assert.ok(!/'(aplicar-migraciones|publicar-post-instagram)\.yml'/.test(sql));
  // Las que la redefinen después (20261205100000, predicciones del índice)
  // conservan toda la lista y solo añaden.
  for (const f of conFuncion.slice(k + 1)) {
    const l = lista(readFileSync(new URL(f, DIR), "utf8"));
    assert.deepEqual(l.slice(0, lista(sql).length), lista(sql), f);
    assert.ok(!l.some((w) => /^(aplicar-migraciones|publicar-post-instagram)\.yml$/.test(w)), f);
  }
});

test("todo lo que pg_cron lanza por lanzar_workflow_github está en la lista", () => {
  const permitidos = new Set(lista(readFileSync(new URL(conFuncion.at(-1), DIR), "utf8")));
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(".sql"))) {
    for (const m of readFileSync(new URL(f, DIR), "utf8").matchAll(/lanzar_workflow_github\('([^']+)'\)/g)) assert.ok(permitidos.has(m[1]), `${f}: ${m[1]}`);
  }
});

test("misma clave de Vault, sin secretos nuevos, y los permisos de siempre (D9-D10)", () => {
  assert.match(sql, /where name = 'github_lanzar_workflows'/);
  assert.equal((sql.match(/vault\./g) || []).length, 1);
  assert.doesNotMatch(sql, /vault\.create_secret|ghp_|github_pat_/);
  assert.match(sql, /security definer\nset search_path = ''/);
  assert.match(sql, /revoke all on function public\.lanzar_workflow_github\(text\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.lanzar_workflow_github\(text\) to service_role;/);
  assert.doesNotMatch(sql, /create table|create policy|alter table/i, "sin tablas ni policies: el baseline no cambia");
});

test("horas: series a las 01:03, matriz dos horas después, sin pisar a otro trabajo de pg_cron", () => {
  assert.match(sql, /cron\.schedule\('lanzar-series-spots', '3 1 \* \* \*', \$\$select public\.lanzar_workflow_github\('series-spots\.yml'\)\$\$\);/);
  assert.match(sql, /cron\.schedule\('lanzar-matriz-momentos', '3 3 \* \* \*', \$\$select public\.lanzar_workflow_github\('matriz-momentos\.yml'\)\$\$\);/);
  // Ningún otro trabajo de pg_cron sale en el minuto 3.
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(".sql") && x !== MIG)) {
    for (const m of readFileSync(new URL(f, DIR), "utf8").matchAll(/cron\.schedule\('[^']+', '([^']+)'/g)) {
      assert.ok(!m[1].split(" ")[0].split(",").includes("3"), `${f}: ${m[1]}`);
    }
  }
});

test("los workflows: schedule de respaldo que no repite si pg_cron ya los lanzó hoy", () => {
  for (const [f, cron] of [["series-spots.yml", "37 3 * * *"], ["matriz-momentos.yml", "23 5 * * *"]]) {
    const yml = leer(`.github/workflows/${f}`);
    assert.ok(yml.includes(`- cron: "${cron}" # respaldo`), f);
    assert.match(yml, /workflow_dispatch:/, f);
    assert.match(yml, /actions: read/, f);
    assert.ok(yml.includes(`actions/workflows/${f}/runs?event=workflow_dispatch&created=%3E%3D$desde`), f);
    assert.match(yml, /desde=\$\(date -u \+%Y-%m-%dT00:00:00Z\)/, f);
    // Cada paso después de la comprobación respeta el salto.
    const pasos = yml.split(/\n      - /).slice(2);
    for (const p of pasos) assert.match(p, /steps\.ya\.outputs\.saltar != 'true'/, `${f}: ${p.split("\n")[0]}`);
    assert.match(yml, /20261204230000_programador_series_matriz\.sql/, f);
  }
});
