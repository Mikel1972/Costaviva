// test/ficha-lugar.test.js — ficha del sitio en /tabla (2026-12-09, Mikel:
// «en tabla no podemos ver ni los sitios, ni las cámaras, ni qué especies
// pescar o qué no pescar»): especies del mes con talla y veda (orden del
// mapa), cámara propia (copia de WEBCAMS_HLS igual a la de index.html),
// zonas sin pesca cerca, licencia, «Ver en el mapa» (ida y vuelta con
// index.html) y bloques plegables recordados. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as FL from "../assets/js/ficha-lugar.js";
import * as T from "../assets/js/tabla.js";
import { camarasExternasVisibles, htmlCamarasTerceros, camarasExternasDeSpot, claveSalud } from "../assets/js/camaras-externas.js";
import { zonasCercaDe, distanciaZonaKm, regionZonasDe } from "../assets/js/zonas-sin-pesca.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (f) => readFileSync(join(RAIZ, f), "utf8");
const DATOS = JSON.parse(leer("assets/datos/especies.json"));
const INDEX = leer("index.html");
const TABLA = leer("tabla.html");
const VISTA = leer("assets/js/tabla-vista.js");

const objetoDeIndex = (nombre) => {
  const m = INDEX.match(new RegExp(`^const ${nombre} = \\{([\\s\\S]*?)^\\};`, "m"));
  assert.ok(m, nombre);
  const limpio = m[1].split("\n").map((l) => l.replace(/^\s*\/\/.*$/, "")).join("\n");
  return Function(`return {${limpio}};`)();
};

test("cámara: WEBCAMS_HLS y su fuente son las mismas que las de index.html (copia con test)", () => {
  assert.deepEqual(FL.WEBCAMS_HLS, objetoDeIndex("WEBCAMS_HLS"));
  assert.deepEqual(FL.WEBCAMS_HLS_FUENTE, objetoDeIndex("WEBCAMS_HLS_FUENTE"));
  assert.deepEqual(FL.camaraPropia("donostia"), { tipo: "hls", url: FL.WEBCAMS_HLS.donostia, fuente: "Diputación Foral de Gipuzkoa" });
  assert.deepEqual(FL.camaraPropia("bakio", 123), { tipo: "imagen", url: "/webcam/bakio?_=123" });
  assert.equal(FL.camaraPropia("../x"), null);
});

test("cámara: la propia cuenta si su estado es de ≤ 6 h y con señal (la misma regla que «📷 cámara en vivo»)", () => {
  const ahora = Date.parse("2026-12-09T12:00:00Z");
  assert.equal(T.camaraPropiaViva("bakio", { bakio: { sinSenal: false, comprobadoEn: "2026-12-09T10:00:00Z" } }, { ahoraMs: ahora }), true);
  assert.equal(T.camaraPropiaViva("bakio", { bakio: { sinSenal: true, comprobadoEn: "2026-12-09T10:00:00Z" } }, { ahoraMs: ahora }), false);
  assert.equal(T.camaraPropiaViva("bakio", { bakio: { sinSenal: false, comprobadoEn: "2026-12-08T10:00:00Z" } }, { ahoraMs: ahora }), false);
  assert.equal(T.camaraPropiaViva("bakio", {}, { ahoraMs: ahora }), false);
});

test("cámaras de terceros: el mapa y la ficha usan las mismas funciones", () => {
  assert.match(INDEX, /CE\.camarasExternasVisibles\(slug, CAMARAS\)/);
  assert.match(INDEX, /CE\.htmlCamarasTerceros\(lista, I18n\.idioma\(\), I18n\.t\)/);
  assert.match(VISTA, /camarasExternasVisibles\(l\.slug, E\.camaras\)/);
  assert.match(VISTA, /htmlCamarasTerceros\(otras, idioma, t\)/);
  // Un spot con cámara de terceros: se ve; caída de verdad más de 24 h, no.
  const c = camarasExternasDeSpot("aguilas")[0] || camarasExternasDeSpot("muro")[0];
  assert.ok(c, "hay alguna cámara de terceros en Águilas o Muro");
  const slug = c.spot;
  assert.ok(camarasExternasVisibles(slug, {}).some((x) => x.id === c.id));
  const caida = { [claveSalud(c)]: { sinSenal: true, motivo: "http_404", ultimaSenalEn: "2026-11-01T00:00:00Z" } };
  assert.ok(!camarasExternasVisibles(slug, caida, Date.parse("2026-12-09T00:00:00Z")).some((x) => x.id === c.id));
  const t = (k) => k;
  const html = htmlCamarasTerceros(camarasExternasVisibles(slug, {}), "es", t);
  assert.match(html, /target="_blank" rel="noopener"/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});

test("especies: las del mes con esta modalidad, talla mínima, veda al final y orden por nota (como el mapa)", () => {
  // Galicia en febrero, costa: el abadejo en veda recreativa (UE, enero-abril).
  const lista = FL.especiesAqui(DATOS, { region: "atlantico_norte", mes: 2, modalidad: "costa", notas: { lubina: 40, sargo: 72 } });
  assert.ok(lista.length > 3, `especies: ${lista.length}`);
  const ids = lista.map((x) => x.id);
  assert.ok(ids.indexOf("sargo") >= 0 && ids.indexOf("sargo") < ids.indexOf("lubina"), "más nota, antes");
  assert.equal(ids[0], "sargo");
  const abadejo = lista.find((x) => x.id === "abadejo");
  assert.equal(abadejo.veda.tipo, "veda");
  assert.ok(lista.slice(ids.indexOf("abadejo")).every((x) => x.veda), "las vedadas, al final");
  assert.equal(abadejo.nota, null);
  const lubina = lista.find((x) => x.id === "lubina");
  assert.ok(Number.isFinite(Number(lubina.talla.cm)), "lubina con talla mínima");
  for (const x of lista) assert.ok(x.especie.presencia.atlantico_norte.meses.includes(2), x.id);
  // Euskadi: la talla del Gobierno Vasco (42 cm la lubina) solo en su costa.
  const pv = FL.especiesAqui(DATOS, { region: "cantabrico", mes: 6, modalidad: "costa", euskadi: true }).find((x) => x.id === "lubina");
  assert.equal(pv.talla.cm, 42);
  // Atún rojo desde embarcación: prohibido en Portugal, solo captura y suelta en el Mediterráneo español.
  assert.equal(FL.especiesAqui(DATOS, { region: "portugal", mes: 7, modalidad: "embarcacion" }).find((x) => x.id === "atun_rojo").veda.tipo, "prohibida");
  assert.equal(FL.especiesAqui(DATOS, { region: "mediterraneo", mes: 7, modalidad: "embarcacion" }).find((x) => x.id === "atun_rojo").veda.tipo, "captura_suelta");
  // Con otra modalidad cambia la lista: el atún rojo no se pesca desde costa.
  assert.ok(!FL.especiesAqui(DATOS, { region: "mediterraneo", mes: 7, modalidad: "costa" }).some((x) => x.id === "atun_rojo"));
  assert.equal(FL.tipoVeda({ tipo: "veda_recreativa" }), "veda");
  assert.equal(FL.tipoVeda(null), null);
  assert.deepEqual(FL.especiesAqui(null, { region: "cantabrico", mes: 3, modalidad: "costa" }), []);
});

test("especies: Nueva Zelanda sin cifras, con el enlace de MPI del área", () => {
  const lista = FL.especiesAqui(DATOS, { region: "nz_auckland_kermadec", mes: 1, modalidad: "costa" });
  assert.ok(lista.length > 0);
  const conNz = lista.filter((x) => x.talla?.nz);
  assert.ok(conNz.length > 0, "alguna con el enlace de MPI");
  for (const x of conNz) assert.match(x.talla.url, /^https:\/\/www\.mpi\.govt\.nz\//);
  assert.ok(lista.every((x) => !x.talla || x.talla.nz), "ninguna talla en cifras en NZ");
});

test("zonas sin pesca: dentro, cerca y lejos, con el geojson del mapa", () => {
  const cuadrado = { type: "Polygon", coordinates: [[[-3, 43], [-2.9, 43], [-2.9, 43.1], [-3, 43.1], [-3, 43]]] };
  assert.equal(distanciaZonaKm(cuadrado, 43.05, -2.95), 0);
  const fuera = distanciaZonaKm(cuadrado, 43.05, -2.87);
  assert.ok(fuera > 2 && fuera < 3, `a ${fuera} km`);
  const geo = { features: [
    { properties: { nombre: "Reserva", tipo: "reserva", regla: "Prohibida toda pesca.", regla_en: "No fishing.", norma: "Orden X", url: "https://www.boe.es/x" }, geometry: cuadrado },
    { properties: { nombre: "Lejos", tipo: "reserva" }, geometry: { type: "Polygon", coordinates: [[[0, 40], [0.1, 40], [0.1, 40.1], [0, 40]]] } },
  ] };
  const dentro = zonasCercaDe(geo, 43.05, -2.95, { idioma: "en" });
  assert.deepEqual(dentro.map((z) => [z.nombre, z.dentro, z.sinPesca, z.regla]), [["Reserva", true, true, "No fishing."]]);
  assert.equal(zonasCercaDe(geo, 43.05, -2.87).length, 1);
  assert.equal(zonasCercaDe(geo, 43.05, -2.7).length, 0);
  // Datos reales: las Islas Cíes (Parque Nacional) están en es.geojson.
  const es = JSON.parse(leer("assets/datos/zonas-sin-pesca/es.geojson"));
  const cies = zonasCercaDe(es, 42.22, -8.905);
  assert.ok(cies.some((z) => /Cíes/.test(z.nombre)), cies.map((z) => z.nombre).join(" | "));
  assert.equal(regionZonasDe(43.4, -2.8), "es");
  assert.equal(regionZonasDe(-36.8, 174.7), "nz");
  assert.equal(regionZonasDe(10, 10), null);
});

test("licencia: España (página de licencias), Portugal continental (DGRM), islas y NZ", () => {
  assert.deepEqual(FL.licenciaDe("cantabrico"), { pais: "es", pagina: "/spots/fishing-licence", oficial: null });
  assert.deepEqual(FL.licenciaDe("portugal", "pt"), { pais: "pt", pagina: "/pt/spots/fishing-licence", oficial: FL.URL_DGRM });
  assert.equal(FL.licenciaDe("madeira", "en").pais, "pt_islas");
  assert.equal(FL.licenciaDe("nz_central"), null);
  const licencias = leer("functions/_lib/seo/licencias.js");
  assert.match(licencias, /SLUG_LICENCIA = "fishing-licence"/);
  assert.ok(licencias.includes(FL.URL_DGRM), "la misma URL de la DGRM que la ficha pública");
});

test("«Ver en el mapa»: /?spot=&lat=&lon=, que index.html lee igual y abre en el mapa (también en el móvil)", () => {
  assert.equal(FL.enlaceMapa({ tipo: "spot", slug: "bakio", lat: 43.4297, lon: -2.8103 }), "/?spot=bakio&lat=43.4297&lon=-2.8103");
  assert.equal(FL.enlaceMapa({ tipo: "propio", id: "p-1", lat: 43.3, lon: -2.99 }), "/?spot=p-1&lat=43.3000&lon=-2.9900");
  assert.equal(FL.enlaceMapa({ tipo: "pueblo", id: "x", lat: 43.3, lon: -2.99 }), "/?lat=43.3000&lon=-2.9900");
  assert.deepEqual(FL.leerEnlaceMapa("?spot=bakio&lat=43.4297&lon=-2.8103"), { spot: "bakio", lat: 43.4297, lon: -2.8103 });
  assert.deepEqual(FL.leerEnlaceMapa("?lat=43.3&lon=-2.99"), { spot: null, lat: 43.3, lon: -2.99 });
  assert.equal(FL.leerEnlaceMapa("?spot=<x>"), null);
  assert.equal(FL.leerEnlaceMapa("?region=nz"), null);
  // index.html lleva una copia literal de leerEnlaceMapa.
  const cuerpo = leer("assets/js/ficha-lugar.js").match(/export (function leerEnlaceMapa\(search\) \{[\s\S]*?\n\})/)[1];
  assert.ok(INDEX.includes(cuerpo), "leerEnlaceMapa de index.html = la de ficha-lugar.js");
  assert.match(INDEX, /const DESTINO_URL = leerEnlaceMapa\(window\.location\.search\);/);
  assert.match(INDEX, /function abrirDestinoUrl\(/);
  // Con parámetros no se manda a la tabla (vista-inicio.js y el primer script de index.html).
  assert.match(INDEX, /!location\.search && !location\.hash/);
});

test("bloques plegables: abiertos por defecto y lo guardado manda (sin romper con basura)", () => {
  assert.deepEqual(FL.bloquesAbiertos(null), { camara: true, especies: true, avisos: true });
  assert.deepEqual(FL.bloquesAbiertos('{"camara":false,"otra":1}'), { camara: false, especies: true, avisos: true });
  assert.deepEqual(FL.bloquesAbiertos("{no"), { camara: true, especies: true, avisos: true });
});

test("tabla.html: la ficha va encima de la tabla de horas, en <details>, sin on*=", () => {
  const i = TABLA.indexOf('id="detalleFicha"'), j = TABLA.indexOf('id="detalleTabla"');
  assert.ok(i > 0 && i < j, "la ficha antes de la tabla");
  for (const id of ["fichaCamara", "fichaEspecies", "fichaAvisos"]) assert.match(TABLA, new RegExp(`<details class="bloque" id="${id}" data-bloque="`));
  assert.match(TABLA, /id="fichaVerMapa"/);
  assert.doesNotMatch(TABLA, /\son[a-z]{3,}\s*=\s*["'`]/i);
  assert.doesNotMatch(VISTA, /\son[a-z]{3,}\s*=\s*["'`]/i);
});
