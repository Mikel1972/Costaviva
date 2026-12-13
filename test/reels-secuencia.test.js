// La misma secuencia en los tres países (2026-12-13, Mikel: «todos a la vez
// en los tres países») y una cuenta de Instagram por mercado (Mikel: los
// reels de NZ y Portugal no salen de la cuenta de España).
import { test } from "node:test";
import assert from "node:assert/strict";
import { planComun, fechaComun } from "../scripts/marketing/reels-datos/secuencia.mjs";
import { HORA, construirPieza, cuerpoIssue } from "../scripts/marketing/reels-datos/pieza.mjs";
import { cuentaDePieza, credenciales, cuentaConfigurada, textoFaltaCuenta } from "../scripts/marketing/cuentas.mjs";
import { decidir } from "../scripts/marketing/veto.mjs";

const fmt = (id, extra = {}) => ({ id, zonas: (z) => (extra.zonas ? extra.zonas(z) : true), ...extra });
const ZONAS = [
  { id: "euskadi", mercado: "es", idioma: "es" }, { id: "asturias", mercado: "es", idioma: "es" },
  { id: "nz-hauraki", mercado: "nz", idioma: "en" }, { id: "nz-wellington", mercado: "nz", idioma: "en" },
  { id: "pt-nazare", mercado: "pt", idioma: "pt" },
];
const hoyDe = () => "2026-12-14";
const unoSolo = () => 0.1; // explotar

test("secuencia: el formato del día sale en los tres mercados, cada uno con sus zonas", () => {
  const formatos = [fmt("vacia", { prior: 1.5 }), fmt("sst")];
  const p = planComun({ formatos, zonas: ZONAS, hoyDe, aleatorio: unoSolo });
  assert.equal(p.formato, "vacia");
  assert.deepEqual(p.piezas.map((x) => x.mercado), ["es", "nz", "pt"]);
  for (const x of p.piezas) for (const z of x.candidatas) assert.equal(ZONAS.find((q) => q.id === z).mercado, x.mercado);
});

test("secuencia: un mercado sin zona para ese formato se salta (bonito solo en España)", () => {
  const formatos = [fmt("bonito", { prior: 2, zonas: (z) => z.mercado === "es" })];
  const p = planComun({ formatos, zonas: ZONAS, hoyDe, aleatorio: unoSolo });
  assert.deepEqual(p.piezas.map((x) => x.mercado), ["es"]);
  assert.deepEqual(p.saltados.map((x) => x.mercado), ["nz", "pt"]);
});

test("secuencia: cada mercado con sus reglas (vacia como mucho 1 de cada 3 y cada 7 días)", () => {
  const vacia = fmt("vacia", { prior: 1.5, cuota: { max: 1, ventana: 3 }, cadaDias: 7 });
  const historial = [
    { formato: "vacia", zona: "nz-wellington", mercado: "nz", fecha: "2026-12-10", creadoEn: "2026-12-10T00:00:00Z" },
    { formato: "sst", zona: "nz-hauraki", mercado: "nz", fecha: "2026-12-11" },
  ];
  const p = planComun({ formatos: [vacia, fmt("sst")], zonas: ZONAS, historial, hoyDe, aleatorio: unoSolo });
  assert.equal(p.formato, "vacia");
  assert.deepEqual(p.piezas.map((x) => x.mercado), ["es", "pt"], "NZ hizo vacia hace 4 días: se salta");
  // Nunca dos seguidos del mismo formato en un mercado.
  const h2 = [{ formato: "vacia", zona: "pt-nazare", mercado: "pt", fecha: "2026-12-01" }];
  const p2 = planComun({ formatos: [fmt("vacia", { prior: 1.5 })], zonas: ZONAS, historial: h2, hoyDe, aleatorio: unoSolo });
  assert.ok(!p2.piezas.some((x) => x.mercado === "pt"));
});

test("secuencia: el mismo día en todos, libre en todos, a la hora fuerte de cada mercado", () => {
  const desde = { es: "2026-12-16", nz: "2026-12-17", pt: "2026-12-16" };
  assert.equal(fechaComun({ mercados: ["es", "nz", "pt"], desdeDe: (m) => desde[m] }), "2026-12-17");
  assert.equal(fechaComun({ mercados: ["es", "nz"], desdeDe: (m) => desde[m], ocupadas: [{ fecha: "2026-12-17", mercado: "es" }] }), "2026-12-18");
  assert.deepEqual(HORA, { es: "18:30", nz: "19:30", pt: "18:30" });
});

test("cuentas: cada pieza en la cuenta de su mercado y nunca con las credenciales de España", () => {
  assert.equal(cuentaDePieza({ mercado: "nz" }), "nz");
  assert.equal(cuentaDePieza({ campana: "20261105-reel-especie-nz-kingfish" }), "nz");
  assert.equal(cuentaDePieza({ campana: "20261216-reel-datos-vacia-pt-nazare" }), "pt");
  assert.equal(cuentaDePieza({ cuenta: "pt", mercado: "es" }), "pt");
  assert.equal(cuentaDePieza({}), "es");
  const env = { META_PAGE_ACCESS_TOKEN: "t", META_IG_BUSINESS_ACCOUNT_ID: "1", META_PAGE_ID: "2" };
  assert.equal(cuentaConfigurada("es", env), true);
  assert.equal(cuentaConfigurada("nz", env), false, "NZ no usa las de España");
  assert.deepEqual(credenciales("nz", env), { token: "", igId: "", pageId: "" });
  const conNz = { ...env, META_PAGE_ACCESS_TOKEN_NZ: "tn", META_IG_BUSINESS_ACCOUNT_ID_NZ: "9", META_PAGE_ID_NZ: "1421740947699164" };
  assert.equal(cuentaConfigurada("nz", conNz), true);
  assert.deepEqual(credenciales("nz", conNz), { token: "tn", igId: "9", pageId: "1421740947699164" });
  assert.equal(cuentaConfigurada("pt", conNz), false);
  assert.match(textoFaltaCuenta("pt"), /META_IG_BUSINESS_ACCOUNT_ID_PT[\s\S]*META_PAGE_ACCESS_TOKEN_PT/);
});

test("cuentas: el robot marca la cuenta en la pieza y el Issue de Portugal dice que espera su cuenta", () => {
  const p = construirPieza({ fecha: "2026-12-17", hora: "18:30", mercado: "pt", formato: "vacia", zona: "pt-nazare", gancho: "vaciar", captionInstagram: "x", captionFacebook: "x" });
  assert.equal(p.cuenta, "pt");
  assert.match(cuerpoIssue(p), /Pendiente de cuenta de Instagram de Portugal/);
  const n = construirPieza({ fecha: "2026-12-17", hora: "19:30", mercado: "nz", formato: "sst", zona: "nz-hauraki", gancho: "cambio", captionInstagram: "x", captionFacebook: "x" });
  assert.match(cuerpoIssue(n), /@costaviva\.nz/);
});

test("cuentas: la publicación automática no publica una pieza de NZ sin la cuenta de NZ", () => {
  const pieza = { fecha: "2026-11-01", hora: "07:00", mercado: "nz", campana: "20261101-reel-especie-nz-snapper", publicUrl: "https://costaviva.org/assets/marketing/reels/x.mp4" };
  const d = decidir({ issue: 1, pieza, creado: "2026-10-30T00:00:00Z", ahora: new Date("2026-11-01T12:00:00Z"), automatica: "true", cuentaLista: (c) => c === "es" });
  assert.equal(d.accion, "avisar");
  assert.match(d.motivo, /Nueva Zelanda[\s\S]*_NZ/);
});
