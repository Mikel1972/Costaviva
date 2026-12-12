// «Vacía el mar» (2026-12-12, prototipo): cuentas puras, datos de cada zona
// coherentes con sus .bin, créditos y aviso de navegación, y la página
// registrada como pública (lista blanca, sitemap, pruebas del navegador).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ZONAS, zonaDeUrl, fmtNivel, nivelDeDeslizador, deslizadorDeNivel, teselasNecesarias, rectTesela, sinSolapes } from "../assets/js/vacia-el-mar-calculo.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const zona = (id) => JSON.parse(leer(`assets/vacia-el-mar/zonas/${id}.json`));

test("cifra del nivel: menos de verdad y punto de miles", () => {
  assert.equal(fmtNivel(0), "0 m");
  assert.equal(fmtNivel(-0.3), "0 m");
  assert.equal(fmtNivel(-50.4), "−50 m");
  assert.equal(fmtNivel(-3398.7), "−3.399 m");
});

test("deslizador cuadrático: ida y vuelta, el veril de 50 m cerca del principio", () => {
  const min = -3398.73;
  assert.equal(nivelDeDeslizador(0, min), -0);
  assert.equal(nivelDeDeslizador(1000, min), min);
  for (const m of [-10, -50, -200, -1000, -3000]) assert.ok(Math.abs(nivelDeDeslizador(deslizadorDeNivel(m, min), min) - m) < 8, `${m}`);
  assert.ok(deslizadorDeNivel(-50, min) < 150, "el veril cae en el primer 15 % del recorrido");
});

test("?zona= solo admite zonas de la lista (nunca una ruta de la URL)", () => {
  assert.equal(zonaDeUrl(""), "vasco");
  assert.equal(zonaDeUrl("?zona=vasco"), "vasco");
  assert.equal(zonaDeUrl("?zona=../../functions/x"), "vasco");
  assert.equal(zonaDeUrl("?zona=hauraki"), ZONAS.includes("hauraki") ? "hauraki" : "vasco");
});

test("etiquetas sin pisarse: se queda la primera", () => {
  assert.deepEqual(sinSolapes([{ x0: 0, x1: 10, y0: 0, y1: 10 }, { x0: 5, x1: 15, y0: 5, y1: 15 }, null, { x0: 20, x1: 30, y0: 0, y1: 10 }]), [true, false, false, true]);
});

for (const id of ZONAS) {
  test(`zona ${id}: tamaños de los .bin, teselas, créditos y aviso`, () => {
    const D = zona(id);
    assert.equal(D.zona, id);
    assert.equal(statSync(join(RAIZ, "assets/vacia-el-mar/zonas", D.alturas)).size, D.nx * D.ny * 2, "vista general");
    assert.ok(D.min_m < D.max_m && D.exageracion > 1);
    assert.match(D.aviso, /No sirve para navegar/);
    assert.ok(D.fuentes.some((f) => /EMODnet|GEBCO/.test(f)), "crédito de la batimetría");
    for (const t of D.teselas) {
      const f = join(RAIZ, "assets/vacia-el-mar/zonas", t.archivo);
      assert.ok(existsSync(f), t.archivo);
      assert.equal(statSync(f).size, t.nx * t.ny * 2, t.archivo);
      const r = rectTesela(t);
      assert.ok(r.x0 >= -D.ancho_km / 2 - 0.2 && r.x1 <= D.ancho_km / 2 + 0.2 && r.yS >= -D.alto_km / 2 - 0.2 && r.yN <= D.alto_km / 2 + 0.2, `${t.archivo} dentro de la caja`);
    }
    // Solo pueblos y rasgos del fondo: nada de puntos de pesca concretos.
    for (const e of D.etiquetas) assert.ok(["pueblo", "veril", "rasgo"].includes(e.tipo), e.texto);
    // Lejos no se carga ninguna tesela; de cerca, pocas.
    assert.deepEqual(teselasNecesarias(D.teselas, 0, 0, 200), []);
    const cerca = teselasNecesarias(D.teselas, 0, -40, 25);
    assert.ok(cerca.length > 0 && cerca.length <= 25, `${cerca.length} teselas a 25 km`);
  });
}

test("vasco: la tesela fina de Capbreton se carga al acercarse a la cabecera del cañón", () => {
  const D = zona("vasco");
  const fina = D.teselas.find((t) => t.nivel === 2 && t.id === "capbreton");
  assert.ok(fina && fina.paso_km <= 0.03);
  assert.ok(D.fuentes.some((f) => /SHOM/.test(f)));
  assert.ok(teselasNecesarias(D.teselas, 63.7, -10.3, 5).includes(fina));
  assert.ok(!teselasNecesarias(D.teselas, 63.7, -10.3, 40).includes(fina));
});

test("página: pública, en el sitemap, en las pruebas del navegador, con créditos y sin on*=", () => {
  assert.ok(esRutaPermitida("/vacia-el-mar") && esRutaPermitida("/vacia-el-mar.html"));
  assert.match(leer("sitemap.xml"), /<loc>https:\/\/costaviva\.org\/vacia-el-mar<\/loc>/);
  assert.match(leer("test/navegador/navegador.test.mjs"), /"\/vacia-el-mar"/);
  const html = leer("vacia-el-mar.html");
  assert.match(html, /<link rel="canonical" href="https:\/\/costaviva\.org\/vacia-el-mar" \/>/);
  assert.match(html, /og:image" content="https:\/\/costaviva\.org\/assets\/og\/vacia-el-mar\.jpg"/);
  assert.ok(existsSync(join(RAIZ, "assets/og/vacia-el-mar.jpg")), "imagen OG");
  assert.match(html, /EMODnet/);
  assert.match(html, /Copernicus DEM/);
  assert.match(html, /No sirve para navegar/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});

test("three.js alojado aquí con su licencia MIT", () => {
  const dir = "assets/vendor/three-0.170.0";
  assert.match(leer(`${dir}/LICENSE.txt`), /MIT License/);
  assert.match(leer(`${dir}/three.module.min.js`).slice(0, 200), /SPDX-License-Identifier: MIT/);
  assert.match(leer(`${dir}/OrbitControls.js`), /from '\.\/three\.module\.min\.js'/);
});
