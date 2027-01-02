// Ciclo de vida tras el alta (2027-01-02): primeros pasos (día 1), Premium
// (día 7) y «¿saliste con la buena mar?». Sin red: la de Supabase y Resend
// es falsa. Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cicloVidaActivo, cuentasBase, posiblesTipos, decidir, spotYRegion, preciosPremium, firmaBaja, firmaBajaValida, enlaceBaja,
  emailD1, emailD7, emailDiario, marcaTrasEnvio, leerMarca, horaLocal, zonaHorariaCuenta, CAMPANAS, MARCA, MARCA_BAJA, HUECO_HORAS,
  paginaBaja,
} from "../functions/_lib/ciclo-vida.js";
import { ejecutarCicloVida, LIMITE } from "../functions/_lib/ciclo-vida-envio.js";
import { darDeBajaCicloVida } from "../functions/baja-ciclo-vida.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { textoDesdeLineas, htmlDesdeLineas } from "../functions/_lib/email-html.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const CONFIG = JSON.parse(leer("functions/_lib/precios-zonas.json"));
const H = 3600000;
const D = 24 * H;
// Martes 5/1/2027 a las 11:00 UTC = 12:00 en Madrid (y 0:00 en Auckland).
const AHORA = Date.parse("2027-01-05T11:00:00Z");
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const TOKEN = "11111111-2222-4333-8444-555555555555";
const SECRETO = "secreto-de-prueba";
const ENV = { CICLO_VIDA_ACTIVO: "true", COBRO_ACTIVO: "true", AVISO_MAR_BUENO_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r", CRON_SECRET: SECRETO, ADMIN_EMAIL: "jefe@costaviva.test" };

function usuario(n, extra = {}) {
  return { id: uid(n), email: `persona${n}@example.com`, email_confirmed_at: "2026-12-01T00:00:00Z", user_metadata: { idioma: "es" }, app_metadata: {}, ...extra };
}
function perfil(n, extra = {}) {
  return { id: uid(n), creado_en: new Date(AHORA - 30 * H).toISOString(), aprobado: true, aviso_mar_bueno: false, aviso_mar_bueno_token: TOKEN, base_lat: 43.33, base_lon: -3.0, ...extra };
}
const cuenta = (n, extraU = {}, extraP = {}) => cuentasBase({ usuarios: [usuario(n, extraU)], perfiles: [perfil(n, extraP)], ahora: AHORA })[0];

test("interruptor: apagado por defecto, solo el texto «true»", async () => {
  assert.equal(cicloVidaActivo({}), false);
  assert.equal(cicloVidaActivo({ CICLO_VIDA_ACTIVO: "1" }), false);
  assert.equal(cicloVidaActivo({ CICLO_VIDA_ACTIVO: "true" }), true);
  let llamadas = 0;
  const r = await ejecutarCicloVida({ env: { ...ENV, CICLO_VIDA_ACTIVO: "" }, fetchImpl: async () => { llamadas++; }, config: CONFIG });
  assert.deepEqual(r, { status: 200, cuerpo: { omitido: "apagado" } });
  assert.equal(llamadas, 0, "apagado no lee nada");
});

test("a quién nunca: sin confirmar, admin y alias, bloqueadas, pausadas y cualquier baja nuestra", () => {
  const usuarios = [
    usuario(1),
    usuario(2, { email_confirmed_at: null }),
    usuario(3, { email: "jefe+prueba@costaviva.test" }),
    usuario(4, { banned_until: "2099-01-01T00:00:00Z" }),
    usuario(5, { app_metadata: { baja_novedades: "2026-12-30" } }),
    usuario(6, { app_metadata: { [MARCA_BAJA]: "2026-12-30" } }),
    usuario(7),
    usuario(8),
    usuario(9, { is_anonymous: true }),
  ];
  const perfiles = [perfil(1), perfil(2), perfil(3), perfil(4), perfil(5), perfil(6), perfil(7, { aprobado: false }), perfil(8, { aviso_temporal_baja_en: "2026-12-20" }), perfil(9)];
  const r = cuentasBase({ usuarios, perfiles, ahora: AHORA, adminEmail: "jefe@costaviva.test" });
  assert.deepEqual(r.map((c) => c.id), [uid(1)]);
});

test("zona horaria y horas de envío: la de su base; sin base, inglés = Auckland", () => {
  assert.equal(zonaHorariaCuenta({ base_lat: -45.9, base_lon: 170.5 }, "es"), "Pacific/Auckland");
  assert.equal(zonaHorariaCuenta({}, "en"), "Pacific/Auckland");
  assert.equal(horaLocal(AHORA, "Pacific/Auckland"), 0);
  assert.equal(horaLocal(AHORA, zonaHorariaCuenta({ base_lat: 43.3, base_lon: -3 }, "es")), 12);
  // En NZ es medianoche: el del día 1 espera a la mañana.
  const nz = cuenta(1, {}, { base_lat: -45.9, base_lon: 170.5 });
  assert.deepEqual(decidir(nz, { ahora: AHORA, avisoMarBuenoActivo: true }), { tipo: null, motivo: "fuera_de_hora" });
});

test("día 1: solo los pasos que faltan; con los tres hechos no sale; el aviso solo si está encendido", () => {
  const c = cuenta(1);
  assert.deepEqual(posiblesTipos(c, AHORA), ["d1"]);
  assert.deepEqual(decidir(c, { ahora: AHORA, avisoMarBuenoActivo: true }), { tipo: "d1", faltan: ["spot", "aviso", "diario"] });
  assert.deepEqual(decidir(c, { ahora: AHORA, avisoMarBuenoActivo: false }), { tipo: "d1", faltan: ["spot", "diario"] });
  const hecho = cuenta(1, {}, { aviso_mar_bueno: true });
  assert.deepEqual(decidir(hecho, { ahora: AHORA, avisoMarBuenoActivo: true, favoritos: [{ spot_slug: "bakio" }], salidas: [{ creado_en: new Date(AHORA - H).toISOString() }] }), { tipo: null, motivo: "todo_hecho" });
  // Antes de 20 h o después de 72 h desde el alta, nada.
  assert.deepEqual(posiblesTipos(cuenta(1, {}, { creado_en: new Date(AHORA - 10 * H).toISOString() }), AHORA), []);
  assert.deepEqual(posiblesTipos(cuenta(1, {}, { creado_en: new Date(AHORA - 80 * H).toISOString() }), AHORA), []);
  // Ya enviado: no se repite.
  assert.deepEqual(posiblesTipos(cuenta(1, { app_metadata: { [MARCA]: { d1: "2027-01-04T10:00:00Z" } } }), AHORA), []);
});

test("día 7: con el cobro abierto, activa tras el primer día y sin suscripción ni acceso por otra vía", () => {
  const alta = AHORA - 7.5 * D;
  const c = cuenta(1, {}, { creado_en: new Date(alta).toISOString() });
  const activo = [{ creado_en: new Date(alta + 3 * D).toISOString() }];
  assert.deepEqual(posiblesTipos(c, AHORA), ["d7"]);
  assert.deepEqual(decidir(c, { ahora: AHORA, eventos: activo, cobroActivo: true }), { tipo: "d7" });
  assert.equal(decidir(c, { ahora: AHORA, eventos: activo, cobroActivo: false }).motivo, "cobro_apagado");
  assert.equal(decidir(c, { ahora: AHORA, eventos: [{ creado_en: new Date(alta + H).toISOString() }], cobroActivo: true }).motivo, "inactiva");
  assert.equal(decidir(c, { ahora: AHORA, eventos: activo, cobroActivo: true, conSuscripcion: true }).motivo, "premium");
  assert.equal(decidir(c, { ahora: AHORA, eventos: activo, cobroActivo: true, excluidaPremium: true }).motivo, "premium");
  // Un último inicio de sesión después del primer día también cuenta como activa.
  const conLogin = cuenta(1, { last_sign_in_at: new Date(alta + 2 * D).toISOString() }, { creado_en: new Date(alta).toISOString() });
  assert.deepEqual(decidir(conLogin, { ahora: AHORA, cobroActivo: true }), { tipo: "d7" });
});

test("hueco: nunca dos emails de este ciclo en menos de 48 h", () => {
  const alta = AHORA - 7.5 * D;
  const c = cuenta(1, { app_metadata: { [MARCA]: { diario: [new Date(AHORA - 20 * H).toISOString()] } } }, { creado_en: new Date(alta).toISOString() });
  assert.deepEqual(decidir(c, { ahora: AHORA, cobroActivo: true, eventos: [{ creado_en: new Date(alta + 3 * D).toISOString() }] }), { tipo: null, motivo: "hueco" });
  assert.equal(HUECO_HORAS, 48);
});

test("diario: tras un aviso de mar bueno, sin salida apuntada; uno cada 14 días; para tras 3 sin respuesta", () => {
  const aviso = new Date(AHORA - 45 * H).toISOString();
  // A las 18:00 de Madrid.
  const tarde = Date.parse("2027-01-05T17:00:00Z");
  const avisoT = new Date(tarde - 45 * H).toISOString();
  const viejo = new Date(tarde - 40 * D).toISOString();
  const c = cuenta(1, {}, { creado_en: viejo, aviso_mar_bueno: true, aviso_mar_bueno_ultimo_en: avisoT });
  assert.deepEqual(posiblesTipos(c, tarde), ["diario"]);
  assert.deepEqual(decidir(c, { ahora: tarde }), { tipo: "diario", aviso_en: avisoT });
  // A mediodía, fuera de hora (17-22 h).
  const c2 = cuenta(1, {}, { creado_en: viejo, aviso_mar_bueno: true, aviso_mar_bueno_ultimo_en: aviso });
  assert.equal(decidir(c2, { ahora: AHORA }).motivo, "fuera_de_hora");
  // Ya apuntó una salida después del aviso.
  assert.equal(decidir(c, { ahora: tarde, salidas: [{ creado_en: new Date(tarde - 20 * H).toISOString() }] }).motivo, "ya_apunto");
  // Otro hace menos de 14 días.
  const reciente = cuenta(1, { app_metadata: { [MARCA]: { diario: [new Date(tarde - 10 * D).toISOString()] } } }, { creado_en: viejo, aviso_mar_bueno: true, aviso_mar_bueno_ultimo_en: avisoT });
  assert.equal(decidir(reciente, { ahora: tarde }).motivo, "diario_reciente");
  // Tres seguidos sin ninguna salida: se deja de mandar; con una salida después, vuelve.
  const tres = [60, 45, 30].map((d) => new Date(tarde - d * D).toISOString());
  const harto = cuenta(1, { app_metadata: { [MARCA]: { diario: tres } } }, { creado_en: viejo, aviso_mar_bueno: true, aviso_mar_bueno_ultimo_en: avisoT });
  assert.equal(decidir(harto, { ahora: tarde }).motivo, "sin_respuesta");
  assert.equal(decidir(harto, { ahora: tarde, salidas: [{ creado_en: new Date(tarde - 20 * D).toISOString() }] }).tipo, "diario");
  // El mismo aviso no se contesta dos veces.
  const mismo = cuenta(1, { app_metadata: { [MARCA]: { diario_aviso: avisoT } } }, { creado_en: viejo, aviso_mar_bueno: true, aviso_mar_bueno_ultimo_en: avisoT });
  assert.deepEqual(posiblesTipos(mismo, tarde), []);
  // Sin el aviso activado, nada.
  assert.deepEqual(posiblesTipos(cuenta(1, {}, { creado_en: viejo, aviso_mar_bueno: false, aviso_mar_bueno_ultimo_en: avisoT }), tarde), []);
});

test("marca: se guarda entera y el diario guarda como mucho 5 fechas", () => {
  const m = leerMarca({ [MARCA]: { d1: "2027-01-01T00:00:00Z", diario: ["x", "2026-01-01T00:00:00Z"] } });
  assert.deepEqual(m.diario, ["2026-01-01T00:00:00Z"]);
  const n = marcaTrasEnvio(m, "d7", AHORA);
  assert.equal(n.d1, "2027-01-01T00:00:00Z");
  assert.equal(n.d7, new Date(AHORA).toISOString());
  let d = { diario: [] };
  for (let i = 0; i < 7; i++) d = marcaTrasEnvio(d, "diario", AHORA + i, "aviso");
  assert.equal(d.diario.length, 5);
  assert.equal(d.diario_aviso, "aviso");
});

test("precios del día 7: los de su zona en precios-zonas.json; fundador solo si quedan plazas", () => {
  assert.deepEqual(preciosPremium(CONFIG, "es", "es", 10), { moneda: "EUR", mensual: "3,99 €", anual: "34,99 €", ahorro: 27, fundador: "29,99 €" });
  assert.equal(preciosPremium(CONFIG, "es", "es", 0).fundador, null);
  assert.equal(preciosPremium(CONFIG, "es", "es", null).fundador, null);
  assert.deepEqual(preciosPremium(CONFIG, "nz", "en", 5), { moneda: "NZD", mensual: "NZ$11.99", anual: "NZ$97.99", ahorro: 32, fundador: "NZ$83.99" });
  assert.equal(preciosPremium(CONFIG, null, "es"), null);
  // Spot y región: favorito, base o idioma (en inglés sin nada, no se adivina).
  const c = cuenta(1, {}, { base_lat: null, base_lon: null });
  assert.equal(spotYRegion(c, [{ spot_slug: "bakio" }]).spot.slug, "bakio");
  assert.equal(spotYRegion(c, [{ spot_slug: "bakio" }]).region, "es");
  assert.deepEqual(spotYRegion(c, []), { spot: null, region: "es" });
  assert.deepEqual(spotYRegion({ ...c, idioma: "en" }, []), { spot: null, region: null });
  assert.equal(spotYRegion(cuenta(1, {}, { base_lat: -45.87, base_lon: 170.5 }), []).region, "nz");
});

const PROHIBIDO = [
  /cuadrilla/i, /ahora es gratis/i, /pasa[n]? a ser gratis/i, /antes de pago/i, /ya no hace falta pagar/i,
  /now free/i, /no longer (need to )?pay/i, /agora é grátis/i, /passa[m]? a ser grátis/i,
  /pierdes|se acaba|caduca|últimos días|solo hoy|descuento|rebaja|oferta limitada|date prisa/i,
  /you lose|expires|last days|only today|discount|hurry/i, /perde|expira|últimos dias|só hoje|desconto/i,
  /fishbrain|windy|windguru|surfline|magicseaweed|tides4fishing|fishangler|navionics/i,
  /\d[\d.,]*\s*(usuarios|pescadores|users|anglers|utilizadores|personas)/i,
  /próximamente|coming soon|brevemente/i,
];
async function todos() {
  const baja = enlaceBaja(uid(1), await firmaBaja(uid(1), SECRETO), "es");
  const out = [];
  for (const idioma of ["es", "en", "pt"]) {
    out.push(emailD1({ idioma, faltan: ["spot", "aviso", "diario"], tokenMarBueno: TOKEN, baja }));
    for (const region of ["es", "nz"]) {
      const precios = preciosPremium(CONFIG, region, idioma, 3);
      out.push(emailD7({ idioma, spot: { slug: "bakio", nombre: "Bakio" }, region, precios, finPrueba: AHORA + 5 * D, camara: true, baja }));
      out.push(emailD7({ idioma, spot: null, region, precios: preciosPremium(CONFIG, region, idioma, 0), finPrueba: AHORA + 5 * D, baja }));
    }
    out.push(emailDiario({ idioma, baja }));
  }
  return out;
}

test("textos: reglas de palabras, por qué lo recibe y baja en un clic en los tres idiomas", async () => {
  for (const e of await todos()) {
    const texto = textoDesdeLineas(e.lineas);
    const html = htmlDesdeLineas(e.lineas, { titulo: e.asunto });
    for (const re of PROHIBIDO) assert.doesNotMatch(`${e.asunto}\n${texto}`, re, `${e.asunto}: ${re}`);
    assert.match(texto, /https:\/\/costaviva\.org\/baja-ciclo-vida\?u=[0-9a-f-]{36}&f=[0-9a-f]{32}&l=es/);
    assert.match(texto, /Recibes este email|You're getting this email|Recebe este email/);
    assert.match(e.cabeceras["List-Unsubscribe"], /^<https:\/\/costaviva\.org\/baja-ciclo-vida\?/);
    assert.equal(e.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    assert.ok(html.includes("baja-ciclo-vida"));
  }
  assert.throws(() => emailDiario({ baja: "https://otra.web/baja" }), /baja/);
});

test("textos: el del día 1 enseña solo lo que falta y el aviso va por /mar-bueno-si (consentimiento con el botón)", async () => {
  const baja = enlaceBaja(uid(1), await firmaBaja(uid(1), SECRETO), "es");
  const solo = textoDesdeLineas(emailD1({ faltan: ["diario"], baja }).lineas);
  assert.match(solo, /Apunta tu primera salida/);
  assert.doesNotMatch(solo, /Guarda tu spot|aviso de mar bueno/);
  const tres = textoDesdeLineas(emailD1({ faltan: ["spot", "aviso", "diario"], tokenMarBueno: TOKEN, baja }).lineas);
  assert.match(tres, new RegExp(`https://costaviva\\.org/mar-bueno-si\\?t=${TOKEN}&l=es`));
  assert.match(tres, /https:\/\/costaviva\.org\/tabla/);
  assert.throws(() => emailD1({ faltan: [], baja }), /sin pasos/);
});

test("textos: el del día 7 con su spot, la fecha de su prueba, precios reales y la cuenta gratuita en presente", async () => {
  const baja = enlaceBaja(uid(1), await firmaBaja(uid(1), SECRETO), "es");
  const e = emailD7({ spot: { slug: "bakio", nombre: "Bakio" }, region: "es", precios: preciosPremium(CONFIG, "es", "es", 3), finPrueba: Date.parse("2027-01-10T12:00:00Z"), camara: true, baja });
  const t = textoDesdeLineas(e.lineas);
  assert.equal(e.asunto, "Lo que Premium te da en Bakio");
  assert.match(t, /tu prueba de Premium sigue hasta el 10 de enero/);
  assert.match(t, /3,99 € al mes/);
  assert.match(t, /34,99 € al año \(ahorras un 27 %/);
  assert.match(t, /Precio de fundador: 29,99 €/);
  assert.match(t, /IVA incluido; se cancela cuando quieras/);
  assert.match(t, /también la de Bakio/);
  assert.match(t, /https:\/\/costaviva\.org\/\?spot=bakio/);
  assert.match(t, /https:\/\/costaviva\.org\/suscripcion/);
  assert.match(t, /con tu cuenta gratuita tienes/);
  const nz = textoDesdeLineas(emailD7({ idioma: "en", spot: null, region: "nz", precios: preciosPremium(CONFIG, "nz", "en", 0), finPrueba: AHORA, zona: "Pacific/Auckland", baja }).lineas);
  assert.match(nz, /NZ\$11\.99 a month/);
  assert.doesNotMatch(nz, /Founder/);
  assert.throws(() => emailD7({ region: "es", precios: null, finPrueba: AHORA, baja }), /precios/);
});

test("medición: campañas con el formato que acepta el contador (campanaValida)", () => {
  for (const c of Object.values(CAMPANAS)) assert.match(c, /^[a-z0-9][a-z0-9_-]{0,59}$/);
  assert.deepEqual(CAMPANAS, { d1: "vida-d1-primeros-pasos", d7: "vida-d7-premium", diario: "vida-diario-mar-bueno" });
});

test("baja firmada: solo apaga, solo con la firma de esa cuenta", async () => {
  const f = await firmaBaja(uid(1), SECRETO);
  assert.equal(await firmaBajaValida(uid(1), f, SECRETO), true);
  assert.equal(await firmaBajaValida(uid(2), f, SECRETO), false);
  assert.equal(await firmaBajaValida(uid(1), f, "otro"), false);
  assert.equal(await firmaBajaValida(uid(1), f, ""), false);
  const llamadas = [];
  const fetchImpl = async (url, op) => { llamadas.push({ url, op }); return { ok: true, status: 200 }; };
  assert.equal(await darDeBajaCicloVida({ CRON_SECRET: SECRETO, SUPABASE_SERVICE_ROLE_KEY: "k" }, uid(1), f, fetchImpl, AHORA), true);
  assert.equal(llamadas[0].op.method, "PUT");
  assert.deepEqual(JSON.parse(llamadas[0].op.body), { app_metadata: { [MARCA_BAJA]: new Date(AHORA).toISOString() } });
  assert.equal(await darDeBajaCicloVida({ CRON_SECRET: SECRETO, SUPABASE_SERVICE_ROLE_KEY: "k" }, uid(1), "0".repeat(32), fetchImpl), false);
  assert.equal(llamadas.length, 1);
  assert.match(paginaBaja(true, "pt"), /Feito/);
});

function supabaseFalso({ usuarios, perfiles, favoritos = [], salidas = [], eventos = [], suscripciones = [], fueraDeCiclo = false, plazas = 5 }) {
  const marcados = [];
  const rutas = [];
  const resp = (cuerpo, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
  const fetchImpl = async (url, op = {}) => {
    const u = String(url);
    rutas.push(u);
    if (u.includes("/auth/v1/admin/users?")) return resp({ users: usuarios });
    const m = u.match(/\/auth\/v1\/admin\/users\/([0-9a-f-]+)$/);
    if (m && op.method === "PUT") { marcados.push({ id: m[1], cuerpo: JSON.parse(op.body) }); return resp({}); }
    if (m) return resp(usuarios.find((x) => x.id === m[1]));
    if (u.includes("/rpc/fin_prueba_fuera_de_ciclo")) return resp(fueraDeCiclo);
    if (u.includes("/rpc/plazas_fundador_restantes")) return resp(plazas);
    if (u.includes("/rest/v1/perfiles")) return resp(perfiles);
    if (u.includes("/rest/v1/spots_favoritos")) return resp(favoritos);
    if (u.includes("/rest/v1/salidas_pesca")) return resp(salidas);
    if (u.includes("/rest/v1/eventos_uso")) return resp(eventos);
    if (u.includes("/rest/v1/suscripciones")) return resp(suscripciones);
    return resp([]);
  };
  return { fetchImpl, marcados, rutas };
}
const sinPausa = async () => {};

test("endpoint: envía con campaña y baja, apunta tras Resend y solo devuelve recuentos", async () => {
  const alta7 = new Date(AHORA - 7.5 * D).toISOString();
  const datos = {
    usuarios: [usuario(1), usuario(2), usuario(3, { app_metadata: { [MARCA_BAJA]: "2027-01-01" } })],
    perfiles: [perfil(1), perfil(2, { creado_en: alta7 }), perfil(3)],
    favoritos: [{ user_id: uid(2), spot_slug: "bakio" }],
    eventos: [{ user_id: uid(2), creado_en: new Date(AHORA - 3 * D).toISOString() }],
  };
  const sb = supabaseFalso(datos);
  const enviados = [];
  const r = await ejecutarCicloVida({ env: ENV, ahora: AHORA, fetchImpl: sb.fetchImpl, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; }, pausa: sinPausa, config: CONFIG });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.enviados, { d1: 1, d7: 1, diario: 0 });
  assert.deepEqual(enviados.map((e) => e.campana), ["vida-d1-primeros-pasos", "vida-d7-premium"]);
  assert.match(enviados[1].subject, /Lo que Premium te da en Bakio/);
  assert.match(enviados[1].text, /29,99 €/);
  assert.ok(enviados[0].html.includes("<!doctype html>"));
  assert.match(enviados[0].headers["List-Unsubscribe"], new RegExp(`baja-ciclo-vida\\?u=${uid(1)}&f=[0-9a-f]{32}&l=es`));
  assert.equal(sb.marcados.length, 2);
  assert.ok(sb.marcados[0].cuerpo.app_metadata[MARCA].d1);
  assert.ok(sb.marcados[1].cuerpo.app_metadata[MARCA].d7);
  const cuerpo = JSON.stringify(r.cuerpo);
  assert.doesNotMatch(cuerpo, /@|0000-4000|bakio/i, "ni emails, ni ids, ni spots en la respuesta");
  // La lista de tablas se pide solo para las cuentas que pueden recibir algo.
  assert.ok(sb.rutas.some((x) => x.includes("spots_favoritos") && x.includes(uid(2)) && !x.includes(uid(3))));
});

test("endpoint: Resend falla = no se apunta; fuera del ciclo de la prueba = sin el del día 7; guarda de volumen", async () => {
  const alta7 = new Date(AHORA - 7.5 * D).toISOString();
  const base = { usuarios: [usuario(1)], perfiles: [perfil(1, { creado_en: alta7 })], eventos: [{ user_id: uid(1), creado_en: new Date(AHORA - 3 * D).toISOString() }] };
  const sb = supabaseFalso(base);
  const r = await ejecutarCicloVida({ env: ENV, ahora: AHORA, fetchImpl: sb.fetchImpl, enviar: async () => ({ ok: false }), pausa: sinPausa, config: CONFIG });
  assert.equal(r.status, 502);
  assert.equal(sb.marcados.length, 0);

  const sb2 = supabaseFalso({ ...base, fueraDeCiclo: true });
  const enviados = [];
  const r2 = await ejecutarCicloVida({ env: ENV, ahora: AHORA, fetchImpl: sb2.fetchImpl, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; }, pausa: sinPausa, config: CONFIG });
  assert.equal(r2.cuerpo.fuera_de_ciclo, 1);
  assert.equal(enviados.length, 0);

  const muchos = Array.from({ length: LIMITE + 1 }, (_, i) => i + 1);
  const sb3 = supabaseFalso({ usuarios: muchos.map((n) => usuario(n)), perfiles: muchos.map((n) => perfil(n)) });
  const r3 = await ejecutarCicloVida({ env: ENV, ahora: AHORA, fetchImpl: sb3.fetchImpl, enviar: async () => { throw new Error("no debe enviar"); }, pausa: sinPausa, config: CONFIG });
  assert.equal(r3.status, 502);
  assert.equal(r3.cuerpo.error, "guarda de volumen");
});

test("cableado: rutas en la lista blanca, el cron lo llama, el endpoint pasa por el secreto, y la privacidad lo cuenta", () => {
  assert.equal(esRutaPermitida("/avisar-ciclo-vida"), true);
  assert.equal(esRutaPermitida("/baja-ciclo-vida"), true);
  assert.match(leer(".github/workflows/notificar-altas.yml"), /llamar avisar-ciclo-vida \|\| \{ fallo=1; break; \}/);
  const ep = leer("functions/avisar-ciclo-vida.js");
  assert.match(ep, /secretoValido\(request\.headers\.get\("X-Cron-Secret"\), env\.CRON_SECRET\)/);
  assert.match(leer("privacidad.html"), /primeros pasos/);
  assert.match(leer("en/privacy.html"), /first steps/);
  assert.match(leer("pt/privacidade.html"), /primeiros passos/);
});
