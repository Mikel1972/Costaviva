// test/legales.test.js — privacidad, términos y cookies en es/en/pt
// (2026-12-17, Mikel: «asegúrate de que está la política de privacidad y las
// cookies»). Sin red: lee los ficheros y la lógica de las páginas públicas.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { RUTAS_LEGALES, NOMBRES_LEGALES, RUTAS_LEGALES_ANTIGUAS, enlacesLegales } from "../functions/_lib/enlaces-legales.js";
import { esRutaPermitida } from "../functions/_lib/rutas-publicas.js";
import { documento } from "../functions/_lib/seo/base.js";
import { PAGINAS_VACIA, htmlVaciaElMar } from "../functions/_lib/vacia-el-mar.js";
import { tablaZona } from "../functions/_lib/precios.js";

const leer = (f) => readFileSync(f, "utf8");
const IDIOMAS = ["es", "en", "pt"];
const PAGINAS = ["privacidad", "terminos", "cookies"];
// Ruta pública -> fichero estático (Cloudflare Pages sirve /x desde x.html).
const fichero = (ruta) => `${ruta.slice(1)}.html`;
const HREFLANG = { es: "es", en: "en", pt: "pt-PT" };

test("las nueve páginas existen, pasan la lista blanca y llevan su idioma", () => {
  for (const i of IDIOMAS) for (const p of PAGINAS) {
    const ruta = RUTAS_LEGALES[i][p];
    assert.ok(existsSync(fichero(ruta)), `${ruta}: falta ${fichero(ruta)}`);
    assert.ok(esRutaPermitida(ruta), `${ruta}: fuera de rutas-publicas.js`);
    assert.ok(esRutaPermitida(`${ruta}.html`), `${ruta}.html: fuera de rutas-publicas.js`);
    assert.match(leer(fichero(ruta)), new RegExp(`<html lang="${HREFLANG[i]}">`), ruta);
  }
});

test("hreflang recíproco y canónica propia; x-default en español", () => {
  for (const p of PAGINAS) for (const i of IDIOMAS) {
    const html = leer(fichero(RUTAS_LEGALES[i][p]));
    assert.ok(html.includes(`<link rel="canonical" href="https://costaviva.org${RUTAS_LEGALES[i][p]}" />`), `${i} ${p}: canónica`);
    for (const j of IDIOMAS) assert.ok(html.includes(`<link rel="alternate" hreflang="${HREFLANG[j]}" href="https://costaviva.org${RUTAS_LEGALES[j][p]}">`), `${i} ${p}: hreflang ${j}`);
    assert.ok(html.includes(`hreflang="x-default" href="https://costaviva.org${RUTAS_LEGALES.es[p]}"`), `${i} ${p}: x-default`);
  }
});

test("cada página legal enlaza las otras dos en su idioma y sus traducciones; las traducidas remiten al español", () => {
  for (const p of PAGINAS) for (const i of IDIOMAS) {
    const html = leer(fichero(RUTAS_LEGALES[i][p]));
    for (const k of PAGINAS) assert.ok(html.includes(`<a href="${RUTAS_LEGALES[i][k]}">${NOMBRES_LEGALES[i][k]}</a>`), `${i} ${p}: pie sin ${k}`);
    for (const j of IDIOMAS) if (j !== i) assert.ok(html.includes(`<a href="${RUTAS_LEGALES[j][p]}" hreflang="${HREFLANG[j]}"`), `${i} ${p}: sin enlace a ${j}`);
    if (i !== "es") assert.match(html, /(reference version|versão de referência)/, `${i} ${p}: el español es la referencia`);
  }
});

test("sin manejadores en línea (CSP) en las páginas legales", () => {
  for (const i of IDIOMAS) for (const p of PAGINAS) assert.doesNotMatch(leer(fichero(RUTAS_LEGALES[i][p])), /\son[a-z]{3,}\s*=\s*["'`]/i, RUTAS_LEGALES[i][p]);
});

test("las rutas viejas de la privacidad traducida redirigen con 301", async () => {
  for (const [vieja, nueva] of Object.entries(RUTAS_LEGALES_ANTIGUAS)) {
    const { onRequest } = await import(`../functions${vieja}.js`);
    const r = onRequest({ request: new Request(`https://costaviva.org${vieja}`) });
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("location"), `https://costaviva.org${nueva}`);
    assert.ok(!existsSync(`${vieja.slice(1)}.html`), `${vieja}.html ya no existe`);
  }
});

test("pies de las páginas públicas generadas: privacidad, términos y cookies en su idioma", () => {
  for (const i of IDIOMAS) {
    const html = documento({ titulo: "T", descripcion: "D", ruta: "/spots", cuerpo: "", idioma: i, alternos: IDIOMAS });
    assert.ok(html.includes(enlacesLegales(i)), `documento ${i}`);
  }
  for (const p of PAGINAS_VACIA) assert.ok(htmlVaciaElMar(p, "x").includes(enlacesLegales(p.idioma)), p.ruta);
  for (const p of PAGINAS_VACIA) assert.ok(leer(p.archivo).includes(enlacesLegales(p.idioma)), `${p.archivo}: regenera con scripts/vacia-el-mar/generar-paginas.mjs`);
});

test("páginas escritas a mano: login, empieza y clubes enlazan las tres", async () => {
  const { leerDiccionario } = await import("./i18n-html.js");
  for (const i of IDIOMAS) {
    const d = leerDiccionario(`assets/i18n/${i}.js`);
    for (const k of PAGINAS) assert.ok(d["login.legal_pie"].includes(`href="${RUTAS_LEGALES[i][k]}"`), `login.legal_pie ${i} ${k}`);
    assert.ok(d["login.aviso_alta"].includes(`href="${RUTAS_LEGALES[i].terminos}"`) && d["login.aviso_alta"].includes(`href="${RUTAS_LEGALES[i].privacidad}"`), `login.aviso_alta ${i}`);
  }
  assert.match(leer("login.html"), /class="legal-login" data-i18n-html="login\.legal_pie"/);
  const empieza = leer("empieza.html");
  for (const id of ["enlacePrivacidad", "enlaceTerminos", "enlaceCookies"]) assert.match(empieza, new RegExp(`id="${id}"`));
  for (const i of ["en", "pt"]) for (const k of PAGINAS) assert.ok(empieza.includes(`"${RUTAS_LEGALES[i][k]}"`), `empieza ${i} ${k}`);
  for (const k of PAGINAS) assert.ok(leer("clubes.html").includes(`href="${RUTAS_LEGALES.es[k]}"`), `clubes ${k}`);
});

test("sitemap: las nueve páginas legales y ninguna ruta vieja", () => {
  const s = leer("sitemap.xml");
  for (const i of IDIOMAS) for (const p of PAGINAS) assert.ok(s.includes(`<loc>https://costaviva.org${RUTAS_LEGALES[i][p]}</loc>`), `${i} ${p}`);
  for (const vieja of Object.keys(RUTAS_LEGALES_ANTIGUAS)) assert.ok(!s.includes(`<loc>https://costaviva.org${vieja}</loc>`), vieja);
});

test("privacidad: Entrar con Google y la sección de cookies en los tres idiomas; titular igual que en español", () => {
  const titular = leer("privacidad.html").match(/Mikel Etxeberria, NIF \w+/)[0];
  for (const i of IDIOMAS) {
    const html = leer(fichero(RUTAS_LEGALES[i].privacidad));
    assert.match(html, /<h2 id="google">/, i);
    assert.match(html, /policies\.google\.com\/privacy/, i);
    assert.match(html, /(responsable independiente|independent controller|responsável independente)/, i);
    assert.match(html, /<h2 id="cookies">/, i);
    assert.ok(html.includes(`href="${RUTAS_LEGALES[i].cookies}"`), `${i}: enlace a cookies`);
    assert.ok(html.includes(titular.replace("NIF", i === "en" ? "tax ID (NIF)" : "NIF")), `${i}: titular`);
  }
});

test("términos: precios de la UE y de Nueva Zelanda en los tres idiomas, iguales que precios-zonas.json", () => {
  const config = JSON.parse(leer("functions/_lib/precios-zonas.json"));
  const ue = tablaZona(config, "ue_eee").planes, nz = tablaZona(config, "nz").planes;
  const coma = (c) => (c / 100).toFixed(2).replace(".", ",");
  const formas = {
    es: { eur: (c) => `${coma(c)} €`, nzd: (c) => `${coma(c)} NZ$` },
    en: { eur: (c) => `€${(c / 100).toFixed(2)}`, nzd: (c) => `NZ$${(c / 100).toFixed(2)}` },
    pt: { eur: (c) => `${coma(c)} €`, nzd: (c) => `${coma(c)} NZ$` },
  };
  const todos = (p) => [p.regional.mensual, p.regional.anual, p.mundial.mensual, p.mundial.anual, p.regional.fundador_anual, p.mundial.fundador_anual];
  for (const i of IDIOMAS) {
    const t = leer(fichero(RUTAS_LEGALES[i].terminos));
    for (const c of todos(ue)) assert.ok(t.includes(formas[i].eur(c)), `${i}: ${formas[i].eur(c)}`);
    for (const c of todos(nz)) assert.ok(t.includes(formas[i].nzd(c)), `${i}: ${formas[i].nzd(c)}`);
    assert.equal((t.match(/<h2>/g) || []).length, 10, `${i}: los diez apartados`);
  }
});

test("cookies: todo lo que la web guarda en el dispositivo está en la lista (es, en y pt)", () => {
  // Claves de localStorage/sessionStorage/IndexedDB/caché y cookies propias,
  // tal como las declara el código. Si añades una, ponla en las tres páginas.
  const fuentes = [
    ...readdirSync("assets/js").filter((f) => f.endsWith(".js")).map((f) => `assets/js/${f}`),
    ...readdirSync(".").filter((f) => f.endsWith(".html")), "sw.js",
  ];
  const claves = new Set();
  const patrones = [
    /(?:const|var|let)\s+(?:CLAVE[A-Z_]*|BD|CACHE)\s*=\s*"([^"]+)"/g,
    /export const (?:CLAVE[A-Z_]*)\s*=\s*"([^"]+)"/g,
    /(?:local|session)Storage\.(?:get|set|remove)Item\("([^"]+)"/g,
    /document\.cookie\s*=\s*(?:\w+\s*\?\s*)?"([a-z_]+)=/g,
  ];
  for (const f of fuentes) {
    const t = leer(f);
    for (const re of patrones) for (const m of t.matchAll(re)) claves.add(m[1]);
  }
  // Prefijos con parte variable y claves que no son de almacenamiento.
  claves.delete("linz-basemaps-key"); // nombre de un <meta>, no se guarda
  assert.ok(claves.size >= 30, `solo ${claves.size} claves: ¿ha cambiado el código?`);
  const listado = (html) => [...html.matchAll(/<code>([^<]+)<\/code>/g)].map((m) => m[1].replace(/[:_]?…$/, ""));
  for (const i of IDIOMAS) {
    const nombres = listado(leer(fichero(RUTAS_LEGALES[i].cookies)));
    const falta = [...claves].filter((k) => !nombres.some((n) => k === n || k.startsWith(n)));
    assert.deepEqual(falta, [], `${i}: sin explicar en la política de cookies`);
  }
  // Las de prefijo variable (cv_tarjeta_<id>, cv_recuerdo_horas_<spot>, cv-tabla:<lugar>, cv-bienvenida:<id>).
  for (const i of IDIOMAS) for (const p of ["cv_tarjeta_…", "cv_recuerdo_horas_…", "cv-tabla:…", "cv-bienvenida:…"]) assert.ok(leer(fichero(RUTAS_LEGALES[i].cookies)).includes(`<code>${p}</code>`), `${i}: ${p}`);
});

test("cookies: las tres propias, sin YouTube incrustado y sin aviso de cookies ni analítica con cookies", () => {
  for (const i of IDIOMAS) {
    const html = leer(fichero(RUTAS_LEGALES[i].cookies));
    for (const c of ["cv_sesion", "cv_conocido", "cv_interno"]) assert.ok(html.includes(`<code>${c}</code>`), `${i}: ${c}`);
    assert.doesNotMatch(html, /VISITOR_INFO1_LIVE/, i);
  }
  // 2026-12-17 (Mikel): ninguna webcam incrusta YouTube (pondría cookies de publicidad).
  assert.match(leer("assets/js/camaras-nz.js"), /castlepoint_lighthouse: false,\s*greater_wellington/);
  // Las únicas cookies que pone la web son esas tres.
  const cookies = new Set();
  for (const f of readdirSync(".").filter((f) => f.endsWith(".html"))) for (const m of leer(f).matchAll(/document\.cookie\s*=\s*(?:\w+\s*\?\s*)?"([a-z_]+)=/g)) cookies.add(m[1]);
  assert.deepEqual([...cookies].sort(), ["cv_conocido", "cv_interno", "cv_sesion"]);
  // Ni Google Analytics, ni Tag Manager, ni píxeles de redes.
  for (const f of readdirSync(".").filter((f) => f.endsWith(".html"))) assert.doesNotMatch(leer(f), /googletagmanager|google-analytics\.com|connect\.facebook\.net|fbq\(|hotjar|clarity\.ms/, f);
});
