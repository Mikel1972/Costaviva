// scripts/vigia/alta.mjs — vigía del alta en un Chromium de verdad (2026-12-31).
//
// Mikel: «un agente que, todos los días, intente un alta por cada uno de los
// sitios posibles». El 19/12 el alta se rompió en silencio (0 altas varios
// días con cientos de visitas de los reels a /empieza). Cada día, por cada
// entrada (bio, reels, Facebook, login, inglés y portugués) y cada navegador
// (Instagram y Facebook por dentro, Chrome y Safari del móvil, ordenador):
//   - Google: pulsa «Continuar con Google» como una persona y espera la salida
//     a /auth/v1/authorize de nuestro Supabase, con la vuelta a costaviva.org.
//     Se corta ahí (se contesta aquí): nunca llega a Supabase ni a Google.
//   - Email: escribe vigia@example.invalid (dominio reservado) y pulsa
//     «Continuar con mi email». El envío (POST /auth/v1/otp) se contesta aquí
//     y nunca llega a Supabase: no se crea ninguna cuenta ni sale ningún email.
//     El CAPTCHA (Turnstile) no da token a un robot, así que se simula; que el
//     Turnstile de verdad carga y se pinta se mira aparte (prueba «captcha»).
//   - Dentro de Instagram/Facebook: «¿Problemas con Google? Ábrelo en…» tiene
//     que intentar abrir x-safari-https:// (iPhone) o intent:// (Android) y,
//     si la app no lo abre, dejar la pista y un Google que sigue funcionando.
// Un clic que en 8 s no lleva a ninguna parte es un FALLO.
//
// Solo lectura de producción: GET de las páginas. Las visitas no se cuentan
// (cookie cv_interno=1, «CostavivaVigia» en el user agent, /contar-visita y
// /api/errores contestados aquí). Nunca imprime tokens ni emails.
//
// Uso: node scripts/vigia/alta.mjs [--solo entrada,perfil] [--paralelo 4]
// Resumen en Markdown a GITHUB_STEP_SUMMARY (o a la salida). Sale con 1 si hay
// algún FALLO.
import { appendFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import {
  WEB, SUPABASE, EMAIL_FALSO, ESPERA_CLIC_MS, ESPERA_EMAIL_MS, LOCALE,
  casos, clasificar, errorPropio, limpiar, tablaResumen, hayFallo, PERFILES,
  comprobarPliegue, REDIRECCIONES, comprobarRedireccion,
} from "./alta-logica.mjs";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const MARCA_UA = " CostavivaVigia/1"; // no cuenta como visita (NO_PERSONA de _lib/visitas.js)
const TOKEN_CAPTCHA_SIMULADO = "vigia-captcha-simulado";

function argumento(nombre, porDefecto) {
  const i = process.argv.indexOf(nombre);
  return i > 0 ? process.argv[i + 1] : porDefecto;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(cond, ms, paso = 100) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await cond()) return true;
    await espera(paso);
  }
  return !!(await cond());
}

// Respuesta de Supabase a la salida a Google: { estado, location } o
// { error }. Cacheada por URL (todas las pruebas piden la misma o casi).
const respuestasAuthorize = new Map();
function preguntarAuthorize(route) {
  const url = route.request().url();
  if (!respuestasAuthorize.has(url)) {
    respuestasAuthorize.set(url, route.fetch({ maxRedirects: 0, timeout: 15000 })
      .then((resp) => ({ estado: resp.status(), location: resp.headers().location || null }))
      .catch((e) => ({ error: limpiar(e.message, 80) })));
  }
  return respuestasAuthorize.get(url);
}

// Contexto nuevo por prueba (sin nada guardado de la anterior).
async function nuevoContexto(navegador, { entrada, perfil }, { captchaReal }) {
  const ctx = await navegador.newContext({
    userAgent: perfil.userAgent + MARCA_UA,
    viewport: perfil.viewport, isMobile: perfil.isMobile, hasTouch: perfil.hasTouch, deviceScaleFactor: perfil.deviceScaleFactor,
    locale: LOCALE[entrada.idioma] || "es-ES",
  });
  await ctx.addCookies([{ name: "cv_interno", value: "1", domain: "costaviva.org", path: "/", secure: true }]);
  const capt = { authorize: null, otp: null, signup: null, bloqueadas: 0, turnstileApi: null };
  await ctx.route(/^https:\/\/(www\.)?costaviva\.org\/(contar-visita|api\/errores)/, (r) => r.fulfill({ status: 204, body: "" }));
  // Por si algo saliera directo a Google, sin pasar por Supabase.
  await ctx.route("https://accounts.google.com/**", (r) => {
    capt.authorize ??= r.request().url();
    return r.fulfill({ status: 200, contentType: "text/html", body: "<p>vigía</p>" });
  });
  // /auth/v1: Google y el envío del email se apuntan y se contestan aquí;
  // del resto solo pasa GET (p. ej. /settings) y cualquier escritura se corta.
  await ctx.route(`${SUPABASE}/auth/v1/**`, async (r) => {
    const q = r.request();
    const ruta = new URL(q.url()).pathname;
    if (q.method() === "OPTIONS") return r.fulfill({ status: 200, headers: CORS, body: "" });
    // Salida a Google: se contesta aquí, nunca llega a Supabase ni a Google.
    // Supabase sí se pregunta (un GET que solo contesta 302 a Google, sin
    // crear nada), una vez por URL y pasada, sin seguir la redirección.
    if (ruta === "/auth/v1/authorize") {
      capt.authorize ??= q.url();
      if (!capt.respuestaAuthorize) {
        capt.respuestaAuthorize = preguntarAuthorize(r);
        await capt.respuestaAuthorize;
      }
      return r.fulfill({ status: 200, contentType: "text/html", body: "<p>vigía: aquí empezaría Google</p>" });
    }
    if (ruta === "/auth/v1/otp" || ruta === "/auth/v1/signup") {
      let cuerpo = null;
      try { cuerpo = q.postDataJSON(); } catch { cuerpo = null; }
      const dato = { metodo: q.method(), url: q.url(), cuerpo };
      if (ruta === "/auth/v1/otp") capt.otp ??= dato; else capt.signup ??= dato;
      return r.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: "{}" });
    }
    if (q.method() === "GET") return r.continue();
    capt.bloqueadas++;
    return r.abort();
  });
  if (!captchaReal) {
    // Turnstile simulado (como test/navegador/embudo-alta.test.mjs): el de
    // verdad no da token a un robot. El api.js real no se carga para que no
    // pise al simulado.
    await ctx.route("https://challenges.cloudflare.com/turnstile/**", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
    await ctx.addInitScript((token) => {
      const t = { render: () => "vigia", getResponse: () => token, execute: () => {}, reset: () => {}, remove: () => {} };
      Object.defineProperty(window, "turnstile", { configurable: true, get: () => t, set: () => {} });
    }, TOKEN_CAPTCHA_SIMULADO);
  }
  return { ctx, capt };
}

function vigilar(pagina, cdp, capt) {
  const errores = [];
  const consola = [];
  const cambios = [];
  pagina.on("pageerror", (e) => errores.push(`JS: ${limpiar(e.message, 120)}`));
  pagina.on("console", (m) => {
    const texto = m.text();
    consola.push(texto);
    if (m.type() === "error" && errorPropio(m.location()?.url || "") && !/Failed to load resource/.test(texto)) errores.push(`consola: ${limpiar(texto, 120)}`);
  });
  pagina.on("requestfailed", (q) => {
    const motivo = q.failure()?.errorText || "";
    if (errorPropio(q.url()) && !/ERR_ABORTED/.test(motivo)) errores.push(`no carga ${limpiar(new URL(q.url()).pathname, 80)} (${motivo})`);
  });
  pagina.on("response", (r) => {
    if (r.status() >= 400 && errorPropio(r.url())) errores.push(`HTTP ${r.status()} en ${limpiar(new URL(r.url()).pathname, 80)}`);
  });
  // x-safari-https:// e intent:// no hacen petición: se ven en CDP.
  cdp.on("Page.frameRequestedNavigation", (e) => {
    if (/^(intent:|x-safari-)/.test(e.url)) cambios.push(e.url);
  });
  return { errores, consola, cambios };
}

const huella = (p) => p.evaluate(() => `${location.href}|${document.body?.innerText?.length || 0}`).catch(() => "");

// Mensaje de error visible en la página (el de /login o el de /empieza).
async function mensajeVisible(p) {
  return p.evaluate(() => {
    for (const el of document.querySelectorAll(".mensaje, [role=alert], .error")) {
      const s = getComputedStyle(el);
      const t = (el.innerText || "").trim();
      if (t && s.display !== "none" && s.visibility !== "hidden" && el.offsetParent !== null) return t;
    }
    return null;
  }).catch(() => null);
}

async function estadoBoton(loc) {
  if (!(await loc.count())) return { encontrado: false };
  const b = loc.first();
  return { encontrado: true, visible: await b.isVisible(), activo: await b.isEnabled() };
}

// En /login sin ?alta=1 una persona nueva pulsa «Crear cuenta».
async function abrirAlta(p, entrada) {
  if (entrada.pagina !== "login") return;
  const registro = p.locator("#cajaRegistroDatos");
  await hasta(async () => (await registro.isVisible()) || (await p.locator("#btnIrARegistro").isVisible()), 10000);
  if (await registro.isVisible()) return;
  const crear = p.locator("#btnIrARegistro");
  if (await crear.isVisible()) {
    await crear.click();
    await registro.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  }
}

// El botón de Google que se ve (el del alta, en /empieza o en /login).
const botonGoogle = (p) => p.locator("#altaGoogle, #btnGoogleAlta");
const campoEmail = (p) => p.locator("#altaEmailCampo, #emailRegistro");

async function pulsar(p, boton) {
  await boton.scrollIntoViewIfNeeded().catch(() => {});
  await boton.click({ timeout: 5000 });
}

async function probarGoogle(p, capt, obs) {
  const boton = botonGoogle(p).first();
  await boton.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  obs.boton = await estadoBoton(botonGoogle(p));
  if (!obs.boton.visible || !obs.boton.activo) return;
  const antes = await huella(p);
  await pulsar(p, boton);
  await hasta(() => !!capt.authorize, ESPERA_CLIC_MS);
  obs.authorize = capt.authorize;
  if (capt.respuestaAuthorize) obs.respuestaAuthorize = await capt.respuestaAuthorize;
  if (!obs.authorize) {
    obs.mensaje = await mensajeVisible(p);
    obs.cambioVisible = (await huella(p)) !== antes;
  }
}

async function probarEmail(p, capt, obs) {
  const campo = campoEmail(p).first();
  await campo.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  if (!(await campo.isVisible())) { obs.boton = { encontrado: (await campoEmail(p).count()) > 0, visible: false }; return; }
  await campo.fill(EMAIL_FALSO);
  const boton = p.locator("form:has(#altaEmailCampo) button[type=submit], form:has(#emailRegistro) button[type=submit], #btnContinuarRegistro").filter({ visible: true });
  obs.boton = await estadoBoton(boton);
  if (!obs.boton.encontrado) obs.boton = await estadoBoton(p.locator(".alta-email-boton, #btnContinuarRegistro"));
  if (!obs.boton.visible || !obs.boton.activo) return;
  const antes = await huella(p);
  await pulsar(p, boton.first());
  await hasta(() => !!capt.otp, ESPERA_EMAIL_MS);
  obs.otp = capt.otp;
  if (obs.otp) {
    // Con el envío bien contestado, tiene que enseñar «Revisa tu email».
    await p.locator("#cajaRegistroEsperando").waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
    if (!(await p.locator("#cajaRegistroEsperando").isVisible().catch(() => false))) obs.errores.push("tras enviar no enseña «Revisa tu email»");
  } else {
    obs.mensaje = await mensajeVisible(p);
    obs.cambioVisible = (await huella(p)) !== antes;
    if (capt.signup) obs.mensaje = `usa /auth/v1/signup en vez de /otp${obs.mensaje ? ` · ${obs.mensaje}` : ""}`;
  }
}

async function probarNavegador(p, capt, vig, obs) {
  const boton = p.locator("[data-abrir-navegador]").filter({ visible: true });
  await boton.first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  obs.boton = await estadoBoton(boton);
  if (!obs.boton.encontrado) obs.boton = await estadoBoton(p.locator("[data-abrir-navegador]"));
  if (!obs.boton.visible || !obs.boton.activo) return;
  await pulsar(p, boton.first());
  await hasta(() => vig.cambios.length > 0, ESPERA_CLIC_MS);
  obs.cambio = vig.cambios[0] || null;
  if (!obs.cambio) return;
  // Si la app no lo abre: pista (a los 1,5 s en iPhone, 3 s en Android) y
  // el Google de siempre, que tiene que seguir saliendo a Google.
  const pista = await hasta(() => p.locator("[data-pista-navegador]").filter({ visible: true }).count().then((n) => n > 0), 5000);
  const g = botonGoogle(p).first();
  let google = false;
  if (await g.isVisible().catch(() => false)) {
    await pulsar(p, g).catch(() => {});
    google = await hasta(() => !!capt.authorize, ESPERA_CLIC_MS);
  }
  obs.respaldo = { pista, google };
}

// ¿Se ve «Continuar con Google» sin desplazar cuando ya están los datos?
// Espera a la tarjeta «Hoy en tu zona» (#hoyZona pierde aria-busy o se
// oculta) y a que la red se calme, +2 s: lo que la empuja hacia abajo.
async function probarPliegue(p) {
  await p.waitForFunction(() => {
    const el = document.getElementById("hoyZona");
    return !el || el.hidden || el.getAttribute("aria-busy") !== "true";
  }, null, { timeout: 20000 }).catch(() => {});
  await p.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await espera(2000);
  const g = botonGoogle(p).first();
  if (!(await g.count())) return { resultado: "FALLO", detalle: "no hay botón de Google" };
  const medida = await p.evaluate(() => {
    scrollTo(0, 0);
    const el = document.querySelector("#altaGoogle, #btnGoogleAlta");
    const r = el.getBoundingClientRect();
    const hoy = document.getElementById("hoyZona");
    return { bottom: r.bottom + scrollY, alto: innerHeight, visible: r.width > 0 && r.height > 0, sinDatos: !!hoy && hoy.hidden };
  });
  if (!medida.visible) return { resultado: "FALLO", detalle: "el botón de Google no se ve" };
  return comprobarPliegue(medida);
}

// Portada: GET sin cookies, sin seguir la redirección.
export async function probarRedirecciones() {
  const filas = [];
  for (const caso of REDIRECCIONES) {
    let resp;
    try {
      const r = await fetchConTiempo(WEB + caso.ruta, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" + MARCA_UA } }, TIEMPO.usuario);
      resp = { estado: r.status, location: r.headers.get("location") };
    } catch (e) {
      resp = { error: limpiar(e.message, 80) };
    }
    filas.push({ entrada: caso.nombre, navegador: "sin navegador (GET)", prueba: "redireccion", idEntrada: caso.ruta, idPerfil: "-", ...comprobarRedireccion(caso, resp) });
  }
  return filas;
}

// Turnstile de verdad en /login?alta=1: que su script carga y pinta el
// widget al enviar, y que no hay error de configuración (sitekey, dominio).
// Un robot no saca token: el envío no sale (y si saliera, se contesta aquí).
async function probarCaptcha(p, capt, vig) {
  const campo = p.locator("#emailRegistro");
  await campo.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  if (!(await campo.isVisible())) return { resultado: "FALLO", detalle: "no se ve el formulario del alta" };
  await campo.fill(EMAIL_FALSO);
  await p.locator("#btnContinuarRegistro").click({ timeout: 5000 });
  const pintado = await hasta(() => p.evaluate(() => {
    const c = document.querySelector("#turnstileRegistro");
    return !!c && (c.childElementCount > 0 || !!c.shadowRoot || !!document.querySelector('input[name="cf-turnstile-response"]'));
  }).catch(() => false), 10000);
  await espera(1500);
  const config = vig.consola.map((t) => t.match(/Turnstile\]?\s*(?:Error|error)[^0-9]*(1101\d\d|1102\d\d|400020)/)).find(Boolean);
  if (capt.turnstileApi === null) return { resultado: "FALLO", detalle: "no se pide el script de Turnstile (challenges.cloudflare.com)" };
  if (capt.turnstileApi >= 400) return { resultado: "FALLO", detalle: `el script de Turnstile da HTTP ${capt.turnstileApi}` };
  if (config) return { resultado: "FALLO", detalle: `Turnstile mal configurado (código ${config[1]}: sitekey o dominio)` };
  if (!pintado) return { resultado: "AVISO", detalle: "Turnstile carga pero no se ve el widget en 10 s" };
  return { resultado: capt.otp ? "AVISO" : "OK", detalle: capt.otp ? "Turnstile dio token a un robot (envío contestado aquí)" : "Turnstile carga y se pinta (a un robot no le da token: es lo esperado)" };
}

async function unCaso(navegador, caso) {
  const { entrada, perfil, prueba } = caso;
  const fila = { entrada: entrada.nombre, navegador: perfil.nombre, prueba, idEntrada: entrada.id, idPerfil: perfil.id };
  const { ctx, capt } = await nuevoContexto(navegador, caso, { captchaReal: prueba === "captcha" });
  try {
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Page.enable");
    const vig = vigilar(p, cdp, capt);
    p.on("response", (r) => { if (r.url().startsWith("https://challenges.cloudflare.com/turnstile/v0/api.js")) capt.turnstileApi = r.status(); });
    const obs = { prueba, so: perfil.so, errores: vig.errores };
    try {
      const r = await p.goto(WEB + entrada.ruta, { waitUntil: "load", timeout: 30000 });
      if (!r || r.status() >= 400) obs.cargaError = `HTTP ${r ? r.status() : "sin respuesta"}`;
      else if (!errorPropio(p.url())) obs.cargaError = `acaba en ${limpiar(new URL(p.url()).hostname)}`;
    } catch (e) {
      obs.cargaError = limpiar(e.message, 100);
    }
    if (!obs.cargaError) {
      await abrirAlta(p, entrada);
      if (prueba === "captcha") return { ...fila, ...(await probarCaptcha(p, capt, vig)) };
      if (prueba === "pliegue") return { ...fila, ...(await probarPliegue(p)) };
      if (prueba === "google") await probarGoogle(p, capt, obs);
      else if (prueba === "email") await probarEmail(p, capt, obs);
      else await probarNavegador(p, capt, vig, obs);
    }
    if (capt.bloqueadas) obs.errores.push(`${capt.bloqueadas} escritura(s) a Supabase Auth cortadas`);
    return { ...fila, ...clasificar(obs) };
  } catch (e) {
    return { ...fila, resultado: "FALLO", detalle: `el robot no pudo terminar: ${limpiar(e.message, 120)}` };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function vigilarAlta({ solo = null, paralelo = 4 } = {}) {
  let lista = casos();
  // Turnstile de verdad: una vez por navegador, en el alta directa.
  for (const perfil of PERFILES) lista.push({ entrada: { id: "login-alta-captcha", nombre: "Alta directa (/login?alta=1)", ruta: "/login?alta=1", idioma: "es", pagina: "login" }, perfil, prueba: "captcha" });
  if (solo) {
    const [e, pf] = solo.split(",");
    lista = lista.filter((c) => (!e || c.entrada.id.startsWith(e)) && (!pf || c.perfil.id === pf));
  }
  const navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const filas = new Array(lista.length);
  let siguiente = 0;
  async function trabajador() {
    while (siguiente < lista.length) {
      const i = siguiente++;
      filas[i] = await unCaso(navegador, lista[i]);
      const f = filas[i];
      console.log(`${f.resultado.padEnd(5)} ${f.idEntrada} · ${f.idPerfil} · ${f.prueba}: ${f.detalle}`);
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.max(1, paralelo) }, trabajador));
  } finally {
    await navegador.close();
  }
  if (!solo) {
    const red = await probarRedirecciones();
    for (const f of red) console.log(`${f.resultado.padEnd(5)} ${f.idEntrada} · redirección: ${f.detalle}`);
    filas.push(...red);
  }
  return filas;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const filas = await vigilarAlta({ solo: argumento("--solo", null), paralelo: Number(argumento("--paralelo", "4")) });
  const md = tablaResumen(filas.map((f) => ({ ...f, prueba: f.prueba === "captcha" ? "CAPTCHA real" : f.prueba })));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  else console.log("\n" + md);
  const salida = argumento("--json", null);
  if (salida) writeFileSync(salida, JSON.stringify({ fecha: new Date().toISOString(), filas: filas.map(({ entrada, navegador, prueba, resultado, detalle }) => ({ entrada, navegador, prueba, resultado, detalle })) }, null, 2) + "\n");
  process.exit(hayFallo(filas) ? 1 : 0);
}
