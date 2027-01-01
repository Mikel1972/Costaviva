// test/navegador/escamas.test.mjs — «Escamas» (2026-12-24) en un Chromium de
// verdad, en el móvil (390×844, escala 2), con la sesión de mentira de web.mjs.
// Supabase, /escamas, /comunidad-publicar e /identificar-captura se contestan
// aquí con datos inventados: nada sale a producción.
//   1. Contador «🐟 120 escamas · Marinero» y la barra hacia Patrón.
//   2. Ranking por país (mes/año) y récords por especie.
//   3. Sellos de las capturas (Verificada ✓, 🌊 Devuelta, récord) y «¡Buena!».
//   4. Participar: la casilla de las bases es obligatoria.
//   5. Publicar: fecha y GPS de la foto ORIGINAL y dHash al servidor, la subida
//      sin EXIF, y «Competir por el récord» con la báscula.
//   6. Apagado: nada de Escamas a la vista.
// Con CAPTURAS_ESCAMAS=<carpeta> guarda las capturas de pantalla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, RAIZ, USUARIO } from "./web.mjs";
import { conFechaGps, exifLocal } from "../fixtures/exif-fecha.mjs";
import { emailPremioAdmin, enlacesConceder, paginaConceder } from "../../functions/_lib/escamas.js";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" };
const CARPETA = process.env.CAPTURAS_ESCAMAS || "";
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
async function captura(pagina, nombre, opciones = {}) {
  if (CARPETA) await pagina.screenshot({ path: join(CARPETA, nombre), ...opciones });
}
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
const ID = (n) => `a1000000-0000-4000-8000-00000000000${n}`;
const PUBS = [
  { id: ID(1), tipo: "captura", especie_id: "lubina", foto_path: "u1/lubina.jpg", zona: "pais-vasco", estado: "aprobada", creado_en: hace(1), fecha: "2026-12-21", mia: false, autor: "Txipi", talla_cm: 62, cebo: "gusana", texto: "Con la marea subiendo, en la espuma.", respuestas: 0, denunciada: false },
  { id: ID(2), tipo: "captura", especie_id: "lubina", foto_path: "u2/lubina2.jpg", zona: "pais-vasco", estado: "aprobada", creado_en: hace(3), fecha: "2026-12-19", mia: false, autor: "Maialen", talla_cm: 48, cebo: "vinilo", texto: null, respuestas: 0, denunciada: false },
  { id: ID(3), tipo: "captura", especie_id: "lubina", foto_path: `${USUARIO.id}/mia.jpg`, zona: "pais-vasco", estado: "aprobada", creado_en: hace(5), fecha: "2026-12-17", mia: true, autor: "Yo", talla_cm: 45, cebo: "quisquilla", texto: "Mi primera de este invierno", respuestas: 0, denunciada: false },
];
const SELLOS = {
  [ID(1)]: { verificada: true, devuelta: false, buenas: 7, mi_buena: false, util: 0, mi_util: false, record: true, record_mes: true, peso_calculado: false },
  [ID(2)]: { verificada: true, devuelta: true, buenas: 2, mi_buena: true, util: 0, mi_util: false, record: false, record_mes: false, peso_calculado: false },
  [ID(3)]: { verificada: false, devuelta: false, buenas: 4, mi_buena: false, util: 0, mi_util: false, record: false, record_mes: false, peso_calculado: false },
};
const RANKING = [
  { puesto: 1, apodo: "Txipi", pais: "es", escamas: 340, nivel: "patron", yo: false },
  { puesto: 2, apodo: "Maialen", pais: "es", escamas: 260, nivel: "marinero", yo: false },
  { puesto: 3, apodo: "Yo", pais: "es", escamas: 120, nivel: "marinero", yo: true },
  { puesto: 4, apodo: null, pais: "es", escamas: 90, nivel: "grumete", yo: false },
  { puesto: 5, apodo: "Brais", pais: "es", escamas: 64, nivel: "grumete", yo: false },
];
const RECORDS = [
  { especie_id: "lubina", apodo: "Txipi", largo_cm: 62, peso_kg: 2.41, peso_calculado: false, devuelta: false, por: "peso", fecha: "2026-12-21" },
  { especie_id: "dorada", apodo: "Ane", largo_cm: 44, peso_kg: 1.32, peso_calculado: true, devuelta: true, por: "peso", fecha: "2026-12-12" },
  { especie_id: "sargo", apodo: "Maialen", largo_cm: 41, peso_kg: null, peso_calculado: false, devuelta: false, por: "largo", fecha: "2026-12-09" },
  { especie_id: "congrio", apodo: null, largo_cm: 128, peso_kg: null, peso_calculado: false, devuelta: false, por: "largo", fecha: "2026-12-02" },
];
const FOTOS = { "u1/lubina.jpg": "lubina.webp", "u2/lubina2.jpg": "dorada.webp", [`${USUARIO.id}/mia.jpg`]: "sargo.webp" };
const CAPTURAS_DIARIO = [
  { id: "e1000000-0000-4000-8000-000000000001", especie: "Lubina", talla_cm: 62, peso_g: 2410, devuelta: false, cebo: "gusana", lat: null, lon: null, creado_en: hace(0), salida: { fecha: "2026-12-23", lat: 43.41, lon: -2.95 }, captura_fotos: [{ foto_path: `${USUARIO.id}/diario1.jpg`, orden: 0 }] },
];

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function contexto({ activo = true, participa = true, total = 120 } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  await ctx.addInitScript(() => { try { localStorage.setItem("costaviva.region", "cantabrico"); localStorage.setItem("cv-tabla-centro", JSON.stringify({ lat: 43.41, lon: -2.95, origen: "zona" })); } catch (e) {} });
  const reg = { rpc: [], publicar: [], record: [], subidas: [] };
  let mi = { participa, version: participa ? "2026-12-24" : null, pais: "es", total, pendientes: 22, meses_sin_puntuar: [], premios: [] };
  const json = (route, body, status = 200) => route.fulfill({ status, headers: CORS, contentType: "application/json", body: JSON.stringify(body) });
  await ctx.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (pathname === "/auth/v1/user") return json(route, USUARIO);
    const rpc = pathname.startsWith("/rest/v1/rpc/") ? pathname.slice(13) : null;
    if (rpc) reg.rpc.push({ rpc, cuerpo: JSON.parse(req.postData() || "{}") });
    if (rpc === "es_admin") return json(route, false);
    if (rpc === "comunidad_contadores") return json(route, { total: 3, especies: { lubina: 3 } });
    if (rpc === "comunidad_listar") return json(route, PUBS);
    if (rpc === "comunidad_zonas") return json(route, { "pais-vasco": 3 });
    if (rpc === "mi_escamas") return json(route, mi);
    if (rpc === "escamas_aceptar_bases") { mi = { ...mi, participa: true, version: "2026-12-24" }; return json(route, mi); }
    if (rpc === "escamas_ranking") return json(route, RANKING);
    if (rpc === "escamas_records_tabla") return json(route, RECORDS);
    if (rpc === "escamas_sellos") return json(route, SELLOS);
    if (rpc === "escamas_dar_buena") return json(route, { buenas: 8, mi_buena: true });
    if (pathname === "/rest/v1/comunidad_consentimientos") return json(route, { version: "2026-12-23", guardar_ubicacion: false });
    if (pathname === "/rest/v1/capturas") return json(route, CAPTURAS_DIARIO);
    if (pathname.startsWith("/storage/v1/object/sign/") && req.method() === "POST") {
      const bucket = pathname.split("/")[5];
      const b = JSON.parse(req.postData() || "{}");
      if (b.paths) return json(route, b.paths.map((p) => ({ path: p, signedURL: `/object/sign/${bucket}/${p}?token=x`, error: null })));
      return json(route, { signedURL: `/object/sign/${bucket}/${pathname.split(`/${bucket}/`)[1]}?token=x` });
    }
    if (pathname.startsWith("/storage/v1/object/")) {
      if (req.method() === "GET") {
        const ruta = decodeURIComponent(pathname.replace(/^\/storage\/v1\/object\/sign\/[^/]+\//, ""));
        return route.fulfill({ status: 200, headers: CORS, contentType: "image/webp", body: readFileSync(join(RAIZ, "assets/img/especies", FOTOS[ruta] || "lubina.webp")) });
      }
      if (req.method() === "POST") { reg.subidas.push({ ruta: pathname, cuerpo: req.postDataBuffer() }); return json(route, { Key: pathname }); }
      return json(route, []);
    }
    if (pathname.startsWith("/rest/v1/")) return json(route, []);
    return json(route, {});
  });
  await ctx.route("https://costaviva.test/escamas", (route) => json(route, { activo }));
  await ctx.route("https://costaviva.test/comunidad-publicar", async (route) => {
    reg.publicar.push(JSON.parse(route.request().postData() || "{}"));
    return json(route, { id: "f1000000-0000-4000-8000-000000000001", estado: "pendiente", zona: "pais-vasco", aviso: "enviado", verificada: true }, 201);
  });
  await ctx.route("https://costaviva.test/identificar-captura", async (route) => {
    reg.record.push(JSON.parse(route.request().postData() || "{}"));
    return json(route, { ok: true, motivos: [], por: "peso", peso_kg: 2.41, peso_calculado: false });
  });
  return { ctx, reg };
}

test("móvil: contador «🐟 120 escamas · Marinero», ranking por país y récords por especie", async () => {
  const { ctx, reg } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector("#escamasCaja:not([hidden]) .esc-total");
  await pagina.waitForFunction(() => !document.getElementById("comprobandoAcceso"), null, { timeout: 8000 });
  assert.match(await pagina.textContent(".esc-total"), /🐟 120 escamas/);
  assert.equal((await pagina.textContent(".esc-nivel")).trim(), "Marinero");
  assert.equal(await pagina.getAttribute(".esc-barra", "aria-valuenow"), "10");
  assert.match(await pagina.textContent(".esc-sig"), /Te faltan 180 para Patrón: 3 meses de Premium · \+22 en revisión/);
  await captura(pagina, "01-contador-nivel.png", { clip: { x: 0, y: 0, width: 390, height: 420 } });

  await pagina.click('[data-esc-accion="ranking"]');
  await pagina.waitForSelector(".esc-ranking li");
  assert.equal(await pagina.locator(".esc-ranking li").count(), 5);
  assert.match(await pagina.textContent(".esc-ranking li.yo"), /Yo \(tú\)/);
  assert.match(await pagina.textContent(".esc-ranking li >> nth=3"), /Pescador\/a/);
  const pedido = reg.rpc.filter((r) => r.rpc === "escamas_ranking").at(-1).cuerpo;
  assert.equal(pedido.p_pais, "es");
  assert.match(pedido.p_periodo, /^\d{4}-\d{2}$/);
  await captura(pagina, "02-ranking.png");
  await pagina.click('[data-esc-periodo="anio"]');
  await pagina.waitForFunction(() => document.querySelector('[data-esc-periodo="anio"]')?.getAttribute("aria-pressed") === "true");
  assert.match(reg.rpc.filter((r) => r.rpc === "escamas_ranking").at(-1).cuerpo.p_periodo, /^\d{4}$/);
  await pagina.click('[data-esc-pais="nz"]');
  await pagina.waitForFunction(() => document.querySelector('[data-esc-pais="nz"]')?.getAttribute("aria-pressed") === "true");
  assert.equal(reg.rpc.filter((r) => r.rpc === "escamas_ranking").at(-1).cuerpo.p_pais, "nz");

  await pagina.click("#btnVolverEscamas");
  await pagina.click('[data-esc-accion="records"]');
  await pagina.waitForSelector(".esc-records li");
  assert.equal(await pagina.locator(".esc-records li").count(), 4);
  const lineas = (await pagina.locator(".esc-records li").allTextContents()).map((x) => x.replace(/\s+/g, " "));
  assert.match(lineas[0], /Lubina.*Txipi.*2,41 kg.*62 cm/);
  assert.match(lineas[1], /peso calculado.*🌊 Devuelta/);
  assert.match(lineas[2], /Sargo.*41 cm/);
  await captura(pagina, "03-records-por-especie.png");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: sellos «Verificada ✓», «🌊 Devuelta» y récord en las capturas, y «¡Buena!»", async () => {
  const { ctx, reg } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/comunidad?especie=lubina&tab=captura");
  await pagina.waitForSelector(".tarjeta .sellos");
  await pagina.waitForFunction(() => !document.getElementById("comprobandoAcceso"), null, { timeout: 8000 });
  await pagina.waitForFunction(() => [...document.querySelectorAll(".tarjeta img.foto")].every((i) => i.complete && i.naturalWidth > 0));
  const t1 = await pagina.textContent('.tarjeta[data-id="' + ID(1) + '"]');
  assert.match(t1, /Verificada ✓/);
  assert.match(t1, /🏆 Récord verificado por IA/);
  assert.match(t1, /🥇 Récord del mes/);
  assert.match(await pagina.textContent('.tarjeta[data-id="' + ID(2) + '"]'), /🌊 Devuelta/);
  assert.equal(await pagina.isDisabled(`.tarjeta[data-id="${ID(3)}"] .esc-mini`), true, "no a lo propio");
  assert.equal(await pagina.isDisabled(`.tarjeta[data-id="${ID(2)}"] .esc-mini`), true, "ya dada");
  await captura(pagina, "04-captura-verificada.png");
  await pagina.click(`[data-buena="${ID(1)}"]`);
  await pagina.waitForFunction((id) => document.querySelector(`.tarjeta[data-id="${id}"] .esc-mini`)?.getAttribute("aria-pressed") === "true", ID(1));
  assert.match(await pagina.textContent(`.tarjeta[data-id="${ID(1)}"] .esc-mini`), /¡Buena! 8/);
  assert.deepEqual(reg.rpc.find((r) => r.rpc === "escamas_dar_buena").cuerpo, { p_id: ID(1) });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: participar exige la casilla «Acepto las bases de Escamas y soy mayor de 18»", async () => {
  const { ctx, reg } = await contexto({ participa: false, total: 0 });
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector('[data-esc-accion="participar"]');
  await pagina.waitForFunction(() => !document.getElementById("comprobandoAcceso"), null, { timeout: 8000 });
  await captura(pagina, "05a-invitacion-participar.png", { clip: { x: 0, y: 0, width: 390, height: 420 } });
  await pagina.click('[data-esc-accion="participar"]');
  await pagina.waitForSelector("#escAcepto");
  assert.equal(await pagina.getAttribute(".cvc-casilla.obligatoria a", "href"), "/escamas-bases");
  await pagina.click(".cvc-si");
  assert.match(await pagina.textContent(".cvc-estado"), /aceptar las bases y ser mayor de 18/);
  assert.equal(reg.rpc.some((r) => r.rpc === "escamas_aceptar_bases"), false);
  await pagina.check("#escAcepto");
  await captura(pagina, "05-casilla-bases.png");
  await pagina.click(".cvc-si");
  await pagina.waitForSelector(".esc-total");
  assert.deepEqual(reg.rpc.find((r) => r.rpc === "escamas_aceptar_bases").cuerpo, { p_version: "2026-12-24", p_mayor_18: true, p_pais: "es" });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: publicar manda fecha_ok, el GPS de la foto original y el dHash; la subida va sin EXIF; récord con báscula", async () => {
  const { ctx, reg } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector(".esc-total");
  await pagina.click("#btnPublicar");
  await pagina.waitForSelector(".cvc-lista button");
  await pagina.click(".cvc-lista button >> nth=0");
  await pagina.waitForSelector("#cvcComentario");
  const foto = Buffer.from(conFechaGps(readFileSync(join(RAIZ, "assets/formacion/nudo-pala.jpg")), exifLocal(Date.now() - 5 * 3600e3), 43.343, -3.017));
  await pagina.setInputFiles(".cvc-file", { name: "lubina.jpg", mimeType: "image/jpeg", buffer: foto });
  await pagina.waitForFunction(() => document.querySelector(".cvc-foto img")?.src.startsWith("blob:"));
  await pagina.click(".cvc-record summary");
  assert.equal(await pagina.inputValue("#cvcLargo"), "62");
  assert.equal(await pagina.inputValue("#cvcPeso"), "2.41");
  await pagina.setInputFiles("#cvcBascula", { name: "bascula.jpg", mimeType: "image/jpeg", buffer: readFileSync(join(RAIZ, "assets/formacion/nudo-pala.jpg")) });
  await captura(pagina, "06-competir-record.png");
  await pagina.click(".cvc-si");
  await pagina.waitForFunction(() => /Enviado/.test(document.querySelector(".cvc h2")?.textContent || ""), null, { timeout: 15000 });
  assert.match(await pagina.textContent(".cvc h2"), /Récord verificado por IA/);
  const p = reg.publicar[0];
  assert.equal(p.escamas.fecha_ok, true);
  assert.equal(p.escamas.lat, 43.343);
  assert.equal(p.escamas.lon, -3.017);
  assert.match(p.escamas.dhash, /^[0-9a-f]{16}$/);
  assert.equal(reg.subidas.length, 2, "foto publicada + báscula");
  for (const s of reg.subidas) assert.equal(s.cuerpo.includes(Buffer.from("Exif\0\0")), false, "sin EXIF");
  const r = reg.record[0];
  assert.equal(r.modo, "record");
  assert.equal(r.publicacion_id, "f1000000-0000-4000-8000-000000000001");
  assert.equal(r.largo_cm, 62);
  assert.equal(r.peso_kg, 2.41);
  assert.match(r.foto_bascula, new RegExp(`^${USUARIO.id}/bascula-`));
  await captura(pagina, "07-record-verificado.png");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("apagado (ESCAMAS_ACTIVO): ni contador, ni sellos, ni récord", async () => {
  const { ctx, reg } = await contexto({ activo: false });
  const { pagina, errores } = await abrir(ctx, "/comunidad?especie=lubina&tab=captura");
  await pagina.waitForSelector(".tarjeta img.foto");
  assert.equal(await pagina.isHidden("#escamasCaja"), true);
  assert.equal(await pagina.locator(".esc-slot").count(), 0);
  assert.equal(reg.rpc.some((r) => r.rpc.startsWith("escamas") || r.rpc === "mi_escamas"), false);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("bases legales (es/en/pt), email de «Conceder» a Mikel y su página", async () => {
  const { ctx } = await contexto();
  for (const [ruta, nombre, h1] of [["/escamas-bases", "08-bases-legales.png", /Bases de Escamas/], ["/en/scales-rules", "08b-bases-en.png", /Scales rules/], ["/pt/regras-escamas", "08c-bases-pt.png", /Regras do Escamas/]]) {
    const { pagina, errores } = await abrir(ctx, ruta);
    await pagina.waitForSelector("#datos");
    assert.match(await pagina.textContent("h1"), h1);
    await captura(pagina, nombre);
    if (nombre === "08-bases-legales.png") {
      await pagina.evaluate(() => document.getElementById("premios").scrollIntoView());
      await captura(pagina, "08d-bases-premios.png");
      await pagina.evaluate(() => document.getElementById("records").scrollIntoView());
      await captura(pagina, "08e-bases-records.png");
    }
    assert.deepEqual(errores, []);
    await pagina.close();
  }
  if (CARPETA) {
    const premio = { id: "b0000000-0000-4000-8000-000000000001", user_id: "u1", tipo: "mensual", clave: "2026-12:es", meses: 1, estado: "pendiente_revision", token: "00000000-0000-4000-8000-00000000c0de", detalle: { periodo: "2026-12", pais: "es", puesto: 1, escamas: 340 } };
    const datos = {
      publicaciones: PUBS.map((p) => ({ ...p, user_id: "u1" })),
      verificaciones: [{ publicacion_id: ID(1), verificada: true }, { publicacion_id: ID(2), verificada: true }],
    };
    const m = emailPremioAdmin({ premio, participante: { apodo: "Txipi", pais: "es" }, total: 340, datos, enlaces: enlacesConceder(premio.id, premio.token) });
    const p2 = await ctx.newPage();
    await p2.setContent(m.html);
    await captura(p2, "09-email-conceder-premio.png", { fullPage: true });
    const foto = (f) => `data:image/webp;base64,${readFileSync(join(RAIZ, "assets/img/especies", f)).toString("base64")}`;
    await p2.setContent(paginaConceder({
      premio, apodo: "Txipi", accion: "conceder", id: premio.id, token: premio.token,
      capturas: PUBS.map((p) => ({ ...p, estado: "aprobada" })), verifs: [{ publicacion_id: ID(1), verificada: true }, { publicacion_id: ID(2), verificada: true }],
      records: [{ publicacion_id: ID(1), ok: true, por: "peso", peso_kg: 2.41, largo_cm: 62 }],
      firmadas: { "u1/lubina.jpg": foto("lubina.webp"), "u2/lubina2.jpg": foto("dorada.webp"), [`${USUARIO.id}/mia.jpg`]: foto("sargo.webp") },
    }));
    await captura(p2, "10-pagina-conceder.png", { fullPage: true });
  }
  await ctx.close();
});
