import test from "node:test";
import assert from "node:assert/strict";
import { emailSuscriptorPersonal, enviarSuscriptorPersonal } from "../scripts/avisos/email-suscriptor-personal.mjs";

const ID = "00000000-0000-4000-8000-000000000002";

test("texto: gracias, tres pasos, firma de Mikel y sin «de los primeros»", () => {
  const e = emailSuscriptorPersonal();
  assert.equal(e.asunto, "Gracias por confiar en Costaviva 🌊");
  assert.match(e.texto, /Guarda tu spot/);
  assert.match(e.texto, /Avisarme en el móvil/);
  assert.match(e.texto, /El mar de tu finde/);
  assert.match(e.texto, /Mikel — Costaviva/);
  assert.doesNotMatch(e.texto + e.html, /primeros/i);
  assert.match(e.html, /<ol/);
});

function red({ activa = true, usuario }) {
  const llamadas = [];
  const fetchImpl = async (url, op = {}) => {
    llamadas.push({ url: String(url), metodo: op.method || "GET", cuerpo: op.body });
    if (String(url).includes("/rest/v1/suscripciones")) return new Response(JSON.stringify(activa ? [{ estado: "active" }] : []), { status: 200 });
    if (op.method === "PUT") return new Response("{}", { status: 200 });
    return new Response(JSON.stringify(usuario), { status: 200 });
  };
  return { fetchImpl, llamadas };
}

test("envía una vez a un suscriptor activo, desde datos@, y marca la cuenta", async () => {
  const { fetchImpl, llamadas } = red({ usuario: { email: "persona@example.com", app_metadata: { provider: "email" } } });
  const enviados = [];
  const r = await enviarSuscriptorPersonal({ id: ID, env: { SUPABASE_SERVICE_ROLE_KEY: "k" }, fetchImpl, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(r.ok, true);
  assert.equal(enviados[0].from, "Mikel — Costaviva <datos@costaviva.org>");
  assert.equal(enviados[0].campana, "suscriptor-gracias");
  assert.match(llamadas.find((l) => l.metodo === "PUT").cuerpo, /email_suscriptor_personal/);
});

test("no envía sin suscripción activa, si ya se mandó o con id raro", async () => {
  const env = { SUPABASE_SERVICE_ROLE_KEY: "k" };
  const enviar = async () => assert.fail("no debe enviar");
  assert.equal((await enviarSuscriptorPersonal({ id: ID, env, enviar, fetchImpl: red({ activa: false, usuario: { email: "a@b.c" } }).fetchImpl })).motivo, "sin_suscripcion_activa");
  assert.equal((await enviarSuscriptorPersonal({ id: ID, env, enviar, fetchImpl: red({ usuario: { email: "a@b.c", app_metadata: { email_suscriptor_personal: "x" } } }).fetchImpl })).motivo, "ya_enviado");
  await assert.rejects(enviarSuscriptorPersonal({ id: "x", env }), /no válido/);
});
