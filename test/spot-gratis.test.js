// Plan gratis con un spot (2026-12-24): qué se ve, los tres emails, los
// enlaces de un clic, el envío único y la migración. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { esSpotGratis, pescaEn, ofertaSpotGratis, premiumEn } from "../assets/js/plan.js";
import {
  emailOfertaSpotGratis, emailRecordatorioSpotGratis, sugerirSpot, enlaceElegir, enlaceBaja,
  spotGratisActivo, nombreSpotRecordatorio, paginaBajaSpotGratis,
} from "../functions/_lib/spot-gratis.js";
import { resolverSpotGratis } from "../functions/spot-gratis.js";
import { darDeBajaSpotGratis } from "../functions/baja-spot-gratis.js";
import { ejecutarEnvioUnico, LIMITE_POR_PASADA } from "../functions/spot-gratis-envio-unico.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const TOKEN = "3f2b8c1e-4d5a-4b6c-9e7f-0a1b2c3d4e5f";
const MIG = readFileSync(new URL("../supabase/migrations/20261224120000_spot_gratis.sql", import.meta.url), "utf8");
const GRATIS = { plan: "gratis", premium: false, con_acceso: false, spot_gratis: { slug: "mundaka", ubicacion_id: null }, spot_gratis_ofrecido: true, spot_gratis_cambio_desde: "2027-01-20T10:00:00Z" };

test("plan: en su spot gratis, índice de pesca; en los demás, no", () => {
  assert.equal(esSpotGratis(GRATIS, { slug: "mundaka" }), true);
  assert.equal(esSpotGratis(GRATIS, { slug: "bakio" }), false);
  assert.equal(pescaEn(GRATIS, "es", { slug: "mundaka" }), true);
  assert.equal(pescaEn(GRATIS, "es", { slug: "bakio" }), false);
  // Webcams y lo demás siguen siendo Premium.
  assert.equal(premiumEn(GRATIS, "es"), false);
  // Una ubicación propia se compara por su uuid, no por slug.
  const prop = { ...GRATIS, spot_gratis: { slug: null, ubicacion_id: TOKEN } };
  assert.equal(esSpotGratis(prop, { slug: TOKEN, esUsuario: true }), true);
  assert.equal(esSpotGratis(prop, { id: TOKEN, tipo: "propio" }), true);
  assert.equal(esSpotGratis(prop, { slug: TOKEN }), false);
  // En la prueba o con Premium no cuenta (tienen todo); sin estado, se ve todo.
  assert.equal(esSpotGratis({ ...GRATIS, plan: "prueba" }, { slug: "mundaka" }), false);
  assert.equal(pescaEn(null, "es", { slug: "bakio" }), true);
});

test("plan: oferta en la ficha según lo que tenga", () => {
  const ahora = new Date("2027-01-01T00:00:00Z");
  assert.equal(ofertaSpotGratis(GRATIS, { slug: "mundaka" }, ahora), "suyo");
  assert.equal(ofertaSpotGratis(GRATIS, { slug: "bakio" }, ahora), "otro");
  assert.equal(ofertaSpotGratis(GRATIS, { slug: "bakio" }, new Date("2027-02-01T00:00:00Z")), "cambiar");
  assert.equal(ofertaSpotGratis({ ...GRATIS, spot_gratis: null }, { slug: "bakio" }, ahora), "elegir");
  // Nuevo plan gratis (2027-01-03): sin email de la oferta también se ofrece
  // (la app la marca antes con /spot-gratis-ofrecer).
  assert.equal(ofertaSpotGratis({ ...GRATIS, spot_gratis: null, spot_gratis_ofrecido: false }, { slug: "bakio" }, ahora), "elegir");
  assert.equal(ofertaSpotGratis({ ...GRATIS, plan: "premium" }, { slug: "bakio" }, ahora), null);
});

test("sugerencia: primer favorito; si no, el spot más cercano a la base (≤ 40 km); si no, ninguno", () => {
  assert.equal(sugerirSpot({ favorito_slug: "bakio" }).slug, "bakio");
  assert.equal(sugerirSpot({ favorito_slug: "no-existe", base_lat: 43.405, base_lon: -2.699 }).slug, "mundaka");
  assert.equal(sugerirSpot({ base_lat: 40.4, base_lon: -3.7 }), null); // Madrid
  assert.equal(sugerirSpot({}), null);
});

test("email del día 14 (personal de Mikel, 2026-12-26): asunto, texto aprobado, enlace del mapa con su token y precios de siempre", () => {
  const es = emailOfertaSpotGratis({ tipo: "fin", idioma: "es", token: TOKEN, spot: { slug: "mundaka", nombre: "Mundaka" } });
  assert.equal(es.asunto, "Te regalamos tu spot, gratis y para siempre 🎣");
  const mapa = `https://costaviva.org/spot-gratis?t=${TOKEN}&l=es`;
  const baja = `https://costaviva.org/baja-spot-gratis?t=${TOKEN}&l=es`;
  assert.equal(es.cuerpo, [
    "Hola:",
    "",
    "Soy Mikel, de Costaviva. Gracias por probar la app estos 14 días.",
    "",
    "Tu cuenta sigue activa en el plan gratuito, con el mapa, las mareas, el índice de mar, el diario de pesca, los grupos y las escamas. Y como regalo, elige tu spot y tendrás su índice de pesca gratis para siempre:",
    "",
    `👉 Elegir mi spot gratis: ${mapa}`,
    "",
    "Es un clic y puedes cambiarlo una vez al mes. Tus salidas, capturas y fotos siguen guardadas.",
    "",
    "Me ayudaría mucho saber tu opinión: ¿qué es lo que más te ha servido y qué te gustaría que tuviera la app? Responde a este email; lo leo yo.",
    "",
    "Si algún día quieres todos tus spots, 7 días de previsión, webcams y capas del mar, tienes Premium, más potente y especializado, para quien pesca de verdad: https://costaviva.org/suscripcion (3,99 €/mes o 34,99 €/año, IVA incluido; se cancela cuando quieras)",
    "",
    "¡Buena pesca!",
    "Mikel — Costaviva",
    "",
    "—",
    "Recibes este email porque tienes una cuenta de Costaviva en el plan gratuito.",
    `Darme de baja de estos emails: ${baja}`,
  ].join("\n"));
  // El enlace es el del mapa (el texto dice «Elegir»), nunca uno que elija solo.
  assert.doesNotMatch(es.cuerpo, /&s=/);
  // HTML: botón al mapa y enlace a los planes.
  assert.match(es.html, /<a href="https:\/\/costaviva\.org\/spot-gratis\?t=[^"]+&amp;l=es"[^>]*>Elegir mi spot gratis<\/a>/);
  assert.match(es.html, /<a href="https:\/\/costaviva\.org\/suscripcion"[^>]*>Planes Premium<\/a>/);
  assert.throws(() => emailOfertaSpotGratis({ tipo: "fin", token: "x" }));
});

test("email del día 14: de Mikel, con respuesta a datos@, en positivo y con baja en un clic (es/en/pt)", () => {
  const casos = [
    ["es", "Te regalamos tu spot, gratis y para siempre 🎣", /^Hola:\n\nSoy Mikel, de Costaviva\./, "👉 Elegir mi spot gratis: ", /¡Buena pesca!\nMikel — Costaviva/],
    ["en", "We're giving you your spot, free forever 🎣", /^Hi,\n\nI'm Mikel, from Costaviva\./, "👉 Choose my free spot: ", /Tight lines!\nMikel — Costaviva/],
    ["pt", "Oferecemos-lhe o seu pesqueiro, grátis e para sempre 🎣", /^Olá,\n\nSou o Mikel, da Costaviva\./, "👉 Escolher o meu pesqueiro grátis: ", /Boa pesca!\nMikel — Costaviva/],
  ];
  for (const [l, asunto, inicio, boton, firma] of casos) {
    const e = emailOfertaSpotGratis({ tipo: "fin", idioma: l, token: TOKEN });
    assert.equal(e.asunto, asunto);
    assert.equal(e.remitente, "Mikel — Costaviva <datos@costaviva.org>");
    assert.equal(e.responderA, "datos@costaviva.org");
    assert.match(e.cuerpo, inicio);
    assert.match(e.cuerpo, firma);
    assert.ok(e.cuerpo.includes(`${boton}https://costaviva.org/spot-gratis?t=${TOKEN}&l=${l}`), l);
    assert.match(e.cuerpo, /https:\/\/costaviva\.org\/suscripcion \(/);
    // En positivo: nada de «ha terminado» / «has ended» / «terminou».
    assert.doesNotMatch(e.asunto, /termin|ended|acab/i);
    assert.doesNotMatch(e.cuerpo, /ha terminado|has ended|terminou/i);
    // Baja en un clic y List-Unsubscribe.
    const baja = `https://costaviva.org/baja-spot-gratis?t=${TOKEN}&l=${l}`;
    assert.ok(e.cuerpo.includes(baja), l);
    assert.equal(e.cabeceras["List-Unsubscribe"], `<${baja}>`);
    assert.equal(e.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  }
  assert.match(emailOfertaSpotGratis({ tipo: "fin", idioma: "pt", token: TOKEN }).cuerpo, /3,99 €\/mês ou 34,99 €\/ano/);
  assert.match(emailOfertaSpotGratis({ tipo: "fin", idioma: "en", token: TOKEN }).cuerpo, /prices in your currency/);
  // El envío único sigue saliendo con el remitente de siempre.
  assert.equal(emailOfertaSpotGratis({ tipo: "unico", token: TOKEN }).remitente, undefined);
});

test("avisar-fin-prueba pasa el remitente y la respuesta del email al helper", () => {
  const src = readFileSync(new URL("../functions/avisar-fin-prueba.js", import.meta.url), "utf8");
  assert.match(src, /enviarEmail\(env, \{ from: remitente, replyTo: responderA,/);
});

test("envío único (no renovaron): «¿No quieres seguir gratis…?», qué incluye gratis, el mismo enlace y baja (es/en/pt)", () => {
  const casos = [
    ["es", "¿No quieres seguir gratis, con funciones limitadas, para siempre?", /^Hola,\n\nTu prueba de Costaviva terminó, pero puedes seguir gratis para siempre, con el mapa, las mareas, el índice de mar, el diario de pesca, los grupos, las escamas y tu spot con su índice de pesca de hoy y mañana\./],
    ["en", "Want to keep using Costaviva for free, with limited features, forever?", /^Hi,\n\nYour Costaviva trial has ended, but you can keep using it for free, forever, with the map, tides, the sea index, the fishing log, groups, scales and your own spot with its fishing score for today and tomorrow\./],
    ["pt", "Não quer continuar grátis, com funcionalidades limitadas, para sempre?", /^Olá,\n\nA sua experiência da Costaviva terminou, mas pode continuar grátis para sempre, com o mapa, as marés, o índice de mar, o diário de pesca, os grupos, as escamas e o seu pesqueiro com o índice de pesca de hoje e amanhã\./],
  ];
  for (const [l, asunto, inicio] of casos) {
    const e = emailOfertaSpotGratis({ tipo: "unico", idioma: l, token: TOKEN, spot: { slug: "bakio", nombre: "Bakio" } });
    assert.equal(e.asunto, asunto);
    assert.match(e.cuerpo, inicio);
    assert.match(e.cuerpo, new RegExp(`spot-gratis\\?t=${TOKEN}&s=bakio&l=${l}`));
    // Sin repetir la frase de la oferta del día 14.
    assert.doesNotMatch(e.cuerpo, /Además, puedes|You can also keep|Pode ainda ficar/);
    // Baja en un clic (la del recordatorio) y List-Unsubscribe.
    assert.match(e.cuerpo, new RegExp(`baja-spot-gratis\\?t=${TOKEN}&l=${l}`));
    assert.equal(e.cabeceras["List-Unsubscribe"], `<https://costaviva.org/baja-spot-gratis?t=${TOKEN}&l=${l}>`);
    assert.equal(e.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
    // HTML con botón y sin la URL larga a la vista.
    assert.match(e.html, /<a href="https:\/\/costaviva\.org\/spot-gratis\?t=[^"]+"[^>]*>(Quedarme|Keep|Ficar com) Bakio<\/a>/);
  }
});

test("recordatorio de los 30 días: uno solo, con baja en un clic y List-Unsubscribe (es/en/pt)", () => {
  for (const l of ["es", "en", "pt"]) {
    const e = emailRecordatorioSpotGratis({ idioma: l, token: TOKEN, nombre: "Mundaka" });
    assert.match(e.asunto, /Mundaka/);
    assert.match(e.cuerpo, new RegExp(`https://costaviva\\.org/baja-spot-gratis\\?t=${TOKEN}&l=${l}`));
    assert.equal(e.cabeceras["List-Unsubscribe"], `<${enlaceBaja(TOKEN, l)}>`);
    assert.equal(e.cabeceras["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  }
  assert.match(emailRecordatorioSpotGratis({ token: TOKEN, nombre: "Mundaka" }).cuerpo, /único recordatorio de este tipo/);
  assert.equal(nombreSpotRecordatorio({ spot_slug: "mundaka" }), "Mundaka");
  assert.equal(nombreSpotRecordatorio({ spot_slug: null, ubicacion_nombre: "Mi roca" }), "Mi roca");
});

function rpcFalso(respuestas) {
  const llamadas = [];
  const fetchImpl = async (url, opc) => {
    const nombre = url.split("/rpc/")[1];
    llamadas.push({ nombre, cuerpo: JSON.parse(opc.body || "{}") });
    const r = respuestas[nombre];
    const v = typeof r === "function" ? r(JSON.parse(opc.body || "{}")) : r;
    return { ok: v !== undefined, status: v === undefined ? 404 : 200, json: async () => v, text: async () => JSON.stringify(v ?? "Could not find") };
  };
  return { fetchImpl, llamadas };
}
const ENV = { SPOT_GRATIS_ACTIVO: "true", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r" };

test("enlace del email: elige el spot y abre la app en él; sin spot, el mapa; apagado, solo la app", async () => {
  const { fetchImpl, llamadas } = rpcFalso({ elegir_spot_gratis_por_token: { ok: true } });
  assert.deepEqual(await resolverSpotGratis({ env: ENV, token: TOKEN, slug: "mundaka", fetchImpl }), { ruta: "/?spot=mundaka&spot_gratis=elegido" });
  assert.deepEqual(llamadas[0].cuerpo, { p_token: TOKEN, p_slug: "mundaka" });
  assert.deepEqual(await resolverSpotGratis({ env: ENV, token: TOKEN, slug: null, fetchImpl }), { ruta: "/?spot_gratis=elegir" });
  // Un slug que no es un spot fijo no llega a la base de datos.
  assert.deepEqual(await resolverSpotGratis({ env: ENV, token: TOKEN, slug: "x'; drop", fetchImpl }), { ruta: "/?spot_gratis=elegir" });
  assert.equal(llamadas.length, 1);
  assert.equal((await resolverSpotGratis({ env: ENV, token: "nope", slug: "mundaka", fetchImpl })).status, 400);
  assert.deepEqual(await resolverSpotGratis({ env: { SPOT_GRATIS_ACTIVO: "false" }, token: TOKEN, slug: "mundaka", fetchImpl }), { ruta: "/" });
  const espera = rpcFalso({ elegir_spot_gratis_por_token: { ok: false, motivo: "espera" } });
  assert.deepEqual(await resolverSpotGratis({ env: ENV, token: TOKEN, slug: "bakio", fetchImpl: espera.fetchImpl }), { ruta: "/?spot=bakio&spot_gratis=espera" });
});

test("baja del recordatorio: solo con token válido", async () => {
  const { fetchImpl } = rpcFalso({ baja_spot_gratis_recordatorio: true });
  assert.equal(await darDeBajaSpotGratis(ENV, TOKEN, fetchImpl), true);
  assert.equal(await darDeBajaSpotGratis(ENV, "nope", fetchImpl), false);
  assert.match(paginaBajaSpotGratis(true, "pt"), /cancelámos a receção dos lembretes/);
});

test("envío único: contar no envía; enviar marca tras Resend; guarda de volumen; apagado", async () => {
  const lista = [
    { user_id: "u1", email: "a@x.test", idioma: "es", token: TOKEN, favorito_slug: "mundaka" },
    { user_id: "u2", email: "b@x.test", idioma: "en", token: TOKEN, base_lat: null, base_lon: null },
  ];
  const enviados = [];
  const enviar = async (_env, m) => { enviados.push(m); return { ok: true }; };
  const a = rpcFalso({ usuarios_spot_gratis_envio_unico: lista, marcar_spot_gratis_email: true });
  const c = await ejecutarEnvioUnico({ env: ENV, modo: "contar", fetchImpl: a.fetchImpl, enviar });
  assert.deepEqual(c.cuerpo, { modo: "contar", cuentas: 2, con_spot_sugerido: 1 });
  assert.equal(enviados.length, 0);
  const e = await ejecutarEnvioUnico({ env: ENV, modo: "enviar", fetchImpl: a.fetchImpl, enviar });
  assert.equal(e.status, 200);
  assert.equal(e.cuerpo.enviados, 2);
  assert.equal(a.llamadas.filter((x) => x.nombre === "marcar_spot_gratis_email").length, 2);
  assert.match(enviados[0].subject, /¿No quieres seguir gratis/);
  assert.match(enviados[1].subject, /Want to keep using Costaviva for free/);
  // Medición: campaña propia, HTML y baja en la cabecera.
  assert.equal(enviados[0].campana, "spot-gratis-unico");
  assert.ok(enviados[0].html && enviados[0].headers["List-Unsubscribe"]);
  // Nada de emails en la respuesta.
  assert.doesNotMatch(JSON.stringify(e.cuerpo), /@/);
  const muchas = rpcFalso({ usuarios_spot_gratis_envio_unico: Array.from({ length: LIMITE_POR_PASADA + 1 }, (_, i) => ({ ...lista[0], user_id: `u${i}` })) });
  const g = await ejecutarEnvioUnico({ env: ENV, modo: "enviar", fetchImpl: muchas.fetchImpl, enviar: async () => assert.fail("no debe enviar") });
  assert.equal(g.status, 502);
  assert.deepEqual((await ejecutarEnvioUnico({ env: { SPOT_GRATIS_ACTIVO: "false" }, modo: "enviar" })).cuerpo, { omitido: "apagado" });
  // Encendido por defecto desde el 2027-01-03; solo "false" lo apaga.
  assert.equal(spotGratisActivo({}), true);
  assert.equal(spotGratisActivo({ SPOT_GRATIS_ACTIVO: "1" }), true);
  assert.equal(spotGratisActivo({ SPOT_GRATIS_ACTIVO: " false " }), false);
});

test("rutas públicas y enlaces", () => {
  for (const r of ["/spot-gratis", "/baja-spot-gratis", "/spot-gratis-envio-unico"]) assert.equal(esRutaPermitida(r), true, r);
  assert.equal(enlaceElegir(TOKEN, "mundaka", "de"), `https://costaviva.org/spot-gratis?t=${TOKEN}&s=mundaka&l=es`);
});

test("migración: mi_estado_suscripcion conserva todo lo de producción y añade el spot gratis", () => {
  for (const campo of ["'estado'", "'plan'", "'con_acceso'", "'premium'", "'ambito'", "'region_contenido'", "'en_prueba'", "'prueba_termina_en'", "'periodo_actual_fin'", "'periodo'", "'fundador'", "'metodo_pago'", "v_bizum_caducado", "invitacion_gratis_vigente", "tiene_acceso_permanente", "es_admin()"]) {
    assert.ok(MIG.includes(campo), campo);
  }
  for (const campo of ["'spot_gratis'", "'spot_gratis_ofrecido'", "'spot_gratis_cambio_desde'"]) assert.ok(MIG.includes(campo), campo);
  // Sin transacción propia (el workflow la pone) y sin tablas ni policies nuevas.
  assert.doesNotMatch(MIG, /^\s*(begin|commit)\s*;/im);
  assert.doesNotMatch(MIG, /create table|create policy|alter policy/i);
  // Lo que escribe en nombre de otros, solo service_role; lo de la app, authenticated.
  for (const f of ["elegir_spot_gratis_por_token(uuid, text)", "usuarios_spot_gratis_envio_unico()", "usuarios_spot_gratis_recordatorio()", "marcar_spot_gratis_email(uuid)", "baja_spot_gratis_recordatorio(uuid)"]) {
    assert.match(MIG, new RegExp(`revoke all on function public\\.${f.replace(/[()]/g, "\\$&")} from public, anon, authenticated;`), f);
  }
  assert.match(MIG, /grant execute on function public\.elegir_mi_spot_gratis\(text, uuid\) to authenticated;/);
  // 1 cambio cada 30 días.
  assert.match(MIG, /interval '30 days'/);
});
