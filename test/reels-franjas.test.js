// El robot de reels aprende cuándo publicar y revisa sus vídeos (2026-12-17,
// Mikel: «Que el robot aprenda»). franjas.mjs, revision.mjs y lo que cambia
// en metricas.mjs, aprendizaje.mjs, secuencia.mjs y pieza.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  momentoLocal, bandaDeHora, hitoDe, derivadas, comparable, puntuarReel, aprender, aPriori,
  elegirFranja, valorFranja, lineaSemanal, K, RECHAZO,
} from "../scripts/marketing/reels-datos/franjas.mjs";
import { familia, textoArriba, unSoloColor, tramoMono, colaQuieta, revisar } from "../scripts/marketing/reels-datos/revision.mjs";
import { tocaMedir, enriquecer } from "../scripts/marketing/reels-datos/metricas.mjs";
import { elegir, bloqueadosPorRevision } from "../scripts/marketing/reels-datos/aprendizaje.mjs";
import { diaComun } from "../scripts/marketing/reels-datos/secuencia.mjs";
import { construirPieza, cuerpoIssue } from "../scripts/marketing/reels-datos/pieza.mjs";

const H = 3600e3;

test("franja: día y hora LOCALES del mercado (el vasco, domingo 12:01; Cantabria v1, jueves 08:40)", () => {
  assert.deepEqual(momentoLocal("2026-12-13T11:01:42.926Z", "Europe/Madrid"), { fecha: "2026-12-13", dia: 0, diaTexto: "dom", hora: "12:01", banda: "mediodía" });
  const c = momentoLocal("2026-12-17T07:40:39Z", "Europe/Madrid");
  assert.equal(c.diaTexto, "jue");
  assert.equal(c.banda, "mañana");
  // NZ: el mismo instante es otro día y otra hora.
  assert.equal(momentoLocal("2026-12-17T07:40:39Z", "Pacific/Auckland").hora, "20:40");
  assert.deepEqual([3, 9, 12, 18, 22].map(bandaDeHora), ["madrugada", "mañana", "mediodía", "tarde", "noche"]);
});

test("métricas: desde las 24 h, con hitos a 24 y 72 h, y los borrados no se vuelven a medir", () => {
  const ahora = Date.parse("2026-12-20T12:00:00Z");
  const post = (horas) => ({ fecha: new Date(ahora - horas * H).toISOString() });
  assert.equal(tocaMedir(post(20), null, ahora), false);
  assert.equal(tocaMedir(post(25), null, ahora), true);
  // Medido hace 2 h (con 70 h): a las 73 h toca el hito de 72 h aunque no haya pasado un día.
  assert.equal(tocaMedir(post(73), { medidoEn: new Date(ahora - 2 * H).toISOString(), hitos: { h24: {} } }, ahora), true);
  assert.equal(tocaMedir(post(73), { medidoEn: new Date(ahora - 2 * H).toISOString(), hitos: { h24: {}, h72: {} } }, ahora), false);
  assert.equal(tocaMedir(post(30), { borrado: true }, ahora), false);
  assert.equal(hitoDe(30), "h24");
  assert.equal(hitoDe(60), null);
  assert.equal(hitoDe(80), "h72");
  assert.equal(hitoDe(200), null);
});

test("métricas: tasas derivadas (compartidos y guardados por alcance, retención)", () => {
  const d = derivadas({ alcance: 29203, compartidos: 150, guardados: 129, visionado_medio_ms: 18540 }, 24);
  assert.equal(d.tasaCompartidos, 0.514);
  assert.equal(d.tasaGuardados, 0.442);
  assert.equal(d.retencion, 0.772);
  assert.deepEqual(derivadas({ alcance: 0 }, null), { tasaCompartidos: null, tasaGuardados: null, retencion: null });
});

test("métricas: cada reel con franja, cuenta, duración y tasas (sin tocar el original)", () => {
  const registro = [{ campana: "20261225-reel-datos-vacia-cantabria", formato: "vacia", zona: "cantabria", idioma: "es", mercado: "es", duracionS: 26 }];
  const r = { campana: "20261225-reel-datos-vacia-cantabria", postId: "1", publicadoEn: "2026-12-17T08:45:23Z", medidas: { alcance: 1700, compartidos: 2, visionado_medio_ms: 11000 }, hitos: { h24: { alcance: 1700 } } };
  const e = enriquecer(r, registro, () => null);
  assert.equal(e.formato, "vacia");
  assert.equal(e.cuenta, "es");
  assert.equal(e.duracionS, 26);
  assert.equal(e.publicacion.hora, "09:45");
  assert.equal(e.derivadas.retencion, 0.423);
  assert.equal(r.hitos.h24.retencion, undefined, "no cambia el reel de entrada");
  // NZ en su zona horaria y su cuenta.
  const nz = enriquecer({ campana: "20261205-reel-acierto-nz-calamar", publicadoEn: "2026-12-04T18:49:25Z" }, [], () => null);
  assert.equal(nz.cuenta, "nz");
  assert.equal(nz.publicacion.diaTexto, "sáb");
});

test("aprendizaje: comparable a 72 h; un borrado antes de 72 h vale −3", () => {
  assert.equal(comparable({ edadHoras: 30, medidas: { alcance: 9 } }), null, "aún sin 72 h no cuenta");
  assert.deepEqual(comparable({ borrado: true }), { borrado: true });
  const c = comparable({ edadHoras: 200, hitos: { h72: { alcance: 500, compartidos: 5, visionado_medio_ms: 12000 } }, medidas: { alcance: 900 }, duracionS: 24 });
  assert.equal(c.alcance, 500, "el hito de 72 h, no la última medida");
  assert.equal(c.retencion, 0.5);
  assert.equal(puntuarReel({ borrado: true }, {}), RECHAZO);
  const ref = { alcance: 100, retencion: 0.5, tasaCompartidos: 0.1 };
  assert.equal(puntuarReel({ alcance: 100, retencion: 0.5, tasaCompartidos: 0.1 }, ref), 0);
  // El alcance relativo está acotado: un reel viral no lo decide todo solo.
  assert.ok(puntuarReel({ alcance: 1e6, retencion: 0.5, tasaCompartidos: 0.1 }, ref) <= 3);
});

const reel = (campana, iso, alcance, extra = {}) => ({
  campana, postId: campana, formato: extra.formato || "sst", mercado: "es", edadHoras: 200,
  publicacion: momentoLocal(iso, "Europe/Madrid"), duracionS: 20,
  hitos: { h72: { alcance, compartidos: extra.compartidos ?? 0, visionado_medio_ms: extra.ms ?? 8000 } }, ...extra,
});

test("aprendizaje: media bayesiana hacia la media global (1-2 reels no dominan)", () => {
  const base = [];
  for (let i = 0; i < 6; i++) base.push(reel(`m${i}`, `2026-11-${10 + i}T17:30:00Z`, 100)); // tardes normales
  const uno = aprender([...base, reel("finde", "2026-12-13T11:00:00Z", 3000, { formato: "vacia" })]);
  const tres = aprender([...base, ...[6, 13, 20].map((d) => reel(`finde${d}`, `2026-12-${String(d).padStart(2, "0")}T11:00:00Z`, 3000, { formato: "vacia" }))]);
  const g1 = uno.franjas["es|dom|mediodía"], g3 = tres.franjas["es|dom|mediodía"];
  assert.equal(g1.n, 1);
  assert.equal(g3.n, 3);
  // Con K=3 reels fantasma en la media, 1 reel mueve la franja menos que su propia nota.
  assert.ok(g1.relativa > 0 && g1.relativa < g1.media - uno.mediaGlobal.es);
  assert.ok(Math.abs(g1.relativa - (g1.media - uno.mediaGlobal.es) * 1 / (1 + K)) < 1e-2);
  assert.ok(g3.relativa > g1.relativa, "3 reels buenos pesan más que 1");
  assert.ok(tres.formatos.vacia.relativa > 0);
});

test("aprendizaje: un reel borrado hunde su franja y su formato", () => {
  const base = [];
  for (let i = 0; i < 6; i++) base.push(reel(`m${i}`, `2026-11-${10 + i}T17:30:00Z`, 100));
  const ap = aprender([...base, { campana: "v1", postId: "v1", formato: "vacia", mercado: "es", borrado: true, publicacion: momentoLocal("2026-12-17T07:40:39Z", "Europe/Madrid") }]);
  assert.ok(ap.franjas["es|jue|mañana"].relativa < 0);
  assert.ok(ap.formatos.vacia.relativa < 0);
  assert.equal(ap.reels.find((r) => r.campana === "v1").puntuacion, RECHAZO);
});

test("a priori: «vacía» el fin de semana a mediodía; el resto, por la tarde", () => {
  assert.ok(aPriori("vacia", 6, "mediodía") > aPriori("vacia", 4, "mañana"));
  assert.ok(aPriori("vacia", 0, "mediodía") > aPriori("vacia", 0, "tarde"));
  assert.ok(aPriori("sst", 3, "tarde") > aPriori("sst", 3, "mañana"));
});

test("hueco: sin datos, «vacía» espera al fin de semana a las 12:00 y el resto sale por la tarde", () => {
  // 2026-12-17 es jueves.
  const v = elegirFranja({ formato: "vacia", nombreFormato: "vacía", mercado: "es", desde: "2026-12-17" });
  assert.equal(v.fecha, "2026-12-19");
  assert.equal(v.hora, "12:00");
  assert.match(v.motivo, /^Hora elegida: sábado 12:00 — /);
  const s = elegirFranja({ formato: "sst", mercado: "es", desde: "2026-12-17" });
  assert.deepEqual([s.fecha, s.hora], ["2026-12-17", "18:30"]);
  assert.equal(elegirFranja({ formato: "sst", mercado: "nz", desde: "2026-12-17" }).hora, "19:30");
  // Fin de semana ocupado por otro Issue del mercado: el domingo.
  const o = elegirFranja({ formato: "vacia", mercado: "es", desde: "2026-12-17", ocupadas: [{ fecha: "2026-12-19", mercado: "es" }] });
  assert.equal(o.fecha, "2026-12-20");
  // Un Issue de otro mercado no ocupa.
  assert.equal(elegirFranja({ formato: "vacia", mercado: "es", desde: "2026-12-17", ocupadas: [{ fecha: "2026-12-19", mercado: "nz" }] }).fecha, "2026-12-19");
  // Disparador: solo ese día (tiene que salir antes del pico), a la mejor hora.
  const d = elegirFranja({ formato: "temporal", mercado: "es", desde: "2026-12-17", dias: 1 });
  assert.deepEqual([d.fecha, d.hora], ["2026-12-17", "18:30"]);
});

test("hueco: lo aprendido cambia la elección y sale el motivo con n", () => {
  const aprendido = { franjas: { "es|jue|tarde": { n: 4, relativa: -1.2 }, "es|vie|mediodía": { n: 3, relativa: 1.1 } }, formatoBanda: {} };
  const s = elegirFranja({ formato: "sst", mercado: "es", desde: "2026-12-17", aprendido });
  assert.deepEqual([s.fecha, s.hora], ["2026-12-18", "12:00"]);
  assert.match(s.motivo, /viernes 12:00 — mejor franja aprendida para sst \(franja n=3 \+1,1/);
  const v = valorFranja({ formato: "sst", mercado: "es", fecha: "2026-12-17", banda: "tarde", aprendido });
  assert.equal(v.valor, +(0.6 - 1.2).toFixed(3));
});

test("hueco: la fecha y la hora pedidas a mano mandan; con solo la fecha, la mejor hora de ese día", () => {
  const a = elegirFranja({ formato: "vacia", mercado: "es", desde: "2026-12-17", fecha: "2026-12-22", hora: "08:15" });
  assert.deepEqual([a.fecha, a.hora], ["2026-12-22", "08:15"]);
  assert.match(a.motivo, /pedidas a mano/);
  const b = elegirFranja({ formato: "vacia", mercado: "es", desde: "2026-12-17", fecha: "2026-12-23" });
  assert.equal(b.fecha, "2026-12-23");
  assert.equal(b.hora, "18:30", "miércoles: la tarde es la mejor franja de «vacía» entre semana");
  assert.match(b.motivo, /día fijado/);
});

test("secuencia: el día común es la mejor franja del mercado guía, libre en todos", () => {
  const d = diaComun({ formato: "vacia", mercados: ["es", "nz", "pt"], desdeDe: () => "2026-12-17", ocupadas: [{ fecha: "2026-12-19", mercado: "pt" }] });
  assert.equal(d.fecha, "2026-12-20", "el sábado lo ocupa Portugal: el domingo");
});

test("elector: una combinación con la revisión fallida no se propone en 60 días (salvo a mano)", () => {
  const b = bloqueadosPorRevision([{ formato: "vacia", zona: "cantabria", fecha: "2026-12-17" }, { formato: "vacia", zona: "asturias", fecha: "2026-09-01" }], "2026-12-20");
  assert.deepEqual([...b], ["vacia|cantabria"]);
  const formatos = [{ id: "vacia", prior: 2, zonas: () => true }];
  const zonas = [{ id: "cantabria", mercado: "es", idioma: "es" }, { id: "asturias", mercado: "es", idioma: "es" }];
  const e = elegir({ formatos, zonas, mercado: "es", aleatorio: () => 0.1, bloqueados: b });
  assert.deepEqual(e.candidatos.map((c) => c.zona), ["asturias"]);
  const m = elegir({ formatos, zonas, mercado: "es", aleatorio: () => 0.1, bloqueados: b, forzar: { zona: "cantabria" } });
  assert.deepEqual(m.candidatos.map((c) => c.zona), ["cantabria"]);
});

test("Issue: el motivo de la hora a la vista", () => {
  const p = construirPieza({ fecha: "2026-12-19", hora: "12:00", mercado: "es", formato: "vacia", zona: "asturias", gancho: "vaciar", captionInstagram: "x", captionFacebook: "x", portadaMs: 2600 });
  const c = cuerpoIssue(p, ["a"], { motivoHora: "Hora elegida: sábado 12:00 — mejor franja aprendida para vacía (n=1)." });
  assert.match(c, /🕒 Hora elegida: sábado 12:00/);
  assert.doesNotMatch(cuerpoIssue(p, ["a"]), /🕒/);
});

test("informe semanal: mejor y peor franja y formato, con números", () => {
  const ap = { reels: [1, 2], franjas: { "es|dom|mediodía": { n: 2, relativa: 1.2, alcance72: 29203 }, "es|jue|mañana": { n: 3, relativa: -0.8, alcance72: 52 } }, formatos: { vacia: { n: 2, relativa: 0.9, alcance72: 15000 }, archivo: { n: 20, relativa: -0.4, alcance72: 67 } } };
  const l = lineaSemanal(ap);
  assert.match(l, /mejor franja dom mediodía \(es\) \(\+1,2, n=2, alcance 72 h 29\.203\)/);
  assert.match(l, /peor jue mañana \(es\) \(−0,8, n=3/);
  assert.match(l, /mejor formato vacia .*peor archivo/);
  assert.match(lineaSemanal({}), /aún no hay/);
});

test("el fichero de aprendizaje del repo se puede leer y da una línea", () => {
  const ap = JSON.parse(readFileSync(new URL("../datos-robots/marketing/reels-aprendizaje.json", import.meta.url), "utf8"));
  assert.ok(ap.franjas && ap.formatos);
  assert.match(lineaSemanal(ap), /^Reels \(lo aprendido/);
});

// ── Revisión de los vídeos ─────────────────────────────────────────────────
const W = 36, Hh = 64;
function marco(fn) {
  const a = new Uint8Array(W * Hh * 3);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) a.set(fn(x, y), (y * W + x) * 3);
  return a;
}
const azul = () => [20, 50, 140];

test("revisión: letras claras sobre la banda oscura arriba = gancho visible", () => {
  const conTexto = marco((x, y) => (y < 14 ? (x % 6 === 0 && y % 3 === 0 ? [255, 255, 255] : [6, 12, 38]) : azul()));
  const sinTexto = marco((x, y) => (y < 14 ? [6, 12, 38] : azul()));
  assert.equal(textoArriba(conTexto, W, Hh).ok, true);
  assert.equal(textoArriba(sinTexto, W, Hh).ok, false);
  // Casas blancas sobre mar azul (Canterbury, fotograma 0 sin banda): no es un gancho.
  assert.equal(textoArriba(marco((x) => (x % 5 === 0 ? [240, 240, 240] : [40, 90, 170])), W, Hh).ok, false);
});

test("revisión: un solo color (todo azul liso) frente a costa y fondo", () => {
  assert.equal(familia(20, 50, 140), 0);
  assert.equal(familia(240, 160, 30), 1);
  assert.equal(familia(120, 120, 118), 3);
  assert.equal(unSoloColor(marco(azul), W, Hh).mono, true);
  const costa = marco((x, y) => (y > 40 ? [240, 160, 30] : y > 30 ? [60, 140, 60] : azul()));
  assert.equal(unSoloColor(costa, W, Hh).mono, false);
});

test("revisión: tramo de fotogramas de un solo color y cola quieta", () => {
  const marcos = [false, true, true, true, true, true, true, true, false, true].map((mono, i) => ({ t: i * 0.5, mono }));
  assert.deepEqual(tramoMono(marcos, 0.5), { s: 3.5, desde: 0.5 });
  assert.equal(colaQuieta([0, 1, 2, 3, 50, 0], 0.1), 0.5);
});

const ok = { primero: { texto: { ok: true, blanco: 0.04, oscuro: 0.88 }, color: { mono: false, dominante: 0.6, desviacion: 45 } }, colaS: 1.8, marcos: [], paso: 0.5, duracionS: 24 };

test("revisión: un vídeo bien hecho pasa; cada regla aprendida falla con su motivo", () => {
  assert.deepEqual(revisar({ pieza: { portadaMs: 2600 }, formato: "vacia", m: ok }), []);
  const sinGancho = revisar({ pieza: { portadaMs: 2600 }, formato: "sst", m: { ...ok, primero: { ...ok.primero, texto: { ok: false, blanco: 0, oscuro: 1 } } } });
  assert.match(sinGancho.join(), /Fotograma 0 sin el gancho/);
  assert.match(revisar({ pieza: { portadaMs: 1 }, formato: "sst", m: { ...ok, primero: { ...ok.primero, color: { mono: true, dominante: 0.99, desviacion: 9 } } } }).join(), /primer fotograma es casi de un solo color/);
  assert.match(revisar({ pieza: { portadaMs: 1 }, formato: "sst", m: { ...ok, colaS: 2.2 } }).join(), /Cierre de 2,2 s/);
  assert.match(revisar({ pieza: {}, formato: "sst", m: ok }).join(), /Sin portada/);
  assert.deepEqual(revisar({ pieza: { portadaUrl: "https://costaviva.org/p.jpg" }, formato: "sst", m: ok }), []);
});

test("revisión: «vacía» con más de 3 s metida en el cañón (todo azul) no sale; el cierre liso no cuenta", () => {
  const marcos = Array.from({ length: 48 }, (_, i) => ({ t: i * 0.5, mono: (i >= 7 && i < 26) || i >= 45 }));
  const p = revisar({ pieza: { portadaMs: 2600 }, formato: "vacia", m: { ...ok, marcos } });
  assert.equal(p.length, 1);
  assert.match(p[0], /9,5 s seguidos .*cañón/);
  // 3 s justos (Wellington, Setúbal): pasa; el mismo vídeo en otro formato, sin esta regla.
  const corto = Array.from({ length: 48 }, (_, i) => ({ t: i * 0.5, mono: i >= 16 && i < 22 }));
  assert.deepEqual(revisar({ pieza: { portadaMs: 1 }, formato: "vacia", m: { ...ok, marcos: corto } }), []);
  assert.deepEqual(revisar({ pieza: { portadaMs: 1 }, formato: "sst", m: { ...ok, marcos } }), []);
});
