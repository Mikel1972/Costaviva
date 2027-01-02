// test/navegador/tabla.test.mjs — vista de tabla (/tabla, 2026-12-09) en un
// Chromium de verdad, en móvil. /prevision, /meteo/* y la instantánea de
// boyas se contestan con datos INVENTADOS (nada sale hacia producción): la
// lista sale sin sellos de «medido/estimado» y con «📷 cámara en vivo» solo en
// el spot con cámara que funciona, el detalle pinta la tabla de horas con el
// pasado medido y las variables se recuerdan. Cerca de Getxo: solo pueblos de
// mar abierto (nada de la ría de Bilbao) y un punto propio en la ría toma los
// datos del pueblo de costa más cercano. Con CAPTURA_TABLA=<carpeta> guarda
// tabla-lista.png, tabla-getxo.png y tabla-detalle.png (390×844).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { prepararContexto, abrir, ORIGEN, RAIZ } from "./web.mjs";
import { revisarAccesibilidad, avisarContraste } from "./accesibilidad.mjs";
import { AGUA_CAMARAS_VISIBLE } from "../../assets/js/agua-camaras.js";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const MOVIL = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const ZONA = "Europe/Madrid";

const SPOTS = [
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103, zona: ZONA, zonaOleaje: { parametros: { centro: 330, semiancho: 40, coefAbierto: 0.8, coefAbrigado: 0.4 } } },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989, zona: ZONA },
  { slug: "getxo", nombre: "Getxo", lat: 43.3443, lon: -3.0128, zona: ZONA },
];
// Estado de las cámaras (/prevision `camaras`, tabla camara_estado): Bakio y
// Getxo con señal, comprobadas ahora; Mundaka sin señal (la propia y el
// enlace a Surfline, caído de verdad: así sigue siendo el sitio sin cámara).
const camaras = () => {
  const ahora = new Date().toISOString();
  return { bakio: { sinSenal: false, motivo: "ok", comprobadoEn: ahora }, getxo: { sinSenal: false, motivo: "ok", comprobadoEn: ahora }, mundaka: { sinSenal: true, motivo: "http_404", comprobadoEn: ahora }, "ext-surfline-mundaka": { sinSenal: true, motivo: "http_404", comprobadoEn: ahora } };
};
const etiqueta = (ms) => new Date(ms).toLocaleString("sv-SE", { timeZone: ZONA }).replace(" ", "T").slice(0, 13) + ":00";

// Serie horaria inventada en hora local, de hace 5 días a dentro de 8.
function meteo(url) {
  const u = new URL(url);
  const vars = (u.searchParams.get("hourly") || "").split(",");
  const lat = Number(u.searchParams.get("latitude"));
  const time = [];
  const t0 = Math.floor(Date.now() / 3600e3) * 3600e3 - 5 * 864e5;
  for (let h = 0; h < 24 * 13; h++) time.push(etiqueta(t0 + h * 3600e3));
  const s = (i, p, a = 1, f = 0) => Math.sin((2 * Math.PI * (i + f)) / p) * a;
  const gen = {
    wave_height: (i) => +(1.1 + s(i, 40, 0.6) + (lat - 43.4) * 2).toFixed(2), wave_direction: (i) => 315 + s(i, 30, 20), wave_period: (i) => +(9 + s(i, 50, 2)).toFixed(1),
    swell_wave_height: (i) => +(0.8 + s(i, 60, 0.4)).toFixed(2), swell_wave_period: () => 11, swell_wave_direction: () => 310,
    sea_surface_temperature: (i) => +(14.6 + s(i, 24, 0.2)).toFixed(1), sea_level_height_msl: (i) => +(1.6 * s(i, 12.42)).toFixed(2),
    ocean_current_velocity: (i) => +(0.8 + s(i, 12.42, 0.5)).toFixed(2), ocean_current_direction: (i) => 90 + s(i, 12.42, 80),
    windspeed_10m: (i) => +(12 + s(i, 36, 9) + s(i, 24, 4)).toFixed(1), winddirection_10m: (i) => 200 + s(i, 48, 60), wind_gusts_10m: (i) => +(22 + s(i, 36, 14)).toFixed(1),
    pressure_msl: (i) => +(1016 + s(i, 90, 6)).toFixed(1), precipitation: (i) => (s(i, 70) > 0.8 ? 0.6 : 0), cloudcover: (i) => Math.round(50 + s(i, 30, 45)), temperature_2m: (i) => +(12 + s(i, 24, 3, -6)).toFixed(1),
  };
  const hourly = { time };
  for (const v of vars) hourly[v] = time.map((_, i) => (gen[v] ? gen[v](i) : null));
  return { hourly, fuentes_datos: ["metno", "ecmwf", "copernicus"] };
}

function boyas() {
  const serie = [];
  const ahora = Math.floor(Date.now() / 3600e3) * 3600e3;
  for (let h = 5; h >= 1; h--) serie.push({ hora: new Date(ahora - h * 3600e3).toISOString().replace(".000", ""), hs: +(1.3 + h * 0.05).toFixed(2), dir: 320, tp: 10.2, temp: 14.8 });
  return { "Bilbao-coast-buoy": { id: "Bilbao-coast-buoy", nombre: "Bilbao II (costera)", lat: 43.40, lon: -3.0, serie, ultima: serie.at(-1) } };
}

// Capas y datos del agua inventados: clorofila 0,5 mg/m³ en toda la caja,
// climatología de Bakio (media 13,5 °C, p10 12,5, p90 14,5) y agua de 15 °C
// los últimos días (racha por encima del p90: «ola de calor»).
const hoyLocal = () => new Date().toLocaleString("sv-SE", { timeZone: ZONA }).slice(0, 10);
function clorofila() {
  const filas = 20, columnas = 30;
  const b = Math.round(((Math.log10(0.5) + 2) * 254) / 4);
  return { capa: "clorofila", fecha: hoyLocal(), doi: "10.48670/moi-00288", norte: 44, sur: 43, oeste: -3.5, este: -2, paso: 0.05, filas, columnas,
    escala: { tipo: "log10", min: -2, max: 2 }, datos: Buffer.from(new Uint8Array(filas * columnas).fill(b)).toString("base64") };
}
const CLIMA = { region: "es", fuentes: { agua: "copernicus-ibi" }, periodo: [2016, 2025], dois: ["10.48670/moi-00029"], media: Array(366).fill(13.5), p10: Array(366).fill(12.5), p90: Array(366).fill(14.5) };
function aguaMes(mes) { return { mes, fuentes: { agua: "copernicus-ibi" }, dois: ["10.48670/moi-00027"], spots: { bakio: Array(31).fill(15) } }; }

// Simulaciones por variable inventadas (forma de scripts/simulaciones/simular.mjs):
// Bakio con clorofila que sube 0,3 al día, anomalía, frente (ninguno a
// menos de 50 km pasado mañana) y cámara.
function simulacion() {
  const hoy = hoyLocal();
  const dia = (n) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const dias = {};
  for (let n = 0; n <= 9; n++) {
    dias[dia(n)] = {
      anomalia: { valor: 0.6, publicable: false }, racha: { valor: "normal", dias: 0, publicable: false },
      frente: { valor: n === 2 ? null : 12, publicable: false },
      ...(n <= 7 ? { clorofila: { valor: +(0.5 + 0.3 * n).toFixed(2), nivel: "moderada", publicable: false } } : {}),
      ...(n <= 3 ? { claridad: { valor: "turbia", banda: { "muy turbia": 0.2, turbia: 0.6, "no turbia": 0.2 }, publicable: false } } : {}),
    };
  }
  return { v: 1, region: "es", fecha: hoy, etiqueta: "predicción", atribucion: "Generated using E.U. Copernicus Marine Service Information",
    atribucion_extra: [], dois: ["10.48670/moi-00027", "10.48670/moi-00288"], variables: { frente: { max_km: 50 } }, spots: { bakio: { dias } } };
}

async function preparar(ctx, opciones) {
  await prepararContexto(ctx, opciones);
  await ctx.route(`${ORIGEN}/fg/capas/clorofila.json`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(clorofila()) }));
  await ctx.route(`${ORIGEN}/fg/climatologia-agua/bakio.json`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(CLIMA) }));
  await ctx.route(`${ORIGEN}/fg/agua-diaria/es/*.json`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(aguaMes(r.request().url().match(/(\d{4}-\d{2})\.json$/)[1])) }));
  await ctx.route(`${ORIGEN}/fg/simulaciones/es/ultimo.json`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(simulacion()) }));
  await ctx.route(`${ORIGEN}/prevision`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ spots: SPOTS, camaras: camaras(), fuentesDatos: ["metno", "ecmwf", "copernicus"], turbidez: { bakio: { etiqueta: "no turbia", actualizado: hoyLocal(), percentil: 0.1 } } }) }));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }));
  await ctx.route(`${ORIGEN}/fg/boyas/copernicus.json`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(boyas()) }));
}

let navegador;
before(async () => { navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await navegador?.close(); });

test("móvil: /tabla lista sitios cercanos (todos iguales, «📷 cámara en vivo» solo si funciona), abre la tabla de horas y recuerda las variables", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, permissions: ["geolocation"], geolocation: { latitude: 43.41, longitude: -2.75 } });
  await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector(".lugar .nota", { timeout: 30000 });
  await pagina.waitForFunction(() => document.querySelectorAll(".lugar .cargando").length === 0, null, { timeout: 30000 });
  // Sin «medido» ni «estimado» a la vista (Mikel: «pon "cámara en vivo" o
  // nada»): todas las tarjetas iguales; Bakio con su cámara funcionando,
  // Mundaka (sin señal) y los pueblos, sin sello.
  const bakio = pagina.locator('.lugar[data-id="bakio"]');
  assert.equal(await bakio.getAttribute("class"), "lugar");
  assert.equal(await pagina.locator(".lugar.medido, .lugar.estimado, .sello.medido, .sello.estimado, .leyenda-tipos").count(), 0);
  assert.doesNotMatch(await pagina.textContent("#contenido"), /medido|estimado/);
  assert.match(await bakio.locator(".sello.camara").textContent(), /📷 cámara en vivo/);
  assert.equal(await pagina.locator('.lugar[data-id="mundaka"] .sello').count(), 0);
  assert.equal(await pagina.locator(".lugar .sello").count(), await pagina.locator(".lugar .sello.camara").count(), "ningún otro sello en las tarjetas");
  // Cabecera: la marca, sin repetir «Tabla» junto al interruptor.
  assert.equal((await pagina.textContent("header h1")).trim(), "Costaviva");
  assert.match(await bakio.textContent(), /Ahora/);
  assert.match(await bakio.textContent(), /🌊/);
  if (process.env.CAPTURA_TABLA) {
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 });
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-lista.png") });
  }

  // Detalle.
  await bakio.click();
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  const filas = await pagina.locator("#detalleTabla tbody tr").count();
  assert.ok(filas >= 12, `filas: ${filas}`);
  assert.equal(await pagina.locator("#detalleTabla th.ahora").count(), 1);
  // Pasado: celdas con lo que midió la boya (mar abierto) y el resto vacío.
  const medidas = await pagina.locator("#detalleTabla td.pasada.medida").count();
  assert.ok(medidas > 0, "sin celdas medidas en el pasado");
  const vientoPasado = await pagina.evaluate(() => {
    const fila = [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => /^Viento/.test(tr.querySelector("th").textContent));
    return [...fila.querySelectorAll("td.pasada")].map((td) => td.textContent).join("");
  });
  assert.notEqual(vientoPasado, "", "sin medida, el pasado enseña el modelo");
  assert.ok(await pagina.locator("#detalleTabla td.pasada.modelo").count() > 0, "el modelo del pasado, en gris");
  assert.equal(await pagina.locator("#detalleTabla td.menos-fiable").count(), 0);
  // Filas sin ningún dato en este sitio (río): fuera, con la nota debajo.
  // «Sin dato aquí: …» ya no se pinta (2026-12-17); queda en el atributo de la tabla.
  assert.match(await pagina.getAttribute("#detalleTabla table.horas", "data-sin-dato"), /Río/);
  assert.equal(await pagina.locator("#detalleTabla .sin-dato-aqui").count(), 0);
  assert.equal(await pagina.locator("#detalleTabla tbody th", { hasText: /^Río/ }).count(), 0);
  if (process.env.CAPTURA_TABLA) {
    await pagina.evaluate(() => { const c = document.getElementById("detalleTabla"); c.scrollLeft = Math.max(0, document.querySelector("#detalleTabla th.ahora").offsetLeft - 200); });
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-detalle.png") });
    await pagina.evaluate(() => { document.getElementById("detalleTabla").scrollTop = 99999; });
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-detalle-abajo.png") });
  }

  // Filas nuevas (2026-12-09): del día, astronómicas y de la marea.
  const cabeceras = await pagina.locator("#detalleTabla tbody th").allTextContents();
  for (const fila of ["Coeficiente de marea", "Solunar", "Luna", "Clorofila", "Agua vs normal", "Corriente"]) assert.ok(cabeceras.some((x) => x.startsWith(fila)), fila);
  // Lo del día, en la columna de «ahora»: clorofila, agua frente a lo normal y la cámara.
  const ahora = await pagina.evaluate(() => {
    const i = [...document.querySelectorAll("#detalleTabla thead tr.hh th")].findIndex((th) => th.classList.contains("ahora"));
    const fila = (re) => [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => re.test(tr.querySelector("th").textContent));
    const celda = (re) => { const tr = fila(re); if (!tr) return null; const td = tr.children[i]; return { texto: td.textContent, clase: td.className }; };
    return { clorofila: celda(/^Clorofila/), normal: celda(/^Agua vs normal/), camara: celda(/^Agua \(cámara\)/), periodo: celda(/^Periodo/) };
  });
  assert.equal(ahora.clorofila.texto, "0,50");
  assert.match(ahora.clorofila.clase, /\bs2\b/);
  assert.match(ahora.normal.texto, /🔥\+1,5/);
  assert.match(ahora.normal.clase, /\bmalo\b/);
  // «Agua (cámara)», solo con el interruptor de assets/js/agua-camaras.js
  // (apagado el 2027-01-02: la lectura no es fiable), aunque /prevision la traiga.
  if (AGUA_CAMARAS_VISIBLE) assert.match(ahora.camara.texto, /más clara/);
  else assert.equal(ahora.camara, null, "con el interruptor apagado no hay fila «Agua (cámara)»");
  assert.match(ahora.periodo.clase, /\bs[123]\b/, "el periodo también lleva color");
  // Color continuo (2026-12-09): desde ahora, cada casilla con color lleva su
  // degradado (sale de los tokens con color-mix); el pasado, liso.
  const fondo = await pagina.evaluate(() => {
    const td = document.querySelector("#detalleTabla td.deg");
    const pasadas = [...document.querySelectorAll("#detalleTabla td.pasada")];
    return { n: document.querySelectorAll("#detalleTabla td.deg").length, imagen: td && getComputedStyle(td).backgroundImage, t: td?.style.getPropertyValue("--t"), pasadaDeg: pasadas.filter((x) => x.classList.contains("deg")).length };
  });
  assert.ok(fondo.n > 50, `casillas con degradado: ${fondo.n}`);
  assert.match(fondo.imagen, /^linear-gradient\(/);
  assert.match(fondo.t, /^(0|1|0\.\d+)$/);
  assert.equal(fondo.pasadaDeg, 0, "el pasado no se funde");
  // Frente: sin ninguno cerca, «—» con la explicación en el título.
  const sinFrente = await pagina.evaluate(() => {
    const fila = [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => /^Frente/.test(tr.querySelector("th").textContent));
    const tds = [...fila.querySelectorAll("td")];
    const td = tds.find((x) => x.title.startsWith("ninguno"));
    return { visible: td?.querySelector('[aria-hidden="true"]')?.textContent, titulo: td?.title, largo: tds.filter((x) => { const c = x.cloneNode(true); c.querySelectorAll(".solo-lector").forEach((y) => y.remove()); return /ninguno a/.test(c.textContent); }).length };
  });
  assert.equal(sinFrente.visible, "—");
  assert.match(sinFrente.titulo, /^ninguno a 50 km/);
  assert.equal(sinFrente.largo, 0, "el texto largo ya no se ve en la fila");
  // «ℹ️ Qué significan los colores».
  await pagina.click("#btnColores");
  assert.match(await pagina.textContent("#listaColores"), /Escala Douglas|marejadilla/);
  await pagina.click("#btnColoresListo");

  // Variables: quitar «Presión» y que se recuerde.
  await pagina.click("#btnCerrarDetalle");
  await pagina.click("#btnVariables");
  await pagina.locator('[data-var="presion"]').uncheck();
  await pagina.click("#btnVariablesListo");
  const guardado = await pagina.evaluate(() => JSON.parse(localStorage.getItem("cv-tabla-variables")));
  assert.equal(guardado.presion, false);
  await bakio.click();
  await pagina.waitForSelector("#detalleTabla table.horas");
  assert.equal(await pagina.locator("#detalleTabla tbody th", { hasText: "Presión" }).count(), 0);

  // Añadir punto: sin posición no se puede guardar; con «Estoy aquí», sí.
  await pagina.click("#btnCerrarDetalle");
  await pagina.click("#btnAnadir");
  assert.equal(await pagina.locator("#btnGuardarPunto").isDisabled(), true);
  await pagina.click("#btnAquiGps");
  await pagina.waitForFunction(() => !document.getElementById("btnGuardarPunto").disabled);
  assert.match(await pagina.textContent("#puntoElegido"), /43,41/);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("ordenador 1280×800: la tabla de horas se mueve a la derecha sin bajar hasta su pie (‹ ›, barra pegada y rueda)", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", viewport: { width: 1280, height: 800 }, permissions: ["geolocation"], geolocation: { latitude: 43.41, longitude: -2.75 } });
  await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector('.lugar[data-id="bakio"]', { timeout: 30000 });
  await pagina.click('.lugar[data-id="bakio"]');
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  // La hoja, con la tabla arriba del todo (como Mikel al empezar a leerla).
  await pagina.evaluate(() => { const v = document.getElementById("hojaScroll"); v.scrollTop += document.getElementById("detalleTabla").getBoundingClientRect().top - v.getBoundingClientRect().top; });
  await pagina.waitForSelector("#desplazaTabla.a-la-vista", { timeout: 5000 });
  const medidas = await pagina.evaluate(() => {
    const r = (id) => document.getElementById(id).getBoundingClientRect();
    const c = document.getElementById("detalleTabla");
    return { fila: r("desplazaTabla"), caja: r("detalleTabla"), ancho: c.scrollWidth, visible: c.clientWidth, vis: getComputedStyle(document.getElementById("desplazaTabla")).visibility };
  });
  assert.ok(medidas.ancho > medidas.visible, "la tabla desborda a lo ancho");
  assert.equal(medidas.vis, "visible");
  assert.ok(medidas.fila.top >= 0 && medidas.fila.bottom <= 800, `la fila se ve en la pantalla: ${JSON.stringify(medidas.fila)}`);
  assert.ok(medidas.caja.bottom > medidas.fila.top, "el pie de la tabla (su barra nativa) queda debajo: sin la fila no se llegaba");
  const x = () => pagina.evaluate(() => document.getElementById("detalleTabla").scrollLeft);
  const pulgarX = () => pagina.evaluate(() => document.querySelector("#desplazaTabla .pulgar").getBoundingClientRect().left);
  // › mueve la tabla a la derecha y el pulgar la sigue.
  const x0 = await x(), p0 = await pulgarX();
  const pulgar = await pagina.locator("#desplazaTabla .pulgar").boundingBox();
  assert.ok(pulgar.width >= 32 && pulgar.height >= 10 && pulgar.y + pulgar.height <= 800, `pulgar visible: ${JSON.stringify(pulgar)}`);
  await pagina.click('#desplazaTabla [data-salto="1"]');
  await pagina.waitForFunction((a) => document.getElementById("detalleTabla").scrollLeft > a + 20, x0, { timeout: 5000 });
  await pagina.waitForTimeout(600);
  assert.ok(await pulgarX() > p0, "el pulgar sigue a la tabla");
  // Arrastrar el pulgar con el ratón mueve la tabla.
  const x1 = await x();
  const b = await pagina.locator("#desplazaTabla .pulgar").boundingBox();
  await pagina.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await pagina.mouse.down();
  await pagina.mouse.move(b.x + b.width / 2 + 120, b.y + b.height / 2, { steps: 5 });
  await pagina.mouse.up();
  await pagina.waitForFunction((a) => document.getElementById("detalleTabla").scrollLeft > a + 50, x1, { timeout: 5000 });
  // La rueda sobre la fila también; y ‹ vuelve.
  const x2 = await x();
  await pagina.hover("#desplazaTabla .pista");
  await pagina.mouse.wheel(0, 300);
  await pagina.waitForFunction((a) => document.getElementById("detalleTabla").scrollLeft > a + 50, x2, { timeout: 5000 });
  if (process.env.CAPTURA_TABLA) await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-escritorio-desplaza.png") });
  const x3 = await x();
  await pagina.click('#desplazaTabla [data-salto="-1"]');
  await pagina.waitForFunction((a) => document.getElementById("detalleTabla").scrollLeft < a - 20, x3, { timeout: 5000 });
  // Con la hoja arriba del todo y la tabla aún por debajo, la fila no se ve.
  await pagina.evaluate(() => { document.querySelector("#detalleFicha details[data-bloque='especies']")?.setAttribute("open", ""); document.getElementById("hojaScroll").scrollTop = 0; });
  await pagina.waitForTimeout(200);
  const arriba = await pagina.evaluate(() => {
    const c = document.getElementById("detalleTabla").getBoundingClientRect(), v = document.getElementById("hojaScroll").getBoundingClientRect();
    return { fuera: c.top > v.bottom - 8, vis: getComputedStyle(document.getElementById("desplazaTabla")).visibility };
  });
  if (arriba.fuera) assert.equal(arriba.vis, "hidden");
  assert.deepEqual(errores.filter((e) => !/Failed to fetch|NetworkError|Load failed/.test(e)), []);
  await ctx.close();
});

test("móvil: cerca de Getxo solo pueblos de mar abierto; un punto propio en la ría de Bilbao toma los datos del pueblo de costa", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, permissions: ["geolocation"], geolocation: { latitude: 43.335, longitude: -3.01 } });
  await preparar(ctx);
  const propios = [
    { id: "p-ria", user_id: "00000000-0000-4000-8000-000000000001", nombre: "Ría (Barakaldo)", tipo: "costa", lat: 43.300, lon: -2.990, publica: false },
    { id: "p-armintza", user_id: "00000000-0000-4000-8000-000000000001", nombre: "Frente a Armintza", tipo: "embarcacion", lat: 43.445, lon: -2.90, publica: false },
  ];
  const pedidas = [];
  await ctx.route(`${SUPABASE}/rest/v1/spots_usuario*`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(r.request().method() === "OPTIONS" ? {} : propios) }));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => { const u = new URL(r.request().url()); pedidas.push([+u.searchParams.get("latitude"), +u.searchParams.get("longitude")]); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }); });
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector('.lugar[data-id="p-ria"] .datos-de', { timeout: 30000 });
  await pagina.waitForFunction(() => document.querySelectorAll(".lugar .cargando").length === 0, null, { timeout: 30000 });
  const nombres = await pagina.locator(".lugar .nombre").allTextContents();
  for (const n of ["Barakaldo", "Sestao", "Asua", "Astrabudua", "Erandio", "Galindo-Salcedillo", "Arriaga", "Leioa", "Bilbao"]) assert.ok(!nombres.some((x) => x === n), `${n} no es pueblo de costa`);
  assert.ok(nombres.some((x) => /Santurtzi|Zierbena|Sopela/.test(x)), nombres.join(", "));
  assert.match(await pagina.locator('.lugar[data-id="getxo"] .sello.camara').textContent(), /cámara en vivo/);
  // El punto de la ría: datos del spot de Getxo (el sitio de costa más cercano), y
  // se piden ahí, no en la ría.
  assert.match(await pagina.textContent('.lugar[data-id="p-ria"] .datos-de'), /^datos de Getxo \(a 5,3 km\)$/);
  assert.equal(await pagina.locator('.lugar[data-id="p-armintza"] .datos-de').count(), 0, "frente a Armintza: sus propios datos");
  assert.ok(!pedidas.some(([la, lo]) => Math.abs(la - 43.3) < 0.001 && Math.abs(lo + 2.99) < 0.001), "nada pedido en la ría");
  assert.ok(pedidas.some(([la, lo]) => Math.abs(la - 43.445) < 0.001 && Math.abs(lo + 2.9) < 0.001), "Armintza en su sitio");
  if (process.env.CAPTURA_TABLA) {
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 });
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-getxo.png") });
  }
  // Detalle y buscador también lo dicen.
  await pagina.click('.lugar[data-id="p-ria"]');
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  assert.match(await pagina.textContent("#detalleSello"), /datos de Getxo/);
  assert.match(await pagina.textContent("#detalleInfo"), /no está en mar abierto/);
  await pagina.click("#btnCerrarDetalle");
  await pagina.getByLabel("Buscar un spot, pueblo o punto").fill("barakaldo");
  await pagina.waitForSelector("#resultadosBusqueda .resultado");
  assert.match(await pagina.textContent("#resultadosBusqueda"), /datos de Getxo/);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: días siguientes con la predicción (clorofila…) y ⓘ en cada fila (toque, Escape, teclado)", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, permissions: ["geolocation"], geolocation: { latitude: 43.41, longitude: -2.75 } });
  await preparar(ctx);
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector('.lugar[data-id="bakio"] .nota', { timeout: 30000 });
  await pagina.click('.lugar[data-id="bakio"]');
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  // Clorofila: hoy, la del satélite (0,50); mañana y después, la predicción (0,80, 1,1…).
  const cloro = await pagina.evaluate(() => {
    const ths = [...document.querySelectorAll("#detalleTabla thead tr.hh th")];
    const fila = [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => /^Clorofila/.test(tr.querySelector("th").textContent));
    const tds = [...fila.children].slice(1);
    const iAhora = ths.findIndex((th) => th.classList.contains("ahora")) - 1;
    const iManana = tds.findIndex((td, k) => k > iAhora && td.classList.contains("nuevo-dia"));
    const ultima = tds.at(-1);
    return { ahora: tds[iAhora].textContent, manana: tds[iManana].textContent, mananaTitulo: tds[iManana].title, mananaClase: tds[iManana].className, ultima: ultima.textContent };
  });
  assert.equal(cloro.ahora, "0,50");
  assert.equal(cloro.manana, "0,80");
  assert.match(cloro.mananaTitulo, /Predicción/);
  assert.match(cloro.mananaClase, /\bs2\b/);
  assert.notEqual(cloro.ultima, "", "la predicción llega a los últimos días de la tabla");
  // Frente y cámara también los días siguientes; atribución de lo simulado.
  const filaTexto = (re) => pagina.evaluate((src) => [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => new RegExp(src).test(tr.querySelector("th").textContent)).querySelector("td:last-child").textContent, re);
  assert.match(await filaTexto("^Frente"), /12/);
  assert.match(await pagina.textContent("#atribucionSim"), /Copernicus Marine Service Information/);

  // ⓘ de la fila «Clorofila»: se abre al tocar, se cierra con Escape (la hoja sigue abierta).
  // Que se vea el paso de hoy a mañana (0,50 → 0,80) en la captura.
  await pagina.evaluate(() => {
    const c = document.getElementById("detalleTabla");
    const manana = document.querySelectorAll("#detalleTabla thead tr.hh th.nuevo-dia")[1];
    if (manana) c.scrollLeft = Math.max(0, manana.offsetLeft - 330);
    const fila = [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => /^Clorofila/.test(tr.querySelector("th").textContent));
    c.scrollTop = Math.max(0, fila.offsetTop - 160);
  });
  const info = pagina.locator("#detalleTabla tbody th", { hasText: /^Clorofila/ }).locator("button.info");
  assert.equal(await info.getAttribute("aria-expanded"), "false");
  await info.click();
  await pagina.waitForSelector("#infoPop:not([hidden])");
  assert.match(await pagina.textContent("#infoPop"), /fitoplancton/);
  assert.equal(await info.getAttribute("aria-expanded"), "true");
  assert.equal(await info.getAttribute("aria-describedby"), "infoPop");
  const caja = await pagina.locator("#infoPop").boundingBox();
  assert.ok(caja.x >= 0 && caja.x + caja.width <= 390, "el globo cabe en la pantalla");
  if (process.env.CAPTURA_TABLA) {
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 });
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-info.png") });
  }
  await pagina.keyboard.press("Escape");
  assert.equal(await pagina.locator("#infoPop").isHidden(), true);
  assert.equal(await info.getAttribute("aria-expanded"), "false");
  assert.equal(await pagina.locator("#hojaDetalle").isVisible(), true, "Escape cierra el globo, no la hoja");
  // Tocar fuera lo cierra.
  await pagina.locator("#detalleTabla tbody th", { hasText: /^Frente/ }).locator("button.info").click();
  assert.match(await pagina.textContent("#infoPop"), /aguas distintas/);
  await pagina.click("#detalleInfo");
  assert.equal(await pagina.locator("#infoPop").isHidden(), true);
  // Teclado: Tab hasta una ⓘ la abre.
  await pagina.locator("#detalleTabla tbody th button.info").first().focus();
  await pagina.keyboard.press("Tab");
  await pagina.waitForSelector("#infoPop:not([hidden])");
  await pagina.keyboard.press("Escape");

  // ⚙️ Variables: también con su ⓘ.
  await pagina.click("#btnCerrarDetalle");
  await pagina.click("#btnVariables");
  await pagina.locator('#listaVariables button.info[data-info="tabla.info.solunar"]').click();
  assert.match(await pagina.textContent("#infoPop"), /solunares/);
  assert.equal(await pagina.locator('[data-var="solunar"]').isChecked(), true, "la ⓘ no toca la casilla");
  await pagina.keyboard.press("Escape");
  assert.equal(await pagina.locator("#modalVariables").isVisible(), true);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("móvil: el buscador encuentra sin tildes (pueblos, spots) y abre la tabla de horas sin pedir nada antes", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await preparar(ctx);
  let meteoPedidas = 0;
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => { meteoPedidas++; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }); });
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForFunction(() => document.getElementById("selZona").options.length > 1, null, { timeout: 30000 });
  await pagina.waitForTimeout(500);
  const antes = meteoPedidas;
  await pagina.getByLabel("Buscar un spot, pueblo o punto").fill("santona");
  const primero = pagina.locator("#resultadosBusqueda .resultado").first();
  await primero.waitFor();
  assert.match(await primero.textContent(), /Santoña/);
  assert.match(await primero.textContent(), /pueblo/);
  await pagina.getByLabel("Buscar un spot, pueblo o punto").fill("MUNDAKA");
  await pagina.waitForFunction(() => /Mundaka/.test(document.querySelector("#resultadosBusqueda .resultado")?.textContent || ""));
  assert.equal(meteoPedidas, antes, "buscar no pide nada a la red");
  // Teclado: flecha abajo y Enter abren el resultado.
  await pagina.keyboard.press("ArrowDown");
  await pagina.keyboard.press("Enter");
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  assert.equal(await pagina.textContent("#detalleNombre"), "Mundaka");
  assert.equal(await pagina.locator("#btnFavorito").isVisible(), true);
  if (process.env.CAPTURA_TABLA) {
    await pagina.click("#btnCerrarDetalle");
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 });
    await pagina.getByLabel("Buscar un spot, pueblo o punto").fill("lemoiz");
    await pagina.waitForSelector("#resultadosBusqueda .resultado");
    await pagina.screenshot({ path: join(process.env.CAPTURA_TABLA, "tabla-buscar.png") });
  }
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("en el móvil la app abre primero la tabla; en el ordenador, el mapa; y se recuerda si eliges el mapa", async () => {
  // Móvil sin elección: / -> /tabla, con la píldora «Tabla» en el menú.
  const movil = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await preparar(movil, { vistaInicio: null });
  const { pagina, errores } = await abrir(movil, "/");
  await pagina.waitForURL(/\/tabla$/, { timeout: 15000 });
  assert.equal(await pagina.locator(".tabs-nav a.solo-movil").isVisible(), true);
  assert.equal(await pagina.locator(".tabs-nav a.solo-pc").isVisible(), false);
  // Un enlace al mapa con parámetros abre el mapa.
  await pagina.goto(`${ORIGEN}/?region=nz`);
  await pagina.waitForTimeout(800);
  assert.equal(new URL(pagina.url()).pathname, "/");
  // Elegir el mapa en el interruptor: se recuerda.
  await pagina.goto(`${ORIGEN}/tabla`);
  await pagina.waitForSelector(".vista-switch a[data-vista-inicio=mapa]");
  await pagina.evaluate(() => document.querySelector(".vista-switch a[data-vista-inicio=mapa]").click());
  await pagina.waitForURL((u) => u.pathname === "/", { timeout: 15000 });
  assert.equal(await pagina.evaluate(() => localStorage.getItem("cv-vista-inicio")), "mapa");
  await pagina.goto(`${ORIGEN}/`);
  await pagina.waitForTimeout(800);
  assert.equal(new URL(pagina.url()).pathname, "/", "eligió el mapa: no se le devuelve a la tabla");
  assert.deepEqual(errores.filter((e) => !/Failed to fetch|NetworkError|Load failed/.test(e)), []);
  await movil.close();
  // Ordenador sin elección: el mapa.
  const pc = await navegador.newContext({ locale: "es-ES", viewport: { width: 1280, height: 800 } });
  await preparar(pc, { vistaInicio: null });
  const p2 = await abrir(pc, "/");
  await p2.pagina.waitForTimeout(1000);
  assert.equal(new URL(p2.pagina.url()).pathname, "/");
  assert.equal(await p2.pagina.locator(".tabs-nav a.solo-pc").isVisible(), true);
  assert.equal(await p2.pagina.locator(".tabs-nav a.solo-movil").isVisible(), false);
  await pc.close();
});

// Ficha del sitio encima de la tabla (2026-12-09, Mikel: «en tabla no podemos
// ver ni los sitios, ni las cámaras, ni qué especies pescar o qué no
// pescar»). especies.json con una veda INVENTADA del sargo todo el año en el
// Cantábrico (para que el sello salga cualquier mes) y /webcam/bakio con una
// foto del repo.
function especiesConVeda() {
  const d = JSON.parse(readFileSync(join(RAIZ, "assets/datos/especies.json"), "utf8"));
  const sargo = d.especies.find((e) => e.id === "sargo");
  sargo.presencia.cantabrico = { ...(sargo.presencia.cantabrico || {}), meses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
  sargo.vedas = [...(sargo.vedas || []), { jurisdiccion: "ES", tipo: "veda_recreativa", meses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], regiones: ["cantabrico"], texto: "Veda inventada para la prueba." }];
  return d;
}
async function prepararFicha(ctx) {
  await preparar(ctx);
  const especies = JSON.stringify(especiesConVeda());
  await ctx.route(`${ORIGEN}/assets/datos/especies.json`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: especies }));
  const foto = readFileSync(join(RAIZ, "assets/inicio/orilla-ancha.jpg"));
  await ctx.route(`${ORIGEN}/webcam/**`, (r) => r.fulfill({ status: 200, contentType: "image/jpeg", body: foto }));
}

test("móvil: ficha del sitio encima de la tabla — cámara solo si hay, qué se pesca (veda, talla) y tocar una especie la pone en la tabla", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, permissions: ["geolocation"], geolocation: { latitude: 43.41, longitude: -2.75 } });
  await prepararFicha(ctx);
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector('.lugar[data-id="bakio"] .nota', { timeout: 30000 });

  // Mundaka: sin cámara que funcione → sin bloque de cámara.
  await pagina.click('.lugar[data-id="mundaka"]');
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  await pagina.waitForSelector("#fichaEspecies:not([hidden])");
  assert.equal(await pagina.locator("#fichaCamara").isHidden(), true, "sin cámara en vivo, sin bloque");
  assert.equal(await pagina.getAttribute("#fichaVerMapa", "href"), "/?spot=mundaka&lat=43.4047&lon=-2.6989");
  await pagina.click("#btnCerrarDetalle");

  // Bakio: cámara en vivo (la imagen del proxy, como el mapa).
  await pagina.click('.lugar[data-id="bakio"]');
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  await pagina.waitForSelector("#fichaCamara:not([hidden]) #fichaCamImg");
  assert.match(await pagina.getAttribute("#fichaCamImg", "src"), /^\/webcam\/bakio\?_=\d+$/);
  assert.match(await pagina.getAttribute("#fichaCamImg", "alt"), /Bakio/);
  await pagina.waitForFunction(() => document.getElementById("fichaCamImg").naturalWidth > 0);
  assert.equal(await pagina.getAttribute("#fichaVerMapa", "href"), "/?spot=bakio&lat=43.4297&lon=-2.8103");
  // La ficha va encima de la tabla de horas.
  const [yFicha, yTabla] = await pagina.evaluate(() => [document.getElementById("detalleFicha").getBoundingClientRect().top, document.getElementById("detalleTabla").getBoundingClientRect().top]);
  assert.ok(yFicha < yTabla);

  // Qué se pesca aquí ahora: el sargo con su sello «veda», al final; talla mínima.
  const especies = pagina.locator("#fichaEspeciesLista [data-especie]");
  assert.ok(await especies.count() > 2);
  const sargo = pagina.locator('#fichaEspeciesLista [data-especie="sargo"]');
  assert.match(await sargo.locator(".sello.veda").textContent(), /^veda$/);
  // Puede haber más vedadas según el mes (el abadejo, de enero a abril): todas
  // van detrás de las que se pueden pescar.
  const conVeda = await especies.evaluateAll((l) => l.map((e) => Boolean(e.querySelector(".sello.veda"))));
  assert.ok(conVeda.includes(true) && !conVeda[0], "hay vedadas y no van las primeras");
  assert.ok(conVeda.slice(conVeda.indexOf(true)).every(Boolean), "las vedadas, al final");
  assert.ok(await pagina.locator("#fichaEspeciesLista .talla").count() > 0, "con talla mínima");
  assert.match(await pagina.textContent("#fichaEspeciesResumen"), /Costa · \d+ especies/);
  // ⚠️ Avisos y normas: ola de calor (agua de 15 °C frente a 13,5) y licencia.
  await pagina.waitForSelector("#fichaAvisos:not([hidden])");
  assert.match(await pagina.textContent("#fichaAvisosLista"), /Ola de calor marina/);
  // Licencia (2026-12-17): sello «🪪 Licencia obligatoria» a la vista (y 🪪 en el
  // resumen del bloque); el texto y el enlace, en su ⓘ.
  assert.match(await pagina.textContent("#fichaAvisosLista .sello.licencia"), /Licencia obligatoria/);
  assert.match(await pagina.textContent("#fichaAvisosResumen"), /🪪/);
  await pagina.locator('#fichaAvisosLista button.info[data-info="tabla.ficha.licencia_info"]').click();
  await pagina.waitForSelector("#infoPop:not([hidden])");
  assert.match(await pagina.textContent("#infoPop"), /licencia de pesca/);
  assert.equal(await pagina.getAttribute('#infoPop a[href="/spots/fishing-licence"]', "href"), "/spots/fishing-licence");
  await pagina.keyboard.press("Escape");
  // La ayuda de las especies y «Tallas y vedas oficiales», en su ⓘ.
  assert.doesNotMatch(await pagina.locator("#fichaEspecies").innerText(), /Toca una especie|Tallas y vedas oficiales/);
  assert.equal(await pagina.locator('#fichaEspeciesNota button.info[data-info="tabla.ficha.ayuda"]').count(), 1);
  // «Hoy no hay boya, cámara ni radar…» ya no sale.
  assert.doesNotMatch(await pagina.locator("#hojaDetalle").innerText(), /Hoy no hay boya/);

  const a11y = await revisarAccesibilidad(pagina);
  assert.deepEqual(a11y.rojo, [], "accesibilidad de la ficha");
  avisarContraste("/tabla (ficha)", a11y.avisos);
  if (process.env.CAPTURA_FICHA) {
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 10000 });
    await pagina.screenshot({ path: process.env.CAPTURA_FICHA });
    await pagina.evaluate(() => document.getElementById("fichaAvisos").scrollIntoView({ block: "center" }));
    await pagina.screenshot({ path: process.env.CAPTURA_FICHA.replace(/\.png$/, "-avisos.png") });
    await pagina.evaluate(() => { document.getElementById("hojaScroll").scrollTop = 0; });
  }

  // Tocar una especie = elegirla en el selector: la fila del índice la usa.
  const filaIndice = () => pagina.evaluate(() => {
    const fila = [...document.querySelectorAll("#detalleTabla tbody tr")].find((tr) => tr.querySelector(".nota, td[title]") && /^Índice/.test(tr.querySelector("th").textContent));
    return [...fila.querySelectorAll("td")].map((td) => `${td.title}|${td.textContent}`).join(";");
  });
  const antes = await filaIndice();
  const primera = especies.first();
  const idPrimera = await primera.getAttribute("data-especie");
  await primera.click();
  assert.equal(await pagina.inputValue("#selEspecie"), idPrimera);
  assert.equal(await primera.getAttribute("aria-pressed"), "true");
  const despues = await filaIndice();
  assert.notEqual(despues, antes, "la fila del índice cambia con la especie");
  // La vedada: el índice dice «veda».
  await sargo.click();
  assert.equal(await pagina.inputValue("#selEspecie"), "sargo");
  assert.match(await filaIndice(), /veda/);
  // Otra vez: todas.
  await sargo.click();
  assert.equal(await pagina.inputValue("#selEspecie"), "");
  assert.equal(await sargo.getAttribute("aria-pressed"), "false");

  // Bloques plegables: cerrar «cámara» se recuerda al volver a abrir.
  await pagina.locator("#fichaCamara > summary").click();
  await pagina.waitForFunction(() => JSON.parse(localStorage.getItem("cv-tabla-ficha") || "{}").camara === false);
  await pagina.click("#btnCerrarDetalle");
  await pagina.click('.lugar[data-id="bakio"]');
  await pagina.waitForSelector("#fichaCamara:not([hidden])");
  assert.equal(await pagina.evaluate(() => document.getElementById("fichaCamara").open), false);
  assert.equal(await pagina.evaluate(() => document.getElementById("fichaEspecies").open), true);
  // Tocar la cámara la amplía; Escape cierra el visor y no la hoja.
  await pagina.locator("#fichaCamara > summary").click();
  await pagina.click("#fichaCamaraCuerpo .cam-ampliar");
  await pagina.waitForSelector("#zoomCam.visible #contenidoZoomCam img");
  await pagina.keyboard.press("Escape");
  assert.equal(await pagina.locator("#zoomCam").isVisible(), false);
  assert.equal(await pagina.locator("#hojaDetalle").isVisible(), true);
  assert.deepEqual(errores, []);
  await ctx.close();
});

test("«🗺️ Ver en el mapa» abre el mapa (también en el móvil) centrado en el spot y con su ficha", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL });
  await preparar(ctx, { vistaInicio: null });
  const { pagina, errores } = await abrir(ctx, "/?spot=bakio&lat=43.4297&lon=-2.8103");
  await pagina.waitForTimeout(800);
  assert.equal(new URL(pagina.url()).pathname, "/", "con parámetros no se manda a la tabla");
  await pagina.waitForSelector("#panel.visible", { timeout: 30000 });
  assert.equal((await pagina.textContent("#panelNombre")).trim(), "Bakio");
  // «¿Salgo?» (2026-12-17): arriba, a la vista, sin desbordar a 390 px.
  assert.equal(await pagina.locator("#panelSalgo").isVisible(), true);
  assert.equal(await pagina.locator("#panelSalgo .salgo-baldosa").count(), 4);
  for (const id of ["#salgoOlaVal", "#salgoVientoVal", "#salgoMareaVal", "#salgoAguaVal"]) assert.match(await pagina.textContent(id), /\d|S\/D/, id);
  assert.match(await pagina.textContent("#salgoMar"), /\d+|S\/D/);
  assert.equal(await pagina.locator("#btnHojaPrevision").isVisible(), true);
  assert.equal(await pagina.locator("#panelMasDatos").getAttribute("open"), null, "«Más datos» empieza plegado");
  assert.equal(await pagina.locator("#panelOla").isVisible(), false);
  const anchos = await pagina.evaluate(() => {
    const p = document.getElementById("panel");
    const s = document.getElementById("panelSalgo");
    return [p.scrollWidth, p.clientWidth, Math.max(...[...s.querySelectorAll("*")].map((e) => e.getBoundingClientRect().right))];
  });
  assert.ok(anchos[0] <= anchos[1] && anchos[2] <= 390, `sin desplazamiento lateral: ${anchos}`);
  // «ⓒ Fuentes» (2026-12-17): cerrado, con el texto legal dentro; se abre al tocar.
  assert.equal(await pagina.locator("#panelFuentes").getAttribute("open"), null);
  assert.equal(await pagina.locator("#panelAtribBoyas").isVisible(), false);
  assert.match(await pagina.textContent("#panelFuentes"), /Copernicus Marine Service Information/);
  await pagina.locator("#panelFuentes > summary").scrollIntoViewIfNeeded();
  await pagina.locator("#panelFuentes > summary").click();
  assert.equal(await pagina.locator("#panelAtribBoyas").isVisible(), true, "en España sí van las boyas");
  // Normas plegadas (2026-12-17): «⚖ Normas · Euskadi (n)», cerrado, con el texto legal dentro.
  await pagina.waitForFunction(() => /·/.test(document.getElementById("modNormativaResumen")?.textContent || ""), null, { timeout: 30000 });
  assert.match(await pagina.textContent("#modNormativaResumen"), /^⚖ Normas · Euskadi \(\d+\)$/);
  assert.equal(await pagina.locator("#modNormativaBox").getAttribute("open"), null);
  assert.equal(await pagina.locator("#modNormativa").isVisible(), false);
  assert.match(await pagina.textContent("#modNormativa"), /revisado/);
  await pagina.locator("#modNormativaResumen").scrollIntoViewIfNeeded();
  await pagina.locator("#modNormativaResumen").click();
  assert.equal(await pagina.locator("#modNormativa").isVisible(), true);
  // La nota de reglas ya no se repite al pie de la ventana de actividad (en costa).
  assert.equal(await pagina.locator("#vaNotaReglas").isVisible(), false);
  // ⓘ comunes (info-pop.js, 2026-12-17): cerradas; tocar abre, Escape cierra el globo y no la ficha.
  assert.equal(await pagina.locator("#infoPop").count() === 0 || await pagina.locator("#infoPop").isHidden(), true);
  await pagina.locator("#infoIndicePescaBtn").scrollIntoViewIfNeeded();
  await pagina.locator("#infoIndicePescaBtn").click();
  await pagina.waitForSelector("#infoPop:not([hidden])");
  assert.match(await pagina.textContent("#infoPop"), /especie de temporada que mejor está/);
  assert.equal(await pagina.getAttribute("#infoIndicePescaBtn", "aria-expanded"), "true");
  await pagina.keyboard.press("Escape");
  assert.equal(await pagina.locator("#infoPop").isHidden(), true);
  assert.equal(await pagina.locator("#panel").isVisible(), true, "Escape cierra el globo, no la ficha");
  const coords = pagina.locator('button.info[data-info="mapa.info.coords"]');
  await coords.scrollIntoViewIfNeeded();
  await coords.click();
  assert.match(await pagina.textContent("#infoPop"), /°N/);
  const tam = await coords.evaluate((b) => { const r = getComputedStyle(b, "::after"); return [b.getBoundingClientRect().width + 2 * -parseFloat(r.left), b.getBoundingClientRect().height + 2 * -parseFloat(r.top)]; });
  assert.ok(tam[0] >= 44 && tam[1] >= 44, `zona táctil ${tam}`);
  await pagina.click("#panelNombre");
  assert.equal(await pagina.locator("#infoPop").isHidden(), true, "tocar fuera la cierra");
  // Coordenadas y «Se cambia con 🪨 🚤 🤿» ya no se leen en la ficha.
  assert.doesNotMatch(await pagina.locator("#panel").innerText(), /°N|Se cambia con/);
  await revisarAccesibilidad(pagina, "ficha del mapa con normas y chips plegados");
  // Hoja hora a hora (2026-12-17): «Desliza a la derecha…» en la ⓘ de «Hora a hora» y una ⓘ por fila.
  await pagina.evaluate(() => { document.getElementById("panel").scrollTop = 0; });
  await pagina.click("#btnHojaPrevision");
  await pagina.waitForSelector("#hpTabla tbody th button.info", { timeout: 30000 });
  assert.doesNotMatch(await pagina.locator("#hojaPrevision").innerText(), /Desliza a la derecha/);
  await pagina.click("#hpInfoPie");
  await pagina.waitForSelector("#infoPop:not([hidden])");
  assert.match(await pagina.textContent("#infoPop"), /Desliza a la derecha/);
  await pagina.keyboard.press("Escape");
  assert.equal(await pagina.locator("#infoPop").isHidden(), true);
  assert.equal(await pagina.locator("#hojaPrevision").isVisible(), true, "Escape cierra el globo, no la hoja");
  await pagina.locator("#hpTabla tbody th button.info").first().click();
  assert.match(await pagina.textContent("#infoPop"), /.{30,}/);
  await pagina.keyboard.press("Escape");
  assert.deepEqual(errores.filter((e) => !/Failed to fetch|NetworkError|Load failed/.test(e)), []);
  await ctx.close();
});

test("móvil: las ubicaciones públicas de los demás llegan por ubicaciones_publicas_otros(), sin dueño; las propias, solo las mías", async () => {
  const ctx = await navegador.newContext({ locale: "es-ES", ...MOVIL, permissions: ["geolocation"], geolocation: { latitude: 43.335, longitude: -3.01 } });
  await preparar(ctx);
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  const responder = (r, cuerpo) => r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: JSON.stringify(r.request().method() === "OPTIONS" ? {} : cuerpo) });
  const consultasTabla = [];
  await ctx.route(`${SUPABASE}/rest/v1/spots_usuario*`, (r) => { if (r.request().method() !== "OPTIONS") consultasTabla.push(new URL(r.request().url()).search); return responder(r, [{ id: "p-mio", nombre: "Frente a Armintza", tipo: "embarcacion", lat: 43.445, lon: -2.9, publica: false }]); });
  // Como la devuelve la RPC: sin user_id y con 2 decimales.
  await ctx.route(`${SUPABASE}/rest/v1/rpc/ubicaciones_publicas_otros*`, (r) => responder(r, [{ id: "p-otro", nombre: "Punta Galea", tipo: "costa", pais: "España", ccaa: "País Vasco", lat: 43.37, lon: -3.04 }]));
  await ctx.route(`${SUPABASE}/rest/v1/spots_favoritos*`, (r) => responder(r, [{ id: "f1", spot_slug: null, spot_usuario_id: "p-otro" }]));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(meteo(r.request().url())) }));
  const { pagina, errores } = await abrir(ctx, "/tabla");
  await pagina.waitForSelector('.lugar[data-id="p-otro"]', { timeout: 30000 });
  await pagina.waitForSelector('.lugar[data-id="p-mio"]', { timeout: 30000 });
  assert.ok(consultasTabla.length >= 1 && consultasTabla.every((q) => /user_id=eq\./.test(q)), `la tabla solo se pide con mi user_id (${consultasTabla.join(" | ")})`);
  assert.doesNotMatch(await pagina.textContent('.lugar[data-id="p-otro"]'), /📌/, "la de otro no sale como propia");
  assert.match(await pagina.textContent('.lugar[data-id="p-mio"]'), /📌/);
  await pagina.click('.lugar[data-id="p-otro"]');
  await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 30000 });
  assert.equal(await pagina.locator("#btnBorrarPunto").isVisible(), false, "la de otro no se puede borrar");
  assert.deepEqual(errores, []);
  await ctx.close();
});
