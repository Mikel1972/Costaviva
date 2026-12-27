import test from "node:test";
import assert from "node:assert/strict";
import { emailEspecieValidada, enviarEspecieValidada } from "../scripts/avisos/email-especie-validada.mjs";

test("email de especie validada: gracias, validada, 20 escamas y ranking; sin frases en negativo", () => {
  const { asunto, texto, html } = emailEspecieValidada({ especie: "Calamar", detalle: "Es un calamar común (Loligo vulgaris)." });
  assert.match(asunto, /Gracias por tu calamar/);
  assert.match(texto, /validada/); assert.match(texto, /20 escamas/); assert.match(texto, /ranking/);
  assert.match(texto, /Loligo vulgaris/); assert.match(html, /Mikel — Costaviva/);
  assert.doesNotMatch(texto, /\bno (te|lo|la|hemos|podemos)\b/i);
});

test("solo si la sugerencia está hecha, es de especie y una vez", async () => {
  const fila = { user_id: "u", estado: "hecha", texto: "🐟 Especie nueva: Calamar / chipirón\nZona: País Vasco" };
  const usuario = { email: "x@y.z", app_metadata: {} };
  const enviados = [];
  const fetchImpl = async (url, o = {}) => ({ ok: true, json: async () => (url.includes("/rest/v1/sugerencias") ? [fila] : usuario) });
  const env = { SUPABASE_SERVICE_ROLE_KEY: "k" };
  const res = await enviarEspecieValidada({ id: "1", env, fetchImpl, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(res.ok, true); assert.equal(enviados.length, 1); assert.match(enviados[0].subject, /calamar/);
  usuario.app_metadata = { email_especie_validada: [1] };
  assert.equal((await enviarEspecieValidada({ id: "1", env, fetchImpl, enviar: async () => ({ ok: true }) })).motivo, "ya_enviado");
  fila.estado = "vista"; usuario.app_metadata = {};
  assert.equal((await enviarEspecieValidada({ id: "1", env, fetchImpl, enviar: async () => ({ ok: true }) })).motivo, "sin_validar");
});
