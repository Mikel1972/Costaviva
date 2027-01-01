// Tests de idiomas (assets/js/i18n.js, assets/i18n/es.js, en.js y pt.js;
// 2026-10-09, portugués europeo desde el 2026-10-11).
//
// Lo que protegen:
//   1. Cobertura: ninguna clave en español sin inglés NI SIN PORTUGUÉS, ni
//      al revés, con las mismas variables {x} y los mismos plurales.
//   2. Nada sin traducir en las páginas que ya tienen idiomas: todo texto y
//      todo title/aria-label/placeholder/alt del HTML lleva su data-i18n*
//      (salvo la lista de EXCEPCIONES: marcas, unidades...), y ninguna
//      traducción inglesa es igual a la española salvo IGUALES_PERMITIDOS.
//   3. No regresión en español: el texto de es.js de cada data-i18n* es
//      exactamente el que trae el HTML (lo que se ve hoy), y los textos que
//      el JS pinta con I18n.t() dan, en español, lo de siempre.
//   4. El núcleo: t() con variables y plurales, orden de elección del idioma,
//      números con coma/punto, unidades, datos por idioma.
// Sin red ni DOM: corre en tests.yml.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ATRIBUCIONES_HTML } from "../functions/_lib/fuentes.js";
import { analizarHtml, sinTraducir, leerDiccionario, limpio, desescapar, htmlInterior, ATRIBUTOS_TRADUCIBLES } from "./i18n-html.js";

const { I18n } = await import("../assets/js/i18n-modulo.js");
const ES = leerDiccionario(new URL("../assets/i18n/es.js", import.meta.url));
const EN = leerDiccionario(new URL("../assets/i18n/en.js", import.meta.url));
const PT = leerDiccionario(new URL("../assets/i18n/pt.js", import.meta.url));
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");

// Páginas de la app ya traducidas. admin.html se queda en español a propósito.
export const PAGINAS_I18N = ["index.html", "diario.html", "tabla.html", "alarma.html", "grupos.html", "comunidad.html", "login.html", "suscripcion.html", "empieza.html"];
// Sin menú de cuenta: el idioma se cambia desde las demás páginas.
const SIN_SELECTOR = new Set(["suscripcion.html", "empieza.html"]);

// Textos del HTML que se quedan igual en los dos idiomas.
const EXCEPCIONES = new Set(["Costaviva", "0 km/h", "54+ km/h", "Open-Meteo", "WhatsApp", "Pexels"]);
// Claves cuya traducción inglesa coincide con la española (nombres propios,
// unidades, palabras iguales en los dos idiomas).
const IGUALES_PERMITIDOS = new Set([
  "hoja.nota_premium",
  "empieza.cookies", // «Cookies» es igual en los tres idiomas (2026-12-17)
  "escamas.pais.pt", // «Portugal» es igual en español e inglés (Escamas, 2026-12-24)
  // Nombres propios de comunidades y regiones, iguales en español e inglés (2026-12-17).
  "mapa.norma.j.es_cb", "mapa.norma.j.es_as", "mapa.norma.j.es_ga", "mapa.norma.j.es_mc", "mapa.norma.j.pt", "mapa.norma.j.pt_ac", "mapa.norma.j.pt_ma", "mapa.panel.rahui_titulo",
  "susc.bf_ph_codigo", "mapa.panel.banda_mas3", "comun.admin", "prec.premium", "prec.premium_region", "mapa.capa.spots", "mapa.caudal.normal", "mapa.rio.humedad",
  "mapa.marea.coef", "mapa.va.natural", "va.ola.rango", "va.region.atlantico_norte", "va.region.portugal",
  "va.region.madeira", "diario.puertos.r.atlantico_norte", "diario.puertos.r.portugal", "diario.puertos.r.madeira", "diario.puertos.r.azores", "rayos.lugar_spot", "lluvia.radar", "corriente.ley_tramo",
  "login.region.cantabria", "login.region.asturias", "login.region.galicia", "login.region.portugal",
  // Selector de región del mapa (NZ, 2026-10-11): "New Zealand" en los dos.
  "mapa.region.nz", "mapa.region.chip_nz", "mapa.region.pt",
  // Preferencias (2026-10-12): "Imperial" se escribe igual.
  "comun.pref.imperial",
]);

const variables = (v) => [...new Set(JSON.stringify(v).match(/\{\w+\}/g) || [])].sort();

test("cobertura: mismas claves en es y pt, con las mismas variables y plurales", () => {
  const ke = Object.keys(ES), kp = Object.keys(PT);
  assert.deepEqual(ke.filter((k) => !(k in PT)), [], "claves en español sin portugués");
  assert.deepEqual(kp.filter((k) => !(k in ES)), [], "claves en portugués sin español");
  for (const k of ke) {
    assert.equal(typeof ES[k], typeof PT[k], `${k}: uno es plural y el otro no`);
    if (typeof ES[k] === "object") assert.deepEqual(Object.keys(PT[k]).sort(), ["one", "other"], `${k}: plurales distintos`);
    assert.deepEqual(variables(ES[k]), variables(PT[k]), `${k}: variables distintas`);
    assert.ok(String(JSON.stringify(PT[k])).replace(/[{}"\s]/g, "").length > 0, `${k}: vacía`);
    // Mismo marcado (negritas, enlaces) que en español.
    const etiquetas = (v) => (JSON.stringify(v).match(/<\/?[a-z]+/g) || []).sort().join();
    assert.equal(etiquetas(PT[k]), etiquetas(ES[k]), `${k}: etiquetas HTML distintas`);
  }
});

test("nada en español dentro de pt.js (pocas iguales y sin palabras castellanas)", () => {
  const iguales = Object.keys(ES).filter((k) => JSON.stringify(ES[k]) === JSON.stringify(PT[k]));
  assert.ok(iguales.length < Object.keys(ES).length * 0.12, `demasiadas claves iguales al español (${iguales.length})`);
  // Sin contar los pronombres pegados del portugués (tê-las, devolvê-los).
  const castellano = /[ñ¿¡]|(?<![\p{L}-])(y|del|los|las|hoy|mañana|ahora|sin|muy|hay|pero|también|puedes|tienes|estás|aquí|cuando|desde la|el mapa|la marea)(?![\p{L}-])/iu;
  const nombres = /Puertos del Estado|Augas de Galicia|Confederaciones Hidrográficas|Peñas|Diputación|Ayuntamiento|Golfo de Cádiz/g;
  const sospechosas = Object.entries(PT).filter(([, v]) => castellano.test(JSON.stringify(v).replace(/<[^>]+>/g, "").replace(nombres, "")));
  assert.deepEqual(sospechosas.map(([k]) => k), [], "texto en español dentro de pt.js");
});

test("cobertura: mismas claves en es y en, con las mismas variables y plurales", () => {
  const ke = Object.keys(ES), kn = Object.keys(EN);
  assert.deepEqual(ke.filter((k) => !(k in EN)), [], "claves en español sin inglés");
  assert.deepEqual(kn.filter((k) => !(k in ES)), [], "claves en inglés sin español");
  for (const k of ke) {
    assert.equal(typeof ES[k], typeof EN[k], `${k}: uno es plural y el otro no`);
    if (typeof ES[k] === "object") assert.deepEqual(Object.keys(ES[k]).sort(), Object.keys(EN[k]).sort(), `${k}: plurales distintos`);
    assert.deepEqual(variables(ES[k]), variables(EN[k]), `${k}: variables distintas`);
    assert.ok(String(JSON.stringify(EN[k])).replace(/[{}"\s]/g, "").length > 0, `${k}: vacía`);
  }
});

test("nada en español en el diccionario inglés (salvo las iguales permitidas)", () => {
  const iguales = Object.keys(ES).filter((k) => JSON.stringify(ES[k]) === JSON.stringify(EN[k]));
  assert.deepEqual(iguales.filter((k) => !IGUALES_PERMITIDOS.has(k)), [], "traducción igual al español");
  // Señales de español que no deberían aparecer en inglés.
  const espanol = /[ñ¿¡]|\b(de la|del|los|las|para|hoy|mañana|ahora mismo|sin datos)\b/i;
  const sospechosas = Object.entries(EN).filter(([k, v]) => espanol.test(JSON.stringify(v).replace(/<[^>]+>/g, "").replace(/Peñas|España|Augas de Galicia|Puertos del Estado|Diputación|Ayuntamiento/g, "")));
  assert.deepEqual(sospechosas.map(([k]) => k), [], "texto en español dentro de en.js");
});

for (const pagina of PAGINAS_I18N) {
  const src = leer(pagina);

  test(`${pagina}: ningún texto de interfaz sin traducir`, () => {
    const faltan = sinTraducir(src).filter((r) => !EXCEPCIONES.has(r.texto)).map((r) => `${r.tipo}: ${r.texto}`);
    assert.deepEqual(faltan, []);
  });

  test(`${pagina}: en español se ve exactamente lo de hoy (es.js = texto del HTML)`, () => {
    const { elementos } = analizarHtml(src);
    let n = 0;
    for (const el of elementos) {
      const k = el.attrs["data-i18n"];
      if (k !== undefined) {
        assert.ok(k in ES, `${pagina}: falta la clave ${k}`);
        assert.equal(limpio(desescapar(htmlInterior(src, el))), limpio(ES[k]), `${pagina}: ${k}`);
        n++;
      }
      const kh = el.attrs["data-i18n-html"];
      if (kh !== undefined) {
        assert.equal(limpio(htmlInterior(src, el)), limpio(ES[kh]), `${pagina}: ${kh}`);
        n++;
      }
      for (const a of ATRIBUTOS_TRADUCIBLES) {
        const ka = el.attrs[`data-i18n-${a}`];
        if (ka === undefined) continue;
        assert.equal(limpio(el.attrs[a]), limpio(ES[ka]), `${pagina}: ${ka} (${a})`);
        n++;
      }
    }
    assert.ok(n > (pagina === "empieza.html" ? 15 : 20), `${pagina}: casi sin marcas de idioma (${n})`);
  });

  test(`${pagina}: carga los diccionarios y el núcleo antes que ningún otro script, y tiene el selector`, () => {
    // Desde 2027-01-01 solo es.js (el respaldo): i18n.js pide él mismo, en
    // ese sitio, el diccionario del idioma si no es el español (pantalla en
    // blanco con poca cobertura: ~100 KB menos antes del primer pintado).
    const i = src.indexOf('<script src="/assets/i18n/es.js"></script>');
    const k = src.indexOf('<script src="/assets/js/i18n.js"></script>');
    assert.ok(i > 0 && i < k, "orden es.js, i18n.js");
    assert.equal(src.slice(i, k), '<script src="/assets/i18n/es.js"></script>\n', "i18n.js justo después de es.js");
    assert.doesNotMatch(src, /<script[^>]+assets\/i18n\/(en|pt)\.js/, "en.js y pt.js los pide i18n.js solo si hacen falta");
    // Excepciones: el salto al login sin sesión de index.html (2026-11-23,
    // PageSpeed) y el aviso de errores del navegador (2026-12-02), que va
    // antes para ver también los errores de los diccionarios.
    assert.equal(src.slice(0, i).replace(/<script id="sin-sesion">[\s\S]*?<\/script>/, "").replace('<script src="/assets/js/errores-navegador.js"></script>', "").indexOf("<script"), -1, "hay un <script> antes de los idiomas");
    if (!SIN_SELECTOR.has(pagina)) assert.match(src, /<div[^>]* data-i18n-selector><\/div>/, "falta el selector de idioma");
    assert.doesNotMatch(src, /\son[a-z]{3,}\s*=\s*["'`]/i, "sin on*= (CSP)");
  });
}

// Todas las claves que el código pide con I18n.t("...")/t("...")/tr("...")
// existen; y en los scripts clásicos con texto de respaldo, ese texto es el de es.js.
const FICHEROS_JS = ["index.html", ...readdirSync(new URL("../assets/js/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => `assets/js/${f}`)];
test("toda clave usada en el código existe en es.js", () => {
  const faltan = [];
  for (const f of FICHEROS_JS) {
    const s = leer(f);
    for (const m of s.matchAll(/(?:I18n\.t|\btr|(?<![\w.])t)\("([a-z_]+\.[\w.]*\w)"/g)) if (!(m[1] in ES)) faltan.push(`${f}: ${m[1]}`);
    for (const m of s.matchAll(/\btr\("([\w.]+)", ("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')[,)]/g)) {
      assert.equal(ES[m[1]], Function(`return ${m[2]}`)(), `${f}: el respaldo de ${m[1]} no es el texto de es.js`);
    }
  }
  assert.deepEqual(faltan, []);
  // meteo.js compone "meteo.atrib." + fuente: su español es el de fuentes.js.
  for (const [f, html] of Object.entries(ATRIBUCIONES_HTML)) assert.equal(ES[`meteo.atrib.${f}`], html, f);
  // Claves que se componen en el código (`va.luz.${luz}`...): todas las variantes.
  for (const k of ["va.luz.alba", "va.luz.ocaso", "va.luz.dia", "va.luz.noche", "va.marea.repunte", "va.marea.subiendo",
    "va.marea.bajando", "va.presion.bajando", "va.presion.subiendo", "va.presion.estable", "va.rio.bajo", "va.rio.normal",
    "va.rio.alto", "cc.clorofila.baja", "cc.clorofila.moderada", "cc.clorofila.alta"]) assert.ok(k in ES, k);
});

test("t(): variables, plurales, idioma pedido, respaldo en español y clave desconocida", () => {
  assert.equal(I18n.idioma(), "es", "en node (sin DOM) siempre español");
  assert.equal(I18n.t("mapa.vigencia.hace", { minutos: 5 }), "actualizado hace 5 min");
  assert.equal(I18n.t("mapa.vigencia.hace", { minutos: 5 }, "en"), "updated 5 min ago");
  assert.equal(I18n.t("comun.n_dias", { n: 1 }, "en"), "1 day");
  assert.equal(I18n.t("comun.n_dias", { n: 3 }, "en"), "3 days");
  // La distancia llega ya con su unidad (I18n.distancia, preferencias del usuario).
  assert.equal(I18n.t("rayos.conteo", { n: 1, min: 5, km: "100 km" }), "1 rayo en los últimos 5 min a menos de 100 km.");
  assert.equal(I18n.t("rayos.conteo", { n: 2, min: 5, km: "100 km" }, "en"), "2 strikes in the last 5 min within 100 km.");
  assert.equal(I18n.t("no.existe"), "no.existe");
  assert.equal(I18n.t("mapa.vigencia.hace", {}), "actualizado hace {minutos} min", "sin la variable se ve el hueco");
});

test("elegir idioma: a mano > perfil > región > navegador > español", () => {
  assert.equal(I18n.elegirIdioma({ guardado: "en", perfil: "es", region: "cantabrico", navegador: "es-ES" }), "en");
  assert.equal(I18n.elegirIdioma({ guardado: null, perfil: "en", region: "cantabrico", navegador: "es-ES" }), "en");
  assert.equal(I18n.elegirIdioma({ guardado: null, perfil: "es", region: "nueva_zelanda", navegador: "en-NZ" }), "es");
  // El caso de Mikel: español con el móvil en inglés, en España -> español.
  assert.equal(I18n.elegirIdioma({ region: "cantabrico", navegador: "en-US" }), "es");
  assert.equal(I18n.elegirIdioma({ region: "canarias", navegador: "en-GB" }), "es");
  // Portugal, Azores y Madeira en portugués (2026-10-11), aunque el navegador diga otra cosa.
  assert.equal(I18n.elegirIdioma({ region: "portugal", navegador: "pt-PT" }), "pt");
  assert.equal(I18n.elegirIdioma({ region: "azores", navegador: "en-GB" }), "pt");
  assert.equal(I18n.elegirIdioma({ region: "madeira", navegador: "es-ES" }), "pt");
  // Sin región, un navegador en portugués (también de Brasil: la app solo tiene el europeo).
  assert.equal(I18n.elegirIdioma({ region: null, navegador: "pt-PT" }), "pt");
  assert.equal(I18n.elegirIdioma({ region: null, navegador: "pt-BR" }), "pt");
  // ?lang= del enlace (2026-12-13, bios /nz y /pt): por encima del perfil y la región, por debajo de lo elegido a mano.
  assert.equal(I18n.elegirIdioma({ url: "en", perfil: null, region: "cantabrico", navegador: "es-ES" }), "en");
  assert.equal(I18n.elegirIdioma({ url: "pt", perfil: "es", region: "nueva_zelanda" }), "pt");
  assert.equal(I18n.elegirIdioma({ guardado: "es", url: "en" }), "es");
  assert.equal(I18n.elegirIdioma({ url: "xx", region: "nueva_zelanda" }), "en");
  assert.equal(I18n.elegirIdioma({ guardado: "es", region: "portugal" }), "es", "lo elegido a mano manda");
  // Nueva Zelanda en inglés, aunque el navegador diga español.
  assert.equal(I18n.elegirIdioma({ region: "nueva_zelanda", navegador: "es-ES" }), "en");
  // Sin región conocida, el navegador; y si no, español.
  assert.equal(I18n.elegirIdioma({ region: null, navegador: "en-NZ" }), "en");
  assert.equal(I18n.elegirIdioma({ guardado: "xx", navegador: "fr-FR" }), "es");
  assert.equal(I18n.elegirIdioma({}), "es");
});

test("región para el idioma: la última conocida > zona horaria del dispositivo; tablas = regiones.js", async () => {
  assert.equal(I18n.regionInicial({ guardada: "nueva_zelanda", zona: "Europe/Madrid" }), "nueva_zelanda");
  assert.equal(I18n.regionInicial({ guardada: null, zona: "Europe/Madrid" }), "cantabrico");
  assert.equal(I18n.regionInicial({ zona: "Atlantic/Canary" }), "canarias");
  assert.equal(I18n.regionInicial({ zona: "Pacific/Auckland" }), "nueva_zelanda");
  assert.equal(I18n.idiomaDeRegion(I18n.regionInicial({ zona: "Europe/Lisbon" })), "pt");
  assert.equal(I18n.idiomaDeRegion(I18n.regionInicial({ zona: "Atlantic/Azores" })), "pt");
  assert.equal(I18n.idiomaDeRegion(I18n.regionInicial({ zona: "Atlantic/Madeira" })), "pt");
  assert.equal(I18n.regionInicial({ guardada: "marte", zona: "America/New_York" }), null);
  const { REGIONES, regionPorCoordenadas } = await import("../assets/js/regiones.js");
  // Cada región de regiones.js con su idioma, y nada más. Salvo Florida
  // (EE. UU., 2026-12-24, oculta): su idioma lo decide la vista (/?region=us,
  // inglés de EE. UU. o castellano elegido), nunca la región recordada ni la
  // zona horaria del dispositivo, para que nada de EE. UU. cambie la app de
  // quien está en España ni se vea fuera de esas vistas.
  const visibles = Object.fromEntries(Object.entries(REGIONES).filter(([id]) => id !== "florida"));
  assert.equal(I18n.IDIOMA_POR_REGION.florida, undefined);
  assert.equal(I18n.REGION_POR_ZONA["America/New_York"], undefined);
  assert.deepEqual(Object.keys(I18n.IDIOMA_POR_REGION).sort(), Object.keys(visibles).sort());
  for (const [id, r] of Object.entries(visibles)) {
    assert.equal(I18n.IDIOMA_POR_REGION[id], r.idioma, id);
    for (const z of [r.zona, r.zonaOficial]) assert.equal(I18n.idiomaDeRegion(I18n.REGION_POR_ZONA[z]), r.idioma, `${id}: zona ${z}`);
  }
  // Un spot de Nueva Zelanda (Auckland) y uno de Bizkaia.
  assert.equal(I18n.idiomaDeRegion(regionPorCoordenadas(-36.85, 174.76)), "en");
  assert.equal(I18n.idiomaDeRegion(regionPorCoordenadas(43.43, -2.81)), "es");
  assert.equal(I18n.idiomaDeRegion(regionPorCoordenadas(28.14, -15.43)), "es");
  // Lisboa (Cascais), Ponta Delgada y Funchal.
  assert.equal(I18n.idiomaDeRegion(regionPorCoordenadas(38.69, -9.42)), "pt");
  assert.equal(I18n.idiomaDeRegion(regionPorCoordenadas(37.74, -25.67)), "pt");
  assert.equal(I18n.idiomaDeRegion(regionPorCoordenadas(32.64, -16.92)), "pt");
});

test("números y unidades: coma en español, punto en inglés; km/h y nudos; °C; m", () => {
  assert.equal(I18n.num(1.25, 1, "es"), "1,3");
  assert.equal(I18n.num(1.25, 1, "en"), "1.3");
  assert.equal(I18n.num(17.04, undefined, "es"), "17");
  assert.equal(I18n.num(0.5, undefined, "es"), "0,5");
  assert.equal(I18n.temp(17.36, 1, "en"), "17.4 °C");
  assert.equal(I18n.temp(17.36, 1, "es"), "17,4 °C");
  assert.equal(I18n.metros(1.5, 1, "en"), "1.5 m");
  assert.equal(I18n.velocidad(18.5, "kmh", "en"), "19 km/h");
  assert.equal(I18n.velocidad(18.52, "nudos", "en"), "10 kn");
  assert.equal(I18n.velocidad(18.52, "nudos", "es"), "10 nudos");
  assert.equal(I18n.decimal("0.2", "es"), "0,2");
  assert.equal(I18n.locale("en"), "en-NZ");
  assert.equal(I18n.locale("es"), "es-ES");
  assert.deepEqual(I18n.mesesCortos("es").slice(0, 3), ["ene", "feb", "mar"]);
  assert.deepEqual(I18n.mesesCortos("en").slice(0, 3), ["Jan", "Feb", "Mar"]);
  // Portugués: coma decimal, nós, pt-PT.
  assert.equal(I18n.num(1.25, 1, "pt"), "1,3");
  assert.equal(I18n.temp(17.36, 1, "pt"), "17,4 °C");
  assert.equal(I18n.decimal("0.2", "pt"), "0,2");
  assert.equal(I18n.usaComa("pt"), true);
  assert.equal(I18n.usaComa("en"), false);
  assert.equal(I18n.velocidad(18.52, "nudos", "pt"), "10 nós");
  assert.equal(I18n.locale("pt"), "pt-PT");
  assert.deepEqual(I18n.mesesCortos("pt").slice(0, 3), ["jan", "fev", "mar"]);
  assert.equal(I18n.t("comun.n_dias", { n: 1 }, "pt"), "1 dia");
  assert.equal(I18n.t("comun.n_dias", { n: 3 }, "pt"), "3 dias");
  assert.equal(I18n.t("mapa.vigencia.hace", { minutos: 5 }, "pt"), "atualizado há 5 min");
});

test("datos por idioma (fase de datos): texto_en/_pt y nombres.en/pt si existen; si no, el español", () => {
  const veda = { texto: "veda de marzo", texto_en: "March closed season" };
  assert.equal(I18n.dato(veda, "texto", "en"), "March closed season");
  assert.equal(I18n.dato(veda, "texto", "es"), "veda de marzo");
  assert.equal(I18n.dato({ texto: "solo español" }, "texto", "en"), "solo español");
  assert.equal(I18n.nombre({ nombres: { es: "Lubina", en: "European sea bass" } }, "en"), "European sea bass");
  assert.equal(I18n.nombre({ nombres: { es: "Lubina" } }, "en"), "Lubina");
  // Portugués: campo_pt; si no, campo_en; si no, el español.
  const tres = { texto: "veda", texto_en: "closed season", texto_pt: "defeso" };
  assert.equal(I18n.dato(tres, "texto", "pt"), "defeso");
  assert.equal(I18n.dato({ texto: "veda", texto_en: "closed season" }, "texto", "pt"), "closed season");
  assert.equal(I18n.dato({ texto: "veda", texto_en: "closed season", texto_pt: "" }, "texto", "pt"), "closed season");
  assert.equal(I18n.dato({ texto: "veda" }, "texto", "pt"), "veda");
  assert.equal(I18n.dato(tres, "texto", "en"), "closed season", "el inglés no mira el portugués");
  assert.equal(I18n.dato(tres, "texto", "es"), "veda");
  assert.equal(I18n.nombre({ nombres: { es: "Lubina", en: "European sea bass", pt: "Robalo-legítimo" } }, "pt"), "Robalo-legítimo");
  assert.equal(I18n.nombre({ nombres: { es: "Pargo (NZ)", en: "Snapper", pt: null } }, "pt"), "Snapper");
  assert.equal(I18n.nombre({ nombres: { es: "Lubina" } }, "pt"), "Lubina");
});

test("motivos del índice por clave: en español lo de siempre, en inglés traducidos", async () => {
  const VA = await import("../assets/js/ventana-actividad.js");
  const datos = JSON.parse(leer("assets/datos/especies.json"));
  const especie = datos.especies.find((e) => e.id === "lubina") || datos.especies[0];
  const horas = Array.from({ length: 48 }, (_, i) => ({
    hora: `2026-10-0${i < 24 ? 8 : 9}T${String(i % 24).padStart(2, "0")}:00`,
    nivelMar: 1.6 * Math.sin((i * 2 * Math.PI) / 12.4), ola: 1.2, viento: 45, vientoDir: 300, tempAgua: 17.4, presion: 1016 - i * 0.6, lluvia: 0,
  }));
  const r = VA.calcularVentana(especie, datos.reglas_por_defecto, horas, { lat: 43.43, lon: -2.81, modalidad: "costa" })[30];
  const conClave = r.razones.filter((x) => x.clave);
  assert.ok(conClave.length >= 3, "los motivos base llevan su clave");
  for (const x of conClave) {
    // vars lleva los números en métrico; la unidad la pone textoMotivo (preferencias).
    assert.equal(x.texto, VA.textoMotivo(x.clave, x.vars, "es"), "en español, el texto es el de la clave");
    assert.equal(x.textoEs, x.texto);
    assert.notEqual(VA.textoMotivo(x.clave, x.vars, "en"), x.texto, `${x.clave}: sin traducir`);
  }
  // Puntos clave, letra por letra como antes de los idiomas.
  assert.ok(r.razones.some((x) => x.texto === "viento fuerte (45 km/h WNW)"), "con la dirección (2026-11-06)");
  assert.ok(r.razones.some((x) => x.texto === "mar de 1-1,5 m"));
  assert.ok(r.razones.some((x) => x.texto === "agua a 17,4 °C, cerca de su óptimo (" + especie.temperatura_agua.rango.join("-") + ")" || x.factor !== "temperatura"));
  assert.equal(VA.textoMotivo("va.ola.mar_de", { a: 1, b: 1.5 }, "en"), "1-1.5 m sea");
  // Motivos guardados antes de las unidades (números ya escritos, "1,5"): igual.
  assert.equal(VA.textoMotivo("va.ola.mar_de", { a: "1", b: "1,5" }, "es"), "mar de 1-1,5 m");
  assert.equal(VA.textoMotivo("va.viento.fuerte", { v: 45 }, "es"), "viento fuerte (45 km/h)");
  assert.equal(VA.NOMBRE_MODALIDAD.costa, "Desde costa");
  assert.equal(VA.textoMeses([1, 2, 3]), "ene–mar");
  // Lo interno se reconoce aunque el texto esté en inglés.
  const interno = [{ factor: "marea", texto: "almost no tide here (0.1 m): does not count", textoEs: "marea casi nula aquí (0,1 m): no cuenta", aporte: 3 }];
  assert.equal(VA.paraUsuario(interno).motivos.length, 0);
});

test("index.html en español: puntos clave del mapa, letra por letra", () => {
  const casos = {
    "mapa.panel.indice_mar": "ÍNDICE DE MAR COMBINADO",
    "mapa.panel.indice_pesca": "🎣 ÍNDICE DE PESCA (estimación)",
    "mapa.va.titulo": "⏱ VENTANA DE ACTIVIDAD POR HORAS",
    "mapa.aviso_rayos": "⚡ RIESGO DE RAYOS DETECTADO EN LA ZONA — no salir a roca/muelle hasta que pase",
    "comun.tab.diario": "Diario",
    "comun.menu.cerrar_sesion": "🚪 Cerrar sesión",
    "capas.varias.titulo": "CAPAS DEL MAR",
    "mapa.presion.bajando": "↓ bajando — buena señal, suelen animarse",
    "mapa.ip.mejor_ahora": "{modalidad} · mejor ahora: {especie}",
  };
  for (const [k, v] of Object.entries(casos)) assert.equal(ES[k], v, k);
  assert.equal(I18n.t("mapa.ip.mejor_ahora", { modalidad: "Desde costa", especie: "Lubina" }), "Desde costa · mejor ahora: Lubina");
  assert.equal(I18n.t("mapa.vigencia.caducado", { minutos: 75 }), "sin datos actuales (última respuesta hace 75 min, más de 1h)");
});

test("SEO /en/: hreflang de los idiomas que existen; sin alternos, sin hreflang (mismas canónicas)", async () => {
  const S = await import("../functions/_lib/seo/idiomas.js");
  const { documento } = await import("../functions/_lib/seo/base.js");
  assert.equal(S.PUBLICAR_EN, true, "las rutas /en/ (NZ) se publican desde el 2026-10-11");
  // Una página con versión en los dos idiomas: es, en y x-default (español).
  const ambos = S.enlacesHreflang("/spots/bakio", "https://costaviva.org", ["es", "en"]);
  assert.match(ambos, /hreflang="es" href="https:\/\/costaviva\.org\/spots\/bakio"/);
  assert.match(ambos, /hreflang="en" href="https:\/\/costaviva\.org\/en\/spots\/bakio"/);
  assert.match(ambos, /hreflang="x-default" href="https:\/\/costaviva\.org\/spots\/bakio"/);
  // Las de NZ, solo en inglés: en y x-default a la misma /en/.
  const nz = S.enlacesHreflang("/spots/nz-leigh", "https://costaviva.org", ["en"]);
  assert.match(nz, /hreflang="en" href="https:\/\/costaviva\.org\/en\/spots\/nz-leigh"/);
  assert.match(nz, /hreflang="x-default" href="https:\/\/costaviva\.org\/en\/spots\/nz-leigh"/);
  // Las de España (solo español): sin hreflang, como siempre.
  assert.equal(S.enlacesHreflang("/spots/bakio", "https://costaviva.org", ["es"]), "");
  assert.equal(S.rutaIdioma("/", "en"), "/en/");
  assert.deepEqual(S.idiomaDeRuta("/en/especies/lubina"), { idioma: "en", ruta: "/especies/lubina" });
  assert.deepEqual(S.idiomaDeRuta("/spots"), { idioma: "es", ruta: "/spots" });
  const html = documento({ titulo: "T", descripcion: "D", ruta: "/spots/bakio", cuerpo: "" });
  assert.match(html, /<html lang="es">/);
  assert.doesNotMatch(html, /hreflang/);
  assert.match(html, /<link rel="canonical" href="https:\/\/costaviva\.org\/spots\/bakio">\n<meta property="og:type"/);
  // En el sitemap, /en/ para NZ y el centro de formación (/en/aprende,
  // 2026-11-20: «todo lo que hagamos debe estar en todos los idiomas»).
  assert.ok((leer("sitemap.xml").match(/<loc>https:\/\/costaviva\.org\/en\/[^<]*<\/loc>/g) || []).every((l) => /\/en\/(spots|tides|species|aprende|privacy|terms|cookies|drain-the-sea)(\/|<)/.test(l)));
  // 2026-11-20 (espejo de idiomas): España y Portugal también en inglés y portugués.
  assert.match(leer("sitemap.xml"), /<loc>https:\/\/costaviva\.org\/en\/spots\/bakio<\/loc>/);
  const rutas = await import("../functions/_lib/rutas-publicas.js");
  assert.equal(rutas.esRutaPermitida("/en/spots/nz-leigh"), true);
});

test("Portugal en el alta y el SOS: prefijo +351 y las 4 primeras cifras del código postal", async () => {
  await import("../assets/js/region-pais.js");
  const RP = globalThis.RegionPais;
  for (const r of ["portugal", "azores", "madeira"]) {
    assert.equal(RP.esPT(r), true, r);
    assert.equal(RP.prefijoTelefono(r), "351", r);
    assert.equal(RP.numeroEmergencia(r), "112", r);
    assert.equal(RP.cifrasCodigoPostal(r), 4, r);
    assert.equal(RP.codigoPostalValido("1000", r), true, r);
    assert.equal(RP.codigoPostalValido("48001", r), false, r);
  }
  // España, igual que siempre.
  assert.equal(RP.prefijoTelefono("cantabrico"), "34");
  assert.equal(RP.cifrasCodigoPostal("cantabrico"), 5);
  assert.equal(RP.esPT("cantabrico"), false);
  assert.match(PT["alarma.prefijo_pt"], /\+351/);
});

test("datos en portugués: todo campo _en tiene su _pt, y nombre portugués o científico en las especies europeas", () => {
  const datos = JSON.parse(leer("assets/datos/especies.json"));
  const faltan = [];
  const recorrer = (o, ruta) => {
    if (Array.isArray(o)) return o.forEach((x, i) => recorrer(x, `${ruta}[${i}]`));
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (k.endsWith("_en") && typeof v === "string" && !(typeof o[`${k.slice(0, -3)}_pt`] === "string" && o[`${k.slice(0, -3)}_pt`])) faltan.push(`${ruta}.${k}`);
      recorrer(v, `${ruta}.${k}`);
    }
  };
  recorrer(datos, "");
  assert.deepEqual(faltan, []);
  assert.match(datos.aviso_legal_pt, /Diário da República/);
  // Especies de España y Portugal: nombre portugués (o el científico si no hay uno seguro).
  // Sin nombre científico en los datos, no se puede poner ninguno: se queda el español.
  const sinCientifico = new Set(["urta", "medregal", "bicuda", "palometa"]);
  const sinPt = datos.especies.filter((e) => e.pais !== "nz" && !e.nombres.pt && !sinCientifico.has(e.id)).map((e) => e.id);
  assert.deepEqual(sinPt, []);
  for (const e of datos.especies) if (e.nombres_nota_pt) assert.ok(e.nombres.pt, e.id);
});
