// scripts/vacia-el-mar/generar-paginas.mjs — escribe las páginas de «Vacía
// el mar» (una por zona e idioma) desde functions/_lib/vacia-el-mar.js.
// Sin IA, sin red. Con --check solo comprueba que están al día (lo usa
// test/vacia-el-mar.test.js).
//   node scripts/vacia-el-mar/generar-paginas.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGINAS_VACIA, htmlVaciaElMar } from "../../functions/_lib/vacia-el-mar.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const comprobar = process.argv.includes("--check");
let mal = 0;
for (const p of PAGINAS_VACIA) {
  const f = join(RAIZ, p.archivo), html = htmlVaciaElMar(p);
  if (comprobar) {
    if (!existsSync(f) || readFileSync(f, "utf8") !== html) { console.error(`${p.archivo}: desfasada`); mal++; }
  } else {
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, html);
    console.log(p.archivo);
  }
}
if (mal) process.exit(1);
