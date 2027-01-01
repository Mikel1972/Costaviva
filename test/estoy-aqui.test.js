import { test } from "node:test";
import assert from "node:assert/strict";
import { redondearGps, puntoDeCosta, explicacion, KM_COSTA } from "../assets/js/estoy-aqui.js";

const spots = [
  { slug: "donostia", nombre: "Donostia", lat: 43.3255, lon: -1.9745, altura: [1.2, 1.6], alturaMarAbierto: [4.3, 4.7] },
  { slug: "pasaia", nombre: "Pasaia", lat: 43.325, lon: -1.925, altura: [0.3, 0.5], alturaMarAbierto: [4.3, 4.7], orillaEstimada: true },
  { slug: "roto", error: "x", lat: 43.326, lon: -1.975 },
];

test("la posición se redondea a ~100 m antes de usarla", () => {
  assert.deepEqual(redondearGps({ lat: 43.325549, lon: -1.974512 }), { lat: 43.326, lon: -1.975 });
  assert.equal(redondearGps({ lat: NaN, lon: 1 }), null);
});

test("el punto de costa más cercano con datos (los spots con error no cuentan)", () => {
  const r = puntoDeCosta(spots, { lat: 43.3262, lon: -1.9751 });
  assert.equal(r.spot.slug, "donostia");
  assert.equal(r.lejos, false);
  const lejos = puntoDeCosta(spots, { lat: 43.0, lon: -1.9 });
  assert.equal(lejos.spot.slug, "pasaia");
  assert.ok(lejos.km > KM_COSTA && lejos.lejos);
  assert.equal(puntoDeCosta([], { lat: 43, lon: -2 }), null);
});

test("explica en palabras cuánto llega a la orilla y si es estimación o hay aviso", () => {
  const d = explicacion(spots[0]).map((p) => p.clave);
  assert.deepEqual(d, ["mapa.aqui.fuera_orilla", "mapa.aqui.abrigo_mucho"]);
  assert.ok(explicacion(spots[1]).some((p) => p.clave === "mapa.aqui.estimacion"));
  assert.ok(explicacion({ ...spots[0], indicioAviso: { nivel: 2, sospecha: false } }).some((p) => p.clave === "mapa.aqui.aviso"));
  assert.deepEqual(explicacion({ ...spots[0], orillaFiable: false }), [], "mar abierto sin orilla fiable: no se inventa el porqué");
});
