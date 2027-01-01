// scripts/marketing/reel-tabla.mjs — reel «¿Mapa o tabla?» (2026-12-09):
// presenta la vista de tabla /tabla. Plantilla reutilizable, sin IA y a coste 0.
//
// Por qué así (datos de Mikel): los reels se ven 3 s de media y el 65 % los
// salta; funcionan los útiles y concretos (tallas mínimas de la dorada, 206
// reproducciones) y los aciertos reales (122); la variante corta B del
// acierto fue peor. Así que nada de logo al principio: desde el fotograma 1 la
// tabla de un spot ya se está desplazando por las horas con sus colores, con
// la pregunta enorme encima; luego el foco en 4 filas, el interruptor
// «Mapa | Tabla» y el cierre.
//
//   0-1,5 s  «¿Mapa o tabla?» sobre la tabla moviéndose
//   1,5-4 s  foco en índice, ola, viento y agua: «Todo, hora a hora, 7 días»
//   4-6 s    interruptor Mapa ↔ Tabla: «Elige cómo verlo»
//   6-8 s    logo + «Enlace en la bio · 14 días gratis» (la llamada de los otros reels) + costaviva.org
//
// La tabla es la DE VERDAD: tabla.html y assets/js/tabla*.js en un Chromium
// de móvil (reel-tabla-captura.mjs, con test/navegador/web.mjs), un PNG por
// fotograma. Los datos son INVENTADOS (reel-tabla-datos.mjs): el vídeo lo dice
// («Datos de ejemplo») y el texto del post no da ni un número de ellos.
// El mapa es un dibujo propio con la costa de OpenStreetMap del repo
// (assets/datos/tierra/, © OpenStreetMap contributors, en el propio mapa): el
// mapa real de la app usa teselas de fuera que en el robot no se cargan.
//
// Spots: públicos de la app (sus páginas están en el sitemap): Bakio (es),
// Raglan (en, NZ), Peniche (pt). Sin personas, sin sitios secretos, sin
// música (como los demás reels: audio mudo). Sin precio.
//
// Idiomas (--idioma, o el input idioma del workflow):
//   - es: España (mercado es), borrador + Issue como los demás reels.
//   - en: Nueva Zelanda (mercado nz, 07:00 de NZ).
//   - pt: Portugal: sin cuenta en el robot; MP4 + texto como artefacto
//     `reel-portugues` para subirlos a mano (como el reel del acierto).
//
// Uso:  node reel-tabla.mjs [--idioma es|en|pt] [--fecha AAAA-MM-DD] [--hora HH:MM]
//         [--sin-apuntar] [--salida <ruta.mp4>] [--fotogramas <ruta.png>]
//   --sin-apuntar: solo el MP4 (sin reel-pendiente.json ni calendario).
//   --salida: dónde dejar el MP4 (por defecto assets/marketing/reels/).
//   --fotogramas: además, una hoja con 6 fotogramas (para revisarlo).
// En local, las librerías de las CDN de la página: NAVEGADOR_CDN_CACHE=<carpeta>.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SPOTS_REEL } from "./reel-tabla-datos.mjs";
import { campanaDePieza, MARCA_ENLACE, hoyMadrid, hoyEn, MERCADOS, enlaceCampana, sumarDias } from "./calendario.mjs";
import { HASHTAGS_NZ } from "./pieza-nz.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAIZ_REPO = join(__dirname, "..", "..");
export const PLANTILLA_TABLA = pathToFileURL(join(__dirname, "plantillas", "reel-tabla.html")).href;
export const DURACION_TABLA = 8;
export const FPS = 30;
export const IDIOMAS = ["es", "en", "pt"];
// Filas que se resaltan entre 1,5 y 4 s (ids de VARIABLES de assets/js/tabla.js).
export const FILAS_CLAVE = ["indice", "ola", "viento", "tempAgua"];
// Momentos de la hoja de fotogramas (s).
export const MOMENTOS_HOJA = [0.6, 1.3, 2.4, 3.5, 4.8, 7.2];

// Textos del vídeo: pocas palabras por pantalla. *palabra* sale en ocre.
// «Mapa»/«Tabla» son los del interruptor de la app (tabla.vista_mapa y
// tabla.vista_tabla de assets/i18n, sin el emoji); la llamada, la de los
// otros reels (reel-acierto.mjs, TEXTOS.*.cta). pt: português europeu, «você».
export const TEXTOS = {
  es: {
    mercado: "es", hora: "13:00", nuevo: "NUEVO",
    gancho: "¿Mapa o *tabla*?", filas: "Todo, hora a hora, *7\u00a0días*", elige: "Elige *cómo verlo*",
    mapa: "Mapa", tabla: "Tabla", ejemplo: "Datos de ejemplo", cta: "Enlace en la bio · 14 días gratis", web: "costaviva.org",
    credito: "© OpenStreetMap contributors",
  },
  en: {
    mercado: "nz", hora: "07:00", nuevo: "NEW",
    gancho: "Map or *table*?", filas: "Everything, hour by\u00a0hour, *7\u00a0days*", elige: "Choose *how you see\u00a0it*",
    mapa: "Map", tabla: "Table", ejemplo: "Example data", cta: "Link in bio · 14-day free trial", web: "costaviva.org",
    credito: "© OpenStreetMap contributors",
  },
  pt: {
    mercado: null, hora: "13:00", nuevo: "NOVO",
    gancho: "Mapa ou *tabela*?", filas: "Tudo, hora a hora, *7\u00a0dias*", elige: "Escolha *como ver*",
    mapa: "Mapa", tabla: "Tabela", ejemplo: "Dados de exemplo", cta: "Link na bio · 14 dias grátis", web: "costaviva.org",
    credito: "© OpenStreetMap contributors",
  },
};

// Texto del post. Solo lo que la /tabla hace de verdad (CLAUDE.md, «Vista de
// tabla»): lista de sitios cerca, tabla de −4 h a +7 días, colores, ⓘ, el
// interruptor. Ningún número de los datos de ejemplo. NZ: sin marea (la
// tabla de NZ no la tiene). La tabla es Premium: «prueba 14 días gratis».
export const CAPTION = {
  es: [
    "📋 ¿Mapa o tabla? Ahora eliges tú.",
    "",
    "Nueva vista de tabla en Costaviva: los spots y pueblos de costa cerca de ti y, al tocar uno, su tabla hora a hora, desde 4 horas antes hasta 7 días después.",
    "",
    "🎣 Índice de pesca, ola, periodo, mar de fondo, viento, rachas, agua, marea, clorofila…",
    "🎨 Cada casilla con su color: de un vistazo ves qué horas pintan bien y cuáles no.",
    "ⓘ ¿Una fila que no te suena? Toca la ⓘ y te lo explica.",
    "🗺️ ¿Prefieres el mapa? Un toque en «Mapa | Tabla» y cambias.",
    "",
    `🔗 Prueba 14 días gratis: ${MARCA_ENLACE}`,
    "",
    "📌 Los números del vídeo son de ejemplo.",
    "",
    "#pesca #pescadesdecosta #surfcasting #pescarecreativa #mareas #costaviva",
  ],
  en: [
    "📋 Map or table? Now you choose.",
    "",
    "New table view in Costaviva: the spots and coastal towns near you and, tap one, its hour-by-hour table, from 4 hours ago to 7 days ahead.",
    "",
    "🎣 Fishing index, waves, period, swell, wind, gusts, water temperature, chlorophyll…",
    "🎨 Every cell is colour-coded: see at a glance which hours look good and which don't.",
    "ⓘ Not sure what a row means? Tap the ⓘ and it explains.",
    "🗺️ Prefer the map? One tap on «Map | Table» and you're back.",
    "",
    `🔗 Try it free for 14 days: ${MARCA_ENLACE}`,
    "",
    "📌 The numbers in the video are just an example.",
    "",
    HASHTAGS_NZ,
  ],
  pt: [
    "📋 Mapa ou tabela? Agora a escolha é sua.",
    "",
    "Nova vista de tabela na Costaviva: os spots e as localidades de costa perto de si e, ao tocar num, a sua tabela hora a hora, desde 4 horas antes até 7 dias depois.",
    "",
    "🎣 Índice de pesca, onda, período, ondulação, vento, rajadas, água, maré, clorofila…",
    "🎨 Cada casa com a sua cor: vê num relance que horas estão boas e quais não.",
    "ⓘ Uma linha que não conhece? Toque no ⓘ e explica-lhe.",
    "🗺️ Prefere o mapa? Um toque em «Mapa | Tabela» e muda.",
    "",
    `🔗 Experimente 14 dias grátis: ${MARCA_ENLACE}`,
    "",
    "📌 Os números do vídeo são apenas um exemplo.",
    "",
    "#pescaportugal #pesca #pescadecosta #surfcasting #costaviva",
  ],
};
export const captionTabla = (idioma = "es") => CAPTION[idioma].join("\n");

// Campaña (UTM): «20261212-reel-tabla», «…-reel-tabla-nz», «…-reel-tabla-pt».
export function campanaDeTabla(fecha, idioma = "es") {
  return campanaDePieza(fecha, `reel-tabla${idioma === "es" ? "" : idioma === "en" ? "-nz" : "-pt"}`);
}
export const rutaReel = (fecha, idioma = "es") => `assets/marketing/reels/${fecha}-tabla${idioma === "es" ? "" : idioma === "en" ? "-nz" : "-pt"}.mp4`;

// Desplazamiento de la tabla (px CSS del móvil) en el instante t: rápido en el
// gancho, despacio con el foco en las filas y otra vez más deprisa después.
// Velocidad constante por tramos = pasos iguales entre fotogramas.
export function desplazamiento(t) {
  const tramos = [[0, 1.5, 600], [1.5, 4, 180], [4, Infinity, 420]];
  let x = 0;
  for (const [a, b, v] of tramos) if (t > a) x += (Math.min(t, b) - a) * v;
  return x;
}

// ---------------------------------------------------------------------------
// Mapa: la costa de assets/datos/tierra/<es|nz>.geojson alrededor del spot,
// el spot y sus vecinos. Un SVG del tamaño de la captura (px CSS del móvil).
export function mapaSvg(spot, { ancho, alto, credito = "© OpenStreetMap contributors" }) {
  const geo = JSON.parse(readFileSync(join(RAIZ_REPO, "assets", "datos", "tierra", `${spot.lat < 0 ? "nz" : "es"}.geojson`), "utf8"));
  const puntos = [spot, ...spot.vecinos];
  const coslat = Math.cos((spot.lat * Math.PI) / 180);
  // Encuadre: todos los sitios con margen, con la proporción de la tarjeta.
  let medioX = Math.max(...puntos.map((p) => Math.abs(p.lon - spot.lon) * coslat)) * 1.3 + 0.03;
  let medioY = Math.max(...puntos.map((p) => Math.abs(p.lat - spot.lat))) * 1.3 + 0.03;
  if (medioX / medioY > ancho / alto) medioY = (medioX * alto) / ancho; else medioX = (medioY * ancho) / alto;
  // El centro, un poco hacia el mar (spot.mar: «N» u «O»): costa en medio.
  const cLat = spot.lat + (spot.mar === "N" ? 0.3 * medioY : 0);
  const cLon = spot.lon - (spot.mar === "O" ? (0.3 * medioX) / coslat : 0);
  const x = (lon) => ((lon - cLon) * coslat + medioX) / (2 * medioX) * ancho;
  const y = (lat) => (cLat + medioY - lat) / (2 * medioY) * alto;
  const dentro = (anillo) => anillo.some(([lo, la]) => Math.abs((lo - spot.lon) * coslat) < medioX * 1.6 && Math.abs(la - spot.lat) < medioY * 1.6);
  const trazos = [];
  for (const f of geo.features) {
    const g = f.geometry;
    const polis = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poli of polis) {
      if (!dentro(poli[0])) continue;
      trazos.push(poli.map((anillo) => `M${anillo.map(([lo, la]) => `${x(lo).toFixed(1)},${y(la).toFixed(1)}`).join("L")}Z`).join(""));
    }
  }
  const color = ["#35C97A", "#F7BE25", "#35C97A"];
  const marcas = puntos.map((p, i) => {
    const px = x(p.lon), py = y(p.lat), principal = i === 0, r = principal ? 13 : 9;
    const nombre = String(p.nombre).replace(/\s*\((PT|ES)\)$/, "");
    // Nombre del spot del reel encima del punto; los vecinos, debajo.
    return `<g>${principal ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="24" fill="#F2AE00" opacity=".35"/>` : ""}`
      + `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r}" fill="${color[i % 3]}" stroke="#0A1745" stroke-width="3"/>`
      + `<text x="${px.toFixed(1)}" y="${(principal ? py - r - 10 : py + r + 18).toFixed(1)}" text-anchor="middle" font-family="Atkinson, sans-serif" font-weight="700" font-size="${principal ? 22 : 17}" fill="#0A1745" stroke="#fff" stroke-width="5" paint-order="stroke">${nombre.replace(/[&<>]/g, "")}</text></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="xMidYMid slice">`
    + `<defs><pattern id="olas" width="28" height="14" patternUnits="userSpaceOnUse"><path d="M0 10q7-6 14 0t14 0" fill="none" stroke="#fff" stroke-width="1.3" opacity=".35"/></pattern></defs>`
    + `<rect width="${ancho}" height="${alto}" fill="#8FA9EC"/><rect width="${ancho}" height="${alto}" fill="url(#olas)"/>`
    + `<path d="${trazos.join("")}" fill="#F4EBD6" stroke="#0F2A8F" stroke-width="2" fill-rule="evenodd"/>`
    + marcas
    + `<text x="8" y="${alto - 8}" font-family="Atkinson, sans-serif" font-size="10" fill="#0A1745" opacity=".8">${credito}</text></svg>`;
}

// Todo lo que pinta la plantilla.
export function piezaTabla(idioma, medidas, mapa) {
  const T = TEXTOS[idioma];
  if (!T) throw new Error(`Idioma ${idioma}: solo ${IDIOMAS.join(", ")}`);
  return { idioma, textos: T, medidas, mapa, filasClave: FILAS_CLAVE };
}

// Todo lo que se ve (vídeo + post): para los tests.
export function textosVisibles(idioma) {
  const T = TEXTOS[idioma];
  return [T.nuevo, T.gancho, T.filas, T.elige, T.mapa, T.tabla, T.ejemplo, T.cta, T.web, captionTabla(idioma)].join("\n");
}

// ---------------------------------------------------------------------------
// Montaje: capturas de la /tabla → plantilla fotograma a fotograma → MP4.
export async function montarReelTabla({ idioma, salida, hoja = "" }) {
  const spot = SPOTS_REEL[idioma];
  const dir = mkdtempSync(join(tmpdir(), "reel-tabla-"));
  const total = DURACION_TABLA * FPS;
  // La tabla solo se ve hasta las 6 s (luego el cierre): una captura por fotograma.
  const conTabla = 6.1 * FPS;
  try {
    const { abrirNavegador } = await import("./render.mjs");
    const { capturarTabla } = await import("./reel-tabla-captura.mjs");
    const navegador = await abrirNavegador();
    try {
      const cuadros = [];
      for (let n = 0; n < conTabla; n++) cuadros.push({ archivo: `a${String(n).padStart(4, "0")}.png`, scroll: desplazamiento(n / FPS) });
      const medidas = await capturarTabla({ navegador, idioma, spot, dir, cuadros });
      const mapa = mapaSvg(spot, { ancho: medidas.clip.width, alto: medidas.clip.height, credito: TEXTOS[idioma].credito });
      const datos = piezaTabla(idioma, medidas, mapa);
      const ctx = await navegador.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
      await ctx.route(/^https?:\/\//, (r) => r.abort());
      const page = await ctx.newPage();
      await page.goto(PLANTILLA_TABLA);
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate((d) => window.preparar(d), datos);
      for (let n = 0; n < total; n++) {
        const captura = n < conTabla ? pathToFileURL(join(dir, cuadros[n].archivo)).href : null;
        await page.evaluate((f) => window.fotograma(f), { t: n / FPS, captura });
        await page.waitForFunction(() => document.getElementById("app").complete);
        await page.screenshot({ path: join(dir, `f${String(n).padStart(4, "0")}.png`) });
      }
      await ctx.close();
    } finally {
      await navegador.close();
    }
    mkdirSync(dirname(salida), { recursive: true });
    execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", join(dir, "f%04d.png"),
      "-f", "lavfi", "-t", String(DURACION_TABLA), "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
      "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-profile:v", "high", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "64k", "-shortest", "-movflags", "+faststart", salida]);
    if (hoja) {
      // Hoja de revisión: 6 fotogramas en fila, a 360x640.
      const entradas = MOMENTOS_HOJA.flatMap((s) => ["-i", join(dir, `f${String(Math.round(s * FPS)).padStart(4, "0")}.png`)]);
      const filtro = MOMENTOS_HOJA.map((_, i) => `[${i}:v]scale=360:640[v${i}]`).join(";") + ";" + MOMENTOS_HOJA.map((_, i) => `[v${i}]`).join("") + `hstack=inputs=${MOMENTOS_HOJA.length}`;
      mkdirSync(dirname(hoja), { recursive: true });
      execFileSync("ffmpeg", ["-v", "error", "-y", ...entradas, "-filter_complex", filtro, "-frames:v", "1", hoja]);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`✓ ${salida} (${(statSync(salida).size / 1e6).toFixed(1)} MB)`);
}

async function main() {
  const arg = (n) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : "");
  const idioma = arg("idioma") || process.env.IDIOMA_TABLA || "es";
  if (!IDIOMAS.includes(idioma)) throw new Error(`Idioma ${idioma}: solo es, en o pt`);
  const T = TEXTOS[idioma];
  const hoy = T.mercado === "nz" ? hoyEn(MERCADOS.nz.zona) : hoyMadrid();
  const fecha = arg("fecha") || process.env.FECHA_PIEZA || sumarDias(hoy, 1);
  const hora = arg("hora") || T.hora;
  const rutaRelativa = rutaReel(fecha, idioma);
  const salida = arg("salida") ? (isAbsolute(arg("salida")) ? arg("salida") : resolve(arg("salida"))) : join(RAIZ_REPO, rutaRelativa);
  const hoja = arg("fotogramas") ? resolve(arg("fotogramas")) : "";
  await montarReelTabla({ idioma, salida, hoja });
  const caption = captionTabla(idioma);
  const campana = campanaDeTabla(fecha, idioma);
  if (process.argv.includes("--sin-apuntar") || arg("salida")) {
    console.log(`Solo el MP4: ${salida}\n\n${caption}`);
    return;
  }
  const { apuntarReel, leerJson, RUTA_ESTADO } = await import("./reel-comun.mjs");
  if (!T.mercado) {
    // Portugal: sin mercado ni cuenta en el robot. MP4 + texto para subir a
    // mano (el workflow los sube como artefacto); nada de borrador ni Issue.
    const enlace = `${enlaceCampana("instagram", campana).replace(/^https:\/\//, "")} (ou no link da bio)`;
    const rutaTexto = rutaRelativa.replace(/\.mp4$/, ".txt");
    writeFileSync(join(RAIZ_REPO, rutaTexto), caption.split(MARCA_ENLACE).join(enlace) + "\n");
    console.log(`Portugal: para subir a mano ${rutaRelativa} y ${rutaTexto}.`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `generada=false\nmanual=true\nmp4=${rutaRelativa}\ntexto=${rutaTexto}\n`);
  } else {
    const sufijo = idioma === "es" ? "" : "-nz";
    // Sin clip de vídeo (clip: null): la barrera de personas identificables
    // de veto.mjs lo deja pasar.
    apuntarReel({
      tipo: `reel-tabla${sufijo}`, caption, rutaRelativa, baseUrl: (await import("./obtener-datos.mjs")).BASE_URL,
      fecha, hora, campana, clip: null, estado: leerJson(RUTA_ESTADO), clave: `${fecha}-reel-tabla${sufijo}`, sinRotacionPeces: true, mercado: T.mercado, idioma,
    });
  }
  console.log(`Reel de la tabla, ${idioma}, ${fecha}:\n\n${caption}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error("Fallo montando el reel de la tabla:", e); process.exit(1); });
}
