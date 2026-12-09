// Avistamientos del diario (2026-12-08): tabla privada, botones en el diario
// en es/en/pt y la matriz guarda lo que se vio en cada salida.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as M from "../scripts/aprendizaje/matriz.mjs";

const DATOS = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const TABLA = JSON.parse(readFileSync(new URL("../assets/datos/objetivo-tecnica.json", import.meta.url), "utf8"));
const dir = new URL("../supabase/migrations/", import.meta.url);
const sql = readFileSync(new URL(readdirSync(dir).find((f) => f.endsWith("_avistamientos_pesca.sql")), dir), "utf8");

test("migración: tabla privada con RLS, solo en salidas propias, sin texto libre", () => {
  assert.match(sql, /create table if not exists public\.avistamientos_pesca/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.avistamientos_pesca from anon, authenticated/);
  assert.equal((sql.match(/using \(auth\.uid\(\) = user_id\)/g) || []).length, 3);
  assert.equal((sql.match(/s\.user_id = auth\.uid\(\)/g) || []).length, 2);
  assert.match(sql, /tipo in \('medusas', 'pajaros', 'banco_peces', 'delfines', 'otro'\)/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /\bnotas\b|\btexto\b/);
  const base = JSON.parse(readFileSync(new URL("../supabase/baseline-seguridad.json", import.meta.url), "utf8"));
  const t = base.tablas.find((x) => x.tablename === "avistamientos_pesca");
  assert.ok(t?.rls_enabled);
  assert.equal(t.policies.length, 4);
  assert.match(readFileSync(new URL("../.github/scripts/pruebas-rls/config.sql", import.meta.url), "utf8"), /estricta[\s\S]*public\.avistamientos_pesca/);
});

test("diario: botones de avistamiento sin on*= y textos en los tres idiomas", () => {
  const html = readFileSync(new URL("../diario.html", import.meta.url), "utf8");
  assert.match(html, /function avistamientosHTML\(idx, lista = \[\]\)/);
  assert.match(html, /from\("avistamientos_pesca"\)\.insert\(/);
  assert.match(html, /\$\{avistamientosHTML\(idx, entrada\.avistamientos \|\| \[\]\)\}/);
  for (const idioma of ["es", "en", "pt"]) {
    const t = readFileSync(new URL(`../assets/i18n/${idioma}.js`, import.meta.url), "utf8");
    for (const k of ["titulo", "medusas", "pajaros", "banco_peces", "delfines", "otro", "borrar", "pide_hora", "sin_conexion", "error", "confirmar_borrar"]) {
      assert.ok(t.includes(`"diario.avist.${k}"`), `${idioma}: ${k}`);
    }
  }
});

test("matriz: cada momento de la salida lleva lo que se vio (tipo y hora), nada más", () => {
  const s = { id: "s1", user_id: "u1", fecha: "2026-11-20", hora_inicio: "08:00:00", hora_fin: "12:00:00", tipo_salida: "costa", lat: 43.43, lon: -2.81, concluida: true };
  const { momentos } = M.momentosDeDiario({
    salidas: [s, { ...s, id: "s2", fecha: "2026-11-21" }],
    capturas: [{ id: "c1", salida_id: "s1", especie: "Lubina", hora: "09:00:00" }],
    avistamientos: [{ salida_id: "s1", tipo: "pajaros", hora: "08:40:00", lat: 1, lon: 1 }, { salida_id: "s1", tipo: "medusas", hora: "08:10:00" }],
    datos: DATOS, tabla: TABLA, hoy: "2026-12-04",
  });
  const c = momentos.find((m) => m.clave === "captura:c1");
  assert.deepEqual(c.avistamientos, [{ tipo: "medusas", hora: "08:10" }, { tipo: "pajaros", hora: "08:40" }]);
  assert.equal(momentos.find((m) => m.salida_id === "s2").avistamientos, null);
});
