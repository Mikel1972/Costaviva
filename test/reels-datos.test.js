// Robot de reels de datos (2026-12-12): formato de números, guion del formato
// «temperatura del agua», pie, aprendizaje (puntuación y elector), pieza e
// Issue, y que la publicación automática nunca saque sus borradores.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { num, grados, delta, fechaCorta, fechaLarga, diaSemana, ddmm, semanas } from "../scripts/marketing/reels-datos/formato.mjs";
import { candidatos, elegirGancho, guion, pie, sinCortes } from "../scripts/marketing/reels-datos/formatos/sst.mjs";
import { FORMATOS } from "../scripts/marketing/reels-datos/formatos/index.mjs";
import { puntuar, resumir, elegir, azar, clasificar, mediana, preferenciasGancho } from "../scripts/marketing/reels-datos/aprendizaje.mjs";
import { permitido } from "../scripts/marketing/reels-datos/calendario.mjs";
import * as vacia from "../scripts/marketing/reels-datos/formatos/vacia.mjs";
import { proponerHueco, construirPieza, tituloIssue, cuerpoIssue, campana, ocupadasDeIssues, momentoUtc } from "../scripts/marketing/reels-datos/pieza.mjs";
import * as temporal from "../scripts/marketing/reels-datos/formatos/temporal.mjs";
import * as corrientes from "../scripts/marketing/reels-datos/formatos/corrientes.mjs";
import { horaLocal } from "../scripts/marketing/reels-datos/formato.mjs";
import { tocaMedir } from "../scripts/marketing/reels-datos/metricas.mjs";
import { extraerPieza, conMasDatos } from "../scripts/marketing/pieza-issue.mjs";
import { decidir, piezaSegura, mercadoDePublicada } from "../scripts/marketing/veto.mjs";

const ZONAS = JSON.parse(readFileSync(new URL("../scripts/marketing/reels-datos/zonas.json", import.meta.url), "utf8"));
const zona = (id) => ZONAS.zonas.find((z) => z.id === id);
const FZ = JSON.parse(readFileSync(new URL("../scripts/marketing/reels-datos/formatos-zonas.json", import.meta.url), "utf8"));

function cifras(extra = {}) {
  const dias = 85;
  const fechas = Array.from({ length: dias }, (_, i) => new Date(Date.UTC(2026, 8, 16 + i)).toISOString().slice(0, 10));
  return {
    zona: "galicia-rias-baixas", dias, fechas: [fechas[0], fechas.at(-1)], dias_fechas: fechas,
    serie: fechas.map((_, i) => 17.2 - (2.4 * i) / (dias - 1)), km_costa: 12, celdas_costa: 700,
    dataset: "IFREMER-ATL-SST-L4-NRT-OBS_FULL_TIME_SERIE", doi: "10.48670/moi-00152", escala: [13, 21],
    cambio: {
      6: { desde: fechas[-43 + dias], hasta: fechas.at(-1), inicio: 15.0, fin: 14.8, delta: -0.2 },
      8: { desde: fechas[dias - 57], hasta: fechas.at(-1), inicio: 15.8, fin: 14.8, delta: -1.02 },
      12: { desde: fechas[0], hasta: fechas.at(-1), inicio: 17.2, fin: 14.8, delta: -2.4 },
    },
    anomalia: null,
    extremos: { calida: { valor: 15.4, lon: -9.2, lat: 42.6, pueblo: "Muros", km: 10 }, fria: { valor: 13.5, lon: -8.75, lat: 42.65, pueblo: "Ribeira", km: 12 }, delta: 1.9 },
    ...extra,
  };
}

test("números y fechas en español e inglés", () => {
  assert.equal(num(14.25, "es"), "14,3");
  assert.equal(num(14.25, "en"), "14.3");
  assert.equal(num(-2.44, "es"), "−2,4");
  assert.equal(grados(15, "es"), "15,0 °C");
  assert.equal(delta(-2.4, "es"), "−2,4 °C");
  assert.equal(delta(1.2, "en"), "+1.2 °C");
  assert.equal(delta(-0.01, "es"), "0,0 °C");
  assert.equal(fechaCorta("2026-12-09", "es"), "9 dic");
  assert.equal(fechaCorta("2026-12-09", "en"), "9 Dec");
  assert.equal(fechaLarga("2026-10-14", "es"), "14 de octubre");
  assert.equal(fechaLarga("2025-12-09", "en", true), "9 December 2025");
  assert.equal(diaSemana("2026-12-13", "es"), "domingo");
  assert.equal(ddmm("2026-01-05"), "05/01");
  assert.equal(semanas(8, "en"), "8 weeks");
  assert.throws(() => num(NaN));
});

test("gancho: la ventana con más cambio, umbrales y nada inventado", () => {
  const c = candidatos(cifras());
  const cambio = c.find((x) => x.gancho === "cambio");
  assert.equal(cambio.semanas, 12);
  assert.ok(c.some((x) => x.gancho === "extremos"));
  // Sin cambios grandes, ni anomalía, ni extremos lejos de un pueblo: nada.
  const flojo = cifras({ cambio: { 8: { delta: 0.4, inicio: 15, fin: 15.4 } }, extremos: { calida: { valor: 15, pueblo: "A", km: 40 }, fria: { valor: 13, pueblo: "B", km: 5 }, delta: 2 } });
  assert.equal(elegirGancho(flojo), null);
  assert.equal(guion(flojo, zona("galicia-rias-baixas")), null);
  // Extremos con el mismo pueblo no valen.
  const mismo = cifras({ cambio: {}, extremos: { calida: { valor: 15, pueblo: "A", km: 4 }, fria: { valor: 13, pueblo: "A", km: 5 }, delta: 2 } });
  assert.equal(candidatos(mismo).length, 0);
  // Preferencias aprendidas y no repetir el último gancho de la zona.
  assert.equal(elegirGancho(cifras(), { preferencias: { extremos: 2 } }).gancho, "extremos");
  assert.equal(elegirGancho(cifras(), { ultimo: "cambio" }).gancho, "extremos");
  assert.equal(elegirGancho(cifras(), { forzado: "anomalia" }), null);
});

test("guion del vídeo en español y en inglés", () => {
  const g = guion(cifras(), zona("galicia-rias-baixas"), { forzado: "cambio" });
  assert.equal(g.pregunta, "¿Cuánto se ha enfriado el mar en las Rías Baixas?");
  assert.equal(g.respuesta, "−2,4 °C en 12 semanas");
  assert.equal(g.ventana.dias, 85);
  assert.equal(g.fechasTexto.length, g.valoresTexto.length);
  // Cierre con llamada útil (2026-12-18): qué da la app y la prueba gratis.
  assert.deepEqual(g.cierre, { arriba: "El mar cambia cada día", grande: "Enlace en la bio", web: "costaviva.org", pie: "14 días gratis, sin tarjeta" });
  assert.match(g.creditos[0], /Generated using E\.U\. Copernicus Marine Service Information/);
  assert.match(g.creditos[1], /doi\.org\/10\.48670\/moi-00152/);
  const nz = guion(cifras({ anomalia: { fecha: "2026-12-09", antes: 18.2, ahora: 19.6, delta: 1.4 } }), zona("nz-hauraki"), { forzado: "anomalia" });
  assert.equal(nz.pregunta, "Is the sea in the Hauraki Gulf warmer than a year ago?");
  assert.equal(nz.respuesta, "Yes: 1.4 °C warmer");
  assert.equal(nz.cierre.grande, "Link in bio");
  assert.equal(nz.cierre.pie, "14-day free trial, no card");
  const ext = guion(cifras(), zona("galicia-rias-baixas"), { forzado: "extremos" });
  assert.equal(ext.marcadores.length, 2);
  assert.equal(ext.respuesta, "Cerca de Muros: 15,4 °C");
  assert.equal(sinCortes("in the Bay of Plenty").replace(/ /g, "_"), "in the Bay_of_Plenty");
});

test("pie: cifras reales, crédito, compartir y sin huecos", () => {
  const z = zona("galicia-rias-baixas");
  const c = cifras();
  const g = guion(c, z, { forzado: "cambio" });
  const t = pie(g, z, c, { campana: "20261214-reel-datos-sst-galicia-rias-baixas" });
  assert.match(t, /de 17,2 °C a 14,8 °C: 2,4 °C menos en 12 semanas/);
  assert.match(t, /Generated using E\.U\. Copernicus Marine Service Information \(doi\.org\/10\.48670\/moi-00152\)/);
  assert.match(t, /GEBCO/);
  assert.match(t, /Mándaselo a quien pesca contigo/);
  assert.match(t, /utm_source=instagram&utm_medium=social&utm_campaign=20261214-reel-datos-sst-galicia-rias-baixas \(o en el enlace de la bio\)/);
  assert.doesNotMatch(t, /undefined|NaN|null|\{| /);
  assert.doesNotMatch(t, /la primera app|garantiza/i);
  const fb = pie(g, z, c, { campana: "x", red: "facebook" });
  assert.doesNotMatch(fb, /enlace de la bio/);
  const zn = zona("nz-hauraki");
  const en = pie(guion(c, zn, { forzado: "cambio" }), zn, c, { campana: "x" });
  assert.match(en, /Send this to your fishing buddy/);
  assert.match(en, /cooler in 12 weeks/);
  assert.match(en, /#nzfishing/);
});

test("zonas: todas con máscara, producto y pueblos; NZ en inglés", () => {
  const ids = new Set();
  for (const z of ZONAS.zonas) {
    assert.ok(!ids.has(z.id), z.id);
    ids.add(z.id);
    assert.ok(ZONAS.productos[z.producto], z.id);
    assert.ok(existsSync(new URL(`../scripts/marketing/reels-datos/mascaras/${z.id}.png`, import.meta.url)), `falta la máscara de ${z.id}`);
    assert.ok(z.lugares.length >= 3, z.id);
    assert.equal(z.idioma, { nz: "en", pt: "pt" }[z.mercado] || "es");
    // Mercado de Portugal (2026-12-13): zonas «pt-…» (la campaña lleva -pt-) y solo formatos con textos en portugués
    // (vacia y, desde el 2026-12-19, temporal).
    if (z.mercado === "pt") assert.ok(z.id.startsWith("pt-") && z.formatos?.every((f) => ["vacia", "temporal"].includes(f)), z.id);
    if (z.mercado === "nz") assert.ok(z.id.startsWith("nz-"), "las zonas de NZ empiezan por nz- (la campaña lleva -nz-)");
  }
  assert.ok(ids.size >= 20);
  for (const f of FORMATOS.filter((x) => x.scripts)) for (const k of ["descargar", "analizar", "render"]) {
    assert.ok(existsSync(new URL(`../scripts/marketing/reels-datos/${f.scripts[k]}`, import.meta.url)), `${f.id}: falta ${k}`);
  }
});

test("aprendizaje: puntuación relativa a la mediana del mercado", () => {
  const ref = { reproducciones: 110, visionado_medio_ms: 4000 };
  assert.equal(mediana([3, 1, 2]), 2);
  assert.ok(Math.abs(puntuar({ reproducciones: 110 }, ref)) < 1e-9);
  assert.ok(puntuar({ reproducciones: 767, visionado_medio_ms: 11000, seguidores: 2 }, ref) > 3);
  assert.ok(puntuar({ reproducciones: 5 }, ref) < -2);
  assert.equal(puntuar({}, ref), null);
});

test("aprendizaje: veta un formato que falla una y otra vez", () => {
  const reels = [];
  for (let i = 0; i < 6; i++) reels.push({ campana: `n${i}`, formato: "normas", mercado: "es", medidas: { reproducciones: 120 } });
  for (let i = 0; i < 3; i++) reels.push({ campana: `a${i}`, formato: "archivo", mercado: "es", medidas: { reproducciones: 5 } });
  reels.push({ campana: "s", formato: "sst", zona: "golfo-bizkaia", idioma: "es", gancho: "cambio", mercado: "es", medidas: { reproducciones: 767, seguidores: 2 } });
  const r = resumir(reels);
  assert.deepEqual(r.vetados, ["archivo"]);
  assert.ok(r.formatos.sst.puntuacion > r.formatos.normas.puntuacion);
  assert.ok(preferenciasGancho(r, "sst").cambio > 0);
  // Con solo dos reels malos no se veta (podría ser mala suerte).
  assert.deepEqual(resumir(reels.filter((x) => x.campana !== "a2")).vetados, []);
});

test("elector: 70 % lo mejor, 30 % explorar, nunca la misma zona seguida", () => {
  const formatos = [{ id: "sst", zonas: () => true }, { id: "malo", zonas: () => true }];
  const resumen = { formatos: { sst: { n: 3, puntuacion: 1.5 }, malo: { n: 3, puntuacion: -2 } }, combos: { "sst|asturias|es": { n: 1, puntuacion: 2 } }, vetados: ["malo"] };
  const zonas = ZONAS.zonas;
  const exp = elegir({ formatos, zonas, mercado: "es", resumen, historial: [{ zona: "euskadi", formato: "sst" }], aleatorio: () => 0.1 });
  assert.equal(exp.modo, "explotar");
  assert.equal(exp.candidatos[0].zona, "asturias");
  assert.ok(exp.candidatos.every((c) => c.formato === "sst" && c.mercado === "es" && c.zona !== "euskadi"));
  const sigue = elegir({ formatos, zonas, mercado: "es", resumen, historial: [{ zona: "asturias", formato: "sst" }], aleatorio: () => 0.1 });
  assert.notEqual(sigue.candidatos[0].zona, "asturias");
  const hist = [{ zona: "cantabria", formato: "sst" }, { zona: "cantabria", formato: "sst" }];
  const explora = elegir({ formatos, zonas, mercado: "es", resumen, historial: hist, aleatorio: azar(7) });
  if (explora.modo === "explorar") assert.equal(explora.candidatos[0].usos, 0);
  // Explorar siempre lo menos usado.
  const ex2 = elegir({ formatos, zonas, mercado: "es", resumen, historial: hist, aleatorio: (() => { const v = [0.9, 0.5]; return () => v.shift() ?? 0.5; })() });
  assert.equal(ex2.modo, "explorar");
  assert.equal(ex2.candidatos[0].usos, 0);
  const nz = elegir({ formatos, zonas, mercado: "nz", resumen, historial: [], aleatorio: () => 0.1 });
  assert.ok(nz.candidatos.every((c) => c.idioma === "en" && c.zona.startsWith("nz-")));
  // A mano: zona y formato forzados (aunque el formato esté vetado).
  const mano = elegir({ formatos, zonas, mercado: "es", resumen, historial: [{ zona: "canarias" }], forzar: { zona: "canarias", formato: "malo" } });
  assert.equal(mano.modo, "a mano");
  assert.deepEqual(mano.candidatos.map((c) => `${c.formato}/${c.zona}`), ["malo/canarias"]);
  // Mismo azar con la misma semilla.
  assert.equal(azar(42)(), azar(42)());
});

test("clasificar campañas: las del robot por su registro, las viejas por el nombre", () => {
  const reg = [{ campana: "20261215-reel-datos-sst-nz-hauraki", formato: "sst", zona: "nz-hauraki", idioma: "en", mercado: "nz", gancho: "cambio" }];
  assert.equal(clasificar("20261215-reel-datos-sst-nz-hauraki", reg).zona, "nz-hauraki");
  assert.equal(clasificar("20261212-reel-agua-se-enfria").formato, "sst");
  assert.equal(clasificar("20261212-reel-peces-aguilas").formato, "archivo");
  assert.equal(clasificar("20261207-reel-acierto-nz-b-calamar").mercado, "nz");
  assert.equal(clasificar("20261101-post-especie"), null);
});

test("métricas: a partir de 48 h y hasta la medida final de 7 días", () => {
  const ahora = Date.parse("2026-12-12T12:00:00Z");
  const post = (h) => ({ fecha: new Date(ahora - h * 3600e3).toISOString() });
  assert.equal(tocaMedir(post(20), null, ahora), false);
  assert.equal(tocaMedir(post(50), null, ahora), true);
  assert.equal(tocaMedir(post(60), { medidoEn: new Date(ahora - 10 * 3600e3).toISOString() }, ahora), false);
  assert.equal(tocaMedir(post(100), { medidoEn: new Date(ahora - 30 * 3600e3).toISOString() }, ahora), true);
  assert.equal(tocaMedir(post(400), { final: true }, ahora), false);
});

test("pieza e Issue: formato de #849, hueco libre y solo a mano", () => {
  const ocupadas = ocupadasDeIssues([{ body: "<!-- PIEZA {\"fecha\":\"2026-12-14\",\"mercado\":\"es\"} -->" }, { body: "sin pieza" }], extraerPieza);
  assert.deepEqual(ocupadas, [{ fecha: "2026-12-14", mercado: "es" }]);
  const ahora = new Date("2026-12-12T19:00:00Z");
  assert.deepEqual(proponerHueco({ mercado: "es", ahora, ocupadas }), { fecha: "2026-12-15", hora: "18:30" });
  // NZ ya es día 13 a esa hora: pasado mañana allí es el 15, y una pieza de España no lo ocupa.
  assert.deepEqual(proponerHueco({ mercado: "nz", ahora, ocupadas: [{ fecha: "2026-12-15", mercado: "es" }] }), { fecha: "2026-12-15", hora: "19:30" });
  assert.match(campana({ fecha: "2026-12-15", formato: "sst", zona: "nz-hauraki" }), /-nz-/);
  const p = construirPieza({ fecha: "2026-12-15", hora: "18:30", mercado: "es", formato: "sst", zona: "galicia-rias-baixas", gancho: "cambio", captionInstagram: "Texto de Instagram con datos reales", captionFacebook: "Texto de Facebook con datos reales", creadoEn: "2026-12-12T19:00:00Z" });
  assert.equal(tituloIssue(p), "🎬 Reel Instagram + Facebook — reel-datos-sst-galicia-rias-baixas — martes 15/12 a las 18:30");
  assert.equal(p.publicUrl, "https://costaviva.org/assets/marketing/reels/datos/2026-12-15-sst-galicia-rias-baixas.mp4");
  assert.equal(p.clip.personaIdentificable, false);
  assert.ok(piezaSegura(p).ok);
  const cuerpo = cuerpoIssue(p, ["motivo"]);
  assert.match(cuerpo, /🎬 Vídeo: https:\/\/costaviva\.org\/assets\/marketing\/reels\/datos\//);
  assert.match(cuerpo, /Hoja de contactos: https:\/\/costaviva\.org\/.+-hoja\.jpg/);
  assert.match(cuerpo, /```\nTexto de Instagram con datos reales\n```/);
  const vuelta = extraerPieza(cuerpo);
  for (const k of ["tipo", "esReel", "publicUrl", "campana", "fecha", "hora", "dia", "mercado", "clip", "captionInstagram", "captionFacebook", "creadoEn"]) assert.ok(k in vuelta, k);
  assert.equal(vuelta.soloManual, true);
  assert.equal(mercadoDePublicada({ campana: campana({ fecha: "2026-12-15", formato: "sst", zona: "nz-hauraki" }) }), "nz");
  // La publicación automática nunca saca un borrador del robot, aunque esté activada.
  const d = decidir({ issue: 1, pieza: vuelta, etiquetas: ["marketing"], comentarios: [], dueno: "Mikel1972", creado: "2026-12-12T19:00:00Z", ahora: new Date("2026-12-16T12:00:00Z"), automatica: "true" });
  assert.equal(d.accion, "saltar");
  assert.match(d.motivo, /solo a mano/);
});

test("workflow del robot: sin IA, nunca publica, cron fuera de 06-09 del Pacífico", () => {
  const yml = readFileSync(new URL("../.github/workflows/reels-datos-robot.yml", import.meta.url), "utf8");
  assert.doesNotMatch(yml, /ANTHROPIC|claude -p|publicar-pieza|media_publish|open-meteo/i);
  const crons = [...yml.matchAll(/cron: "(\d+) (\d+) \* \* ([\d*])"/g)];
  assert.equal(crons.filter((c) => c[3] !== "*").length, 3, "3 borradores por semana");
  assert.equal(crons.filter((c) => c[3] === "*").length, 2, "vigía diario de temporales (España y NZ)");
  // La misma secuencia en los tres países (2026-12-13): plan + un borrador por mercado, uno detrás de otro.
  assert.match(yml, /robot\.mjs plan --mercados es,nz,pt/);
  assert.match(yml, /max-parallel: 1/);
  assert.match(yml, /matrix: \$\{\{ fromJSON\(needs\.plan\.outputs\.matriz\) \}\}/);
  for (const [, min, hora] of crons) {
    assert.notEqual(+min % 30, 0, "minuto con jitter");
    // 06-09 en Pacífico = 14-17 UTC (13-16 en verano): fuera.
    assert.ok(+hora < 13 || +hora > 17, `hora ${hora} UTC cae en la franja cargada`);
  }
});

test("hora local de la zona y momento de publicación en UTC", () => {
  assert.deepEqual(horaLocal("2026-12-15T17:00", "Europe/Madrid", "es"), { fecha: "2026-12-15", hora: "18:00", dia: "martes", corto: "mar 15 · 18:00" });
  assert.equal(horaLocal("2026-12-15T17:00", "Pacific/Auckland", "en").corto, "Wed 16 · 06:00");
  assert.equal(momentoUtc("2026-12-15", "18:30", "Europe/Madrid").toISOString(), "2026-12-15T17:30:00.000Z");
  assert.equal(momentoUtc("2026-07-15", "18:30", "Europe/Madrid").toISOString(), "2026-07-15T16:30:00.000Z");
  assert.equal(momentoUtc("2026-12-16", "07:00", "Pacific/Auckland").toISOString(), "2026-12-15T18:00:00.000Z");
});

function cifrasTemporal(extra = {}) {
  const horas = Array.from({ length: 43 }, (_, i) => new Date(Date.UTC(2026, 11, 14, 6 + i)).toISOString().slice(0, 16));
  return { horas, paso_horas: 1, indice_pico: 30, doi: "10.48670/moi-00025", modelo: "IBI", dataset: "cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i",
    pico: { valor: 5.2, hora: horas[30], lon: -3.6, lat: 43.6, pueblo: "Santander", km: 12 }, lectura: horas.map((_, i) => 2 + i / 10),
    inicio_costa: 2, max_mar_adentro: 7.4, escala: [0, 8], ...extra };
}

test("temporal: solo con temporal de verdad, frente a un pueblo y antes del pico", () => {
  const z = zona("cantabria");
  const c = cifrasTemporal();
  assert.ok(temporal.hayTemporal(c, z));
  assert.equal(temporal.hayTemporal({ ...c, pico: { ...c.pico, valor: 3.5 } }, z), false);
  assert.equal(temporal.hayTemporal({ ...c, pico: { ...c.pico, valor: 3.5 } }, zona("baleares")), true, "en el Mediterráneo basta con 3 m");
  assert.equal(temporal.hayTemporal({ ...c, pico: { ...c.pico, km: 40 } }, z), false);
  assert.equal(temporal.hayTemporal(c, z, new Date("2026-12-15T11:00:00Z")), false, "el pico (12:00 UTC) llega antes de 3 h después de publicar");
  assert.ok(temporal.hayTemporal(c, z, new Date("2026-12-14T17:30:00Z")));
  const g = temporal.guion(c, z, {});
  assert.equal(g.pregunta, "¿Cuándo llega el temporal a Cantabria?");
  assert.equal(g.respuesta, "Martes, 13:00: 5,2 m");
  assert.match(g.respuestaSub, /previsión del modelo/);
  assert.equal(g.valoresTexto.length, c.horas.length);
  assert.equal(g.fechasTexto[0], "lun 14 · 07:00");
  assert.equal(temporal.guion(c, zona("portugal-norte")).pregunta, "¿Cuándo llega el temporal al norte de Portugal?");
  const t = temporal.pie(g, z, c, { campana: "x" });
  assert.match(t, /del modelo de oleaje IBI de Copernicus Marine/);
  assert.match(t, /alguna ola suelta será bastante mayor/);
  assert.match(t, /doi\.org\/10\.48670\/moi-00025/);
  assert.doesNotMatch(t, /undefined|NaN|null/);
  const en = temporal.guion({ ...c, modelo: "global" }, zona("nz-canterbury"), {});
  assert.equal(en.pregunta, "When does the big swell hit Canterbury?");
  assert.match(temporal.pie(en, zona("nz-canterbury"), c, { campana: "x" }), /Send this to your fishing buddy/);
});

test("temporal en portugués europeo (pt-nazare, 2026-12-19)", () => {
  const z = zona("pt-nazare");
  assert.ok(z.formatos.includes("temporal"));
  const c = cifrasTemporal({ pico: { valor: 7.34, hora: "2026-12-20T06:00", lon: -9.2, lat: 39.6, pueblo: "Nazaré", km: 6 } });
  const g = temporal.guion(c, z, { publicacion: new Date("2026-12-19T17:00:00Z") });
  assert.equal(g.idioma, "pt");
  assert.equal(g.pregunta, "Quando chega o temporal à Nazaré?");
  assert.equal(g.respuesta, "Domingo, 06:00: 7,3 m");
  assert.equal(g.respuestaSub, "frente à Nazaré · previsão do modelo");
  assert.equal(g.etiquetaValor, "Ondulação frente à Nazaré");
  assert.equal(g.fechasTexto[0], "seg 14 · 06:00");
  assert.equal(g.cierre.pie, "14 dias grátis, sem cartão");
  assert.match(g.creditos[0], /^Previsão: /);
  const g2 = temporal.guion({ ...c, pico: { ...c.pico, pueblo: "Peniche" } }, z, {});
  assert.equal(g2.etiquetaValor, "Ondulação frente a Peniche");
  const t = temporal.pie(g, z, c, { campana: "20261219-reel-datos-temporal-pt-nazare" });
  const p = t.split("\n\n");
  assert.match(p[0], /^Quando chega o temporal à Nazaré\? 🌊 Pico de 7,3 m frente à Nazaré, domingo por volta das 06:00\.$/);
  assert.match(p[1], /^📊 Para mais dados reais/);
  assert.match(t, /desfrute da beleza do mar… à distância/);
  assert.match(t, /costaviva\.org\/empieza\?lang=pt&utm_source=instagram&utm_medium=social&utm_campaign=20261219-reel-datos-temporal-pt-nazare/);
  assert.match(t, /#nazare #peniche #portugal #ondas #temporal #pesca #costaviva$/);
  assert.doesNotMatch(t, /undefined|NaN|null|\bspot\b|ecrã|você está/);
  assert.doesNotMatch(t.replace(p[1], ""), /dados reais/i, "la previsión nunca es «dados reais»");
  assert.equal(conMasDatos(t, "pt"), t, "la línea 📊 ya va y no se duplica al publicar");
});

// Temporal de costa (2026-12-17): hora peligrosa = ola ≥ umbral en pleamar.
function cifrasCosta() {
  const horas = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 19, 6 + i)).toISOString().slice(0, 16));
  // Pleamares a las 23:00 y 11:00 UTC del domingo (cada ~12 h); ola de 7 m el domingo de 08 a 14 UTC.
  const nivel = horas.map((h, i) => +(1.5 * Math.cos((2 * Math.PI * (i - 29)) / 12.42)).toFixed(2));
  const ola = horas.map((h, i) => (i >= 26 && i <= 32 ? 7 : 2.5));
  const ciudad = (nombre, vista) => ({ nombre, lon: -2, lat: 43.3, vista, etiqueta: { fila: 0, ancla: "m" }, ola, nivel });
  return { ...cifrasTemporal({ horas }), modo: "costa", horas_todas: horas, max_vista: horas.map((_, i) => (i === 28 ? 9.64 : 5)),
    ciudades: [ciudad("Donostia", "golfo"), { ...ciudad("Gijón", "norte"), ola: horas.map(() => 3) }], boyas: [["Bilbao-Vizcaya", -3.09, 43.64]],
    zoom: [-4, -1.6, 44.3], margen_pleamar: 0.35, horas_video: 32, nivel_doi: "10.48670/moi-00027", nivel_dataset: "x", escala: [0, 10] };
}

test("temporal de costa: hora peligrosa con ola grande en pleamar, nunca por disparador", () => {
  const c = cifrasCosta();
  const p = temporal.horaPeligrosa(c.ciudades[0], 0, 59);
  assert.equal(p.pleamar, 29);
  assert.deepEqual([p.a, p.b, p.ola], [28, 30, 7]);
  assert.equal(temporal.horaPeligrosa(c.ciudades[1], 0, 59), null, "sin ola de 4 m no hay hora peligrosa");
  assert.equal(temporal.textoVentana(c.horas_todas, 28, 30, "Europe/Madrid"), "dom 11–13 h");
  const z = zona("costa-norte");
  assert.ok(z.soloAMano);
  const g = temporal.guion(c, z, { publicacion: new Date("2026-12-19T11:00:00Z") });
  assert.equal(g.modo, "costa");
  assert.equal(g.ventana.desde, "2026-12-19T11:00");
  assert.equal(g.ventana.dias, 33);
  assert.equal(g.cifraGancho, "Olas de hasta 9,6 m");
  assert.equal(g.ciudades[0].peligro.texto, "dom 11–13 h");
  assert.equal(g.ciudades[1].peligro, null);
  for (let i = 1; i < g.reloj.length; i++) assert.ok(g.reloj[i][1] >= g.reloj[i - 1][1], "el reloj solo va hacia delante");
  assert.equal(g.cierre.grande, "Este fin de semana, disfruta de la belleza del mar… desde lejos.");
  assert.equal(g.textos.boyas, undefined, "las boyas llevan su nombre, no «aquí lo mediremos»");
  const total = g.tramos.final + g.cierreSegundos;
  assert.ok(total >= 15 && total <= 25, `dura ${total} s`);
  const t = temporal.pie(g, z, c, { campana: "20261219-reel-datos-temporal-costa-norte" });
  assert.match(t, /· Donostia: dom 11–13 h \(olas de 7,0 m frente a la costa\)/);
  assert.match(t, /Es una previsión: puede cambiar\. Consulta los avisos oficiales de AEMET\./);
  assert.match(t, /Este fin de semana, disfruta de la belleza del mar… desde lejos\.\n\nMándaselo a quien pesca contigo 🎣/);
  assert.doesNotMatch(t, /acertamos|lo medirán/);
  assert.match(t, /doi\.org\/10\.48670\/moi-00025/);
  assert.match(t, /doi\.org\/10\.48670\/moi-00027/);
  assert.match(t, /GEBCO/);
  assert.match(t, /utm_campaign=20261219-reel-datos-temporal-costa-norte/);
  for (const h of ["#temporal", "#euskadi", "#cantabria", "#galicia", "#asturias", "#costaviva"]) assert.ok(t.includes(h), h);
  assert.doesNotMatch(t, /undefined|NaN|null|mar vasco/i);
  // Sin ninguna ciudad en peligro, no hay reel (salvo ensayo).
  const tranquilo = { ...c, ciudades: [c.ciudades[1]] };
  assert.equal(temporal.guion(tranquilo, z, { publicacion: new Date("2026-12-19T11:00:00Z") }), null);
  assert.ok(temporal.guion(tranquilo, z, { publicacion: new Date("2026-12-19T11:00:00Z"), ignorarDisparador: true }));
  // Solo a mano: ni el elector ni los disparadores la cogen solos.
  const r = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", aleatorio: () => 0.1 });
  assert.ok(r.candidatos.every((x) => x.zona !== "costa-norte"));
  const forz = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", forzar: { zona: "costa-norte", formato: "temporal" }, aleatorio: () => 0.1 });
  assert.equal(forz.candidatos[0]?.zona, "costa-norte");
});

test("corrientes: cambio de sentido real y nudos de la lectura", () => {
  const z = zona("estrecho");
  const horas = Array.from({ length: 25 }, (_, i) => new Date(Date.UTC(2026, 11, 14, 23 + i)).toISOString().slice(0, 16));
  const c = { horas, tz: "Europe/Madrid", doi: "10.48670/moi-00027", modelo: "IBI", dataset: "x", lectura: horas.map((_, i) => 1.9 * Math.sin(i / 2)), cambios: 4, max_positivo: 1.88, max_negativo: 0.84, max_vista: 3.2, escala: [0, 4] };
  const g = corrientes.guion(c, z);
  assert.equal(g.pregunta, "¿Hacia dónde corre el agua en el Estrecho?");
  assert.equal(g.respuesta, "Cambia de sentido 4 veces en un día");
  assert.equal(g.respuestaSub, "Hasta 1,9 nudos hacia el Mediterráneo y 0,8 hacia el Atlántico");
  assert.equal(g.valoresSub[0], "hacia el Mediterráneo");
  assert.equal(corrientes.guion({ ...c, cambios: 0 }, z), null);
  assert.equal(corrientes.guion({ ...c, max_positivo: 0.5, max_negativo: 0.3 }, z), null);
  const t = corrientes.pie(g, z, c, { campana: "x" });
  assert.match(t, /para el 15 de diciembre/);
  assert.match(t, /no una medida/);
  assert.equal(corrientes.default.zonas(zona("galicia-rias-baixas")), false);
  assert.ok(corrientes.default.zonas(zona("nz-wellington")));
});

test("elector: el temporal solo sale por su disparador", () => {
  const r = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: {}, historial: [], aleatorio: () => 0.1 });
  assert.ok(r.candidatos.every((c) => c.formato !== "temporal"));
  assert.ok(r.candidatos.some((c) => c.formato === "corrientes" && c.zona === "estrecho"));
  assert.ok(r.candidatos.every((c) => !(c.formato === "sst" && c.zona === "estrecho")));
});

// «Vacía el mar» (2026-12-13): prioridad del robot, pero con cadencia (Mikel:
// «lo de vaciar, no todas seguidas»).
test("vacia: la puntuación de partida más alta, pero nunca dos seguidos ni más de 1 de cada 3 ni 2 en una semana", () => {
  const hoy = "2026-12-20";
  const f = vacia.default;
  const sinDatos = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: {}, historial: [], aleatorio: () => 0.1, hoy });
  assert.equal(sinDatos.candidatos[0].formato, "vacia", "sin métricas, vacia va primero");
  // Con métricas de otros formatos buenas, sigue arriba por su prior.
  const resumen = { formatos: { sst: { n: 2, puntuacion: 0.8 } }, combos: {} };
  assert.equal(elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen, historial: [], aleatorio: () => 0.1, hoy }).candidatos[0].formato, "vacia");
  const b = (formato, fecha, mercado = "es", zona = "galicia-coruna") => ({ formato, fecha, creadoEn: `${fecha}T10:00:00Z`, mercado, zona });
  const z = ZONAS.zonas.find((x) => x.id === "asturias");
  const ok = (h) => permitido(f, z, { historial: h, hoy, mercado: "es" });
  // El último borrador fue vacia → no.
  assert.equal(ok([b("sst", "2026-12-01"), b("vacia", "2026-12-05", "es", "canarias")]), false);
  // Uno entre medias tampoco basta (como mucho 1 de cada 3).
  assert.equal(ok([b("vacia", "2026-12-05", "es", "canarias"), b("sst", "2026-12-08")]), false);
  // Dos de otros formatos después y más de una semana → sí.
  assert.equal(ok([b("vacia", "2026-12-05", "es", "canarias"), b("sst", "2026-12-08"), b("corrientes", "2026-12-10", "es", "estrecho")]), true);
  // Dos de otros formatos después, pero el vacia es de hace menos de 7 días → no (uno por semana).
  assert.equal(ok([b("vacia", "2026-12-16", "es", "canarias"), b("sst", "2026-12-17"), b("sst", "2026-12-18")]), false);
  // Cada mercado lleva su cuenta: un vacia de NZ no frena el de España.
  assert.equal(ok([b("sst", "2026-12-01"), b("frentes", "2026-12-02"), b("vacia", "2026-12-19", "nz", "nz-wellington")]), true);
  // En el elector: con vacia el último, propone otro formato.
  const r = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: {}, historial: [b("vacia", "2026-12-05", "es", "canarias")], aleatorio: () => 0.1, hoy });
  assert.ok(r.candidatos.length && r.candidatos.every((c) => c.formato !== "vacia"));
  // Simulación de 15 borradores seguidos (uno cada 3 días) con el elector:
  // nunca dos vacia seguidos, como mucho 1 de cada 3, y cada zona una vez.
  const hist = [];
  for (let i = 0; i < 15; i++) {
    const dia = new Date(Date.UTC(2026, 11, 20 + 3 * i)).toISOString().slice(0, 10);
    const e = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: {}, historial: hist, aleatorio: () => 0.1, hoy: dia });
    const c = e.candidatos[0];
    hist.push({ formato: c.formato, zona: c.zona, mercado: "es", fecha: dia, creadoEn: `${dia}T10:00:00Z` });
  }
  const seq = hist.map((h) => h.formato);
  assert.ok(seq.includes("vacia"), seq.join(","));
  for (let i = 2; i < seq.length; i++) assert.ok(seq.slice(i - 2, i + 1).filter((x) => x === "vacia").length <= 1, seq.join(","));
  const zonasVacia = hist.filter((h) => h.formato === "vacia").map((h) => h.zona);
  assert.equal(new Set(zonasVacia).size, zonasVacia.length);
  // A mano (formato forzado) no cuenta la cadencia.
  const mano = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: {}, historial: [b("vacia", "2026-12-19", "es", "canarias")], forzar: { formato: "vacia", zona: "asturias" }, hoy });
  assert.equal(mano.candidatos[0].formato, "vacia");
});

test("vacia: zonas con página y guion; las ya publicadas a mano no se repiten; pie con enlace a la página y UTM", () => {
  assert.equal(vacia.default.zonas(zona("euskadi")), false, "la vasca ya se publicó a mano");
  assert.equal(vacia.default.zonas(zona("nz-hauraki")), false);
  assert.ok(vacia.default.zonas(zona("asturias")));
  assert.ok(vacia.default.zonas(zona("nz-wellington")));
  assert.equal(vacia.default.zonas(zona("valencia")), false);
  for (const [id, frase, ruta] of [["asturias", /cañón de Avilés/, "/vacia-el-mar/asturias"], ["nz-wellington", /Cook Strait Canyon/, "/en/drain-the-sea/cook-strait"]]) {
    const z = zona(id);
    const c = vacia.cifras(z);
    const g = vacia.guion(c, z);
    assert.equal(g.gancho, "vaciar");
    const t = vacia.pie(g, z, c, { campana: `20261216-reel-datos-vacia-${id}`, red: "instagram" });
    assert.ok(t.includes(`costaviva.org${ruta}?utm_source=instagram&utm_medium=social&utm_campaign=20261216-reel-datos-vacia-${id}`));
    assert.match(t, frase);
    assert.match(t, /No sirve para navegar|Not for navigation/);
    assert.match(t, z.idioma === "es" ? /Mándaselo a quien pesca contigo/ : /Send this to your fishing buddy/);
    assert.doesNotMatch(t, /\{rasgo\}/);
  }
  assert.equal(clasificar("20261213-reel-vacia-el-mar").formato, "vacia");
  assert.equal(clasificar("20261214-reel-drain-hauraki-nz").formato, "vacia");
  assert.deepEqual(clasificar("20261219-reel-drain-kaikoura"), { formato: "vacia", zona: "nz-canterbury", idioma: "en", mercado: "nz", gancho: "vaciar" });
});

test("construirPieza: portadaMs del formato vacia va al PIEZA (portada del reel, 2026-12-17)", () => {
  const base = { fecha: "2026-12-19", hora: "12:00", mercado: "es", formato: "vacia", zona: "cantabria", gancho: "vaciar", captionInstagram: "a", captionFacebook: "b", creadoEn: "x" };
  assert.equal(construirPieza({ ...base, portadaMs: 3400 }).portadaMs, 3400);
  assert.ok(!("portadaMs" in construirPieza(base)));
  const z = { id: "cantabria", vacia: "cantabria", idioma: "es" };
  assert.ok(Number.isInteger(vacia.cifras(z).portadaMs) && vacia.cifras(z).portadaMs > 0);
});

// «El miércoles es día de lubina» (2026-12-20): después del temporal, el
// primer día con el amanecer o el atardecer en calma y la mar bajando.
function cifrasLubina({ olaWed = null, sinTemporal = false, cobertura = 0.9 } = {}) {
  const horas = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 11, 21, i)).toISOString().slice(0, 16));
  // Lunes 5 m, martes otro empujón de 4,2 m, miércoles baja de 3,6 a 2,0, jueves vuelve (periodo 20 s).
  const ola = (i) => (i < 24 ? 5 - i * 0.03 : i < 48 ? 4.2 : i < 72 ? 3.6 - (i - 48) * (1.6 / 23) : 2.0 + Math.min(1.4, (i - 72) * 0.1));
  const periodo = (i) => (i < 72 ? 11 : 20);
  const ciudad = (nombre, lon, lat, f = ola) => ({ nombre, lon, lat, vista: "norte", etiqueta: { fila: 0, ancla: "m" },
    ola: horas.map((_, i) => Math.round((f(i) + 0) * 100) / 100), periodo: horas.map((_, i) => periodo(i)) });
  const ciudades = [ciudad("A Coruña", -8.396, 43.37), ciudad("Gijón", -5.664, 43.545), ciudad("Bermeo", -2.722, 43.42)];
  if (olaWed != null) ciudades.push(ciudad("Donostia", -1.981, 43.318, (i) => (i >= 48 && i < 72 ? olaWed : ola(i))));
  return {
    modo: "lubina", zona: "costa-norte-lubina", dataset: "cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i", doi: "10.48670/moi-00025",
    pico: { hora: "2026-12-20T06:00", valor: 10 }, horas_todas: horas,
    max_vista: horas.map((_, i) => (sinTemporal ? 2 : ola(i) + 1)), ciudades, zoom: [-4.02, -1.57, 44.3],
    calma: 3, horas_bajando: 6, ola_temporal: 4, km_ola: 5, escala: [0, 12],
    spm: { desde: "2026-12-14", hasta: "2026-12-18", cobertura, cobertura_min: 0.5, umbral: 3, km_rio: 6, mar_adentro_mediana: 0.16,
      dataset: "cmems_obs-oc_atl_bgc-transp_nrt_l3-multi-1km_P1D", doi: "10.48670/moi-00284",
      rios: [{ nombre: "Nervión", lon: -3.04, lat: 43.355, etiqueta: { ancla: "m" }, spm: 3.7 }, { nombre: "Oria", lon: -2.13, lat: 43.295, etiqueta: { ancla: "m" }, spm: 1.7 }],
      rio: { nombre: "Nervión", pueblo: "Getxo", lon: -3.04, lat: 43.355, fecha: "2026-12-19", indice: 5, caja: [-3.24, 43.17, -2.84, 43.57], celdas: 20, cobertura: 0.8,
        tomada: { lon: -3.03, lat: 43.37, spm: 12.4 }, limpia: { lon: -3.02, lat: 43.52, spm: 0.15 }, mar_adentro: 0.2 },
      costa: { fecha: "2026-12-19", indice: 5, turbias: 1, algo: 1, vistas: 3, rios: [
        { nombre: "Eo", lon: -7.03, lat: 43.555, spm: 0.5, estado: "limpia" }, { nombre: "Pas", lon: -3.97, lat: 43.455, spm: 2.1, estado: "algo" },
        { nombre: "Nervión", lon: -3.04, lat: 43.355, spm: 12.4, estado: "turbia" }, { nombre: "Oria", lon: -2.13, lat: 43.295, spm: null, estado: "nubes" }] } },
    tarjetas: [["Gijón"], ["Santander"], ["Bermeo", "Donostia"]],
    indice_turbidez: { spot: "getxo", nombre: "Getxo", rio: "Nervión", hora: "2026-12-23T18:00", calculado: "2026-12-20T19:34Z", indices: {
      lubina: { "no turbia": 80, turbia: 85, "muy turbia": 79 }, sargo: { "no turbia": 68, turbia: 70, "muy turbia": 67 },
      dorada: { "no turbia": 75, turbia: 75, "muy turbia": 75 }, caballa: { "no turbia": 66, turbia: 64, "muy turbia": 63 } } },
    clip: { ruta: "temporal/clips/plentzia-2026-12-20.mp4", lugar: "Plentzia", fecha: "2026-12-20", inicio: 0.3, recorte: [250, 0, 415, 576] },
  };
}

test("lubina v4: un mensaje, vídeo propio de 2 s, la costa entera, una boca de río, índice por turbidez, dos pueblos y cierre", async () => {
  const { sellos, CIERRE_CTA } = await import("../scripts/marketing/reels-datos/formatos/textos.mjs");
  const z = zona("costa-norte-lubina");
  assert.ok(z.soloAMano, "solo a mano");
  assert.ok(existsSync(new URL("../scripts/marketing/reels-datos/mascaras/costa-norte-lubina-x4.png", import.meta.url)));
  // Sol: Bilbao el 23/12 sale a las 8:41 y se pone a las 17:39 (hora de Madrid).
  const s = temporal.sol(43.26, -2.93, "2026-12-23");
  assert.ok(Math.abs(s.salida - Date.parse("2026-12-23T07:41:00Z")) < 5 * 60e3, new Date(s.salida).toISOString());
  assert.ok(Math.abs(s.puesta - Date.parse("2026-12-23T16:39:00Z")) < 5 * 60e3, new Date(s.puesta).toISOString());
  assert.equal(temporal.rangoFechas("2026-12-14", "2026-12-18"), "14–18 dic");
  assert.equal(temporal.rangoFechas("2026-11-30", "2026-12-02"), "30 nov – 2 dic");
  assert.equal(temporal.rangoFechas("2026-12-19", "2026-12-19"), "19 dic");

  const c = cifrasLubina();
  const pub = new Date("2026-12-21T18:00:00Z"); // lunes 21/12, 19:00 en Madrid
  const g = temporal.guion(c, z, { publicacion: pub });
  assert.equal(g.modo, "lubina");
  assert.equal(g.version, 4);
  assert.equal(g.musica, "pesca", "música de salir a pescar");
  assert.equal(g.datos.fecha, "2026-12-23", "el martes la mar vuelve a subir: el día bueno es el miércoles");
  // Un solo mensaje, entero desde el fotograma 0 sobre el vídeo.
  assert.equal(g.pregunta, "Después de la tormenta, el miércoles es día de lubina");
  assert.deepEqual(g.textos.porque, ["La mar baja y el agua sale turbia:", "la lubina entra a comer"]);
  assert.equal(g.textos.dia, "MIÉRCOLES 23");
  assert.equal(g.textos.diaSub, "¡Es el momento, aprovéchalo!");
  assert.equal(g.textos.diaPie, "mar adentro, al atardecer", "«mar adentro» a la vista");
  // Vídeo propio: 2 s, con su lugar y fecha, sin sello.
  assert.equal(g.tramos.video, 2);
  assert.equal(g.clip.etiqueta, "Vídeo: Plentzia, 20 dic");
  assert.ok(g.selloTramos.every((x) => x.desde >= g.tramos.video), "el vídeo no lleva sello");
  // La costa entera y la boca del río: la MISMA imagen del satélite, con su fecha (antes del pico: se dice).
  assert.equal(g.costa.fecha, g.rio.fecha);
  assert.deepEqual(g.costa.rios.map((x) => x.estado), ["limpia", "algo", "turbia", "nubes"]);
  assert.equal(g.textos.rio, "Río Nervión, en Getxo");
  assert.equal(g.textos.turbiaFecha, "Satélite · 19 dic, antes del pico del temporal");
  assert.equal(temporal.guion({ ...c, spm: { ...c.spm, costa: { ...c.spm.costa, fecha: "2026-12-18" } } }, z, { publicacion: pub }), null, "nunca dos días mezclados");
  // Índice de Costaviva por turbidez: el del spot, de limpia a algo turbia, con su flecha.
  assert.deepEqual(g.indice.filas.map((x) => `${x.nombre} ${x.limpia}→${x.turbia} ${x.flecha}`),
    ["Lubina 80→85 sube", "Sargo 68→70 sube", "Dorada 75→75 igual", "Caballa 66→64 baja"]);
  assert.equal(g.textos.indiceTitulo, "Índice · Getxo, miércoles 18:00");
  assert.match(g.textos.indicePie, /no es una garantía de captura/);
  assert.deepEqual(g.textos.especies, ["Ni limpia ni chocolate:", "algo turbia es el agua de la lubina"]);
  // La dorada no tiene regla de turbidez: no cambia, y el cartel no dice «todas bajan».
  assert.equal(g.textos.muyTurbia, "Muy turbia: bajan; dorada, igual");
  assert.equal(temporal.textoMuyTurbia(g.indice.filas.filter((x) => x.id !== "dorada")), "Muy turbia: todas bajan");
  // Sin índice del día bueno, o si la lubina no sube con el agua algo turbia, no hay reel.
  assert.equal(temporal.guion({ ...c, indice_turbidez: { ...c.indice_turbidez, hora: "2026-12-22T18:00" } }, z, { publicacion: pub }), null);
  assert.equal(temporal.guion({ ...c, indice_turbidez: { ...c.indice_turbidez, indices: { ...c.indice_turbidez.indices, lubina: { "no turbia": 80, turbia: 80, "muy turbia": 70 } } } }, z, { publicacion: pub }), null);
  // Dos pueblos como mucho, en una tarjeta.
  assert.deepEqual(g.tarjetas.map((x) => x.nombre), ["Gijón", "Bermeo"]);
  assert.equal(g.tarjetas[0].olaTexto, "2,5 m");
  // Tiempo para leer (≥ 0,3 s por palabra).
  const palabras = (x) => x.replace(/[·→]/g, " ").split(/\s+/).filter(Boolean).length;
  const T = g.tramos;
  assert.ok(T.gancho >= 0.3 * palabras(g.pregunta));
  assert.ok(T.porque - T.gancho >= 0.3 * palabras(g.textos.porque.join(" ")));
  assert.ok(T.rio - T.porque >= 0.3 * palabras(`${g.textos.rio} ${g.textos.rioSub}`));
  const cartel = [...g.textos.especies, g.textos.indiceTitulo, ...g.textos.indiceColumnas, ...g.indice.filas.map((x) => x.nombre), g.textos.muyTurbia].join(" ");
  assert.ok(T.especies - T.rio >= 0.3 * palabras(cartel), `cartel: ${palabras(cartel)} palabras en ${T.especies - T.rio} s`);
  const dia = [g.textos.dia, g.textos.diaSub, ...g.tarjetas.map((x) => `${x.nombre} ${x.olaTexto}`), g.textos.diaPie].join(" ");
  assert.ok(T.final - T.especies >= 0.3 * palabras(dia), `día: ${palabras(dia)} palabras`);
  for (let i = 1; i < g.reloj.length; i++) assert.ok(g.reloj[i][1] >= g.reloj[i - 1][1], "el reloj solo va hacia delante");
  const total = T.final + g.cierreSegundos;
  assert.ok(total >= 15 && total <= 25 && g.cierreSegundos <= 2, `dura ${total} s`);
  assert.equal(g.portadaMs, 1000, "portada elegida: el gancho sobre el vídeo");
  // Sellos: datos reales (satélite) con la costa y la boca; nada en el cartel del índice; previsión con los pueblos.
  assert.deepEqual(g.selloTramos.map((x) => `${x.tipo}/${x.fuente}`), ["medido/satelite", "prevision/copernicus"]);
  const ss = sellos(g.selloTramos, "es");
  assert.equal(ss[0].titulo, "DATOS REALES");
  assert.equal(ss[1].titulo, "PREVISIÓN OFICIAL");
  assert.ok(ss[0].hasta <= T.rio && ss[1].desde >= T.especies, "el cartel del índice, sin sello");
  // Cierre: la llamada nueva y la pregunta del miércoles.
  assert.equal(g.cierre.grande, CIERRE_CTA.es.grande);
  assert.equal(g.cierre.pie, CIERRE_CTA.es.pie);
  assert.equal(g.cierre.web, "costaviva.org");
  assert.equal(g.cierre.arriba, "¿Sales el miércoles? Luego dinos si hemos acertado");
  // Compartir hacia los 5-7 s, sin tapar el gancho.
  assert.equal(g.compartir.texto, "Mándaselo a quien pesca contigo");
  assert.ok(g.compartir.desde >= T.gancho && g.compartir.hasta <= T.rio);
  assert.doesNotMatch(JSON.stringify(g.cierre), /Mándaselo/);

  const t = temporal.pie(g, z, c, { campana: "20261221-reel-datos-temporal-costa-norte-lubina", red: "instagram" });
  assert.ok(t.startsWith("Después de la tormenta, el miércoles es día de lubina 🎣"));
  assert.ok(t.endsWith("\n\n¿Sales el miércoles? Luego dinos si hemos acertado 🎣"), "acaba con la pregunta exacta");
  assert.match(t, /⚠️ Ojo el jueves 24: vuelve a entrar mar de fondo de periodo largo \(unos 20 s\)/);
  assert.match(t, /Agua turbia en toda la costa norte: en una sola imagen del satélite de Copernicus Marine \(19 dic, antes del pico del temporal\)/);
  assert.match(t, /turbia en Nervión; algo turbia en Pas; limpia en Eo; en Oria las nubes no dejaron ver el mar/);
  assert.match(t, /Ni limpia ni chocolate: algo turbia es el agua de la lubina\. En el índice de pesca de Costaviva para Getxo el miércoles a las 18:00/);
  assert.match(t, /⬆ Lubina: de 80 a 85; ⬆ Sargo: de 68 a 70; = Dorada: 75, igual; ⬇ Caballa: de 66 a 64/);
  assert.match(t, /Con el agua muy turbia bajan lubina, sargo y caballa; la dorada, igual \(la lubina, a 79\)/);
  assert.match(t, /no una garantía de captura/);
  assert.match(t, /Es el momento: aprovéchalo\./);
  assert.match(t, /Vídeo propio: Plentzia, 20 dic\./);
  assert.match(t, /Mira cuándo hay buena mar en tu spot · 14 días gratis/);
  assert.match(t, /doi\.org\/10\.48670\/moi-00025/);
  assert.match(t, /doi\.org\/10\.48670\/moi-00284/);
  assert.match(t, /Mándaselo a quien pesca contigo 🎣/);
  assert.match(t, /utm_campaign=20261221-reel-datos-temporal-costa-norte-lubina/);
  // Nunca «datos reales» en el texto (la previsión no lo es), ni «mar vasco», ni Open-Meteo, ni «tomada».
  assert.doesNotMatch(t, /datos reales|mar vasco|open-meteo|undefined|NaN|null|tomada/i);
  const porq = temporal.porque(g, c).join("\n");
  assert.match(porq, /Índice por turbidez: el de la ficha del spot en la app \(Getxo, spot «getxo», río Nervión\)/);

  // «Baja de 3,0 m» nunca enseña 3,0: con 2,97 m no se enciende.
  const g3 = temporal.guion(cifrasLubina({ olaWed: 2.97 }), z, { publicacion: pub });
  assert.deepEqual(g3.ciudades.find((x) => x.nombre === "Donostia").ventanas, []);
  // Sin temporal antes no es «después del temporal» (salvo ensayo); sin satélite, sin boca de río o sin vídeo, tampoco.
  assert.equal(temporal.guion(cifrasLubina({ sinTemporal: true }), z, { publicacion: pub }), null);
  assert.ok(temporal.guion(cifrasLubina({ sinTemporal: true }), z, { publicacion: pub, ignorarDisparador: true }));
  assert.equal(temporal.guion(cifrasLubina({ cobertura: 0.2 }), z, { publicacion: pub }), null);
  assert.equal(temporal.guion({ ...c, spm: { ...c.spm, rio: null } }, z, { publicacion: pub }), null);
  assert.equal(temporal.guion({ ...c, clip: null }, z, { publicacion: pub }), null);
  // La config: el vídeo propio existe, y las tarjetas y las bocas de río están.
  const cfg = JSON.parse(readFileSync(new URL("../scripts/marketing/reels-datos/formatos-zonas.json", import.meta.url), "utf8")).temporal["costa-norte-lubina"];
  assert.ok(existsSync(new URL(`../scripts/marketing/reels-datos/${cfg.clip.ruta}`, import.meta.url)));
  assert.equal(cfg.tarjetas.length, 2);
  assert.ok(cfg.indiceTurbidez?.indices?.lubina, "índice por turbidez en la config");
  // Solo a mano: ni el elector ni los disparadores la cogen solos.
  const r = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", aleatorio: () => 0.1 });
  assert.ok(r.candidatos.every((x) => x.zona !== "costa-norte-lubina"));
  // Ensayo en las PR que tocan el robot.
  const wf = readFileSync(new URL("../.github/workflows/reels-datos-robot.yml", import.meta.url), "utf8");
  assert.match(wf, /nombre: temporal-lubina, args: "--mercado es --zona costa-norte-lubina --formato temporal/);
});

// «La ola de la previsión no es la que rompe en tu orilla» (2026-12-20): vídeo
// propio del temporal + mar de fondo de periodo largo el día de publicación.
function cifrasFondo({ periodoJueves = 21 } = {}) {
  const horas = Array.from({ length: 96 }, (_, i) => new Date(Date.UTC(2026, 11, 22, i)).toISOString().slice(0, 16));
  // Martes 4 m, miércoles baja a 2 m (periodo 12 s), jueves vuelve a 3,2 m con periodo largo.
  const ola = (i) => (i < 24 ? 4 : i < 48 ? 4 - (i - 24) * (2 / 23) : 2 + Math.min(1.2, (i - 48) * 0.1));
  const periodo = (i) => (i < 48 ? 12 : periodoJueves);
  const ciudad = (nombre, lon, lat) => ({ nombre, lon, lat, vista: "norte", etiqueta: { fila: 0, ancla: "m" },
    ola: horas.map((_, i) => Math.round(ola(i) * 100) / 100), periodo: horas.map((_, i) => periodo(i)) });
  return {
    modo: "fondo", zona: "costa-norte-fondo", dataset: "cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i", doi: "10.48670/moi-00025",
    horas_todas: horas, max_vista: horas.map((_, i) => ola(i) + 0.5), zoom: [-4.02, -1.57, 44.3], km_ola: 10, periodo_largo: 16, ola_min: 2.5, escala: [0, 8],
    ciudades: [ciudad("A Coruña", -8.396, 43.37), ciudad("Gijón", -5.664, 43.545), ciudad("Santander", -3.785, 43.475), ciudad("Bermeo", -2.722, 43.42)],
    observacion: { fecha: "2026-12-20", hora: "2026-12-20T11:00", frente: "Plentzia", punto: [-2.95, 43.41], km: 5,
      estimacion: "unos 2–3 m", estimacionLugar: "Armintza", modelo: { ola: 7.5, periodo: 15, fuente: "apuntado" },
      clips: [{ ruta: "temporal/clips/plentzia-2026-12-20.mp4", lugar: "Plentzia", inicio: 0, recorte: [60, 0, 643, 576] },
        { ruta: "temporal/clips/armintza-2026-12-20.mp4", lugar: "Armintza (Lemoiz)", inicio: 2.5, recorte: [0, 380, 720, 645] }] },
  };
}

test("mar de fondo: vídeo propio sin sello, previsión con su sello, periodo largo y texto prudente", async () => {
  const { sellos, CIERRE_CTA } = await import("../scripts/marketing/reels-datos/formatos/textos.mjs");
  const z = zona("costa-norte-fondo");
  assert.ok(z.soloAMano, "solo a mano");
  const raiz = "../scripts/marketing/reels-datos/";
  for (const f of ["mascaras/costa-norte-fondo.png", "mascaras/costa-norte-fondo-x4.png", "temporal/fondo.py"]) {
    assert.ok(existsSync(new URL(raiz + f, import.meta.url)), f);
  }
  // Los vídeos propios van sin metadatos (ni GPS ni fecha de creación ni móvil).
  for (const c of FZ.temporal["costa-norte-fondo"].observacion.clips) {
    const clip = readFileSync(new URL(raiz + c.ruta, import.meta.url)).toString("latin1");
    assert.doesNotMatch(clip, /\u00a9xyz|ISO6709|com\.apple|iPhone|location/i, c.ruta);
  }

  const c = cifrasFondo();
  const pub = new Date("2026-12-24T08:00:00Z"); // jueves 24/12, 09:00 en Madrid
  const g = temporal.guion(c, z, { publicacion: pub });
  assert.equal(g.modo, "fondo");
  assert.equal(g.pregunta, "Mar adentro: 7,5 m");
  assert.equal(g.cifraGancho, "En Plentzia, esto:");
  assert.equal(g.textos.rompia, "En Armintza rompían unos 2–3 m");
  // Plentzia con el gancho; Armintza hasta el fundido al mapa; cada uno con su rótulo (sin sello).
  assert.deepEqual(g.clips.map((x) => [x.etiqueta, x.desde, x.hasta]), [["Vídeo: Plentzia, 20 dic", 0, g.tramos.gancho], ["Vídeo: Armintza, 20 dic", g.tramos.gancho, g.tramos.mapa]]);
  assert.equal(g.textos.fondo, "Jueves 24: vuelve el mar de fondo");
  assert.deepEqual(g.textos.panel, ["Previsión · dom 20, 12:00 · frente a Plentzia", "7,5 m · periodo 15 s", "altura significativa, mar adentro"]);
  assert.equal(g.datos.fondo.n, 4);
  assert.deepEqual(g.datos.fondo.ciudades.map((x) => [x.nombre, x.ola, x.periodo]), [["A Coruña", 3.2, 21], ["Gijón", 3.2, 21], ["Santander", 3.2, 21], ["Bermeo", 3.2, 21]]);
  assert.equal(g.ventana.desde, "2026-12-23T11:00", "desde el mediodía de la víspera");
  assert.equal(g.ventana.hasta, "2026-12-24T20:00", "hasta las 21 h del jueves");
  assert.equal(g.periodoHora.length, g.ventana.dias);
  for (let i = 1; i < g.reloj.length; i++) assert.ok(g.reloj[i][1] >= g.reloj[i - 1][1], "el reloj solo va hacia delante");
  const total = g.tramos.final + g.cierreSegundos;
  assert.ok(total >= 15 && total <= 25 && g.cierreSegundos <= 2, `dura ${total} s`);
  assert.ok(Number.isFinite(g.portadaMs) && g.portadaMs < g.tramos.video * 1000, "portada elegida, del vídeo con el gancho");
  // El vídeo es una observación: ningún «DATOS REALES»; la cifra del modelo lleva PREVISIÓN en su panel (y fija).
  assert.deepEqual(g.selloTramos.map((x) => `${x.tipo}/${x.fuente}`), ["prevision/copernicus", "prevision/copernicus"]);
  const ss = sellos(g.selloTramos, "es");
  assert.ok(ss.every((x) => x.titulo === "PREVISIÓN OFICIAL"));
  assert.equal(ss[0].y, 1412, "en el panel de la cifra, bajo el vídeo");
  assert.equal(ss[0].hasta, g.tramos.video);
  assert.ok(!("y" in ss[1]), "en el mapa, en su esquina de siempre");
  assert.throws(() => sellos([{ tipo: "prevision", fuente: "copernicus", y: -5 }], "es"));
  // Compartir hacia los 5-7,5 s; cierre con la llamada y los avisos de AEMET.
  assert.deepEqual(g.compartir, { texto: "Mándaselo a quien pesca contigo", desde: 5, hasta: 7.5 });
  assert.equal(g.cierre.grande, CIERRE_CTA.es.grande);
  assert.equal(g.cierre.pie, CIERRE_CTA.es.pie);
  assert.equal(g.cierre.web, "costaviva.org");
  assert.equal(g.cierre.arriba, "Jueves 24: mira los avisos de AEMET");

  const t = temporal.pie(g, z, c, { campana: "20261224-reel-datos-temporal-costa-norte-fondo", red: "instagram" });
  assert.ok(t.startsWith("La ola de la previsión no es la que rompe en tu orilla"));
  assert.match(t, /golfo de Bizkaia/);
  assert.match(t, /Vídeos propios: Plentzia y Armintza \(Lemoiz\), 20 dic/);
  assert.match(t, /No te pongas en rocas ni espigones expuestos/);
  assert.match(t, /mira los avisos de AEMET/);
  assert.match(t, /altura significativa mar adentro/);
  assert.match(t, /· Bermeo: hasta 3,2 m, periodo de pico 21 s/);
  assert.match(t, /Mándaselo a quien pesca contigo 🎣/);
  assert.match(t, /Mira cuándo hay buena mar en tu spot · 14 días gratis/);
  assert.match(t, /doi\.org\/10\.48670\/moi-00025/);
  assert.match(t, /utm_campaign=20261224-reel-datos-temporal-costa-norte-fondo/);
  assert.doesNotMatch(t, /datos reales|mar vasco|open-meteo|undefined|NaN|null/i);

  // Sin mar de fondo de periodo largo ese día no hay reel (salvo en un ensayo).
  assert.equal(temporal.guion(cifrasFondo({ periodoJueves: 12 }), z, { publicacion: pub }), null);
  assert.ok(temporal.guion(cifrasFondo({ periodoJueves: 12 }), z, { publicacion: pub, ignorarDisparador: true }));
  // Solo a mano y con ensayo en las PR.
  const r = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", aleatorio: () => 0.1 });
  assert.ok(r.candidatos.every((x) => x.zona !== "costa-norte-fondo"));
  const wf = readFileSync(new URL("../.github/workflows/reels-datos-robot.yml", import.meta.url), "utf8");
  assert.match(wf, /nombre: temporal-fondo, args: "--mercado es --zona costa-norte-fondo --formato temporal/);
});

test("lubina v4: el índice por turbidez es la cuenta de la app (calcularVentana) y solo cambia la turbidez", async () => {
  const { indicesPorTurbidez } = await import("../scripts/marketing/reels-datos/temporal/indice-turbidez.mjs");
  const datos = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
  const horas = Array.from({ length: 72 }, (_, i) => {
    const h = new Date(Date.UTC(2026, 11, 21, i)).toISOString().slice(0, 13) + ":00";
    return { hora: h, nivelMar: Math.sin(i / 2), ola: 1.2, viento: 10, vientoDir: 200, tempAgua: 14, presion: 1018, lluvia: 0 };
  });
  const ctx = { lat: 43.44, lon: -3.46, modalidad: "costa", reglasModalidad: datos.reglas_por_modalidad, reglasExpertas: datos.reglas_expertas, b0: datos.indice?.b0_logodds ?? 0 };
  const r = indicesPorTurbidez(datos, horas, 66, ctx, ["lubina", "calamar"]);
  assert.ok(r.lubina.turbia > r.lubina["no turbia"] && r.lubina["muy turbia"] < r.lubina.turbia, JSON.stringify(r.lubina));
  assert.ok(r.calamar.turbia < r.calamar["no turbia"], JSON.stringify(r.calamar));
});

// Cierre de los reels (2026-12-23, Mikel): «Enlace en la bio» en grande, con la
// web y «14 días gratis, sin tarjeta» debajo; la llamada se lee en los 2 s.
test("cierre de los reels: «Enlace en la bio» en es/en/pt, con la web y la prueba", async () => {
  const { CIERRE_CTA, cierre } = await import("../scripts/marketing/reels-datos/formatos/textos.mjs");
  assert.deepEqual(Object.fromEntries(Object.entries(CIERRE_CTA).map(([k, v]) => [k, v.grande])), { es: "Enlace en la bio", en: "Link in bio", pt: "Link na bio" });
  assert.equal(CIERRE_CTA.es.pie, "14 días gratis, sin tarjeta");
  for (const k of ["es", "en", "pt"]) {
    const c = cierre(k, { en: "x" });
    assert.equal(c.web, "costaviva.org");
    assert.ok(c.grande.split(/\s+/).length * 0.3 <= 2, "la llamada se lee en 2 s");
  }
  const leer = (p) => readFileSync(new URL(`../scripts/${p}`, import.meta.url), "utf8");
  for (const p of ["marketing/plantillas/reel-peces.html", "marketing/plantillas/reel-lista.html"]) {
    assert.match(leer(p), /Enlace en la bio[\s\S]*costaviva\.org[\s\S]*14 días gratis, sin tarjeta/, p);
  }
  assert.match(leer("marketing/reel-acierto.mjs"), /cta: "Enlace en la bio · 14 días gratis"/);
  assert.match(leer("marketing/reel-especie-nz/kahawai.py"), /Link in bio/);
  assert.match(leer("marketing/reel-especie-nz/kingfish.py"), /Link in bio/);
  assert.match(leer("marketing/reel-especie-es/sargo.py"), /Enlace en la bio/);
  assert.match(leer("vacia-el-mar/pesca.mjs"), /ocre: "Enlace en la bio"/);
});

// Reel perenne «Después de un temporal: dónde buscar los peces» (2026-12-24):
// cada punto del vídeo sale de las reglas del índice (assets/datos/especies.json).
test("reel después del temporal: los puntos son reglas del índice y nada prohibido", () => {
  const py = readFileSync(new URL("../scripts/marketing/reel-temporal-es/despues-temporal.py", import.meta.url), "utf8");
  const datos = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
  const esp = (id) => datos.especies.find((e) => e.id === id);
  const regla = (id) => datos.reglas_expertas.reglas.find((r) => r.id === id);
  const sube = (id) => { const p = esp(id).reglas?.turbidez?.preferencia; return p ? Math.sign(p.turbia - p["no turbia"]) : 0; };
  // 3. Agua algo turbia: lubina y sargo suben, dorada igual, caballa baja.
  const fichas = Object.fromEntries([...py.matchAll(/\("(Lubina|Sargo|Dorada|Caballa)", "(sube|baja|igual)"\)/g)].map((m) => [m[1].toLowerCase(), m[2]]));
  assert.deepEqual(Object.keys(fichas), ["lubina", "sargo", "dorada", "caballa"]);
  for (const [id, dir] of Object.entries(fichas)) assert.equal(sube(id), { sube: 1, igual: 0, baja: -1 }[dir], id);
  // 1. Desembocaduras → lubina (hábitat y río crecido).
  assert.match(py, /"Agua turbia en las desembocaduras", "LUBINA"/);
  assert.match(esp("lubina").habitat.valor, /desembocaduras/);
  assert.deepEqual(regla("rio_crecido_lubina_desembocadura").ambito.especies, ["lubina"]);
  // 2. Mar que baja, roca con espuma → sargo; ola de 1 a 2,5 m.
  assert.match(py, /"Cuando el mar baja: roca con espuma", "SARGO", "mejor con 1 a 2,5 m de ola"/);
  assert.ok(regla("orilla_roca_espuma").ambito.especies.includes("sargo"));
  const movida = regla("mar_movida_depredadores_costa");
  assert.deepEqual(movida.condiciones[0].valor, [1.0, 2.5]);
  assert.ok(datos.reglas_expertas.grupos_especies.depredadores_costeros.especies.includes("sargo"));
  // Perenne y sin lo prohibido (en lo que sale en pantalla: sin la cabecera).
  const codigo = py.split('"""')[2];
  assert.doesNotMatch(codigo, /agua tomada|Open-Meteo|datos reales|mar vasco|clorofila/i);
  assert.doesNotMatch(codigo, /\b(lunes|martes|miércoles|jueves|viernes|sábado|domingo)\b/i);
  assert.match(py, /Enlace en la bio/);
  assert.match(py, /"Mándaselo a quien pesca contigo"/);
});
