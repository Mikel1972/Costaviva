// scripts/marketing/reel-tabla-captura.mjs — fotogramas de la /tabla DE
// VERDAD para el reel «¿Mapa o tabla?» (reel-tabla.mjs).
//
// Abre tabla.html con su código real (assets/js/tabla*.js, tokens.css…) en un
// Chromium de móvil, servida por test/navegador/web.mjs (origen falso
// https://costaviva.test, sesión de mentira, Supabase contestado en vacío,
// nada hacia producción) y con los datos inventados de reel-tabla-datos.mjs.
// Abre el spot del reel y, mientras la tabla se desplaza por las horas
// (scrollLeft de verdad, la columna de las filas pegada como en el móvil),
// guarda un PNG por fotograma. También mide dónde quedan las filas clave
// (índice, ola, viento, agua) para que la plantilla las resalte.
//
// Las librerías de las CDN (supabase-js de esm.sh) se cargan como en las
// pruebas del navegador: en Actions, de la red; en local, con
// NAVEGADOR_CDN_CACHE=<carpeta> (curl por el proxy la primera vez).
import { join } from "node:path";
import { prepararContexto, abrir, ORIGEN } from "../../test/navegador/web.mjs";
import { serieMeteo, prevision, capaClorofila, simulacion } from "./reel-tabla-datos.mjs";

const SUPABASE = "https://imncbmizxkorotpeisic.supabase.co";
const BUCKET = `${SUPABASE}/storage/v1/object/public/fuentes-gratuitas`;
export const MOVIL = { width: 390, height: 900 };
export const ESCALA = 3; // 1170 × 2532 px por captura
const LOCALE = { es: "es-ES", en: "en-NZ", pt: "pt-PT" };
// Filas que el reel resalta, por el principio de su cabecera (los textos de
// la tabla en cada idioma, tabla.fila.* de assets/i18n).
export const FILAS_CLAVE = ["indice", "ola", "viento", "tempAgua"];
// Filas encendidas en el reel (⚙️ Variables de la app, cv-tabla-variables):
// las que se entienden de un vistazo. Las demás se apagan como lo haría
// cualquiera en el panel; nada se pinta a mano.
export const FILAS_REEL = ["indice", "ola", "periodo", "fondo", "viento", "rachas", "tempAgua", "marea", "clorofila"];

const json = (r, body) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(body) });

async function preparar(ctx, spot, ahora) {
  await prepararContexto(ctx);
  await ctx.route(`${BUCKET}/capas/**`, (r) => (/clorofila\.json$/.test(r.request().url()) ? json(r, capaClorofila(spot, { ahora })) : r.fulfill({ status: 404, body: "{}" })));
  await ctx.route(`${BUCKET}/simulaciones/**`, (r) => json(r, simulacion(spot, { ahora })));
  await ctx.route(/^https:\/\/costaviva\.test\/prevision(\?.*)?$/, (r) => json(r, prevision(spot, { ahora })));
  await ctx.route(`${ORIGEN}/meteo/**`, (r) => json(r, serieMeteo(r.request().url(), { ahora, zona: spot.zona })));
}

// cuadros: [{ archivo, scroll }] por fotograma (scroll en px CSS desde la
// columna de «ahora» − 4 h). Devuelve las medidas para la plantilla.
export async function capturarTabla({ navegador, idioma, spot, dir, cuadros, ahora = Date.now() }) {
  const ctx = await navegador.newContext({
    locale: LOCALE[idioma], viewport: MOVIL, deviceScaleFactor: ESCALA, isMobile: true, hasTouch: true,
    permissions: ["geolocation"], geolocation: { latitude: spot.lat, longitude: spot.lon }, timezoneId: spot.zona,
  });
  const { VARIABLES } = await import("../../assets/js/tabla.js");
  const vars = Object.fromEntries(VARIABLES.map((v) => [v.id, FILAS_REEL.includes(v.id)]));
  await ctx.addInitScript(([i, v]) => { try { localStorage.setItem("costaviva.idioma", i); localStorage.setItem("cv-tabla-variables", v); } catch (e) {} }, [idioma, JSON.stringify(vars)]);
  await preparar(ctx, spot, ahora);
  try {
    const { pagina, errores } = await abrir(ctx, "/tabla");
    const tarjeta = pagina.locator(`.lugar[data-id="${spot.slug}"]`);
    await tarjeta.waitFor({ timeout: 45000 });
    await pagina.waitForFunction(() => document.querySelectorAll(".lugar .cargando").length === 0, null, { timeout: 45000 });
    await pagina.waitForSelector("#comprobandoAcceso", { state: "detached", timeout: 15000 }).catch(() => {});
    await pagina.screenshot({ path: join(dir, "lista.png") });
    await tarjeta.click();
    await pagina.waitForSelector("#detalleTabla table.horas", { timeout: 45000 });
    // Se esconde lo que en un vídeo de 8 s no se lee y quita sitio a las
    // filas: la línea de «Hoy no hay boya…», la ficha del sitio (cámara, qué
    // se pesca, avisos: va encima de la tabla desde el 2026-12), la barra
    // para mover la tabla a los lados y la barra de pestañas de abajo.
    await pagina.addStyleTag({ content: "#detalleInfo,#detalleFicha,#desplazaTabla,.tabs-nav{display:none!important}" });
    await pagina.waitForTimeout(400);
    // Medidas: columnas («ahora», primera), filas clave y la cabecera de la hoja.
    const m = await pagina.evaluate((claves) => {
      const c = document.getElementById("detalleTabla");
      const ths = [...c.querySelectorAll("thead tr.hh th")];
      const ahora = ths.find((th) => th.classList.contains("ahora"));
      const filas = [...c.querySelectorAll("tbody tr")];
      const caja = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      const pos = {};
      // La fila del índice es la primera; las otras se reconocen por su id de
      // variable, en el botón ⓘ común (info-pop.js: data-info="tabla.info.<id>").
      for (const id of claves) {
        const tr = filas.find((f) => f.querySelector(`th [data-info="tabla.info.${id}"]`)) || null;
        if (tr) pos[id] = { ...caja(tr), etiqueta: tr.querySelector("th").textContent.replace(/ⓘ|ℹ️?/g, "").trim() };
      }
      return {
        ahora: ahora ? ahora.offsetLeft : 0, primera: ths[1]?.offsetLeft || 0, anchoTotal: c.scrollWidth, anchoVisible: c.clientWidth,
        contenedor: caja(c), hoja: caja(document.getElementById("hojaDetalle")), filas: pos,
        fondoTabla: Math.min(c.getBoundingClientRect().bottom, c.querySelector("table.horas").getBoundingClientRect().bottom),
        nombre: document.getElementById("detalleNombre").textContent,
        cabeceras: filas.map((f) => f.querySelector("th").textContent.trim()).slice(0, 20),
        infos: filas.map((f) => f.querySelector("th [data-info]")?.dataset.info || null).slice(0, 20),
      };
    }, FILAS_CLAVE);
    const tope = m.anchoTotal - m.anchoVisible;
    // Solo la parte de arriba (cabecera de la hoja + tabla): menos píxeles.
    const clip = { x: 0, y: 0, width: MOVIL.width, height: Math.ceil(m.fondoTabla) };
    for (const q of cuadros) {
      const x = Math.max(0, Math.min(tope, Math.round(q.scroll)));
      await pagina.evaluate((v) => { document.getElementById("detalleTabla").scrollLeft = v; }, x);
      await pagina.screenshot({ path: join(dir, q.archivo), clip });
    }
    if (errores.length) throw new Error(`La /tabla dio errores de JavaScript: ${errores.join(" | ")}`);
    return { ...m, tope, clip, escala: ESCALA, movil: MOVIL };
  } finally {
    await ctx.close();
  }
}
