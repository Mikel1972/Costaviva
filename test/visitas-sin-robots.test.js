// test/visitas-sin-robots.test.js — filtro de robots del contador de visitas
// (2026-12-02, Mikel: ~3.800 «directo» en 30 días frente a ~150 de buscadores
// y redes). Lo importa test/captacion.test.js para que corra en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as V from "../functions/_lib/visitas.js";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// Navegadores de verdad: tienen que contar.
const PERSONAS = [
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.81 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 17_6; es_ES; es)",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/485.0.0.40.109;FBBV/1;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/17.6;FBSS/3;FBCR/;FBID/phone;FBLC/es_ES;FBOP/5]",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/343.0.695551749 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
];

// Robots, agentes, escáneres, monitores y programas: no cuentan.
const ROBOTS = [
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.69 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 (compatible; GoogleOther)",
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0;)",
  "Mediapartners-Google",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)",
  "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "Mozilla/5.0 (Windows NT 6.1; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.0 Safari/537.36 YandexRenderResolver/2.0",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 PTST/240201.150222",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0 OWASP ZAP",
  "Mozilla/5.0 (compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)",
  "Mozilla/5.0 (compatible; costaviva-vigia-bot/1.0)",
  "CostavivaEspejoBot/1.0",
  "Mozilla/5.0 (compatible; CostaVivaApp/0.1)",
  "node",
  "undici",
  "curl/8.5.0",
  "Go-http-client/1.1",
  "python-requests/2.32.3",
  "okhttp/4.12.0",
  "axios/1.7.7",
  "Java/17.0.2",
  "Scrapy/2.11 (+https://scrapy.org)",
  "",
];

test("esPersona: navegadores de verdad sí, robots y programas no", () => {
  for (const ua of PERSONAS) assert.equal(V.esPersona(ua), true, ua);
  for (const ua of ROBOTS) assert.equal(V.esPersona(ua), false, ua);
});

const baliza = (cuerpo, { host = "costaviva.org", ...cab } = {}) => V.visitaDeBaliza(cuerpo, new Request(`https://${host}/contar-visita`, {
  method: "POST", headers: { origin: `https://${host}`, "user-agent": PERSONAS[0], ...cab },
}));

test("la baliza solo cuenta en costaviva.org, nunca en las previews", () => {
  assert.equal(baliza({ ruta: "/mareas/bakio" }).p_fuente, "directo");
  assert.equal(baliza({ ruta: "/mareas/bakio" }, { host: "www.costaviva.org" }).p_pagina, "mareas");
  assert.equal(baliza({ ruta: "/mareas/bakio" }, { host: "28d7a910.fishnow-59u.pages.dev" }), null);
  assert.equal(baliza({ ruta: "/mareas/bakio" }, { host: "localhost" }), null);
  assert.equal(baliza({ paso: "cta", ruta: "/mareas/bakio" }, { host: "rama.fishnow-59u.pages.dev" }), null);
});

test("una página precargada (prerender) no cuenta", () => {
  assert.equal(baliza({ ruta: "/spots" }, { "sec-purpose": "prefetch;prerender" }), null);
  assert.equal(baliza({ paso: "cta", ruta: "/spots" }, { "sec-purpose": "prefetch;prerender" }), null);
});

test("quien ya tiene sesión de la app no es una visita de fuera; sus pasos sí cuentan", () => {
  assert.equal(baliza({ ruta: "/login" }, { cookie: "cv_sesion=1" }), null);
  assert.equal(baliza({ ruta: "/mareas/bakio", referer: "https://www.google.es/" }, { cookie: "a=b; cv_sesion=1" }), null);
  assert.equal(baliza({ ruta: "/login" }, { cookie: "cv_sesion=" }).p_pagina, "login");
  assert.equal(baliza({ paso: "cta", ruta: "/mareas/bakio" }, { cookie: "cv_sesion=1" }).p_pagina, "paso_cta");
});

test("robots que ejecutan JavaScript: ni visita ni paso", () => {
  for (const ua of ROBOTS) {
    assert.equal(baliza({ ruta: "/spots" }, { "user-agent": ua }), null, ua);
    assert.equal(baliza({ paso: "cta", ruta: "/spots" }, { "user-agent": ua }), null, ua);
  }
});

test("visita.js espera a que la página se vea (prerender y pestañas en segundo plano)", () => {
  const js = leer("assets/js/visita.js");
  assert.match(js, /document\.prerendering/);
  assert.match(js, /prerenderingchange/);
  assert.match(js, /visibilityState === "hidden"/);
  assert.match(js, /navigator\.webdriver/);
});

test("la tabla de visitas del informe no suma los pasos del embudo", async () => {
  const { tablaVisitas } = await import("../scripts/seo/efectividad-lib.mjs");
  const filas = [
    { dia: "2026-12-01", pagina: "mareas", fuente: "google", visitas: 5 },
    { dia: "2026-12-01", pagina: "paso_cta", fuente: "google", visitas: 2 },
    { dia: "2026-12-01", pagina: "paso_alta", fuente: "directo", visitas: 1 },
  ];
  const texto = tablaVisitas(filas, "2026-12-02").join("\n");
  assert.match(texto, /Ayer \(1\/12\): 5 visitas/);
  assert.doesNotMatch(texto, /paso_/);
});
