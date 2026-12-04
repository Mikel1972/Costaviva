// Exportación anónima de la matriz (scripts/aprendizaje/matriz-exportar.mjs).
// El repo es PÚBLICO: nada de usuarios, lugares ni fechas. Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as X from "../scripts/aprendizaje/matriz-exportar.mjs";

const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const DUENO = UUID(1);
const PROPIOS = new Set([DUENO]);
function fila(i, o = {}) {
  return {
    tipo: o.tipo || "captura", user_id: o.user ?? DUENO, fecha: "2026-11-20", hora_local: "22:47", region: "cantabrico", modalidad: "costa", spot_serie: "bakio",
    especie: o.tipo === "nada" ? null : o.especie || "calamar", cantidad: o.cantidad ?? 1, objetivo_origen: o.origen || "declarado",
    datos: {
      objetivo: { especies: o.objetivo || ["calamar"], origen: o.origen || "declarado", lo_que_salga: false },
      momento: { ola_m: 1.13 + i / 100, viento_kmh: 12.4, presion_hpa: 1031.3, agua_c: 15.46, astro: { sol_momento: "noche", luna_fraccion: 0.31, coeficiente: 74 }, marea: { tendencia: "subiendo", horas_a_pleamar: 2 } },
      antes: { "5d": { ola_max: 2.4 } }, fase: { mes: 11, talla_cm: 23, horas_luz: 9.4 }, indices: { calamar: { p: 61 }, lubina: { p: 48 } },
      que: { tecnica: "Eging" },
    },
  };
}

test("fila anónima: sin usuario, ni fecha, ni hora, ni spot; redondeada", () => {
  const a = X.anonimizarFila(fila(0, { cantidad: 25 }));
  const txt = JSON.stringify(a);
  assert.doesNotMatch(txt, /2026-11-20|22:47|bakio|0000-4000/);
  assert.equal(a.franja, "21-24");
  assert.equal(a.mes, 11);
  assert.equal(a.estacion, "otoño");
  assert.equal(a.cantidad, 10, "cantidad topada");
  assert.equal(a.v.ola, 1.25);
  assert.equal(a.v.viento, 10);
  assert.equal(a.v.presion, 1032);
  assert.equal(a.v.agua, 15.5);
  assert.equal(a.talla_cm, 25);
  assert.equal(a.indices.calamar, 60);
  assert.equal(a.c.sol, "noche");
});

test("filas de otros usuarios solo con 5 personas o más; las del dueño sí", () => {
  const filas = [fila(0), fila(1), ...[2, 3, 4].map((n) => fila(n, { user: UUID(n) }))];
  const r = X.filasPublicables(filas, PROPIOS);
  assert.equal(r.sale.length, 2);
  assert.equal(r.retenidas, 3);
  const muchas = [fila(0), ...[2, 3, 4, 5, 6].map((n) => fila(n, { user: UUID(n) }))];
  assert.equal(X.filasPublicables(muchas, PROPIOS).sale.length, 6);
  assert.equal(X.filasPublicables(filas, PROPIOS, { publicarDueno: false }).sale.length, 0);
});

test("el orden no delata el tiempo y comprobarPublicable no ve nada personal", () => {
  const filas = [0, 1, 2, 3].map((i) => fila(i));
  const a = X.exportar(filas, PROPIOS, { hoy: "2026-12-06" });
  const b = X.exportar([...filas].reverse(), PROPIOS, { hoy: "2026-12-06" });
  assert.deepEqual(a.filas, b.filas);
  assert.doesNotMatch(JSON.stringify(a), /0000-4000|bakio|2026-11-20/);
});

test("análisis sin IA: con captura frente a esfuerzo sin captura (sin los desconocidos) y frente a todas las horas", () => {
  const filas = [
    fila(0), fila(1),
    fila(2, { tipo: "nada" }), fila(3, { tipo: "nada" }),
    fila(4, { tipo: "nada", origen: "desconocido", objetivo: [] }),
    fila(5, { tipo: "nada", objetivo: ["lubina"] }),
    fila(6, { especie: "lubina", objetivo: ["lubina", "calamar"] }),
  ];
  filas[2].datos.momento.ola_m = 2.5; filas[3].datos.momento.ola_m = 2.7;
  const base = new Map([["calamar|todo", { ola: [0.5, 1, 1.5, 2, 3] }]]);
  const r = X.analisisSinIA(filas, PROPIOS, { lineaBase: base });
  const g = r.find((x) => x.especie === "calamar" && x.estacion === "todo el año");
  assert.equal(g.n_con_captura, 2);
  assert.equal(g.n_esfuerzo_sin_captura, 3, "dos salidas sin nada + la captura de lubina buscando también calamar");
  assert.equal(g.n_sin_saber_que_se_buscaba, 1, "el desconocido no cuenta como intento fallido");
  assert.ok(g.variables.ola.con_captura.mediana < g.variables.ola.esfuerzo_sin_captura.mediana);
  assert.equal(g.variables.ola.todas_las_horas.mediana, 1.5);
  assert.ok(r.find((x) => x.especie === "calamar" && x.estacion === "otoño"));
});

test("agregados de otros usuarios: solo con 3 personas o más", () => {
  const filas = [fila(0, { user: UUID(7) }), fila(1, { user: UUID(8) })];
  const r = X.analisisSinIA(filas, PROPIOS);
  assert.equal(r[0].oculto, true);
});

test("línea base: todas las horas de los mismos spots y meses", () => {
  const serie = [{ ola: 1, tempAgua: 15 }, { ola: 2, tempAgua: 16 }];
  const lb = X.lineaBaseDe([fila(0)], new Map([["bakio|11", [serie, serie]]]));
  assert.deepEqual(lb.get("calamar|todo").ola, [1, 2, 1, 2]);
  assert.deepEqual(lb.get("calamar|otoño").agua, [15, 16, 15, 16]);
});

test("rutina e hipótesis: sin API de pago, mínimos de evidencia del aprendizaje", () => {
  const rutina = readFileSync(new URL("../rutinas/matriz-semanal.md", import.meta.url), "utf8");
  for (const s of ["aprendizaje/matriz-anonima.json", "aprendizaje/hipotesis-matriz.json", "aprendizaje/propuestas.json", "requiere_si", "desconocido", "robot/aprendizaje-matriz-"]) assert.ok(rutina.includes(s), s);
  const h = JSON.parse(readFileSync(new URL("../aprendizaje/hipotesis-matriz.json", import.meta.url), "utf8"));
  assert.ok(Array.isArray(h.hipotesis));
  const cfg = JSON.parse(readFileSync(new URL("../aprendizaje/config.json", import.meta.url), "utf8"));
  assert.equal(cfg.matriz.hipotesis.min_momentos, cfg.ajuste.min_casos_total);
  assert.equal(cfg.matriz.hipotesis.min_personas, cfg.ajuste.min_usuarios_unidad);
  const yml = readFileSync(new URL("../.github/workflows/matriz-momentos.yml", import.meta.url), "utf8");
  assert.match(yml, /matriz-exportar\.mjs/);
  assert.doesNotMatch(yml, /ANTHROPIC|claude -p/);
});
