import test from "node:test";
import assert from "node:assert/strict";
import { emailAltaPersonal, enviarAltaPersonal, REMITENTE_PERSONAL } from "../scripts/avisos/email-alta-personal.mjs";

const ID = "00000000-0000-4000-8000-000000000001";

test("texto: firmado por Mikel, en positivo, con Spam y Google", () => {
  const e = emailAltaPersonal();
  assert.equal(e.asunto, "Tu alta en Costaviva");
  assert.match(e.texto, /Mikel — Costaviva/);
  assert.match(e.texto, /Spam o en Promociones/);
  assert.match(e.texto, /login\?alta=1/);
  assert.match(e.html, /Entrar en Costaviva/);
  assert.equal(REMITENTE_PERSONAL, "Mikel — Costaviva <datos@costaviva.org>");
});

function red(usuario) {
  const llamadas = [];
  const fetchImpl = async (url, op = {}) => {
    llamadas.push({ url: String(url), metodo: op.method || "GET", cuerpo: op.body });
    if (String(url).includes("api.resend.com")) return new Response(JSON.stringify({ id: "x" }), { status: 200 });
    if (op.method === "PUT") return new Response("{}", { status: 200 });
    return new Response(JSON.stringify(usuario), { status: 200 });
  };
  return { fetchImpl, llamadas };
}

test("envía una vez, desde datos@, y marca la cuenta", async () => {
  const { fetchImpl, llamadas } = red({ id: ID, email: "persona@example.com", app_metadata: { provider: "email" } });
  const enviados = [];
  const enviar = async (_env, m) => { enviados.push(m); return { ok: true, id: "x" }; };
  const r = await enviarAltaPersonal({ id: ID, env: { SUPABASE_SERVICE_ROLE_KEY: "k" }, fetchImpl, enviar, ahora: new Date("2026-12-25T10:00:00Z") });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].from, "Mikel — Costaviva <datos@costaviva.org>");
  assert.equal(enviados[0].replyTo, "datos@costaviva.org");
  assert.equal(enviados[0].campana, "alta-sin-confirmar");
  const put = llamadas.find((l) => l.metodo === "PUT");
  assert.match(put.cuerpo, /email_alta_personal/);
  assert.match(put.cuerpo, /"provider":"email"/);
});

test("no envía si ya entró, ya se le mandó o el id no vale", async () => {
  const env = { SUPABASE_SERVICE_ROLE_KEY: "k" };
  const enviar = async () => assert.fail("no debe enviar");
  assert.equal((await enviarAltaPersonal({ id: ID, env, fetchImpl: red({ email: "a@b.c", email_confirmed_at: "2026-12-22" }).fetchImpl, enviar })).motivo, "ya_entro");
  assert.equal((await enviarAltaPersonal({ id: ID, env, fetchImpl: red({ email: "a@b.c", app_metadata: { email_alta_personal: "x" } }).fetchImpl, enviar })).motivo, "ya_enviado");
  await assert.rejects(enviarAltaPersonal({ id: "nope", env }), /no válido/);
});
