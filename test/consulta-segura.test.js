// consultar-bd.yml: solo lectura y nada personal en los registros públicos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { comprobarConsulta, limpiarCelda, csvATabla, parsearCsv } from "../scripts/vigia/consulta-segura.mjs";

test("solo admite un SELECT/WITH sin escrituras ni cambios de transacción", () => {
  assert.equal(comprobarConsulta("select count(*) from public.perfiles;"), null);
  assert.equal(comprobarConsulta("with x as (select 1) select case when true then 1 end from x"), null);
  assert.equal(comprobarConsulta("select has_function_privilege('anon', 1, 'execute')"), null);
  assert.match(comprobarConsulta("delete from public.perfiles"), /SELECT/);
  assert.match(comprobarConsulta("select 1; delete from public.perfiles"), /una sola/);
  assert.match(comprobarConsulta("with b as (delete from public.perfiles returning 1) select * from b"), /delete/);
  assert.match(comprobarConsulta("select 1 \\gexec"), /meta-comandos/);
  assert.match(comprobarConsulta("select set_config('default_transaction_read_only','off',false)"), /set_config/);
  assert.match(comprobarConsulta("select pg_read_file('/etc/passwd')"), /pg_read_file/);
  assert.match(comprobarConsulta("-- nada\n"), /vacía/);
});

test("de la salida solo pasan números, fechas y textos cortos de catálogo", () => {
  for (const ok of ["12", "-3", "0.25", "t", "false", "2027-01-01", "2027-01-01 10:00:00+00", "flota_zonas", "tablas de public sin RLS"]) {
    assert.notEqual(limpiarCelda(ok), "(oculto)", ok);
  }
  for (const malo of ["pepe@ejemplo.test", "0f8fad5b-d9cb-469f-a165-70867728950e", "43.123456", "eyJhbGciOi.x.y", "https://costaviva.org/baja?u=1", "600123456", "x".repeat(70), "sb_secret_abc"]) {
    assert.equal(limpiarCelda(malo), "(oculto)", malo);
  }
});

test("CSV de psql a tabla Markdown limpia", () => {
  assert.deepEqual(parsearCsv('a,b\n"x, y",2\n'), [["a", "b"], ["x, y", "2"]]);
  const t = csvATabla("que,n\ncorreo,pepe@ejemplo.test\nfilas,3\n");
  assert.match(t, /\| correo \| \(oculto\) \|/);
  assert.match(t, /\| filas \| 3 \|/);
  assert.doesNotMatch(t, /@/);
});

test("las consultas del repo pasan el filtro", () => {
  for (const f of readdirSync(new URL("../supabase/consultas/", import.meta.url)).filter((n) => n.endsWith(".sql"))) {
    assert.equal(comprobarConsulta(readFileSync(new URL(`../supabase/consultas/${f}`, import.meta.url), "utf8")), null, f);
  }
});
