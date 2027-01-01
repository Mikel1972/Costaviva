// Encuadres que no se reconocían con temporal (2027-01-01, Mikel: «he visto
// las olas de Donostia en nuestras cámaras y la app dice 4,5 metros»).
// La huella de siempre (mitad inferior del encuadre) es sobre todo MAR: con
// temporal se llena de espuma y deja de parecerse a la referencia. La huella
// por zona estable (zonaHuella) solo mira monte, edificios y horizonte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  huella, similitud, huellaDeZona, rejillaGris, huellaEncuadre, elegirEncuadre,
  REJILLA_ANCHO, REJILLA_ALTO, SIMILITUD_MINIMA,
} from "../scripts/oleaje-camaras/espuma.mjs";
import { CAMARAS } from "../scripts/oleaje-camaras/camaras.mjs";
import { camarasSinEncuadre, cuerpoVigia } from "../scripts/oleaje-camaras/vigia-encuadre.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const W = 320, H = 180;
const fixture = (n) => gunzipSync(readFileSync(join(RAIZ, "test", "fixtures", "oleaje-camaras", `${n}.rgb.gz`)));
const kiosko = CAMARAS.donostia.encuadres.find((e) => e.id === "kiosko");

// Imagen sintética: cielo claro, monte oscuro a la izquierda, mar y arena.
function escena({ mar = 90, espumaMar = false } = {}) {
  const d = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v;
    if (y < 80) v = x < 140 && y > 30 + x / 5 ? 50 : 200; // monte y cielo
    else if (y < 140) v = espumaMar ? 240 - ((x * 7 + y * 3) % 40) : mar + ((x + y) % 9); // mar
    else v = 170; // arena
    const p = (y * W + x) * 3;
    d[p] = d[p + 1] = d[p + 2] = v;
  }
  return d;
}

test("rejilla y zona: cuentan solo las celdas cuyo centro cae en la zona", () => {
  const rej = rejillaGris(escena(), W, H);
  assert.equal(rej.length, REJILLA_ANCHO * REJILLA_ALTO);
  assert.equal(huellaDeZona(rej, [{ x0: 0, y0: 0, x1: 0.5, y1: 0.5 }]).length, (REJILLA_ANCHO / 2) * (REJILLA_ALTO / 2));
  assert.equal(huellaDeZona(rej, []).length, 0);
});

test("con temporal la huella de siempre se cae y la de zona estable no", () => {
  const calma = escena(), temporal = escena({ espumaMar: true });
  const zona = { zonaHuella: [{ x0: 0, y0: 0, x1: 1, y1: 0.42 }] };
  assert.ok(similitud(huella(calma, W, H), huella(temporal, W, H)) < SIMILITUD_MINIMA);
  assert.ok(similitud(huellaEncuadre(calma, W, H, zona), huellaEncuadre(temporal, W, H, zona)) > 0.99);
  // Sin zonaHuella es exactamente la huella de siempre.
  assert.deepEqual(huellaEncuadre(calma, W, H, {}), huella(calma, W, H));
});

test("elegirEncuadre: con el mismo umbral es la regla de antes", () => {
  const es = [{ id: "a" }, { id: "b" }];
  const sim = (m) => (e) => m[e.id];
  assert.equal(elegirEncuadre(es, sim({ a: 0.9, b: 0.7 }), 0.8, 0.05).encuadre.id, "a");
  assert.equal(elegirEncuadre(es, sim({ a: 0.9, b: 0.87 }), 0.8, 0.05).encuadre, null); // no gana por 0,05
  assert.equal(elegirEncuadre(es, sim({ a: 0.79, b: 0.5 }), 0.8, 0.05).encuadre, null);
  assert.equal(elegirEncuadre(es, sim({ a: 0.79, b: 0.5 }), 0.8, 0.05).similitud, 0.79);
  assert.deepEqual(elegirEncuadre([], () => 1, 0.8, 0.05), { encuadre: null, similitud: -1 });
});

test("elegirEncuadre: cada encuadre con su umbral (gana el que más lo supera)", () => {
  const es = [{ id: "viejo" }, { id: "zona", similitudMinima: 0.95 }];
  const sim = (m) => (e) => m[e.id];
  // 0,97 en zona supera su 0,95 por 0,02; 0,5 en la vieja queda a -0,3.
  assert.equal(elegirEncuadre(es, sim({ viejo: 0.5, zona: 0.97 }), 0.8, 0.01).encuadre.id, "zona");
  // 0,9 por zona no llega a su umbral aunque sea mayor que 0,8.
  assert.equal(elegirEncuadre(es, sim({ viejo: 0.3, zona: 0.9 }), 0.8, 0.05).encuadre, null);
  assert.equal(elegirEncuadre(es, sim({ viejo: 0.88, zona: 0.9 }), 0.8, 0.05).encuadre.id, "viejo");
});

test("Donostia con el temporal del 1/1/2027: reconoce el plano del acristalado y no otro", () => {
  assert.ok(kiosko, "falta el encuadre kiosko de Donostia");
  const ref = fixture("donostia-kiosko-ref"), mismo = fixture("donostia-kiosko-temporal"), otro = fixture("donostia-otro-plano");
  const h = (d) => huellaEncuadre(d, W, H, kiosko);
  assert.ok(similitud(h(ref), h(mismo)) >= kiosko.similitudMinima, `mismo plano: ${similitud(h(ref), h(mismo))}`);
  assert.ok(similitud(h(ref), h(otro)) < kiosko.similitudMinima, `otro plano: ${similitud(h(ref), h(otro))}`);
  const simDe = (d) => (e) => similitud(huellaEncuadre(ref, W, H, e), huellaEncuadre(d, W, H, e));
  assert.equal(elegirEncuadre([kiosko], simDe(mismo), SIMILITUD_MINIMA, 0.05).encuadre?.id, "kiosko");
  assert.equal(elegirEncuadre([kiosko], simDe(otro), SIMILITUD_MINIMA, 0.05).encuadre, null);
});

test("inventario: los encuadres con zonaHuella tienen umbral, referencia y no miden dentro de su huella", () => {
  const solapa = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  let n = 0;
  for (const [id, cam] of Object.entries(CAMARAS)) {
    for (const e of cam.encuadres) {
      if (!e.zonaHuella) continue;
      n++;
      assert.ok(e.similitudMinima >= 0.85 && e.similitudMinima < 1, `${id}/${e.id}: similitudMinima`);
      assert.ok(existsSync(join(RAIZ, "scripts", "oleaje-camaras", "referencias", `${e.ref}.jpg`)), `${id}/${e.id}: falta la referencia`);
      for (const z of e.zonaHuella) {
        assert.ok(z.x0 >= 0 && z.y0 >= 0 && z.x1 <= 1 && z.y1 <= 1 && z.x0 < z.x1 && z.y0 < z.y1, `${id}/${e.id}: zona mal`);
        // La huella nunca mira el mar que se mide: si no, el temporal la rompe.
        assert.ok(!solapa(z, e.roi), `${id}/${e.id}: la zonaHuella pisa el ROI`);
      }
    }
  }
  assert.ok(n >= 4);
  assert.ok(CAMARAS.donostia.intentos >= 12 && CAMARAS.donostia.bastaUnEncuadre, "Donostia: ronda de ~5 min");
});

test("vigía: cámara con más de un 80 % sin encuadre en 48 h, o sin lecturas", () => {
  const ahora = Date.parse("2027-01-01T12:00:00Z");
  const l = (camara, estado, h) => ({ camara, estado, fecha: new Date(ahora - h * 3600e3).toISOString() });
  const lineas = [
    ...Array.from({ length: 20 }, (_, i) => l("donostia", i < 19 ? "otro_encuadre" : "ok", i)),
    ...Array.from({ length: 20 }, (_, i) => l("zarautz", i < 3 ? "otro_encuadre" : "ok", i)),
    ...Array.from({ length: 20 }, (_, i) => l("castrourdiales", i < 18 ? "dudosa" : "ok", i)),
    ...Array.from({ length: 5 }, (_, i) => l("bakio", "otro_encuadre", i)), // pocas: no se juzga
    l("getaria", "otro_encuadre", 60), // fuera de las 48 h
  ];
  const rojas = camarasSinEncuadre(lineas, ["donostia", "zarautz", "castrourdiales", "bakio", "getaria"], { ahora });
  assert.deepEqual(rojas.map((r) => [r.camara, r.motivo]), [["donostia", "sin_encuadre"], ["castrourdiales", "sin_encuadre"], ["getaria", "sin_lecturas"]]);
  assert.equal(rojas[0].proporcion, 0.95);
  const cuerpo = cuerpoVigia(rojas, { runUrl: "https://example.org/run" });
  assert.match(cuerpo, /donostia \| 95 % \(19\/20\)/);
  assert.match(cuerpo, /getaria \| sin ninguna lectura/);
  assert.equal(cuerpoVigia([]), "");
  // Sin ninguna lectura de nadie (robot parado, noche): no se acusa a nadie.
  assert.deepEqual(camarasSinEncuadre([], ["donostia"], { ahora }), []);
});

test("zona llena de espuma: `saturada` en vez de «poca espuma» (solo si se pide)", async () => {
  const { medirEspuma } = await import("../scripts/oleaje-camaras/espuma.mjs");
  const temporal = fixture("donostia-kiosko-temporal");
  const sin = medirEspuma(temporal, W, H, kiosko.roi);
  const con = medirEspuma(temporal, W, H, kiosko.roi, { guardaSaturada: true });
  assert.equal(sin.estado, "ok"); // antes: «ok» con muy poca espuma = ola pequeña
  assert.ok(sin.espuma < 0.2);
  assert.equal(con.estado, "saturada");
  // Agua con espuma suelta (escena sintética sin temporal) sigue «ok».
  const calma = escena();
  assert.equal(medirEspuma(calma, W, H, { x0: 0, y0: 0.47, x1: 1, y1: 0.75 }, { guardaSaturada: true }).estado, "ok");
  // Bakio (imagen velada) queda fuera de la regla.
  assert.equal(CAMARAS.bakio.encuadres[0].sinGuardaSaturada, true);
});

test("etiquetas de fotogramas saturados: solo para el coeficiente de costa", async () => {
  const { etiquetasClaudeSoloCoefCosta, etiquetasClaudeParaCalibrar, muestrasCoefCosta } = await import("../scripts/oleaje-camaras/calibracion.mjs");
  const bandas = ["<0.5", "0.5-1", "1-2", "2-3", ">3"];
  const lineas = [
    { fecha: "2027-01-01T11:45:48Z", camara: "donostia", encuadre: "kiosko", banda: "1-2", espuma: 0.04, estado: "saturada", hash: "a" },
    { fecha: "2027-01-01T11:45:48Z", camara: "donostia", encuadre: "kiosko", banda: "1-2", espuma: 0.04, estado: "saturada", hash: "a" }, // repetida
    { fecha: "2027-01-01T11:50:00Z", camara: "donostia", encuadre: "kiosko", banda: "no_se_sabe", estado: "saturada", hash: "b" },
    { fecha: "2027-01-01T11:50:00Z", camara: "zarautz", encuadre: "principal", banda: "1-2", espuma: 0.3, estado: "ok", hash: "c" },
  ];
  const solo = etiquetasClaudeSoloCoefCosta(lineas, bandas);
  assert.deepEqual(solo.map((e) => [e.camara, e.banda]), [["donostia", "1-2"]]);
  // La escala de espuma no las usa.
  assert.ok(!etiquetasClaudeParaCalibrar(lineas, bandas).some((e) => e.camara === "donostia"));
  const historial = [{ camara: "donostia", fecha: "2027-01-01T11:38:03Z", marAbierto: { hsCorregida: 4.34, periodo: 12.6 } }];
  const m = muestrasCoefCosta(historial, solo, (b) => ({ "1-2": 1.5 })[b] ?? null);
  assert.deepEqual(m, [{ camara: "donostia", orilla: 1.5, hs: 4.34, periodo: 12.6, origen: "claude" }]);
});
