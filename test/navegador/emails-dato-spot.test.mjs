// test/navegador/emails-dato-spot.test.mjs — «El dato de tu spot»
// (2026-12-25) pintado en un Chromium de verdad, en móvil (390×844, ×2), con
// datos INVENTADOS (test/datos-dato-spot.mjs): nada sale hacia producción.
// Tres casos: su favorito (es), el spot de la zona de su campaña (es) y su
// favorito en inglés. Comprueba que no se sale de la pantalla, que el botón
// grande va a la ficha del spot con los utm y que el spot adivinado se dice
// así. Con CAPTURAS_DATO_SPOT=<carpeta> guarda las capturas (página entera).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import * as D from "../../functions/_lib/dato-spot.js";
import { etiquetarEnlaces } from "../../functions/_lib/utm.js";
import { SPOTS_ES } from "../../functions/prevision.js";
import { datosEspeciesDePais } from "../../functions/_lib/regiones-activas.js";
import { AHORA, ESPECIES, PREVISION, meteo } from "../datos-dato-spot.mjs";

const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const DATOS = datosEspeciesDePais(ESPECIES, "es");
const FIN = Date.UTC(2026, 11, 28, 10);

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

function email({ c, favoritos = [], idioma }) {
  const eleccion = D.elegirSpotDato({ c: { idioma, ...c }, favoritos, spots: SPOTS_ES, spotsPrev: PREVISION.spots, ahora: new Date(AHORA) });
  const q = D.consultasDato(eleccion.spot);
  const r = D.resumenDato({ spot: eleccion.spot, marino: meteo(q.marine), tiempo: meteo(q.forecast), especiesDatos: DATOS, especie: eleccion.especie, dias: D.diasResumen(eleccion.spot, AHORA), idioma });
  const e = D.emailDatoSpot(r, { eleccion, idioma, fin: FIN, conSpotGratis: true });
  return { ...e, html: etiquetarEnlaces(e.html, D.CAMPANA, { html: true }) };
}

async function pintar(html, nombre) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await ctx.route("**/*", (r) => r.abort("blockedbyclient")); // nada remoto
  const pagina = await ctx.newPage();
  await pagina.setContent(html, { waitUntil: "load" });
  assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, `${nombre}: se sale de la pantalla`);
  const boton = await pagina.$eval("a[style*='display:block']", (a) => ({ href: a.getAttribute("href"), texto: a.textContent, ancho: a.getBoundingClientRect().width }));
  const texto = await pagina.evaluate(() => document.body.innerText);
  if (process.env.CAPTURAS_DATO_SPOT) await pagina.screenshot({ path: join(process.env.CAPTURAS_DATO_SPOT, `${nombre}.png`), fullPage: true });
  await ctx.close();
  return { boton, texto };
}

test("móvil: el dato de su spot favorito (es)", async () => {
  const e = email({ idioma: "es", c: {}, favoritos: [{ spot_slug: "mundaka" }] });
  const { boton, texto } = await pintar(e.html, "1-favorito-es");
  assert.equal(boton.texto, "Ver mi spot en la app");
  assert.match(boton.href, /^https:\/\/costaviva\.org\/\?spot=mundaka&utm_source=email&utm_medium=email&utm_campaign=dato-spot-prueba$/);
  assert.ok(boton.ancho > 300, "botón grande");
  assert.match(texto, /Tu spot/i);
  assert.match(texto, /Tu prueba termina el 28 de diciembre/);
});

test("móvil: el spot con mejor mar de la zona de su campaña (es), sin «tu spot»", async () => {
  const e = email({ idioma: "es", c: { campana: "reel-lubina-costa-vasca" } });
  const { boton, texto } = await pintar(e.html, "2-zona-campana-es");
  assert.equal(boton.texto, "Ver el spot en la app");
  assert.match(texto, /Spot con mejor mar en Costa vasca/i);
  assert.doesNotMatch(texto, /tu spot|mi spot/i);
});

test("móvil: su favorito en inglés", async () => {
  const e = email({ idioma: "en", c: {}, favoritos: [{ spot_slug: "bakio" }] });
  const { boton, texto } = await pintar(e.html, "3-favorito-en");
  assert.equal(boton.texto, "See my spot in the app");
  assert.match(texto, /Your trial ends on 28 December/);
});
