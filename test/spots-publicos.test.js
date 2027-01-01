// test/spots-publicos.test.js — ubicaciones públicas de los demás sin dueño y
// aproximadas (2027-01-01, Mikel: «Sí. Si son públicos»). La tabla solo da
// las propias; las ajenas públicas, ubicaciones_publicas_otros() sin user_id y
// con lat/lon a 2 decimales. En el navegador: test/navegador/tabla.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const MIGRACION = "supabase/migrations/20270101210000_spots_publicos_aproximados.sql";

test("migración: la tabla solo da las mías; la RPC, sin user_id, redondeada y solo para authenticated", () => {
  const sql = leer(MIGRACION);
  assert.match(sql, /drop policy if exists "ver mis ubicaciones o las públicas" on public\.spots_usuario;/);
  assert.match(sql, /create policy "ver solo mis ubicaciones"\s+on public\.spots_usuario for select\s+to authenticated\s+using \(auth\.uid\(\) = user_id\);/);
  const f = sql.slice(sql.indexOf("create or replace function public.ubicaciones_publicas_otros()"));
  const firma = f.slice(0, f.search(/\nas \$\$/));
  assert.match(firma, /returns table \(id uuid, nombre text, tipo text, pais text, ccaa text, lat double precision, lon double precision\)/);
  assert.doesNotMatch(firma, /user_id/);
  assert.match(firma, /security definer/);
  assert.match(firma, /set search_path = ''/);
  const cuerpo = f.slice(f.indexOf("$$") + 2, f.indexOf("$$", f.indexOf("$$") + 2));
  const columnas = cuerpo.slice(cuerpo.indexOf("select") + 6, cuerpo.indexOf("from"));
  assert.doesNotMatch(columnas, /user_id|creado_en|\*/, "nada del dueño en lo que devuelve");
  assert.match(columnas, /round\(su\.lat::numeric, 2\)/);
  assert.match(columnas, /round\(su\.lon::numeric, 2\)/);
  assert.match(cuerpo, /auth\.uid\(\) is not null/);
  assert.match(cuerpo, /su\.publica = true/);
  assert.match(cuerpo, /su\.user_id <> auth\.uid\(\)/);
  assert.match(sql, /revoke all on function public\.ubicaciones_publicas_otros\(\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.ubicaciones_publicas_otros\(\) to authenticated;/);
});

test("baseline: policy de solo las mías y la función sin anon", () => {
  const base = JSON.parse(leer("supabase/baseline-seguridad.json"));
  const r = base.tablas.find((t) => t.tablename === "spots_usuario").policies.filter((p) => p.cmd === "r");
  assert.deepEqual(r, [{ name: "ver solo mis ubicaciones", cmd: "r", roles: ["authenticated"], using: "(auth.uid() = user_id)", check: null }]);
  assert.deepEqual(base.funciones.find((f) => f.firma === "ubicaciones_publicas_otros()"), { firma: "ubicaciones_publicas_otros()", search_path: 'search_path=""', anon: false, authenticated: true });
  assert.ok(base.migraciones.includes("20270101210000"));
});

test("las páginas piden la tabla solo con mi user_id y las ajenas por la RPC", () => {
  for (const f of ["index.html", "diario.html", "assets/js/tabla-vista.js"]) {
    const s = leer(f);
    const lecturas = [...s.matchAll(/from\("spots_usuario"\)\.select\([^)]*\)([^,;\n]*)/g)];
    assert.ok(lecturas.length >= 1, `${f}: lee la tabla`);
    for (const m of lecturas) assert.match(m[1], /^\.eq\("user_id"/, `${f}: select de spots_usuario sin filtrar por mi user_id`);
    assert.match(s, /rpc\("ubicaciones_publicas_otros"\)/, `${f}: las públicas de los demás, por la RPC`);
  }
});
