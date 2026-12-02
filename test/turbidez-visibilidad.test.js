// Turbidez relativa en /prevision y reel "¿Dónde está el agua más clara?"
// (2026-12-02, Mikel: «es importante lo de la turbidez, destaquémoslo de vez
// en cuando»). Lógica pura, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { clasificarTurbidez, SPOTS } from "../functions/prevision.js";
import * as V from "../scripts/marketing/reel-visibilidad.mjs";
import { sumarDias } from "../scripts/marketing/calendario.mjs";

// n días de lecturas de un spot que acaban en `hasta`, con la última `ultima`.
function serie(slug, n, hasta, ultima, base = 30) {
  const filas = [];
  for (let i = n - 1; i >= 1; i--) filas.push({ spot_slug: slug, fecha: sumarDias(hasta, -i), saturacion_media: base + (i % 10) });
  filas.push({ spot_slug: slug, fecha: hasta, saturacion_media: ultima });
  return filas;
}

test("clasificarTurbidez: la última lectura de verdad, contra el propio histórico", () => {
  const filas = [...serie("bakio", 30, "2026-12-02", 99), ...serie("zarautz", 30, "2026-12-02", 1), ...serie("nuevo", 5, "2026-12-02", 50)];
  // Desordenadas a propósito: la clasificación no depende del orden de llegada.
  const t = clasificarTurbidez(filas.reverse());
  assert.equal(t.bakio.etiqueta, "no turbia");
  assert.equal(t.bakio.actualizado, "2026-12-02");
  assert.equal(t.bakio.percentil, 1);
  assert.equal(t.zarautz.etiqueta, "muy turbia");
  assert.equal(t.nuevo, undefined, "con menos de 14 lecturas, S/D");
});

test("/prevision pide la turbidez por páginas (PostgREST corta en 1000 filas)", () => {
  const src = readFileSync("functions/prevision.js", "utf8");
  assert.match(src, /&limit=\$\{TURBIDEZ_FILAS_PAGINA\}&offset=\$\{pagina \* TURBIDEZ_FILAS_PAGINA\}/);
  assert.match(src, /if \(lote\.length < TURBIDEZ_FILAS_PAGINA\) break;/);
});

const T = (etiqueta, actualizado, percentil = 0.9, lecturas = 78) => ({ etiqueta, actualizado, percentil, lecturas });

test("lecturasFrescas: solo las de hoy o ayer (una cámara caída no cuenta)", () => {
  const f = V.lecturasFrescas({ bakio: T("no turbia", "2026-12-04"), deba: T("no turbia", "2026-12-03"), zarautz: T("turbia", "2026-10-12"), x: null }, "2026-12-04");
  assert.deepEqual(f.map((x) => x.slug).sort(), ["bakio", "deba"]);
});

test("elegirClaros: solo 'no turbia', de más a menos clara y sin vecinas pegadas", () => {
  const frescas = [
    { slug: "mundaka", etiqueta: "no turbia", percentil: 0.92 },
    { slug: "bakio", etiqueta: "no turbia", percentil: 0.94 }, // a ~10 km de Mundaka
    { slug: "gandia", etiqueta: "no turbia", percentil: 0.99 },
    { slug: "altea", etiqueta: "muy turbia", percentil: 0.01 },
    { slug: "inventado", etiqueta: "no turbia", percentil: 1 },
  ];
  const c = V.elegirClaros(frescas);
  assert.deepEqual(c.map((x) => x.slug), ["gandia", "bakio"]);
});

test("tocaVisibilidad: cada 14 días en temporada, 28 en invierno, antes si hay agua clara en muchos sitios", () => {
  const claros = (n, total = n) => Array.from({ length: total }, (_, i) => ({ slug: `s${i}`, etiqueta: i < n ? "no turbia" : "turbia" }));
  assert.equal(V.intervaloDias(7), 14);
  assert.equal(V.intervaloDias(12), 28);
  // Primera vez: toca si hay al menos 3 spots claros.
  assert.equal(V.tocaVisibilidad({ fecha: "2026-12-05", frescas: claros(3, 20) }).toca, true);
  assert.equal(V.tocaVisibilidad({ fecha: "2026-12-05", frescas: claros(2, 20) }).toca, false);
  // Verano: a los 14 días sí, a los 7 no (salvo agua clara en la mitad o más).
  assert.equal(V.tocaVisibilidad({ fecha: "2027-07-17", ultima: "2027-07-03", frescas: claros(3, 20) }).toca, true);
  assert.equal(V.tocaVisibilidad({ fecha: "2027-07-10", ultima: "2027-07-03", frescas: claros(3, 20) }).toca, false);
  assert.equal(V.tocaVisibilidad({ fecha: "2027-07-10", ultima: "2027-07-03", frescas: claros(10, 20) }).toca, true);
  // Invierno: a los 14 días no, salvo excepcional; a los 28 sí.
  assert.equal(V.tocaVisibilidad({ fecha: "2026-12-19", ultima: "2026-12-05", frescas: claros(4, 20) }).toca, false);
  assert.equal(V.tocaVisibilidad({ fecha: "2026-12-19", ultima: "2026-12-05", frescas: claros(12, 20) }).toca, true);
  assert.equal(V.tocaVisibilidad({ fecha: "2026-12-12", ultima: "2026-12-05", frescas: claros(12, 20) }).toca, false);
  assert.equal(V.tocaVisibilidad({ fecha: "2027-01-02", ultima: "2026-12-05", frescas: claros(4, 20) }).toca, true);
  // Con pocas cámaras, "excepcional" no cuenta.
  assert.equal(V.tocaVisibilidad({ fecha: "2027-07-10", ultima: "2027-07-03", frescas: claros(4, 5) }).toca, false);
});

test("pieza: datos reales, sin huecos, sin metros de visibilidad y con dónde verlo en la app", () => {
  const spot = (slug) => SPOTS.find((s) => s.slug === slug);
  const claros = [
    { slug: "gandia", spot: spot("gandia"), percentil: 0.99, lecturas: 72 },
    { slug: "deba", spot: spot("deba"), percentil: 0.97, lecturas: 64 },
    { slug: "baiona", spot: spot("baiona"), percentil: 0.68, lecturas: 78 },
  ];
  assert.ok(claros.every((x) => x.spot), "spots de ejemplo existentes");
  const d = V.datosReel({ claros, fechaLectura: "2026-12-04", truco: 0, credito: "Vídeo: x", lema: "L" });
  assert.equal(d.gancho, "¿Dónde está el agua más clara para bucear?");
  assert.equal(d.spot, "Agua clara<br>viernes 4/12");
  assert.equal(d.tarjetas.length, 4);
  assert.equal(d.tarjetas[0].sub, "Más clara que 70 de sus últimos 72 días");
  assert.equal(V.textoPercentil({ percentil: 1, lecturas: 73 }), "La más clara de sus últimos 73 días");
  assert.equal(V.textoPercentil({ percentil: null, lecturas: 73 }), "Más clara de lo normal en este spot");
  assert.equal(d.tarjetas[0].etq, "Mediterráneo");
  assert.equal(d.tarjetas[3].sub, V.TRUCOS[0]);
  const c = V.captionVisibilidad({ claros, fechaLectura: "2026-12-04", truco: 1, creditoClip: "Vídeo: pexels.com" });
  assert.match(c, /\{ENLACE\}/);
  assert.match(c, /💧 Agua/);
  assert.match(c, /no metros de visibilidad/);
  assert.match(c, new RegExp(V.TRUCOS[1].slice(0, 30)));
  assert.ok(!/undefined|NaN|null/.test(c + JSON.stringify(d.tarjetas) + d.spot + d.gancho));
  assert.ok(!/\d+\s*m de visibilidad|metros de visibilidad:/.test(c));
  // Sin emoji en lo que se pinta (la plantilla no los dibuja bien).
  assert.ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify(d.tarjetas) + d.gancho));
  assert.equal(V.siguienteTruco(undefined), 0);
  assert.equal(V.siguienteTruco(V.TRUCOS.length - 1), 0);
});

test("robot de reels: el sábado de España prueba la visibilidad y si no toca monta el de peces", () => {
  const reel = readFileSync(".github/workflows/robot-reel-instagram.yml", "utf8");
  assert.match(reel, /"\$TIPO_REEL" = "visibilidad" \]; then node reel-visibilidad\.mjs/);
  assert.match(reel, /node reel-visibilidad\.mjs \|\| \{ CODIGO=\$\?; if \[ "\$CODIGO" -ne 10 \]; then exit "\$CODIGO"; fi; node reel-peces\.mjs; \}/);
  assert.match(reel, /scripts\/marketing\/rotacion-reels-visibilidad\.json/);
  assert.equal(V.NO_TOCA, 10);
});
