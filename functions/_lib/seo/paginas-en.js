// functions/_lib/seo/paginas-en.js
// Páginas públicas de Nueva Zelanda, SOLO en inglés, bajo /en/ (lanzamiento
// de NZ, 2026-10-11). Puro: recibe los datos y devuelve { titulo, html }.
// Tests en test/nz-region.test.js.
//
//   /en/spots                     índice de los spots de NZ por zona
//   /en/spots/region/<zona>       spots de una zona (zonas-nz.js)
//   /en/spots/<slug>              pesca en un spot: especies, normativa (solo
//                                 enlace a MPI + rāhui), reservas del DOC,
//                                 condiciones de hoy
//   /en/tides, /en/tides/region/<zona>, /en/tides/<slug>
//                                 mareas de LINZ (atribución y aviso de LINZ)
//   /en/species, /en/species/<slug>
//                                 especies de NZ (nombres en inglés y māori)
//
// Reglas de contenido (las de España, más las de NZ): ninguna cifra de
// normativa (tallas y cupos solo en MPI), siempre el aviso de rāhui, LINZ con
// la fórmula de obra adaptada ("This work is based on Toitū Te Whenua Land
// Information New Zealand data...", enlace a CC BY 4.0) y el aviso de
// que no son tablas oficiales, y nada interno ("heuristic", "pending"...).

import { preguntasSpotsRegion, preguntasMareasRegion, faqHtml, faqLd } from "./faq-region.js";
import { rutaIdioma } from "./idiomas.js";
import { DOMINIO, esc, documento, migasHtml, migasJsonLd, imagenOg, ctaArriba, PRECIO_NZ, TITULO_MAX } from "./base.js";
import { bloqueProfundidadNZ, bloqueCamarasNZ, bloqueCambiosTemporadaNZ } from "./extra-nz.js";
import { ZONAS_NZ, zonaDeSpotNZ } from "../nz/zonas-nz.js";
import { PUEBLOS_NZ } from "../nz/pueblos-nz.js";
import { AREAS_MPI, URL_APP_MPI, URL_REGLAS_MPI, normativaArea } from "../../../assets/js/normativa-nz.js";
import { ATRIBUCION_LINZ, AVISO_LINZ, URL_LICENCIA_LINZ } from "../nz/mareas-linz.js";
import { ATRIBUCION_DOC, URL_DOC_RESERVAS, sinPesca } from "../nz/reservas-doc.js";
import { slugEspecie } from "./datos.js";
import { descripcionMareaNZ } from "./descripcion-mareas.js";
import { mareaNZPropia, bloqueHoyNZ, textoMareaNZPropia } from "./mareas-nz-propias.js";
import { esPaua, textosPaua } from "./paua-nz.js";

export const ZONA_NZ = "Pacific/Auckland";
const ORG_LD = { "@type": "Organization", name: "Costaviva", url: `${DOMINIO}/`, logo: `${DOMINIO}/assets/iconos/icono-512.png` };
const MESES_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MESES_CORTOS_EN = MESES_EN.map((m) => m.slice(0, 3));
export const mesLargoEn = (m) => MESES_EN[m - 1];
const MODALIDADES = ["costa", "embarcacion", "submarina"];
export const NOMBRE_MODALIDAD_EN = { costa: "Shore fishing", embarcacion: "Boat fishing", submarina: "Spearfishing" };
const MODALIDAD_CORTA_EN = { costa: "from the shore", embarcacion: "from a boat", submarina: "spearfishing" };
const AVISO_RAHUI = "Rāhui (temporary closures placed by tangata whenua) can apply at any time and are not in any dataset: respect local signs and notices.";

// Atribución de LINZ (obra adaptada, frase literal de linz.govt.nz/copyright)
// con enlace a la licencia CC BY 4.0. Termina en punto.
export const ATRIBUCION_LINZ_HTML = `${esc(ATRIBUCION_LINZ)} Licence: <a href="${esc(URL_LICENCIA_LINZ)}" rel="noopener" target="_blank">CC BY 4.0</a>.`;

// Créditos del pie de todas las páginas /en/.
export const PIE_EN = `Marine weather: MET Norway (CC BY 4.0) and Generated using E.U. Copernicus Marine Service Information. Tides: ${ATRIBUCION_LINZ_HTML} ${esc(AVISO_LINZ)} ${esc(ATRIBUCION_DOC)}. Map data © OpenStreetMap contributors (ODbL). Fishing rules change: always check the official <a href="${esc(URL_REGLAS_MPI)}" rel="noopener" target="_blank">MPI fishing rules</a>.`;

// Spots de NZ = los de pais "nz". Especies de NZ = las de pais "nz".
export const spotsNZ = (spots) => (spots || []).filter((s) => s.pais === "nz");
export const especiesNZ = (datos) => (datos?.especies || []).filter((e) => e.pais === "nz");

// Mes en curso en Nueva Zelanda (1-12).
export function mesNZ(fecha = new Date()) {
  return Number(new Intl.DateTimeFormat("en-NZ", { timeZone: ZONA_NZ, month: "numeric" }).format(fecha));
}

// "All year", "Oct–Mar", "Jan–Feb, Jun".
export function textoMesesEn(meses) {
  const set = [...new Set(meses || [])].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
  if (!set.length) return "";
  if (set.length === 12) return "All year";
  const tramos = [];
  for (const m of set) {
    const t = tramos[tramos.length - 1];
    if (t && t[1] === m - 1) t[1] = m;
    else tramos.push([m, m]);
  }
  // Une diciembre con enero (temporadas que cruzan el año, como en el sur).
  if (tramos.length > 1 && tramos[0][0] === 1 && tramos[tramos.length - 1][1] === 12) {
    const ult = tramos.pop();
    tramos[0][0] = ult[0];
  }
  return tramos.map(([a, b]) => (a === b ? MESES_CORTOS_EN[a - 1] : `${MESES_CORTOS_EN[a - 1]}–${MESES_CORTOS_EN[b - 1]}`)).join(", ");
}

const listaY = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
export const nombreCientifico = (e) => String(e.cientifico || "").split(" (")[0].trim() || null;
export const nombreEn = (e) => e.nombres?.en || e.id;

function distanciaKm(a, b) {
  const R = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
export function cercanosNZ(todos, spot, n = 6) {
  return spotsNZ(todos).filter((s) => s.slug !== spot.slug)
    .map((s) => ({ ...s, km: distanciaKm(spot, s) })).sort((a, b) => a.km - b.km).slice(0, n);
}

// Mareas cercanas (2026-12-14): spots y pueblos de NZ (los pueblos solo
// tienen página de mareas), con su distancia. Enlaces entre vecinos.
export function cercanosMareaNZ(todos, lugar, n = 6) {
  return [...spotsNZ(todos), ...PUEBLOS_NZ].filter((s) => s.slug !== lugar.slug)
    .map((s) => ({ ...s, km: distanciaKm(lugar, s) })).sort((a, b) => a.km - b.km).slice(0, n);
}

// Especies de un spot de NZ por modalidad (área de MPI del spot).
export function especiesDeSpotNZ(datos, spot, mes) {
  const porModalidad = {};
  for (const m of MODALIDADES) {
    porModalidad[m] = especiesNZ(datos)
      .filter((e) => e.presencia?.[spot.region]?.meses?.length && e.modalidades?.[m]?.aplica === true)
      .map((e) => {
        const meses = e.presencia[spot.region].meses;
        return { id: e.id, slug: slugEspecie(e.id), nombre: nombreEn(e), maori: e.nombres?.mi || null, emoji: e.emoji || "🐟", temporada: textoMesesEn(meses), ahora: meses.includes(mes), meses };
      })
      .sort((a, b) => (b.ahora - a.ahora) || a.nombre.localeCompare(b.nombre, "en"));
  }
  return porModalidad;
}

// ---------------------------------------------------------------------------
// Piezas comunes
// ---------------------------------------------------------------------------
export function ctaEn(titulo = "Try Costaviva free for 14 days", precios = { mes: "€3.99", ano: "€34.99" }, href = "/login?alta=1") {
  return `<section class="cta" aria-label="Try Costaviva">
  <p class="cta-titulo">${esc(titulo)}</p>
  <ul class="cta-lista">
    <li>Hour-by-hour fishing index and the best window of the day</li>
    <li>Condition alerts and SOS with your location (dials 111 in New Zealand)</li>
    <li>Fishing log with the conditions of every catch</li>
    <li>Private groups to share spots and trips</li>
  </ul>
  <a class="cta-boton" href="${esc(href)}">Start free →</a>
  <p class="cta-sub">No card needed. Then ${precios.mes}/month or ${precios.ano}/year.</p>
</section>`;
}
// Páginas de NZ: precio en NZD (2026-11-28; antes decía euros).
// Destino (2026-12-14, medida nz-mareas-clics): /empieza en inglés, la
// entrada de NZ con los precios en NZD, en vez de /login?alta=1 (que en
// /en/ no llevaba ni idioma ni de dónde venía la persona). La campaña dice
// qué tipo de página fue; la fuente y el medio los añade el middleware según
// de dónde llegó la visita (hrefConOrigen de _lib/visitas.js). Sin fuente
// (entrada directa) /empieza no guarda origen, como antes.
export const hrefEmpiezaNZ = (campana = "seo-nz") => `/empieza?lang=en&utm_campaign=${campana}`;
const ctaNZ = (titulo, campana = "seo-nz") => ctaEn(titulo, { mes: PRECIO_NZ.mesEn, ano: PRECIO_NZ.anoEn }, hrefEmpiezaNZ(campana));

function bloqueNormativa(region) {
  const n = normativaArea(region);
  return `<section class="tarjeta aviso" aria-labelledby="t-normas"><h2 id="t-normas">Fishing rules</h2>
<p>Size limits, daily bag limits and closed areas change. Check the official rules before you go:</p>
<ul>${n ? `<li><a href="${esc(n.url)}" rel="noopener" target="_blank">MPI fishing rules: ${esc(n.area)} area</a></li>` : `<li><a href="${esc(URL_REGLAS_MPI)}" rel="noopener" target="_blank">MPI recreational fishing rules</a></li>`}
<li><a href="${esc(URL_APP_MPI)}" rel="noopener" target="_blank">NZ Fishing Rules app (MPI, free)</a></li></ul>
<p class="nota">${esc(AVISO_RAHUI)}</p></section>`;
}

function bloqueReservas(reservas) {
  if (!reservas?.length) return "";
  const li = (r) => `<li><strong>${esc(r.nombre)}</strong> ${r.km === 0 ? "(at this spot)" : `(about ${esc(String(r.km))} km away)`}</li>`;
  const cerradas = reservas.filter(sinPesca), fondo = reservas.filter((r) => !sinPesca(r));
  return `<section class="tarjeta aviso" aria-labelledby="t-reservas"><h2 id="t-reservas">${cerradas.length ? "No-fishing area nearby" : "Seafloor protection area nearby"}</h2>
${cerradas.length ? `<ul>${cerradas.map(li).join("")}</ul>
<p>No fishing and no taking of any marine life inside a marine reserve or a Hauraki Gulf high protection area.</p>` : ""}
${fondo.length ? `<ul>${fondo.map(li).join("")}</ul>
<p>In a seafloor protection area, line fishing, spearfishing and gathering by hand are allowed; bottom trawling, dredging and Danish seining are not.</p>` : ""}
<p>Check the exact boundary on the <a href="${esc(URL_DOC_RESERVAS)}" rel="noopener" target="_blank">Department of Conservation website</a> before fishing.</p>
<p class="nota">${esc(ATRIBUCION_DOC)}. Simplified outline, not an exact boundary.</p></section>`;
}

// "high tide 16:42 (2.9 m)", con "tomorrow" si es de mañana.
const textoEvento = (e) => `${e.manana ? "tomorrow " : ""}${e.hora} (${e.altura} m)`;
const tipoEn = (t) => (t === "pleamar" ? "High tide" : "Low tide");

function notaMareaLinz(puerto) {
  return `<p class="nota">${puerto ? `Tide port: ${esc(puerto.nombre)} (${esc(String(puerto.km))} km${puerto.metodo === "secundario" ? ", secondary port" : ""}). ` : ""}Heights above chart datum. ${ATRIBUCION_LINZ_HTML} ${esc(AVISO_LINZ)}</p>`;
}

function condicionesHoy(spotPrev, spot) {
  const b = spotPrev?.bloques?.[0];
  const m = spotPrev?.marea;
  if (!b && !m) {
    return `<section class="tarjeta hoy" aria-labelledby="t-hoy"><h2 id="t-hoy">Today's conditions</h2>
<p class="nota">Today's data for this spot is not available right now. Try again in a few minutes or see the <a href="/en/tides/${esc(spot.slug)}">tide times</a>.</p></section>`;
  }
  const f = (x) => String(Math.round(x * 10) / 10);
  const celda = (etq, val, det) => (val ? `<div class="dato"><span class="dato-etq">${etq}</span><span class="dato-val">${esc(val)}</span>${det ? `<span class="dato-det">${esc(det)}</span>` : ""}</div>` : "");
  const ola = b?.altura ? `${f(b.altura[0])}–${f(b.altura[1])} m` : null;
  const olaDet = [b?.periodo ? `${b.periodo} s` : null, b?.dirOla ? `from ${b.dirOla.split(" ")[0]}` : null].filter(Boolean).join(" · ");
  const viento = b?.viento != null ? `${b.viento} km/h` : null;
  const marea = m?.altura != null ? `${f(m.altura)} m ${m.tendencia === "subiendo" ? "▲ rising" : m.tendencia === "bajando" ? "▼ falling" : ""}`.trim() : null;
  const mareaDet = (m?.proximas || []).slice(0, 2).map((e) => `${e.tipo === "pleamar" ? "high" : "low"} ${e.manana ? "tomorrow " : ""}${e.hora}`).join(" · ");
  const hora = spotPrev?.actualizado ? new Date(spotPrev.actualizado).toLocaleString("en-NZ", { timeZone: ZONA_NZ, hour: "2-digit", minute: "2-digit" }) : null;
  return `<section class="tarjeta hoy" aria-labelledby="t-hoy">
<h2 id="t-hoy">Today's conditions${hora ? ` <small>(${esc(hora)})</small>` : ""}</h2>
<div class="datos">${celda("Waves", ola, olaDet)}${celda("Wind", viento, b?.dirViento ? `from ${b.dirViento}` : null)}${celda("Tide", marea, mareaDet)}${celda("Water", b?.tempAgua != null ? `${f(b.tempAgua)} °C` : null, null)}</div>
${m ? notaMareaLinz(m.puerto) : ""}
<p class="nota">The hour-by-hour window, the best times for each species and alerts are in the Costaviva app. Full tide times: <a href="/en/tides/${esc(spot.slug)}">${esc(spot.nombre)} tides</a>.</p>
</section>`;
}

// Las páginas de NZ existen también en español y portugués (paginas-nz.js,
// espejo de idiomas 2026-11-20).
const ALTERNOS_NZ_EN = ["es", "en", "pt"];
function documentoEn({ titulo, descripcion, ruta, cuerpo, ld, imagen = imagenOg("spots"), imagenAlt = "Costaviva: live fishing conditions in New Zealand", ogTipo, alternos = ["en"] }) {
  return documento({ titulo, descripcion, ruta, cuerpo, ld, imagen, imagenAlt, ogTipo, idioma: "en", alternos, pie: PIE_EN });
}

// ---------------------------------------------------------------------------
// /en/spots/<slug>
// ---------------------------------------------------------------------------
export function introSpotNZ(spot, porModalidad, mes) {
  const zona = zonaDeSpotNZ(spot);
  const area = AREAS_MPI[spot.region]?.nombre;
  const partes = [`${spot.nombre} is one of the New Zealand fishing spots Costaviva follows${zona ? `, in ${zona.nombre}` : ""}${area ? ` (MPI ${area} fishing area)` : ""}.`];
  partes.push(`Fished ${listaY(spot.modalidades.map((m) => MODALIDAD_CORTA_EN[m]).filter(Boolean))}.`);
  const ahora = [...new Map(MODALIDADES.flatMap((m) => porModalidad[m]).filter((e) => e.ahora && e.meses.length < 12).map((e) => [e.id, e.nombre.toLowerCase()])).values()];
  if (ahora.length) partes.push(`In ${mesLargoEn(mes)} it is the season for ${listaY(ahora.slice(0, 4))}.`);
  if (spot.puerto_linz) partes.push(`Tides from LINZ predictions for ${spot.puerto_linz.nombre}.`);
  return partes.join(" ");
}

// Una sola tabla de especies con sus modalidades (2026-10-11, SEO): las tres
// listas repetían las mismas especies, iguales en todo el área MPI.
function tablaEspeciesEn(porModalidad) {
  const filas = new Map();
  for (const m of MODALIDADES) {
    for (const e of porModalidad[m] || []) {
      if (!filas.has(e.id)) filas.set(e.id, { ...e, modos: new Set() });
      filas.get(e.id).modos.add(m);
    }
  }
  const lista = [...filas.values()].sort((a, b) => ((b.ahora && b.meses.length < 12) - (a.ahora && a.meses.length < 12)) || a.nombre.localeCompare(b.nombre, "en"));
  if (!lista.length) return `<p class="nota">No species listed for this spot.</p>`;
  const marca = (si) => (si ? `<span aria-label="yes">✓</span>` : `<span aria-label="no">–</span>`);
  return `<div class="tabla-env"><table class="tabla-especies"><thead><tr><th scope="col">Species</th><th scope="col">Season</th>${MODALIDADES.map((m) => `<th scope="col">${esc(NOMBRE_MODALIDAD_EN[m])}</th>`).join("")}</tr></thead><tbody>
${lista.map((e) => `<tr${e.ahora && e.meses.length < 12 ? ' class="ahora"' : ""}><th scope="row"><a href="/en/species/${esc(e.slug)}"><span aria-hidden="true">${esc(e.emoji)}</span> ${esc(e.nombre)}</a>${e.maori ? ` <span class="nota">${esc(e.maori)}</span>` : ""}</th><td>${esc(e.temporada)}</td>${MODALIDADES.map((m) => `<td>${marca(e.modos.has(m))}</td>`).join("")}</tr>`).join("\n")}
</tbody></table></div>`;
}

export const kmTexto = (km) => String(km < 10 ? Math.round(km * 10) / 10 : Math.round(km));

// Título y descripción propios de alguna ficha de spot de NZ, según lo que
// se busca en Search Console (medida mareas-nz-kawakawa-ctr, 2026-12-12).
// Solo lo que la página enseña con sus datos: Kawakawa Bay lleva la tabla
// de especies del área MPI (pargo, kingfish y kahawai, desde costa y barco),
// la profundidad de GEBCO («lo que alcanza un barco que sale de aquí»), olas,
// viento y agua de hoy (MET Norway/Copernicus), mareas de LINZ, normas de MPI
// y spots cercanos. «kawakawa bay boat ramp» no: en OSM el punto del spot es
// un muelle (man_made=pier), no una rampa, y la página no habla de rampas.
// test/mareas-nz-kawakawa.test.js comprueba que cada promesa está en la página.
export const SPOT_NZ_PROPIO = {
  "nz-kawakawa-bay": {
    titulo: "Kawakawa Bay fishing: what to catch, tides & marine weather today | Costaviva",
    descripcion: "Fishing at Kawakawa Bay, Hauraki Gulf: snapper, kingfish, kahawai and more from the shore or a boat, depth offshore, LINZ tides, today's waves, wind and water temperature, and nearby spots.",
  },
};

export function paginaSpotNZ(spot, todos, d) {
  const { especiesDatos, spotPrev, reservas, profundidad, mes } = d;
  const zona = zonaDeSpotNZ(spot);
  const porModalidad = especiesDeSpotNZ(especiesDatos, spot, mes);
  const intro = introSpotNZ(spot, porModalidad, mes);
  const ruta = `/spots/${spot.slug}`;
  const propio = SPOT_NZ_PROPIO[spot.slug];
  const titulo = propio?.titulo || `Fishing at ${spot.nombre}, NZ: species, season, tides and today's conditions | Costaviva`;
  const descripcion = propio?.descripcion || `Fishing at ${spot.nombre}${zona ? ` (${zona.nombre})` : ""}, New Zealand: what to catch from the shore, from a boat and spearfishing, season by month, LINZ tides, today's waves and wind, and links to the MPI fishing rules.`;
  const migas = [{ nombre: "Spots", ruta: "/en/spots" }, ...(zona ? [{ nombre: zona.nombre, ruta: `/en/spots/region/${zona.slug}` }] : []), { nombre: spot.nombre, ruta: rutaIdioma(ruta, "en") }];
  const ld = [
    {
      "@context": "https://schema.org", "@type": ["Place", "TouristAttraction"], name: `Fishing at ${spot.nombre}`, description: intro,
      url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, geo: { "@type": "GeoCoordinates", latitude: spot.lat, longitude: spot.lon }, touristType: "Recreational fishing",
      containedInPlace: { "@type": "Place", name: zona ? `${zona.nombre}, New Zealand` : "New Zealand" },
    },
    migasJsonLd(migas),
  ];
  const cercanos = cercanosNZ(todos, spot, 6);
  // Pueblos con página de mareas (sin spot) a menos de 25 km (2027-01-01:
  // Manukau Heads → Clarks Beach).
  const pueblosCerca = PUEBLOS_NZ.map((p) => ({ ...p, km: distanciaKm(spot, p) })).filter((p) => p.km <= 25).sort((a, b) => a.km - b.km);
  const cuerpo = `${migasHtml(migas, "en")}
<h1>Fishing at ${esc(spot.nombre)}</h1>
<p class="intro">${esc(intro)}</p>
${condicionesHoy(spotPrev, spot)}
${ctaArriba("en", "spot", hrefEmpiezaNZ("seo-nz-spots"))}
${bloqueReservas(reservas)}
<section aria-labelledby="t-especies"><h2 id="t-especies">What you can catch at ${esc(spot.nombre)}</h2>
<p class="nota">Species of the MPI ${esc(AREAS_MPI[spot.region]?.nombre || "")} area and their season. Highlighted: in season in ${esc(mesLargoEn(mes))}.</p>
${tablaEspeciesEn(porModalidad)}</section>
${bloqueProfundidadNZ(profundidad, spot.slug, "en")}
${bloqueCamarasNZ(spot.slug, "en")}
${bloqueNormativa(spot.region)}
${ctaNZ(`Fish smarter at ${spot.nombre}`, "seo-nz-spots")}
<section aria-labelledby="t-cerca"><h2 id="t-cerca">Nearby spots</h2>
<ul class="cercanos">${cercanos.map((s) => `<li><a href="/en/spots/${esc(s.slug)}">${esc(s.nombre)}</a> <span class="nota">${kmTexto(s.km)} km</span> · <a href="/en/tides/${esc(s.slug)}">tides</a></li>`).join("")}</ul>
${pueblosCerca.length ? `<p>Tide times nearby: ${pueblosCerca.map((p) => `<a href="/en/tides/${esc(p.slug)}">${esc(p.nombre)} tides</a> <span class="nota">${kmTexto(p.km)} km</span>`).join(" · ")}</p>` : ""}
${zona ? `<p><a href="/en/spots/region/${esc(zona.slug)}">All spots in ${esc(zona.nombre)} →</a></p>` : ""}
</section>`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, imagenAlt: `Fishing at ${spot.nombre} with Costaviva`, alternos: ALTERNOS_NZ_EN }) };
}

// ---------------------------------------------------------------------------
// /en/spots y /en/spots/region/<zona>
// ---------------------------------------------------------------------------
const listaSpotsEn = (spots, base) => `<ul class="lista-spots">${spots.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "en"))
  .map((s) => `<li><a href="${base}/${esc(s.slug)}">${esc(s.nombre)}</a></li>`).join("")}</ul>`;

export function paginaIndiceSpotsNZ(todos) {
  const nz = spotsNZ(todos);
  const ruta = "/spots";
  // 2026-11-20, GSC: «top fishing spots in new zealand» 39 impresiones en 28 días, sin clics.
  const titulo = `Best fishing spots in New Zealand: ${nz.length} top places to fish | Costaviva`;
  const descripcion = `${nz.length} fishing spots around New Zealand: what to catch at each one and when, LINZ tide times, today's waves and wind, and the MPI fishing rules for its area.`;
  const migas = [{ nombre: "Spots", ruta: "/en/spots" }];
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: titulo, url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, inLanguage: "en", publisher: ORG_LD }, migasJsonLd(migas)];
  const cuerpo = `${migasHtml(migas, "en")}
<h1>Best fishing spots in New Zealand</h1>
<p class="intro">Pick a spot to see what you can catch there from the shore, from a boat or spearfishing, in which months, the tide times and today's conditions. You can also browse <a href="/en/species">by species</a> or check <a href="/en/tides">tides today</a>.</p>
${ZONAS_NZ.map((z) => {
    const del = nz.filter((s) => s.zona === z.zona);
    if (!del.length) return "";
    return `<section aria-labelledby="t-${z.slug}"><h2 id="t-${z.slug}"><a href="/en/spots/region/${z.slug}">${esc(z.nombre)}</a> <small>(${del.length})</small></h2>${listaSpotsEn(del, "/en/spots")}</section>`;
  }).join("\n")}
${ctaNZ()}
<p class="nota">Fishing in Spain or Portugal? <a href="/spots" hreflang="es">Spots in Spain and Portugal (in Spanish)</a>.</p>`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, alternos: ["es", "en", "pt"] }) };
}

export function paginaZonaSpotsNZ(zona, todos, especiesDatos, mes) {
  const del = spotsNZ(todos).filter((s) => s.zona === zona.zona);
  const ruta = `/spots/region/${zona.slug}`;
  const areas = new Set(del.map((s) => s.region));
  const deTemporada = especiesNZ(especiesDatos)
    .filter((e) => [...areas].some((a) => e.presencia?.[a]?.meses?.includes(mes)))
    .map((e) => ({ slug: slugEspecie(e.id), nombre: nombreEn(e) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "en"));
  const titulo = `Fishing in ${zona.nombre}, NZ: ${del.length} spots, species and season | Costaviva`;
  const descripcion = `Fishing spots in ${zona.nombre}, New Zealand (${del.length}) and species in season in ${mesLargoEn(mes)}: ${deTemporada.slice(0, 5).map((e) => e.nombre.toLowerCase()).join(", ")}. LINZ tides and today's conditions.`;
  const migas = [{ nombre: "Spots", ruta: "/en/spots" }, { nombre: zona.nombre, ruta: rutaIdioma(ruta, "en") }];
  const preguntas = preguntasSpotsRegion({ deTemporada, regionSlug: zona.slug, lugar: zona.nombre, mes: mesLargoEn(mes), idioma: "en" });
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: titulo, url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, inLanguage: "en", about: { "@type": "Place", name: `${zona.nombre}, New Zealand` } }, migasJsonLd(migas), ...(preguntas.length ? [faqLd(preguntas, "en")] : [])];
  const cuerpo = `${migasHtml(migas, "en")}
<h1>Fishing in ${esc(zona.nombre)}</h1>
<p class="intro">${del.length} fishing spots in ${esc(zona.nombre)}. For each one: species by kind of fishing and season, tide times and today's conditions. Tides for the area: <a href="/en/tides/region/${esc(zona.slug)}">${esc(zona.nombre)} tides</a>.</p>
${listaSpotsEn(del, "/en/spots")}
<section aria-labelledby="t-temp"><h2 id="t-temp">In season in ${esc(mesLargoEn(mes))}</h2>
<ul class="chips">${deTemporada.map((e) => `<li><a href="/en/species/${esc(e.slug)}">${esc(e.nombre)}</a></li>`).join("")}</ul></section>
${bloqueCambiosTemporadaNZ({ especies: especiesNZ(especiesDatos), areas, mes, mesTexto: mesLargoEn(mes), idioma: "en", enlace: (e) => ({ href: `/en/species/${slugEspecie(e.id)}`, nombre: nombreEn(e) }) })}
${[...areas].map((a) => bloqueNormativa(a)).slice(0, 1).join("")}
${faqHtml(preguntas, "en")}
${ctaNZ()}
<p><a href="/en/spots">All of New Zealand →</a></p>`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, imagenAlt: `Fishing in ${zona.nombre} with Costaviva`, alternos: ALTERNOS_NZ_EN }) };
}

// ---------------------------------------------------------------------------
// /en/tides/<slug>, /en/tides, /en/tides/region/<zona>
// ---------------------------------------------------------------------------
// Pleamares y bajamares de hoy y mañana (hora de NZ) a partir de los eventos
// de LINZ del puerto: [{ dia: "today"|"tomorrow", tipo, hora, altura }].
// Formateadores creados una sola vez: crear un Intl.DateTimeFormat por
// evento (2.800 por puerto y año) costaba 0,5-1,7 s de CPU por página y el
// Worker cortaba con "Error 1102" (503) — medido el 2026-10-11 en 9 de 166
// páginas /en/ servidas a un rastreador.
const FMT_FECHA_NZ = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_NZ, year: "numeric", month: "2-digit", day: "2-digit" });
const FMT_HORA_NZ = new Intl.DateTimeFormat("en-GB", { timeZone: ZONA_NZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const DIA_MS = 24 * 3600 * 1000;

export function mareasDiasNZ(eventos, ahora = Date.now()) {
  const fecha = (t) => FMT_FECHA_NZ.format(new Date(t));
  const hora = (t) => FMT_HORA_NZ.format(new Date(t));
  const hoy = fecha(ahora);
  const manana = fecha(ahora + 36 * 3600 * 1000) === hoy ? fecha(ahora + 48 * 3600 * 1000) : fecha(ahora + DIA_MS);
  // Hoy y mañana (hora de NZ) caen siempre entre ayer y pasado mañana: solo
  // se formatean esos eventos.
  return (eventos || [])
    .filter((e) => e.t > ahora - 2 * DIA_MS && e.t < ahora + 3 * DIA_MS)
    .filter((e) => [hoy, manana].includes(fecha(e.t)))
    .map((e) => ({ dia: fecha(e.t) === hoy ? "today" : "tomorrow", fechaISO: fecha(e.t), tipo: e.tipo, hora: hora(e.t), altura: Math.round(e.h * 100) / 100, pasada: e.t < ahora }));
}

// Los próximos 7 días (hoy incluido, hora de NZ) de un puerto de LINZ, para
// la tabla «next 7 days» (2026-12-14, medida nz-mareas-clics: «kawhia tides
// next 7 days», «… tides tomorrow»). [{ fechaISO, pleamares: [{hora,
// altura}], bajamares: [...] }]. Solo formatea los eventos de esos días
// (~28): la lista del puerto ya está memorizada (eventosDePuerto).
export function mareasSemanaNZ(eventos, ahora = Date.now(), n = 7) {
  const fecha = (t) => FMT_FECHA_NZ.format(new Date(t));
  const hora = (t) => FMT_HORA_NZ.format(new Date(t));
  const hoy = fecha(ahora);
  const porDia = new Map();
  for (const e of eventos || []) {
    if (!(e.t > ahora - DIA_MS && e.t < ahora + (n + 1) * DIA_MS)) continue;
    const f = fecha(e.t);
    if (f < hoy) continue;
    if (!porDia.has(f)) {
      if (porDia.size >= n) continue;
      porDia.set(f, { fechaISO: f, pleamares: [], bajamares: [] });
    }
    porDia.get(f)[e.tipo === "pleamar" ? "pleamares" : "bajamares"].push({ hora: hora(e.t), altura: Math.round(e.h * 10) / 10 });
  }
  return [...porDia.values()];
}

// Título de /en/tides/nz-* (2026-12-12, medida mareas-nz-kawakawa-ctr). El
// de 2026-11-28 («X tides today and tomorrow: high & low tide times», por
// «kawakawa bay tides», «… tomorrow», «high tide … today») no dio clics en
// dos semanas: Kawakawa Bay, ~270 impresiones en posición ~10 y 0 clics.
// Ahora «&» y el motivo de la visita, la pesca. El más largo que quepa en
// TITULO_MAX sin la marca; si no cabe ninguno, el último y acortarTitulo()
// recorta la cola como siempre.
//
// 2026-12-14 (medida nz-mareas-clics; la de arriba no llegó a medir nada:
// Search Console va con 3 días de retraso): las búsquedas son «kawakawa bay
// tides», «high tide kawakawa bay today», «… tides tomorrow», «… tide times»,
// «kawhia tides next 7 days»; nadie busca «for fishing». Ahora, si cabe, la
// tabla de 7 días que la página enseña (mareasSemanaNZ).
export function tituloMareaNZ(nombre) {
  const opciones = [
    `${nombre} tides: today, tomorrow & 7-day high & low tide times`,
    `${nombre} tides today & tomorrow: high & low tide times`,
    `${nombre} tides today, tomorrow & next 7 days`,
    `${nombre} tides today & tomorrow`,
  ];
  return `${opciones.find((t) => t.length <= TITULO_MAX) || opciones[opciones.length - 1]} | Costaviva`;
}

export function paginaMareaNZ(spot, todos, d) {
  const { spotPrev, dias = [] } = d;
  const m = spotPrev?.marea || null;
  const zona = zonaDeSpotNZ(spot);
  const ruta = `/mareas/${spot.slug}`; // → /en/tides/… (rutaIdioma)
  const pleamar = m?.proximas?.find((e) => e.tipo === "pleamar");
  const bajamar = m?.proximas?.find((e) => e.tipo === "bajamar");
  // Título: tituloMareaNZ(). Descripción sin horas ni valores (2026-12-12,
  // fin de mareas-nz-hoy-y-manana): descripcionMareaNZ() de
  // descripcion-mareas.js. Las horas siguen en la página.
  // Kawakawa Bay y Clarks Beach (2027-01-01): título, descripción, h1 y
  // texto propios (mareas-nz-propias.js, medida mareas-nz-kawakawa-clarks).
  const propia = mareaNZPropia(spot.slug);
  const titulo = propia ? `${propia.titulo} | Costaviva` : tituloMareaNZ(spot.nombre);
  const descripcion = propia?.descripcion || descripcionMareaNZ(spot.nombre, "en", { pueblo: spot.pueblo });
  const migas = [{ nombre: "Tides", ruta: "/en/tides" }, ...(zona ? [{ nombre: zona.nombre, ruta: `/en/tides/region/${zona.slug}` }] : []), { nombre: spot.nombre, ruta: rutaIdioma(ruta, "en") }];
  const ld = [
    { "@context": "https://schema.org", "@type": "Place", name: spot.nombre, geo: { "@type": "GeoCoordinates", latitude: spot.lat, longitude: spot.lon }, url: `${DOMINIO}${rutaIdioma(ruta, "en")}` },
    { "@context": "https://schema.org", "@type": "WebPage", name: titulo, url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, inLanguage: "en", isPartOf: { "@type": "WebSite", name: "Costaviva", url: `${DOMINIO}/` }, about: { "@type": "Place", name: spot.nombre } },
    migasJsonLd(migas),
  ];
  const tabla = dias.length
    ? `<div class="tabla-env"><table><thead><tr><th scope="col">Day</th><th scope="col">Tide</th><th scope="col">Time (NZ)</th><th scope="col">Height</th></tr></thead><tbody>
${dias.map((e) => `<tr${e.pasada ? ' class="nota"' : ""}><td>${e.dia === "today" ? "Today" : "Tomorrow"}</td><td>${tipoEn(e.tipo)}</td><td>${esc(e.hora)}</td><td>${e.altura} m</td></tr>`).join("")}
</tbody></table></div>`
    : `<p class="nota">Tide times are not available for this spot right now.</p>`;
  const filas = (spotPrev?.bloques || []).map((x) => `<tr><td>${esc(x.hora)}</td><td>${x.altura?.[0]}–${x.altura?.[1]} m</td><td>${x.viento ?? "–"} km/h ${esc(x.dirViento ?? "")}</td><td>${x.tempAgua != null ? `${x.tempAgua} °C` : "–"}</td></tr>`).join("");
  const cercanos = cercanosMareaNZ(todos, spot, 6);
  const sobre = propia ? textoMareaNZPropia(spot, propia, cercanosMareaNZ(todos, spot, 40)) : "";
  const cuerpo = `${migasHtml(migas, "en")}
<h1>${esc(propia?.h1 || `${spot.nombre} tide times today and tomorrow`)}</h1>
${spot.pueblo ? `<p class="intro">High and low tides at ${esc(spot.nombre)} from the official LINZ predictions for ${esc(spot.puerto_linz.nombre)}, the tide port at ${esc(spot.nombre)} itself.</p>` : ""}
${propia ? bloqueHoyNZ(spot.nombre, dias) : ""}
${m ? `<section class="tarjeta hoy" aria-labelledby="t-ahora"><h2 id="t-ahora">Tide now</h2>
<div class="datos"><div class="dato"><span class="dato-etq">Now</span><span class="dato-val">${esc(String(m.altura))} m ${m.tendencia === "subiendo" ? "▲ rising" : m.tendencia === "bajando" ? "▼ falling" : ""}</span></div>
${pleamar ? `<div class="dato"><span class="dato-etq">Next high tide</span><span class="dato-val">${esc(textoEvento(pleamar))}</span></div>` : ""}
${bajamar ? `<div class="dato"><span class="dato-etq">Next low tide</span><span class="dato-val">${esc(textoEvento(bajamar))}</span></div>` : ""}</div></section>` : ""}
${ctaArriba("en", "marea", hrefEmpiezaNZ("seo-nz-tides"))}
<section aria-labelledby="t-tabla"><h2 id="t-tabla">High and low tides today and tomorrow</h2>
${tabla}
${notaMareaLinz(m?.puerto || (spot.puerto_linz ? { ...spot.puerto_linz, metodo: spot.puerto_linz.tabla ? "tabla" : "secundario" } : null))}</section>
${filas ? `<section aria-labelledby="t-prev"><h2 id="t-prev">Waves and wind for the next hours</h2>
<div class="tabla-env"><table><thead><tr><th scope="col">Time</th><th scope="col">Waves</th><th scope="col">Wind</th><th scope="col">Water</th></tr></thead><tbody>${filas}</tbody></table></div>
<p class="nota">Marine weather: MET Norway (CC BY 4.0) and Generated using E.U. Copernicus Marine Service Information. Model forecast, offshore values may differ at the shore.</p></section>` : ""}
${ctaNZ(spot.pueblo ? undefined : `Plan your fishing at ${spot.nombre}: hour-by-hour fishing index`, "seo-nz-tides")}
${sobre}
<section aria-labelledby="t-cerca"><h2 id="t-cerca">Tides at nearby spots</h2>
<ul class="chips">${cercanos.map((s) => `<li><a href="/en/tides/${esc(s.slug)}">${esc(s.nombre)} tides</a> <span class="nota">${kmTexto(s.km)} km</span></li>`).join("")}</ul>
${zona ? `<p><a href="/en/tides/region/${esc(zona.slug)}">All tides in ${esc(zona.nombre)} →</a></p>` : ""}</section>
${spot.pueblo
    ? `<p><a href="/en/spots/${esc(spot.spotCercano.slug)}">Nearest fishing spot: ${esc(spot.spotCercano.nombre)} (${esc(String(spot.spotCercano.km))} km): species, season and rules →</a></p>`
    : `<p><a href="/en/spots/${esc(spot.slug)}">Fishing at ${esc(spot.nombre)}: species, season and rules →</a></p>`}`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, imagen: imagenOg("mareas"), imagenAlt: `${spot.nombre} tide times`, alternos: ALTERNOS_NZ_EN }) };
}

export function paginaIndiceMareasNZ(todos) {
  const nz = spotsNZ(todos);
  const ruta = "/mareas";
  const titulo = `Tide times today in New Zealand: ${nz.length} fishing spots | Costaviva`;
  const descripcion = `High and low tide times today for ${nz.length} fishing spots around New Zealand, from LINZ tide predictions, with waves and wind. Free, no account needed.`;
  const migas = [{ nombre: "Tides", ruta: "/en/tides" }];
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: titulo, url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, inLanguage: "en", publisher: ORG_LD }, migasJsonLd(migas)];
  const cuerpo = `${migasHtml(migas, "en")}
<h1>Tide times today in New Zealand</h1>
<p class="intro">High and low tides today and tomorrow at ${nz.length} fishing spots, from the official LINZ predictions for the nearest standard or secondary port.</p>
${ZONAS_NZ.map((z) => {
    const del = nz.filter((s) => s.zona === z.zona);
    if (!del.length) return "";
    return `<section aria-labelledby="t-${z.slug}"><h2 id="t-${z.slug}"><a href="/en/tides/region/${z.slug}">${esc(z.nombre)}</a> <small>(${del.length})</small></h2>${listaSpotsEn(del, "/en/tides")}</section>`;
  }).join("\n")}
<p class="nota">${ATRIBUCION_LINZ_HTML} ${esc(AVISO_LINZ)}</p>
${ctaNZ()}`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, imagen: imagenOg("mareas"), imagenAlt: "Tide times in New Zealand", alternos: ["es", "en", "pt"] }) };
}

export function paginaZonaMareasNZ(zona, todos, spotsPrev = []) {
  const del = spotsNZ(todos).filter((s) => s.zona === zona.zona);
  const ruta = `/mareas/region/${zona.slug}`; // → /en/tides/region/…
  const titulo = `${zona.nombre} tide times today: ${del.length} fishing spots | Costaviva`;
  const descripcion = `Tide times today in ${zona.nombre}, New Zealand: high and low tides at ${del.length} fishing spots from LINZ predictions, with waves and wind.`;
  const migas = [{ nombre: "Tides", ruta: "/en/tides" }, { nombre: zona.nombre, ruta: rutaIdioma(ruta, "en") }];
  // Preguntas frecuentes con las mareas de LINZ de los spots de la zona.
  const slugs = new Set(del.map((s) => s.slug));
  const preguntas = preguntasMareasRegion({ spots: (spotsPrev || []).filter((s) => slugs.has(s.slug)), regionSlug: zona.slug, lugar: zona.nombre, idioma: "en", conTabla: false });
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: titulo, url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, inLanguage: "en", about: { "@type": "Place", name: `${zona.nombre}, New Zealand` } }, migasJsonLd(migas), ...(preguntas.length ? [faqLd(preguntas, "en")] : [])];
  const cuerpo = `${migasHtml(migas, "en")}
<h1>${esc(zona.nombre)} tide times today</h1>
<p class="intro">Tides at ${del.length} fishing spots in ${esc(zona.nombre)}. Fishing guide for the area: <a href="/en/spots/region/${esc(zona.slug)}">fishing in ${esc(zona.nombre)}</a>.</p>
<section aria-labelledby="t-pueblos"><h2 id="t-pueblos">Tide times today by town</h2>
<ul class="chips">${[...del, ...PUEBLOS_NZ.filter((p) => p.zona === zona.zona)].sort((a, b) => a.nombre.localeCompare(b.nombre, "en")).map((s) => `<li><a href="/en/tides/${esc(s.slug)}">${esc(s.nombre)} tide times</a></li>`).join("")}</ul></section>
<p class="nota">${ATRIBUCION_LINZ_HTML} ${esc(AVISO_LINZ)}</p>
${faqHtml(preguntas, "en")}
${ctaNZ()}
<p><a href="/en/tides">All of New Zealand →</a></p>`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, imagen: imagenOg("mareas"), imagenAlt: `${zona.nombre} tide times`, alternos: ALTERNOS_NZ_EN }) };
}

// ---------------------------------------------------------------------------
// /en/species/<slug> y /en/species
// ---------------------------------------------------------------------------
export function fichaEspecieNZ(e, todos, mes) {
  const areas = Object.keys(AREAS_MPI).filter((a) => e.presencia?.[a]?.meses?.length);
  const temporada = areas.map((a) => ({
    area: a, nombre: AREAS_MPI[a].nombre, url: AREAS_MPI[a].url,
    texto: textoMesesEn(e.presencia[a].meses), ahora: e.presencia[a].meses.includes(mes),
    freza: e.freza?.por_region?.[a]?.meses?.length ? textoMesesEn(e.freza.por_region[a].meses) : null,
  }));
  const modalidades = MODALIDADES.filter((m) => e.modalidades?.[m]?.aplica === true);
  const habitat = e.habitat?.verificado && e.habitat?.valor_en ? e.habitat.valor_en : null;
  const prof = e.profundidad_m?.verificado && Array.isArray(e.profundidad_m.valor) ? e.profundidad_m : null;
  const notaFreza = Object.values(e.freza?.por_region || {}).map((f) => f?.nota_en).find(Boolean) || null;
  const spots = spotsNZ(todos).filter((s) => areas.includes(s.region));
  const porZona = ZONAS_NZ.map((z) => ({ ...z, spots: spots.filter((s) => s.zona === z.zona) })).filter((z) => z.spots.length);
  return { id: e.id, slug: slugEspecie(e.id), emoji: e.emoji || "🐟", nombre: nombreEn(e), maori: e.nombres?.mi || null, cientifico: nombreCientifico(e), temporada, modalidades, habitat, prof, notaFreza, porZona };
}

export function paginaEspecieNZ(e, especiesDatos, todos, mes) {
  const f = fichaEspecieNZ(e, todos, mes);
  const ruta = `/especies/${f.slug}`; // → /en/species/…
  // 2026-12-31: sin repetir el nombre maorí si ya va en el inglés («Pāua
  // (blackfoot) (Pāua)»); pāua sale por «is paua and abalone the same».
  const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const conMaori = f.maori && !sinTildes(f.nombre).includes(sinTildes(f.maori));
  // 2027-01-02 (medida especie-nz-paua): pāua con título, descripción, h1 y
  // llamada propios (paua-nz.js); los bloques los añade conPauaNZ.
  const P = esPaua(e) ? textosPaua("en") : null;
  const titulo = P ? P.titulo : `${f.nombre}${conMaori ? ` (${f.maori})` : ""}: where and when to catch it in NZ | Costaviva`;
  const descripcion = P ? P.desc : `${f.nombre}${f.cientifico ? ` (${f.cientifico})` : ""} in New Zealand: season by MPI fishing area, how it is fished, habitat and the spots where you can catch it. Size and bag limits: MPI.`;
  const migas = [{ nombre: "Species", ruta: "/en/species" }, { nombre: f.nombre, ruta: rutaIdioma(ruta, "en") }];
  const intro = `${f.nombre}${f.maori ? ` (te reo Māori: ${f.maori})` : ""}${f.cientifico ? `, ${f.cientifico}` : ""}. ${P ? P.modos : f.modalidades.length ? `Fished ${listaY(f.modalidades.map((m) => MODALIDAD_CORTA_EN[m]))}.` : ""}${f.temporada.some((t) => t.ahora) ? ` In ${mesLargoEn(mes)} it is in season in ${listaY(f.temporada.filter((t) => t.ahora).map((t) => t.nombre))}.` : ""}`;
  const ld = [
    { "@context": "https://schema.org", "@type": "WebPage", name: titulo, url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, inLanguage: "en", description: intro, dateModified: especiesDatos.version || undefined,
      about: { "@type": "Thing", name: f.nombre, alternateName: [f.maori, f.cientifico].filter(Boolean) }, publisher: ORG_LD },
    migasJsonLd(migas),
  ];
  const cuerpo = `${migasHtml(migas, "en")}
<h1><span aria-hidden="true">${esc(f.emoji)}</span> ${esc(P ? P.h1 : f.nombre)}</h1>
<p class="cientifico">${f.cientifico ? `<em>${esc(f.cientifico)}</em>` : ""}${f.maori ? ` · ${esc(f.maori)} <span class="nota">(Māori)</span>` : ""}</p>
<p class="intro">${esc(intro)}</p>
${f.temporada.length ? `<section class="tarjeta" aria-labelledby="t-temp"><h2 id="t-temp">Season by fishing area</h2>
<div class="tabla-env"><table><thead><tr><th scope="col">MPI area</th><th scope="col">Months</th><th scope="col">Spawning</th></tr></thead><tbody>
${f.temporada.map((t) => `<tr${t.ahora ? ' class="ahora"' : ""}><th scope="row">${esc(t.nombre)}</th><td>${esc(t.texto)}${t.ahora ? " · <strong>now</strong>" : ""}</td><td>${t.freza ? esc(t.freza) : "–"}</td></tr>`).join("")}
</tbody></table></div>
${f.notaFreza ? `<p class="nota">${esc(f.notaFreza)}</p>` : ""}</section>` : ""}
<section class="tarjeta aviso" aria-labelledby="t-normas"><h2 id="t-normas">Size and bag limits</h2>
<p>Minimum sizes, daily limits and closures depend on the area and change over time. Costaviva does not copy them: check MPI for each area.</p>
<ul>${f.temporada.map((t) => `<li><a href="${esc(t.url)}" rel="noopener" target="_blank">MPI fishing rules: ${esc(t.nombre)}</a></li>`).join("")}
<li><a href="${esc(URL_APP_MPI)}" rel="noopener" target="_blank">NZ Fishing Rules app (MPI, free)</a></li></ul>
<p class="nota">${esc(AVISO_RAHUI)}</p></section>
${f.modalidades.length ? `<section aria-labelledby="t-mod"><h2 id="t-mod">How it is fished</h2><ul class="modos">${f.modalidades.map((m) => `<li><strong>${NOMBRE_MODALIDAD_EN[m]}</strong></li>`).join("")}</ul></section>` : ""}
${f.habitat || f.prof ? `<section aria-labelledby="t-hab"><h2 id="t-hab">Where it lives</h2>
${f.habitat ? `<p>${esc(f.habitat)}</p>` : ""}${f.prof ? `<p>Usual depth: ${f.prof.valor[0]}–${f.prof.valor[1]} m${f.prof.maximo ? ` (down to about ${f.prof.maximo} m)` : ""}.</p>` : ""}
<p class="nota">Source: Fisheries New Zealand / MPI (CC BY 4.0).</p></section>` : ""}
${P ? ctaNZ(P.cta, "seo-nz-species-paua") : ctaNZ(`When is ${f.nombre.toLowerCase()} biting today?`)}
${f.porZona.length ? `<section aria-labelledby="t-donde"><h2 id="t-donde">Where to catch ${esc(f.nombre.toLowerCase())}</h2>
${f.porZona.map((z) => `<h3><a href="/en/spots/region/${esc(z.slug)}">${esc(z.nombre)}</a></h3><ul class="chips">${z.spots.map((s) => `<li><a href="/en/spots/${esc(s.slug)}">${esc(s.nombre)}</a></li>`).join("")}</ul>`).join("")}
</section>` : ""}
<p><a href="/en/species">All New Zealand species →</a></p>`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, ogTipo: "article", imagen: imagenOg("especies"), imagenAlt: "New Zealand fishing species", alternos: ALTERNOS_NZ_EN }) };
}

export function paginaIndiceEspeciesNZ(especiesDatos, mes) {
  const ruta = "/especies";
  const lista = especiesNZ(especiesDatos)
    .map((e) => ({ slug: slugEspecie(e.id), nombre: nombreEn(e), maori: e.nombres?.mi || null, cientifico: nombreCientifico(e), emoji: e.emoji || "🐟", ahora: Object.values(e.presencia || {}).some((p) => p?.meses?.includes(mes) && p.meses.length < 12) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "en"));
  const titulo = `New Zealand fishing species: season, where to fish and MPI rules | Costaviva`;
  const descripcion = `${lista.length} recreational fishing species in New Zealand: English and Māori names, season by MPI fishing area, how they are fished and where, with links to the official MPI rules.`;
  const migas = [{ nombre: "Species", ruta: "/en/species" }];
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: titulo, url: `${DOMINIO}${rutaIdioma(ruta, "en")}`, inLanguage: "en", publisher: ORG_LD }, migasJsonLd(migas)];
  const ahora = lista.filter((e) => e.ahora);
  const cuerpo = `${migasHtml(migas, "en")}
<h1>New Zealand fishing species</h1>
<p class="intro">${lista.length} species: when they are caught in each MPI fishing area, how they are fished (from the shore, from a boat or spearfishing) and the spots where you can find them. Size and bag limits always on MPI. Browse <a href="/en/spots">by spot</a> too.</p>
${ahora.length ? `<section aria-labelledby="t-ahora"><h2 id="t-ahora">In season in ${esc(mesLargoEn(mes))}</h2>
<ul class="chips">${ahora.map((e) => `<li><a href="/en/species/${esc(e.slug)}">${esc(e.nombre)}</a></li>`).join("")}</ul></section>` : ""}
<section aria-labelledby="t-todas"><h2 id="t-todas">All species</h2>
<ul class="lista-especies">${lista.map((e) => `<li><a href="/en/species/${esc(e.slug)}"><span aria-hidden="true">${esc(e.emoji)}</span> ${esc(e.nombre)}</a>${e.maori ? ` <span class="nota">${esc(e.maori)}</span>` : ""}${e.cientifico ? ` <em class="nota">${esc(e.cientifico)}</em>` : ""}</li>`).join("")}</ul></section>
${ctaNZ()}`;
  return { titulo, html: documentoEn({ titulo, descripcion, ruta, cuerpo, ld, imagen: imagenOg("especies"), imagenAlt: "New Zealand fishing species", alternos: ["es", "en", "pt"] }) };
}

// ---------------------------------------------------------------------------
// Sitemap: URLs /en/ de Nueva Zelanda.
// ---------------------------------------------------------------------------
export function urlsEn({ spots, especies, fecha }) {
  const nz = spotsNZ(spots).slice().sort((a, b) => a.slug.localeCompare(b.slug));
  const zonas = ZONAS_NZ.filter((z) => nz.some((s) => s.zona === z.zona));
  const u = (ruta, changefreq, priority) => ({ loc: `${DOMINIO}/en${ruta}`, lastmod: fecha, changefreq, priority });
  if (!nz.length) return [];
  return [
    u("/spots", "daily", "0.9"),
    u("/species", "weekly", "0.9"),
    u("/tides", "daily", "0.8"),
    ...zonas.map((z) => u(`/spots/region/${z.slug}`, "daily", "0.8")),
    ...zonas.map((z) => u(`/tides/region/${z.slug}`, "daily", "0.75")),
    ...nz.map((s) => u(`/spots/${s.slug}`, "daily", "0.7")),
    ...nz.map((s) => u(`/tides/${s.slug}`, "hourly", "0.7")),
    ...PUEBLOS_NZ.map((p) => u(`/tides/${p.slug}`, "hourly", "0.6")),
    ...especiesNZ(especies).slice().sort((a, b) => a.id.localeCompare(b.id)).map((e) => u(`/species/${slugEspecie(e.id)}`, "monthly", "0.7")),
  ];
}
