// test/reels-formatos.test.js — formatos nuevos del robot de reels de datos
// (2026-12-13): calendario (temporadas, «cada N días», nunca dos seguidos),
// disparadores, ritmos de los faros y textos. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { permitido, repiteFormato, enMeses, diasEntre, diaSemanaIso } from "../scripts/marketing/reels-datos/calendario.mjs";
import { elegir } from "../scripts/marketing/reels-datos/aprendizaje.mjs";
import { FORMATOS, formato } from "../scripts/marketing/reels-datos/formatos/index.mjs";
import * as frentes from "../scripts/marketing/reels-datos/formatos/frentes.mjs";
import * as bonito from "../scripts/marketing/reels-datos/formatos/bonito.mjs";
import * as aflo from "../scripts/marketing/reels-datos/formatos/afloramiento.mjs";
import * as pluma from "../scripts/marketing/reels-datos/formatos/pluma.mjs";
import * as viento from "../scripts/marketing/reels-datos/formatos/viento.mjs";
import * as faros from "../scripts/marketing/reels-datos/formatos/faros.mjs";

const ZONAS = JSON.parse(readFileSync(new URL("../scripts/marketing/reels-datos/zonas.json", import.meta.url), "utf8"));
const zona = (id) => ZONAS.zonas.find((z) => z.id === id);
const PIE = { campana: "20261218-reel-datos-x" };

test("calendario: meses con vuelta de año, días y jueves", () => {
  assert.ok(enMeses([6, 10], "2026-07-01"));
  assert.ok(!enMeses([6, 10], "2026-12-13"));
  assert.ok(enMeses([12, 4], "2027-02-10"));
  assert.ok(!enMeses([12, 4], "2026-08-10"));
  assert.equal(diasEntre("2026-12-06", "2026-12-13"), 7);
  assert.equal(diaSemanaIso("2026-12-17"), 4);
});

test("calendario: temporada, cada N días, una vez por zona y cuota", () => {
  const z = zona("golfo-bizkaia");
  const b = formato("bonito");
  assert.equal(permitido(b, z, { hoy: "2026-12-13" }), false, "el bonito fuera de temporada no sale");
  assert.equal(permitido(b, z, { hoy: "2026-07-01" }), true);
  const hist = [{ formato: "bonito", zona: z.id, mercado: "es", fecha: "2026-06-28" }];
  assert.equal(permitido(b, z, { hoy: "2026-07-01", historial: hist }), false, "uno por semana");
  assert.equal(permitido(b, z, { hoy: "2026-07-06", historial: hist }), true);
  const f = formato("faros");
  assert.equal(permitido(f, zona("costa-da-morte"), { historial: [{ formato: "faros", zona: "costa-da-morte" }] }), false);
  assert.equal(permitido(f, zona("algarve"), { historial: [{ formato: "faros", zona: "costa-da-morte", fecha: "2026-12-01" }], hoy: "2026-12-30" }), true);
  // La regla del formato «vacía» (1 de cada 3) se puede declarar así:
  const vacia = { id: "vacia", cuota: { max: 1, ventana: 3 } };
  const zz = zona("euskadi");
  assert.equal(permitido(vacia, zz, { historial: [{ formato: "vacia" }, { formato: "sst" }] }), false);
  assert.equal(permitido(vacia, zz, { historial: [{ formato: "vacia" }, { formato: "sst" }, { formato: "frentes" }] }), true);
});

test("elector: nunca dos borradores seguidos del mismo formato en el mercado; los nuevos empiezan en 0", () => {
  const hist = [{ zona: "euskadi", formato: "sst", mercado: "es" }];
  const r = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: {}, historial: hist, aleatorio: () => 0.1, hoy: "2026-12-13" });
  assert.ok(r.candidatos.length);
  assert.ok(r.candidatos.every((c) => c.formato !== "sst"));
  assert.ok(r.candidatos.some((c) => c.formato === "frentes" && c.valor === 0));
  assert.ok(r.candidatos.every((c) => c.formato !== "bonito"), "en diciembre no hay bonito");
  assert.ok(r.candidatos.every((c) => !["afloramiento", "pluma", "viento", "temporal"].includes(c.formato)), "los de disparador no salen por el elector");
  // El último de NZ no cuenta para España.
  const r2 = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: {}, historial: [{ zona: "nz-hauraki", formato: "sst", mercado: "nz" }], aleatorio: () => 0.1, hoy: "2026-12-13" });
  assert.ok(r2.candidatos.some((c) => c.formato === "sst"));
  assert.ok(repiteFormato("sst", hist, "es"));
  assert.ok(!repiteFormato("sst", hist, "nz"));
});

test("formatos nuevos: zonas, scripts y módulos con la forma de siempre", () => {
  for (const id of ["frentes", "bonito", "afloramiento", "pluma", "viento", "faros"]) {
    const f = formato(id);
    for (const k of ["guion", "pie", "porque", "zonas"]) assert.equal(typeof f[k], "function", `${id}.${k}`);
    assert.ok(ZONAS.zonas.some((z) => f.zonas(z)), `${id} sin zonas`);
  }
  assert.ok(formato("bonito").zonas(zona("golfo-bizkaia")));
  assert.equal(formato("sst").zonas(zona("golfo-bizkaia")), false, "la zona del bonito no hace sst");
  assert.ok(formato("pluma").zonas(zona("mino")));
  assert.equal(formato("viento").activo(zona("cadiz-estrecho"), "2026-12-17"), true);
  assert.equal(formato("viento").activo(zona("cadiz-estrecho"), "2026-12-16"), false);
});

const cifrasFrentes = {
  doi: "10.48670/moi-00152", dataset: "x", umbral: 0.1, km_celda: 1.8, escala: [12, 16],
  fechas: ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"],
  km_frentes: [40, 42, 50, 61, 58, 70, 66, 72, 81.4], pct_mar: [1, 1, 1, 1, 1, 1, 1, 1, 1], hace_semana_km: 50,
  principal: { lon: -9.2, lat: 42.6, km: 34.2, gradiente: 0.2, pueblo: "Ribeira", km_pueblo: 12, px_largo: 420, a_la_vista: true, calida: { valor: 15.2, lon: -9.1, lat: 42.6 }, fria: { valor: 13.4, lon: -9.3, lat: 42.6 } },
};

test("frentes: umbral honesto, textos con cifras reales y créditos", () => {
  const z = zona("galicia-rias-baixas");
  const g = frentes.guion(cifrasFrentes, z);
  assert.equal(g.respuesta, "Frente a Ribeira");
  assert.equal(g.respuestaSub, "15,2 °C a un lado y 13,4 °C al otro");
  assert.equal(g.valoresTexto.at(-1), "81 km");
  assert.match(g.pregunta, /^¿Dónde se juntan dos aguas hoy en las Rías Baixas\?$/);
  assert.equal(frentes.guion({ ...cifrasFrentes, principal: { ...cifrasFrentes.principal, km: 8 } }, z), null);
  assert.equal(frentes.guion({ ...cifrasFrentes, principal: { ...cifrasFrentes.principal, fria: { valor: 14.3 } } }, z), null);
  // El descartado por Mikel (Asturias, 13/12): 0,8 °C, 21 km, a 26 km de Avilés -> no.
  const asturias = { ...cifrasFrentes.principal, km: 20.8, km_pueblo: 25.9, px_largo: 180, calida: { valor: 14.82 }, fria: { valor: 14.01 } };
  assert.equal(frentes.guion({ ...cifrasFrentes, principal: asturias }, z), null);
  assert.equal(frentes.guion({ ...cifrasFrentes, principal: { ...cifrasFrentes.principal, km_pueblo: 22 } }, z), null, "lejos de un pueblo");
  assert.equal(frentes.guion({ ...cifrasFrentes, principal: { ...cifrasFrentes.principal, px_largo: 200 } }, z), null, "pequeño en el vídeo");
  assert.equal(frentes.guion({ ...cifrasFrentes, principal: { ...cifrasFrentes.principal, a_la_vista: false } }, z), null, "tapado");
  const t = frentes.pie(g, z, cifrasFrentes, PIE);
  assert.match(t, /No es garantía de pescado/);
  assert.match(t, /Hace una semana eran 50 km/);
  assert.match(t, /Generated using E\.U\. Copernicus Marine Service Information/);
  assert.match(t, /Mándaselo a quien pesca contigo/);
  const en = frentes.guion(cifrasFrentes, zona("nz-hauraki"));
  assert.match(en.pregunta, /^Where do two waters meet today/);
});

test("bonito: «agua del bonito», nunca «hay bonito»; con y sin llegada", () => {
  const z = zona("golfo-bizkaia");
  const fechas = ["2026-06-20", "2026-06-21", "2026-06-22", "2026-06-23"];
  const base = { doi: "10.48670/moi-00152", dataset: "x", rango: [16, 18], escala: [12, 22], fechas, area_km2: [0, 10, 200, 900], dist_km: 0, puerto_cerca: "Bermeo" };
  const llego = { ...base, puertos: [{ nombre: "Bermeo", serie: [15.2, 16.1, 16.4, 16.8], llegada: "2026-06-21" }, { nombre: "Gijón", serie: [14.8, 15.1, 15.5, 15.9], llegada: null }] };
  const g = bonito.guion(llego, z);
  assert.equal(g.respuesta, "Este año, el 21 de junio");
  assert.match(g.respuestaSub, /16,8 °C frente a Bermeo/);
  const nada = { ...base, dist_km: 180, puerto_cerca: "Donostia", puertos: [{ nombre: "Bermeo", serie: [14, 14.1, 14.2, 14.3], llegada: null }] };
  const g2 = bonito.guion(nada, z);
  assert.equal(g2.respuesta, "Todavía no");
  assert.match(g2.respuestaSub, /a 180 km de Donostia/);
  for (const x of [g, g2]) {
    const t = bonito.pie(x, z, llego, PIE);
    assert.doesNotMatch(`${t} ${x.pregunta} ${x.respuesta} ${x.respuestaSub}`, /hay bonito(?! en)|ya hay bonito/i);
    assert.match(t, /no quiere decir que ya haya bonito/);
    assert.match(t, /10\.1111\/j\.1365-2419\.2010\.00532\.x/);
  }
});

const cifrasAflo = {
  doi: "d1", doi_viento: "10.48670/moi-00305", doi_clorofila: "10.48670/moi-00288", temporada: [4, 10],
  fechas: ["2026-08-01", "2026-08-02", "2026-08-03", "2026-08-04", "2026-08-05", "2026-08-06", "2026-08-07"],
  sst_costa: [17, 16.5, 16, 15.4, 15, 14.8, 14.6], sst_mar: [18, 18, 18.1, 18, 18.2, 18.1, 18.2], dif: [-1, -1.5, -2.1, -2.6, -3.2, -3.3, -3.6],
  ia: [200, 600, 900, 1100, 1300, 1200, 1000], ia_5d: 1120, dif_ultimo: -3.6, viento_kmh: [10, 20, 25, 30, 32, 30, 28], viento_desde: [350, 0, 10, 5, 0, 355, 20],
  chl: [0.4, 0.5, 0.6, 0.9, 1.2, 1.5, 1.6], chl_inicio: 0.5, chl_final: 1.43, escala: [13, 19], escala_chl: [-0.5, 0.5],
};

test("afloramiento: disparador (índice y franja fría, en temporada) y textos", () => {
  const z = zona("galicia-rias-baixas");
  assert.ok(aflo.hayAfloramiento(cifrasAflo, "2026-08-07"));
  assert.ok(!aflo.hayAfloramiento(cifrasAflo, "2026-12-07"), "fuera de temporada");
  assert.ok(!aflo.hayAfloramiento({ ...cifrasAflo, ia_5d: 300 }, "2026-08-07"));
  assert.ok(!aflo.hayAfloramiento({ ...cifrasAflo, dif_ultimo: -0.4 }, "2026-08-07"));
  const g = aflo.guion(cifrasAflo, z);
  assert.equal(g.respuesta, "Por el viento del norte");
  assert.match(g.respuestaSub, /3,6 grados menos que mar adentro, y la clorofila ×2,9/);
  assert.equal(g.valoresTexto[1], "20 km/h del norte");
  assert.equal(aflo.rumbo(200), "sur");
  assert.equal(aflo.guion({ ...cifrasAflo, ia_5d: 100 }, z), null);
  const ensayo = aflo.guion({ ...cifrasAflo, ia_5d: 100 }, z, { ignorarDisparador: true });
  assert.equal(ensayo.respuesta, "Esta semana, no");
  assert.match(aflo.pie(g, z, cifrasAflo, PIE), /afloramiento/);
});

test("pluma: disparador frente a la mediana, una pieza por riada y textos", () => {
  const z = zona("mino");
  const fechas = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
  const c = { doi: "10.48670/moi-00284", dataset: "x", rio: "Miño", del: "del Miño", boca: [-8.875, 41.866], pueblo: "A Guarda", umbral_spm: 4, escala: [-0.5, 1.7],
    fechas, km: [6, null, 7, 12, 31.6], area: [20, null, 25, 60, 240], mediana_km: 9.5, ultimo: { fecha: "2026-12-12", km: 31.6, area: 240, edad: 0 } };
  assert.ok(pluma.hayPluma(c));
  assert.ok(!pluma.hayPluma({ ...c, ultimo: { ...c.ultimo, km: 12 } }));
  assert.ok(!pluma.hayPluma({ ...c, mediana_km: 20 }), "tiene que doblar lo normal");
  assert.ok(!pluma.hayPluma({ ...c, ultimo: { ...c.ultimo, fecha: "2026-12-08" } }), "dato viejo");
  const g = pluma.guion(c, z);
  assert.equal(g.pregunta, "¿Hasta dónde llega el Miño en el mar?");
  assert.equal(g.respuesta, "Hasta 32 km de la boca");
  assert.equal(g.valoresTexto[1], "nubes");
  assert.equal(pluma.semanaIso("2026-12-13"), "2026-W50");
  assert.equal(formato("pluma").clave(c), "Miño-2026-W50");
  assert.match(pluma.pie(g, z, c, PIE), /lubina/);
});

function lectura(clases) {
  return clases.map(([clase, kn, dir]) => ({ clase, kn, dir, u: 0, v: 0 }));
}

test("viento: levante/poniente, galerna y Cook Strait; solo para el finde", () => {
  const horas = Array.from({ length: 9 }, (_, i) => `2026-12-18T${String(i * 3).padStart(2, "0")}:00`.replace("T24", "T23"));
  const base = { ejecucion: "2026-12-17T00:00", tz: "Europe/Madrid", horas, escala: [0, 30], punto: [-5.6, 36] };
  const c = { ...base, tipo: "estrecho", nombre: "Tarifa", horas_por_clase: { levante: 21, poniente: 3, calma: 3 }, max: { kn: 27.4, hora: horas[4], clase: "levante" },
    lectura: lectura(Array(9).fill(["levante", 20, 90])), galerna: null };
  // horas[0] es el viernes 18 a la 01:00 en Madrid.
  const g = viento.guion(c, zona("cadiz-estrecho"));
  assert.equal(g.pregunta, "¿Levante o poniente este finde?");
  assert.equal(g.respuesta, "Levante, hasta 27,4 nudos");
  assert.match(g.respuestaSub, /21 h de levante y 3 h de poniente/);
  assert.equal(viento.dominante({ levante: 12, poniente: 12 }, "levante", "poniente"), "las dos");
  assert.equal(viento.guion({ ...c, horas: horas.map((h) => h.replace("12-18", "12-16")) }, zona("cadiz-estrecho")), null, "no es viernes");
  const gal = { ...base, tipo: "galerna", nombre: "Bermeo", temporada: [5, 10], horas: horas.map((h) => h.replace("2026-12-18", "2026-07-17")), horas_por_clase: {}, max: { kn: 30, hora: horas[5].replace("2026-12-18", "2026-07-17"), clase: "-" },
    lectura: lectura(Array(9).fill(["-", 10, 180])), galerna: { indice: 5, de_kn: 8, a_kn: 30, de_dir: 160, a_dir: 300 } };
  const gg = viento.guion(gal, zona("euskadi"));
  assert.equal(gg.pregunta, "¿Viene galerna este finde?");
  assert.match(gg.respuesta, /^El modelo la ve el viernes a las/);
  assert.equal(viento.guion({ ...gal, galerna: null }, zona("euskadi")), null, "sin galerna no hay reel");
  assert.match(viento.pie(gg, zona("euskadi"), gal, PIE), /no un aviso oficial/);
  const nz = { ...base, tz: "Pacific/Auckland", horas: horas.map((h) => h.replace("2026-12-18T", "2026-12-17T").replace(/T\d\d/, "T11")), tipo: "cook", nombre: "Cook Strait",
    horas_por_clase: { norte: 6, sur: 18 }, max: { kn: 35, hora: horas[0], clase: "sur" }, lectura: lectura(Array(9).fill(["sur", 20, 180])), galerna: null };
  const gn = viento.guion(nz, zona("nz-wellington"));
  assert.equal(gn.pregunta, "Northerly or southerly this weekend?");
  assert.equal(gn.respuesta, "Mostly southerly, up to 35.0 knots");
});

test("faros: ritmos reales de las etiquetas de OSM", () => {
  const fl4 = faros.ritmo({ character: "Fl", group: "4", period: "20" });
  assert.equal(fl4.periodo, 20);
  assert.equal(fl4.fases.filter(([e]) => e === 1).length, 4);
  assert.equal(fl4.texto.es, "4 destellos cada 20 s");
  const sec = faros.ritmo({ character: "Fl", group: "2", period: "7", sequence: "0.5+(1.5)+0.5+(4.5)" });
  assert.deepEqual(sec.fases, [[1, 0.5], [0, 1.5], [1, 0.5], [0, 4.5]]);
  assert.ok(faros.encendida(sec, 0.2));
  assert.ok(!faros.encendida(sec, 1.0));
  assert.ok(faros.encendida(sec, 2.2));
  assert.ok(!faros.encendida(sec, 5));
  assert.ok(faros.encendida(sec, 7.1), "vuelve a empezar");
  // Secuencia que no casa con el periodo: se ignora y se construye.
  assert.equal(faros.ritmo({ character: "Fl", period: "5", sequence: "0.5+(9.5)" }).periodo, 5);
  assert.equal(faros.ritmo({ character: "Fl(2+1)", period: "15" }).texto.es, "destellos 2+1 cada 15 s");
  assert.equal(faros.ritmo({ character: "Oc", period: "4" }).fases[0][0], 1, "ocultación: empieza encendida");
  assert.equal(faros.ritmo({ character: "Iso", period: "4" }).texto.es, "isofase de 4 s");
  assert.equal(faros.ritmo({ character: "Q" }).texto.es, "centelleante");
  assert.equal(faros.ritmo({ character: "Mo", group: "U", period: "10" }).fases.filter(([e]) => e).length, 3);
  assert.equal(faros.ritmo({ character: "Al.Fl", period: "10", colour: "white;red" }).color.join(), "255,238,196");
  assert.equal(faros.ritmo({ character: "Fl" }), null, "sin periodo no se dibuja un destello inventado");
  assert.equal(faros.ritmo({ character: "Mo", group: "U", period: "2" }), null, "no cabe en el periodo");
  assert.equal(faros.ritmo({ character: "F" }).texto.es, "luz fija");
});

test("faros: guion con la luna de esa noche y los faros con nombre", () => {
  const z = zona("costa-da-morte");
  const luces = [
    { id: "way/1", lon: -9.27, lat: 42.88, tipo: "light_major", nombre: "Cabo Finisterre", character: "Fl", period: "5", range: "23", sequence: "0.3+(4.7)" },
    { id: "node/2", lon: -9.21, lat: 43.16, tipo: "lighthouse", nombre: "Cabo Vilán", character: "Fl", group: "2", period: "15", range: "28" },
    { id: "node/3", lon: -9.2, lat: 43.0, tipo: "light_minor", nombre: "", character: "Fl", colour: "red", period: "2" },
    { id: "node/4", lon: -9.1, lat: 43.1, tipo: "light_minor", nombre: "", character: "Q", colour: "green" },
    { id: "node/5", lon: -9.0, lat: 43.2, tipo: "light_minor", nombre: "", character: "Fl", period: "" },
  ];
  const c = { luces, tz: "Europe/Madrid", centro: z.centro, fecha_osm: "2026-12-13T16:00:00Z", fuente: "x" };
  assert.equal(faros.guion({ ...c, luces: luces.slice(0, 3) }, z), null, "pocas luces");
  const g = faros.guion(c, z, { fecha: "2026-12-24" });
  assert.equal(g.luces.length, 4, "la luz sin periodo no entra");
  // Storyboard del 17/12 (Issue #873): título 0-3 s, un hueco de 2 s por faro
  // destacado en el orden de formatos-zonas.json, el baile y el cierre.
  assert.deepEqual(g.escenas.map((e) => [e.nombre, e.desde, e.hasta]), [["Finisterre", 3, 5], ["Vilán", 5, 7]]);
  assert.equal(g.escenas[0].texto, "1 destello cada 5 s");
  assert.ok(g.escenas.every((e) => e.rotuloDesde > e.desde && e.rotuloDesde < e.hasta - 1), "el nombre sale tras el primer destello");
  assert.deepEqual(g.baile, { desde: 7, hasta: 14.5 }, "con 2 destacados el baile empieza antes");
  assert.match(g.respuesta, /^4 luces, cada una a su ritmo$/);
  assert.match(g.respuestaSub, /^Esta noche, /);
  assert.equal(g.portadaMs, 2600, "portada con el título a la vista");
  assert.deepEqual(g.datos.destacados.map((d) => d.nombre), ["Vilán", "Finisterre"], "el texto, por alcance (como en el Issue)");
  assert.ok(g.luna.iluminacion >= 0 && g.luna.iluminacion <= 100);
  // Título elegido por Mikel el 17/12 (Issue #873) y cierre de 2 s (16,5 s).
  assert.equal(g.pregunta, "Así bailan los faros de la Costa\u00a0da\u00a0Morte");
  assert.equal(g.subtitulo, "¿Sabrías reconocerlos de noche?");
  assert.equal(g.cierreSegundos, 2);
  assert.equal(faros.titulo(zona("algarve")).titulo, "Así bailan los faros del Algarve");
  assert.equal(faros.titulo(zona("cantabria")).titulo, "Así bailan los faros de Cantabria");
  assert.equal(faros.titulo({ id: "x", idioma: "en", lugar: "Cook Strait" }).subtitulo, "Could you tell them apart at night?");
  const t = faros.pie(g, z, c, PIE);
  assert.equal(t.split("\n")[0], "Así bailan los faros de la Costa da Morte 💡");
  assert.match(t, /© OpenStreetMap contributors \(ODbL\)/);
  assert.match(t, /para navegar, la carta náutica/);
  // La luna es la de la noche de publicación, no la del día en que se genera
  // (Issue #873: generado para el 17/12 y movido al viernes 18/12 18:30).
  const pub = faros.guion(c, z, { publicacion: new Date("2026-12-18T17:30:00Z") });
  assert.equal(pub.fecha, "2026-12-18");
  assert.equal(pub.datos.luna.iluminacion, faros.lunaDe("2026-12-18", "Europe/Madrid", z.centro[1], z.centro[0]).iluminacion);
  assert.notEqual(pub.datos.luna.iluminacion, faros.lunaDe("2026-12-17", "Europe/Madrid", z.centro[1], z.centro[0]).iluminacion);
});

test("faros: grupo de destellos apretado en el hueco de 2 s y destacados por zona", () => {
  // Torinana, Fl(2+1) 15 s: se sigue leyendo 2 y 1 (el descanso es el último 6,1 s).
  const tor = faros.ritmo({ character: "Fl", group: "2+1", period: "15", sequence: "0.2+(2.2),0.2+(6.1),0.2+(6.1)" });
  const g = faros.grupoCorto(tor.fases);
  assert.equal(g.fuera, 0);
  assert.deepEqual(g.fases.map(([e]) => e), [1, 0, 1, 0, 1]);
  assert.ok(g.fases[1][1] < g.fases[3][1], "2 juntos y luego 1");
  const dur = g.fases.reduce((s, [, d]) => s + d, 0);
  assert.ok(dur <= 1.61 && g.fases.filter(([e]) => e).every(([, d]) => d >= 0.25));
  assert.deepEqual(faros.grupoCorto([[1, 0.3], [0, 4.7]]).fases, [[1, 0.3]], "Finisterre: un destello tal cual");
  const oc = faros.grupoCorto(faros.ritmo({ character: "Oc", group: "3", period: "16" }).fases);
  assert.equal(oc.fuera, 1, "ocultaciones: fuera del grupo, encendida");
  assert.equal(faros.rotulo("un destello cada 5 s"), "1 destello cada 5 s");
  const luces = ["A", "B", "C", "D", "E"].map((n, i) => ({ id: `w/${i}`, tipo: "light_major", nombre: `Cabo ${n}`, period: "10", range: String(10 + i), r: { texto: { es: "x" } } }));
  assert.deepEqual(faros.destacadosDe(luces, "algarve").video.map((l) => l.nombre), ["Cabo E", "Cabo D", "Cabo C", "Cabo B"], "sin lista: los 4 de más alcance");
});

test("faros: portada en los 3 primeros segundos con más faros encendidos", () => {
  assert.ok(Math.abs(faros.desfase({ id: "abc", periodo: 10 }) - 5.78) < 1e-9, "mismo desfase que zlib.crc32 de render.py");
  const fl = { fases: [[1, 2], [0, 3]], periodo: 5, mayor: true };
  // Desfase 0,66 s: encendido de 0 a 1,34 s y apagado de 1,4 a 4,3 s.
  const d = faros.desfase({ id: "way/1", periodo: 5 });
  const ms = faros.portadaMs([{ ...fl, id: "way/1" }]);
  assert.ok(ms >= 200 && ms <= 2900);
  assert.ok(faros.encendida(fl, ms / 1000, d) && ms <= 1300);
});

test("aprendizaje: un borrador descartado a mano puntúa muy mal y no se repite pronto", async () => {
  const { resumir, marcarRechazos, rechazadoReciente, RECHAZO } = await import("../scripts/marketing/reels-datos/aprendizaje.mjs");
  const registro = [
    { campana: "20261218-reel-datos-frentes-asturias", formato: "frentes", zona: "asturias", idioma: "es", mercado: "es", issue: 874 },
    { campana: "20261217-reel-datos-faros-costa-da-morte", formato: "faros", zona: "costa-da-morte", idioma: "es", mercado: "es", issue: 873 },
  ];
  const n = marcarRechazos(registro, [
    { number: 874, state: "closed", state_reason: "not_planned", closed_at: "2026-12-13T17:30:00Z" },
    { number: 873, state: "open", state_reason: null },
  ]);
  assert.equal(n, 1);
  assert.ok(registro[0].rechazada && !registro[1].rechazada);
  const r = resumir([], registro.filter((p) => p.rechazada));
  assert.equal(r.formatos.frentes.media, RECHAZO);
  assert.ok(r.combos["frentes|asturias|es"].puntuacion < -1);
  assert.ok(rechazadoReciente(registro, "frentes", "asturias", "2026-12-20"));
  assert.ok(!rechazadoReciente(registro, "frentes", "asturias", "2027-03-01"), "pasados 60 días vuelve a poder salir");
  const e = elegir({ formatos: FORMATOS, zonas: ZONAS.zonas, mercado: "es", resumen: r, historial: registro, aleatorio: () => 0.1, hoy: "2026-12-20" });
  assert.ok(e.candidatos.every((c) => !(c.formato === "frentes" && c.zona === "asturias")));
  assert.ok(e.candidatos.findIndex((c) => c.formato === "frentes") > e.candidatos.findIndex((c) => c.formato === "sst"), "frentes baja en la lista");
  // Tres descartes de un formato lo vetan, como tres reels malos.
  const tres = ["a", "b", "c"].map((x) => ({ campana: x, formato: "frentes", zona: x, rechazada: true }));
  assert.deepEqual(resumir([], tres).vetados, ["frentes"]);
});
