// Bloques propios de las fichas de spot (2026-12-02, «que cada página
// pública tenga contenido que ninguna otra tiene»): mejor hora, sol y luna,
// especies de temporada con talla, cámara más cercana y «Agua hoy» que nunca
// desaparece. Lógica pura.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { fraseAbrigo, especiesTemporadaSpot, bloqueEspeciesTemporada, bloqueCamaraCercana, tieneCamara, conBloquesSpot } from "../functions/_lib/seo/fichas-spot.js";
import { solYLunaHoy, bloqueSolLuna, textoSolLuna } from "../functions/_lib/seo/sol-luna-hoy.js";
import { mejorHoraDelDia, bloqueMejorHora } from "../functions/_lib/seo/mejor-hora.js";
import { contextoIndiceSpot } from "../functions/_lib/seo/indice-hoy.js";
import { lineaAguaHoy, aguaCercana } from "../functions/_lib/seo/agua-hoy.js";
import { AGUA_CAMARAS_VISIBLE } from "../assets/js/agua-camaras.js";
import { SPOTS } from "../functions/prevision.js";
import { spotsIberia } from "../functions/_lib/seo/paginas-ib.js";
import { spotsNZ } from "../functions/_lib/seo/paginas-en.js";

const datos = JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8"));
const IB = spotsIberia(SPOTS);
const NZ = spotsNZ(SPOTS);
const spot = (slug) => SPOTS.find((s) => s.slug === slug);
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("sol y luna: horas plausibles y bloque siempre visible", () => {
  const b = spot("bakio");
  const x = solYLunaHoy(b.lat, b.lon, "Europe/Madrid", Date.parse("2026-12-02T10:00:00Z"));
  assert.equal(x.fecha, "2026-12-02");
  assert.match(x.amanecer, /^08:[2-4]\d$/);
  assert.match(x.anochecer, /^17:[3-5]\d$/);
  assert.ok(x.luna && x.luna.iluminacion >= 0 && x.luna.iluminacion <= 100);
  assert.ok(textoSolLuna(x, "pt").length === 2);
  assert.match(bloqueSolLuna(null, "es"), /Temporalmente no disponible/);
  assert.match(bloqueSolLuna(null, "en"), /Temporarily unavailable/);
  assert.match(bloqueSolLuna(null, "pt"), /Temporariamente indisponível/);
});

function serie(fecha, n = 48) {
  const horas = [];
  const t0 = Date.parse(`${fecha}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    const h = new Date(t0 + i * 3600000).toISOString().slice(0, 16);
    horas.push({ hora: h, nivelMar: Math.sin(i / 2) , ola: 0.8 + 0.3 * Math.sin(i / 5), tempAgua: 14, viento: 10 + (i % 7), vientoDir: 300, presion: 1018 - i * 0.1, lluvia: 0 });
  }
  return horas;
}

test("mejor hora: índice de la app hora a hora; si no hay, temporalmente no disponible", () => {
  const b = spot("bakio");
  const horas = serie("2026-12-02");
  const ctx = contextoIndiceSpot(datos, b, { ahoraISO: "2026-12-02T10:00" });
  const m = mejorHoraDelDia(datos, horas, ctx, "2026-12-02T10:00");
  assert.ok(m, "con serie calcula");
  assert.equal(m.dia, "hoy");
  assert.equal(m.horas, 14);
  assert.match(m.mejor.hora, /^(1\d|2[0-3]):00$/);
  assert.ok(m.mejor.puntuacion >= m.peor);
  const tarde = mejorHoraDelDia(datos, horas, ctx, "2026-12-02T22:00");
  assert.equal(tarde.dia, "manana");
  assert.equal(tarde.fecha, "2026-12-03");
  assert.match(bloqueMejorHora(m, "es"), /Mejor hora para pescar hoy/);
  assert.match(bloqueMejorHora(tarde, "pt"), /Melhor hora para pescar amanhã/);
  assert.match(bloqueMejorHora(null, "es"), /Temporalmente no disponible/);
  assert.match(bloqueMejorHora(null, "en"), /Temporarily unavailable/);
  assert.match(bloqueMejorHora(null, "pt"), /Temporariamente indisponível/);
  assert.equal(mejorHoraDelDia(datos, [], ctx, "2026-12-02T10:00"), null);
});

test("especies de temporada aquí: talla con su norma o el mes en que vuelven", () => {
  const b = spot("bakio");
  const html = bloqueEspeciesTemporada(datos, b, 12, "es");
  assert.match(html, /Especies de temporada aquí/);
  assert.match(html, /talla mínima: <strong>\d+ cm<\/strong>/);
  // Datos de mentira: una sola especie, solo en julio.
  const falsa = { ...datos, especies: [{ id: "x", nombres: { es: "Pez X" }, pais: "es", presencia: { cantabrico: { meses: [7] } }, modalidades: { costa: { aplica: true } }, talla_minima: [] }] };
  const r = especiesTemporadaSpot(falsa, b, 12);
  assert.equal(r.especies.length, 0);
  assert.equal(r.siguiente.mes, 7);
  assert.match(texto(bloqueEspeciesTemporada(falsa, b, 12, "es")), /Este mes no hay especies de nuestra lista en temporada aquí; en julio vuelven Pez X ?\./);
  const vacia = { ...datos, especies: [] };
  assert.match(bloqueEspeciesTemporada(vacia, b, 12, "en"), /We have no species data/);
  // NZ: nunca una cifra, la página de MPI del área.
  const nz = bloqueEspeciesTemporada(datos, NZ[0], 1, "en");
  assert.doesNotMatch(nz, /\d+ cm/);
  assert.match(nz, /mpi\.govt\.nz/);
});

test("cámara: si el spot no tiene, la más cercana con distancia; si tiene, nada nuevo", () => {
  const sin = IB.find((s) => !tieneCamara(s, {}));
  const html = bloqueCamaraCercana(sin, IB, {}, "es");
  assert.match(html, /Este spot no tiene cámara; la más cercana está en <a href="\/spots\/[a-z0-9-]+">[^<]+<\/a> \(\d+(,\d)? km\)\./);
  const con = IB.find((s) => tieneCamara(s, {}));
  assert.equal(bloqueCamaraCercana(con, IB, {}, "es"), "");
  assert.match(bloqueCamaraCercana(sin, [sin], {}, "pt"), /não conhecemos nenhuma perto/);
});

test("abrigo: frase propia de los spots abrigados, nada en los demás", () => {
  assert.match(fraseAbrigo("hondarribia", "es"), /muy abrigado.*del NE/);
  assert.match(fraseAbrigo("mundaka", "en"), /partly sheltered/);
  assert.equal(fraseAbrigo("bakio", "es"), "");
});

test("ficha de spot completa: los cuatro bloques tras la intro, aun sin datos de hoy", () => {
  const sin = IB.find((s) => !tieneCamara(s, {}));
  const html = conBloquesSpot('<h1>X</h1>\n<p class="intro">Hola.</p>\n<section class="tarjeta hoy">', { spot: sin, todos: IB, especiesDatos: datos, mes: 12, idioma: "es" });
  for (const id of ["t-mejor-hora", "t-sol-luna", "t-temporada-aqui", "t-cam"]) assert.match(html, new RegExp(`id="${id}"`));
  assert.ok(html.indexOf("t-mejor-hora") < html.indexOf("tarjeta hoy"));
});

test("agua hoy: nunca desaparece con alternativa (temporal o cámara más cercana)", () => {
  const HOY = "2026-12-02";
  const turb = { bakio: { etiqueta: "no turbia", actualizado: "2026-11-20", lecturas: 40, percentil: 0.5 }, mundaka: { etiqueta: "turbia", actualizado: HOY, lecturas: 40, percentil: 0.5 } };
  const altB = aguaCercana(spot("bakio"), SPOTS, turb, HOY);
  assert.equal(altB.tieneLecturas, true);
  assert.match(lineaAguaHoy(turb.bakio, HOY, "es", altB, true), /temporalmente no disponible/);
  assert.match(lineaAguaHoy(turb.bakio, HOY, "en", altB, true), /temporarily unavailable/);
  const altL = aguaCercana(spot("lekeitio"), SPOTS, turb, HOY);
  assert.equal(altL.cercana.slug, "mundaka");
  assert.match(lineaAguaHoy(undefined, HOY, "pt", altL, true), /a mais próxima com leitura de hoje está em <a href="\/pt\/spots\/mundaka">Mundaka<\/a> \(\d+(,\d)? km\)/);
  assert.match(lineaAguaHoy(undefined, HOY, "es", aguaCercana(spot("lekeitio"), SPOTS, {}, HOY), true), /no hay ninguna cerca con lectura/);
  assert.equal(lineaAguaHoy(undefined, HOY, "es"), "", "sin alternativa, como antes");
  // Interruptor apagado (agua-camaras.js, 2027-01-02): ni «no disponible».
  if (!AGUA_CAMARAS_VISIBLE) assert.equal(lineaAguaHoy(turb.bakio, HOY, "es", altB), "");
});

test("mejor hora: misma puntuación y especie que VA.indiceSpot hora a hora", async () => {
  const VA = await import("../assets/js/ventana-actividad.js");
  const { puntuacionesPorHora } = await import("../functions/_lib/seo/mejor-hora.js");
  const b = spot("bakio");
  const horas = serie("2026-12-02");
  const ctx = contextoIndiceSpot(datos, b, { ahoraISO: "2026-12-02T10:00" });
  const idx = [10, 11, 12, 18, 23];
  const rapido = puntuacionesPorHora(datos, horas, ctx, idx);
  assert.equal(rapido.length, idx.length);
  idx.forEach((i, k) => {
    const r = VA.indiceSpot(datos, horas, i, ctx);
    assert.equal(rapido[k].puntuacion, Math.round(r.puntuacion), horas[i].hora);
    assert.equal(rapido[k].especieId, r.especie.id, horas[i].hora);
  });
});
