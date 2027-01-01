// «Hoy voy a por…» (2027-01-01): lógica pura de assets/js/voy-a-por.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as V from "../assets/js/voy-a-por.js";

const leer = (r) => JSON.parse(readFileSync(new URL(`../${r}`, import.meta.url), "utf8"));
const DATOS = leer("assets/datos/especies.json");
const TABLA = leer("assets/datos/objetivo-tecnica.json");
const BAKIO = { lat: 43.43, lon: -2.81 };

test("solo España y Portugal (/hoy-especie no calcula NZ ni Florida)", () => {
  assert.equal(V.regionDisponible(BAKIO), "cantabrico");
  assert.equal(V.regionDisponible({ lat: 38.7, lon: -9.4 }), "portugal");
  assert.equal(V.regionDisponible({ lat: -36.85, lon: 174.76 }), null);
  assert.equal(V.regionDisponible({ lat: 27.9, lon: -82.8 }), null);
  assert.equal(V.regionDisponible(null), null);
});

test("rejilla: hasta 10 de temporada sin veda, en el orden de especies.json; «Ver todas» = el país", () => {
  for (const mes of [1, 5, 9]) {
    const { top, todas } = V.especiesParaElegir(DATOS, { region: "cantabrico", mes });
    assert.ok(top.length > 0 && top.length <= V.MAX_TOP, `mes ${mes}: ${top.length}`);
    assert.ok(top.every((e) => e.presencia.cantabrico.meses.includes(mes)));
    const orden = DATOS.especies.map((e) => e.id);
    assert.deepEqual(top.map((e) => e.id), [...top.map((e) => e.id)].sort((a, b) => orden.indexOf(a) - orden.indexOf(b)));
    assert.ok(todas.every((x) => !x.especie.id.startsWith("nz-")));
    assert.ok(todas.length >= top.length);
    for (const e of top) assert.equal(todas.find((x) => x.especie.id === e.id).temporada, true);
  }
  // La lubina en el Cantábrico es de abril a diciembre (Gobierno Vasco): en mayo sí, en enero no.
  assert.ok(V.especiesParaElegir(DATOS, { region: "cantabrico", mes: 5 }).top.some((e) => e.id === "lubina"));
  assert.equal(V.especiesParaElegir(DATOS, { region: "cantabrico", mes: 1 }).todas.find((x) => x.especie.id === "lubina").temporada, false);
  assert.deepEqual(V.especiesParaElegir(null, { region: "cantabrico", mes: 1 }), { top: [], todas: [] });
});

test("spots candidatos: los más cercanos, con distancia; lejos, los 3 más cercanos", () => {
  const spots = [
    { slug: "bakio", nombre: "Bakio", lat: 43.43, lon: -2.81 },
    { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989 },
    { slug: "getxo", nombre: "Getxo", lat: 43.35, lon: -3.01 },
    { slug: "roses", nombre: "Roses", lat: 42.26, lon: 3.18 },
    { slug: "roto", nombre: "Roto", lat: 43.4, lon: -2.8, error: true },
    { slug: "sin", nombre: "Sin coords" },
  ];
  const c = V.spotsCandidatos(spots, BAKIO);
  assert.deepEqual(c.map((s) => s.slug), ["bakio", "mundaka", "getxo"]);
  assert.ok(c[0].km < 1 && c[1].km < 12);
  assert.deepEqual(V.spotsCandidatos(spots, BAKIO, { max: 2 }).map((s) => s.slug), ["bakio", "mundaka"]);
  // Nada a menos de 60 km: los 3 más cercanos igualmente.
  assert.deepEqual(V.spotsCandidatos(spots, { lat: 40.0, lon: -1.0 }).length, 3);
  assert.deepEqual(V.spotsCandidatos(spots, null), []);
});

test("orden: por la nota de la mejor hora de hoy (la de /hoy-especie), desempate por cercanía", () => {
  const sp = (slug, km) => ({ slug, nombre: slug, km });
  const r = (mejor, ahora = null, extra = {}) => ({ spot: { nombre: "N" }, indice: ahora == null ? null : { puntuacion: ahora, nivel: "medio" }, mejorHora: mejor == null ? null : { hora: "07:00", puntuacion: mejor, nivel: mejor >= 60 ? "bueno" : "medio", dia: "hoy" }, ...extra });
  const res = V.ordenarSpots([
    { spot: sp("a", 5), r: r(55, 40) },
    { spot: sp("b", 9), r: r(72, 30) },
    { spot: sp("c", 2), r: r(72, 50) },
    { spot: sp("d", 1), r: r(null, 66) },
    { spot: sp("e", 1), r: null },
    { spot: sp("f", 1), r: { error: "datos" } },
    { spot: sp("g", 1), r: { fueraTemporada: true } },
  ]);
  assert.deepEqual(res.mejores.map((x) => [x.slug, x.nota]), [["c", 72], ["b", 72], ["d", 66]]);
  assert.equal(res.mejores[0].mejorHora.hora, "07:00");
  assert.equal(res.fueraTemporada, false);
  assert.deepEqual(V.ordenarSpots([{ spot: sp("g", 1), r: { fueraTemporada: true } }]), { mejores: [], fueraTemporada: true, sinDatos: false });
  assert.deepEqual(V.ordenarSpots([{ spot: sp("e", 1), r: null }]), { mejores: [], fueraTemporada: false, sinDatos: true });
});

test("técnicas habituales de objetivo-tecnica.json (submarina solo en submarina)", () => {
  const grupos = DATOS.reglas_expertas?.grupos_especies || {};
  assert.deepEqual(V.tecnicasDeEspecie(TABLA, "calamar", { grupos }), ["Eging"]);
  assert.ok(V.tecnicasDeEspecie(TABLA, "lubina", { grupos }).includes("Spinning"));
  assert.ok(V.tecnicasDeEspecie(TABLA, "lubina", { grupos }).every((t) => !t.startsWith("Submarina")));
  assert.ok(V.tecnicasDeEspecie(TABLA, "lubina", { grupos, modalidad: "submarina" }).every((t) => t.startsWith("Submarina")));
  assert.deepEqual(V.tecnicasDeEspecie(null, "lubina"), []);
});

test("ficha práctica: cebos con fuente, talla de la zona (Euskadi) y veda", () => {
  const lubina = DATOS.especies.find((e) => e.id === "lubina");
  const f = V.fichaPractica(lubina, { region: "cantabrico", centro: BAKIO, mes: 5, tabla: TABLA, grupos: DATOS.reglas_expertas?.grupos_especies });
  assert.ok(f.cebos.length > 0 && f.cebos.length <= 4);
  assert.ok(f.cebos.every((c) => c.nombre));
  assert.ok(f.talla && Number.isFinite(f.talla.cm));
  assert.equal(f.talla.fuente.jurisdiccion, "ES-PV");
  assert.equal(f.veda, null);
  // Con veda activa, se dice.
  const conVeda = { ...lubina, vedas: [{ meses: [5], texto: "prueba" }] };
  assert.ok(V.fichaPractica(conVeda, { region: "cantabrico", centro: BAKIO, mes: 5 }).veda);
  assert.equal(V.fichaPractica(null, {}), null);
});

test("slug de la especie para /hoy-especie y la ficha pública", () => {
  assert.equal(V.slugEspecie("bonito_norte"), "bonito-norte");
  assert.equal(V.slugEspecie("lubina"), "lubina");
});

test("la vista: sin on*=, sin IA, una llamada a /hoy-especie por spot y textos en los tres idiomas", () => {
  const vista = readFileSync(new URL("../assets/js/voy-a-por-vista.js", import.meta.url), "utf8");
  assert.doesNotMatch(vista, /\son[a-z]+=/);
  assert.doesNotMatch(vista, /anthropic|claude|open-meteo/i);
  assert.match(vista, /\/hoy-especie\?\$\{q\}/);
  const claves = [...new Set([...vista.matchAll(/t\("(voyapor\.[a-z_]+)"/g)].map((m) => m[1]))];
  assert.ok(claves.length >= 15);
  for (const idioma of ["es", "en", "pt"]) {
    const d = readFileSync(new URL(`../assets/i18n/${idioma}.js`, import.meta.url), "utf8");
    for (const k of claves) assert.ok(d.includes(`"${k}"`), `${idioma}: ${k}`);
  }
  for (const pagina of ["index.html", "tabla.html"]) {
    const html = readFileSync(new URL(`../${pagina}`, import.meta.url), "utf8");
    assert.match(html, /id="btnVoyAPor" hidden data-i18n="voyapor.boton"/, pagina);
    assert.match(html, /montarVoyAPor\(/, pagina);
  }
});

test("cuenta gratis: el mejor spot de hoy; Premium: la lista entera", () => {
  const m = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  assert.deepEqual(V.recortarPorPlan(m, true), { visibles: m, ocultos: 0 });
  assert.deepEqual(V.recortarPorPlan(m, false), { visibles: [m[0]], ocultos: 2 });
  assert.deepEqual(V.recortarPorPlan([], false), { visibles: [], ocultos: 0 });
  const vista = readFileSync(new URL("../assets/js/voy-a-por-vista.js", import.meta.url), "utf8");
  assert.match(vista, /import \{ premiumEn \} from "\.\/plan\.js"/);
  assert.match(vista, /V\.recortarPorPlan\(res\.mejores, premium\(\)\)/);
  assert.match(vista, /\/suscripcion\?desde=voy-a-por/);
});
