// test/navegador/comunidad.test.mjs — la «Comunidad» (2026-12-23) en un
// Chromium de verdad, en el móvil, con la sesión de mentira de web.mjs.
// Supabase y /comunidad-publicar se contestan aquí con datos inventados (fotos
// de especies de assets/img/especies, sin personas): nada sale a producción.
//   1. Globo «+7» en la pestaña y rejilla con «+N en el último mes».
//   2. Una especie: las tres pestañas, fotos y preguntas.
//   3. Publicar desde el diario: casillas de las condiciones (la obligatoria
//      no deja seguir sin marcar) → formulario → llega a /comunidad-publicar
//      con la foto subida SIN EXIF.
//   4. Talla por debajo de la mínima: «Devuélvelo al agua 🐟», nada se sube.
//   5. El canvas quita el EXIF (GPS) de una foto.
// Con CAPTURAS_COMUNIDAD=<carpeta> guarda las capturas de pantalla numeradas.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { prepararContexto, abrir, RAIZ, USUARIO } from "./web.mjs";
import { conGps } from "../fixtures/exif-gps.mjs";
import { emailModeracion, enlacesModeracion } from "../../functions/_lib/comunidad.js";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" };
const CARPETA = process.env.CAPTURAS_COMUNIDAD || "";
if (CARPETA) mkdirSync(CARPETA, { recursive: true });
async function captura(pagina, nombre, opciones = {}) {
  if (CARPETA) await pagina.screenshot({ path: join(CARPETA, nombre), ...opciones });
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
const PUBS = {
  captura: [
    { id: "a1000000-0000-4000-8000-000000000001", tipo: "captura", especie_id: "lubina", foto_path: "u1/lubina.jpg", zona: "pais-vasco", estado: "aprobada", creado_en: hace(1), fecha: "2026-12-21", mia: false, autor: "Txipi", talla_cm: 52, cebo: "gusana", texto: "Al amanecer, con la marea subiendo y algo de espuma.", respuestas: 0, denunciada: false },
    { id: "a1000000-0000-4000-8000-000000000002", tipo: "captura", especie_id: "lubina", foto_path: "u2/lubina2.jpg", zona: "cantabria", estado: "aprobada", creado_en: hace(4), fecha: "2026-12-18", mia: false, autor: null, talla_cm: 47, cebo: "vinilo", texto: null, respuestas: 0, denunciada: false },
    { id: "a1000000-0000-4000-8000-000000000004", tipo: "captura", especie_id: "lubina", foto_path: "u3/lubina3.jpg", zona: "pais-vasco", estado: "aprobada", creado_en: hace(2), fecha: "2026-12-20", mia: false, autor: "Maialen", talla_cm: 61, cebo: "chipirón", texto: "Desde la escollera, con mar de fondo.", respuestas: 0, denunciada: false },
    { id: "a1000000-0000-4000-8000-000000000003", tipo: "captura", especie_id: "lubina", foto_path: `${USUARIO.id}/mia.jpg`, zona: "pais-vasco", estado: "pendiente", creado_en: hace(0), fecha: "2026-12-23", mia: true, autor: "Yo", talla_cm: 45, cebo: "quisquilla", texto: "Mi primera de este invierno", respuestas: 0, denunciada: false },
  ],
  pregunta: [
    { id: "b1000000-0000-4000-8000-000000000001", tipo: "pregunta", especie_id: "lubina", zona: "asturias", estado: "aprobada", creado_en: hace(2), mia: false, autor: "Ane", texto: "¿Con mar de fondo de 2 m merece la pena ir a la escollera o mejor a la playa?", respuestas: 2, denunciada: false },
    { id: "b1000000-0000-4000-8000-000000000002", tipo: "pregunta", especie_id: "lubina", zona: null, estado: "aprobada", creado_en: hace(6), mia: false, autor: null, texto: "¿Qué tamaño de anzuelo usáis con gusana?", respuestas: 0, denunciada: false },
  ],
  consejo: [
    { id: "c1000000-0000-4000-8000-000000000001", tipo: "consejo", especie_id: "lubina", zona: "galicia", estado: "aprobada", creado_en: hace(3), mia: false, autor: "Brais", texto: "Con agua tomada, un vinilo blanco de 12 cm lento por el fondo.", respuestas: 0, denunciada: false },
  ],
  respuesta: [
    { id: "d1000000-0000-4000-8000-000000000001", tipo: "respuesta", especie_id: "lubina", estado: "aprobada", creado_en: hace(1), mia: false, autor: "Iker", texto: "Escollera, en la zona de espuma, siempre con cuidado.", respuestas: 0, denunciada: false },
  ],
};
const FOTOS = { "u3/lubina3.jpg": "lubina.webp", "u1/lubina.jpg": "lubina.webp", "u2/lubina2.jpg": "dorada.webp", [`${USUARIO.id}/mia.jpg`]: "sargo.webp" };
const CAPTURAS_DIARIO = [
  { id: "e1000000-0000-4000-8000-000000000001", especie: "Lubina", talla_cm: 48, cebo: "gusana", lat: null, lon: null, creado_en: hace(0), salida: { fecha: "2026-12-22", lat: 43.41, lon: -2.95 }, captura_fotos: [{ foto_path: `${USUARIO.id}/diario1.jpg`, orden: 0 }] },
  { id: "e1000000-0000-4000-8000-000000000002", especie: "Lubina", talla_cm: 33, cebo: "quisquilla", lat: null, lon: null, creado_en: hace(2), salida: { fecha: "2026-12-20", lat: 43.41, lon: -2.95 }, captura_fotos: [{ foto_path: `${USUARIO.id}/diario2.jpg`, orden: 0 }] },
];

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

async function contexto({ consentimiento = null } = {}) {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await prepararContexto(ctx);
  // Zona guardada del usuario (como la deja la bienvenida): Bizkaia.
  await ctx.addInitScript(() => { try { localStorage.setItem("costaviva.region", "cantabrico"); localStorage.setItem("cv-tabla-centro", JSON.stringify({ lat: 43.41, lon: -2.95, origen: "zona" })); } catch (e) {} });
  const registro = { publicar: [], subidas: [], consentimientos: [], zonasPedidas: [] };
  const json = (route, body, status = 200) => route.fulfill({ status, headers: CORS, contentType: "application/json", body: JSON.stringify(body) });
  await ctx.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (pathname === "/auth/v1/user") return json(route, USUARIO);
    if (pathname === "/rest/v1/rpc/es_admin") return json(route, false);
    if (pathname === "/rest/v1/rpc/comunidad_contadores") return json(route, { total: 7, especies: { lubina: 3, sargo: 2, dorada: 1, pulpo: 1 } });
    if (pathname === "/rest/v1/rpc/comunidad_listar") {
      const b = JSON.parse(req.postData() || "{}");
      registro.zonasPedidas.push(b.p_zona ?? null);
      return json(route, (PUBS[b.p_padre ? "respuesta" : b.p_tipo] || []).filter((f) => !b.p_zona || f.zona === b.p_zona));
    }
    if (pathname === "/rest/v1/rpc/comunidad_zonas") {
      const n = {};
      for (const f of PUBS.captura) if (f.estado === "aprobada" && f.zona) n[f.zona] = (n[f.zona] || 0) + 1;
      return json(route, n);
    }
    if (pathname === "/rest/v1/rpc/comunidad_guardar_consentimiento") {
      const b = JSON.parse(req.postData() || "{}");
      registro.consentimientos.push(b);
      consentimiento = { version: b.p_version, guardar_ubicacion: b.p_guardar_ubicacion };
      return json(route, consentimiento);
    }
    if (pathname === "/rest/v1/comunidad_consentimientos") return json(route, consentimiento);
    if (pathname === "/rest/v1/capturas") return json(route, CAPTURAS_DIARIO);
    if (pathname.startsWith("/storage/v1/object/sign/") && req.method() === "POST") {
      const bucket = pathname.split("/")[5];
      const b = JSON.parse(req.postData() || "{}");
      if (b.paths) return json(route, b.paths.map((p) => ({ path: p, signedURL: `/object/sign/${bucket}/${p}?token=x`, error: null })));
      return json(route, { signedURL: `/object/sign/${bucket}/${pathname.split(`/${bucket}/`)[1]}?token=x` });
    }
    if (pathname.startsWith("/storage/v1/object/sign/") || pathname.startsWith("/storage/v1/object/")) {
      if (req.method() === "GET") {
        const ruta = decodeURIComponent(pathname.replace(/^\/storage\/v1\/object\/sign\/[^/]+\//, ""));
        const f = FOTOS[ruta] || "lubina.webp";
        return route.fulfill({ status: 200, headers: CORS, contentType: "image/webp", body: readFileSync(join(RAIZ, "assets/img/especies", f)) });
      }
      if (req.method() === "POST") { registro.subidas.push({ ruta: pathname, cuerpo: req.postDataBuffer() }); return json(route, { Key: pathname }); }
      if (req.method() === "DELETE") return json(route, []);
    }
    if (pathname.startsWith("/rest/v1/")) return json(route, []);
    return json(route, {});
  });
  await ctx.route("https://costaviva.test/comunidad-publicar", async (route) => {
    registro.publicar.push(JSON.parse(route.request().postData() || "{}"));
    return json(route, { id: "f1000000-0000-4000-8000-000000000001", estado: "pendiente", zona: "pais-vasco", aviso: "enviado" }, 201);
  });
  return { ctx, registro };
}

test("móvil: globo «+7», rejilla de especies y una especie con sus tres pestañas", async () => {
  const { ctx, registro } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector(".caja-especie");
  await pagina.waitForSelector("[data-globo-comunidad]:not([hidden])");
  await pagina.waitForFunction(() => !document.getElementById("comprobandoAcceso"), null, { timeout: 8000 });
  assert.equal((await pagina.textContent(".tabs-nav [data-globo-comunidad]")).trim(), "+7");
  const primeras = await pagina.locator(".caja-especie .nombre").allTextContents();
  assert.deepEqual(primeras.slice(0, 2), ["Lubina", "Sargo"]);
  assert.match(await pagina.textContent(".caja-especie >> nth=0"), /\+3 en el último mes/);
  await captura(pagina, "02-rejilla-especies.png");

  await pagina.click(".caja-especie >> nth=0");
  await pagina.waitForSelector(".tarjeta img.foto");
  const pestanas = await pagina.locator(".pestanas [role=tab]").allTextContents();
  assert.deepEqual(pestanas.map((x) => x.trim()), ["📸 Capturas", "❓ Preguntas", "🪱 Cebos y consejos"]);
  assert.equal(await pagina.getAttribute("#tab-captura", "aria-selected"), "true");
  // Capturas por zonas: «Todas» + las zonas con capturas, y por defecto la del usuario.
  const chips = (await pagina.locator(".chip-zona").allTextContents()).map((x) => x.replace(/\s+/g, " ").trim());
  assert.deepEqual(chips, ["Todas 3", "País Vasco 2", "Cantabria 1"]);
  assert.equal(await pagina.getAttribute('.chip-zona[data-zona="pais-vasco"]', "aria-pressed"), "true");
  assert.equal(registro.zonasPedidas.at(-1), "pais-vasco");
  assert.equal(await pagina.locator(".tarjeta").count(), 3); // 2 aprobadas + la mía pendiente, todas del País Vasco
  assert.match(await pagina.textContent(".tarjeta >> nth=2"), /Pendiente de revisión/);
  for (const txt of await pagina.locator(".tarjeta .meta").allTextContents()) assert.match(txt, /País Vasco/);
  assert.match(pagina.url(), /\?especie=lubina&tab=captura/);
  await pagina.waitForFunction(() => [...document.querySelectorAll(".tarjeta img.foto")].every((i) => i.complete && i.naturalWidth > 0));
  await captura(pagina, "03-especie-capturas.png");
  await pagina.click('.chip-zona[data-zona=""]');
  await pagina.waitForFunction(() => document.querySelector('.chip-zona[data-zona=""]')?.getAttribute("aria-pressed") === "true");
  assert.equal(registro.zonasPedidas.at(-1), null);
  assert.equal(await pagina.locator(".tarjeta").count(), 4);

  await pagina.click("#tab-pregunta");
  await pagina.waitForSelector(".form-texto textarea");
  assert.equal(await pagina.locator(".chip-zona").count(), 0, "las preguntas son globales");
  assert.equal(registro.zonasPedidas.at(-1), null);
  assert.equal(await pagina.locator(".tarjeta.texto-solo").count(), 2);
  await pagina.click("[data-responder]");
  await pagina.waitForSelector(".respuestas .tarjeta");
  await captura(pagina, "03b-especie-preguntas.png");
  await pagina.click("#tab-consejo");
  await pagina.waitForSelector(".tarjeta.texto-solo");
  await captura(pagina, "03c-especie-cebos-consejos.png");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: publicar una captura del diario → condiciones obligatorias → formulario → /comunidad-publicar con foto sin EXIF", async () => {
  const { ctx, registro } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector(".caja-especie");
  await pagina.click("#btnPublicar");
  await pagina.waitForSelector(".cvc-lista button");
  await pagina.click(".cvc-lista button >> nth=0");
  await pagina.waitForSelector("#cvcAcepto");
  assert.equal(await pagina.isChecked("#cvcAcepto"), false);
  assert.equal(await pagina.isChecked("#cvcUbicacion"), false, "la de la ubicación es opcional y empieza sin marcar");
  assert.equal(await pagina.getAttribute(".cvc-casilla.obligatoria a", "href"), "/comunidad-condiciones");
  await pagina.click(".cvc-si");
  assert.match(await pagina.textContent(".cvc-estado"), /tienes que aceptar las condiciones/);
  await pagina.check("#cvcAcepto");
  await pagina.check("#cvcUbicacion");
  await captura(pagina, "05-casillas-consentimiento.png");
  await pagina.click(".cvc-si");
  await pagina.waitForSelector("#cvcComentario");
  assert.deepEqual(registro.consentimientos, [{ p_version: "2026-12-23", p_guardar_ubicacion: true }]);
  assert.match(await pagina.textContent(".cvc-ubic"), /solo la zona: País Vasco/);
  await pagina.fill("#cvcComentario", "Entró con la marea subiendo, en la espuma.");
  await pagina.waitForFunction(() => document.querySelector(".cvc-foto img")?.naturalWidth > 0);
  await captura(pagina, "04-formulario-subida.png");
  await pagina.click(".cvc-si");
  await pagina.waitForFunction(() => /Enviado/.test(document.querySelector(".cvc h2")?.textContent || ""));
  assert.equal(registro.publicar.length, 1);
  const p = registro.publicar[0];
  assert.equal(p.tipo, "captura");
  assert.equal(p.captura_id, CAPTURAS_DIARIO[0].id);
  assert.equal(p.especie_id, "lubina");
  assert.match(p.foto_path, new RegExp(`^${USUARIO.id}/${CAPTURAS_DIARIO[0].id}-\\d+\\.jpg$`));
  assert.equal(p.guardar_ubicacion, true);
  assert.equal(p.lat, 43.41);
  assert.equal(registro.subidas.length, 1);
  // supabase-js manda el Blob en un multipart: se busca el JPEG dentro.
  const subida = registro.subidas[0].cuerpo;
  assert.ok(subida.indexOf(Buffer.from([0xff, 0xd8, 0xff])) >= 0, "JPEG");
  assert.equal(subida.includes(Buffer.from("Exif\0\0")), false, "sin EXIF");
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: talla por debajo de la mínima → «Devuélvelo al agua 🐟» y no se sube nada", async () => {
  const { ctx, registro } = await contexto({ consentimiento: { version: "2026-12-23", guardar_ubicacion: false } });
  const { pagina, errores } = await abrir(ctx, "/comunidad");
  await pagina.waitForSelector(".caja-especie");
  await pagina.click("#btnPublicar");
  await pagina.waitForSelector(".cvc-lista button");
  await pagina.click(".cvc-lista button >> nth=1");
  await pagina.waitForSelector(".cvc-devuelve .pez");
  assert.match(await pagina.textContent(".cvc h2"), /Devuélvelo al agua 🐟/);
  assert.match(await pagina.textContent(".cvc-devuelve p"), /Mide 33 cm y la talla mínima aquí es 42 cm/);
  await captura(pagina, "07-devuelvelo-al-agua.png");
  assert.equal(registro.subidas.length, 0);
  assert.equal(registro.publicar.length, 0);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("canvas: la foto recodificada pierde el EXIF con el GPS", async () => {
  const { ctx } = await contexto();
  const { pagina } = await abrir(ctx, "/comunidad");
  await pagina.waitForFunction(() => typeof window.cvRecodificarSinExif === "function");
  const conExif = Buffer.from(conGps(readFileSync(join(RAIZ, "assets/formacion/nudo-pala.jpg")), 43.3456, -2.9876)).toString("base64");
  const r = await pagina.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const { leerGpsExif, tieneExif } = await import("/assets/js/comunidad-logica.js");
    const antes = leerGpsExif(bytes.buffer);
    const limpia = new Uint8Array(await (await window.cvRecodificarSinExif(new Blob([bytes], { type: "image/jpeg" }))).arrayBuffer());
    return { antes, despues: leerGpsExif(limpia.buffer), exif: tieneExif(limpia.buffer), jpeg: limpia[0] === 0xff && limpia[1] === 0xd8 };
  }, conExif);
  assert.deepEqual(r.antes, { lat: 43.3456, lon: -2.9876 });
  assert.equal(r.despues, null);
  assert.equal(r.exif, false);
  assert.equal(r.jpeg, true);
  await ctx.close();
});

test("el globo «+7» sale en la pestaña desde las demás páginas", async () => {
  const { ctx } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/grupos");
  await pagina.waitForSelector(".tabs-nav [data-globo-comunidad]:not([hidden])");
  assert.equal((await pagina.textContent(".tabs-nav [data-globo-comunidad]")).trim(), "+7");
  await pagina.waitForFunction(() => !document.getElementById("comprobandoAcceso"), null, { timeout: 8000 });
  await captura(pagina, "01-pestana-comunidad-globo.png", { clip: { x: 0, y: 844 - 150, width: 390, height: 150 } });
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("condiciones y email de moderación (capturas)", async () => {
  const { ctx } = await contexto();
  const { pagina, errores } = await abrir(ctx, "/comunidad-condiciones");
  await pagina.waitForSelector("#ubicacion");
  assert.match(await pagina.textContent("h1"), /Condiciones de la comunidad/);
  await captura(pagina, "06-documento-condiciones.png");
  await pagina.evaluate(() => document.getElementById("ubicacion").scrollIntoView());
  await captura(pagina, "06b-documento-condiciones-ubicacion.png");
  assert.deepEqual(errores, []);
  if (CARPETA) {
    const foto = `data:image/webp;base64,${readFileSync(join(RAIZ, "assets/img/especies/lubina.webp")).toString("base64")}`;
    const m = emailModeracion({
      pub: { tipo: "captura", especie_id: "lubina", texto: "Entró con la marea subiendo, en la espuma.", zona: "pais-vasco" },
      especie: { nombres: { es: "Lubina" } }, captura: { talla_cm: 48, cebo: "gusana", fecha: "2026-12-22" }, fotoUrl: foto,
      enlaces: enlacesModeracion("f1000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-00000000abcd"),
    });
    const p2 = await ctx.newPage();
    await p2.setContent(m.html);
    await captura(p2, "08-email-moderacion.png", { fullPage: true });
  }
  await ctx.close();
});
