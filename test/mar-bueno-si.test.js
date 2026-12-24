// Experimento 1 (2026-12-24): la bienvenida termina con «¿Te avisamos cuando
// haya buena mar en tu spot?» y /mar-bueno-si lo activa SOLO con el «Sí,
// avisadme» explícito. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emailBienvenida } from "../functions/avisar-fin-prueba.js";
import { resolverMarBuenoSi } from "../functions/mar-bueno-si.js";
import { enlaceActivarMarBueno, spotParaAviso, paginaPregunta } from "../functions/_lib/mar-bueno-si.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { construirCsp } from "../functions/_middleware.js";

const TOKEN = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c";
const UID = "11111111-2222-4333-8444-555555555555";
const ENV = { SUPABASE_SERVICE_ROLE_KEY: "k" };

// Supabase REST de mentira: perfiles, spots_favoritos y eventos_uso.
function supabaseFalso({ perfil = { id: UID, aviso_mar_bueno: false, base_lat: 43.405, base_lon: -2.699 }, favoritos = [] } = {}) {
  const escrito = [];
  const fetchImpl = async (url, opc = {}) => {
    const u = new URL(url);
    const tabla = u.pathname.replace("/rest/v1/", "");
    const metodo = opc.method || "GET";
    const resp = (v, status = 200) => ({ ok: status < 300, status, text: async () => (v === undefined ? "" : JSON.stringify(v)), json: async () => v });
    if (metodo === "GET" && tabla === "perfiles") return resp(u.searchParams.get("aviso_mar_bueno_token") === `eq.${TOKEN}` && perfil ? [perfil] : []);
    if (metodo === "GET" && tabla === "spots_favoritos") return resp(favoritos.map((s) => ({ spot_slug: s })));
    escrito.push({ metodo, tabla, filtro: u.search, cuerpo: JSON.parse(opc.body || "null") });
    return resp(undefined, 201);
  };
  return { fetchImpl, escrito };
}

test("bienvenida: termina con la pregunta y un botón a /mar-bueno-si (es/en/pt); sin enlace, sin pregunta", () => {
  const enlace = enlaceActivarMarBueno(TOKEN, "es");
  assert.equal(enlace, `https://costaviva.org/mar-bueno-si?t=${TOKEN}&l=es`);
  const es = emailBienvenida("2027-01-07T10:00:00Z", "es", enlace);
  assert.equal(es.asunto, "Bienvenido a Costaviva: 14 días de Premium gratis");
  assert.match(es.cuerpo, /🌊 ¿Te avisamos cuando haya buena mar en tu spot\?\n.*como mucho una vez por semana.*\n👉 Avisadme cuando haya buena mar: https:\/\/costaviva\.org\/mar-bueno-si\?t=/);
  // Es lo último antes de la despedida.
  assert.match(es.cuerpo, /mar-bueno-si\?t=[^\n]+\n\n¡Buena pesca!\n\n— Costaviva/);
  assert.match(es.html, /<a href="https:\/\/costaviva\.org\/mar-bueno-si\?t=[^"]+"[^>]*>Avisadme cuando haya buena mar<\/a>/);
  assert.match(emailBienvenida("2027-01-07T10:00:00Z", "en", enlaceActivarMarBueno(TOKEN, "en")).cuerpo, /Shall we tell you when the sea is good at your spot\?[\s\S]*&l=en/);
  assert.match(emailBienvenida("2027-01-07T10:00:00Z", "pt", enlaceActivarMarBueno(TOKEN, "pt")).cuerpo, /Avisamos quando houver mar bom no seu pesqueiro\?[\s\S]*&l=pt/);
  const sin = emailBienvenida("2027-01-07T10:00:00Z", "es", null);
  assert.doesNotMatch(sin.cuerpo, /mar-bueno-si|¿Te avisamos/);
  assert.match(sin.cuerpo, /hasta el 7 de enero de 2027/);
});

test("bienvenida: solo con el aviso de mar bueno encendido y sin activarlo ya (avisar-fin-prueba.js)", () => {
  const src = readFileSync(new URL("../functions/avisar-fin-prueba.js", import.meta.url), "utf8");
  assert.match(src, /const conMarBueno = avisoMarBuenoActivo\(env\);/);
  assert.match(src, /if \(!p \|\| p\.aviso_mar_bueno \|\|/);
  assert.match(src, /campana: "bienvenida"/);
});

test("spot del aviso: su primer favorito; si no, el más cercano a su base (se guardará); si no, ninguno", () => {
  assert.deepEqual(spotParaAviso({ favorito_slug: "bakio" }).spot.slug, "bakio");
  assert.equal(spotParaAviso({ favorito_slug: "bakio" }).nuevoFavorito, false);
  const cerca = spotParaAviso({ base_lat: 43.405, base_lon: -2.699 });
  assert.equal(cerca.spot.slug, "mundaka");
  assert.equal(cerca.nuevoFavorito, true);
  assert.equal(spotParaAviso({ base_lat: 40.4, base_lon: -3.7 }).spot, null); // Madrid
});

test("GET: enseña la pregunta con «Sí, avisadme» y NO activa nada (solo el evento de vista)", async () => {
  const sb = supabaseFalso();
  const r = await resolverMarBuenoSi({ env: ENV, metodo: "GET", token: TOKEN, idioma: "es", consulta: "utm_source=email&utm_medium=email&utm_campaign=bienvenida", fetchImpl: sb.fetchImpl });
  assert.equal(r.status, 200);
  assert.match(r.html, /¿Te avisamos cuando haya buena mar en Mundaka\?/);
  assert.match(r.html, /<form method="post" action="\/mar-bueno-si\?utm_source=email&amp;utm_medium=email&amp;utm_campaign=bienvenida"/);
  assert.match(r.html, /<button type="submit">Sí, avisadme<\/button>/);
  assert.match(r.html, /Guardaremos Mundaka como tu spot favorito/);
  assert.doesNotMatch(r.html, /\son[a-z]+=/i, "sin on*= (CSP)");
  assert.deepEqual(sb.escrito.map((e) => [e.metodo, e.tabla]), [["POST", "eventos_uso"]]);
  assert.equal(sb.escrito[0].cuerpo.tipo, "email_mar_bueno_vista");
  assert.deepEqual(sb.escrito[0].cuerpo.detalle, { origen: "email_bienvenida", spot: true, nuevo_favorito: true });
  // El formulario va a la misma web (CSP form-action 'self').
  assert.match(construirCsp("n"), /form-action 'self'/);
});

test("POST con el «Sí»: guarda el favorito si no tenía, enciende el aviso con la fecha del consentimiento y lo apunta", async () => {
  const sb = supabaseFalso();
  const r = await resolverMarBuenoSi({ env: ENV, metodo: "POST", token: TOKEN, slug: "mundaka", idioma: "es", consulta: "utm_source=email&utm_medium=email&utm_campaign=bienvenida", fetchImpl: sb.fetchImpl });
  assert.equal(r.status, 200);
  assert.match(r.html, /Hecho: te avisaremos cuando haya buena mar en Mundaka\./);
  assert.match(r.html, /href="\/\?spot=mundaka&amp;utm_source=email&amp;utm_medium=email&amp;utm_campaign=bienvenida"/);
  const pasos = sb.escrito.map((e) => `${e.metodo} ${e.tabla}`);
  assert.deepEqual(pasos, ["POST spots_favoritos", "POST eventos_uso", "PATCH perfiles", "POST eventos_uso"]);
  assert.deepEqual(sb.escrito[0].cuerpo, { user_id: UID, spot_slug: "mundaka" });
  const patch = sb.escrito[2];
  assert.equal(patch.filtro, `?id=eq.${UID}`);
  assert.equal(patch.cuerpo.aviso_mar_bueno, true);
  assert.ok(Date.parse(patch.cuerpo.aviso_mar_bueno_consentido_en));
  assert.equal(patch.cuerpo.aviso_mar_bueno_baja_en, null);
  assert.deepEqual(sb.escrito[3].cuerpo.detalle, { slug: "mundaka", origen: "email_bienvenida" });
  assert.equal(sb.escrito[1].cuerpo.tipo, "marcar_favorito");
});

test("POST con favorito: no toca los favoritos; con otro spot en el formulario, vuelve a preguntar sin activar", async () => {
  const sb = supabaseFalso({ favoritos: ["bakio"] });
  await resolverMarBuenoSi({ env: ENV, metodo: "POST", token: TOKEN, slug: "bakio", idioma: "en", fetchImpl: sb.fetchImpl });
  assert.deepEqual(sb.escrito.map((e) => `${e.metodo} ${e.tabla}`), ["PATCH perfiles", "POST eventos_uso"]);
  const otro = supabaseFalso({ favoritos: ["bakio"] });
  const r = await resolverMarBuenoSi({ env: ENV, metodo: "POST", token: TOKEN, slug: "mundaka", idioma: "en", fetchImpl: otro.fetchImpl });
  assert.match(r.html, /Shall we tell you when the sea is good at Bakio\?/);
  assert.equal(otro.escrito.length, 0);
});

test("ya activado, sin spot, token malo: nada que activar", async () => {
  const ya = supabaseFalso({ perfil: { id: UID, aviso_mar_bueno: true }, favoritos: ["bakio"] });
  const r1 = await resolverMarBuenoSi({ env: ENV, metodo: "POST", token: TOKEN, slug: "bakio", idioma: "pt", fetchImpl: ya.fetchImpl });
  assert.match(r1.html, /Já tem o aviso de mar bom ativado \(Bakio\)/);
  assert.equal(ya.escrito.length, 0);
  const lejos = supabaseFalso({ perfil: { id: UID, aviso_mar_bueno: false, base_lat: 40.4, base_lon: -3.7 } });
  const r2 = await resolverMarBuenoSi({ env: ENV, metodo: "POST", token: TOKEN, slug: "mundaka", idioma: "es", fetchImpl: lejos.fetchImpl });
  assert.match(r2.html, /elige tu spot favorito en el mapa/);
  assert.equal(lejos.escrito.length, 0);
  const malo = await resolverMarBuenoSi({ env: ENV, metodo: "GET", token: "x", idioma: "es", fetchImpl: lejos.fetchImpl });
  assert.equal(malo.status, 400);
  const otro = await resolverMarBuenoSi({ env: ENV, metodo: "GET", token: "00000000-0000-4000-8000-000000000000", idioma: "es", fetchImpl: supabaseFalso().fetchImpl });
  assert.equal(otro.status, 400);
});

test("las páginas escapan lo que pintan y la ruta es pública", () => {
  const html = paginaPregunta({ idioma: "es", token: TOKEN, spot: { slug: "x", nombre: "<b>X</b>" }, nuevoFavorito: false });
  assert.match(html, /&lt;b&gt;X&lt;\/b&gt;/);
  assert.equal(esRutaPermitida("/mar-bueno-si"), true);
});
