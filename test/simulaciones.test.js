// Simulaciones por variable (2026-12-09): lógica del robot
// (scripts/simulaciones/logica.mjs, simular.mjs) y lector de la app
// (assets/js/simulaciones.js). Sin red: todo con datos de juguete.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as L from "../scripts/simulaciones/logica.mjs";
import * as S from "../assets/js/simulaciones.js";
import { construir, actualizarMd, atmosferaSpot, simularClaridad } from "../scripts/simulaciones/simular.mjs";
import { filasClaridad, backtestClaridad } from "../scripts/simulaciones/entrenar-claridad.mjs";
import { clasificarTurbidez } from "../functions/prevision.js";

const clima = (media = 15) => ({
  v: 1, region: "es", fuentes: { agua: "copernicus-ibi-my" }, dois: ["10.48670/moi-00029"], periodo: [2016, 2025],
  media: Array(366).fill(media), p10: Array(366).fill(media - 0.5), p90: Array(366).fill(media + 0.5),
});
// Instantánea de mar de juguete: 10 días atrás + 10 adelante, agua f(día).
function mar(f, { emision = "2026-12-09", slug = "zarautz" } = {}) {
  const inicio = `${L.sumarDias(emision, -10)}T00:00:00Z`;
  const sst = [], wh = [], wpp = [];
  for (let h = 0; h < 21 * 24; h++) {
    const d = new Date(Date.parse(inicio) + h * 3600e3).toISOString().slice(0, 10);
    sst.push(f(d)); wh.push(1.5); wpp.push(10);
  }
  return { v: 1, fuente: "copernicus-ibi", generado_en: `${emision}T05:00:00Z`, inicio, datasets: { fisica: "cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m" }, puntos: [{ id: slug, tipo: "spot", lat: 43.28, lon: -2.17, sst, wh, wpp }] };
}

test("medias diarias: solo días con 20 horas o más", () => {
  const v = Array(48).fill(10);
  for (let h = 30; h < 48; h++) v[h] = null; // segundo día con 6 horas
  const m = L.mediasDiarias("2026-12-01T00:00:00Z", v);
  assert.deepEqual([...m.keys()], ["2026-12-01"]);
  assert.equal(m.get("2026-12-01"), 10);
});

test("agua: observado antes de la emisión, previsto desde ella; anomalía y racha de Hobday que sigue desde lo observado", () => {
  // 15 °C hasta el 4 y 16 °C (por encima del p90 15,5) desde el 5: el 9
  // lleva 5 días seguidos -> «calor»; los días previstos siguen la racha.
  const m = mar((d) => (d >= "2026-12-05" ? 16 : 15));
  const { observado, previsto } = L.simularAgua({ punto: m.puntos[0], inicio: m.inicio, emision: "2026-12-09", clima: clima() });
  assert.equal(observado["2026-12-08"].agua, 16);
  assert.equal(observado["2026-12-08"].racha, "normal"); // 4 días: aún no
  assert.equal(previsto["2026-12-09"].lead, 0);
  assert.equal(previsto["2026-12-09"].racha, "calor");
  assert.equal(previsto["2026-12-09"].dias_racha, 5);
  assert.equal(previsto["2026-12-12"].dias_racha, 8);
  assert.equal(previsto["2026-12-12"].anomalia, 1);
  assert.ok(!("2026-12-08" in previsto));
  assert.ok(Object.keys(previsto).every((d) => d <= "2026-12-18"));
  // Sin climatología: agua sí, anomalía y racha no (nunca se adivina).
  const sin = L.simularAgua({ punto: m.puntos[0], inicio: m.inicio, emision: "2026-12-09" });
  assert.equal(sin.previsto["2026-12-10"].anomalia, null);
  assert.equal(sin.previsto["2026-12-10"].racha, null);
});

test("clorofila: AR(1) en log10 hacia lo normal del spot; rho entre 0 y 1", () => {
  const serie = new Map();
  for (let k = 0; k < 20; k++) serie.set(L.sumarDias("2026-11-01", k), Math.log10(k % 2 ? 1 : 0.5));
  const phi = L.ajustarAmortiguamiento([serie], "2026-11-20", 5);
  assert.equal(phi[0], 1);
  phi.forEach((p, h) => { assert.ok(p >= 0 && p <= 1); if (h) assert.ok(p <= phi[h - 1] + 1e-12); });
  const pr = L.preverClorofila(serie, "2026-11-20", "2026-11-23", [1, 0.5, 0.25, 0.125]);
  const c = L.normalLog(serie, "2026-11-20");
  assert.ok(Math.abs(pr.log - (c + 0.125 * (serie.get("2026-11-20") - c))) < 1e-12);
  assert.equal(L.nivelClorofila(0.1), "baja");
  assert.equal(L.nivelClorofila(1), "moderada");
  assert.equal(L.nivelClorofila(3), "alta");
  // Con menos de 7 días no hay «lo normal»: no se prevé.
  const corta = new Map([["2026-11-01", 0], ["2026-11-02", 0]]);
  assert.equal(L.preverClorofila(corta, "2026-11-02", "2026-11-03", [1, 1]), null);
});

test("clorofila: el backtest no mira el futuro (lo de después del día previsto no cambia nada)", () => {
  const hacer = (hasta) => {
    const series = new Map();
    for (const s of ["a", "b", "c"]) {
      const m = new Map();
      for (let k = 0; k < 30; k++) {
        const d = L.sumarDias("2026-11-01", k);
        if (d <= hasta) m.set(d, Math.sin(k / 3 + s.charCodeAt(0)) * 0.3 + (d > "2026-11-20" ? 5 : 0));
      }
      series.set(s, m);
    }
    return L.backtestClorofila(series, { retraso: 2, hMax: 3 });
  };
  const todo = hacer("2026-11-30"), corto = hacer("2026-11-20");
  for (const lead of Object.keys(corto)) {
    const a = todo[lead].filter((p) => L.sumarDias(p.fecha, Number(lead)) <= "2026-11-20");
    assert.deepEqual(a, corto[lead]);
  }
  assert.ok(corto[0].length > 0);
});

test("claridad: la clase es la de clasificarTurbidez de la app", () => {
  const filas = [];
  for (let k = 0; k < 30; k++) filas.push({ spot_slug: "zarautz", fecha: L.sumarDias("2026-11-01", k), saturacion_media: (k * 37) % 50 });
  const lect = L.lecturasPorSpot(filas).get("zarautz");
  const ultima = "2026-11-30";
  const app = clasificarTurbidez(filas)["zarautz"];
  const p = L.posicionTurbidez(lect, ultima);
  assert.equal(L.CLASES_CLARIDAD[L.claseDePosicion(p)], app.etiqueta);
  assert.equal(L.posicionTurbidez(lect, "2026-11-05"), null); // < 14 lecturas
  assert.equal(L.ultimaPosicion(lect, "2026-12-02").fecha, "2026-11-30");
});

test("claridad: viento hacia tierra, rumbo de la costa y forzantes", () => {
  assert.ok(Math.abs(L.vientoHaciaTierra(10, 0, 0) - 10) < 1e-9); // del norte en costa que mira al norte
  assert.ok(Math.abs(L.vientoHaciaTierra(10, 180, 0) + 10) < 1e-9);
  const geo = JSON.parse(readFileSync(new URL("../assets/datos/tierra/es.geojson", import.meta.url), "utf8"));
  const z = L.rumboMar(geo, 43.2833, -2.1667); // Zarautz mira al norte
  assert.ok(z <= 30 || z >= 330, `rumbo ${z}`);
  const b = L.rumboMar(geo, 38.53, -0.13); // Benidorm, al sur-sureste
  assert.ok(b > 120 && b < 200, `rumbo ${b}`);
  const inicio = Date.parse("2026-12-05T00:00:00Z");
  const ola = { inicio, hs: Array(200).fill(2), tp: Array(200).fill(12) };
  const atm = { inicio, pr: Array(200).fill(1), ws: Array(200).fill(5), wd: Array(200).fill(0), c: Array(200).fill(50) };
  const x = L.forzantesClaridad(ola, atm, "2026-12-08", { olaMediana: 1, mar: 0, posicionUltima: 0.5 });
  assert.equal(x.length, L.CARACTERISTICAS_CLARIDAD.length);
  assert.deepEqual(x.map((v) => +v.toFixed(3)), [0.5, 2, 2, 12, +Math.log1p(24).toFixed(3), +Math.log1p(72).toFixed(3), 5, 0.5]);
  // Sin lluvia prevista (o con más de la mitad de las horas vacías): nada.
  assert.equal(L.forzantesClaridad(ola, { ...atm, pr: Array(200).fill(null) }, "2026-12-08", { olaMediana: 1, mar: 0, posicionUltima: 0.5 }), null);
});

test("regresión ordinal escrita a mano: aprende un orden claro y da probabilidades que suman 1", () => {
  const X = [], y = [];
  let s = 1;
  const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400; i++) { const a = azar() * 2 - 1; X.push([a, azar()]); y.push(a < -0.33 ? 0 : a < 0.33 ? 1 : 2); }
  const m = L.ajustarOrdinal(X, y);
  assert.ok(m.w[0] > 1);
  const p = L.probOrdinal(m, [0.9, 0.5]);
  assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(L.claseEsperada(p), 2);
  assert.equal(L.claseEsperada(L.probOrdinal(m, [-0.9, 0.5])), 0);
  assert.equal(L.rps([1, 0, 0], 0), 0);
  assert.equal(L.rps([0, 0, 1], 0), 1);
  assert.equal(L.claseEsperada([0.3, 0.3, 0.4]), 1); // mediana, no la más probable
});

test("publicable: solo con pares y días suficientes, ganando a la persistencia con claridad y sin perder con lo normal", () => {
  const pares = (fn, nFechas = 12, porFecha = 10) => {
    const v = [];
    for (let k = 0; k < nFechas; k++) for (let j = 0; j < porFecha; j++) v.push({ ...fn(k, j), fecha: L.sumarDias("2026-11-01", k) });
    return v;
  };
  const gana = L.resumirPares(pares((k, j) => ({ f: 1 + ((j % 3) - 1) * 0.1, p: 1 + ((j % 3) - 1) * 0.5 + (k % 2) * 0.1, c: 2, o: 1 })));
  assert.equal(gana.publicable, true);
  assert.ok(gana.habilidad > 0 && gana.t_persistencia >= 1.645);
  const pocos = L.resumirPares(pares(() => ({ f: 1, p: 2, c: 2, o: 1 }), 5, 30));
  assert.equal(pocos.publicable, false); // 150 pares pero solo 5 días de emisión
  const pierde = L.resumirPares(pares(() => ({ f: 1.5, p: 1.2, c: 2, o: 1 })));
  assert.equal(pierde.publicable, false);
  const peorQueLoNormal = L.resumirPares(pares(() => ({ f: 1.5, p: 2, c: 1.2, o: 1 })));
  assert.equal(peorQueLoNormal.publicable, false);
  const ruido = L.resumirPares(pares((k) => ({ f: 1 + (k % 2 ? 0.31 : -0.3), p: 1.3, c: 2, o: 1 + (k % 2 ? 0 : 0) })));
  assert.equal(ruido.publicable, false); // mejora media ~0 entre días: no es habilidad
});

// Archivo de juguete: N días de emisión con agua prevista = observada + error.
function archivo(nDias, errorModelo, cambioDiario) {
  const salida = [];
  for (let k = 0; k < nDias; k++) {
    const fecha = L.sumarDias("2026-11-01", k);
    const spots = {};
    for (let s = 0; s < 12; s++) {
      const verdad = (d) => 15 + cambioDiario * (Date.parse(d) / 864e5 % 7) + s * 0.01;
      const ayer = L.sumarDias(fecha, -1);
      const dias = {};
      for (let l = 0; l <= 3; l++) {
        const d = L.sumarDias(fecha, l);
        dias[d] = { agua: { valor: +(verdad(d) + errorModelo).toFixed(2), metodo: "cmems-ibi" }, anomalia: { valor: +(verdad(d) + errorModelo - 15).toFixed(2), metodo: "cmems-ibi-clima" } };
      }
      spots[`s${s}`] = { observado: { [ayer]: { agua: +verdad(ayer).toFixed(2), anomalia: +(verdad(ayer) - 15).toFixed(2) } }, dias };
    }
    salida.push({ v: 1, region: "es", fecha, spots });
  }
  return salida;
}

test("evaluación prospectiva: el modelo que acierta gana a la persistencia cuando el agua cambia; se marcan publicable y banda", () => {
  const a = archivo(16, 0.05, 0.4);
  const ev = L.evaluarVariable("agua", a);
  assert.equal(ev.tipo, "prospectiva");
  assert.equal(ev.por_lead[1].publicable, true);
  assert.ok(ev.por_lead[1].error < ev.por_lead[1].error_persistencia);
  const hoy = a.at(-1);
  L.aplicarEvaluacion(hoy, { agua: ev });
  const x = hoy.spots.s0.dias[L.sumarDias(hoy.fecha, 1)].agua;
  assert.equal(x.publicable, true);
  assert.ok(Array.isArray(x.banda) && x.banda[0] <= x.valor && x.banda[1] >= x.valor - 0.1);
  // Agua que no cambia: la persistencia es perfecta y el modelo no se publica.
  const quieta = L.evaluarVariable("agua", archivo(16, 0.05, 0));
  assert.equal(quieta.por_lead[1].publicable, false);
  // Con pocos días, nada.
  assert.equal(L.evaluarVariable("agua", archivo(5, 0, 0.4)).por_lead[1].publicable, false);
});

test("evaluación: la retrospectiva vale hasta que hay pares de verdad, y no al revés", () => {
  const retro = { por_lead: { 1: { n: 500, fechas: 30, error: 0.1, error_persistencia: 0.2, publicable: true } } };
  const sin = L.evaluarVariable("claridad", [], retro);
  assert.equal(sin.por_lead[1].tipo, "retrospectiva");
  assert.equal(sin.por_lead[1].publicable, true);
  const con = L.evaluarVariable("agua", archivo(16, 0.05, 0), { por_lead: { 1: { ...retro.por_lead[1] } } });
  assert.equal(con.por_lead[1].tipo, "prospectiva");
  assert.equal(con.por_lead[1].publicable, false);
});

test("construir: fichero con agua, clorofila, frente y claridad; actualizar EVALUACION.md por región", () => {
  const m = mar((d) => 15 + (d > "2026-12-09" ? 0.2 : 0));
  const cop = {
    clorofila: { doi: "10.48670/moi-00288", dataset: "x", fechas: Array.from({ length: 12 }, (_, k) => L.sumarDias("2026-11-26", k)), spots: { zarautz: Array.from({ length: 12 }, (_, k) => 0.5 + (k % 3) * 0.1) } },
    frentes: { doi: "10.48670/moi-00027", dataset: "y", fechas: ["2026-12-09", "2026-12-10"], spots: { zarautz: [12.3, null] } },
  };
  const s = construir({ region: "es", emision: "2026-12-09", mar: m, climas: new Map([["zarautz", clima()]]), diarios: new Map(), cop, prueba: true });
  assert.equal(s.etiqueta, "predicción");
  assert.ok(s.dois.includes("10.48670/moi-00288") && s.dois.includes("10.48670/moi-00027") && s.dois.includes("10.48670/moi-00029"));
  assert.ok(s.omitidas.rio);
  const z = s.spots.zarautz;
  assert.equal(z.observado["2026-12-09"].frente, 12.3);
  assert.equal(z.dias["2026-12-10"].frente.valor, null);
  assert.equal(z.dias["2026-12-10"].agua.valor, 15.2);
  assert.equal(z.dias["2026-12-10"].anomalia.valor, 0.2);
  assert.ok(z.dias["2026-12-12"].clorofila.valor > 0);
  assert.ok(z.clorofila_normal > 0);
  const md = actualizarMd("# E\n\nintro\n", "es", { agua: { tipo: "sin_datos", por_lead: {} } }, "2026-12-09");
  const md2 = actualizarMd(md, "nz", { agua: { tipo: "sin_datos", por_lead: {} } }, "2026-12-09");
  const md3 = actualizarMd(md2, "es", { agua: { tipo: "prospectiva", por_lead: { 1: { n: 1, fechas: 1, publicable: false, tipo: "prospectiva" } } } }, "2026-12-10");
  assert.equal(md3.match(/evaluacion:es -->/g).length, 2);
  assert.ok(md3.includes("2026-12-10") && md3.includes("Nueva Zelanda") && md3.startsWith("# E"));
});

test("claridad de un spot con el modelo guardado; atmósfera de MET pegada sobre el pasado", () => {
  const modelo = JSON.parse(readFileSync(new URL("../datos-robots/simulaciones/modelo-claridad.json", import.meta.url), "utf8"));
  assert.deepEqual(modelo.caracteristicas, L.CARACTERISTICAS_CLARIDAD);
  for (const l of ["0", "1", "2", "3"]) assert.equal(modelo.por_lead[l].w.length, L.CARACTERISTICAS_CLARIDAD.length);
  const filas = [];
  for (let k = 0; k < 40; k++) filas.push({ spot_slug: "zarautz", fecha: L.sumarDias("2026-10-31", k), saturacion_media: (k * 13) % 40 });
  const lect = L.lecturasPorSpot(filas).get("zarautz");
  const pasados = new Map([["2026-12-08", { puntos: [{ id: "zarautz", pr: Array(24).fill(0.5), ws: Array(24).fill(4), wd: Array(24).fill(10), c: Array(24).fill(80) }] }]]);
  const inst = { puntos: [{ id: "zarautz", serie: { inicio: Date.parse("2026-12-09T00:00:00Z"), pr: Array(96).fill(0.2), ws: Array(96).fill(6), wd: Array(96).fill(350), c: Array(96).fill(60) } }] };
  const atm = atmosferaSpot(pasados, inst, "zarautz", "2026-12-05", "2026-12-13");
  assert.equal(atm.pr[3 * 24 + 5], 0.5); // 8-dic del pasado de MET
  assert.equal(atm.pr[4 * 24 + 5], 0.2); // 9-dic de la instantánea
  const ola = { inicio: Date.parse("2026-11-29T00:00:00Z"), hs: Array(21 * 24).fill(1.5), tp: Array(21 * 24).fill(10) };
  const { previsto, observado } = simularClaridad({ modelo: { ...modelo, ola_mediana: { zarautz: 1.2 }, rumbo_mar: { zarautz: 0 } }, lecturas: lect, ola, atm, emision: "2026-12-09", slug: "zarautz" });
  assert.ok(Object.keys(observado).length >= 1);
  assert.ok(previsto["2026-12-10"]);
  assert.ok(L.CLASES_CLARIDAD.includes(previsto["2026-12-10"].valor));
  const p = previsto["2026-12-10"].probabilidades;
  assert.ok(Math.abs(p["muy turbia"] + p.turbia + p["no turbia"] - 1) < 0.02);
});

test("entrenamiento de la claridad: filas sin mirar el futuro y backtest de origen rodante", () => {
  const lecturas = new Map([["a", new Map()]]);
  for (let k = 0; k < 70; k++) lecturas.get("a").set(L.sumarDias("2026-09-01", k), (k * 7) % 30);
  const horas = 75 * 24;
  const oleaje = { inicio: "2026-08-29T00:00:00Z", spots: { a: { hs: Array.from({ length: horas }, (_, h) => 1 + (h % 50) / 50), tp: Array(horas).fill(9) } } };
  const atm = new Map([["a", new Map()]]);
  for (let k = -3; k < 72; k++) atm.get("a").set(L.sumarDias("2026-09-01", k), { pr: Array(24).fill(0.1), ws: Array(24).fill(3), wd: Array(24).fill(0), c: Array(24).fill(50) });
  const filas = filasClaridad({ lecturas, oleaje, atm, rumbos: { a: 0 }, medianas: { a: 1.5 }, lead: 2 });
  assert.ok(filas.length > 30);
  for (const f of filas) assert.ok(f.emision === L.sumarDias(f.fecha, -2));
  const bt = backtestClaridad(filas, 2, { minEntreno: 10 });
  for (const p of bt.pares) assert.ok(p.fecha >= L.sumarDias(filas[0].fecha, 26));
});

// --------------------------- Lector de la app ------------------------------

const SIM = {
  v: 1, region: "es", fecha: "2026-12-09", atribucion: "Generated using E.U. Copernicus Marine Service Information",
  atribucion_extra: ["Datos meteorológicos: MET Norway (CC BY 4.0) en la claridad"], dois: ["10.48670/moi-00027", "mal"],
  variables: { agua: { unidad: "°C", metodo: "cmems-ibi" }, frente: { unidad: "km" } },
  evaluacion: { agua: { por_lead: { 0: { publicable: true }, 1: { publicable: true }, 5: { publicable: false } } }, frente: { por_lead: { 1: { publicable: false } } } },
  spots: {
    zarautz: {
      dias: {
        "2026-12-09": { agua: { valor: 14.2, banda: [13.9, 14.5], metodo: "cmems-ibi", publicable: true } },
        "2026-12-10": { agua: { valor: 14.4, metodo: "cmems-ibi", publicable: true }, frente: { valor: null, metodo: "sst-frente", publicable: true }, clorofila: { valor: 0.4, nivel: "moderada", publicable: false } },
        "2026-12-14": { agua: { valor: 14.9, metodo: "cmems-ibi", publicable: false } },
      },
    },
  },
};

test("lector: URL, forma y carga con fetch inyectable", async () => {
  assert.equal(S.urlSimulacion("es"), `${S.URL_SIMULACIONES}es/ultimo.json`);
  assert.equal(S.urlSimulacion("es", "2026-12-09"), `${S.URL_SIMULACIONES}es/2026-12-09.json`);
  assert.equal(S.urlSimulacion("fr"), null);
  assert.equal(S.urlSimulacion("es", "../x"), null);
  const pedir = async (url) => ({ ok: url.endsWith("es/ultimo.json"), json: async () => SIM });
  assert.equal((await S.cargarSimulacion("es", { pedir })).fecha, "2026-12-09");
  assert.equal(await S.cargarSimulacion("nz", { pedir }), null);
  assert.equal(await S.cargarSimulacion("es", { pedir: async () => ({ ok: true, json: async () => ({ ...SIM, prueba: true }) }) }), null);
  assert.equal(await S.cargarSimulacion("es", { pedir: async () => { throw new Error("red"); } }), null);
});

test("lector: solo lo publicable, con la etiqueta «predicción» en todos los días (nunca «poco fiable»)", () => {
  const a = S.valorSimulado(SIM, "zarautz", "2026-12-10", "agua");
  assert.deepEqual({ ...a }, { valor: 14.4, banda: null, metodo: "cmems-ibi", publicable: true, etiqueta: "predicción", antelacion: 1, unidad: "°C" });
  assert.equal(S.valorSimulado(SIM, "zarautz", "2026-12-14", "agua"), null); // no publicable
  assert.equal(S.valorSimulado(SIM, "zarautz", "2026-12-14", "agua", { soloPublicable: false }).valor, 14.9);
  assert.equal(S.valorSimulado(SIM, "zarautz", "2026-12-10", "clorofila"), null);
  assert.equal(S.valorSimulado(SIM, "zarautz", "2026-12-10", "frente").valor, null); // sin frente cerca, sí se da
  assert.equal(S.valorSimulado(SIM, "zarautz", "2026-12-10", "inventada"), null);
  assert.deepEqual(Object.keys(S.simulacionDelDia(SIM, "zarautz", "2026-12-10")), ["agua", "frente"]);
  assert.deepEqual(S.fechasSimuladas(SIM, "zarautz"), ["2026-12-09", "2026-12-10", "2026-12-14"]);
  for (const f of S.fechasSimuladas(SIM, "zarautz")) assert.equal(S.etiquetaDia(SIM, f), "predicción");
  assert.equal(S.etiquetaDia(SIM, "2026-12-08"), null);
  assert.deepEqual(S.variablesPublicables(SIM), { agua: [0, 1] });
  assert.deepEqual(S.atribucionSimulacion(SIM).dois, ["10.48670/moi-00027"]);
  const fuente = readFileSync(new URL("../assets/js/simulaciones.js", import.meta.url), "utf8");
  assert.ok(!/poco fiable|unreliable/i.test(fuente.replace(/\/\/.*$/gm, "")));
});

test("robot: sin IA, sin Open-Meteo y con la atribución de Copernicus", () => {
  const dir = new URL("../scripts/simulaciones/", import.meta.url);
  for (const f of readdirSync(dir).filter((x) => /\.(mjs|py)$/.test(x))) {
    const t = readFileSync(new URL(f, dir), "utf8");
    assert.ok(!/open-meteo\.com|api\.anthropic\.com|@anthropic-ai|ANTHROPIC_API_KEY/i.test(t), f);
  }
  const wf = readFileSync(new URL("../.github/workflows/simulaciones.yml", import.meta.url), "utf8");
  assert.ok(/AUTOMATION_PAUSED/.test(wf) && /FUENTES_GRATUITAS/.test(wf));
  assert.ok(!/ANTHROPIC_API_KEY|claude -p|OPEN_METEO_API_KEY|open-meteo\.com/.test(wf));
});
