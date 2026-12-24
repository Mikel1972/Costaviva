// test/finde.test.js — «El mar de tu finde» y notificaciones push (2026-12-24,
// CLAUDE.md «El mar de tu finde y notificaciones push»). Sin red: Supabase,
// Resend, /meteo y los servicios de notificaciones se contestan aquí con
// datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import crypto from "node:crypto";
import * as F from "../functions/_lib/finde.js";
import * as WP from "../functions/_lib/web-push.js";
import { ejecutarAvisoFinde, ejecutarPruebaFinde, LOTE, LIMITE } from "../functions/avisar-finde.js";
import { darDeBajaFinde } from "../functions/baja-finde.js";
import { respuestaClave } from "../functions/push-clave.js";
import { ejecutarAvisoMarBueno } from "../functions/avisar-mar-bueno.js";
import { pushMarBueno, emailMarBueno } from "../functions/_lib/mar-bueno.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { plataformaDe, estadoPush, claveABytes } from "../assets/js/avisos-movil.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const ESPECIES = JSON.parse(leer("assets/datos/especies.json"));
const TOKEN = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c";
const ZONA = "Europe/Madrid";
// Jueves 7 de enero de 2027, 18:30 en Madrid (17:30 UTC). Sábado: el 9.
const JUEVES = Date.UTC(2027, 0, 7, 17, 30);
const SOPELANA = { slug: "sopelana", nombre: "Sopelana", lat: 43.3878, lon: -2.9975 };
const BAKIO = { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103 };
const NAZARE = { slug: "nazare", nombre: "Nazaré", lat: 39.6012, lon: -9.0710 };
const SPOTS = [SOPELANA, BAKIO, NAZARE];

// Serie horaria de jueves a domingo (hora de Madrid): el sábado por la
// mañana, mar tranquilo; el domingo, 2,8 m y 40 km/h.
function meteo(url) {
  const u = new URL(url, "https://costaviva.org");
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const time = [], hourly = {};
  for (let h = 0; h < 96; h++) time.push(new Date(Date.UTC(2027, 0, 7, h)).toISOString().slice(0, 13) + ":00");
  const val = (v, i) => {
    const dia = Math.floor(i / 24), hora = i % 24;
    const domingo = dia === 3, sabMan = dia === 2 && hora < 14;
    switch (v) {
      case "wave_height": return domingo ? 2.8 : sabMan ? 0.5 : 1.4;
      case "wave_direction": return 315;
      case "wave_period": return domingo ? 12 : 8;
      case "swell_wave_height": return domingo ? 2.4 : sabMan ? 0.3 : 1;
      case "swell_wave_peak_period": return domingo ? 13 : 9;
      case "sea_surface_temperature": return 13.5;
      case "sea_level_height_msl": return +(1.6 * Math.cos((2 * Math.PI * (i - 5)) / 12.42)).toFixed(3);
      case "windspeed_10m": return domingo ? 40 : sabMan ? 6 : 18;
      case "winddirection_10m": return 200;
      case "pressure_msl": return 1020 - i * 0.05;
      case "precipitation": return 0;
      default: return null;
    }
  };
  for (const v of vars) hourly[v] = time.map((_, i) => val(v, i));
  return { hourly: { time, ...hourly } };
}

function cargador() {
  const pedidas = [];
  return {
    pedidas,
    prevision: async () => ({ spots: SPOTS.map((s) => ({ ...s, zona: ZONA, bloques: [] })), caudales: null, turbidez: {} }),
    meteo: async (ruta) => { pedidas.push(ruta); return meteo(ruta); },
    especies: async () => ESPECIES,
    tipoFondo: async () => null,
    profundidad: async () => null,
  };
}

// Supabase falso: RPC por nombre.
function supabaseFalso({ candidatos = [], reservas = {}, dispositivos = {} } = {}) {
  const llamadas = [];
  const fetchImpl = async (url, init = {}) => {
    const nombre = String(url).split("/rpc/")[1];
    const args = init.body ? JSON.parse(init.body) : {};
    llamadas.push({ nombre, args });
    const ok = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => JSON.stringify(b) });
    if (nombre === "usuarios_finde_pendientes") return ok(candidatos);
    if (nombre === "reservar_finde") return ok(reservas[args.p_user_id] === undefined ? "2027-01-07T17:30:00Z" : reservas[args.p_user_id]);
    if (nombre === "anular_reserva_finde") return ok(null);
    if (nombre === "push_suscripciones_de") return ok(dispositivos[args.p_user_id] || []);
    if (nombre === "resultado_push") return ok(null);
    return { ok: false, status: 404, text: async () => "?" };
  };
  return { llamadas, fetchImpl };
}

const ENV = { FINDE_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "srk", RESEND_API_KEY: "re" };
const persona = (id, extra = {}) => ({ id, email: `${id}@example.com`, idioma: "es", token: TOKEN, finde_email: true, finde_push: false, spots: ["sopelana"], base_lat: null, base_lon: null, premium: true, spot_gratis: null, dispositivos: 0, ...extra });

// --- Hora del envío ----------------------------------------------------------

test("findeEnCurso: jueves de 17:00 a 20:59, hora local; el id es el sábado", () => {
  assert.equal(F.findeEnCurso(ZONA, JUEVES), "2027-01-09");
  assert.equal(F.findeEnCurso(ZONA, Date.UTC(2027, 0, 7, 15, 59)), null, "16:59 en Madrid");
  assert.equal(F.findeEnCurso(ZONA, Date.UTC(2027, 0, 7, 16, 0)), "2027-01-09", "17:00 en Madrid");
  assert.equal(F.findeEnCurso(ZONA, Date.UTC(2027, 0, 7, 20, 0)), null, "21:00 en Madrid");
  assert.equal(F.findeEnCurso(ZONA, Date.UTC(2027, 0, 6, 17, 30)), null, "miércoles");
  // Lisboa va una hora por detrás; Auckland (NZDT, +13) es jueves por la tarde a las 05:00 UTC.
  assert.equal(F.findeEnCurso("Europe/Lisbon", Date.UTC(2027, 0, 7, 20, 30)), "2027-01-09");
  assert.equal(F.findeEnCurso("Pacific/Auckland", Date.UTC(2027, 0, 7, 5, 0)), "2027-01-09");
  assert.equal(F.findeEnCurso("Pacific/Auckland", JUEVES), null, "en NZ ya es viernes de madrugada");
  assert.equal(F.algunaZonaEnHora(new Set([ZONA, "Pacific/Auckland"]), Date.UTC(2027, 0, 8, 12)), false);
});

test("elegirSpotFinde: Premium su favorito o su base; gratis su spot gratis", () => {
  assert.deepEqual(F.elegirSpotFinde(persona("a", { spots: ["noexiste", "bakio"] }), SPOTS), { spot: BAKIO, conPesca: true, origen: "favorito" });
  assert.deepEqual(F.elegirSpotFinde(persona("a", { spots: [], base_lat: 43.39, base_lon: -2.99 }), SPOTS), { spot: SOPELANA, conPesca: true, origen: "base" });
  assert.equal(F.elegirSpotFinde(persona("a", { spots: [], base_lat: 40.4, base_lon: -3.7 }), SPOTS), null, "base en Madrid: a más de 150 km");
  assert.deepEqual(F.elegirSpotFinde(persona("a", { premium: false, spot_gratis: "nazare" }), SPOTS), { spot: NAZARE, conPesca: true, origen: "spot_gratis" });
  assert.deepEqual(F.elegirSpotFinde(persona("a", { premium: false }), SPOTS), { spot: SOPELANA, conPesca: false, origen: "favorito" }, "gratis sin spot gratis: solo el índice de mar");
  assert.equal(F.elegirSpotFinde(persona("a", { spots: [] }), SPOTS), null);
});

// --- Resumen y email ---------------------------------------------------------

function resumen(conPesca = true) {
  const q = F.consultasFinde(SOPELANA);
  assert.match(q.marine, /forecast_days=4/);
  assert.doesNotMatch(q.marine + q.forecast, /open-meteo/i);
  return F.resumenFinde({ spot: SOPELANA, spotPrev: { ...SOPELANA, zona: ZONA }, marino: meteo(q.marine), tiempo: meteo(q.forecast), especiesDatos: ESPECIES, conPesca, semana: "2027-01-09" });
}

test("resumenFinde: sábado y domingo por bloques de 3 h de luz, mejor momento y mareas", () => {
  const r = resumen();
  assert.equal(r.dias.length, 2);
  assert.deepEqual(r.dias.map((d) => d.fecha), ["2027-01-09", "2027-01-10"]);
  assert.deepEqual(r.dias[0].bloques.map((b) => b.desde), [6, 9, 12, 15, 18]);
  const sab = r.dias[0].bloques[0], dom = r.dias[1].bloques[1];
  assert.ok(sab.mar >= 80, `sábado temprano, mar perfecta (${sab.mar})`);
  assert.ok(dom.mar < 20, `domingo, no salgas (${dom.mar})`);
  assert.ok(Number.isFinite(sab.pesca) && sab.pesca >= 0 && sab.pesca <= 100);
  assert.equal(r.mejor.fecha, "2027-01-09");
  assert.ok(r.mejor.mar >= 50);
  const candidatos = r.dias.flatMap((d) => d.bloques).filter((b) => b.mar >= 50);
  assert.equal(r.mejor.pesca, Math.max(...candidatos.map((b) => b.pesca)), "el de más pesca con el mar en 50 o más");
  // Marea de ~12,4 h: dos pleamares y dos bajamares al día, al minuto.
  assert.ok(r.dias[0].mareas.length >= 3 && r.dias[0].mareas.length <= 4, JSON.stringify(r.dias[0].mareas));
  assert.ok(r.dias[0].mareas.every((m) => /^\d{2}:\d{2}$/.test(m.hora) && ["pleamar", "bajamar"].includes(m.tipo)));
  // Sin pesca (plan gratis sin spot gratis): solo el índice de mar.
  const g = resumen(false);
  assert.ok(g.dias.every((d) => d.bloques.every((b) => b.pesca === null)));
  assert.equal(g.mejor.fecha, "2027-01-09");
});

test("mejorMomento: null si el mar no llega a 50 en ningún bloque", () => {
  const dias = [{ fecha: "2027-01-09", bloques: [{ desde: 6, hasta: 9, mar: 30, pesca: 90 }] }, { fecha: "2027-01-10", bloques: [{ desde: 9, hasta: 12, mar: 49, pesca: 80 }] }];
  assert.equal(F.mejorMomento(dias, true), null);
  dias[1].bloques.push({ desde: 12, hasta: 15, mar: 55, pesca: 20 }, { desde: 15, hasta: 18, mar: 95, pesca: 10 });
  assert.equal(F.mejorMomento(dias, true).desde, 12, "con pesca manda la pesca (entre los de mar ≥ 50)");
  assert.equal(F.mejorMomento(dias, false).desde, 15, "sin pesca, el mejor mar");
});

test("emailFinde es/en/pt: bloques, mejor momento, mareas, Premium solo a quien no lo tiene y baja en un clic", () => {
  const r = resumen();
  const es = F.emailFinde(r, { idioma: "es", token: TOKEN, premium: false, especiesDatos: ESPECIES });
  assert.equal(es.asunto, "🌊 El mar de tu finde en Sopelana");
  assert.match(es.html, /Sábado, 9 de enero y domingo, 10 de enero|Sábado 9 de enero y domingo 10 de enero/);
  assert.match(es.html, /★ Mejor momento/);
  assert.match(es.texto, /6:00–9:00: Mar \d+ · Pesca \d+/);
  assert.match(es.texto, /Mareas: (Pleamar|Bajamar) \d{2}:\d{2}/);
  assert.match(es.html, /Con Premium ves los 7 días y todos tus spots\./);
  assert.match(es.texto, /porque activaste «El mar de tu finde»/);
  assert.equal(es.cabeceras["List-Unsubscribe"], `<https://costaviva.org/baja-finde?t=${TOKEN}&l=es>`);
  assert.equal(es.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.match(es.html, /https:\/\/costaviva\.org\/\?spot=sopelana&amp;utm_source=email|https:\/\/costaviva\.org\/\?spot=sopelana&utm_source=email/);
  const prem = F.emailFinde(r, { idioma: "es", token: TOKEN, premium: true });
  assert.doesNotMatch(prem.html + prem.texto, /Con Premium ves/);
  const en = F.emailFinde(r, { idioma: "en", token: TOKEN, premium: false });
  assert.equal(en.asunto, "🌊 Your weekend sea at Sopelana");
  assert.match(en.html, /With Premium you see all 7 days and all your spots/);
  assert.match(en.texto, /Saturday, January 9/);
  const pt = F.emailFinde(r, { idioma: "pt", token: TOKEN, premium: false });
  assert.equal(pt.asunto, "🌊 O mar do seu fim de semana em Sopelana");
  assert.match(pt.html, /Com o Premium vê os 7 dias e todos os seus pesqueiros/);
  assert.doesNotMatch(pt.texto.replace(/Sopelana|costaviva\.org\S*/g, ""), /\bspots?\b/i, "en portugués, «pesqueiro»");
  assert.match(F.emailFinde(r, { idioma: "fr", token: TOKEN }).asunto, /El mar de tu finde/);
  // Prueba sin token: sin cabeceras de baja y con la cuenta.
  const p = F.emailFinde(r, { idioma: "es", token: null });
  assert.deepEqual(p.cabeceras, {});
  assert.match(p.texto, /costaviva\.org\/suscripcion#finde/);
  // Escapado (E6): un nombre con HTML no entra crudo.
  const x = F.emailFinde({ ...r, nombre: "<b>x</b>" }, { idioma: "es", token: TOKEN });
  assert.doesNotMatch(x.html, /<b>x<\/b>/);
  // Plan gratis sin spot gratis: candado en la pesca.
  const g = F.emailFinde(resumen(false), { idioma: "es", token: TOKEN, premium: false });
  assert.match(g.html, /🔒/);
  assert.doesNotMatch(g.texto, /Pesca \d/);
});

test("pushFinde y pushMarBueno: título corto, enlace propio y etiqueta", () => {
  const r = resumen();
  const p = F.pushFinde(r, { idioma: "es" });
  assert.equal(p.titulo, "🌊 Tu finde en Sopelana");
  assert.match(p.cuerpo, /^Mejor: sábado de \d+:00 a \d+:00 · mar \d+ · pesca \d+$/);
  assert.equal(p.url, "/?spot=sopelana&utm_source=push&utm_medium=push&utm_campaign=finde");
  assert.equal(p.etiqueta, "finde-2027-01-09");
  assert.match(F.pushFinde({ ...r, mejor: null }, { idioma: "pt" }).cuerpo, /melhor ficar em terra/);
  const spots = [{ slug: "sopelana", nombre: "Sopelana", zona: ZONA, ventana: { desde: "2027-01-08T09:00", hasta: "2027-01-08T15:00", bloques: 2, olaMax: 0.5, vientoMax: 8, indiceMin: 85 } }];
  const m = pushMarBueno(spots, { idioma: "es", ahora: JUEVES });
  assert.equal(m.titulo, "🌊 Mar bueno en Sopelana");
  assert.match(m.cuerpo, /^Mañana \(viernes 8\), de 9:00 a 15:00/);
  assert.match(m.url, /^\/\?spot=sopelana&/);
  // El email del aviso de mar bueno ofrece el finde.
  assert.match(emailMarBueno(spots, { idioma: "es", token: TOKEN, ahora: JUEVES }).cuerpo, /El mar de tu finde.*\nhttps:\/\/costaviva\.org\/suscripcion#finde/);
});

// --- Endpoint ----------------------------------------------------------------

test("avisar-finde: apagado, fuera de hora y migración pendiente no envían nada", async () => {
  const sb = supabaseFalso();
  const enviar = async () => assert.fail("no debe enviar");
  assert.deepEqual(await ejecutarAvisoFinde({ env: { ...ENV, FINDE_ACTIVO: "false" }, ahora: JUEVES, fetchImpl: sb.fetchImpl, enviar }), { status: 200, cuerpo: { omitido: "apagado" } });
  assert.deepEqual(await ejecutarAvisoFinde({ env: ENV, ahora: Date.UTC(2027, 0, 8, 17, 30), fetchImpl: sb.fetchImpl, enviar }), { status: 200, cuerpo: { omitido: "fuera_de_hora" } });
  assert.equal(sb.llamadas.length, 0, "fuera de hora no lee la base de datos");
  const sinMig = async () => ({ ok: false, status: 404, text: async () => '{"code":"PGRST202"}' });
  assert.deepEqual(await ejecutarAvisoFinde({ env: ENV, ahora: JUEVES, fetchImpl: sinMig, enviar, spots: SPOTS }), { status: 200, cuerpo: { omitido: "migracion_pendiente" } });
});

test("avisar-finde: reserva, envía el email (HTML + texto + List-Unsubscribe) y cuenta", async () => {
  const sb = supabaseFalso({ candidatos: [persona("u1"), persona("u2", { premium: false, spot_gratis: "bakio", idioma: "pt" }), persona("u3", { spots: [] })] });
  const enviados = [];
  const enviar = async (env, m) => { enviados.push(m); return { ok: true }; };
  const datos = cargador();
  const r = await ejecutarAvisoFinde({ env: ENV, ahora: JUEVES, fetchImpl: sb.fetchImpl, enviar, cargar: datos, spots: SPOTS });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.deepEqual({ ...r.cuerpo, semanas: undefined }, { semanas: undefined, candidatos: 3, sin_spot: 1, pendientes: 2, lote: 2, emails: 2, notificaciones: 0, ya_avisados: 0, sin_prevision: 0, fallos: 0, restantes: 0 });
  assert.deepEqual(r.cuerpo.semanas, ["2027-01-09"]);
  assert.deepEqual(sb.llamadas.filter((l) => l.nombre === "reservar_finde").map((l) => l.args), [{ p_user_id: "u1", p_semana: "2027-01-09" }, { p_user_id: "u2", p_semana: "2027-01-09" }]);
  assert.equal(enviados[0].subject, "🌊 El mar de tu finde en Sopelana");
  assert.ok(enviados[0].html && enviados[0].text);
  assert.match(enviados[0].headers["List-Unsubscribe"], /baja-finde\?t=/);
  assert.doesNotMatch(enviados[0].html, /Con Premium ves/, "u1 tiene Premium");
  assert.equal(enviados[1].subject, "🌊 O mar do seu fim de semana em Bakio");
  assert.match(enviados[1].html, /Com o Premium/);
  // Una consulta de mar y una de atmósfera por spot.
  assert.equal(datos.pedidas.length, 4);
  // La respuesta no lleva emails.
  assert.doesNotMatch(JSON.stringify(r.cuerpo), /@/);
});

test("avisar-finde: si Resend falla se anula la reserva; ya avisado no repite; lotes y límite", async () => {
  const sb = supabaseFalso({ candidatos: [persona("u1"), persona("u2")], reservas: { u2: null } });
  const r = await ejecutarAvisoFinde({ env: ENV, ahora: JUEVES, fetchImpl: sb.fetchImpl, enviar: async () => ({ ok: false, error: "Resend 500" }), cargar: cargador(), spots: SPOTS });
  assert.equal(r.status, 502);
  assert.equal(r.cuerpo.fallos, 1);
  assert.equal(r.cuerpo.ya_avisados, 1);
  assert.deepEqual(sb.llamadas.filter((l) => l.nombre === "anular_reserva_finde").map((l) => l.args.p_user_id), ["u1"]);

  const muchos = Array.from({ length: LOTE + 3 }, (_, i) => persona(`m${i}`));
  const sb2 = supabaseFalso({ candidatos: muchos });
  const r2 = await ejecutarAvisoFinde({ env: ENV, ahora: JUEVES, fetchImpl: sb2.fetchImpl, enviar: async () => ({ ok: true }), cargar: cargador(), spots: SPOTS });
  assert.equal(r2.cuerpo.lote, LOTE);
  assert.equal(r2.cuerpo.restantes, 3);

  const demasiados = Array.from({ length: LIMITE + 1 }, (_, i) => persona(`d${i}`));
  const sb3 = supabaseFalso({ candidatos: demasiados });
  const r3 = await ejecutarAvisoFinde({ env: ENV, ahora: JUEVES, fetchImpl: sb3.fetchImpl, enviar: async () => assert.fail("no"), cargar: cargador(), spots: SPOTS });
  assert.equal(r3.status, 502);
  assert.equal(sb3.llamadas.filter((l) => l.nombre === "reservar_finde").length, 0);
});

test("avisar-finde: solo a la hora de SU spot; push solo con PUSH_ACTIVO y dispositivos", async () => {
  // A las 20:30 UTC del jueves en Lisboa son las 20:30 (dentro) y en Madrid las 21:30 (fuera).
  const sb = supabaseFalso({ candidatos: [persona("es1"), persona("pt1", { spots: ["nazare"] })] });
  const enviados = [];
  const r = await ejecutarAvisoFinde({ env: ENV, ahora: Date.UTC(2027, 0, 7, 20, 30), fetchImpl: sb.fetchImpl, enviar: async (e, m) => { enviados.push(m); return { ok: true }; }, cargar: cargador(), spots: SPOTS.map((s) => (s.slug === "nazare" ? { ...s, zona: "Europe/Lisbon" } : s)) });
  assert.equal(r.cuerpo.emails, 1);
  assert.match(enviados[0].subject, /Nazaré/);

  // Solo push, con PUSH_ACTIVO apagado: no hay canal y no se reserva.
  const soloPush = persona("p1", { finde_email: false, finde_push: true, dispositivos: 1 });
  const sb2 = supabaseFalso({ candidatos: [soloPush] });
  const r2 = await ejecutarAvisoFinde({ env: ENV, ahora: JUEVES, fetchImpl: sb2.fetchImpl, enviar: async () => assert.fail("no"), cargar: cargador(), spots: SPOTS });
  assert.equal(r2.cuerpo.pendientes, 0);

  // Con PUSH_ACTIVO y claves: notificación por cada dispositivo.
  const claves = await clavesPrueba();
  const pushes = [];
  const enviarPush = async (env, rpc, id, m) => { pushes.push({ id, m }); return { dispositivos: 1, ok: 1, caducadas: 0, fallos: 0 }; };
  const sb3 = supabaseFalso({ candidatos: [soloPush] });
  const r3 = await ejecutarAvisoFinde({ env: { ...ENV, PUSH_ACTIVO: "true", ...claves }, ahora: JUEVES, fetchImpl: sb3.fetchImpl, enviar: async () => assert.fail("solo push"), enviarPush, cargar: cargador(), spots: SPOTS });
  assert.equal(r3.cuerpo.notificaciones, 1, JSON.stringify(r3.cuerpo));
  assert.equal(pushes[0].m.titulo, "🌊 Tu finde en Sopelana");
});

test("prueba del finde: un email a la dirección dada, sin token ni base de datos", async () => {
  const enviados = [];
  const r = await ejecutarPruebaFinde({ env: {}, prueba: { email: "mikel@example.com", spot: "sopelana", idioma: "es", premium: false }, ahora: Date.UTC(2027, 0, 5, 10), enviar: async (e, m) => { enviados.push(m); return { ok: true }; }, cargar: cargador(), spots: SPOTS });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.semana, "2027-01-09");
  assert.match(enviados[0].subject, /^\[Prueba\] 🌊 El mar de tu finde en Sopelana/);
  assert.equal(enviados[0].headers, undefined);
  assert.equal((await ejecutarPruebaFinde({ env: {}, prueba: { email: "x", spot: "sopelana" }, cargar: cargador(), spots: SPOTS })).status, 400);
  assert.equal((await ejecutarPruebaFinde({ env: {}, prueba: { email: "a@b.es", spot: "nada" }, cargar: cargador(), spots: SPOTS })).status, 400);
});

test("baja-finde: solo con un token válido llama a baja_finde", async () => {
  const llamadas = [];
  const fetchImpl = async (url, init) => { llamadas.push(JSON.parse(init.body)); return { ok: true, json: async () => true }; };
  assert.equal(await darDeBajaFinde({ SUPABASE_SERVICE_ROLE_KEY: "k" }, "no-es-token", fetchImpl), false);
  assert.equal(await darDeBajaFinde({ SUPABASE_SERVICE_ROLE_KEY: "k" }, TOKEN, fetchImpl), true);
  assert.deepEqual(llamadas, [{ p_token: TOKEN }]);
  assert.match(F.paginaBajaFinde(true, "en"), /will not send you the weekend email/);
});

// --- Aviso de mar bueno con notificación ------------------------------------

test("avisar-mar-bueno: quien lo quiere solo por notificación la recibe sin email", async () => {
  const claves = await clavesPrueba();
  const prevision = { spots: [{ slug: "sopelana", nombre: "Sopelana", zona: ZONA, bloques: [9, 12, 15].map((h) => ({ horaISO: `2027-01-08T${String(h).padStart(2, "0")}:00`, altura: [0.3, 0.4], viento: 6, periodo: 8 })) }] };
  const llamadas = [];
  const fetchImpl = async (url, init = {}) => {
    const nombre = String(url).split("/rpc/")[1];
    llamadas.push(nombre);
    const ok = (b) => ({ ok: true, status: 200, json: async () => b, text: async () => "" });
    if (nombre === "usuarios_aviso_mar_bueno_pendientes") return ok([{ id: "p1", email: null, idioma: "es", token: TOKEN, spots: ["sopelana"], por_email: false, por_push: true }]);
    if (nombre === "reservar_aviso_mar_bueno") return ok("2027-01-07T17:43:00Z");
    return ok(null);
  };
  const pushes = [];
  const r = await ejecutarAvisoMarBueno({
    env: { AVISO_MAR_BUENO_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r", PUSH_ACTIVO: "true", ...claves },
    ahora: Date.UTC(2027, 0, 7, 17, 43), fetchImpl, leerPrevision: async () => prevision,
    enviar: async () => assert.fail("sin email"), enviarPush: async (env, rpc, id, m) => { pushes.push(m); return { ok: 1 }; },
  });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.enviados, 1);
  assert.equal(pushes[0].titulo, "🌊 Mar bueno en Sopelana");
  // Sin PUSH_ACTIVO, esa persona no tiene canal: ni se reserva.
  llamadas.length = 0;
  const r2 = await ejecutarAvisoMarBueno({ env: { AVISO_MAR_BUENO_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r" }, fetchImpl, leerPrevision: async () => prevision, enviar: async () => assert.fail("no") });
  assert.equal(r2.cuerpo.con_mar_bueno ?? 0, 0);
  assert.ok(!llamadas.includes("reservar_aviso_mar_bueno"));
});

// --- Web Push ------------------------------------------------------------------

async function clavesPrueba() {
  const par = await crypto.webcrypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pub = new Uint8Array(await crypto.webcrypto.subtle.exportKey("raw", par.publicKey));
  const { d } = await crypto.webcrypto.subtle.exportKey("jwk", par.privateKey);
  return { VAPID_PUBLIC_KEY: Buffer.from(pub).toString("base64url"), VAPID_PRIVATE_KEY: d };
}

// Descifrado de RFC 8291 escrito aparte con node:crypto (no con web-push.js).
function descifrar(cuerpo, uaEcdh, authSecret) {
  const b = Buffer.from(cuerpo);
  const salt = b.subarray(0, 16), idlen = b[20], asPub = b.subarray(21, 21 + idlen), ct = b.subarray(21 + idlen);
  const ecdh = uaEcdh.computeSecret(asPub);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), uaEcdh.getPublicKey(), asPub]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", ecdh, authSecret, info, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plano = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(plano.at(-1), 2, "delimitador de último registro");
  return plano.subarray(0, plano.length - 1).toString("utf8");
}

test("web-push: cifrado aes128gcm que descifra el navegador y JWT de VAPID válido", async () => {
  const ua = crypto.createECDH("prime256v1");
  ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") };
  const cifrado = await WP.cifrar(JSON.stringify({ titulo: "Hola ñ 🌊" }), sub);
  assert.equal(cifrado.subarray(16, 20).join(","), "0,0,16,0", "rs = 4096");
  assert.deepEqual(JSON.parse(descifrar(cifrado, ua, auth)), { titulo: "Hola ñ 🌊" });

  const env = { PUSH_ACTIVO: "true", ...(await clavesPrueba()) };
  const claves = WP.clavesVapid(env);
  const jwt = await WP.jwtVapid(sub.endpoint, claves, Date.UTC(2027, 0, 7));
  const [h, p, s] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(p, "base64url")), { aud: "https://fcm.googleapis.com", exp: Date.UTC(2027, 0, 7) / 1000 + 12 * 3600, sub: "mailto:avisos@costaviva.org" });
  const pub = WP.deB64url(env.VAPID_PUBLIC_KEY);
  const clave = crypto.createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: Buffer.from(pub.slice(1, 33)).toString("base64url"), y: Buffer.from(pub.slice(33)).toString("base64url") } });
  assert.ok(crypto.verify("sha256", Buffer.from(`${h}.${p}`), { key: clave, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));

  // Envío: cabeceras de Web Push; 410 = caducada; apagado = nada.
  const peticiones = [];
  const fetchImpl = async (url, init) => { peticiones.push({ url, init }); return { ok: true, status: 201 }; };
  assert.deepEqual(await WP.enviarPush(env, sub, { titulo: "x" }, { fetchImpl }), { ok: true, status: 201 });
  assert.equal(peticiones[0].init.headers["Content-Encoding"], "aes128gcm");
  assert.match(peticiones[0].init.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  assert.equal(peticiones[0].init.headers.TTL, String(12 * 3600));
  assert.deepEqual(await WP.enviarPush(env, sub, {}, { fetchImpl: async () => ({ ok: false, status: 410 }) }), { ok: false, status: 410, caducada: true });
  assert.deepEqual(await WP.enviarPush({ ...env, PUSH_ACTIVO: "false" }, sub, {}, { fetchImpl: async () => assert.fail("no") }), { ok: false, error: "apagado" });
  assert.equal((await WP.enviarPush(env, { ...sub, endpoint: "https://malo.example/x" }, {}, { fetchImpl: async () => assert.fail("no") })).caducada, true, "solo servicios conocidos");
  assert.equal((await WP.enviarPush(env, sub, { t: "x".repeat(4000) }, { fetchImpl })).error, "mensaje demasiado largo");
});

test("web-push: sin claves o con PUSH_ACTIVO apagado no hay push ni clave pública", async () => {
  const claves = await clavesPrueba();
  assert.equal(WP.pushListo({}), false);
  assert.equal(WP.pushListo({ PUSH_ACTIVO: "true" }), false, "sin claves");
  assert.equal(WP.pushListo({ PUSH_ACTIVO: "true", VAPID_PUBLIC_KEY: "corta", VAPID_PRIVATE_KEY: "x" }), false);
  assert.equal(WP.pushListo({ ...claves }), false, "con claves pero apagado");
  assert.equal(WP.pushListo({ PUSH_ACTIVO: "true", ...claves }), true);
  assert.deepEqual(respuestaClave({}), { activo: false, motivo: "interruptor" });
  assert.deepEqual(respuestaClave({ PUSH_ACTIVO: "true" }), { activo: false, motivo: "publica_falta" });
  assert.deepEqual(respuestaClave({ PUSH_ACTIVO: "true", VAPID_PUBLIC_KEY: "abc", VAPID_PRIVATE_KEY: claves.VAPID_PRIVATE_KEY }), { activo: false, motivo: "publica_formato" });
  assert.deepEqual(respuestaClave({ PUSH_ACTIVO: "true", VAPID_PUBLIC_KEY: claves.VAPID_PUBLIC_KEY }), { activo: false, motivo: "privada_falta" });
  assert.deepEqual(respuestaClave({ PUSH_ACTIVO: "true", VAPID_PUBLIC_KEY: claves.VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: "abc" }), { activo: false, motivo: "privada_formato" });
  // Espacios o saltos de línea pegados en el panel de Cloudflare: se quitan.
  assert.deepEqual(respuestaClave({ PUSH_ACTIVO: "true\n", VAPID_PUBLIC_KEY: ` ${claves.VAPID_PUBLIC_KEY}\n`, VAPID_PRIVATE_KEY: `${claves.VAPID_PRIVATE_KEY} ` }), { activo: true, clave: claves.VAPID_PUBLIC_KEY });
  for (const m of ["publica_formato", "privada_formato"]) assert.doesNotMatch(JSON.stringify(respuestaClave({ PUSH_ACTIVO: "true", VAPID_PUBLIC_KEY: m === "publica_formato" ? "abc" : claves.VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: claves.VAPID_PRIVATE_KEY })), new RegExp(claves.VAPID_PRIVATE_KEY));
  assert.deepEqual(respuestaClave({ PUSH_ACTIVO: "true", ...claves }), { activo: true, clave: claves.VAPID_PUBLIC_KEY });
  assert.doesNotMatch(JSON.stringify(respuestaClave({ PUSH_ACTIVO: "true", ...claves })), new RegExp(claves.VAPID_PRIVATE_KEY));
  // Envío a una persona: apunta cada resultado y cuenta las caducadas.
  const rpcs = [];
  const rpc = async (n, a) => { rpcs.push([n, a]); return { ok: true, status: 200, json: async () => [{ endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: "x", auth: "y" }] }; };
  const r = await WP.enviarPushAUsuario({ PUSH_ACTIVO: "true", ...claves }, rpc, "u1", { titulo: "t" });
  assert.equal(r.dispositivos, 1);
  assert.equal(r.fallos, 1, "p256dh no válido: fallo, no se borra");
  assert.deepEqual(rpcs.at(-1), ["resultado_push", { p_endpoint: "https://fcm.googleapis.com/fcm/send/1", p_ok: false, p_caducada: false }]);
});

// --- Cliente -------------------------------------------------------------------

test("avisos-movil: plataforma, iPhone sin instalar y soporte del navegador", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1";
  const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15";
  const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36";
  assert.equal(plataformaDe(IPHONE), "ios");
  assert.equal(plataformaDe(IPAD, 5), "ios", "iPadOS se presenta como Mac");
  assert.equal(plataformaDe(IPAD, 0), "escritorio");
  assert.equal(plataformaDe(ANDROID), "android");
  const win = (ua, { standalone = false, soporte = true, permiso = "default" } = {}) => ({
    navigator: { userAgent: ua, maxTouchPoints: 5, standalone, ...(soporte ? { serviceWorker: {} } : {}) },
    matchMedia: () => ({ matches: standalone }),
    ...(soporte ? { PushManager: function () {}, Notification: { permission: permiso } } : {}),
  });
  assert.equal(estadoPush(win(IPHONE, { soporte: false })), "ios_instalar");
  assert.equal(estadoPush(win(IPHONE, { standalone: true })), "disponible");
  assert.equal(estadoPush(win(ANDROID)), "disponible");
  assert.equal(estadoPush(win(ANDROID, { permiso: "denied" })), "denegado");
  assert.equal(estadoPush(win(ANDROID, { soporte: false })), "sin_soporte");
  assert.deepEqual([...claveABytes("BAEC")], [4, 1, 2]);
  // El permiso solo se pide en activarPush (desde un clic), nunca al cargar.
  const js = leer("assets/js/avisos-movil.js");
  assert.equal(js.match(/requestPermission\(/g).length, 1);
  assert.match(js.slice(js.indexOf("export async function activarPush")), /requestPermission/);
});

// --- Piezas del despliegue --------------------------------------------------

test("rutas, workflow, service worker, migración y RLS", () => {
  for (const r of ["/avisar-finde", "/baja-finde", "/push-clave"]) assert.ok(esRutaPermitida(r), r);
  const wf = leer(".github/workflows/notificar-altas.yml");
  assert.match(wf, /llamar avisar-finde/);
  assert.match(leer(".github/workflows/email-finde-prueba.yml"), /workflow_dispatch/);
  assert.doesNotMatch(leer(".github/workflows/email-finde-prueba.yml"), /schedule:/);
  const sw = leer("sw.js");
  assert.match(sw, /addEventListener\("push"/);
  assert.match(sw, /addEventListener\("notificationclick"/);
  const sql = leer("supabase/migrations/20261224180000_finde_y_push.sql");
  assert.match(sql, /alter table public\.push_suscripciones enable row level security/);
  assert.match(sql, /revoke all on public\.push_suscripciones from anon, authenticated/);
  assert.doesNotMatch(sql, /for (insert|update|all) to/, "sin policies de escritura: solo la RPC");
  assert.match(sql, /finde_email boolean not null default false/);
  assert.match(sql, /finde_push boolean not null default false/);
  assert.match(sql, /aviso_mar_bueno_push boolean not null default false/);
  for (const f of ["usuarios_finde_pendientes", "reservar_finde", "anular_reserva_finde", "baja_finde", "push_suscripciones_de", "resultado_push"]) {
    assert.match(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to service_role`), f);
  }
  assert.match(leer(".github/scripts/pruebas-rls/config.sql"), /'public\.push_suscripciones', 'la dirección/);
  const base = JSON.parse(leer("supabase/baseline-seguridad.json"));
  assert.deepEqual(base.tablas.find((t) => t.tablename === "push_suscripciones").policies.map((p) => p.cmd).sort(), ["d", "r"]);
  // Las claves VAPID, nunca en el repo.
  for (const f of ["functions/_lib/web-push.js", "functions/push-clave.js", "suscripcion.html", "CLAUDE.md"]) {
    assert.doesNotMatch(leer(f), /VAPID_PRIVATE_KEY\s*[:=]\s*["']?[A-Za-z0-9_-]{40,}/, f);
  }
});
