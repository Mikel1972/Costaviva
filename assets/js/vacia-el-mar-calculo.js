// assets/js/vacia-el-mar-calculo.js — cuentas puras de «Vacía el mar»
// (2026-12-12), sin DOM ni three.js, para poder probarlas en Node
// (test/vacia-el-mar.test.js). La página está en assets/js/vacia-el-mar.js.

// Zonas publicadas (lista cerrada: la página dice la suya en <main
// data-zona> y nunca se pide una ruta que no esté aquí). Cada una es solo
// datos: assets/vacia-el-mar/zonas/<id>.json y sus .bin
// (scripts/vacia-el-mar/preparar.mjs) y su página (functions/_lib/vacia-el-mar.js).
export const ZONAS = ["vasco", "hauraki", "asturias", "tenerife", "rias-baixas", "cantabria", "cook-strait", "kaikoura", "nazare", "setubal", "cap-de-creus"];
export const ZONA_INICIAL = "vasco";
export const zonaDePagina = (z) => (ZONAS.includes(z) ? z : ZONA_INICIAL);

// Color del fondo por profundidad (m, hacia abajo): ocre en lo somero, azul
// en lo hondo. La usan la página (shader) y el «Vaciar el mar» de la vista 3D
// de la app (assets/js/vista-3d-vaciar.js).
export const RAMPA = [
  [0, "#FFD75E"], [45, "#F2AE00"], [75, "#EFD49A"], [140, "#E9E4D2"], [220, "#C9DCEE"],
  [500, "#94B8E6"], [1000, "#6890DC"], [2000, "#3A63CC"], [3000, "#2142AE"], [4200, "#0F2A8F"],
];

// «−1.234 m» con el signo menos de verdad y separador de miles del idioma
// (punto en español, coma en inglés).
export const fmtNivel = (m, idioma = "es") => (m < -0.5 ? "−" : "") + Math.abs(Math.round(m)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, idioma === "en" ? "," : ".") + " m";

// Deslizador 0..1000 → metros. Cuadrático: la mitad del recorrido cubre los
// primeros ~850 m y el veril de 50 m cae al ~12 %, donde está lo que se pesca.
export const nivelDeDeslizador = (s, minM) => minM * (Math.min(Math.max(s, 0), 1000) / 1000) ** 2;
export const deslizadorDeNivel = (m, minM) => Math.round(1000 * Math.sqrt(Math.min(Math.max(m / minM, 0), 1)));

// Rectángulo de una tesela en km (x al este, y al norte), de centro a centro
// de sus muestras extremas.
export function rectTesela(t) {
  return { x0: t.x0, x1: t.x0 + (t.nx - 1) * t.paso_km, yS: t.y0 - (t.ny - 1) * t.paso_km, yN: t.y0 };
}

// Niveles de detalle: a qué distancia de la cámara al punto que se mira (km)
// se cargan las teselas de cada nivel y en qué radio alrededor de ese punto.
// Con esto, como mucho ~16 teselas de 100 m a la vez (≈ 270.000 vértices).
// Las finas (25 m, 6,4 km por tesela) solo muy cerca: como mucho ~9 a la vez.
export const LOD = { 1: { distancia: 30, radio: 0.8 }, 2: { distancia: 9, radio: 0.6 } };

// Teselas que tocan la vista: punto mirado (x, y en km) y distancia.
export function teselasNecesarias(teselas, x, y, distancia) {
  return teselas.filter((t) => {
    const l = LOD[t.nivel];
    if (!l || distancia > l.distancia) return false;
    const r = rectTesela(t), radio = distancia * l.radio + 1;
    return r.x1 >= x - radio && r.x0 <= x + radio && r.yN >= y - radio && r.yS <= y + radio;
  });
}

// Fotos finas de la costa (~1,6 m/px): solo con la cámara a menos de 7 km
// del punto mirado (una vista de ~5 km de ancho) y las que tocan ese entorno.
// Como mucho LOD_FINAS.max a la vez (las más cercanas): 1024×1024 con
// mipmaps son ~5,6 MB de GPU cada una, y el iPhone va justo de memoria.
export const LOD_FINAS = { distancia: 7, radio: 0.6, max: 8 };
export function finasNecesarias(finas, x, y, distancia) {
  if (distancia > LOD_FINAS.distancia) return [];
  const radio = distancia * LOD_FINAS.radio + 0.3;
  const d2 = (f) => ((f.x0 + f.x1) / 2 - x) ** 2 + ((f.yS + f.yN) / 2 - y) ** 2;
  return finas.filter((f) => f.x1 >= x - radio && f.x0 <= x + radio && f.yN >= y - radio && f.yS <= y + radio)
    .sort((a, b) => d2(a) - d2(b)).slice(0, LOD_FINAS.max);
}

// Resolución de la foto más fina que hay (o habrá al acercarse) en un punto
// de tierra, en metros por píxel de foto: fotos finas, foto de la tesela de
// detalle más fina o foto general.
export function resolucionFoto(D, x, y) {
  const dentro = (r) => x >= r.x0 && x <= r.x1 && y >= r.yS && y <= r.yN;
  const fina = (D.fotos_finas || []).find(dentro);
  if (fina) return (fina.x1 - fina.x0) * 1000 / 1024;
  let mejor = null;
  for (const t of D.teselas || []) {
    if (!t.foto) continue;
    const r = rectTesela(t);
    if (dentro(r) && (!mejor || t.nivel > mejor.nivel)) mejor = t;
  }
  if (mejor) return (mejor.nx * mejor.paso_km * 1000) / 512;
  return D.foto ? D.ancho_km * 1000 / (D.foto_px || 2048) : Infinity;
}
// Distancia mínima de la cámara (km) para que cada píxel de foto no ocupe
// más de AUMENTO_MAX píxeles CSS de pantalla (más cerca solo se ve borroso).
export const AUMENTO_MAX = 1.5;
export function distanciaMinimaFoto(resM, altoPx, fovGrados) {
  if (!Number.isFinite(resM)) return 0;
  return resM * altoPx / (AUMENTO_MAX * 2 * Math.tan(fovGrados * Math.PI / 360) * 1000);
}

// Etiquetas sin pisarse: se colocan por orden y se esconde la que choca con
// una ya puesta. cajas: [{ x0, y0, x1, y1 } | null] en píxeles.
export function sinSolapes(cajas) {
  const puestas = [];
  return cajas.map((c) => {
    if (!c) return false;
    if (puestas.some((p) => c.x0 < p.x1 && c.x1 > p.x0 && c.y0 < p.y1 && c.y1 > p.y0)) return false;
    puestas.push(c);
    return true;
  });
}
