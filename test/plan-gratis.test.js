// Nuevo plan gratis (2027-01-03, Mikel: «sí»): diario, grupos y su muro,
// escamas y el índice de pesca en UN spot, en todos los planes. Premium:
// índice y ventana en todos los spots, «Hoy voy a por…» completo, 7 días,
// cámaras, capas del mar, alarma de mar bueno e identificación por foto.
// Regla de Mikel: nunca decir ni insinuar que algo «pasa a ser gratis» o
// que «antes era de pago» (hay quien pagó): novedades y mejoras, en presente.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ofrecer } from "../functions/spot-gratis-ofrecer.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { ofertaSpotGratis } from "../assets/js/plan.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "service-de-prueba" };

function falso({ usuario = { id: "u1" }, gratis = true, authOk = true } = {}) {
  const llamadas = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    llamadas.push({ ruta: u.pathname, cuerpo: init.body ? JSON.parse(init.body) : null, auth: init.headers?.Authorization });
    const r = (body, ok = true) => ({ ok, status: ok ? 200 : 401, json: async () => body });
    if (u.pathname === "/auth/v1/user") return r(usuario, authOk);
    if (u.pathname.endsWith("/spot_gratis_en_plan_gratis")) return r(gratis);
    if (u.pathname.endsWith("/marcar_spot_gratis_email")) return r(true);
    return r(null, false);
  };
  return { fetchImpl, llamadas };
}

test("diario y grupos: sin muro de pago (ni redirección a /suscripcion)", () => {
  for (const f of ["diario.html", "grupos.html"]) {
    const html = leer(f);
    assert.doesNotMatch(html, /suscripcion\.html\?desde=muro-/, f);
    assert.doesNotMatch(html, /con_acceso === false/, f);
  }
  // Lo Premium sigue siéndolo: la alarma de mar bueno.
  assert.match(leer("alarma.html"), /suscripcion\.html\?desde=muro-alarma/);
});

test("spot gratis: se ofrece a toda cuenta del plan gratis", () => {
  const est = { plan: "gratis", spot_gratis: null, spot_gratis_ofrecido: false };
  assert.equal(ofertaSpotGratis(est, { slug: "bakio" }), "elegir");
  assert.equal(ofertaSpotGratis({ ...est, plan: "prueba" }, { slug: "bakio" }), null);
  assert.match(leer("index.html"), /fetch\("\/spot-gratis-ofrecer", \{ method: "POST"/);
});

test("/spot-gratis-ofrecer: con sesión y en el plan gratis marca la oferta de SU cuenta; si no, nada", async () => {
  const a = falso();
  assert.deepEqual((await ofrecer({ env: ENV, token: "tok", fetchImpl: a.fetchImpl })).cuerpo, { ok: true });
  assert.deepEqual(a.llamadas.map((x) => x.ruta), ["/auth/v1/user", "/rest/v1/rpc/spot_gratis_en_plan_gratis", "/rest/v1/rpc/marcar_spot_gratis_email"]);
  assert.equal(a.llamadas[0].auth, "Bearer tok");
  assert.deepEqual(a.llamadas[2].cuerpo, { p_user_id: "u1" });
  const b = falso({ gratis: false });
  assert.deepEqual((await ofrecer({ env: ENV, token: "tok", fetchImpl: b.fetchImpl })).cuerpo, { ok: false, motivo: "no_gratis" });
  assert.equal(b.llamadas.length, 2);
  assert.equal((await ofrecer({ env: ENV, token: "", fetchImpl: falso().fetchImpl })).status, 401);
  assert.equal((await ofrecer({ env: ENV, token: "tok", fetchImpl: falso({ authOk: false }).fetchImpl })).status, 401);
  assert.equal((await ofrecer({ env: ENV, token: "tok", fetchImpl: falso({ usuario: { id: "u1", is_anonymous: true } }).fetchImpl })).status, 401);
  assert.deepEqual((await ofrecer({ env: { ...ENV, SPOT_GRATIS_ACTIVO: "false" }, token: "tok", fetchImpl: falso().fetchImpl })).cuerpo, { ok: false, motivo: "apagado" });
  assert.equal(esRutaPermitida("/spot-gratis-ofrecer"), true);
});
