// assets/js/zonas-sin-pesca.js
// Capa "Zonas sin pesca" (2026-10-12, Mikel: "las zonas de no pesca deben
// aparecer marcadas, en su totalidad, tal vez con una trama de líneas rojas,
// en todo el mundo en el que ofrezcamos servicios").
//
// Siempre encendida (es un aviso legal, no una capa de adorno), desde
// ZOOM_MIN_ZONAS. Cada región se pide una sola vez y solo cuando el mapa la
// enseña (assets/datos/zonas-sin-pesca/<region>.geojson, generados por
// scripts/fuentes/zonas-sin-pesca.mjs a partir de las fuentes oficiales).
//
// Trama: un <pattern> SVG de líneas diagonales rojas dentro del propio SVG de
// la capa (renderer L.svg en su panel), aplicado por CSS (fill: url(#...)),
// porque Leaflet solo admite colores lisos en fillColor.
//   reserva / hpa  -> líneas rojas y borde rojo: no se pesca nada.
//   spa / parcial  -> borde naranja discontinuo y trama naranja suave: se
//                     pesca con limitaciones (protección del fondo en NZ;
//                     resto de una reserva española, con su regla).
// Tocar una zona abre su nombre, lo que no se puede hacer y, si la trae, la
// norma que lo dice (enlace).

export const ZOOM_MIN_ZONAS = 4;
// Cajas [latMin, latMax, lonMin, lonMax] de cada fichero (las del mapa).
export const REGIONES_ZONAS = {
  nz: { url: "/assets/datos/zonas-sin-pesca/nz.geojson", caja: [-54, -28, 162, 186] },
  // España (2026-10-12): reservas marinas y parques nacionales sacados de
  // los textos legales (scripts/fuentes/zonas-sin-pesca.mjs).
  es: { url: "/assets/datos/zonas-sin-pesca/es.geojson", caja: [26, 46, -19, 5] },
  // Portugal continental, Madeira, Selvagens y Azores (2026-10-12).
  pt: { url: "/assets/datos/zonas-sin-pesca/pt.geojson", caja: [29, 43.5, -36, -6] },
};
export const ID_TRAMA = "tramaZonaSinPesca";
export const ID_TRAMA_FONDO = "tramaZonaFondo";

// Estilo de Leaflet por tipo (el relleno lo pone la trama por CSS).
export function estiloZona(tipo) {
  if (tipo === "spa" || tipo === "parcial") {
    return { color: "#E07B00", weight: 1.5, dashArray: "5 4", opacity: 0.95, fillOpacity: 1, className: "zona-fondo" };
  }
  return { color: "#D0021B", weight: 1.8, opacity: 0.95, fillOpacity: 1, className: "zona-sin-pesca" };
}

export const esSinPesca = (tipo) => tipo !== "spa" && tipo !== "parcial";

// ¿Se ve (con margen de una vuelta del mundo a cada lado) la caja de la región?
export function regionVisible(caja, b) {
  const [s, n, o, e] = caja;
  return [-360, 0, 360].some((d) => b.sur <= n && b.norte >= s && b.oeste <= e + d && b.este >= o + d);
}

const SVG = "http://www.w3.org/2000/svg";
function patron(doc, id, color, ancho, separacion) {
  const p = doc.createElementNS(SVG, "pattern");
  p.setAttribute("id", id);
  p.setAttribute("patternUnits", "userSpaceOnUse");
  p.setAttribute("width", String(separacion));
  p.setAttribute("height", String(separacion));
  p.setAttribute("patternTransform", "rotate(45)");
  const l = doc.createElementNS(SVG, "line");
  l.setAttribute("x1", "0"); l.setAttribute("y1", "0");
  l.setAttribute("x2", "0"); l.setAttribute("y2", String(separacion));
  l.setAttribute("stroke", color);
  l.setAttribute("stroke-width", String(ancho));
  p.appendChild(l);
  return p;
}

// Monta la capa en `map`. `textos` (de I18n): { sinPesca, fondo, aproximado,
// idioma ('es' | 'en' | 'pt'), atribucion(region) }.
export function montarCapa(map, L, textos) {
  map.createPane("zonasSinPesca");
  // Encima de las capas del mar (tilePane, 200) y debajo de los spots (600).
  map.getPane("zonasSinPesca").style.zIndex = 390;
  const renderer = L.svg({ pane: "zonasSinPesca", padding: 0.5 });
  const grupo = L.featureGroup().addTo(map);
  const cargadas = new Map();
  let defsPuestas = false;

  function ponerDefs() {
    if (defsPuestas || !renderer._container) return;
    const doc = renderer._container.ownerDocument;
    const defs = doc.createElementNS(SVG, "defs");
    defs.appendChild(patron(doc, ID_TRAMA, "#D0021B", 2, 9));
    defs.appendChild(patron(doc, ID_TRAMA_FONDO, "#E07B00", 1, 12));
    renderer._container.insertBefore(defs, renderer._container.firstChild);
    defsPuestas = true;
  }

  const limpio = (t) => String(t || "").replace(/[<>&"]/g, "");
  function texto(f) {
    const p = f.properties || {};
    // Con regla propia (España): la regla de su norma; si no, la genérica.
    // En portugués o inglés, la regla traducida (regla_pt, regla_en) si la hay.
    const propia = p[`regla_${textos.idioma}`] || p.regla;
    const regla = propia ? limpio(propia) : esSinPesca(p.tipo) ? textos.sinPesca : textos.fondo;
    const norma = p.norma && /^https:\/\//.test(p.url || "")
      ? `<br><a href="${limpio(p.url)}" target="_blank" rel="noopener">${limpio(p.norma)}</a>` : "";
    const aviso = p.regla && textos.aproximado ? `<br><small>${textos.aproximado}</small>` : "";
    return `<strong>${limpio(p.nombre)}</strong><br>${regla}${norma}${aviso}`;
  }

  function cargar(id) {
    if (cargadas.has(id)) return cargadas.get(id);
    const r = REGIONES_ZONAS[id];
    const p = fetch(r.url)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((geo) => {
        if (!geo) return;
        // Primero las de protección del fondo, encima las de no pesca.
        const orden = [...geo.features].sort((a, b) => Number(esSinPesca(a.properties?.tipo)) - Number(esSinPesca(b.properties?.tipo)));
        L.geoJSON({ type: "FeatureCollection", features: orden }, {
          renderer,
          style: (f) => estiloZona(f.properties?.tipo),
          onEachFeature: (f, capa) => capa.bindPopup(texto(f), { maxWidth: 260 }),
        }).addTo(grupo);
        ponerDefs();
        if (geo.atribucion) map.attributionControl.addAttribution(textos.atribucion ? textos.atribucion(id, geo.atribucion) : geo.atribucion);
      })
      .catch((e) => console.log(`Zonas sin pesca ${id}:`, e.message));
    cargadas.set(id, p);
    return p;
  }

  function actualizar() {
    const visible = map.getZoom() >= ZOOM_MIN_ZONAS;
    if (visible && !map.hasLayer(grupo)) grupo.addTo(map);
    if (!visible && map.hasLayer(grupo)) map.removeLayer(grupo);
    if (!visible) return;
    const b = map.getBounds();
    const caja = { sur: b.getSouth(), norte: b.getNorth(), oeste: b.getWest(), este: b.getEast() };
    for (const [id, r] of Object.entries(REGIONES_ZONAS)) if (regionVisible(r.caja, caja)) cargar(id);
  }
  map.on("moveend zoomend", actualizar);
  actualizar();
  return { actualizar, cargar, grupo };
}

// --- ¿Está un punto dentro o cerca de una zona? (2026-12-09) ---
//
// Para la ficha de /tabla (Mikel: «en tabla no podemos ver … qué no
// pescar»): el mismo geojson que pinta el mapa. Puro, sin red: test en
// test/zonas-sin-pesca.test.js. Distancias en km con una proyección plana
// local (equirectangular), de sobra para unos pocos km. Los contornos son
// aproximados (lo dice el mapa): «cerca» es un aviso, nunca «fuera».

// Región del fichero (nz, es, pt) cuya caja contiene el punto, o null.
export function regionZonasDe(lat, lon) {
  for (const [id, r] of Object.entries(REGIONES_ZONAS)) {
    const [s, n, o, e] = r.caja;
    if (lat < s || lat > n) continue;
    if ([-360, 0, 360].some((d) => lon + d >= o && lon + d <= e)) return id;
  }
  return null;
}

// Anillos [[lon, lat], ...] de un Polygon o MultiPolygon: [[exterior, ...agujeros], ...].
function poligonos(geom) {
  if (geom?.type === "Polygon") return [geom.coordinates];
  if (geom?.type === "MultiPolygon") return geom.coordinates;
  return [];
}

function dentroDeAnillo(x, y, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

// Distancia (km) del punto a una zona: 0 si está dentro; si no, al borde
// más cercano. Infinity sin geometría.
export function distanciaZonaKm(geom, lat, lon) {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.57;
  let min = Infinity;
  for (const pol of poligonos(geom)) {
    // La zona puede estar en otra vuelta del mundo (NZ junto al antimeridiano).
    const ref = pol[0]?.[0]?.[0];
    const l = Number.isFinite(ref) ? lon + 360 * Math.round((ref - lon) / 360) : lon;
    if (pol[0] && dentroDeAnillo(l, lat, pol[0]) && !pol.slice(1).some((a) => dentroDeAnillo(l, lat, a))) return 0;
    for (const anillo of pol) {
      for (let i = 1; i < anillo.length; i++) {
        const ax = (anillo[i - 1][0] - l) * kx, ay = (anillo[i - 1][1] - lat) * ky;
        const bx = (anillo[i][0] - l) * kx, by = (anillo[i][1] - lat) * ky;
        const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
        const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
        min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
  }
  return min;
}

// Zonas a ≤ maxKm del punto: { nombre, tipo, sinPesca, dentro, km, regla,
// norma, url }, primero las de dentro y luego por distancia; las de «solo
// protección del fondo» después de las de no pesca a igual distancia.
// idioma: la regla traducida (regla_en, regla_pt) si la hay.
export const ZONAS_CERCA_KM = 3;
export function zonasCercaDe(geo, lat, lon, { maxKm = ZONAS_CERCA_KM, idioma = "es" } = {}) {
  const out = [];
  for (const f of geo?.features || []) {
    const km = distanciaZonaKm(f.geometry, lat, lon);
    if (!(km <= maxKm)) continue;
    const p = f.properties || {};
    out.push({
      nombre: p.nombre || "", tipo: p.tipo || null, sinPesca: esSinPesca(p.tipo), dentro: km === 0, km: +km.toFixed(1),
      regla: p[`regla_${idioma}`] || p.regla || null, norma: p.norma || null, url: /^https:\/\//.test(p.url || "") ? p.url : null,
    });
  }
  return out.sort((a, b) => (b.dentro - a.dentro) || (a.km - b.km) || (b.sinPesca - a.sinPesca));
}
