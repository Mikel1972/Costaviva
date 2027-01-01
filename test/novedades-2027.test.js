// Email «Costaviva 2027» (2027-01): a quién (todas las cuentas con email
// confirmado, sin fundadores), dos versiones (gratis / premium), solo lo que
// está en producción, palabras prohibidas por Mikel y el endpoint por lotes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { elegir2027, email2027, ID_2027, PROHIBIDAS } from "../functions/_lib/novedades-2027.js";
import { enlaceBajaNovedades } from "../functions/_lib/novedades.js";
import { textoDesdeLineas, htmlDesdeLineas } from "../functions/_lib/email-html.js";
import { ejecutar2027, LOTE } from "../functions/novedades-2027-envio.js";
import { REMITENTE_PERSONAL } from "../functions/_lib/spot-gratis.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const AHORA = Date.parse("2027-01-03T09:00:00Z");
const DIA = 86400000;
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const usuario = (n, extra = {}) => ({ id: uid(n), email: `u${n}@x.test`, email_confirmed_at: "2026-12-01T00:00:00Z", user_metadata: { idioma: "es" }, app_metadata: {}, ...extra });
const perfil = (n, extra = {}) => ({ id: uid(n), creado_en: new Date(AHORA - 40 * DIA).toISOString(), aprobado: true, ...extra });
const BAJA = enlaceBajaNovedades(uid(1), "a".repeat(32), "es");
const TODO = { voz: true, voyAPor: true, muro: true, escamas: true, spot: true };
const NADA = { voz: false, voyAPor: false, muro: false, escamas: false, spot: false };

test("a quién: todas las cuentas con email confirmado; sin bajas, borradas, pausadas, admin, fundadores ni repetidos", () => {
  const usuarios = [
    usuario(1), usuario(2, { user_metadata: { idioma: "pt" } }), usuario(3),
    usuario(4, { email_confirmed_at: null }), usuario(5, { deleted_at: "2026-12-20T00:00:00Z" }),
    usuario(6, { app_metadata: { email_fundador_2027: "2027-01-03" } }),
    usuario(7, { app_metadata: { novedades: { [ID_2027]: "x" } } }),
    usuario(8, { app_metadata: { baja_novedades: "x" } }), usuario(9, { email: "jefe+a@costaviva.test" }),
    usuario(10), usuario(11, { is_anonymous: true }),
  ];
  const perfiles = [perfil(1), perfil(2), perfil(3, { creado_en: new Date(AHORA - 2 * DIA).toISOString() }), perfil(4), perfil(5), perfil(6), perfil(7), perfil(8), perfil(9), perfil(10, { finde_baja_en: "x" }), perfil(11)];
  const suscripciones = [{ user_id: uid(2), estado: "active" }];
  const l = elegir2027({ usuarios, perfiles, suscripciones, ahora: AHORA, adminEmail: "jefe@costaviva.test" });
  assert.deepEqual(l.map((u) => [u.id, u.tipo, u.idioma]), [[uid(1), "gratis", "es"], [uid(2), "premium", "pt"], [uid(3), "gratis", "es"]]);
});

test("gratis (es): reto «¿Eres de los que pescan de verdad?», costa/barco/submarina, «Con tu cuenta gratis tienes» y Premium de Mikel", () => {
  const e = email2027({ idioma: "es", tipo: "gratis", hay: TODO, baja: BAJA });
  assert.equal(e.asunto, "¿Eres de los que pescan de verdad? 🎣 Costaviva 2027 ya está aquí");
  const t = textoDesdeLineas(e.lineas);
  assert.match(t, /^Hola:\n\nEste año queremos que sea tu mejor año de pesca\. Y queremos ayudarte\. Costaviva 2027 es más completa que nunca, para costa, barco y pesca submarina, y puedes competir con tus amigos cada mes con las escamas\./);
  assert.match(t, /Con tu cuenta gratis tienes/);
  for (const x of [/diario de pesca/, /por voz/, /Grupos con tus amigos/, /muro de tus amigos/, /Escamas y ranking/, /índice de pesca y la ventana de actividad de tu spot/, /«Hoy voy a por…»/]) assert.match(t, x);
  assert.match(t, /Premium, para quien pesca de verdad: más potente y especializado/);
  assert.match(t, /https:\/\/costaviva\.org\/suscripcion/);
  assert.match(t, /Reta a tus amigos: crea tu grupo y a ver quién suma más escamas este mes\.\n👉 Crear mi grupo: https:\/\/costaviva\.org\/grupos/);
  assert.match(t, /Mikel — Costaviva/);
  assert.equal(e.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});

test("sin escamas en producción, el reto es de grupos y la entrada no las nombra", () => {
  const t = textoDesdeLineas(email2027({ idioma: "es", tipo: "gratis", hay: NADA, baja: BAJA }).lineas);
  assert.match(t, /pesca submarina\.\n/);
  assert.doesNotMatch(t, /escamas/i);
  assert.match(t, /Reta a tus amigos: crea tu grupo y a ver quién pesca más este mes\./);
});

test("solo lo que está en producción: sin voz, muro, «Hoy voy a por…», escamas ni spot, no se nombran", () => {
  for (const idioma of ["es", "en", "pt"]) {
    for (const tipo of ["gratis", "premium"]) {
      const t = textoDesdeLineas(email2027({ idioma, tipo, hay: NADA, baja: BAJA }).lineas);
      assert.doesNotMatch(t, /🎙|👏|🎯|🐟|📍/, `${idioma} ${tipo}`);
    }
  }
});

test("Premium: nunca dice que algo sea gratis; gracias y lo suyo", () => {
  for (const idioma of ["es", "en", "pt"]) {
    const e = email2027({ idioma, tipo: "premium", hay: TODO, baja: BAJA });
    const cuerpo = textoDesdeLineas(e.lineas.slice(0, e.lineas.indexOf("—")));
    assert.doesNotMatch(`${e.asunto}\n${e.previa}\n${cuerpo}`, /gratis|grátis|\bfree\b/i, idioma);
  }
  const t = textoDesdeLineas(email2027({ idioma: "es", tipo: "premium", hay: TODO, baja: BAJA }).lineas);
  assert.match(t, /Este año queremos que sea tu mejor año de pesca\. Y queremos ayudarte\. Costaviva 2027 es más completa que nunca, para costa, barco y pesca submarina, con mejoras en tu Premium, y puedes competir con tus amigos cada mes con las escamas\./);
  assert.match(t, /Reta a tus amigos/);
  assert.match(t, /Gracias por apoyar Costaviva/);
});

test("palabras prohibidas por Mikel y sin cifras de usuarios, en todas las versiones", () => {
  for (const idioma of ["es", "en", "pt"]) for (const tipo of ["gratis", "premium"]) for (const hay of [TODO, NADA]) {
    const e = email2027({ idioma, tipo, hay, baja: BAJA });
    const todo = `${e.asunto}\n${e.previa}\n${textoDesdeLineas(e.lineas)}`;
    for (const re of PROHIBIDAS) assert.doesNotMatch(todo, re, `${idioma} ${tipo}: ${re}`);
    assert.doesNotMatch(todo.split("—\n")[0].replace(/https?:\S+/g, "").replace(/\b(2027|45|7)\b/g, ""), /\d{2,}/, `${idioma} ${tipo}: cifras`);
    assert.ok(htmlDesdeLineas(e.lineas, { idioma, titulo: e.asunto, previa: e.previa }).includes("costaviva.org/baja-novedades"));
  }
});

function red({ n = 3, tabla = true, ficheros = true } = {}) {
  const llamadas = [];
  const usuarios = Array.from({ length: n }, (_, i) => usuario(i + 1));
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    llamadas.push({ metodo: init.method || "GET", ruta: u.pathname, cuerpo: init.body || null });
    const r = (body, ok = true, tipo = "application/json") => ({ ok, status: ok ? 200 : 404, headers: { get: () => tipo }, json: async () => body });
    if (u.pathname === "/auth/v1/admin/users") return r({ users: usuarios });
    if (u.pathname.startsWith("/auth/v1/admin/users/")) return r({});
    if (u.pathname === "/rest/v1/perfiles") return r(usuarios.map((x, i) => perfil(i + 1)));
    if (u.pathname === "/rest/v1/suscripciones") return r([{ user_id: uid(1), estado: "active" }]);
    if (u.pathname === "/rest/v1/reacciones_captura_grupo") return r([], tabla);
    if (u.pathname.startsWith("/assets/js/")) return r("", ficheros, ficheros ? "text/javascript" : "text/html");
    return r(null, false);
  };
  return { fetchImpl, llamadas };
}
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r", CRON_SECRET: "s", ESCAMAS_ACTIVO: "true" };

test("endpoint: contar no envía y dice qué bloques salen; enviar por lotes, desde Mikel, y apunta tras Resend", async () => {
  const a = red();
  const enviados = [];
  const enviar = async (_e, m) => { enviados.push(m); return { ok: true }; };
  const c = await ejecutar2027({ env: ENV, modo: "contar", ahora: AHORA, fetchImpl: a.fetchImpl, enviar });
  assert.deepEqual(c.cuerpo, { modo: "contar", cuentas: 3, gratis: 2, premium: 1, idiomas: { es: 3, en: 0, pt: 0 }, bloques: { voz: true, voyAPor: true, muro: true, escamas: true, spot: true } });
  assert.equal(enviados.length, 0);
  const e = await ejecutar2027({ env: ENV, modo: "enviar", ahora: AHORA, fetchImpl: a.fetchImpl, enviar, pausa: async () => {} });
  assert.equal(e.status, 200);
  assert.equal(e.cuerpo.enviados, 3);
  assert.equal(e.cuerpo.quedan, 0);
  assert.equal(enviados[0].from, REMITENTE_PERSONAL);
  assert.equal(enviados[0].campana, "novedades-2027-01");
  assert.match(enviados[0].subject, /¿Eres de los que pescan de verdad\?/);
  assert.match(enviados[0].text, /mejoras en tu Premium/); // uid(1) paga
  assert.match(enviados[1].text, /Con tu cuenta gratis tienes/);
  assert.ok(enviados[0].headers["List-Unsubscribe"]);
  assert.equal(a.llamadas.filter((x) => x.metodo === "PUT").length, 3);
  assert.doesNotMatch(JSON.stringify(e.cuerpo), /@/);
  // Sin los ficheros ni la tabla: esos bloques no salen.
  const b = red({ tabla: false, ficheros: false });
  const cb = await ejecutar2027({ env: { ...ENV, ESCAMAS_ACTIVO: "" }, modo: "contar", ahora: AHORA, fetchImpl: b.fetchImpl, enviar });
  assert.deepEqual(cb.cuerpo.bloques, { voz: false, voyAPor: false, muro: false, escamas: false, spot: true });
  // Lotes: nunca más de LOTE por llamada.
  const m = red({ n: LOTE + 5 });
  const em = await ejecutar2027({ env: ENV, modo: "enviar", ahora: AHORA, fetchImpl: m.fetchImpl, enviar: async () => ({ ok: true }), pausa: async () => {} });
  assert.equal(em.cuerpo.enviados, LOTE);
  assert.equal(em.cuerpo.quedan, 5);
  assert.equal((await ejecutar2027({ env: ENV, modo: "otro" })).status, 400);
});

test("ruta y workflow manual (contar → enviar), nunca cron", () => {
  assert.equal(esRutaPermitida("/novedades-2027-envio"), true);
  const wf = readFileSync(new URL("../.github/workflows/novedades-2027-envio.yml", import.meta.url), "utf8");
  assert.match(wf, /workflow_dispatch/);
  assert.doesNotMatch(wf, /schedule:|cron:|\bpush:/);
  assert.match(wf, /\[ "\$CONFIRMACION" != "enviar" \]/);
});
