// scripts/oleaje-camaras/medir-espuma.mjs
// Mide la espuma de TODAS las cámaras que sirven (scripts/oleaje-camaras/
// camaras.mjs), la convierte en metros de ola en el spot con la calibración
// (calibracion.mjs) y la guarda (2026-10-08, "Si hay cámara, utiliza
// nuestro cálculo"). Lo corre .github/workflows/espuma-camaras.yml cada 30
// min con luz. SIN IA y sin API de pago: streams y fotos públicas, el
// oleaje de Copernicus Marine (IBI y GLOBAL, functions/_lib/fuentes.js;
// nunca Open-Meteo) y las boyas de Copernicus Marine In Situ
// (boyas-copernicus.py, fichero --boyas).
//
// Qué deja:
//   1. datos-robots/oleaje-camaras/espuma.jsonl: una línea por cámara y
//      encuadre medido (histórico completo: de aquí sale la calibración).
//   2. datos-robots/oleaje-camaras/calibracion.json: la calibración usada.
//   3. Con SUPABASE_SERVICE_ROLE_KEY: una fila por lectura en
//      public.oleaje_camara_lecturas (la lee /prevision) y la miniatura del
//      fotograma medido en el bucket "oleaje-camaras" (la usa
//      etiquetar-olas.html). Si la migración aún no está aplicada, avisa y
//      sigue (nada de eso es imprescindible para el histórico).
//
// Calibración SIN la lectura actual (se calibra con el histórico anterior
// y las etiquetas): así una lectura nunca se "explica" a sí misma.
//
// Nunca inventa un dato: una cámara que no responde, sin el encuadre de
// referencia, con la orilla dentro o sin calibrar no da altura.
//
// Uso: node scripts/oleaje-camaras/medir-espuma.mjs [--boyas boyas.json]
//        [--salida fichero.jsonl] [--seco] [--forzar-luz] [--miniaturas dir]
//        [--solo-calibrar]
//   --miniaturas: guarda también en local las miniaturas (para revisar ROIs)
//   --solo-calibrar: no mide nada; recalcula calibracion.json con el
//     histórico y las etiquetas (las de Supabase si hay clave, y las de
//     Claude de etiquetas-claude.jsonl) y enseña la decisión por cámara.
//     Es lo que corre la rutina de etiquetado (RUTINA_ETIQUETADO.md).

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { medirEspuma, medirEspumaDinamica, huellaEncuadre, elegirEncuadre, similitud, SIMILITUD_MINIMA } from "./espuma.mjs";
import { CAMARAS, camarasConLuz } from "./camaras.mjs";
import {
  calibrarTodo, estimarAltura, claveCalibracion, emparejarEtiquetaSpot, elevacionSolar, ELEVACION_MINIMA, ERROR_MINIMO_POCOS_DATOS,
  ruidoCamara, camaraSustituyeModelo, etiquetasClaudeParaCalibrar,
  muestrasCoefCosta, correlacionFondo, etiquetasClaudeSoloCoefCosta,
} from "./calibracion.mjs";
import { CAMARAS_OLEAJE, BANDAS_OLA, FUENTE_POR_SPOT } from "../../functions/_lib/oleaje-camaras.js";
import { aprenderCoefCosta, coefCostaDe, verificarCoefCosta } from "../../functions/_lib/coef-costa.js";
import { aprenderRelaciones } from "../../functions/_lib/coherencia-vecinos.js";
import { verdades, parear, aprenderSesgo } from "./sesgo-plazo.mjs";
import { SPOTS } from "../../functions/prevision.js";
import { pedirDatosMeteo, fuenteDeVariable } from "../../functions/_lib/fuentes.js";
import { coeficienteAbrigo } from "../../functions/_lib/oleaje-costero.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const arg = (n) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : null);
const SECO = args.includes("--seco");
const FORZAR_LUZ = args.includes("--forzar-luz");
const DIR_DATOS = join(RAIZ, "datos-robots", "oleaje-camaras");
const SALIDA = arg("--salida") || join(DIR_DATOS, "espuma.jsonl");
const FICHERO_BOYAS = arg("--boyas");
const DIR_MINIATURAS = arg("--miniaturas");
const SOLO_CALIBRAR = args.includes("--solo-calibrar");
export const FICHERO_ETIQUETAS_CLAUDE = join(DIR_DATOS, "etiquetas-claude.jsonl");
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const SUPABASE_URL = "https://imncbmizxkorotpeisic.supabase.co";
const CLAVE = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const BUCKET = "oleaje-camaras";
const DIAS_MINIATURAS = 30; // miniaturas sin etiquetar más viejas se borran

const ANCHO = 320, ALTO = 180; // todo se reduce a 320x180 (la métrica es una fracción)
// Segmentos HLS por cámara buscando sus encuadres: 6 × 15 s ≈ 1,5 min de
// espera como mucho (las 13 cámaras van en paralelo). Es lo que cabe en
// ~3 min por ejecución (cuenta de minutos de Actions en el workflow).
const INTENTOS = 6;
const INTERVALO_MS = 15000;
const MIN_FRAMES_ENCUADRE = 2;
const MARGEN_SIMILITUD = 0.05; // el mejor encuadre debe ganar al segundo por esto
const SIMILITUD_IMAGEN_FIJA = 0.6; // fijas: solo detecta que el proveedor movió la cámara
const EDAD_MAX_IMAGEN_MIN = 90; // una foto fija más vieja no vale
const UA = { "User-Agent": "CostavivaOlaBot/1.0 (+https://costaviva.org)" };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function mediana(v) {
  const o = v.filter(Number.isFinite).sort((a, b) => a - b);
  if (!o.length) return null;
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

// Un reintento a los 3 s si falla la red o el servidor da 5xx (2026-10-28:
// con una sola cámara con luz, un "fetch failed" suelto dejaba la vuelta en rojo).
async function pedir(url, ms = 20000, intentos = 2) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
      if (r.status >= 500 && i < intentos) throw Object.assign(new Error(`HTTP ${r.status}`), { reintentable: true });
      if (!r.ok) throw new Error(`HTTP ${r.status} (${url.slice(0, 90)})`);
      return r;
    } catch (e) {
      const deRed = e.reintentable || e.name === "TypeError" || e.name === "TimeoutError";
      if (!deRed || i >= intentos) throw e;
      await new Promise((ok) => setTimeout(ok, 3000));
    }
  }
}

async function ultimoSegmento(url) {
  const lineas = (t) => t.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  let urlLista = url;
  let lista = await (await pedir(url)).text();
  const primera = lineas(lista)[0];
  if (primera && primera.includes(".m3u8")) {
    urlLista = new URL(primera, url).href;
    lista = await (await pedir(urlLista)).text();
  }
  const seg = lineas(lista).pop();
  if (!seg) throw new Error("playlist sin segmentos");
  return Buffer.from(await (await pedir(new URL(seg, urlLista).href, 30000)).arrayBuffer());
}

export function framesDeFichero(fichero, filtros = "", maxFrames = 1) {
  const crudo = execFileSync(
    FFMPEG,
    ["-loglevel", "error", "-i", fichero, "-vf", `${filtros}scale=${ANCHO}:${ALTO}`, "-frames:v", String(maxFrames), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    { timeout: 60000, maxBuffer: 64 * 1024 * 1024 }
  );
  const tam = ANCHO * ALTO * 3;
  const frames = [];
  for (let o = 0; o + tam <= crudo.length; o += tam) frames.push(Buffer.from(crudo.subarray(o, o + tam)));
  return frames;
}

export function jpegDeFrame(rgb) {
  return execFileSync(
    FFMPEG,
    ["-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${ANCHO}x${ALTO}`, "-i", "-", "-q:v", "6", "-f", "mjpeg", "-"],
    { input: rgb, timeout: 20000, maxBuffer: 8 * 1024 * 1024 }
  );
}

const huellasRef = new Map();
function huellaReferencia(e) {
  const clave = `${e.ref}|${JSON.stringify(e.zonaHuella || null)}`;
  if (!huellasRef.has(clave)) {
    const [rgb] = framesDeFichero(join(RAIZ, "scripts", "oleaje-camaras", "referencias", `${e.ref}.jpg`));
    huellasRef.set(clave, rgb ? huellaEncuadre(rgb, ANCHO, ALTO, e) : null);
  }
  return huellasRef.get(clave);
}

// Encuadre al que pertenece un fotograma: el de mayor similitud, si pasa el
// umbral y gana al segundo por MARGEN_SIMILITUD (elegirEncuadre, espuma.mjs).
// Cada encuadre compara con SU huella (por zona estable o la de siempre).
function encuadreDeFrame(rgb, cam, umbral) {
  const cache = new Map();
  const simDe = (e) => {
    const k = JSON.stringify(e.zonaHuella || null);
    if (!cache.has(k)) cache.set(k, huellaEncuadre(rgb, ANCHO, ALTO, e));
    return similitud(huellaReferencia(e), cache.get(k));
  };
  return elegirEncuadre(cam.encuadres, simDe, umbral, MARGEN_SIMILITUD);
}

function resumir(porEncuadre, extra = {}) {
  return Object.entries(porEncuadre).map(([id, d]) => {
    const ok = d.medidas.filter((m) => m.estado === "ok");
    const usar = ok.length ? ok : d.medidas;
    const estado = ok.length
      ? "ok"
      : ["saturada", "orilla", "sin_luz", "otro_encuadre", "dudosa"].find((e) => d.medidas.some((m) => m.estado === e)) || "dudosa";
    // Fotograma para la miniatura: el de espuma mediana entre los usados.
    const orden = usar.map((m) => ({ m, i: d.medidas.indexOf(m) })).sort((a, b) => (a.m.espuma ?? 0) - (b.m.espuma ?? 0));
    const elegido = orden[Math.floor(orden.length / 2)];
    return {
      encuadre: id,
      espuma: mediana(usar.map((m) => m.espuma)),
      espumaMax: Math.max(...usar.map((m) => m.espuma ?? 0)),
      // Estructura (espuma.mjs, estructuraEspuma): orilla frente a mar
      // adentro y líneas frente a manchas.
      espumaCerca: mediana(usar.map((m) => m.espumaCerca).filter(Number.isFinite)),
      espumaLejos: mediana(usar.map((m) => m.espumaLejos).filter(Number.isFinite)),
      lineas: mediana(usar.map((m) => m.lineas).filter(Number.isFinite)),
      frames: d.medidas.length,
      arena: mediana(usar.map((m) => m.arena)),
      brilloMedio: mediana(usar.map((m) => m.brilloMedio)),
      similitud: d.similitud,
      estado,
      frameMiniatura: elegido ? d.frames[elegido.i] : null,
      ...extra,
    };
  });
}

export async function medirHls(id, cam) {
  const dir = mkdtempSync(join(tmpdir(), `ola-${id}-`));
  const porEncuadre = {};
  const dinamicas = { medidas: [], frames: [], similitud: null };
  let mejorSim = -1;
  let ultimoError = null;
  try {
    const intentos = cam.intentos || INTENTOS;
    for (let intento = 1; intento <= intentos; intento++) {
      let frames = [];
      try {
        const ts = join(dir, `s${intento}.ts`);
        writeFileSync(ts, await ultimoSegmento(cam.url));
        frames = framesDeFichero(ts, "fps=0.5,", 5);
      } catch (e) {
        // Wowza da a veces 404 en la chunklist de sesión recién creada: se
        // reintenta en la vuelta siguiente.
        ultimoError = e;
      }
      for (const f of frames) {
        const { encuadre, similitud: s } = encuadreDeFrame(f, cam, SIMILITUD_MINIMA);
        mejorSim = Math.max(mejorSim, s);
        if (encuadre) {
          const d = (porEncuadre[encuadre.id] ||= { medidas: [], frames: [], similitud: s });
          d.medidas.push(medirEspuma(f, ANCHO, ALTO, encuadre.roi, { guardaSaturada: cam.region === "es" && !encuadre.sinGuardaSaturada }));
          d.frames.push(f);
          d.similitud = Math.max(d.similitud, s);
        } else if (cam.dinamico) {
          const m = medirEspumaDinamica(f, ANCHO, ALTO);
          if (m.estado !== "otro_encuadre") {
            dinamicas.medidas.push(m);
            dinamicas.frames.push(f);
          }
        }
      }
      const conFrames = (e) => (porEncuadre[e.id]?.medidas.length || 0) >= MIN_FRAMES_ENCUADRE;
      // Ronda larga (Donostia, 2027-01-01): basta con haber medido un plano.
      const completos = cam.encuadres.length > 0 && (cam.bastaUnEncuadre ? cam.encuadres.some(conFrames) : cam.encuadres.every(conFrames));
      if (completos) break;
      if (intento < intentos) await espera(INTERVALO_MS);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const res = resumir(porEncuadre);
  if (cam.dinamico && dinamicas.medidas.length >= MIN_FRAMES_ENCUADRE) res.push(...resumir({ dinamico: dinamicas }));
  if (!res.length) {
    if (mejorSim < 0 && ultimoError) throw ultimoError;
    return [{ encuadre: null, espuma: null, estado: "otro_encuadre", similitud: +mejorSim.toFixed(3), frames: 0 }];
  }
  return res;
}

// Foto cuya URL cambia en cada captura (Port Otago: el nombre lleva la
// hora): se lee de la página pública del dueño, la misma que ve cualquiera.
export function urlDesdePagina(html, patron, base) {
  const m = new RegExp(patron).exec(html || "");
  return m ? new URL(m[0], base).href : null;
}

export async function urlImagen(cam) {
  if (cam.pagina) {
    const u = urlDesdePagina(await (await pedir(cam.pagina)).text(), cam.patron, cam.pagina);
    if (!u) throw new Error("no se encontró la imagen en la página del dueño");
    return u;
  }
  if (cam.tipo !== "ipcamlive") return cam.url;
  // Mismo método que functions/webcam/hls/[slug].js (el alias es lo estable).
  const html = await (await pedir(`https://ipcamlive.com/player/player.php?alias=${encodeURIComponent(cam.alias)}`)).text();
  const address = /\baddress\s*=\s*['"](https?:\/\/[a-z0-9.-]+\.ipcamlive\.com\/?)['"]/i.exec(html)?.[1];
  const streamid = /\bstreamid\s*=\s*['"]([a-z0-9]+)['"]/i.exec(html)?.[1];
  if (!address || !streamid) throw new Error("IPCamLive: alias sin stream");
  return `${address.replace(/^http:/i, "https:").replace(/\/?$/, "/")}streams/${streamid}/snapshot.jpg`;
}

export async function medirImagen(id, cam) {
  const r = await pedir(await urlImagen(cam), 30000);
  const lm = Date.parse(r.headers.get("last-modified") || "");
  const fechaFoto = Number.isFinite(lm) ? new Date(lm).toISOString() : null;
  if (Number.isFinite(lm) && Date.now() - lm > EDAD_MAX_IMAGEN_MIN * 60e3) {
    return [{ encuadre: cam.encuadres[0].id, espuma: null, estado: "imagen_vieja", fechaFoto, frames: 0 }];
  }
  const dir = mkdtempSync(join(tmpdir(), `ola-${id}-`));
  try {
    const f = join(dir, "foto");
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    const [rgb] = framesDeFichero(f);
    if (!rgb) throw new Error("no se pudo decodificar la foto");
    if (!cam.encuadres.length && cam.dinamico) {
      const m = medirEspumaDinamica(rgb, ANCHO, ALTO);
      return resumir({ dinamico: { medidas: [m], frames: [rgb], similitud: null } }, { fechaFoto });
    }
    const { encuadre, similitud: s } = encuadreDeFrame(rgb, cam, SIMILITUD_IMAGEN_FIJA);
    if (!encuadre) return [{ encuadre: cam.encuadres[0].id, espuma: null, estado: "otro_encuadre", similitud: s, fechaFoto, frames: 1 }];
    return resumir({ [encuadre.id]: { medidas: [medirEspuma(rgb, ANCHO, ALTO, encuadre.roi, { guardaSaturada: cam.region === "es" && !encuadre.sinGuardaSaturada })], frames: [rgb], similitud: s } }, { fechaFoto });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Entorno para pedir el mar de una región: el mismo en España y NZ (Copernicus
// IBI y GLOBAL, functions/_lib/fuentes.js elige la instantánea por la
// latitud). En NZ sin sea_level_height_msl (la marea es la de LINZ). Antes del
// 2026-12-14 NZ forzaba Open-Meteo; ya no.
export function envMarRegion(region, env = process.env) { // eslint-disable-line no-unused-vars
  return env;
}

// Mar abierto del modelo en la hora actual en los spots de las cámaras
// (una consulta por región, solo de las cámaras `ids`).
export async function marAbiertoPorCamara(ids = Object.keys(CAMARAS)) {
  const res = {};
  const regiones = [...new Set(ids.map((id) => CAMARAS[id]?.region || "es"))];
  await Promise.all(regiones.map(async (region) => {
    const idsR = ids.filter((id) => (CAMARAS[id]?.region || "es") === region);
    Object.assign(res, await marAbiertoRegion(idsR, region));
  }));
  return res;
}

async function marAbiertoRegion(ids, region) {
  if (!ids.length) return {};
  const env = envMarRegion(region);
  const spots = ids.map((id) => SPOTS.find((s) => s.slug === CAMARAS_OLEAJE[id].spot));
  const variables = "wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction" + (region === "nz" ? "" : ",sea_level_height_msl");
  const datos = await pedirDatosMeteo(
    "marine",
    `latitude=${spots.map((s) => s.lat).join(",")}&longitude=${spots.map((s) => s.lon).join(",")}` +
      `&hourly=${variables}&timezone=UTC&forecast_days=1`,
    { env }
  );
  const lista = Array.isArray(datos) ? datos : [datos];
  const horaUTC = new Date().toISOString().slice(0, 13);
  const fuente = fuenteDeVariable("marine", "wave_height", env);
  const res = {};
  ids.forEach((id, i) => {
    const s = spots[i];
    const h = lista[i]?.hourly;
    const idx = h?.time?.findIndex((t) => t.startsWith(horaUTC)) ?? -1;
    if (!h || idx < 0) return;
    const hs = h.wave_height?.[idx] ?? null;
    const dir = h.wave_direction?.[idx] ?? null;
    const hsCorregida = hs === null ? null : +hs.toFixed(2);
    // Coeficiente PREVIO del sitio que ve la cámara: 1 si la zona medida es
    // expuesta (Berria aunque el spot sea la bahía de Santoña); si no, el
    // de oleaje-costero.js (1 si el spot no está en la tabla).
    // Desde el 2026-11-19, el aprendido de las etiquetas si lo hay (lo que
    // llega a la orilla con ese mar y ese periodo); si no, el de antes.
    const aprendido = coefCostaDe(COEF_COSTA, id, hsCorregida, h.wave_period?.[idx] ?? null);
    const coefPrior = aprendido ? aprendido.coef : CAMARAS_OLEAJE[id].expuesta ? 1 : coeficienteAbrigo(s.slug, dir);
    res[id] = {
      fuente,
      celda: [lista[i].latitude ?? null, lista[i].longitude ?? null],
      hs, hsCorregida, dir,
      periodo: h.wave_period?.[idx] ?? null,
      hsFondo: h.swell_wave_height?.[idx] ?? null,
      dirFondo: h.swell_wave_direction?.[idx] ?? null,
      nivelMar: h.sea_level_height_msl?.[idx] ?? null,
      coefPrior,
      modeloCamara: hsCorregida === null ? null : +(hsCorregida * coefPrior).toFixed(2),
    };
  });
  return res;
}

export function boyaDeCamara(cam, boyas) {
  for (const id of cam.boyas || []) {
    const b = boyas?.[id];
    if (b?.ultima && Number.isFinite(b.ultima.hs)) return { id, nombre: b.nombre, ...b.ultima };
  }
  return null;
}

export function leerJsonl(fichero) {
  if (!existsSync(fichero)) return [];
  return readFileSync(fichero, "utf8").split("\n").filter(Boolean).map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter(Boolean);
}
const leerHistorial = () => leerJsonl(SALIDA);

// Etiquetas de Claude (datos-robots/oleaje-camaras/etiquetas-claude.jsonl,
// ver RUTINA_ETIQUETADO.md), listas para calibrar.
export const leerEtiquetasClaude = (fichero = FICHERO_ETIQUETAS_CLAUDE) =>
  etiquetasClaudeParaCalibrar(leerJsonl(fichero), BANDAS_OLA.map((b) => b.id));

// Decisión "¿sustituye al modelo?" de cada cámara con el histórico dado.
export function sustitucionPorCamara(historial, calibracion) {
  const out = {};
  for (const id of Object.keys(CAMARAS)) {
    const ruido = ruidoCamara(historial, id);
    out[id] = { ...camaraSustituyeModelo(ruido, Object.entries(calibracion).filter(([k]) => k.startsWith(`${id}/`)).map(([, c]) => c)), ruido };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Lo que dijimos frente a lo que pasó (2026-11-19, sesgo-plazo.mjs). Una vez
// al día se archiva la ola en la orilla PREVISTA para cada cámara las
// próximas 72 h (misma cuenta que la app: mar abierto con el factor de zona
// por el coeficiente de costa aprendido).
export const DIR_PRONOSTICOS = join(DIR_DATOS, "pronosticos");
export const DIAS_PRONOSTICOS = 60;
async function archivarPrevisionDia(ahora = Date.now()) {
  const dia = new Date(ahora).toISOString().slice(0, 10);
  const fichero = join(DIR_PRONOSTICOS, `${dia}.json`);
  if (existsSync(fichero)) return null;
  const desde = Date.parse(`${dia}T00:00:00Z`);
  const camaras = {};
  for (const region of ["es", "nz"]) {
    const ids = Object.keys(CAMARAS).filter((id) => (CAMARAS[id]?.region || "es") === region && CAMARAS_OLEAJE[id]);
    if (!ids.length) continue;
    const env = envMarRegion(region);
    const spots = ids.map((id) => SPOTS.find((x) => x.slug === CAMARAS_OLEAJE[id].spot));
    const datos = await pedirDatosMeteo("marine",
      `latitude=${spots.map((x) => x.lat).join(",")}&longitude=${spots.map((x) => x.lon).join(",")}&hourly=wave_height,wave_period,wave_direction&timezone=UTC&forecast_days=3`, { env });
    const lista = Array.isArray(datos) ? datos : [datos];
    ids.forEach((id, i) => {
      const h = lista[i]?.hourly, sp = spots[i];
      if (!h?.time) return;
      const orilla = new Array(72).fill(null);
      // Mar de fuera previsto (2027-01-01): con él se puntúa la previsión por
      // plazo del modelo físico frente a la tradicional (aprender-ola-rompiente).
      const hsF = new Array(72).fill(null), tF = new Array(72).fill(null), dF = new Array(72).fill(null);
      h.time.forEach((t, j) => {
        const k = Math.round((Date.parse(`${t}:00Z`) - desde) / 3600e3);
        const hs = h.wave_height?.[j];
        if (k < 0 || k >= 72 || !Number.isFinite(hs)) return;
        const hsC = hs;
        const ap = coefCostaDe(COEF_COSTA, id, hsC, h.wave_period?.[j] ?? null);
        const coef = ap ? ap.coef : CAMARAS_OLEAJE[id].expuesta ? 1 : coeficienteAbrigo(sp.slug, h.wave_direction?.[j] ?? null);
        orilla[k] = +(hsC * coef).toFixed(2);
        hsF[k] = +hs.toFixed(2);
        if (Number.isFinite(h.wave_period?.[j])) tF[k] = +h.wave_period[j].toFixed(1);
        if (Number.isFinite(h.wave_direction?.[j])) dF[k] = Math.round(h.wave_direction[j]);
      });
      camaras[id] = { spot: sp.slug, orilla, hs: hsF, periodo: tF, dir: dF };
    });
  }
  mkdirSync(DIR_PRONOSTICOS, { recursive: true });
  writeFileSync(fichero, JSON.stringify({ generado: new Date(ahora).toISOString(), desde: new Date(desde).toISOString(), horas: 72, camaras }) + "\n");
  const limite = new Date(ahora - DIAS_PRONOSTICOS * 86400e3).toISOString().slice(0, 10);
  for (const n of readdirSync(DIR_PRONOSTICOS)) if (n.endsWith(".json") && n.slice(0, 10) < limite) unlinkSync(join(DIR_PRONOSTICOS, n));
  return fichero;
}
function leerPronosticos() {
  if (!existsSync(DIR_PRONOSTICOS)) return [];
  return readdirSync(DIR_PRONOSTICOS).filter((n) => n.endsWith(".json")).sort().map((n) => {
    try { return JSON.parse(readFileSync(join(DIR_PRONOSTICOS, n), "utf8")); } catch { return null; }
  }).filter(Boolean);
}
export const FICHERO_SESGO_PLAZO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "functions", "_lib", "sesgo-plazo-datos.js");
const CABECERA_SESGO = "// Generado por scripts/oleaje-camaras/medir-espuma.mjs (sesgo-plazo.mjs). No editar a mano.\nexport default ";
export const textoSesgo = (m) => CABECERA_SESGO + JSON.stringify(m, null, 1) + ";\n";
export function leerTextoSesgo(texto) {
  const i = texto.indexOf("export default ");
  return i < 0 ? null : JSON.parse(texto.slice(i + 15).trim().replace(/;$/, ""));
}
// Cambio que merece desplegar: algún factor con datos suficientes se mueve
// más de un 3 %, o una celda llega al mínimo de datos.
export function cambioSesgo(viejo, nuevo, umbral = 0.03) {
  const celdas = (m) => Object.entries(m?.camaras || {}).flatMap(([c, t]) => Object.entries(t).map(([tr, x]) => [`${c}|${tr}`, x]));
  const v = new Map(celdas(viejo));
  for (const [k, x] of celdas(nuevo)) {
    const a = v.get(k);
    const util = (y) => Boolean(y && y.n >= (nuevo.nMin ?? 20));
    if (util(x) !== util(a)) return true;
    if (util(x) && Math.abs(x.factor / a.factor - 1) > umbral) return true;
  }
  return false;
}
function escribirSesgoPlazo(historial, etiquetas) {
  const pares = parear(leerPronosticos(), verdades(etiquetas, historial, centroBanda));
  const modelo = aprenderSesgo(pares);
  let viejo = null;
  try { viejo = leerTextoSesgo(readFileSync(FICHERO_SESGO_PLAZO, "utf8")); } catch { viejo = null; }
  if (viejo && !cambioSesgo(viejo, modelo)) return modelo;
  writeFileSync(FICHERO_SESGO_PLAZO, textoSesgo(modelo));
  console.log(`Sesgo por plazo reaprendido con ${pares.length} comparaciones.`);
  return modelo;
}

// Coeficiente de costa aprendido (2026-11-19). Va dentro de functions/_lib
// como módulo JS (export default {...}; /prevision lo importa al desplegar y
// Node no importa .json sin atributos). Solo se reescribe si algún
// coeficiente cambia más de un 3 % (así no fuerza un despliegue cada 30 min).
export const FICHERO_COEF_COSTA = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "functions", "_lib", "coef-costa-datos.js");
const CABECERA_COEF = "// Generado por scripts/oleaje-camaras/medir-espuma.mjs (coef-costa.js). No editar a mano.\nexport default ";
export const textoCoefCosta = (modelo) => CABECERA_COEF + JSON.stringify(modelo, null, 1) + ";\n";
export function leerTextoCoefCosta(texto) {
  const i = texto.indexOf("export default ");
  if (i < 0) return null;
  return JSON.parse(texto.slice(i + 15).trim().replace(/;$/, ""));
}
export function cambioMaterial(viejo, nuevo, umbral = 0.03) {
  if (!viejo?.camaras) return true;
  const claves = new Set([...Object.keys(viejo.camaras), ...Object.keys(nuevo.camaras || {})]);
  for (const k of claves) {
    const a = viejo.camaras[k], b = nuevo.camaras?.[k];
    if (!a || !b) return true;
    const pares = [[a.coef, b.coef], ...["pequeno", "medio", "grande"].map((t) => [a.tamanos?.[t]?.coef, b.tamanos?.[t]?.coef])];
    for (const [x, y] of pares) {
      if ((x == null) !== (y == null)) return true;
      if (x != null && Math.abs(y / x - 1) > umbral) return true;
    }
  }
  return false;
}
let COEF_COSTA = null;
try { COEF_COSTA = leerTextoCoefCosta(readFileSync(FICHERO_COEF_COSTA, "utf8")); } catch { COEF_COSTA = null; }
function escribirCoefCosta(historial, etiquetas) {
  const modelo = aprenderCoefCosta(muestrasCoefCosta(historial, etiquetas, centroBanda));
  if (!modelo.n) return;
  // Regla (coef-costa.js, verificarCoefCosta): si el modelo aprendido la
  // incumple, no se publica, se queda el anterior y el robot sale en rojo.
  const problemas = verificarCoefCosta(modelo);
  if (problemas.length) {
    for (const p of problemas) console.log(`::error::Coeficiente de costa: ${p}`);
    process.exitCode = 1;
    return;
  }
  if (!cambioMaterial(COEF_COSTA, modelo)) return;
  writeFileSync(FICHERO_COEF_COSTA, textoCoefCosta(modelo));
  COEF_COSTA = modelo;
  console.log(`Coeficiente de costa reaprendido con ${modelo.n} etiquetas (global ${modelo.global.coef}).`);
}

// Relación histórica entre cámaras cercanas por tamaño de mar (regla de
// vecinos, functions/_lib/coherencia-vecinos.js, 2026-11-19): de las
// etiquetas de foto (las de Mikel y las de Claude) con su mar abierto.
export const FICHERO_RELACIONES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "functions", "_lib", "relaciones-vecinos-datos.js");
const CABECERA_RELACIONES = "// functions/_lib/relaciones-vecinos-datos.js — lo escribe el robot de las\n// cámaras (scripts/oleaje-camaras/medir-espuma.mjs, escribirRelaciones):\n// cociente histórico orilla A / orilla B entre cámaras cercanas, por tamaño\n// de mar. Lo usa la regla de vecinos (coherencia-vecinos.js). No editar a mano.\nexport default ";
export const textoRelaciones = (r) => CABECERA_RELACIONES + JSON.stringify(r, null, 1) + ";\n";
export function verdadesRelaciones(etiquetas) {
  return (etiquetas || [])
    .map((e) => ({ camara: e.camara, fecha: e.fecha, altura: centroBanda(e.banda), hs: Number.isFinite(e.hs) ? e.hs : null }))
    .filter((v) => v.camara && v.altura > 0 && Number.isFinite(v.hs));
}
function escribirRelaciones(etiquetas) {
  const nuevo = aprenderRelaciones(verdadesRelaciones(etiquetas), CAMARAS_OLEAJE);
  let viejo = null;
  try { viejo = JSON.parse(readFileSync(FICHERO_RELACIONES, "utf8").replace(/^[\s\S]*?export default /, "").replace(/;\s*$/, "")); } catch { viejo = null; }
  if (viejo && JSON.stringify(viejo.pares) === JSON.stringify(nuevo.pares)) return;
  writeFileSync(FICHERO_RELACIONES, textoRelaciones(nuevo));
  console.log(`Relación entre cámaras cercanas reaprendida: ${Object.keys(nuevo.pares).length} pares.`);
}

function escribirCalibracion(fecha, historial, etiquetas, calibracion) {
  // Más las de Claude de fotogramas `saturada` (solo para el coeficiente de
  // costa: la banda vale, la espuma no). 2027-01-01.
  escribirCoefCosta(historial, [...etiquetas, ...etiquetasClaudeSoloCoefCosta(leerJsonl(FICHERO_ETIQUETAS_CLAUDE), BANDAS_OLA.map((b) => b.id))]);
  escribirRelaciones(etiquetas);
  const sesgo = escribirSesgoPlazo(historial, etiquetas);
  writeFileSync(join(dirname(SALIDA), "calibracion.json"), JSON.stringify({
    fecha, lineasHistorial: historial.length, etiquetas: etiquetas.length,
    etiquetasClaude: etiquetas.filter((e) => e.origen === "claude").length,
    calibracion, sustitucion: sustitucionPorCamara(historial, calibracion),
    // ¿La estructura de la espuma separa mar de fondo y mar de viento?
    fondoVsEspuma: correlacionFondo(historial),
    // Lo que dijimos frente a lo que pasó, por cámara y plazo (sesgo-plazo.mjs).
    previstoVsReal: { global: sesgo.global, camaras: sesgo.camaras },
  }, null, 1) + "\n");
}

async function supabase(ruta, opciones = {}) {
  const r = await fetch(`${SUPABASE_URL}${ruta}`, {
    ...opciones,
    headers: { apikey: CLAVE, Authorization: `Bearer ${CLAVE}`, ...(opciones.headers || {}) },
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(`Supabase HTTP ${r.status} ${ruta.slice(0, 60)}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

// Etiquetas (fotos de Mikel y "ola real que veo"), ya listas para calibrar.
const PAGINA_ETIQUETAS = 1000;
async function leerEtiquetas(historial) {
  if (!CLAVE) return [];
  // Supabase devuelve como mucho 1000 filas por petición (aunque se pida
  // más): se pide por páginas (2026-11-19, ya había 997 etiquetas).
  const filas = [];
  for (let desde = 0; ; desde += PAGINA_ETIQUETAS) {
    const r = await supabase(
      "/rest/v1/oleaje_etiquetas?select=id,origen,banda,spot_slug,observado_en,lectura:oleaje_camara_lecturas(camara,encuadre,espuma,fecha,mar_abierto_m)" +
        `&order=id.asc&limit=${PAGINA_ETIQUETAS}&offset=${desde}`
    );
    const pagina = await r.json();
    filas.push(...pagina);
    if (pagina.length < PAGINA_ETIQUETAS) break;
  }
  const out = [];
  for (const f of filas) {
    if (f.origen === "foto" && f.lectura) {
      const hs = f.lectura.mar_abierto_m === null || f.lectura.mar_abierto_m === undefined ? null : Number(f.lectura.mar_abierto_m);
      out.push({ origen: "foto", banda: f.banda, camara: f.lectura.camara, encuadre: f.lectura.encuadre, espuma: Number(f.lectura.espuma), fecha: f.lectura.fecha, hs });
    } else if (f.origen === "spot") {
      const fuente = FUENTE_POR_SPOT[f.spot_slug];
      const e = fuente?.propia ? emparejarEtiquetaSpot(f, historial, fuente.camara) : null;
      if (e) out.push(e);
    }
  }
  return out;
}

const centroBanda = (id) => BANDAS_OLA.find((b) => b.id === id)?.centro ?? null;

// Estimación por cámara combinando sus encuadres: media geométrica
// ponderada por 1/error² (el encuadre mejor calibrado manda).
export function combinar(lecturas) {
  const v = lecturas.filter((l) => l.estado === "ok" && Number.isFinite(l.estimacion));
  if (!v.length) return null;
  let sw = 0, sl = 0, se = 0;
  for (const l of v) {
    const e = Math.max(0.05, l.errorRel ?? ERROR_MINIMO_POCOS_DATOS);
    const w = 1 / (e * e);
    sw += w; sl += w * Math.log(Math.max(0.05, l.estimacion)); se += w * e;
  }
  const h = Math.exp(sl / sw), e = se / sw;
  return { estimacion: +h.toFixed(2), rangoMin: +(h / (1 + e)).toFixed(2), rangoMax: +(h * (1 + e)).toFixed(2), errorRel: +e.toFixed(3) };
}

async function subirMiniatura(ruta, jpeg) {
  await supabase(`/storage/v1/object/${BUCKET}/${ruta}`, {
    method: "POST",
    headers: { "content-type": "image/jpeg", "x-upsert": "true", "cache-control": "max-age=31536000" },
    body: jpeg,
  });
}

// Borra miniaturas de más de DIAS_MINIATURAS días que nadie ha etiquetado
// (las etiquetadas se quedan: son la verdad de terreno).
async function limpiarMiniaturas() {
  const limite = new Date(Date.now() - DIAS_MINIATURAS * 864e5).toISOString();
  const r = await supabase(
    `/rest/v1/oleaje_camara_lecturas?select=id,miniatura&miniatura=not.is.null&fecha=lt.${encodeURIComponent(limite)}&limit=500`
  );
  const viejas = await r.json();
  if (!viejas.length) return 0;
  const er = await supabase(`/rest/v1/oleaje_etiquetas?select=lectura_id&lectura_id=in.(${viejas.map((v) => Number(v.id)).join(",")})`);
  const etiquetadas = new Set((await er.json()).map((e) => e.lectura_id));
  const borrar = viejas.filter((v) => !etiquetadas.has(v.id));
  if (!borrar.length) return 0;
  await supabase(`/storage/v1/object/${BUCKET}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefixes: borrar.map((v) => v.miniatura) }),
  });
  await supabase(`/rest/v1/oleaje_camara_lecturas?id=in.(${borrar.map((v) => Number(v.id)).join(",")})`, {
    method: "PATCH",
    headers: { "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ miniatura: null }),
  });
  return borrar.length;
}

async function main() {
  const ahora = Date.now();
  if (SOLO_CALIBRAR) {
    const historial = leerHistorial();
    let sinSupabase = !CLAVE;
    const etiquetas = [
      ...(await leerEtiquetas(historial).catch((e) => (sinSupabase = true, console.log("::warning::Etiquetas de Supabase no disponibles:", e.message), []))),
      ...leerEtiquetasClaude(),
    ];
    const calibracion = calibrarTodo(historial, etiquetas, centroBanda);
    // Sin las etiquetas de Mikel (Supabase) la calibración sale peor y, si
    // se subía, pisaba la buena del robot y chocaba con su push (2026-10-15,
    // PR #251: Bakio pasó de 3 etiquetas de Mikel a 0 en el fichero y la
    // tarea de las 16:07 no pudo guardar). Entonces solo se enseña.
    if (sinSupabase) console.log("calibracion.json no se reescribe (faltan las etiquetas de Supabase): la recalcula el robot en su próxima ejecución.");
    else escribirCalibracion(new Date(ahora).toISOString(), historial, etiquetas, calibracion);
    for (const [id, d] of Object.entries(sustitucionPorCamara(historial, calibracion))) console.log(`${d.sustituye ? "✓" : "·"} ${id}: ${d.motivo}`);
    return;
  }
  // Cada cámara se mide solo con luz en SU sitio (España y NZ tienen el día
  // en horas UTC casi opuestas).
  const ids = camarasConLuz(ahora, FORZAR_LUZ);
  if (!ids.length) {
    console.log(`Ninguna cámara con el sol ≥ ${ELEVACION_MINIMA}° en su sitio: sin luz para medir. Nada que hacer.`);
    return;
  }
  console.log(`Con luz: ${ids.join(", ")}`);
  const boyas = FICHERO_BOYAS && existsSync(FICHERO_BOYAS) ? JSON.parse(readFileSync(FICHERO_BOYAS, "utf8")) : null;
  if (!boyas) console.log("::warning::Sin fichero de boyas: la calibración usará el modelo (con menos peso).");
  try {
    const f = await archivarPrevisionDia(ahora);
    if (f) console.log(`Previsión del día archivada: ${f}`);
  } catch (e) {
    console.log("::warning::No se pudo archivar la previsión del día:", e.message);
  }
  const historial = leerHistorial();
  const etiquetas = [
    ...(await leerEtiquetas(historial).catch((e) => (console.log("::warning::Etiquetas no disponibles:", e.message), []))),
    ...leerEtiquetasClaude(),
  ];
  const calibracion = calibrarTodo(historial, etiquetas, centroBanda);

  const [mar, resultados] = await Promise.all([
    marAbiertoPorCamara(ids).catch((e) => (console.log("Mar abierto no disponible:", e.message), {})),
    Promise.all(ids.map((id) => {
      const cam = CAMARAS[id];
      const medir = cam.tipo === "hls" ? medirHls : medirImagen;
      return medir(id, cam).then((m) => ({ id, m }), (e) => ({ id, e }));
    })),
  ]);

  const fecha = new Date(ahora).toISOString();
  const lineas = [];
  const filas = [];
  for (const { id, m, e } of resultados) {
    if (e) {
      console.log(`✗ ${id}: ${e.message}`);
      continue;
    }
    const cam = CAMARAS[id];
    // Foto fija que no ha cambiado desde la medida anterior (el proveedor la
    // refresca cada 10-30 min): no aporta nada y, si se guardara otra vez,
    // la calibración contaría dos veces la misma imagen.
    const fechaFoto = m.find((r) => r.fechaFoto)?.fechaFoto;
    if (cam.tipo !== "hls" && fechaFoto && historial.some((h) => (h.camara || h.spot) === id && h.fecha === fechaFoto)) {
      console.log(`= ${id}: la foto (${fechaFoto}) es la misma que en la medida anterior`);
      continue;
    }
    const boya = boyaDeCamara(cam, boyas);
    const porEncuadre = m.map((r) => {
      const cal = r.encuadre ? calibracion[claveCalibracion(id, r.encuadre)] : null;
      const est = r.estado === "ok" ? estimarAltura(r.espuma, cal) : null;
      return { ...r, cal, estimacion: est?.altura ?? null, errorRel: cal?.errorRel ?? null };
    });
    const combinada = combinar(porEncuadre);
    // Ruido medido con el histórico + esta medida.
    const ruido = ruidoCamara([...historial, ...porEncuadre.map((r) => ({ ...r, camara: id, fecha: r.fechaFoto && cam.tipo !== "hls" ? r.fechaFoto : new Date(ahora).toISOString() }))], id);
    const decision = camaraSustituyeModelo(ruido, Object.entries(calibracion).filter(([k]) => k.startsWith(`${id}/`)).map(([, c]) => c));
    for (const r of porEncuadre) {
      const { frameMiniatura, cal, ...resto } = r;
      const linea = {
        fecha: r.fechaFoto && cam.tipo !== "hls" ? r.fechaFoto : fecha,
        camara: id,
        spot: CAMARAS_OLEAJE[id].spot,
        ...resto,
        calibracion: cal ? { n: cal.n, nEtiquetas: cal.nEtiquetas, nEtiquetasClaude: cal.nEtiquetasClaude ?? 0, errorRel: cal.errorRel, pocosDatos: cal.pocosDatos } : null,
        estimacionCamara: combinada,
        ruido,
        sustituyeModelo: decision.sustituye,
        motivoSustitucion: decision.motivo,
        marAbierto: mar[id] ?? null,
        coefPrior: mar[id]?.coefPrior ?? null,
        modeloCamara: mar[id]?.modeloCamara ?? null,
        boya,
      };
      lineas.push(linea);
      filas.push({ linea, frameMiniatura });
    }
    const resumen = m.map((r) => `${r.encuadre ?? "-"}:${r.espuma ?? "-"}(${r.estado})`).join(" ");
    console.log(`✓ ${id}: ${resumen} → ${combinada ? `${combinada.estimacion} m (${combinada.rangoMin}-${combinada.rangoMax})${decision.sustituye ? "" : " [NO sustituye: " + decision.motivo + "]"}` : "sin estimación"}; modelo ${mar[id]?.modeloCamara ?? "?"} m; boya ${boya ? `${boya.nombre} ${boya.hs} m` : "-"}`);
  }
  if (!lineas.length) {
    console.error("Ninguna cámara se pudo medir.");
    process.exit(1);
  }
  const txt = lineas.map((l) => JSON.stringify(l)).join("\n") + "\n";
  if (SECO) {
    process.stdout.write(txt);
    return;
  }
  mkdirSync(dirname(SALIDA), { recursive: true });
  appendFileSync(SALIDA, txt);
  if (DIR_MINIATURAS) {
    mkdirSync(DIR_MINIATURAS, { recursive: true });
    for (const { linea: l, frameMiniatura } of filas) {
      if (frameMiniatura) writeFileSync(join(DIR_MINIATURAS, `${l.camara}-${l.encuadre}-${fecha.slice(11, 16).replace(":", "")}.jpg`), jpegDeFrame(frameMiniatura));
    }
  }
  escribirCalibracion(fecha, [...historial, ...lineas], etiquetas, calibracion);
  console.log(`${lineas.length} líneas añadidas a ${SALIDA}`);

  if (!CLAVE) {
    console.log("::warning::Sin SUPABASE_SERVICE_ROLE_KEY: no se publican las lecturas para la app.");
    return;
  }
  try {
    const dia = fecha.slice(0, 10), hhmm = fecha.slice(11, 16).replace(":", "");
    const registros = [];
    for (const { linea: l, frameMiniatura } of filas) {
      let miniatura = null;
      // Sin permiso escrito del dueño (NZ), la imagen no se publica.
      if (frameMiniatura && l.estado === "ok" && !CAMARAS[l.camara]?.sinMiniaturaPublica) {
        miniatura = `${dia}/${l.camara}-${l.encuadre}-${hhmm}.jpg`;
        try { await subirMiniatura(miniatura, jpegDeFrame(frameMiniatura)); } catch (e) { console.log(`::warning::Miniatura ${miniatura}: ${e.message}`); miniatura = null; }
      }
      registros.push({
        fecha: l.fecha, camara: l.camara, spot_slug: l.spot, encuadre: l.encuadre ?? "ninguno", estado: l.estado,
        espuma: l.espuma, estimacion_m: l.estimacion, estimacion_camara_m: l.estimacionCamara?.estimacion ?? null,
        rango_min_m: l.estimacionCamara?.rangoMin ?? null, rango_max_m: l.estimacionCamara?.rangoMax ?? null,
        error_rel: l.estimacionCamara?.errorRel ?? null,
        sustituye_modelo: !!l.sustituyeModelo,
        modelo_camara_m: l.modeloCamara, mar_abierto_m: l.marAbierto?.hsCorregida ?? null, dir_ola: l.marAbierto?.dir ?? null,
        boya: l.boya?.nombre ?? null, boya_hs_m: l.boya?.hs ?? null, miniatura,
      });
    }
    await supabase("/rest/v1/oleaje_camara_lecturas?on_conflict=camara,encuadre,fecha", {
      method: "POST",
      headers: { "content-type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(registros),
    });
    console.log(`${registros.length} lecturas publicadas en Supabase.`);
    const borradas = await limpiarMiniaturas();
    if (borradas) console.log(`${borradas} miniaturas viejas sin etiquetar borradas.`);
  } catch (e) {
    // Migración sin aplicar o Supabase caído: el histórico ya está guardado.
    console.log(`::warning::No se pudieron publicar las lecturas en Supabase (¿migración 20261008180000 sin aplicar?): ${e.message}`);
  }
}

// Solo se ejecuta como script (los tests importan combinar()).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error("Fallo general:", e);
    process.exit(1);
  });
}
