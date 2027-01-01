// Mapa de la matriz de momentos (assets/js/matriz-mapa.js) y su aislamiento:
// Mikel (2026-12-04): «el mapa es para nosotros y para el algoritmo, no para
// la gente». Solo admin.html (noindex), datos solo por admin_matriz_momentos()
// con es_admin() en el servidor, ningún endpoint ni página pública que lo
// toque. Para los usuarios, lo único visible es «¿Qué buscabas?».
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as MM from "../assets/js/matriz-mapa.js";
import { decisionIndexacion, PAGINAS_PRIVADAS } from "../functions/_lib/seo/indexacion.js";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");

const fila = (o) => ({ clave: o.clave, tipo: o.tipo, especie: o.especie ?? null, modalidad: "costa", hora_local: "22:00", fecha: "2026-11-20", datos: { objetivo: o.objetivo, momento: { ola_m: o.ola, agua_c: 15 }, fase: { mes: 11 }, indices: { calamar: { p: 70 } } } });
const DECL = (especies) => ({ especies, origen: "declarado", lo_que_salga: false });
const FILAS = [
  fila({ clave: "a", tipo: "captura", especie: "calamar", objetivo: DECL(["calamar"]), ola: 1.2 }),
  fila({ clave: "b", tipo: "nada", objetivo: DECL(["calamar"]), ola: 2.5 }),
  fila({ clave: "c", tipo: "nada", objetivo: { especies: [], origen: "desconocido" }, ola: 0.6 }),
  fila({ clave: "d", tipo: "nada", objetivo: DECL(["lubina"]), ola: 1.8 }),
  fila({ clave: "e", tipo: "picada", objetivo: DECL(["calamar"]), ola: 1.0 }),
  fila({ clave: "f", tipo: "captura", especie: "lubina", objetivo: DECL(["lubina", "calamar"]), ola: 1.5 }),
  fila({ clave: "g", tipo: "nada", objetivo: { especies: [], origen: "deducido", lo_que_salga: true }, ola: 0.9 }),
];

test("clases por especie: captura, picada, esfuerzo, «lo que salga» y desconocido aparte; lo no buscado no sale", () => {
  const p = MM.puntosMapa(FILAS, { especie: "calamar", x: "ola", y: "agua" });
  const c = Object.fromEntries(p.map((x) => [x.clave, x.clase]));
  assert.deepEqual(c, { a: "captura", b: "esfuerzo", c: "desconocido", e: "picada", f: "esfuerzo", g: "generico" });
  assert.equal(c.d, undefined, "el que iba a la lubina no cuenta como fallo del calamar");
  const solo = MM.puntosMapa(FILAS, { especie: "calamar", x: "ola", y: "agua", soloBuscada: true });
  assert.deepEqual(solo.map((x) => x.clave).sort(), ["a", "b", "e", "f"]);
  assert.equal(p[0].clase, "desconocido", "los grises debajo");
});

test("ejes y filtros: índice de la especie elegida, mes, modalidad", () => {
  assert.equal(MM.valorDe(FILAS[0], "indice", "calamar"), 70);
  assert.equal(MM.valorDe(FILAS[0], "hora"), 22);
  assert.equal(MM.puntosMapa(FILAS, { especie: "calamar", x: "ola", y: "agua", mes: 5 }).length, 0);
  assert.equal(MM.puntosMapa(FILAS, { especie: "calamar", x: "ola", y: "agua", modalidad: "embarcacion" }).length, 0);
  assert.deepEqual(MM.especiesPresentes(FILAS).slice(0, 2), ["calamar", "lubina"]);
});

test("SVG propio con un punto por momento y ficha con todas las variables (escapada)", () => {
  const p = MM.puntosMapa(FILAS, { especie: "calamar", x: "ola", y: "agua" });
  const svg = MM.svgDispersion(p, { x: "ola", y: "agua" });
  assert.equal((svg.match(/<circle /g) || []).length, p.length);
  assert.match(svg, /data-clave="a"/);
  assert.doesNotMatch(svg, /\son[a-z]+=/i, "sin on*= (CSP)");
  const ficha = MM.fichaHTML({ ...FILAS[0], especie: "<script>" });
  assert.match(ficha, /&lt;script&gt;/);
  assert.match(ficha, /ola_m/);
  assert.match(MM.svgParalelas(FILAS, ["ola", "agua", "indice"], { especie: "calamar" }), /<polyline/);
});

test("solo admin: admin.html con noindex, datos solo por la función con es_admin() y sin endpoint nuevo", () => {
  assert.ok(PAGINAS_PRIVADAS.has("/admin") && PAGINAS_PRIVADAS.has("/admin.html"));
  assert.equal(decisionIndexacion("https://costaviva.org/admin").noindex, true);
  const admin = leer("admin.html");
  assert.match(admin, /supabase\.rpc\("admin_matriz_momentos"/);
  assert.doesNotMatch(admin, /from\("matriz_momentos"\)/, "nunca la tabla directa");
  const sql = leer("supabase/migrations/20261204220000_matriz_momentos.sql");
  assert.match(sql, /function public\.admin_matriz_momentos[\s\S]*if not public\.es_admin\(\) then\s+raise exception/);
  assert.match(sql, /revoke all on public\.matriz_momentos from public, anon, authenticated/);
  assert.doesNotMatch(sql, /grant [^;]* on public\.matriz_momentos/i);
  // Ningún endpoint de functions/ toca la matriz.
  const recorrer = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? recorrer(p) : [p]; });
  for (const p of recorrer(join(RAIZ, "functions"))) assert.doesNotMatch(readFileSync(p, "utf8"), /matriz_momentos|matriz-mapa|admin_matriz/, relative(RAIZ, p));
});

test("nada de la matriz en páginas de usuarios, públicas, sitemap ni marketing: solo «¿Qué buscabas?» en el diario", () => {
  const paginas = readdirSync(RAIZ).filter((f) => f.endsWith(".html") && f !== "admin.html");
  for (const f of paginas) assert.doesNotMatch(leer(f), /matriz-mapa|admin_matriz_momentos|Matriz de momentos/i, f);
  for (const d of ["functions/_lib/seo/sitemap.js", "functions/_lib/rutas-publicas.js"]) assert.doesNotMatch(leer(d), /matriz/i, d);
  for (const idioma of ["es", "en", "pt"]) assert.doesNotMatch(leer(`assets/i18n/${idioma}.js`), /matriz/i, idioma);
  assert.match(leer("diario.html"), /diario\.salida\.objetivo/);
  // El módulo del mapa solo lo importa admin.html.
  const importan = paginas.filter((f) => /matriz-mapa\.js/.test(leer(f)));
  assert.deepEqual(importan, []);
  assert.match(leer("admin.html"), /import \* as MatrizMapa from "\/assets\/js\/matriz-mapa\.js"/);
});

test("solo se ofrecen variables con datos, de más a menos (2026-12-04)", () => {
  const filas = [{ datos: {} }, { datos: {} }];
  assert.deepEqual(MM.variablesConDatos(filas, ["ola", "agua"]), []);
  assert.match(MM.svgParalelas(filas, ["ola", "agua"]), /Todavía no hay datos suficientes/);
});
