// test/embudo-informe.test.js — embudo de 7 días en el email del informe
// diario (2026-12-02). Lo importa test/efectividad.test.js para que corra en
// tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resumenEmbudo, seccionEmbudo, pasos, pct, conExtra, avisoContador, URL_EXTRA } from "../functions/_lib/embudo.js";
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
  assert.deepEqual(p.map((x) => x[1]), [101, 2, 6, 3, 2, 0, 0, 2, 1, 1, 0]);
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
  const r = await resumenEmbudo({ SUPABASE_SERVICE_ROLE_KEY: "clave" }, { fetchImpl: async (url, opts) => { pedida ??= { url, opts }; return url.includes("/rpc/") ? respuesta({ semanas: [ACTUAL, ANTERIOR] }) : respuesta([]); } });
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

// Alta más corta (2026-12-10): cuatro pasos más del alta en el contador.
// La migración amplía la misma lista cerrada en la restricción de la tabla y
// en la función, sin tocar fuentes, tope ni permisos.
test("migración de los pasos del alta: misma lista en la tabla y en la función, mismos permisos", () => {
  const sql = leer("supabase/migrations/20261210120000_visitas_pasos_alta.sql");
  const nuevos = ["paso_alta_vista", "paso_alta_error", "paso_alta_google", "paso_alta_enlace"];
  const deCheck = sql.match(/check \(pagina in \(([\s\S]*?)\)\);/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  const deFuncion = sql.match(/p_pagina not in \(([\s\S]*?)\) then/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(deCheck, deFuncion);
  const antes = leer("supabase/migrations/20261126230000_visitas_pasos.sql").match(/check \(pagina in \(([\s\S]*?)\)\);/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(deCheck, [...antes, ...nuevos], "las de antes, más las cuatro nuevas");
  // Todo paso que manda el servidor cabe en la lista.
  return import("../functions/_lib/visitas.js").then((V) => {
    for (const p of Object.values(V.PASOS)) assert.ok(deCheck.includes(p), p);
    for (const p of V.PAGINAS_CONTADAS.filter((x) => !x.startsWith("pt_") && x !== "vacia")) assert.ok(deCheck.includes(p), p);
  }).then(() => {
    assert.match(sql, /security definer\nset search_path = public, extensions/);
    assert.match(sql, /revoke all on function public\.contar_visita_publica\(text, text, text\) from public, anon, authenticated;/);
    assert.match(sql, /grant execute on function public\.contar_visita_publica\(text, text, text\) to anon, authenticated, service_role;/);
    assert.match(sql, /anon-ok/);
    assert.doesNotMatch(sql, /\b(begin|commit);/i);
  });
});

// Embudo de Portugal (2026-12-13): la migración añade pt_* a la misma lista
// cerrada de la tabla y de la función, sin tocar fuentes, tope ni permisos,
// y los emails de la prueba salen también en portugués.
test("migración del embudo de Portugal: pt_* en la tabla y en la función; emails en pt", async () => {
  const sql = leer("supabase/migrations/20261214090000_embudo_portugal.sql");
  const deCheck = sql.match(/check \(pagina in \(([\s\S]*?)\)\);/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  const deFuncion = sql.match(/p_pagina not in \(([\s\S]*?)\) then/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(deCheck, deFuncion);
  const antes = leer("supabase/migrations/20261210120000_visitas_pasos_alta.sql").match(/check \(pagina in \(([\s\S]*?)\)\);/)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(deCheck, [...antes, "pt_spots", "pt_mareas", "pt_especies"]);
  const V = await import("../functions/_lib/visitas.js");
  for (const p of V.PAGINAS_CONTADAS.filter((x) => x !== "vacia")) assert.ok(deCheck.includes(p), p);
  assert.match(sql, /grant execute on function public\.contar_visita_publica\(text, text, text\) to anon, authenticated, service_role;/);
  assert.doesNotMatch(sql, /\b(begin|commit);/i);
  for (const f of ["usuarios_bienvenida_pendiente_email", "usuarios_fin_prueba_pendiente_recordatorio", "usuarios_fin_prueba_pendiente_desactivar"]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${f}\\(\\)[\\s\\S]*?idioma_email_cuenta\\(u\\.raw_user_meta_data\\)`), f);
  }
  assert.match(sql, /when 'pt' then 'pt'/);
  const js = leer("functions/avisar-fin-prueba.js");
  assert.match(js, /Bem-vindo à Costaviva/);
  assert.match(js, /if \(idioma === "pt"\)/);
});

// Alta completada y «Vacía el mar» (2026-12-18): paso_alta_ok marcó 0 el 16 y
// el 17/12 con 7 altas (todas con Google). Las altas se miden sobre el alta
// completada (paso_alta_enlace), leída de visitas_publicas sin SQL nuevo.
const FILAS = [
  { dia: "2026-11-26", pagina: "paso_alta_google", campana: "", visitas: 5 },
  { dia: "2026-11-26", pagina: "paso_alta_enlace", campana: "", visitas: 4 },
  { dia: "2026-11-27", pagina: "paso_alta_enlace", campana: "vacia-cantabria", visitas: 1 },
  { dia: "2026-11-27", pagina: "vacia", campana: "vacia-cantabria", visitas: 40 },
  { dia: "2026-11-27", pagina: "paso_cta", campana: "vacia-cantabria", visitas: 6 },
  { dia: "2026-11-27", pagina: "empieza", campana: "vacia-cantabria", visitas: 5 },
  { dia: "2026-11-20", pagina: "paso_alta_enlace", campana: "", visitas: 1 },
];

test("alta completada: email o Google, y las altas sobre ella; el clic de «Vacía el mar» va aparte", async () => {
  const urls = [];
  const r = await resumenEmbudo({ SUPABASE_SERVICE_ROLE_KEY: "clave" }, { fetchImpl: async (url, opts) => {
    urls.push(url);
    if (!url.includes("/rpc/")) assert.equal(opts.headers.Authorization, "Bearer clave");
    return url.includes("/rpc/") ? respuesta({ semanas: [{ ...ACTUAL, paso_cta: 8, altas: 5 }, ANTERIOR] }) : respuesta(FILAS);
  } });
  assert.equal(urls[1], URL_EXTRA("2026-11-18", "2026-12-01"));
  assert.match(urls[1], /visitas_publicas\?select=dia,pagina,campana,visitas&dia=gte\.2026-11-18&dia=lte\.2026-12-01&or=\(pagina\.in\.\(paso_alta_google,paso_alta_enlace,vacia\),campana\.like\.vacia-\*\)/);
  assert.equal(r.actual.paso_alta_enlace, 5);
  assert.equal(r.anterior.paso_alta_enlace, 1);
  assert.deepEqual(r.actual.vacia, { visitas: 40, cta: 6, empieza: 5, altas: 1 });
  const p = Object.fromEntries(pasos(r.actual).map(([k, v, b]) => [k, [v, b]]));
  assert.deepEqual(p["Clic en la llamada (paso_cta)"], [2, 101], "sin los 6 clics de las páginas 3D");
  assert.deepEqual(p["Alta completada, email o Google (paso_alta_enlace)"], [5, 2 + 5]);
  assert.deepEqual(p["Altas (cuentas nuevas)"], [5, 5]);
  const texto = seccionEmbudo(r);
  assert.match(texto, /\| Alta completada, email o Google \(paso_alta_enlace\) \| 5 \| 71 % \| 1 \|/);
  assert.match(texto, /\| Altas \(cuentas nuevas\) \| 5 \| 100 % \|/);
  assert.match(texto, /«Vacía el mar»/);
  assert.match(texto, /\| Visitas a las páginas 3D \(vacia\) \| 40 \| 0 \| \+40 \|/);
  assert.match(texto, /\| Altas completadas con su campaña \| 1 \| 0 \| \+1 \|/);
  assert.doesNotMatch(texto, /⚠️/);
  assert.equal((informeAHtml(texto).match(/<table/g) || []).length, 3);
});

test("si hay altas y el contador de altas completadas se queda a 0, lo avisa; si no se pudo leer, «?» y sin aviso", () => {
  const roto = conExtra({ ...ACTUAL, altas: 7 }, [{ dia: "2026-11-26", pagina: "paso_alta_google", campana: "", visitas: 7 }]);
  assert.match(avisoContador(roto)[0], /⚠️ 7 altas y el contador de altas completadas \(paso_alta_enlace\) a 0/);
  assert.match(seccionEmbudo({ estado: "ok", actual: roto, anterior: conExtra(ANTERIOR, []) }), /⚠️ 7 altas/);
  assert.deepEqual(avisoContador(conExtra({ ...ACTUAL, altas: 0 }, [])), []);
  const sinLeer = conExtra({ ...ACTUAL, altas: 7 }, null);
  assert.deepEqual(avisoContador(sinLeer), []);
  const texto = seccionEmbudo({ estado: "ok", actual: sinLeer, anterior: conExtra(ANTERIOR, null) });
  assert.match(texto, /\| Alta completada, email o Google \(paso_alta_enlace\) \| \? \| – \| \? \| – \| – \|/);
  assert.doesNotMatch(texto, /«Vacía el mar»/);
});

// «Vacía el mar» (2026-12-18): la migración añade «vacia» a la misma lista
// cerrada de la tabla y de la función, sin tocar fuentes, tope ni permisos.
test("migración de las visitas a «Vacía el mar»: vacia en la tabla y en la función, mismos permisos", async () => {
  const sql = leer("supabase/migrations/20261218120000_visitas_vacia.sql");
  const lista = (re, t) => t.match(re)[1].match(/'([a-z_]+)'/g).map((x) => x.slice(1, -1));
  const deCheck = lista(/check \(pagina in \(([\s\S]*?)\)\);/, sql);
  assert.deepEqual(deCheck, lista(/p_pagina not in \(([\s\S]*?)\) then/, sql));
  const antes = lista(/check \(pagina in \(([\s\S]*?)\)\);/, leer("supabase/migrations/20261214090000_embudo_portugal.sql"));
  assert.deepEqual(deCheck, [...antes, "vacia"]);
  const V = await import("../functions/_lib/visitas.js");
  for (const p of [...V.PAGINAS_CONTADAS, ...Object.values(V.PASOS)]) assert.ok(deCheck.includes(p), p);
  assert.match(sql, /security definer\nset search_path = public, extensions/);
  assert.match(sql, /revoke all on function public\.contar_visita_publica\(text, text, text\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.contar_visita_publica\(text, text, text\) to anon, authenticated, service_role;/);
  assert.match(sql, /anon-ok/);
  assert.doesNotMatch(sql, /\b(begin|commit);/i);
});
