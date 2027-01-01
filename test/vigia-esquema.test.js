// Vigía de esquema (D15 de comun): políticas con using/with check, funciones
// SECURITY DEFINER, Storage, requisitos con excepciones y migraciones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comparar, propuestaBaseline, requisitosIncumplidos } from "../.github/scripts/esquema-logica.mjs";

const pol = (o = {}) => ({ name: "ver lo mío", cmd: "r", roles: ["authenticated"], using: "(auth.uid() = user_id)", check: null, ...o });
const vivo = (o = {}) => ({
  tablas: [{ tablename: "capturas", rls_enabled: true, policies: [pol()] }],
  funciones: [{ firma: "es_admin()", search_path: "search_path=public", anon: false, authenticated: true }],
  storage: { buckets: [{ id: "fotos", public: false }], policies: [pol({ name: "mis fotos" })] },
  requisitos: [],
  migraciones: ["20260101000000"],
  ...o,
});
const FICHEROS = ["20260101000000_inicial.sql"];

test("igual que el baseline: sin avisos", () => {
  const v = vivo();
  const r = comparar(v, propuestaBaseline(v), { ficherosMigraciones: FICHEROS });
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.faltan, []);
});

test("una política que cambia su using a true salta aunque conserve nombre y alcance", () => {
  const base = propuestaBaseline(vivo());
  const v = vivo({ tablas: [{ tablename: "capturas", rls_enabled: true, policies: [pol({ using: "true" })] }] });
  const r = comparar(v, base, { ficherosMigraciones: FICHEROS });
  assert.equal(r.avisos.length, 1);
  assert.match(r.avisos[0], /CAMBIÓ su using: \(auth\.uid\(\) = user_id\) -> true/);
});

test("baseline antiguo sin expresiones: nota, no rojo", () => {
  const v = vivo();
  const base = propuestaBaseline(v);
  delete base.tablas[0].policies[0].using;
  delete base.tablas[0].policies[0].check;
  const r = comparar(v, base, { ficherosMigraciones: FICHEROS });
  assert.deepEqual(r.avisos, []);
  assert.equal(r.notas.length, 2);
});

test("secciones nuevas que el baseline aún no tiene: se avisa (faltan), no rojo", () => {
  const v = vivo();
  const base = propuestaBaseline(v);
  delete base.funciones;
  delete base.storage;
  const r = comparar(v, base, { ficherosMigraciones: FICHEROS });
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.faltan.sort(), ["funciones", "storage"]);
});

test("función definer que pasa a ser de anon, pierde el search_path o aparece nueva", () => {
  const base = propuestaBaseline(vivo());
  const v = vivo({ funciones: [
    { firma: "es_admin()", search_path: "", anon: true, authenticated: true },
    { firma: "nueva(uuid)", search_path: "search_path=public", anon: false, authenticated: true },
  ] });
  const a = comparar(v, base, { ficherosMigraciones: FICHEROS }).avisos.join("\n");
  assert.match(a, /es_admin\(\): search_path cambió/);
  assert.match(a, /es_admin\(\): EXECUTE para anon AÑADIDO/);
  assert.match(a, /NUEVA sin revisar: nueva\(uuid\)/);
});

test("un bucket que pasa a público y una política de storage que desaparece", () => {
  const base = propuestaBaseline(vivo());
  const v = vivo({ storage: { buckets: [{ id: "fotos", public: true }], policies: [] } });
  const a = comparar(v, base, { ficherosMigraciones: FICHEROS }).avisos.join("\n");
  assert.match(a, /"fotos" pasó de privado a PÚBLICO/);
  assert.match(a, /storage\.objects: política DESAPARECIDA: "mis fotos"/);
});

test("requisitos: una excepción vale solo si coincide entera y tiene motivo", () => {
  const req = [{ requisito: "D19", objeto: "bucket datos", detalle: "bucket público: sus ficheros se leen sin sesión" }];
  assert.equal(requisitosIncumplidos(req, []).avisos.length, 1);
  assert.equal(requisitosIncumplidos(req, [{ ...req[0], motivo: "datos abiertos para el mapa" }]).avisos.length, 0);
  assert.equal(requisitosIncumplidos(req, [{ ...req[0], motivo: "" }]).avisos.length, 1);
  assert.equal(requisitosIncumplidos(req, [{ ...req[0], detalle: "otro", motivo: "datos abiertos para el mapa" }]).avisos.length, 1);
  assert.match(requisitosIncumplidos([], [{ ...req[0], motivo: "datos abiertos para el mapa" }]).sobran[0], /ya no hace falta/);
});

test("migraciones en los dos sentidos", () => {
  const v = vivo({ migraciones: ["20260101000000", "20260202000000"] });
  const a = comparar(v, propuestaBaseline(v), { ficherosMigraciones: [...FICHEROS, "20260303000000_x.sql"] }).avisos.join("\n");
  assert.match(a, /20260202000000 aplicada en producción pero SIN fichero/);
  assert.match(a, /20260303000000 existe como fichero pero NO consta aplicada/);
});

test("excepciones-seguridad.json: cada una con motivo", () => {
  const { excepciones } = JSON.parse(readFileSync(new URL("../supabase/excepciones-seguridad.json", import.meta.url), "utf8"));
  assert.ok(excepciones.length > 0);
  for (const e of excepciones) {
    assert.match(e.requisito, /^D\d+$/);
    assert.ok(e.objeto && e.detalle && String(e.motivo).length >= 10, JSON.stringify(e));
  }
});

test("las consultas del vigía son de solo lectura y no sacan filas de personas", () => {
  for (const f of ["esquema-seguridad-query.sql", "invariantes-query.sql"]) {
    const sql = readFileSync(new URL(`../.github/scripts/${f}`, import.meta.url), "utf8").replace(/--[^\n]*/g, "").replace(/'(?:[^']|'')*'/g, "''");
    assert.doesNotMatch(sql, /\b(insert|update|delete|alter|drop|create|grant|truncate)\b/i, f);
  }
  const inv = readFileSync(new URL("../.github/scripts/invariantes-query.sql", import.meta.url), "utf8").replace(/--[^\n]*/g, "");
  // Solo recuentos: ninguna columna personal seleccionada tal cual.
  assert.doesNotMatch(inv, /select\s+(u\.)?(email|id|user_id|nombre)\b/i);
});

test("el workflow abre la sesión en solo lectura y guarda el baseline propuesto", () => {
  const y = readFileSync(new URL("../.github/workflows/vigia-esquema.yml", import.meta.url), "utf8");
  assert.equal((y.match(/default_transaction_read_only=on/g) || []).length, 2);
  assert.match(y, /--excepciones supabase\/excepciones-seguridad\.json/);
  assert.match(y, /name: baseline-propuesto/);
});
