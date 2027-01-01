import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { escanearTexto, evaluarTablaAnon, evaluarFunction, functionsConGet, TABLAS_PUBLICAS, SOLO_CON_SESION } from "../scripts/vigia/fugas-logica.mjs";

test("escanearTexto caza emails ajenos, tokens, claves e ids de usuario y nunca devuelve el valor", () => {
  assert.deepEqual(escanearTexto('{"contacto":"datos@costaviva.org","icono":"logo@2x.png"}'), []);
  assert.deepEqual(escanearTexto('{"a":"pepe@ejemplo.net"}'), ["email"]);
  // Valores de mentira montados en tiempo de ejecución (gitleaks no debe
  // ver un literal con forma de secreto en el repo).
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  assert.ok(escanearTexto(`${b64({ alg: "HS256" })}.${b64({ sub: "1234567890" })}.abcdefghijklmnop`).includes("jwt"));
  assert.ok(escanearTexto("sb_secret_abcdefghijklmn").includes("clave secreta de Supabase"));
  assert.ok(escanearTexto('"user_id":"0f8fad5b-d9cb-469f-a165-70867728950e"').includes("id de usuario"));
  for (const t of escanearTexto(`pepe@ejemplo.net ${["sk", "live", "abcdefghijkl"].join("_")}`)) assert.doesNotMatch(t, /pepe|abcdef/);
});

test("tablas sin sesión: privada con filas es fuga; pública sin columnas personales, no", () => {
  assert.equal(evaluarTablaAnon("capturas", 200, "[]"), null);
  assert.equal(evaluarTablaAnon("capturas", 401, "{}"), null);
  assert.match(evaluarTablaAnon("capturas", 200, '[{"id":1}]'), /LEE filas de una tabla privada/);
  assert.equal(evaluarTablaAnon("flota_zonas", 200, '[{"celda":"x","barcos":4}]'), null);
  assert.match(evaluarTablaAnon("flota_zonas", 200, '[{"nombre":"x","user_id":"0f8fad5b-d9cb-469f-a165-70867728950e"}]'), /columnas personales \(user_id\)/);
  assert.match(evaluarTablaAnon("capturas", 500, ""), /HTTP 500/);
});

test("Functions: las de sesión dicen que no sin sesión y con token falso", () => {
  assert.deepEqual(evaluarFunction("admin-resumen", { status: 401, cuerpo: "{}", statusTokenFalso: 401 }), []);
  assert.match(evaluarFunction("admin-resumen", { status: 200, cuerpo: "{}", statusTokenFalso: 401 })[0], /SIN sesión/);
  assert.match(evaluarFunction("admin-resumen", { status: 401, cuerpo: "{}", statusTokenFalso: 200 })[0], /token FALSO/);
  assert.deepEqual(evaluarFunction("luna", { status: 200, cuerpo: '{"fase":"llena"}' }), []);
  assert.match(evaluarFunction("luna", { status: 200, cuerpo: '{"x":"alguien@ejemplo.net"}' })[0], /contiene email/);
});

test("functionsConGet lista las Functions de primer nivel con GET del repo", () => {
  const dir = new URL("../functions/", import.meta.url);
  const nombres = functionsConGet(readdirSync(dir).filter((n) => n.endsWith(".js")).map((nombre) => ({ nombre, texto: readFileSync(new URL(nombre, dir), "utf8") })));
  assert.ok(nombres.includes("prevision"));
  assert.ok(!nombres.includes("_middleware"));
  assert.ok(!nombres.includes("stripe-webhook"), "solo POST");
  for (const n of SOLO_CON_SESION) assert.ok(nombres.includes(n), `${n} debe existir y tener GET`);
});

test("cada tabla pública a propósito existe en el baseline y tiene una policy de lectura para anon", () => {
  const base = JSON.parse(readFileSync(new URL("../supabase/baseline-seguridad.json", import.meta.url), "utf8"));
  const porNombre = new Map(base.tablas.map((t) => [t.tablename, t]));
  for (const [t, motivo] of Object.entries(TABLAS_PUBLICAS)) {
    assert.ok(motivo.length >= 10, t);
    const b = porNombre.get(t);
    assert.ok(b, `${t} no está en el baseline`);
    assert.ok(b.policies.some((p) => p.cmd === "r" && (p.roles.includes("anon") || p.roles.includes("-"))), `${t} sin policy de lectura pública`);
  }
});

test("spots_usuario no es pública: anon no ve las ubicaciones «públicas» (user_id y GPS exacto)", () => {
  assert.equal(Object.prototype.hasOwnProperty.call(TABLAS_PUBLICAS, "spots_usuario"), false);
  assert.match(evaluarTablaAnon("spots_usuario", 200, '[{"nombre":"x","lat":43.1,"lon":-2.9}]'), /LEE filas de una tabla privada/);
  assert.equal(evaluarTablaAnon("spots_usuario", 401, "{}"), null);
});

test("migración de spots_usuario: anon sin permisos y lectura solo con sesión, también en el baseline", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../supabase/migrations/20270101190000_spots_usuario_sin_anon.sql", import.meta.url), "utf8");
  assert.match(sql, /revoke all on public\.spots_usuario from anon;/);
  assert.match(sql, /for select\s+to authenticated/);
  const base = JSON.parse(readFileSync(new URL("../supabase/baseline-seguridad.json", import.meta.url), "utf8"));
  const t = base.tablas.find((x) => x.tablename === "spots_usuario");
  const r = t.policies.filter((p) => p.cmd === "r");
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].roles, ["authenticated"]);
  assert.ok(base.migraciones.includes("20270101190000"));
});
