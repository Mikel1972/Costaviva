// test/navegador/linea-tiempo.test.mjs
// La «Línea de tiempo» de la matriz en admin.html (2026-12-04), en un
// Chromium de verdad y en móvil: con un admin de mentira, series INVENTADAS
// (test/serie-sintetica.mjs) servidas como si fueran Storage y momentos
// inventados como si fueran admin_matriz_momentos(). Nada sale hacia
// producción. Comprueba que no hay errores de JavaScript, que salen las
// franjas y las capturas, que las flechas cambian de periodo y que al tocar
// una captura se abre su ficha.
// Con CAPTURA_LINEA_TIEMPO=<ruta.png> guarda además una captura de pantalla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { prepararContexto, abrir } from "./web.mjs";
import * as S from "../../scripts/series/series.mjs";
import { mesSintetico, riosSintetico } from "../serie-sintetica.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const MES = "2026-11";
const DECL = (e) => ({ especies: e, origen: "declarado", lo_que_salga: false });
const momento = (clave, tipo, fecha, hora, extra = {}) => ({
  clave, tipo, fecha, hora_local: hora, region: "asturias", modalidad: "costa", spot_serie: "ribadesella", especie: null, cantidad: 1, completo: true,
  datos: { objetivo: DECL(["calamar"]), momento: { ola_m: 1.2, agua_c: 15 }, fase: { mes: 11 }, ...(extra.datos || {}) }, ...extra,
});
const MOMENTOS = [
  momento("c1", "captura", "2026-11-05", "21:40", { especie: "calamar" }),
  momento("c2", "captura", "2026-11-11", "22:10", { especie: "calamar" }),
  momento("c3", "captura", "2026-11-12", "07:30", { especie: "lubina", modalidad: "embarcacion", datos: { objetivo: DECL(["lubina"]) } }),
  momento("c4", "captura", "2026-11-19", "13:00", { especie: "sargo", modalidad: "submarina", datos: { objetivo: DECL(["sargo"]) } }),
  momento("c5", "captura", "2026-11-24", "20:50", { especie: "calamar" }),
  momento("p1", "picada", "2026-11-05", "21:00"),
  momento("n1", "nada", "2026-11-15", "22:00", { cantidad: 0, datos: { salida: { fecha: "2026-11-15", inicio: "20:00", fin: "23:30", fin_fecha: "2026-11-15" } } }),
  momento("o1", "observada", "2026-11-27", "19:30", { especie: "calamar", objetivo_origen: "observado" }),
];

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

test("móvil: la línea de tiempo del admin pinta las franjas y las capturas, cambia de periodo y abre la ficha", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  // Las rutas registradas después mandan: Storage y las RPC del admin.
  const serie = S.codificar(mesSintetico(MES)).toString("utf8");
  const rios = S.codificar(riosSintetico(MES)).toString("utf8");
  // El mes anterior, para que la turbidez tenga sus 90 días de historial.
  const previo = S.codificar(mesSintetico("2026-10")).toString("utf8");
  const indice = { v: 1, spots: { ribadesella: { "2026-10": 1, [MES]: 1 }, lekeitio: { [MES]: 1 } } };
  const pedidos = [];
  // Las series las pide el navegador a /fg/ (egress de Supabase, 2026-12-14).
  const manejador = (route) => {
    const url = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: typeof body === "string" ? body : JSON.stringify(body) });
    if (route.request().method() === "OPTIONS") return json({});
    const p = url.pathname;
    if (p.startsWith("/fg/series/")) {
      pedidos.push(p.split("/series/")[1]);
      if (p.endsWith("/series/indice.json")) return json(indice);
      if (p.endsWith(`/series/ribadesella/${MES}.json`)) return json(serie);
      if (p.endsWith("/series/ribadesella/2026-10.json")) return json(previo);
      if (p.endsWith(`/series/rios/${MES}.json`)) return json(rios);
      return json({ error: "not_found" }, 400);
    }
    if (p === "/rest/v1/rpc/admin_matriz_momentos") return json(MOMENTOS);
    if (p === "/rest/v1/rpc/admin_listar_usuarios" || p === "/rest/v1/rpc/admin_ultima_sesion_usuarios") return json([]);
    if (p === "/rest/v1/rpc/es_admin") return json(true);
    return route.fallback();
  };
  await ctx.route(`${SUPABASE}/**`, manejador);
  await ctx.route("https://costaviva.test/fg/**", manejador);
  const { pagina, errores } = await abrir(ctx, `/admin#linea?spot=ribadesella&periodo=mes&fecha=${MES}-15`);
  await pagina.waitForSelector("#ltGrafico svg", { timeout: 20000 });
  await pagina.waitForTimeout(500);
  assert.deepEqual(errores, []);
  const texto = await pagina.textContent("#ltGrafico");
  for (const t of ["Luna", "Marea", "Presión", "Viento", "Oleaje", "Mar de fondo", "Temperatura", "Lluvia y nubes", "Turbidez", "Clorofila", "Frentes \\(km\\)", "Corriente", "Caudal del río"]) assert.match(texto, new RegExp(t), t);
  assert.match(await pagina.textContent("#ltEtiqueta"), /Noviembre de 2026/);
  // Clorofila y turbidez en bandas con su nivel (la turbidez ya con el mes
  // anterior de historial); mar de fondo con sus tramos de fondo largo.
  const html = await pagina.innerHTML("#ltGrafico");
  assert.match(html, /<title>Clorofila: (baja|moderada|alta)<\/title>/);
  assert.match(html, /<title>Turbidez: (no turbia|turbia|muy turbia)<\/title>/);
  assert.match(html, /<title>Fondo largo: periodo de 11 s o más<\/title>/);
  assert.ok(pedidos.includes("ribadesella/2026-10.json"), "baja el mes anterior para la turbidez");
  assert.doesNotMatch(texto, /Índice de la especie · sin datos/, "con «Todas», el índice de las especies capturadas");
  assert.equal(await pagina.locator("#ltGrafico g[data-clave]").count(), 7, "5 capturas, la observación y la picada");
  assert.ok(pedidos.includes(`ribadesella/${MES}.json`));
  // Sin barra horizontal en el teléfono.
  const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(ancho <= 390, `ancho ${ancho}`);
  if (process.env.CAPTURA_LINEA_TIEMPO) {
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 15000 }).catch(() => {});
    await pagina.locator("#vistaLinea").screenshot({ path: process.env.CAPTURA_LINEA_TIEMPO });
    await pagina.evaluate(() => document.getElementById("ltEtiqueta").scrollIntoView({ block: "start" }));
    await pagina.screenshot({ path: process.env.CAPTURA_LINEA_TIEMPO.replace(/\.png$/, "-pantalla.png") });
  }
  // Tocar una captura abre su ficha.
  await pagina.locator('#ltGrafico g[data-clave="c2"] rect').dispatchEvent("click");
  await pagina.waitForSelector("#ltFicha table");
  assert.match(await pagina.textContent("#ltFicha"), /calamar/);
  // La flecha → pasa a diciembre (sin serie: franjas plegadas, sin errores).
  await pagina.click("#ltAdelante");
  await pagina.waitForFunction(() => /Diciembre/.test(document.getElementById("ltEtiqueta").textContent));
  await pagina.waitForTimeout(500);
  assert.match(await pagina.textContent("#ltGrafico"), /sin datos/);
  assert.deepEqual(errores, []);
  await ctx.close();
});
