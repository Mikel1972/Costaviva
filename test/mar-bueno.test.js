// Aviso de «mar bueno» (2026-12-01, CLAUDE.md "Aviso de mar bueno"):
// umbral, límite semanal, opt-in, interruptor global y textos. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import * as MB from "../functions/_lib/mar-bueno.js";
import { ejecutarAvisoMarBueno, LIMITE_POR_PASADA } from "../functions/avisar-mar-bueno.js";
import { darDeBaja } from "../functions/baja-mar-bueno.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const TOKEN = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c";
const AHORA = Date.parse("2026-12-01T17:45:00Z"); // 18:45 en Madrid

// Bloque de /prevision (procesarSpot): altura [min, max] en el spot.
const bloque = (horaISO, altura, viento, dirOla = "NW 315°", dirViento = "NW") => ({ horaISO, altura, viento, dirOla, dirViento });
// Mañana: tranquilo de 9 a 15 (9, 12 → ventana 9:00–15:00); de noche también
// tranquilo pero no cuenta.
const CALMA = [
  bloque("2026-12-01T21:00", [0.2, 0.3], 5),
  bloque("2026-12-02T00:00", [0.2, 0.3], 5),
  bloque("2026-12-02T03:00", [0.2, 0.3], 5),
  bloque("2026-12-02T06:00", [1.4, 1.7], 30),
  bloque("2026-12-02T09:00", [0.3, 0.4], 8),
  bloque("2026-12-02T12:00", [0.4, 0.5], 10),
  bloque("2026-12-02T15:00", [1.4, 1.7], 30),
  bloque("2026-12-02T18:00", [1.4, 1.7], 30),
];
const spot = (slug, bloques, extra = {}) => ({ slug, nombre: slug[0].toUpperCase() + slug.slice(1), zona: "Europe/Madrid", bloques, ...extra });

test("índice de mar: el de assets/js/indice-mar.js, sin copias (index.html lo usa también)", () => {
  const html = leer("index.html");
  assert.match(html, /<script src="\/assets\/js\/indice-mar\.js"><\/script>/);
  assert.match(html, /function indiceMar\(s\) \{\n  if \(!spotVigente\(s\)\) return null;\n  return IndiceMar\.desdeBloque\(s\);\n\}/);
  assert.doesNotMatch(leer("functions/_lib/mar-bueno.js"), /Math\.cos/, "sin copia de la fórmula");
  const casos = [
    bloque("2026-12-02T09:00", [0.3, 0.4], 8),
    bloque("2026-12-02T09:00", [0.9, 1.1], 22, "W 270°", "E"),
    bloque("2026-12-02T09:00", [2.0, 2.4], 45, "NNW 337°", "SSW"),
    bloque("2026-12-02T09:00", [0.5, 0.6], 15, "N 10°", "NNE"),
    bloque("2026-12-02T09:00", [0, 0.1], 0, "SE 130°", "WNW"),
  ];
  for (const b of casos) assert.equal(MB.indiceMarBloque(b), globalThis.IndiceMar.desdeBloque(b), JSON.stringify(b));
  assert.deepEqual(casos.map(MB.indiceMarBloque), [100, 51, 0, 86, 100]);
  assert.equal(MB.indiceMarBloque({ ...casos[0], viento: null }), null);
  assert.equal(MB.indiceMarBloque({ ...casos[0], altura: null }), null);
});

test("umbral: 80 o más es mar bueno (Mikel, 23/12), igual que el verde «perfecta» de la app", async () => {
  await import("../assets/js/nivel-indice.js");
  const NI = globalThis.NivelIndice;
  assert.equal(MB.UMBRAL_INDICE_MAR, 80);
  assert.equal(NI.nivelMar(80), "bueno");
  assert.equal(NI.nivelMar(79), "medio");
});

test("ventana: 2 bloques seguidos de día con índice de 80 o más", () => {
  const v = MB.ventanaMarBueno(spot("sopela", CALMA));
  assert.deepEqual(
    { desde: v.desde, hasta: v.hasta, bloques: v.bloques, olaMax: v.olaMax, vientoMax: v.vientoMax },
    { desde: "2026-12-02T09:00", hasta: "2026-12-02T15:00", bloques: 2, olaMax: 0.5, vientoMax: 10 },
  );
  assert.ok(v.indiceMin >= 80);
});

test("ventana: la calma de noche no cuenta, ni un solo bloque de día", () => {
  const soloNoche = CALMA.map((b, i) => (i >= 4 && i <= 5 ? { ...b, altura: [1.4, 1.7], viento: 30 } : b));
  assert.equal(MB.ventanaMarBueno(spot("a", soloNoche)), null);
  const unSolo = CALMA.map((b, i) => (i === 5 ? { ...b, altura: [1.4, 1.7], viento: 30 } : b));
  assert.equal(MB.ventanaMarBueno(spot("a", unSolo)), null);
});

test("ventana: justo en el umbral (80) sí es mar bueno; 78 no", () => {
  // Ola media 0,5 m (fOla 1) y 18 km/h a favor de la ola (fViento 0,8) = 80.
  const b = [bloque("2026-12-02T09:00", [0.45, 0.55], 18), bloque("2026-12-02T12:00", [0.45, 0.55], 18)];
  assert.equal(MB.indiceMarBloque(b[0]), 80);
  assert.ok(MB.ventanaMarBueno(spot("a", b)));
  const b2 = b.map((x) => ({ ...x, viento: 19 }));
  assert.equal(MB.indiceMarBloque(b2[0]), 78);
  assert.equal(MB.ventanaMarBueno(spot("a", b2)), null);
});

test("ventana: bloques no consecutivos (falta uno) no se juntan", () => {
  const b = [bloque("2026-12-02T09:00", [0.3, 0.4], 8), bloque("2026-12-02T15:00", [0.3, 0.4], 8)];
  assert.equal(MB.ventanaMarBueno(spot("a", b)), null);
});

test("ventana: spot con error o sin bloques → null", () => {
  assert.equal(MB.ventanaMarBueno({ slug: "a", error: "x" }), null);
  assert.equal(MB.ventanaMarBueno(null), null);
  assert.equal(MB.ventanaMarBueno({ slug: "a" }), null);
});

test("spots: en el orden de favoritos, solo los que tienen mar bueno, máximo 3", () => {
  const malo = CALMA.map((b) => ({ ...b, altura: [1.4, 1.7], viento: 30 }));
  const prevision = { spots: [spot("a", CALMA), spot("b", malo), spot("c", CALMA), spot("d", CALMA), spot("e", CALMA)] };
  assert.deepEqual(MB.spotsConMarBueno(["e", "b", "a", "zz", "c", "d"], prevision).map((s) => s.slug), ["e", "a", "c"]);
  assert.deepEqual(MB.spotsConMarBueno([], prevision), []);
});

test("límite semanal: como mucho 1 email cada 7 días", () => {
  assert.equal(MB.DIAS_ENTRE_AVISOS, 7);
  assert.equal(MB.puedeAvisar(null, AHORA), true);
  assert.equal(MB.puedeAvisar(new Date(AHORA - 6.9 * 86400e3).toISOString(), AHORA), false);
  assert.equal(MB.puedeAvisar(new Date(AHORA - 7 * 86400e3).toISOString(), AHORA), true);
  const sql = leer("supabase/migrations/20261201090000_aviso_mar_bueno.sql");
  // La misma regla en las dos funciones de la base de datos.
  assert.equal((sql.match(/aviso_mar_bueno_ultimo_en < now\(\) - interval '7 days'/g) || []).length, 2);
});

test("interruptor global: solo el texto \"true\"", () => {
  assert.equal(MB.avisoMarBuenoActivo({}), false);
  assert.equal(MB.avisoMarBuenoActivo({ AVISO_MAR_BUENO_ACTIVO: "1" }), false);
  assert.equal(MB.avisoMarBuenoActivo({ AVISO_MAR_BUENO_ACTIVO: "TRUE" }), false);
  assert.equal(MB.avisoMarBuenoActivo({ AVISO_MAR_BUENO_ACTIVO: "true" }), true);
});

// --- Endpoint con la red simulada ------------------------------------------

function simulador({ candidatos = [], reservas = {}, fallaResend = false, migracion = true } = {}) {
  const llamadas = [];
  const enviados = [];
  const fetchImpl = async (url, opciones = {}) => {
    const nombre = String(url).split("/rpc/")[1];
    const args = opciones.body ? JSON.parse(opciones.body) : {};
    llamadas.push({ nombre, args });
    if (!migracion) return new Response('{"code":"PGRST202","message":"Could not find the function"}', { status: 404 });
    if (nombre === "usuarios_aviso_mar_bueno_pendientes") return Response.json(candidatos);
    if (nombre === "reservar_aviso_mar_bueno") return Response.json(reservas[args.p_user_id] === undefined ? "2026-12-01T17:45:00+00:00" : reservas[args.p_user_id]);
    if (nombre === "anular_reserva_aviso_mar_bueno") return new Response(null, { status: 204 });
    throw new Error(`inesperado ${url}`);
  };
  const enviar = async (_env, m) => { enviados.push(m); return fallaResend ? { ok: false, error: "Resend respondió 500" } : { ok: true, id: "x" }; };
  return { llamadas, enviados, fetchImpl, enviar };
}
const ENV = { AVISO_MAR_BUENO_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r" };
const PREVISION = { spots: [spot("sopela", CALMA), spot("bakio", CALMA.map((b) => ({ ...b, altura: [1.4, 1.7], viento: 30 })))] };
const leerPrevision = async () => PREVISION;
const persona = (id, spots, idioma) => ({ id, email: `${id}@example.com`, idioma, token: TOKEN, spots });

test("endpoint: interruptor apagado = no lee nada y no envía", async () => {
  for (const env of [{ ...ENV, AVISO_MAR_BUENO_ACTIVO: undefined }, { ...ENV, AVISO_MAR_BUENO_ACTIVO: "false" }]) {
    const s = simulador({ candidatos: [persona("u1", ["sopela"])] });
    const r = await ejecutarAvisoMarBueno({ env, ahora: AHORA, fetchImpl: s.fetchImpl, leerPrevision, enviar: s.enviar });
    assert.deepEqual(r, { status: 200, cuerpo: { omitido: "apagado" } });
    assert.equal(s.llamadas.length, 0);
    assert.equal(s.enviados.length, 0);
  }
});

test("endpoint: solo envía a la lista de opt-in y solo si su favorito tiene mar bueno", async () => {
  const s = simulador({ candidatos: [persona("u1", ["bakio", "sopela"], "en"), persona("u2", ["bakio"])] });
  const r = await ejecutarAvisoMarBueno({ env: ENV, ahora: AHORA, fetchImpl: s.fetchImpl, leerPrevision, enviar: s.enviar });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo, { candidatos: 2, con_mar_bueno: 1, enviados: 1, ya_avisados: 0, fallos: 0 });
  // La lista sale de la función de opt-in (casilla marcada); nadie más.
  assert.equal(s.llamadas[0].nombre, "usuarios_aviso_mar_bueno_pendientes");
  assert.deepEqual(s.llamadas.filter((l) => l.nombre === "reservar_aviso_mar_bueno").map((l) => l.args.p_user_id), ["u1"]);
  assert.equal(s.enviados.length, 1);
  assert.equal(s.enviados[0].to, "u1@example.com");
  assert.match(s.enviados[0].subject, /Good sea at Sopela/);
  assert.match(s.enviados[0].text, /baja-mar-bueno\?t=3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c&l=en/);
  assert.equal(s.enviados[0].headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});

test("endpoint: si la reserva semanal no se concede (ya avisado), no envía", async () => {
  const s = simulador({ candidatos: [persona("u1", ["sopela"])], reservas: { u1: null } });
  const r = await ejecutarAvisoMarBueno({ env: ENV, ahora: AHORA, fetchImpl: s.fetchImpl, leerPrevision, enviar: s.enviar });
  assert.equal(r.cuerpo.ya_avisados, 1);
  assert.equal(s.enviados.length, 0);
});

test("endpoint: si Resend falla, anula la reserva y sale en rojo", async () => {
  const s = simulador({ candidatos: [persona("u1", ["sopela"])], fallaResend: true });
  const r = await ejecutarAvisoMarBueno({ env: ENV, ahora: AHORA, fetchImpl: s.fetchImpl, leerPrevision, enviar: s.enviar });
  assert.equal(r.status, 502);
  const anular = s.llamadas.find((l) => l.nombre === "anular_reserva_aviso_mar_bueno");
  assert.deepEqual(anular.args, { p_user_id: "u1", p_reserva: "2026-12-01T17:45:00+00:00" });
});

test("endpoint: sin previsión reciente no envía nada", async () => {
  const s = simulador({ candidatos: [persona("u1", ["sopela"])] });
  const r = await ejecutarAvisoMarBueno({ env: ENV, ahora: AHORA, fetchImpl: s.fetchImpl, leerPrevision: async () => null, enviar: s.enviar });
  assert.equal(r.status, 502);
  assert.equal(s.enviados.length, 0);
});

test("endpoint: sin la migración, 200 sin hacer nada", async () => {
  const s = simulador({ migracion: false });
  const r = await ejecutarAvisoMarBueno({ env: ENV, ahora: AHORA, fetchImpl: s.fetchImpl, leerPrevision, enviar: s.enviar });
  assert.deepEqual(r, { status: 200, cuerpo: { omitido: "migracion_pendiente" } });
});

test("endpoint: por encima del límite no envía ninguno", async () => {
  const muchos = Array.from({ length: LIMITE_POR_PASADA + 1 }, (_, i) => persona(`u${i}`, ["sopela"]));
  const s = simulador({ candidatos: muchos });
  const r = await ejecutarAvisoMarBueno({ env: ENV, ahora: AHORA, fetchImpl: s.fetchImpl, leerPrevision, enviar: s.enviar });
  assert.equal(r.status, 502);
  assert.equal(s.enviados.length, 0);
});

// --- Email y baja ------------------------------------------------------------

test("email es/en/pt: ventana, por qué lo recibe y baja en un clic", () => {
  const spots = MB.spotsConMarBueno(["sopela"], PREVISION);
  const es = MB.emailMarBueno(spots, { idioma: "es", token: TOKEN, ahora: AHORA });
  assert.equal(es.asunto, "🌊 Mar bueno en Sopela");
  assert.match(es.cuerpo, /Sopela: mañana \(miércoles 2\), de 9:00 a 15:00 \(ola hasta 0,5 m, viento hasta 10 km\/h\)/);
  assert.match(es.cuerpo, /porque activaste «Avísame por email cuando el mar esté bueno en mi spot favorito»/);
  assert.match(es.cuerpo, /uno por semana/);
  assert.match(es.cuerpo, /https:\/\/costaviva\.org\/baja-mar-bueno\?t=3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c&l=es/);
  assert.equal(es.cabeceras["List-Unsubscribe"], `<https://costaviva.org/baja-mar-bueno?t=${TOKEN}&l=es>`);
  const en = MB.emailMarBueno(spots, { idioma: "en", token: TOKEN, ahora: AHORA });
  assert.match(en.cuerpo, /tomorrow \(Wednesday 2\), from 9:00 to 15:00 \(waves up to 0.5 m/);
  assert.match(en.cuerpo, /one click/);
  const pt = MB.emailMarBueno(spots, { idioma: "pt", token: TOKEN, ahora: AHORA });
  assert.match(pt.cuerpo, /amanhã \(quarta-feira, 2\)|amanhã \(quarta-feira 2\)/);
  assert.match(pt.cuerpo, /pesqueiro favorito/);
  assert.doesNotMatch(pt.cuerpo, /\bspot\b/);
  assert.match(MB.emailMarBueno(spots, { idioma: "fr", token: TOKEN, ahora: AHORA }).cuerpo, /Hola,/);
  // Textos de la casilla iguales en la app y en el email.
  for (const l of ["es", "en", "pt"]) {
    const dic = leer(`assets/i18n/${l}.js`);
    const casilla = JSON.parse(dic.match(/"susc\.mar_casilla": ("[^"]+")/)[1]);
    assert.ok(MB.emailMarBueno(spots, { idioma: l, token: TOKEN, ahora: AHORA }).cuerpo.includes(casilla), `${l}: ${casilla}`);
  }
});

test("baja: token no válido no llama a Supabase; válido llama a baja_aviso_mar_bueno", async () => {
  const llamadas = [];
  const f = async (url, o) => { llamadas.push({ url: String(url), body: JSON.parse(o.body) }); return Response.json(true); };
  assert.equal(await darDeBaja({ SUPABASE_SERVICE_ROLE_KEY: "k" }, "nada", f), false);
  assert.equal(await darDeBaja({ SUPABASE_SERVICE_ROLE_KEY: "k" }, "' or 1=1", f), false);
  assert.equal(llamadas.length, 0);
  assert.equal(await darDeBaja({ SUPABASE_SERVICE_ROLE_KEY: "k" }, TOKEN, f), true);
  assert.match(llamadas[0].url, /\/rpc\/baja_aviso_mar_bueno$/);
  assert.deepEqual(llamadas[0].body, { p_token: TOKEN });
  assert.match(MB.paginaBaja(true, "pt"), /já não lhe enviaremos/);
  assert.match(MB.paginaBaja(false, "es"), /no es válido/);
});

test("rutas, workflow, opt-in en la base de datos y casilla apagada por defecto", () => {
  assert.equal(esRutaPermitida("/avisar-mar-bueno"), true);
  assert.equal(esRutaPermitida("/baja-mar-bueno"), true);
  const yml = leer(".github/workflows/aviso-mar-bueno.yml");
  assert.match(yml, /schedule:/);
  assert.match(yml, /X-Cron-Secret: \$CRON_SECRET/);
  assert.doesNotMatch(yml, /ANTHROPIC_API_KEY|claude -p|claude-code/);
  const sql = leer("supabase/migrations/20261201090000_aviso_mar_bueno.sql");
  assert.match(sql, /add column if not exists aviso_mar_bueno boolean not null default false/);
  assert.match(sql, /where p\.aviso_mar_bueno\s/);
  assert.match(sql, /u\.email_confirmed_at is not null/);
  // La casilla solo la cambia la RPC del propio usuario; el resto, service_role.
  assert.match(sql, /grant execute on function public\.fijar_aviso_mar_bueno\(boolean\) to authenticated;/);
  for (const f of ["usuarios_aviso_mar_bueno_pendientes()", "reservar_aviso_mar_bueno(uuid)", "anular_reserva_aviso_mar_bueno(uuid, timestamptz)", "baja_aviso_mar_bueno(uuid)"]) {
    assert.ok(sql.includes(`revoke all on function public.${f} from public, authenticated, anon;`), f);
    assert.ok(sql.includes(`grant execute on function public.${f} to service_role;`), f);
  }
  assert.doesNotMatch(sql, /grant update/i);
  const html = leer("suscripcion.html");
  assert.match(html, /<input type="checkbox" id="checkMarBueno" \/>/); // sin checked
  assert.match(html, /supabase\.rpc\("fijar_aviso_mar_bueno"/);
});

// Consejos de la prueba (2026-12-02): en su propio fichero, corre aquí.
import "./consejos-prueba.test.js";
