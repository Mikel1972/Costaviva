// Reenvío único del email de Mikel del día 14 (2026-12-26): a quién, una sola
// vez, nunca a quien ya eligió su spot, el mismo token. Sin red.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reenviar, recibioElDelDia14, MARCA } from "../scripts/avisos/spot-gratis-reenvio-mikel.mjs";

const T1 = "3f2b8c1e-4d5a-4b6c-9e7f-0a1b2c3d4e5f";
const T2 = "4f2b8c1e-4d5a-4b6c-9e7f-0a1b2c3d4e5f";
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";

// A: recibió el del día 14 el 26/12 a las 04:15. B: envío único (ya estaba en
// gratis desde noviembre). C: ya eligió su spot (Postgres no lo devuelve con
// is.null, pero si llegara, se salta igual).
const PERFILES = [
  { id: A, spot_gratis_token: T1, spot_gratis_email_en: "2026-12-26T04:15:20Z", desactivado_en: "2026-12-26T04:15:21Z", spot_gratis_elegido_en: null },
  { id: B, spot_gratis_token: T2, spot_gratis_email_en: "2026-12-26T10:00:00Z", desactivado_en: "2026-11-20T04:15:00Z", spot_gratis_elegido_en: null },
  { id: C, spot_gratis_token: T2, spot_gratis_email_en: "2026-12-26T04:15:00Z", desactivado_en: "2026-12-26T04:15:01Z", spot_gratis_elegido_en: "2026-12-26T09:00:00Z" },
];

function red(usuarios) {
  const llamadas = [];
  const fetchImpl = async (url, op = {}) => {
    const u = String(url);
    llamadas.push({ url: u, metodo: op.method || "GET", cuerpo: op.body });
    if (u.includes("/rest/v1/perfiles")) return new Response(JSON.stringify(PERFILES), { status: 200 });
    const id = u.split("/").pop();
    if (op.method === "PUT") { usuarios[id].app_metadata = JSON.parse(op.body).app_metadata; return new Response("{}", { status: 200 }); }
    return new Response(JSON.stringify(usuarios[id]), { status: 200 });
  };
  return { fetchImpl, llamadas };
}
const usuarios = () => ({
  [A]: { id: A, email: "a@ejemplo.test", app_metadata: { provider: "email" }, user_metadata: { idioma: "pt" } },
  [B]: { id: B, email: "b@ejemplo.test", app_metadata: {}, user_metadata: {} },
  [C]: { id: C, email: "c@ejemplo.test", app_metadata: {}, user_metadata: {} },
});
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "k" };

test("a quién: solo quien recibió el del día 14 al pasar a gratis y no ha elegido", () => {
  assert.equal(recibioElDelDia14(PERFILES[0]), true);
  assert.equal(recibioElDelDia14(PERFILES[1]), false); // envío único
  assert.equal(recibioElDelDia14(PERFILES[2]), false); // ya eligió
  assert.equal(recibioElDelDia14({ ...PERFILES[0], spot_gratis_email_en: null }), false);
});

test("contar: solo números, no envía ni marca", async () => {
  const us = usuarios();
  const { fetchImpl, llamadas } = red(us);
  const enviados = [];
  const r = await reenviar({ modo: "contar", env: ENV, fetchImpl, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(r.cuentas, 1);
  assert.equal(r.enviados, 0);
  assert.equal(enviados.length, 0);
  assert.equal(llamadas.filter((l) => l.metodo === "PUT").length, 0);
  assert.doesNotMatch(JSON.stringify(r), /@/);
  // La consulta pide el rango del 26/12 y sin spot elegido.
  const q = decodeURIComponent(llamadas[0].url);
  assert.match(q, /spot_gratis_email_en=gte\.2026-12-26T00:00:00\.000Z/);
  assert.match(q, /spot_gratis_email_en=lt\.2026-12-27T00:00:00\.000Z/);
  assert.match(q, /spot_gratis_elegido_en=is\.null/);
});

test("enviar: el nuevo email, desde Mikel, con el MISMO token, una sola vez", async () => {
  const us = usuarios();
  const { fetchImpl } = red(us);
  const enviados = [];
  const enviar = async (_e, m) => { enviados.push(m); return { ok: true, id: "x" }; };
  const r = await reenviar({ modo: "enviar", env: ENV, fetchImpl, enviar, ahora: new Date("2026-12-26T15:00:00Z") });
  assert.equal(r.enviados, 1, JSON.stringify(r));
  assert.equal(enviados.length, 1);
  const m = enviados[0];
  assert.equal(m.to, "a@ejemplo.test");
  assert.equal(m.from, "Mikel — Costaviva <datos@costaviva.org>");
  assert.equal(m.replyTo, "datos@costaviva.org");
  assert.equal(m.campana, "spot-gratis-fin");
  assert.equal(m.subject, "Oferecemos-lhe o seu pesqueiro, grátis e para sempre 🎣"); // su idioma
  assert.ok(m.text.includes(`spot-gratis?t=${T1}&l=pt`));
  assert.ok(m.headers["List-Unsubscribe"].includes(T1));
  // Marca sin perder lo que había en app_metadata.
  assert.equal(us[A].app_metadata[MARCA], "2026-12-26T15:00:00.000Z");
  assert.equal(us[A].app_metadata.provider, "email");
  assert.doesNotMatch(JSON.stringify(r), /@/);

  // Segunda vez: ya reenviado, nada sale.
  const r2 = await reenviar({ modo: "enviar", env: ENV, fetchImpl, enviar });
  assert.equal(r2.enviados, 0);
  assert.equal(r2.ya_reenviado, 1);
  assert.equal(enviados.length, 1);
});

test("si Resend falla, no marca (se puede repetir)", async () => {
  const us = usuarios();
  const { fetchImpl } = red(us);
  const r = await reenviar({ modo: "enviar", env: ENV, fetchImpl, enviar: async () => ({ ok: false, error: "x" }) });
  assert.equal(r.fallos, 1);
  assert.equal(us[A].app_metadata[MARCA], undefined);
});

test("modo no válido y fechas no válidas", async () => {
  await assert.rejects(reenviar({ modo: "todo", env: ENV }));
  await assert.rejects(reenviar({ modo: "contar", desde: "ayer", env: ENV, fetchImpl: async () => new Response("[]") }));
});

test("workflow: solo a mano, con contar/enviar y la confirmación «enviar»", () => {
  const y = readFileSync(new URL("../.github/workflows/spot-gratis-reenvio-mikel.yml", import.meta.url), "utf8");
  assert.match(y, /^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(y, /schedule:|push:|pull_request:/);
  assert.match(y, /options: \[contar, enviar\]/);
  assert.match(y, /\[ "\$CONFIRMACION" != "enviar" \]/);
  assert.match(y, /node scripts\/avisos\/spot-gratis-reenvio-mikel\.mjs "\$MODO"/);
  const tests = readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8");
  assert.match(tests, /test\/spot-gratis-reenvio-mikel\.test\.js/);
});
