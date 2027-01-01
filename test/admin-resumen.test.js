// test/admin-resumen.test.js — cuadro de números de arriba de admin.html
// (2026-12-17): definiciones de _lib/admin-resumen.js y guardas de
// /admin-resumen (sin admin no se llega a service_role). Datos inventados.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { resumenAdmin, inicioDiaMadrid, pagaAhora, idsExcluidos } from "../functions/_lib/admin-resumen.js";
import * as endpoint from "../functions/admin-resumen.js";

const AHORA = Date.parse("2026-12-17T10:00:00Z"); // 11:00 en Madrid
const DIA = 86400000;
const hace = (d) => new Date(AHORA - d * DIA).toISOString();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("inicioDiaMadrid: medianoche de Madrid en invierno y en verano", () => {
  assert.equal(new Date(inicioDiaMadrid(AHORA)).toISOString(), "2026-12-16T23:00:00.000Z");
  assert.equal(new Date(inicioDiaMadrid(Date.parse("2026-07-01T23:30:00Z"))).toISOString(), "2026-07-01T22:00:00.000Z");
});

test("pagaAhora: cobro real y activo; trialing sin cobro no; Bizum solo con su año vigente", () => {
  assert.equal(pagaAhora({ estado: "active", primer_pago_en: hace(3) }, AHORA), true);
  assert.equal(pagaAhora({ estado: "past_due", primer_pago_en: hace(3) }, AHORA), true);
  assert.equal(pagaAhora({ estado: "trialing", primer_pago_en: null }, AHORA), false);
  assert.equal(pagaAhora({ estado: "active", primer_pago_en: null }, AHORA), false);
  assert.equal(pagaAhora({ estado: "canceled", primer_pago_en: hace(40) }, AHORA), false);
  assert.equal(pagaAhora({ estado: "active", primer_pago_en: hace(9), metodo_pago: "bizum", periodo_actual_fin: hace(-356) }, AHORA), true);
  assert.equal(pagaAhora({ estado: "active", primer_pago_en: hace(400), metodo_pago: "bizum", periodo_actual_fin: hace(1) }, AHORA), false);
});

test("idsExcluidos: admins, sus alias +algo, permanentes e invitaciones del 100 %", () => {
  const perfiles = [
    { id: id(1), email: "jefe@x.es" }, { id: id(2), email: "jefe+smoke@x.es" },
    { id: id(3), email: "amigo@y.es" }, { id: id(4), email: "invitado@y.es" }, { id: id(5), email: "otro+a@y.es" },
  ];
  const ex = idsExcluidos({ perfiles, admins: [{ user_id: id(1) }], permanentes: [{ email: "Amigo@y.es" }], invitaciones: [{ user_id: id(4), descuento: 100 }] });
  assert.deepEqual([...ex].sort(), [id(1), id(2), id(3), id(4)]);
});

test("resumenAdmin: cada cuenta cae en un solo número", () => {
  const perfiles = [
    { id: id(1), email: "jefe@x.es", creado_en: hace(1) }, // admin: fuera
    { id: id(2), email: "hoy@a.es", creado_en: hace(0.2) }, // alta viva de hoy
    { id: id(3), email: "c@a.es", creado_en: hace(5) }, // alta viva de 7 días
    { id: id(4), email: "d@a.es", creado_en: hace(13.5) }, // alta viva (último día)
    { id: id(5), email: "e@a.es", creado_en: hace(16) }, // prueba acabada hace 2 días: no pasa
    { id: id(6), email: "f@a.es", creado_en: hace(60), desactivado_en: hace(46) }, // no pasa (antiguo)
    { id: id(7), email: "g@a.es", creado_en: hace(6), desactivado_en: hace(1) }, // desactivada: no pasa
    { id: id(8), email: "h@a.es", creado_en: hace(30) }, // paga
    { id: id(9), email: "i@a.es", creado_en: hace(3) }, // paga en su prueba: cliente, no alta
    { id: id(10), email: "j@a.es", creado_en: hace(90), desactivado_en: hace(70) }, // pagó y canceló hace 3 días: baja
    { id: id(11), email: "k@a.es", creado_en: hace(500) }, // Bizum vencido hace 40 días: baja antigua
    { id: id(12), email: "l@a.es", creado_en: hace(2) }, // trialing de Stripe sin cobro: alta viva
  ];
  const subs = [
    { user_id: id(1), estado: "active", primer_pago_en: hace(1) },
    { user_id: id(8), estado: "active", primer_pago_en: hace(16) },
    { user_id: id(9), estado: "active", primer_pago_en: hace(1) },
    { user_id: id(10), estado: "canceled", primer_pago_en: hace(60), actualizado_en: hace(3) },
    { user_id: id(11), estado: "active", primer_pago_en: hace(405), metodo_pago: "bizum", periodo_actual_fin: hace(40), actualizado_en: hace(405) },
    { user_id: id(12), estado: "trialing", primer_pago_en: null },
  ];
  const r = resumenAdmin({ perfiles, admins: [{ user_id: id(1) }], subs }, AHORA);
  assert.deepEqual(r, {
    pagan: 2, pagaron_alguna_vez: 4,
    altas_vivas: 4, altas_hoy: 1, altas_7d: 3,
    no_pasan_a_pago: 3, no_pasan_a_pago_7d: 2,
    bajas: 2, bajas_7d: 1,
  });
  const vivas = r.altas_vivas + r.pagan + r.bajas + r.no_pasan_a_pago;
  assert.equal(vivas, perfiles.length - 1, "ninguna cuenta se cuenta dos veces ni se pierde");
});

// ── /admin-resumen ──────────────────────────────────────────────────────
const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; });
const resp = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
function simular(esAdmin, tablas = {}) {
  const llamadas = [];
  globalThis.fetch = async (url, op = {}) => {
    const u = String(url);
    llamadas.push({ u, cab: JSON.stringify(op.headers || {}) });
    if (/\/auth\/v1\/user$/.test(u)) return /Bearer tok$/.test(op.headers.Authorization) ? resp({ id: id(1) }) : resp({}, 401);
    if (/\/rpc\/es_admin$/.test(u)) return resp(esAdmin);
    const t = /\/rest\/v1\/(\w+)\?/.exec(u)?.[1];
    if (t in tablas) return resp(tablas[t]);
    throw new Error(`fetch no simulado: ${u}`);
  };
  return llamadas;
}
const pedir = (token = "tok") => new Request("https://costaviva.org/admin-resumen", { headers: token ? { Authorization: `Bearer ${token}` } : {} });

test("/admin-resumen: sin sesión o sin admin no toca service_role", async () => {
  let llamadas = simular(false);
  assert.equal((await endpoint.onRequestGet({ request: pedir(), env: { SUPABASE_SERVICE_ROLE_KEY: "srk" } })).status, 403);
  assert.ok(llamadas.every((l) => !l.cab.includes("srk")));
  llamadas = simular(true);
  assert.equal((await endpoint.onRequestGet({ request: pedir(null), env: { SUPABASE_SERVICE_ROLE_KEY: "srk" } })).status, 401);
  assert.equal(llamadas.length, 0);
});

test("/admin-resumen: el admin recibe solo recuentos (sin emails ni ids)", async () => {
  simular(true, {
    perfiles: [{ id: id(2), email: "secreto@a.es", creado_en: new Date().toISOString(), desactivado_en: null }],
    administradores: [], accesos_permanentes: [], invitaciones: [], suscripciones: [],
  });
  const r = await endpoint.onRequestGet({ request: pedir(), env: { SUPABASE_SERVICE_ROLE_KEY: "srk" } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const texto = await r.text();
  assert.ok(!texto.includes("secreto") && !texto.includes(id(2)));
  assert.equal(JSON.parse(texto).altas_vivas, 1);
});
