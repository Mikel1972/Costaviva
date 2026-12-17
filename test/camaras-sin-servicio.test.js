// Cámaras sin servicio (2026-12-17, Mikel, tras Mundaka): noche frente a
// avería por la luz del spot, reserva a los 3 días, cola de reemplazo,
// revisión mensual de la reserva y borrado a los 5 meses.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  alturaSol, esDeDia, nocheOAveria, diagnosticar, calcularReserva, tocaRevisarReserva, lineasInforme,
  lugaresDeSpots, sinServicioLargo, DIAS_AVISO, MESES_BORRAR, DIAS_REVISION_RESERVA,
} from "../scripts/camaras/sin-servicio.mjs";
import { SPOTS_NZ } from "../functions/_lib/nz/spots-nz.js";

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const LUGARES = lugaresDeSpots(leer("functions/prevision.js"), SPOTS_NZ);
const MUNDAKA = LUGARES.get("mundaka");
const AHORA = Date.parse("2026-12-17T03:02:51Z"); // hora del volcado: noche en España
const DIA = 86400000;

test("lugares de los spots: coordenadas y zona horaria", () => {
  assert.equal(MUNDAKA.zona, "Europe/Madrid");
  assert.ok(Math.abs(MUNDAKA.lat - 43.4) < 0.1);
  assert.equal(LUGARES.get("nz-tairua")?.zona, "Pacific/Auckland");
});

test("altura del sol y día/noche por spot", () => {
  assert.ok(alturaSol(Date.parse("2026-12-17T12:00:00Z"), MUNDAKA.lat, MUNDAKA.lon) > 15);
  assert.ok(alturaSol(AHORA, MUNDAKA.lat, MUNDAKA.lon) < -30);
  assert.equal(esDeDia(AHORA, MUNDAKA), false);
  // Las 03:00 UTC son las 16:00 en Nueva Zelanda: de día allí.
  assert.equal(esDeDia(AHORA, LUGARES.get("nz-tairua")), true);
  // Sin coordenadas: 07-21 en la hora local del spot.
  assert.equal(esDeDia(Date.parse("2026-12-17T03:00:00Z"), { zona: "Pacific/Auckland" }), true);
  assert.equal(esDeDia(Date.parse("2026-12-17T03:00:00Z"), { zona: "Europe/Lisbon" }), false);
  assert.equal(esDeDia(Date.parse("2026-12-17T12:00:00Z"), { zona: "Atlantic/Canary" }), true);
});

test("congelada de noche solo si cambió en la última luz del día", () => {
  // Paró al anochecer (18:00 UTC = 19:00 en Mundaka, ya sin luz): noche.
  assert.equal(nocheOAveria("2026-12-16T18:00:00Z", AHORA, MUNDAKA), "noche");
  // Paró a mediodía: horas de luz con la misma imagen = avería, aunque se mire de noche.
  assert.equal(nocheOAveria("2026-12-16T12:00:00Z", AHORA, MUNDAKA), "averia");
  // Mundaka real: la misma foto desde el 25 de octubre.
  assert.equal(nocheOAveria("2026-10-25T10:00:00Z", AHORA, MUNDAKA), "averia");
  // Paró de noche y ya es de día bien entrado (12:00 UTC): avería.
  assert.equal(nocheOAveria("2026-12-16T22:00:00Z", Date.parse("2026-12-17T12:00:00Z"), MUNDAKA), "averia");
  // Sin fecha: no se puede dar por noche.
  assert.equal(nocheOAveria(null, AHORA, MUNDAKA), "averia");
});

test("diagnóstico de una fila de camara_estado", () => {
  const congelada = { spot_slug: "mundaka", sin_senal: true, motivo: "frame_congelado", fallos_seguidos: 0, ultima_senal_en: "2026-12-17T03:00:41Z", hash_desde: "2026-10-25T10:00:00Z" };
  assert.deepEqual(diagnosticar(congelada, MUNDAKA, AHORA), { estado: "averia", motivo: "frame_congelado", desde: "2026-10-25T10:00:00Z", dias: 52 });
  const noche = { ...congelada, spot_slug: "bakio", hash_desde: "2026-12-16T18:30:00Z" };
  const d = diagnosticar(noche, LUGARES.get("bakio"), AHORA);
  assert.equal(d.estado, "noche");
  assert.equal(sinServicioLargo(d), false);
  assert.equal(diagnosticar({ spot_slug: "x", sin_senal: false, motivo: "ok" }, {}, AHORA), null);
  assert.equal(diagnosticar({ spot_slug: "ext-meo", sin_senal: false, motivo: "no_verificable_403" }, {}, AHORA), null);
  assert.equal(diagnosticar({ spot_slug: "ext-meo", sin_senal: true, motivo: "no_verificable_403" }, {}, AHORA), null);
  const caida = diagnosticar({ spot_slug: "valencia", sin_senal: true, motivo: "origen_404", ultima_senal_en: "2026-12-04T12:00:35Z" }, LUGARES.get("valencia"), AHORA);
  assert.equal(caida.estado, "caida");
  assert.equal(caida.dias, 12);
  // Imagen parada: desde el Last-Modified del dueño (va en hash_desde).
  const parada = diagnosticar({ spot_slug: "ext-x", sin_senal: true, motivo: "imagen_parada", ultima_senal_en: "2026-12-14T01:30:00Z", hash_desde: "2026-12-02T23:53:47Z" }, {}, AHORA);
  assert.equal(parada.desde, "2026-12-02T23:53:47.000Z");
  // Marcada a mano como caída.
  const marcada = diagnosticar(null, {}, AHORA, { caida_comprobada: { fecha: "2026-12-01", nota: "no emite" } });
  assert.deepEqual([marcada.estado, marcada.motivo, marcada.dias], ["caida", "caida_comprobada", 16]);
});

// Volcado de un día como el del 17/12 (recortado).
const FILAS = [
  { spot_slug: "mundaka", sin_senal: true, motivo: "frame_congelado", fallos_seguidos: 0, ultima_senal_en: "2026-12-17T03:00:41Z", hash_desde: "2026-10-25T10:00:00Z", comprobado_en: "2026-12-17T03:00:41Z" },
  { spot_slug: "ext-surfline-mundaka", sin_senal: false, motivo: "ok", fallos_seguidos: 0, ultima_senal_en: "2026-12-17T03:00:41Z", comprobado_en: "2026-12-17T03:00:41Z" },
  { spot_slug: "valencia", sin_senal: true, motivo: "origen_404", fallos_seguidos: 631, ultima_senal_en: "2026-12-04T12:00:35Z", comprobado_en: "2026-12-17T03:00:41Z" },
  { spot_slug: "bakio", sin_senal: true, motivo: "frame_congelado", fallos_seguidos: 0, ultima_senal_en: "2026-12-17T03:00:41Z", hash_desde: "2026-12-16T18:30:00Z", comprobado_en: "2026-12-17T03:00:41Z" },
  { spot_slug: "orio", sin_senal: true, motivo: "sin_respuesta", fallos_seguidos: 3, ultima_senal_en: "2026-12-16T09:00:00Z", comprobado_en: "2026-12-17T03:00:41Z" },
  { spot_slug: "ext-nz-tairua-cam-era", sin_senal: false, motivo: "no_verificable_condiciones", fallos_seguidos: 0, comprobado_en: "2026-12-17T03:00:41Z" },
  { spot_slug: "ext-ya-retirada", sin_senal: true, motivo: "windy_no_existe", ultima_senal_en: "2026-11-01T00:00:00Z" },
];

test("reserva a los 3 días, cola de reemplazo y para borrar", () => {
  assert.equal(DIAS_AVISO, 3);
  assert.equal(MESES_BORRAR, 5);
  const previo = {
    reserva: [{ clave: "valencia", reserva_desde: "2026-07-01T00:00:00Z" }],
    buscar_reemplazo: [{ spot: "valencia", en_cola_desde: "2026-12-08T03:00:00Z" }],
  };
  const r = calcularReserva(FILAS, { lugares: LUGARES, previo, ahoraMs: AHORA });
  // Mundaka (52 días congelada) y Valencia (12 días) en reserva; Bakio es de
  // noche, Orio lleva menos de 3 días, Tairua no se puede verificar y la
  // retirada del código no cuenta.
  assert.deepEqual(r.reserva.map((c) => c.clave), ["mundaka", "valencia"]);
  const mundaka = r.reserva[0];
  assert.equal(mundaka.reserva_desde, "2026-10-28T10:00:00.000Z");
  assert.equal(mundaka.proxima_revision, "2027-01-16T03:00:41.000Z");
  assert.equal(mundaka.borrar_desde, "2027-03-28T10:00:00.000Z");
  // Mundaka ya tiene otra cámara que funciona (Surfline): no se le busca.
  // Valencia no tiene ninguna: a la cola, conservando la fecha de entrada.
  assert.deepEqual(r.buscar_reemplazo.map((b) => [b.spot, b.camara, b.en_cola_desde]), [["valencia", "valencia", "2026-12-08T03:00:00Z"]]);
  // Valencia lleva en reserva desde julio (fecha del fichero previo): más de 5 meses.
  assert.deepEqual(r.para_borrar, ["valencia"]);
  assert.equal(r.diagnosticos.find((d) => d.clave === "bakio").estado, "noche");
});

test("cuando vuelve a funcionar, sale de la reserva y de la cola", () => {
  const filas = FILAS.map((f) => (f.spot_slug === "valencia" ? { ...f, sin_senal: false, motivo: "ok", fallos_seguidos: 0 } : f));
  const r = calcularReserva(filas, { lugares: LUGARES, previo: { buscar_reemplazo: [{ spot: "valencia" }] }, ahoraMs: AHORA });
  assert.deepEqual(r.reserva.map((c) => c.clave), ["mundaka"]);
  assert.deepEqual(r.buscar_reemplazo, []);
});

test("la reserva se mira una vez al mes, o si la otra cámara del spot cae", () => {
  assert.equal(DIAS_REVISION_RESERVA, 30);
  const entrada = { clave: "mundaka", spot: "mundaka" };
  const propias = new Set(["mundaka", "valencia"]);
  const hace = (d) => ({ comprobadoEn: new Date(AHORA - d * DIA).toISOString() });
  const conSurflineBien = { mundaka: { sinSenal: true, motivo: "frame_congelado" }, "ext-surfline-mundaka": { sinSenal: false, motivo: "ok" } };
  assert.equal(tocaRevisarReserva(entrada, hace(10), conSurflineBien, AHORA, propias), false);
  assert.equal(tocaRevisarReserva(entrada, hace(31), conSurflineBien, AHORA, propias), true);
  // Surfline también cae: se vuelve a mirar ya (como mucho una vez al día).
  const conSurflineCaida = { ...conSurflineBien, "ext-surfline-mundaka": { sinSenal: true, motivo: "http_404" } };
  assert.equal(tocaRevisarReserva(entrada, hace(2), conSurflineCaida, AHORA, propias), true);
  assert.equal(tocaRevisarReserva(entrada, hace(0.1), conSurflineCaida, AHORA, propias), false);
  // Sin otra cámara en el spot: solo la mensual (la cola ya le busca sustituta).
  assert.equal(tocaRevisarReserva({ clave: "valencia", spot: "valencia" }, hace(2), {}, AHORA, propias), false);
  // Sin robot por condiciones del dueño: nunca se le pide nada.
  assert.equal(tocaRevisarReserva({ clave: "ext-nz-tairua-cam-era", spot: "nz-tairua", sin_robot: true }, hace(40), {}, AHORA, propias), false);
  // Sin fecha de la última comprobación: se mira.
  assert.equal(tocaRevisarReserva(entrada, null, conSurflineBien, AHORA, propias), true);
});

test("texto del informe diario", () => {
  const r = calcularReserva(FILAS, { lugares: LUGARES, previo: { reserva: [{ clave: "valencia", reserva_desde: "2026-07-01T00:00:00Z" }] }, ahoraMs: AHORA });
  const l = lineasInforme(r, Date.parse("2026-12-17T07:00:00Z"));
  assert.equal(l.length, 2);
  assert.match(l[0], /^ {2}- cámara propia \(Mundaka\): la imagen no cambia desde el 25\/10\/2026 \(52 días\) — en reserva, el spot tiene otra cámara; próxima revisión 16\/01\/2027\.$/);
  assert.match(l[1], /Valencia \(Malvarrosa\)\): error 404 del servidor desde el 04\/12\/2026 \(12 días\) — 🗑 para borrar/);
  assert.deepEqual(lineasInforme({ reserva: [] }), []);
  assert.deepEqual(lineasInforme(null), []);
});

test("cableado: volcado, robot de salud, informe y rutinas", () => {
  const salud = leer(".github/workflows/camaras-salud.yml");
  assert.match(salud, /hash_desde/);
  assert.match(salud, /volcar-estado\.mjs/);
  assert.match(salud, /camaras-reserva\.json/);
  assert.match(leer("scripts/camaras/comprobar-camaras.mjs"), /tocaRevisarReserva/);
  const informe = leer(".github/workflows/daily-report.yml");
  assert.match(informe, /📷 Cámaras sin servicio/);
  assert.match(informe, /informe-sin-servicio\.mjs/);
  assert.match(leer("scripts/saldo/rutina-buscador-fuentes.txt"), /camaras-reserva\.json/);
  const caidas = leer("scripts/saldo/rutina-camaras-caidas.txt");
  assert.match(caidas, /diagnostico/);
  assert.match(caidas, /para_borrar/);
});
