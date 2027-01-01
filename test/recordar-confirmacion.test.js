// test/recordar-confirmacion.test.js — recordatorio a las altas por email
// sin confirmar (2026-12-22). Emails inventados (dominio example.com).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { elegirRecordatorios, emailRecordatorio, recordatorioActivo } from "../functions/_lib/recordar-confirmacion.js";
import { ejecutarRecordatorio, LIMITE_POR_PASADA } from "../functions/recordar-confirmacion.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const AHORA = Date.parse("2026-12-22T20:00:00Z");
const hace = (h) => new Date(AHORA - h * 3600000).toISOString();
const usuario = (id, extra = {}) => ({
  id, email: `${id}@example.com`, created_at: hace(3), email_confirmed_at: null, last_sign_in_at: null,
  app_metadata: { provider: "email", providers: ["email"] }, identities: [{ provider: "email" }],
  user_metadata: { idioma: "es" }, ...extra,
});
const ids = (l) => l.map((u) => `${u.id}:${u.paso}`).sort();

test("quién recibe el recordatorio y quién no", () => {
  const lista = [
    usuario("nuevo"), // 3 h, sin confirmar: primero
    usuario("confirmado", { email_confirmed_at: hace(2) }),
    usuario("confirmado2", { confirmed_at: hace(2) }),
    usuario("entro", { last_sign_in_at: hace(1) }),
    usuario("google", { app_metadata: { provider: "google", providers: ["google"] }, identities: [{ provider: "google" }] }),
    usuario("mixto", { app_metadata: { provider: "email", providers: ["email", "google"] } }),
    usuario("identidad-google", { identities: [{ provider: "email" }, { provider: "google" }] }),
    usuario("muy-nuevo", { created_at: hace(1.5) }),
    usuario("viejo", { created_at: hace(24 * 8) }),
    usuario("borrado", { deleted_at: hace(1) }),
    usuario("anonimo", { is_anonymous: true }),
    usuario("bloqueado", { banned_until: "2099-01-01T00:00:00Z" }),
    usuario("sin-email", { email: "" }),
    usuario("uno-reciente", { created_at: hace(30), app_metadata: { provider: "email", providers: ["email"], recordatorio_confirmacion: [hace(10)] } }),
    usuario("uno-antiguo", { created_at: hace(30), app_metadata: { provider: "email", providers: ["email"], recordatorio_confirmacion: [hace(23)] } }),
    usuario("dos", { created_at: hace(60), app_metadata: { provider: "email", providers: ["email"], recordatorio_confirmacion: [hace(50), hace(25)] } }),
  ];
  assert.deepEqual(ids(elegirRecordatorios(lista, AHORA)), ["nuevo:1", "uno-antiguo:2"]);
});

test("idioma de la cuenta, español si falta o es raro", () => {
  const [a, b, c] = elegirRecordatorios([
    usuario("a", { user_metadata: { idioma: "pt" } }), usuario("b", { user_metadata: {} }), usuario("c", { user_metadata: { idioma: "fr" } }),
  ], AHORA);
  assert.deepEqual([a.idioma, b.idioma, c.idioma], ["pt", "es", "es"]);
});

test("texto del email en es/en/pt, con enlace, spam y último aviso solo en el segundo", () => {
  const enlace = "https://imncbmizxkorotpeisic.supabase.co/auth/v1/verify?token=x&type=magiclink&redirect_to=https://costaviva.org/login";
  const es = emailRecordatorio({ idioma: "es", enlace, paso: 1 });
  assert.equal(es.asunto, "Te falta un paso para entrar en Costaviva");
  assert.match(es.texto, /te falta un paso para entrar: pulsa aquí\./);
  assert.ok(es.texto.includes(enlace));
  assert.match(es.texto, /spam/);
  assert.doesNotMatch(es.texto, /último recordatorio/);
  assert.match(es.html, /href="https:\/\/imncbmizxkorotpeisic\.supabase\.co\/auth\/v1\/verify\?token=x&amp;type=magiclink/);
  assert.match(emailRecordatorio({ idioma: "es", enlace, paso: 2 }).texto, /último recordatorio/);
  // Frases en positivo (Mikel, 24/12) y la entrada con Google justo después del consejo de Spam.
  for (const l of ["es", "en", "pt"]) {
    const e = emailRecordatorio({ idioma: l, enlace });
    assert.doesNotMatch(e.texto, /aún no has|pero aún|haven't|não lhe chegam|no te llegan|ainda não/i, l);
    assert.match(e.texto, /continuar=google/, l);
    assert.ok(e.texto.indexOf("Spam") < e.texto.indexOf("continuar=google"), l);
    assert.match(e.html, /continuar=google/, l);
  }
  assert.equal(emailRecordatorio({ idioma: "en", enlace }).asunto, "One step left to get into Costaviva");
  assert.equal(emailRecordatorio({ idioma: "pt", enlace }).asunto, "Falta um passo para entrar na Costaviva");
});

test("interruptor: encendido salvo RECORDATORIO_CONFIRMACION_ACTIVO=false", async () => {
  assert.equal(recordatorioActivo({}), true);
  assert.equal(recordatorioActivo({ RECORDATORIO_CONFIRMACION_ACTIVO: "false" }), false);
  const r = await ejecutarRecordatorio({ env: { RECORDATORIO_CONFIRMACION_ACTIVO: "false" }, fetchImpl: () => { throw new Error("no debe leer"); } });
  assert.deepEqual(r.cuerpo, { omitido: "apagado" });
});

function red(usuarios, { fallaMarcar = false } = {}) {
  const llamadas = [];
  const fetchImpl = async (url, opts = {}) => {
    llamadas.push({ url, metodo: opts.method || "GET", cuerpo: opts.body ? JSON.parse(opts.body) : null });
    const ok = (d) => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) });
    if (url.includes("/admin/users?")) return ok({ users: usuarios });
    if (url.endsWith("/admin/generate_link")) return ok({ action_link: "https://imncbmizxkorotpeisic.supabase.co/auth/v1/verify?token=t&type=magiclink" });
    if (opts.method === "PUT") return fallaMarcar ? { ok: false, status: 500 } : ok({});
    throw new Error(`inesperado ${url}`);
  };
  return { llamadas, fetchImpl };
}
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r" };

test("pasada: envía, apunta la fecha en app_metadata y solo devuelve recuentos", async () => {
  const { llamadas, fetchImpl } = red([usuario("nuevo"), usuario("uno-antiguo", { created_at: hace(30), app_metadata: { provider: "email", providers: ["email"], recordatorio_confirmacion: [hace(23)] } }), usuario("confirmado", { email_confirmed_at: hace(1) })]);
  const enviados = [];
  const r = await ejecutarRecordatorio({ env: ENV, ahora: AHORA, fetchImpl, pausa: async () => {}, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo, { pendientes: 2, recordatorio1: 1, recordatorio2: 1, fallos: 0 });
  assert.equal(enviados.length, 2);
  assert.doesNotMatch(JSON.stringify(r.cuerpo), /@/);
  const marcas = llamadas.filter((l) => l.metodo === "PUT");
  assert.deepEqual(marcas.map((m) => m.cuerpo.app_metadata.recordatorio_confirmacion.length).sort(), [1, 2]);
  assert.ok(marcas.every((m) => Object.keys(m.cuerpo).join() === "app_metadata"));
  assert.deepEqual(llamadas.find((l) => l.url.endsWith("generate_link")).cuerpo.type, "magiclink");
});

test("si Resend falla no se apunta (se reintenta en la pasada siguiente)", async () => {
  const { llamadas, fetchImpl } = red([usuario("nuevo")]);
  const r = await ejecutarRecordatorio({ env: ENV, ahora: AHORA, fetchImpl, pausa: async () => {}, enviar: async () => ({ ok: false, error: "x" }) });
  assert.equal(r.status, 502);
  assert.equal(r.cuerpo.fallos, 1);
  assert.equal(llamadas.filter((l) => l.metodo === "PUT").length, 0);
});

test("por encima del límite no se envía ninguno", async () => {
  const muchos = Array.from({ length: LIMITE_POR_PASADA + 1 }, (_, i) => usuario(`u${i}`));
  const { fetchImpl } = red(muchos);
  let enviados = 0;
  const r = await ejecutarRecordatorio({ env: ENV, ahora: AHORA, fetchImpl, pausa: async () => {}, enviar: async () => { enviados++; return { ok: true }; } });
  assert.equal(r.status, 502);
  assert.equal(enviados, 0);
});

test("ruta permitida y llamada desde notificar-altas.yml", () => {
  assert.equal(esRutaPermitida("/recordar-confirmacion"), true);
  assert.match(leer(".github/workflows/notificar-altas.yml"), /llamar recordar-confirmacion \|\| fallo=1/);
});

test("dias_maximo a mano: entra un alta de 8 días solo si se amplía, y se valida el rango", async () => {
  const { elegirRecordatorios, diasMaximoValido, DIAS_MAXIMO } = await import("../functions/_lib/recordar-confirmacion.js");
  const ahora = Date.parse("2026-12-23T17:00:00Z");
  const u = { id: "viejo", email: "x@example.com", created_at: "2026-12-14T23:02:00Z", app_metadata: { provider: "email", providers: ["email"] }, identities: [{ provider: "email" }] };
  assert.equal(elegirRecordatorios([u], ahora).length, 0);
  assert.equal(elegirRecordatorios([u], ahora, 10).length, 1);
  assert.equal(diasMaximoValido("10"), 10);
  assert.equal(diasMaximoValido(""), DIAS_MAXIMO);
  assert.equal(diasMaximoValido("99"), DIAS_MAXIMO);
  assert.equal(diasMaximoValido("0"), DIAS_MAXIMO);
});
