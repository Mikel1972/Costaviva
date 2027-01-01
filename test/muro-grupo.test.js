// Muro del grupo con reacciones (2027-01-01): migración con RLS de miembros,
// lógica pura de assets/js/muro-grupo.js y grupos.html sin on*=.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Muro from "../assets/js/muro-grupo.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const sql = leer("supabase/migrations/20270101120000_reacciones_grupo.sql");
const sinComentarios = sql.replace(/--.*$/gm, "");

test("migración: una reacción por persona, captura y grupo; RLS solo de miembros; sin UPDATE ni anon", () => {
  assert.match(sql, /create table if not exists public\.reacciones_captura_grupo/);
  assert.match(sql, /primary key \(grupo_id, captura_id, user_id\)/);
  assert.match(sql, /foreign key \(grupo_id, user_id\) references public\.miembros_grupo\(grupo_id, user_id\) on delete cascade/);
  assert.match(sql, /references public\.capturas\(id\) on delete cascade/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.reacciones_captura_grupo from anon, authenticated/);
  assert.match(sql, /grant select, insert, delete on public\.reacciones_captura_grupo to authenticated/);
  assert.doesNotMatch(sinComentarios, /for update|grant[^;]*update[^;]*reacciones|to anon/i);
  // Ver e insertar: solo capturas compartidas hoy en ESE grupo, siendo miembro.
  assert.match(sql, /for select to authenticated\s+using \(public\.captura_visible_en_grupo\(grupo_id, captura_id\)\)/);
  assert.match(sql, /for insert to authenticated\s+with check \(user_id = auth\.uid\(\) and public\.captura_visible_en_grupo\(grupo_id, captura_id\)\)/);
  assert.match(sql, /for delete to authenticated\s+using \(user_id = auth\.uid\(\) and public\.es_miembro_de\(grupo_id\)\)/);
  // El mismo filtro que obtener_capturas_grupo (compartir y tipo de salida).
  for (const t of ["compartir_capturas_costa", "compartir_capturas_embarcacion", "compartir_capturas_submarinismo", "mg.compartir_capturas"]) assert.ok(sql.includes(t), t);
  assert.match(sql, /security definer\s+set search_path = public/);
  assert.match(sql, /revoke all on function public\.captura_visible_en_grupo\(uuid, uuid\) from public, anon/);
  // Ni textos ni comentarios libres.
  assert.doesNotMatch(sinComentarios, /\btexto\b|\bcomentario\b|\bemoji\b/);
});

test("baseline y pruebas de RLS en la misma PR", () => {
  const base = JSON.parse(leer("supabase/baseline-seguridad.json"));
  const t = base.tablas.find((x) => x.tablename === "reacciones_captura_grupo");
  assert.ok(t?.rls_enabled);
  assert.deepEqual(t.policies.map((p) => p.cmd).sort(), ["a", "d", "r"]);
  assert.ok(t.policies.every((p) => p.roles.join() === "authenticated"));
  const nombres = [...sql.matchAll(/create policy "([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(t.policies.map((p) => p.name).sort(), nombres);
  assert.match(leer(".github/scripts/pruebas-rls/config.sql"), /reacciones_grupo\.sql/);
});

test("contar: n por captura y si es mía", () => {
  const m = Muro.contarReacciones([
    { captura_id: "c1", user_id: "u1" }, { captura_id: "c1", user_id: "u2" },
    { captura_id: "c2", user_id: "u2" }, { captura_id: null, user_id: "u1" },
  ], "u1");
  assert.deepEqual(m.get("c1"), { n: 2, mia: true });
  assert.deepEqual(m.get("c2"), { n: 1, mia: false });
  assert.equal(m.size, 2);
  assert.equal(Muro.contarReacciones(null, "u1").size, 0);
});

test("alternar: dar y quitar, nunca por debajo de 0", () => {
  const m = new Map();
  assert.equal(Muro.alternar(m, "c1").operacion, "dar");
  assert.deepEqual(m.get("c1"), { n: 1, mia: true });
  const q = Muro.alternar(m, "c1");
  assert.equal(q.operacion, "quitar");
  assert.deepEqual(q.antes, { n: 1, mia: true });
  assert.deepEqual(m.get("c1"), { n: 0, mia: false });
  m.set("c2", { n: 0, mia: true });
  Muro.alternar(m, "c2");
  assert.deepEqual(m.get("c2"), { n: 0, mia: false });
});

test("tabla sin aplicar: se reconoce y el muro sale sin botones", () => {
  assert.equal(Muro.tablaFalta({ code: "PGRST205", message: "Could not find the table 'public.reacciones_captura_grupo' in the schema cache" }), true);
  assert.equal(Muro.tablaFalta({ code: "42P01" }), true);
  assert.equal(Muro.tablaFalta({ code: "42501", message: "permission denied" }), false);
  assert.equal(Muro.tablaFalta(null), false);
  assert.equal(Muro.puedeReaccionar({ id: "c1", user_id: "otro" }, "yo", true), true);
  assert.equal(Muro.puedeReaccionar({ id: "c1", user_id: "yo" }, "yo", true), false);
  assert.equal(Muro.puedeReaccionar({ id: "c1", user_id: "otro" }, "yo", false), false);
});

test("grupos.html: botones sin on*=, textos en los tres idiomas", () => {
  const html = leer("grupos.html");
  assert.match(html, /import \* as Muro from "\/assets\/js\/muro-grupo\.js"/);
  assert.match(html, /from\("reacciones_captura_grupo"\)\.select\("captura_id, user_id"\)\.eq\("grupo_id", grupoId\)/);
  assert.match(html, /\$\{reaccionHTML\(c, grupoId\)\}/);
  assert.doesNotMatch(html, /\son(click|change|submit)=/);
  for (const idioma of ["es", "en", "pt"]) {
    const d = leer(`assets/i18n/${idioma}.js`);
    for (const k of ["dar", "quitar", "n", "error"]) assert.ok(d.includes(`"grupos.reaccion.${k}"`), `${idioma}: ${k}`);
  }
});
