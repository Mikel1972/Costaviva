// functions/mareas/[slug].js
// Prototipo de página pública indexable por Google, una por spot (Fase 2
// de SEO, pedida explícitamente por el usuario 2026-09-19): a diferencia
// del resto de la app (todo detrás de login, renderizado en JS del
// cliente), esto es HTML real generado en el servidor, sin login ni
// JavaScript necesario para ver el dato -- para que alguien que busque
// en Google "marea Mundaka hoy" encuentre de verdad una página nuestra
// que responda a eso.
//
// Generalizado a los ~105 spots 2026-09-19 (probado antes solo con
// Mundaka como prototipo, confirmado en producción real) -- cualquier
// slug que exista en /prevision tiene página pública, no hace falta
// mantener una lista aparte: si el spot existe en la app, existe aquí.
// Nunca inventa datos: reutiliza el mismo /prevision ya real que usa la
// app (mismo criterio del resto del repo), no un cálculo aparte.
//
// La página actúa de puerta de entrada: da el dato real al instante
// (gratis, sin cuenta) y ofrece un CTA claro hacia /login para ver el
// mapa completo, las webcams en directo, el diario de pesca, etc.

// Titular propio de la llamada (2026-12-02, _lib/seo/cta-gancho.js).
import { tituloGancho, spotConCamara } from "../_lib/seo/cta-gancho.js";
import { cintaBfHtml, CSS_CINTA_BF } from "../_lib/black-friday.js";
import { regionDeSlug, nombreConPueblos, PUEBLOS_ALIAS } from "./_regiones.js";
import { zonaDeSpot } from "../../assets/js/regiones.js";
import { mareaNZRespuesta } from "../_lib/seo/rutas-nz.js";
import { enlacesHreflang } from "../_lib/seo/idiomas.js";
import { conCache, pedirConLimite, tituloBuscador, BEACON_CF, TTL_CON_DATOS_S, TTL_SIN_DATOS_S } from "../_lib/seo/base.js";
import { esSpotIberia } from "../_lib/seo/paginas-ib.js";
import { SPOTS, cargarValorMarea, valorMareaDe } from "../_lib/seo/carga.js";
import { htmlValorMarea, CSS_VALOR_MAREA } from "../_lib/seo/valor-marea.js";
import { descripcionMarea, descripcionCongelada } from "../_lib/seo/descripcion-mareas.js";
import { tituloGscDic } from "../_lib/seo/titulos-gsc-dic.js";

const DORADO = "#A8792A";
const NAVY = "#0B2532";
const GRIS = "#5C7680";
const CREMA = "#F7F3E8";
const BLANCO = "#FFFFFF";
const BORDE = "#DDE2DC";

function escaparHtml(texto) {
  return String(texto).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function paginaNoEncontrada(slug) {
  return new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Spot no encontrado | Costaviva</title></head>
    <body><p>No tenemos página pública para "${escaparHtml(slug)}" todavía. <a href="/login">Entra en Costaviva</a> para ver el mapa completo.</p></body></html>`,
    { status: 404, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

// Distancia aproximada entre dos puntos (fórmula de Haversine, km) --
// solo para ordenar "spots cercanos", no hace falta más precisión que
// esa. Pedido explícito del usuario: enlaces cruzados entre spots
// cercanos, para que Google entienda mejor la relación entre páginas
// (antes cada página de spot estaba aislada, sin enlaces internos).
function distanciaKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function spotsCercanos(todos, spot, n = 4) {
  return todos
    .filter((s) => s.slug !== spot.slug)
    .map((s) => ({ ...s, distancia: distanciaKm(spot.lat, spot.lon, s.lat, s.lon) }))
    .sort((a, b) => a.distancia - b.distancia)
    .slice(0, n);
}

// "16:42" o "mañana 04:10" -- próximas pleamares/bajamares tal cual las
// calcula /prevision (hora local del spot: Madrid, Canarias, Lisboa...), sin recalcular nada aquí.
function textoEvento(e) {
  return `${e.manana ? "mañana " : ""}${e.hora} (${e.altura} m)`;
}

// Tabla «Pleamares y bajamares hoy y mañana» y preguntas con su respuesta
// a la vista (2026-12-02, comun seo/buenas-practicas.md: las páginas de
// mareas que salen arriba dan el día entero y responden a «¿a qué hora es la
// bajamar hoy?», que ya aparece en Search Console). Solo datos de
// /prevision (marea.hoyManana); sin datos, no sale nada.
function listaHoras(eventos) {
  const t = eventos.map((e) => `${e.hora} (${e.altura} m)`);
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} y ${t[t.length - 1]}` : t[0];
}

export function preguntasMarea(nombre, marea, tempAgua) {
  const dia = Array.isArray(marea?.hoyManana) ? marea.hoyManana : [];
  const hoy = dia.filter((e) => !e.manana);
  const pr = [];
  for (const [tipo, nombreTipo] of [["pleamar", "pleamar"], ["bajamar", "bajamar"]]) {
    const deHoy = hoy.filter((e) => e.tipo === tipo);
    const deManana = dia.filter((e) => e.manana && e.tipo === tipo);
    if (!deHoy.length && !deManana.length) continue;
    const plural = deHoy.length > 1 ? (tipo === "pleamar" ? "las pleamares" : "las bajamares") : `la ${nombreTipo}`;
    pr.push({
      q: `¿A qué hora es la ${nombreTipo} hoy en ${nombre}?`,
      a: `${deHoy.length ? `Hoy ${plural} en ${nombre} ${deHoy.length > 1 ? "son" : "es"} a las ${listaHoras(deHoy)}.` : `Hoy ya no hay más ${nombreTipo}s en ${nombre}.`}${deManana.length ? ` Mañana: ${listaHoras(deManana)}.` : ""}`,
    });
  }
  if (marea?.coeficiente != null && marea.coeficienteSpot !== undefined) {
    pr.push({
      q: `¿Qué coeficiente de marea hay hoy en ${nombre}?`,
      a: marea.coeficienteSpot
        ? `${marea.coeficiente}, el de este spot según su marea de los últimos 15 días (de 20, mareas muertas, a 120, mareas vivas). No es el coeficiente nacional de las tablas de mareas.`
        : `Unos ${marea.coeficiente}, aproximado por la fase de la luna. No es el coeficiente nacional de las tablas de mareas.`,
    });
  }
  if (tempAgua != null) pr.push({ q: `¿A qué temperatura está el agua en ${nombre}?`, a: `Ahora, a ${tempAgua} °C.` });
  return pr;
}

// "12am"/"3pm" de /prevision -> "00:00"/"15:00", más natural en español.
function hora24(etiqueta) {
  const m = /^(\d+)(am|pm)$/.exec(etiqueta || "");
  if (!m) return etiqueta || "";
  let h = Number(m[1]) % 12;
  if (m[2] === "pm") h += 12;
  return `${String(h).padStart(2, "0")}:00`;
}

// SEO y conversión (2026-09-28, pedido del usuario: "lo más óptimo para que
// se pague rápido"). Lo que la gente busca en Google es "marea <sitio> hoy",
// "pleamar <sitio>", "bajamar <sitio>": el título, la descripción y la
// cabecera llevan ahora la hora real de la próxima pleamar/bajamar, que
// /prevision ya calculaba pero esta página no enseñaba. También la
// temperatura del agua y la previsión de las próximas horas (los mismos
// bloques de la app), para que la página tenga contenido propio suficiente
// y Google no la trate como una ficha vacía repetida 105 veces.
function fechaISO(valor) {
  const d = new Date(valor ?? Date.now());
  return Number.isFinite(d.getTime()) ? d.toISOString() : new Date().toISOString();
}

// valor: bloques propios de la página (valor-marea.js, 2026-12-02); null en
// los tests antiguos que no lo pasan.
export function renderizarPagina(spot, todos, valor = null, especiesDatos = null) {
  // Spot con error en /prevision (p. ej. Open-Meteo dando 429): sin bloques
  // ni marea. Antes esto lanzaba TypeError (2026-11-21: 61 excepciones/día);
  // ahora la página sale igual, con "sin dato ahora mismo".
  const bloques = Array.isArray(spot.bloques) ? spot.bloques : [];
  const marea = spot.marea || null;
  const bloque = bloques[0];
  const oleajeTexto = bloque ? `${bloque.altura[0]}–${bloque.altura[1]} m (periodo ${bloque.periodo}s)` : "sin dato ahora mismo";
  const vientoTexto = bloque ? `${bloque.viento} km/h ${bloque.dirViento}` : "sin dato ahora mismo";
  const mareaFlecha = marea?.tendencia === "subiendo" ? "▲" : "▼";
  const mareaTexto = marea ? `${marea.altura} m, ${marea.tendencia} ${mareaFlecha} (coeficiente ${marea.coeficiente}${marea.coeficienteSpot === false ? ", aproximado" : " de este spot"})` : "sin dato ahora mismo";
  const nombre = escaparHtml(spot.nombre);
  const region = regionDeSlug(spot.slug);
  const proximas = marea?.proximas || [];
  const pleamar = proximas.find((e) => e.tipo === "pleamar");
  const bajamar = proximas.find((e) => e.tipo === "bajamar");
  const tempAgua = bloque?.tempAgua;
  const resumenMareas = [pleamar && `pleamar ${textoEvento(pleamar)}`, bajamar && `bajamar ${textoEvento(bajamar)}`]
    .filter(Boolean)
    .join(", ");
  // Sin horas ni valores desde el 2026-12-02 (Google la guarda días y la
  // hora de la pleamar parecía caducada): _lib/seo/descripcion-mareas.js.
  // Las de DESCRIPCION_CONGELADA siguen con la de antes hasta que acabe su
  // medida de SEO.
  const descripcionBase = descripcionCongelada(`/mareas/${spot.slug}`)
    ? `Mareas en ${nombreConPueblos(spot)} hoy: ${resumenMareas ? `próxima ${resumenMareas}; ` : ""}` +
      `oleaje ${oleajeTexto}, viento ${vientoTexto}${tempAgua != null ? `, agua a ${tempAgua} °C` : ""}. ` +
      `Datos reales actualizados cada hora, gratis y sin cuenta.`
    : descripcionMarea(nombreConPueblos(spot), "es");
  // Título y descripción según lo buscado en Search Console (desde el 24/12,
  // medida titulos-gsc-dic: _lib/seo/titulos-gsc-dic.js). H1 sin cambios.
  const propioGsc = tituloGscDic(`/mareas/${spot.slug}`);
  const descripcion = propioGsc?.descripcion || descripcionBase;
  // "tabla de mareas X", "mareas X hoy" y "pleamar X" son las búsquedas que
  // traen gente (2026-11-19, Search Console: "mareas denia" pos. 10,
  // "tabla de mareas mundaka" pos. 6, sin clics).
  // Con los pueblos de la misma marea (PUEBLOS_ALIAS, 2026-11-25): «Getxo (Ereaga) y Bilbao».
  const nombreBuscado = nombreConPueblos(spot);
  const titulo = propioGsc?.titulo || `Tabla de mareas de ${nombreBuscado} hoy y mañana: pleamar y bajamar | Costaviva`;
  const url = `https://costaviva.org/mareas/${spot.slug}`;
  // Enlaces a otros spots de la misma región (más allá de los 4 más
  // cercanos): cada página de spot enlaza a más páginas hermanas, para que
  // Google las descubra desde las ya indexadas.
  const yaEnlazados = new Set(spotsCercanos(todos, spot).map((s) => s.slug));
  const hermanos = region
    ? spotsCercanos(todos.filter((s) => region.spots.has(s.slug)), spot, 12).filter((s) => !yaEnlazados.has(s.slug))
    : [];

  const migas = [
    { name: "Mareas", item: "https://costaviva.org/mareas" },
    ...(region ? [{ name: region.nombre, item: `https://costaviva.org/mareas/region/${region.slug}` }] : []),
    { name: spot.nombre, item: url },
  ];
  const preguntas = preguntasMarea(spot.nombre, marea, tempAgua);
  const jsonLd = JSON.stringify([
    {
      "@context": "https://schema.org",
      "@type": "Place",
      name: spot.nombre,
      geo: { "@type": "GeoCoordinates", latitude: spot.lat, longitude: spot.lon },
      url,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: titulo,
      url,
      inLanguage: "es",
      dateModified: fechaISO(spot.actualizado),
      isPartOf: { "@type": "WebSite", name: "Costaviva", url: "https://costaviva.org/" },
      about: { "@type": "Place", name: spot.nombre },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: migas.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: m.name, item: m.item })),
    },
    ...(preguntas.length
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            inLanguage: "es",
            mainEntity: preguntas.map((p) => ({ "@type": "Question", name: p.q, acceptedAnswer: { "@type": "Answer", text: p.a } })),
          },
        ]
      : []),
  ]).replace(/</g, "\\u003c");

  const propio = htmlValorMarea(valor, { nombre: spot.nombre, idioma: "es", especiesDatos });
  const filasDia = (Array.isArray(marea?.hoyManana) ? marea.hoyManana : [])
    .map((e) => `<tr><td>${e.manana ? "Mañana" : "Hoy"}</td><td>${e.tipo === "pleamar" ? "Pleamar" : "Bajamar"}</td><td>${escaparHtml(e.hora)}</td><td>${e.altura} m</td></tr>`)
    .join("");

  const filasPrevision = bloques
    .map(
      (b) =>
        `<tr><td>${escaparHtml(hora24(b.hora))}</td><td>${b.altura[0]}–${b.altura[1]} m</td><td>${b.viento ?? "–"} km/h ${escaparHtml(b.dirViento ?? "")}</td><td>${b.tempAgua != null ? `${b.tempAgua} °C` : "–"}</td></tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escaparHtml(tituloBuscador(titulo))}</title>
<meta name="description" content="${escaparHtml(descripcion)}" />
<link rel="canonical" href="${url}" />
${region ? `${enlacesHreflang(`/mareas/${spot.slug}`, "https://costaviva.org", ["es", "en", "pt"])}\n` : ""}<meta property="og:type" content="website" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="${escaparHtml(titulo)}" />
<meta property="og:description" content="${escaparHtml(descripcion)}" />
<meta property="og:image" content="${region ? `https://costaviva.org/assets/og/region-${region.slug}.jpg` : "https://costaviva.org/assets/og/mareas.jpg"}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:locale" content="es_ES" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="${region ? `https://costaviva.org/assets/og/region-${region.slug}.jpg` : "https://costaviva.org/assets/og/mareas.jpg"}" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/assets/iconos/apple-touch-icon.png" />
<meta name="twitter:title" content="${escaparHtml(titulo)}" />
<meta name="twitter:description" content="${escaparHtml(descripcion)}" />
<script type="application/ld+json">${jsonLd}</script>
<style>
  .nav-cv { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 4px; }
  .nav-cv a { font: 700 13.5px Arial, sans-serif; text-decoration: none; padding: 6px 12px; border-radius: 999px; background: #fff; border: 1px solid #e3d9c6; color: #0B2532; }
  * { box-sizing: border-box; }
  body { margin: 0; background: ${CREMA}; font-family: Arial, 'Liberation Sans', sans-serif; color: ${NAVY}; }
  .envoltorio { max-width: 640px; margin: 0 auto; padding: 32px 20px 64px; }
  .marca { font-family: Georgia, 'Liberation Serif', serif; font-size: 28px; font-weight: bold; color: ${DORADO}; letter-spacing: 1px; text-decoration: none; }
  .subtitulo { color: ${GRIS}; font-size: 14px; margin-top: 4px; }
  .migas { font-size: 13px; color: ${GRIS}; margin-top: 24px; }
  .migas a { color: ${GRIS}; }
  h1 { font-family: Georgia, serif; font-size: 32px; margin: 32px 0 4px; }
  .actualizado { color: ${GRIS}; font-size: 13px; margin-bottom: 24px; }
  .tarjetas { display: grid; grid-template-columns: 1fr; gap: 12px; }
  .tarjeta { background: ${BLANCO}; border: 1px solid ${BORDE}; border-radius: 12px; padding: 16px 20px; }
  .tarjeta .titulo { font-size: 13px; font-weight: bold; color: ${GRIS}; letter-spacing: 1px; }
  .tarjeta .valor { font-family: Georgia, serif; font-size: 22px; font-weight: bold; margin-top: 4px; }
  .cta { display: block; text-align: center; background: ${DORADO}; color: ${BLANCO}; font-weight: bold; text-decoration: none; padding: 16px; border-radius: 10px; margin: 32px 0 16px; font-size: 16px; }
  .nota { color: ${GRIS}; font-size: 12px; line-height: 1.5; }
  a { color: ${DORADO}; }
  .cercanos { margin: 32px 0; }
  .cercanos .titulo { font-size: 13px; font-weight: bold; color: ${GRIS}; letter-spacing: 1px; margin-bottom: 8px; }
  .cercanos ul { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px; }
  .cercanos li a { display: inline-block; background: ${BLANCO}; border: 1px solid ${BORDE}; border-radius: 20px; padding: 6px 14px; font-size: 14px; text-decoration: none; }
  .mareas-hoy { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
  .mareas-hoy .tarjeta { background: ${NAVY}; border-color: ${NAVY}; color: ${BLANCO}; }
  .mareas-hoy .tarjeta .titulo { color: #D4A24C; }
  h2 { font-family: Georgia, serif; font-size: 20px; margin: 32px 0 10px; }
  .tabla-envoltorio { overflow-x: auto; background: ${BLANCO}; border: 1px solid ${BORDE}; border-radius: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { text-align: left; padding: 9px 12px; border-bottom: 1px solid ${BORDE}; white-space: nowrap; }
  th { font-size: 12px; color: ${GRIS}; letter-spacing: 0.5px; }
  tr:last-child td { border-bottom: none; }
  .pregunta { font-size: 16px; margin: 18px 0 4px; }
  .respuesta { margin: 0; font-size: 14px; line-height: 1.5; }
  .intro { font-size: 15px; line-height: 1.55; }
  .valor-marea { margin: 8px 0; }
  ${CSS_VALOR_MAREA}
  .cta-sub { text-align: center; color: ${GRIS}; font-size: 13px; margin: -8px 0 24px; }
${CSS_CINTA_BF}</style>
</head>
<body>
${cintaBfHtml("es")}
  <div class="envoltorio">
    <a class="marca" href="/login">COSTAVIVA</a>
    <div class="subtitulo">pesca en tiempo real</div>
    <!-- «Atrás» y menú (2026-11-20, Mikel: «en mareas tampoco puedo retroceder»). -->
    <nav class="nav-cv" aria-label="Navegación"><a href="${region ? `/mareas/region/${region.slug}` : "/mareas"}">← Atrás: ${region ? escaparHtml(region.nombre) : "Mareas"}</a><a href="/">🗺️ Mapa</a><a href="/spots">Spots</a><a href="/especies">Especies</a><a href="/aprende">Aprende</a></nav>

    <div class="migas"><a href="/mareas">Todos los spots</a>${region ? ` → <a href="/mareas/region/${region.slug}">${escaparHtml(region.nombre)}</a>` : ""} → ${nombre}</div>
    <h1>Mareas hoy en ${escaparHtml(nombreBuscado)}: pleamar y bajamar</h1>
    ${PUEBLOS_ALIAS[spot.slug] ? `<p class="intro">${escaparHtml(PUEBLOS_ALIAS[spot.slug].frase)}</p>` : ""}
    ${propio.intro}
    <div class="actualizado">Datos reales, actualizados: ${new Date(spot.actualizado).toLocaleString("es-ES", { timeZone: zonaDeSpot(spot) })}</div>

    ${
      pleamar || bajamar
        ? `<div class="mareas-hoy">
      <div class="tarjeta"><div class="titulo">PRÓXIMA PLEAMAR</div><div class="valor">${pleamar ? escaparHtml(textoEvento(pleamar)) : "–"}</div></div>
      <div class="tarjeta"><div class="titulo">PRÓXIMA BAJAMAR</div><div class="valor">${bajamar ? escaparHtml(textoEvento(bajamar)) : "–"}</div></div>
    </div>`
        : ""
    }

    <div class="tarjetas">
      <div class="tarjeta"><div class="titulo">🌊 OLEAJE</div><div class="valor">${escaparHtml(oleajeTexto)}</div></div>
      <div class="tarjeta"><div class="titulo">💨 VIENTO</div><div class="valor">${escaparHtml(vientoTexto)}</div></div>
      <div class="tarjeta"><div class="titulo">🌙 MAREA AHORA</div><div class="valor">${escaparHtml(mareaTexto)}</div></div>
      ${tempAgua != null ? `<div class="tarjeta"><div class="titulo">🌡️ TEMPERATURA DEL AGUA</div><div class="valor">${tempAgua} °C</div></div>` : ""}
    </div>

    <h2 class="gancho">${escaparHtml(tituloGancho({ idioma: "es", tipo: "marea", nombre: spot.nombre, camara: spotConCamara(spot.slug) }))}</h2>
    <a class="cta" href="/login?alta=1">Prueba Costaviva 14 días gratis →</a>
    <p class="cta-sub">Sin tarjeta. Mapa completo, webcams en directo y diario de pesca. Después, 3,99 €/mes.</p>

    ${
      filasDia
        ? `<h2>Pleamares y bajamares hoy y mañana en ${nombre}</h2>
    <div class="tabla-envoltorio"><table>
      <thead><tr><th>DÍA</th><th>MAREA</th><th>HORA</th><th>ALTURA</th></tr></thead>
      <tbody>${filasDia}</tbody>
    </table></div>`
        : ""
    }

    ${propio.bloques}

    ${
      filasPrevision
        ? `<h2>Previsión de las próximas horas en ${nombre}</h2>
    <div class="tabla-envoltorio"><table>
      <thead><tr><th>HORA</th><th>OLEAJE</th><th>VIENTO</th><th>AGUA</th></tr></thead>
      <tbody>${filasPrevision}</tbody>
    </table></div>`
        : ""
    }

    ${marea?.coeficiente != null && marea.coeficienteSpot !== undefined ? `<p class="nota">${marea.coeficienteSpot ? `Coeficiente de este spot: ${escaparHtml(marea.coeficiente)}, según su marea de los últimos 15 días. No es el coeficiente nacional de las tablas de mareas, que es el mismo para toda la costa.` : `Coeficiente ${escaparHtml(marea.coeficiente)}, aproximado por la fase de la luna. No es el coeficiente nacional de las tablas de mareas.`}</p>` : ""}
    ${marea?.referencia ? `<p class="nota">Alturas sobre el cero del puerto de ${escaparHtml(marea.referencia.puerto)}, como en su tabla de mareas. Fuente: <a href="${escaparHtml(marea.referencia.url)}" rel="noopener">${escaparHtml(marea.referencia.fuente)}</a>.</p>` : ""}
    ${
      preguntas.length
        ? `<h2>Preguntas frecuentes sobre las mareas de ${nombre}</h2>
    ${preguntas.map((p) => `<h3 class="pregunta">${escaparHtml(p.q)}</h3><p class="respuesta">${escaparHtml(p.a)}</p>`).join("\n    ")}`
        : ""
    }
    <p class="nota">Costaviva es una app de condiciones costeras en tiempo real (oleaje, mareas, corriente, webcams, radar de lluvia) y diario de pesca, para toda la costa de España y Portugal. La marea, el oleaje y el viento de ${nombre} son gratis y no necesitan cuenta. Con la prueba gratuita de 14 días ves además el mapa completo, las webcams en directo de este spot y de otros, y llevas tu propio diario de pesca con los datos del momento de cada captura.</p>

    ${
      propio.bloques
        ? ""
        : `<div class="cercanos">
      <div class="titulo">SPOTS CERCANOS</div>
      <ul>
        ${spotsCercanos(todos, spot)
          .map((s) => `<li><a href="/mareas/${s.slug}">${escaparHtml(s.nombre)}</a></li>`)
          .join("")}
      </ul>
    </div>`
    }

    ${
      hermanos.length
        ? `<div class="cercanos">
      <div class="titulo">MÁS SPOTS EN ${escaparHtml(region.nombre.split(" (")[0].toUpperCase())}</div>
      <ul>
        ${hermanos.map((s) => `<li><a href="/mareas/${s.slug}">${escaparHtml(s.nombre)}</a></li>`).join("")}
      </ul>
      <p class="nota"><a href="/mareas/region/${region.slug}">Mareas en toda la región →</a></p>
    </div>`
        : ""
    }

    <p class="nota"><a href="/spots/${spot.slug}">Pesca en ${nombre}: especies, temporada, fondo y profundidad →</a></p>
    <p class="nota"><a href="/mareas">Ver todos los spots →</a></p>
  </div>
${BEACON_CF}
</body>
</html>`;
}

export async function onRequestGet(context) {
  const { request, params } = context;
  const slug = params.slug;
  // Nueva Zelanda: sus mareas (LINZ), en español (espejo de idiomas, 2026-11-20).
  const nz = mareaNZRespuesta(context, "es", slug);
  if (nz) return nz;

  if (!esSpotIberia(slug)) return paginaNoEncontrada(slug);
  // Caché del borde como /en y /pt (2026-11-21): antes cada visita volvía a
  // pedir y leer /prevision entero (CPU, cortes 1102 de Cloudflare) y, si
  // /prevision fallaba, la página daba 502.
  return conCache(context, async () => {
    // /prevision y lo de los bloques propios (especies, serie de /meteo), a la vez.
    const fijo = SPOTS.find((s) => s.slug === slug) || null;
    const [datos, cargado] = await Promise.all([
      pedirConLimite(new URL("/prevision", request.url).toString(), 8000, context),
      cargarValorMarea(context, fijo).catch(() => ({})),
    ]);
    const todos = datos?.spots || [];
    const spot = todos.find((s) => s.slug === slug);
    if (!spot || spot.error) {
      const vacio = { ...(fijo || {}), ...(spot || { slug, nombre: fijo?.nombre || nombreDeSlug(slug) }), bloques: [], marea: null };
      return { html: renderizarPagina(vacio, todos, valorMareaDe(vacio, datos, cargado), cargado.especiesDatos), ttl: TTL_SIN_DATOS_S };
    }
    return { html: renderizarPagina(spot, todos, valorMareaDe(spot, datos, cargado), cargado.especiesDatos), ttl: TTL_CON_DATOS_S };
  }, "valor-marea-1");
}

function nombreDeSlug(slug) {
  return String(slug).replace(/-/g, " ").replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}
