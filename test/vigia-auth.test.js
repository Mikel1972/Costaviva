import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluarAjustesAuth, evaluarSondaCaptcha, EMAIL_SONDA } from "../scripts/vigia/auth-logica.mjs";

const bien = { external: { anonymous_users: false, google: true, email: true, phone: false, github: false }, disable_signup: false, mailer_autoconfirm: false, phone_autoconfirm: false, saml_enabled: false };

test("ajustes de Auth: los de hoy pasan; confirmar email apagado, anónimos o proveedores de más, no", () => {
  assert.deepEqual(evaluarAjustesAuth(bien), []);
  assert.match(evaluarAjustesAuth({ ...bien, mailer_autoconfirm: true })[0], /confirmación de email/);
  assert.match(evaluarAjustesAuth({ ...bien, external: { ...bien.external, anonymous_users: true } })[0], /anónimas/);
  assert.match(evaluarAjustesAuth({ ...bien, external: { ...bien.external, github: true } })[0], /github/);
  assert.match(evaluarAjustesAuth(null)[0], /JSON/);
});

test("sonda de CAPTCHA: solo captcha_failed (o 429) es puerta cerrada", () => {
  assert.equal(evaluarSondaCaptcha("/auth/v1/otp", 400, '{"code":400,"error_code":"captcha_failed"}'), null);
  assert.equal(evaluarSondaCaptcha("/auth/v1/otp", 429, "{}"), null);
  assert.match(evaluarSondaCaptcha("/auth/v1/otp", 422, '{"error_code":"otp_disabled"}'), /no se exige/);
  assert.match(evaluarSondaCaptcha("/auth/v1/recover", 200, "{}"), /200/);
});

test("la sonda nunca crea cuentas ni manda emails: dominio .invalid, create_user=false y sin /signup", () => {
  assert.match(EMAIL_SONDA, /\.invalid$/);
  const f = readFileSync(new URL("../scripts/vigia/fugas.mjs", import.meta.url), "utf8");
  assert.match(f, /create_user: false/);
  assert.doesNotMatch(f, /auth\/v1\/signup|"signup"/);
});
