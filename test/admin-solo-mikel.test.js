// test/admin-solo-mikel.test.js — el panel de administrador no aparece ni
// sirve a nadie más que al administrador (2027-01-01, Mikel: «solo soy yo.
// Asegúrate que no le aparece a nadie»). Estático: el comportamiento en un
// Chromium de verdad está en test/navegador/admin-solo.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { decisionIndexacion } from "../functions/_lib/seo/indexacion.js";
import { SOLO_CON_SESION } from "../scripts/vigia/fugas-logica.mjs";

const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const paginas = readdirSync(new URL("../", import.meta.url)).filter((f) => f.endsWith(".html"));

test("admin.html comprueba es_admin() antes de pedir cualquier otra RPC o Function y manda a la portada", () => {
  const s = leer("admin.html");
  const script = s.slice(s.indexOf("<script type=\"module\">"));
  const iAdmin = script.indexOf('supabase.rpc("es_admin")');
  assert.ok(iAdmin > 0, "llama a es_admin()");
  const primeraOtra = Math.min(...[/supabase\.rpc\("(?!es_admin)/, /fetch\(/, /fetchConTiempo\(/, /supabase\.from\(/]
    .map((re) => { const m = re.exec(script); return m ? m.index : Infinity; }));
  assert.ok(iAdmin < primeraOtra, "es_admin() va antes que todo lo demás");
  const bloque = script.slice(iAdmin, iAdmin + 600);
  assert.match(bloque, /location\.replace\("\/"\)/);
  assert.match(bloque, /await new Promise\(\(\) => \{\}\)/, "se detiene sin lanzar un error");
});

test("etiquetar-olas.html manda a la portada a quien no es admin", () => {
  assert.match(leer("etiquetar-olas.html"), /if \(esAdmin !== true\) \{[\s\S]{0,200}location\.replace\("\/"\)/);
});

test("el enlace al panel solo se enseña si es_admin() da true", () => {
  const con = [];
  for (const f of [...paginas, "assets/js/comunidad.js"]) {
    const s = leer(f);
    for (const m of s.matchAll(/getElementById\("enlaceAdmin"\)\.style\.display = "flex"|\$\("enlaceAdmin"\)\.style\.display = "flex"/g)) {
      con.push(f);
      const antes = s.slice(Math.max(0, m.index - 400), m.index);
      assert.match(antes, /es_admin/, `${f}: el enlace sale sin es_admin()`);
      assert.match(antes, /=== true/, `${f}: solo con un true literal`);
    }
  }
  assert.ok(con.length >= 6, `el enlace está en varias páginas (${con.join(", ")})`);
  for (const f of paginas) {
    for (const m of leer(f).matchAll(/<a[^>]*href="\/admin(\.html)?"[^>]*>/g)) {
      if (f === "etiquetar-olas.html") continue; // «volver» dentro de una página solo para el admin
      assert.match(m[0], /id="enlaceAdmin"/, `${f}: enlace al panel que no es el oculto`);
      assert.match(m[0], /style="display:none;"/, `${f}: el enlace empieza oculto`);
    }
  }
});

test("las páginas de admin no se indexan ni salen en el sitemap ni en robots como enlace", () => {
  for (const p of ["/admin", "/admin.html", "/etiquetar-olas", "/etiquetar-olas.html"]) {
    assert.equal(decisionIndexacion(`https://costaviva.org${p}`).noindex, true, p);
  }
  for (const f of ["admin.html", "etiquetar-olas.html"]) assert.match(leer(f), /<meta name="robots" content="noindex, nofollow" \/>/, f);
  assert.doesNotMatch(leer("sitemap.xml"), /admin|etiquetar-olas/);
});

test("cada Function de admin comprueba es_admin() en el servidor y el vigía la prueba sin sesión", () => {
  const admin = readdirSync(new URL("../functions/", import.meta.url)).filter((f) => /^admin-.*\.js$/.test(f));
  assert.ok(admin.length >= 2);
  for (const f of admin) {
    const s = leer(`functions/${f}`);
    assert.match(s, /import \{[^}]*requireAdmin[^}]*\} from "\.\/_lib\/admin\.js"/, f);
    const manejadores = [...s.matchAll(/export async function (onRequest\w*)\s*\(([^)]*)\)\s*\{([\s\S]*?)\n\}/g)];
    assert.ok(manejadores.length >= 1, `${f}: sin manejadores`);
    for (const m of manejadores) assert.match(m[3], /requireAdmin\(request\)/, `${f} ${m[1]} sin requireAdmin`);
    assert.ok(SOLO_CON_SESION.includes(f.replace(/\.js$/, "")), `${f} en SOLO_CON_SESION del vigía de fugas`);
  }
});
