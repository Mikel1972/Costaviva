// Arreglos de la auditoría de seguridad del 2026-11-30 que viven en SQL y
// en grupos.html: comprobaciones estáticas (sin base de datos).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const mig = (n) => leer(`supabase/migrations/${n}`);
const baseline = JSON.parse(leer("supabase/baseline-seguridad.json"));
const tabla = (n) => baseline.tablas.find((t) => t.tablename === n);

test("miembros_grupo: UPDATE solo en las columnas que cambia grupos.html", () => {
  const sql = mig("20261130100000_miembros_grupo_update_columnas.sql");
  assert.match(sql, /revoke update on public\.miembros_grupo from authenticated, anon;/);
  const concedidas = sql.match(/grant update \(([\s\S]*?)\) on public\.miembros_grupo to authenticated/)[1]
    .split(",").map((c) => c.trim()).sort();
  const html = leer("grupos.html");
  const usadas = [...new Set([...html.matchAll(/data-campo="([a-z_]+)"/g)].map((m) => m[1]))].sort();
  assert.deepEqual(concedidas, usadas);
  assert.doesNotMatch(concedidas.join(","), /grupo_id|user_id/);
  for (const p of ["cada usuario actualiza solo sus salidas", "editar solo mis ubicaciones"]) {
    assert.match(sql, new RegExp(`create policy "${p}"[\\s\\S]*?with check \\(auth\\.uid\\(\\) = user_id\\);`));
  }
});

test("invitaciones de grupo: las crea el servidor (RPC) y el cliente ya no inserta", () => {
  const sql = mig("20261130140000_invitaciones_grupo_rpc.sql");
  assert.match(sql, /function public\.crear_invitacion_grupo\(p_grupo_id uuid\)/);
  assert.match(sql, /security definer\s+set search_path = public, extensions/);
  assert.match(sql, /es_miembro_de\(p_grupo_id\)/);
  assert.match(sql, /gen_random_bytes/);
  assert.match(sql, /now\(\) \+ interval '7 days'/);
  assert.match(sql, /drop policy if exists "un miembro del grupo genera invitaciones"/);
  assert.ok(!tabla("invitaciones_grupo").policies.some((p) => p.cmd === "a"));
  const html = leer("grupos.html");
  assert.match(html, /rpc\("crear_invitacion_grupo", \{ p_grupo_id: grupoId \}\)/);
  // El insert de antes solo queda como respaldo si la RPC aún no existe.
  assert.match(html, /error\.code === "PGRST202"[\s\S]{0,200}from\("invitaciones_grupo"\)\.insert/);
});

test("es_miembro_de solo responde por uno mismo; rls_auto_enable sin EXECUTE", () => {
  const sql = mig("20261130150000_permisos_funciones.sql");
  assert.match(sql, /es_miembro_de\(p_grupo_id uuid, p_user_id uuid default auth\.uid\(\)\)/);
  assert.match(sql, /p_user_id = auth\.uid\(\)/);
  assert.doesNotMatch(sql, /revoke execute on function public\.es_miembro_de/);
  assert.match(sql, /revoke execute on function public\.rls_auto_enable\(\) from public, anon, authenticated/);
});

test("rayos: tabla nueva en el baseline, sin policies", () => {
  assert.deepEqual(tabla("rayos_xweather_uso_usuario"), { tablename: "rayos_xweather_uso_usuario", rls_enabled: true, policies: [] });
});
