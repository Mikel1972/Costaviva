// test/comunidad.test.js — «Comunidad» (2026-12-23, CLAUDE.md «Comunidad»).
// Sin red: la lógica pura (talla mínima y veda, zona, EXIF, ubicación,
// validación) y el servidor (functions/_lib/comunidad.js) con una base de
// datos de mentira. Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  comprobarNorma, zonaCercana, nombreDeZona, leerGpsExif, tieneExif, elegirUbicacion, validarPeticion,
  especieDeNombre, especiesRejilla, tonoEspecie, textoMas, mesDe, VERSION_CONDICIONES, chipsZonas,
} from "../assets/js/comunidad-logica.js";
import { publicar, moderar, denunciar, emailModeracion, enlacesModeracion, paginaModerar } from "../functions/_lib/comunidad.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { conGps } from "./fixtures/exif-gps.mjs";

const DATOS = JSON.parse(readFileSync("assets/datos/especies.json", "utf8"));
const ESPECIES = DATOS.especies;
const esp = (id) => ESPECIES.find((e) => e.id === id);
const JPEG = readFileSync("assets/formacion/nudo-pala.jpg");
const BIZKAIA = { lat: 43.41, lon: -2.95 };
const CANTABRIA = { lat: 43.46, lon: -3.8 };

// --- Talla mínima y veda ----------------------------------------------------------
test("talla: por debajo de la mínima de la zona no se publica (lubina en Euskadi, 42 cm)", () => {
  const r = comprobarNorma(esp("lubina"), { ...BIZKAIA, fecha: "2026-06-10", talla: 30 });
  assert.equal(r.ok, false);
  assert.equal(r.motivo, "talla");
  assert.equal(r.minima, 42);
  assert.equal(r.ambito.jurisdiccion, "ES-PV");
  assert.deepEqual(comprobarNorma(esp("lubina"), { ...BIZKAIA, fecha: "2026-06-10", talla: 50 }), { ok: true });
});

test("talla: la misma elección por zona que el diario (sin talla o sin sitio, pasa)", () => {
  assert.deepEqual(comprobarNorma(esp("lubina"), { ...BIZKAIA, fecha: "2026-06-10", talla: null }), { ok: true });
  assert.deepEqual(comprobarNorma(esp("lubina"), { fecha: "2026-06-10", talla: 10 }), { ok: true });
  assert.deepEqual(comprobarNorma(null, { ...BIZKAIA, talla: 10 }), { ok: true });
});

test("veda: abadejo en el Cantábrico de enero a abril no se publica; en julio sí", () => {
  const r = comprobarNorma(esp("abadejo"), { ...CANTABRIA, fecha: "2026-01-10", talla: 60 });
  assert.equal(r.ok, false);
  assert.equal(r.motivo, "veda");
  assert.ok(r.veda.meses.includes(1));
  assert.equal(comprobarNorma(esp("abadejo"), { ...CANTABRIA, fecha: "2026-07-10", talla: 60 }).ok, true);
});

test("mes de la captura: de la fecha del diario", () => {
  assert.equal(mesDe("2026-03-05"), 3);
  assert.equal(mesDe("2026-12-23T10:00:00Z"), 12);
  assert.equal(mesDe(null), null);
});

// --- Zona --------------------------------------------------------------------------
test("zona: la de costa más cercana, y nada lejos de la costa", () => {
  assert.equal(zonaCercana(BIZKAIA.lat, BIZKAIA.lon), "pais-vasco");
  assert.equal(zonaCercana(CANTABRIA.lat, CANTABRIA.lon), "cantabria");
  assert.equal(zonaCercana(37.1, -8.6), "algarve");
  assert.equal(zonaCercana(-36.9, 174.8), "auckland");
  assert.equal(zonaCercana(48.85, 2.35), null); // París
  assert.equal(zonaCercana(null, null), null);
  assert.equal(nombreDeZona("pais-vasco", "en"), "Basque Country");
  assert.equal(nombreDeZona("algarve", "pt"), "Algarve");
});

test("chips de zona: «Todas» + zonas con capturas; por defecto la del usuario si tiene", () => {
  const c = chipsZonas({ cantabria: 2, "pais-vasco": 2, galicia: 5, inventada: 3, algarve: 0 }, "cantabria");
  assert.deepEqual(c.chips, [{ id: null, n: 9 }, { id: "galicia", n: 5 }, { id: "pais-vasco", n: 2 }, { id: "cantabria", n: 2 }]);
  assert.equal(c.elegida, "cantabria");
  assert.equal(chipsZonas({ galicia: 1 }, "algarve").elegida, null, "sin capturas en su zona: Todas");
  assert.equal(chipsZonas({}, null).chips.length, 1);
});

// --- EXIF -------------------------------------------------------------------------------
test("EXIF: lee el GPS de una foto (Intel y Motorola, N/S y E/W)", () => {
  assert.equal(leerGpsExif(JPEG), null);
  assert.equal(tieneExif(JPEG), false);
  const g = conGps(JPEG, 43.3456, -2.9876);
  assert.equal(tieneExif(g), true);
  assert.deepEqual(leerGpsExif(g), { lat: 43.3456, lon: -2.9876 });
  assert.deepEqual(leerGpsExif(conGps(JPEG, -36.85, 174.76, { le: false })), { lat: -36.85, lon: 174.76 });
});

test("EXIF: nunca rompe con basura, PNG o un APP1 cortado", () => {
  assert.equal(leerGpsExif(new Uint8Array([1, 2, 3])), null);
  assert.equal(leerGpsExif(readFileSync("assets/iconos/apple-touch-icon.png")), null);
  const g = conGps(JPEG, 43.3, -2.9);
  assert.equal(leerGpsExif(g.subarray(0, 40)), null);
  assert.equal(leerGpsExif(new ArrayBuffer(0)), null);
});

test("ubicación: foto > punto de la captura > spot de la salida > GPS del móvil", () => {
  const exif = { lat: 1, lon: 1 }, punto = { lat: 2, lon: 2 }, salida = { lat: 3, lon: 3 }, gps = { lat: 4, lon: 4 };
  assert.equal(elegirUbicacion({ exif, punto, salida, gps }).origen, "foto");
  assert.equal(elegirUbicacion({ punto, salida, gps }).origen, "captura");
  assert.equal(elegirUbicacion({ salida, gps }).origen, "salida");
  assert.equal(elegirUbicacion({ gps }).origen, "movil");
  assert.equal(elegirUbicacion({ exif: { lat: 0, lon: 0 } }), null);
  assert.equal(elegirUbicacion({}), null);
});

// --- Rejilla y especies --------------------------------------------------------------------
test("rejilla: especies del país, las del último mes primero; color fijo por especie", () => {
  const r = especiesRejilla(ESPECIES, { pais: "es", contadores: { sargo: 5, dorada: 2 } });
  assert.deepEqual(r.slice(0, 3).map((e) => e.id), ["sargo", "dorada", "lubina"]);
  assert.ok(r.every((e) => (e.pais || "es") === "es"));
  assert.ok(especiesRejilla(ESPECIES, { pais: "nz" }).length > 0);
  assert.equal(tonoEspecie("lubina"), tonoEspecie("lubina"));
  assert.ok(tonoEspecie("lubina") >= 0 && tonoEspecie("lubina") < 8);
  assert.equal(textoMas(0), "");
  assert.equal(textoMas(3), "+3");
});

test("especie de una captura del diario: por cualquier nombre, sin acentos", () => {
  assert.equal(especieDeNombre(ESPECIES, "Lubina")?.id, "lubina");
  assert.equal(especieDeNombre(ESPECIES, "european sea bass")?.id, "lubina");
  assert.equal(especieDeNombre(ESPECIES, "Otra"), null);
});

test("validación: tipos, ids, foto en su carpeta y textos", () => {
  const uid = "00000000-0000-4000-8000-000000000001";
  const cap = "11111111-1111-4111-8111-111111111111";
  assert.equal(validarPeticion({ tipo: "x" }).ok, false);
  assert.equal(validarPeticion({ tipo: "pregunta", especie_id: "lubina", texto: "¿" }).error, "texto");
  assert.equal(validarPeticion({ tipo: "pregunta", especie_id: "Lubina'--", texto: "hola qué tal" }).error, "especie");
  assert.equal(validarPeticion({ tipo: "pregunta", especie_id: "lubina", texto: "x".repeat(1001) }).error, "texto_largo");
  assert.equal(validarPeticion({ tipo: "captura", especie_id: "lubina", captura_id: "no" }).error, "captura");
  assert.equal(validarPeticion({ tipo: "captura", especie_id: "lubina", captura_id: cap, foto_path: "../x.jpg" }).error, "foto");
  const ok = validarPeticion({ tipo: "captura", especie_id: "lubina", captura_id: cap, foto_path: `${uid}/${cap}-1.jpg`, lat: 43.4, lon: -2.9, guardar_ubicacion: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.datos.lat, 43.4);
  assert.equal(validarPeticion({ tipo: "respuesta", especie_id: "lubina", texto: "con gusana", padre_id: "nada" }).error, "padre");
});

// --- Servidor ----------------------------------------------------------------------------------
const UID = "00000000-0000-4000-8000-0000000000aa";
const OTRO = "00000000-0000-4000-8000-0000000000bb";
const CAP = "22222222-2222-4222-8222-222222222222";
const PUB = "33333333-3333-4333-8333-333333333333";
const TOKEN = "44444444-4444-4444-8444-444444444444";

// Base de datos de mentira: responde por ruta y apunta lo que se escribe.
function dbFalsa({ consentimiento = { version: VERSION_CONDICIONES, guardar_ubicacion: true }, captura = null, publicacion = null, denuncias = 1 } = {}) {
  const escrito = [];
  const db = async (ruta, { method = "GET", body } = {}) => {
    if (method !== "GET") escrito.push({ ruta, method, body });
    if (ruta.startsWith("/rest/v1/comunidad_consentimientos")) return consentimiento ? [consentimiento] : [];
    if (ruta.startsWith("/rest/v1/comunidad_publicaciones?user_id=")) return [];
    if (ruta.startsWith("/rest/v1/capturas")) return captura ? [captura] : [];
    if (ruta.startsWith("/rest/v1/comunidad_publicaciones") && method === "POST") return [{ id: PUB, ...body }];
    if (ruta.startsWith("/rest/v1/comunidad_publicaciones") && method === "PATCH") return null;
    if (ruta.startsWith("/rest/v1/comunidad_publicaciones")) return publicacion ? [publicacion] : [];
    if (ruta.startsWith("/rest/v1/comunidad_privado") && method === "POST") return [{ publicacion_id: PUB, token_moderacion: TOKEN }];
    if (ruta.startsWith("/rest/v1/comunidad_privado")) return [{ token_moderacion: TOKEN }];
    if (ruta.startsWith("/rest/v1/comunidad_denuncias") && method === "GET") return Array.from({ length: denuncias }, () => ({}));
    if (ruta.startsWith("/rest/v1/comunidad_denuncias")) return null;
    if (ruta.startsWith("/storage/v1/object/sign/")) return { signedURL: "/object/sign/comunidad-fotos/x.jpg?token=prueba" };
    throw new Error(`ruta no prevista: ${method} ${ruta}`);
  };
  return { db, escrito };
}
const ENV = { ADMIN_EMAIL: "admin@costaviva.invalid" };
const captura = (talla) => ({ id: CAP, especie: "Lubina", talla_cm: talla, cebo: "gusana", lat: null, lon: null, salida: { fecha: "2026-06-10", ...BIZKAIA } });
const cuerpoCaptura = (extra = {}) => ({ tipo: "captura", especie_id: "lubina", captura_id: CAP, foto_path: `${UID}/${CAP}-1.jpg`, texto: "Al amanecer", ...extra });

test("servidor: sin las condiciones aceptadas (o con otra versión) no publica", async () => {
  for (const consentimiento of [null, { version: "2020-01-01", guardar_ubicacion: false }]) {
    const { db, escrito } = dbFalsa({ consentimiento, captura: captura(50) });
    const r = await publicar({ env: ENV, user: { id: UID }, cuerpo: cuerpoCaptura(), db, especiesDatos: DATOS, enviar: async () => ({ ok: true }) });
    assert.equal(r.status, 409);
    assert.equal(escrito.length, 0);
  }
});

test("servidor: talla por debajo de la mínima → 422 «devuélvelo», nada guardado ni enviado", async () => {
  const { db, escrito } = dbFalsa({ captura: captura(30) });
  let emails = 0;
  const r = await publicar({ env: ENV, user: { id: UID }, cuerpo: cuerpoCaptura(), db, especiesDatos: DATOS, enviar: async () => { emails++; return { ok: true }; } });
  assert.equal(r.status, 422);
  assert.deepEqual(r.body, { error: "devuelvelo", motivo: "talla", minima: 42 });
  assert.equal(escrito.length, 0);
  assert.equal(emails, 0);
});

test("servidor: la captura tiene que ser del que llama y la foto de su carpeta", async () => {
  const { db } = dbFalsa({ captura: null });
  const r = await publicar({ env: ENV, user: { id: UID }, cuerpo: cuerpoCaptura(), db, especiesDatos: DATOS });
  assert.equal(r.status, 404);
  const r2 = await publicar({ env: ENV, user: { id: UID }, cuerpo: cuerpoCaptura({ foto_path: `${OTRO}/${CAP}-1.jpg` }), db: dbFalsa({ captura: captura(50) }).db, especiesDatos: DATOS });
  assert.equal(r2.status, 400);
});

test("servidor: publica PENDIENTE, solo la zona en la fila pública, punto exacto solo con permiso, email con Publicar/Rechazar", async () => {
  const { db, escrito } = dbFalsa({ captura: captura(50) });
  const enviados = [];
  const r = await publicar({ env: ENV, user: { id: UID }, cuerpo: cuerpoCaptura({ lat: 43.4123, lon: -2.9456, guardar_ubicacion: true }), db, especiesDatos: DATOS, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(r.status, 201);
  assert.equal(r.body.estado, "pendiente");
  const pub = escrito.find((e) => e.ruta.startsWith("/rest/v1/comunidad_publicaciones")).body;
  assert.equal(pub.estado, "pendiente");
  assert.equal(pub.zona, "pais-vasco");
  assert.equal(pub.especie_id, "lubina");
  assert.ok(!("lat" in pub) && !("lon" in pub), "la fila pública no lleva coordenadas");
  const priv = escrito.find((e) => e.ruta.startsWith("/rest/v1/comunidad_privado")).body;
  assert.deepEqual(priv, { publicacion_id: PUB, lat: 43.4123, lon: -2.9456 });
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].to, "admin@costaviva.invalid");
  assert.match(enviados[0].html, new RegExp(`/comunidad-moderar\\?id=${PUB}&amp;t=${TOKEN}&amp;a=aprobar`));
  assert.match(enviados[0].html, /a=rechazar/);
  assert.match(enviados[0].html, /Publicar/);
  assert.doesNotMatch(enviados[0].html, /43\.41|2\.94/, "el email no lleva el punto exacto");
});

test("servidor: sin la casilla de ubicación, no se guarda el punto (pero sí la zona)", async () => {
  const { db, escrito } = dbFalsa({ consentimiento: { version: VERSION_CONDICIONES, guardar_ubicacion: false }, captura: captura(50) });
  const r = await publicar({ env: ENV, user: { id: UID }, cuerpo: cuerpoCaptura({ lat: 43.41, lon: -2.95, guardar_ubicacion: true }), db, especiesDatos: DATOS, enviar: async () => ({ ok: true }) });
  assert.equal(r.status, 201);
  assert.deepEqual(escrito.find((e) => e.ruta.startsWith("/rest/v1/comunidad_privado")).body, { publicacion_id: PUB, lat: null, lon: null });
  assert.equal(escrito.find((e) => e.ruta.startsWith("/rest/v1/comunidad_publicaciones")).body.zona, "pais-vasco");
});

test("servidor: pregunta y consejo de una especie de la lista; respuesta solo a una pregunta aprobada", async () => {
  const { db } = dbFalsa();
  const r = await publicar({ env: {}, user: { id: UID }, cuerpo: { tipo: "pregunta", especie_id: "sargo", texto: "¿Qué cebo en invierno?" }, db, especiesDatos: DATOS });
  assert.equal(r.status, 201);
  assert.equal(r.body.aviso, "sin_configurar");
  const r2 = await publicar({ env: {}, user: { id: UID }, cuerpo: { tipo: "consejo", especie_id: "no_existe", texto: "Gusana coreana" }, db, especiesDatos: DATOS });
  assert.equal(r2.status, 400);
  const r3 = await publicar({ env: {}, user: { id: UID }, cuerpo: { tipo: "respuesta", especie_id: "sargo", texto: "Mejillón", padre_id: PUB }, db, especiesDatos: DATOS });
  assert.equal(r3.status, 404);
});

test("moderación: GET enseña y no cambia nada; POST con el token publica; token malo, 404", async () => {
  const publicacion = { id: PUB, tipo: "captura", especie_id: "lubina", texto: "hola", foto_path: `${UID}/x.jpg`, zona: "pais-vasco", estado: "pendiente", captura: { talla_cm: 50, cebo: "gusana" } };
  const a = dbFalsa({ publicacion });
  const g = await moderar({ db: a.db, metodo: "GET", id: PUB, token: TOKEN, accion: "aprobar", especiesDatos: DATOS });
  assert.equal(g.status, 200);
  assert.match(g.html, /<form method="post" action="\/comunidad-moderar">/);
  assert.equal(a.escrito.filter((e) => e.method === "PATCH").length, 0);
  const p = await moderar({ db: a.db, metodo: "POST", id: PUB, token: TOKEN, accion: "aprobar", especiesDatos: DATOS });
  assert.equal(p.status, 200);
  assert.deepEqual(a.escrito.find((e) => e.method === "PATCH").body.estado, "aprobada");
  const mal = await moderar({ db: a.db, metodo: "POST", id: PUB, token: "55555555-5555-4555-8555-555555555555", accion: "aprobar", especiesDatos: DATOS });
  assert.equal(mal.status, 404);
  const accion = await moderar({ db: a.db, metodo: "POST", id: PUB, token: TOKEN, accion: "borrar", especiesDatos: DATOS });
  assert.equal(accion.status, 400);
  assert.match(paginaModerar({ hecho: "rechazada", pub: publicacion }), /Rechazada/);
});

test("denuncia: solo de lo aprobado y ajeno; avisa al admin con Mantener/Retirar", async () => {
  const publicacion = { id: PUB, user_id: OTRO, tipo: "consejo", especie_id: "sargo", texto: "x", zona: null, estado: "aprobada" };
  const a = dbFalsa({ publicacion, denuncias: 2 });
  const enviados = [];
  const r = await denunciar({ env: ENV, user: { id: UID }, cuerpo: { id: PUB, motivo: "No es un sargo" }, db: a.db, especiesDatos: DATOS, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(r.status, 200);
  assert.match(enviados[0].subject, /Denuncia en la Comunidad \(2\)/);
  assert.match(enviados[0].html, /Mantener/);
  assert.match(enviados[0].html, /Retirar/);
  const propia = await denunciar({ env: ENV, user: { id: OTRO }, cuerpo: { id: PUB }, db: dbFalsa({ publicacion }).db, especiesDatos: DATOS });
  assert.equal(propia.status, 400);
});

test("email de moderación: escapa lo que escribe el usuario", () => {
  const m = emailModeracion({ pub: { tipo: "pregunta", especie_id: "lubina", texto: "<script>x</script>", zona: null }, especie: { nombres: { es: "Lubina" } }, enlaces: enlacesModeracion(PUB, TOKEN) });
  assert.doesNotMatch(m.html, /<script>/);
  assert.match(m.html, /&lt;script&gt;/);
});

// --- Rutas, SQL, páginas -----------------------------------------------------------------------
test("rutas: las páginas y las tres Functions pasan la lista blanca", () => {
  for (const r of ["/comunidad", "/comunidad.html", "/comunidad-condiciones", "/en/community-terms", "/pt/condicoes-comunidade", "/comunidad-publicar", "/comunidad-moderar", "/comunidad-denunciar"]) {
    assert.equal(esRutaPermitida(r), true, r);
  }
});

test("SQL: ubicación exacta solo para service_role, todo entra pendiente, anon sin nada", () => {
  const sql = readFileSync("supabase/migrations/20261223120000_comunidad.sql", "utf8");
  assert.match(sql, /revoke all on public\.comunidad_privado from public, anon, authenticated;/);
  assert.doesNotMatch(sql, /create policy[^;]*on public\.comunidad_privado/i, "comunidad_privado sin policies");
  assert.match(sql, /estado text not null default 'pendiente'/);
  assert.doesNotMatch(sql, /grant [^;]*(insert|update)[^;]*on public\.comunidad_publicaciones to authenticated/i);
  assert.doesNotMatch(sql, /to anon/i);
  assert.match(sql, /'comunidad-fotos', 'comunidad-fotos', false/);
  // Global, pero las capturas por zonas.
  assert.match(sql, /and \(p_zona is null or p\.zona = p_zona\)/);
  assert.match(sql, /create or replace function public\.comunidad_zonas\(p_especie text\)/);
  assert.doesNotMatch(sql.slice(sql.indexOf("function public.comunidad_contadores"), sql.indexOf("revoke all on function public.comunidad_contadores")), /zona/, "el +N cuenta todas las zonas");
});

test("páginas: comunidad y condiciones en tres idiomas; la pestaña con su globo en todas las páginas del menú", () => {
  for (const p of ["index.html", "diario.html", "tabla.html", "alarma.html", "grupos.html", "comunidad.html"]) {
    const h = readFileSync(p, "utf8");
    assert.match(h, /<a href="\/comunidad"[^>]*>.*data-globo-comunidad hidden/, p);
    assert.match(h, /src="\/assets\/js\/comunidad-globo\.js"/, p);
  }
  for (const [p, lang] of [["comunidad-condiciones.html", "es"], ["en/community-terms.html", "en"], ["pt/condicoes-comunidade.html", "pt-PT"]]) {
    const h = readFileSync(p, "utf8");
    assert.match(h, new RegExp(`<html lang="${lang}">`));
    for (const id of ["que-no", "revision", "licencia", "ubicacion"]) assert.match(h, new RegExp(`id="${id}"`), `${p} #${id}`);
    assert.match(h, /EXIF/);
    assert.match(h, new RegExp(VERSION_CONDICIONES));
  }
});
