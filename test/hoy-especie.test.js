// test/hoy-especie.test.js — dato de la página de aterrizaje de los reels
// (2026-12-24): /hoy-especie (functions/hoy-especie.js, lógica en
// functions/_lib/seo/hoy-especie.js), los enlaces cortos /ig/<especie>/<zona>
// y lo que /empieza y /login hacen con ellos. Todo inventado: nada de red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as H from "../functions/_lib/seo/hoy-especie.js";
import { indiceDeHoy } from "../functions/_lib/seo/indice-hoy.js";
import { SPOTS } from "../functions/_lib/seo/carga.js";
import { datosEspeciesDePais } from "../functions/_lib/regiones-activas.js";
import { calcular, onRequestGet } from "../functions/hoy-especie.js";
import { destinoReel, DESTINO_BIO } from "../functions/_lib/enlace-reel.js";
import { onRequest as igEspecie } from "../functions/ig/[especie].js";
import { onRequest as igZona } from "../functions/ig/[especie]/[zona].js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { visitaAContar } from "../functions/_lib/visitas.js";
import * as Z from "../assets/js/hoy-zona.js";
import { horaLocalISO } from "../assets/js/regiones.js";

const DATOS = datosEspeciesDePais(JSON.parse(readFileSync(new URL("../assets/datos/especies.json", import.meta.url), "utf8")), "es");
const SLUGS = new Set(SPOTS.map((s) => s.slug));
const spot = (slug) => SPOTS.find((s) => s.slug === slug);
const leer = (r) => readFileSync(new URL(`../${r}`, import.meta.url), "utf8");

// Serie horaria inventada de dos días (la forma de serieHorariaSpot).
function serie(fecha, n = 48) {
  const t0 = Date.parse(`${fecha}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => ({
    hora: new Date(t0 + i * 3600e3).toISOString().slice(0, 16),
    nivelMar: Math.sin(i / 2), ola: 0.8 + 0.3 * Math.sin(i / 5), tempAgua: 14,
    viento: 10 + (i % 7), vientoDir: 300, presion: 1018 - i * 0.1, lluvia: 0,
  }));
}
const AHORA_ISO = "2026-12-02T10:00";
const OPCIONES = { ahoraISO: AHORA_ISO, tipoFondoEntrada: null, batimetria: null, turbidez: null, caudalRio: null };
const serieDe = (slug) => ({ especiesDatos: DATOS, spotPrev: { ...spot(slug) }, horas: serie("2026-12-02"), opciones: OPCIONES });

// Bloque de /prevision a la hora de Madrid de `ahora`.
const AHORA = new Date("2026-12-24T11:00:00Z");
function spotPrev(slug, altura, viento, ahora = AHORA) {
  const s = spot(slug);
  return { slug, nombre: s.nombre, lat: s.lat, lon: s.lon, zona: "Europe/Madrid", actualizado: new Date(+ahora - 1800e3).toISOString(),
    marea: { proximas: [{ tipo: "pleamar", hora: "23:59", manana: false }] },
    bloques: [{ horaISO: `${horaLocalISO("Europe/Madrid", ahora)}:00`, altura, alturaMarAbierto: altura, viento, dirViento: "W", dirOla: "NW 315°" }] };
}

test("zona: slugs de /mareas/region y alias («costa vasca», nunca «mar vasco»)", () => {
  const z = H.zonaDeParam("costa-vasca");
  assert.equal(z.slug, "pais-vasco");
  assert.equal(z.nombre, "Costa vasca");
  assert.ok(z.spots.includes("mundaka") && z.spots.includes("donostia"));
  assert.equal(H.zonaDeParam("Pais-Vasco").slug, "pais-vasco");
  assert.equal(H.zonaDeParam("cantabria").nombre, "Cantabria");
  assert.equal(H.zonaDeParam("mediterraneo").nombre, "Mediterráneo");
  for (const malo of ["", "mar-vasco", "../etc", "x".repeat(60), null]) assert.equal(H.zonaDeParam(malo), null, String(malo));
  for (const [alias, slug] of Object.entries(H.ALIAS_ZONA)) assert.equal(H.zonaDeParam(alias)?.slug, slug, alias);
  // Costa Brava (reel del Cap de Creus, 24/12): sus spots, no todo el Mediterráneo.
  const cb = H.zonaDeParam("costa-brava");
  assert.deepEqual([cb.slug, cb.nombre, cb.spots], ["costa-brava", "Costa Brava", ["roses", "blanes"]]);
  const mediterraneo = H.zonaDeParam("mediterraneo").spots;
  for (const z of Object.values(H.ZONAS_PROPIAS)) assert.ok(z.spots.every((s) => mediterraneo.includes(s)), "spots de verdad");
});

test("especie: slug con guion, solo España y Portugal", () => {
  assert.equal(H.especieDeParam(DATOS, "lubina").id, "lubina");
  assert.equal(H.especieDeParam(DATOS, "bonito-norte").id, "bonito_norte");
  assert.equal(H.especieDeParam(DATOS, "nz-snapper"), null);
  assert.equal(H.especieDeParam(DATOS, "tiburon-blanco"), null);
  assert.equal(H.especieDeParam(DATOS, "<script>"), null);
});

test("parámetros: normalizados para la caché, sin utm; spot o zona obligatorios", () => {
  const p = (s) => H.parametros(new URLSearchParams(s), SLUGS);
  assert.deepEqual(p("spot=Mundaka&especie=lubina&utm_source=instagram").clave, "idioma=es&spot=mundaka&especie=lubina");
  assert.equal(p("zona=costa-vasca&especie=lubina&cerca=bakio&lang=pt").clave, "idioma=pt&especie=lubina&zona=pais-vasco&cerca=bakio");
  assert.equal(p("zona=costa-vasca&cerca=noexiste").cerca, null);
  assert.equal(p("spot=noexiste").error, "spot");
  assert.equal(p("especie=lubina").error, "zona");
  assert.equal(p("zona=mar-vasco").error, "zona");
  assert.equal(p("spot=bakio&lang=fr").idioma, "es");
});

test("spot de la zona: el ya elegido si está en ella; si no, el de mejor mar ahora (nunca «tu spot»)", () => {
  const zona = H.zonaDeParam("costa-vasca");
  const prev = [spotPrev("bakio", [1.5, 2], 30), spotPrev("mundaka", [0.3, 0.4], 8), spotPrev("santander", [0.2, 0.3], 5), { slug: "getxo", error: "x" }];
  assert.deepEqual(H.spotDeZona(prev, zona, { ahora: AHORA }), { slug: "mundaka", elegido: "mejor_mar" }, "Santander tiene mejor mar pero no es de la zona");
  assert.deepEqual(H.spotDeZona(prev, zona, { cerca: "bakio", ahora: AHORA }), { slug: "bakio", elegido: "cerca" });
  assert.deepEqual(H.spotDeZona(prev, zona, { cerca: "santander", ahora: AHORA }), { slug: "mundaka", elegido: "mejor_mar" });
  assert.equal(H.spotDeZona([], zona, { ahora: AHORA }), null);
  assert.equal(H.spotDeZona(prev, null), null);
});

test("índice de la especie: la cuenta de la ficha del spot con una sola candidata", () => {
  const s = serieDe("bakio");
  const r = H.respuestaHoyEspecie({ spot: spot("bakio"), especie: H.especieDeParam(DATOS, "lubina"), serie: s });
  assert.equal(r.especie.nombre, "Lubina");
  assert.equal(r.especie.slug, "lubina");
  assert.ok(Number.isInteger(r.indice.puntuacion) && r.indice.puntuacion >= 0 && r.indice.puntuacion <= 100);
  assert.ok(["bueno", "medio", "malo"].includes(r.indice.nivel));
  assert.equal(r.indice.especie, "Lubina");
  assert.ok(r.indice.motivos.length <= 3 && r.indice.motivos.every((m) => typeof m.texto === "string" && m.texto));
  assert.match(r.mejorHora.hora, /^\d\d:00$/);
  // Mismo número que indiceDeHoy con solo la lubina (la cuenta de /spots/<slug>).
  const solo = indiceDeHoy(H.datosSoloEspecie(DATOS, "lubina"), s.spotPrev, s.horas, OPCIONES);
  assert.equal(r.indice.puntuacion, solo.puntuacion);
  assert.equal(solo.especieId, "lubina");
  // Sin especie: la mejor de ahora, como la ficha.
  const mejor = H.respuestaHoyEspecie({ spot: spot("bakio"), serie: s });
  assert.equal(mejor.especie, null);
  assert.equal(mejor.indice.puntuacion, indiceDeHoy(DATOS, s.spotPrev, s.horas, OPCIONES).puntuacion);
  // En portugués, el nombre y los motivos en portugués.
  const pt = H.respuestaHoyEspecie({ spot: spot("bakio"), especie: H.especieDeParam(DATOS, "lubina"), serie: s, idioma: "pt" });
  assert.equal(pt.especie.nombre, "Robalo-legítimo");
});

test("fuera de temporada: lo dice, sin número inventado", () => {
  const r = H.respuestaHoyEspecie({ spot: spot("bakio"), especie: H.especieDeParam(DATOS, "bonito-norte"), serie: serieDe("bakio") });
  assert.equal(r.indice, null);
  assert.equal(r.fueraTemporada, true);
  assert.equal(r.mejorHora, null);
  // Sin datos del spot: ni índice ni «fuera de temporada».
  const sin = H.respuestaHoyEspecie({ spot: spot("bakio"), especie: H.especieDeParam(DATOS, "lubina"), serie: { especiesDatos: DATOS } });
  assert.equal(sin.indice, null);
  assert.equal(sin.fueraTemporada, undefined);
});

// Contexto de Pages de mentira: los assets del repo y /prevision y /meteo
// inventados. Ninguna petición sale de aquí.
function contexto(url, { prevision }) {
  const pedidas = [];
  globalThis.fetch = async (u) => {
    const ruta = new URL(String(u.url || u)).pathname;
    pedidas.push(ruta);
    if (ruta === "/prevision") return new Response(JSON.stringify(prevision), { status: 200 });
    if (ruta.startsWith("/meteo/")) return new Response("{}", { status: 503 });
    return new Response(leer(ruta.slice(1)), { status: 200 });
  };
  return { ctx: { request: new Request(url), env: {}, waitUntil() {} }, pedidas };
}

test("/hoy-especie: con la zona elige el spot de mejor mar; errores claros; nunca Open-Meteo", async () => {
  const fetchOriginal = globalThis.fetch;
  try {
    const prevision = { spots: [spotPrev("bakio", [1.5, 2], 30, new Date()), spotPrev("mundaka", [0.3, 0.4], 8, new Date())] };
    const { ctx, pedidas } = contexto("https://costaviva.org/hoy-especie?zona=costa-vasca&especie=lubina", { prevision });
    const p = H.parametros(new URL(ctx.request.url).searchParams, SLUGS);
    const r = await calcular(ctx, p);
    assert.equal(r.status, 200);
    assert.equal(r.cuerpo.zona.slug, "pais-vasco");
    assert.equal(r.cuerpo.especie.nombre, "Lubina");
    assert.equal(r.cuerpo.spot.slug, "mundaka");
    assert.equal(r.cuerpo.spot.elegido, "mejor_mar");
    assert.equal(r.cuerpo.indice, null, "sin /meteo no hay índice");
    assert.equal(r.ttl, 300, "incompleta: 5 min");
    assert.ok(pedidas.every((x) => !/open-meteo/i.test(x)));
    // Especie que no existe y spot que no existe.
    const mala = contexto("https://costaviva.org/hoy-especie?spot=bakio&especie=tiburon", { prevision });
    assert.equal((await calcular(mala.ctx, H.parametros(new URL(mala.ctx.request.url).searchParams, SLUGS))).status, 404);
    const sinSpot = await onRequestGet(contexto("https://costaviva.org/hoy-especie?spot=noexiste", { prevision }).ctx);
    assert.equal(sinSpot.status, 400);
    assert.deepEqual(await sinSpot.json(), { error: "spot" });
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test("enlaces cortos /ig/<especie>/<zona>: a /empieza con la campaña del reel; /ig sigue siendo la bio", () => {
  assert.equal(destinoReel("lubina", "costa-vasca"), "/empieza?especie=lubina&zona=costa-vasca&utm_source=instagram&utm_medium=social&utm_campaign=reel-lubina-costa-vasca");
  assert.equal(destinoReel("Sargo"), "/empieza?especie=sargo&utm_source=instagram&utm_medium=social&utm_campaign=reel-sargo");
  assert.equal(destinoReel("<x>", "costa-vasca"), DESTINO_BIO);
  assert.equal(destinoReel("lubina", "a/b"), DESTINO_BIO);
  // /ig/<zona> (Mikel: «por qué índice del sargo si hablamos de varios peces en Creus»):
  // la zona sin especie, «Índice de pesca hoy» con la mejor especie de la zona.
  assert.equal(destinoReel("costa-brava"), "/empieza?zona=costa-brava&utm_source=instagram&utm_medium=social&utm_campaign=reel-costa-brava");
  assert.equal(destinoReel("Costa-Vasca"), "/empieza?zona=costa-vasca&utm_source=instagram&utm_medium=social&utm_campaign=reel-costa-vasca");
  assert.equal(destinoReel("galicia"), "/empieza?zona=galicia&utm_source=instagram&utm_medium=social&utm_campaign=reel-galicia");
  for (const z of [...Object.keys(H.ALIAS_ZONA), ...Object.keys(H.ZONAS_PROPIAS)]) assert.ok(destinoReel(z).startsWith(`/empieza?zona=${z}&`), z);
  assert.equal(destinoReel("lubina"), "/empieza?especie=lubina&utm_source=instagram&utm_medium=social&utm_campaign=reel-lubina");
  assert.equal(destinoReel("costa-brava", "costa-brava").startsWith("/empieza?especie=costa-brava"), true, "con dos tramos, el primero sigue siendo la especie");
  const rz = igEspecie({ request: new Request("https://costaviva.org/ig/costa-brava"), params: { especie: "costa-brava" } });
  assert.equal(rz.headers.get("location"), "https://costaviva.org/empieza?zona=costa-brava&utm_source=instagram&utm_medium=social&utm_campaign=reel-costa-brava");
  const r = igZona({ request: new Request("https://costaviva.org/ig/lubina/costa-vasca"), params: { especie: "lubina", zona: "costa-vasca" } });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), "https://costaviva.org/empieza?especie=lubina&zona=costa-vasca&utm_source=instagram&utm_medium=social&utm_campaign=reel-lubina-costa-vasca");
  assert.match(igEspecie({ request: new Request("https://costaviva.org/ig/sargo"), params: { especie: "sargo" } }).headers.get("location"), /utm_campaign=reel-sargo$/);
  for (const ruta of ["/ig", "/ig/lubina", "/ig/lubina/costa-vasca", "/hoy-especie"]) assert.equal(esRutaPermitida(ruta), true, ruta);
  // La visita cuenta como /empieza con la campaña del reel (sin SQL nuevo).
  const v = visitaAContar(new Request(`https://costaviva.org${destinoReel("lubina", "costa-vasca")}`, { headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 300.0" } }),
    { status: 200, headers: new Headers({ "content-type": "text/html" }) });
  assert.deepEqual(v, { p_pagina: "empieza", p_fuente: "instagram", p_campana: "reel-lubina-costa-vasca" });
});

test("tarjeta: la URL de /hoy-especie, el título y los «¿Salgo?» de la zona", () => {
  assert.equal(Z.urlHoyEspecie({ zona: "costa-vasca", cerca: "bakio", especie: "lubina", idioma: "pt" }), "/hoy-especie?zona=costa-vasca&cerca=bakio&especie=lubina&lang=pt");
  assert.equal(Z.urlHoyEspecie({ spot: "bakio", zona: "costa-vasca" }), "/hoy-especie?spot=bakio");
  assert.equal(Z.slugReel(" Lubina "), "lubina");
  assert.equal(Z.slugReel("<b>"), null);
  assert.equal(Z.nombreDeSlug("bonito-norte"), "Bonito norte");
  assert.equal(Z.modoTitulo("mejor_zona"), "hoy");
  const prev = [spotPrev("bakio", [1.5, 2], 30), spotPrev("mundaka", [0.3, 0.4], 8), spotPrev("santander", [0.2, 0.3], 5)];
  const l = Z.spotsDeZona(prev, H.zonaDeParam("costa-vasca").spots, AHORA);
  assert.deepEqual(l.map((x) => x.slug), ["mundaka", "bakio"]);
  assert.ok(l[0].estado.valor > l[1].estado.valor);
});

test("/empieza y /login: alta en un paso; el email nunca en la URL; embudo sin repetir", () => {
  const html = leer("empieza.html");
  const tarjeta = html.indexOf('id="hoyZona"'), alta = html.indexOf('id="alta"'), google = html.indexOf('id="altaGoogle"'), email = html.indexOf('id="altaEmail"');
  assert.ok(alta > 0 && tarjeta > alta && google > alta && email > google, "alta (Google → email) sin desplazar, y el dato debajo");
  assert.match(html, /data-i18n="empieza\.alta\.titulo">Guárdalo y avísame</);
  assert.match(html, /data-i18n="empieza\.alta\.sub">14 días gratis\. Sin tarjeta\.</);
  assert.match(html, /data-abrir-navegador/, "la línea «¿Problemas con Google?» de navegador-app.js");
  assert.match(html, /sessionStorage\.setItem\("costaviva\.emailAlta"/);
  assert.doesNotMatch(html, /continuar=email[^`]*\$\{[^}]*(email|campo)/i, "el email no va en la URL");
  for (const p of ["alta_vista", "alta_google", "alta", "cta"]) assert.match(html, new RegExp(`paso\\("${p}"\\)|pasoListo\\("${p}"\\)`), p);
  const login = leer("login.html");
  assert.match(login, /if \(!CONTINUAR\) pasoEmbudo\("alta_vista"\)/, "/login no repite la vista del formulario");
  assert.match(login, /CONTINUAR === "google" && window\.CV_ENTRADA_NUEVOS\) \{[\s\S]*?irAGoogle\(new Date\(\)\)/, "sale a Google con la aceptación de /empieza");
  assert.match(login, /sessionStorage\.getItem\("costaviva\.emailAlta"\)[\s\S]*?sessionStorage\.removeItem\("costaviva\.emailAlta"\)/);
  assert.match(login, /searchParams\.delete\("continuar"\)/, "«atrás» desde Google no vuelve a salir");
});
