// Tablón de señales entre los algoritmos del comité (2027-01-02):
// scripts/senales/logica.mjs y tablon.mjs. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  spotDePagina, variableDe, prioridadPrecision, fiabilidadPorZona, boyasDeMd, camarasDeMd, variablesDiario, costesPorFamilia,
  problemasPrivacidad, construirTablon, vigente, ajusteReels, pesoCamaras, zonasDePunto, senal, AJUSTE_REELS,
} from "../scripts/senales/logica.mjs";
import { elegir } from "../scripts/marketing/reels-datos/aprendizaje.mjs";
import { etiquetarCamaras } from "../scripts/aprendizaje/senales.mjs";

const fx = (f) => readFileSync(new URL(`./fixtures/tablon/${f}`, import.meta.url), "utf8");
const ZONAS = JSON.parse(fx("zonas.json")).zonas;
const SPOTS = [
  { slug: "zarautz", lat: 43.29, lon: -2.17, pais: "es" },
  { slug: "malaga", lat: 36.72, lon: -4.42, pais: "es" },
  { slug: "nz-kawakawa-bay", lat: -36.95, lon: 175.17, pais: "nz", zona: "Auckland" },
];
const CAMARAS = { hondarribia: { spot: "hondarribia", lat: 43.37, lon: -1.8 }, orio: { spot: "orio", lat: 43.28, lon: -2.13 }, zarautz: { spot: "zarautz", lat: 43.29, lon: -2.17 } };
const BOYAS = [{ codigo: 1101, nombre: "Pasaia II", lat: 43.36, lon: -1.89 }, { codigo: 1514, nombre: "Málaga", lat: 36.69, lon: -4.42 }];

test("páginas y variables de Search Console", () => {
  assert.equal(spotDePagina("/en/tides/nz-kawakawa-bay"), "nz-kawakawa-bay");
  assert.equal(spotDePagina("/spots/zarautz"), "zarautz");
  assert.equal(spotDePagina("/pt/mareas/malaga?x=1"), "malaga");
  assert.equal(spotDePagina("/en/tides/region/auckland"), null);
  assert.equal(spotDePagina("/especies/lubina"), null);
  assert.equal(variableDe("best fishing times kawakawa", "/en/tides/x"), "momento_pesca");
  assert.equal(variableDe("high tide kawakawa bay", "/"), "mareas");
  assert.equal(variableDe("karitane", "/en/tides/nz-karitane"), "mareas");
  assert.equal(variableDe("olas zarautz", "/spots/zarautz"), "olas");
  assert.equal(variableDe("lubina", "/especies/lubina"), "especies");
  assert.equal(variableDe("costaviva", "/"), "otras");
});

test("zonas: franja o, sin ella, círculo alrededor del centro", () => {
  assert.deepEqual(zonasDePunto(-2.17, 43.29, ZONAS), ["euskadi"]);
  assert.deepEqual(zonasDePunto(175.17, -36.95, ZONAS), ["nz-hauraki"]);
  assert.deepEqual(zonasDePunto(169.7, -46.4, ZONAS), []);
});

test("prioridad de precisión: Search Console + reels, sin consultas literales", () => {
  const gsc = { consultas: [
    { query: "tides kawakawa bay", pagina: "/en/tides/nz-kawakawa-bay", clics: 4, impresiones: 600 },
    { query: "olas zarautz", pagina: "/spots/zarautz", clics: 1, impresiones: 300 },
    { query: "lubina", pagina: "/especies/lubina", clics: 0, impresiones: 100 },
  ] };
  const reels = { reels: [{ campana: "a", zona: "malaga", medidas: { alcance: 50 } }, { campana: "b", zona: "euskadi", medidas: { alcance: 150 } }, { campana: "c", zona: null, medidas: { alcance: 999 } }] };
  const p = prioridadPrecision({ gsc, reels, aprendizaje: { reels: [{ campana: "b", puntuacion: 0.5, alcance72: 150 }] }, spots: SPOTS, zonas: ZONAS, camaras: CAMARAS });
  assert.equal(p.spots[0].spot, "nz-kawakawa-bay");
  assert.equal(p.spots[0].gsc_pct, 66.7);
  assert.equal(p.spots.find((s) => s.spot === "zarautz").camara, "zarautz");
  // 0,7 × 600/900 + 0,3 × 0 = 0,467; euskadi 0,7 × 300/900 + 0,3 × 150/200 = 0,458.
  assert.deepEqual(p.zonas.map((z) => z.zona), ["nz-hauraki", "euskadi", "malaga"]);
  assert.equal(p.zonas[0].puntuacion, 0.467);
  assert.equal(p.zonas.find((z) => z.zona === "euskadi").reels_puntuacion_media, 0.5);
  assert.equal(p.variables[0].valor, "mareas");
  // zarautz: su spot pesa 33,3/66,7 = 0,5; su zona, 0,458/0,467 = 0,981 → la mayor.
  assert.equal(p.camaras.zarautz, 0.981);
  assert.equal(p.camaras.hondarribia, 0.981);
  assert.ok(!JSON.stringify(p).includes("kawakawa bay"), "nunca el texto de la búsqueda");
  // Sin reels: solo Search Console. Sin nada: listas vacías, sin romper.
  assert.deepEqual(prioridadPrecision({ gsc, spots: SPOTS, zonas: ZONAS }).cobertura.pesos, { gsc: 1, reels: 0 });
  assert.deepEqual(prioridadPrecision({ spots: SPOTS, zonas: ZONAS }).zonas, []);
  // aprendizaje-reels.json de otro robot: se lee si se entiende, si no solo se avisa.
  assert.equal(prioridadPrecision({ gsc, spots: SPOTS, zonas: ZONAS, extra: { zonas: { euskadi: { puntuacion: 1.2 } } } }).zonas.find((z) => z.zona === "euskadi").aprendizaje_reels, 1.2);
  assert.match(prioridadPrecision({ gsc, spots: SPOTS, zonas: ZONAS, extra: { raro: 1 } }).aprendizaje_reels, /no reconocido/);
});

test("fiabilidad por zona: benchmarks, mínimo de medidas y lo que enseña la app", () => {
  assert.deepEqual(boyasDeMd(fx("agua.md")).map((b) => [b.codigo, b.fiab, b.fiab_tradicional]), [[1101, 90, 80], [1514, 57, 10], [9999, 10, 10]]);
  const c = camarasDeMd(fx("ola.md"));
  assert.deepEqual(c.camaras.map((x) => [x.camara, x.fiab]), [["hondarribia", 98], ["orio", 75]]);
  assert.equal(c.todo, 83);
  assert.equal(c.sin_camara, 75);
  const f = fiabilidadPorZona({ modulos: { ola: { md: fx("ola.md") }, agua: { md: fx("agua.md") } }, boyas: BOYAS, camaras: CAMARAS, zonas: ZONAS });
  const eus = f.zonas.find((z) => z.zona === "euskadi");
  assert.deepEqual(eus.modulos.ola.estaciones, ["hondarribia"], "orio tiene 4 fotos: no cuenta");
  // El agua aún no está en la app: cuenta lo que da IBI tal cual (80), no la corrección (90).
  assert.equal(eus.modulos.agua.en_app, false);
  assert.equal(eus.modulos.agua.fiab_app, 80);
  assert.equal(eus.fiabilidad, 89);
  assert.equal(eus.estado, "promocionable");
  assert.equal(f.zonas.find((z) => z.zona === "malaga").estado, "evitar");
  assert.equal(f.zonas.find((z) => z.zona === "nz-hauraki").estado, "sin_medida");
  assert.deepEqual(f.promocionables, ["euskadi"]);
  assert.deepEqual(f.evitar, ["malaga"]);
  assert.equal(f.globales.agua.sin_medida_pct, 56);
  assert.equal(f.globales.ola.fecha, "2027-01-01");
  // Sin benchmarks: todo sin medida.
  assert.ok(fiabilidadPorZona({ zonas: ZONAS }).zonas.every((z) => z.estado === "sin_medida"));
});

test("diario: solo porcentajes, ni recuentos ni personas", () => {
  const v = variablesDiario({ grupos: [
    { variable: "luna", valor: "Llena", picadas: 3, capturas: 1, personas: 3 },
    { variable: "luna", valor: "Nueva", picadas: 1, capturas: 0, personas: 4 },
  ] });
  assert.deepEqual(v, [{ variable: "luna", valores: [{ valor: "Llena", pct: 80 }, { valor: "Nueva", pct: 20 }] }]);
  assert.ok(!/personas|picadas|capturas/.test(JSON.stringify(v)));
  assert.deepEqual(variablesDiario(null), []);
});

test("costes: minutos por familia del mapa de robots", () => {
  const c = costesPorFamilia({ nodos: [
    { dueno: "CAD", familia: "Cámaras", minutos_30d: 30, ejecuciones_30d: 10 },
    { dueno: "CAD", familia: "Cámaras", minutos_30d: 10, ejecuciones_30d: 5 },
    { dueno: "CBD", familia: "SEO", minutos_30d: 10 },
    { dueno: "CTO", familia: "Pruebas" },
  ] });
  assert.equal(c.minutos_30d, 50);
  assert.equal(c.workflows_medidos, 3);
  assert.deepEqual(c.familias.map((f) => [f.familia, f.minutos_30d, f.pct]), [["Cámaras", 40, 80], ["SEO", 10, 20]]);
  assert.equal(costesPorFamilia({ nodos: [{ familia: "x" }] }), null, "mapa sin minutos = sin señal");
});

test("caducidad: una señal vieja no empuja a nadie", () => {
  const s = senal({ tipo: "promocionables", fuente: "x", fecha: "2027-01-01T10:00:00Z", valores: { promocionables: ["euskadi"], evitar: ["malaga"] } });
  assert.equal(s.caduca, "2027-01-15");
  assert.ok(vigente(s, "2027-01-15"));
  assert.ok(!vigente(s, "2027-01-16"));
  assert.ok(!vigente({ ...s, caduca: null }, "2027-01-02"));
  const t = { senales: { promocionables: s } };
  assert.deepEqual(ajusteReels(t, "2027-01-10"), { euskadi: AJUSTE_REELS.promocionable, malaga: AJUSTE_REELS.evitar });
  assert.deepEqual(ajusteReels(t, "2027-02-01"), {});
  assert.deepEqual(ajusteReels(null, "2027-01-10"), {});
  assert.deepEqual(pesoCamaras({ caduca: "2027-01-12", camaras: { a: 1 } }, "2027-01-12"), { a: 1 });
  assert.deepEqual(pesoCamaras({ caduca: "2027-01-12", camaras: { a: 1 } }, "2027-01-13"), {});
});

test("guarda de privacidad: emails, ids y recuentos de personas no entran", () => {
  assert.deepEqual(problemasPrivacidad({ a: [{ zona: "euskadi", pct: 12.5, fecha: "2027-01-01T10:00:00Z", estaciones: ["1101 Pasaia II"] }] }), []);
  const malos = [
    { nota: "escribe a alguien@ejemplo.com" },
    { x: "8d3c1e2a-1b2c-4d5e-8f90-123456789abc" },
    { personas: 3 },
    { usuarios_activos: 12 },
    { postId: "18187680766365125" },
    { valor: 18187680766365125 },
    { user_id: "x" },
  ];
  for (const m of malos) assert.ok(problemasPrivacidad(m).length, JSON.stringify(m));
  assert.throws(() => construirTablon({ hoy: "2027-01-02", fuentes: { diario: { fuente: "x", fecha: "2027-01-01", valores: [{ personas: 4 }] } } }), /privacidad/);
});

test("tablón: esquema versionado; las fuentes que faltan se toleran", () => {
  const t = construirTablon({ hoy: "2027-01-02", fuentes: {} });
  assert.equal(t.version, 1);
  assert.deepEqual(Object.keys(t.senales), ["diario_variables"]);
  assert.equal(t.senales.diario_variables.valores, null);
  assert.match(t.senales.diario_variables.nota, /comun/);
  // El CLI sobre un directorio vacío: escribe el tablón sin las señales que no tienen fuente.
  const raiz = mkdtempSync(join(tmpdir(), "tablon-"));
  const salida = join(raiz, "salida");
  execFileSync("node", [new URL("../scripts/senales/tablon.mjs", import.meta.url).pathname, "--raiz", raiz, "--hoy", "2027-01-04", "--salida", salida], { encoding: "utf8" });
  const j = JSON.parse(readFileSync(join(salida, "tablon.json"), "utf8"));
  assert.deepEqual(Object.keys(j.senales), ["diario_variables"]);
  assert.ok(!existsSync(join(salida, "prioridad-precision.json")));
  assert.match(readFileSync(join(salida, "TABLON.md"), "utf8"), /Sin señal esta semana/);
});

test("el tablón del repo: esquema y privacidad", () => {
  const url = new URL("../datos-robots/senales/tablon.json", import.meta.url);
  if (!existsSync(url)) return;
  const t = JSON.parse(readFileSync(url, "utf8"));
  assert.equal(t.version, 1);
  for (const [k, s] of Object.entries(t.senales)) {
    assert.ok(s.fuente && "fecha" in s && "caduca" in s && "valores" in s, `${k}: fuente, fecha, caduca y valores`);
    assert.ok(["CBD", "CAD", "CFO", "Vicepresidente", "todos"].includes(s.de) && s.para, `${k}: de y para`);
  }
  assert.deepEqual(problemasPrivacidad(t), []);
  const p = new URL("../datos-robots/senales/prioridad-precision.json", import.meta.url);
  if (existsSync(p)) assert.deepEqual(problemasPrivacidad(JSON.parse(readFileSync(p, "utf8"))), []);
});

test("consumidor 1: el elector de reels prefiere las promocionables sin perder la exploración", () => {
  const formatos = [{ id: "sst", zonas: () => true }];
  const zonas = [{ id: "a", mercado: "es", idioma: "es" }, { id: "b", mercado: "es", idioma: "es" }, { id: "c", mercado: "es", idioma: "es" }];
  const sin = elegir({ formatos, zonas, mercado: "es", aleatorio: () => 0.1 });
  assert.equal(sin.candidatos[0].zona, "a");
  const con = elegir({ formatos, zonas, mercado: "es", aleatorio: () => 0.1, ajusteZona: { b: 0.25, a: -0.25 } });
  assert.equal(con.modo, "explotar");
  assert.deepEqual(con.candidatos.map((c) => c.zona), ["b", "c", "a"]);
  assert.equal(con.candidatos[0].tablon, 0.25);
  // Explorar sigue por novedad: «a» (menos probada) sale aunque el tablón la baje.
  const hist = [{ zona: "b", formato: "sst" }, { zona: "c", formato: "sst" }, { zona: "b", formato: "sst" }];
  const exp = elegir({ formatos, zonas, mercado: "es", historial: hist, aleatorio: () => 0.9, ajusteZona: { a: -0.25 } });
  assert.equal(exp.modo, "explorar");
  assert.equal(exp.candidatos[0].zona, "a");
  // A mano (zona o formato forzados), el tablón no cuenta.
  const mano = elegir({ formatos, zonas, mercado: "es", aleatorio: () => 0.1, forzar: { formato: "sst" }, ajusteZona: { b: 0.25 } });
  assert.ok(mano.candidatos.every((c) => !c.tablon));
});

test("consumidor 2: qué cámara etiquetar primero, solo ordena", () => {
  const f = "2027-01-01T10:00:00Z";
  const lineas = [{ camara: "x", encuadre: "p", fecha: f, estado: "ok", espuma: 0.5 }, { camara: "y", encuadre: "p", fecha: f, estado: "ok", espuma: 0.5 }];
  const sin = etiquetarCamaras(lineas, { calibracion: {} });
  const con = etiquetarCamaras(lineas, { calibracion: {} }, { prioridad: { y: 1 } });
  assert.equal(sin[0].camara, "x");
  assert.equal(con[0].camara, "y");
  assert.deepEqual(con.map((c) => c.ganancia), sin.map((c) => c.ganancia), "la ganancia no cambia");
});
