// «Borrar mi cuenta» y cuentas inactivas (2026-12-02, RGPD R5/R9 de comun
// estandares/datos-personales.md). Sin red: fetch falso que apunta lo que se
// pide y contesta como Supabase/Stripe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  borrarCuenta, cancelarStripe, planGrupos, confirmacionValida, emailCuentaBorrada, ErrorBorrado, PALABRA_CONFIRMAR,
} from "../functions/_lib/borrar-cuenta.js";
import { manejarBorrado } from "../functions/borrar-cuenta.js";
import { ejecutarPasada, emailAviso, fechaBorrado, TOPE_BORRADOS } from "../functions/_lib/cuentas-inactivas.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const UID = "11111111-1111-4111-8111-111111111111";
const OTRO = "22222222-2222-4222-8222-222222222222";
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "service", STRIPE_SECRET_KEY: "sk_test_x", RESEND_API_KEY: "re_x" };

const resp = (status, cuerpo) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (cuerpo === undefined ? "" : typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)),
  json: async () => cuerpo,
});

// rutas: [[metodo, regex, respuesta | (url, init) => respuesta]]
function red(rutas) {
  const log = [];
  const f = async (url, init = {}) => {
    const metodo = init.method || "GET";
    log.push({ metodo, url, body: init.body });
    for (const [m, re, r] of rutas) if (m === metodo && re.test(url)) return typeof r === "function" ? r(url, init) : r;
    return resp(200, []);
  };
  return { f, log };
}

test("la palabra de confirmación, en los tres idiomas y sin mayúsculas", () => {
  assert.deepEqual(PALABRA_CONFIRMAR, { es: "BORRAR", en: "DELETE", pt: "APAGAR" });
  for (const w of ["BORRAR", "borrar ", "Delete", "apagar"]) assert.ok(confirmacionValida(w), w);
  for (const w of ["", null, "si", "BORRA", "borrar cuenta"]) assert.ok(!confirmacionValida(w), String(w));
});

test("grupos: se pasa la autoría al miembro más antiguo; sin nadie más, se borra", () => {
  const grupos = [
    { id: "g1", creado_por: UID }, // con más gente → transferir
    { id: "g2", creado_por: UID }, // solo él → borrar
    { id: "g3", creado_por: OTRO }, // de otro, con más gente → nada
    { id: "g4", creado_por: OTRO }, // de otro que ya salió, solo queda él → borrar
  ];
  const miembros = [
    { grupo_id: "g1", user_id: UID, unido_en: "2026-01-01" },
    { grupo_id: "g1", user_id: "c", unido_en: "2026-03-01" },
    { grupo_id: "g1", user_id: "b", unido_en: "2026-02-01" },
    { grupo_id: "g2", user_id: UID, unido_en: "2026-01-01" },
    { grupo_id: "g3", user_id: UID, unido_en: "2026-01-01" },
    { grupo_id: "g3", user_id: OTRO, unido_en: "2026-01-01" },
    { grupo_id: "g4", user_id: UID, unido_en: "2026-01-01" },
  ];
  assert.deepEqual(planGrupos(UID, grupos, miembros).map((p) => [p.grupo.id, p.accion, p.a]), [
    ["g1", "transferir", "b"],
    ["g2", "borrar", undefined],
    ["g4", "borrar", undefined],
  ]);
});

test("Stripe: cancela toda suscripción viva (con schedule, el schedule) y deja las canceladas", async () => {
  const { f, log } = red([
    ["GET", /\/v1\/subscriptions\?customer=cus_1/, resp(200, { data: [
      { id: "sub_a", status: "active", schedule: null },
      { id: "sub_b", status: "trialing", schedule: "sub_sched_1" },
      { id: "sub_c", status: "canceled", schedule: null },
    ] })],
    ["DELETE", /\/v1\/subscriptions\/sub_a/, resp(200, { id: "sub_a", status: "canceled" })],
    ["POST", /\/v1\/subscription_schedules\/sub_sched_1\/cancel/, resp(200, {})],
  ]);
  const r = await cancelarStripe({ env: ENV, fila: { stripe_customer_id: "cus_1", stripe_subscription_id: "sub_a", estado: "active" }, fetchImpl: f });
  assert.equal(r.canceladas, 2);
  assert.ok(!log.some((x) => /sub_c/.test(x.url) && x.metodo !== "GET"));
});

test("Stripe: si no se puede cancelar, no se borra NADA", async () => {
  const { f, log } = red([
    ["GET", /\/rest\/v1\/suscripciones/, resp(200, [{ stripe_customer_id: "cus_1", stripe_subscription_id: "sub_a", estado: "active" }])],
    ["GET", /\/v1\/subscriptions\?customer=/, resp(200, { data: [{ id: "sub_a", status: "active" }] })],
    ["DELETE", /api\.stripe\.com/, resp(500, { error: { message: "caído" } })],
  ]);
  await assert.rejects(borrarCuenta({ env: ENV, userId: UID, email: "a@ejemplo.invalid", fetchImpl: f }), (e) => e instanceof ErrorBorrado && e.codigo === "stripe");
  assert.ok(!log.some((x) => /storage|auth\/v1\/admin|grupos/.test(x.url) && x.metodo !== "GET"));
});

test("Stripe: sin clave y con suscripción viva, no se borra; sin nada vivo, sigue", async () => {
  const sinClave = { SUPABASE_SERVICE_ROLE_KEY: "s" };
  await assert.rejects(cancelarStripe({ env: sinClave, fila: { stripe_customer_id: "cus", stripe_subscription_id: "sub", estado: "active" } }), /stripe/);
  assert.deepEqual(await cancelarStripe({ env: sinClave, fila: { stripe_customer_id: "cus", stripe_subscription_id: "sub", estado: "canceled" } }), { canceladas: 0 });
});

test("orden completo: Stripe, grupos, fotos, cuenta y email; administradores fuera", async () => {
  const enviados = [];
  let listados = 0;
  const { f, log } = red([
    ["GET", /administradores/, resp(200, [])],
    ["GET", /\/rest\/v1\/suscripciones/, resp(200, [])],
    ["GET", /miembros_grupo\?user_id/, resp(200, [{ grupo_id: "g2" }])],
    ["GET", /grupos\?creado_por/, resp(200, [{ id: "g2" }])],
    ["GET", /grupos\?id=in/, resp(200, [{ id: "g2", creado_por: UID, creado_en: "2026-01-01T00:00:00Z", max_miembros_alcanzado: 1 }])],
    ["GET", /miembros_grupo\?grupo_id=in/, resp(200, [{ grupo_id: "g2", user_id: UID }])],
    ["GET", /captura_fotos/, resp(200, [{ foto_path: `${UID}/a.jpg` }, { foto_path: "otro/b.jpg" }])],
    ["POST", /object\/list\/capturas-fotos/, () => resp(200, listados++ === 0 ? [{ name: "a.jpg", id: "1" }, { name: "c.jpg", id: "2" }] : [])],
  ]);
  const r = await borrarCuenta({ env: ENV, userId: UID, email: "a@ejemplo.invalid", idioma: "pt", fetchImpl: f, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.deepEqual(r, { ok: true, email_enviado: true });
  const escrituras = log.filter((x) => x.metodo !== "GET" && !/object\/list/.test(x.url)).map((x) => `${x.metodo} ${x.url.replace(/^https:\/\/[^/]+/, "")}`);
  assert.deepEqual(escrituras, [
    "POST /rest/v1/grupos_historico",
    "DELETE /rest/v1/grupos?id=eq.g2",
    "DELETE /storage/v1/object/capturas-fotos",
    "DELETE /storage/v1/object/capturas-fotos",
    `DELETE /auth/v1/admin/users/${UID}`,
  ]);
  // La ruta de otra persona nunca entra en el borrado.
  assert.ok(!log.some((x) => /otro\/b\.jpg/.test(x.body || "")));
  assert.equal(enviados[0].to, "a@ejemplo.invalid");
  assert.match(enviados[0].subject, /apagada/);
});

test("una cuenta de administrador no se borra por aquí", async () => {
  const { f, log } = red([["GET", /administradores/, resp(200, [{ user_id: UID }])]]);
  await assert.rejects(borrarCuenta({ env: ENV, userId: UID, fetchImpl: f }), (e) => e.codigo === "admin");
  assert.equal(log.length, 1);
});

test("el endpoint exige sesión y la palabra, y solo borra la cuenta del token", async () => {
  const pedir = (cuerpo) => new Request("https://costaviva.org/borrar-cuenta", { method: "POST", body: JSON.stringify(cuerpo) });
  let r = await manejarBorrado({ request: pedir({ confirmacion: "BORRAR" }), env: ENV, requerirSesion: async () => ({ ok: false, status: 401 }) });
  assert.equal(r.status, 401);
  const sesion = async () => ({ ok: true, user: { id: UID, email: "a@ejemplo.invalid", user_metadata: { idioma: "en" } } });
  let llamado = null;
  r = await manejarBorrado({ request: pedir({ confirmacion: "vale" }), env: ENV, requerirSesion: sesion, borrar: async (a) => { llamado = a; } });
  assert.equal(r.status, 400);
  assert.equal(llamado, null);
  r = await manejarBorrado({ request: pedir({ confirmacion: "delete", user_id: OTRO }), env: ENV, requerirSesion: sesion, borrar: async (a) => { llamado = a; } });
  assert.equal(r.status, 200);
  assert.equal(llamado.userId, UID);
  assert.equal(llamado.idioma, "en");
  r = await manejarBorrado({ request: pedir({ confirmacion: "BORRAR" }), env: ENV, requerirSesion: sesion, borrar: async () => { throw new ErrorBorrado("stripe", "x"); } });
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { ok: false, codigo: "stripe" });
});

test("emails de confirmación en es, en y pt; el de inactividad lo dice", () => {
  assert.match(emailCuentaBorrada("es").subject, /se ha borrado/);
  assert.match(emailCuentaBorrada("en").subject, /deleted/);
  assert.match(emailCuentaBorrada("pt").subject, /apagada/);
  assert.match(emailCuentaBorrada("es", "inactividad").text, /3 años sin usarse/);
});

// --- Cuentas inactivas ------------------------------------------------------

const candidatas = (n, paso) => Array.from({ length: n }, (_, i) => ({ user_id: `u-${paso}-${i}`, email: `${i}@ejemplo.invalid`, idioma: "es", ultima_actividad: "2023-01-01T00:00:00Z", paso }));

test("inactivas: sin el interruptor o en modo contar, no envía ni borra nada", async () => {
  for (const [env, modo] of [[ENV, "aplicar"], [{ ...ENV, CUENTAS_INACTIVAS_ACTIVO: "true" }, "contar"]]) {
    const { f, log } = red([["POST", /cuentas_inactivas_candidatas/, resp(200, [...candidatas(2, "aviso1"), ...candidatas(1, "borrar")])], ["POST", /cuentas_inactivas_pasadas/, resp(201)]]);
    let enviados = 0, borradas = 0;
    const r = await ejecutarPasada({ env, modo, fetchImpl: f, enviar: async () => { enviados++; return { ok: true }; }, borrar: async () => { borradas++; } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.cuerpo, { ok: true, modo: "contar" });
    assert.equal(enviados + borradas, 0);
    assert.ok(!log.some((x) => /avisos_inactividad/.test(x.url)));
    const pasada = JSON.parse(log.find((x) => /cuentas_inactivas_pasadas/.test(x.url)).body);
    assert.equal(pasada.pendientes_aviso1, 2);
    assert.equal(pasada.pendientes_borrar, 1);
  }
});

test("inactivas: con las dos llaves avisa, apunta tras el envío y borra con tope semanal", async () => {
  const { f, log } = red([
    ["POST", /cuentas_inactivas_candidatas/, resp(200, [...candidatas(1, "aviso1"), ...candidatas(1, "aviso2"), ...candidatas(TOPE_BORRADOS + 3, "borrar")])],
    ["POST", /avisos_inactividad/, resp(201)],
    ["POST", /cuentas_inactivas_pasadas/, resp(201)],
  ]);
  const borradas = [];
  const r = await ejecutarPasada({
    env: { ...ENV, CUENTAS_INACTIVAS_ACTIVO: "true" }, modo: "aplicar", fetchImpl: f,
    enviar: async () => ({ ok: true }),
    borrar: async (a) => { borradas.push(a); },
  });
  assert.deepEqual(r.cuerpo, { ok: true, modo: "aplicar" });
  assert.equal(borradas.length, TOPE_BORRADOS);
  assert.ok(borradas.every((b) => b.motivo === "inactividad"));
  const avisos = log.filter((x) => /avisos_inactividad/.test(x.url)).map((x) => JSON.parse(x.body));
  assert.equal(avisos.length, 2);
  assert.equal(avisos[0].aviso2_en, null); // un primer aviso nuevo anula un segundo viejo
  assert.ok(avisos[1].aviso2_en);
});

test("inactivas: si Resend falla, el aviso no se apunta", async () => {
  const { f, log } = red([["POST", /cuentas_inactivas_candidatas/, resp(200, candidatas(1, "aviso1"))]]);
  const r = await ejecutarPasada({ env: { ...ENV, CUENTAS_INACTIVAS_ACTIVO: "true" }, modo: "aplicar", fetchImpl: f, enviar: async () => ({ ok: false, error: "x" }) });
  assert.equal(r.status, 502);
  assert.ok(!log.some((x) => /avisos_inactividad/.test(x.url)));
});

test("inactivas: sin la migración, aviso tranquilo", async () => {
  const { f } = red([["POST", /cuentas_inactivas_candidatas/, resp(404, { code: "PGRST202", message: "Could not find the function" })]]);
  const r = await ejecutarPasada({ env: ENV, fetchImpl: f });
  assert.deepEqual(r.cuerpo, { ok: true, omitido: "migracion_pendiente" });
});

test("inactivas: la fecha anunciada es a los 36 meses y nunca antes de un mes", () => {
  const ahora = Date.parse("2026-12-02T00:00:00Z");
  assert.equal(fechaBorrado("2024-01-10T00:00:00Z", ahora).toISOString().slice(0, 10), "2027-01-10");
  assert.ok(fechaBorrado("2020-01-01T00:00:00Z", ahora).getTime() >= ahora + 30 * 86400000);
  for (const l of ["es", "en", "pt"]) {
    const m = emailAviso("aviso2", { idioma: l, ultimaActividad: "2024-01-10T00:00:00Z", ahora });
    assert.match(m.text, /costaviva\.org\/login/);
    assert.match(m.text, /2027/);
  }
  assert.match(emailAviso("aviso1", { idioma: "es", ultimaActividad: "2024-01-10", ahora }).subject, /2 años/);
});

test("SQL de inactivas: nunca cuentas que pagan, administradores ni accesos permanentes; solo service_role", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261202171000_cuentas_inactivas.sql", import.meta.url), "utf8");
  assert.match(sql, /not exists \(select 1 from public\.administradores/);
  assert.match(sql, /not exists \(select 1 from public\.accesos_permanentes/);
  assert.match(sql, /s\.estado in \('active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'\)/);
  assert.match(sql, /s\.metodo_pago = 'bizum' and s\.periodo_actual_fin > now\(\)/);
  assert.match(sql, /interval '24 months'[\s\S]*interval '36 months'[\s\S]*interval '35 months'/);
  assert.match(sql, /revoke all on function public\.cuentas_inactivas_candidatas\(\) from public, anon, authenticated/);
  assert.match(sql, /auth\.sessions/);
  const base = JSON.parse(readFileSync(new URL("../supabase/baseline-seguridad.json", import.meta.url), "utf8"));
  for (const t of ["avisos_inactividad", "cuentas_inactivas_pasadas"]) {
    assert.deepEqual(base.tablas.find((x) => x.tablename === t), { tablename: t, rls_enabled: true, policies: [] });
  }
});

test("workflow de inactivas: solo main, pausa, por defecto contar y sin imprimir la respuesta", () => {
  const yml = readFileSync(new URL("../.github/workflows/cuentas-inactivas.yml", import.meta.url), "utf8");
  assert.match(yml, /AUTOMATION_PAUSED != 'true'/);
  assert.match(yml, /github\.ref == 'refs\/heads\/main'/);
  assert.match(yml, /\|\| 'contar'/);
  assert.doesNotMatch(yml, /cat \/tmp\/resp\.json/);
});

test("rutas: los dos endpoints llegan a su código", () => {
  assert.ok(esRutaPermitida("/borrar-cuenta"));
  assert.ok(esRutaPermitida("/cuentas-inactivas"));
});
