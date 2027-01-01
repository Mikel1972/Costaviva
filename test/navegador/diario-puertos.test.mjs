// Puerto de salida del diario en barco (2026-12-13, Mikel: «cuando le doy a
// puerto de salida no me aparece el menú de puertos. Debiera sugerir los más
// cercanos al GPS del momento.»). En un Chromium de verdad, en móvil, con el
// GPS simulado en Bermeo: el desplegable sale lleno, con los puertos más
// cercanos arriba y su distancia, y guardar manda el puerto («puerto:<id>»)
// con su nombre y sus coordenadas. Con DIARIO_PUERTOS_CAPTURA=<fichero.png>
// deja además una captura del formulario.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium, devices } from "playwright";
import { prepararContexto, abrir } from "./web.mjs";

const BERMEO = { latitude: 43.42, longitude: -2.72 };

test("diario en barco: puertos cercanos al GPS arriba y se guarda el puerto", async () => {
  const navegador = await chromium.launch();
  try {
    const ctx = await navegador.newContext({ ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, geolocation: BERMEO, permissions: ["geolocation"], locale: "es-ES" });
    await prepararContexto(ctx);
    const inserciones = [];
    ctx.on("request", (r) => {
      if (r.method() === "POST" && r.url().includes("/rest/v1/salidas_pesca")) inserciones.push(r.postDataJSON());
    });
    const { pagina, errores } = await abrir(ctx, "/diario");
    await pagina.locator(".dia.hoy").click();
    await pagina.locator("#btnAnadirEntrada").click();
    await pagina.selectOption("#salidaTipo", "embarcacion");
    assert.equal((await pagina.textContent("#etiquetaSalidaSpot")).trim(), "Puerto de salida");

    // Los puertos llegan y, con el GPS, el bloque «Cerca de ti» va arriba.
    const grupo = pagina.locator("#salidaSpot optgroup").first();
    await assert.doesNotReject(grupo.waitFor({ state: "attached", timeout: 15000 }));
    await pagina.waitForFunction(() => document.querySelector("#salidaSpot optgroup")?.label.includes("Cerca de ti"), null, { timeout: 15000 });
    const opciones = await pagina.$$eval("#salidaSpot option", (os) => os.map((o) => ({ v: o.value, t: o.textContent, g: o.parentElement.label || "" })));
    assert.equal(opciones[0].v, "", "«Mi ubicación» sigue la primera");
    const cerca = opciones.filter((o) => o.g.includes("Cerca de ti"));
    assert.ok(cerca.length >= 5 && cerca.length <= 8, `${cerca.length} cercanos`);
    assert.ok(cerca.every((o) => o.v.startsWith("puerto:") && / · [\d,]+ km$/.test(o.t)), JSON.stringify(cerca));
    const kms = cerca.map((o) => Number(o.t.match(/ · ([\d,]+) km$/)[1].replace(",", ".")));
    assert.deepEqual(kms, [...kms].sort((a, b) => a - b), "de más cerca a más lejos");
    assert.ok(kms[0] <= 3, `el primero a ${kms[0]} km`);
    assert.ok(opciones.some((o) => o.g.startsWith("Puertos · ")), "el resto por regiones");
    assert.ok(opciones.length > 300);
    assert.equal(await pagina.isVisible("#notaPuertos"), true);

    await pagina.selectOption("#salidaSpot", cerca[0].v);
    if (process.env.DIARIO_PUERTOS_CAPTURA) {
      await pagina.locator("#salidaTipo").scrollIntoViewIfNeeded();
      await pagina.evaluate(() => window.scrollBy(0, -80));
      await pagina.screenshot({ path: process.env.DIARIO_PUERTOS_CAPTURA });
      // Y la lista abierta (un <select> nativo no sale en la captura: se
      // enseña como lista de 16 filas solo para la foto).
      await pagina.evaluate(() => { const s = document.getElementById("salidaSpot"); s.size = 16; s.style.height = "auto"; });
      await pagina.screenshot({ path: process.env.DIARIO_PUERTOS_CAPTURA.replace(/\.png$/, "-lista.png") });
      await pagina.evaluate(() => { const s = document.getElementById("salidaSpot"); s.size = 0; s.style.height = ""; });
    }

    // Guardar: manda el puerto, su nombre y sus coordenadas (no las del GPS).
    await pagina.locator("#btnGuardarSalida").click();
    await pagina.waitForFunction(() => true);
    const hasta = Date.now() + 40000;
    while (!inserciones.length && Date.now() < hasta) await pagina.waitForTimeout(250);
    assert.equal(inserciones.length >= 1, true, "se intenta guardar la salida");
    const d = Array.isArray(inserciones[0]) ? inserciones[0][0] : inserciones[0];
    assert.equal(d.spot_slug, cerca[0].v);
    assert.equal(d.spot_nombre, cerca[0].t.replace(/ · [\d,]+ km$/, ""));
    assert.equal(d.tipo_salida, "embarcacion");
    assert.ok(Math.abs(d.lat - BERMEO.latitude) < 0.05 && Math.abs(d.lon - BERMEO.longitude) < 0.05, `${d.lat},${d.lon}`);
    assert.deepEqual(errores, []);
  } finally {
    await navegador.close();
  }
});
