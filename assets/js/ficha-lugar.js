// assets/js/ficha-lugar.js
//
// Ficha del sitio en /tabla, encima de la tabla de horas (2026-12-09, Mikel:
// «Cuando entramos por el mapa tenemos la visualización del spot con la
// cámara, las especies que se pueden pescar y demás. En cambio, en tabla no
// podemos ver ni los sitios, ni las cámaras, ni qué especies pescar o qué no
// pescar»). Lo pinta assets/js/tabla-vista.js; aquí solo lo puro (sin red ni
// DOM), con test en test/ficha-lugar.test.js. Sin IA ni API de pago.
//
// Todo sale de lo que ya usa el mapa, sin copiar su lógica:
//   - Cámara: la regla de «📷 cámara en vivo» (T.camaraEnVivo, la del punto
//     verde del mapa), la imagen de /webcam/<slug> (el mismo proxy) y las de
//     terceros con camarasExternasVisibles/htmlCamarasTerceros de
//     camaras-externas.js (las mismas funciones que usa el mapa). El vídeo
//     HLS de las propias: WEBCAMS_HLS, copia de la de index.html (que leen
//     también daily-report.yml y scripts/camaras/buscar-camaras.mjs, por eso
//     no se mueve de allí); test/ficha-lugar.test.js falla si no son iguales.
//   - Especies: VA.especiesParaModalidad (región, modalidad), presencia del
//     mes, VA.vedaActiva y VA.tallasParaRegion, como la ventana de actividad
//     del mapa, y el mismo orden (nota de ahora, de mayor a menor; las de
//     veda al final).
//   - Zonas sin pesca: zonasCercaDe de zonas-sin-pesca.js sobre el geojson
//     que pinta el mapa.
//   - Licencia: la página pública «licencia de pesca» (functions/_lib/seo/
//     licencias.js) y, en Portugal continental, la DGRM.
//   - «Ver en el mapa»: /?spot=<slug>&lat=&lon= (index.html lo abre con su
//     ficha; un enlace con parámetros abre siempre el mapa, también en el
//     móvil, ver vista-inicio.js).

import * as VA from "./ventana-actividad.js";
import { paisDeRegion } from "./regiones.js";

// ---------------------------------------------------------------------------
// Bloques plegables: se recuerda en este navegador cuáles están abiertos.
// ---------------------------------------------------------------------------
export const CLAVE_BLOQUES = "cv-tabla-ficha";
export const BLOQUES = ["camara", "especies", "avisos"];
export function bloquesAbiertos(guardado) {
  const def = { camara: true, especies: true, avisos: true };
  let g = null;
  try { g = guardado ? JSON.parse(guardado) : null; } catch { g = null; }
  if (!g || typeof g !== "object") return def;
  for (const k of BLOQUES) if (typeof g[k] === "boolean") def[k] = g[k];
  return def;
}

// ---------------------------------------------------------------------------
// Cámara propia del spot: vídeo HLS o la imagen de nuestro proxy.
// ---------------------------------------------------------------------------
// COPIA de WEBCAMS_HLS y WEBCAMS_HLS_FUENTE de index.html (ver arriba). Si
// cambias una URL allí, cámbiala aquí: el test lo exige.
export const WEBCAMS_HLS = {
  santona: "/webcam/hls/santona",
  sopelana: "/webcam/hls/sopelana",
  hondarribia: "https://58f14c0895a20.streamlock.net/camaramar/GIP_hondarribia_169.stream/playlist.m3u8",
  donostia: "https://58f14c0895a20.streamlock.net/camaramar/GIP_zurriola_169.stream/playlist.m3u8",
  orio: "https://58f14c0895a20.streamlock.net/camaramar/GIP_orio_169.stream/playlist.m3u8",
  zarautz: "https://58f14c0895a20.streamlock.net/camaramar/GIP_zarautz_169.stream/playlist.m3u8",
  deba: "https://58f14c0895a20.streamlock.net/camaramar/GIP_deba_169.stream/playlist.m3u8",
  mutriku: "https://58f14c0895a20.streamlock.net/camaramar/GIP_saturraran_169.stream/playlist.m3u8",
  getaria: "https://58f14c0895a20.streamlock.net/camaramar/GIP_getaria_169.stream/playlist.m3u8",
  zumaia: "https://58f14c0895a20.streamlock.net/camaramar/GIP_zumaia2.stream/playlist.m3u8",
};
export const WEBCAMS_HLS_FUENTE = {
  santona: "Watsay Surf School",
  sopelana: "Ayuntamiento de Sopela",
  hondarribia: "Diputación Foral de Gipuzkoa",
  donostia: "Diputación Foral de Gipuzkoa",
  orio: "Diputación Foral de Gipuzkoa",
  zarautz: "Diputación Foral de Gipuzkoa",
  deba: "Diputación Foral de Gipuzkoa",
  mutriku: "Diputación Foral de Gipuzkoa",
  getaria: "Diputación Foral de Gipuzkoa",
  zumaia: "Ayuntamiento de Zumaia",
};
export const REFRESCO_WEBCAM_MS = 60000; // como el mapa

// { tipo: "hls", url, fuente } | { tipo: "imagen", url } para un spot con
// cámara propia viva (T.camaraPropiaViva). La imagen lleva ?_= para que el
// navegador no reutilice la de hace un minuto.
export function camaraPropia(slug, ahoraMs = Date.now()) {
  if (!/^[a-z0-9-]+$/.test(String(slug || ""))) return null;
  if (WEBCAMS_HLS[slug]) return { tipo: "hls", url: WEBCAMS_HLS[slug], fuente: WEBCAMS_HLS_FUENTE[slug] || null };
  return { tipo: "imagen", url: `/webcam/${slug}?_=${ahoraMs}` };
}

// ---------------------------------------------------------------------------
// Qué se pesca aquí ahora.
// ---------------------------------------------------------------------------
// Tipo de una veda de especies.json → sello: «veda», «prohibida» o «solo
// captura y suelta».
export function tipoVeda(veda) {
  if (!veda) return null;
  if (veda.tipo === "prohibida") return "prohibida";
  if (veda.tipo === "solo_captura_y_suelta") return "captura_suelta";
  return "veda";
}

// Talla mínima que se enseña (la primera con cifra, como el mapa) o, en
// Nueva Zelanda, el enlace a las normas de MPI del área (ninguna cifra).
export function tallaDe(especie, region, euskadi = false) {
  const tallas = VA.tallasParaRegion(especie, region, euskadi);
  const nz = tallas.find((x) => /^NZ-/.test(x.jurisdiccion) && x.url);
  if (nz) return { nz: true, url: nz.url, area: nz.ambito_corto || "" };
  const t = tallas.find((x) => x.valor_cm !== null || x.peso_g !== undefined);
  if (!t) return null;
  return { cm: t.valor_cm ?? null, g: t.valor_cm === null ? t.peso_g ?? null : null, url: t.url || null, fecha: t.fecha_revision || null, dato: t };
}

// Especies de este mes en la región con esa modalidad (también las vedadas,
// con su sello). notas: { id → nota de ahora } (VA.calcularVentana). Orden
// del mapa: las que se pueden pescar por nota de mayor a menor (sin nota,
// detrás), y en el orden de especies.json a igualdad; las vedadas al final.
export function especiesAqui(datos, { region, mes, modalidad, euskadi = false, notas = {} } = {}) {
  if (!datos?.especies || !region) return [];
  const orden = new Map(datos.especies.map((e, i) => [e.id, i]));
  const lista = VA.especiesParaModalidad(datos, region, modalidad)
    .filter((e) => e.presencia?.[region]?.meses?.includes(mes))
    .map((e) => {
      const veda = VA.vedaActiva(e, region, mes);
      const nota = Number.isFinite(notas[e.id]) ? Math.round(notas[e.id]) : null;
      return { especie: e, id: e.id, veda: veda ? { tipo: tipoVeda(veda), dato: veda } : null, talla: tallaDe(e, region, euskadi), nota };
    });
  const clave = (x) => (x.veda ? -2 : x.nota ?? -1);
  return lista.sort((a, b) => (clave(b) - clave(a)) || orden.get(a.id) - orden.get(b.id));
}

// ---------------------------------------------------------------------------
// Licencia de pesca (como la ficha pública de cada spot).
// ---------------------------------------------------------------------------
export const URL_DGRM = "https://www.dgrm.pt/licenca-de-pesca-ludica";
const PREFIJO = { es: "", en: "/en", pt: "/pt" };
// { pais: "es" | "pt" | "pt_islas", pagina, oficial } o null (NZ: nada).
// Portugal: región «portugal» (continental); Azores y Madeira, su licencia
// regional (la de la DGRM no vale allí).
export function licenciaDe(region, idioma = "es") {
  if (!region || paisDeRegion(region) !== "es") return null;
  const pagina = `${PREFIJO[idioma] ?? ""}/spots/fishing-licence`;
  if (region === "portugal") return { pais: "pt", pagina, oficial: URL_DGRM };
  if (region === "azores" || region === "madeira") return { pais: "pt_islas", pagina, oficial: null };
  return { pais: "es", pagina, oficial: null };
}

// ---------------------------------------------------------------------------
// «🗺️ Ver en el mapa»: el mapa centrado en el sitio y, si es un spot o un
// punto del mapa, con su ficha abierta.
// ---------------------------------------------------------------------------
export function enlaceMapa(lugar) {
  if (!lugar || !Number.isFinite(lugar.lat) || !Number.isFinite(lugar.lon)) return "/";
  const p = new URLSearchParams();
  const id = lugar.tipo === "spot" ? lugar.slug : lugar.tipo === "propio" || lugar.tipo === "publico_usuario" ? lugar.id : null;
  if (id) p.set("spot", String(id));
  p.set("lat", lugar.lat.toFixed(4));
  p.set("lon", lugar.lon.toFixed(4));
  return `/?${p.toString()}`;
}

// Lo que index.html acepta de vuelta (mismo criterio, test cruzado).
export function leerEnlaceMapa(search) {
  try {
    const p = new URLSearchParams(search || "");
    const spot = p.get("spot");
    const lat = Number(p.get("lat")), lon = Number(p.get("lon"));
    const ok = p.has("lat") && p.has("lon") && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 360;
    const slug = spot && /^[A-Za-z0-9_-]{1,64}$/.test(spot) ? spot : null;
    if (!slug && !ok) return null;
    return { spot: slug, lat: ok ? lat : null, lon: ok ? lon : null };
  } catch { return null; }
}
