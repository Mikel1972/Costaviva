// Florida (EE. UU.), fase 2 pequeña (2026-12-24; sigue OCULTA): lluvia en
// pulgadas, buscador solo con sitios de Florida y sin créditos que solo
// valen para España y Europa en la vista de EE. UU. Sin red.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { I18n } = await import("../assets/js/i18n-modulo.js");
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");
afterEach(() => { I18n.fijarPais(null); I18n.fijarPreferencias({}); I18n.fijarIdioma("es"); });

test("lluvia: mm en métrico, pulgadas en imperial (el defecto de EE. UU.), en un solo sitio", () => {
  assert.equal(I18n.lluvia(1.2), "1,2 mm");
  assert.equal(I18n.lluviaHora(0), "0 mm/h");
  assert.equal(I18n.lluviaHora(null), "");
  assert.equal(I18n.unidadLluvia(), "mm");
  I18n.fijarPais("us");
  I18n.fijarIdioma("en");
  assert.equal(I18n.unidadLluvia(), "in");
  assert.equal(I18n.lluvia(25.4), "1.00 in");
  assert.equal(I18n.lluviaHora(2.54), "0.10 in/h");
  assert.equal(I18n.lluviaHora(0), "0.00 in/h");
  // Ningún «mm/h» escrito a mano en la ficha del mapa.
  const idx = leer("index.html");
  assert.doesNotMatch(idx, /s\.precipitacion\)?\}? ?mm\/h`/);
  assert.match(idx, /I18n\.lluviaHora\(s\.precipitacion\)/);
});

test("créditos: en la vista de EE. UU. fuera EMODnet, PNOA, AEMET...; se quedan NOAA, FWC, Copernicus, MET Norway y OSM", () => {
  const idx = leer("index.html");
  const m = /const CREDITOS_SOLO_EUROPA = (\/.*\/i);/.exec(idx);
  assert.ok(m, "la lista está en index.html");
  const re = new Function(`return ${m[1]}`)();
  const D = (f) => JSON.parse(leer(f).split("\n").filter((l, i, a) => i >= a.indexOf("{") && i <= a.lastIndexOf("}")).join("\n"));
  const EN = D("assets/i18n/en.js");
  for (const fuera of ["PNOA cedido por © Instituto Geográfico Nacional", "Relief: EMODnet Bathymetry Consortium (DTM 2024)", EN["mapa.atrib.linz"], "Datos: AEMET"]) {
    assert.ok(re.test(fuera), fuera);
  }
  for (const dentro of [EN["mapa.atrib.noaa"], EN["mapa.atrib.meteo"], "OpenFreeMap © OpenMapTiles Data from © OpenStreetMap contributors"]) {
    assert.ok(!re.test(dentro), dentro.slice(0, 60));
  }
  // Solo se filtra con ?region=us.
  assert.match(idx, /if \(REGION_URL && REGION_URL\.region === "us" && map\.attributionControl\) \{/);
});

test("buscador: en /tabla?region=us solo sitios de Florida; la bienvenida (pueblos de España) no sale", async () => {
  const vista = leer("assets/js/tabla-vista.js");
  assert.match(vista, /return vistaUS\(\) \? todos\.filter\(enFlorida\) : todos;/);
  assert.match(vista, /\$\("buscar"\)\.placeholder = t\("tabla\.buscar_ph_us"\)/);
  const { regionPorCoordenadas } = await import("../assets/js/regiones.js");
  const enFlorida = (l) => regionPorCoordenadas(l.lat, l.lon) === "florida";
  assert.ok(enFlorida({ lat: 26.94, lon: -80.07 }));
  assert.ok(!enFlorida({ lat: 43.42, lon: -3.43 }), "Santoña no");
  assert.match(leer("assets/js/bienvenida.js"), /window\.I18n\?\.pais\?\.\(\) === "us"\) return;/);
});
