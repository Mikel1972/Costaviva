// test/embudo-informe.test.js — embudo de 7 días en el email del informe
// diario (2026-12-02). Lo importa test/efectividad.test.js para que corra en
// tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resumenEmbudo, seccionEmbudo, pasos, pct } from "../functions/_lib/embudo.js";
import { informeAHtml } from "../functions/_lib/informe-html.js";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

const ACTUAL = {
  desde: "2026-11-25", hasta: "2026-12-01",
  visitas: { google: 30, bing: 4, instagram: 6, directo: 60, email: 1 },
  paso_cta: 2, empieza: 6, paso_alta: 3, paso_alta_ok: 2, altas: 2, altas_confirmadas: 1, checkout: 1, pagos: 0,
};
const ANTERIOR = {
  desde: "2026-11-18", hasta: "2026-11-24",
  visitas: { google: 20, directo: 80 },
  paso_cta: 0, empieza: 2, paso_alta: 1, paso_alta_ok: 1, altas: 1, altas_confirmadas: 1, checkout: 0, pagos: 0,
};
const respuesta = (cuerpo, status = 200) => ({ ok: status < 300, status, json: async () => cuerpo, text: async () => (typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)) });

test("pct: con base, en castellano; sin base, guion", () => {
  assert.equal(pct(2, 101), "2 %");
  assert.equal(pct(1, 3), "33 %");
  assert.equal(pct(2, 45), "4,4 %");
  assert.equal(pct(1, 0), "–");
});

test("pasos en el orden del embudo, con la base de cada %", () => {
  const p = pasos(ACTUAL);
  assert.deepEqual(p.map((x) => x[1]), [101, 2, 6, 3, 2, 2, 1, 1, 0]);
  assert.equal(p[0][2], null, "las visitas son el principio");
  assert.equal(p[2][2], null, "/empieza es otra entrada, sin %");
  assert.equal(p[3][2], 8, "el alta empezada se mide sobre llamada + empieza");
});

test("sección del email: tabla del embudo y de fuentes, sin nada de nadie", () => {
  const texto = seccionEmbudo({ estado: "ok", actual: ACTUAL, anterior: ANTERIOR });
  assert.match(texto, /^- Embudo de 7 días \(solo email\): 25\/11–1\/12 frente a 18\/11–24\/11\./);
  assert.match(texto, /\| Visitas a páginas públicas \| 101 \| – \| 100 \| – \| \+1 \|/);
  assert.match(texto, /\| Clic en la llamada \(paso_cta\) \| 2 \| 2 % \| 0 \| 0 % \| \+2 \|/);
  assert.match(texto, /\| Alta empezada \(paso_alta\) \| 3 \| 38 % \|/);
  assert.match(texto, /\| Primer pago \| 0 \| 0 % \| 0 \| – \| 0 \|/);
  assert.match(texto, /\| Buscadores \(google 30, bing 4\) \| 34 \| 20 \| \+14 \|/);
  assert.match(texto, /\| Directo \| 60 \| 80 \| -20 \|/);
  assert.doesNotMatch(texto, /@|[0-9a-f]{8}-[0-9a-f]{4}/);
  // El email lo pinta como tablas de verdad.
  const html = informeAHtml(texto);
  assert.equal((html.match(/<table/g) || []).length, 2);
});

test("sin migración, sin clave o con fallo: lo dice y no rompe", async () => {
  assert.match(seccionEmbudo(await resumenEmbudo({})), /sin datos \(falta SUPABASE_SERVICE_ROLE_KEY/);
  const env = { SUPABASE_SERVICE_ROLE_KEY: "k" };
  assert.match(seccionEmbudo(await resumenEmbudo(env, { fetchImpl: async () => respuesta({ code: "PGRST202" }, 404) })), /falta aplicar la migración 20261202200000_embudo_semanal\.sql/);
  assert.match(seccionEmbudo(await resumenEmbudo(env, { fetchImpl: async () => respuesta("x", 500) })), /no se pudo leer/);
  assert.match(seccionEmbudo(await resumenEmbudo(env, { fetchImpl: async () => { throw new Error("red"); } })), /no se pudo leer/);
  assert.match(seccionEmbudo(await resumenEmbudo(env, { fetchImpl: async () => respuesta({ semanas: [] }) })), /no se pudo leer/);
});

test("lee la función con la service_role y pasa las dos semanas", async () => {
  let pedida;
  const r = await resumenEmbudo({ SUPABASE_SERVICE_ROLE_KEY: "clave" }, { fetchImpl: async (url, opts) => { pedida = { url, opts }; return respuesta({ semanas: [ACTUAL, ANTERIOR] }); } });
  assert.match(pedida.url, /\/rest\/v1\/rpc\/embudo_semanal$/);
  assert.equal(pedida.opts.method, "POST");
  assert.equal(pedida.opts.headers.Authorization, "Bearer clave");
  assert.equal(r.estado, "ok");
  assert.equal(r.actual.paso_cta, 2);
});

test("va solo en el email (nunca en el Issue ni en el workflow) y la función es solo de service_role", () => {
  assert.match(leer("functions/informe-diario-email.js"), /seccionEmbudo\(await resumenEmbudo\(env\)\)/);
  assert.doesNotMatch(leer(".github/workflows/daily-report.yml"), /embudo/i);
  const sql = leer("supabase/migrations/20261202200000_embudo_semanal.sql");
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = public, extensions/);
  assert.match(sql, /revoke all on function public\.embudo_semanal\(\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.embudo_semanal\(\) to service_role;/);
  assert.doesNotMatch(sql, /\bemail\b[^)]*::text|jsonb_build_object\('email'/);
});
