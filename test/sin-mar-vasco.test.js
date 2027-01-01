// Nunca «mar vasco» en los textos de los reels (2026-12-14, decisión de Mikel
// tras el comentario de un seguidor): golfo de Bizkaia o, si se habla de la
// costa, Cantábrico. Lógica pura, sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

import { corregirTerminos, tieneVetados, corregirTodo } from "../scripts/marketing/reels-datos/terminos.mjs";
import { construirPieza, cuerpoIssue } from "../scripts/marketing/reels-datos/pieza.mjs";
import vacia from "../scripts/marketing/reels-datos/formatos/vacia.mjs";
import { ZONAS_REEL } from "../scripts/vacia-el-mar/guiones.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ZONAS = JSON.parse(readFileSync(join(RAIZ, "scripts/marketing/reels-datos/zonas.json"), "utf8")).zonas;

test("corregirTerminos: golfo de Bizkaia, y Cantábrico si se habla de la costa", () => {
  assert.equal(corregirTerminos("¿Qué hay bajo el mar vasco?"), "¿Qué hay bajo el golfo de Bizkaia?");
  assert.equal(corregirTerminos("¿Qué hay bajo<br>el mar vasco?"), "¿Qué hay bajo<br>el golfo de Bizkaia?");
  assert.equal(corregirTerminos("El Mar Vasco en 3D"), "El Golfo de Bizkaia en 3D");
  assert.equal(corregirTerminos("bajo el mar<br>vasco"), "bajo el golfo de Bizkaia");
  assert.equal(corregirTerminos("la costa del mar vasco"), "la costa del Cantábrico");
  assert.equal(corregirTerminos("What's under the Basque Sea?"), "What's under the Bay of Biscay?");
  assert.equal(corregirTerminos("O que há debaixo do mar basco?"), "O que há debaixo do golfo da Biscaia?");
  assert.equal(corregirTerminos("la costa vasca y el Cantábrico"), "la costa vasca y el Cantábrico", "«costa vasca» sí vale");
  assert.equal(tieneVetados("mar vascular"), false);
  for (const s of ["mar vasco", "Mar  Vasco", "mar&nbsp;vasco", "Basque Sea", "mar basco"]) {
    assert.equal(tieneVetados(s), true, s);
    assert.equal(tieneVetados(corregirTerminos(s)), false, s);
  }
  assert.deepEqual(corregirTodo({ a: ["el mar vasco"], b: { c: "mar vasco" }, n: 3 }), { a: ["el golfo de Bizkaia"], b: { c: "golfo de Bizkaia" }, n: 3 });
});

test("la pieza del robot (pies de Instagram y Facebook e Issue) sale sin «mar vasco»", () => {
  const p = construirPieza({
    fecha: "2026-12-20", hora: "18:30", mercado: "es", formato: "vacia", zona: "euskadi", gancho: "vaciar",
    captionInstagram: "¿Qué hay bajo el mar vasco? 🌊", captionFacebook: "La costa del mar vasco en 3D",
  });
  assert.equal(p.captionInstagram, "¿Qué hay bajo el golfo de Bizkaia? 🌊");
  assert.equal(p.captionFacebook, "La costa del Cantábrico en 3D");
  assert.equal(tieneVetados(cuerpoIssue(p, [])), false);
});

test("«Vacía el mar»: rótulos, cierre y pies de todas las zonas con guion, sin «mar vasco»", () => {
  let vistas = 0;
  for (const zona of ZONAS.filter((z) => z.vacia && ZONAS_REEL[z.vacia])) {
    const c = vacia.cifras(zona);
    const g = vacia.guion(c, zona);
    assert.ok(g, zona.id);
    const textos = [JSON.stringify(c), JSON.stringify(g), ...["instagram", "facebook"].map((red) => vacia.pie(g, zona, c, { campana: "x", red })), ...vacia.porque(g, c)];
    for (const t of textos) assert.equal(tieneVetados(t), false, `${zona.id}: ${t.slice(0, 120)}`);
    vistas++;
  }
  assert.ok(vistas >= 3, "hay zonas de «Vacía el mar» con guion");
});

// Todo lo que genera textos de reels y de «Vacía el mar»: guiones, formatos,
// zonas, páginas y sus datos. terminos.mjs y este test nombran la expresión
// a propósito.
const CARPETAS = ["scripts/marketing", "scripts/vacia-el-mar", "vacia-el-mar", "assets/vacia-el-mar/zonas", "functions/_lib/vacia-el-mar.js", "functions/vacia-el-mar"];
const EXT = new Set([".mjs", ".js", ".py", ".json", ".html", ".txt", ".md"]);
const PERMITIDOS = new Set(["scripts/marketing/reels-datos/terminos.mjs"]);
function ficheros(ruta) {
  let st;
  try { st = statSync(join(RAIZ, ruta)); } catch { return []; }
  if (st.isFile()) return EXT.has(extname(ruta)) ? [ruta] : [];
  return readdirSync(join(RAIZ, ruta)).flatMap((n) => ficheros(`${ruta}/${n}`));
}

test("ningún generador ni página de reels o «Vacía el mar» escribe «mar vasco»", () => {
  const lista = CARPETAS.flatMap(ficheros).filter((f) => !PERMITIDOS.has(f));
  assert.ok(lista.length > 20, "se revisan los ficheros");
  const malos = lista.filter((f) => tieneVetados(readFileSync(join(RAIZ, f), "utf8")));
  assert.deepEqual(malos, []);
});
