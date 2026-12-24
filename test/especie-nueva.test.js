// test/especie-nueva.test.js — «🐟 ¿Falta tu especie? Envíanosla y la
// añadimos» (2026-12-24, Mikel). Lógica pura (assets/js/especie-nueva-logica.js),
// el servidor (functions/_lib/especie-nueva.js) con fetch y email de mentira,
// la línea del informe diario y el admin, los textos es/en/pt (en positivo) y
// las páginas. Sin red. La ventana de verdad: test/navegador/especie-nueva.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizarEnvio, textoSugerencia, esEspecieNueva, nombreDeTexto, fotoJpeg, PREFIJO, MAX_FOTO_B64 } from "../assets/js/especie-nueva-logica.js";
import { enviarEspecieNueva, emailEspecieNueva } from "../functions/_lib/especie-nueva.js";
import { seccionSugerencias } from "../functions/_lib/sugerencias.js";
import { recuento, etiquetaTipo } from "../assets/js/buzon-admin.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
// Diccionario: el JSON entre las líneas «{» y «}» sueltas de assets/i18n/<i>.js.
const dic = (i) => { const s = leer(`assets/i18n/${i}.js`); return JSON.parse(s.slice(s.indexOf("\n{\n") + 1, s.lastIndexOf("\n}") + 2)); };
const [es, en, pt] = ["es", "en", "pt"].map(dic);
const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U";
const SESION = { user: { id: "11111111-1111-4111-8111-111111111111", email: "pescador@example.com" }, token: "tok-usuario" };

test("normalizar: nombre obligatorio, recortes y foto JPEG", () => {
  assert.deepEqual(normalizarEnvio({ nombre: "   " }), { ok: false, error: "nombre" });
  const n = normalizarEnvio({ nombre: "  Corvina\n negra ", cientifico: "Sciaena umbra", zona: "Bizkaia", idioma: "es", pagina: "/diario?x=1", foto: `data:image/jpeg;base64,${JPEG}` });
  assert.equal(n.ok, true);
  assert.equal(n.datos.nombre, "Corvina negra");
  assert.equal(n.datos.pagina, "/diario");
  assert.equal(n.datos.foto, JPEG);
  assert.equal(normalizarEnvio({ nombre: "x".repeat(300) }).datos.nombre.length, 80);
  assert.equal(normalizarEnvio({ nombre: "a", idioma: "fr" }).datos.idioma, null);
  assert.equal(fotoJpeg("iVBORw0KGgo=").ok, false, "solo JPEG");
  assert.equal(fotoJpeg(`/9j/${"A".repeat(MAX_FOTO_B64)}`).error, "foto_grande");
  assert.deepEqual(fotoJpeg(null), { ok: true, foto: null });
});

test("la fila del buzón: tipo 'otra' con «🐟 Especie nueva: …» (categoría «especie»)", () => {
  const texto = textoSugerencia({ nombre: "Corvina", cientifico: "Sciaena umbra", zona: "Bizkaia", foto: JPEG });
  assert.ok(texto.startsWith(PREFIJO));
  assert.match(texto, /Nombre científico: Sciaena umbra/);
  assert.match(texto, /Zona: Bizkaia/);
  assert.equal(nombreDeTexto(texto), "Corvina");
  assert.ok(esEspecieNueva({ tipo: "otra", texto }));
  assert.ok(!esEspecieNueva({ tipo: "mejora", texto }));
  assert.ok(!esEspecieNueva({ tipo: "otra", texto: "Idea: más mareas" }));
});

function servidor(status, cuerpo = "") {
  const llamadas = [];
  const fetchImpl = async (url, opts) => {
    llamadas.push({ url, opts });
    return { ok: status < 300, status, text: async () => cuerpo };
  };
  return { llamadas, fetchImpl };
}

test("servidor: entra en sugerencias con el token del usuario y avisa a ADMIN_EMAIL con la foto", async () => {
  const { llamadas, fetchImpl } = servidor(201);
  const emails = [];
  const r = await enviarEspecieNueva({
    env: { ADMIN_EMAIL: "admin@example.com" }, sesion: SESION, fetchImpl,
    cuerpo: { nombre: "Corvina", zona: "Bizkaia", foto: JPEG, idioma: "es", pagina: "/diario" },
    ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    enviar: async (_env, m) => { emails.push(m); return { ok: true }; },
  });
  assert.deepEqual(r, { status: 200, body: { ok: true, email: true } });
  assert.equal(llamadas.length, 1);
  assert.match(llamadas[0].url, /\/rest\/v1\/sugerencias$/);
  assert.equal(llamadas[0].opts.headers.Authorization, "Bearer tok-usuario", "RLS y límite del buzón: token del usuario");
  const fila = JSON.parse(llamadas[0].opts.body);
  assert.equal(fila.tipo, "otra");
  assert.equal(fila.user_id, SESION.user.id);
  assert.ok(fila.texto.startsWith(PREFIJO));
  assert.equal(fila.dispositivo, "movil");
  assert.ok(!("foto" in fila), "la foto no va a la tabla");
  assert.equal(emails.length, 1);
  assert.equal(emails[0].to, "admin@example.com");
  assert.equal(emails[0].replyTo, "pescador@example.com");
  assert.match(emails[0].subject, /Especie para añadir: Corvina/);
  assert.deepEqual(emails[0].attachments, [{ filename: "especie.jpg", content: JPEG }]);
});

test("servidor: límite del buzón, sin migración, nombre vacío; sin email si no entra", async () => {
  const enviar = async () => { throw new Error("no debería enviar"); };
  const lim = servidor(400, '{"code":"P0001","message":"limite_diario_sugerencias"}');
  assert.deepEqual(await enviarEspecieNueva({ env: { ADMIN_EMAIL: "a@example.com" }, sesion: SESION, cuerpo: { nombre: "Corvina" }, fetchImpl: lim.fetchImpl, enviar }), { status: 429, body: { error: "limite" } });
  const sin = servidor(404, '{"code":"PGRST205"}');
  assert.equal((await enviarEspecieNueva({ env: {}, sesion: SESION, cuerpo: { nombre: "Corvina" }, fetchImpl: sin.fetchImpl, enviar })).body.error, "no_disponible");
  const vacio = servidor(201);
  assert.deepEqual(await enviarEspecieNueva({ env: {}, sesion: SESION, cuerpo: { nombre: "" }, fetchImpl: vacio.fetchImpl, enviar }), { status: 400, body: { error: "nombre" } });
  assert.equal(vacio.llamadas.length, 0);
});

test("email a Mikel: todo escapado", () => {
  const m = emailEspecieNueva({ datos: { nombre: "<b>x</b>", cientifico: null, zona: "Bizkaia", foto: null }, email: "p@example.com" });
  assert.ok(!m.html.includes("<b>x</b>"));
  assert.match(m.html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(m.texto, /Zona: Bizkaia/);
});

test("informe diario y admin cuentan las especies aparte", () => {
  const filas = [
    { tipo: "mejora", texto: "No carga el mapa" },
    { tipo: "otra", texto: `${PREFIJO}Corvina\nZona: Bizkaia` },
    { tipo: "otra", texto: "Idea" },
  ];
  const linea = seccionSugerencias({ estado: "ok", filas });
  assert.match(linea, /3 \(1 «algo no va bien», 1 especie para añadir, 1 otra\)/);
  assert.match(linea, /🐟 Especies para añadir: Corvina/);
  assert.equal(recuento(filas), "3 (1 «algo no va bien», 1 especie para añadir, 1 otra)");
  assert.equal(recuento([{ tipo: "otra", texto: "x" }]), "1 (0 «algo no va bien», 1 otra)");
  assert.equal(etiquetaTipo(filas[1]), "🐟 Especie para añadir");
  assert.equal(etiquetaTipo(filas[2]), "💬 Algo más (ideas, propuestas…)");
});

test("textos en es/en/pt, siempre en positivo", () => {
  const claves = Object.keys(es).filter((k) => k.startsWith("especie_nueva.")).concat("diario.esp.nueva_nota", "comunidad.pub.especie_otra");
  assert.ok(claves.length >= 20);
  const negativo = { es: /\bno\b|\bnunca\b|\bsin poder\b|todavía no|aún no/i, en: /\bnot\b|n't\b|\bnever\b|\bno\b/i, pt: /\bnão\b|\bnunca\b/i };
  for (const [l, d] of Object.entries({ es, en, pt })) {
    for (const k of claves) {
      assert.ok(typeof d[k] === "string" && d[k].length, `${l}: falta ${k}`);
      assert.ok(!negativo[l].test(d[k]), `${l} ${k} en negativo: ${d[k]}`);
    }
  }
  assert.equal(es["especie_nueva.boton"], "🐟 ¿Falta tu especie? Envíanosla y la añadimos");
  assert.equal(es["especie_nueva.gracias"], "¡Gracias! La revisamos y te avisamos cuando esté.");
  assert.match(es["diario.esp.nueva_nota"], /Sumará escamas en cuanto la añadamos|sumará escamas en cuanto la añadamos/);
});

test("páginas: diario y Comunidad cargan la ventana; ruta abierta a su propio código", () => {
  const diario = leer("diario.html");
  assert.match(diario, /<script type="module" src="\/assets\/js\/especie-nueva\.js"><\/script>/);
  assert.match(diario, /id="btnEspecieNueva"/);
  assert.match(diario, /OPCION_ESPECIE_NUEVA/);
  assert.match(leer("comunidad.html"), /src="\/assets\/js\/especie-nueva\.js"/);
  assert.match(leer("assets/js/comunidad.js"), /data-especie-nueva/);
  assert.ok(esRutaPermitida("/especie-nueva"));
  const js = leer("assets/js/especie-nueva.js");
  assert.ok(!/\son[a-z]+=/.test(js), "sin on*= (CSP)");
  assert.match(js, /toDataURL\("image\/jpeg"/, "la foto se redibuja (sin EXIF)");
});
