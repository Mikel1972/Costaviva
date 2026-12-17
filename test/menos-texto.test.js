// «Hay mucha letra» (2026-12-17, Mikel): lo secundario va plegado (<details>
// o ⓘ), nunca borrado. Estos tests comprueban que cada texto legal o de
// ayuda sigue en la página, dentro de su bloque plegado, y que lo que debe
// verse siempre (LINZ «not official», ⛔ reservas, licencia) sigue a la vista.
// Sin red ni DOM. Corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const HTML = leer("index.html");
const ES = leer("assets/i18n/es.js"), EN = leer("assets/i18n/en.js"), PT = leer("assets/i18n/pt.js");
const tiene = (clave) => { for (const d of [ES, EN, PT]) assert.match(d, new RegExp(`"${clave.replace(/\./g, "\\.")}":`), clave); };

// ---- Paso 2: normas y tallas en la ficha del mapa ----
test("normas de la modalidad: <details> cerrado «⚖ Normas · <jurisdicción> (n)» con el texto legal dentro", () => {
  const i = HTML.indexOf('<details class="tarjeta normas-plegadas" id="modNormativaBox">');
  assert.ok(i > 0);
  const b = HTML.slice(i, HTML.indexOf("</details>", i));
  assert.match(b, /<summary class="etq" id="modNormativaResumen" data-i18n="mapa\.norma\.resumen_corto">⚖ Normas<\/summary>/);
  assert.match(b, /id="modNormativa"/);
  assert.match(HTML, /I18n\.t\("mapa\.norma\.resumen", \{ donde, n: todas\.length \}\)/);
  // El aviso legal sigue pintándose dentro (lo mismo que antes).
  assert.match(HTML, /I18n\.dato\(datos, "aviso_legal"\) \|\| I18n\.t\("mapa\.va\.manda_norma"\)/);
  for (const j of ["es", "es_pv", "es_cb", "es_as", "es_ga", "es_an", "es_mc", "es_vc", "es_ct", "es_ib", "es_cn", "pt", "pt_ac", "pt_ma", "nz"]) tiene(`mapa.norma.j.${j}`);
  tiene("mapa.norma.resumen"); tiene("mapa.norma.resumen_sin"); tiene("mapa.norma.resumen_corto");
});
test("NZ: con la página de MPI del área, su enlace en vez de «Sin normativa verificada»", () => {
  assert.match(HTML, /: nz \? `<a href="\$\{escVA\(nz\.url\)\}" target="_blank" rel="noopener">\$\{escVA\(I18n\.t\("mapa\.panel\.normativa_nz"/);
});
test("talla mínima: chip «📏 20 cm ⓘ»; ámbito, norma con enlace, fecha y «manda la norma» dentro", () => {
  assert.match(HTML, /function chipInfo\(resumen, cuerpo, clase = ""\) \{\n  return `<details class="chip-info/);
  assert.match(HTML, /chipInfo\(`📏 \$\{cifra\}<span class="solo-lector">/);
  assert.match(HTML, /const detalleTalla = \(t\n    \? `\$\{I18n\.t\("mapa\.va\.talla"\)\} <b>\$\{cifra\}<\/b> — .*\$\{I18n\.t\("mapa\.va\.revisado"\)\} \$\{escVA\(t\.fecha_revision\)\}/);
  assert.match(HTML, /\+ " " \+ I18n\.t\("mapa\.va\.manda_norma"\);\n  document\.getElementById\("vaTalla"\)\.innerHTML = t\n    \? chipInfo/);
  assert.match(HTML, /details\.chip-info > summary \{[^}]*min-height: 44px/);
  tiene("mapa.va.talla_lector");
});
test("NZ: chip «📏 Tallas y cupos (MPI) ⓘ» con el enlace, la app y el rāhui dentro", () => {
  assert.match(HTML, /chipInfo\(escVA\(I18n\.t\("mapa\.va\.talla_nz_chip"\)\),\n      `<a href="\$\{escVA\(enlaceNZ\.url\)\}"/);
  assert.match(HTML, /escVA\(I18n\.t\("mapa\.va\.rahui"\)\)/);
  assert.match(HTML, /<details class="chip-info" id="panelNormativaRahuiInfo">.*<div class="chip-cuerpo" id="panelNormativaRahui"><\/div><\/details>/);
  tiene("mapa.va.talla_nz_chip"); tiene("mapa.panel.rahui_titulo");
});
test("freza: chip «🥚 En freza · devuélvelo ⓘ» con los meses y la nota dentro; la veda, a la vista", () => {
  assert.match(HTML, /chipInfo\(escVA\(I18n\.t\("mapa\.va\.freza_chip"\)\), `\$\{I18n\.t\("mapa\.va\.freza_zona_html"\)\}/);
  assert.match(HTML, /\? `<div class="va-freza" style="background:var\(--peligro-fondo\);[^`]*mapa\.va\.veda_zona_html/);
  tiene("mapa.va.freza_chip");
});
test("la nota de reglas ya no se repite al pie de la ventana: va en el ⓘ del índice de pesca (no en costa)", () => {
  assert.doesNotMatch(HTML, /<div class="va-nota" id="vaNotaReglas"/);
  assert.match(HTML, /<span class="nota-reglas" id="vaNotaReglas" hidden><\/span><\/div>/);
  assert.match(HTML, /notaReglas\.hidden = m === "costa";/);
});
