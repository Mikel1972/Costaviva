// «¿Salgo?» (2026-12-17, paso 6 de «hay mucha letra», Mikel: «ejecuta todo»):
// arriba de la ficha del mapa, los dos índices con su ⓘ, 4 baldosas (ola,
// viento, marea, agua), una línea con nubes, lluvia, presión y corriente, el
// botón «📋 Hora a hora» y la webcam. Las tarjetas de antes, plegadas en
// «Más datos». Lo que debe verse siempre (LINZ, ⛔ reservas) sigue fuera del
// plegable. Sin red ni DOM; la parte de navegador está en
// test/navegador/tabla.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const HTML = leer("index.html");
const DIC = Object.fromEntries(["es", "en", "pt"].map((l) => [l, leer(`assets/i18n/${l}.js`)]));
const valor = (l, k) => DIC[l].match(new RegExp(`"${k.replace(/\./g, "\\.")}": "([^"]*)"`))?.[1];

const ini = HTML.indexOf('<section class="salgo" id="panelSalgo"');
const fin = HTML.indexOf("</section>", ini);
const SALGO = HTML.slice(ini, fin);
const MAS = HTML.slice(HTML.indexOf('<details class="tarjeta normas-plegadas mas-datos" id="panelMasDatos">'), HTML.indexOf("</details>", HTML.indexOf('id="panelMasDatos"')));

test("la cabecera va arriba de la ficha, antes de todo lo demás", () => {
  assert.ok(ini > HTML.indexOf('id="panelBtnFavorito"'));
  for (const id of ["panelReservasNZ", "panelNormativaNZ", "panelAvisosAgua", "panelMasDatos", "pescaModalidades", "panelFuentes"]) {
    assert.ok(HTML.indexOf(`id="${id}"`) > fin, `${id} va debajo de «¿Salgo?»`);
  }
});

test("los dos índices, cada uno con número, palabra y su ⓘ", () => {
  assert.match(SALGO, /<h3 class="salgo-titulo" id="salgoTitulo" data-i18n="mapa\.salgo\.titulo">¿Salgo\?<\/h3>/);
  assert.match(SALGO, /id="salgoMar" data-nivel="sd">[\s\S]*id="panelIndice"[\s\S]*id="salgoMarPalabra"[\s\S]*id="infoIndiceMarBtn" data-info="mapa\.panel\.explica_indice_mar"/);
  assert.match(SALGO, /id="salgoPesca" data-nivel="sd">[\s\S]*id="salgoPescaNum"[\s\S]*id="salgoPescaEspecie"[\s\S]*data-info="mapa\.info\.indice_pesca"/);
  // Palabra del nivel (2026-12-23): perfecta, con ojo, mala, no salgas.
  assert.match(HTML, /const PALABRA_MAR = NivelIndice\.PALABRA_MAR;/);
  assert.match(HTML, /\.salgo-indice\[data-nivel="nosalgas"\] \{ --c-nivel: var\(--nivel-nosalgas\); \}/);
  assert.match(HTML, /\.indice-box \.num\[data-nivel="nosalgas"\] \{ color: var\(--nivel-nosalgas\) !important; \}/);
  for (const l of ["es", "en", "pt"]) for (const k of ["perfecta", "con_ojo", "mala", "no_salgas"]) assert.ok(valor(l, `mapa.leyenda.${k}`), `${l} ${k}`);
  assert.equal(valor("es", "mapa.leyenda.no_salgas"), "no salgas");
  assert.match(HTML, /document\.getElementById\("salgoPesca"\)\.dataset\.nivel = NivelIndice\.nivelPesca\(valor\);/);
  // Una sola caja grande de índice de mar: la de antes desaparece.
  assert.doesNotMatch(HTML, /data-i18n="mapa\.panel\.indice_mar"/);
  // El índice de pesca es Premium: sin Premium, tampoco en la cabecera.
  assert.match(HTML, /#panel\.sin-pesca #salgoPesca,/);
});

test("4 baldosas grandes con icono y una línea compacta; nombres para el lector de pantalla", () => {
  const ids = [...SALGO.matchAll(/<li class="salgo-baldosa" id="(\w+)"><span class="salgo-ico" aria-hidden="true">([^<]+)<\/span><span class="solo-lector" data-i18n="mapa\.salgo\.\w+">/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(ids, [["salgoOla", "🌊"], ["salgoViento", "💨"], ["salgoMarea", "〰"], ["salgoAgua", "🌡"]]);
  assert.match(SALGO, /id="salgoOlaOrilla" hidden data-i18n="mapa\.salgo\.orilla">🏖 orilla/);
  assert.match(HTML, /etqOrilla\.hidden = !marAbierto && !olaEnOrillaSpot\(s\);/);
  // Fuera de calibración, «mar abierto» y nunca «orilla» (Armintza, 20/12);
  // con techo (2026-12-23), «orilla estimada» y la cifra con «~».
  assert.match(HTML, /const marAbierto = s\.orillaFiable === false && !s\.orillaTecho;/);
  assert.match(HTML, /I18n\.t\(marAbierto \? "mapa\.salgo\.mar_abierto" : conTecho \|\| s\.orillaEstimada \? "mapa\.salgo\.orilla_estimada" : "mapa\.salgo\.orilla"\)/);
  // Fiabilidad del modelo físico junto a la ola (2027-01-01).
  assert.match(HTML, /s\.fiabilidad != null \? I18n\.t\("mapa\.salgo\.fiabilidad", \{ p: s\.fiabilidad \}\)/);
  assert.match(HTML, /textoSalgo\("salgoOlaVal", conTecho \? `~\$\{alturaOla\(olaTecho\(s\)\)\}` : textoRangoOla\(s\.altura\)\);/);
  assert.match(SALGO, /<p class="salgo-linea" id="salgoLinea"><span id="salgoNubes"><\/span><span id="salgoLluvia"><\/span><span id="salgoPresion"><\/span><span id="salgoCorriente"><\/span><\/p>/);
  for (const [id, icono] of [["salgoNubes", "☁"], ["salgoLluvia", "🌧"], ["salgoPresion", "⏲"], ["salgoCorriente", "🧭"]]) {
    assert.match(HTML, new RegExp(`datoLineaSalgo\\("${id}", "${icono}", "mapa\\.salgo\\.`));
  }
  assert.match(HTML, /<span aria-hidden="true">\$\{icono\}<\/span><span class="solo-lector">\$\{escVA\(I18n\.t\(clave\)\)\}:<\/span>/);
  // Rachas: la serie horaria las pide al proxy (como /tabla) y solo se pintan con dato.
  assert.match(HTML, /hourly=windspeed_10m,winddirection_10m,wind_gusts_10m,pressure_msl,precipitation&windspeed_unit=kmh/);
  assert.match(HTML, /rachas: tiempo\.hourly\.wind_gusts_10m\?\.\[i\] \?\? null,/);
  assert.match(HTML, /if \(!Number\.isFinite\(r\)\) return;/);
  // Móvil primero: 4 columnas que encogen (minmax 0), 2 en pantallas muy estrechas.
  assert.match(HTML, /\.salgo-baldosas \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(HTML, /@media \(max-width: 340px\) \{ \.salgo-baldosas \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \} \}/);
});

test("«📋 Hora a hora» y la webcam justo después; Windy sigue fuera del bloque Premium", () => {
  const b = SALGO.indexOf('id="btnHojaPrevision"');
  assert.ok(b > SALGO.indexOf('id="salgoLinea"'));
  assert.ok(SALGO.indexOf('id="panelWebcamBox"') > b && SALGO.indexOf('id="panelWindyBox"') > SALGO.indexOf('id="panelWebcamBox"'));
  for (const l of ["es", "pt"]) assert.equal(valor(l, "hoja.boton"), "📋 Hora a hora");
  assert.equal(valor("en", "hoja.boton"), "📋 Hour by hour");
});

test("LINZ «not official» a la vista en la cabecera; ⛔ reservas fuera del plegable", () => {
  assert.match(SALGO, /<div class="etq" id="panelMareaFuente" hidden/);
  assert.doesNotMatch(MAS, /panelMareaFuente|panelReservasNZ|panelAvisosAgua/);
});

test("el detalle de siempre, plegado y con sus ids", () => {
  assert.match(MAS, /<summary class="etq" data-i18n="mapa\.salgo\.mas_datos">/);
  for (const id of ["panelOla", "panelOlaNota", "panelViento", "panelMarea", "panelMareaCoef", "panelMareaMedida", "panelCorriente", "panelTempAgua", "panelNubosidad", "panelPrecipitacion", "panelPresion"]) {
    assert.match(MAS, new RegExp(`id="${id}"`), id);
  }
  assert.match(HTML, /pintarWebcam\(s\.slug, s\.nombre\);\n  pintarVentanaActividad\(s\);\n  pintarSalgo\(s\);/);
});

test("«Ola real que veo» a la vista bajo las baldosas, no plegado (Mikel, 20/12: «no lo veo»)", () => {
  assert.match(SALGO, /id="panelOlaReal"/);
  assert.match(SALGO, /id="panelBtnOlaReal"/);
  assert.doesNotMatch(MAS, /panelOlaReal/);
});

test("claves nuevas en es, en y pt (portugués de Portugal)", () => {
  const claves = ["titulo", "mar", "pesca", "ola", "viento", "marea", "agua", "agua_sub", "orilla", "mar_abierto", "rachas", "nubes", "lluvia", "presion", "corriente", "mas_datos"].map((k) => `mapa.salgo.${k}`);
  for (const l of ["es", "en", "pt"]) for (const k of claves) assert.ok(valor(l, k), `${l}: ${k}`);
  assert.equal(valor("pt", "mapa.salgo.titulo"), "Saio?");
  assert.equal(valor("pt", "mapa.salgo.rachas"), "rajadas {v}");
  for (const l of ["es", "en", "pt"]) assert.match(valor(l, "mapa.salgo.rachas"), /\{v\}/);
});

test("índice de mar 0-100 (2026-12-23): leyenda con 4 filas, ⓘ y orilla con techo en la ficha", () => {
  const ley = HTML.slice(HTML.indexOf('<div class="leyenda" id="leyendaPanel">'), HTML.indexOf('data-i18n="mapa.leyenda.rios"'));
  const filas = [...ley.matchAll(/<span class="chip" style="background:var\(--nivel-(\w+)\)"><\/span><span data-i18n="mapa\.leyenda\.(\w+)">([^<]+)<\/span>/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(filas, [
    ["bueno", "fila_perfecta", "80-100 perfecta"], ["medio", "fila_con_ojo", "50-79 con ojo"],
    ["malo", "fila_mala", "20-49 mala"], ["nosalgas", "fila_no_salgas", "0-19 no salgas"],
  ]);
  for (const [, k, txt] of filas) assert.equal(valor("es", `mapa.leyenda.${k}`), txt);
  assert.equal(valor("es", "mapa.leyenda.titulo"), "ÍNDICE DE MAR (0 = no salgas, 100 = perfecta)");
  // La ⓘ explica el sentido nuevo (más alto, mejor) y los cuatro niveles.
  for (const l of ["es", "en", "pt"]) {
    const t = valor(l, "mapa.panel.explica_indice_mar");
    assert.match(t, /80-100/, l);
    assert.match(t, /0-19/, l);
  }
  assert.match(valor("es", "mapa.panel.explica_indice_mar"), /cuanto más alto, mejor/);
  // Ficha: «~2,7 m» y «en la orilla (estimación, fuera de calibración) · mar abierto 7,3–7,6».
  assert.match(HTML, /if \(s\.orillaFiable === false && s\.orillaTecho && s\.alturaMarAbierto\) \{\n    val\.textContent = `~\$\{alturaOla\(olaTecho\(s\)\)\}`;\n    nota\.textContent = I18n\.t\("mapa\.ola\.orilla_techo", \{ abierto: textoRangoOla\(s\.alturaMarAbierto\) \}\);/);
  assert.equal(valor("es", "mapa.ola.orilla_techo"), "en la orilla (estimación, fuera de calibración) · mar abierto {abierto}");
  // El índice usa el mar abierto fuera de calibración, y el número de la ficha se colorea por nivel.
  assert.match(HTML, /indiceEl\.dataset\.nivel = NivelIndice\.nivelMar\(s\.indice\);/);
});
