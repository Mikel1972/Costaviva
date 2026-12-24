// Medición (2026-12-24, Mikel: «Lanza todo»): utm en los enlaces de los
// emails, la fuente del alta con Google, `desde` en ver_suscripcion y el
// evento abrir_ficha. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { etiquetarEnlaces, parametrosUtm, utmDeConsulta, anadirConsulta } from "../functions/_lib/utm.js";
import { enviarEmail } from "../functions/_lib/email.js";
import { desdeSuscripcion, DESDES } from "../assets/js/desde-suscripcion.js";
import { guardarOrigenAntesDeOAuth, recuperarOrigenTrasOAuth } from "../assets/js/origen.js";
import { filaOrigen, registrarOrigenAlta, MAX_EDAD_MS } from "../functions/origen-alta.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const UTM = "utm_source=email&utm_medium=email&utm_campaign=bienvenida";

test("utm: a cada enlace a costaviva.org, sin tocar bajas, enlaces ya etiquetados ni otros dominios", () => {
  assert.equal(parametrosUtm("bienvenida"), UTM);
  assert.throws(() => parametrosUtm("con espacio"));
  const t = [
    "Planes Premium:  https://costaviva.org/suscripcion  (desde 3,99 €/mes)",
    "https://costaviva.org",
    "Mira: https://costaviva.org/?spot=bakio.",
    "Ficha: https://costaviva.org/suscripcion#mar-bueno",
    "Baja: https://costaviva.org/baja-mar-bueno?t=abc&l=es",
    "Ya: https://costaviva.org/?utm_source=email&utm_campaign=temporal",
    "Entrar: https://imncbmizxkorotpeisic.supabase.co/auth/v1/verify?token=x&redirect_to=https%3A%2F%2Fcostaviva.org%2Flogin",
    "Elegir: https://costaviva.org/spot-gratis?t=abc&s=bakio&l=es",
  ].join("\n");
  const r = etiquetarEnlaces(t, "bienvenida").split("\n");
  assert.equal(r[0], `Planes Premium:  https://costaviva.org/suscripcion?${UTM}  (desde 3,99 €/mes)`);
  assert.equal(r[1], `https://costaviva.org/?${UTM}`);
  assert.equal(r[2], `Mira: https://costaviva.org/?spot=bakio&${UTM}.`);
  assert.equal(r[3], `Ficha: https://costaviva.org/suscripcion?${UTM}#mar-bueno`);
  assert.equal(r[4], "Baja: https://costaviva.org/baja-mar-bueno?t=abc&l=es");
  assert.equal(r[5], "Ya: https://costaviva.org/?utm_source=email&utm_campaign=temporal");
  assert.match(r[6], /^Entrar: https:\/\/imncbmizxkorotpeisic\.supabase\.co\/auth\/v1\/verify\?token=x&redirect_to=https%3A%2F%2Fcostaviva\.org%2Flogin$/);
  assert.equal(r[7], `Elegir: https://costaviva.org/spot-gratis?t=abc&s=bakio&l=es&${UTM}`);
  // En HTML, los & van como &amp;.
  assert.equal(etiquetarEnlaces('<a href="https://costaviva.org/comunidad?x=1">', "bienvenida", { html: true }),
    `<a href="https://costaviva.org/comunidad?x=1&amp;${UTM.replace(/&/g, "&amp;")}">`);
});

test("utm: enviarEmail los pone con `campana` (texto y HTML) y nunca en las cabeceras", async () => {
  const env = { RESEND_API_KEY: "r" };
  let enviado = null;
  const original = globalThis.fetch;
  globalThis.fetch = async (_url, opc) => { enviado = JSON.parse(opc.body); return { ok: true, json: async () => ({ id: "1" }) }; };
  try {
    await enviarEmail(env, {
      to: "a@x.test", subject: "s", text: "Ir: https://costaviva.org/comunidad", html: '<a href="https://costaviva.org/">x</a>',
      headers: { "List-Unsubscribe": "<https://costaviva.org/baja-novedades?u=1>" }, campana: "novedades-2026-12",
    });
  } finally { globalThis.fetch = original; }
  assert.equal(enviado.text, "Ir: https://costaviva.org/comunidad?utm_source=email&utm_medium=email&utm_campaign=novedades-2026-12");
  assert.match(enviado.html, /href="https:\/\/costaviva\.org\/\?utm_source=email&amp;utm_medium=email&amp;utm_campaign=novedades-2026-12"/);
  assert.equal(enviado.headers["List-Unsubscribe"], "<https://costaviva.org/baja-novedades?u=1>");
});

// Todo envío a un usuario lleva `campana`. Los avisos al admin (moderación,
// informe diario, altas) y el SOS a los contactos de emergencia, no.
const SIN_CAMPANA = new Set(["functions/_lib/comunidad.js", "functions/informe-diario-email.js", "functions/sos-alerta.js", "functions/notificar-altas.js"]);
function ficheros(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? ficheros(p) : p.endsWith(".js") ? [p] : [];
  });
}
function llamada(src, desde) {
  let n = 0;
  for (let i = desde; i < src.length; i++) {
    if (src[i] === "(") n++;
    if (src[i] === ")" && --n === 0) return src.slice(desde, i + 1);
  }
  return src.slice(desde);
}
test("utm: todas las llamadas que envían a usuarios pasan `campana`", () => {
  const raiz = new URL("../", import.meta.url).pathname;
  let vistas = 0;
  for (const abs of ficheros(join(raiz, "functions"))) {
    const rel = abs.slice(raiz.length);
    if (SIN_CAMPANA.has(rel) || rel === "functions/_lib/email.js") continue;
    const src = readFileSync(abs, "utf8");
    for (const m of src.matchAll(/\b(?:enviarEmail|enviar)\(env, \{/g)) {
      vistas++;
      const c = llamada(src, m.index + m[0].indexOf("("));
      if (/to: env\.ADMIN_EMAIL\b/.test(c)) continue; // aviso al admin
      assert.match(c, /\bcampana\b/, `${rel}: envío sin campana`);
    }
  }
  assert.ok(vistas >= 15, `solo ${vistas} envíos: ¿ha cambiado el código?`);
});

test("utm: /spot-gratis y /mar-bueno-si pasan los utm del email a la app (solo valores de formato fijo)", () => {
  const q = new URLSearchParams("t=x&utm_source=email&utm_medium=email&utm_campaign=spot-gratis-unico&utm_content=a@b");
  assert.equal(utmDeConsulta(q), "utm_source=email&utm_medium=email&utm_campaign=spot-gratis-unico");
  assert.equal(utmDeConsulta(new URLSearchParams("utm_campaign=con espacio")), "");
  assert.equal(anadirConsulta("/?spot=bakio&spot_gratis=elegido", "utm_source=email"), "/?spot=bakio&spot_gratis=elegido&utm_source=email");
  assert.equal(anadirConsulta("/", ""), "/");
  assert.match(leer("functions/spot-gratis.js"), /redirigir\(url\.origin, anadirConsulta\(r\.ruta, utmDeConsulta\(p\)\)\)/);
});

function almacenFalso() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}
test("alta con Google: el origen se guarda antes de ir a Google y se recupera una vez al volver", () => {
  const ls = almacenFalso();
  const loc = { search: "?utm_source=instagram&utm_medium=social&utm_campaign=bio", pathname: "/login", hostname: "costaviva.org" };
  assert.deepEqual(guardarOrigenAntesDeOAuth({ loc, doc: { referrer: "" }, ahora: 1000, ls }), { origen: { fuente: "instagram", medio: "social", campana: "bio", pagina: "login" }, ref: null });
  assert.deepEqual(recuperarOrigenTrasOAuth({ ahora: 2000, ls }), { origen: { fuente: "instagram", medio: "social", campana: "bio", pagina: "login" }, ref: null });
  assert.equal(recuperarOrigenTrasOAuth({ ahora: 3000, ls }), null, "se borra al leerlo");
  // Caduca a la hora y sin nada que guardar no guarda nada.
  guardarOrigenAntesDeOAuth({ loc, doc: { referrer: "" }, ahora: 0, ls });
  assert.equal(recuperarOrigenTrasOAuth({ ahora: 3600001, ls }), null);
  assert.equal(guardarOrigenAntesDeOAuth({ loc: { search: "", pathname: "/login", hostname: "costaviva.org" }, doc: { referrer: "" }, ls: almacenFalso() }), null);
  // login.html: se guarda antes de signInWithOAuth y se escribe en la cuenta nueva.
  const login = leer("login.html");
  assert.match(login, /guardarOrigenAntesDeOAuth\(\);\n  const \{ error \} = await supabase\.auth\.signInWithOAuth\(/);
  assert.match(login, /origenVueltaGoogle = recuperarOrigenTrasOAuth\(\);/);
  assert.match(login, /\.\.\.\(origenNuevo \? \{ origen: origenNuevo \} : \{\}\)/);
  assert.match(login, /await fetch\("\/origen-alta", \{ method: "POST", headers: \{ Authorization: `Bearer /);
});

test("/origen-alta: solo su fila «desconocido», solo cuenta nueva y solo valores de las listas", async () => {
  const ahora = Date.parse("2026-12-24T12:00:00Z");
  const user = { id: "u1", created_at: "2026-12-24T11:50:00Z", user_metadata: { origen: { fuente: "instagram", medio: "social", campana: "bio", pagina: "empieza" } } };
  assert.deepEqual(filaOrigen(user, ahora), { fuente: "instagram", medio: "social", campana: "bio", pagina: "empieza" });
  assert.equal(filaOrigen({ ...user, created_at: new Date(ahora - MAX_EDAD_MS - 1).toISOString() }, ahora), null);
  assert.deepEqual(filaOrigen({ ...user, user_metadata: { ref: "ABCDEFGH" } }, ahora), { fuente: "referido", medio: "referido", campana: null, pagina: null });
  assert.deepEqual(filaOrigen({ ...user, user_metadata: { origen: { fuente: "hacker", campana: "a@b" } } }, ahora), null);
  const llamadas = [];
  const fetchImpl = async (url, opc) => { llamadas.push({ url, opc }); return { ok: true, status: 200, json: async () => [{ user_id: "u1" }] }; };
  const r = await registrarOrigenAlta({ env: { SUPABASE_SERVICE_ROLE_KEY: "k" }, user, ahora, fetchImpl });
  assert.deepEqual(r, { status: 200, cuerpo: { actualizado: true } });
  assert.match(llamadas[0].url, /\/rest\/v1\/origen_altas\?user_id=eq\.u1&fuente=eq\.desconocido$/);
  assert.equal(llamadas[0].opc.method, "PATCH");
  assert.equal(esRutaPermitida("/origen-alta"), true);
});

test("ver_suscripcion: `desde` de una lista cerrada, del email o de la página de la app", () => {
  assert.equal(desdeSuscripcion({ search: "?desde=muro-diario" }), "muro-diario");
  assert.equal(desdeSuscripcion({ search: "?desde=<script>", referrer: "https://costaviva.org/tabla" }), "pagina:tabla");
  assert.equal(desdeSuscripcion({ search: "?utm_source=email&utm_medium=email&utm_campaign=fin-prueba" }), "email:fin-prueba");
  assert.equal(desdeSuscripcion({ referrer: "https://costaviva.org/" }), "pagina:mapa");
  assert.equal(desdeSuscripcion({ referrer: "https://otro.test/x" }), "directo");
  assert.equal(desdeSuscripcion({}), "directo");
  assert.match(leer("suscripcion.html"), /registrarEvento\("ver_suscripcion", \{ desde: desdeSuscripcion\(/);
  // Cada muro o botón de la app que lleva a los planes dice cuál es.
  const enlaces = ["index.html", "tabla.html", "diario.html", "alarma.html", "grupos.html", "assets/js/hoja-prevision.js", "assets/js/comunidad.js"]
    .flatMap((f) => [...leer(f).matchAll(/["'`]\/suscripcion(?:\.html)?(\?[^"'`#]*)?(?:#[^"'`]*)?["'`]/g)].map((m) => [f, m[1] || ""]));
  assert.ok(enlaces.length >= 14, `solo ${enlaces.length}`);
  for (const [f, q] of enlaces) {
    const d = new URLSearchParams(q).get("desde");
    assert.ok(DESDES.includes(d), `${f}: enlace a /suscripcion sin desde (${q})`);
  }
});

test("abrir_ficha: un evento al abrir la ficha, sin repetir al repintarla; cuenta como «mirar»", () => {
  const html = leer("index.html");
  assert.match(html, /function abrirPanel\(s\) \{\n  if \(spotAbiertoActual !== s \|\| !document\.getElementById\("panel"\)\.classList\.contains\("visible"\)\) contarAbrirFicha\(s\);/);
  assert.match(html, /registrarEvento\("abrir_ficha", s\.esUsuario \? \{ tipo: "propio" \} : \{ tipo: "spot", slug: s\.slug \}\);/);
  assert.match(leer("scripts/kpis/lib.mjs"), /EVENTOS_PASIVOS = new Set\(\[[^\]]*"abrir_ficha"/);
});
