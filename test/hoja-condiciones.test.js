// Condiciones del alta (2026-10-22 hoja, diseño de Mikel; desde el 2026-12-10
// un aviso de una línea bajo el botón). Sin red.
//   - login.html no tiene casillas: pulsar el botón del alta con el aviso a la
//     vista es la aceptación.
//   - La aceptación (versión, fecha, idioma) y consiente_uso_datos_capturas =
//     true (interés legítimo) viajan en el metadato del alta.
//   - Los precios de /empieza y /terminos son los de precios-zonas.json.
//   - La oposición existe (suscripcion.html + RPC con su migración) y el
//     aprendizaje del índice deja fuera a quien se opuso.
//   - privacidad.html explica el interés legítimo y la oposición.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { VERSION_HOJA, metadatosAceptacion } from "../assets/js/hoja-condiciones.js";
import { tablaZona } from "../functions/_lib/precios.js";
import { usuariosExcluidos } from "../scripts/aprendizaje/casos.mjs";
import { leerDiccionario } from "./i18n-html.js";
import { RUTAS_LEGALES } from "../functions/_lib/enlaces-legales.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const DIC = Object.fromEntries(["es", "en", "pt"].map((i) => [i, leerDiccionario(new URL(`../assets/i18n/${i}.js`, import.meta.url))]));
const config = JSON.parse(leer("functions/_lib/precios-zonas.json"));
const login = leer("login.html");

test("login.html: sin la casilla de capturas anónimas ni la de términos", () => {
  assert.doesNotMatch(login, /checkDatosCapturas|autorizo_capturas|Autorizo el uso anónimo|checkTerminos/);
  for (const i of ["es", "en", "pt"]) assert.ok(!("login.autorizo_capturas" in DIC[i]), `${i}: clave antigua`);
});

// 2026-12-10 (alta más corta, Mikel: «sí, hazlo todo»): la hoja a pantalla
// completa con casilla obligatoria se sustituye por una línea bajo el botón.
test("login.html: sin hoja a pantalla completa; aviso de una línea bajo el botón del alta", () => {
  assert.doesNotMatch(login, /id="hojaCondiciones"|id="checkHoja"|id="btnAceptarHoja"|abrirHoja\(/);
  for (const i of ["es", "en", "pt"]) {
    for (const k of Object.keys(DIC[i])) assert.ok(!/^hoja\.(titulo|intro|acepto|aceptar|datos_|anon_|pago_|terceros_|enlaces)/.test(k), `${i}: clave de la hoja ${k}`);
  }
  const caja = login.slice(login.indexOf('id="cajaRegistroDatos"'), login.indexOf('id="cajaAceptarGoogle"'));
  const boton = caja.indexOf('id="btnContinuarRegistro"');
  const aviso = caja.indexOf('data-i18n-html="login.aviso_alta"');
  assert.ok(boton > 0 && aviso > boton, "el aviso va debajo del botón del alta");
  // El de Google está encima, en la misma caja: el aviso cubre los dos.
  assert.ok(caja.indexOf('id="btnGoogleAlta"') > 0);
  // 2026-12-22: una sola línea (la oposición va dentro, con su enlace).
  assert.doesNotMatch(caja, /login\.aviso_alta_estadisticas/);
  // Sin casillas en el alta: solo el email.
  assert.doesNotMatch(caja, /type="checkbox"/);
  // enviarAlta() manda la aceptación en el metadato del alta.
  const f = login.slice(login.indexOf("async function enviarAlta()"));
  assert.match(f, /\.\.\.metadatosAceptacion\(aceptadaEn, I18n\.idioma\(\)\)/);
  assert.ok(f.indexOf("const aceptadaEn = new Date()") < f.indexOf("signInWithOtp"));
  assert.doesNotMatch(login, /\son[a-z]{3,}\s*=\s*["'`]/i);
});

test("aviso del alta: una línea con términos, privacidad y el derecho de oposición enlazado, en es, en y pt", () => {
  // Cada idioma enlaza su traducción (2026-12-17, enlaces-legales.js).
  for (const i of ["es", "en", "pt"]) {
    const a = DIC[i]["login.aviso_alta"];
    assert.ok(a.includes(`href="${RUTAS_LEGALES[i].terminos}" target="_blank" rel="noopener"`), i);
    assert.ok(a.includes(`href="${RUTAS_LEGALES[i].privacidad}" target="_blank" rel="noopener"`), i);
    // Art. 21.4 RGPD: el derecho de oposición nombrado explícitamente, con
    // su enlace a la sección de la privacidad que lo explica entero.
    assert.ok(a.includes(`href="${RUTAS_LEGALES[i].privacidad}#estadisticas" target="_blank" rel="noopener"`), i);
    assert.match(a, /(oponerte|object|opor-se)<\/a>/, i);
    assert.equal(DIC[i]["login.aviso_alta_estadisticas"], undefined, i);
  }
  assert.match(DIC.es["login.aviso_alta"], /^Al continuar aceptas los <a [^>]+>términos<\/a> y la <a [^>]+>privacidad<\/a>; puedes <a [^>]+>oponerte<\/a> al uso anónimo de tus capturas\.$/);
  // La sección de la privacidad existe en los tres idiomas, con la base legal y cómo oponerse.
  for (const f of ["privacidad.html", "en/privacy.html", "pt/privacidade.html"]) {
    const h = leer(f);
    const s = h.slice(h.indexOf('id="estadisticas"'), h.indexOf('id="estadisticas"') + 1500);
    assert.ok(h.includes('id="estadisticas"'), f);
    assert.match(s, /6\.1\.f|6\(1\)\(f\)|al\. f/, f);
    assert.match(s, /👤/, f);
  }
});

test("metadato del alta: versión, fecha, idioma, forma (aviso) y estadísticas por interés legítimo", () => {
  assert.match(VERSION_HOJA, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(VERSION_HOJA, "2026-12-22");
  const m = metadatosAceptacion(new Date("2026-12-10T10:00:00Z"), "pt");
  assert.deepEqual(m, {
    condiciones_alta_version: VERSION_HOJA,
    condiciones_alta_aceptadas_en: "2026-12-10T10:00:00.000Z",
    condiciones_alta_idioma: "pt",
    condiciones_alta_forma: "aviso",
    consiente_uso_datos_capturas: true,
  });
  assert.equal(metadatosAceptacion(new Date(), "fr").condiciones_alta_idioma, "es");
  // El trigger lo copia desde ese nombre exacto.
  assert.match(leer("supabase/migrations/20260917110508_bienvenida_pendiente.sql"), /raw_user_meta_data ->> 'consiente_uso_datos_capturas'/);
});

test("Google: sin aceptación guardada, una cuenta nueva ve el aviso antes de entrar", () => {
  assert.match(login, /id="cajaAceptarGoogle"/);
  const caja = login.slice(login.indexOf('id="cajaAceptarGoogle"'), login.indexOf('id="cajaRegistroEsperando"'));
  assert.match(caja, /data-i18n-html="login\.aviso_alta"/);
  assert.match(login, /if \(!esCuentaNueva\(session\.user\)\) \{ await entrarTrasCanje\(mensajeEl\); return; \}\n  mostrarPantalla\(cajaAceptarGoogle\);/);
});

const eur = (c) => (c / 100).toFixed(2).replace(".", ",") + " €";

test("precios: /empieza enseña los de precios-zonas.json (Premium regional UE) y la prueba de 14 días", () => {
  const ue = tablaZona(config, "ue_eee").planes;
  const e = leer("empieza.html");
  for (const c of [ue.regional.mensual, ue.regional.anual]) assert.ok(e.includes(eur(c)), `empieza: ${eur(c)}`);
  assert.match(e, /14 días gratis/);
  // Y terminos.html, todos (regional, Mundial y fundador) en la UE.
  const t = leer("terminos.html");
  for (const c of [ue.regional.mensual, ue.regional.anual, ue.mundial.mensual, ue.mundial.anual, ue.regional.fundador_anual, ue.mundial.fundador_anual]) assert.ok(t.includes(eur(c)), `terminos: ${eur(c)}`);
});

test("oposición: suscripcion.html tiene la casilla y la RPC tiene su migración (solo authenticated)", () => {
  const s = leer("suscripcion.html");
  assert.match(s, /id="bloqueDatos"/);
  assert.match(s, /id="checkEstadisticas"/);
  assert.match(s, /select\("consiente_uso_datos_capturas"\)/); // sin la migración 20261023120000
  assert.match(s, /select\("consiente_uso_datos_capturas,aviso_condiciones_en,oposicion_estadisticas_en"\)/);
  assert.match(s, /rpc\("fijar_uso_capturas_estadisticas", \{ p_usar: usar \}\)/);
  const f = readdirSync(new URL("../supabase/migrations/", import.meta.url)).filter((x) => /fijar_uso_capturas_estadisticas/.test(leer(`supabase/migrations/${x}`)));
  // La 20261023120000 la reescribe para guardar la fecha de oposición: las dos
  // con las mismas propiedades de seguridad.
  assert.deepEqual(f, ["20261022233000_estadisticas_interes_legitimo.sql", "20261023120000_aviso_condiciones_oposicion.sql"]);
  for (const m of f) {
    const sql = leer(`supabase/migrations/${m}`);
    assert.match(sql, /security definer/);
    assert.match(sql, /where id = auth\.uid\(\)/);
    assert.match(sql, /revoke execute on function public\.fijar_uso_capturas_estadisticas\(boolean\) from public, anon;/);
    assert.match(sql, /grant execute on function public\.fijar_uso_capturas_estadisticas\(boolean\) to authenticated;/);
    assert.doesNotMatch(sql, /\b(begin|commit);/i);
  }
});

test("aprendizaje del índice: fuera las cuentas de prueba y quien se opuso, salvo el dueño", () => {
  const perfiles = [
    { id: "a", email: "prueba@x.es", consiente_uso_datos_capturas: true },
    { id: "b", email: "b@x.es", consiente_uso_datos_capturas: false },
    { id: "c", email: "c@x.es", consiente_uso_datos_capturas: true },
    { id: "d", email: "dueno@x.es", consiente_uso_datos_capturas: false },
    { id: "e", email: "e@x.es" },
  ];
  const fuera = usuariosExcluidos({ perfiles, emailsPrueba: ["PRUEBA@x.es"], propios: new Set(["d"]) });
  assert.deepEqual([...fuera].sort(), ["a", "b"]);
});

test("privacidad.html: interés legítimo y oposición, sin la casilla del alta", () => {
  const p = leer("privacidad.html");
  assert.doesNotMatch(p, /casilla del alta|Autorizo el uso anónimo/);
  assert.match(p, /interés legítimo/);
  assert.match(p, /Puedes oponerte cuando quieras/);
  assert.match(p, /Tus datos/);
  assert.match(p, /Compartir esta captura de forma anónima/);
  assert.match(p, /Agencia Española de Protección de Datos/);
  for (const enc of ["Supabase", "Cloudflare", "Stripe", "Resend", "Anthropic", "GitHub"]) assert.match(p, new RegExp(enc));
});

test("términos: datos de terceros y disponibilidad en los tres idiomas", () => {
  assert.match(leer("terminos.html"), /Datos de terceros y disponibilidad/);
  assert.match(leer("en/terms.html"), /Third-party data and availability/);
  assert.match(leer("pt/termos.html"), /Dados de terceiros e disponibilidade/);
});
