// test/reel-tabla.test.js — reel «¿Mapa o tabla?» (scripts/marketing/reel-tabla.mjs,
// 2026-12-09). Sin red ni navegador (el vídeo se monta en el robot). Comprueba:
//   - textos en es/en/pt, pocas palabras por pantalla, el interruptor con las
//     palabras de la app y la llamada de los otros reels, sin precio;
//   - que el post no da ningún número de los datos de ejemplo, avisa de que lo
//     del vídeo es de ejemplo y no promete nada que la /tabla no haga (en NZ,
//     sin marea);
//   - spots públicos de la app; datos inventados deterministas y sin marea en NZ;
//   - la plantilla deja libres las zonas que tapa Instagram;
//   - el mapa lleva la atribución de OpenStreetMap;
//   - el workflow tiene el tipo «tabla» sin tocar los demás, y la pieza pasa las
//     barreras de publicar-con-veto (sin clip).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  IDIOMAS, TEXTOS, CAPTION, captionTabla, campanaDeTabla, rutaReel, desplazamiento, mapaSvg, piezaTabla,
  textosVisibles, FILAS_CLAVE, DURACION_TABLA, MOMENTOS_HOJA,
} from "../scripts/marketing/reel-tabla.mjs";
import { SPOTS_REEL, serieMeteo, prevision, simulacion } from "../scripts/marketing/reel-tabla-datos.mjs";
import { FILAS_REEL } from "../scripts/marketing/reel-tabla-captura.mjs";
import { TEXTOS as TEXTOS_ACIERTO } from "../scripts/marketing/reel-acierto.mjs";
import { MARCA_ENLACE } from "../scripts/marketing/calendario.mjs";
import { piezaSegura } from "../scripts/marketing/veto.mjs";
import { VARIABLES } from "../assets/js/tabla.js";
import { SPOTS_ES } from "../functions/prevision.js";
import { SPOTS_NZ } from "../functions/_lib/nz/spots-nz.js";

const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const palabras = (t) => String(t).replace(/\*/g, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const i18n = (idioma, clave) => leer(`assets/i18n/${idioma}.js`).match(new RegExp(`"${clave.replace(".", "\\.")}":\\s*"([^"]+)"`))[1];

test("tres idiomas con todos sus textos; pocas palabras por pantalla", () => {
  assert.deepEqual(IDIOMAS, ["es", "en", "pt"]);
  for (const idioma of IDIOMAS) {
    const T = TEXTOS[idioma];
    for (const k of ["nuevo", "gancho", "filas", "elige", "mapa", "tabla", "ejemplo", "cta", "web"]) assert.ok(String(T[k] || "").trim(), `${idioma}.${k}`);
    assert.ok(palabras(T.gancho) <= 4, `${idioma}: gancho de 4 palabras como mucho`);
    for (const k of ["filas", "elige"]) assert.ok(palabras(T[k]) <= 6, `${idioma}.${k}: ${T[k]}`);
    // La llamada es la común de los reels («Enlace en la bio · 14 días gratis»): 7.
    assert.ok(palabras(T.cta) <= 7, `${idioma}.cta: ${T.cta}`);
    assert.match(T.filas, /7/);
    assert.equal(T.web, "costaviva.org");
  }
});

test("el interruptor dice lo mismo que el de la app y la llamada es la de los otros reels", () => {
  for (const idioma of IDIOMAS) {
    assert.equal(`🗺️ ${TEXTOS[idioma].mapa}`, i18n(idioma, "tabla.vista_mapa"));
    assert.equal(`📋 ${TEXTOS[idioma].tabla}`, i18n(idioma, "tabla.vista_tabla"));
    assert.equal(TEXTOS[idioma].cta, TEXTOS_ACIERTO[idioma].cta);
  }
});

test("pt: português europeu com «você» (nada de tu)", () => {
  const todo = textosVisibles("pt");
  assert.doesNotMatch(todo, /\b(escolhe|experimenta|vês|tu|teu|tua)\b/i);
  assert.match(todo, /\b(si|você|Escolha|Experimente)\b/);
});

test("el post: enlace, aviso de datos de ejemplo, sin números de los datos ni precio ni claims", () => {
  for (const idioma of IDIOMAS) {
    const cap = captionTabla(idioma);
    assert.ok(cap.includes(MARCA_ENLACE), `${idioma}: lleva {ENLACE}`);
    assert.match(cap, /ejemplo|example|exemplo/);
    assert.match(cap, /#costaviva\b/);
    // Solo los números del producto: 4 h, 7 días, 14 días.
    const numeros = (cap.replace(MARCA_ENLACE, "").match(/\d+(?:[.,]\d+)?/g) || []).sort();
    assert.deepEqual([...new Set(numeros)].sort(), ["14", "4", "7"], `${idioma}: ${numeros}`);
    for (const t of [cap, textosVisibles(idioma)]) {
      assert.doesNotMatch(t, /€|\$|precio|price|preço|la primera|the first|a primeira|mejor app|best app|garantiz|guarantee|garant/i);
      assert.doesNotMatch(t, /\b(undefined|NaN|null)\b/);
    }
  }
  // NZ: la tabla no tiene marea por horas (CLAUDE.md, «Límites conocidos»).
  assert.doesNotMatch(captionTabla("en"), /tide/i);
  assert.match(captionTabla("es"), /marea/);
  // Lo que dice el post existe en la tabla: −4 h a +7 días, ⓘ, interruptor.
  assert.match(captionTabla("es"), /4 horas antes hasta 7 días/);
  for (const idioma of IDIOMAS) assert.ok(CAPTION[idioma].some((l) => l.startsWith("ⓘ")));
});

test("las filas del reel y las resaltadas son variables de la tabla de verdad", () => {
  const ids = VARIABLES.map((v) => v.id);
  for (const id of [...FILAS_REEL, ...FILAS_CLAVE]) assert.ok(ids.includes(id), id);
  for (const id of FILAS_CLAVE) assert.ok(FILAS_REEL.includes(id), id);
});

test("spots públicos de la app (sin sitios secretos ni de usuarios)", () => {
  const publicos = new Map([...SPOTS_ES, ...SPOTS_NZ].map((s) => [s.slug, s]));
  for (const idioma of IDIOMAS) {
    const s = SPOTS_REEL[idioma];
    for (const p of [s, ...s.vecinos]) {
      const real = publicos.get(p.slug);
      assert.ok(real, `${idioma}: ${p.slug} no es un spot público`);
      assert.equal(p.nombre, real.nombre);
      assert.ok(Math.abs(p.lat - real.lat) < 1e-6 && Math.abs(p.lon - real.lon) < 1e-6, p.slug);
    }
  }
  assert.equal(SPOTS_REEL.es.slug, "bakio");
  assert.equal(SPOTS_REEL.en.nombre, "Raglan");
  assert.equal(SPOTS_REEL.en.zona, "Pacific/Auckland");
  assert.equal(SPOTS_REEL.pt.zona, "Europe/Lisbon");
  assert.equal(SPOTS_REEL.pt.slug, "peniche");
});

test("datos de ejemplo: deterministas, con todas las filas y sin marea en NZ", () => {
  const ahora = Date.parse("2026-12-12T08:00:00Z");
  const url = "/meteo/marine?latitude=43.4297&longitude=-2.8103&hourly=wave_height,sea_level_height_msl,windspeed_10m";
  const zona = SPOTS_REEL.es.zona;
  const a = serieMeteo(url, { ahora, zona });
  assert.deepEqual(a, serieMeteo(url, { ahora, zona }));
  assert.equal(a.hourly.time.length, 24 * 13);
  assert.ok(a.hourly.wave_height.every(Number.isFinite));
  assert.ok(a.hourly.sea_level_height_msl.every(Number.isFinite));
  // Hay de todo: el viento pasa de flojo a fuerte (para que se vean los colores).
  assert.ok(Math.max(...a.hourly.windspeed_10m) > 30 && Math.min(...a.hourly.windspeed_10m) < 12);
  const nz = serieMeteo(url.replace("43.4297", "-37.79952").replace("-2.8103", "174.86666"), { ahora, zona: SPOTS_REEL.en.zona });
  assert.ok(nz.hourly.sea_level_height_msl.every((v) => v === null));
  const p = prevision(SPOTS_REEL.es, { ahora });
  assert.deepEqual(p.spots.map((s) => s.slug), ["bakio", "mundaka", "plentzia", "lekeitio"]);
  assert.equal(simulacion(SPOTS_REEL.en, { ahora }).region, "nz");
});

test("desplazamiento de la tabla: siempre hacia delante, rápido en el gancho", () => {
  const FPS = 30;
  let antes = -1;
  for (let n = 0; n < 6 * FPS; n++) { const x = desplazamiento(n / FPS); assert.ok(x > antes || n === 0); antes = x; }
  assert.ok(desplazamiento(1.5) / 1.5 > (desplazamiento(4) - desplazamiento(1.5)) / 2.5, "más deprisa en el gancho que con el foco");
  assert.equal(DURACION_TABLA, 8);
  assert.ok(MOMENTOS_HOJA.length === 6 && MOMENTOS_HOJA.every((s) => s >= 0 && s < DURACION_TABLA));
});

test("mapa: la costa del repo con la atribución de OpenStreetMap y los nombres de los spots", () => {
  for (const idioma of IDIOMAS) {
    const svg = mapaSvg(SPOTS_REEL[idioma], { ancho: 390, alto: 438 });
    assert.match(svg, /^<svg /);
    assert.match(svg, /© OpenStreetMap contributors/);
    assert.match(svg, /<path d="M/);
    assert.ok(svg.includes(`>${SPOTS_REEL[idioma].nombre.replace(/\s*\(PT\)$/, "")}<`));
    const pieza = piezaTabla(idioma, { movil: { width: 390 }, clip: { width: 390, height: 438 }, filas: {} }, svg);
    assert.equal(pieza.textos, TEXTOS[idioma]);
  }
  assert.throws(() => piezaTabla("fr", {}, ""));
});

test("plantilla: nada en las zonas que tapa Instagram (arriba 250 px, abajo 350 px) y sin red", () => {
  const html = leer("scripts/marketing/plantillas/reel-tabla.html");
  for (const sel of ["#nuevo", "#t1", "#t2", "#t3", "#switch", "#tarjeta", "#final"]) {
    const m = html.match(new RegExp(`${sel.replace("#", "#")} \\{[^}]*?top: (\\d+)px`));
    assert.ok(m, sel);
    assert.ok(Number(m[1]) >= 250, `${sel} empieza a ${m[1]} px`);
  }
  // El cierre (logo 280 + nombre + llamada + web) acaba antes de 1570 px.
  const final = Number(html.match(/#final \{[^}]*top: (\d+)px/)[1]);
  assert.ok(final + 280 + 30 + 140 + 70 + 140 + 46 + 100 < 1570);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/, "sin nada de fuera");
  assert.match(html, /Fraunces/);
  assert.match(html, /Atkinson/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});

test("workflow: tipo «tabla» con su idioma, sin tocar los otros tipos", () => {
  const wf = leer(".github/workflows/robot-reel-instagram.yml");
  assert.match(wf, /elif \[ "\$TIPO_REEL" = "tabla" \]; then/);
  assert.match(wf, /node reel-tabla\.mjs --idioma "\$IDIOMA"/);
  for (const t of ["blackfriday", "calamar", "acierto", "galicia", "normas", "region", "finde", "visibilidad", "peces"]) assert.match(wf, new RegExp(`"\\$TIPO_REEL" = "${t}"`));
  assert.match(wf, /tabla = /, "el input tipo lo explica");
});

test("la pieza pasa las barreras de la publicación con veto (reel sin clip)", () => {
  for (const idioma of ["es", "en"]) {
    const url = `https://costaviva.org/${rutaReel("2026-12-12", idioma)}`;
    const texto = captionTabla(idioma).split(MARCA_ENLACE).join("costaviva.org/empieza?utm_campaign=x");
    assert.deepEqual(piezaSegura({ publicUrl: url, captionInstagram: texto, captionFacebook: texto, esReel: true, clip: null }), { ok: true });
  }
  assert.equal(campanaDeTabla("2026-12-12", "es"), "20261212-reel-tabla");
  assert.equal(campanaDeTabla("2026-12-12", "en"), "20261212-reel-tabla-nz");
  assert.equal(campanaDeTabla("2026-12-12", "pt"), "20261212-reel-tabla-pt");
  assert.equal(rutaReel("2026-12-12", "pt"), "assets/marketing/reels/2026-12-12-tabla-pt.mp4");
});

test("la captura reconoce las filas por la ⓘ de verdad de la tabla y esconde lo que va encima", () => {
  // Si tabla-vista.js cambia cómo pinta la ⓘ o la hoja gana bloques encima de
  // la tabla, el reel sale sin foco en las filas o sin tabla a la vista.
  const captura = leer("scripts/marketing/reel-tabla-captura.mjs");
  assert.match(leer("assets/js/tabla-vista.js"), /InfoPop\.boton\(`tabla\.info\.\$\{id\}`/);
  assert.match(leer("assets/js/info-pop.js"), /data-info="/);
  assert.match(captura, /\[data-info="tabla\.info\.\$\{id\}"\]/);
  for (const id of ["detalleFicha", "desplazaTabla"]) {
    assert.match(leer("tabla.html"), new RegExp(`id="${id}"`));
    assert.match(captura, new RegExp(`#${id}`));
  }
});
