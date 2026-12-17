// scripts/camaras/comprobar-camaras.mjs
// Corrido cada 30 min por .github/workflows/camaras-salud.yml. Pedido
// explícito del usuario (2026-09-18): un punto rojo automático cuando una
// webcam no está devolviendo imagen real. Decisión explícita suya, ya
// documentada en supabase/migrations/20260918120000_camara_estado.sql: NO
// se intenta distinguir "de noche, oscuro de verdad" de "cámara caída" —
// si el frame no tiene variación real de brillo (plano de verdad, típico
// de un frame de error del proveedor, un "sin señal", o un objetivo
// tapado/roto), cuenta como sin señal sea cual sea la causa.
//
// Tres comprobaciones independientes, todas cuentan como "sin señal":
// 1. Frame PLANO — sin variación de brillo real (ver UMBRAL_DESVIACION).
// 2. Frame CONGELADO — con contenido real, pero IDÉNTICO al de la
//    comprobación anterior durante más de UMBRAL_CONGELADA_MS seguidas.
//    Añadido el mismo día tras encontrar el caso real en preview: Mundaka
//    y Sopelana no estaban planas (tienen luces/olas/nubes de sobra) pero
//    sí llevaban ~13h congeladas — la de Mundaka con su propia fecha
//    grabada en la imagen ("2026-09-17 20:50"), la de Sopelana un
//    atardecer de la noche anterior — y la cabecera Last-Modified del
//    proveedor no servía para detectarlo (decía "hace 24 min" en la de
//    Mundaka, sin relación con cuándo cambió el contenido de verdad). Por
//    eso esto compara el CONTENIDO decodificado (hash), nunca cabeceras
//    HTTP del proveedor. 3h de margen es tiempo de sobra para que
//    cualquier cámara de mar en directo muestre algo distinto por las
//    olas/la luz, incluso de noche.
// 3. Fallo de descarga/decodificación (http_xxx, sin_respuesta,
//    sin_pixeles) o frame plano, pero solo si se repite en la
//    comprobación INMEDIATAMENTE SIGUIENTE (ver UMBRAL_FALLOS_SEGUIDOS).
//    Bug real reportado por el usuario el mismo día: castrourdiales salió
//    "sin señal" por un único 502 pasajero del servidor de Cantabria (las
//    6 cámaras de ese proveedor fallaron juntas esa vez) — comprobó la
//    cámara a mano y la imagen real tenía solo 15 min. Con
//    comprobaciones cada 30 min, exigir 2 fallos seguidos significa que
//    el problema tiene que durar más de media hora para llegar a
//    mostrarse — un simple bache de red ya no pinta un punto rojo.
//
// Mismo motivo que scripts/turbidez/medir-turbidez.mjs para vivir aquí y
// no en Cloudflare Pages: Workers no tiene ninguna API de imagen/canvas
// para decodificar JPG/WebP/PNG ni para sacar un frame de un stream HLS —
// hace falta un runner real de Node con `sharp` + `ffmpeg` del sistema.
//
// Nunca inventa un dato: un spot cuya imagen no se puede descargar o
// decodificar se manda igualmente como "sin señal" (motivo distinto,
// para poder diferenciarlo en el histórico si hiciera falta depurar) — a
// diferencia de turbidez, aquí "no se pudo comprobar" SÍ es información
// útil en sí misma (si el proxy no responde, probablemente el usuario
// tampoco vería nada al abrir el panel de esa webcam).

import sharp from "sharp";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WEBCAMS } from "../../functions/webcam/[slug].js";
import { decidirEstado, UMBRAL_DESVIACION, UMBRAL_FALLOS_SEGUIDOS } from "./decidir-estado.mjs";
import { CAMARAS_EXTERNAS, claveSalud, resultadoComprobacionExterna, lecturaSaludExterna } from "../../assets/js/camaras-externas.js";
import { ajustarConApis, consultarYoutube, consultarWindy } from "./apis-externas.mjs";
import { tocaRevisarReserva } from "./sin-servicio.mjs";

// Reserva (2026-12-17, Mikel): una cámara con más de 3 días sin servicio pasa
// a datos-robots/camaras-reserva.json (volcado diario, scripts/camaras/
// sin-servicio.mjs). Ya está oculta en la app; aquí solo se vuelve a pedir una
// vez al mes, o si la otra cámara del spot también cae (tocaRevisarReserva).
function leerReserva() {
  try {
    return JSON.parse(readFileSync(new URL("../../datos-robots/camaras-reserva.json", import.meta.url), "utf8")).reserva || [];
  } catch {
    return [];
  }
}

const BASE_URL = "https://costaviva.org";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
const CRON_SECRET = process.env.CRON_SECRET;
if (!CRON_SECRET) {
  console.error("Falta la variable de entorno CRON_SECRET");
  process.exit(1);
}

// Umbrales y decisión de salud de las cámaras propias: decidir-estado.mjs
// (con test, test/estado-camaras.test.js).

// Mismas URLs que WEBCAMS_HLS en index.html — mantener sincronizado a
// mano, igual que ya hace SPOTS_VIDEO en scripts/turbidez/medir-turbidez.mjs.
const WEBCAMS_VIDEO = {
  // Playa de Berria (Santoña, Watsay Surf School) — ver el comentario
  // igual en index.html (WEBCAMS_HLS). Alias movido, corregido 2026-09-25.
  // 2026-09-28: se comprueba a través de nuestro resolvedor de alias
  // (functions/webcam/hls/[slug].js), que es lo mismo que pinta la app.
  santona: "https://costaviva.org/webcam/hls/santona",
  // Sopela (ayuntamiento, IPCamLive) — ver el comentario igual en
  // index.html (WEBCAMS_HLS). Mismo motivo para excluirla del bucle de
  // imagen fija más abajo (skipPorVideo): lo que se comprueba tiene que
  // ser lo que de verdad se pinta en pantalla, no la imagen de reserva
  // que ya no se muestra mientras esta entrada de vídeo exista.
  // Ver el comentario largo en WEBCAMS_HLS de index.html: el alias de
  // IPCamLive cambió el 2026-09-25 (s61 -> s153, streamid nuevo).
  sopelana: "https://costaviva.org/webcam/hls/sopelana",
  hondarribia: "https://58f14c0895a20.streamlock.net/camaramar/GIP_hondarribia_169.stream/playlist.m3u8",
  donostia: "https://58f14c0895a20.streamlock.net/camaramar/GIP_zurriola_169.stream/playlist.m3u8",
  orio: "https://58f14c0895a20.streamlock.net/camaramar/GIP_orio_169.stream/playlist.m3u8",
  zarautz: "https://58f14c0895a20.streamlock.net/camaramar/GIP_zarautz_169.stream/playlist.m3u8",
  deba: "https://58f14c0895a20.streamlock.net/camaramar/GIP_deba_169.stream/playlist.m3u8",
  mutriku: "https://58f14c0895a20.streamlock.net/camaramar/GIP_saturraran_169.stream/playlist.m3u8",
  // Getaria y Zumaia, añadidas 2026-09-19 — ver los comentarios iguales en
  // index.html (WEBCAMS_HLS).
  getaria: "https://58f14c0895a20.streamlock.net/camaramar/GIP_getaria_169.stream/playlist.m3u8",
  zumaia: "https://58f14c0895a20.streamlock.net/camaramar/GIP_zumaia2.stream/playlist.m3u8",
};

// Decodifica el buffer (JPEG/WebP/PNG, o un frame ya extraído del vídeo) a
// una versión pequeña en escala de grises — de ahí saca la desviación
// típica de brillo (detecta "plano") y un hash del contenido (detecta
// "congelado"). Reducir a 80px de ancho, además de más rápido, hace el
// hash tolerante al ruido de recompresión que un mismo proveedor a veces
// introduce entre una petición y otra sin que la imagen real haya
// cambiado.
async function analizarBuffer(buffer) {
  const { data } = await sharp(buffer)
    .resize(80, null, { fit: "inside" })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const n = data.length;
  if (!n) return null;
  let suma = 0;
  for (let i = 0; i < n; i++) suma += data[i];
  const media = suma / n;
  let sumaCuadrados = 0;
  for (let i = 0; i < n; i++) sumaCuadrados += (data[i] - media) ** 2;
  const desviacion = Math.sqrt(sumaCuadrados / n);
  const hash = createHash("sha256").update(data).digest("hex");
  return { desviacion, hash };
}

// Motivo de un fallo del proxy (2026-10-11). Cuando TODAS las fuentes fallan,
// functions/webcam/[slug].js responde siempre 502 con el error de cada
// fuente en `detalle`. Guardar solo "http_502" escondía la causa real: el
// parte del 2026-10-10 tenía 8 cámaras en http_502 que eran tres cosas
// distintas (404 del dueño en Alicante; 522 de Cloudflare al no poder
// conectar con cantabria.es y con apps.socib.es). Ahora el motivo dice qué
// devolvió el ORIGEN de la última fuente probada: origen_404, origen_522...
// (522 = el edge de Cloudflare no consigue conectar con ese servidor: no es
// nuestra URL ni el User-Agent, la conexión ni siquiera llega).
async function motivoFalloProxy(resp) {
  let cuerpo = null;
  try { cuerpo = await resp.json(); } catch {}
  if (resp.status !== 502 || !Array.isArray(cuerpo?.detalle) || !cuerpo.detalle.length) return `http_${resp.status}`;
  const m = String(cuerpo.detalle[cuerpo.detalle.length - 1]).match(/HTTP (\d{3})/);
  return m ? `origen_${m[1]}` : "origen_sin_respuesta";
}

async function comprobarImagen(slug) {
  const resp = await fetchConTiempo(`${BASE_URL}/webcam/${slug}`, { headers: { "User-Agent": "CostaVivaCamarasBot/1.0" } }, TIEMPO.propia);
  if (!resp.ok) return { ok: false, motivo: await motivoFalloProxy(resp) };
  // Índice de la fuente que sirvió de verdad (ver functions/webcam/[slug].js)
  // — >0 significa que la principal falló y el proxy recurrió sola a una de
  // reserva sin que el usuario lo note; aquí sí interesa saberlo para
  // reportarlo, aunque la app siga funcionando con normalidad.
  const fuenteUsada = Number(resp.headers.get("x-webcam-fuente-indice") ?? 0) || 0;
  const buffer = Buffer.from(await resp.arrayBuffer());
  const r = await analizarBuffer(buffer);
  if (!r) return { ok: false, motivo: "sin_pixeles", fuenteUsada };
  return { ok: true, ...r, fuenteUsada };
}

async function comprobarVideo(url) {
  const dir = mkdtempSync(join(tmpdir(), "camaras-"));
  const salida = join(dir, "frame.jpg");
  try {
    execFileSync(
      "ffmpeg",
      ["-y", "-loglevel", "error", "-i", url, "-frames:v", "1", "-q:v", "2", salida],
      { timeout: 30000 }
    );
    const buffer = readFileSync(salida);
    const r = await analizarBuffer(buffer);
    if (!r) return { ok: false, motivo: "sin_pixeles" };
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, motivo: "sin_respuesta" };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Cámaras de terceros (assets/js/camaras-externas.js, 2026-10-08). Sus
// dueños prohíben descargar o analizar sus fotogramas, así que aquí NO se
// baja su imagen: solo se pregunta si sigue publicada. Imagen oficial de
// SkylineWebcams: HEAD de la imagen de inserción (cabeceras, sin cuerpo).
// YouTube: su oEmbed público (200 = el vídeo existe y admite inserción; no
// dice si está emitiendo, para eso haría falta la Data API y la regla es
// "sin API"). Resto (MEO Beachcam): HEAD de la página del dueño.
// Con curl y no con fetch: MEO Beachcam responde 403 a fetch de Node (filtra
// por la huella TLS del cliente, no por el User-Agent; con curl y el mismo
// User-Agent honesto responde 200). Visto el 2026-10-08 desde una sesión,
// pero desde los runners de GitHub (IP de centro de datos) MEO responde 403
// también a curl: su protección anti-bots. No se intenta esquivar; en modo
// "enlace" un 401/403/429 se guarda como no_verificable_<código>, que no es
// "caída" (ver resultadoComprobacionExterna en assets/js/camaras-externas.js).
function pedirSinCuerpo(url) {
  const pedir = (metodo) => {
    // Tabuladores: el content-type y el Last-Modified llevan espacios.
    // Last-Modified (de la última respuesta tras -L) para ver si una
    // "imagen_oficial" lleva días parada (resultadoComprobacionExterna).
    const args = ["-sS", "-L", "--max-time", "20", "-o", "/dev/null", "-A", "CostaVivaCamarasBot/1.0", "-w", "%{http_code}\t%{content_type}\t%header{last-modified}"];
    if (metodo === "HEAD") args.push("-I");
    const [codigo, tipo = "", modificada = ""] = execFileSync("curl", [...args, url], { encoding: "utf8", timeout: 25000 }).trim().split("\t");
    return { status: Number(codigo), tipo: tipo.split(" ")[0], modificada };
  };
  const r = pedir("HEAD");
  return r.status === 405 || r.status === 403 ? pedir("GET") : r;
}

async function comprobarExterna(camara, pedir = pedirSinCuerpo) {
  // Dueños cuyos términos prohíben robots sin permiso escrito (p. ej. Tairua,
  // Earth Sciences NZ, 2026-12-17): no se les hace ninguna petición.
  if (camara.sin_robot) return { ok: true, motivo: "no_verificable_condiciones" };
  let url = camara.url;
  if (camara.modo === "imagen_oficial") url = camara.imagen;
  // Iframe del dueño (CoroLive, NZ, 2026-10-11): HEAD de la página del iframe.
  else if (camara.modo === "iframe_oficial") url = camara.iframe;
  else if (camara.youtube_id) url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(camara.url)}`;
  try {
    const { status, tipo, modificada } = pedir(url);
    return resultadoComprobacionExterna(camara, status, tipo, modificada);
  } catch {
    return { ok: false, motivo: "sin_respuesta" };
  }
}

// Lee el estado guardado la pasada anterior de cada cámara — hace falta
// para decidir "ultima_senal_en" (ver el comentario largo en
// functions/registrar-estado-camaras.js), si el hash de esta pasada es el
// mismo que el de la anterior (frame congelado), y cuántos fallos seguidos
// lleva (debounce de fallos/frame plano).
async function estadoPrevioPorSlug() {
  const resp = await fetchConTiempo(`${SUPABASE_URL}/rest/v1/camara_estado?select=spot_slug,sin_senal,motivo,comprobado_en,ultima_senal_en,hash_frame,hash_desde,fallos_seguidos`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  }, TIEMPO.lote);
  if (!resp.ok) return {};
  const filas = await resp.json();
  return Object.fromEntries(
    filas.map((f) => [
      f.spot_slug,
      { ultimaSenalEn: f.ultima_senal_en, hashFrame: f.hash_frame, hashDesde: f.hash_desde, fallosSeguidos: f.fallos_seguidos ?? 0, sinSenal: !!f.sin_senal, motivo: f.motivo, comprobadoEn: f.comprobado_en },
    ])
  );
}

function construirLectura(slug, bruto, previo, ahora) {
  const estado = decidirEstado(bruto, previo, ahora);
  // "ultima_senal_en" se basa en si ESTA lectura fue buena de verdad (no en
  // si el debounce ya lo enseña como sin señal) — así "sin señal desde hace
  // X" cuenta desde el último frame realmente bueno, no desde que empezó a
  // mostrarse en pantalla.
  const lecturaBuena = bruto.ok && bruto.desviacion >= UMBRAL_DESVIACION;
  return {
    spot: slug,
    sinSenal: estado.sinSenal,
    motivo: estado.motivo,
    ultimaSenalEn: lecturaBuena ? ahora : (previo?.ultimaSenalEn ?? null),
    fallosSeguidos: estado.fallosSeguidos,
    hashFrame: estado.hashFrame,
    hashDesde: estado.hashDesde,
    // 0 = sirvió la fuente principal; >0 = el proxy tuvo que recurrir a una
    // de reserva (ver functions/webcam/[slug].js) — la app sigue mostrando
    // imagen real, pero interesa saber que la principal está fallando.
    fuenteUsada: bruto.fuenteUsada ?? 0,
  };
}

async function main() {
  const previo = await estadoPrevioPorSlug().catch((e) => {
    console.log("No se pudo leer el estado previo, se asumirá vacío:", e.message);
    return {};
  });
  const ahora = new Date().toISOString();
  const lecturas = [];
  // Cámaras en reserva que esta pasada no toca pedir: siguen vigiladas (el
  // volcado no debe olvidarlas) pero no se les hace ninguna petición.
  const camarasApp = Object.fromEntries(Object.entries(previo).map(([k, v]) => [k, { sinSenal: v.sinSenal, motivo: v.motivo }]));
  const propias = new Set([...Object.keys(WEBCAMS), ...Object.keys(WEBCAMS_VIDEO)]);
  const enReservaSinPedir = new Set(
    leerReserva().filter((e) => !tocaRevisarReserva(e, previo[e.clave], camarasApp, Date.parse(ahora), propias)).map((e) => e.clave)
  );
  if (enReservaSinPedir.size) console.log(`En reserva, sin pedir esta pasada: ${[...enReservaSinPedir].join(", ")}`);

  // Spots que ya se comprueban como vídeo (WEBCAMS_VIDEO, más abajo) se
  // saltan aquí aunque también tengan una entrada de imagen fija de
  // reserva en WEBCAMS (functions/webcam/[slug].js) -- lo que hay que
  // vigilar es lo que de verdad se pinta en pantalla (ver index.html,
  // pintarWebcam(): WEBCAMS_HLS gana siempre a la imagen fija).
  for (const slug of Object.keys(WEBCAMS)) {
    if (WEBCAMS_VIDEO[slug] || enReservaSinPedir.has(slug)) continue;
    let bruto;
    try {
      bruto = await comprobarImagen(slug);
    } catch (e) {
      bruto = { ok: false, motivo: "error_descarga" };
    }
    const lectura = construirLectura(slug, bruto, previo[slug], ahora);
    lecturas.push(lectura);
    const avisoReserva = lectura.fuenteUsada > 0 ? ` [usando fuente de reserva #${lectura.fuenteUsada}]` : "";
    console.log(`${lectura.sinSenal ? "✗" : "✓"} ${slug}: ${lectura.motivo}${avisoReserva}`);
  }
  for (const [slug, url] of Object.entries(WEBCAMS_VIDEO)) {
    if (enReservaSinPedir.has(slug)) continue;
    const bruto = await comprobarVideo(url);
    const lectura = construirLectura(slug, bruto, previo[slug], ahora);
    lecturas.push(lectura);
    console.log(`${lectura.sinSenal ? "✗" : "✓"} ${slug} (vídeo): ${lectura.motivo}`);
  }

  // YouTube y Windy: su API dice si el directo sigue y si la cámara está
  // activa y con imagen reciente (una llamada para todas; sin clave, nada).
  const apis = {
    youtube: await consultarYoutube(CAMARAS_EXTERNAS.map((c) => c.youtube_id).filter(Boolean), (process.env.YOUTUBE_API_KEY || "").trim()),
    windy: await consultarWindy(
      CAMARAS_EXTERNAS.map((c) => c.windy_id ?? String(c.url || "").match(/windy\.com\/webcams\/(\d+)/)?.[1]).filter(Boolean),
      (process.env.WINDY_WEBCAMS_KEY || "").trim(),
    ),
  };
  for (const camara of CAMARAS_EXTERNAS) {
    const clave = claveSalud(camara);
    if (enReservaSinPedir.has(clave)) continue;
    const bruto = ajustarConApis(camara, await comprobarExterna(camara), apis);
    const lectura = lecturaSaludExterna(clave, bruto, previo[clave], ahora, UMBRAL_FALLOS_SEGUIDOS);
    lecturas.push(lectura);
    const marca = lectura.motivo.startsWith("no_verificable") ? "?" : lectura.sinSenal ? "✗" : "✓";
    console.log(`${marca} ${clave} (externa, ${camara.modo}): ${lectura.motivo}`);
  }

  if (!lecturas.length) {
    console.error("Ninguna cámara se pudo comprobar — no se llama a /registrar-estado-camaras");
    process.exit(1);
  }

  // Lista de lo que se vigila hoy, para que el volcado diario de
  // camaras-salud.yml deje fuera las filas de cámaras ya retiradas del código
  // (siguen en camara_estado, que esta pasada no borra): sin esto, Muro, Cala
  // Millor y Son Bou seguirían saliendo "en rojo" en el parte para siempre.
  try {
    writeFileSync(join(tmpdir(), "camaras-vigiladas.json"), JSON.stringify([...lecturas.map((l) => l.spot), ...enReservaSinPedir]));
  } catch {}

  const resp = await fetchConTiempo(`${BASE_URL}/registrar-estado-camaras`, {
    method: "POST",
    headers: { "content-type": "application/json", "X-Cron-Secret": CRON_SECRET },
    body: JSON.stringify(lecturas),
  }, TIEMPO.propia);
  const texto = await resp.text();
  console.log(`/registrar-estado-camaras -> HTTP ${resp.status}: ${texto}`);
  if (!resp.ok) process.exit(1);
}

main().catch((e) => {
  console.error("Fallo general del script:", e);
  process.exit(1);
});
