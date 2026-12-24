// Captación (2026-10-09): origen de las altas, contador de visitas propio,
// métricas semanales e "Invita a un amigo". Lógica pura, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import * as O from "../assets/js/origen.js";
import * as V from "../functions/_lib/visitas.js";
import { lineasInforme, filasTabla, textoPct, textoPorFuente, textoSemana, semanaCerrada } from "../assets/js/metricas-captacion.js";
import { enlaceAmigo, enlaceWhatsapp, textoResumen } from "../assets/js/invitar-amigo.js";
import { diasExtraPorReferidos, idsDeMetadata, compartenTarjeta, hashHex, premiarReferido, CREDITO_MES_CENTIMOS } from "../functions/_lib/referidos.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const SQL_ORIGEN = leer("supabase/migrations/20261009100000_captacion_origen_visitas.sql") + leer("supabase/migrations/20261011220000_visitas_en.sql")
  + leer("supabase/migrations/20261214090000_embudo_portugal.sql") + leer("supabase/migrations/20261218120000_visitas_vacia.sql");

test("las listas de fuentes coinciden en el navegador, el servidor y la base de datos", () => {
  assert.deepEqual(O.FUENTES, V.FUENTES);
  const enSql = SQL_ORIGEN.match(/fuente in \(\s*([^)]*)\)/)[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  for (const f of O.FUENTES) assert.ok(enSql.includes(f), `${f} falta en la migración`);
  for (const p of V.PAGINAS_CONTADAS) assert.ok(SQL_ORIGEN.includes(`'${p}'`), `${p} falta en la migración`);
});

test("visitas de NZ: /en/spots, /en/tides y /en/species se cuentan aparte (KPIs por país)", () => {
  assert.equal(V.paginaContada("/en/tides/nz-piha"), "en_tides");
  assert.equal(V.paginaContada("/en/spots"), "en_spots");
  assert.equal(V.paginaContada("/en/species/snapper"), "en_species");
  assert.equal(V.paginaContada("/en"), null);
  assert.equal(V.paginaContada("/mareas/bakio"), "mareas");
  // Portugal (2026-12-13): /pt/ también, aparte.
  assert.equal(V.paginaContada("/pt/mareas/peniche"), "pt_mareas");
  assert.equal(V.paginaContada("/pt/spots/region/portugal"), "pt_spots");
  assert.equal(V.paginaContada("/pt/especies"), "pt_especies");
  assert.equal(V.paginaContada("/pt"), null);
  // «Esvazia o mar» (2026-12-18): página 3D, aparte (campaña de la zona).
  assert.equal(V.paginaContada("/pt/esvazia-o-mar/nazare"), "vacia");
});

test("origen: UTM, alias, referrer y descarte de datos personales", () => {
  assert.deepEqual(O.origenDeVisita({ search: "?utm_source=IG&utm_medium=social&utm_campaign=20261013-condiciones-bakio", pathname: "/empieza" }),
    { fuente: "instagram", medio: "social", campana: "20261013-condiciones-bakio", pagina: "empieza" });
  // Un email metido en la campaña no pasa.
  assert.equal(O.origenDeVisita({ search: "?utm_source=facebook&utm_campaign=pepe@gmail.com" }).campana, null);
  assert.equal(O.normalizarFuente("tiktok"), "otro");
  assert.deepEqual(O.origenDeVisita({ referrer: "https://www.google.es/search?q=x", pathname: "/mareas/bakio" }),
    { fuente: "google", medio: "organico", campana: null, pagina: "mareas" });
  assert.equal(O.origenDeVisita({ referrer: "https://l.instagram.com/?u=x" }).fuente, "instagram");
  // Navegación interna o directa: no hay origen (no pisa el primer contacto).
  assert.equal(O.origenDeVisita({ referrer: "https://costaviva.org/mareas" }), null);
  assert.equal(O.origenDeVisita({}), null);
  // Con código de amigo, la fuente es "referido".
  assert.equal(O.origenDeVisita({ search: "?ref=ABCD2345" }).fuente, "referido");
  assert.equal(O.normalizarRef("abcd-2345"), "ABCD2345");
  assert.equal(O.normalizarRef("ABCD1234"), null); // 1 no está en el alfabeto
  assert.equal(O.limpiarOrigen({ fuente: "instagram", medio: "x", campana: "Hola Mundo", pagina: "admin", email: "a@b.c" }).campana, null);
  assert.equal("email" in O.limpiarOrigen({ fuente: "instagram", email: "a@b.c" }), false);
});

test("primer contacto: no se pisa en 90 días y caduca después", () => {
  const datos = {};
  const ls = { getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = v; } };
  const t0 = Date.UTC(2026, 9, 1);
  assert.equal(O.guardarPrimerContacto({ fuente: "instagram", campana: "a" }, t0, ls), true);
  assert.equal(O.guardarPrimerContacto({ fuente: "google" }, t0 + 86400000, ls), false);
  assert.equal(O.leerPrimerContacto(t0 + 86400000, ls).fuente, "instagram");
  assert.equal(O.leerPrimerContacto(t0 + 91 * 86400000, ls), null);
  assert.equal(O.guardarPrimerContacto({ fuente: "google" }, t0 + 91 * 86400000, ls), true);
  // Sin almacenamiento, nunca rompe.
  assert.equal(O.guardarPrimerContacto({ fuente: "google" }, t0, null), false);
});

function peticion(url, cab = {}) {
  return { method: "GET", url, headers: new Headers({ "user-agent": "Mozilla/5.0 (iPhone)", ...cab }) };
}
const html200 = { status: 200, headers: new Headers({ "content-type": "text/html; charset=utf-8" }) };

test("contador de visitas: qué cuenta y con qué datos", () => {
  assert.deepEqual(V.visitaAContar(peticion("https://costaviva.org/empieza?utm_source=instagram&utm_campaign=20261013-x"), html200),
    { p_pagina: "empieza", p_fuente: "instagram", p_campana: "20261013-x" });
  assert.equal(V.visitaAContar(peticion("https://costaviva.org/mareas/bakio", { referer: "https://www.google.com/" }), html200).p_fuente, "google");
  assert.equal(V.visitaAContar(peticion("https://costaviva.org/spots"), html200).p_fuente, "directo");
  // No cuentan: robots, navegación interna, páginas privadas, no-HTML, errores, precargas.
  assert.equal(V.visitaAContar(peticion("https://costaviva.org/spots", { "user-agent": "Googlebot/2.1" }), html200), null);
  assert.equal(V.visitaAContar(peticion("https://costaviva.org/spots", { referer: "https://costaviva.org/mareas" }), html200), null);
  assert.equal(V.visitaAContar(peticion("https://costaviva.org/diario"), html200), null);
  assert.equal(V.visitaAContar(peticion("https://costaviva.org/mareas"), { status: 404, headers: html200.headers }), null);
  assert.equal(V.visitaAContar(peticion("https://costaviva.org/mareas", { "sec-purpose": "prefetch" }), html200), null);
  assert.equal(V.visitaAContar({ ...peticion("https://costaviva.org/mareas"), method: "POST" }, html200), null);
});

test("el botón de alta de las páginas públicas lleva la fuente de quien llega de fuera", () => {
  const visita = { p_pagina: "mareas", p_fuente: "google", p_campana: null };
  assert.equal(V.hrefConOrigen("/login?alta=1", visita), "/login?alta=1&utm_source=google&utm_medium=organico&utm_campaign=web-mareas");
  assert.equal(V.hrefConOrigen("/login?alta=1", { ...visita, p_fuente: "directo" }), "/login?alta=1");
  assert.equal(V.hrefConOrigen("/otra", visita), "/otra");
});

test("contarVisita nunca lanza aunque Supabase falle", async () => {
  await V.contarVisita({ p_pagina: "mareas", p_fuente: "google" }, { url: "https://x", anonKey: "k", fetchImpl: async () => { throw new Error("red"); } });
  let cuerpo;
  await V.contarVisita({ p_pagina: "mareas", p_fuente: "google", p_campana: null }, { url: "https://x", anonKey: "k", fetchImpl: async (u, o) => { cuerpo = JSON.parse(o.body); return { ok: true }; } });
  assert.deepEqual(cuerpo, { p_pagina: "mareas", p_fuente: "google", p_campana: null });
});

test("/empieza es pública; login y empieza guardan el origen", () => {
  assert.equal(esRutaPermitida("/empieza"), true);
  assert.equal(esRutaPermitida("/empieza.html"), true);
  const login = leer("login.html");
  assert.match(login, /capturarOrigen\(\)/);
  assert.match(login, /origen: leerPrimerContacto\(\)/);
  assert.match(login, /ref: leerRef\(\)/);
  // Desde el 2026-12-24 el alta está en la propia /empieza: Google sigue en /login.
  assert.match(leer("empieza.html"), /href="\/login\?alta=1&amp;continuar=google"/);
  // Desde el 2026-11-20 la visita se cuenta desde el navegador (baliza).
  assert.match(leer("functions/_middleware.js"), /conScriptVisita\(/);
  assert.match(leer("functions/contar-visita.js"), /context\.waitUntil\(contarVisita/);
  assert.equal(esRutaPermitida("/contar-visita"), true);
});

test("baliza de visitas: misma decisión que antes, solo desde nuestra web y sin robots", () => {
  const baliza = (cuerpo, cab = {}) => V.visitaDeBaliza(cuerpo, new Request("https://costaviva.org/contar-visita", {
    method: "POST", headers: { origin: "https://costaviva.org", "user-agent": "Mozilla/5.0 (iPhone)", ...cab },
  }));
  assert.deepEqual(baliza({ ruta: "/mareas/bakio", referer: "https://www.google.com/" }), { p_pagina: "mareas", p_fuente: "google", p_campana: null });
  assert.equal(baliza({ ruta: "/spots" }).p_fuente, "directo");
  assert.equal(baliza({ ruta: "/empieza?utm_source=instagram&utm_campaign=bf" }).p_campana, "bf");
  // Navegar dentro de la web, páginas no contadas, robots, otra web o ruta rara: nada.
  assert.equal(baliza({ ruta: "/spots", referer: "https://costaviva.org/mareas" }), null);
  assert.equal(baliza({ ruta: "/diario" }), null);
  assert.equal(baliza({ ruta: "/spots" }, { "user-agent": "Googlebot/2.1" }), null);
  assert.equal(baliza({ ruta: "/spots" }, { origin: "https://otra.web" }), null);
  assert.equal(baliza({ ruta: "//otra.web/spots" }), null);
  assert.equal(baliza({ ruta: "/spots" }, { cookie: "cv_interno=1" }), null);
  assert.match(V.SCRIPT_VISITA, /src="\/assets\/js\/visita\.js"/);
  const js = leer("assets/js/visita.js").replace(/^\s*\/\/.*$/gm, "");
  assert.match(js, /navigator\.webdriver/);
  assert.doesNotMatch(js, /cookie|localStorage|userAgent/);
});

const METRICAS = {
  norte: { pruebas_terminadas: 8, pagan: 2, pct: 25 },
  semanas: [
    { semana: "2026-10-05", visitas: 10, visitas_por_fuente: { instagram: 7, google: 3 }, altas: 2, altas_confirmadas: 1, altas_por_fuente: { instagram: 1 }, invitaciones_canjeadas: 0, amigos_apuntados: 1, amigos_que_pagan: 0, pruebas_terminadas: 0, pagan: 0, base_s2: 0, activos_s2: 0, base_s4: 0, activos_s4: 0 },
    { semana: "2026-09-28", visitas: 40, visitas_por_fuente: { google: 30, instagram: 10 }, altas: 5, altas_confirmadas: 4, altas_por_fuente: { google: 3, desconocido: 1 }, invitaciones_canjeadas: 1, amigos_apuntados: 0, amigos_que_pagan: 1, pruebas_terminadas: 4, pagan: 1, base_s2: 0, activos_s2: 0, base_s4: 0, activos_s4: 0 },
    { semana: "2026-09-21", visitas: 0, visitas_por_fuente: {}, altas: 4, altas_confirmadas: 4, altas_por_fuente: {}, invitaciones_canjeadas: 0, amigos_apuntados: 0, amigos_que_pagan: 0, pruebas_terminadas: 4, pagan: 1, base_s2: 4, activos_s2: 3, base_s4: 0, activos_s4: 0 },
  ],
};

test("métricas: informe de los lunes y tabla de admin", () => {
  assert.equal(textoPct(1, 4), "25 % (1/4)");
  assert.equal(textoPct(0, 0), "—");
  assert.equal(textoPct(1, 3), "33,3 % (1/3)");
  assert.equal(textoPorFuente({ google: 3, instagram: 7, x: 0 }), "instagram 7 · google 3");
  assert.equal(textoSemana("2026-09-28"), "28/9–4/10");
  assert.equal(semanaCerrada(METRICAS).semana, "2026-09-28");
  const l = lineasInforme(METRICAS).join("\n");
  assert.match(l, /Prueba → pago \(últimas 3 semanas\): 25 % \(2\/8\)/);
  assert.match(l, /Visitas a páginas públicas: 40 \(google 30 · instagram 10\)/);
  assert.match(l, /semana 2: 75 % \(3\/4\), altas del 21\/9/);
  assert.match(l, /semana 4: aún sin cohortes/);
  assert.match(lineasInforme(null)[0], /Sin datos/);
  assert.equal(filasTabla(METRICAS).length, 3);
  assert.equal(filasTabla(METRICAS)[0].length, 10);
});

test("Invita a un amigo: enlace, textos y premio", async () => {
  const e = enlaceAmigo("ABCD2345");
  assert.equal(e, "https://costaviva.org/empieza?ref=ABCD2345&utm_source=referido&utm_medium=referido&utm_campaign=amigo");
  assert.equal(enlaceAmigo("<script>"), null);
  assert.match(enlaceWhatsapp(e), /^https:\/\/wa\.me\/\?text=/);
  assert.equal(textoResumen({ activo: true, apuntados: 1, meses_ganados: 2, meses_pendientes: 0 }), "1 amigo se ha apuntado con tu enlace · has ganado 2 meses gratis.");
  assert.equal(diasExtraPorReferidos(2), 60);
  assert.equal(diasExtraPorReferidos(9), 90);
  const u = "4531509f-a2a3-4aa1-9184-0ff9a2069d6d";
  assert.deepEqual(idsDeMetadata(`${u},nada,${u}`), [u, u]);
  assert.equal(compartenTarjeta(["a", "b"], ["c", "b"]), true);
  assert.equal(compartenTarjeta(["a"], [null, "c"]), false);
  assert.match(await hashHex("x"), /^[0-9a-f]{64}$/);
  assert.equal(CREDITO_MES_CENTIMOS, 399);
});

test("premio: saldo en Stripe con clave de idempotencia y misma tarjeta detectada", async () => {
  const u = "4531509f-a2a3-4aa1-9184-0ff9a2069d6d";
  const llamadas = [];
  const respuesta = (d) => ({ ok: true, json: async () => d, text: async () => JSON.stringify(d) });
  const falso = (decision) => async (url, o = {}) => {
    llamadas.push({ url, o });
    if (url.endsWith("/rpc/referido_pendiente_de")) return respuesta({ id: "r1", referidor_id: "x", referidor_customer: "cus_REF" });
    if (url.includes("/customers/cus_AMIGO/payment_methods")) return respuesta({ data: [{ card: { fingerprint: "F1" } }] });
    if (url.includes("/customers/cus_REF/payment_methods")) return respuesta({ data: [{ card: { fingerprint: decision.tarjetaRef } }] });
    if (url.endsWith("/rpc/referido_resolver_pago")) return respuesta(JSON.parse(o.body).p_misma_tarjeta ? { resultado: "rechazado", motivo: "misma_tarjeta" } : { resultado: "saldo", referidor_customer: "cus_REF" });
    if (url.includes("/balance_transactions")) return respuesta({ id: "cbtxn_1" });
    if (url.endsWith("/rpc/referido_marcar_recompensa")) return respuesta(true);
    throw new Error(`inesperado ${url}`);
  };
  const r = await premiarReferido({ serviceRoleKey: "k", stripeKey: "sk", userId: u, customerAmigo: "cus_AMIGO", fetchImpl: falso({ tarjetaRef: "F9" }) });
  assert.equal(r.resultado, "saldo");
  const saldo = llamadas.find((l) => l.url.includes("/balance_transactions"));
  assert.equal(saldo.o.headers["Idempotency-Key"], "costaviva-referido-r1");
  assert.match(saldo.o.body, /amount=-399/);
  llamadas.length = 0;
  const r2 = await premiarReferido({ serviceRoleKey: "k", stripeKey: "sk", userId: u, customerAmigo: "cus_AMIGO", fetchImpl: falso({ tarjetaRef: "F1" }) });
  assert.equal(r2.resultado, "rechazado");
  assert.equal(llamadas.some((l) => l.url.includes("/balance_transactions")), false);
});

test("migraciones de captación: RLS, search_path y EXECUTE mínimo", () => {
  const ficheros = ["20261009100000_captacion_origen_visitas", "20261009110000_invita_a_un_amigo", "20261009120000_metricas_captacion", "20261009130000_programador_marketing"];
  for (const f of ficheros) {
    const sql = leer(`supabase/migrations/${f}.sql`);
    assert.doesNotMatch(sql, /disable\s+row\s+level\s+security/i);
    assert.doesNotMatch(sql, /^\s*(begin|commit)\s*;/im, `${f}: sin BEGIN/COMMIT`);
    const definer = [...sql.matchAll(/create or replace function (public\.\w+)\(([^)]*)\)[\s\S]*?security definer\s*\n\s*set search_path/g)].map((m) => m[1]);
    const todas = [...sql.matchAll(/create or replace function (public\.\w+)\([\s\S]*?\$\$;/g)];
    for (const m of todas) {
      if (!/security definer/.test(m[0])) continue;
      assert.match(m[0], /set search_path/, `${m[1]} sin search_path`);
      assert.ok(new RegExp(`revoke all on function ${m[1].replace(".", "\\.")}\\([^)]*\\) from public`).test(sql), `${m[1]} sin revoke`);
    }
    assert.ok(definer.length >= 0);
    for (const t of sql.matchAll(/create table if not exists (public\.\w+)/g)) {
      assert.match(sql, new RegExp(`alter table ${t[1].replace(".", "\\.")} enable row level security`), `${t[1]} sin RLS`);
    }
  }
  // Sin emails en claro en referidos; contar_visita_publica es la única anon.
  const amigo = leer("supabase/migrations/20261009110000_invita_a_un_amigo.sql");
  assert.doesNotMatch(amigo.match(/create table if not exists public\.referidos \(([\s\S]*?)\);/)[1], /\bemail text/);
  assert.match(SQL_ORIGEN, /anon-ok/);
  const baseline = JSON.parse(leer("supabase/baseline-seguridad.json"));
  for (const t of ["origen_altas", "visitas_publicas", "ajustes_app", "codigos_referido", "referidos"]) {
    const fila = baseline.tablas.find((x) => x.tablename === t);
    assert.ok(fila && fila.rls_enabled && fila.policies.length === 0, `${t} en el baseline del vigía`);
  }
});

test("visitas internas: el navegador del administrador (cookie cv_interno=1) no cuenta (2026-10-12)", async () => {
  const { visitaAContar, esVisitaInterna, COOKIE_INTERNA } = await import("../functions/_lib/visitas.js");
  const res = new Response("x", { status: 200, headers: { "content-type": "text/html" } });
  const req = (cookie) => new Request("https://costaviva.org/mareas", { headers: { "user-agent": "Mozilla/5.0 (iPhone)", ...(cookie ? { cookie } : {}) } });
  assert.ok(visitaAContar(req(""), res), "una visita normal cuenta");
  assert.equal(visitaAContar(req("a=1; cv_interno=1"), res), null, "la del administrador no");
  assert.equal(esVisitaInterna("xcv_interno=1"), false);
  assert.equal(COOKIE_INTERNA, "cv_interno");
  const html = (await import("node:fs")).readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /document\.cookie = "cv_interno=1; Max-Age=31536000; Path=\/; Secure; SameSite=Lax"/);
});

test("pasos del embudo: clic en la llamada, alta empezada y alta enviada", () => {
  const baliza = (cuerpo, cab = {}) => V.visitaDeBaliza(cuerpo, new Request("https://costaviva.org/contar-visita", {
    method: "POST", headers: { origin: "https://costaviva.org", "user-agent": "Mozilla/5.0 (iPhone)", ...cab },
  }));
  // Clic en una ficha: campaña = tipo de página; fuente = de dónde llegó a ella.
  assert.deepEqual(baliza({ paso: "cta", ruta: "/en/spots/raglan", referer: "https://www.google.co.nz/" }), { p_pagina: "paso_cta", p_fuente: "google", p_campana: "en_spots" });
  // Navegando dentro de la web cuenta igual (el paso no es una visita nueva).
  assert.equal(baliza({ paso: "cta", ruta: "/mareas/bakio", referer: "https://costaviva.org/spots" }).p_fuente, "directo");
  // En el alta, la fuente y la campaña vienen de las UTM que pone hrefConOrigen.
  assert.deepEqual(baliza({ paso: "alta", ruta: "/login?alta=1&utm_source=google&utm_medium=organico&utm_campaign=web-spots" }), { p_pagina: "paso_alta", p_fuente: "google", p_campana: "web-spots" });
  assert.equal(baliza({ paso: "alta_ok", ruta: "/login?alta=1" }).p_pagina, "paso_alta_ok");
  // Pasos desconocidos, robots, otra web o la cookie interna: nada.
  assert.equal(baliza({ paso: "pagar", ruta: "/login" }), null);
  assert.equal(baliza({ paso: "cta", ruta: "/spots" }, { "user-agent": "Googlebot/2.1" }), null);
  assert.equal(baliza({ paso: "cta", ruta: "/spots" }, { origin: "https://otra.web" }), null);
  assert.equal(baliza({ paso: "cta", ruta: "//otra.web" }), null);
  assert.equal(baliza({ paso: "alta", ruta: "/login" }, { cookie: "cv_interno=1" }), null);
});

test("el script del contador va también al navegar dentro de la web (pasos del embudo)", () => {
  const html = { status: 200, headers: new Headers({ "content-type": "text/html" }) };
  assert.equal(V.conContador(new Request("https://costaviva.org/login?alta=1"), html), true);
  assert.equal(V.conContador(new Request("https://costaviva.org/en/spots/raglan"), html), true);
  assert.equal(V.conContador(new Request("https://costaviva.org/diario"), html), false);
  assert.equal(V.conContador(new Request("https://costaviva.org/spots"), { status: 404, headers: html.headers }), false);
  assert.match(leer("functions/_middleware.js"), /visita \|\| conContador\(request, original\)/);
  assert.match(leer("login.html"), /pasoEmbudo\("alta_ok"\)/);
  assert.match(leer("login.html"), /window\.cvPaso\?\.\(nombre, origen \|\| undefined\)/);
  assert.match(leer("assets/js/visita.js"), /a\[href\^="\/login\?alta=1"\]/);
});

test("botón a la app arriba en las fichas, en el idioma de la página", async () => {
  const { ctaArriba } = await import("../functions/_lib/seo/base.js");
  assert.match(ctaArriba("en", "spot"), /href="\/login\?alta=1">See today&#39;s fishing score|href="\/login\?alta=1">See today's fishing score/);
  assert.match(ctaArriba("es", "marea"), /gratis 14 días/);
  assert.match(ctaArriba("pt"), /pesqueiro/);
  for (const f of ["paginas.js", "paginas-pt.js", "paginas-en.js"]) assert.match(leer(`functions/_lib/seo/${f}`), /ctaArriba\("(es|pt|en)"/);
});

// 2026-12-22 (alta con Google primero): sin cursor en el email (la llamada
// es Google) y el botón del email de contorno, como alternativa.
test("alta: CAPTCHA solo si hace falta, sin cursor en el email y el botón del email como alternativa", () => {
  const h = leer("login.html");
  assert.match(h, /appearance: "interaction-only"/);
  assert.doesNotMatch(h, /emailRegistro"\)\.focus\(/);
  assert.match(h, /id="btnContinuarRegistro" data-i18n="login\.continuar_email"/);
  for (const l of ["es", "en", "pt"]) {
    const t = leer(`assets/i18n/${l}.js`);
    for (const k of ["login.continuar_email", "login.alta_titulo", "login.alta_sub", "login.ya_cuenta_pregunta", "login.placeholder_email"]) assert.ok(t.includes(`"${k}"`), `${l} ${k}`);
  }
});

test("entrar con Google: botón en alta y entrar, aviso de condiciones y vuelta sin pedir contraseña", () => {
  const h = leer("login.html");
  assert.match(h, /id="btnGoogleAlta"/);
  assert.match(h, /id="btnGoogleLogin"/);
  assert.match(h, /signInWithOAuth\(\{\s*provider: "google"/);
  assert.match(h, /redirectTo: `\$\{window\.location\.origin\}\/login\?google=1`/);
  // La vuelta de Google se trata antes que el ?code= de los enlaces de email.
  assert.ok(h.indexOf('query.get("google") === "1"') < h.indexOf("await trasEnlaceEmail(recuperar);"));
  // Alta con Google (2026-12-10): pulsarlo con el aviso a la vista es la
  // aceptación; se guarda en este navegador y, al volver, en el metadato.
  assert.match(h, /function iniciarGoogle\(\) \{\n[^\n]*\n  pasoEmbudo\("alta_google"\);\n  irAGoogle\(new Date\(\)\);/);
  assert.match(h, /updateUser\(\{ data: \{ \.\.\.metadatosAceptacion\(/);
  // Cuenta nueva por Google: también el idioma (emails en su idioma, 2026-12-13).
  assert.match(h, /idiomaNuevo = esCuentaNueva\(session\.user\)/);
  assert.match(h, /fijar_uso_capturas_estadisticas", \{ p_usar: true \}/);
  for (const l of ["es", "en", "pt"]) {
    const t = leer(`assets/i18n/${l}.js`);
    for (const k of ["login.google", "login.o_email", "login.google_error"]) assert.ok(t.includes(`"${k}"`), `${l} ${k}`);
  }
});

// Alta más corta (2026-12-10): cuatro pasos más del embudo, mismas listas
// cerradas; la fuente y la campaña pueden venir del primer contacto.
test("pasos del alta: vista, error, Google y enlace, con el origen del primer contacto", () => {
  const baliza = (cuerpo, cab = {}) => V.visitaDeBaliza(cuerpo, new Request("https://costaviva.org/contar-visita", {
    method: "POST", headers: { origin: "https://costaviva.org", "user-agent": "Mozilla/5.0 (iPhone)", ...cab },
  }));
  assert.deepEqual(V.PASOS, {
    cta: "paso_cta", alta: "paso_alta", alta_ok: "paso_alta_ok",
    alta_vista: "paso_alta_vista", alta_error: "paso_alta_error", alta_google: "paso_alta_google", alta_enlace: "paso_alta_enlace",
  });
  // Nombres válidos para la columna pagina (minúsculas y guion bajo).
  for (const p of Object.values(V.PASOS)) assert.match(p, /^paso_[a-z_]+$/);
  assert.deepEqual(baliza({ paso: "alta_vista", ruta: "/login?alta=1" }), { p_pagina: "paso_alta_vista", p_fuente: "directo", p_campana: null });
  // Con el primer contacto, manda él (aunque la URL no lleve UTM).
  assert.deepEqual(baliza({ paso: "alta_vista", ruta: "/login?alta=1", origen: { fuente: "instagram", campana: "20261209-reel" } }),
    { p_pagina: "paso_alta_vista", p_fuente: "instagram", p_campana: "20261209-reel" });
  assert.deepEqual(baliza({ paso: "alta_enlace", ruta: "/login", origen: { fuente: "google", campana: null } }),
    { p_pagina: "paso_alta_enlace", p_fuente: "google", p_campana: null });
  assert.equal(baliza({ paso: "alta_error", ruta: "/login?alta=1" }).p_pagina, "paso_alta_error");
  assert.equal(baliza({ paso: "alta_google", ruta: "/login?alta=1" }).p_pagina, "paso_alta_google");
  // Un origen fuera de las listas no cuela nada (ni emails en la campaña).
  assert.deepEqual(baliza({ paso: "alta_vista", ruta: "/login?alta=1&utm_source=facebook", origen: { fuente: "mi@email.com", campana: "x" } }),
    { p_pagina: "paso_alta_vista", p_fuente: "facebook", p_campana: null });
  assert.deepEqual(baliza({ paso: "alta_vista", ruta: "/login", origen: { fuente: "google", campana: "pepe@gmail.com" } }),
    { p_pagina: "paso_alta_vista", p_fuente: "google", p_campana: null });
  // El clic en la llamada no usa el origen (su campaña es el tipo de página).
  assert.equal(baliza({ paso: "cta", ruta: "/spots", origen: { fuente: "instagram" } }).p_campana, "spots");
  // Nombres raros del objeto no son pasos.
  assert.equal(baliza({ paso: "toString", ruta: "/login" }), null);
  assert.equal(baliza({ paso: "__proto__", ruta: "/login" }), null);
  // login.html los manda en su sitio.
  const h = leer("login.html");
  for (const p of ["alta_vista", "alta_error", "alta_google", "alta_enlace", "alta_ok", "alta"]) assert.match(h, new RegExp(`pasoEmbudo\\("${p}"`), p);
});

test("alta sin contraseña: el enlace entra en la app; recuperar sigue pidiendo la nueva (comun auth.md A11)", () => {
  const h = leer("login.html");
  const g = h.slice(h.indexOf("async function gestionarAccesoInicial()"), h.indexOf("gestionarAccesoInicial();"));
  // Ni el ?code= ni el hash del alta llevan a crear la contraseña: deciden en trasEnlaceEmail.
  assert.match(g, /await trasEnlaceEmail\(recuperar\);/);
  assert.match(g, /await trasEnlaceEmail\(recuperar \|\| tipoHash === "recovery"\);/);
  const t = h.slice(h.indexOf("async function trasEnlaceEmail("));
  assert.match(t, /if \(esRecuperacion \|\| \(session && metodosSesion\(session\)\.includes\("recovery"\)\)\) \{\n    mostrarPantallaNuevaContrasena\(\);/);
  assert.match(t, /await entrarTrasCanje\(mensajeEl\);/);
  // El email de recuperación vuelve marcado.
  assert.match(h, /redirectTo: `\$\{window\.location\.origin\}\/login\?recuperar=1`/);
  // Entrar con un enlace al email (cuentas sin contraseña), sin crear cuentas.
  assert.match(h, /id="btnEntrarEnlace"/);
  assert.match(h, /shouldCreateUser: false, emailRedirectTo: `\$\{window\.location\.origin\}\/login`, captchaToken/);
  // Crear o cambiar la contraseña más tarde, desde «Tu cuenta».
  assert.match(h, /query\.get\("contrasena"\) === "1"/);
  assert.match(leer("suscripcion.html"), /href="\/login\?contrasena=1"/);
  for (const l of ["es", "en", "pt"]) {
    const d = leer(`assets/i18n/${l}.js`);
    for (const k of ["login.entrar_enlace", "login.enlace_entrar_enviado", "login.sin_cuenta_enlace", "susc.contrasena_titulo", "susc.contrasena_boton"]) assert.ok(d.includes(`"${k}"`), `${l} ${k}`);
  }
});

test("CAPTCHA del alta y del login: invisible salvo que haga falta, y se pide al pulsar", () => {
  const h = leer("login.html");
  // Un solo render para los dos widgets, con interaction-only y execute.
  assert.equal((h.match(/window\.turnstile\.render\(/g) || []).length, 1);
  assert.match(h, /appearance: "interaction-only",\n      execution: "execute",/);
  assert.match(h, /window\.turnstile\.execute\(id\)/);
  // Sin token no se llama a Supabase (Captcha protection lo exige).
  for (const llamada of ["signInWithPassword", "resetPasswordForEmail"]) {
    const antes = h.slice(0, h.indexOf(`supabase.auth.${llamada}(`));
    assert.ok(antes.lastIndexOf('await tokenTurnstile("login")') > 0, llamada);
  }
  const alta = h.slice(h.indexOf("async function enviarAlta()"));
  assert.ok(alta.indexOf('await tokenTurnstile("registro")') < alta.indexOf("signInWithOtp"));
});

// Filtro de robots del contador (2026-12-02): en su propio fichero, corre aquí.
import "./visitas-sin-robots.test.js";

// Embudo de NZ y Portugal (2026-12-13): el alta guarda el idioma de la
// página en user_metadata.idioma (de ahí salen los emails de bienvenida y de
// la prueba), /empieza va en los tres idiomas y las bios /nz y /pt fijan el
// idioma con ?lang=.
test("alta: guarda user_metadata.idioma; /empieza traducible; /nz y /pt con su idioma y campaña", async () => {
  const h = leer("login.html");
  assert.match(h, /shouldCreateUser: true,[\s\S]{0,400}idioma: I18n\.idioma\(\),/);
  const e = leer("empieza.html");
  assert.match(e, /<script src="\/assets\/js\/i18n\.js"><\/script>/);
  assert.match(e, /`&lang=\$\{idioma\}`/);
  const { DESTINO_NZ } = await import("../functions/nz.js");
  const { DESTINO_PT, onRequest } = await import("../functions/pt/index.js");
  assert.equal(DESTINO_NZ, "/empieza?lang=en&utm_source=instagram&utm_medium=social&utm_campaign=bio-nz");
  assert.equal(DESTINO_PT, "/empieza?lang=pt&utm_source=instagram&utm_medium=social&utm_campaign=bio-pt");
  const r = onRequest({ request: new Request("https://costaviva.org/pt") });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "https://costaviva.org/empieza?lang=pt&utm_source=instagram&utm_medium=social&utm_campaign=bio-pt");
  assert.equal(esRutaPermitida("/nz"), true);
  assert.equal(esRutaPermitida("/pt"), true);
  // La campaña de la bio pasa el filtro del contador (campanaValida).
  assert.deepEqual(V.visitaAContar(new Request("https://costaviva.org" + DESTINO_NZ, { headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" } }),
    { status: 200, headers: new Headers({ "content-type": "text/html" }) }), { p_pagina: "empieza", p_fuente: "instagram", p_campana: "bio-nz" });
});
