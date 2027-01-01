// scripts/pueblos/mar-abierto.mjs
//
// ¿Qué agua es MAR ABIERTO? (2026-12-09, Mikel: «Tienen que ser pueblos con
// costa. Asua, Astrabudua… no tienen.») Lógica pura, sin red ni IA; la usa
// scripts/pueblos/generar-pueblos-costa.mjs (pueblos de /tabla y la máscara
// assets/datos/mar-abierto.json de los puntos propios).
//
// La línea de costa de OSM (natural=coastline) sube por las rías y los ríos
// hasta donde llega la marea: la ría de Bilbao es «mar» en los polígonos de
// tierra hasta el centro de Bilbao. Criterio (geometría pura, explicable):
//
//   1. Rejilla de ~220 m (0,002° de latitud × 0,0027° de longitud) con la
//      tierra de assets/datos/tierra/<es|nz>.geojson (OSM simplificado).
//   2. «Núcleo»: agua a ≥ R km de cualquier tierra. Un canal de menos de
//      2·R de ancho no tiene núcleo (R = 0,6 km: una ría-río de < 1,2 km de
//      ancho, como la de Bilbao, el Nervión, el Miño en Tui, el Douro…).
//   3. Solo cuenta el núcleo CONECTADO con el borde del recorte (mar
//      abierto de verdad) por agua de ese ancho: una laguna o un tramo
//      interior que se une al mar por un canal estrecho queda fuera (Mar
//      Menor, Ria Formosa, Ria de Aveiro, el tramo de Ferrol tras su
//      bocana…).
//   4. «Mar abierto» = ese núcleo ensanchado otra vez R km (apertura
//      morfológica): vuelve hasta la orilla de las bahías, las rías anchas
//      (Rías Baixas) y los puertos naturales (Waitematā, Manukau).
//   5. Estuarios de río anchos que el paso 3 no corta (cuello de más de
//      2·R): ESTUARIOS_RIO, con su motivo. Su agua no es mar abierto.
//
// Un lugar está en la costa de mar abierto si hay agua de mar abierto a
// ≤ KM_PUEBLO km de su punto (el punto de GeoNames suele caer en el centro
// del pueblo, no en la playa).

export const R_KM = 0.6;
export const KM_PUEBLO = 2;
// Barrios de una ciudad (GeoNames PPLX): solo los de primera línea.
export const KM_BARRIO = 1;
// Puntos propios (assets/datos/mar-abierto.json): un punto marcado en el
// agua o en la orilla; un poco más de margen por la rejilla gruesa.
export const KM_PUNTO = KM_PUEBLO;

// Estuarios de río más anchos que 2·R hasta su cuello con el mar: el agua
// dentro del polígono no cuenta como mar abierto. [lon, lat].
export const ESTUARIOS_RIO = [
  {
    nombre: "Tejo (estuario interior, aguas arriba de la línea Belém–Trafaria)",
    motivo: "Es el río Tajo: el Mar da Palha tiene 10 km de ancho y su cuello (Belém–Trafaria) unos 2 km, así que la regla del ancho no lo corta. Lisboa ciudad, Almada, Barreiro, Seixal, Montijo y Alcochete miran al río, no al mar.",
    poligono: [[-9.215, 38.69], [-9.235, 38.665], [-9.2, 38.62], [-8.95, 38.55], [-8.8, 38.7], [-8.95, 39.05], [-9.12, 38.85], [-9.17, 38.72], [-9.215, 38.69]],
  },
];

export function dentroPoligono(lon, lat, pol) {
  let dentro = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const [xi, yi] = pol[i], [xj, yj] = pol[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

function anillos(geo) {
  const out = [];
  for (const f of geo.features) {
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    for (const p of polys) for (const r of p) out.push(r);
  }
  return out;
}

// Rejilla del recorte del geojson. Celda (fila f, columna c): centro en
// lat = lat1 - (f + 0,5)·dLat, lon = lon0 + (c + 0,5)·dLon.
export function rejilla(geo, { dLat = 0.002, dLon = 0.0027 } = {}) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of anillos(geo)) for (const [x, y] of r) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  const nx = Math.ceil((b[2] - b[0]) / dLon), ny = Math.ceil((b[3] - b[1]) / dLat);
  return { lon0: b[0], lat1: b[3], dLat, dLon, nx, ny };
}

// 1 = tierra (par-impar sobre todos los anillos: huecos incluidos).
export function rasterizarTierra(geo, g) {
  const tierra = new Uint8Array(g.nx * g.ny);
  const porFila = Array.from({ length: g.ny }, () => []);
  for (const r of anillos(geo)) {
    for (let i = 1; i < r.length; i++) {
      const [x1, y1] = r[i - 1], [x2, y2] = r[i];
      if (y1 === y2) continue;
      const fA = (g.lat1 - Math.max(y1, y2)) / g.dLat - 0.5, fB = (g.lat1 - Math.min(y1, y2)) / g.dLat - 0.5;
      for (let f = Math.max(0, Math.floor(fA)); f <= Math.min(g.ny - 1, Math.ceil(fB)); f++) porFila[f].push([x1, y1, x2, y2]);
    }
  }
  const xs = [];
  for (let f = 0; f < g.ny; f++) {
    const lat = g.lat1 - (f + 0.5) * g.dLat;
    xs.length = 0;
    for (const [x1, y1, x2, y2] of porFila[f]) {
      if ((y1 > lat) !== (y2 > lat)) xs.push(x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] - g.lon0) / g.dLon - 0.5));
      const c1 = Math.min(g.nx - 1, Math.floor((xs[k + 1] - g.lon0) / g.dLon - 0.5));
      tierra.fill(1, f * g.nx + c0, c1 < c0 ? f * g.nx + c0 : f * g.nx + c1 + 1);
    }
  }
  return tierra;
}

// Distancia euclídea (km) de cada celda a la celda «objetivo» más cercana
// (Felzenszwalb-Huttenlocher, separable). La longitud se escala con el
// coseno de la latitud de cada fila.
export function distanciaKm(objetivo, g) {
  const { nx, ny } = g;
  const INF = 1e12;
  const d = new Float32Array(nx * ny);
  const n = Math.max(nx, ny);
  const fbuf = new Float64Array(n), out = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const pasada = (len, sp) => {
    let k = -1, s = 0;
    for (let q = 0; q < len; q++) {
      if (fbuf[q] >= INF) continue;
      while (k >= 0) {
        const p = v[k];
        s = ((fbuf[q] + (q * sp) ** 2) - (fbuf[p] + (p * sp) ** 2)) / (2 * sp * (q - p));
        if (s <= z[k]) k--; else break;
      }
      k++; v[k] = q; z[k] = k === 0 ? -Infinity : s; z[k + 1] = Infinity;
    }
    if (k < 0) { out.fill(INF, 0, len); return; }
    let j = 0;
    for (let q = 0; q < len; q++) {
      while (z[j + 1] < q * sp) j++;
      const p = v[j];
      out[q] = (q - p) ** 2 * sp * sp + fbuf[p];
    }
  };
  const sy = g.dLat * 110.57;
  for (let c = 0; c < nx; c++) {
    for (let f = 0; f < ny; f++) fbuf[f] = objetivo[f * nx + c] ? 0 : INF;
    pasada(ny, sy);
    for (let f = 0; f < ny; f++) d[f * nx + c] = out[f];
  }
  for (let f = 0; f < ny; f++) {
    const lat = g.lat1 - (f + 0.5) * g.dLat;
    const sx = g.dLon * 111.32 * Math.cos((lat * Math.PI) / 180);
    for (let c = 0; c < nx; c++) fbuf[c] = d[f * nx + c];
    pasada(nx, sx);
    for (let c = 0; c < nx; c++) d[f * nx + c] = out[c] >= INF ? Infinity : Math.sqrt(out[c]);
  }
  return d;
}

// Devuelve { g, dAbierto: Float32Array (km de cada celda al mar abierto) }.
export function calcularMarAbierto(geo, { r = R_KM, estuarios = ESTUARIOS_RIO, dLat, dLon } = {}) {
  const g = rejilla(geo, { dLat, dLon });
  const { nx, ny } = g;
  const tierra = rasterizarTierra(geo, g);
  // Agua de los estuarios de río anchos: como si fuera tierra para el núcleo.
  const bloqueo = new Uint8Array(tierra);
  for (const e of estuarios) {
    const xs = e.poligono.map((p) => p[0]), ys = e.poligono.map((p) => p[1]);
    const f0 = Math.max(0, Math.floor((g.lat1 - Math.max(...ys)) / g.dLat)), f1 = Math.min(ny - 1, Math.ceil((g.lat1 - Math.min(...ys)) / g.dLat));
    const c0 = Math.max(0, Math.floor((Math.min(...xs) - g.lon0) / g.dLon)), c1 = Math.min(nx - 1, Math.ceil((Math.max(...xs) - g.lon0) / g.dLon));
    for (let f = f0; f <= f1; f++) {
      const lat = g.lat1 - (f + 0.5) * g.dLat;
      for (let c = c0; c <= c1; c++) {
        const lon = g.lon0 + (c + 0.5) * g.dLon;
        if (!bloqueo[f * nx + c] && dentroPoligono(lon, lat, e.poligono)) bloqueo[f * nx + c] = 1;
      }
    }
  }
  let d = distanciaKm(bloqueo, g);
  // Núcleo conectado con el borde (4 vecinos).
  const nucleo = new Uint8Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) if (!bloqueo[i] && d[i] >= r) nucleo[i] = 1;
  const conectado = new Uint8Array(nx * ny);
  const cola = new Int32Array(nx * ny);
  let ini = 0, fin = 0;
  const sembrar = (i) => { if (nucleo[i] && !conectado[i]) { conectado[i] = 1; cola[fin++] = i; } };
  for (let c = 0; c < nx; c++) { sembrar(c); sembrar((ny - 1) * nx + c); }
  for (let f = 0; f < ny; f++) { sembrar(f * nx); sembrar(f * nx + nx - 1); }
  while (ini < fin) {
    const i = cola[ini++], f = (i / nx) | 0, c = i - f * nx;
    if (c > 0) sembrar(i - 1);
    if (c < nx - 1) sembrar(i + 1);
    if (f > 0) sembrar(i - nx);
    if (f < ny - 1) sembrar(i + nx);
  }
  d = distanciaKm(conectado, g);
  const abierto = new Uint8Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) if (!bloqueo[i] && d[i] <= r + 1e-6) abierto[i] = 1;
  d = null;
  const dAbierto = distanciaKm(abierto, g);
  return { g, dAbierto };
}

export function valorEn(res, lat, lon) {
  const { g, dAbierto } = res;
  const f = Math.floor((g.lat1 - lat) / g.dLat), c = Math.floor((lon - g.lon0) / g.dLon);
  if (f < 0 || c < 0 || f >= g.ny || c >= g.nx) return Infinity;
  return dAbierto[f * g.nx + c];
}

// Máscara gruesa para el navegador (assets/datos/mar-abierto.json): celdas de
// `paso`° cuyo centro está a ≤ km del mar abierto, en tramos por fila
// (inicio, largo, inicio, largo… con el inicio relativo al final del tramo
// anterior). La lee assets/js/mar-abierto.js.
export function mascaraGruesa(res, { paso = 0.005, km = KM_PUNTO } = {}) {
  const { g } = res;
  const lon0 = Math.floor(g.lon0 / paso) * paso, lat1 = Math.ceil(g.lat1 / paso) * paso;
  const nx = Math.ceil((g.lon0 + g.nx * g.dLon - lon0) / paso), ny = Math.ceil((lat1 - (g.lat1 - g.ny * g.dLat)) / paso);
  const filas = [];
  for (let f = 0; f < ny; f++) {
    const lat = lat1 - (f + 0.5) * paso;
    const tramos = [];
    let previo = 0, inicio = -1;
    for (let c = 0; c <= nx; c++) {
      const si = c < nx && valorEn(res, lat, lon0 + (c + 0.5) * paso) <= km;
      if (si && inicio < 0) inicio = c;
      if (!si && inicio >= 0) { tramos.push(inicio - previo, c - inicio); previo = c; inicio = -1; }
    }
    filas.push(tramos);
  }
  return { lon0: +lon0.toFixed(4), lat1: +lat1.toFixed(4), paso, nx, ny, filas };
}
