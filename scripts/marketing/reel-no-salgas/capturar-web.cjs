// Captura real de costaviva.org en un iPhone 13 (sin datos inventados): la página
// pública de un spot y dónde está cada bloque, para el reel «No salgas a ciegas».
// node capturar-web.cjs SALIDA_DIR [slug]
const { chromium, devices } = require("playwright");
const path = require("path");
(async () => {
  const [sal, slug = "bakio"] = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"] });
  const p = await ctx.newPage();
  await p.goto(`https://costaviva.org/spots/${slug}`, { waitUntil: "networkidle", timeout: 60000 });
  await p.waitForTimeout(2000);
  const cajas = await p.evaluate(() => {
    const out = {};
    const buscar = (clave, re) => {
      const h = [...document.querySelectorAll("h1,h2,h3")].find((e) => re.test(e.textContent));
      if (!h) return;
      const caja = h.closest("section,article,div.tarjeta,div") || h;
      const r = caja.getBoundingClientRect(), rh = h.getBoundingClientRect();
      out[clave] = { top: r.top + scrollY, alto: r.height, titulo: rh.top + scrollY, texto: h.textContent.trim() };
    };
    buscar("cabecera", /^Pesca en /);
    buscar("condiciones", /Condiciones de hoy/);
    buscar("mejor_hora", /Mejor hora para pescar/);
    buscar("mareas", /Mareas para pescar/);
    buscar("especies", /Qué se pesca en/);
    return { cajas: out, ancho: innerWidth, alto: document.body.scrollHeight };
  });
  await p.screenshot({ path: path.join(sal, "web-spot.png"), fullPage: true });
  require("fs").writeFileSync(path.join(sal, "web-spot.json"), JSON.stringify({ slug, capturado: new Date().toISOString(), escala: 3, ...cajas }, null, 1));
  console.log(JSON.stringify(cajas));
  await b.close();
})();
