// test/consejos-prueba.test.js — consejos durante la prueba de 14 días
// (2026-12-02). Lo importa test/mar-bueno.test.js para que corra en
// tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emailConsejoPrueba, paginaBajaConsejos, consejosPruebaActivos, diasQuedan, enlaceBajaConsejos } from "../functions/_lib/consejos-prueba.js";
import { ejecutarConsejosPrueba, LIMITE_POR_PASADA } from "../functions/avisar-consejos-prueba.js";
import { darDeBajaConsejos } from "../functions/baja-consejos-prueba.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const TOKEN = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c";
const AHORA = Date.parse("2026-12-12T09:00:00Z");
const FIN = "2026-12-16T10:00:00Z";

test("día 10: cuándo acaba, que no se cobra nada, qué sigue gratis, qué necesita Premium y cómo se cancela", () => {
  const { asunto, cuerpo, cabeceras } = emailConsejoPrueba({ paso: "dia10", idioma: "es", fin: FIN, token: TOKEN, ahora: AHORA });
  assert.equal(asunto, "Tu prueba de Premium termina el miércoles, 16 de diciembre: qué pasa después");
  assert.match(cuerpo, /Te quedan 4 días de prueba de Premium en Costaviva: termina el miércoles, 16 de diciembre\./);
  assert.match(cuerpo, /No se cobra nada\. La prueba no lleva tarjeta, así que no hay nada que cancelar\./);
  // Nuevo plan gratis (2027-01-03): qué tiene la cuenta gratuita, en presente.
  assert.match(cuerpo, /Con ella tienes el mapa, las mareas y las condiciones básicas/);
  assert.match(cuerpo, /el diario de pesca, los grupos, las escamas y su ranking, y el índice de pesca con su ventana de actividad en el spot que elijas/);
  assert.match(cuerpo, /Premium es más potente y especializado, para quien pesca de verdad: el índice de pesca y la ventana de actividad en todos los spots/);
  assert.match(cuerpo, /se cancela cuando quieras desde «Tu cuenta» y deja de renovarse al final del periodo pagado/);
  assert.match(cuerpo, /Recibes este email porque estás en la prueba gratuita de 14 días que empezaste al darte de alta/);
  assert.match(cuerpo, new RegExp(`https://costaviva\\.org/baja-consejos-prueba\\?t=${TOKEN}&l=es`));
  assert.equal(cabeceras["List-Unsubscribe"], `<https://costaviva.org/baja-consejos-prueba?t=${TOKEN}&l=es>`);
  assert.equal(cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});

test("día 3: tres funciones concretas y la fecha de fin", () => {
  const { asunto, cuerpo } = emailConsejoPrueba({ paso: "dia3", idioma: "es", fin: FIN, token: TOKEN });
  assert.equal(asunto, "Tu prueba de Costaviva: tres cosas que ya puedes usar");
  assert.match(cuerpo, /1\. El índice de pesca\./);
  assert.match(cuerpo, /2\. Las cámaras\./);
  assert.match(cuerpo, /3\. El diario de pesca\./);
  assert.match(cuerpo, /Tu prueba termina el miércoles, 16 de diciembre\. Después sigues con el plan gratuito: no se cobra nada\./);
});

test("en y pt por el idioma de la cuenta; cualquier otro, español", () => {
  const en = emailConsejoPrueba({ paso: "dia10", idioma: "en", fin: FIN, token: TOKEN, ahora: AHORA });
  assert.equal(en.asunto, "Your Premium trial ends on Wednesday 16 December: what happens next");
  assert.match(en.cuerpo, /Nothing is charged\. The trial has no card/);
  assert.match(en.cuerpo, /&l=en/);
  const pt = emailConsejoPrueba({ paso: "dia10", idioma: "pt", fin: FIN, token: TOKEN, ahora: AHORA });
  assert.equal(pt.asunto, "O seu teste Premium termina na quarta-feira, 16 de dezembro: o que acontece depois");
  assert.match(pt.cuerpo, /Faltam 4 dias/);
  assert.match(emailConsejoPrueba({ paso: "dia10", idioma: "pt", fin: "2026-12-19T10:00:00Z", token: TOKEN, ahora: AHORA }).cuerpo, /termina no sábado, 19 de dezembro/);
  assert.match(emailConsejoPrueba({ paso: "dia3", idioma: "pt", fin: FIN, token: TOKEN }).cuerpo, /2\. As câmaras\./);
  assert.match(emailConsejoPrueba({ paso: "dia3", idioma: "fr", fin: FIN, token: TOKEN }).asunto, /^Tu prueba/);
  assert.equal(enlaceBajaConsejos(TOKEN, "de"), `https://costaviva.org/baja-consejos-prueba?t=${TOKEN}&l=es`);
});

test("días que quedan: por calendario de Madrid, nunca menos de 1", () => {
  assert.equal(diasQuedan(FIN, AHORA), 4);
  assert.equal(diasQuedan(FIN, Date.parse("2026-12-15T22:30:00Z")), 1);
  assert.equal(diasQuedan(FIN, Date.parse("2026-12-16T12:00:00Z")), 1);
  assert.match(emailConsejoPrueba({ paso: "dia10", idioma: "es", fin: FIN, token: TOKEN, ahora: Date.parse("2026-12-15T09:00:00Z") }).cuerpo, /Te queda 1 día de prueba/);
});

test("LSSI: ningún texto comercial (ni precios, ni descuentos, ni urgencia)", () => {
  for (const idioma of ["es", "en", "pt"]) for (const paso of ["dia3", "dia10"]) {
    const { asunto, cuerpo } = emailConsejoPrueba({ paso, idioma, fin: FIN, token: TOKEN, ahora: AHORA });
    const texto = `${asunto}\n${cuerpo}`;
    assert.doesNotMatch(texto, /€|NZD|\$|\d+[,.]\d\d|%|descuento|discount|desconto|oferta|offer|promo|últim[oa]s? (plazas|horas)|hurry|ahora o nunca|black friday|2x1|fundador|founder/i, `${idioma} ${paso}`);
    assert.match(texto, /baja-consejos-prueba\?t=/);
  }
});

test("interruptor: solo el texto \"true\" lo enciende", () => {
  assert.equal(consejosPruebaActivos({}), false);
  assert.equal(consejosPruebaActivos({ CONSEJOS_PRUEBA_ACTIVO: "1" }), false);
  assert.equal(consejosPruebaActivos({ CONSEJOS_PRUEBA_ACTIVO: "true" }), true);
});

// Supabase y Resend de mentira.
function simulador({ lista = [], listaStatus = 200, listaTexto = null, marcado = true, resendOk = true } = {}) {
  const llamadas = [], enviados = [];
  const fetchImpl = async (url, opts) => {
    const nombre = url.split("/rpc/")[1];
    const args = JSON.parse(opts.body || "{}");
    llamadas.push({ nombre, args });
    if (nombre === "usuarios_consejos_prueba_pendientes") {
      return { ok: listaStatus < 300, status: listaStatus, json: async () => lista, text: async () => listaTexto ?? JSON.stringify(lista) };
    }
    if (nombre === "marcar_consejo_prueba") return { ok: true, status: 200, json: async () => marcado };
    throw new Error(`rpc inesperada ${nombre}`);
  };
  const enviar = async (env, e) => { enviados.push(e); return resendOk ? { ok: true } : { ok: false, error: "resend_500" }; };
  return { fetchImpl, enviar, llamadas, enviados };
}
const ENV = { CONSEJOS_PRUEBA_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "svc", RESEND_API_KEY: "re" };
const persona = (o = {}) => ({ user_id: "u1", email: "persona@ejemplo.invalid", idioma: "es", paso: "dia3", prueba_termina_en: FIN, token: TOKEN, ...o });

test("apagado: no lee nada; sin migración: 200 sin enviar", async () => {
  const s = simulador();
  assert.deepEqual(await ejecutarConsejosPrueba({ env: {}, fetchImpl: s.fetchImpl, enviar: s.enviar }), { status: 200, cuerpo: { omitido: "apagado" } });
  assert.equal(s.llamadas.length, 0);
  const s2 = simulador({ listaStatus: 404, listaTexto: '{"code":"PGRST202"}' });
  assert.deepEqual((await ejecutarConsejosPrueba({ env: ENV, fetchImpl: s2.fetchImpl, enviar: s2.enviar })).cuerpo, { omitido: "migracion_pendiente" });
  assert.equal(s2.enviados.length, 0);
});

test("envía y marca DESPUÉS de Resend; el del día 10 pasa su fecha de fin", async () => {
  const s = simulador({ lista: [persona(), persona({ user_id: "u2", paso: "dia10", idioma: "pt" })] });
  const r = await ejecutarConsejosPrueba({ env: ENV, fetchImpl: s.fetchImpl, enviar: s.enviar, ahora: AHORA });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo, { pendientes: 2, dia3: 1, dia10: 1, ya_enviados: 0, fallos: 0 });
  assert.equal(s.enviados.length, 2);
  assert.equal(s.enviados[0].to, "persona@ejemplo.invalid");
  assert.equal(s.enviados[1].headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  const marcas = s.llamadas.filter((l) => l.nombre === "marcar_consejo_prueba").map((l) => l.args);
  assert.deepEqual(marcas, [{ p_user_id: "u1", p_paso: "dia3", p_fin: FIN }, { p_user_id: "u2", p_paso: "dia10", p_fin: FIN }]);
});

test("si Resend falla no se marca (se reintenta otra pasada) y sale en rojo", async () => {
  const s = simulador({ lista: [persona()], resendOk: false });
  const r = await ejecutarConsejosPrueba({ env: ENV, fetchImpl: s.fetchImpl, enviar: s.enviar });
  assert.equal(r.status, 502);
  assert.equal(r.cuerpo.fallos, 1);
  assert.equal(s.llamadas.filter((l) => l.nombre === "marcar_consejo_prueba").length, 0);
});

test("guarda de volumen: por encima del límite no se envía ninguno", async () => {
  const s = simulador({ lista: Array.from({ length: LIMITE_POR_PASADA + 1 }, (_, i) => persona({ user_id: `u${i}` })) });
  const r = await ejecutarConsejosPrueba({ env: ENV, fetchImpl: s.fetchImpl, enviar: s.enviar });
  assert.equal(r.status, 502);
  assert.equal(s.enviados.length, 0);
  // Peor caso de subpeticiones de Cloudflare (trampa 16): lista + 2 por persona.
  assert.ok(1 + 2 * LIMITE_POR_PASADA < 50);
});

test("filas raras (sin email, paso o token) no se envían", async () => {
  const s = simulador({ lista: [persona({ email: null }), persona({ paso: "dia7" }), persona({ token: "x" }), persona({ prueba_termina_en: null })] });
  const r = await ejecutarConsejosPrueba({ env: ENV, fetchImpl: s.fetchImpl, enviar: s.enviar });
  assert.equal(r.cuerpo.pendientes, 0);
  assert.equal(s.enviados.length, 0);
});

test("baja en un clic: solo con un token válido, por la función de service_role", async () => {
  let pedida;
  const ok = await darDeBajaConsejos({ SUPABASE_SERVICE_ROLE_KEY: "svc" }, TOKEN, async (url, opts) => { pedida = { url, body: JSON.parse(opts.body) }; return { ok: true, json: async () => true }; });
  assert.equal(ok, true);
  assert.match(pedida.url, /\/rpc\/baja_consejos_prueba$/);
  assert.deepEqual(pedida.body, { p_token: TOKEN });
  assert.equal(await darDeBajaConsejos({ SUPABASE_SERVICE_ROLE_KEY: "svc" }, "no-es-un-token", async () => { throw new Error("no debería llamar"); }), false);
  assert.match(paginaBajaConsejos(true, "es"), /ya no te enviaremos consejos sobre tu prueba/);
  assert.match(paginaBajaConsejos(false, "pt"), /não é válido/);
  assert.match(paginaBajaConsejos(true, "en"), /<meta name="robots" content="noindex">/);
});

test("rutas, reloj y migración", () => {
  assert.equal(esRutaPermitida("/avisar-consejos-prueba"), true);
  assert.equal(esRutaPermitida("/baja-consejos-prueba"), true);
  assert.match(leer(".github/workflows/notificar-altas.yml"), /llamar avisar-consejos-prueba \|\| fallo=1/);
  const sql = leer("supabase/migrations/20261202201000_consejos_prueba.sql");
  for (const f of ["usuarios_consejos_prueba_pendientes()", "marcar_consejo_prueba(uuid, text, timestamptz)", "baja_consejos_prueba(uuid)"]) {
    assert.ok(sql.includes(`revoke all on function public.${f} from public, authenticated, anon;`), f);
    assert.ok(sql.includes(`grant execute on function public.${f} to service_role;`), f);
  }
  assert.match(sql, /not public\.fin_prueba_fuera_de_ciclo\(p\.id\)/);
  assert.match(sql, /p\.consejos_prueba_baja_en is null/);
  assert.match(sql, /u\.email_confirmed_at is not null/);
  assert.doesNotMatch(sql, /create table|create policy|alter policy/i, "sin tablas ni policies nuevas");
});
