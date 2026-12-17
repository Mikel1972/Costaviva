// «🌊 Vaciar el mar» en la vista 3D de la app (2026-12-17). Lógica pura.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paletaVaciado, colorRampa, colorFondoAlAire, isobatas, fondoDeMuestras, paradasHasta, siguienteParada, puntosMuestra, COLOR_FILO, TRANSPARENTE, FONDO_MINIMO_M, DURACION_VACIAR_MS } from "../assets/js/vista-3d-vaciar.js";
import { COLORES_PROFUNDIDAD, estilo3D, OPACIDAD_RELIEVE } from "../assets/js/vista-3d.js";
import { RAMPA } from "../assets/js/vacia-el-mar-calculo.js";

const paradas = (exp) => {
  assert.deepEqual(exp.slice(0, 3), ["interpolate", ["linear"], ["elevation"]]);
  const r = [];
  for (let i = 3; i < exp.length; i += 2) r.push([exp[i], exp[i + 1]]);
  return r;
};
const color = (exp, e) => {
  // Color de la parada más cercana por debajo o igual (suficiente para mirar tramos).
  const p = paradas(exp);
  let c = p[0][1];
  for (const [m, k] of p) if (m <= e) c = k;
  return c;
};

test("mar lleno: la paleta es exactamente la de siempre", () => {
  const normal = estilo3D().layers.find((l) => l.id === "profundidad").paint["color-relief-color"];
  assert.deepEqual(paletaVaciado(0, COLORES_PROFUNDIDAD), normal);
  assert.deepEqual(paletaVaciado(-0.4, COLORES_PROFUNDIDAD), normal);
});

for (const nivel of [-2, -5, -37, -150, -800, -2600, -4723]) {
  test(`mar a ${nivel} m: agua debajo, fondo al aire encima, filo en la orilla y tierra transparente`, () => {
    const exp = paletaVaciado(nivel, COLORES_PROFUNDIDAD);
    const p = paradas(exp);
    // Paradas en orden y separadas ≥ 0,5 m (MapLibre las empaqueta como alturas del DEM).
    for (let i = 1; i < p.length; i++) assert.ok(p[i][0] - p[i - 1][0] >= 0.5, `${p[i - 1][0]} → ${p[i][0]}`);
    assert.deepEqual(p.at(-1), [0, TRANSPARENTE], "en tierra, transparente");
    // Agua: el color de siempre según la columna de agua que queda.
    assert.equal(color(exp, nivel - 4000), COLORES_PROFUNDIDAD[0][1]);
    assert.equal(color(exp, nivel - 60), COLORES_PROFUNDIDAD.find(([m]) => m === -100)[1]);
    assert.ok(p.some(([m, c]) => m === nivel && c === COLOR_FILO), "filo ocre en el nivel");
    // Fondo al aire: colores de la rampa pública (o el filo, muy cerca de la orilla).
    const rampa = new Set([...RAMPA.map(([d]) => colorFondoAlAire(d)), ...isobatas(-nivel).map((d) => colorFondoAlAire(d, true))]);
    for (const [m, c] of p.filter(([m]) => m > nivel + 26 && m < 0 && RAMPA.some(([d]) => -d === m || (d === 0 && m === -0.5)))) assert.ok(rampa.has(c), `${m}: ${c} no es de la rampa`);
    for (const d of isobatas(-nivel)) assert.equal(color(exp, -d), colorFondoAlAire(d, true), `isóbata de ${d} m`);
    assert.ok(p.length <= 100, "pocas paradas: la textura de MapLibre es una fila");
  });
}

test("fondo al aire: la profundidad sale con el color de la página pública", () => {
  assert.equal(colorRampa(0), "#FFD75E");
  assert.equal(colorRampa(45).toUpperCase(), "#F2AE00");
  assert.equal(colorRampa(10000), RAMPA.at(-1)[1]);
  assert.match(colorRampa(600), /^#[0-9a-f]{6}$/);
  const exp = paletaVaciado(-1000, COLORES_PROFUNDIDAD);
  assert.equal(color(exp, -75), colorFondoAlAire(75), "a −75 m, con el mar a −1.000, la rampa pública");
  assert.deepEqual(isobatas(1000), [50, 100, 150, 200, 250, 500, 750]);
  assert.deepEqual(isobatas(30), []);
});

test("fondo de la vista: el más hondo de las muestras, o null si no hay mar", () => {
  assert.equal(fondoDeMuestras([120, 4, -15.2, -830.6, null, NaN]), -831);
  assert.equal(fondoDeMuestras([300, 12, 0, -1]), null);
  assert.equal(fondoDeMuestras([]), null);
  assert.ok(FONDO_MINIMO_M < 0);
});

test("reducir movimiento: paradas hasta el fondo y vuelta a empezar", () => {
  assert.deepEqual(paradasHasta(-120), [-10, -25, -50, -100, -120]);
  assert.deepEqual(paradasHasta(-4723).at(-1), -4723);
  assert.equal(siguienteParada(0, -120), -10);
  assert.equal(siguienteParada(-100, -120), -120);
  assert.equal(siguienteParada(-120, -120), -120);
});

test("muestras: rejilla casi hasta arriba de la pantalla (lo más alto puede ser cielo)", () => {
  const pts = puntosMuestra(390, 844);
  assert.equal(pts.length, 48);
  assert.ok(pts.every(([x, y]) => x > 0 && x < 390 && y > 844 * 0.08 && y < 844));
});

test("estilo: sombreado del fondo apagado hasta vaciar y opacidad normal exportada", () => {
  const e = estilo3D();
  const sombra = e.layers.find((l) => l.id === "sombra-fondo");
  assert.equal(sombra.source, "dem");
  assert.equal(sombra.layout.visibility, "none");
  const ids = e.layers.map((l) => l.id);
  assert.ok(ids.indexOf("profundidad") < ids.indexOf("sombra-fondo"));
  assert.deepEqual(e.layers.find((l) => l.id === "profundidad").paint["color-relief-opacity"], OPACIDAD_RELIEVE);
  assert.equal(DURACION_VACIAR_MS, 11000, "como el «▶ Vaciar» de /vacia-el-mar");
});

test("código: evento ver_vaciar_mar, sin on*= y sin Open-Meteo", () => {
  const src = readFileSync(new URL("../assets/js/vista-3d-vaciar.js", import.meta.url), "utf8");
  assert.match(src, /registrar\?\.\("ver_vaciar_mar"/);
  assert.doesNotMatch(src, /\son[a-z]+\s*=|innerHTML|open-meteo/i);
  const idx = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(idx, /registrar: registrarEvento/);
});
