// Avisos del agua (assets/js/avisos-agua.js): ola de calor marina / agua fría
// (Hobday, versión sencilla) y río crecido. Sin red: Storage se simula.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import * as A from "../assets/js/avisos-agua.js";
import { construirFila } from "../scripts/aprendizaje/matriz.mjs";

// Un mes de serie con el agua de cada día dada por f(fecha) (las 24 h igual).
function mes(m, f) {
  const [a, mm] = m.split("-").map(Number);
  const dias = new Date(Date.UTC(a, mm, 0)).getUTCDate();
  const agua = [];
  for (let d = 1; d <= dias; d++) {
    const v = f(`${m}-${String(d).padStart(2, "0")}`);
    for (let h = 0; h < 24; h++) agua.push(v);
  }
  return { mes: m, n_horas: dias * 24, fuentes: { mar: "copernicus-ibi-reanalisis" }, vars: { agua } };
}
// Clima de juguete: 15 °C con un vaivén diario de ±0,3 según el año.
const base = (fecha) => 15 + ((Number(fecha.slice(0, 4)) % 3) - 1) * 0.3 + (Number(fecha.slice(8, 10)) % 2) * 0.1;
function diarios({ anios = [2022, 2023, 2024, 2025], hoy = "2026-08-20", extra = () => 0 }) {
  const meses = [];
  for (const a of anios) for (const m of ["07", "08", "09"]) meses.push(mes(`${a}-${m}`, base));
  for (const m of ["07", "08"]) meses.push(mes(`2026-${m}`, (f) => (f <= hoy ? base(f) + extra(f) : null)));
  return A.diariosAgua(meses);
}

test("percentil con interpolación lineal (tipo 7)", () => {
  assert.equal(A.percentil([1, 2, 3, 4, 5], 0.5), 3);
  assert.equal(A.percentil([1, 2, 3, 4, 5], 0.9), 4.6);
  assert.equal(A.percentil([], 0.9), null);
});

test("fuente: los meses de Open-Meteo (o sin fuente) no cuentan nunca", () => {
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "marine", atm: "historical-forecast" } }), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "archive" } }), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "open-meteo era5" } }), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: {} }), false);
  assert.equal(A.fuenteAguaComercial({}), false);
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "copernicus-ibi-reanalisis" } }), true);
  assert.equal(A.fuenteAguaComercial({ fuentes: { agua: "cmems_mod_ibi_phy_my" } }), true);
  assert.equal(A.fuenteAguaComercial({ fuentes: { mar: "era5-copernicus" } }), true);
  // Las mismas series que dan una ola de calor, pero de Open-Meteo: nada.
  const om = [];
  for (const a of [2022, 2023, 2024, 2025, 2026]) for (const m of ["07", "08", "09"]) om.push({ ...mes(`${a}-${m}`, (f) => base(f) + (a === 2026 && f >= "2026-08-10" ? 3 : 0)), fuentes: { mar: "marine" } });
  assert.equal(A.diariosAgua(om).size, 0);
  assert.equal(A.estadoAgua(A.diariosAgua(om), "2026-08-20"), null);
});

test("medias diarias: un día con pocas horas no cuenta", () => {
  const m = mes("2026-01", () => 14);
  for (let h = 0; h < 10; h++) m.vars.agua[h] = null; // el día 1 se queda con 14 horas
  const d = A.diariosAgua([m]);
  assert.equal(d.has("2026-01-01"), false);
  assert.equal(d.get("2026-01-02"), 14);
});

test("ola de calor marina: 7 días seguidos sobre el percentil 90 de las mismas fechas", () => {
  const d = diarios({ extra: (f) => (f >= "2026-08-14" ? 2 : 0) });
  const e = A.estadoAgua(d, "2026-08-20");
  assert.equal(e.estado, "calor");
  assert.equal(e.dias_seguidos, 7);
  assert.ok(e.anomalia_c >= 1.8 && e.anomalia_c <= 2.2, String(e.anomalia_c));
  assert.deepEqual(e.anios, [2022, 2023, 2024, 2025]);
  assert.ok(e.umbral_c < e.temp_c);
});

test("una racha de 4 días no es ola de calor (Hobday: 5 o más)", () => {
  const d = diarios({ extra: (f) => (f >= "2026-08-17" ? 2 : 0) });
  const e = A.estadoAgua(d, "2026-08-20");
  assert.equal(e.estado, "normal");
  assert.equal(e.dias_seguidos, 4);
});

test("agua más fría de lo normal: 5 días bajo el percentil 10", () => {
  const d = diarios({ extra: (f) => (f >= "2026-08-16" ? -1.5 : 0) });
  const e = A.estadoAgua(d, "2026-08-20");
  assert.equal(e.estado, "frio");
  assert.equal(e.dias_seguidos, 5);
  assert.ok(e.anomalia_c < -1);
});

test("con menos de 3 años guardados no se dice nada (no se adivina)", () => {
  const d = diarios({ anios: [2024, 2025], extra: () => 3 });
  assert.equal(A.estadoAgua(d, "2026-08-20"), null);
  assert.equal(A.climatologiaDia(d, "2026-08-20"), null);
});

test("sin dato del día no hay aviso; el último día completo vale si es de los 3 últimos", () => {
  const d = diarios({ hoy: "2026-08-18" });
  assert.equal(A.estadoAgua(d, "2026-08-20"), null);
  assert.equal(A.ultimoDiaCompleto(d, "2026-08-20"), "2026-08-18");
  assert.equal(A.ultimoDiaCompleto(d, "2026-08-25"), null);
});

test("la racha se corta en 30 días y lo dice", () => {
  const d = diarios({ extra: () => 3 });
  const e = A.estadoAgua(d, "2026-08-20");
  assert.equal(e.estado, "calor");
  assert.equal(e.dias_seguidos, 30);
  assert.equal(e.racha_tope, true);
});

test("meses a pedir: la racha del año y la ventana de los demás años", () => {
  const m = A.mesesParaAviso("2026-12-03", [2024, 2025, 2026]);
  assert.deepEqual(m, ["2024-10", "2024-11", "2024-12", "2025-10", "2025-11", "2025-12", "2026-11", "2026-12"]);
  assert.equal(A.mismaFechaEn("2024-02-29", 2025), "2025-03-01");
  assert.deepEqual(A.aniosSerie("2024-05-01"), [2022, 2023, 2024]);
});

test("río crecido: caudal real frente a su umbral alto; sin umbral, nada", () => {
  assert.deepEqual(A.rioCrecido({ caudal: 90, umbralAlto: 60 }), { crecido: true, caudal_m3s: 90, umbral_alto_m3s: 60, veces: 1.5 });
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

test("panel: lee los meses de Storage (gzip + base64) y salta los que faltan", async () => {
  const meses = [];
  for (const a of [2022, 2023, 2024, 2025]) for (const m of ["10", "11", "12"]) meses.push(mes(`${a}-${m}`, base));
  for (const m of ["11", "12"]) meses.push(mes(`2026-${m}`, (f) => (f <= "2026-12-07" ? base(f) + (f >= "2026-11-30" ? 2.5 : 0) : null)));
  const porRuta = new Map(meses.map((m) => [`mundaka/${m.mes}.json`, { datos: gzipSync(Buffer.from(JSON.stringify(m))).toString("base64") }]));
  const pedidas = [];
  const pedir = async (url) => {
    const ruta = url.slice(A.URL_SERIES.length);
    pedidas.push(ruta);
    const j = porRuta.get(ruta);
    return { ok: !!j, json: async () => j };
  };
  const e = await A.avisoAguaDeSpot("mundaka", "2026-12-08", { pedir });
  assert.equal(e.fecha, "2026-12-07");
  assert.equal(e.estado, "calor");
  assert.equal(e.dias_seguidos, 8);
  assert.ok(pedidas.includes("mundaka/2022-11.json"));
  assert.ok(pedidas.every((p) => p.startsWith("mundaka/")));
  // Sin nada en Storage: null, sin errores.
  assert.equal(await A.avisoAguaDeSpot("nada", "2026-12-08", { pedir }), null);
  // Serie de Open-Meteo (la de hoy): solo se pide el mes actual y no hay aviso.
  for (const [k, v] of porRuta) {
    const m = JSON.parse(gunzipSync(Buffer.from(v.datos, "base64")).toString());
    porRuta.set(k, { datos: gzipSync(Buffer.from(JSON.stringify({ ...m, fuentes: { mar: "marine" } }))).toString("base64") });
  }
  pedidas.length = 0;
  assert.equal(await A.avisoAguaDeSpot("mundaka", "2026-12-08", { pedir }), null);
  assert.deepEqual(pedidas, ["mundaka/2026-12.json"]);
});

test("matriz: ola_calor_marina, anomalia_temp_agua y rio_crecido en el momento", () => {
  const d = diarios({ extra: (f) => (f >= "2026-08-10" ? 2 : 0) });
  const m = { clave: "x", tipo: "captura", fecha: "2026-08-20", hora: "10:00", lat: 43.4, lon: -5.06, region: "cantabrico", modalidad: "costa" };
  const rios = new Map([["ribadesella", { rio: "Sella", clave: "sella", boca: { lat: 43.46, lon: -5.06 } }]]);
  const mesesRios = new Map([["2026-08", { dias: { "2026-08-20": { sella: { caudal: 80, umbral_bajo: 5, umbral_alto: 60 } } } }]]);
  const f = construirFila(m, { serie: null, datos: null, extras: { diariosAgua: d, rios, mesesRios, spotRio: "ribadesella" }, hoy: "2026-08-21" });
  assert.equal(f.datos.momento.ola_calor_marina, "calor");
  assert.ok(f.datos.momento.anomalia_temp_agua > 1.5);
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
  for (const l of ["es", "en", "pt"]) {
    const src = readFileSync(new URL(`../assets/i18n/${l}.js`, import.meta.url), "utf8");
    for (const k of ["titulo", "calor", "frio", "nota_temp", "rio"]) assert.match(src, new RegExp(`"mapa\\.avisos_agua\\.${k}"`), `${l}: ${k}`);
  }
});
