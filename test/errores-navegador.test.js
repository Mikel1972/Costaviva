// Errores del navegador (2026-12-02): assets/js/errores-navegador.js los
// manda a /errores-navegador y el email del informe diario
// (informe-diario-email.js) enseña los más repetidos. Sin red: node --test
// test/errores-navegador.test.js (tests.yml).
//
// Los "secretos" de los ejemplos se montan por partes para que gitleaks
// (secretos.yml) no los tome por reales.
//
// Lo importante es la privacidad: ni query strings, ni emails, ni tokens, ni
// ids, ni números largos salen del navegador ni se guardan.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import {
  limpiarTexto, limpiarRuta, familiaNavegador, errorAGuardar, topErrores,
  resumenErrores, seccionInforme,
} from "../functions/_lib/errores-navegador.js";
import { onRequestPost } from "../functions/errores-navegador.js";
import * as informeEmail from "../functions/informe-diario-email.js";
import { SUPABASE_URL } from "../assets/js/supabase-publica.js";

const ORIGEN = "https://costaviva.org";
const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

const SUCIOS = [
  ["Failed to fetch https://x.supabase.co/rest/v1/transactions?select=*&id=eq.5", /^Failed to fetch https:\/\/x\.supabase\.co\/rest\/v1\/transactions$/],
  ["No se pudo cargar /reset-password?token=abc123#access_token=xyz", /^No se pudo cargar \/reset-password$/],
  ["Usuario ana.perez+1@ejemplo.com no encontrado", /^Usuario \[email\] no encontrado$/],
  [`jwt ${["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxIn0", "c2lnbmF0dXJh"].join(".")} caducado`, /^jwt \[token\] caducado$/],
  ["Authorization: Bearer sk_live_abc", /Bearer \[oculto\]/],
  ["fallo con password=hunter2 y apikey: abcd", /password=\[oculto\] y apikey=\[oculto\]/],
  ["fila 1b4e28ba-2fa1-11d2-883f-0016d3cca427 no existe", /^fila \[id\] no existe$/],
  [`clave ${"sb_" + "secret_9f8e7d6c5b4a3f2e1d0c"}`, /^clave \[token\]$/],
  ["IBAN ES9121000418450200051332 y tel 600 123 456", /^IBAN \[token\] y tel \[n\]$/],
  ["Cannot read properties of undefined (reading 'description_clean')", /^Cannot read properties of undefined \(reading 'description_clean'\)$/],
];

test("limpiarTexto quita query strings, emails, tokens, ids y números largos", () => {
  for (const [sucio, esperado] of SUCIOS) assert.match(limpiarTexto(sucio), esperado, sucio);
  assert.equal(limpiarTexto("a".repeat(1000)).length, 300);
  assert.equal(limpiarTexto("línea1\nlínea2\t x"), "línea1 línea2 x");
  assert.equal(limpiarTexto(null), "");
});

test("limpiarRuta: ruta propia sin query, ajena con host, extensiones solo el esquema", () => {
  assert.equal(limpiarRuta(`${ORIGEN}/assets/js/meteo.js?v=3#x`, ORIGEN), "/assets/js/meteo.js");
  assert.equal(limpiarRuta("/diario?cuenta=7", ORIGEN), "/diario");
  assert.equal(limpiarRuta("https://cdn.jsdelivr.net/npm/x@1.0.0/x.js?t=1", ORIGEN), "cdn.jsdelivr.net/npm/x@1.0.0/x.js");
  assert.equal(limpiarRuta("chrome-extension://abcdef/x.js", ORIGEN), "chrome-extension");
  assert.equal(limpiarRuta("", ORIGEN), "");
});

test("familiaNavegador da solo la familia y si es móvil", () => {
  assert.equal(familiaNavegador(UA_IPHONE), "Safari móvil");
  assert.equal(familiaNavegador(UA_CHROME), "Chrome");
  assert.equal(familiaNavegador(UA_CHROME + " Edg/130.0"), "Edge");
  assert.equal(familiaNavegador("Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0"), "Firefox móvil");
  assert.equal(familiaNavegador(""), "otro");
});

function peticion(cuerpo, { origen = ORIGEN, ua = UA_IPHONE, sitio = "same-origin" } = {}) {
  const headers = new Headers({ "content-type": "application/json" });
  if (origen) headers.set("origin", origen);
  if (ua) headers.set("user-agent", ua);
  if (sitio) headers.set("sec-fetch-site", sitio);
  return new Request(`${ORIGEN}/errores-navegador`, {
    method: "POST", headers, body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });
}

const BUENO = { tipo: "error", mensaje: "x is not defined (ana@b.es)", fichero: `${ORIGEN}/assets/js/meteo.js?v=1`, linea: 12, pagina: "/diario?q=1" };

test("errorAGuardar limpia y devuelve los parámetros de la función SQL", async () => {
  const r = errorAGuardar(peticion(BUENO), JSON.stringify(BUENO), { CF_PAGES_COMMIT_SHA: "abcdef1234567" });
  assert.deepEqual(r.datos, {
    p_tipo: "error", p_mensaje: "x is not defined ([email])", p_fichero: "/assets/js/meteo.js", p_linea: 12,
    p_pagina: "/diario", p_navegador: "Safari móvil", p_version: "abcdef1",
  });
});

test("errorAGuardar rechaza otro origen, robots, cuerpos grandes o malos y extensiones", () => {
  const t = JSON.stringify(BUENO);
  assert.equal(errorAGuardar(peticion(BUENO, { origen: "https://malo.example" }), t).rechazo, 403);
  assert.equal(errorAGuardar(peticion(BUENO, { origen: null }), t).rechazo, 403);
  assert.equal(errorAGuardar(peticion(BUENO, { sitio: "cross-site" }), t).rechazo, 403);
  assert.equal(errorAGuardar(peticion(BUENO, { ua: "curl/8.0" }), t).rechazo, 204);
  assert.equal(errorAGuardar(peticion(BUENO), "x".repeat(5000)).rechazo, 413);
  assert.equal(errorAGuardar(peticion(BUENO), "{no json").rechazo, 400);
  assert.equal(errorAGuardar(peticion(BUENO), JSON.stringify({ mensaje: "  " })).rechazo, 400);
  assert.equal(errorAGuardar(peticion(BUENO), JSON.stringify({ ...BUENO, fichero: "moz-extension://a/b.js" })).rechazo, 204);
  const raro = errorAGuardar(peticion(BUENO), JSON.stringify({ ...BUENO, tipo: "otro", linea: -3 }));
  assert.equal(raro.datos.p_tipo, "error");
  assert.equal(raro.datos.p_linea, null);
});

test("POST /errores-navegador llama una vez a registrar_error_navegador con la service key", async () => {
  const llamadas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => { llamadas.push({ url, init }); return new Response(null, { status: 204 }); };
  try {
    const env = { SUPABASE_SERVICE_ROLE_KEY: "svc" };
    const res = await onRequestPost({ request: peticion(BUENO), env });
    assert.equal(res.status, 204);
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0].url, `${SUPABASE_URL}/rest/v1/rpc/registrar_error_navegador`);
    assert.equal(llamadas[0].init.headers.Authorization, "Bearer svc");
    assert.equal(JSON.parse(llamadas[0].init.body).p_mensaje, "x is not defined ([email])");

    const malo = await onRequestPost({ request: peticion(BUENO, { origen: "https://malo.example" }), env });
    assert.equal(malo.status, 403);
    assert.equal(llamadas.length, 1);

    // Supabase caído: el navegador no se entera (204) y no lanza.
    globalThis.fetch = async () => { throw new Error("red"); };
    assert.equal((await onRequestPost({ request: peticion(BUENO), env })).status, 204);
    // Sin secretos: 503, sin llamar a nada.
    assert.equal((await onRequestPost({ request: peticion(BUENO), env: {} })).status, 503);
    // En Cloudflare el guardado va en segundo plano (waitUntil).
    globalThis.fetch = async (url, init) => { llamadas.push({ url, init }); return new Response(null, { status: 204 }); };
    const pendientes = [];
    assert.equal((await onRequestPost({ request: peticion(BUENO), env, waitUntil: (p) => pendientes.push(p) })).status, 204);
    assert.equal(pendientes.length, 1);
    await Promise.all(pendientes);
  } finally {
    globalThis.fetch = original;
  }
});

test("toda página de la app con scripts carga /assets/js/errores-navegador.js la primera", () => {
  const raiz = new URL("..", import.meta.url);
  const paginas = readdirSync(raiz).filter((f) => f.endsWith(".html"));
  let con = 0;
  for (const p of paginas) {
    // 404.html la genera htmlNoEncontradaGeneral() (sin JS propio); el
    // salto al login sin sesión (<script id="sin-sesion">) va antes a
    // propósito (test/portada-sesion.test.js).
    if (p === "404.html") continue;
    const html = readFileSync(new URL(p, raiz), "utf8").replace(/<script id="sin-sesion">[\s\S]*?<\/script>/, "");
    const primero = html.match(/<script\b[^>]*>/i);
    if (!primero) continue; // privacidad.html: sin JS
    con++;
    assert.match(primero[0], /src="\/assets\/js\/errores-navegador\.js"/, `${p}: el primer <script> no es /assets/js/errores-navegador.js`);
  }
  assert.ok(con >= 11);
});

test("topErrores junta los días y ordena por veces", () => {
  const f = (mensaje, veces, ultima, pagina = "/a") => ({ tipo: "error", mensaje, fichero: "/x.js", linea: 1, pagina, veces, ultima });
  const r = topErrores([f("A", 2, "2026-12-01"), f("B", 5, "2026-12-01"), f("A", 4, "2026-12-02"), f("A", 1, "2026-12-02", "/b")], 2);
  assert.equal(r.distintos, 3);
  assert.equal(r.total, 12);
  assert.deepEqual(r.top.map((e) => [e.mensaje, e.pagina, e.veces]), [["A", "/a", 6], ["B", "/a", 5]]);
});

test("resumenErrores (24 h): filtra por última aparición y dice si falta la tabla", async () => {
  const env = { SUPABASE_SERVICE_ROLE_KEY: "svc" };
  let pedida;
  const ahora = Date.parse("2026-12-02T08:00:00Z");
  const ok = await resumenErrores(env, { ahora, fetchImpl: async (u) => { pedida = u; return Response.json([{ tipo: "error", mensaje: "M", veces: 3 }]); } });
  assert.equal(ok.estado, "ok");
  assert.equal(ok.total, 3);
  assert.match(pedida, /errores_navegador\?dia=gte\.2026-12-01&ultima=gte\.2026-12-01T08%3A00%3A00\.000Z&/);
  assert.equal((await resumenErrores(env, { fetchImpl: async () => new Response("{}", { status: 404 }) })).estado, "sin_tabla");
  assert.equal((await resumenErrores(env, { fetchImpl: async () => { throw new Error("red"); } })).estado, "fallo");
});

test("sección del informe: top 5 sin romper el Markdown, «ninguno» o el motivo", () => {
  const r = { estado: "ok", distintos: 2, total: 7, top: [{ veces: 5, pagina: "/diario", mensaje: "<x> | **y** is not defined", fichero: "/assets/js/meteo.js", linea: 3, navegador: "Safari móvil" }] };
  assert.equal(seccionInforme(r), "- Errores en el navegador (24 h): 2 distintos, 7 veces.\n  - 5× /diario: <x>     y   is not defined (/assets/js/meteo.js:3) · Safari móvil");
  assert.equal(seccionInforme({ estado: "ok", top: [] }), "- Errores en el navegador (24 h): ninguno.");
  assert.match(seccionInforme({ estado: "sin_tabla", top: [] }), /sin datos \(falta aplicar la migración 20261202120000_errores_navegador\)/);
});

test("informe-diario-email.js añade la sección al email (y la escapa en el HTML)", async () => {
  const original = globalThis.fetch;
  const enviados = [];
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes("/rest/v1/errores_navegador")) return Response.json([{ tipo: "error", mensaje: "<b>boom</b>", pagina: "/diario", veces: 4, ultima: "2026-12-02" }]);
    if (String(url).includes("api.resend.com")) { enviados.push(JSON.parse(init.body)); return Response.json({ id: "e1" }); }
    // Embudo de 7 días (2026-12-02, _lib/embudo.js), detrás de los errores.
    if (String(url).includes("/rest/v1/rpc/embudo_semanal")) return Response.json({ code: "PGRST202" }, { status: 404 });
    // «Fin de prueba: qué hacen» (2026-12-26): sin simular → «no se pudo leer».
    // Ideas y mejoras (2026-12-06, _lib/sugerencias.js), detrás del embudo.
    if (String(url).includes("/rest/v1/sugerencias")) return Response.json({ code: "PGRST205" }, { status: 404 });
    throw new Error("fetch inesperado: " + url);
  };
  const env = { CRON_SECRET: "c", RESEND_API_KEY: "r", ADMIN_EMAIL: "admin@costaviva.invalid", RESEND_FROM_EMAIL: "avisos@costaviva.invalid", SUPABASE_SERVICE_ROLE_KEY: "svc" };
  try {
    const res = await informeEmail.onRequestPost({ env, request: new Request(`${ORIGEN}/informe-diario-email`, { method: "POST", headers: { "X-Cron-Secret": "c", "Content-Type": "application/json" }, body: JSON.stringify({ texto: "### 2026-12-02\n- Smoke test: OK\n" }) }) });
    assert.equal(res.status, 200);
    assert.match(enviados[0].text, /- Smoke test: OK\n- Errores en el navegador \(24 h\): 1 distintos, 4 veces\.\n  - 4× \/diario: <b>boom<\/b>\n- Embudo de 7 días \(solo email\): sin datos \(falta aplicar la migración 20261202200000_embudo_semanal\.sql\)\.\n- Fin de prueba: qué hacen: sin datos \(no se pudo leer\)\.\n- Ideas y mejoras nuevas: sin datos \(falta aplicar la migración 20261206120000_sugerencias\.sql\)\.\n$/);
    assert.match(enviados[0].html, /&lt;b&gt;boom&lt;\/b&gt;/);
    assert.doesNotMatch(enviados[0].html, /<b>boom/);
  } finally {
    globalThis.fetch = original;
  }
});

// ── assets/js/errores-navegador.js en el navegador (DOM mínimo, fetch de mentira) ─────────────

function navegador({ fetchFalla = false } = {}) {
  const listeners = {};
  const enviados = [];
  const crear = (tag) => ({ tagName: tag.toUpperCase(), style: {}, children: [], textContent: "", setAttribute() {}, appendChild(h) { this.children.push(h); return h; } });
  const document = { body: crear("body"), createElement: crear, addEventListener() {} };
  const window = {
    addEventListener: (t, f) => { listeners[t] = f; },
    fetch: (url, init) => { enviados.push({ url, init, cuerpo: JSON.parse(init.body) }); return fetchFalla ? Promise.reject(new Error("404")) : Promise.resolve({ status: 204 }); },
  };
  const ctx = vm.createContext({ window, document, location: { pathname: "/diario" }, navigator: {}, String, Math, JSON, Number });
  vm.runInContext(readFileSync(new URL("../assets/js/errores-navegador.js", import.meta.url), "utf8"), ctx);
  return { listeners, window, enviados };
}

test("errores-navegador.js manda el error limpio a /errores-navegador, igual que lo limpiaría el servidor", () => {
  const { listeners, window, enviados } = navegador();
  for (const [sucio] of SUCIOS) {
    listeners.error({ target: window, message: sucio, filename: `${ORIGEN}/assets/js/meteo.js?v=9`, lineno: 7 });
  }
  assert.equal(enviados.length, 5, "como mucho 5 por carga de página");
  for (let i = 0; i < 5; i++) {
    const { url, init, cuerpo } = enviados[i];
    assert.equal(url, "/errores-navegador");
    assert.equal(init.method, "POST");
    assert.equal(init.keepalive, true);
    assert.equal(init.credentials, "omit");
    assert.equal(cuerpo.mensaje, limpiarTexto(SUCIOS[i][0]), "el cliente limpia igual que el servidor");
    assert.equal(cuerpo.fichero, `${ORIGEN}/assets/js/meteo.js`);
    assert.equal(cuerpo.linea, 7);
    assert.equal(cuerpo.pagina, "/diario");
    assert.equal(cuerpo.tipo, "error");
  }
});

test("errores-navegador.js: cada error una vez, sin extensiones ni «Script error.», y promesas y scripts", () => {
  const { listeners, window, enviados } = navegador({ fetchFalla: true });
  const e = { target: window, message: "x is not defined", filename: `${ORIGEN}/a.js`, lineno: 1 };
  listeners.error(e);
  listeners.error(e);
  listeners.error({ target: window, message: "Script error.", filename: "", lineno: 0 });
  listeners.error({ target: window, message: "boom", filename: "chrome-extension://abc/x.js", lineno: 3 });
  listeners.error({ target: { tagName: "SCRIPT", src: "https://cdn.jsdelivr.net/npm/x@1.0.0/x.js?token=abc" } });
  const err = new Error("fallo de red");
  err.stack = `Error: fallo de red\n    at f (${ORIGEN}/assets/js/meteo.js:44:9)`;
  listeners.unhandledrejection({ reason: err });
  assert.deepEqual(enviados.map((x) => [x.cuerpo.tipo, x.cuerpo.mensaje, x.cuerpo.fichero, x.cuerpo.linea]), [
    ["error", "x is not defined", `${ORIGEN}/a.js`, 1],
    ["recurso", "No se pudo cargar un script", "https://cdn.jsdelivr.net/npm/x@1.0.0/x.js", null],
    ["promesa", "fallo de red", `${ORIGEN}/assets/js/meteo.js`, 44],
  ]);
});

test("errores-navegador.js sin fetch ni sendBeacon no rompe nada", () => {
  const listeners = {};
  const window = { addEventListener: (t, f) => { listeners[t] = f; } };
  const ctx = vm.createContext({ window, String });
  vm.runInContext(readFileSync(new URL("../assets/js/errores-navegador.js", import.meta.url), "utf8"), ctx);
  assert.doesNotThrow(() => listeners.error({ target: window, message: "x", filename: "/a.js", lineno: 1 }));
  assert.doesNotThrow(() => listeners.unhandledrejection({ reason: "y" }));
});
