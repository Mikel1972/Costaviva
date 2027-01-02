// «Qué reels funcionan» (2027-01-02, CBD; Mikel lo aprobó el 2/1/2027):
// scripts/marketing/reels-datos/efectos.mjs y su empujón en aprendizaje.mjs.
// Datos inventados y deterministas: sin red ni Issues de verdad.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  piezasPorIssue, unir, rasgos, medida, ajustar, aprenderEfectos, priorRobot, recomendar,
  markdown, lineaSemanal, EXPLORAR, TOPE_ROBOT, N_MIN,
} from "../scripts/marketing/reels-datos/efectos.mjs";
import { extraerPieza, incrustarPieza } from "../scripts/marketing/pieza-issue.mjs";
import { elegir, empujon, preferenciasGancho } from "../scripts/marketing/reels-datos/aprendizaje.mjs";

const T0 = Date.parse("2026-12-01T10:00:00Z");

// Pseudoaleatorio con semilla (mulberry32) para el ruido de los datos de prueba.
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// n reels: formato «bueno» hace ×4 las vistas de «malo»; el gancho no hace nada.
function datos(n = 40, { efecto = 2, ruido = 0.3, semilla = 7 } = {}) {
  const r = azar(semilla);
  const reels = [], issues = [];
  for (let i = 0; i < n; i++) {
    const formato = i % 2 ? "bueno" : "malo";
    const gancho = i % 3 ? "pregunta" : "dato";
    const vistas = Math.round(2 ** (8 + (formato === "bueno" ? efecto / 2 : -efecto / 2) + ruido * (r() - 0.5) * 2));
    const campana = `2026120${i}-reel-prueba-${i}`;
    reels.push({
      campana, issueNumber: String(100 + i), publicadoEn: new Date(T0 + i * 3600e3).toISOString(), edadHoras: 100, mercado: "es",
      publicacion: { diaTexto: ["lun", "mar"][i % 2 === 0 ? (i >> 1) % 2 : 0], banda: "tarde" },
      hitos: { h72: { reproducciones: vistas, alcance: vistas, guardados: Math.round(vistas / 100), compartidos: Math.round(vistas / 80) } },
    });
    issues.push({ number: 100 + i, body: `Borrador\n\n${incrustarPieza({ campana, formato, gancho, zona: "cantabria", duracionS: 24, portadaMs: 500, captionInstagram: "¿Qué hay bajo el mar? 🌊\nMás", clip: { personaIdentificable: false } })}` });
  }
  return { reels, issues };
}

test("unión: por issueNumber y, si falta, por campana; los rasgos salen del PIEZA", () => {
  const issues = [
    { number: 1, body: incrustarPieza({ campana: "a", formato: "vacia", gancho: "vaciar", zona: "euskadi", duracionS: 24, portadaMs: 500, captionInstagram: "En Mutriku, 10 m a 260 m 🌊\nx", clip: { personaIdentificable: false } }) },
    { number: 2, body: incrustarPieza({ campana: "b", formato: "especie", zona: "nz" }) },
    { number: 3, body: "sin pieza" },
  ];
  const p = piezasPorIssue(issues, extraerPieza);
  const u = unir([{ campana: "a", issueNumber: "1" }, { campana: "b" }, { campana: "c", formato: "archivo" }], p);
  assert.equal(u[0].p.formato, "vacia");
  assert.equal(u[1].p.formato, "especie", "sin issueNumber, por campana");
  assert.equal(u[2].p, null);
  const ra = rasgos(u[0]);
  assert.deepEqual([ra.formato, ra.gancho, ra.zona, ra.duracion, ra.cifra, ra.pregunta, ra.portada, ra.persona], ["vacia", "vaciar", "euskadi", "20-27 s", "sí", "no", "elegida", "sin persona"]);
  assert.equal(rasgos(u[1]).zona, null, "«nz» en zona es el mercado, no un tema");
  assert.equal(rasgos(u[2]).formato, "archivo", "sin PIEZA, el formato de las métricas");
});

test("medida comparable: 72-120 h; los jóvenes esperan; borrado sin h72 fuera; ceros sin −∞", () => {
  assert.equal(medida({ edadHoras: 30, medidas: { reproducciones: 900 } }), null);
  assert.equal(medida({ borrado: true, edadHoras: 200, medidas: { reproducciones: 9 } }), null);
  const m = medida({ edadHoras: 200, medidas: { reproducciones: 1014, alcance: 950, guardados: 0, compartidos: 0 } });
  assert.equal(m.vistas, 10);
  assert.ok(Number.isFinite(m.guardados) && Number.isFinite(m.compartidos));
  assert.equal(medida({ edadHoras: 200, hitos: { h72: { reproducciones: 54 } }, medidas: { reproducciones: 9999 } }).vistas, Math.log2(64), "manda h72");
});

test("encogimiento: el efecto real se recupera pero más pequeño; con 1 reel casi nada", () => {
  const { reels, issues } = datos(40);
  const ap = aprenderEfectos(reels, piezasPorIssue(issues, extraerPieza), { ahora: "2027-01-04T05:20:00Z" });
  const v = ap.modelos.vistas.efectos;
  const bueno = v.find((e) => e.valor === "bueno"), malo = v.find((e) => e.valor === "malo");
  const dif = bueno.efecto - malo.efecto;
  assert.ok(dif > 1.5 && dif <= 2.05, `diferencia encogida hacia 0 pero cerca de 2: ${dif}`);
  assert.equal(bueno.claro, true);
  assert.equal(malo.claro, true);
  assert.ok(bueno.intervalo95[0] > 0 && malo.intervalo95[1] < 0);
  // Un formato con un solo reel: encogido casi a 0 y nunca «claro».
  const uno = datos(41);
  uno.issues[40].body = incrustarPieza({ campana: uno.reels[40].campana, formato: "raro" });
  uno.reels[40].hitos.h72.reproducciones = 2 ** 12;
  const ap1 = aprenderEfectos(uno.reels, piezasPorIssue(uno.issues, extraerPieza));
  const raro = ap1.modelos.vistas.efectos.find((e) => e.valor === "raro");
  assert.equal(raro.n, 1);
  assert.equal(raro.claro, false);
  assert.ok(raro.efecto < 4 * 0.75, `encogido: ${raro.efecto}`);
});

test("significación: sin efecto real (solo ruido), nada sale «claro» y el gancho queda marcado como no claro", () => {
  const { reels, issues } = datos(40, { efecto: 0, ruido: 1 });
  const ap = aprenderEfectos(reels, piezasPorIssue(issues, extraerPieza));
  const vistas = ap.claros.filter((e) => e.salida === "vistas");
  assert.deepEqual(vistas, []);
  const g = ap.modelos.vistas.efectos.find((e) => e.rasgo === "gancho");
  assert.equal(g.claro, false);
  assert.ok(g.intervalo95[0] < 0 && g.intervalo95[1] > 0);
  assert.ok(ap.no_claros > 0);
  assert.equal(N_MIN, 3);
});

test("la tendencia semanal y el mercado no se encogen ni cuentan como hallazgo", () => {
  const { reels, issues } = datos(30);
  // La cuenta crece: cada reel, un 5 % más.
  reels.forEach((r, i) => { r.hitos.h72.reproducciones = Math.round(r.hitos.h72.reproducciones * 1.05 ** i); r.publicadoEn = new Date(T0 + i * 86400e3).toISOString(); });
  const ap = aprenderEfectos(reels, piezasPorIssue(issues, extraerPieza));
  const t = ap.tendencia.vistas;
  assert.equal(t.tipo, "tendencia");
  assert.ok(Math.abs(t.efecto - 7 * Math.log2(1.05)) < 0.1, `≈ ${7 * Math.log2(1.05)} por semana: ${t.efecto}`);
  assert.ok(ap.claros.every((e) => e.tipo === "rasgo"));
});

test("exploración ~20 % y formatos poco probados; recomendaciones solo con n ≥ 2", () => {
  assert.equal(EXPLORAR, 0.2);
  const { reels, issues } = datos(41);
  issues[40].body = incrustarPieza({ campana: reels[40].campana, formato: "nuevo" });
  const ap = aprenderEfectos(reels, piezasPorIssue(issues, extraerPieza));
  const rec = ap.recomendacion;
  assert.equal(rec.explorar, 0.2);
  assert.equal(rec.explotar, 0.8);
  assert.deepEqual(rec.formatos_poco_probados, [{ formato: "nuevo", n: 1 }]);
  assert.equal(rec.mejores.formato[0].valor, "bueno");
  assert.ok(rec.mejores.formato.every((x) => x.n >= 2));
  assert.deepEqual(recomendar({}, []).formatos_poco_probados, []);
});

test("empujón para el robot: ½ del efecto, acotado, y nunca con pieza pedida a mano", () => {
  const p = priorRobot({ vistas: { efectos: [
    { tipo: "rasgo", rasgo: "formato", valor: "vacia", efecto: 3 },
    { tipo: "rasgo", rasgo: "formato", valor: "archivo", efecto: -0.4 },
    { tipo: "rasgo", rasgo: "zona", valor: "euskadi", efecto: 0.2 },
    { tipo: "rasgo", rasgo: "banda", valor: "tarde", efecto: 1 },
  ] } });
  assert.deepEqual(p, { formato: { vacia: TOPE_ROBOT, archivo: -0.2 }, zona: { euskadi: 0.1 }, gancho: {} });
  assert.equal(empujon(p, "vacia", "euskadi"), 0.5, "formato + zona, acotado a ±0,5");
  assert.equal(empujon(p, "archivo", "otra"), -0.2);
  assert.equal(empujon(p, "vacia", "euskadi", { formato: "vacia" }), 0, "a mano manda");
  assert.equal(empujon(null, "vacia", "euskadi"), 0);
  // Gancho: solo suma a los ganchos que el formato ya conoce.
  assert.deepEqual(preferenciasGancho({ ganchos: { "sst:cambio": { puntuacion: 0.3 } }, efectos: { gancho: { cambio: 0.1, otro: 0.4 } } }, "sst"), { cambio: 0.4 });
});

test("el robot: el empujón reordena lo que elige solo y no toca lo forzado", () => {
  const formatos = [{ id: "a", zonas: () => true }, { id: "b", zonas: () => true }];
  const zonas = [{ id: "z1", mercado: "es", idioma: "es" }];
  const base = { formatos, zonas, mercado: "es", aleatorio: () => 0.1 };
  assert.equal(elegir({ ...base, resumen: {} }).candidatos[0].formato, "a");
  const conE = elegir({ ...base, resumen: { efectos: { formato: { b: 0.3 } } } });
  assert.equal(conE.candidatos[0].formato, "b");
  assert.equal(conE.candidatos[0].valor, 0.3);
  const forzado = elegir({ ...base, resumen: { efectos: { formato: { b: 0.3 } } }, forzar: { formato: "a" } });
  assert.deepEqual(forzado.candidatos.map((c) => [c.formato, c.valor]), [["a", 0]]);
});

test("texto para personas y línea del lunes; ajustar con muy pocos reels no inventa", () => {
  const { reels, issues } = datos(20);
  const ap = aprenderEfectos(reels, piezasPorIssue(issues, extraerPieza), { ahora: "2027-01-04T05:20:00Z" });
  const md = markdown(ap);
  assert.match(md, /^# Aprendizaje de los reels/);
  assert.match(md, /Lo que está claro/);
  assert.match(md, /Lo que no está claro/);
  assert.match(md, /altas y visitas por reel/);
  assert.match(lineaSemanal(ap), /^Reels \(qué funciona, 20 reels\)/);
  assert.equal(lineaSemanal(null), "Reels (qué funciona): aún sin datos.");
  assert.deepEqual(ajustar([], "vistas").efectos, []);
});

test("privacidad: el fichero publicado no lleva altas, usuarios ni ingresos", () => {
  const ruta = new URL("../datos-robots/marketing/aprendizaje-reels.json", import.meta.url);
  if (!existsSync(ruta)) return;
  const texto = readFileSync(ruta, "utf8");
  assert.doesNotMatch(texto, /"(altas|usuarios|suscriptores|mrr|ingresos|email)[a-z_]*"\s*:/i);
  const ap = JSON.parse(texto);
  assert.ok(ap.modelos && ap.recomendacion && ap.prior_robot);
});
