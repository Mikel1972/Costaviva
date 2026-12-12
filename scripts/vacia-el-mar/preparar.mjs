// scripts/vacia-el-mar/preparar.mjs — datos de la página pública /vacia-el-mar
// (2026-12-12, prototipo). Sin IA. Sin red: los ficheros de entrada se bajan
// aparte (ver abajo).
//
// Entrada: la carpeta de trabajo de scripts/marketing/reel-fondo/
// preparar_datos.py para la región (alturas.f32: rejilla de 0,1 km, float32
// en metros, fila 0 = norte; datos.json: tamaño y etiquetas con x/y en km y
// su altura real) y, si la zona tiene teselas finas, una carpeta con sus
// DTM de alta resolución en formato .emo de EMODnet (CSV con ';': lon; lat;
// min; max; media; ...; profundidad positiva hacia abajo), bajados de
// https://downloads.emodnet-bathymetry.eu/high_resolution/<archivo>.zip
//
// Salida, en assets/vacia-el-mar/zonas/:
//   <zona>.json            todo lo de la zona: tamaño, rango, exageración,
//                          idioma, textos, créditos, etiquetas y teselas.
//   <zona>-v<V>.bin        vista general: media de 3×3 celdas (300 m).
//   <zona>-v<V>/n1-<i>-<j>.bin  teselas de detalle de 100 m (128×128 celdas,
//                          12,8 km, con una fila y columna de solape) donde
//                          hay costa, plataforma o talud (algo por encima de
//                          −1.500 m). Se cargan al acercarse.
//   <zona>-v<V>/n2-<id>.bin teselas finas (25 m) de los DTM de alta resolución;
//                          donde el DTM no tiene dato, la rejilla de 100 m.
// Todo en Uint16 (0..65535 = min_m..max_m de cada fichero, fila 0 = norte).
//
// Uso:
//   node scripts/vacia-el-mar/preparar.mjs <carpeta de trabajo> [zona] [carpeta de DTM finos]
//   (p. ej. .../reel-fondo/trabajo/vasco vasco .../hr)
// Una zona nueva = una entrada en ZONAS de aquí + su id en ZONAS de
// assets/js/vacia-el-mar.js (lista cerrada, ?zona=<id>). Si cambian las
// alturas, sube VERSION (va en los nombres: la caché es de un día).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [carpeta, zona = "vasco", carpetaFinos = null] = process.argv.slice(2);
if (!carpeta) { console.error("Uso: node scripts/vacia-el-mar/preparar.mjs <carpeta> [zona] [carpeta de DTM finos]"); process.exit(1); }
const VERSION = 1;
const FACTOR = 3;          // vista general: 3×3 celdas de 100 m
const TESELA = 128;        // celdas de 100 m por tesela de detalle
const CORTE_DETALLE = -1500;

// Por zona: idioma, textos, créditos, exageración, etiquetas que se enseñan
// (texto de datos.json → texto en la página; solo pueblos y rasgos del fondo,
// nada de puntos de pesca concretos) y DTM finos.
const ZONAS = {
  vasco: {
    idioma: "es",
    nombre: "costa vasca",
    exageracion: 5,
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
        id: "capbreton", archivo: "540_DTM_1-64_Canyon.emo", paso_km: 0.025,
        nombre: "Cabecera del cañón de Capbreton",
        fuente: "Cabecera del cañón de Capbreton: SHOM, DTM 1/64' (2018), vía EMODnet Bathymetry HRSM",
      },
    ],
    etiquetas: [
      { de: "Bermeo" }, { de: "Getaria" }, { de: "Donostia" }, { de: "Capbreton" },
      { de: "Veril de 50 m" },
      { de: "Plataforma continental", sub: "llana, entre −100 y −150 m" },
      { de: "Cañón de Capbreton", sub: "−200 m a 4 km de la playa", cerca: 63 },
      { de: "Talud continental", sub: "cae más de 1.000 m en 7 km" },
      { de: "Cañón de Capbreton", sub: "más de 2.500 m de hondo", cerca: -47 },
    ],
  },
};

const Z = ZONAS[zona];
if (!Z) throw new Error(`Zona sin configurar en ZONAS: ${zona}`);
const D = JSON.parse(readFileSync(join(carpeta, "datos.json"), "utf8"));
const buf = readFileSync(join(carpeta, "alturas.f32"));
const H = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const { nx, ny, paso_km: P } = D;
const ancho = nx * P, alto = ny * P;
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
// Altura de la rejilla de 100 m en un punto (km), bilineal entre centros.
function alturaBilineal(x, y) {
  const fi = Math.min(Math.max((x + ancho / 2) / P - 0.5, 0), nx - 1.001);
  const fj = Math.min(Math.max((alto / 2 - y) / P - 0.5, 0), ny - 1.001);
  const i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j;
  const h = (ii, jj) => H[jj * nx + ii];
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}

// 1) Vista general.
const mx = Math.floor(nx / FACTOR), my = Math.floor(ny / FACTOR);
const R = new Float32Array(mx * my);
for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) {
  let s = 0;
  for (let b = 0; b < FACTOR; b++) for (let a = 0; a < FACTOR; a++) s += H[(j * FACTOR + b) * nx + i * FACTOR + a];
  R[j * mx + i] = s / (FACTOR * FACTOR);
}
const general = cuantizar(R);
writeFileSync(join(DIR, `${zona}-v${VERSION}.bin`), Buffer.from(general.q.buffer));

// 2) Teselas de 100 m. x0/y0: centro de la primera muestra (oeste/norte).
const teselas = [];
for (let tj = 0; tj * TESELA < ny - 1; tj++) for (let ti = 0; ti * TESELA < nx - 1; ti++) {
  const i0 = ti * TESELA, j0 = tj * TESELA;
  const tx = Math.min(TESELA + 1, nx - i0), ty = Math.min(TESELA + 1, ny - j0);
  const T = new Float32Array(tx * ty);
  let util = false;
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const v = H[(j0 + j) * nx + i0 + i];
    T[j * tx + i] = v; if (v > CORTE_DETALLE) util = true;
  }
  if (!util) continue;
  const c = cuantizar(T), archivo = `n1-${ti}-${tj}.bin`;
  writeFileSync(join(DIR_T, archivo), Buffer.from(c.q.buffer));
  teselas.push({ nivel: 1, archivo: `${zona}-v${VERSION}/${archivo}`, nx: tx, ny: ty, paso_km: P,
    x0: +((i0 + 0.5) * P - ancho / 2).toFixed(4), y0: +(alto / 2 - (j0 + 0.5) * P).toFixed(4), min_m: c.min, max_m: c.max });
}

// 3) Teselas finas (DTM de alta resolución).
const { caja } = Z;
const latc = (caja.sur + caja.norte) / 2, lonc = (caja.oeste + caja.este) / 2;
const kx = 111.32 * Math.cos(latc * Math.PI / 180), ky = 110.57;
const fuentes = [...Z.fuentes];
const pasoMinimo = (v) => { const u = [...new Set(v)].sort((a, b) => a - b); let m = Infinity; for (let k = 1; k < u.length; k++) if (u[k] - u[k - 1] > 1e-7) m = Math.min(m, u[k] - u[k - 1]); return m; };
for (const f of Z.finos || []) {
  if (!carpetaFinos) { console.warn(`Sin carpeta de DTM finos: se omite ${f.id}`); continue; }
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
  // Rejilla regular en km sobre la caja del DTM.
  const xa = (lo0 - lonc) * kx, xb = (lo0 + (gx - 1) * pasoLon - lonc) * kx;
  const ya = (la1 - latc) * ky, yb = (la1 - (gy - 1) * pasoLat - latc) * ky;
  const p = f.paso_km, tx = Math.floor((xb - xa) / p) + 1, ty = Math.floor((ya - yb) / p) + 1;
  const T = new Float32Array(tx * ty), conDato = new Uint8Array(tx * ty);
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const x = xa + i * p, y = ya - j * p;
    const v = fino(lonc + x / kx, latc + y / ky);
    conDato[j * tx + i] = Number.isFinite(v) ? 1 : 0;
    T[j * tx + i] = Number.isFinite(v) ? v : alturaBilineal(x, y);
  }
  // Fundido con la de 100 m en el borde del dato (8 muestras) para que no
  // haya escalón entre teselas ni en los huecos del levantamiento.
  const B = 8, dist = new Float32Array(tx * ty);
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const k = j * tx + i;
    dist[k] = conDato[k] ? Math.min(B, i, j, tx - 1 - i, ty - 1 - j) : 0;
  }
  for (let pase = 0; pase < B; pase++) for (let j = 1; j < ty - 1; j++) for (let i = 1; i < tx - 1; i++) {
    const k = j * tx + i;
    dist[k] = Math.min(dist[k], dist[k - 1] + 1, dist[k + 1] + 1, dist[k - tx] + 1, dist[k + tx] + 1);
  }
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const k = j * tx + i, w = dist[k] / B;
    if (w < 1) T[k] = T[k] * w + alturaBilineal(xa + i * p, ya - j * p) * (1 - w);
  }
  const c = cuantizar(T), archivo = `n2-${f.id}.bin`;
  writeFileSync(join(DIR_T, archivo), Buffer.from(c.q.buffer));
  teselas.push({ nivel: 2, id: f.id, nombre: f.nombre, archivo: `${zona}-v${VERSION}/${archivo}`, nx: tx, ny: ty, paso_km: p,
    x0: +xa.toFixed(4), y0: +ya.toFixed(4), min_m: c.min, max_m: c.max });
  fuentes.push(f.fuente);
  const n = conDato.reduce((s, v) => s + v, 0);
  console.log(`  fina ${f.id}: ${tx}×${ty} a ${p * 1000} m (${(xb - xa).toFixed(1)}×${(ya - yb).toFixed(1)} km, ${Math.round(100 * n / (tx * ty))} % con dato del DTM), ${c.min}..${c.max} m`);
}

// 4) Etiquetas.
const alturaGeneral = (x, y) => {
  const i = Math.min(mx - 1, Math.max(0, Math.round((x + ancho / 2) / (P * FACTOR) - 0.5)));
  const j = Math.min(my - 1, Math.max(0, Math.round((alto / 2 - y) / (P * FACTOR) - 0.5)));
  return R[j * mx + i];
};
const etiquetas = Z.etiquetas.map((el) => {
  const e = D.etiquetas.find((x) => x.texto === el.de && (el.cerca === undefined || Math.abs(x.x - el.cerca) < 5));
  if (!e) throw new Error(`Etiqueta no encontrada: ${el.de}`);
  return { texto: e.texto, sub: el.sub ?? e.sub ?? null, tipo: e.tipo, x: +e.x.toFixed(2), y: +e.y.toFixed(2), alt_m: Math.round(e.alt_m), alt_rejilla_m: Math.round(alturaGeneral(e.x, e.y)) };
});

const salida = {
  zona, idioma: Z.idioma, nombre: Z.nombre, alturas: `${zona}-v${VERSION}.bin`,
  nx: mx, ny: my, paso_km: +(P * FACTOR).toFixed(4), ancho_km: +ancho.toFixed(3), alto_km: +alto.toFixed(3),
  min_m: general.min, max_m: general.max, codificacion: "uint16 lineal min_m..max_m, fila 0 = norte",
  exageracion: Z.exageracion, texto_compartir: Z.texto_compartir, fuentes, aviso: Z.aviso,
  etiquetas, teselas,
};
writeFileSync(join(DIR, `${zona}.json`), JSON.stringify(salida) + "\n");
console.log(`${salida.alturas}: ${mx}×${my}, ${general.min}..${general.max} m; ${teselas.filter((t) => t.nivel === 1).length} teselas de 100 m, ${teselas.filter((t) => t.nivel === 2).length} finas`);
for (const e of etiquetas) console.log(`  ${e.texto} (${e.sub ?? ""}): ${e.alt_m} m (vista general ${e.alt_rejilla_m} m)`);
