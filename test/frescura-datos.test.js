// Guarda de frescura y plausibilidad de los reels de datos (2027-01-02, Mikel
// vetó #1030 —temperatura hasta el 21/12 en un reel del 2/1— y #1213 —agua
// clara de las cámaras sin base—). Ver CLAUDE.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as F from "../scripts/marketing/frescura-datos.mjs";
import * as V from "../scripts/marketing/reel-visibilidad.mjs";
import { decidir } from "../scripts/marketing/veto.mjs";
import { FORMATOS } from "../scripts/marketing/reels-datos/formatos/index.mjs";

const pub = (iso) => new Date(iso);

test("cada formato del robot de reels de datos tiene su regla de frescura", () => {
  for (const f of FORMATOS) assert.ok(F.FRESCURA[f.id], `falta FRESCURA.${f.id}`);
  for (const [id, r] of Object.entries(F.FRESCURA)) {
    assert.ok(["observacion", "prevision", "perenne"].includes(r.tipo), id);
    if (r.tipo !== "perenne") assert.ok(r.maxHoras > 0 && r.maxHoras <= 96, `${id}: umbral razonable`);
  }
});

test("caso real #1030: la SST hasta el 21/12 no vale para el 2/1 a las 18:30", () => {
  const cifras = { fechas: ["2026-09-28", "2026-12-21"] };
  const hasta = F.datosHastaDe("sst", cifras);
  assert.equal(hasta, "2026-12-21");
  const r = F.comprobarFrescura({ formato: "sst", datosHasta: hasta, publicacion: pub("2027-01-02T17:30:00Z") });
  assert.equal(r.ok, false);
  assert.ok(r.edadHoras > 250);
  assert.match(r.motivo, /máximo 96 h/);
  // Preparado el domingo con el sábado y publicado el martes: vale.
  assert.equal(F.comprobarFrescura({ formato: "sst", datosHasta: "2027-01-02", publicacion: pub("2027-01-05T17:30:00Z") }).ok, true);
});

test("pluma: último día con pluma; previsiones: desde que se emitieron", () => {
  assert.equal(F.datosHastaDe("pluma", { fechas: ["2026-12-01", "2026-12-30"], ultimo: { fecha: "2026-12-28" } }), "2026-12-28");
  assert.equal(F.comprobarFrescura({ formato: "pluma", datosHasta: "2026-12-28", publicacion: pub("2027-01-05T17:30:00Z") }).ok, false);
  const ahora = new Date("2027-01-02T08:00:00Z");
  assert.equal(F.datosHastaDe("temporal", {}, { ahora }), ahora.toISOString());
  assert.equal(F.datosHastaDe("viento", { ejecucion: "2027-01-01T12:00" }), "2027-01-01T12:00");
  assert.equal(F.comprobarFrescura({ formato: "temporal", datosHasta: ahora.toISOString(), publicacion: pub("2027-01-04T10:00:00Z") }).ok, true);
  assert.equal(F.comprobarFrescura({ formato: "temporal", datosHasta: ahora.toISOString(), publicacion: pub("2027-01-06T10:00:00Z") }).ok, false);
});

test("la ventana para elegir el día se recorta a lo que aguantan los datos", () => {
  assert.equal(F.diasVentana("sst", 2), 1, "datos de ayer: solo pasado mañana");
  assert.equal(F.diasVentana("temporal", 2), 1);
  assert.equal(F.diasVentana("vacia", 2), 7, "perenne: la ventana de siempre");
  assert.equal(F.diasVentana("sst", 9), 1, "nunca menos de un día (la guarda decide)");
  const robot = readFileSync(new URL("../scripts/marketing/reels-datos/robot.mjs", import.meta.url), "utf8");
  assert.match(robot, /diasVentana\(f\.id, diasEntre\(hoyZ, primero\)\)/);
  assert.match(robot, /dias: diasVentana\(f\.id, f\.antelacionDias \?\? 2\)/);
});

test("perennes (vacía el mar, faros) no caducan; un formato de datos sin fecha no vale", () => {
  assert.equal(F.datosHastaDe("vacia", {}), null);
  assert.equal(F.comprobarFrescura({ formato: "vacia", datosHasta: null, publicacion: pub("2027-02-01T10:00:00Z") }).ok, true);
  assert.equal(F.comprobarFrescura({ formato: "sst", datosHasta: null, publicacion: pub("2027-01-02T10:00:00Z") }).ok, false);
});

test("el texto dice siempre la fecha de los datos (es/en/pt), antes de los créditos", () => {
  assert.equal(F.lineaFechaDatos({ tipo: "observacion", datosHasta: "2026-12-21", idioma: "es" }), "📅 Datos hasta el 21/12/2026.");
  assert.equal(F.lineaFechaDatos({ tipo: "observacion", datosHasta: "2026-12-21", idioma: "en" }), "📅 Data up to 21 Dec 2026.");
  assert.equal(F.lineaFechaDatos({ tipo: "prevision", datosHasta: "2027-01-02T08:00:00Z", idioma: "pt" }), "📅 Previsão emitida a 2/1/2027.");
  const pie = "Pregunta\n\nDatos: Copernicus\n\n#pesca";
  const con = F.conFechaDatos(pie, "📅 Datos hasta el 21/12/2026.");
  assert.equal(con, "Pregunta\n\n📅 Datos hasta el 21/12/2026.\n\nDatos: Copernicus\n\n#pesca");
  assert.equal(F.conFechaDatos(con, "📅 Datos hasta el 21/12/2026."), con, "nunca dos veces");
  assert.match(F.conFechaDatos("Texto\n\n#pesca", "📅 X"), /📅 X\n\n#pesca$/);
});

test("al publicar: pieza de datos caducada o sin fecha no sale; las demás, igual que antes", () => {
  const ahora = new Date("2027-01-02T17:30:00Z");
  assert.equal(F.frescuraAlPublicar({ tipo: "reel-datos-sst-algarve", formato: "sst", datosHasta: "2026-12-21" }, ahora).ok, false);
  assert.equal(F.frescuraAlPublicar({ tipo: "reel-datos-sst-algarve", formato: "sst" }, ahora).ok, false, "sin datosHasta (pieza vieja)");
  assert.equal(F.frescuraAlPublicar({ tipo: "reel-datos-sst-algarve", formato: "sst", datosHasta: "2027-01-01" }, ahora).ok, true);
  assert.equal(F.frescuraAlPublicar({ tipo: "reel-datos-vacia-canarias", formato: "vacia" }, ahora).ok, true);
  assert.equal(F.frescuraAlPublicar({ tipo: "reel-peces" }, ahora).ok, true);
  // El umbral de la PIEZA no manda (un Issue editado no lo amplía).
  assert.equal(F.frescuraAlPublicar({ formato: "sst", tipo: "reel-datos-sst-x", datosHasta: "2026-12-21", datosMaxHoras: 9999 }, ahora).ok, false);
  // Visibilidad: necesita la segunda fuente, aunque los datos sean de ayer.
  assert.equal(F.frescuraAlPublicar({ tipo: "reel-visibilidad", datosHasta: "2027-01-01" }, ahora).ok, false);
  assert.equal(F.frescuraAlPublicar({ tipo: "reel-visibilidad", datosHasta: "2027-01-02", validadaDosFuentes: true }, ahora).ok, true);
});

test("la publicación automática avisa (no publica) una pieza con datos caducados", () => {
  const pieza = { tipo: "reel-visibilidad", fecha: "2027-01-02", hora: "09:00", mercado: "es", publicUrl: "https://costaviva.org/assets/marketing/reels/2027-01-02-visibilidad.mp4", captionInstagram: "¿Dónde está el agua más clara para bucear? texto", captionFacebook: "¿Dónde está el agua más clara para bucear? texto", creadoEn: "2027-01-01T18:00:00Z" };
  const d = decidir({ issue: 1, pieza, dueno: "Mikel1972", creado: "2027-01-01T18:00:00Z", ahora: new Date("2027-01-02T08:05:00Z"), automatica: "true" });
  assert.equal(d.accion, "avisar");
  assert.equal(d.clave, "datos-viejos");
});

test("visibilidad: sin segunda fuente no hay reel; con ella, solo si confirma cada spot", () => {
  const claros = [{ slug: "cangas" }, { slug: "baiona" }];
  assert.equal(V.SEGUNDA_FUENTE, null, "mientras la lectura de las cámaras no esté validada");
  assert.equal(V.plausibilidadVisibilidad({ claros }).ok, false);
  assert.equal(V.plausibilidadVisibilidad({ claros, segundaFuente: { cangas: { acuerdo: true } } }).ok, false);
  assert.equal(V.plausibilidadVisibilidad({ claros, segundaFuente: { cangas: { acuerdo: true }, baiona: { acuerdo: true } } }).ok, true);
});

test("visibilidad: fuera las cámaras sin señal o congeladas; la fecha es la de la lectura, no la de ayer", () => {
  const T = (etiqueta, actualizado) => ({ etiqueta, actualizado, lecturas: 80, percentil: 0.9 });
  const f = V.lecturasFrescas({ mundaka: T("no turbia", "2027-01-01"), cangas: T("no turbia", "2026-12-31") }, "2027-01-01", 1, { mundaka: { sinSenal: true, motivo: "frame_congelado" } });
  assert.deepEqual(f.map((x) => x.slug), ["cangas"]);
  assert.equal(V.fechaDeLecturas([{ actualizado: "2027-01-01" }, { actualizado: "2026-12-31" }]), "2026-12-31");
});

test("el robot y la visibilidad usan las guardas; publicar-pieza y veto las miran", () => {
  const robot = readFileSync(new URL("../scripts/marketing/reels-datos/robot.mjs", import.meta.url), "utf8");
  assert.match(robot, /frescuraDe\(f, r\.cifras, publicacion/);
  assert.match(robot, /frescuraDe\(f, r\.cifras, momentoUtc/);
  assert.match(robot, /conFechaDatos\(pieza\.captionInstagram/);
  const vis = readFileSync(new URL("../scripts/marketing/reel-visibilidad.mjs", import.meta.url), "utf8");
  assert.match(vis, /plausibilidadVisibilidad\(\{ claros \}\)/);
  assert.match(vis, /comprobarFrescura\(\{ formato: "visibilidad"/);
  assert.match(readFileSync(new URL("../scripts/marketing/publicar-pieza.mjs", import.meta.url), "utf8"), /frescuraAlPublicar\(piezaIssue/);
  assert.match(readFileSync(new URL("../scripts/marketing/veto.mjs", import.meta.url), "utf8"), /frescuraAlPublicar\(pieza, ahora\)/);
});
