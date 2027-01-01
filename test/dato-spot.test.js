// test/dato-spot.test.js — «El dato de tu spot» (2026-12-25, CLAUDE.md «El
// dato de tu spot»): a quién, qué spot y en qué orden, la frase cuando el
// spot lo elegimos nosotros, tono en positivo, utm, marca e idempotencia,
// interruptor apagado, guarda de volumen y ningún email en el log. Sin red:
// todo inventado (test/datos-dato-spot.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "../functions/_lib/dato-spot.js";
import { ejecutarDatoSpot, LIMITE_CRON, LIMITE_UNICO, LOTE_UNICO, enHoraDeEnvio } from "../functions/dato-spot-envio-unico.js";
import { onRequestPost as avisarFinPrueba } from "../functions/avisar-fin-prueba.js";
import { etiquetarEnlaces } from "../functions/_lib/utm.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { SPOTS_ES } from "../functions/prevision.js";
import { datosEspeciesDePais } from "../functions/_lib/regiones-activas.js";
import { AHORA, ESPECIES, PREVISION, cargador, meteo, spot } from "./datos-dato-spot.mjs";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const DIA = 864e5;
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const DATOS = datosEspeciesDePais(ESPECIES, "es");

// Resumen y email de un spot con los datos inventados.
function resumen(slug, { idioma = "es", especie = null, s = spot(slug) } = {}) {
  const q = D.consultasDato(s);
  return D.resumenDato({ spot: s, marino: meteo(q.marine), tiempo: meteo(q.forecast), especiesDatos: DATOS, especie, dias: D.diasResumen(s, AHORA), idioma });
}

// ---------------------------------------------------------------------------
// Qué spot

test("spot: favorito > propio > campaña > región, y nunca uno de fuera de España y Portugal", () => {
  const base = { spots: SPOTS_ES, spotsPrev: PREVISION.spots, ahora: new Date(AHORA) };
  const propio = { id: uid(900), nombre: "Punta Galea", tipo: "costa", lat: 43.375, lon: -3.035 };
  const c = { idioma: "es", base_lat: 39.6, base_lon: -9.07, campana: "reel-lubina-costa-vasca" };
  // 1. favorito fijo
  let e = D.elegirSpotDato({ ...base, c, favoritos: [{ spot_slug: "mundaka" }], propios: [propio] });
  assert.deepEqual([e.origen, e.spot.slug], ["favorito", "mundaka"]);
  // 1b. favorito propio (spot_usuario_id)
  e = D.elegirSpotDato({ ...base, c, favoritos: [{ spot_usuario_id: propio.id }], propios: [propio] });
  assert.deepEqual([e.origen, e.spot.nombre, e.spot.propio], ["favorito", "Punta Galea", true]);
  // 1c. un favorito que no es de la lista (NZ) no cuenta: pasa al siguiente
  e = D.elegirSpotDato({ ...base, c, favoritos: [{ spot_slug: "nz-piha" }], propios: [propio] });
  assert.equal(e.origen, "propio");
  // 2. spot propio (solo de costa y en España/Portugal)
  e = D.elegirSpotDato({ ...base, c, propios: [{ ...propio, tipo: "embarcacion" }, { ...propio, id: uid(901), lat: -36.9, lon: 174.5 }] });
  assert.equal(e.origen, "campana", "barco y NZ no valen");
  // 3. campaña del alta: el spot con mejor mar ahora de la Costa vasca, con la especie del reel
  assert.deepEqual([e.spot.slug, e.zona.nombre, e.especie], ["getxo", "Costa vasca", "lubina"]);
  // 4. región de la base (Nazaré → Portugal, mejor mar en Nazaré)
  e = D.elegirSpotDato({ ...base, c: { ...c, campana: "bio" } });
  assert.deepEqual([e.origen, e.spot.slug, e.zona.slug], ["region", "nazare", "portugal"]);
  // 4b. sin base: la del idioma (es → Costa vasca, pt → Portugal); en inglés, ninguna
  assert.equal(D.elegirSpotDato({ ...base, c: { idioma: "es" } }).zona.nombre, "Costa vasca");
  assert.equal(D.elegirSpotDato({ ...base, c: { idioma: "pt" } }).zona.slug, "portugal");
  assert.equal(D.elegirSpotDato({ ...base, c: { idioma: "en" } }), null);
  // 4c. base en Nueva Zelanda: nada que adivinar
  assert.equal(D.elegirSpotDato({ ...base, c: { idioma: "en", base_lat: -36.8, base_lon: 174.7 } }), null);
});

test("campaña: reel-<especie>-<zona>, reel-<zona> y lo demás nada", () => {
  assert.deepEqual([D.zonaDeCampana("reel-lubina-costa-vasca").zona.slug, D.zonaDeCampana("reel-lubina-costa-vasca").especie], ["pais-vasco", "lubina"]);
  assert.deepEqual([D.zonaDeCampana("reel-costa-brava").zona.slug, D.zonaDeCampana("reel-costa-brava").especie], ["costa-brava", null]);
  assert.equal(D.zonaDeCampana("reel-sargo-rias-baixas").zona.slug, "galicia");
  for (const x of ["reel-sargo", "bio", "", null, "reel-lubina-mar-vasco", "REEL-<x>"]) assert.equal(D.zonaDeCampana(x), null, String(x));
});

// ---------------------------------------------------------------------------
// El resumen y el email

test("resumen: 3 días con la mejor hora (mar ≥ 50), pesca, mar, ola, viento y mareas; los números de la app", () => {
  const r = resumen("getxo");
  assert.deepEqual(r.dias.map((d) => d.fecha), ["2026-12-26", "2026-12-27", "2026-12-28"]);
  for (const d of r.dias.slice(0, 2)) {
    assert.match(d.mejor.hora, /^\d\d:00$/);
    assert.ok(d.mejor.mar >= 50 && Number.isInteger(d.mejor.pesca) && d.mejor.pesca <= 100);
    assert.ok(Number.isFinite(d.mejor.ola) && Number.isFinite(d.mejor.viento));
    assert.ok(d.mareas.length >= 3 && d.mareas.every((m) => /^\d\d:\d\d$/.test(m.hora)));
  }
  assert.equal(r.dias[2].mejor, null, "el lunes no hay ninguna hora con el mar ≥ 50");
  assert.equal(r.mejorDia, "2026-12-27");
  assert.ok(r.motivos.length >= 1 && r.motivos.length <= 2, "motivos ▲ de /hoy-especie");
  // Las mareas de un día son de ese día (nada de «bajamar 23:38» del anterior).
  const horasSab = r.dias[0].mareas.map((m) => m.hora);
  assert.deepEqual(horasSab, [...horasSab].sort());
  // La especie del reel, si está de temporada.
  assert.equal(resumen("getxo", { especie: "lubina" }).especie, "lubina");
});

test("email: asunto con el lugar, la especie y el día; botón a la ficha; fecha de fin con el plan gratis", () => {
  const r = resumen("getxo");
  const e = D.emailDatoSpot(r, { eleccion: { origen: "favorito" }, idioma: "es", fin: AHORA + 3 * DIA, conSpotGratis: true });
  assert.match(e.asunto, /^Este finde en Getxo: buen día para pescar [a-záéíóúñ ]+ el domingo$/);
  assert.match(e.texto, /^Tu spot: Getxo \(Ereaga\)$/m);
  assert.match(e.texto, /Ver mi spot en la app: https:\/\/costaviva\.org\/\?spot=getxo/);
  assert.match(e.texto, /Tu prueba termina el 28 de diciembre\. Después sigues con tu cuenta gratuita, con el diario, los grupos y el índice de pesca de un spot para siempre, o con Premium tienes todos los spots, 7 días y las webcams\./);
  assert.match(e.texto, /https:\/\/costaviva\.org\/suscripcion/);
  assert.match(e.texto, /Mareas: Pleamar \d\d:\d\d/);
  assert.match(e.texto, /— Costaviva\nhttps:\/\/costaviva\.org$/);
  assert.match(e.html, /Ver mi spot en la app<\/a>/);
  // Sin el spot gratis encendido, el plan gratis de hoy.
  const sin = D.emailDatoSpot(r, { eleccion: { origen: "favorito" }, idioma: "es", fin: AHORA + 3 * DIA, conSpotGratis: false });
  assert.match(sin.texto, /sigues con tu cuenta gratuita, con el mapa, las mareas y las condiciones básicas/);
  // Spot propio: a /tabla.
  const propio = resumen("x", { s: { slug: `u-${uid(9)}`, nombre: "Punta Galea", lat: 43.375, lon: -3.035, propio: true } });
  assert.equal(D.enlaceApp(propio), "https://costaviva.org/tabla");
  // Inglés y portugués.
  const en = D.emailDatoSpot(resumen("getxo", { idioma: "en" }), { eleccion: { origen: "favorito" }, idioma: "en", fin: AHORA + 3 * DIA });
  assert.match(en.asunto, /^Getxo this weekend: a good day for [a-z ]+ on Sunday$/);
  assert.match(en.texto, /Your trial ends on 28 December\./);
  assert.match(D.emailDatoSpot(resumen("nazare", { idioma: "pt" }), { eleccion: { origen: "favorito" }, idioma: "pt", fin: AHORA }).texto, /O seu pesqueiro: Nazaré/);
});

test("spot adivinado: «Spot con mejor mar en <zona>», nunca «tu spot» (es/en/pt)", () => {
  const zona = { nombre: "Costa vasca" };
  for (const origen of ["campana", "region"]) {
    for (const [l, frase, tuyo] of [["es", "Spot con mejor mar en Costa vasca", /tu spot|mi spot/i], ["en", "Spot with the best sea in Costa vasca", /your spot|my spot/i], ["pt", "Pesqueiro com melhor mar em Costa vasca", /seu pesqueiro|meu pesqueiro/i]]) {
      const e = D.emailDatoSpot(resumen("getxo", { idioma: l }), { eleccion: { origen, zona }, idioma: l, fin: AHORA + 3 * DIA });
      assert.ok(e.texto.includes(frase) && e.html.includes(frase), `${l} ${origen}`);
      assert.doesNotMatch(`${e.asunto}\n${e.texto}\n${e.html}`, tuyo, `${l} ${origen}`);
    }
  }
  const fav = D.emailDatoSpot(resumen("getxo"), { eleccion: { origen: "propio" }, idioma: "es" });
  assert.match(fav.texto, /Tu spot/);
});

test("tono: solo en positivo, sin urgencia ni cuenta atrás (es/en/pt, con y sin pesca)", () => {
  const NEGATIVO = /pierdes|perderás|se acaba|caduca|último día|últimos días|date prisa|no te quedes|urgente|cuenta atrás|solo quedan|no salgas|no hace falta|you lose|you'll lose|expires|hurry|last chance|only \w+ left|stay ashore|don't miss|perde|expira|apresse|não perca|última oportunidade|\bmal[oa]\b|\bbad\b|\bmau\b|No quiero|Ahora no|not valid|no es válido/i;
  for (const l of ["es", "en", "pt"]) {
    for (const gratis of [true, false]) {
      for (const origen of ["favorito", "region"]) {
        const e = D.emailDatoSpot(resumen("getxo", { idioma: l }), { eleccion: { origen, zona: { nombre: "Costa vasca" } }, idioma: l, fin: AHORA + 2 * DIA, conSpotGratis: gratis });
        for (const t of [e.asunto, e.texto, e.html]) assert.doesNotMatch(t, NEGATIVO, `${l}: ${(t.match(NEGATIVO) || [])[0]}`);
      }
    }
    // Sin pesca (nada de especies): el asunto sigue en positivo.
    const sinPesca = D.resumenDato({ spot: spot("getxo"), marino: meteo(D.consultasDato(spot("getxo")).marine), tiempo: meteo(D.consultasDato(spot("getxo")).forecast), especiesDatos: { ...DATOS, especies: [] }, dias: D.diasResumen(spot("getxo"), AHORA), idioma: l });
    const e = D.emailDatoSpot(sinPesca, { eleccion: { origen: "favorito" }, idioma: l, fin: AHORA });
    assert.match(e.asunto, /Getxo/);
    assert.doesNotMatch(e.texto, NEGATIVO);
  }
});

test("utm: todos los enlaces a costaviva.org salen con utm_campaign=dato-spot-prueba", () => {
  const e = D.emailDatoSpot(resumen("getxo"), { eleccion: { origen: "favorito" }, idioma: "es", fin: AHORA + 3 * DIA });
  const html = etiquetarEnlaces(e.html, D.CAMPANA, { html: true });
  const hrefs = [...html.matchAll(/href="(https:\/\/costaviva\.org[^"]*)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length >= 3, "botón, planes y pie");
  for (const h of hrefs) assert.match(h, /utm_source=email&amp;utm_medium=email&amp;utm_campaign=dato-spot-prueba/, h);
  assert.ok(hrefs.some((h) => h.startsWith("https://costaviva.org/?spot=getxo&amp;utm_")));
  assert.ok(hrefs.some((h) => h.startsWith("https://costaviva.org/suscripcion?utm_")));
  const texto = etiquetarEnlaces(e.texto, D.CAMPANA);
  for (const m of texto.matchAll(/https:\/\/costaviva\.org\S*/g)) assert.match(m[0], /utm_campaign=dato-spot-prueba/);
});

// ---------------------------------------------------------------------------
// A quién

function usuario(n, { dias = 12.5, idioma = "es", confirmado = true, app = {}, email = null } = {}) {
  return {
    u: { id: uid(n), email: email || `persona${n}@ejemplo.invalid`, email_confirmed_at: confirmado ? "2026-12-12T10:00:00Z" : null, user_metadata: { idioma }, app_metadata: app },
    p: { id: uid(n), creado_en: new Date(AHORA - dias * DIA).toISOString(), aprobado: true, base_lat: null, base_lon: null },
  };
}

test("candidatos: en la prueba, email confirmado, sin suscripción, fuera del admin, y una sola vez", () => {
  const xs = [
    usuario(1), usuario(2, { confirmado: false }), usuario(3, { app: { [D.MARCA]: "2026-12-24T10:00:00Z" } }), usuario(4),
    usuario(5, { dias: 10 }), usuario(6, { dias: 15 }), usuario(7, { email: "admin+prueba@costaviva.invalid" }), usuario(8), usuario(9), usuario(10),
  ];
  const perfiles = xs.map((x) => x.p);
  perfiles[7] = { ...perfiles[7], desactivado_en: "2026-12-24T00:00:00Z" };
  perfiles[8] = { ...perfiles[8], consejos_prueba_baja_en: "2026-12-20T00:00:00Z" };
  const suscripciones = [{ user_id: uid(4), estado: "canceled" }, { user_id: uid(1), estado: "incomplete" }];
  const ids = (modo, extra = {}) => D.elegirCandidatos({ usuarios: xs.map((x) => x.u), perfiles, suscripciones, ahora: AHORA, modo, ...extra }).map((c) => c.id);
  assert.deepEqual(ids("cron"), [uid(1), uid(10)], "día 12-14, confirmado, sin marca, sin suscriptor ni ex, sin admin, sin baja");
  assert.deepEqual(ids("cron", { invitados: [uid(10)] }), [uid(1)], "invitación del 100 %: fuera del ciclo");
  assert.deepEqual(ids("cron", { permanentes: ["PERSONA1@ejemplo.invalid"] }), [uid(10)], "acceso permanente: fuera del ciclo");
  assert.deepEqual(ids("unico"), [uid(1), uid(10), uid(5)], "envío único: las que acaban en ≤ 10 días");
  // El fin prometido por el recordatorio manda.
  perfiles[0] = { ...perfiles[0], desactivar_previsto_en: new Date(AHORA - 1000).toISOString() };
  assert.deepEqual(ids("cron"), [uid(10)]);
});

// ---------------------------------------------------------------------------
// La red, con un Supabase y un Resend de mentira

function supabaseFalso(xs, { fueraDeCiclo = [], favoritos = [], origenes = [], marcarFalla = false } = {}) {
  const usuarios = new Map(xs.map((x) => [x.u.id, structuredClone(x.u)]));
  const llamadas = [];
  const ok = (b, status = 200) => ({ ok: status < 300, status, json: async () => b, text: async () => JSON.stringify(b) });
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const metodo = init.method || "GET";
    llamadas.push(`${metodo} ${u.pathname}`);
    if (u.pathname === "/auth/v1/admin/users") return ok({ users: [...usuarios.values()] });
    const m = u.pathname.match(/^\/auth\/v1\/admin\/users\/(.+)$/);
    if (m) {
      const x = usuarios.get(m[1]);
      if (metodo === "PUT") {
        if (marcarFalla) return ok({}, 500);
        x.app_metadata = { ...x.app_metadata, ...JSON.parse(init.body).app_metadata };
      }
      return ok(x);
    }
    const tabla = u.pathname.replace("/rest/v1/", "");
    if (tabla === "perfiles") return ok(xs.map((x) => x.p));
    if (tabla === "rpc/fin_prueba_fuera_de_ciclo") return ok(fueraDeCiclo.includes(JSON.parse(init.body).p_user_id));
    if (tabla === "spots_favoritos") return ok(favoritos);
    if (tabla === "origen_altas") return ok(origenes);
    if (["suscripciones", "accesos_permanentes", "invitaciones", "spots_usuario"].includes(tabla)) return ok([]);
    throw new Error(`no esperado: ${metodo} ${u.pathname}`);
  };
  return { fetchImpl, llamadas, usuarios };
}
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r", CRON_SECRET: "s" };
function resendFalso(ok = true) {
  const enviados = [];
  return { enviados, enviar: async (env, m) => { enviados.push(m); return ok ? { ok: true } : { ok: false, error: "resend 422" }; } };
}
const correr = (modo, sb, rs, extra = {}) => ejecutarDatoSpot({ env: ENV, modo, ahora: AHORA, fetchImpl: sb.fetchImpl, cargar: cargador(), enviar: rs.enviar, pausa: async () => {}, ...extra });

test("envío: con la campaña, marca SOLO tras Resend y repetirlo no envía dos veces", async () => {
  const xs = [usuario(1), usuario(2, { idioma: "en" }), usuario(3)];
  xs[1].p.base_lat = 43.39; xs[1].p.base_lon = -2.99; // en inglés pero con base en Bizkaia
  const sb = supabaseFalso(xs, { favoritos: [{ user_id: uid(1), spot_slug: "mundaka" }], origenes: [{ user_id: uid(3), campana: "reel-lubina-costa-vasca" }] });
  const rs = resendFalso();
  const r = await correr("enviar", sb, rs);
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.enviados, 3);
  assert.deepEqual(r.cuerpo.spot, { favorito: 1, propio: 0, campana: 1, region: 1, sin_spot: 0 });
  assert.ok(rs.enviados.every((m) => m.campana === "dato-spot-prueba"));
  assert.match(rs.enviados.find((m) => m.to === xs[0].u.email).subject, /^Este finde en Mundaka/);
  assert.match(rs.enviados.find((m) => m.to === xs[2].u.email).text, /Spot con mejor mar en Costa vasca: Getxo/);
  assert.match(rs.enviados.find((m) => m.to === xs[1].u.email).subject, /this weekend/);
  for (const x of xs) assert.ok(sb.usuarios.get(x.u.id).app_metadata[D.MARCA]);
  // Otra vez (con la lista ya marcada): nada.
  const xs2 = xs.map((x) => ({ ...x, u: sb.usuarios.get(x.u.id) }));
  const sb2 = supabaseFalso(xs2);
  const rs2 = resendFalso();
  const r2 = await correr("enviar", sb2, rs2);
  assert.equal(r2.cuerpo.cuentas, 0);
  assert.equal(rs2.enviados.length, 0);
});

test("envío: si Resend falla no se marca; si ya está marcada al releer, no se envía", async () => {
  const xs = [usuario(1)];
  const sb = supabaseFalso(xs);
  const r = await correr("enviar", sb, resendFalso(false));
  assert.equal(r.status, 502);
  assert.equal(r.cuerpo.fallos, 1);
  assert.ok(!sb.llamadas.some((l) => l.startsWith("PUT")), "sin 2xx de Resend no hay marca");
  // Marcada por otra pasada entre la lista y el envío.
  const sb2 = supabaseFalso(xs);
  const original = sb2.fetchImpl;
  sb2.fetchImpl = async (url, init = {}) => {
    if (/\/admin\/users\/[^?]+$/.test(String(url)) && !init.method) return { ok: true, status: 200, json: async () => ({ app_metadata: { [D.MARCA]: "ya" } }) };
    return original(url, init);
  };
  const rs = resendFalso();
  const r2 = await correr("enviar", sb2, rs);
  assert.equal(r2.cuerpo.ya_enviados, 1);
  assert.equal(rs.enviados.length, 0);
});

test("envío: nunca fuera del ciclo de la prueba (fin_prueba_fuera_de_ciclo)", async () => {
  const xs = [usuario(1), usuario(2)];
  const sb = supabaseFalso(xs, { fueraDeCiclo: [uid(1)] });
  const rs = resendFalso();
  const r = await correr("enviar", sb, rs);
  assert.equal(r.cuerpo.fuera_de_ciclo, 1);
  assert.deepEqual(rs.enviados.map((m) => m.to), [xs[1].u.email]);
  assert.ok(!sb.usuarios.get(uid(1)).app_metadata[D.MARCA]);
});

test("guarda de volumen: por encima del límite no se envía ninguno (cron y envío único)", async () => {
  for (const [modo, limite] of [["cron", LIMITE_CRON], ["enviar", LIMITE_UNICO]]) {
    const xs = Array.from({ length: limite + 1 }, (_, i) => usuario(i + 1));
    const rs = resendFalso();
    const r = await correr(modo, supabaseFalso(xs), rs);
    assert.equal(r.status, 502, modo);
    assert.equal(r.cuerpo.error, "guarda de volumen");
    assert.equal(rs.enviados.length, 0);
  }
  // En el límite, sí, por lotes.
  const xs = Array.from({ length: LOTE_UNICO + 2 }, (_, i) => usuario(i + 1));
  const r = await correr("enviar", supabaseFalso(xs), resendFalso());
  assert.deepEqual([r.cuerpo.enviados, r.cuerpo.restantes], [LOTE_UNICO, 2]);
});

test("contar: solo números, sin enviar ni marcar", async () => {
  const xs = [usuario(1), usuario(2, { idioma: "en" })];
  const sb = supabaseFalso(xs);
  const rs = resendFalso();
  const r = await correr("contar", sb, rs);
  assert.deepEqual([r.status, r.cuerpo.cuentas, r.cuerpo.idiomas.en, r.cuerpo.spot.sin_spot, r.cuerpo.spot.region], [200, 2, 1, 1, 1]);
  assert.equal(rs.enviados.length, 0);
  assert.ok(!sb.llamadas.some((l) => l.startsWith("PUT") || l.includes("fin_prueba_fuera_de_ciclo")));
});

test("log y respuesta: nunca un email", async () => {
  const xs = [usuario(1), usuario(2)];
  const capturado = [];
  const orig = { error: console.error, warn: console.warn, log: console.log };
  for (const k of Object.keys(orig)) console[k] = (...a) => capturado.push(a.join(" "));
  try {
    await correr("enviar", supabaseFalso(xs), resendFalso(false));
    await correr("enviar", supabaseFalso(xs, { marcarFalla: true }), resendFalso());
    const r = await correr("contar", supabaseFalso(xs), resendFalso());
    capturado.push(JSON.stringify(r.cuerpo));
  } finally {
    Object.assign(console, orig);
  }
  assert.ok(capturado.length >= 3);
  for (const l of capturado) assert.doesNotMatch(l, /@|Getxo|Mundaka/, l);
});

test("cron: solo de 9 a 21 h (Madrid) y, fuera de hora, sin leer nada", async () => {
  assert.equal(enHoraDeEnvio(Date.UTC(2026, 11, 25, 8, 0)), true); // 9:00 en Madrid
  assert.equal(enHoraDeEnvio(Date.UTC(2026, 11, 25, 20, 0)), false); // 21:00
  const sb = supabaseFalso([usuario(1)]);
  const r = await correr("cron", sb, resendFalso(), { ahora: Date.UTC(2026, 11, 25, 2, 0) });
  assert.equal(r.cuerpo.omitido, "fuera_de_hora");
  assert.equal(sb.llamadas.length, 0);
  assert.equal((await correr("otro", sb, resendFalso())).status, 400);
});

// ---------------------------------------------------------------------------
// Interruptor, cron y workflow

test("interruptor DATO_SPOT_ACTIVO: apagado salvo el texto «true»; apagado, el cron de la prueba ni lo mira", async () => {
  for (const v of [undefined, "", "false", "1", "TRUE", "sí"]) assert.equal(D.datoSpotActivo({ DATO_SPOT_ACTIVO: v }), false, String(v));
  assert.equal(D.datoSpotActivo({ DATO_SPOT_ACTIVO: "true" }), true);
  assert.equal(D.datoSpotActivo({ DATO_SPOT_ACTIVO: " true " }), true);
  // avisar-fin-prueba con el interruptor apagado: ninguna llamada a la lista de usuarios.
  const pedidas = [];
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url) => { pedidas.push(String(url)); return new Response("[]", { status: 200 }); };
  try {
    const req = new Request("https://costaviva.org/avisar-fin-prueba", { method: "POST", headers: { "X-Cron-Secret": "s" } });
    const r = await avisarFinPrueba({ env: { ...ENV }, request: req });
    const cuerpo = await r.json();
    assert.equal(cuerpo.dato_spot, 0);
  } finally {
    globalThis.fetch = fetchOriginal;
  }
  assert.ok(pedidas.length > 0, "el resto de pasos sí corre");
  assert.ok(!pedidas.some((u) => u.includes("/auth/v1/admin/users")), "apagado: no lee la lista de usuarios");
  const src = leer("functions/avisar-fin-prueba.js");
  assert.match(src, /if \(datoSpotActivo\(env\)\) \{\n    try \{\n      const r = await ejecutarDatoSpot\(\{ env, modo: "cron"/);
});

test("workflow del envío único: solo a mano, contar → enviar escribiendo «enviar»; ningún cron lo llama", () => {
  const wf = leer(".github/workflows/dato-spot-envio-unico.yml");
  assert.match(wf, /on:\n  workflow_dispatch:/);
  assert.doesNotMatch(wf, /schedule:|push:|pull_request:/);
  assert.match(wf, /if \[ "\$MODO" = "enviar" \] && \[ "\$CONFIRMACION" != "enviar" \]/);
  assert.match(wf, /default: "contar"/);
  assert.doesNotMatch(wf, /secrets\.(?!PRESION_CRON_SECRET)/, "solo el secreto del cron");
  assert.doesNotMatch(leer(".github/workflows/notificar-altas.yml"), /dato-spot-envio-unico/);
  assert.equal(esRutaPermitida("/dato-spot-envio-unico"), true);
  assert.match(leer(".github/workflows/tests.yml"), /test\/dato-spot\.test\.js/);
});
