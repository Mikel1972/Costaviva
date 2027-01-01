// Vigía de frescura (2026-12-02): umbrales, evaluación y que ningún campo
// nuevo de /prevision se quede sin vigilar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAMPOS, CLAVES_PREVISION, CLAVES_SPOT, CLAVES_BLOQUE, CUENCAS_CAUDAL, CAUDALES_SIN_SERVICIO } from "../scripts/vigia/frescura-campos.mjs";
import { CUENCAS_CAUDAL as CUENCAS_PREVISION, unirCaudales, parsearCaudalJucar } from "../functions/prevision.js";
import { EXTRACTORES, aMs, medidaTablaVacia, madridAUtc, evaluar, clavesSinUmbral, textoInforme, resultadoJson, formatoEdad } from "../scripts/vigia/frescura-logica.mjs";

const H = 3600 * 1000;
const AHORA = Date.parse("2026-12-02T22:00:00Z");

test("config: ids únicos, umbral, productor, ficheros y cómo diagnosticar en cada campo", () => {
  const ids = new Set();
  for (const c of CAMPOS) {
    assert.ok(!ids.has(c.id), `id repetido ${c.id}`);
    ids.add(c.id);
    assert.equal(typeof c.max_horas, "number", c.id);
    assert.ok(c.workflow_productor && c.diagnostico && c.nombre, c.id);
    assert.ok(Array.isArray(c.ficheros) && c.ficheros.length, c.id);
    assert.ok(["prevision", "storage", "bd", "endpoint", "github", "repo"].includes(c.lector), c.id);
    if (["prevision", "endpoint", "repo"].includes(c.lector)) assert.equal(typeof EXTRACTORES[c.extraer], "function", c.id);
    if (c.lector === "bd") assert.match(`${c.tabla}.${c.columna}`, /^[a-z_]+\.[a-z_]+$/, c.id);
  }
  for (const c of CAMPOS) if (c.comparar) assert.ok(ids.has(c.comparar.con), `${c.id} compara con ${c.comparar.con}`);
  for (const mapa of [CLAVES_PREVISION, CLAVES_SPOT, CLAVES_BLOQUE]) {
    for (const [k, v] of Object.entries(mapa)) assert.ok(v === null || ids.has(v), `${k} -> ${v}`);
  }
});

test("todo campo de primer nivel que devuelve /prevision tiene umbral", () => {
  const src = readFileSync(new URL("../functions/prevision.js", import.meta.url), "utf8");
  const claves = new Set(["generado_en"]); // la añade scripts/prevision/precalcular.mjs
  for (const m of src.matchAll(/(?:return|JSON\.stringify\()\s*\{\s*(spots: resultados[^}]*)\}/g)) {
    for (const parte of m[1].split(",")) claves.add(parte.split(":")[0].trim());
  }
  assert.ok(claves.has("turbidez") && claves.has("spots"), "no se encontró el objeto de /prevision");
  const sinUmbral = [...claves].filter((k) => !(k in CLAVES_PREVISION));
  assert.deepEqual(sinUmbral, [], "Añade estas claves a CLAVES_PREVISION (scripts/vigia/frescura-campos.mjs) con su campo de frescura");
});

test("clavesSinUmbral: avisa de claves nuevas de spot y de bloque", () => {
  const prev = { spots: [{ slug: "a", nuevo: 1, bloques: [{ hora: "1", olaRara: 2 }] }], turbidez: {}, otra: 1 };
  assert.deepEqual(clavesSinUmbral(prev), ["otra", "spots[].nuevo", "spots[].bloques[].olaRara"]);
});

test("fechas: día sin hora = mediodía UTC; SAIH en hora de Madrid; sin zona = UTC", () => {
  assert.equal(aMs("2026-12-02"), Date.parse("2026-12-02T12:00:00Z"));
  assert.equal(aMs("22:50 | 02-12-2026"), Date.parse("2026-12-02T21:50:00Z")); // invierno, +1
  assert.equal(aMs("10:00 | 15-07-2026"), Date.parse("2026-07-15T08:00:00Z")); // verano, +2
  assert.equal(madridAUtc(2026, 3, 29, 12, 0), Date.parse("2026-03-29T10:00:00Z")); // día del cambio
  assert.equal(aMs("2026-12-02T22:00"), Date.parse("2026-12-02T22:00:00Z"));
  assert.equal(aMs("2026-12-02T21:00:00+0000"), Date.parse("2026-12-02T21:00:00Z"));
  assert.equal(aMs("Wed, 02 Dec 2026 21:53:47 GMT"), Date.parse("2026-12-02T21:53:47Z"));
  assert.equal(aMs(null), null);
  assert.equal(aMs("basura"), null);
});

const campo = (o) => ({ nombre: o.id, lector: "bd", tabla: "t", columna: "c", workflow_productor: "w.yml", ficheros: ["f"], diagnostico: "d", ...o });

test("evaluar: dentro del umbral ok, fuera viejo, sin leer no comprobable", () => {
  const campos = [campo({ id: "a", max_horas: 3 }), campo({ id: "b", max_horas: 3 }), campo({ id: "c", max_horas: 3 }), campo({ id: "d", max_horas: 3 })];
  const r = evaluar({ a: { fecha: AHORA - 2 * H }, b: { fecha: AHORA - 4 * H }, c: { error: "HTTP 500" }, d: { fecha: null } }, { ahora: AHORA, campos });
  assert.deepEqual(r.map((x) => x.estado), ["ok", "viejo", "no_comprobable", "viejo"]);
  assert.equal(r[1].edad_horas, 4);
  assert.match(r[1].detalle, /4 h \(máx\. 3 h\)/);
  assert.equal(r[0].workflow_productor, "w.yml");
  assert.deepEqual(r[0].ficheros_relevantes, ["f"]);
});

test("evaluar: un problema declarado es viejo aunque la fecha sea de hoy", () => {
  const r = evaluar({ a: { fecha: AHORA, problema: "una cuenca falla" } }, { ahora: AHORA, campos: [campo({ id: "a", max_horas: 6 })] });
  assert.equal(r[0].estado, "viejo");
  assert.match(r[0].detalle, /una cuenca falla/);
});

test("evaluar: el caso de la turbidez (la app por detrás de su fuente) sale viejo aunque esté dentro de su edad", () => {
  const campos = [
    campo({ id: "app", max_horas: 24 * 60, comparar: { con: "bd", max_desfase_horas: 20 } }),
    campo({ id: "bd", max_horas: 54 }),
  ];
  const r = evaluar({ app: { fecha: aMs("2026-10-12") }, bd: { fecha: aMs("2026-12-02") } }, { ahora: AHORA, campos });
  assert.equal(r[1].estado, "ok");
  assert.equal(r[0].estado, "viejo");
  assert.match(r[0].detalle, /por detrás de bd/);
  // Un día de diferencia con max 20 h: viejo; el mismo día: ok.
  const r2 = evaluar({ app: { fecha: aMs("2026-12-02") }, bd: { fecha: aMs("2026-12-02") } }, { ahora: AHORA, campos });
  assert.equal(r2[0].estado, "ok");
});

test("extractores de /prevision", () => {
  const prev = {
    generado_en: "2026-12-02T21:50:00Z",
    spots: [
      { slug: "a", zona: "Europe/Madrid", fuenteViento: "metno" },
      { slug: "b", zona: "Europe/Madrid", fuenteViento: "openmeteo", avisoViento: "MET caducada: viento de Open-Meteo" },
      { slug: "c", zona: "Europe/Madrid", fuenteViento: "openmeteo" },
      { slug: "nz", zona: "Pacific/Auckland", fuenteViento: "openmeteo" },
    ],
    turbidez: { x: { actualizado: "2026-10-11" }, y: { actualizado: "2026-10-12" } },
    camaras: { x: { comprobadoEn: "2026-12-02T21:30:00Z", sinSenal: true } },
    caudales: { besaya: { caudal: 4.2, actualizado: "22:50 | 02-12-2026" }, sella: null, error: "Error: no se encontró el array de aforos" },
    rayosNacional: { actualizado: "2026-12-02T20:00:00Z" },
    monteRios: { r: { p: { actualizado: "2026-12-02T00:10:00Z" } } },
  };
  const g = EXTRACTORES.previsionGenerada(prev, { cabeceras: { "x-prevision": "precalculada" } });
  assert.equal(g.fecha, Date.parse("2026-12-02T21:50:00Z"));
  assert.equal(g.problema, undefined);
  assert.match(EXTRACTORES.previsionGenerada(prev, { cabeceras: {} }).problema, /en vivo/);
  const v = EXTRACTORES.vientoMet(prev);
  assert.match(v.problema, /Open-Meteo/);
  assert.match(v.detalle, /1 de 3 spots/);
  assert.equal(EXTRACTORES.turbidezApp(prev).fecha, aMs("2026-10-12"));
  assert.equal(EXTRACTORES.camarasApp(prev).fecha, Date.parse("2026-12-02T21:30:00Z"));
  const c = EXTRACTORES.caudales(prev);
  assert.match(c.problema, /aforos/);
  assert.match(c.detalle, /sin dato: sella/);
  assert.equal(EXTRACTORES.rayos(prev).fecha, Date.parse("2026-12-02T20:00:00Z"));
  assert.equal(EXTRACTORES.monteRiosApp(prev).fecha, Date.parse("2026-12-02T00:10:00Z"));
  assert.equal(EXTRACTORES.estacionesAemet(prev).no_comprobable, true);
});

test("extractores de endpoints y del repo", () => {
  assert.match(EXTRACTORES.radarLluvia({ tomas: [], ultima: null }).problema, /sin tomas/);
  assert.equal(EXTRACTORES.radarLluvia({ tomas: ["a"], ultima: "2026-12-02T21:55:00Z" }).fecha, Date.parse("2026-12-02T21:55:00Z"));
  assert.equal(EXTRACTORES.luna({ fase: "Llena" }, { ahora: AHORA }).fecha, AHORA);
  assert.match(EXTRACTORES.luna({}).problema, /fase/);
  const linz = EXTRACTORES.coberturaLinz(null, { ahora: AHORA, existe: (r) => r.endsWith("2026.json") });
  assert.match(linz.problema, /linz-mareas-2027/);
  assert.equal(EXTRACTORES.coberturaLinz(null, { ahora: AHORA, existe: () => true }).problema, undefined);
});

test("informe y JSON para la rutina", () => {
  const campos = [campo({ id: "a", max_horas: 3 }), campo({ id: "b", max_horas: 3 })];
  const bien = evaluar({ a: { fecha: AHORA }, b: { fecha: AHORA } }, { ahora: AHORA, campos });
  assert.match(textoInforme(bien), /Todo al día/);
  const mal = evaluar({ a: { fecha: AHORA - 10 * H }, b: { error: "x" } }, { ahora: AHORA, campos });
  const t = textoInforme(mal, ["spots[].nuevo"]);
  assert.match(t, /1 de 2 campos con datos viejos/);
  assert.match(t, /Sin comprobar: b/);
  assert.match(t, /spots\[\]\.nuevo/);
  assert.doesNotMatch(textoInforme(evaluar({ a: { fecha: AHORA, problema: "con `comillas` y ${x}" }, b: { fecha: AHORA } }, { ahora: AHORA, campos })), /`|\$\{/);
  const j = resultadoJson(mal, { ahora: AHORA });
  assert.equal(j.generado, new Date(AHORA).toISOString());
  assert.deepEqual(j.resumen, { ok: 0, viejo: 1, no_comprobable: 1 });
  for (const k of ["id", "fuente", "edad_horas", "max_horas", "estado", "detalle", "workflow_productor", "ficheros_relevantes", "diagnostico"]) assert.ok(k in j.campos[0], k);
});

test("formatoEdad", () => {
  assert.equal(formatoEdad(0.5), "30 min");
  assert.equal(formatoEdad(13.24), "13.2 h");
  assert.equal(formatoEdad(72), "3 días");
  assert.equal(formatoEdad(null), "?");
});

// 2026-12-14: caudales por cuenca. El Júcar (saih.chj.es) rechaza las
// peticiones automáticas desde el 2026-12-02; el Sella salía null por una
// estación renombrada. Ninguno de los dos debe esconderse.
test("caudales: la lista de cuencas del vigía es la de /prevision", () => {
  assert.deepEqual(CUENCAS_CAUDAL, CUENCAS_PREVISION);
  for (const [k, v] of Object.entries(CAUDALES_SIN_SERVICIO)) {
    assert.ok(k in CUENCAS_CAUDAL, k);
    assert.match(v.desde, /^\d{4}-\d{2}-\d{2}$/, k);
    assert.match(v.revisar, /^\d{4}-\d{2}-\d{2}$/, k);
    assert.ok(v.motivo.length > 20, k);
    // Una excepción no puede durar más de ~3 meses sin volver a mirarla.
    assert.ok(Date.parse(v.revisar) - Date.parse(v.desde) <= 100 * 24 * H, `${k}: revisar antes`);
  }
});

test("unirCaudales: una cuenca caída saca sus ríos null y su motivo, sin tapar las demás", () => {
  const ok = { caudal: 1, actualizado: "10:15 | 14-12-2026" };
  const u = unirCaudales({
    cantabrico: { sella: ok, besaya: ok, pas: ok, ason: ok, eo: ok },
    jucar: { error: "Error: saih.chj.es rechaza" },
    segura: { error: "Error: HTTP 500" },
    galicia: { lagares: { caudal: 2 } },
    catalunya: { tordera: ok, muga: null },
  });
  assert.equal(u.jucar, null);
  assert.equal(u.turia, null);
  assert.equal(u.segura, null);
  assert.deepEqual(Object.keys(u.errores).sort(), ["jucar", "segura"]);
  assert.equal(u.muga, null);
  assert.equal(unirCaudales({ cantabrico: {}, jucar: {}, segura: {}, galicia: {}, catalunya: {} }).errores, undefined);
});

test("Júcar: la página «Request Rejected» del cortafuegos da un error claro", () => {
  const rechazo = "<html><head><title>Request Rejected</title></head><body>The requested URL was rejected.</body></html>";
  assert.throws(() => parsearCaudalJucar(rechazo), /rechaza las peticiones automáticas/);
  assert.throws(() => parsearCaudalJucar("<html></html>"), /array de aforos/);
  const v = parsearCaudalJucar('<script>let aforos = [{"fldTNombre":"EA 89 HUERTO MULET","lastValue":"12.345","lastValueFecha":"14/12/2026 10:00"}];</script>');
  assert.equal(v.jucar.caudal, 12.35);
  assert.equal(v.turia, null);
});

test("vigía de caudales: cuenca conocida caída = aviso hasta su revisión; río suelto sin dato = rojo", () => {
  const sin = { jucar: { desde: "2026-12-02", revisar: "2027-01-15", motivo: "cortafuegos de saih.chj.es" } };
  const ok = { caudal: 1, actualizado: "10:15 | 14-12-2026" };
  const base = { sella: ok, besaya: ok, pas: ok, ason: ok, eo: ok, jucar: null, turia: null, mijares: null, segura: { caudal: 3 }, lagares: { caudal: 2 }, tordera: ok, muga: ok, errores: { jucar: "Error: saih.chj.es rechaza" } };
  const hoy = Date.parse("2026-12-14T12:00:00Z");
  const a = EXTRACTORES.caudales({ caudales: base }, { ahora: hoy, sinServicio: sin });
  assert.equal(a.problema, undefined);
  assert.match(a.detalle, /9 de 12 ríos con dato/);
  assert.match(a.detalle, /jucar sin servicio conocido desde 2026-12-02/);
  assert.equal(a.fecha, aMs("10:15 | 14-12-2026"));
  const tarde = EXTRACTORES.caudales({ caudales: base }, { ahora: Date.parse("2027-01-16T12:00:00Z"), sinServicio: sin });
  assert.match(tarde.problema, /pasó su fecha de revisión/);
  const sella = EXTRACTORES.caudales({ caudales: { ...base, sella: null } }, { ahora: hoy, sinServicio: sin });
  assert.match(sella.problema, /sin dato de sella con su cuenca respondiendo/);
  const otra = EXTRACTORES.caudales({ caudales: { ...base, segura: null, errores: { ...base.errores, segura: "HTTP 500" } } }, { ahora: hoy, sinServicio: sin });
  assert.match(otra.problema, /la cuenca segura falla/);
  const vuelve = EXTRACTORES.caudales({ caudales: { ...base, jucar: ok, turia: ok, mijares: ok, errores: undefined } }, { ahora: hoy, sinServicio: sin });
  assert.equal(vuelve.problema, undefined);
  assert.match(vuelve.detalle, /vuelve a responder/);
});

test("claves de bloque de la corrección por cámara tienen campo", () => {
  for (const k of ["alturaModelo", "fuenteAltura", "factorCamara"]) assert.ok(k in CLAVES_BLOQUE, k);
});

test("flota AIS: tabla vacía con el robot al día es ok; con el robot parado, viejo", () => {
  // 21 y 22/12/2026: tras el temporal ninguna celda llegaba a 3 barcos y el
  // vigía daba «viejo» con flota-ais.yml escuchando cada 2 h.
  const campos = CAMPOS.filter((c) => c.id === "flota_ais");
  assert.equal(campos[0].vacia_si_workflow, "flota-ais.yml");
  const ahora = Date.parse("2026-12-22T05:17:00Z");
  const run = (updated_at, extra = {}) => ({ event: "workflow_dispatch", conclusion: "success", updated_at, ...extra });
  const estado = (runs) => evaluar({ flota_ais: medidaTablaVacia({ workflow_runs: runs }) }, { ahora, campos })[0].estado;
  assert.equal(estado([run("2026-12-22T04:51:29Z"), run("2026-12-22T02:51:29Z")]), "ok");
  assert.equal(estado([run("2026-12-21T20:51:29Z")]), "viejo");
  assert.equal(estado([]), "viejo");
  // No valen ni una fallida ni la del schedule (puede salir en verde sin escuchar).
  assert.equal(estado([run("2026-12-22T04:51:29Z", { conclusion: "failure" }), run("2026-12-22T04:51:29Z", { event: "schedule" })]), "viejo");
});
