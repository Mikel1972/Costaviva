// Enlaces cruzados especies ↔ guías de Aprende (2026-11-30).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fichasDeEspecie, especiesDeFicha, GUIAS_POR_MODALIDAD, conSeccion } from "../functions/_lib/seo/enlaces-aprende.js";
import * as especieEs from "../functions/especies/[slug].js";
import * as especiePt from "../functions/pt/especies/[slug].js";
import * as especieEn from "../functions/en/species/[slug].js";
import * as guiaEs from "../functions/aprende/[slug].js";
import * as guiaEn from "../functions/en/aprende/[slug].js";

const leer = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const formacion = JSON.parse(leer("assets/datos/formacion.json"));
const especies = JSON.parse(leer("assets/datos/especies.json")).especies;

function contexto(ruta, params) {
  return {
    request: new Request(`https://costaviva.org${ruta}`),
    params,
    env: { ASSETS: { fetch: async (url) => {
      try { return new Response(leer(new URL(url).pathname.slice(1)), { headers: { "content-type": "application/json" } }); }
      catch { return new Response("no", { status: 404 }); }
    } } },
    waitUntil: () => {},
  };
}

test("las guías de respaldo por modalidad existen", () => {
  const ids = new Set(formacion.fichas.map((f) => f.id));
  for (const g of Object.values(GUIAS_POR_MODALIDAD).flat()) assert.ok(ids.has(g), g);
});

test("cada especie de España y Portugal tiene guías, y las nombradas van primero", () => {
  for (const e of especies.filter((x) => !x.id.startsWith("nz"))) assert.ok(fichasDeEspecie(e, formacion).length > 0, e.id);
  assert.equal(fichasDeEspecie(especies.find((e) => e.id === "rodaballo"), formacion)[0], "bajo-carolina");
  assert.ok(fichasDeEspecie(especies.find((e) => e.id === "congrio"), formacion).includes("sedal-acero"));
});

test("una guía enlaza a las especies que nombra", () => {
  const f = formacion.fichas.find((x) => x.id === "montaje-deriva-pez-plano");
  assert.deepEqual(especiesDeFicha(f, especies).map((e) => e.id), ["rodaballo"]);
});

test("conSeccion mete el bloque antes de </main> y no rompe si no hay", () => {
  assert.equal(conSeccion("<main>a</main>x", "<b>"), "<main>a<b>\n</main>x");
  assert.equal(conSeccion("sin", "<b>"), "sin");
});

test("páginas: especie (es/pt/en) enlaza a sus guías y la guía (es/en) a sus especies", async () => {
  const es = await (await especieEs.onRequestGet(contexto("/especies/rodaballo", { slug: "rodaballo" }))).text();
  assert.match(es, /Equipo y montajes para pescar rodaballo/);
  assert.match(es, /href="\/aprende\/montaje-deriva-pez-plano"/);
  const pt = await (await especiePt.onRequestGet(contexto("/pt/especies/rodaballo", { slug: "rodaballo" }))).text();
  assert.match(pt, /href="\/pt\/aprende\/montaje-deriva-pez-plano"/);
  const en = await (await especieEn.onRequestGet(contexto("/en/species/rodaballo", { slug: "rodaballo" }))).text();
  assert.match(en, /href="\/en\/aprende\/montaje-deriva-pez-plano"/);
  const g = await (await guiaEs.onRequestGet(contexto("/aprende/montaje-deriva-pez-plano", { slug: "montaje-deriva-pez-plano" }))).text();
  assert.match(g, /Especies para las que sirve/);
  assert.match(g, /href="\/especies\/rodaballo"/);
  const gEn = await (await guiaEn.onRequestGet(contexto("/en/aprende/montaje-deriva-pez-plano", { slug: "montaje-deriva-pez-plano" }))).text();
  assert.match(gEn, /href="\/en\/species\/rodaballo"/);
});
