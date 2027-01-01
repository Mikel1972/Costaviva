// scripts/vacia-el-mar/generar-paginas.mjs — escribe las páginas de «Vacía
// el mar» (una por zona e idioma) desde functions/_lib/vacia-el-mar.js.
// Sin IA, sin red. Con --check solo comprueba que están al día (lo usa
// test/vacia-el-mar.test.js).
//   node scripts/vacia-el-mar/generar-paginas.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGINAS_VACIA, htmlVaciaElMar } from "../../functions/_lib/vacia-el-mar.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const comprobar = process.argv.includes("--check");
// Huella de todos los datos de la zona (JSON, alturas y fotos): cambia en
// cuanto cambia cualquiera, y con ella las URL que pide la página.
export function huellaZona(zona) {
  const dir = join(RAIZ, "assets", "vacia-el-mar", "zonas");
  const D = JSON.parse(readFileSync(join(dir, `${zona}.json`), "utf8"));
  const h = createHash("sha256").update(readFileSync(join(dir, `${zona}.json`))).update(readFileSync(join(dir, D.alturas)));
  const sub = join(dir, D.alturas.replace(/\.bin$/, ""));
  if (existsSync(sub)) for (const f of readdirSync(sub).sort()) h.update(f).update(readFileSync(join(sub, f)));
  return h.digest("hex").slice(0, 12);
}
let mal = 0;
for (const p of PAGINAS_VACIA) {
  const f = join(RAIZ, p.archivo), html = htmlVaciaElMar(p, huellaZona(p.zona));
  if (comprobar) {
    if (!existsSync(f) || readFileSync(f, "utf8") !== html) { console.error(`${p.archivo}: desfasada`); mal++; }
  } else {
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, html);
    console.log(p.archivo);
  }
}
if (mal) process.exit(1);
