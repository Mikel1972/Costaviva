// Navegador de dentro de Instagram, Facebook, TikTok... (2026-12-19,
// assets/js/navegador-app.js). Sin red: node --test test/navegador-app.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const codigo = readFileSync(new URL("../assets/js/navegador-app.js", import.meta.url), "utf8");
function cargar(ua = "") {
  const g = { navigator: { userAgent: ua }, URL, URLSearchParams };
  vm.runInNewContext(codigo, g);
  return g.CvNavegadorApp;
}
const { detectar, urlSistema, conOrigen, conQuery } = cargar();

const UA = {
  instagramIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; es_ES; es; scale=3.00; 1179x2556; 646127346)",
  instagramAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 357.0.0.48.83 Android (34/14; 480dpi; 1080x2340; samsung; SM-S911B; dm1q; qcom; es_ES; 660394170)",
  facebookIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.38.104;FBBV/650000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/es_ES;FBOP/80]",
  facebookAndroid: "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230805.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.40.109;]",
  messengerIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LightSpeed [FBAN/MessengerLiteForiOS;FBAV/480.0.0.24.109;FBBV/1;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/es_ES;FBOP/0]",
  tiktokIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.0.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/es Region/ES",
  linkedinAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 [LinkedInApp]/9.30.1",
  safariIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  chromeIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  chromeAndroid: "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsungAndroid: "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  chromePc: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

test("detecta el navegador de dentro de cada app y el sistema", () => {
  assert.deepEqual({ ...detectar(UA.instagramIos) }, { app: "Instagram", so: "ios" });
  assert.deepEqual({ ...detectar(UA.instagramAndroid) }, { app: "Instagram", so: "android" });
  assert.deepEqual({ ...detectar(UA.facebookIos) }, { app: "Facebook", so: "ios" });
  assert.deepEqual({ ...detectar(UA.facebookAndroid) }, { app: "Facebook", so: "android" });
  assert.deepEqual({ ...detectar(UA.messengerIos) }, { app: "Messenger", so: "ios" });
  assert.deepEqual({ ...detectar(UA.tiktokIos) }, { app: "TikTok", so: "ios" });
  assert.deepEqual({ ...detectar(UA.linkedinAndroid) }, { app: "LinkedIn", so: "android" });
});

test("los navegadores normales no se tocan", () => {
  for (const k of ["safariIos", "chromeIos", "chromeAndroid", "samsungAndroid", "chromePc"]) assert.equal(detectar(UA[k]), null, k);
  assert.equal(detectar(""), null);
  assert.equal(detectar(undefined), null);
});

test("URL del navegador del sistema: Safari en iOS, intent de Chrome y genérico en Android", () => {
  const href = "https://costaviva.org/login?alta=1&utm_source=instagram&utm_campaign=bio";
  assert.equal(urlSistema(href, "ios"), "x-safari-https://costaviva.org/login?alta=1&utm_source=instagram&utm_campaign=bio");
  assert.equal(urlSistema(href, "android"),
    "intent://costaviva.org/login?alta=1&utm_source=instagram&utm_campaign=bio#Intent;scheme=https;package=com.android.chrome;end");
  assert.equal(urlSistema(href, "android-otro"), "intent://costaviva.org/login?alta=1&utm_source=instagram&utm_campaign=bio#Intent;scheme=https;end");
  // El hash propio no se cuela en el del intent.
  assert.equal(urlSistema("https://costaviva.org/empieza#x", "android"), "intent://costaviva.org/empieza#Intent;scheme=https;package=com.android.chrome;end");
  assert.equal(urlSistema("http://costaviva.org/empieza", "ios"), null);
  assert.equal(urlSistema(href, "otro"), null);
});

test("lleva la fuente y la campaña del primer contacto si la URL no las trae", () => {
  assert.equal(conOrigen("https://costaviva.org/login?alta=1", { fuente: "instagram", campana: "bio" }),
    "https://costaviva.org/login?alta=1&utm_source=instagram&utm_campaign=bio");
  assert.equal(conOrigen("https://costaviva.org/login?alta=1&utm_source=facebook", { fuente: "instagram", campana: "bio" }),
    "https://costaviva.org/login?alta=1&utm_source=facebook");
  assert.equal(conOrigen("https://costaviva.org/login?alta=1&ref=ABCDEFGH", { fuente: "instagram" }), "https://costaviva.org/login?alta=1&ref=ABCDEFGH");
  assert.equal(conOrigen("https://costaviva.org/empieza", null), "https://costaviva.org/empieza");
});

test("el destino del alta lleva la query de /empieza (utm, ref, lang) sin pisar la suya", () => {
  assert.equal(conQuery("https://costaviva.org/login?alta=1&lang=pt", "?utm_source=instagram&utm_campaign=bio&lang=en"),
    "https://costaviva.org/login?alta=1&lang=pt&utm_source=instagram&utm_campaign=bio");
  assert.equal(conQuery("https://costaviva.org/login?alta=1", ""), "https://costaviva.org/login?alta=1");
});

test("solo marca la página en iPhone/iPad y Android", () => {
  assert.deepEqual({ ...cargar(UA.instagramIos).info }, { app: "Instagram", so: "ios" });
  assert.equal(cargar(UA.safariIos).info, null);
  assert.equal(cargar("Mozilla/5.0 (Windows NT 10.0) Instagram 1.0").info, null);
});

test("login.html: el enlace del email vale en otro navegador (flowType implicit) y vuelve a /login", () => {
  const login = readFileSync(new URL("../login.html", import.meta.url), "utf8");
  assert.match(login, /createClient\(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, \{\s*auth: \{[^}]*flowType: "implicit"/);
  assert.doesNotMatch(login, /flowType: "pkce"/);
  // El hash del enlace (type=magiclink o signup) se gestiona a mano.
  assert.match(login, /tipoHash === "magiclink" \|\| tipoHash === "signup"/);
  for (const f of ["login.html", "empieza.html"]) {
    const html = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.ok(html.indexOf("/assets/js/navegador-app.js") < html.indexOf("</head>"), `${f}: navegador-app.js en el <head>`);
  }
  assert.match(login, /data-abrir-navegador/);
  // /empieza (2026-12-24, página de aterrizaje de los reels): el alta de /login
  // en la propia página, con UNA llamada (Google) y, como en /login, la línea
  // pequeña «¿Problemas con Google?» debajo; ningún otro aviso que compita.
  const empieza = readFileSync(new URL("../empieza.html", import.meta.url), "utf8");
  assert.equal((empieza.match(/data-abrir-navegador/g) || []).length, 1);
  assert.ok(empieza.indexOf("data-abrir-navegador") > empieza.indexOf('id="altaGoogle"'), "la línea va debajo de Google");
  assert.doesNotMatch(empieza, /id="avisoApp"/);
  assert.equal((empieza.match(/<a class="cta /g) || []).length, 1, "una sola llamada");
});
