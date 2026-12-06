// test/buzon.test.js — «💬 Ideas y mejoras» (2026-12-06). Lógica pura de
// assets/js/buzon.js, la línea del informe diario (functions/_lib/
// sugerencias.js) y comprobaciones estáticas de la migración, la RLS, los
// textos (es/en/pt) y las páginas. Sin red. Corre en tests.yml; la ventana de
// verdad se prueba en test/navegador/buzon.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tipoDispositivo, navegadorCorto, filaSugerencia, clasificarRespuesta, enviarFila, TIPOS, MAX_TEXTO } from "../assets/js/buzon.js";
import { resumenSugerencias, seccionSugerencias, recortar } from "../functions/_lib/sugerencias.js";
import { recuento } from "../assets/js/buzon-admin.js";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

test("tipo de dispositivo y navegador en corto, sin nada que identifique", () => {
  assert.equal(tipoDispositivo(IPHONE), "movil");
  assert.equal(tipoDispositivo(ANDROID), "movil");
  assert.equal(tipoDispositivo(IPAD), "tableta");
  assert.equal(tipoDispositivo(WIN), "ordenador");
  assert.equal(navegadorCorto(IPHONE), "Safari 18 · iOS 18");
  assert.equal(navegadorCorto(ANDROID), "Chrome 131 · Android 14");
  assert.equal(navegadorCorto(WIN), "Edge 131 · Windows");
  assert.equal(navegadorCorto(FIREFOX), "Firefox 133 · Linux");
  assert.ok(navegadorCorto("x".repeat(500)).length <= 80);
});

test("la fila: texto recortado a 2.000, página sin query, sin estado ni nota", () => {
  const f = filaSugerencia({ tipo: "mejora", texto: `  ${"a".repeat(2500)}  `, responder: true, usuario: "u1", pagina: "/diario?fecha=2026-12-06#x", idioma: "pt", ua: IPHONE, version: "1.2" });
  assert.equal(f.texto.length, MAX_TEXTO);
  assert.equal(f.pagina, "/diario");
  assert.equal(f.tipo, "mejora");
  assert.equal(f.idioma, "pt");
  assert.equal(f.dispositivo, "movil");
  assert.equal(f.version_app, "1.2");
  assert.ok(!("estado" in f) && !("nota_admin" in f));
  assert.equal(filaSugerencia({ tipo: "otra", texto: "   " }), null, "vacío no se manda");
  assert.equal(filaSugerencia({ tipo: "raro", texto: "hola" }).tipo, "otra");
  assert.equal(filaSugerencia({ tipo: "otra", texto: "hola", responder: false }).responder, false);
  assert.equal(filaSugerencia({ tipo: "otra", texto: "hola", idioma: "fr" }).idioma, null);
  assert.equal(filaSugerencia({ tipo: "otra", texto: "hola" }).version_app, null);
});

test("la ventana ofrece solo dos tipos (decisión de Mikel): algo no va bien y algo más", () => {
  assert.deepEqual(TIPOS, ["mejora", "otra"]);
});

test("respuestas de Supabase: ok, sin migración, límite, sin sesión y error", () => {
  assert.equal(clasificarRespuesta(201, ""), "ok");
  assert.equal(clasificarRespuesta(404, '{"code":"PGRST205","message":"Could not find the table \'public.sugerencias\'"}'), "no_disponible");
  assert.equal(clasificarRespuesta(400, '{"code":"42P01"}'), "no_disponible");
  assert.equal(clasificarRespuesta(400, '{"code":"P0001","message":"limite_diario_sugerencias"}'), "limite");
  assert.equal(clasificarRespuesta(401, '{"message":"JWT expired"}'), "sin_sesion");
  assert.equal(clasificarRespuesta(403, '{"code":"42501"}'), "error");
});

test("enviarFila: POST a la tabla con el token de la sesión y return=minimal", async () => {
  let pedido;
  const fetchImpl = async (url, opts) => { pedido = { url, opts }; return { ok: true, status: 201, text: async () => "" }; };
  const res = await enviarFila({ tipo: "otra", texto: "hola", user_id: "otro" }, { fetchImpl, sesion: { token: "tok", id: "u1" } });
  assert.equal(res, "ok");
  assert.match(pedido.url, /\/rest\/v1\/sugerencias$/);
  assert.equal(pedido.opts.method, "POST");
  assert.equal(pedido.opts.headers.Authorization, "Bearer tok");
  assert.equal(pedido.opts.headers.Prefer, "return=minimal");
  assert.equal(JSON.parse(pedido.opts.body).user_id, "u1", "siempre el de la sesión");
  assert.equal(await enviarFila({}, { fetchImpl, sesion: null }), "sin_sesion");
  const sinTabla = async () => ({ ok: false, status: 404, text: async () => '{"code":"PGRST205"}' });
  assert.equal(await enviarFila({ texto: "x" }, { fetchImpl: sinTabla, sesion: { token: "t", id: "u" } }), "no_disponible");
  await assert.rejects(enviarFila({ texto: "x" }, { fetchImpl: async () => { throw new TypeError("Failed to fetch"); }, sesion: { token: "t", id: "u" } }));
});

test("buzon.js: sin on*=, sin innerHTML con lo que escribe el usuario, cola sin conexión y borrador", () => {
  const js = leer("assets/js/buzon.js");
  assert.doesNotMatch(js, /\son[a-z]{3,}\s*=\s*["'`]/i);
  assert.match(js, /Cola\.encolar\(\{ tipo: "sugerencia"/);
  assert.match(js, /window\.addEventListener\("online"/);
  assert.match(js, /cv-buzon-borrador/);
  // Lo del usuario solo entra por textContent/value.
  assert.doesNotMatch(js, /innerHTML[^;]*(texto\.value|borrador\.texto)/);
  const admin = leer("assets/js/buzon-admin.js");
  assert.doesNotMatch(admin, /\.innerHTML/);
});

test("informe diario: «Ideas y mejoras nuevas» con los «algo no va bien» recortados, solo en el email", async () => {
  const filas = [
    { tipo: "mejora", texto: "El mapa no carga\nen el iPhone | a veces", pagina: "/" },
    { tipo: "otra", texto: "Me encantaría ver las mareas de Asturias" },
    { tipo: "otra", texto: "Gracias" },
    { tipo: "mejora", texto: "x".repeat(400), pagina: "/diario" },
  ];
  const texto = seccionSugerencias({ estado: "ok", filas });
  assert.match(texto, /^- Ideas y mejoras nuevas: 4 \(2 «algo no va bien», 2 otras\)/);
  assert.match(texto, /🔧 El mapa no carga en el iPhone \/ a veces \(\/\)/);
  assert.doesNotMatch(texto, /Asturias/, "solo el texto de los «algo no va bien»");
  assert.ok(texto.split("\n").every((l) => l.length < 260));
  assert.equal(recortar("a".repeat(10), 5), "aaaa…");
  assert.match(seccionSugerencias({ estado: "ok", filas: [] }), /: 0 \(0 «algo no va bien», 0 otras\)/);
  assert.match(seccionSugerencias(await resumenSugerencias({})), /sin datos \(falta SUPABASE_SERVICE_ROLE_KEY/);
  const env = { SUPABASE_SERVICE_ROLE_KEY: "k" };
  let url;
  const r = await resumenSugerencias(env, { ahora: Date.UTC(2026, 11, 6, 7), fetchImpl: async (u) => { url = u; return { ok: true, json: async () => filas }; } });
  assert.equal(r.filas.length, 4);
  assert.match(url, /creado_en=gte\.2026-12-05T07%3A00%3A00\.000Z/);
  assert.match(seccionSugerencias(await resumenSugerencias(env, { fetchImpl: async () => ({ ok: false, status: 404, text: async () => '{"code":"PGRST205"}' }) })), /falta aplicar la migración 20261206120000_sugerencias\.sql/);
  assert.match(seccionSugerencias(await resumenSugerencias(env, { fetchImpl: async () => { throw new Error("red"); } })), /no se pudo leer/);
  // Va en el email y nunca en el Issue (daily-report.yml no lo toca).
  assert.match(leer("functions/informe-diario-email.js"), /seccionSugerencias\(await resumenSugerencias\(env\)\)/);
  assert.doesNotMatch(leer(".github/workflows/daily-report.yml"), /sugerencias/i);
  assert.equal(recuento([{ tipo: "mejora" }, { tipo: "otra" }]), "2 (1 «algo no va bien», 1 otra)");
});

test("migración: tabla privada, solo insertar y leer lo suyo, límite, cascada y RPC de admin", () => {
  const sql = leer("supabase/migrations/20261206120000_sugerencias.sql");
  assert.match(sql, /references auth\.users \(id\) on delete cascade/);
  assert.match(sql, /alter table public\.sugerencias enable row level security/);
  assert.match(sql, /for insert to authenticated with check \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /for select to authenticated using \(user_id = auth\.uid\(\)\)/);
  assert.doesNotMatch(sql, /for (update|delete|all)/i, "ni editar ni borrar");
  assert.match(sql, /revoke all on public\.sugerencias from public, anon, authenticated/);
  assert.doesNotMatch(sql, /grant [^;]*(update|delete)[^;]*on public\.sugerencias/i);
  assert.doesNotMatch(sql, /grant [^;]* to anon/i);
  assert.match(sql, /grant select \([^)]*\)\s+on public\.sugerencias to authenticated/);
  assert.doesNotMatch(sql.match(/grant select \(([^)]*)\)/)[1], /nota_admin/, "la nota interna no la ve el usuario");
  assert.match(sql, /if n >= 10 then/);
  assert.match(sql, /new\.estado := 'nueva';/);
  assert.match(sql, /tipo in \('idea', 'mejora', 'otra'\)/);
  for (const f of ["admin_sugerencias", "admin_marcar_sugerencia", "sugerencias_antes_insertar"]) {
    const cuerpo = sql.slice(sql.indexOf(`function public.${f}(`));
    assert.match(cuerpo.slice(0, 600), /security definer\s+set search_path = public, pg_temp/, f);
  }
  assert.equal((sql.match(/if not public\.es_admin\(\) then/g) || []).length, 2);
  assert.match(sql, /'email', case when s\.responder then u\.email end/);
  assert.doesNotMatch(sql, /^\s*(begin|commit);/im);
});

test("baseline-seguridad.json y pruebas-rls/config.sql llevan la tabla", () => {
  const base = JSON.parse(leer("supabase/baseline-seguridad.json"));
  const t = base.tablas.find((x) => x.tablename === "sugerencias");
  assert.ok(t?.rls_enabled);
  assert.deepEqual(t.policies.map((p) => [p.name, p.cmd, p.roles.join()]).sort(), [
    ["cada usuario inserta solo sus sugerencias", "a", "authenticated"],
    ["cada usuario ve solo sus sugerencias", "r", "authenticated"],
  ]);
  const sql = leer("supabase/migrations/20261206120000_sugerencias.sql");
  for (const p of t.policies) assert.ok(sql.includes(`create policy "${p.name}"`), p.name);
  const config = leer(".github/scripts/pruebas-rls/config.sql");
  assert.match(config, /rls_prueba\.estricta[^;]*'public\.sugerencias'/);
  assert.match(config, /'public\.sugerencias', 'tipo', \$\$'idea'\$\$/);
});

test("las 4 pantallas: entrada en el menú 👤, enlace al pie y el módulo", () => {
  for (const f of ["index.html", "diario.html", "alarma.html", "grupos.html"]) {
    const html = leer(f);
    assert.match(html, /<button type="button" id="btnBuzon" data-i18n="buzon\.menu">💬 Ideas y mejoras<\/button>/, f);
    assert.match(html, /class="enlace-buzon" data-buzon-abrir data-i18n="buzon\.menu">💬 Ideas y mejoras</, f);
    assert.match(html, /<script type="module" src="\/assets\/js\/buzon\.js"><\/script>/, f);
    const menu = html.slice(html.indexOf('id="cuentaMenuDropdown"'), html.indexOf("data-i18n-selector"));
    assert.ok(menu.includes('id="btnBuzon"'), `${f}: dentro del menú de cuenta`);
  }
  assert.match(leer("admin.html"), /id="ideas">💬 Ideas y mejoras<\/h2>/);
});

test("textos en es, en y pt", () => {
  const dic = {};
  for (const i of ["es", "en", "pt"]) {
    const s = leer(`assets/i18n/${i}.js`);
    dic[i] = JSON.parse(s.slice(s.indexOf("\n{\n") + 1, s.lastIndexOf("\n}\n") + 2));
  }
  const claves = Object.keys(dic.es).filter((k) => k.startsWith("buzon."));
  assert.ok(claves.length >= 15);
  for (const k of claves) for (const i of ["en", "pt"]) assert.ok(dic[i][k], `${i}: ${k}`);
  assert.equal(dic.es["buzon.menu"], "💬 Ideas y mejoras");
  assert.equal(dic.en["buzon.menu"], "💬 Ideas & improvements");
  assert.equal(dic.pt["buzon.menu"], "💬 Ideias e melhorias");
  assert.equal(dic.es["buzon.tipo.mejora"], "🔧 Algo no va bien");
  assert.equal(dic.es["buzon.tipo.otra"], "💬 ¿Algo más que quieras contarnos?");
  assert.equal(dic.en["buzon.tipo.mejora"], "🔧 Something isn't working right");
  assert.equal(dic.pt["buzon.tipo.otra"], "💬 Mais alguma coisa que nos queira contar?");
  assert.equal(dic.es["buzon.gracias"], "¡Gracias! Lo leemos todo.");
  assert.equal(dic.es["buzon.rgpd"], "Guardamos tu mensaje para mejorar la app. Si marcas la casilla, podremos escribirte.");
  assert.match(dic.es["buzon.no_disponible"], /^Todavía no disponible/);
  for (const f of ["privacidad.html", "en/privacidad.html", "pt/privacidad.html"]) assert.match(leer(f), /id="ideas-y-mejoras"/, f);
});
