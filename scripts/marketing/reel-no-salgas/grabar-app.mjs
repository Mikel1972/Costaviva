// Graba la app de Costaviva (mapa y tabla) en un móvil, con datos reales de hoy.
//
// El código de la app es el del repo; los datos, los de producción: /prevision,
// /meteo/*, /fg/* y el resto de rutas que no son ficheros se piden a
// https://costaviva.org (solo lectura). La sesión es de mentira (como en
// test/navegador/web.mjs) y Supabase se contesta en vacío: así se ve la app con
// Premium sin entrar con una cuenta real y sin escribir nada en producción.
// Las cámaras de terceros se bloquean: no se publican en redes.
//
// node grabar-app.mjs SALIDA_DIR [--prueba]
//   → SALIDA_DIR/mapa/*.jpg y SALIDA_DIR/tabla/*.jpg (fotogramas con su tiempo en
//     frames.json), o con --prueba solo capturas sueltas.
import { createRequire } from "node:module";
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const ORIGEN = "https://costaviva.test";
const PROD = "https://costaviva.org";
const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const CLAVE_SESION = "sb-imncbmizxkorotpeisic-auth-token";
const USUARIO = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "demo@costaviva.test", user_metadata: { idioma: "es" }, app_metadata: {} };
const SPOT = { slug: "bakio", nombre: "Bakio", lat: 43.4285, lon: -2.8105 };
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".geojson": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".ico": "image/x-icon" };
const CAMARAS = /skylinewebcams|youtube|ytimg|meo\.pt|beachcam|geonet|cam-era|niwa|surfline|ipcamlive|kostasystem|detectia|windy|\/webcam\//i;

function jwt() {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "HS256", typ: "JWT" })}.${b({ sub: USUARIO.id, role: "authenticated", exp: 4102444800 })}.firma`;
}
function fichero(ruta) {
  let p = decodeURIComponent(ruta);
  if (p.endsWith("/")) p += "index.html";
  for (const c of [p, `${p}.html`]) {
    const f = join(RAIZ, c);
    if (existsSync(f) && statSync(f).isFile()) return f;
  }
  return null;
}

async function contexto(nav) {
  const ctx = await nav.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "es-ES",
    timezoneId: "Europe/Madrid", // a propósito: el reel es de España y la app enseña la hora del spot
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  });
  const sesion = { access_token: jwt(), refresh_token: "demo", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user: USUARIO };
  await ctx.addInitScript(([k, v, spot]) => {
    try {
      localStorage.setItem(k, v);
      localStorage.setItem("cv-guia-vista", "1");
      localStorage.setItem("cv-vista-inicio", "mapa");
      localStorage.setItem("costaviva.idioma", "es");
      localStorage.setItem("cv-tabla-centro", JSON.stringify({ lat: spot.lat, lon: spot.lon, nombre: spot.nombre, origen: "demo" }));
      localStorage.setItem("cv-bienvenida:" + "00000000-0000-4000-8000-000000000001", "hecha");
      localStorage.setItem("cv_tarjeta_vista_capaMarPanel", "1");
    } catch (e) {}
  }, [CLAVE_SESION, JSON.stringify(sesion), SPOT]);
  await ctx.route("**/*", async (route) => {
    const url = route.request().url();
    if (CAMARAS.test(url)) return route.abort("blockedbyclient");
    if (url.startsWith(ORIGEN)) {
      const u = new URL(url);
      const f = fichero(u.pathname);
      if (f) return route.fulfill({ status: 200, contentType: TIPOS[extname(f)] || "application/octet-stream", body: readFileSync(f) });
      // datos reales de producción (solo GET)
      if (route.request().method() !== "GET") return route.fulfill({ status: 204, body: "" });
      try {
        const r = await route.fetch({ url: PROD + u.pathname + u.search, timeout: 30000 });
        return route.fulfill({ response: r });
      } catch (e) {
        return route.fulfill({ status: 502, body: "" });
      }
    }
    if (url.startsWith(SUPABASE)) {
      const { pathname } = new URL(url);
      const json = (body) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(body) });
      if (route.request().method() === "OPTIONS") return json({});
      if (pathname.startsWith("/auth/v1/user")) return json(USUARIO);
      if (pathname === "/rest/v1/rpc/es_admin") return json(false);
      if (pathname.startsWith("/rest/v1/rpc/")) return json(null);
      if (pathname.startsWith("/rest/v1/")) return json([]);
      if (pathname.startsWith("/storage/")) return route.fetch().then((r) => route.fulfill({ response: r })).catch(() => route.abort());
      return json({});
    }
    if (route.request().method() !== "GET") return route.abort("blockedbyclient");
    return route.continue(); // mapas base, CDN, tipografías: públicos
  });
  return ctx;
}

// Graba la pantalla con el screencast de Chromium (fotogramas con su hora).
async function grabar(pagina, carpeta, accion) {
  mkdirSync(carpeta, { recursive: true });
  const cdp = await pagina.context().newCDPSession(pagina);
  const frames = [];
  let n = 0;
  cdp.on("Page.screencastFrame", async (e) => {
    const f = `${String(n++).padStart(5, "0")}.jpg`;
    writeFileSync(join(carpeta, f), Buffer.from(e.data, "base64"));
    frames.push({ f, t: e.metadata.timestamp });
    try { await cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }); } catch (err) {}
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
  const marcas = [];
  const t0 = Date.now() / 1000;
  await accion((nombre) => marcas.push({ nombre, t: Date.now() / 1000 }));
  await pagina.waitForTimeout(400);
  await cdp.send("Page.stopScreencast");
  writeFileSync(join(carpeta, "frames.json"), JSON.stringify({ t0, frames, marcas }, null, 0));
  return frames.length;
}

// Un «dedo»: círculo que aparece donde se toca (se pinta en la propia página).
async function tocar(pagina, x, y) {
  await pagina.evaluate(([x, y]) => {
    const d = document.createElement("div");
    d.style.cssText = `position:fixed;left:${x - 26}px;top:${y - 26}px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.55);border:3px solid rgba(242,174,0,.95);z-index:2147483647;pointer-events:none;transition:transform .45s ease,opacity .45s ease;transform:scale(.6)`;
    document.body.appendChild(d);
    requestAnimationFrame(() => { d.style.transform = "scale(1.15)"; });
    setTimeout(() => { d.style.opacity = "0"; }, 420);
    setTimeout(() => d.remove(), 900);
  }, [x, y]);
  await pagina.waitForTimeout(260);
  await pagina.touchscreen.tap(x, y);
}

async function desplazar(pagina, selector, dx, dy, ms = 1500) {
  await pagina.evaluate(async ([sel, dx, dy, ms]) => {
    const el = sel ? document.querySelector(sel) : document.scrollingElement;
    if (!el) return;
    const x0 = el.scrollLeft, y0 = el.scrollTop, t0 = performance.now();
    await new Promise((ok) => {
      const paso = (now) => {
        const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        el.scrollLeft = x0 + dx * e; el.scrollTop = y0 + dy * e;
        k < 1 ? requestAnimationFrame(paso) : ok();
      };
      requestAnimationFrame(paso);
    });
  }, [selector, dx, dy, ms]);
}

const [sal, modo] = process.argv.slice(2);
const nav = await chromium.launch();
const ctx = await contexto(nav);

// ---- MAPA: elegir un spot y ver su ficha (ola, viento, marea, agua)
{
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.error("[mapa]", e.message));
  await p.goto(`${ORIGEN}/?lat=${SPOT.lat}&lon=${SPOT.lon}`, { waitUntil: "load" });
  await p.waitForTimeout(9000);
  const marcador = async () => p.evaluate((slug) => {
    const cand = [...document.querySelectorAll(".leaflet-marker-icon, .icono-spot")];
    const el = cand.find((e) => (e.title || e.getAttribute("aria-label") || e.textContent || "").toLowerCase().includes(slug))
      || cand.find((e) => (e.className || "").toString().includes(slug));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, n: cand.length };
  }, SPOT.slug);
  const m = await marcador();
  console.log("marcador", JSON.stringify(m));
  if (modo === "--prueba") {
    mkdirSync(sal, { recursive: true });
    await p.screenshot({ path: join(sal, "prueba-mapa.png") });
    if (m) { await p.touchscreen.tap(m.x, m.y); await p.waitForTimeout(5000); await p.screenshot({ path: join(sal, "prueba-ficha.png") }); }
  } else if (m) {
    await grabar(p, join(sal, "mapa"), async (marca) => {
      await p.waitForTimeout(900);
      marca("toque");
      await tocar(p, m.x, m.y);
      await p.waitForTimeout(3200);
      marca("baja");
      await desplazar(p, "#panel", 0, 260, 1400);
      await p.waitForTimeout(1600);
    });
  }
  await p.close();
}

// ---- TABLA: lista de sitios cercanos, entrar en uno y recorrer la tabla de horas
{
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.error("[tabla]", e.message));
  await p.goto(`${ORIGEN}/tabla`, { waitUntil: "load" });
  await p.waitForTimeout(12000);
  const tarjeta = async () => p.evaluate((nombre) => {
    const cand = [...document.querySelectorAll("button, a, li, article, .tarjeta, [data-slug]")];
    const el = cand.find((e) => e.textContent.trim().startsWith(nombre) && e.getBoundingClientRect().height < 260 && e.getBoundingClientRect().height > 30);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 150), y: r.top + r.height / 2 };
  }, SPOT.nombre);
  const c = await tarjeta();
  console.log("tarjeta", JSON.stringify(c));
  if (modo === "--prueba") {
    await p.screenshot({ path: join(sal, "prueba-tabla.png") });
    if (c) { await p.touchscreen.tap(c.x, c.y); await p.waitForTimeout(8000); await p.screenshot({ path: join(sal, "prueba-detalle.png") }); }
  } else if (c) {
    await grabar(p, join(sal, "tabla"), async (marca) => {
      await p.waitForTimeout(700);
      marca("toque");
      await tocar(p, c.x, c.y);
      await p.waitForTimeout(6500);
      marca("tabla");
      const sel = await p.evaluate(() => {
        const t = document.querySelector("table.horas");
        let e = t; while (e && e !== document.body) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth) { e.id = e.id || "scrollHoras"; return "#" + e.id; } e = e.parentElement; }
        return null;
      });
      console.log("scroll", sel);
      if (sel) await p.evaluate((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: "start" }); }, sel);
      await p.waitForTimeout(700);
      if (sel) await desplazar(p, sel, 1400, 0, 3800);
      await p.waitForTimeout(900);
    });
  }
  await p.close();
}
await nav.close();
