// Breca (Pagellus erythrinus) y cabrilla (Serranus cabrilla) en el índice del
// Cantábrico (2026-12-13). Mikel sacó dos brecas a jigging frente a Armintza
// y unas 25 cabrillas, y ninguna de las dos salía en el ranking de la salida:
// no tenían `presencia.cantabrico`. Ahora la tienen (OBIS, criterio A).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { indiceSpot } from "../assets/js/ventana-actividad.js";
import { catalogoEspecies, buscarEspecie } from "../assets/js/especies-captura.js";

const DATOS = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const especie = (id) => DATOS.especies.find((e) => e.id === id);
const ARMINTZA = { lat: 43.433, lon: -2.898 };

function serie({ inicio = Date.UTC(2026, 11, 10), n = 120 } = {}) {
  const h = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(inicio + i * 3600000);
    h.push({
      hora: `${d.toISOString().slice(0, 10)}T${String(d.getUTCHours()).padStart(2, "0")}:00`,
      nivelMar: 1.6 * Math.sin((2 * Math.PI * i) / 12.42), ola: 1, viento: 12, vientoDir: 200, tempAgua: 15,
      presion: 1018, lluvia: 0,
    });
  }
  return h;
}

test("breca y cabrilla: presentes en el Cantábrico todo el año, con fuente", () => {
  for (const id of ["breca", "cabrilla"]) {
    const p = especie(id).presencia.cantabrico;
    assert.ok(p, `${id} sin presencia en el Cantábrico`);
    assert.deepEqual(p.meses, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.ok(p.fuentes.includes("obis_cc_by"));
    for (const f of p.fuentes) assert.ok(DATOS.fuentes[f], `fuente ${f} sin declarar`);
    assert.equal(p.verificado, false);
  }
  assert.equal(especie("breca").cientifico, "Pagellus erythrinus");
  assert.equal(especie("breca").modalidades.embarcacion.aplica, true);
  assert.equal(especie("breca").modalidades.costa.aplica, true);
  // Sin rango de temperatura de uso comercial: no puntúa (como besugo/aligote).
  assert.equal(especie("breca").temperatura_agua.excluir_del_calculo, true);
});

test("la salida de Mikel (barco, Armintza, 13/12 a las 10:00): breca y cabrilla en el ranking", () => {
  const s = serie();
  const i = s.findIndex((h) => h.hora === "2026-12-13T10:00");
  for (const modalidad of ["embarcacion", "costa"]) {
    const ind = indiceSpot(DATOS, s, i, { ...ARMINTZA, modalidad, zona: "Europe/Madrid" });
    const ids = ind.ranking.map((x) => x.id);
    assert.ok(ids.includes("breca"), `${modalidad}: falta breca en ${ids.join(",")}`);
    assert.ok(ids.includes("cabrilla"), `${modalidad}: falta cabrilla`);
  }
});

test("los alias de la breca (PR #864) llevan al mismo id de especies.json", () => {
  const cat = catalogoEspecies(DATOS, [], { region: "cantabrico" });
  for (const n of ["breca", "Breca", "pandora", "pagel", "Pagellus erythrinus", "Bica"]) {
    assert.deepEqual(buscarEspecie(cat, n)?.ids, ["breca"], n);
  }
  assert.deepEqual(buscarEspecie(cat, "cabrilla")?.ids, ["cabrilla"]);
});
