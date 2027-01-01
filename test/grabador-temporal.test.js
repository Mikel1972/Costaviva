// test/grabador-temporal.test.js — grabador del temporal (2026-12-17,
// TEMPORAL hasta el 21/12; CLAUDE.md «Grabador del temporal»). Lógica pura
// y guardas del workflow. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FIN_GRABACION, dentroDeVentana, franja, PUNTOS, ESTACIONES, lecturasBoyas, lecturaNazare, lecturasEstaciones,
  soloNuevas, claveLectura, valoresEnHora, serieEnVentana, tocaPrevisionCompleta, nombrePrevision, unidades,
  CAMARAS_GRABADOR, urlsDeWebcam, urlMarine, urlForecast,
} from "../scripts/temporal/grabador/lib.mjs";
import { fuentesDe } from "../scripts/temporal/grabador/fotogramas.mjs";
import { CAMARAS_EXTERNAS } from "../assets/js/camaras-externas.js";
import { ESTACIONES_AEMET } from "../functions/prevision.js";
import { validarConsultaProxy } from "../functions/_lib/proxy-meteo.js";

const H = 3600e3;

test("ventana: graba hasta el 21/12 23:59 UTC y después nada", () => {
  assert.equal(FIN_GRABACION, Date.parse("2026-12-22T00:00:00Z"));
  assert.equal(dentroDeVentana(Date.parse("2026-12-21T23:59:59Z")), true);
  assert.equal(dentroDeVentana(Date.parse("2026-12-22T00:00:00Z")), false);
  assert.equal(dentroDeVentana(Date.parse("2026-12-25T10:00:00Z")), false);
});

test("franja de 30 min", () => {
  assert.equal(franja(Date.parse("2026-12-19T21:07:12Z")), "2026-12-19T21:00:00Z");
  assert.equal(franja(Date.parse("2026-12-19T21:35:00Z")), "2026-12-19T21:30:00Z");
});

test("boyas: filas planas, viento y corriente también en km/h", () => {
  const raw = {
    "6200083": { nombre: "Villano", lat: 43.5, lon: -9.2, filas: [
      { hora: "2026-12-19T21:00:00Z", hs: 7.1, hmax: 12.4, tp: 14.2, viento_ms: 20, racha_ms: 25, corriente_ms: 0.5 },
      { hora: "2026-12-19T21:10:00Z", presion: 978.4 },
    ] },
    _generado_en: "2026-12-19T21:40:00Z",
  };
  const l = lecturasBoyas(raw);
  assert.equal(l.length, 2);
  assert.deepEqual(l[0], { boya: "6200083", nombre: "Villano", hora: "2026-12-19T21:00:00Z", hs: 7.1, hmax: 12.4, tp: 14.2, viento_ms: 20, racha_ms: 25, corriente_ms: 0.5, viento_kmh: 72, racha_kmh: 90, corriente_kmh: 1.8 });
  assert.equal(l[1].presion, 978.4);
  assert.deepEqual(lecturasBoyas(null), []);
});

test("Nazaré desde /prevision; con error o sin altura, nada", () => {
  const b = [{ codigo: "PT-nazare-costeira", nombre: "Nazaré", actualizado: "2026-12-19T22:00:00Z", alturaSignificativa: 5.2, periodoPico: 15, dirOla: "WNW 295°", tempAgua: 15.8 }];
  assert.deepEqual(lecturaNazare(b), { boya: "PT-nazare-costeira", nombre: "Nazaré", hora: "2026-12-19T22:00:00Z", hs: 5.2, tp: 15, dir: 295, t_agua: 15.8 });
  assert.equal(lecturaNazare([{ codigo: "PT-nazare-costeira", error: "x" }]), null);
  assert.equal(lecturaNazare(undefined), null);
});

test("estaciones AEMET: m/s a km/h y hora con +0000 a UTC", () => {
  const e = { "1387": { vv: 10, vmax: 30, dv: 260, pres: 980.1, presNmar: 985.2, ta: 12, prec: 7.3999999, actualizado: "2026-12-19T21:00:00+0000" }, "0076": { vv: 1, actualizado: "2026-12-19T21:00:00+0000" } };
  const l = lecturasEstaciones(e, { 1387: "A Coruña" });
  assert.equal(l.length, 1, "solo las de la costa atlántica y cantábrica");
  assert.deepEqual(l[0], { estacion: "1387", nombre: "A Coruña", hora: "2026-12-19T21:00:00Z", viento_kmh: 36, racha_kmh: 108, viento_dir: 260, presion: 980.1, presion_mar: 985.2, t_aire: 12, lluvia_mm: 7.4 });
  for (const id of ESTACIONES) assert.ok(ESTACIONES_AEMET.some((x) => x.idema === id), `${id} no está en ESTACIONES_AEMET`);
});

test("soloNuevas: no repite boya+hora ya guardada ni dentro del lote", () => {
  const a = { boya: "x", hora: "h1" };
  const b = { boya: "x", hora: "h2" };
  const c = { estacion: "1387", hora: "h1" };
  assert.deepEqual(soloNuevas([a, b, { ...b }, c], [claveLectura(a)]), [b, c]);
});

function meteo(t0, n, campos, unidades = {}) {
  const time = Array.from({ length: n }, (_, i) => new Date(t0 + i * H).toISOString().slice(0, 16));
  const hourly = { time };
  for (const [k, f] of Object.entries(campos)) hourly[k] = time.map((_, i) => f(i));
  return { hourly, hourly_units: { time: "iso8601", ...unidades } };
}

test("valoresEnHora: la hora en punto que contiene el momento, con nombres cortos", () => {
  const t0 = Date.parse("2026-12-19T00:00:00Z");
  const m = meteo(t0, 48, { wave_height: (i) => i / 10, wave_period: () => null });
  assert.deepEqual(valoresEnHora(m, t0 + 21 * H + 40 * 60e3), { ola: 2.1, periodo: null });
  assert.deepEqual(valoresEnHora(m, t0 + 100 * H), {});
  assert.deepEqual(valoresEnHora({}, t0), {});
});

test("serieEnVentana: une mar y atmósfera y recorta al 22/12", () => {
  const t0 = Date.parse("2026-12-19T00:00:00Z");
  const mar = meteo(t0, 120, { wave_height: () => 5 }, { wave_height: "m" });
  const aire = meteo(t0, 120, { wind_gusts_10m: () => 90, pressure_msl: () => 975 }, { wind_gusts_10m: "km/h" });
  const s = serieEnVentana(mar, aire);
  assert.equal(s.time.length, 72);
  assert.equal(s.time.at(-1), "2026-12-21T23:00Z");
  assert.equal(s.ola.length, 72);
  assert.equal(s.racha_kmh[0], 90);
  assert.equal(s.presion[0], 975);
  assert.deepEqual(unidades(mar, aire), { ola: "m", racha_kmh: "km/h" });
});

test("previsión completa: la primera y luego cada 6 h", () => {
  const t = Date.parse("2026-12-18T12:05:00Z");
  assert.equal(tocaPrevisionCompleta([], t), true);
  assert.equal(tocaPrevisionCompleta(["2026-12-18T09Z.json"], t), false);
  assert.equal(tocaPrevisionCompleta(["2026-12-18T06Z.json", ".gitkeep"], t), true);
  assert.equal(nombrePrevision(t), "2026-12-18T12Z.json");
});

test("las URLs de previsión pasan la lista blanca del proxy /meteo", () => {
  for (const p of PUNTOS) {
    for (const [api, url] of [["marine", urlMarine("https://x", p)], ["forecast", urlForecast("https://x", p)]]) {
      const r = validarConsultaProxy(api, new URL(url).searchParams);
      assert.ok(r.ok, `${p.id} ${api}: ${r.error}`);
    }
  }
});

test("cámaras: dueño y condiciones, nunca externas ni sin_robot ni MJPEG, todas con fuente", () => {
  const externas = new Set(CAMARAS_EXTERNAS.map((c) => c.id));
  assert.ok(CAMARAS_GRABADOR.length >= 4 && CAMARAS_GRABADOR.length <= 6);
  for (const c of CAMARAS_GRABADOR) {
    assert.ok(c.dueno && c.condiciones && c.region, c.id);
    assert.ok(!externas.has(c.id), `${c.id} es de camaras-externas.js (no se descargan)`);
    assert.ok(!c.sin_robot, c.id);
    assert.ok(fuentesDe(c).length >= 1, `${c.id} sin URL`);
  }
  assert.deepEqual(urlsDeWebcam(["https://a/x.jpg", { url: "https://b/y", mjpeg: true }, { url: "https://c/z.jpg", sin_robot: true }, { url: "https://d/w.jpg" }]), ["https://a/x.jpg", "https://d/w.jpg"]);
  assert.deepEqual(urlsDeWebcam(undefined), []);
});

test("workflow: guarda de fecha, [skip ci], fotogramas solo en artefacto de 14 días, sin secretos", () => {
  const yml = readFileSync(new URL("../.github/workflows/grabador-temporal.yml", import.meta.url), "utf8");
  const sh = readFileSync(new URL("../scripts/temporal/grabador/bucle.sh", import.meta.url), "utf8");
  assert.match(yml, /2026-12-22T00:00:00Z/);
  assert.match(sh, /2026-12-22T00:00:00Z/);
  assert.match(sh, /\[skip ci\]/);
  assert.match(yml, /retention-days: 14/);
  assert.match(yml, /path: \/tmp\/fotogramas-temporal\//);
  assert.match(sh, /FOTOS=\/tmp\/fotogramas-temporal/);
  assert.doesNotMatch(yml, /secrets\./);
  assert.match(yml, /AUTOMATION_PAUSED/);
  assert.match(yml, /cancel-in-progress: false/);
});

test("orilla: una fila por spot de la costa norte con la estimación de /prevision", async () => {
  const { filasOrilla } = await import("../scripts/temporal/grabador/lib.mjs");
  const prevision = {
    camaras: { donostia: { sinSenal: false } },
    spots: [
      { slug: "donostia", lat: 43.32, lon: -1.98, zonaOleaje: { orilla: { camara: "donostia", propia: true, n: 76 } },
        bloques: [{ horaISO: "2026-12-19T12:00", altura: [0.6, 0.7], alturaMarAbierto: [3.4, 3.7], periodo: 13, coefCosta: 0.176, marDeFondo: { altura: 3, alturaOrilla: 0.6, periodo: 14, subida: 1.2, nivel: "moderada" } }] },
      { slug: "malaga", lat: 36.7, lon: -4.4, bloques: [{}] },
    ],
  };
  const f = filasOrilla(prevision, "2026-12-19T12:00:00Z");
  assert.equal(f.length, 1);
  assert.equal(f[0].spot, "donostia");
  assert.deepEqual(f[0].orilla, [0.6, 0.7]);
  assert.equal(f[0].camara, "donostia");
  assert.equal(f[0].nCalibracion, 76);
  assert.equal(f[0].camaraEstado, "ok");
});
