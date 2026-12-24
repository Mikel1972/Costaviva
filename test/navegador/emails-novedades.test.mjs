// test/navegador/emails-novedades.test.mjs — los emails nuevos y la página
// «Sí, avisadme» (2026-12-24) en un Chromium de verdad, en móvil (390×844,
// ×2). Todo con datos INVENTADOS: nada sale hacia producción.
//   1. /mar-bueno-si (experimento 1): el GET enseña la pregunta y NO activa;
//      el botón «Sí, avisadme» (POST del formulario, sin JS) lo activa y
//      enseña «Hecho». La función se ejecuta aquí mismo con un Supabase de
//      mentira.
//   2. El email de bienvenida nuevo, el de novedades (es) y el de «¿No
//      quieres seguir gratis…?» (es) se pintan sin salirse de la pantalla y
//      con los utm de la medición en los enlaces.
// Con CAPTURAS_EMAILS=<carpeta> guarda las capturas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, ORIGEN } from "./web.mjs";
import { resolverMarBuenoSi } from "../../functions/mar-bueno-si.js";
import { emailBienvenida } from "../../functions/avisar-fin-prueba.js";
import { enlaceActivarMarBueno } from "../../functions/_lib/mar-bueno-si.js";
import { emailNovedades, enlaceBajaNovedades } from "../../functions/_lib/novedades.js";
import { emailOfertaSpotGratis } from "../../functions/_lib/spot-gratis.js";
import { htmlDesdeLineas } from "../../functions/_lib/email-html.js";
import { etiquetarEnlaces } from "../../functions/_lib/utm.js";

const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const UUID_ENLACE = "3f2b8c1e-9a7d-4e21-b0c4-5d6e7f8a9b0c";
const UID = "00000000-0000-4000-8000-000000000001";

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

const capturar = async (pagina, nombre, completa = false) => {
  if (!process.env.CAPTURAS_EMAILS) return;
  await pagina.screenshot({ path: join(process.env.CAPTURAS_EMAILS, `${nombre}.png`), fullPage: completa });
};
const sinDesbordar = (pagina) => pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

function supabaseFalso() {
  const estado = { activo: false, favoritos: [], escrito: [] };
  const fetchImpl = async (url, opc = {}) => {
    const u = new URL(url);
    const tabla = u.pathname.replace("/rest/v1/", "");
    const metodo = opc.method || "GET";
    const r = (v, status = 200) => ({ ok: true, status, text: async () => (v === undefined ? "" : JSON.stringify(v)), json: async () => v });
    if (metodo === "GET" && tabla === "perfiles") return r([{ id: UID, aviso_mar_bueno: estado.activo, base_lat: 43.405, base_lon: -2.699 }]);
    if (metodo === "GET" && tabla === "spots_favoritos") return r(estado.favoritos.map((s) => ({ spot_slug: s })));
    const cuerpo = JSON.parse(opc.body || "null");
    estado.escrito.push(`${metodo} ${tabla}`);
    if (tabla === "spots_favoritos") estado.favoritos.push(cuerpo.spot_slug);
    if (tabla.startsWith("perfiles") && cuerpo.aviso_mar_bueno) estado.activo = true;
    return r(undefined, 201);
  };
  return { estado, fetchImpl };
}

test("móvil: /mar-bueno-si pregunta sin activar y «Sí, avisadme» lo activa", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx, { conSesion: false, vistaInicio: null });
  const sb = supabaseFalso();
  await ctx.route(`${ORIGEN}/mar-bueno-si**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const consulta = new URLSearchParams([...url.searchParams].filter(([k]) => k.startsWith("utm_"))).toString();
    let r;
    if (req.method() === "POST") {
      const f = new URLSearchParams(req.postData() || "");
      r = await resolverMarBuenoSi({ env: { SUPABASE_SERVICE_ROLE_KEY: "k" }, metodo: "POST", token: f.get("t"), slug: f.get("s"), idioma: f.get("l"), consulta, fetchImpl: sb.fetchImpl });
    } else {
      r = await resolverMarBuenoSi({ env: { SUPABASE_SERVICE_ROLE_KEY: "k" }, metodo: "GET", token: url.searchParams.get("t"), idioma: url.searchParams.get("l"), consulta, fetchImpl: sb.fetchImpl });
    }
    return route.fulfill({ status: r.status, contentType: "text/html; charset=utf-8", body: r.html });
  });
  const pagina = await ctx.newPage();
  const errores = [];
  pagina.on("pageerror", (e) => errores.push(e.message));
  await pagina.goto(`${ORIGEN}/mar-bueno-si?t=${UUID_ENLACE}&l=es&utm_source=email&utm_medium=email&utm_campaign=bienvenida`);
  assert.equal(await pagina.textContent("h1"), "¿Te avisamos cuando haya buena mar en Mundaka?");
  assert.equal(sb.estado.activo, false, "abrir el enlace no activa nada");
  assert.deepEqual(sb.estado.escrito, ["POST eventos_uso"]);
  assert.equal(await sinDesbordar(pagina), true);
  await capturar(pagina, "2-pagina-si-avisadme");

  await Promise.all([pagina.waitForNavigation(), pagina.click("button[type=submit]")]);
  assert.match(await pagina.textContent("h1"), /Hecho: te avisaremos cuando haya buena mar en Mundaka/);
  assert.equal(sb.estado.activo, true);
  assert.deepEqual(sb.estado.favoritos, ["mundaka"]);
  assert.match(await pagina.getAttribute("a.boton", "href"), /^\/\?spot=mundaka&utm_source=email&utm_medium=email&utm_campaign=bienvenida$/);
  await capturar(pagina, "2b-pagina-hecho");
  assert.deepEqual(errores, []);
  await ctx.close();
});

async function pintarEmail(html, nombre) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await ctx.route("**/*", (r) => r.abort("blockedbyclient")); // sin imágenes ni nada remoto
  const pagina = await ctx.newPage();
  await pagina.setContent(html, { waitUntil: "load" });
  assert.equal(await sinDesbordar(pagina), true, `${nombre}: se sale de la pantalla`);
  const enlaces = await pagina.$$eval("a[href]", (as) => as.map((a) => a.href));
  await capturar(pagina, nombre, true);
  await ctx.close();
  return enlaces;
}
const conUtm = (enlaces, campana) => {
  for (const h of enlaces.filter((x) => x.startsWith("https://costaviva.org") && !x.includes("/baja-"))) {
    assert.ok(h.includes(`utm_source=email&utm_medium=email&utm_campaign=${campana}`), h);
  }
};

test("móvil: email de bienvenida con «¿Te avisamos…?», novedades y «¿No quieres seguir gratis…?»", async () => {
  const b = emailBienvenida(new Date(Date.now() + 14 * 864e5).toISOString(), "es", enlaceActivarMarBueno(UUID_ENLACE, "es"));
  const e1 = await pintarEmail(etiquetarEnlaces(b.html, "bienvenida", { html: true }), "1-email-bienvenida");
  assert.ok(e1.some((h) => h.includes("/mar-bueno-si?")));
  conUtm(e1, "bienvenida");

  const n = emailNovedades({ idioma: "es", tipo: "prueba", conSpotGratis: true, conEscamas: true, baja: enlaceBajaNovedades(UID, "a".repeat(32), "es") });
  const e3 = await pintarEmail(etiquetarEnlaces(htmlDesdeLineas(n.lineas, { idioma: "es", titulo: n.asunto }), "novedades-2026-12", { html: true }), "3-email-novedades-es");
  assert.ok(e3.some((h) => h.includes("/comunidad?")));
  assert.ok(e3.some((h) => h.includes("/escamas-bases?")));
  conUtm(e3, "novedades-2026-12");

  const g = emailOfertaSpotGratis({ tipo: "unico", idioma: "es", token: UUID_ENLACE, spot: { slug: "mundaka", nombre: "Mundaka" } });
  const e4 = await pintarEmail(etiquetarEnlaces(g.html, "spot-gratis-unico", { html: true }), "4-email-no-renovado-es");
  assert.ok(e4.some((h) => h.includes("/spot-gratis?") && h.includes("s=mundaka")));
  assert.ok(e4.some((h) => h.includes("/baja-spot-gratis?")));
  conUtm(e4, "spot-gratis-unico");
});
