// functions/mareas/region/[region].js
// Nivel intermedio de SEO (Fase 2, pedido explícito del usuario
// 2026-09-19): entre el índice general (/mareas) y cada spot
// ([slug].js), agrupa por región real (ver ../_regiones.js) -- da a
// Google otra vía de descubrir las páginas de spot y podría rankear
// ella misma para búsquedas de ámbito regional ("mareas País Vasco",
// "previsión marina Galicia").

import { cintaBfHtml, CSS_CINTA_BF } from "../../_lib/black-friday.js";
import { REGIONES, tituloMareasRegion, nombreConPueblos } from "../_regiones.js";
import { enlacesHreflang } from "../../_lib/seo/idiomas.js";
import { tituloBuscador, BEACON_CF } from "../../_lib/seo/base.js";
import { bloqueMasBuscado } from "../../_lib/seo/mas-buscado.js";
import { zonaMareasNZRespuesta } from "../../_lib/seo/rutas-nz.js";
import { preguntasMareasRegion, faqHtml, faqLd, lugarRegionEs } from "../../_lib/seo/faq-region.js";
import { fetchConTiempo, TIEMPO } from "../../_lib/fetch-con-tiempo.js";

const DORADO = "#A8792A";
const NAVY = "#0B2532";
const GRIS = "#5C7680";
const CREMA = "#F7F3E8";
const BLANCO = "#FFFFFF";
const BORDE = "#DDE2DC";

function escaparHtml(texto) {
  return String(texto).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function paginaNoEncontrada(regionSlug) {
  return new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Región no encontrada | Costaviva</title></head>
    <body><p>No tenemos página para "${escaparHtml(regionSlug)}" todavía. <a href="/mareas">Ver todos los spots</a>.</p></body></html>`,
    { status: 404, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

export async function onRequestGet(context) {
  const { request, params } = context;
  const regionSlug = params.region;
  // Zonas de Nueva Zelanda, en español (espejo de idiomas, 2026-11-20).
  const nz = zonaMareasNZRespuesta(context, "es", String(regionSlug || ""));
  if (nz) return nz;
  const region = REGIONES.find((r) => r.slug === regionSlug);
  if (!region) return paginaNoEncontrada(regionSlug);

  const previsionUrl = new URL("/prevision", request.url).toString();
  let datos;
  try {
    const resp = await fetchConTiempo(previsionUrl, {}, TIEMPO.propia);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    datos = await resp.json();
  } catch (e) {
    return new Response(`No se pudo cargar la lista de spots ahora mismo: ${e.message}`, { status: 502 });
  }

  const spots = datos.spots.filter((s) => region.spots.has(s.slug)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const url = `https://costaviva.org/mareas/region/${region.slug}`;
  const nombre = escaparHtml(region.nombre);
  // Nombre alternativo con el que se busca la región (2026-10-30, SEO: "mareas
  // euskadi" pos. 22,5, "mareas pais vasco" pos. 24): solo en título y descripción.
  const nombreBusqueda = region.alias ? `${region.nombre} (${region.alias})` : region.nombre;
  // Pleamar y bajamar delante: el título ya lleva los pueblos.
  const descripcion = `Pleamar y bajamar hoy en ${nombreBusqueda}: horas de las mareas, oleaje y viento en tiempo real de ${spots.length} spots de pesca. Gratis y sin necesidad de cuenta.`;
  // Próxima pleamar de cada spot junto a su nombre (2026-09-28): contenido
  // real y distinto en cada página de región, en vez de una lista de
  // nombres que Google ve casi igual en las 8 regiones.
  const pleamarDe = (s) => (s.marea?.proximas || []).find((e) => e.tipo === "pleamar");
  // Tabla con pleamar, bajamar, ola y viento de cada spot (2026-10-11, SEO):
  // la página prometía esos datos en la descripción y solo listaba nombres
  // (80-120 palabras, la más fina del sitio).
  const bajamarDe = (s) => (s.marea?.proximas || []).find((e) => e.tipo === "bajamar");
  const textoEventoCorto = (e) => `${e.manana ? "mañana " : ""}${e.hora} (${e.altura} m)`;
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Mareas", item: "https://costaviva.org/mareas" },
      { "@type": "ListItem", position: 2, name: region.nombre, item: url },
    ],
  }).replace(/</g, "\\u003c");
  // Preguntas frecuentes (2026-11-23): de los mismos datos que la tabla.
  const preguntas = preguntasMareasRegion({ spots, regionSlug: region.slug, lugar: lugarRegionEs(region), idioma: "es" });
  const faq = faqLd(preguntas, "es");
  const faqJson = faq ? JSON.stringify(faq).replace(/</g, "\\u003c") : "";

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escaparHtml(tituloBuscador(tituloMareasRegion(region)))}</title>
<meta name="description" content="${escaparHtml(descripcion)}" />
<link rel="canonical" href="${url}" />
${enlacesHreflang(`/mareas/region/${region.slug}`, "https://costaviva.org", ["es", "en", "pt"])}\n
<meta property="og:type" content="website" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="Mareas y oleaje en ${nombre} | Costaviva" />
<meta property="og:description" content="${escaparHtml(descripcion)}" />
<meta property="og:image" content="https://costaviva.org/assets/og/region-${region.slug}.jpg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:locale" content="es_ES" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="https://costaviva.org/assets/og/region-${region.slug}.jpg" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/assets/iconos/apple-touch-icon.png" />
<meta name="twitter:title" content="Mareas y oleaje en ${nombre} | Costaviva" />
<meta name="twitter:description" content="${escaparHtml(descripcion)}" />
<script type="application/ld+json">${jsonLd}</script>
${faqJson ? `<script type="application/ld+json">${faqJson}</script>` : ""}
<style>
  .nav-cv { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 4px; }
  .nav-cv a { font: 700 13.5px Arial, sans-serif; text-decoration: none; padding: 6px 12px; border-radius: 999px; background: #fff; border: 1px solid #e3d9c6; color: #0B2532; }
  * { box-sizing: border-box; }
  body { margin: 0; background: ${CREMA}; font-family: Arial, 'Liberation Sans', sans-serif; color: ${NAVY}; }
  .envoltorio { max-width: 720px; margin: 0 auto; padding: 32px 20px 64px; }
  .marca { font-family: Georgia, 'Liberation Serif', serif; font-size: 28px; font-weight: bold; color: ${DORADO}; letter-spacing: 1px; text-decoration: none; }
  .subtitulo { color: ${GRIS}; font-size: 14px; margin-top: 4px; }
  .migas { font-size: 13px; color: ${GRIS}; margin-top: 24px; }
  .migas a { color: ${GRIS}; }
  h1 { font-family: Georgia, serif; font-size: 28px; margin: 8px 0 8px; }
  .intro { color: ${GRIS}; font-size: 15px; line-height: 1.5; margin-bottom: 24px; }
  .cta { display: block; text-align: center; background: ${DORADO}; color: ${BLANCO}; font-weight: bold; text-decoration: none; padding: 16px; border-radius: 10px; margin: 0 0 32px; font-size: 16px; }
  .lista { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
  .lista li a { display: block; background: ${BLANCO}; border: 1px solid ${BORDE}; border-radius: 10px; padding: 10px 14px; text-decoration: none; color: ${NAVY}; font-size: 14px; }
  a { color: ${DORADO}; }
  .tabla-env { overflow-x: auto; margin-bottom: 8px; }
  .tabla { width: 100%; border-collapse: collapse; font-size: 14px; background: ${BLANCO}; }
  .tabla th, .tabla td { text-align: left; padding: 8px; border-bottom: 1px solid ${BORDE}; vertical-align: top; }
  .tabla thead th { font-size: 12px; color: ${GRIS}; text-transform: uppercase; }
  .tabla th a { color: ${NAVY}; font-weight: bold; text-decoration: none; }
  .tabla th small { display: block; font-weight: normal; }
  .tabla th small a { color: ${DORADO}; font-weight: normal; }
  h2 { font-family: Georgia, serif; font-size: 20px; margin: 24px 0 8px; }
  .nota { color: ${GRIS}; font-size: 12px; }
  #t-preg + h3, .tarjeta h3 { font-size: 16px; margin: 16px 0 4px; }
  .tarjeta p { margin: 0 0 8px; line-height: 1.5; }
  .lista + .cta { margin-top: 24px; }
  .cta-sub { text-align: center; color: ${GRIS}; font-size: 13px; margin: -24px 0 32px; }
${CSS_CINTA_BF}</style>
</head>
<body>
${cintaBfHtml("es")}
  <div class="envoltorio">
    <a class="marca" href="/login">COSTAVIVA</a>
    <div class="subtitulo">pesca en tiempo real</div>
    <!-- «Atrás» y menú (2026-11-20, Mikel: «en mareas tampoco puedo retroceder»). -->
    <nav class="nav-cv" aria-label="Navegación"><a href="/mareas">← Atrás: Mareas</a><a href="/">🗺️ Mapa</a><a href="/spots">Spots</a><a href="/especies">Especies</a><a href="/aprende">Aprende</a></nav>

    <div class="migas"><a href="/mareas">Todos los spots</a> → ${nombre}</div>
    <h1>Mareas hoy en ${nombre}</h1>
    <p class="intro">${escaparHtml(descripcion)}</p>

    <!-- Enlace a cada pueblo arriba (2026-11-25, SEO local: Google enseñaba la
         región para «mareas donostia» porque no tenía la página del pueblo). -->
    <h2>Mareas de hoy por pueblo</h2>
    <ul class="lista">${spots.map((s) => `<li><a href="/mareas/${s.slug}">Mareas en ${escaparHtml(nombreConPueblos(s))}</a></li>`).join("")}</ul>

    <a class="cta" href="/login?alta=1">Prueba Costaviva 14 días gratis →</a>
    <p class="cta-sub">Sin tarjeta. Mapa completo, webcams en directo y diario de pesca. Después, 3,99 €/mes.</p>

    <h2>Próximas mareas y oleaje por spot</h2>
    <div class="tabla-env"><table class="tabla">
      <thead><tr><th scope="col">Spot</th><th scope="col">Pleamar</th><th scope="col">Bajamar</th><th scope="col">Ola</th><th scope="col">Viento</th></tr></thead>
      <tbody>
      ${spots
        .map((s) => {
          const p = pleamarDe(s);
          const b = bajamarDe(s);
          const o = s.bloques?.[0];
          return `<tr><th scope="row"><a href="/mareas/${s.slug}">${escaparHtml(s.nombre)}</a><small><a href="/spots/${s.slug}">pesca</a></small></th><td>${p ? escaparHtml(textoEventoCorto(p)) : "–"}</td><td>${b ? escaparHtml(textoEventoCorto(b)) : "–"}</td><td>${o?.altura ? `${o.altura[0]}–${o.altura[1]} m` : "–"}</td><td>${o?.viento != null ? `${o.viento} km/h ${escaparHtml(o.dirViento || "")}` : "–"}</td></tr>`;
        })
        .join("\n      ")}
      </tbody>
    </table></div>
    <p class="nota">Horas locales de cada spot, calculadas con los mismos datos que la app (MET Norway, CC BY 4.0; E.U. Copernicus Marine Service). Orientativo: no sirve para navegar.</p>
    ${faqHtml(preguntas, "es")}
    <p class="cta-sub"><a href="/spots/region/${region.slug}">Qué se pesca en ${nombre}: especies y temporada por spot →</a></p>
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
