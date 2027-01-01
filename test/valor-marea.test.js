// test/valor-marea.test.js — bloques propios de las páginas de mareas de
// España y Portugal (functions/_lib/seo/valor-marea.js, 2026-12-02): mejor
// hora para pescar, sol y luna, curva SVG, especies de la zona, cerca de
// aquí y primer párrafo, y sus alternativas cuando falta el dato.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as VA from "../assets/js/ventana-actividad.js";
import { horaLocalISO, isoLocal } from "../assets/js/regiones.js";
import {
  mejoresHorasHoy, solYLuna, curvaMareaHoy, svgCurvaMarea, especiesDeLaZona, proximasEspecies, normaGeneral,
  cercaDeAqui, camaraMasCercana, hechosDelDia, parrafoInicial, htmlValorMarea, calcularValorMarea, slugsConCamara,
} from "../functions/_lib/seo/valor-marea.js";
import { serieHorariaSpot } from "../functions/_lib/seo/indice-hoy.js";
import { valorMareaDe } from "../functions/_lib/seo/carga.js";
import { datosEspeciesDePais } from "../functions/_lib/regiones-activas.js";
import { renderizarPagina } from "../functions/mareas/[slug].js";
import { IB } from "../functions/_lib/seo/paginas-ib.js";
import * as rutaEs from "../functions/mareas/[slug].js";
import * as rutaEn from "../functions/en/tides/[slug].js";
import * as rutaPt from "../functions/pt/mareas/[slug].js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => readFileSync(join(RAIZ, r), "utf8");
const json = (r) => JSON.parse(leer(r));
const especies = datosEspeciesDePais(json("assets/datos/especies.json"), "es");
const prevision = json("test/fixtures/seo-prevision.json");
const marino = json("test/fixtures/seo-marine-bakio.json");
const tiempo = json("test/fixtures/seo-forecast-bakio.json");
const HOY_MANANA = [
  { tipo: "bajamar", hora: "02:47", altura: 0.62, manana: false },
  { tipo: "pleamar", hora: "09:01", altura: 3.95, manana: false },
  { tipo: "bajamar", hora: "15:12", altura: 0.48, manana: false },
  { tipo: "pleamar", hora: "21:20", altura: 4.02, manana: false },
  { tipo: "bajamar", hora: "03:35", altura: 0.55, manana: true },
  { tipo: "pleamar", hora: "09:50", altura: 3.9, manana: true },
];
const bakio = () => {
  const s = structuredClone(prevision.spots.find((x) => x.slug === "bakio"));
  s.marea.hoyManana = HOY_MANANA;
  s.marea.coeficienteSpot = true;
  return s;
};
const horas = serieHorariaSpot(bakio(), marino, tiempo);
const AHORA_FIXTURE = new Date("2026-10-08T14:10:00Z"); // 16:10 en Bilbao

test("indiceSpotHoras da lo mismo que indiceSpot hora a hora", () => {
  const ctx = { lat: 43.4297, lon: -2.8103, modalidad: "costa", horaActual: "2026-10-08T06:00" };
  const idx = horas.map((h, i) => (h.hora.startsWith("2026-10-08") ? i : -1)).filter((i) => i >= 0);
  const lote = VA.indiceSpotHoras(especies, horas, idx, ctx);
  idx.forEach((i, k) => {
    const uno = VA.indiceSpot(especies, horas, i, ctx);
    assert.equal(lote[k].puntuacion, uno.puntuacion, horas[i].hora);
    assert.equal(lote[k].especie.id, uno.especie.id, horas[i].hora);
  });
  assert.deepEqual(VA.indiceSpotHoras(especies, horas, [], ctx), []);
});

test("la memoria de horas locales no cambia el resultado", () => {
  const ms = Date.UTC(2026, 9, 8, 14, 10);
  assert.equal(isoLocal(ms, "Europe/Madrid"), "2026-10-08T16:10");
  assert.equal(isoLocal(ms, "Europe/Madrid"), "2026-10-08T16:10");
  assert.equal(isoLocal(ms, "Atlantic/Canary"), "2026-10-08T15:10");
  assert.equal(horaLocalISO("Europe/Lisbon", new Date(ms)), "2026-10-08T15");
});

test("mejor hora para pescar hoy: 1-2 tramos de las horas que quedan, con motivo", () => {
  const r = mejoresHorasHoy(especies, bakio(), horas, { ahoraISO: "2026-10-08T16:00" });
  assert.ok(r && r.ventanas.length >= 1 && r.ventanas.length <= 2);
  for (const v of r.ventanas) {
    assert.match(v.desde, /^\d{2}:00$/);
    assert.ok(v.desde >= "16:00" && v.hasta > v.desde);
    assert.ok(v.puntuacion >= 0 && v.puntuacion <= 100);
    assert.ok(["bueno", "medio", "malo"].includes(v.nivel));
    assert.ok(especies.especies.some((e) => e.id === v.especieId));
    assert.ok(v.motivos.length <= 2);
  }
  assert.equal(mejoresHorasHoy(especies, bakio(), horas, { ahoraISO: "2030-01-01T10:00" }), null, "sin horas de hoy");
  assert.equal(mejoresHorasHoy(null, bakio(), horas, { ahoraISO: "2026-10-08T16:00" }), null);
});

test("sol y luna: horas locales y fase, sin red", () => {
  const sl = solYLuna({ lat: 43.4297, lon: -2.8103, slug: "bakio" }, new Date("2026-12-02T10:00:00Z"));
  assert.equal(sl.fecha, "2026-12-02");
  assert.match(sl.amanecer, /^08:[0-5]\d$/);
  assert.match(sl.anochecer, /^17:[0-5]\d$/);
  assert.ok(["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"].includes(sl.fase));
  assert.ok(sl.iluminacion >= 0 && sl.iluminacion <= 100);
  assert.equal(solYLuna({}), null);
});

test("curva de la marea: entre extremos conocidos, nunca fuera de 0-24 h", () => {
  const c = curvaMareaHoy({ hoyManana: HOY_MANANA });
  assert.equal(c.eventos.length, 4);
  assert.equal(c.puntos[0].min, 2 * 60 + 47, "empieza en la primera bajamar de hoy (no inventa la madrugada)");
  assert.equal(c.puntos[c.puntos.length - 1].min, 1440, "cierra a medianoche con el extremo de mañana");
  const alt = c.puntos.map((p) => p.altura);
  assert.ok(Math.min(...alt) >= 0.48 - 1e-9 && Math.max(...alt) <= 4.02 + 1e-9);
  assert.equal(curvaMareaHoy({ hoyManana: [HOY_MANANA[0]] }), null);
  assert.equal(curvaMareaHoy(null), null);
  const svg = svgCurvaMarea(c, "Bakio <x>", "es");
  assert.match(svg, /<svg[^>]+role="img"[^>]+aria-label="Curva de la marea de hoy en Bakio &lt;x&gt;: bajamar a las 02:47/);
  assert.match(svg, /<title>/);
  assert.doesNotMatch(svg, /\son[a-z]+\s*=/i);
  assert.match(svgCurvaMarea(c, "Bakio", "en"), /high tide at 09:01 \(3.95 m\)/);
  assert.match(svgCurvaMarea(c, "Bakio", "pt"), /preia-mar às 09:01 \(3,95 m\)/);
  assert.equal(svgCurvaMarea(null, "x"), "");
});

test("especies de la zona: de temporada, desde costa, 2-5, con talla y su norma", () => {
  const ls = especiesDeLaZona(especies, { lat: 43.4297, lon: -2.8103 }, 10);
  assert.ok(ls.length >= 2 && ls.length <= 5);
  const region = VA.regionPorCoordenadas(43.4297, -2.8103);
  for (const e of ls) {
    const d = especies.especies.find((x) => x.id === e.id);
    assert.ok(d.presencia[region].meses.includes(10));
    assert.equal(VA.aplicaModalidad(d, "costa", region), true);
    if (e.talla) assert.ok(Number.isFinite(e.talla.cm) && e.talla.url);
  }
  assert.ok(ls.some((e) => e.talla), "alguna con talla");
  assert.deepEqual(especiesDeLaZona(null, { lat: 1, lon: 1 }, 1), []);
});

test("sin especies de temporada: cuándo vuelven; sin talla: la norma oficial", () => {
  const una = especies.especies.find((e) => e.id === "lubina");
  const region = VA.regionPorCoordenadas(43.4297, -2.8103);
  const falsa = { ...especies, especies: [{ ...una, talla_minima: [], presencia: { [region]: { meses: [5, 6] } }, vedas: [] }] };
  const spot = { lat: 43.4297, lon: -2.8103 };
  assert.deepEqual(especiesDeLaZona(falsa, spot, 12), []);
  const prox = proximasEspecies(falsa, spot, 12);
  assert.equal(prox.mes, 5);
  const valor = { especies: [], proximas: prox, norma: normaGeneral(spot), cercanos: [], hechos: null };
  for (const [idi, txt] of [["es", "en mayo vuelven"], ["en", "in May these come back"], ["pt", "em maio voltam"]]) {
    assert.ok(htmlValorMarea(valor, { nombre: "Bakio", idioma: idi }).bloques.includes(txt), idi);
  }
  const conEspecie = { ...valor, especies: especiesDeLaZona(falsa, spot, 5), proximas: null };
  const h = htmlValorMarea(conEspecie, { nombre: "Bakio", idioma: "es" }).bloques;
  assert.match(h, /talla mínima: consulta la normativa de <a href="https:\/\/www\.boe\.es/);
  assert.match(normaGeneral({ lat: 38.7, lon: -9.4 }).url, /dgrm\.pt/);
});

test("cerca de aquí y cámara más cercana", () => {
  const todos = prevision.spots;
  const c = cercaDeAqui(todos, bakio());
  assert.ok(c.length > 0 && c.length <= 6);
  for (let i = 1; i < c.length; i++) assert.ok(c[i].km >= c[i - 1].km);
  assert.ok(c.every((x) => x.slug !== "bakio"));
  const conCam = new Set([c[1].slug]);
  const cam = camaraMasCercana(todos, bakio(), conCam);
  assert.equal(cam.slug, c[1].slug);
  assert.deepEqual(camaraMasCercana(todos, bakio(), new Set(["bakio"])), { propia: true, km: 0 });
  assert.equal(camaraMasCercana(todos, bakio(), new Set()), null);
  const s = slugsConCamara({ a: {} }, { b: { sinSenal: false }, c: { sinSenal: true } }, [{ spot: "d" }]);
  assert.deepEqual([...s].sort(), ["a", "b", "d"]);
});

test("primer párrafo: variante por los datos, nunca relleno", () => {
  const h = hechosDelDia(bakio(), { propia: false, slug: "mundaka", nombre: "Mundaka", km: 9.24 });
  assert.equal(h.rango, 3.54);
  assert.equal(h.dirOla, "NNW");
  const es = parrafoInicial("Bakio", h, "es", (slug, n) => `<a href="/spots/${slug}">${n}</a>`);
  assert.match(es, /^Hoy en Bakio la marea sube y baja 3,5 m/);
  assert.match(es, /coeficiente de este spot es 104, de mareas vivas/);
  assert.match(es, /El mar entra del NNO y el spot está a mar abierto\. El agua está a 20,3 °C\./);
  assert.match(es, /Este spot no tiene cámara; la más cercana está en <a href="\/spots\/mundaka">Mundaka<\/a>, a 9,2 km\./);
  assert.match(parrafoInicial("Bakio", h, "en"), /^Today at Bakio the tide rises and falls 3.5 m.*from the NNW/);
  assert.match(parrafoInicial("Bakio", h, "pt"), /^Hoje em Bakio a maré sobe e desce 3,5 m/);
  const pequena = { ...h, rango: 0.3, coeficienteSpot: false, camara: { propia: true, km: 0 } };
  assert.match(parrafoInicial("Altea", pequena, "es"), /^En Altea la marea apenas se nota hoy: 0,3 m.*Coeficiente aproximado por la luna: 104\..*Tiene cámara/);
  const media = { ...h, rango: 1.8, coeficiente: 40 };
  assert.match(parrafoInicial("X", media, "es"), /^Hoy hay 1,8 m de diferencia.*mareas muertas/);
  // Sin datos de hoy: lo que haya, más corto; con nada, vacío.
  const sinMarea = hechosDelDia({ slug: "x", bloques: [], marea: null, zonaOleaje: { tipo: "abrigada" } }, null);
  assert.equal(parrafoInicial("X", sinMarea, "es"), "El spot está abrigado del mar de fondo.");
  assert.equal(parrafoInicial("X", hechosDelDia({ slug: "x" }, null), "es"), "");
  assert.match(parrafoInicial("A<b>", h, "es"), /A&lt;b&gt;/);
});

test("bloques siempre publicados: «temporalmente no disponible» si falta el dato", () => {
  const valor = { pesca: null, solLuna: null, curva: null, especies: [], proximas: null, norma: null, cercanos: [], hechos: null };
  for (const [idi, txt] of [["es", "Temporalmente no disponible"], ["en", "Temporarily unavailable"], ["pt", "Temporariamente indisponível"]]) {
    const { intro, bloques } = htmlValorMarea(valor, { nombre: "Bakio", idioma: idi });
    assert.equal(intro, "");
    for (const id of ["t-mejor-hora", "t-sol-luna", "t-curva", "t-especies-zona", "t-cerca"]) assert.ok(bloques.includes(`id="${id}"`), `${idi} ${id}`);
    assert.equal(bloques.split(txt).length - 1, 5, idi);
  }
});

test("todo junto con los datos de la fixture (es/en/pt)", () => {
  const v = valorMareaDe(bakio(), prevision, { especiesDatos: especies, marino, tiempo }, AHORA_FIXTURE);
  assert.ok(v.pesca?.ventanas.length >= 1);
  assert.ok(v.curva && v.solLuna.amanecer && v.especies.length >= 2 && v.cercanos.length >= 1);
  for (const idi of ["es", "en", "pt"]) {
    const { intro, bloques } = htmlValorMarea(v, { nombre: "Bakio", idioma: idi, especiesDatos: especies });
    assert.ok(intro.startsWith('<p class="intro">'));
    assert.doesNotMatch(bloques, /no disponible|unavailable|indisponível/i, idi);
    assert.doesNotMatch(intro + bloques, /\son[a-z]+\s*=|undefined|NaN|null/, idi);
  }
  const en = htmlValorMarea(v, { nombre: "Bakio", idioma: "en", especiesDatos: especies }).bloques;
  assert.match(en, /href="\/en\/species\/[a-z-]+"/);
  assert.match(en, /href="\/en\/tides\/[a-z-]+"/);
  const pt = htmlValorMarea(v, { nombre: "Bakio", idioma: "pt", especiesDatos: especies }).bloques;
  assert.match(pt, /href="\/pt\/especies\/[a-z-]+"/);
  assert.equal(calcularValorMarea({ spot: null }), null);
});

test("título, descripción y h1 no cambian con los bloques", () => {
  const sp = bakio();
  const v = valorMareaDe(sp, prevision, { especiesDatos: especies, marino, tiempo }, AHORA_FIXTURE);
  const cab = (h) => [/<title>[^<]*<\/title>/.exec(h)[0], /<meta name="description"[^>]*>/.exec(h)[0], /<h1[^>]*>[\s\S]*?<\/h1>/.exec(h)[0]];
  assert.deepEqual(cab(renderizarPagina(sp, prevision.spots, v, especies)), cab(renderizarPagina(sp, prevision.spots)));
  for (const idi of ["en", "pt"]) {
    assert.deepEqual(cab(IB[idi].paginaMarea(sp, prevision.spots, v, especies).html), cab(IB[idi].paginaMarea(sp, prevision.spots).html), idi);
  }
});

// Rutas enteras con los fixtures (sin red).
function contexto(ruta, params) {
  return {
    request: new Request(`https://costaviva.org${ruta}`), params, waitUntil: () => {},
    env: { ASSETS: { fetch: async (url) => {
      try { return new Response(leer(new URL(url).pathname.slice(1)), { headers: { "content-type": "application/json" } }); } catch { return new Response("no", { status: 404 }); }
    } } },
  };
}
test("/mareas, /en/tides y /pt/mareas de bakio: los 5 bloques y el párrafo", async () => {
  const guardado = globalThis.fetch;
  const prev = { ...prevision, spots: prevision.spots.map((s) => (s.slug === "bakio" ? bakio() : s)) };
  globalThis.fetch = async (url) => {
    const p = new URL(typeof url === "string" ? url : url.url).pathname;
    if (p === "/prevision") return new Response(JSON.stringify(prev));
    if (p === "/meteo/marine") return new Response(JSON.stringify(marino));
    if (p === "/meteo/forecast") return new Response(JSON.stringify(tiempo));
    return new Response("no", { status: 404 });
  };
  try {
    for (const [ruta, mod] of [["/mareas/bakio", rutaEs], ["/en/tides/bakio", rutaEn], ["/pt/mareas/bakio", rutaPt]]) {
      const r = await mod.onRequestGet(contexto(ruta, { slug: "bakio" }));
      assert.equal(r.status, 200, ruta);
      const h = await r.text();
      for (const id of ["t-mejor-hora", "t-sol-luna", "t-curva", "t-especies-zona", "t-cerca"]) assert.ok(h.includes(`id="${id}"`), `${ruta} ${id}`);
      assert.match(h, /<p class="intro">/);
      assert.match(h, /<svg viewBox/);
      assert.doesNotMatch(h, /\son(click|load|error|mouse[a-z]*)\s*=/i);
    }
  } finally {
    globalThis.fetch = guardado;
  }
});
