// Florida (EE. UU., fase 1, 2026-12-24; OCULTA): spots, mareas de NOAA,
// regiones y zonas horarias, unidades imperiales e inglés de EE. UU.,
// especies con las normas de la FWC. Sin red.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SPOTS_US } from "../functions/_lib/us/spots-us.js";
import { mareaSpotUS, extremosDias, rangoVivas, ATRIBUCION_NOAA } from "../functions/_lib/us/mareas-noaa.js";
import { parsearPrediccion, urlPrediccion } from "../scripts/fuentes/noaa-mareas.mjs";
import { eventosTabla } from "../functions/_lib/nz/mareas-linz.js";
import { areaPescaUS, regionPorCoordenadas, regionPescaPorCoordenadas, zonaPorCoordenadas, paisDeRegion, AREAS_US, COSTA_AREA_US, ZONAS_HORARIAS } from "../assets/js/regiones.js";
import { regionInstantanea } from "../functions/_lib/instantaneas.js";
import { rutaInstantaneaMet } from "../functions/_lib/fuentes.js";
import { rutaSpotsMar } from "../functions/_lib/copernicus-mar.js";
import { puntosMar } from "../scripts/fuentes/puntos.mjs";
import { puntosInstantaneaUS, usaActivo } from "../scripts/fuentes/instantanea-met.mjs";
import "../assets/js/normas-fwc.js";

const { I18n } = await import("../assets/js/i18n-modulo.js");
const VA = await import("../assets/js/ventana-actividad.js");
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
const json = (r) => JSON.parse(leer(r));
const CAT = json("datos/us/noaa-estaciones.json");
const ANIOS = [json("datos/us/noaa-mareas-2026.json"), json("datos/us/noaa-mareas-2027.json")];
const ESP = json("datos/us/especies-us.json");
const N = globalThis.NormasFWC;
afterEach(() => { I18n.fijarPais(null); I18n.fijarPreferencias({}); I18n.fijarIdioma("es"); });

// ---------------------------------------------------------------------------
// Spots
// ---------------------------------------------------------------------------
test("30 spots de Florida: Atlántico, Cayos y Golfo, sobre la costa (OSM) y con estación de NOAA cerca", () => {
  assert.equal(SPOTS_US.length, 30);
  assert.equal(new Set(SPOTS_US.map((s) => s.slug)).size, 30);
  const porCosta = { atlantic: 0, gulf: 0 };
  for (const s of SPOTS_US) {
    assert.match(s.slug, /^us-fl-[a-z0-9-]+$/);
    assert.equal(s.pais, "us");
    assert.equal(regionPorCoordenadas(s.lat, s.lon), "florida", s.slug);
    assert.ok(s.costa.m < 500, `${s.slug}: ${s.costa.m} m de la costa de OSM`);
    assert.match(s.osm, /^way\/\d+ /, s.slug);
    assert.ok(s.estacion_noaa.km <= 10, `${s.slug}: estación a ${s.estacion_noaa.km} km`);
    assert.ok(CAT.estaciones[s.estacion_noaa.id], `${s.slug}: estación sin datos`);
    assert.ok(["pier", "jetty", "bridge", "beach", "pass"].includes(s.tipo), s.slug);
    porCosta[COSTA_AREA_US[s.region]]++;
  }
  assert.ok(SPOTS_US.filter((s) => s.region === "us_fl_keys").length >= 4, "Cayos");
  assert.ok(porCosta.atlantic >= 12 && porCosta.gulf >= 12, JSON.stringify(porCosta));
});

test("área de la FWC y zona horaria por coordenadas = las asignadas a mano", () => {
  for (const s of SPOTS_US) {
    assert.equal(areaPescaUS(s.lat, s.lon), s.region, s.slug);
    assert.equal(regionPescaPorCoordenadas(s.lat, s.lon), s.region, s.slug);
    assert.equal(zonaPorCoordenadas(s.lat, s.lon), s.tz, s.slug);
    assert.ok(AREAS_US.includes(s.region));
    assert.equal(paisDeRegion(s.region), "us");
  }
  // Panhandle oeste en hora del Centro; Cedar Key (Big Bend) en la del Este.
  assert.equal(SPOTS_US.find((s) => s.slug === "us-fl-pensacola-beach-pier").tz, "America/Chicago");
  assert.equal(SPOTS_US.find((s) => s.slug === "us-fl-cedar-key-pier").tz, "America/New_York");
  assert.ok(ZONAS_HORARIAS.has("America/New_York") && ZONAS_HORARIAS.has("America/Chicago"));
  // España no cambia.
  assert.equal(regionPescaPorCoordenadas(43.43, -2.81), "cantabrico");
  assert.equal(zonaPorCoordenadas(43.43, -2.81), "Europe/Madrid");
});

test("instantáneas: Florida en atmosfera/us.json y mar/us/spots.json; España y NZ igual que antes", () => {
  const fl = SPOTS_US.map((s) => ({ lat: s.lat, lon: s.lon }));
  assert.equal(regionInstantanea(fl), "us");
  assert.equal(rutaInstantaneaMet(fl), "atmosfera/us.json");
  assert.equal(rutaSpotsMar(fl), "mar/us/spots.json");
  assert.equal(rutaInstantaneaMet([{ lat: 43.4, lon: -2.8 }]), "atmosfera/todos.json");
  assert.equal(rutaSpotsMar([{ lat: -36.8, lon: 174.7 }]), "mar/nz/spots.json");
  assert.equal(rutaInstantaneaMet([{ lat: 43.4, lon: -2.8 }, { lat: 27.6, lon: -82.6 }]), "atmosfera/todos.json", "lote mezclado: el de siempre");
  assert.equal(puntosMar("us").length, 30);
  assert.ok(puntosInstantaneaUS().length > 30);
  assert.equal(usaActivo({}), false);
  assert.equal(usaActivo({ USA_ACTIVO: "true" }), true);
});

// ---------------------------------------------------------------------------
// Mareas de NOAA
// ---------------------------------------------------------------------------
test("los datos guardados coinciden con la API de NOAA (Jupiter Inlet, 24-26/12/2026)", () => {
  const api = parsearPrediccion(json("test/fixtures/noaa/8722495-20261224.json"), 2026);
  assert.equal(api.length, 12);
  const guardados = eventosTabla(ANIOS, "8722495");
  for (const e of api) {
    const g = guardados.find((x) => x.t === e.t);
    assert.ok(g, new Date(e.t).toISOString());
    assert.ok(Math.abs(g.h - e.h) < 0.006, `${g.h} vs ${e.h}`);
  }
  assert.match(urlPrediccion("8722495", 2026), /product=predictions&datum=MLLW&interval=hilo&units=metric&time_zone=gmt/);
});

test("mareaSpotUS: misma forma que la de España y NZ, en la hora del spot, con cita y aviso", () => {
  const ahora = Date.parse("2026-12-24T15:00:00Z"); // 10:00 en Jupiter
  const spot = SPOTS_US.find((s) => s.slug === "us-fl-jupiter-inlet");
  const m = mareaSpotUS(spot, CAT, ANIOS, ahora);
  // 13:26 UTC pleamar 0,94 → 08:26 local; la siguiente, bajamar 19:05 UTC → 14:05.
  assert.equal(m.tendencia, "bajando");
  assert.deepEqual(m.proximas[0], { tipo: "bajamar", hora: "14:05", fecha: "2026-12-24", manana: false, altura: -0.02 });
  assert.ok(m.altura > -0.1 && m.altura < 0.95);
  assert.ok(m.coeficiente >= 20 && m.coeficiente <= 120);
  assert.equal(m.puerto.id, "8722495");
  assert.equal(m.atribucion, ATRIBUCION_NOAA);
  assert.match(m.aviso, /Not for navigation/);
  const ex = extremosDias(spot, ANIOS, ahora, 2);
  assert.ok(ex.length >= 7 && ex.every((e) => e.fecha === "2026-12-24" || e.fecha === "2026-12-25"));
  // Pensacola (hora del Centro).
  const p = mareaSpotUS(SPOTS_US.find((s) => s.slug === "us-fl-pensacola-beach-pier"), CAT, ANIOS, ahora);
  assert.ok(p && p.proximas.length === 2);
  // Todos los spots tienen marea hoy y dentro de un año.
  for (const s of SPOTS_US) {
    assert.ok(mareaSpotUS(s, CAT, ANIOS, ahora), s.slug);
    assert.ok(mareaSpotUS(s, CAT, ANIOS, ahora + 300 * 86400e3), s.slug);
  }
});

test("rangoVivas: el 10 % de rangos mayores; el Golfo, menos que el Atlántico", () => {
  assert.equal(rangoVivas([]), null);
  const jup = CAT.estaciones["8722495"].rango_vivas_m, pens = CAT.estaciones["8729807"].rango_vivas_m;
  assert.ok(jup > 0.8 && jup < 1.5, String(jup));
  assert.ok(pens > 0.3 && pens < jup, String(pens));
});

// ---------------------------------------------------------------------------
// Unidades e idioma (un solo sitio: assets/js/i18n.js)
// ---------------------------------------------------------------------------
test("vistas de EE. UU.: imperial, mph y mes/día/año por defecto; en-US; ortografía de EE. UU.", () => {
  assert.equal(I18n.paisDeUbicacion({ pathname: "/", search: "?region=us" }), "us");
  assert.equal(I18n.paisDeUbicacion({ pathname: "/us/species", search: "" }), "us");
  assert.equal(I18n.paisDeUbicacion({ pathname: "/", search: "?region=nz" }), null);
  I18n.fijarPais("us");
  assert.deepEqual(I18n.preferencias(), { unidades: "imperial", viento: "mph", fecha: "mdy" });
  I18n.fijarIdioma("en");
  assert.equal(I18n.temp(20), "68 °F");
  assert.equal(I18n.metros(1.2), "3.9 ft");
  assert.equal(I18n.velocidad(20), "12 mph");
  assert.equal(I18n.centimetros(71.12, 0), "28 in");
  assert.equal(I18n.locale(), "en-US");
  assert.equal(I18n.aEnUS("Colour of the harbour centre, grey"), "Color of the harbor center, gray");
  // Castellano en EE. UU.: mismos textos de es.js, unidades imperiales.
  I18n.fijarIdioma("es");
  assert.equal(I18n.locale(), "es-US");
  assert.equal(I18n.temp(20), "68 °F");
  // Lo elegido a mano manda (también métrico).
  I18n.fijarPreferencias({ unidades: "metrico", viento: "kmh" });
  assert.match(I18n.temp(20), /^20(,0)? °C$/);
  // El idioma por defecto en EE. UU. es inglés, aunque el perfil diga español.
  assert.equal(I18n.elegirIdioma({ pais: "us", perfil: "es", navegador: "es" }), "en");
  assert.equal(I18n.elegirIdioma({ pais: "us", guardado: "es" }), "es");
  // Fuera de EE. UU., nada cambia.
  I18n.fijarPais(null);
  I18n.fijarPreferencias({});
  assert.match(I18n.temp(20), /^20(,0)? °C$/);
  assert.equal(I18n.locale("en"), "en-NZ");
  assert.equal(I18n.elegirIdioma({ perfil: "es" }), "es");
});

// ---------------------------------------------------------------------------
// Especies y normas de la FWC
// ---------------------------------------------------------------------------
test("10 especies de Florida con normas de la FWC citadas y fechadas; nada de FishBase ni FAO", () => {
  assert.equal(ESP.especies.length, 10);
  const ids = ESP.especies.map((e) => e.id).sort();
  assert.deepEqual(ids, ["us-cobia", "us-florida-pompano", "us-gag", "us-gray-snapper", "us-red-drum", "us-sheepshead", "us-snook", "us-spanish-mackerel", "us-spotted-seatrout", "us-tarpon"]);
  for (const e of ESP.especies) {
    assert.equal(e.pais, "us");
    assert.ok(e.nombres.en && e.nombres.es, e.id);
    assert.match(e.url_fwc, /^https:\/\/myfwc\.com\/fishing\/saltwater\/recreational\/[a-z-]+\/$/);
    assert.equal(e.fecha_revision, "2026-12-24");
    for (const r of e.normas_fwc) {
      assert.match(r.url, /^https:\/\/myfwc\.com\//);
      assert.ok(r.areas.every((a) => AREAS_US.includes(a)), e.id);
    }
    // Cada área de Florida tiene UNA regla (o ninguna) por especie.
    for (const a of AREAS_US) assert.ok(e.normas_fwc.filter((r) => r.areas.includes(a)).length <= 1, `${e.id} ${a}`);
  }
  assert.doesNotMatch(JSON.stringify(ESP), /fishbase|fao\.org|sealifebase/i);
});

test("normas de la FWC: estado del día por área (cifras de myfwc.com del 2026-12-24)", () => {
  const e = (id) => ESP.especies.find((x) => x.id === id);
  const est = (id, area, dia) => N.estado(N.reglaDe(e(id), area), dia);
  // Robalo: Golfo cerrado dic-feb y may-ago (Charlotte/Southwest hasta sept); Atlántico 15 dic-31 ene y jun-ago.
  assert.equal(est("us-snook", "us_fl_tampa_bay", "2026-12-24"), "cerrado");
  assert.equal(est("us-snook", "us_fl_tampa_bay", "2027-03-15"), "abierto");
  assert.equal(est("us-snook", "us_fl_charlotte_harbor", "2027-09-15"), "cerrado");
  assert.equal(est("us-snook", "us_fl_tampa_bay", "2027-09-15"), "abierto");
  assert.equal(est("us-snook", "us_fl_southeast", "2026-12-10"), "abierto");
  assert.equal(est("us-snook", "us_fl_southeast", "2026-12-24"), "cerrado");
  assert.equal(est("us-snook", "us_fl_keys", "2027-02-29"), "cerrado");
  assert.deepEqual(N.reglaDe(e("us-snook"), "us_fl_southeast").talla, { min_in: 28, max_in: 32, medida: "TL", slot: true });
  assert.equal(N.reglaDe(e("us-snook"), "us_fl_tampa_bay").talla.max_in, 33);
  // Corvina roja: Indian River Lagoon solo captura y suelta; barco 4 en el norte, 2 en el resto.
  assert.equal(est("us-red-drum", "us_fl_indian_river_lagoon", "2026-12-24"), "suelta");
  assert.equal(N.reglaDe(e("us-red-drum"), "us_fl_panhandle").cupo.barco, 4);
  assert.equal(N.reglaDe(e("us-red-drum"), "us_fl_tampa_bay").cupo.barco, 2);
  // Corvinata: Panhandle cerrado en febrero; IRL nov-dic; Big Bend 5.
  assert.equal(est("us-spotted-seatrout", "us_fl_panhandle", "2027-02-10"), "cerrado");
  assert.equal(est("us-spotted-seatrout", "us_fl_indian_river_lagoon", "2026-11-20"), "cerrado");
  assert.equal(N.reglaDe(e("us-spotted-seatrout"), "us_fl_big_bend").cupo.persona, 5);
  // Sábalo: captura y suelta en todo el estado.
  for (const a of AREAS_US) assert.equal(est("us-tarpon", a, "2026-06-01"), "suelta");
  // Gag: Golfo cerrado hasta el 1/9/2027; Atlántico (y Cayos) del 1 de mayo al 1 de agosto.
  assert.equal(est("us-gag", "us_fl_tampa_bay", "2027-08-31"), "cerrado");
  assert.equal(est("us-gag", "us_fl_tampa_bay", "2027-09-02"), "abierto");
  assert.equal(est("us-gag", "us_fl_keys", "2027-06-01"), "abierto");
  assert.equal(est("us-gag", "us_fl_keys", "2026-12-24"), "cerrado");
  // Sin temporada: pargo prieto, chopa, pámpano, cobia y carite, abiertos.
  for (const id of ["us-gray-snapper", "us-sheepshead", "us-florida-pompano", "us-cobia", "us-spanish-mackerel"]) {
    assert.equal(est(id, "us_fl_northeast", "2026-12-24"), "abierto", id);
  }
  assert.equal(N.reglaDe(e("us-cobia"), "us_fl_panhandle").talla.min_in, 36);
  assert.equal(N.reglaDe(e("us-florida-pompano"), "us_fl_panhandle").talla.medida, "FL");
});

test("normas de la FWC: texto en inglés de EE. UU. y en castellano, tallas en pulgadas", () => {
  I18n.fijarPais("us");
  I18n.fijarIdioma("en");
  const snook = ESP.especies.find((x) => x.id === "us-snook");
  const lin = N.lineas(N.reglaDe(snook, "us_fl_tampa_bay"), "2026-12-24");
  assert.equal(lin[0], "Closed to harvest today: catch and release");
  assert.ok(lin.includes("Slot limit 28 in–33 in (total length)"), lin.join(" | "));
  assert.ok(lin.includes("Bag limit: 1 per person"));
  assert.ok(lin.some((x) => /^Closed season: Dec 1–end of Feb, May 1–Aug 31$/.test(x)), lin.join(" | "));
  I18n.fijarIdioma("es");
  const es = N.lineas(N.reglaDe(snook, "us_fl_tampa_bay"), "2027-03-15");
  assert.equal(es[0], "Abierto hoy");
  assert.ok(es.includes("Talla entre 28 in y 33 in (longitud total)"), es.join(" | "));
});

test("índice de pesca: en Florida solo las especies de Florida, con sus tallas por área", () => {
  const datos = { ...json("assets/datos/especies.json") };
  datos.especies = [...datos.especies, ...ESP.especies];
  const tampa = VA.especiesDeTemporada(datos, "us_fl_tampa_bay", 12, "costa");
  assert.ok(tampa.length >= 5);
  assert.ok(tampa.every((e) => e.pais === "us"));
  assert.ok(!tampa.some((e) => e.id === "us-gag"), "el gag no se pesca desde costa");
  assert.ok(!VA.especiesDeTemporada(datos, "cantabrico", 12).some((e) => e.pais === "us"), "España sin especies de EE. UU.");
  const t = VA.tallasParaRegion(ESP.especies.find((e) => e.id === "us-snook"), "us_fl_tampa_bay");
  assert.equal(t.length, 1);
  assert.equal(t[0].valor_in, 28);
});

// 2027-01-01: con solo las tablas de 2027, Florida se quedaba sin marea hasta
// la primera pleamar o bajamar del año en cada estación (y los tests en rojo).
test("fin de año: todos los spots tienen marea antes del primer extremo del año nuevo", async () => {
  const { aniosNecesarios } = await import("../functions/_lib/nz/prevision-nz.js");
  for (const t of [Date.UTC(2027, 0, 1, 0, 10), Date.UTC(2027, 0, 1, 4), Date.UTC(2026, 11, 31, 23)]) {
    const anios = aniosNecesarios(t).map((y) => ANIOS.find((a) => a.anio === y)).filter(Boolean);
    const sin = SPOTS_US.filter((s) => !mareaSpotUS(s, CAT, anios, t)).map((s) => s.slug);
    assert.deepEqual(sin, [], new Date(t).toISOString());
  }
});
