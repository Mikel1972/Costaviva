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
  assert.match(HTML, /<template id="tplIndicePesca" data-info-para="mapa\.info\.indice_pesca"><span data-i18n="mapa\.panel\.explica_indice_pesca">[^<]+<\/span><span class="nota-reglas" id="vaNotaReglas" hidden><\/span><\/template>/);
  assert.match(HTML, /notaReglas\.hidden = m === "costa";/);
});

// ---- Paso 3: ⓘ común (assets/js/info-pop.js) y ficha del mapa compacta ----
const POP = leer("assets/js/info-pop.js");
test("info-pop.js: un botón accesible, un solo globo, listeners delegados, sin on*= ni almacenamiento", () => {
  assert.match(POP, /'<button type="button" class="info'/);
  assert.match(POP, /aria-expanded="false" aria-controls="' \+ ID \+ '" aria-label="/);
  assert.match(POP, /var ID = "infoPop";/);
  assert.match(POP, /template\[data-info-para\]/);
  assert.match(POP, /window\.I18n\.aplicar\(cuerpo\)/, "la plantilla se traduce al abrir");
  assert.match(POP, /if \(e\.key !== "Escape" \|\| !E\.boton\) return;/);
  assert.doesNotMatch(POP, /localStorage|sessionStorage|indexedDB/);
  assert.doesNotMatch(POP, /\son[a-z]{3,}\s*=\s*["'`]/i);
  const css = leer("assets/css/costaviva.css");
  assert.match(css, /button\.info::after \{ content: ""; position: absolute; inset: -10px; \}/, "24 px + 2×10 = 44 px de zona táctil");
  for (const pagina of ["index.html", "tabla.html"]) assert.match(leer(pagina), /<script src="\/assets\/js\/i18n\.js"><\/script>\n<script src="\/assets\/js\/info-pop\.js"><\/script>/, pagina);
});
test("ficha del mapa: los ⓘ de los índices usan el componente común (fuera los toggles viejos)", () => {
  assert.doesNotMatch(HTML, /class="info-btn"|explicacionIndiceMar|explicacionIndicePesca/);
  assert.match(HTML, /class="info" id="infoIndiceMarBtn" data-info="mapa\.panel\.explica_indice_mar"/);
  assert.match(HTML, /class="info" id="infoIndicePescaBtn" data-info="mapa\.info\.indice_pesca"/);
});
test("ficha del mapa compacta: coordenadas, modalidad, ola, presión, cebos y mejores ventanas en ⓘ", () => {
  assert.doesNotMatch(HTML, /id="panelCoords"/);
  assert.match(HTML, /<template id="tplModalidad" data-info-para="mapa\.info\.modalidad"><span class="mod-desc" id="modDesc"/);
  assert.match(HTML, /data-i18n="mapa\.mod\.cambiar_en_mapa">Se cambia con 🪨 🚤 🤿 arriba en el mapa\.<\/span><\/template>/);
  assert.match(HTML, /<div class="etq" id="panelOlaNota" hidden><\/div>/);
  assert.match(HTML, /infoConTexto\("mapa\.info\.ola", \[notaOla\.textContent, notaOla\.title\]/);
  assert.match(HTML, /textContent = notaP\.split\(" — "\)\[0\];\n    infoConTexto\("mapa\.info\.presion", notaP\);/);
  assert.match(HTML, /infoConHtml\("mapa\.info\.cebos", /);
  assert.match(HTML, /mapa\.va\.revisa_cebos/);
  assert.match(HTML, /infoConHtml\("mapa\.info\.mejores", mejores\.map/);
  assert.match(HTML, /v\.avisoOla \? I18n\.t\("mapa\.va\.ola_peligrosa"\) : ""\}`\)\.join\(" · "\)/, "el aviso de ola sigue a la vista");
  assert.match(HTML, /document\.getElementById\("panelIndiceNota"\)\.hidden = spotVigente\(s\);/);
  for (const k of ["comun.info", "mapa.info.modalidad_etq", "mapa.info.coords_etq", "mapa.info.ola_etq", "mapa.info.presion_etq", "mapa.info.mejores_etq", "mapa.info.cebos_etq", "mapa.info.camara_etq", "mapa.cam.no_disponible"]) tiene(k);
});
test("los motivos del índice salen una vez: la ventana no repite los de ahora de la misma especie", () => {
  assert.match(HTML, /vaEstado\.indiceAhora = \{ slug: s\.slug, especieId: ind\.especie\.id, hora: horas\[i\]\.hora\.slice\(0, 13\) \};/);
  assert.match(HTML, /\$\{repetido \? "" : htmlPorque\(r\.razones, r\.fiabilidad\)\}/);
});
test("cámara que no carga: «📷 No disponible ahora» y el porqué en la ⓘ", () => {
  assert.equal((HTML.match(/htmlCamaraNoDisponible\(/g) || []).length, 4);
  assert.match(HTML, /htmlCamaraNoDisponible\(`\$\{I18n\.t\("mapa\.cam\.no_carga_img", \{ nombre \}\)\} \$\{I18n\.t\("mapa\.cam\.proveedor_no_responde"\)\}`\)/);
});

// ---- Paso 4: detalle de /tabla ----
const VISTA = leer("assets/js/tabla-vista.js");
const TABLA = leer("tabla.html");
test("/tabla: fuera «Hoy no hay boya, cámara ni radar…» (chocaba con «📷 cámara en vivo»)", () => {
  assert.doesNotMatch(VISTA, /t\("tabla\.info_spot_estimado"\)/);
  assert.match(VISTA, /return l\.tipo === "spot" \? "" : t\("tabla\.info_estimado"\);/);
  assert.match(TABLA, /\.hoja-info:empty \{ display: none; \}/);
});
test("/tabla NZ: el enlace de MPI una vez por bloque, no bajo cada especie", () => {
  const f = VISTA.slice(VISTA.indexOf("function htmlEspecieFicha"), VISTA.indexOf("const MAX_ESPECIES_FICHA"));
  assert.doesNotMatch(f, /talla-nz|normas_nz/);
  assert.match(VISTA, /const nz = lista\.find\(\(x\) => x\.talla\?\.nz\)\?\.talla;/);
});
test("/tabla: ayuda de especies y «Tallas y vedas oficiales» en ⓘ; licencia como sello a la vista con su ⓘ", () => {
  assert.match(VISTA, /window\.InfoPop\.poner\("tabla\.ficha\.ayuda", `\$\{t\("tabla\.ficha\.especies_ayuda"\)\} \$\{t\("tabla\.ficha\.nota_norma"\)\}`\)/);
  assert.match(VISTA, /infoHtml\("tabla\.ficha\.licencia_info", `\$\{esc\(t\(`tabla\.ficha\.licencia_\$\{lic\.pais\}`\)\)\} \$\{pie\}`\);/);
  assert.match(VISTA, /<span class="sello licencia">\$\{esc\(t\("tabla\.ficha\.licencia_chip"\)\)\}<\/span>/);
  assert.match(VISTA, /\$\{lic \? " · 🪪" : ""\}/, "la licencia también en el resumen del bloque");
  for (const k of ["tabla.ficha.licencia_chip", "tabla.ficha.licencia_etq", "tabla.ficha.ayuda_etq"]) tiene(k);
});
test("/tabla: sin «Sin dato aquí: …» y la leyenda en prosa dentro de «Qué significan los colores»", () => {
  assert.doesNotMatch(VISTA, /class="sin-dato-aqui"/);
  assert.match(VISTA, /data-sin-dato="\$\{esc\(sinDato\.join\(", "\)\)\}"/);
  assert.doesNotMatch(VISTA, /esc\(t\("tabla\.pie_pasado"\)\)/);
  const modal = TABLA.slice(TABLA.indexOf('id="modalColores"'), TABLA.indexOf('id="modalAnadir"'));
  assert.match(modal, /<p class="punto-elegido" data-i18n="tabla\.pie_pasado">Horas pasadas:/);
  assert.match(TABLA, /<div class="leyenda-tabla">\n    <span><span data-i18n="tabla\.ley\.bueno">/, "la leyenda compacta se queda");
});

// ---- Paso 5: hoja hora a hora ----
test("hoja hora a hora: «Desliza a la derecha…» en la ⓘ de «Hora a hora»; boya como insignia con ⓘ", () => {
  assert.doesNotMatch(HTML, /<p class="hp-pie"/);
  assert.match(HTML, /<h3><span data-i18n="hoja\.hora_a_hora">Hora a hora<\/span> <button type="button" class="info" id="hpInfoPie" data-info="hoja\.pie"/);
  assert.match(HTML, /infoConTexto\("hoja\.info\.corr_boya", I18n\.t\("hoja\.corr_boya", \{/);
  assert.match(HTML, /<span class="hp-insignia">\$\{escVA\(I18n\.t\("hoja\.corr_boya_corta"\)\)\}<\/span> \$\{botonInfoMapa\("hoja\.info\.corr_boya"/);
  assert.match(HTML, /botonInfo: \(clave, titulo\) => window\.InfoPop\.boton\(clave, \{ titulo,/);
  for (const k of ["hoja.pie", "hoja.pie_etq", "hoja.corr_boya", "hoja.corr_boya_corta", "hoja.corr_boya_etq"]) tiene(k);
});
