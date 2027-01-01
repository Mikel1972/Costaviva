// test/ola-rompiente.test.js — modelo físico de la ola que rompe
// (functions/_lib/ola-rompiente.js), su aprendizaje y el benchmark
// (scripts/oleaje-reglas/). CLAUDE.md «Ola que rompe: modelo físico».
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  energiaQueLlega, alturaRoturaKG, olaRompiente, fisicaDelSpot, olaFisicaBloque,
  E_MIN, GAMMA, K_LIMITES, HB_LIMITES,
} from "../functions/_lib/ola-rompiente.js";
import EXPOSICION from "../functions/_lib/exposicion-costa-datos.js";
import DATOS from "../functions/_lib/ola-rompiente-datos.js";
import { CAMARAS_OLEAJE } from "../functions/_lib/oleaje-camaras.js";
import { ABRIGO_SPOTS } from "../functions/_lib/oleaje-costero.js";
import { SPOTS } from "../functions/prevision.js";
import { muestras, ajustarTramo, metricas, benchmark, fiabilidadDiaria } from "../scripts/oleaje-reglas/modelo.mjs";
import { decidirCambio } from "../scripts/oleaje-reglas/aprender.mjs";
import { exposicionDesdeRejilla } from "../scripts/oleaje-reglas/exposicion.mjs";

const abierta = (normal, semi = 60) => ({ normal, abertura: Array.from({ length: 36 }, (_, k) => { const d = Math.abs(((k * 10 - normal + 540) % 360) - 180); return d <= semi ? 1 : 0; }) });

test("exposición: de frente llega casi todo, por detrás casi nada", () => {
  const e = abierta(0);
  assert.ok(energiaQueLlega(e, 0) > 0.8);
  assert.ok(energiaQueLlega(e, 45) < energiaQueLlega(e, 0));
  assert.equal(energiaQueLlega(e, 180), E_MIN);
  assert.equal(energiaQueLlega(null, 0), 1);
});

test("Komar-Gaughan: valor conocido y más periodo rompe más", () => {
  assert.ok(Math.abs(alturaRoturaKG(1, 10) - 1.55) < 0.02);
  assert.ok(alturaRoturaKG(2, 14) > alturaRoturaKG(2, 8));
  assert.equal(alturaRoturaKG(0, 10), 0);
});

test("el fondo acota la ola (saturación) y la banda la rodea", () => {
  const par = { K: 1, hb: 2, sigma: 0.4 };
  const r = olaRompiente({ hs: 8, periodo: 16, dir: 0, marea: 0 }, abierta(0), par);
  assert.ok(r.altura <= GAMMA * 2 + 1e-9);
  assert.ok(r.min < r.altura && r.altura < r.max);
  const alta = olaRompiente({ hs: 8, periodo: 16, dir: 0, marea: 1.5 }, abierta(0), par);
  assert.ok(alta.altura > r.altura, "con marea alta entra más ola");
});

test("qué física usa cada spot", () => {
  const datos = { global: { K: 1, hb: 2, sigma: 0.5, fiabilidad: { pequeno: 80 } }, tramos: { a: { K: 1, hb: 2, sigma: 0.3, usar: "fisico" }, b: { K: 1, hb: 2, sigma: 0.3, usar: "coef" } } };
  const abrigo = Object.keys(ABRIGO_SPOTS)[0];
  const tabla = { "camara:a": abierta(0), "camara:b": abierta(0), libre: abierta(0), [abrigo]: abierta(0) };
  assert.equal(fisicaDelSpot(datos, "x", { camara: "a", tabla }).estimacion, false);
  assert.equal(fisicaDelSpot(datos, "x", { camara: "b", tabla }), null);
  assert.equal(fisicaDelSpot(datos, "libre", { tabla: { ...tabla, "camara:sin-tramo": abierta(0) }, camara: "sin-tramo" }).estimacion, true, "cámara sin tramo: física global");
  assert.equal(fisicaDelSpot(datos, "libre", { tabla }).estimacion, true);
  assert.equal(fisicaDelSpot(datos, abrigo, { tabla }).estimacion, true, "el abrigo sale de la batimetría");
  const f = fisicaDelSpot(datos, "libre", { tabla });
  const ahora = olaFisicaBloque(f, { hs: 1, periodo: 9, dir: 0 }, 0);
  const luego = olaFisicaBloque(f, { hs: 1, periodo: 9, dir: 0 }, 72);
  assert.ok(luego.max - luego.min > ahora.max - ahora.min, "la banda se abre con el plazo");
  assert.ok(luego.fiabilidad < ahora.fiabilidad);
});

test("exposición desde una rejilla: mar al norte, tierra al sur", () => {
  const filas = 200, cols = 200;
  const g = { lat0: 43, lon0: -2, dlat: 0.004, dlon: 0.004, filas, cols, v: new Float64Array(filas * cols) };
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) g.v[f * cols + c] = f < 100 ? 50 : -30;
  const e = exposicionDesdeRejilla(g, 43 + 0.004 * 101, -2 + 0.004 * 100);
  assert.ok(e.normal <= 10 || e.normal >= 350, `normal ${e.normal}`);
  assert.equal(e.abertura[0], 1);
  assert.ok(e.abertura[18] < 0.05);
});

test("aprende K y hb de datos sintéticos", () => {
  const expo = abierta(0);
  const real = { K: 0.7, hb: 2.5 };
  const ms = [];
  for (let i = 0; i < 80; i++) {
    const hs = 0.5 + (i % 20) * 0.3, periodo = 7 + (i % 7);
    ms.push({ camara: "x", hs, periodo, dir: 0, marea: 0, verdad: olaRompiente({ hs, periodo, dir: 0, marea: 0 }, expo, real).altura, peso: 1, dia: `d${i % 10}` });
  }
  const p = ajustarTramo(ms, () => expo);
  assert.ok(Math.abs(Math.log(p.K / real.K)) < 0.15, `K ${p.K}`);
  assert.ok(Math.abs(Math.log(p.hb / real.hb)) < 0.2, `hb ${p.hb}`);
});

test("muestras: etiqueta con el mar de fuera de ±45 min, lectura ok de cámara", () => {
  const hist = [
    { fecha: "2027-01-01T10:00:00Z", camara: "c", marAbierto: { hs: 2, hsCorregida: 2.2, periodo: 12, dir: 320, nivelMar: 0.3 }, boya: { hs: 1.9 } },
    { fecha: "2027-01-01T12:00:00Z", camara: "c", estado: "ok", estimacion: 0.9, sustituyeModelo: true, errorRel: 0.3, marAbierto: { hs: 2, periodo: 12, dir: 320 } },
  ];
  const ms = muestras(hist, [{ origen: "foto", banda: "1-2", camara: "c", fecha: "2027-01-01T10:30:00Z" }, { origen: "spot", banda: "1-2", camara: "c", fecha: "2027-01-01T11:00:00Z" }], () => 1.5);
  const etq = ms.filter((m) => m.origen === "foto");
  assert.equal(etq.length, 1);
  assert.equal(etq[0].hs, 2.2);
  assert.equal(etq[0].peso, 5);
  assert.equal(ms.filter((m) => m.origen === "spot").length, 0, "a 60 min no empareja");
  assert.equal(ms.filter((m) => m.origen === "camara").length, 1);
});

test("benchmark y guarda contra empeorar", () => {
  const ms = [{ camara: "c", hs: 1, verdad: 1, peso: 1, origen: "claude" }, { camara: "c", hs: 4, verdad: 2, peso: 1, origen: "claude" }];
  assert.deepEqual(metricas([{ pred: 1.2, verdad: 1, peso: 1 }, { pred: 3, verdad: 2, peso: 1 }]), { n: 2, mae: 0.6, sesgo: 0.6, ok: 50, ok03: 50 });
  const b = benchmark(ms, { modelo: [1, 4], bueno: [1, 2] });
  assert.equal(b.general.todas.bueno.mae, 0);
  assert.equal(b.general.grande.modelo.mae, 2);
  assert.equal(decidirCambio(ms, [1, 2], []).cambiar, true);
  assert.equal(decidirCambio(ms, [1.5, 3], [{ subido: true, errorFisico: 0.2 }]).cambiar, false, "0,75 m frente a 0,2: no sube");
  assert.equal(decidirCambio(ms, [1, 2.1], [{ subido: true, errorFisico: 0.2 }]).cambiar, true);
});

test("datos: exposición de todos los spots y cámaras, parámetros dentro de los límites", () => {
  const faltan = SPOTS.filter((s) => !(s.slug in EXPOSICION)).map((s) => s.slug);
  assert.deepEqual(faltan, []);
  for (const c of Object.keys(CAMARAS_OLEAJE)) assert.ok(EXPOSICION[`camara:${c}`], c);
  for (const p of [DATOS.global, ...Object.values(DATOS.tramos)]) {
    assert.ok(p.K >= K_LIMITES[0] && p.K <= K_LIMITES[1]);
    assert.ok(p.hb >= HB_LIMITES[0] && p.hb <= HB_LIMITES[1]);
    assert.ok(p.sigma > 0);
  }
});

test("fiabilidad diaria: nuestra y la tradicional; ventana de 7 días con pocos puntos", () => {
  const ms = [];
  for (let i = 0; i < 20; i++) ms.push({ dia: "2027-01-02", verdad: 1, peso: 1, origen: "claude" });
  ms.push({ dia: "2027-01-03", verdad: 1, peso: 1, origen: "claude" });
  ms.push({ dia: "2027-01-03", verdad: 1, peso: 1, origen: "camara" });
  const pred = ms.map((_, i) => (i === 0 ? 2 : 1.2)), base = ms.map(() => 3);
  const s = fiabilidadDiaria(ms, pred, base);
  assert.deepEqual(s[0], { fecha: "2027-01-02", fiabilidad: 95, fiabilidad_tradicional: 0, fiabilidad_03: s[0].fiabilidad_03, fiabilidad_tradicional_03: 0, n: 20, ventana_dias: 1 });
  assert.ok(s[0].fiabilidad_03 <= s[0].fiabilidad, "±0,3 m nunca acierta más que ±0,5 m");
  assert.equal(s[1].ventana_dias, 7, "con menos de 20 puntos, 7 días");
  assert.equal(s[1].n, 21, "la lectura de cámara no cuenta");
});

test("tamaño diario: variables, fuentes, observaciones acumuladas y reglas fijas del código", async () => {
  const { tamanoDiario, reglasFijasVigentes, REGLAS_FIJAS, FECHA_MODELO_FISICO } = await import("../scripts/oleaje-reglas/tamano.mjs");
  const { VARIABLES_MODELO } = await import("../functions/_lib/ola-rompiente.js");
  const hist = [
    { fecha: "2026-12-31T10:00:00Z", camara: "a", estado: "ok", marAbierto: { fuente: "copernicus" }, boya: { id: "b1" } },
    { fecha: `${FECHA_MODELO_FISICO}T10:00:00Z`, camara: "b", estado: "dudosa", marAbierto: { fuente: "copernicus" } },
  ];
  const ms = [{ dia: "2026-12-31", origen: "claude" }, { dia: FECHA_MODELO_FISICO, origen: "spot" }, { dia: FECHA_MODELO_FISICO, origen: "camara" }];
  const f = tamanoDiario(hist, ms, { puntos: 100, parametros: 9, parametrosAntes: 4, reglasFijas: 2 });
  const vacio = { correcciones_aplicadas: 0, correcciones_descartadas: 0, discrepancias_explicadas: null, discrepancias_abiertas: null, cierre_pct: null, error_medio_m: null, acierto_temporal_pct: null };
  assert.deepEqual(f[0], { fecha: "2026-12-31", variables: 3, fuentes: 4, puntos: 1, observaciones: 1, parametros: 4, reglas_fijas: 2, ...vacio });
  assert.deepEqual(f[1], { fecha: FECHA_MODELO_FISICO, variables: VARIABLES_MODELO.length, fuentes: 3, puntos: 100, observaciones: 3, parametros: 9, reglas_fijas: 2, ...vacio });
  const ms2 = [{ dia: "2026-12-31", origen: "claude", verdad: 1.5, hs: 4, peso: 1 }, { dia: "2026-12-31", origen: "claude", verdad: 1, hs: 1, peso: 1 }];
  const g = tamanoDiario(hist.slice(0, 1), ms2, { puntos: 1, parametros: 1, reglasFijas: 0, pred: [2.5, 1], pasadas: [{ fecha: "2026-12-31T04:00:00Z", subido: true }] })[0];
  assert.equal(g.error_medio_m, 0.5);
  assert.equal(g.acierto_temporal_pct, 0);
  assert.equal(g.correcciones_aplicadas, 1);
  const raiz = new URL("..", import.meta.url).pathname;
  const vivas = reglasFijasVigentes(raiz);
  assert.ok(vivas.length <= REGLAS_FIJAS.length);
  for (const r of REGLAS_FIJAS) assert.ok(r.motivo && r.patron && r.fichero, r.id);
});

test("marco de módulos: la ola predice e invierte y cierra el bucle A→B→A", async () => {
  const { MODULOS, estadoPunto, invertirMonotona } = await import("../functions/_lib/algoritmo/modulos.js");
  const m = MODULOS.ola_rompiente;
  for (const k of ["id", "variables", "salida", "predecir", "invertir", "verdad", "benchmark", "aprendizaje"]) assert.ok(m[k], k);
  const ctx = { expo: abierta(0), par: { K: 0.8, hb: 4, sigma: 0.4 } };
  const e = estadoPunto({ punto: "x", hora: "2027-01-01T12", mar: { hs: 2, periodo: 11, dir: 0 }, marea: 0 });
  const orilla = m.predecir(e, ctx).valor;
  const vuelta = m.invertir(orilla, e, ctx);
  assert.ok(Math.abs(vuelta.mar.hs - 2) < 0.02, `vuelta ${vuelta.mar.hs}`);
  assert.equal(m.invertir(50, e, ctx), null, "lo que el fondo no deja llegar no se explica con ningún mar");
  assert.equal(invertirMonotona((x) => x * x, 9, 0, 10).toFixed(3), "3.000");
});

test("comité de módulos: acuerdo si una hipótesis mejora a todos; si no, escala", async () => {
  const { resolverDesacuerdo } = await import("../functions/_lib/algoritmo/modulos.js");
  const base = { viento: 1, ola_rompiente: 0.5 };
  const caso = { fecha: "2027-01-01", modulos: ["viento", "ola_rompiente"], tema: "mar de viento", base };
  const hip = [{ id: "boya_mala" }, { id: "direccion_viento" }];
  const errores = { boya_mala: { viento: 1.2, ola_rompiente: 0.3 }, direccion_viento: { viento: 0.8, ola_rompiente: 0.45 } };
  const a = resolverDesacuerdo({ ...caso, hipotesis: hip, evaluar: (h) => errores[h.id] });
  assert.equal(a.estado, "acordado");
  assert.equal(a.acuerdo.hipotesis, "direccion_viento", "la que empeora al viento no vale");
  const b = resolverDesacuerdo({ ...caso, hipotesis: hip.slice(0, 1), evaluar: (h) => errores[h.id] });
  assert.deepEqual([b.estado, b.nivel], ["abierto", "vicepresidente"]);
  assert.equal(resolverDesacuerdo({ ...caso, hipotesis: [], evaluar: () => null, nivel: "vicepresidente" }).nivel, "comité");
});

test("cierre bidireccional: cierra, sospecha de la observación y corrección por sector validada", async () => {
  const { razonar, traza, correccionesSector, cierreDiario, persistencia } = await import("../scripts/oleaje-reglas/cierre.mjs");
  const expo = abierta(0), par = { K: 0.8, hb: 3, sigma: 0.3 };
  const base = { camara: "c", hs: 2, hsBoya: 2, periodo: 11, dir: 0, marea: 0, t: Date.parse("2027-01-01T12:00:00Z"), dia: "2027-01-01" };
  const p = olaRompiente(base, expo, par).altura;
  const ok = razonar({ ...base, verdad: p, origen: "claude", peso: 2 }, p, { par, expo });
  assert.equal(ok.cierra, true);
  assert.ok(Math.abs(ok.hsNecesaria - 2) < 0.05, "B→A→B vuelve a lo medido fuera");
  const raro = razonar({ ...base, verdad: p * 4, origen: "camara", peso: 1 }, p, { par, expo });
  assert.equal(raro.cierra, false);
  assert.equal(raro.causa, "observacion", "la cámara, barata de sospechar");
  assert.match(traza(raro), /observación/);
  const mikel = razonar({ ...base, verdad: p / 2.5, origen: "foto", peso: 5, hsBoya: 0.8 }, p, { par, expo });
  assert.equal(mikel.causa, "modelo_fuera", "si la boya explica lo que vio Mikel, el que falla es el modelo");
  assert.equal(cierreDiario([ok, raro])["2027-01-01"].pct, 50);
  // Sobrestima siempre un 30 % con mar del N: la corrección pasa en las dos mitades.
  const filas = Array.from({ length: 20 }, (_, i) => ({ m: { ...base, camara: "c", dir: 0, dia: `2027-01-${String(i + 1).padStart(2, "0")}`, verdad: 1, peso: 1 }, pred: 1.3 }));
  const c = correccionesSector(filas);
  assert.equal(c.aplicadas.length, 1);
  assert.ok(c.aplicadas[0].factor < 1 && c.aplicadas[0].factor >= 0.6);
  assert.equal(persistencia(filas)["c|N"].mismoSigno, 1);
  // El factor aprendido entra en el modelo por sector.
  assert.ok(olaRompiente(base, expo, { ...par, sectores: { N: 0.8 } }).altura < p);
});

test("la cámara no sustituye a la física: queda como contraste", async () => {
  const { aplicarCamarasASpots } = await import("../functions/_lib/oleaje-camaras.js");
  const ahora = new Date();
  const hora = new Date(ahora.getTime() + 3600e3).toISOString().slice(0, 13) + ":00";
  const spot = { slug: "bakio", bloques: [{ horaISO: hora, altura: [2, 2.4], alturaMarAbierto: [5, 5.5], fuenteOrilla: "fisica", orillaBanda: [1.5, 3.2] }] };
  const [s] = aplicarCamarasASpots([spot], { bakio: { fecha: ahora.toISOString(), estimacion: 3.5, cociente: 1.4, marAbierto: 5.2, encuadre: "principal" } });
  assert.deepEqual(s.bloques[0].altura, [2, 2.4]);
  assert.equal(s.bloques[0].fuenteAltura, undefined);
  if (s.bloques[0].contrasteCamara) assert.equal(s.bloques[0].contrasteCamara.dentroDeBanda, false);
});

test("previsión por plazo: lo dicho a +6/+24/+48/+72 h frente a lo visto", async () => {
  const { puntuarPrevision, PLAZOS } = await import("../scripts/oleaje-reglas/modelo.mjs");
  const expo = abierta(0), par = { K: 0.8, hb: 3, sigma: 0.3 };
  const desde = "2027-01-02T00:00:00.000Z";
  const hs = Array(72).fill(2), periodo = Array(72).fill(11), dir = Array(72).fill(0);
  const verdad = olaRompiente({ hs: 2, periodo: 11, dir: 0 }, expo, par).altura;
  const p = [{ generado: desde, desde, camaras: { c: { hs, periodo, dir, orilla: Array(72).fill(1) } } }];
  const ms = [5, 30, 50, 70].map((h) => ({ camara: "c", origen: "claude", peso: 1, verdad, t: Date.parse(desde) + h * 3600e3 }));
  ms.push({ camara: "c", origen: "camara", peso: 1, verdad, t: Date.parse(desde) + 5 * 3600e3 });
  const r = puntuarPrevision(p, ms, () => par, () => expo);
  assert.deepEqual(Object.keys(r), PLAZOS.map(([k]) => k));
  for (const k of Object.keys(r)) {
    assert.equal(r[k].fisico.n, 1, k);
    assert.equal(r[k].fisico.mae, 0);
    assert.ok(r[k].tradicional.mae > 0);
  }
  assert.equal(puntuarPrevision([{ generado: desde, desde, camaras: { c: { orilla: [1] } } }], ms, () => par, () => expo)["+6 h"].fisico, null, "sin mar de fuera archivado no puntúa");
});

test("indicios: avisos costeros de Meteoalarm, nunca cambian la ola", async () => {
  const I = await import("../functions/_lib/indicios-costa.js");
  const xml = `<feed><entry><cap:geocode><valueName>EMMA_ID</valueName><value>ES840</value></cap:geocode><cap:event>Severe coastalevent warning</cap:event><cap:severity>Severe</cap:severity><cap:onset>2026-12-31T10:00:00+00:00</cap:onset><cap:expires>2027-01-01T22:59:59+00:00</cap:expires></entry>
  <entry><cap:geocode><valueName>EMMA_ID</valueName><value>ES218</value></cap:geocode><cap:event>Moderate wind warning</cap:event><cap:severity>Moderate</cap:severity><cap:onset>2027-01-01T00:00:00+00:00</cap:onset><cap:expires>2027-01-02T00:00:00+00:00</cap:expires></entry></feed>`;
  const zonas = I.avisosCosterosDesdeAtom(xml);
  assert.deepEqual(Object.keys(zonas), ["ES840"], "solo los costeros");
  assert.equal(I.zonaDe(43.3255, -1.9745), "ES840");
  assert.equal(I.zonaDe(39.47, -0.33), null, "sin zona registrada: sin indicio");
  const avisos = { zonas };
  assert.equal(I.nivelAviso(avisos, "ES840", "2027-01-01T12:00:00Z"), 2);
  assert.equal(I.nivelAviso(avisos, "ES840", "2027-01-02T12:00:00Z"), 0);
  assert.equal(I.indicioAviso(avisos, "ES840", "2027-01-01T12:00:00Z", 4.4).sospecha, false, "4,4 m fuera con aviso naranja cuadra");
  assert.equal(I.indicioAviso(avisos, "ES840", "2027-01-02T12:00:00Z", 6).sospecha, true, "6 m fuera sin aviso: sospecha");
  assert.equal(I.horaUTC("2027-01-01T13:00", "Europe/Madrid"), "2027-01-01T12:00:00.000Z");
  const spot = { slug: "donostia", lat: 43.3255, lon: -1.9745, bloques: [{ horaISO: "2027-01-02T13:00", altura: [1.3, 1.6], alturaMarAbierto: [5.8, 6.2], fiabilidad: 60, fuenteOrilla: "fisica" }] };
  const [s] = I.aplicarIndicios([spot], avisos);
  assert.deepEqual(s.bloques[0].altura, [1.3, 1.6], "el indicio no toca la ola");
  assert.equal(s.bloques[0].indicioAviso.sospecha, true);
  assert.ok(s.bloques[0].fiabilidad < 60);
  assert.equal(I.aplicarIndicios([spot], null)[0], spot);
});

test("la regla de vecinos no recorta la física", async () => {
  const { revisarVecinos } = await import("../functions/_lib/coherencia-vecinos.js");
  const mk = (slug, lat, alt, fis) => ({ slug, lat, lon: -2.9, zonaOleaje: { tipo: "abierta", orilla: {} }, bloques: [{ horaISO: "2027-01-01T12:00", altura: alt, alturaMarAbierto: [4, 4.4], ...(fis ? { fuenteOrilla: "fisica" } : {}) }] });
  const spots = [mk("a", 43.40, [0.9, 1.1]), mk("b", 43.41, [1, 1.2]), mk("c", 43.42, [0.9, 1.1]), mk("x", 43.405, [3, 3.5], true)];
  const { spots: r } = revisarVecinos(spots, {});
  assert.deepEqual(r.find((s) => s.slug === "x").bloques[0].altura, [3, 3.5]);
});

test("acierto estricto a ±0,3 m y ruido de la propia verdad", async () => {
  const { metricas, ruidoVerdad, ruidoMd } = await import("../scripts/oleaje-reglas/modelo.mjs");
  const r = metricas([{ pred: 1.25, verdad: 1, peso: 1 }, { pred: 1.4, verdad: 1, peso: 1 }, { pred: 1.6, verdad: 1, peso: 2 }]);
  assert.equal(r.ok, 50);
  assert.equal(r.ok03, 25);
  const t0 = Date.parse("2027-01-01T10:00:00Z");
  const ms = [
    { camara: "c", origen: "camara", verdad: 1.0, t: t0 },
    { camara: "c", origen: "camara", verdad: 1.2, t: t0 + 10 * 60e3 },
    { camara: "c", origen: "foto", verdad: 1.6, t: t0 + 20 * 60e3 },
    { camara: "c", origen: "claude", verdad: 1.5, t: t0 + 30 * 60e3 },
    { camara: "c", origen: "camara", verdad: 3, t: t0 + 5 * 3600e3 },
    { camara: "d", origen: "camara", verdad: 1.1, t: t0 + 5 * 60e3 },
  ];
  const n = ruidoVerdad(ms);
  assert.equal(n.camara_camara.n, 1, "solo pares de la misma cámara y ≤ 1 h");
  assert.equal(n.camara_camara.dif_media, 0.2);
  assert.equal(n.camara_camara.ok03, 100);
  assert.ok(n.camara_etiqueta.n >= 2);
  assert.equal(n.etiqueta_etiqueta.n, 1);
  assert.match(ruidoMd(n), /Ruido de la propia verdad/);
  assert.equal(ruidoVerdad([]).camara_camara, null);
});
