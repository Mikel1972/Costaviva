// Email de novedades, envío único y a mano (2026-12-24): a quién, textos
// es/en/pt (solo lo que ya está en producción), baja firmada en un clic y el
// endpoint contar/enviar. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  elegirNovedades, emailNovedades, escamasActivo, firmaBaja, firmaBajaValida, enlaceBajaNovedades, paginaBajaNovedades, ID_NOVEDADES,
} from "../functions/_lib/novedades.js";
import { htmlDesdeLineas, textoDesdeLineas } from "../functions/_lib/email-html.js";
import { ejecutarNovedades, LIMITE_POR_PASADA, CAMPANA } from "../functions/novedades-envio-unico.js";
import { darDeBajaNovedades } from "../functions/baja-novedades.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const AHORA = Date.parse("2026-12-24T12:00:00Z");
const DIA = 86400000;
const SECRETO = "secreto-de-prueba";
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const usuario = (n, extra = {}) => ({ id: uid(n), email: `u${n}@x.test`, email_confirmed_at: "2026-12-01T00:00:00Z", user_metadata: { idioma: "es" }, app_metadata: {}, ...extra });
const perfil = (n, extra = {}) => ({ id: uid(n), creado_en: new Date(AHORA - 3 * DIA).toISOString(), aprobado: true, ...extra });
const viejo = new Date(AHORA - 40 * DIA).toISOString();

test("a quién: en prueba o con Premium, email confirmado; nunca bajas, borradas, bloqueadas, pausadas, admin ni repetidos", () => {
  const usuarios = [
    usuario(1),                                                    // prueba
    usuario(2, { user_metadata: { idioma: "pt" } }),               // Premium (activa)
    usuario(3),                                                    // prueba terminada sin pagar → no
    usuario(4, { email_confirmed_at: null }),                      // sin confirmar → no
    usuario(5, { deleted_at: "2026-12-20T00:00:00Z" }),            // borrada → no
    usuario(6, { banned_until: "2099-01-01T00:00:00Z" }),          // bloqueada → no
    usuario(7),                                                    // pausada → no
    usuario(8),                                                    // baja del aviso de mar bueno → no
    usuario(9, { app_metadata: { baja_novedades: "2026-12-24" } }), // baja de novedades → no
    usuario(10, { app_metadata: { novedades: { [ID_NOVEDADES]: "2026-12-24" } } }), // ya lo recibió → no
    usuario(11, { email: "jefe@costaviva.test" }),                 // admin → no
    usuario(12, { email: "jefe+prueba@costaviva.test" }),          // alias del admin → no
    usuario(13),                                                   // Bizum caducado → no
    usuario(14, { user_metadata: { idioma: "en" } }),              // Bizum en vigor → Premium
    usuario(15),                                                   // sin perfil → no
  ];
  const perfiles = [
    perfil(1), perfil(2, { creado_en: viejo }), perfil(3, { creado_en: viejo }), perfil(4), perfil(5), perfil(6),
    perfil(7, { aprobado: false }), perfil(8, { aviso_mar_bueno_baja_en: "2026-12-10" }), perfil(9), perfil(10),
    perfil(11), perfil(12), perfil(13, { creado_en: viejo }), perfil(14, { creado_en: viejo }),
  ];
  const suscripciones = [
    { user_id: uid(2), estado: "active" },
    { user_id: uid(13), estado: "active", metodo_pago: "bizum", periodo_actual_fin: "2026-12-01T00:00:00Z" },
    { user_id: uid(14), estado: "active", metodo_pago: "bizum", periodo_actual_fin: "2027-06-01T00:00:00Z" },
  ];
  const lista = elegirNovedades({ usuarios, perfiles, suscripciones, ahora: AHORA, adminEmail: "jefe@costaviva.test" });
  assert.deepEqual(lista.map((u) => [u.id, u.tipo, u.idioma]), [[uid(1), "prueba", "es"], [uid(2), "premium", "pt"], [uid(14), "premium", "en"]]);
});

test("textos: «Seguimos evolucionando…», índice de mar 0-100 con «no salgas», la Comunidad y la baja (es/en/pt)", () => {
  const baja = enlaceBajaNovedades(uid(1), "a".repeat(32), "es");
  const es = emailNovedades({ idioma: "es", tipo: "prueba", conSpotGratis: true, baja });
  assert.equal(es.asunto, "Seguimos evolucionando para que Costaviva te sea aún más útil");
  const t = textoDesdeLineas(es.lineas);
  assert.match(t, /^Hola,\n\nSeguimos evolucionando para que Costaviva te sea aún más útil\. Esto es lo nuevo:/);
  assert.match(t, /Índice de mar de 0 a 100\n.*«no salgas»/);
  assert.match(t, /👉 Abrir la Comunidad: https:\/\/costaviva\.org\/comunidad/);
  assert.match(t, /Publica tus capturas desde el diario.*por especie y por zona.*se revisa/);
  assert.match(t, /Podrás quedarte un spot gratis para siempre/);
  assert.match(t, /Darme de baja de las novedades: https:\/\/costaviva\.org\/baja-novedades\?u=/);
  assert.doesNotMatch(t, /^# /m, "el texto plano sin almohadillas");
  assert.equal(es.cabeceras["List-Unsubscribe"], `<${baja}>`);
  assert.equal(es.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  // Premium o el spot gratis apagado: sin la línea del spot.
  assert.doesNotMatch(textoDesdeLineas(emailNovedades({ idioma: "es", tipo: "premium", conSpotGratis: true, baja }).lineas), /spot gratis/);
  assert.doesNotMatch(textoDesdeLineas(emailNovedades({ idioma: "es", tipo: "prueba", conSpotGratis: false, baja }).lineas), /spot gratis/);
  const en = textoDesdeLineas(emailNovedades({ idioma: "en", tipo: "prueba", conSpotGratis: true, baja }).lineas);
  assert.match(en, /We keep improving Costaviva to make it even more useful for you/);
  assert.match(en, /"stay home"/);
  const pt = textoDesdeLineas(emailNovedades({ idioma: "pt", tipo: "premium", baja }).lineas);
  assert.match(pt, /Continuamos a evoluir para que a Costaviva lhe seja ainda mais útil/);
  assert.match(pt, /«não saia»/);
  // Nada de lo que aún no está publicado, nada de precios ni urgencia.
  for (const l of ["es", "en", "pt"]) for (const tipo of ["prueba", "premium"]) {
    const x = textoDesdeLineas(emailNovedades({ idioma: l, tipo, conSpotGratis: true, baja }).lineas);
    assert.doesNotMatch(x, /Escamas|Florida|EE\. ?UU|Estados Unidos|USA|United States|EUA/i);
    assert.doesNotMatch(x, /€|descuento|discount|desconto|oferta|última|last chance/i);
  }
  assert.throws(() => emailNovedades({ idioma: "es", baja: null }));
});

test("Escamas: solo con ESCAMAS_ACTIVO; niveles con meses de Premium, ranking por país, récord y enlace a las bases (es/en/pt)", () => {
  const baja = enlaceBajaNovedades(uid(1), "a".repeat(32), "es");
  assert.doesNotMatch(textoDesdeLineas(emailNovedades({ idioma: "es", baja }).lineas), /Escamas/);
  const es = textoDesdeLineas(emailNovedades({ idioma: "es", conEscamas: true, baja }).lineas);
  assert.match(es, /🐟 Escamas\nGana escamas compartiendo tus capturas en la Comunidad.*Marinero, 1 mes; Patrón, 3 meses; Capitán, 1 año.*ranking mensual por país y récord por especie verificado/);
  assert.match(es, /Bases de Escamas: https:\/\/costaviva\.org\/escamas-bases/);
  assert.match(textoDesdeLineas(emailNovedades({ idioma: "en", conEscamas: true, baja }).lineas), /Sailor, 1 month; Skipper, 3 months; Captain, 1 year[\s\S]*\/en\/scales-rules/);
  assert.match(textoDesdeLineas(emailNovedades({ idioma: "pt", conEscamas: true, baja }).lineas), /Marinheiro, 1 mês; Mestre, 3 meses; Capitão, 1 ano[\s\S]*\/pt\/regras-escamas/);
  assert.equal(escamasActivo({ ESCAMAS_ACTIVO: "true" }), true);
  assert.equal(escamasActivo({}), false);
});

test("HTML: títulos, botones y la baja en el pie, sin almohadillas ni URLs largas a la vista", () => {
  const baja = enlaceBajaNovedades(uid(1), "a".repeat(32), "es");
  const e = emailNovedades({ idioma: "es", tipo: "prueba", conSpotGratis: true, baja });
  const html = htmlDesdeLineas(e.lineas, { idioma: "es", titulo: e.asunto });
  assert.match(html, /<p style="margin:18px 0 4px;[^"]*">🌊 Índice de mar de 0 a 100<\/p>/);
  assert.match(html, /<a href="https:\/\/costaviva\.org\/comunidad"[^>]*>Abrir la Comunidad<\/a>/);
  assert.match(html, /<a href="https:\/\/costaviva\.org\/baja-novedades\?u=[^"]+"[^>]*>Darme de baja de las novedades<\/a>/);
  assert.doesNotMatch(html, /># /);
});

test("baja firmada: solo vale la firma de esa cuenta; apaga en app_metadata", async () => {
  const f = await firmaBaja(uid(1), SECRETO);
  assert.match(f, /^[0-9a-f]{32}$/);
  assert.equal(await firmaBajaValida(uid(1), f, SECRETO), true);
  assert.equal(await firmaBajaValida(uid(2), f, SECRETO), false);
  assert.equal(await firmaBajaValida(uid(1), f, "otro"), false);
  assert.equal(await firmaBajaValida(uid(1), "x", SECRETO), false);
  const llamadas = [];
  const fetchImpl = async (url, opc) => { llamadas.push({ url, opc }); return { ok: true, status: 200 }; };
  assert.equal(await darDeBajaNovedades({ CRON_SECRET: SECRETO, SUPABASE_SERVICE_ROLE_KEY: "k" }, uid(1), f, fetchImpl, AHORA), true);
  assert.match(llamadas[0].url, new RegExp(`/auth/v1/admin/users/${uid(1)}$`));
  assert.deepEqual(JSON.parse(llamadas[0].opc.body), { app_metadata: { baja_novedades: "2026-12-24T12:00:00.000Z" } });
  assert.equal(await darDeBajaNovedades({ CRON_SECRET: SECRETO, SUPABASE_SERVICE_ROLE_KEY: "k" }, uid(2), f, fetchImpl), false);
  assert.match(paginaBajaNovedades(true, "pt"), /cancelámos a receção das novidades/);
  for (const r of ["/novedades-envio-unico", "/baja-novedades"]) assert.equal(esRutaPermitida(r), true, r);
});

// Supabase de mentira para el endpoint.
function supabaseFalso({ usuarios, perfiles, suscripciones }) {
  const marcados = [];
  const fetchImpl = async (url, opc = {}) => {
    const u = new URL(url);
    const r = (v) => ({ ok: true, status: 200, json: async () => v, text: async () => JSON.stringify(v) });
    if (u.pathname === "/auth/v1/admin/users") return r({ users: usuarios });
    if (u.pathname.startsWith("/auth/v1/admin/users/")) { marcados.push({ id: u.pathname.split("/").pop(), cuerpo: JSON.parse(opc.body) }); return r({}); }
    if (u.pathname === "/rest/v1/perfiles") return r(perfiles);
    if (u.pathname === "/rest/v1/suscripciones") return r(suscripciones);
    throw new Error(`inesperado ${url}`);
  };
  return { fetchImpl, marcados };
}
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r", CRON_SECRET: SECRETO, ADMIN_EMAIL: "jefe@costaviva.test" };

test("endpoint: contar no envía (solo números); enviar manda con campaña y baja y apunta tras Resend; guarda de volumen", async () => {
  const datos = {
    usuarios: [usuario(1), usuario(2, { user_metadata: { idioma: "en" }, app_metadata: { novedades: { "2026-01": "x" } } })],
    perfiles: [perfil(1), perfil(2, { creado_en: viejo })],
    suscripciones: [{ user_id: uid(2), estado: "trialing" }],
  };
  const sb = supabaseFalso(datos);
  const enviados = [];
  const enviar = async (_env, m) => { enviados.push(m); return { ok: true }; };
  const sinPausa = async () => {};
  const c = await ejecutarNovedades({ env: ENV, modo: "contar", ahora: AHORA, fetchImpl: sb.fetchImpl, enviar, pausa: sinPausa });
  assert.deepEqual(c.cuerpo, { modo: "contar", cuentas: 2, en_prueba: 1, premium: 1, idiomas: { es: 1, en: 1, pt: 0 }, con_spot_gratis: false, con_escamas: false });
  assert.equal(enviados.length, 0);
  assert.doesNotMatch(JSON.stringify(c.cuerpo), /@/);

  const e = await ejecutarNovedades({ env: { ...ENV, SPOT_GRATIS_ACTIVO: "true" }, modo: "enviar", ahora: AHORA, fetchImpl: sb.fetchImpl, enviar, pausa: sinPausa });
  assert.equal(e.status, 200);
  assert.equal(e.cuerpo.enviados, 2);
  assert.equal(enviados[0].campana, CAMPANA);
  assert.equal(CAMPANA, "novedades-2026-12");
  assert.match(enviados[0].text, /Podrás quedarte un spot gratis/);
  assert.doesNotMatch(enviados[0].text, /Escamas/, "ESCAMAS_ACTIVO apagado");
  assert.match(enviados[1].subject, /We keep improving/);
  assert.ok(enviados[0].html.includes("<!doctype html>"));
  assert.match(enviados[0].headers["List-Unsubscribe"], new RegExp(`baja-novedades\\?u=${uid(1)}&f=[0-9a-f]{32}&l=es`));
  // Lo enviado se apunta sin perder lo que ya había en app_metadata.novedades.
  assert.deepEqual(sb.marcados[1], { id: uid(2), cuerpo: { app_metadata: { novedades: { "2026-01": "x", [ID_NOVEDADES]: "2026-12-24T12:00:00.000Z" } } } });

  // Resend falla: no se apunta.
  const sb2 = supabaseFalso(datos);
  const f = await ejecutarNovedades({ env: ENV, modo: "enviar", ahora: AHORA, fetchImpl: sb2.fetchImpl, enviar: async () => ({ ok: false, error: "x" }), pausa: sinPausa });
  assert.equal(f.status, 502);
  assert.equal(sb2.marcados.length, 0);

  // Guarda de volumen.
  const muchos = Array.from({ length: LIMITE_POR_PASADA + 1 }, (_, i) => i + 100);
  const sb3 = supabaseFalso({ usuarios: muchos.map((n) => usuario(n)), perfiles: muchos.map((n) => perfil(n)), suscripciones: [] });
  const g = await ejecutarNovedades({ env: ENV, modo: "enviar", ahora: AHORA, fetchImpl: sb3.fetchImpl, enviar, pausa: sinPausa });
  assert.equal(g.status, 502);
  assert.equal(g.cuerpo.enviados, 0);
  assert.equal((await ejecutarNovedades({ env: ENV, modo: "otro", fetchImpl: sb.fetchImpl })).status, 400);
});

test("workflow: solo a mano, contar → enviar escribiendo «enviar»; ningún cron lo llama", () => {
  const wf = readFileSync(new URL("../.github/workflows/novedades-envio-unico.yml", import.meta.url), "utf8");
  assert.match(wf, /on:\n  workflow_dispatch:/);
  assert.doesNotMatch(wf, /schedule:|push:|pull_request:/);
  assert.match(wf, /if \[ "\$MODO" = "enviar" \] && \[ "\$CONFIRMACION" != "enviar" \]/);
  assert.match(wf, /default: "contar"/);
  const notificar = readFileSync(new URL("../.github/workflows/notificar-altas.yml", import.meta.url), "utf8");
  assert.doesNotMatch(notificar, /novedades-envio-unico/);
});

// Regla de Mikel (2026-12-24): nunca frases en negativo en estos emails ni
// en sus páginas (bienvenida, novedades, «¿No quieres seguir gratis…?» —la
// pregunta de su asunto es suya— y /mar-bueno-si).
import { emailBienvenida } from "../functions/avisar-fin-prueba.js";
import { emailOfertaSpotGratis, paginaBajaSpotGratis, paginaEnlaceNoValido } from "../functions/_lib/spot-gratis.js";
import { paginaPregunta, paginaHecho, paginaSinSpot, paginaYaActivo, paginaNoValido } from "../functions/_lib/mar-bueno-si.js";
test("sin frases en negativo: ni «No quiero», ni «no se cobra/borra», ni «Ahora no» (es/en/pt)", () => {
  const NEGATIVO = /No quiero|I don't|Não quero|no se cobra|no se borra|nothing is (charged|deleted)|não se (cobra|apaga)|Ahora no|Not now|Agora não|no te enviaremos|won't send|will not send|não lhe enviaremos|no es válido|not valid|não é válido|no tienes que|don't need to|não precisa/i;
  const TOKEN_X = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c";
  const baja = enlaceBajaNovedades(uid(1), "a".repeat(32), "es");
  const spot = { slug: "mundaka", nombre: "Mundaka" };
  for (const l of ["es", "en", "pt"]) {
    const textos = [
      emailBienvenida("2027-01-07T10:00:00Z", l, "https://costaviva.org/mar-bueno-si?t=x").cuerpo,
      textoDesdeLineas(emailNovedades({ idioma: l, tipo: "prueba", conSpotGratis: true, conEscamas: true, baja }).lineas),
      emailOfertaSpotGratis({ tipo: "unico", idioma: l, token: TOKEN_X, spot }).cuerpo,
      emailOfertaSpotGratis({ tipo: "fin", idioma: l, token: TOKEN_X, spot }).cuerpo,
      paginaPregunta({ idioma: l, token: TOKEN_X, spot, nuevoFavorito: true }), paginaHecho({ idioma: l, spot }),
      paginaSinSpot({ idioma: l }), paginaYaActivo({ idioma: l, spot }), paginaNoValido(l),
      paginaBajaNovedades(true, l), paginaBajaNovedades(false, l), paginaBajaSpotGratis(true, l), paginaBajaSpotGratis(false, l), paginaEnlaceNoValido(l),
    ];
    for (const t of textos) assert.doesNotMatch(t, NEGATIVO, `${l}: ${(t.match(NEGATIVO) || [])[0]}`);
  }
});
