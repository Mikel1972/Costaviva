import test from "node:test";
import assert from "node:assert/strict";
import { emailFundador, enviarFundador } from "../scripts/avisos/email-fundador.mjs";

const ID = "00000000-0000-4000-8000-000000000003";

test("texto aprobado: buena noticia, seleccionado, 29,99 €, 14 de enero, sin sorteo ni «gratis»", () => {
  const e = emailFundador();
  assert.equal(e.asunto, "¡Tenemos una buena noticia para ti! 🎣");
  assert.match(e.texto, /has sido uno de los seleccionados/);
  assert.match(e.texto, /29,99 € al año, para siempre/);
  assert.match(e.texto, /14 de enero/);
  assert.match(e.texto, /siguiente persona de la lista/);
  assert.match(e.texto, /más divertida, más fructífera y más segura/);
  assert.match(e.texto, /Mikel — Costaviva/);
  assert.match(e.html, /https:\/\/costaviva\.org\/suscripcion/);
  assert.doesNotMatch(e.texto + e.html, /sorteo|primer|gratis/i);
});

function red({ filas = [{ estado: "active", fundador: false }], usuario }) {
  const llamadas = [];
  const fetchImpl = async (url, op = {}) => {
    llamadas.push({ url: String(url), metodo: op.method || "GET", cuerpo: op.body });
    if (String(url).includes("/rest/v1/suscripciones")) return new Response(JSON.stringify(filas), { status: 200 });
    if (op.method === "PUT") return new Response("{}", { status: 200 });
    return new Response(JSON.stringify(usuario), { status: 200 });
  };
  return { fetchImpl, llamadas };
}

test("envía una vez desde datos@ y marca la cuenta", async () => {
  const { fetchImpl, llamadas } = red({ usuario: { email: "persona@example.com", app_metadata: {} } });
  const enviados = [];
  const r = await enviarFundador({ id: ID, env: { SUPABASE_SERVICE_ROLE_KEY: "k" }, fetchImpl, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(r.ok, true);
  assert.equal(enviados[0].from, "Mikel — Costaviva <datos@costaviva.org>");
  assert.equal(enviados[0].campana, "fundador-2027");
  assert.match(llamadas.find((l) => l.metodo === "PUT").cuerpo, /email_fundador_2027/);
});

test("no envía sin suscripción, si ya es fundador, si ya se mandó o con id raro", async () => {
  const env = { SUPABASE_SERVICE_ROLE_KEY: "k" };
  const enviar = async () => assert.fail("no debe enviar");
  assert.equal((await enviarFundador({ id: ID, env, enviar, fetchImpl: red({ filas: [], usuario: { email: "a@b.c" } }).fetchImpl })).motivo, "sin_suscripcion_activa");
  assert.equal((await enviarFundador({ id: ID, env, enviar, fetchImpl: red({ filas: [{ estado: "active", fundador: true }], usuario: { email: "a@b.c" } }).fetchImpl })).motivo, "ya_es_fundador");
  assert.equal((await enviarFundador({ id: ID, env, enviar, fetchImpl: red({ usuario: { email: "a@b.c", app_metadata: { email_fundador_2027: "x" } } }).fetchImpl })).motivo, "ya_enviado");
  await assert.rejects(enviarFundador({ id: "x", env }), /no válido/);
});
