// Avisos del agua (assets/js/avisos-agua.js): ola de calor marina / agua fría
// (Hobday, con la climatología y el dato diario de Copernicus Marine) y río
// crecido. Sin red: Storage se simula.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../assets/js/avisos-agua.js";
import { construirFila } from "../scripts/aprendizaje/matriz.mjs";

// Climatología de juguete (la forma de climatologia-agua/<spot>.json): media
// 15 °C todo el año, p10 14,5 y p90 15,5.
function clima(extra = {}) {
  return {
    v: 1, region: "es", fuentes: { agua: "copernicus-ibi-my" }, doi: "10.48670/moi-00029",
    dois: ["10.48670/moi-00029", "10.48670/moi-00027"], periodo: [2016, 2025],
    media: Array(366).fill(15), p10: Array(366).fill(14.5), p90: Array(366).fill(15.5), ...extra,
  };
}
// Meses de agua-diaria/<region>/ con el agua de cada día dada por f(fecha).
function mesDiario(mes, f, slug = "mundaka", fuente = "copernicus-ibi") {
  const [a, mm] = mes.split("-").map(Number);
  const n = new Date(Date.UTC(a, mm, 0)).getUTCDate();
  const arr = Array.from({ length: n }, (_, i) => f(`${mes}-${String(i + 1).padStart(2, "0")}`));
  return { v: 1, region: "es", mes, fuentes: { agua: fuente }, dois: ["10.48670/moi-00027"], spots: { [slug]: arr } };
}
function diarios({ hoy = "2026-08-20", extra = () => 0, desde = "2026-06-01" } = {}) {
  const meses = ["2026-06", "2026-07", "2026-08"].map((m) => mesDiario(m, (f) => (f >= desde && f <= hoy ? 15 + extra(f) : null)));
  return A.diariosDeMeses(meses, "mundaka");
}

test("percentil con interpolación lineal (tipo 7, el mismo de climatologia-agua.py)", () => {
  assert.equal(A.percentil([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(A.percentil([1, 2, 3, 4, 5], 0.9), 4.6);
  assert.equal(A.percentil([], 0.9), null);
});

test("índice del día: calendario de 366 días como climatologia-agua.py", () => {
  assert.equal(A.indiceDia("2025-01-01"), 0);
  assert.equal(A.indiceDia("2024-02-29"), 59);
  assert.equal(A.indiceDia("2025-03-01"), 60);
  assert.equal(A.indiceDia("2024-03-01"), 60);
  assert.equal(A.indiceDia("2025-12-31"), 365);
});

test("fuente: solo Copernicus; Open-Meteo (o sin fuente) no cuenta nunca", () => {
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "marine", atm: "historical-forecast" } }), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "archive" } }), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "open-meteo era5" } }), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: {} }), false);
  assert.equal(A.fuenteAguaComercial({}), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: { agua: "copernicus-ibi" } }), true);
  assert.equal(A.fuenteAguaComercial({ fuentes: { agua: "copernicus-glo-my" } }), true);
  assert.equal(A.fuenteAguaComercial({ fuentes: { agua: "cmems_mod_ibi_phy_my" } }), true);
  // Climatología o meses diarios que no vengan de Copernicus: nada.
  const d = diarios({ extra: (f) => (f >= "2026-08-10" ? 3 : 0) });
  assert.equal(A.estadoAgua(d, "2026-08-20", clima({ fuentes: { agua: "marine" } })), null);
  assert.equal(A.climatologiaDia(clima({ fuentes: { mar: "open-meteo" } }), "2026-08-20"), null);
  const om = ["2026-07", "2026-08"].map((m) => mesDiario(m, () => 18, "mundaka", "marine"));
  assert.equal(A.diariosDeMeses(om, "mundaka").size, 0);
});

test("climatología del día: media, p10 y p90 de su índice; un hueco es null", () => {
  const c = clima();
  const i = A.indiceDia("2026-08-20");
  assert.equal(i, 232); // 20 de agosto en el calendario de 366 días
  c.media[i] = 21; c.p10[i] = 20; c.p90[i] = 22.4;
  assert.deepEqual(A.climatologiaDia(c, "2026-08-20"), { media: 21, bajo: 20, alto: 22.4 });
  c.p90[i + 1] = null;
  assert.equal(A.climatologiaDia(c, "2026-08-21"), null);
  assert.equal(A.climatologiaDia(null, "2026-08-21"), null);
  assert.deepEqual(A.aniosClima(c), [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
});

test("agua de cada día: solo el spot pedido y los días con dato", () => {
  const m = mesDiario("2026-12", (f) => (f <= "2026-12-03" ? 14.2 : null));
  m.spots.otro = Array(31).fill(20);
  const d = A.diariosDeMeses([m], "mundaka");
  assert.equal(d.size, 3);
  assert.equal(d.get("2026-12-01"), 14.2);
  assert.equal(d.has("2026-12-04"), false);
});

test("ola de calor marina: 7 días seguidos sobre el percentil 90 de esas fechas", () => {
  const d = diarios({ extra: (f) => (f >= "2026-08-14" ? 2 : 0) });
  const e = A.estadoAgua(d, "2026-08-20", clima());
  assert.equal(e.estado, "calor");
  assert.equal(e.dias_seguidos, 7);
  assert.equal(e.anomalia_c, 2);
  assert.equal(e.umbral_c, 15.5);
  assert.equal(e.racha_tope, false);
  assert.deepEqual(e.periodo, [2016, 2025]);
  assert.equal(e.anios.length, 10);
});

test("una racha de 4 días no es ola de calor (Hobday: 5 o más)", () => {
  const e = A.estadoAgua(diarios({ extra: (f) => (f >= "2026-08-17" ? 2 : 0) }), "2026-08-20", clima());
  assert.equal(e.estado, "normal");
  assert.equal(e.dias_seguidos, 4);
});

test("agua más fría de lo normal: 5 días bajo el percentil 10", () => {
  const e = A.estadoAgua(diarios({ extra: (f) => (f >= "2026-08-16" ? -1.5 : 0) }), "2026-08-20", clima());
  assert.equal(e.estado, "frio");
  assert.equal(e.dias_seguidos, 5);
  assert.equal(e.anomalia_c, -1.5);
  assert.equal(e.umbral_c, 14.5);
});

test("el umbral cambia con la fecha: se compara cada día con su p90", () => {
  const c = clima();
  // Del 14 al 17 de agosto lo normal es más caliente: 16,5 no pasa de su p90.
  for (let i = A.indiceDia("2026-08-14"); i <= A.indiceDia("2026-08-17"); i++) { c.p90[i] = 17; c.media[i] = 16; }
  const e = A.estadoAgua(diarios({ extra: (f) => (f >= "2026-08-10" ? 1.5 : 0) }), "2026-08-20", c);
  assert.equal(e.dias_seguidos, 3);
  assert.equal(e.estado, "normal");
});

test("sin dato del día no hay aviso; el último día con dato vale si es de los 3 últimos", () => {
  const d = diarios({ hoy: "2026-08-18" });
  assert.equal(A.estadoAgua(d, "2026-08-20", clima()), null);
  assert.equal(A.ultimoDiaCompleto(d, "2026-08-20"), "2026-08-18");
  assert.equal(A.ultimoDiaCompleto(d, "2026-08-25"), null);
});

test("la racha se corta en 30 días, o en el primer día sin dato, y lo dice («N o más»)", () => {
  const e = A.estadoAgua(diarios({ extra: () => 3 }), "2026-08-20", clima());
  assert.equal(e.estado, "calor");
  assert.equal(e.dias_seguidos, 30);
  assert.equal(e.racha_tope, true);
  // Historia de solo 8 días (el robot diario acaba de empezar): «8 o más».
  const corta = A.estadoAgua(diarios({ extra: () => 3, desde: "2026-08-13" }), "2026-08-20", clima());
  assert.equal(corta.estado, "calor");
  assert.equal(corta.dias_seguidos, 8);
  assert.equal(corta.racha_tope, true);
});

test("meses a pedir: los de la racha (30 días) y los recientes", () => {
  assert.deepEqual(A.mesesParaAviso("2026-12-03"), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(A.mesesParaAviso("2026-12-31"), ["2026-11", "2026-12"]);
  assert.deepEqual(A.doisAviso(clima(), [mesDiario("2026-12", () => 1)]), ["10.48670/moi-00029", "10.48670/moi-00027"]);
});

test("río crecido: frente al normal histórico del mes o a su nivel oficial; sin referencia, nada", () => {
  // Sin normal histórico (río sin clave): solo el nivel oficial, sin grado.
  assert.deepEqual(A.rioCrecido({ caudal: 90, umbralAlto: 60 }), {
    crecido: true, grado: null, oficial: "alarma", caudal_m3s: 90, base_m3s: null, base_fuente: "oficial", veces_base: null,
    umbral_alto_m3s: 60, veces: 1.5, umbral_oficial_m3s: 60,
  });
  // Pas el 23/12/2026: 132 m³/s; su diciembre normal (CEDEX) ~6,5, muy por debajo del aviso (251).
  const pas = A.rioCrecido({ caudal: 132.01, umbralBajo: 251, umbralAlto: 374, slugCaudal: "pas" }, { fecha: "2026-12-23" });
  assert.equal(pas.crecido, true);
  assert.equal(pas.grado, "riada");
  assert.equal(pas.oficial, null);
  assert.equal(pas.base_fuente, "historico");
  assert.equal(A.rioCrecido({ caudal: 7, umbralBajo: 251, umbralAlto: 374, slugCaudal: "pas" }, { fecha: "2026-12-20" }).crecido, false);
  assert.equal(A.rioCrecido({ caudal: 20, umbralAlto: 60 }).crecido, false);
  assert.equal(A.rioCrecido({ caudal: 20, umbralAlto: null }), null);
  assert.equal(A.rioCrecido({ caudal: null, umbralAlto: 60 }), null);
  assert.equal(A.rioCrecido({ caudal_m3s: 70, umbral_alto: 60 }).crecido, true);
  const rios = [
    { rio: "Lea", spotCosta: "lekeitio", puntos: [{ tramo: "Desembocadura", caudal: null }] },
    { rio: "Sella", spotCosta: "ribadesella", puntos: [{ tramo: "Medio" }, { tramo: "Desembocadura", caudal: 85, umbralAlto: 60 }] },
  ];
  assert.equal(A.rioDelSpot(rios, "lekeitio"), null);
  assert.equal(A.rioDelSpot(rios, "ribadesella").rio, "Sella");
  assert.equal(A.rioDelSpot(rios, "ribadesella").crecido, true);
  assert.equal(A.rioDelSpot(rios, "otro"), null);
});

test("panel: climatología y agua-diaria de Storage; nada de las series de Open-Meteo", async () => {
  const ficheros = new Map([
    ["climatologia-agua/mundaka.json", clima()],
    ...["2026-11", "2026-12"].map((m) => [`agua-diaria/es/${m}.json`, mesDiario(m, (f) => (f <= "2026-12-07" ? 15 + (f >= "2026-11-30" ? 2.5 : 0) : null))]),
  ]);
  const pedidas = [];
  const pedir = async (url) => {
    const ruta = url.slice(A.URL_FUENTES.length);
    pedidas.push(ruta);
    const j = ficheros.get(ruta);
    return { ok: !!j, json: async () => j };
  };
  const e = await A.avisoAguaDeSpot("mundaka", "2026-12-08", { pedir });
  assert.equal(e.fecha, "2026-12-07");
  assert.equal(e.estado, "calor");
  assert.equal(e.dias_seguidos, 8);
  assert.deepEqual(e.dois, ["10.48670/moi-00029", "10.48670/moi-00027"]);
  assert.ok(pedidas.every((p) => /^(climatologia-agua|agua-diaria)\//.test(p)), pedidas.join());
  assert.ok(!pedidas.some((p) => p.startsWith("series/")));
  // Spot sin climatología: solo se pide esa y no hay aviso.
  pedidas.length = 0;
  assert.equal(await A.avisoAguaDeSpot("nada", "2026-12-08", { pedir }), null);
  assert.deepEqual(pedidas, ["climatologia-agua/nada.json"]);
  // Climatología que no es de Copernicus: tampoco se pide nada más.
  ficheros.set("climatologia-agua/mundaka.json", clima({ fuentes: { agua: "marine" } }));
  pedidas.length = 0;
  assert.equal(await A.avisoAguaDeSpot("mundaka", "2026-12-08", { pedir }), null);
  assert.deepEqual(pedidas, ["climatologia-agua/mundaka.json"]);
  // El módulo ya no sabe nada de las series por spot (Open-Meteo).
  const src = readFileSync(new URL("../assets/js/avisos-agua.js", import.meta.url), "utf8");
  assert.doesNotMatch(src.replace(/^\s*\/\/.*$/gm, ""), /series\/|open-meteo\.com/i);
});

test("matriz: ola_calor_marina, anomalia_temp_agua y rio_crecido en el momento", () => {
  const d = diarios({ extra: (f) => (f >= "2026-08-10" ? 2 : 0) });
  const m = { clave: "x", tipo: "captura", fecha: "2026-08-20", hora: "10:00", lat: 43.4, lon: -5.06, region: "cantabrico", modalidad: "costa" };
  const rios = new Map([["ribadesella", { rio: "Sella", clave: "sella", boca: { lat: 43.46, lon: -5.06 } }]]);
  const mesesRios = new Map([["2026-08", { dias: { "2026-08-20": { sella: { caudal: 80, umbral_bajo: 5, umbral_alto: 60 } } } }]]);
  const f = construirFila(m, { serie: null, datos: null, extras: { agua: { diarios: d, clima: clima() }, rios, mesesRios, spotRio: "ribadesella" }, hoy: "2026-08-21" });
  assert.equal(f.datos.momento.ola_calor_marina, "calor");
  assert.equal(f.datos.momento.anomalia_temp_agua, 2);
  assert.equal(f.datos.momento.dias_extremo_agua, 11);
  assert.equal(f.datos.momento.rio_crecido, true);
  const sin = construirFila(m, { serie: null, datos: null, extras: {}, hoy: "2026-08-21" });
  assert.equal(sin.datos.momento.ola_calor_marina, null);
  assert.equal(sin.datos.momento.rio_crecido, null);
});

test("index.html: tarjeta oculta por defecto, sin on*= y con sus textos en los tres idiomas", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="panelAvisosAgua" hidden/);
  assert.match(html, /import\("\/assets\/js\/avisos-agua\.js"\)/);
  assert.match(html, /id="panelAvisoTempFuente" hidden/);
  assert.match(html, /Generated using E\.U\. Copernicus Marine Service Information/);
  for (const l of ["es", "en", "pt"]) {
    const src = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    for (const k of ["titulo", "calor", "frio", "nota_temp", "atrib", "rio"]) assert.match(src, new RegExp(`"mapa\\.avisos_agua\\.${k}"`), `${l}: ${k}`);
  }
});
