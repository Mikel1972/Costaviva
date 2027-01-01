// functions/mareas/index.js
// Página índice pública de /mareas -- lista los ~105 spots con enlace a
// su página individual (functions/mareas/[slug].js). Pedido explícito
// del usuario: dar a Google otra vía de descubrir las páginas de spot
// además del sitemap, y una página que pueda rankear ella misma para
// búsquedas más genéricas ("mareas España", "previsión marina España y
// Portugal"). Sin datos en vivo aquí a propósito -- solo el listado y
// enlaces, los datos reales viven en la página de cada spot.

import { cintaBfHtml, CSS_CINTA_BF } from "../_lib/black-friday.js";
import { REGIONES } from "./_regiones.js";
import { enlacesHreflang } from "../_lib/seo/idiomas.js";
import { ZONAS_NZ } from "../_lib/nz/zonas-nz.js";
import { SPOTS } from "../prevision.js";
import { BEACON_CF } from "../_lib/seo/base.js";
import { bloqueMasBuscado } from "../_lib/seo/mas-buscado.js";
import { fetchConTiempo, TIEMPO } from "../_lib/fetch-con-tiempo.js";

const DORADO = "#A8792A";
const NAVY = "#0B2532";
const GRIS = "#5C7680";
const CREMA = "#F7F3E8";
const BLANCO = "#FFFFFF";
const BORDE = "#DDE2DC";

function escaparHtml(texto) {
  return String(texto).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function onRequestGet(context) {
  const { request } = context;
  const previsionUrl = new URL("/prevision", request.url).toString();
  let datos;
  try {
    const resp = await fetchConTiempo(previsionUrl, {}, TIEMPO.propia);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    datos = await resp.json();
  } catch (e) {
    return new Response(`No se pudo cargar la lista de spots ahora mismo: ${e.message}`, { status: 502 });
  }

  const spots = [...datos.spots].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const url = "https://costaviva.org/mareas";
  const descripcion = `Marea, oleaje y viento en tiempo real de ${spots.length} spots de pesca en España y Portugal -- consulta cada uno gratis, sin necesidad de cuenta.`;

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Mareas hoy en España y Portugal: pleamar, bajamar y oleaje</title>
<meta name="description" content="${escaparHtml(descripcion)}" />
<link rel="canonical" href="${url}" />
${enlacesHreflang("/mareas", "https://costaviva.org", ["es", "en", "pt"])}
<meta property="og:type" content="website" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="Mareas hoy en España y Portugal: pleamar, bajamar y oleaje | Costaviva" />
<meta property="og:description" content="${escaparHtml(descripcion)}" />
<meta property="og:image" content="https://costaviva.org/assets/og/mareas.jpg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:locale" content="es_ES" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="https://costaviva.org/assets/og/mareas.jpg" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/assets/iconos/apple-touch-icon.png" />
<meta name="twitter:title" content="Mareas hoy en España y Portugal: pleamar, bajamar y oleaje | Costaviva" />
<meta name="twitter:description" content="${escaparHtml(descripcion)}" />
<style>
  .nav-cv { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 4px; }
  .nav-cv a { font: 700 13.5px Arial, sans-serif; text-decoration: none; padding: 6px 12px; border-radius: 999px; background: #fff; border: 1px solid #e3d9c6; color: #0B2532; }
  * { box-sizing: border-box; }
  body { margin: 0; background: ${CREMA}; font-family: Arial, 'Liberation Sans', sans-serif; color: ${NAVY}; }
  .envoltorio { max-width: 720px; margin: 0 auto; padding: 32px 20px 64px; }
  .marca { font-family: Georgia, 'Liberation Serif', serif; font-size: 28px; font-weight: bold; color: ${DORADO}; letter-spacing: 1px; text-decoration: none; }
  .subtitulo { color: ${GRIS}; font-size: 14px; margin-top: 4px; }
  h1 { font-family: Georgia, serif; font-size: 28px; margin: 32px 0 8px; }
  .intro { color: ${GRIS}; font-size: 15px; line-height: 1.5; margin-bottom: 24px; }
  .cta { display: block; text-align: center; background: ${DORADO}; color: ${BLANCO}; font-weight: bold; text-decoration: none; padding: 16px; border-radius: 10px; margin: 0 0 32px; font-size: 16px; }
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
  .lista li a { display: block; background: ${BLANCO}; border: 1px solid ${BORDE}; border-radius: 10px; padding: 10px 14px; text-decoration: none; color: ${NAVY}; font-size: 14px; }
  a { color: ${DORADO}; }
  .cta-sub { text-align: center; color: ${GRIS}; font-size: 13px; margin: -24px 0 32px; }
  h2 { font-family: Georgia, serif; font-size: 20px; margin: 40px 0 12px; }
  .regiones { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; margin-bottom: 8px; }
  .regiones li a { display: block; background: ${NAVY}; color: ${BLANCO}; border-radius: 10px; padding: 12px 16px; text-decoration: none; font-size: 14px; font-weight: bold; }
${CSS_CINTA_BF}</style>
</head>
<body>
${cintaBfHtml("es")}
  <div class="envoltorio">
    <a class="marca" href="/login">COSTAVIVA</a>
    <div class="subtitulo">pesca en tiempo real</div>
    <!-- «Atrás» y menú (2026-11-20, Mikel: «en mareas tampoco puedo retroceder»). -->
    <nav class="nav-cv" aria-label="Navegación"><a href="/">🗺️ Mapa</a><a href="/spots">Spots</a><a href="/especies">Especies</a><a href="/aprende">Aprende</a></nav>

    <h1>Mareas y oleaje en España y Portugal</h1>
    <p class="intro">${escaparHtml(descripcion)}</p>

    <a class="cta" href="/login?alta=1">Prueba Costaviva 14 días gratis →</a>
    <p class="cta-sub">Sin tarjeta. Mapa completo, webcams en directo y diario de pesca. Después, 3,99 €/mes.</p>

    <h2>Por región</h2>
    <ul class="regiones">
      ${REGIONES.map((r) => `<li><a href="/mareas/region/${r.slug}">${escaparHtml(r.nombre)} (${r.spots.size})</a></li>`).join("\n      ")}
    </ul>

    <p class="intro">¿Qué se pesca en cada sitio? <a href="/spots">Spots de pesca</a> y <a href="/especies">especies, tallas y temporada</a>.</p>

    <h2>Nueva Zelanda</h2>
    <ul class="regiones">
      ${ZONAS_NZ.filter((z) => SPOTS.some((s) => s.pais === "nz" && s.zona === z.zona)).map((z) => `<li><a href="/mareas/region/${z.slug}">${escaparHtml(z.nombre.replace(/ & /g, " y ").replace("Waikato west coast", "Costa oeste de Waikato"))}</a></li>`).join("\n      ")}
    </ul>

    <h2>Todos los spots</h2>
    <ul class="lista">
      ${spots.map((s) => `<li><a href="/mareas/${s.slug}">${escaparHtml(s.nombre)}</a></li>`).join("\n      ")}
    </ul>
    ${bloqueMasBuscado(new URL(request.url).pathname, { claseLista: "lista" })}
  </div>
${BEACON_CF}
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=1800",
    },
  });
}
