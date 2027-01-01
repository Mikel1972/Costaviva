// test/fin-prueba-resultado.test.js — «Fin de prueba: qué hacen» (2026-12-26):
// precedencia de la clasificación, pendientes de menos de 30 días, semanas y
// que solo salgan recuentos (sin emails ni ids: el repo es público). Datos
// inventados.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clasificar, resumenFinPrueba, idsPorActividad, inicioSemanaMadrid, leerFinPrueba, COLUMNAS_BAJA } from "../functions/_lib/fin-prueba-resultado.js";
import { lineaFinPrueba } from "../functions/_lib/embudo.js";
import * as endpoint from "../functions/admin-resumen.js";

const AHORA = Date.parse("2026-12-26T10:00:00Z"); // sábado, 11:00 en Madrid
const DIA = 86400000;
const hace = (d) => new Date(AHORA - d * DIA).toISOString();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const perfil = (n, extra = {}) => ({ id: id(n), email: `u${n}@a.es`, creado_en: hace(60), desactivado_en: hace(40), ...extra });
const cat = (args) => { const c = clasificar(args, AHORA); return c && (c.motivo ? `${c.cat}/${c.motivo}` : c.cat); };

test("clasificar: pagar gana a todo", () => {
  const p = perfil(1, { spot_gratis_elegido_en: hace(30), consejos_prueba_baja_en: hace(35) });
  assert.equal(cat({ perfil: p, sub: { estado: "active", primer_pago_en: hace(2) } }), "pagan");
  assert.equal(cat({ perfil: p, sub: { estado: "trialing" } }), "pagan");
  assert.equal(cat({ perfil: p, sub: { estado: "past_due" } }), "pagan");
  assert.equal(cat({ perfil: p, sub: { estado: "canceled", primer_pago_en: hace(20) } }), "pagan", "pagó alguna vez");
  assert.equal(cat({ perfil: p, sub: { estado: "incomplete" } }), "gratis/spot", "un checkout a medias no es pagar");
});

test("clasificar: el spot elegido gana a la baja; la baja gana al uso", () => {
  assert.equal(cat({ perfil: perfil(1, { spot_gratis_elegido_en: hace(39), spot_gratis_recordatorio_baja_en: hace(5) }) }), "gratis/spot");
  for (const c of COLUMNAS_BAJA) {
    assert.equal(cat({ perfil: perfil(2, { [c]: hace(10) }), actividad: [Date.parse(hace(1))] }), "rechazan/baja", c);
  }
  assert.equal(cat({ perfil: perfil(3), bajaNovedades: hace(3), actividad: [Date.parse(hace(1))] }), "rechazan/baja", "app_metadata.baja_novedades");
});

test("clasificar: uso después del fin, inactivas a los 30 días y pendientes antes", () => {
  assert.equal(cat({ perfil: perfil(1), actividad: [Date.parse(hace(39))] }), "gratis/uso");
  assert.equal(cat({ perfil: perfil(1), actividad: [Date.parse(hace(41))] }), "rechazan/inactivas", "el uso de ANTES del fin no cuenta");
  assert.equal(cat({ perfil: perfil(1, { desactivado_en: hace(30) }) }), "rechazan/inactivas", "30 días justos");
  assert.equal(cat({ perfil: perfil(1, { desactivado_en: hace(29.9) }) }), "pendientes");
  assert.equal(cat({ perfil: perfil(1, { desactivado_en: hace(3) }), actividad: [Date.parse(hace(1))] }), "gratis/uso", "uso dentro de los 30 días");
  assert.equal(cat({ perfil: perfil(1, { desactivado_en: null }) }), null, "sin fin de prueba no entra");
  assert.equal(cat({ perfil: perfil(1, { desactivado_en: hace(-1) }) }), null, "fin en el futuro no entra");
});

test("inicioSemanaMadrid: lunes 00:00 en Madrid, también con cambio de hora", () => {
  assert.equal(new Date(inicioSemanaMadrid(AHORA)).toISOString(), "2026-12-20T23:00:00.000Z");
  assert.equal(new Date(inicioSemanaMadrid(Date.parse("2026-12-20T22:59:00Z"))).toISOString(), "2026-12-13T23:00:00.000Z", "domingo 23:59");
  assert.equal(new Date(inicioSemanaMadrid(Date.parse("2026-12-20T23:00:00Z"))).toISOString(), "2026-12-20T23:00:00.000Z", "lunes 00:00");
  assert.equal(new Date(inicioSemanaMadrid(Date.parse("2026-03-31T10:00:00Z"))).toISOString(), "2026-03-29T22:00:00.000Z", "semana del cambio de hora");
});

function datos() {
  const perfiles = [
    { id: id(1), email: "jefe@x.es", creado_en: hace(90), desactivado_en: hace(70) }, // admin: fuera
    { id: id(2), email: "jefe+smoke@x.es", creado_en: hace(90), desactivado_en: hace(70) }, // alias: fuera
    perfil(3, { desactivado_en: hace(2) }), // paga (después del fin)
    perfil(4, { desactivado_en: hace(3), spot_gratis_elegido_en: hace(1) }), // gratis/spot
    perfil(5, { desactivado_en: hace(10) }), // gratis/uso (evento)
    perfil(6, { desactivado_en: hace(12) }), // gratis/uso (login)
    perfil(7, { desactivado_en: hace(20), finde_baja_en: hace(15) }), // rechazan/baja
    perfil(8, { desactivado_en: hace(80) }), // rechazan/inactivas (fuera de las 8 semanas)
    perfil(9, { desactivado_en: hace(5) }), // pendiente
    perfil(10, { desactivado_en: null, creado_en: hace(3) }), // en prueba: no entra
  ];
  return {
    perfiles,
    admins: [{ user_id: id(1) }],
    subs: [{ user_id: id(3), estado: "active", primer_pago_en: hace(1) }],
    usuarios: perfiles.map((p) => ({ id: p.id, last_sign_in_at: p.id === id(6) ? hace(4) : hace(100), app_metadata: {} })),
    eventos: [{ user_id: id(5), creado_en: hace(9) }, { user_id: id(9), creado_en: hace(6) }],
  };
}

test("resumenFinPrueba: totales, detalle y semanas", () => {
  const r = resumenFinPrueba(datos(), AHORA);
  assert.equal(r.total, 7);
  assert.deepEqual([r.pagan, r.gratis, r.rechazan, r.pendientes], [1, 3, 2, 1]);
  assert.equal(r.pagan + r.gratis + r.rechazan + r.pendientes, r.total, "cada cuenta en un solo número");
  assert.deepEqual(r.detalle, { gratis_spot: 1, gratis_uso: 2, rechazan_baja: 1, rechazan_inactivas: 1 });
  assert.equal(r.semanas.length, 8);
  assert.equal(r.semanas[0].desde, "2026-12-21");
  assert.equal(r.semanas[7].desde, "2026-11-02");
  assert.deepEqual(r.semanas[0], { desde: "2026-12-21", total: 3, pagan: 1, gratis: 1, rechazan: 0, pendientes: 1 }, "fin el 24, 23 y 21");
  assert.equal(r.semanas.reduce((a, s) => a + s.total, 0), 6, "la de hace 80 días solo cuenta en el total");
  assert.equal(r.sin_auth, undefined);
  assert.equal(resumenFinPrueba({ ...datos(), usuarios: null }, AHORA).sin_auth, true);
});

test("idsPorActividad: solo las que dependen del uso", () => {
  const { eventos, ...d } = datos();
  assert.deepEqual(idsPorActividad(d, AHORA).map((x) => x.id), [id(5), id(8), id(9)]);
});

// ── Lectura con service_role, de mentira ─────────────────────────────────
const resp = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
function simulador(d, { authFalla = false } = {}) {
  const urls = [];
  const fetchImpl = async (url) => {
    const u = String(url);
    urls.push(u);
    if (u.includes("/auth/v1/admin/users")) return authFalla ? resp({}, 500) : resp({ users: d.usuarios.map((x) => ({ ...x, email: "secreto@a.es" })) });
    const t = /\/rest\/v1\/(\w+)\?/.exec(u)?.[1];
    const tablas = { perfiles: d.perfiles, administradores: d.admins, accesos_permanentes: [], invitaciones: [], suscripciones: d.subs, eventos_uso: d.eventos };
    if (t in tablas) return resp(tablas[t]);
    throw new Error(`no simulado: ${u}`);
  };
  return { urls, fetchImpl };
}

const consola = { error: console.error, log: console.log };
afterEach(() => { console.error = consola.error; console.log = consola.log; globalThis.fetch = fetchOriginal; });
function capturarLogs() {
  const lineas = [];
  console.error = (...a) => lineas.push(a.join(" "));
  console.log = (...a) => lineas.push(a.join(" "));
  return lineas;
}

test("leerFinPrueba: solo recuentos, eventos solo de las que hacen falta", async () => {
  const d = datos();
  const { urls, fetchImpl } = simulador(d);
  const r = await leerFinPrueba({ SUPABASE_SERVICE_ROLE_KEY: "srk" }, { fetchImpl, ahora: AHORA });
  assert.equal(r.estado, "ok");
  assert.deepEqual([r.pagan, r.gratis, r.rechazan, r.pendientes], [1, 3, 2, 1]);
  const texto = JSON.stringify(r);
  assert.ok(!/@|0000-4000/.test(texto), "ni emails ni ids");
  const ev = urls.filter((u) => u.includes("/eventos_uso?"));
  assert.equal(ev.length, 1);
  assert.match(ev[0], new RegExp(`user_id=in\\.\\(${id(5)},${id(8)},${id(9)}\\)`));
});

test("leerFinPrueba: sin Auth sigue (sin_auth), sin clave o con fallo lo dice sin datos en el log", async () => {
  const lineas = capturarLogs();
  const d = datos();
  const sinAuth = await leerFinPrueba({ SUPABASE_SERVICE_ROLE_KEY: "srk" }, { fetchImpl: simulador(d, { authFalla: true }).fetchImpl, ahora: AHORA });
  assert.equal(sinAuth.estado, "ok");
  assert.equal(sinAuth.sin_auth, true);
  assert.deepEqual(await leerFinPrueba({}), { estado: "sin_clave" });
  const fallo = await leerFinPrueba({ SUPABASE_SERVICE_ROLE_KEY: "srk" }, { fetchImpl: async () => resp({ message: "secreto@a.es" }, 500), ahora: AHORA });
  assert.deepEqual(fallo, { estado: "fallo" });
  assert.ok(lineas.every((l) => !/@|0000-4000|srk/.test(l)), lineas.join("\n"));
});

test("lineaFinPrueba: una línea con números y %", () => {
  const r = { estado: "ok", ...resumenFinPrueba(datos(), AHORA) };
  const l = lineaFinPrueba(r);
  assert.ok(!l.includes("\n"));
  assert.match(l, /7 pruebas acabadas\): pagan 1 \(14 %\) · se quedan en gratis 3 \(43 %\) · rechazan 2 \(29 %\) · pendientes \(<30 días\) 1 \(14 %\)/);
  assert.match(lineaFinPrueba({ estado: "fallo" }), /sin datos \(no se pudo leer\)/);
  assert.match(lineaFinPrueba({ estado: "ok", total: 0 }), /aún ninguna/);
  assert.match(readFileSync(new URL("../functions/informe-diario-email.js", import.meta.url), "utf8"), /lineaFinPrueba\(await leerFinPrueba\(env\)\)/);
});

// ── /admin-resumen ──────────────────────────────────────────────────────
const fetchOriginal = globalThis.fetch;
test("/admin-resumen: añade fin_prueba, solo recuentos", async () => {
  const d = datos();
  const { fetchImpl } = simulador(d);
  globalThis.fetch = async (url, op = {}) => {
    const u = String(url);
    if (/\/auth\/v1\/user$/.test(u)) return resp({ id: id(1) });
    if (/\/rpc\/es_admin$/.test(u)) return resp(true);
    return fetchImpl(url, op);
  };
  const r = await endpoint.onRequestGet({ request: new Request("https://costaviva.org/admin-resumen", { headers: { Authorization: "Bearer tok" } }), env: { SUPABASE_SERVICE_ROLE_KEY: "srk" } });
  assert.equal(r.status, 200);
  const texto = await r.text();
  assert.ok(!/@|0000-4000/.test(texto), "ni emails ni ids");
  const { fin_prueba: fp } = JSON.parse(texto);
  assert.equal(fp.estado, "ok");
  assert.equal(fp.total, 7);
});

test("admin.html: el bloque existe y se pinta sin innerHTML", () => {
  const html = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(html, /Fin de prueba: qué hacen/);
  const fn = html.slice(html.indexOf("function pintarFinPrueba"), html.indexOf("// Cuadro de números de arriba (2026-12-17)"));
  assert.ok(fn.length > 100 && !fn.includes("innerHTML"));
});
