// test/escamas.test.js — «Escamas» (2026-12-24, CLAUDE.md «Escamas»). Sin red:
// reglas de puntos, niveles, rankings, verificación (EXIF, costa), dHash y el
// servidor con una base de datos de mentira. Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PUNTOS, NIVELES, nivelDe, progresoNivel, nivelesPendientes, paisDeZona, paisParticipante, leerFechaExif, fechaExifOk,
  distanciaCostaKm, regionTierra, verificar, dhashDeGrises, hamming, esRepetida, movimientosDeseados, planCambios, totales,
  ranking, periodosCerrados, MAX_BUENAS,
} from "../assets/js/escamas-logica.js";
import { leerGpsExif } from "../assets/js/comunidad-logica.js";
import {
  validarEscamas, guardarVerificacion, calcular, conceder, emailPremioAdmin, emailPremioUsuario, enlacesConceder, hexABits, filasModeracion,
} from "../functions/_lib/escamas.js";
import { publicar } from "../functions/_lib/comunidad.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { conFecha, conFechaGps, exifLocal } from "./fixtures/exif-fecha.mjs";

const JPEG = readFileSync("assets/formacion/nudo-pala.jpg");
const TIERRA_ES = JSON.parse(readFileSync("assets/datos/tierra/es.geojson", "utf8"));
const DIA = 864e5;
const AHORA = Date.parse("2026-12-24T12:00:00Z");
const hace = (dias) => new Date(AHORA - dias * DIA).toISOString();
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const P = (n) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// --- Niveles ---------------------------------------------------------------------
test("niveles: Grumete 0, Marinero 100, Patrón 300, Capitán 1.000", () => {
  assert.deepEqual(NIVELES.map((n) => [n.id, n.min, n.meses, n.auto]), [
    ["grumete", 0, 0, true], ["marinero", 100, 1, true], ["patron", 300, 3, true], ["capitan", 1000, 12, false]]);
  assert.equal(nivelDe(0).id, "grumete");
  assert.equal(nivelDe(99).id, "grumete");
  assert.equal(nivelDe(100).id, "marinero");
  assert.equal(nivelDe(999).id, "patron");
  assert.equal(nivelDe(5000).id, "capitan");
  assert.equal(nivelDe(-20).id, "grumete");
});

test("niveles: barra hacia el siguiente y premios pendientes una sola vez", () => {
  assert.deepEqual(progresoNivel(120), { nivel: NIVELES[1], siguiente: NIVELES[2], faltan: 180, pct: 10 });
  assert.equal(progresoNivel(50).pct, 50);
  assert.deepEqual(progresoNivel(1200), { nivel: NIVELES[3], siguiente: null, faltan: 0, pct: 100 });
  assert.deepEqual(nivelesPendientes(350, []).map((n) => n.id), ["marinero", "patron"]);
  assert.deepEqual(nivelesPendientes(350, ["marinero"]).map((n) => n.id), ["patron"]);
  assert.deepEqual(nivelesPendientes(50, []), []);
});

test("puntos: los de las bases, y devolver al agua no da escamas", () => {
  assert.deepEqual(PUNTOS, { captura: 10, verificada: 10, primera_especie_zona: 10, respuesta_util: 3, buena: 1, invitado: 20, denuncia: -50, especie_aportada: 20 });
  assert.equal("devuelta" in PUNTOS, false);
  assert.equal(MAX_BUENAS, 10);
});

test("país: de la zona y por mayoría de capturas", () => {
  assert.equal(paisDeZona("pais-vasco"), "es");
  assert.equal(paisDeZona("algarve"), "pt");
  assert.equal(paisDeZona("auckland"), "nz");
  assert.equal(paisDeZona(null), null);
  assert.equal(paisParticipante(["lisboa", "porto", "galicia"], "es"), "pt");
  assert.equal(paisParticipante([], "nz"), "nz");
  assert.equal(paisParticipante([], "xx"), "es");
});

// --- Verificación sin IA -------------------------------------------------------------
test("EXIF: fecha de la foto original (DateTimeOriginal), también con GPS en el mismo bloque", () => {
  assert.equal(leerFechaExif(conFecha(JPEG, "2026:12:23 08:15:00").buffer), "2026-12-23T08:15:00");
  assert.equal(leerFechaExif(conFecha(JPEG, "2026:12:23 08:15:00", { le: false }).buffer), "2026-12-23T08:15:00");
  const ambos = conFechaGps(JPEG, "2026:12:22 19:00:05", 43.3456, -2.9876).buffer;
  assert.equal(leerFechaExif(ambos), "2026-12-22T19:00:05");
  assert.deepEqual(leerGpsExif(ambos), { lat: 43.3456, lon: -2.9876 });
  assert.equal(leerFechaExif(JPEG.buffer.slice(JPEG.byteOffset, JPEG.byteOffset + JPEG.byteLength)), null);
  assert.equal(leerFechaExif(new Uint8Array([1, 2, 3]).buffer), null);
});

test("EXIF: foto fresca si es de hace ≤ 72 h (y no del futuro)", () => {
  const ahora = Date.now();
  assert.equal(fechaExifOk(leerFechaExif(conFecha(JPEG, exifLocal(ahora - 71 * 3600e3)).buffer), ahora), true);
  assert.equal(fechaExifOk(leerFechaExif(conFecha(JPEG, exifLocal(ahora - 73 * 3600e3)).buffer), ahora), false);
  assert.equal(fechaExifOk(leerFechaExif(conFecha(JPEG, exifLocal(ahora + 3 * 3600e3)).buffer), ahora), false);
  assert.equal(fechaExifOk(null, ahora), false);
});

test("costa: distancia al borde de la tierra de OSM (≤ 2 km verifica)", () => {
  const getxo = distanciaCostaKm(43.343, -3.017, TIERRA_ES); // playa de Ereaga
  assert.ok(getxo < 2, `Getxo a ${getxo} km`);
  const vitoria = distanciaCostaKm(42.846, -2.672, TIERRA_ES);
  assert.ok(vitoria > 40, `Vitoria a ${vitoria} km`);
  const mar = distanciaCostaKm(43.5, -2.9, TIERRA_ES); // ~10 km mar adentro
  assert.ok(mar > 5, `mar adentro a ${mar} km`);
  assert.equal(regionTierra(-36.8, 174.7), "nz");
  assert.equal(regionTierra(43.3, -3), "es");
  assert.deepEqual(verificar({ fecha_ok: true, punto: { lat: 1, lon: 1 }, distKm: 0.4 }), { fecha_ok: true, gps_ok: true, verificada: true });
  assert.equal(verificar({ fecha_ok: true, punto: { lat: 1, lon: 1 }, distKm: 2.5 }).verificada, false);
  assert.equal(verificar({ fecha_ok: false, punto: { lat: 1, lon: 1 }, distKm: 0.4 }).verificada, false);
  assert.equal(verificar({ fecha_ok: true, punto: null, distKm: 0 }).verificada, false);
});

test("dHash: 64 bits de 9×8 grises y distancia de Hamming ≤ 6 = repetida", () => {
  const sube = Array.from({ length: 72 }, (_, i) => i % 9); // cada píxel más oscuro que el de su derecha
  const baja = Array.from({ length: 72 }, (_, i) => 9 - (i % 9));
  assert.equal(dhashDeGrises(sube), "0000000000000000");
  assert.equal(dhashDeGrises(baja), "ffffffffffffffff");
  assert.equal(hamming("0000000000000000", "ffffffffffffffff"), 64);
  assert.equal(hamming("00000000000000ff", "000000000000003f"), 2);
  assert.equal(esRepetida("0123456789abcdef", "0123456789abcdee"), true);
  assert.equal(esRepetida("0000000000000000", "00000000000000ff"), false); // 8
  assert.equal(hamming("zz", "0000000000000000"), 64);
  assert.throws(() => dhashDeGrises([1, 2]));
  assert.equal(hexABits("f0").length, 8);
  assert.equal(hexABits("0123456789abcdef"), "0000000100100011010001010110011110001001101010111100110111101111");
});

// --- Reglas de puntos ------------------------------------------------------------------
const A = U(1), B = U(2), C = U(3), X = U(9);
function datosBase(extra = {}) {
  return {
    participantes: [
      { user_id: A, aceptado_en: hace(60), mayor_18: true, email_confirmado: true, pais: "es" },
      { user_id: B, aceptado_en: hace(60), mayor_18: true, email_confirmado: true, pais: "es" },
      { user_id: C, aceptado_en: hace(60), mayor_18: true, email_confirmado: false, pais: "es" },
    ],
    publicaciones: [], verificaciones: [], buenas: [], utiles: [], denuncias: [], referidos: [],
    ...extra,
  };
}
const cap = (id, user, dias, extra = {}) => ({ id, user_id: user, tipo: "captura", especie_id: "lubina", zona: "pais-vasco", estado: "aprobada", creado_en: hace(dias), moderado_en: hace(dias), ...extra });
const motivos = (lista, user) => lista.filter((m) => !user || m.user_id === user).map((m) => `${m.motivo}${m.consolidable ? "" : "?"}`).sort();

test("reglas: captura aprobada +10, verificada +10, primera de la especie en la zona ese mes +10", () => {
  const d = datosBase({
    publicaciones: [cap(P(1), A, 10), cap(P(2), B, 9)],
    verificaciones: [{ publicacion_id: P(1), verificada: true }, { publicacion_id: P(2), verificada: false }],
  });
  const m = movimientosDeseados(d, AHORA);
  assert.deepEqual(motivos(m, A), ["captura", "primera_especie_zona", "verificada"]);
  assert.deepEqual(motivos(m, B), ["captura"]);
  const tot = totales(m.map((x) => ({ ...x, consolidado_en: x.consolidable ? "si" : null })));
  assert.equal(tot.get(A).total, 30);
  assert.equal(tot.get(B).total, 10);
});

test("reglas: se consolida a los 7 días de aprobada y una denuncia pendiente lo frena", () => {
  const d = datosBase({ publicaciones: [cap(P(1), A, 3), cap(P(2), A, 8, { zona: "cantabria" })], denuncias: [{ publicacion_id: P(2), creado_en: hace(1) }] });
  const m = movimientosDeseados(d, AHORA);
  assert.deepEqual(motivos(m), ["captura?", "captura?", "primera_especie_zona?", "primera_especie_zona?"]);
  // «Mantener» de Mikel: moderado_en después de la denuncia → vuelve a contar 7 días desde ahí.
  const d2 = datosBase({ publicaciones: [cap(P(2), A, 20, { moderado_en: hace(8) })], denuncias: [{ publicacion_id: P(2), creado_en: hace(10) }] });
  assert.deepEqual(motivos(movimientosDeseados(d2, AHORA)), ["captura", "primera_especie_zona"]);
});

test("reglas: no puntúan lo pendiente, lo anterior a las bases, fotos repetidas ni cuentas sin email confirmado", () => {
  const d = datosBase({
    participantes: [...datosBase().participantes, { user_id: X, aceptado_en: hace(5), mayor_18: true, email_confirmado: true }],
    publicaciones: [cap(P(1), A, 10, { estado: "pendiente" }), cap(P(2), X, 10), cap(P(3), B, 10), cap(P(4), C, 10)],
    verificaciones: [{ publicacion_id: P(3), verificada: true, repetida_de: P(99) }],
  });
  assert.deepEqual(movimientosDeseados(d, AHORA), []);
});

test("reglas: «¡Buena!» +1 de otros concursantes, máx. 10 por captura, nunca de uno mismo", () => {
  const otros = Array.from({ length: 14 }, (_, i) => ({ user_id: U(100 + i), aceptado_en: hace(60), mayor_18: true, email_confirmado: true }));
  const d = datosBase({
    participantes: [...datosBase().participantes, ...otros],
    publicaciones: [cap(P(1), A, 10)],
    buenas: [
      { publicacion_id: P(1), user_id: A, creado_en: hace(9) }, // a sí mismo
      { publicacion_id: P(1), user_id: C, creado_en: hace(9) }, // sin email confirmado
      { publicacion_id: P(1), user_id: X, creado_en: hace(9) }, // no participa
      ...otros.map((o) => ({ publicacion_id: P(1), user_id: o.user_id, creado_en: hace(9) })),
    ],
  });
  const buenas = movimientosDeseados(d, AHORA).filter((m) => m.motivo === "buena");
  assert.equal(buenas.length, 10);
  assert.ok(buenas.every((b) => b.user_id === A && b.puntos === 1));
});

test("reglas: respuesta útil +3 una vez; invitado que confirma +20", () => {
  const resp = { id: P(5), user_id: A, tipo: "respuesta", especie_id: "lubina", zona: null, estado: "aprobada", creado_en: hace(20), moderado_en: hace(20) };
  const d = datosBase({
    publicaciones: [resp],
    utiles: [{ publicacion_id: P(5), user_id: B, creado_en: hace(10) }, { publicacion_id: P(5), user_id: U(200), creado_en: hace(10) }],
    referidos: [
      { referidor_id: A, referido_id: U(300), confirmado_en: hace(9), estado: "pendiente" },
      { referidor_id: A, referido_id: U(301), confirmado_en: null, estado: "pendiente" },
      { referidor_id: A, referido_id: U(302), confirmado_en: hace(9), estado: "rechazado" },
      { referidor_id: A, referido_id: U(303), confirmado_en: hace(2), estado: "pendiente" },
    ],
  });
  assert.deepEqual(motivos(movimientosDeseados(d, AHORA)), ["invitado", "invitado?", "respuesta_util"]);
});

test("reglas: denuncia confirmada −50 y ese mes no puntúa", () => {
  const d = datosBase({
    publicaciones: [cap(P(1), A, 10), cap(P(2), A, 12, { estado: "rechazada", zona: "cantabria" }), cap(P(3), A, 40, { zona: "galicia" })],
    denuncias: [{ publicacion_id: P(2), creado_en: hace(11) }],
  });
  const m = movimientosDeseados(d, AHORA).map((x) => ({ ...x, consolidado_en: x.consolidable ? "si" : null }));
  assert.ok(m.some((x) => x.motivo === "denuncia" && x.puntos === -50));
  const t = totales(m).get(A);
  // Diciembre (P1 y la denuncia) no puntúa; noviembre (P3: +20) sí. 20 − 50 < 0 → 0.
  assert.deepEqual(t.meses_sin_puntuar, ["2026-12"]);
  assert.equal(t.total, 0);
  // Una rechazada SIN denuncia no penaliza.
  const sin = movimientosDeseados(datosBase({ publicaciones: [cap(P(2), A, 12, { estado: "rechazada" })] }), AHORA);
  assert.deepEqual(sin, []);
});

test("plan de cambios: inserta lo nuevo, consolida lo que toca y nunca toca lo consolidado", () => {
  const deseados = [
    { user_id: A, motivo: "captura", referencia: P(1), consolidable: true },
    { user_id: A, motivo: "captura", referencia: P(2), consolidable: false },
    { user_id: A, motivo: "verificada", referencia: P(3), consolidable: true },
  ];
  const existentes = [
    { id: "e1", user_id: A, motivo: "captura", referencia: P(1), consolidado_en: null },
    { id: "e2", user_id: A, motivo: "buena", referencia: "x", consolidado_en: null }, // ya no toca (p. ej. retirada)
    { id: "e3", user_id: A, motivo: "buena", referencia: "y", consolidado_en: "2026-12-01" }, // consolidado: se queda
  ];
  const p = planCambios(deseados, existentes);
  assert.deepEqual(p.insertar.map((m) => m.referencia), [P(2), P(3)]);
  assert.deepEqual(p.consolidar.map((m) => m.id), ["e1"]);
  assert.deepEqual(p.borrar.map((m) => m.id), ["e2"]);
});

test("ranking: por país y periodo, solo consolidado y sin los meses sin puntuar", () => {
  const movs = [
    { user_id: A, motivo: "captura", puntos: 10, mes: "2026-11-01", consolidado_en: "x" },
    { user_id: A, motivo: "captura", puntos: 10, mes: "2026-12-01", consolidado_en: "x" },
    { user_id: B, motivo: "captura", puntos: 30, mes: "2026-12-01", consolidado_en: "x" },
    { user_id: B, motivo: "denuncia", puntos: -50, mes: "2026-12-01", consolidado_en: "x" },
    { user_id: C, motivo: "captura", puntos: 15, mes: "2026-12-01", consolidado_en: null },
    { user_id: X, motivo: "captura", puntos: 40, mes: "2026-12-01", consolidado_en: "x" },
  ];
  const pais = new Map([[A, "es"], [B, "es"], [C, "es"], [X, "pt"]]);
  assert.deepEqual(ranking(movs, pais, { periodo: "2026-12", pais: "es" }), [{ puesto: 1, user_id: A, escamas: 10 }]);
  assert.deepEqual(ranking(movs, pais, { periodo: "2026", pais: "es" }), [{ puesto: 1, user_id: A, escamas: 20 }]);
  assert.deepEqual(ranking(movs, pais, { periodo: "2026-12", pais: "pt" }), [{ puesto: 1, user_id: X, escamas: 40 }]);
});

test("periodos cerrados: el mes anterior desde el día 8; el año, desde el 8 de enero", () => {
  assert.deepEqual(periodosCerrados(Date.parse("2026-12-07T10:00:00Z")), []);
  assert.deepEqual(periodosCerrados(Date.parse("2026-12-08T10:00:00Z")), [{ tipo: "mensual", periodo: "2026-11" }]);
  assert.deepEqual(periodosCerrados(Date.parse("2027-01-09T10:00:00Z")), [
    { tipo: "mensual", periodo: "2026-12" }, { tipo: "anual", periodo: "2026" }, { tipo: "record_anual", periodo: "2026" }]);
});

// --- Servidor ----------------------------------------------------------------------------
const ON = { ESCAMAS_ACTIVO: "true", ADMIN_EMAIL: "admin@costaviva.invalid" };

test("servidor: la verificación solo guarda indicadores (nunca el punto) y marca la foto repetida", async () => {
  assert.equal(validarEscamas(null), null);
  assert.deepEqual(validarEscamas({ fecha_ok: true, lat: "x", dhash: "zz" }), { fecha_ok: true, punto: null, dhash: null });
  const escrito = [];
  const db = async (ruta, { method = "GET", body } = {}) => {
    escrito.push({ ruta, method, body });
    if (ruta === "/rest/v1/rpc/escamas_foto_parecida") return [{ publicacion_id: P(7), distancia: 3 }];
    return null;
  };
  const pub = { id: P(1), user_id: A, tipo: "captura" };
  const v = await guardarVerificacion({ env: ON, db, pub, escamas: { fecha_ok: true, lat: 43.343, lon: -3.017, dhash: "0123456789abcdef" }, cargarTierra: async () => TIERRA_ES });
  assert.equal(v.verificada, true);
  assert.equal(v.repetida_de, P(7));
  const fila = escrito.find((e) => e.ruta.startsWith("/rest/v1/escamas_verificacion")).body;
  assert.equal("lat" in fila || "lon" in fila, false);
  assert.ok(fila.dist_costa_km < 2);
  assert.equal(fila.dhash.length, 64);
  assert.match(filasModeracion(v).map((f) => f.join(": ")).join("\n"), /Verificada ✓[\s\S]*Foto repetida/);
  // Apagado: nada.
  assert.equal(await guardarVerificacion({ env: {}, db, pub, escamas: { fecha_ok: true }, cargarTierra: async () => TIERRA_ES }), null);
  // Si falla, la publicación sigue (null, sin lanzar).
  assert.equal(await guardarVerificacion({ env: ON, db: async () => { throw new Error("caída"); }, pub, escamas: { fecha_ok: true, dhash: "0123456789abcdef" }, cargarTierra: async () => null }), null);
});

test("servidor: publicar en la Comunidad guarda la verificación de Escamas y la cuenta en el email", async () => {
  const UID = A, CAP = "e1000000-0000-4000-8000-000000000001", PUB = P(1);
  const escrito = [], emails = [];
  const db = async (ruta, { method = "GET", body } = {}) => {
    if (method !== "GET") escrito.push({ ruta, method, body });
    if (ruta.startsWith("/rest/v1/comunidad_consentimientos")) return [{ version: "2026-12-23", guardar_ubicacion: false }];
    if (ruta.startsWith("/rest/v1/comunidad_publicaciones?user_id=")) return [];
    if (ruta.startsWith("/rest/v1/capturas")) return [{ id: CAP, especie: "Lubina", talla_cm: 50, cebo: "gusana", lat: null, lon: null, salida: { fecha: "2026-12-22", lat: 43.41, lon: -2.95 } }];
    if (ruta.startsWith("/rest/v1/comunidad_publicaciones") && method === "POST") return [{ id: PUB, ...body }];
    if (ruta.startsWith("/rest/v1/comunidad_privado")) return [{ publicacion_id: PUB, token_moderacion: "00000000-0000-4000-8000-00000000abcd" }];
    if (ruta === "/rest/v1/rpc/escamas_foto_parecida") return [];
    if (ruta.startsWith("/rest/v1/escamas_verificacion")) return null;
    if (ruta.startsWith("/storage/v1/object/sign/")) return { signedURL: "/object/sign/x.jpg?token=y" };
    throw new Error(`ruta no prevista: ${method} ${ruta}`);
  };
  const r = await publicar({
    env: ON, user: { id: UID }, db, especiesDatos: JSON.parse(readFileSync("assets/datos/especies.json", "utf8")),
    cuerpo: { tipo: "captura", especie_id: "lubina", captura_id: CAP, foto_path: `${UID}/${CAP}-1.jpg`, escamas: { fecha_ok: true, lat: 43.343, lon: -3.017, dhash: "0123456789abcdef" } },
    enviar: async (_e, m) => { emails.push(m); return { ok: true }; }, cargarTierra: async () => TIERRA_ES,
  });
  assert.equal(r.status, 201);
  assert.equal(r.body.verificada, true);
  assert.ok(escrito.some((e) => e.ruta.startsWith("/rest/v1/escamas_verificacion")));
  assert.match(emails[0].text, /Escamas: Verificada ✓/);
});

function dbCalculo({ datos, conceder: resultado = "concedido" }) {
  const escrito = [];
  let n = 0;
  const db = async (ruta, { method = "GET", body } = {}) => {
    escrito.push({ ruta, method, body });
    if (ruta === "/rest/v1/rpc/escamas_datos") return datos;
    if (ruta === "/rest/v1/rpc/escamas_conceder") return resultado;
    if (ruta.startsWith("/rest/v1/escamas_premios?on_conflict")) return body.map((b) => ({ ...b, id: P(900 + n++), token: "00000000-0000-4000-8000-00000000beef" }));
    return null;
  };
  return { db, escrito };
}

test("cálculo: apagado no lee nada; sin migración, «migracion_pendiente»", async () => {
  const { db, escrito } = dbCalculo({ datos: {} });
  assert.deepEqual((await calcular({ env: {}, db })).cuerpo, { omitido: "apagado" });
  assert.equal(escrito.length, 0);
  const e = new Error("Supabase POST /rest/v1/rpc/escamas_datos HTTP 404: PGRST202"); e.status = 404;
  assert.deepEqual((await calcular({ env: ON, db: async () => { throw e; } })).cuerpo, { omitido: "migracion_pendiente" });
});

test("cálculo: inserta movimientos, concede Marinero solo y avisa a Mikel del ranking del mes", async () => {
  // 10 capturas aprobadas y verificadas de A en noviembre → 10·20 + 1 primera = 210 (Marinero).
  const pubs = Array.from({ length: 10 }, (_, i) => cap(P(i + 1), A, 30 + i));
  const base = datosBase();
  base.participantes[0] = { ...base.participantes[0], email: "a@costaviva.invalid", idioma: "pt" };
  const datos = datosBase({
    participantes: base.participantes,
    publicaciones: pubs,
    verificaciones: pubs.map((p) => ({ publicacion_id: p.id, verificada: true })),
    movimientos: [], premios: [], records: [],
  });
  const enviados = [];
  const { db, escrito } = dbCalculo({ datos });
  const r = await calcular({ env: ON, db, ahora: AHORA, enviar: async (_e, m) => { enviados.push(m); return { ok: true }; } });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  const ins = escrito.find((e) => e.ruta.startsWith("/rest/v1/escamas_movimientos?on_conflict")).body;
  assert.equal(ins.reduce((s, m) => s + m.puntos, 0), 210);
  assert.ok(ins.every((m) => m.consolidado_en));
  const premios = escrito.find((e) => e.ruta.startsWith("/rest/v1/escamas_premios?on_conflict")).body;
  assert.deepEqual(premios.map((p) => `${p.tipo}:${p.clave}`).sort(), ["mensual:2026-11:es", "nivel:marinero"]);
  assert.equal(escrito.filter((e) => e.ruta === "/rest/v1/rpc/escamas_conceder").length, 1, "solo Marinero se concede solo");
  assert.ok(enviados.some((m) => m.to === ON.ADMIN_EMAIL && /ranking mensual 2026-11/.test(m.subject)), "email a Mikel");
  const alGanador = enviados.find((m) => m.to === "a@costaviva.invalid");
  assert.ok(alGanador, "email al ganador");
  assert.match(alGanador.subject, /Escamas: tens Premium/, "en su idioma");
});

test("cálculo: más de 30 premios de golpe → no crea ninguno", async () => {
  const muchos = Array.from({ length: 31 }, (_, i) => ({ user_id: U(500 + i), aceptado_en: hace(60), mayor_18: true, email_confirmado: true, pais: "es" }));
  // 100 escamas cada uno (10 movimientos de 10): 31 Marineros.
  const movs = muchos.flatMap((p, i) => Array.from({ length: 10 }, (_, k) => ({ id: `m${i}-${k}`, user_id: p.user_id, motivo: "invitado", puntos: 10, referencia: `r${i}-${k}`, mes: "2026-12-01", consolidado_en: "x" })));
  const { db, escrito } = dbCalculo({ datos: { participantes: muchos, publicaciones: [], movimientos: movs, premios: [], records: [] } });
  const r = await calcular({ env: ON, db, ahora: Date.parse("2026-12-05T00:00:00Z"), enviar: async () => ({ ok: true }) });
  assert.equal(r.status, 502);
  assert.equal(escrito.some((e) => e.ruta.startsWith("/rest/v1/escamas_premios")), false);
});

test("conceder: el enlace firmado solo enseña con GET y concede con POST", async () => {
  const pr = { id: P(800), user_id: A, tipo: "mensual", clave: "2026-11:es", meses: 1, estado: "pendiente_revision", token: "00000000-0000-4000-8000-00000000c0de", detalle: { periodo: "2026-11", pais: "es", puesto: 1 } };
  const llamadas = [];
  const db = async (ruta, { method = "GET" } = {}) => {
    llamadas.push(`${method} ${ruta.split("?")[0]}`);
    if (ruta.startsWith("/rest/v1/escamas_premios")) return [pr];
    if (ruta === "/rest/v1/rpc/escamas_conceder") return "concedido";
    if (ruta.startsWith("/storage/")) return [];
    return [];
  };
  const mal = await conceder({ env: ON, db, metodo: "POST", id: pr.id, token: "00000000-0000-4000-8000-000000000bad", accion: "conceder" });
  assert.equal(mal.status, 404);
  const ver = await conceder({ env: ON, db, metodo: "GET", id: pr.id, token: pr.token, accion: "conceder" });
  assert.equal(ver.status, 200);
  assert.match(ver.html, /Confirmar: conceder/);
  assert.equal(llamadas.includes("POST /rest/v1/rpc/escamas_conceder"), false, "un GET no concede");
  const si = await conceder({ env: ON, db, metodo: "POST", id: pr.id, token: pr.token, accion: "conceder" });
  assert.match(si.html, /Concedido/);
  assert.ok(llamadas.includes("POST /rest/v1/rpc/escamas_conceder"));
});

test("emails: a Mikel con «Revisar y conceder»; al ganador en su idioma y sin cobrar nada", () => {
  const pr = { id: P(800), tipo: "nivel", clave: "capitan", meses: 12, estado: "concedido", detalle: {} };
  const m = emailPremioAdmin({ premio: pr, participante: { apodo: "Txipi", pais: "es" }, total: 1040, enlaces: enlacesConceder(pr.id, "00000000-0000-4000-8000-00000000c0de") });
  assert.match(m.asunto, /Capitán/);
  assert.match(m.html, /Revisar y conceder/);
  assert.match(m.texto, /\/escamas-conceder\?id=.*&a=conceder/);
  for (const idioma of ["es", "en", "pt"]) {
    const u = emailPremioUsuario({ premio: pr, idioma });
    assert.ok(u.texto.length > 40);
    assert.doesNotMatch(u.texto, /€|\bprecio|\bprice|\bpreço/i);
  }
  assert.match(emailPremioUsuario({ premio: { ...pr, estado: "credito" }, idioma: "es" }).texto, /te lo guardamos/);
});

test("rutas: /escamas, /escamas-calcular, /escamas-conceder y las bases en es/en/pt", () => {
  for (const r of ["/escamas", "/escamas-calcular", "/escamas-conceder", "/escamas-bases", "/escamas-bases.html", "/en/scales-rules", "/pt/regras-escamas"]) {
    assert.equal(esRutaPermitida(r), true, r);
  }
});

test("bases: las tres versiones dicen lo esencial (sin sorteo, 18, devuelta sin puntos, protección de datos)", () => {
  const es = readFileSync("escamas-bases.html", "utf8"), en = readFileSync("en/scales-rules.html", "utf8"), pt = readFileSync("pt/regras-escamas.html", "utf8");
  assert.match(es, /sin sorteo/); assert.match(en, /no draw/); assert.match(pt, /sem sorteio/);
  assert.match(es, /mayores de 18/); assert.match(en, /over 18/); assert.match(pt, /maiores de 18/);
  assert.match(es, /insignia «🌊 Devuelta»/); assert.match(en, /«🌊 Released» badge/); assert.match(pt, /insígnia «🌊 Devolvida»/);
  // Mikel (24/12): nunca frases en negativo en las bases.
  for (const h of [es, en, pt]) assert.doesNotMatch(h, /no da escamas|earns no scales|não dá escamas|revisamos a mano|review it by hand|revemo-la à mão/);
  for (const h of [es, en, pt]) {
    assert.match(h, /id="datos"/);
    assert.match(h, /6\.1\.b|6\.º, n\.º 1, alínea b/);
    assert.doesNotMatch(h, /\son[a-z]+=/i, "sin on*= (CSP)");
  }
});

test("especie aportada y validada: 20 escamas, una vez, consolidadas y en el ranking (Mikel, 2026-12-27)", () => {
  const part = { user_id: "u1", mayor_18: true, email_confirmado: true, aceptado_en: "2026-12-24T10:00:00Z", pais: "es" };
  const datos = { participantes: [part, { user_id: "u2", mayor_18: false, email_confirmado: true, aceptado_en: "2026-12-24T10:00:00Z" }],
    aportaciones: [{ id: 1, user_id: "u1", creado_en: "2026-12-27T19:00:00Z" }, { id: 2, user_id: "u2", creado_en: "2026-12-27T19:00:00Z" }, { id: 3, user_id: "nadie", creado_en: "2026-12-27T19:00:00Z" }] };
  const movs = movimientosDeseados(datos, Date.parse("2026-12-27T20:00:00Z")).filter((m) => m.motivo === "especie_aportada");
  assert.equal(movs.length, 1);
  assert.equal(movs[0].user_id, "u1");
  assert.equal(movs[0].puntos, 20);
  assert.equal(movs[0].referencia, "sug:1");
  assert.equal(movs[0].consolidable, true);
  const r = ranking(movs.map((m) => ({ ...m, consolidado_en: "2026-12-27T20:00:00Z" })), new Map([["u1", "es"]]), { periodo: "2026-12", pais: "es" });
  assert.deepEqual(r, [{ puesto: 1, user_id: "u1", escamas: 20 }]);
  assert.ok(readFileSync(new URL("../supabase/migrations/20261227200000_escamas_especie_aportada.sql", import.meta.url), "utf8").includes("'especie_aportada'"));
});
