// test/embudo-alta.test.js — contadores del alta y entrada de los nuevos
// (2026-12-14). Del 11 al 14/12: 10 altas (9 con Google, 1 por email) y en el
// embudo paso_alta_vista 6, paso_alta_google 1, paso_alta_enlace 1. Ver
// login.html (mostrarPantalla, contarVueltaGoogle) y la prueba en el
// navegador (test/navegador/embudo-alta.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { visitaDeBaliza, visitaAContar, esVueltaDeAcceso, PASOS } from "../functions/_lib/visitas.js";
import { origenDeVisita } from "../assets/js/origen.js";

const login = readFileSync(new URL("../login.html", import.meta.url), "utf8");
const empieza = readFileSync(new URL("../empieza.html", import.meta.url), "utf8");
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0";

function baliza(cuerpo) {
  return new Request("https://costaviva.org/contar-visita", {
    method: "POST",
    headers: { origin: "https://costaviva.org", "user-agent": UA, "content-type": "text/plain" },
    body: JSON.stringify(cuerpo),
  });
}

test("los siete pasos del alta los acepta el servidor", () => {
  for (const paso of ["alta_vista", "alta", "alta_ok", "alta_error", "alta_google", "alta_enlace"]) {
    const cuerpo = { paso, ruta: "/login?alta=1", referer: "" };
    const v = visitaDeBaliza(cuerpo, baliza(cuerpo));
    assert.equal(v?.p_pagina, PASOS[paso], paso);
  }
});

test("volver de Google o del enlace no cuenta como fuente «google»", () => {
  assert.equal(esVueltaDeAcceso("accounts.google.com"), true);
  assert.equal(esVueltaDeAcceso("imncbmizxkorotpeisic.supabase.co"), true);
  assert.equal(esVueltaDeAcceso("www.google.es"), false);
  const cuerpo = { paso: "alta_enlace", ruta: "/login", referer: "https://accounts.google.com/" };
  assert.equal(visitaDeBaliza(cuerpo, baliza(cuerpo)).p_fuente, "directo");
  // Con el primer contacto guardado, manda ese.
  const conOrigen = { ...cuerpo, origen: { fuente: "instagram", campana: "bio" } };
  assert.deepEqual(visitaDeBaliza(conOrigen, baliza(conOrigen)), { p_pagina: "paso_alta_enlace", p_fuente: "instagram", p_campana: "bio" });
  // Un buscador de Google sigue siendo «google».
  const buscador = { paso: "alta_vista", ruta: "/login", referer: "https://www.google.es/" };
  assert.equal(visitaDeBaliza(buscador, baliza(buscador)).p_fuente, "google");
  // La visita a /login al volver de Google no es una visita nueva.
  const vuelta = new Request("https://costaviva.org/login?google=1", { headers: { "user-agent": UA, referer: "https://accounts.google.com/" } });
  assert.equal(visitaAContar(vuelta, { status: 200, headers: new Headers({ "content-type": "text/html" }) }), null);
  // Ni se guarda como primer contacto (antes: google orgánico).
  assert.equal(origenDeVisita({ referrer: "https://accounts.google.com/", pathname: "/login" }), null);
  assert.equal(origenDeVisita({ referrer: "https://imncbmizxkorotpeisic.supabase.co/auth/v1/verify", pathname: "/login" }), null);
  assert.equal(origenDeVisita({ referrer: "https://www.google.com/search?q=x", pathname: "/login" }).fuente, "google");
});

test("login.html: alta_vista en cada camino, Google y la vuelta de Google cuentan", () => {
  const mostrar = login.match(/function mostrarPantalla\(caja\) \{[\s\S]*?\n\}/)[0];
  assert.match(mostrar, /pasoEmbudo\("alta_vista"\)/, "alta_vista al enseñar la caja del alta, venga de donde venga");
  assert.equal((login.match(/pasoEmbudo\("alta_vista"\)/g) || []).length, 1, "un solo sitio");
  // alta_ok es «email del alta enviado»: no al volver de Google.
  const aceptacion = login.match(/async function guardarAceptacionGoogle[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(aceptacion, /alta_ok/);
  const vuelta = login.match(/function contarVueltaGoogle[\s\S]*?\n\}/)[0];
  assert.match(vuelta, /contarAltaHecha\(user,/);
  assert.match(vuelta, /pasoEmbudo\("alta_google"\)/);
  assert.match(login, /getElementById\("btnGoogleLogin"\)\.addEventListener\("click", googleDesdeEntrar\)/);
  // Sin on*= (CSP con nonce).
  assert.doesNotMatch(login, /<[^>]+\son[a-z]+=/i);
});

// 2026-12-22 (alta con Google primero): sin el botón «Empezar gratis 14 días»
// encima de la caja, que repetía el del alta. Un título, Google primero y
// «¿Ya tienes cuenta? Entrar» dentro de la caja.
test("entrada de los nuevos: un título, Google primero, sin botón duplicado y «Entra» de /empieza va al login", () => {
  for (const idioma of ["es", "en", "pt"]) {
    const dic = readFileSync(new URL(`../assets/i18n/${idioma}.js`, import.meta.url), "utf8");
    assert.match(dic, /"login\.alta_titulo": "[^"]+"/, idioma);
    assert.doesNotMatch(dic, /"login\.nuevo_empezar"|"login\.email_primero"/, idioma);
  }
  assert.doesNotMatch(login, /id="entradaNuevo"|id="btnNuevoEmpezar"|id="btnNuevoEntrar"/);
  const caja = login.slice(login.indexOf('id="cajaRegistroDatos"'), login.indexOf('id="cajaAceptarGoogle"'));
  assert.equal((caja.match(/<h1/g) || []).length, 1, "un solo título");
  assert.match(caja, /<h1 data-i18n="login\.alta_titulo">Empieza gratis 14 días<\/h1>/);
  const google = caja.indexOf('id="btnGoogleAlta"');
  assert.ok(google > 0 && google < caja.indexOf('id="emailRegistro"') && google < caja.indexOf('id="btnContinuarRegistro"'), "Google antes que el email");
  assert.ok(caja.indexOf('id="btnYaTengoCuenta"') > caja.indexOf('id="btnContinuarRegistro"'));
  // Sin reordenar el alta dentro de Instagram (2026-12-19 → 2026-12-22).
  assert.doesNotMatch(login, /html\.navegador-app \.metodos-alta|class="email-primero/);
  assert.match(empieza, /href="\/login\?entrar=1" id="enlaceEntra"/);
});

// Alta completada (2026-12-18): paso_alta_ok marcó 0 el 16 y el 17/12 con 5 y
// 2 cuentas nuevas porque desde el 14/12 (#898) solo cuenta el email del alta
// enviado, y esos días todas las altas fueron con Google. El contador de
// altas es paso_alta_enlace, por email o con Google, en UN solo sitio y una
// vez por cuenta y navegador.
test("alta completada: los dos caminos (email y Google) cuentan alta_enlace por contarAltaHecha, una vez por cuenta", () => {
  assert.equal((login.match(/pasoEmbudo\("alta_enlace"/g) || []).length, 1, "alta_enlace sale solo de contarAltaHecha");
  const hecha = login.match(/function contarAltaHecha\(user, origen\) \{[\s\S]*?\n\}/)[0];
  assert.match(hecha, /pasoEmbudo\("alta_enlace", origen\)/);
  assert.match(hecha, /CLAVE_ALTA_CONTADA\) === user\.id\) return/, "una vez por cuenta en este navegador");
  const email = login.match(/async function trasEnlaceEmail[\s\S]*?\n\}/)[0];
  assert.match(email, /contarAltaHecha\(u, /, "vuelta del enlace del email");
  const google = login.match(/function contarVueltaGoogle[\s\S]*?\n\}/)[0];
  assert.match(google, /contarAltaHecha\(user, /, "vuelta de Google con la cuenta nueva");
  // Y alta_ok sigue siendo solo el email enviado: un único sitio, tras signUp.
  assert.equal((login.match(/pasoEmbudo\("alta_ok"\)/g) || []).length, 1);
});
