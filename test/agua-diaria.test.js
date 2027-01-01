// Agua de cada día de los spots, solo de Copernicus Marine
// (scripts/fuentes/agua-diaria.mjs, 2026-12-09), y el robot de la
// climatología en los workflows. Sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "../scripts/fuentes/agua-diaria.mjs";
import { diariosDeMeses } from "../assets/js/avisos-agua.js";

// Instantánea de juguete como la de descargar-ibi.py: 3 días de 24 h desde
// el 2026-12-06 a las 00 UTC.
function instantanea({ fuente = "copernicus-ibi", sst = null } = {}) {
  const horas = 72;
  const col = sst || Array.from({ length: horas }, (_, h) => 14 + Math.floor(h / 24));
  return {
    v: 1, fuente, atribucion: "Generated using E.U. Copernicus Marine Service Information",
    dois: ["10.48670/moi-00025", "10.48670/moi-00027"],
    datasets: { ola: "x", fisica: "cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m" },
    inicio: "2026-12-06T00:00:00Z", horas,
    puntos: [
      { id: "mundaka", tipo: "spot", sst: col },
      { id: "boya-2136", tipo: "boya", sst: col },
    ],
  };
}

test("medias de cada día UTC ya pasado; ni hoy ni la previsión", () => {
  const m = D.mediasDiarias(instantanea(), "2026-12-08");
  assert.deepEqual([...m.keys()], ["mundaka"]); // las boyas no
  assert.deepEqual([...m.get("mundaka")], [["2026-12-06", 14], ["2026-12-07", 15]]);
});

test("un día con menos de 20 horas no tiene media", () => {
  const sst = Array.from({ length: 72 }, (_, h) => (h < 5 ? null : 14));
  const m = D.mediasDiarias(instantanea({ sst }), "2026-12-09");
  assert.equal(m.get("mundaka").has("2026-12-06"), false);
  assert.equal(m.get("mundaka").get("2026-12-07"), 14);
});

test("solo Copernicus: otra fuente para el robot", () => {
  assert.throws(() => D.cabeceraDe(instantanea({ fuente: "marine" }), "es"), /no es de Copernicus/);
  assert.throws(() => D.cabeceraDe(instantanea({ fuente: "open-meteo" }), "es"), /no es de Copernicus/);
  const c = D.cabeceraDe(instantanea(), "es");
  assert.deepEqual(c.fuentes, { agua: "copernicus-ibi" });
  assert.equal(c.dataset, "cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m");
  assert.deepEqual(c.dois, ["10.48670/moi-00027"]); // el del oleaje no
});

test("fusión con el mes guardado: lo nuevo pisa, un null nunca borra", () => {
  const anterior = { mes: "2026-12", spots: { mundaka: [13, 13.5, null, ...Array(28).fill(null)], otro: Array(31).fill(12) } };
  const medias = new Map([["mundaka", new Map([["2026-12-02", 13.9], ["2026-12-03", 14.1], ["2026-11-30", 15]])], ["nuevo", new Map([["2026-12-01", 16]])]]);
  const f = D.fusionarMes(anterior, "2026-12", medias, D.cabeceraDe(instantanea(), "es"));
  assert.equal(f.spots.mundaka.length, 31);
  assert.deepEqual(f.spots.mundaka.slice(0, 4), [13, 13.9, 14.1, null]);
  assert.equal(f.spots.otro[30], 12);
  assert.equal(f.spots.nuevo[0], 16);
  assert.equal(f.mes, "2026-12");
  assert.deepEqual(D.mesesDe(medias), ["2026-11", "2026-12"]);
  assert.equal(D.diasDelMes("2028-02"), 29);
  // Y avisos-agua.js lo lee tal cual.
  const d = diariosDeMeses([f], "mundaka");
  assert.equal(d.get("2026-12-02"), 13.9);
  assert.equal(d.size, 3);
});

test("mes guardado: que no exista es normal; otro fallo para (no pisa la historia)", async () => {
  const resp = (status, j = null) => async () => ({ status, ok: status === 200, json: async () => j });
  assert.equal(await D.leerAnterior("b", "es", "2026-12", { pedir: resp(400) }), null);
  assert.equal(await D.leerAnterior("b", "es", "2026-12", { pedir: resp(404) }), null);
  await assert.rejects(D.leerAnterior("b", "es", "2026-12", { pedir: resp(503) }), /HTTP 503/);
  await assert.rejects(D.leerAnterior("b", "es", "2026-12", { pedir: resp(200, { mes: "2026-11", spots: {} }) }), /forma/);
  const ok = { mes: "2026-12", spots: { mundaka: [14] } };
  assert.deepEqual(await D.leerAnterior("b", "es", "2026-12", { pedir: resp(200, ok) }), ok);
});

test("workflows: el aviso del agua sale de Copernicus, nunca de Open-Meteo", () => {
  const fg = readFileSync(new URL("../.github/workflows/fuentes-gratuitas.yml", import.meta.url), "utf8");
  assert.match(fg, /agua-diaria\.mjs --spots \/tmp\/instantanea\/mar\/spots\.json --region es/);
  assert.match(fg, /agua-diaria\.mjs --spots \/tmp\/mar-nz\/mar\/nz\/spots\.json --region nz/);
  const cl = readFileSync(new URL("../.github/workflows/climatologia-agua.yml", import.meta.url), "utf8");
  assert.match(cl, /workflow_dispatch/);
  assert.doesNotMatch(cl, /schedule:/);
  assert.match(cl, /climatologia-agua\.py/);
  assert.match(cl, /COPERNICUSMARINE_SERVICE_USERNAME: \$\{\{ secrets\.COPERNICUSMARINE_USERNAME \}\}/);
  assert.doesNotMatch(cl + readFileSync(new URL("../scripts/fuentes/climatologia-agua.py", import.meta.url), "utf8"), /open-meteo\.com|api\.open-meteo/i);
  const py = readFileSync(new URL("../scripts/fuentes/climatologia-agua.py", import.meta.url), "utf8");
  assert.match(py, /cmems_mod_ibi_phy-temp_my_0\.027deg_P1D-m/);
  assert.match(py, /cmems_mod_glo_phy_my_0\.083deg_P1D-m/);
});
