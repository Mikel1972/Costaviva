// Vigía del alta (2026-12-31, Mikel: «un agente que, todos los días, intente
// un alta por cada uno de los sitios posibles»): entradas y navegadores,
// cómo se juzga cada clic, la regla «visitas sin altas» y el aviso.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENTRADAS, PERFILES, casos, pruebasDe, clasificar, comprobarAuthorize, comprobarOtp,
  comprobarCambioNavegador, comprobarRespuestaAuthorize, reglaVisitasSinAltas, sumarVisitas, contarAltas,
  desdeVentana, tablaResumen, hayFallo, cuerpoAviso, limpiar, EMAIL_FALSO, SUPABASE, MIN_VISITAS,
  comprobarPliegue, PANTALLA_MOVIL, REDIRECCIONES, comprobarRedireccion,
} from "../scripts/vigia/alta-logica.mjs";
import { onRequest as irDesdeIg } from "../functions/ig.js";

const GOOGLE_OK = `${SUPABASE}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent("https://costaviva.org/login?google=1")}`;
const OTP_OK = {
  metodo: "POST",
  url: `${SUPABASE}/auth/v1/otp?redirect_to=${encodeURIComponent("https://costaviva.org/login")}`,
  cuerpo: { email: EMAIL_FALSO, create_user: true, data: { condiciones_alta_version: "2026-12-22", idioma: "es" }, gotrue_meta_security: { captcha_token: "x" } },
};
const BOTON = { encontrado: true, visible: true, activo: true };

test("entradas: bio, reels, Facebook, login y los tres idiomas", () => {
  const ids = ENTRADAS.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, "ids únicos");
  for (const r of ["/ig", "/ig/lubina/costa-vasca", "/login", "/nz", "/pt"]) assert.ok(ENTRADAS.some((e) => e.ruta === r), `falta ${r}`);
  assert.ok(ENTRADAS.some((e) => e.ruta.startsWith("/empieza?") && e.ruta.includes("zona=") && e.ruta.includes("utm_source=instagram")), "reel con zona");
  assert.ok(ENTRADAS.some((e) => e.ruta.includes("utm_source=facebook")), "enlace de Facebook");
  assert.ok(ENTRADAS.some((e) => e.ruta.startsWith("/login?alta=1")), "alta directa");
  for (const idioma of ["es", "en", "pt"]) {
    assert.ok(ENTRADAS.some((e) => e.idioma === idioma && e.pagina === "empieza"), `/empieza en ${idioma}`);
    assert.ok(ENTRADAS.some((e) => e.idioma === idioma && e.pagina === "login"), `/login en ${idioma}`);
  }
  // Las rutas en inglés y portugués existen y son lo que creemos.
  assert.ok(ENTRADAS.find((e) => e.id === "en-login").ruta.includes("lang=en"));
  assert.ok(ENTRADAS.find((e) => e.id === "pt-login").ruta.includes("lang=pt"));
  const nz = readFileSync(new URL("../functions/nz.js", import.meta.url), "utf8");
  assert.match(nz, /empieza/); assert.match(nz, /lang/);
  const pt = readFileSync(new URL("../functions/pt/index.js", import.meta.url), "utf8");
  assert.match(pt, /empieza/); assert.match(pt, /lang/);
  const ig = new URL(irDesdeIg({ request: new Request("https://costaviva.org/ig") }).headers.get("location"));
  assert.equal(ig.pathname, "/empieza");
});

test("navegadores: Instagram y Facebook por dentro, Chrome y Safari del móvil, ordenador", () => {
  const ua = (id) => PERFILES.find((p) => p.id === id)?.userAgent || "";
  assert.match(ua("ig-android"), /Instagram/); assert.match(ua("ig-android"), /Android.*; wv\)/);
  assert.match(ua("ig-ios"), /iPhone.*Instagram/);
  assert.match(ua("fb-android"), /FB_IAB\/FB4A/);
  assert.match(ua("chrome-android"), /Android.*Chrome\/.*Mobile/);
  assert.match(ua("safari-iphone"), /iPhone.*Version\/.*Safari/);
  assert.doesNotMatch(ua("chrome-pc"), /Mobile|Android|iPhone/);
  // navegador-app.js detecta las apps (y solo ellas) con estos user agents.
  const fuente = readFileSync(new URL("../assets/js/navegador-app.js", import.meta.url), "utf8");
  const g = { navigator: { userAgent: "" } };
  new Function("window", fuente.replace(/\}\)\(\s*(typeof window[^)]*|window|this|globalThis)\s*\);?\s*$/, "})(window);"))(g);
  for (const p of PERFILES) {
    const info = g.CvNavegadorApp.detectar(p.userAgent);
    assert.equal(info?.app || null, p.app, `${p.id}: app detectada`);
  }
});

test("cada entrada se prueba en cada navegador: Google, email y, en las apps, «Ábrelo en…»", () => {
  const lista = casos();
  for (const e of ENTRADAS) for (const p of PERFILES) {
    const de = lista.filter((c) => c.entrada.id === e.id && c.perfil.id === p.id).map((c) => c.prueba).sort();
    assert.deepEqual(de, pruebasDe(p, e).sort(), `${e.id} × ${p.id}`);
    assert.ok(de.includes("google") && de.includes("email"));
    assert.equal(de.includes("navegador"), !!p.app, `${p.id}: «Ábrelo en…» solo dentro de una app`);
    assert.equal(de.includes("pliegue"), p.isMobile && e.pagina === "empieza", `${e.id} × ${p.id}: Google sin desplazar en el móvil`);
  }
});

test("Google: authorize de nuestro Supabase, provider google y vuelta a costaviva.org", () => {
  assert.equal(comprobarAuthorize(GOOGLE_OK).ok, true);
  assert.equal(comprobarAuthorize("https://accounts.google.com/o/oauth2/v2/auth?x=1").ok, true);
  assert.equal(comprobarAuthorize(`https://otro.supabase.co/auth/v1/authorize?provider=google&redirect_to=https://costaviva.org/`).ok, false);
  assert.equal(comprobarAuthorize(`${SUPABASE}/auth/v1/authorize?provider=github&redirect_to=https://costaviva.org/`).ok, false);
  assert.equal(comprobarAuthorize(`${SUPABASE}/auth/v1/authorize?provider=google`).ok, false, "sin redirect_to");
  assert.equal(comprobarAuthorize(`${SUPABASE}/auth/v1/authorize?provider=google&redirect_to=https://abc.costaviva.pages.dev/login`).ok, false, "vuelta a una preview");
  // Lo que contesta Supabase.
  assert.equal(comprobarRespuestaAuthorize({ estado: 302, location: "https://accounts.google.com/o/oauth2/v2/auth?state=opaco" }).ok, true);
  assert.equal(comprobarRespuestaAuthorize({ estado: 400, location: null }).ok, false, "proveedor apagado");
  assert.equal(comprobarRespuestaAuthorize({ estado: 302, location: "https://costaviva.org/#error=x" }).ok, false);
  assert.equal(comprobarRespuestaAuthorize({ error: "timeout" }).ok, false);
  const jwt = (o) => `e30.${Buffer.from(JSON.stringify(o)).toString("base64url")}.firma`;
  assert.equal(comprobarRespuestaAuthorize({ estado: 302, location: `https://accounts.google.com/a?state=${jwt({ referrer: "https://costaviva.org/login?google=1" })}` }).ok, true);
  assert.equal(comprobarRespuestaAuthorize({ estado: 302, location: `https://accounts.google.com/a?state=${jwt({ referrer: "http://localhost:3000" })}` }).ok, false, "redirect_to fuera de la lista de Supabase");
});

test("email: POST /otp con el email escrito, create_user, CAPTCHA, aceptación y vuelta a costaviva.org", () => {
  assert.equal(comprobarOtp(OTP_OK).ok, true);
  const con = (cambio) => ({ ...OTP_OK, ...cambio, cuerpo: { ...OTP_OK.cuerpo, ...(cambio.cuerpo || {}) } });
  assert.equal(comprobarOtp(con({ metodo: "GET" })).ok, false);
  assert.equal(comprobarOtp(con({ cuerpo: { email: "otro@example.invalid" } })).ok, false);
  assert.equal(comprobarOtp(con({ cuerpo: { create_user: false } })).ok, false, "el login no da de alta");
  assert.equal(comprobarOtp(con({ cuerpo: { gotrue_meta_security: {} } })).ok, false, "sin CAPTCHA");
  assert.equal(comprobarOtp(con({ cuerpo: { data: {} } })).ok, false, "sin la aceptación");
  assert.equal(comprobarOtp(con({ url: `${SUPABASE}/auth/v1/otp` })).ok, false, "sin redirect_to");
  assert.equal(comprobarOtp(con({ url: `${SUPABASE}/auth/v1/otp?redirect_to=https%3A%2F%2Fevil.example%2F` })).ok, false);
  // Nunca devuelve el email.
  for (const c of [OTP_OK, con({ cuerpo: { email: "persona@ejemplo.test" } })]) assert.doesNotMatch(comprobarOtp(c).motivo, /@/);
});

test("«Ábrelo en…»: x-safari-https en iPhone, intent:// en Android, siempre a costaviva.org", () => {
  assert.equal(comprobarCambioNavegador("x-safari-https://costaviva.org/empieza?utm_source=instagram", "ios").ok, true);
  assert.equal(comprobarCambioNavegador("intent://costaviva.org/empieza?x=1#Intent;scheme=https;package=com.android.chrome;end", "android").ok, true);
  assert.equal(comprobarCambioNavegador("intent://costaviva.org/empieza#Intent;scheme=https;end", "android").ok, true);
  assert.equal(comprobarCambioNavegador("intent://costaviva.org/empieza#Intent;package=com.android.chrome;end", "android").ok, false, "sin scheme");
  assert.equal(comprobarCambioNavegador("intent://evil.example/#Intent;scheme=https;end", "android").ok, false);
  assert.equal(comprobarCambioNavegador("intent://costaviva.org/#Intent;scheme=https;end", "ios").ok, false, "intent en iPhone");
  assert.equal(comprobarCambioNavegador("x-safari-https://costaviva.org/", "android").ok, false);
});

test("clasificar: un clic que no lleva a ninguna parte es FALLO", () => {
  const base = { boton: BOTON, errores: [] };
  assert.equal(clasificar({ ...base, prueba: "google", authorize: GOOGLE_OK }).resultado, "OK");
  assert.equal(clasificar({ ...base, prueba: "google", authorize: GOOGLE_OK, respuestaAuthorize: { estado: 302, location: "https://accounts.google.com/x" } }).resultado, "OK");
  assert.equal(clasificar({ ...base, prueba: "google", authorize: GOOGLE_OK, respuestaAuthorize: { estado: 400 } }).resultado, "FALLO");
  assert.equal(clasificar({ ...base, prueba: "google", authorize: null }).resultado, "FALLO");
  assert.match(clasificar({ ...base, prueba: "google", authorize: null }).detalle, /no hace nada/);
  assert.match(clasificar({ ...base, prueba: "google", mensaje: "No se pudo" }).detalle, /No se pudo/);
  assert.equal(clasificar({ ...base, prueba: "google", authorize: GOOGLE_OK, errores: ["JS: x"] }).resultado, "AVISO", "funciona pero con errores");
  assert.equal(clasificar({ ...base, prueba: "email", otp: OTP_OK }).resultado, "OK");
  assert.equal(clasificar({ ...base, prueba: "email", otp: null, cambioVisible: true }).resultado, "FALLO");
  assert.equal(clasificar({ ...base, prueba: "email", otp: null, captchaPendiente: true }).resultado, "AVISO");
  assert.equal(clasificar({ prueba: "google", boton: { encontrado: false }, errores: [] }).resultado, "FALLO");
  assert.equal(clasificar({ prueba: "google", boton: { encontrado: true, visible: false }, errores: [] }).resultado, "FALLO");
  assert.equal(clasificar({ prueba: "email", boton: { encontrado: true, visible: true, activo: false }, errores: [] }).resultado, "FALLO");
  assert.equal(clasificar({ prueba: "google", cargaError: "HTTP 500", errores: [] }).resultado, "FALLO");
  // «Ábrelo en…»
  const nav = { ...base, prueba: "navegador", so: "ios", cambio: "x-safari-https://costaviva.org/empieza" };
  assert.equal(clasificar({ ...nav, respaldo: { pista: true, google: true } }).resultado, "OK");
  assert.equal(clasificar({ ...nav, respaldo: { pista: false, google: true } }).resultado, "AVISO");
  assert.equal(clasificar({ ...nav, respaldo: { pista: true, google: false } }).resultado, "FALLO", "sin un Google que funcione");
  assert.equal(clasificar({ ...nav, cambio: null }).resultado, "FALLO");
});

test("visitas sin altas: ≥ 40 visitas y 0 altas en 48 h = FALLO", () => {
  assert.equal(MIN_VISITAS, 40);
  assert.equal(reglaVisitasSinAltas({ visitas: 40, altas: 0 }).resultado, "FALLO");
  assert.equal(reglaVisitasSinAltas({ visitas: 300, altas: 0 }).resultado, "FALLO");
  assert.equal(reglaVisitasSinAltas({ visitas: 39, altas: 0 }).resultado, "OK", "pocas visitas: no se puede concluir");
  assert.equal(reglaVisitasSinAltas({ visitas: 300, altas: 1 }).resultado, "OK");
  assert.equal(reglaVisitasSinAltas({ visitas: NaN, altas: 0 }).resultado, "FALLO");
  const desde = desdeVentana(new Date("2026-12-31T06:37:00Z"));
  assert.equal(desde, "2026-12-29");
  const filas = [
    { dia: "2026-12-28", pagina: "empieza", visitas: 500 },
    { dia: "2026-12-29", pagina: "empieza", visitas: 20 },
    { dia: "2026-12-30", pagina: "login", visitas: 15 },
    { dia: "2026-12-31", pagina: "empieza", visitas: 7 },
    { dia: "2026-12-30", pagina: "mareas", visitas: 999 },
  ];
  assert.equal(sumarVisitas(filas, desde), 42);
  const usuarios = [{ created_at: "2026-12-28T23:59:59Z" }, { created_at: "2026-12-29T00:00:01Z" }];
  assert.equal(contarAltas(usuarios, `${desde}T00:00:00Z`), 1);
});

test("resumen y aviso: tabla en español, lo roto primero, sin emails ni tokens", () => {
  const filas = [
    { entrada: "Login (/login)", navegador: "Chrome ordenador", prueba: "google", resultado: "OK", detalle: "Google: vuelta a /login" },
    { entrada: "Bio de Instagram (/ig)", navegador: "Instagram iPhone", prueba: "email", resultado: "FALLO", detalle: "el clic no hace nada" },
  ];
  const md = tablaResumen(filas);
  assert.match(md, /\| Entrada \| Navegador \| Prueba \| Resultado \| Detalle \|/);
  assert.ok(md.indexOf("FALLO") < md.indexOf("✅ OK"), "lo roto arriba");
  assert.equal(hayFallo(filas), true);
  assert.equal(hayFallo([filas[0]]), false);
  const aviso = cuerpoAviso({ alta: { filas }, visitas: "❌ Visitas sin altas: 120 visitas y 0 altas", runUrl: "https://github.com/x/y/actions/runs/1" });
  assert.match(aviso, /1 de 2 pruebas fallan/);
  assert.match(aviso, /Instagram iPhone/);
  assert.match(aviso, /120 visitas/);
  assert.match(cuerpoAviso({ alta: null, visitas: null, runUrl: "" }), /no llegó a ejecutarse/);
  assert.equal(limpiar("fallo de persona@ejemplo.test con eyJhbGciOi.eyJzdWIi.abc en https://x.org/a?token=1"), "fallo de [email] con [jwt] en https://x.org/a");
});

test("workflow: diario, a mano, pausa, sin Dependabot, misma Playwright que navegador.yml y sin emails", () => {
  const wf = readFileSync(new URL("../.github/workflows/vigia-alta.yml", import.meta.url), "utf8");
  const nav = readFileSync(new URL("../.github/workflows/navegador.yml", import.meta.url), "utf8");
  assert.match(wf, /cron: "\d+ \d+ \* \* \*"/);
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, /vars\.AUTOMATION_PAUSED != 'true'/);
  assert.match(wf, /dependabot\[bot\]/);
  const version = nav.match(/playwright@([\d.]+)/)[1];
  assert.ok(wf.includes(`playwright@${version}`), `Playwright ${version} como navegador.yml`);
  assert.match(wf, /scripts\/vigia\/alta\.mjs/);
  assert.match(wf, /scripts\/vigia\/visitas-sin-altas\.mjs/);
  assert.match(wf, /gh issue create/);
  for (const f of ["../.github/workflows/vigia-alta.yml", "../scripts/vigia/alta.mjs", "../scripts/vigia/alta-logica.mjs", "../scripts/vigia/visitas-sin-altas.mjs", "../scripts/vigia/aviso-alta.mjs"]) {
    const t = readFileSync(new URL(f, import.meta.url), "utf8");
    const emails = (t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).filter((e) => !/example\.invalid$|noreply@anthropic\.com$|^playwright@|^axe-core@/.test(e));
    assert.deepEqual(emails, [], `${f}: sin emails de personas`);
  }
});

test("el robot nunca deja salir el alta: Google y el email se contestan sin llegar a Supabase", () => {
  const src = readFileSync(new URL("../scripts/vigia/alta.mjs", import.meta.url), "utf8");
  assert.match(src, /ruta === "\/auth\/v1\/otp"[\s\S]{0,400}r\.fulfill/, "el envío del email se contesta aquí");
  assert.match(src, /ruta === "\/auth\/v1\/authorize"[\s\S]{0,500}r\.fulfill/, "la salida a Google se contesta aquí");
  assert.match(src, /maxRedirects: 0/, "a Supabase solo se le pregunta sin seguir hasta Google");
  assert.match(src, /accounts\.google\.com\/\*\*/, "y Google nunca se abre");
  assert.match(src, /cv_interno/, "las visitas del robot no se cuentan");
  assert.match(src, /CostavivaVigia/);
  assert.doesNotMatch(src, /\.continue\(\)[^\n]*otp/);
  assert.match(EMAIL_FALSO, /@example\.invalid$/, "dominio reservado");
});

test("pliegue: en el móvil (390×844) Google tiene que acabar dentro de la pantalla", () => {
  for (const p of PERFILES.filter((x) => x.isMobile)) assert.deepEqual(p.viewport, PANTALLA_MOVIL, `${p.id} en 390×844`);
  // Todas las entradas tipo /empieza, incluido el enlace de reel que se rompió.
  for (const id of ["bio-ig", "reel-zona", "reel-corto", "facebook", "en-bio", "pt-bio"]) {
    assert.ok(casos().some((c) => c.entrada.id === id && c.prueba === "pliegue"), `${id} con «pliegue»`);
  }
  assert.equal(comprobarPliegue({ bottom: 858, alto: 844 }).resultado, "FALLO", "el caso real de #1063");
  assert.match(comprobarPliegue({ bottom: 858, alto: 844 }).detalle, /y=858/);
  assert.equal(comprobarPliegue({ bottom: 844, alto: 844 }).resultado, "OK");
  assert.equal(comprobarPliegue({ bottom: 420.4, alto: 844 }).resultado, "OK");
  assert.equal(comprobarPliegue({}).resultado, "FALLO");
  assert.equal(comprobarPliegue({ bottom: 261, alto: 844, sinDatos: true }).resultado, "AVISO", "sin la tarjeta del dato la medida no vale");
  assert.equal(comprobarPliegue({ bottom: 900, alto: 844, sinDatos: true }).resultado, "FALLO");
});

test("redirección de la portada: sin campaña al login, con utm_source a /empieza", () => {
  const [sin, con] = REDIRECCIONES;
  assert.equal(sin.ruta, "/"); assert.equal(sin.destino, "/login");
  assert.match(con.ruta, /utm_source=/); assert.equal(con.destino, "/empieza");
  assert.equal(comprobarRedireccion(sin, { estado: 302, location: "https://costaviva.org/login" }).resultado, "OK");
  assert.equal(comprobarRedireccion(sin, { estado: 302, location: "/login.html" }).resultado, "OK");
  assert.equal(comprobarRedireccion(sin, { estado: 302, location: "https://costaviva.org/empieza" }).resultado, "FALLO", "lo de #977");
  assert.equal(comprobarRedireccion(con, { estado: 302, location: "/empieza?utm_source=instagram" }).resultado, "OK");
  assert.equal(comprobarRedireccion(sin, { estado: 200 }).resultado, "FALLO");
  assert.equal(comprobarRedireccion(sin, { estado: 302, location: "https://evil.example/login" }).resultado, "FALLO");
  assert.equal(comprobarRedireccion(sin, { error: "timeout" }).resultado, "FALLO");
});
