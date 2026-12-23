// scripts/vacia-el-mar/preparar.mjs — datos de las páginas «Vacía el mar»
// (2026-12-12, prototipo). Sin IA. Sin red: los ficheros de entrada se bajan
// o se hacen aparte (ver abajo).
//
// Entrada: la carpeta de trabajo de scripts/marketing/reel-fondo/
// preparar_datos.py para la región (alturas.f32: rejilla float32 en metros,
// fila 0 = norte; datos.json: tamaño y etiquetas con x/y en km y su altura
// real) y, si la zona tiene fuentes finas, una carpeta con:
//   - DTM de alta resolución de EMODnet en formato .emo (CSV con ';': lon;
//     lat; min; max; media; ...; profundidad positiva hacia abajo), bajados
//     de https://downloads.emodnet-bathymetry.eu/high_resolution/<archivo>.zip
//   - rejillas ya hechas en km (<nombre>.f32 + <nombre>.json con x0, y0,
//     paso_km, nx, ny; NaN sin dato), como la de las isóbatas del MAPA que
//     escribe scripts/vacia-el-mar/mapa_plataforma.py.
//
// Salida, en assets/vacia-el-mar/zonas/:
//   <zona>.json            todo lo de la zona: tamaño, rango, exageración,
//                          veril, idioma, créditos, etiquetas y teselas.
//   <zona>-v<V>.bin        vista general (media de FACTOR×FACTOR celdas).
//   <zona>-v<V>/n1-<i>-<j>.bin  teselas de la rejilla original (100 m;
//                          128×128 celdas con una de solape) donde hay
//                          costa, plataforma o talud. Se cargan al acercarse.
//   <zona>-v<V>/n2-<id>[-<i>-<j>].bin  teselas finas (25 m, 256×256 con una
//                          de solape); donde la fuente fina no tiene dato, la
//                          rejilla original, fundida en el borde.
// Todo en Uint16 (0..65535 = min_m..max_m de cada fichero, fila 0 = norte).
// Las fotos de la tierra van aparte: scripts/vacia-el-mar/fotos.py (después).
//
// Uso:
//   node scripts/vacia-el-mar/preparar.mjs <carpeta de trabajo> <zona> [carpeta de fuentes finas]
// Una zona nueva = una entrada en ZONAS de aquí, su id en ZONAS de
// assets/js/vacia-el-mar-calculo.js y su página en functions/_lib/vacia-el-mar.js.
// Si cambian las alturas, sube VERSION (va en los nombres: caché de un día).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [carpeta, zona = "vasco", carpetaFinos = null] = process.argv.slice(2);
if (!carpeta) { console.error("Uso: node scripts/vacia-el-mar/preparar.mjs <carpeta> <zona> [carpeta de fuentes finas]"); process.exit(1); }
const VERSION_BASE = 1;   // por zona: `version` en ZONAS
const TESELA = 128;        // celdas de la rejilla original por tesela de nivel 1
const TESELA_FINA = 256;   // muestras por tesela fina
const CORTE_DETALLE = -1500;

// Por zona: idioma, créditos, exageración, veril, factor de la vista general,
// si lleva teselas de nivel 1, etiquetas que se enseñan (texto de datos.json
// → texto en la página; solo pueblos y rasgos del fondo, nada de puntos de
// pesca concretos) y fuentes finas.
const ZONAS = {
  vasco: {
    idioma: "es", nombre: "costa vasca", exageracion: 5, veril_m: -50, factor: 3, teselas: true,
    paradas: [-50, -150, -700, -1500],
    // Vista inicial: punto mirado (x, z en km; z positivo = sur) y qué parte
    // del ancho cabe en el móvil en vertical (se recortan los lados).
    vista: { vertical: [0, -4], horizontal: [0, 6], ancho_vertical: 0.41 },
    texto_compartir: "¿Qué hay bajo la costa vasca? Baja el mar con el dedo:",
    fuentes: [
      "Batimetría: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Copernicus (UE/ESA)",
    ],
    aviso: "Relieve exagerado ×5 en vertical. No sirve para navegar.",
    // Proyección de preparar_datos.py: equirectangular centrada en la caja.
    caja: { oeste: -3.3, este: -1.3, sur: 43.22, norte: 44.3 },
    finos: [
      {
        id: "capbreton", formato: "emo", archivo: "540_DTM_1-64_Canyon.emo", paso_km: 0.025,
        nombre: "Cabecera del cañón de Capbreton",
        fuente: "Cabecera del cañón de Capbreton: SHOM, DTM 1/64' (2018), vía EMODnet Bathymetry HRSM, CC BY 4.0",
      },
      {
        id: "bermeo-getaria", formato: "rejilla", archivo: "mapa-bermeo-getaria",
        nombre: "De Bermeo a Getaria",
        fuente: "De Bermeo a Getaria: MAPA, Batimetría de la Plataforma Continental (isóbatas 1:50.000), CC BY 4.0",
      },
    ],
    etiquetas: [
      { de: "Bermeo" }, { de: "Getaria" }, { de: "Donostia" }, { de: "Capbreton" },
      { de: "Veril de 50 m" },
      { de: "Plataforma continental", sub: "llana, entre −100 y −150 m" },
      { de: "Cañón de Capbreton", sub: "−200 m a 4 km de la playa", cerca: 63 },
      { de: "Talud continental", sub: "cae más de 1.000 m en 7 km" },
      { de: "Cañón de Capbreton", sub: "más de 2.500 m de profundidad", cerca: -47 },
    ],
  },
  hauraki: {
    idioma: "en", nombre: "Hauraki Gulf", exageracion: 12, veril_m: -20, factor: 1, teselas: false,
    // El fondo necesita ×12 (no pasa de −78 m), pero la tierra a ×12 eran
    // pinchos (Waiheke de 2,8 km de alto): la tierra va a ×3.
    exageracion_tierra: 3,
    paradas: [-10, -20, -35, -50],
    vista: { vertical: [0, 2], horizontal: [0, 2], ancho_vertical: 0.5 },
    // El golfo no pasa de −78 m: la rampa de color (pensada hasta −4.200 m)
    // se estira ×4 para que se vean las diferencias.
    escala_color: 4,
    texto_compartir: "What's under the Hauraki Gulf? Drain it with your finger:",
    fuentes: [
      "Bathymetry: GEBCO Compilation Group (2026) GEBCO_2026 Grid, smoothed; near Waiheke, LINZ Waiheke Island Coastal LiDAR (2025-2026), CC BY 4.0",
      "Land: LINZ (Toitū Te Whenua), New Zealand LiDAR 1m DEM, CC BY 4.0; Copernicus DEM GLO-90 where there is no LiDAR",
    ],
    aviso: "Vertical relief ×12 under the sea, ×3 on land. Not for navigation.",
    caja: { oeste: 174.7, este: 175.6, sur: -37.0, norte: -36.3 },
    finos: [],
    etiquetas: [
      { de: "Auckland" }, { de: "Waiheke" }, { de: "Coromandel" },
      { de: "20 m contour", texto: "Gulf floor", sub: "flat, 20 to 40 m deep" },
    ],
  },
  // 2026-12-13 (Mikel: «Vacía el mar» de otras zonas, prioridad del robot).
  // Más ligeras que la vasca: sin fuentes finas de batimetría y fotos finas
  // solo alrededor de uno o dos puertos (scripts/vacia-el-mar/fotos.py).
  asturias: {
    idioma: "es", nombre: "costa de Asturias", exageracion: 4, veril_m: -50, factor: 3, teselas: true,
    paradas: [-50, -150, -1000, -3000],
    vista: { vertical: [-4, 10], horizontal: [-4, 6], ancho_vertical: 0.75 },
    texto_compartir: "¿Qué hay bajo el mar de Asturias? Baja el mar con el dedo:",
    fuentes: [
      "Batimetría: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Copernicus (UE/ESA)",
    ],
    aviso: "Relieve exagerado ×4 en vertical. No sirve para navegar.",
    caja: { oeste: -6.45, este: -5.45, sur: 43.45, norte: 44.2 },
    finos: [],
    etiquetas: [
      { de: "Cudillero" }, { de: "Avilés" }, { de: "Luanco" }, { de: "Gijón" }, { de: "Cabo Peñas" },
      { de: "Veril de 50 m" },
      { de: "Plataforma continental", sub: "llana, entre −100 y −200 m" },
      { de: "Cañón de Avilés", sub: "más de 3.200 m de profundidad" },
      { de: "Llanura abisal", sub: "más de 4.700 m, a 70 km de Cudillero" },
    ],
  },
  "cook-strait": {
    idioma: "en", nombre: "Cook Strait", exageracion: 4, exageracion_tierra: 2, veril_m: -50, factor: 1, teselas: false, suavizar_mar_km: 0.45,
    paradas: [-50, -200, -800, -1600],
    vista: { vertical: [0, 2], horizontal: [0, 2], ancho_vertical: 0.8 },
    texto_compartir: "What's under Cook Strait? Drain it with your finger:",
    fuentes: [
      "Bathymetry: GEBCO Compilation Group (2026) GEBCO_2026 Grid",
      "Land: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 and © Airbus 2014-2018, Copernicus (EU/ESA)",
    ],
    aviso: "Vertical relief ×4 under the sea, ×2 on land. Not for navigation.",
    caja: { oeste: 173.9, este: 175.35, sur: -41.95, norte: -41.0 },
    finos: [],
    etiquetas: [
      { de: "Wellington" }, { de: "Picton" }, { de: "Cape Palliser" },
      { de: "Cook Strait", sub: "between the two islands" },
      { de: "Cook Strait Canyon", sub: "over 1,600 m deep" },
      { de: "Hikurangi Trough", sub: "over 2,500 m deep" },
    ],
  },
  tenerife: {
    idioma: "es", nombre: "Tenerife", exageracion: 2, veril_m: -50, factor: 3, teselas: true,
    paradas: [-50, -200, -1000, -2500],
    vista: { vertical: [0, 4], horizontal: [0, 2], ancho_vertical: 0.8 },
    texto_compartir: "¿Qué hay bajo el mar de Tenerife? Baja el mar con el dedo:",
    fuentes: [
      "Batimetría: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Copernicus (UE/ESA)",
    ],
    aviso: "Relieve exagerado ×2 en vertical. No sirve para navegar.",
    caja: { oeste: -17.0, este: -16.05, sur: 27.95, norte: 28.65 },
    finos: [],
    etiquetas: [
      { de: "Santa Cruz" }, { de: "Los Cristianos" }, { de: "Puerto de la Cruz" },
      { de: "Teide", sub: "el pico más alto de España" },
      { de: "Veril de 50 m" },
      { de: "Entre Tenerife y Gran Canaria", sub: "más de 2.600 m de profundidad" },
    ],
  },
  "rias-baixas": {
    idioma: "es", nombre: "Rías Baixas", exageracion: 5, veril_m: -100, factor: 3, teselas: true,
    paradas: [-20, -50, -100, -1000],
    vista: { vertical: [16, 2], horizontal: [6, 0], ancho_vertical: 0.7 },
    texto_compartir: "¿Qué hay bajo el mar de las Rías Baixas? Baja el mar con el dedo:",
    fuentes: [
      "Batimetría: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Copernicus (UE/ESA)",
    ],
    aviso: "Relieve exagerado ×5 en vertical. No sirve para navegar.",
    caja: { oeste: -9.75, este: -8.6, sur: 41.95, norte: 42.65 },
    finos: [],
    etiquetas: [
      { de: "Vigo" }, { de: "Cangas" }, { de: "Baiona" }, { de: "Bueu" }, { de: "Sanxenxo" }, { de: "Illas Cíes" },
      { de: "Veril de 100 m", sub: "la plataforma, llana y ancha" },
      { de: "Talud continental", sub: "más de 2.200 m de profundidad" },
    ],
  },
  // 2026-12-13 (Mikel a un seguidor: «¡Cantabria va en la siguiente!»).
  // v2 (2026-12-17, Mikel: «la visual aérea del principio debe mostrar la
  // costa y el cañón en su totalidad»): toda la costa de Cantabria, de San
  // Vicente de la Barquera a Castro Urdiales, y mar adentro hasta los cañones
  // de Santander y Torrelavega (nombres y sitio: gacetero de Marine Regions /
  // GEBCO, MRGID 4714 y 4717; profundidades: EMODnet).
  cantabria: {
    idioma: "es", nombre: "costa de Cantabria", exageracion: 4, veril_m: -50, factor: 3, teselas: true, version: 2,
    // Teselas de 100 m también en lo hondo: el reel recorre el cañón de
    // Santander a −3.600 m y con la rejilla de 300 m se veía un azul liso.
    corte_detalle: -4300,
    paradas: [-10, -50, -1000, -3000],
    vista: { vertical: [0, 0], horizontal: [0, 0], ancho_vertical: 0.9 },
    texto_compartir: "¿Qué hay bajo el mar de Cantabria? Baja el mar con el dedo:",
    fuentes: [
      "Batimetría: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Copernicus (UE/ESA)",
      "Nombres de los cañones: Marine Regions (gacetero de GEBCO), CC BY 4.0",
    ],
    aviso: "Relieve exagerado ×4 en vertical. No sirve para navegar.",
    caja: { oeste: -4.55, este: -3.1, sur: 43.33, norte: 44.22 },
    finos: [],
    // Las cifras de los `sub` salen de los datos (test/vacia-el-mar.test.js).
    etiquetas: [
      { de: "Santander" }, { de: "Cabo Mayor" }, { de: "Comillas" }, { de: "San Vicente de la Barquera" },
      { de: "Santoña" }, { de: "Laredo" }, { de: "Castro Urdiales" },
      { de: "Bahía de Santander", sub: "casi toda a menos de 10 m" },
      { de: "Veril de 50 m" },
      { de: "Plataforma continental", sub: "llana, entre −100 y −200 m" },
      { de: "Cabecera del cañón de Santander", sub: "más de 700 m a menos de 25 km de Santander" },
      { de: "Cañón de Santander", sub: "más de 3.600 m de profundidad" },
      { de: "Cañón de Torrelavega", sub: "más de 4.100 m de profundidad" },
      { de: "Golfo de Bizkaia", sub: "más de 3.800 m" },
      // Profundidades por el eje del cañón (lo más hondo a menos de 0,8 km; reel v3).
      { de: "−3.520 m", sub: "fondo del cañón" },
      { de: "−3.430 m", sub: "fondo del cañón" },
      { de: "−2.850 m", sub: "fondo del cañón" },
      { de: "−1.440 m", sub: "fondo del cañón" },
    ],
  },
  // 2026-12-13 (embudo de Portugal, Mikel): o canhão da Nazaré, primeira zona
  // em português. A cabeça do canhão fica a ~2 km da praia.
  nazare: {
    idioma: "pt", nombre: "Nazaré", exageracion: 3, veril_m: -50, factor: 3, teselas: true,
    paradas: [-10, -100, -1000, -4000],
    vista: { vertical: [18, 0], horizontal: [0, 2], ancho_vertical: 0.55 },
    texto_compartir: "O que há debaixo do mar da Nazaré? Esvazie o mar com o dedo:",
    fuentes: [
      "Batimetria: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Terra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 e © Airbus 2014-2018, Copernicus (UE/ESA)",
    ],
    aviso: "Relevo exagerado ×3 na vertical. Não serve para navegar.",
    caja: { oeste: -10.25, este: -8.95, sur: 39.36, norte: 39.78 },
    finos: [],
    etiquetas: [
      { de: "Nazaré" }, { de: "São Martinho do Porto" }, { de: "Peniche" }, { de: "Berlengas" },
      { de: "Cabeça do canhão", sub: "mais de 200 m a menos de 2 km da costa" },
      { de: "Plataforma continental", sub: "entre −50 e −150 m" },
      { de: "Canhão da Nazaré", sub: "mais de 4.100 m de profundidade" },
    ],
  },
  // 2026-12-14 (contenido de Portugal): o canhão de Setúbal, ao largo de
  // Sesimbra. A cabeça fica na baía de Setúbal, a uns 10 km da costa de Tróia.
  setubal: {
    idioma: "pt", nombre: "Sesimbra e Setúbal", exageracion: 3, veril_m: -50, factor: 3, teselas: true,
    paradas: [-10, -100, -1000, -4000],
    vista: { vertical: [15, 0], horizontal: [0, 2], ancho_vertical: 0.55 },
    texto_compartir: "O que há debaixo do mar de Sesimbra? Esvazie o mar com o dedo:",
    fuentes: [
      "Batimetria: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Terra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 e © Airbus 2014-2018, Copernicus (UE/ESA)",
    ],
    aviso: "Relevo exagerado ×3 na vertical. Não serve para navegar.",
    caja: { oeste: -10.05, este: -8.72, sur: 37.98, norte: 38.58 },
    finos: [],
    etiquetas: [
      { de: "Sesimbra" }, { de: "Setúbal" }, { de: "Cabo Espichel" },
      { de: "Cabeça do canhão", sub: "mais de 300 m a 10 km da costa" },
      { de: "Plataforma continental", sub: "entre −50 e −150 m" },
      { de: "Canhão de Setúbal", sub: "mais de 4.200 m de profundidade" },
    ],
  },
  // 2026-12-14 (Mikel: «exactamente el mismo [que el vasco], en zonas con cañones»).
  kaikoura: {
    idioma: "en", nombre: "Kaikōura", exageracion: 3, exageracion_tierra: 1.5, veril_m: -50, factor: 1, teselas: false, suavizar_mar_km: 0.3,
    paradas: [-50, -500, -1000, -2000],
    vista: { vertical: [0, 0], horizontal: [0, 0], ancho_vertical: 0.75 },
    texto_compartir: "What's under the sea off Kaikōura? Drain it with your finger:",
    fuentes: [
      "Bathymetry: GEBCO Compilation Group (2026) GEBCO_2026 Grid, smoothed",
      "Land: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 and © Airbus 2014-2018, Copernicus (EU/ESA)",
    ],
    aviso: "Vertical relief ×3 under the sea, ×1.5 on land. Not for navigation.",
    caja: { oeste: 173.45, este: 174.35, sur: -42.85, norte: -42.2 },
    // La orilla de GEBCO + Copernicus a 150 m salía en escalones de cerca:
    // 25 m con el LiDAR de LINZ alrededor del pueblo y la península
    // (scripts/vacia-el-mar/costa_fina_nz.py).
    finos: [
      {
        id: "kaikoura-costa", formato: "rejilla", archivo: "linz-kaikoura",
        nombre: "Kaikōura y la península",
        fuente: "Kaikōura and the peninsula, 25 m: LINZ (Toitū Te Whenua), New Zealand LiDAR 1m DEM, CC BY 4.0",
      },
    ],
    etiquetas: [
      { de: "Kaikōura" },
      { de: "50 m contour" },
      { de: "Canyon head", sub: "past 1,000 m less than 5 km from the coast" },
      { de: "Kaikōura Canyon", sub: "over 2,200 m deep" },
    ],
  },
  // 2026-12-23 (Mikel: «Vacía el mar» mediterráneo del Cap de Creus, con
  // pesca): de Llançà a la bahía de Roses y mar adentro por el cañón de Cap
  // de Creus, cuya cabecera pasa de −300 m a 4 km del faro (EMODnet).
  "cap-de-creus": {
    idioma: "es", nombre: "Cap de Creus", exageracion: 4, exageracion_tierra: 2, veril_m: -50, factor: 3, teselas: true,
    // Todo el fondo pasa de −1.500 m: teselas de 100 m en toda la zona.
    paradas: [-20, -100, -300, -1000],
    vista: { vertical: [-6, 0], horizontal: [0, 0], ancho_vertical: 0.7 },
    texto_compartir: "¿Qué hay bajo el mar del Cap de Creus? Baja el mar con el dedo:",
    fuentes: [
      "Batimetría: EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0",
      "Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Copernicus (UE/ESA)",
    ],
    aviso: "Relieve exagerado ×4 en vertical bajo el mar y ×2 en tierra. No sirve para navegar.",
    caja: { oeste: 3.02, este: 3.78, sur: 42.12, norte: 42.45 },
    finos: [],
    // Las cifras de los `sub` salen de los datos (test/vacia-el-mar.test.js).
    etiquetas: [
      { de: "Cadaqués" }, { de: "Roses" }, { de: "El Port de la Selva" }, { de: "Llançà" }, { de: "Cap de Creus" },
      { de: "Veril de 50 m" },
      { de: "Plataforma continental", sub: "llana, a unos 100 m" },
      { de: "Cabecera del cañón", sub: "más de 300 m a 4 km del cabo" },
      { de: "Cañón de Cap de Creus", sub: "más de 1.300 m de profundidad" },
    ],
  },
};

const Z = ZONAS[zona];
const VERSION = Z?.version ?? VERSION_BASE;
if (!Z) throw new Error(`Zona sin configurar en ZONAS: ${zona}`);
const D = JSON.parse(readFileSync(join(carpeta, "datos.json"), "utf8"));
const buf = readFileSync(join(carpeta, "alturas.f32"));
const H = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const { nx, ny, paso_km: P } = D;
const ancho = nx * P, alto = ny * P;
// GEBCO (15", ~460 m) remuestreado a 150 m se ve en terrazas de cerca: el
// fondo se suaviza (gaussiana de `suavizar_mar_km`) y la tierra no se toca.
if (Z.suavizar_mar_km) {
  const sig = Z.suavizar_mar_km / P, r = Math.ceil(3 * sig);
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sig * sig)));
  const pasada = (src, dx, dy) => {
    const out = new Float32Array(src.length);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let s = 0, w = 0;
      for (let q = -r; q <= r; q++) {
        const ii = Math.min(nx - 1, Math.max(0, i + q * dx)), jj = Math.min(ny - 1, Math.max(0, j + q * dy));
        s += src[jj * nx + ii] * k[q + r]; w += k[q + r];
      }
      out[j * nx + i] = s / w;
    }
    return out;
  };
  const S = pasada(pasada(H, 1, 0), 0, 1);
  // Solo el mar, y sin subir por encima de −0,5 m (la orilla sigue siendo orilla).
  for (let q = 0; q < H.length; q++) if (H[q] < 0) H[q] = Math.min(S[q], -0.5);
}
const DIR = join(RAIZ, "assets", "vacia-el-mar", "zonas");
const DIR_T = join(DIR, `${zona}-v${VERSION}`);
if (existsSync(DIR_T)) rmSync(DIR_T, { recursive: true });
mkdirSync(DIR_T, { recursive: true });

function cuantizar(R) {
  let min = Infinity, max = -Infinity;
  for (const v of R) { if (v < min) min = v; if (v > max) max = v; }
  if (max - min < 1) max = min + 1;
  const q = new Uint16Array(R.length);
  for (let k = 0; k < R.length; k++) q[k] = Math.round((R[k] - min) / (max - min) * 65535);
  return { q, min: +min.toFixed(2), max: +max.toFixed(2) };
}
// Altura de la rejilla original en un punto (km), bilineal entre centros.
function alturaBilineal(x, y) {
  const fi = Math.min(Math.max((x + ancho / 2) / P - 0.5, 0), nx - 1.001);
  const fj = Math.min(Math.max((alto / 2 - y) / P - 0.5, 0), ny - 1.001);
  const i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j;
  const h = (ii, jj) => H[jj * nx + ii];
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}

// 1) Vista general.
const F = Z.factor;
const mx = Math.floor(nx / F), my = Math.floor(ny / F);
const R = new Float32Array(mx * my);
for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
  let s = 0;
  for (let b = 0; b < F; b++) for (let a = 0; a < F; a++) s += H[(j * F + b) * nx + i * F + a];
  R[j * mx + i] = s / (F * F);
}
const general = cuantizar(R);
writeFileSync(join(DIR, `${zona}-v${VERSION}.bin`), Buffer.from(general.q.buffer));

// 2) Teselas de la rejilla original. x0/y0: centro de la primera muestra (oeste/norte).
const teselas = [];
for (let tj = 0; Z.teselas && tj * TESELA < ny - 1; tj++) for (let ti = 0; ti * TESELA < nx - 1; ti++) {
  const i0 = ti * TESELA, j0 = tj * TESELA;
  const tx = Math.min(TESELA + 1, nx - i0), ty = Math.min(TESELA + 1, ny - j0);
  const T = new Float32Array(tx * ty);
  let util = false;
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const v = H[(j0 + j) * nx + i0 + i];
    T[j * tx + i] = v; if (v > (Z.corte_detalle ?? CORTE_DETALLE)) util = true;
  }
  if (!util) continue;
  const c = cuantizar(T), archivo = `n1-${ti}-${tj}.bin`;
  writeFileSync(join(DIR_T, archivo), Buffer.from(c.q.buffer));
  teselas.push({ nivel: 1, archivo: `${zona}-v${VERSION}/${archivo}`, nx: tx, ny: ty, paso_km: P,
    x0: +((i0 + 0.5) * P - ancho / 2).toFixed(4), y0: +(alto / 2 - (j0 + 0.5) * P).toFixed(4), min_m: c.min, max_m: c.max });
}

// 3) Fuentes finas → rejilla en km con NaN sin dato → relleno con la
// original, fundido de 8 muestras en el borde del dato y teselas.
const { caja } = Z;
const latc = (caja.sur + caja.norte) / 2, lonc = (caja.oeste + caja.este) / 2;
const kx = 111.32 * Math.cos(latc * Math.PI / 180), ky = 110.57;
const fuentes = [...Z.fuentes];
const pasoMinimo = (v) => { const u = [...new Set(v)].sort((a, b) => a - b); let m = Infinity; for (let k = 1; k < u.length; k++) if (u[k] - u[k - 1] > 1e-7) m = Math.min(m, u[k] - u[k - 1]); return m; };

function rejillaDeEmo(f) {
  const filas = readFileSync(join(carpetaFinos, f.archivo), "utf8").trim().split("\n").map((l) => l.split(";"));
  const lon = filas.map((r) => +r[0]), lat = filas.map((r) => +r[1]), prof = filas.map((r) => -Number(r[4]));
  const pasoLon = pasoMinimo(lon), pasoLat = pasoMinimo(lat);
  const lo0 = Math.min(...lon), la1 = Math.max(...lat);
  const gx = Math.round((Math.max(...lon) - lo0) / pasoLon) + 1, gy = Math.round((la1 - Math.min(...lat)) / pasoLat) + 1;
  const G = new Float32Array(gx * gy).fill(NaN);
  for (let k = 0; k < lon.length; k++) G[Math.round((la1 - lat[k]) / pasoLat) * gx + Math.round((lon[k] - lo0) / pasoLon)] = prof[k];
  const fino = (lo, la) => {   // bilineal; NaN si falta alguna esquina
    const fi = (lo - lo0) / pasoLon, fj = (la1 - la) / pasoLat;
    const i = Math.floor(fi), j = Math.floor(fj);
    if (i < 0 || j < 0 || i >= gx - 1 || j >= gy - 1) return NaN;
    const a = fi - i, b = fj - j, g = (ii, jj) => G[jj * gx + ii];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  const xa = (lo0 - lonc) * kx, xb = (lo0 + (gx - 1) * pasoLon - lonc) * kx;
  const ya = (la1 - latc) * ky, yb = (la1 - (gy - 1) * pasoLat - latc) * ky;
  const p = f.paso_km, tx = Math.floor((xb - xa) / p) + 1, ty = Math.floor((ya - yb) / p) + 1;
  const T = new Float32Array(tx * ty);
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) T[j * tx + i] = fino(lonc + (xa + i * p) / kx, latc + (ya - j * p) / ky);
  return { T, tx, ty, xa, ya, p };
}
function rejillaHecha(f) {
  const m = JSON.parse(readFileSync(join(carpetaFinos, `${f.archivo}.json`), "utf8"));
  const b = readFileSync(join(carpetaFinos, `${f.archivo}.f32`));
  return { T: new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(), tx: m.nx, ty: m.ny, xa: m.x0, ya: m.y0, p: m.paso_km };
}

for (const f of Z.finos || []) {
  if (!carpetaFinos) { console.warn(`Sin carpeta de fuentes finas: se omite ${f.id}`); continue; }
  const { T, tx, ty, xa, ya, p } = f.formato === "emo" ? rejillaDeEmo(f) : rejillaHecha(f);
  const conDato = new Uint8Array(tx * ty);
  for (let k = 0; k < T.length; k++) conDato[k] = Number.isFinite(T[k]) ? 1 : 0;
  const B = 8, dist = new Float32Array(tx * ty);
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const k = j * tx + i;
    dist[k] = conDato[k] ? B : 0;
  }
  for (let pase = 0; pase < B; pase++) for (let j = 1; j < ty - 1; j++) for (let i = 1; i < tx - 1; i++) {
    const k = j * tx + i;
    dist[k] = Math.min(dist[k], dist[k - 1] + 1, dist[k + 1] + 1, dist[k - tx] + 1, dist[k + tx] + 1);
  }
  let n = 0;
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const k = j * tx + i;
    // El borde de la rejilla fina también se funde: así casa con la de al lado.
    const w = Math.min(dist[k], i, j, tx - 1 - i, ty - 1 - j) / B;
    const ref = alturaBilineal(xa + i * p, ya - j * p);
    if (conDato[k]) n++;
    T[k] = conDato[k] ? (w < 1 ? T[k] * w + ref * (1 - w) : T[k]) : ref;
  }
  // Teselas finas: solo las que tienen dato de la fuente fina.
  let creadas = 0;
  for (let tj = 0; tj * TESELA_FINA < ty - 1; tj++) for (let ti = 0; ti * TESELA_FINA < tx - 1; ti++) {
    const i0 = ti * TESELA_FINA, j0 = tj * TESELA_FINA;
    const sx = Math.min(TESELA_FINA + 1, tx - i0), sy = Math.min(TESELA_FINA + 1, ty - j0);
    if (sx < 3 || sy < 3) continue;
    const S = new Float32Array(sx * sy);
    let datos = 0;
    for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
      const k = (j0 + j) * tx + i0 + i;
      S[j * sx + i] = T[k]; datos += conDato[k];
    }
    if (datos < 0.05 * sx * sy) continue;
    const c = cuantizar(S), archivo = `n2-${f.id}-${ti}-${tj}.bin`;
    writeFileSync(join(DIR_T, archivo), Buffer.from(c.q.buffer));
    teselas.push({ nivel: 2, id: `${f.id}-${ti}-${tj}`, nombre: f.nombre, archivo: `${zona}-v${VERSION}/${archivo}`, nx: sx, ny: sy, paso_km: p,
      x0: +(xa + i0 * p).toFixed(4), y0: +(ya - j0 * p).toFixed(4), min_m: c.min, max_m: c.max });
    creadas++;
  }
  fuentes.push(f.fuente);
  console.log(`  fina ${f.id}: ${tx}×${ty} a ${p * 1000} m, ${Math.round(100 * n / (tx * ty))} % con dato, ${creadas} teselas`);
}

// 4) Etiquetas.
const alturaGeneral = (x, y) => {
  const i = Math.min(mx - 1, Math.max(0, Math.round((x + ancho / 2) / (P * F) - 0.5)));
  const j = Math.min(my - 1, Math.max(0, Math.round((alto / 2 - y) / (P * F) - 0.5)));
  return R[j * mx + i];
};
const etiquetas = Z.etiquetas.map((el) => {
  const e = D.etiquetas.find((x) => x.texto === el.de && (el.cerca === undefined || Math.abs(x.x - el.cerca) < 5));
  if (!e) throw new Error(`Etiqueta no encontrada: ${el.de}`);
  return { texto: el.texto ?? e.texto, sub: el.sub ?? e.sub ?? null, tipo: e.tipo, x: +e.x.toFixed(2), y: +e.y.toFixed(2), alt_m: Math.round(e.alt_m), alt_rejilla_m: Math.round(alturaGeneral(e.x, e.y)) };
});

const salida = {
  zona, idioma: Z.idioma, nombre: Z.nombre, alturas: `${zona}-v${VERSION}.bin`,
  nx: mx, ny: my, paso_km: +(P * F).toFixed(4), ancho_km: +ancho.toFixed(3), alto_km: +alto.toFixed(3),
  caja: Z.caja, min_m: general.min, max_m: general.max, codificacion: "uint16 lineal min_m..max_m, fila 0 = norte",
  exageracion: Z.exageracion, ...(Z.exageracion_tierra ? { exageracion_tierra: Z.exageracion_tierra } : {}), veril_m: Z.veril_m, paradas: Z.paradas, vista: Z.vista, escala_color: Z.escala_color ?? 1, texto_compartir: Z.texto_compartir, fuentes, aviso: Z.aviso,
  etiquetas, teselas,
};
writeFileSync(join(DIR, `${zona}.json`), JSON.stringify(salida) + "\n");
console.log(`${salida.alturas}: ${mx}×${my}, ${general.min}..${general.max} m; ${teselas.filter((t) => t.nivel === 1).length} teselas de nivel 1, ${teselas.filter((t) => t.nivel === 2).length} finas`);
for (const e of etiquetas) console.log(`  ${e.texto} (${e.sub ?? ""}): ${e.alt_m} m (vista general ${e.alt_rejilla_m} m)`);
