// assets/js/comunidad-logica.js
// Lógica pura de la «Comunidad» (2026-12-23, diseño de Mikel; CLAUDE.md
// «Comunidad»). La usan la página /comunidad, el diario (publicar una captura
// suya) y, en el servidor, functions/_lib/comunidad.js: así la talla mínima,
// la veda y la zona se deciden igual en los tres sitios. Sin DOM ni red
// (test/comunidad.test.js).
//
//   - comprobarNorma(): talla por debajo de la mínima de la zona o especie en
//     veda → no se publica («Devuélvelo al agua 🐟»). Mismos datos y misma
//     elección por zona que el aviso de talla del diario y la ficha del mapa
//     (especies.json → talla_minima/vedas, VentanaActividad).
//   - zonaCercana(): lo único del sitio que ven los demás (País Vasco,
//     Cantabria…, las zonas de la bienvenida «¿Dónde pescas?»).
//   - leerGpsExif() / tieneExif(): el GPS que trae la foto (APP1 Exif de un
//     JPEG). La foto que se sube va siempre recodificada en un canvas, sin
//     EXIF (comunidad-publicar.js).
//   - elegirUbicacion(): EXIF de la foto > punto de la captura del diario >
//     spot de la salida > GPS del móvil.

import { tallasParaRegion, vedaActiva, enEuskadi } from "./ventana-actividad.js";
import { regionPescaPorCoordenadas } from "./regiones.js";
import { ZONAS, nombreZona } from "./zonas-costa.js";

// Versión del documento de condiciones (comunidad-condiciones.html y sus
// traducciones). Si cambia el texto, se sube y se vuelve a pedir la casilla.
export const VERSION_CONDICIONES = "2026-12-23";
export const TIPOS = ["captura", "pregunta", "consejo", "respuesta"];
export const PESTANAS = ["captura", "pregunta", "consejo"];
export const MAX_TEXTO = 1000;
export const DIAS_CONTADOR = 30;
export const KM_ZONA = 150;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ESPECIE_RE = /^[a-z0-9_]{2,40}$/;

const sinAcentos = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// La especie de especies.json de una captura del diario (que guarda el
// nombre, p. ej. «Lubina» o «Robalo-legítimo»), o null.
export function especieDeNombre(especies, nombre) {
  const n = sinAcentos(nombre);
  if (!n) return null;
  return (especies || []).find((e) => sinAcentos(e.id) === n
    || Object.values(e.nombres || {}).some((v) => v && String(v).split("/").some((p) => sinAcentos(p) === n))) || null;
}

// Las especies de la rejilla: las del país de la región (España/Portugal o
// Nueva Zelanda), con más publicaciones del último mes primero y, a igualdad,
// en el orden de especies.json.
export function especiesRejilla(especies, { pais = "es", contadores = {} } = {}) {
  return (especies || [])
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => (e.pais || "es") === pais)
    .sort((a, b) => (contadores[b.e.id] || 0) - (contadores[a.e.id] || 0) || a.i - b.i)
    .map(({ e }) => e);
}

// Color de cada recuadro: 8 tonos fijos (clases .tono-0 … .tono-7 de la
// página), siempre el mismo para la misma especie.
export function tonoEspecie(id, n = 8) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % n;
}

// «+3» (nada si es 0): el del globo de la pestaña.
export { textoMas } from "./comunidad-globo.js";

// ¿Se puede publicar? { ok: true } o { ok: false, motivo: "talla", minima,
// ambito } / { ok: false, motivo: "veda", veda }. Sin especie conocida o sin
// sitio no se puede comprobar: pasa (y la revisa el administrador igual).
export function comprobarNorma(especie, { lat, lon, fecha, talla } = {}) {
  if (!especie || !Number.isFinite(lat) || !Number.isFinite(lon)) return { ok: true };
  const region = regionPescaPorCoordenadas(lat, lon);
  if (!region) return { ok: true };
  const mes = mesDe(fecha);
  const veda = mes ? vedaActiva(especie, region, mes) : null;
  if (veda) return { ok: false, motivo: "veda", veda };
  const cm = Number(talla);
  if (talla != null && talla !== "" && Number.isFinite(cm) && cm > 0) {
    const t = tallasParaRegion(especie, region, enEuskadi(lat, lon)).find((x) => x.valor_cm != null);
    if (t && cm < Number(t.valor_cm)) return { ok: false, motivo: "talla", minima: Number(t.valor_cm), ambito: t };
  }
  return { ok: true };
}

// Mes (1-12) de «AAAA-MM-DD» o de un Date/ISO.
export function mesDe(fecha) {
  if (!fecha) return null;
  const m = /^(\d{4})-(\d{2})/.exec(String(fecha));
  if (m) return Number(m[2]);
  const d = new Date(fecha);
  return Number.isNaN(d.getTime()) ? null : d.getUTCMonth() + 1;
}

function km(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// La zona de costa más cercana (id) a ≤ maxKm, o null.
export function zonaCercana(lat, lon, { zonas = ZONAS, maxKm = KM_ZONA } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let mejor = null;
  for (const z of zonas) {
    const d = km({ lat, lon }, z);
    if (d <= maxKm && (!mejor || d < mejor.d)) mejor = { id: z.id, d };
  }
  return mejor?.id || null;
}
export const nombreDeZona = (id, idioma = "es") => nombreZona(ZONAS.find((z) => z.id === id), idioma);
export const esZona = (id) => ZONAS.some((z) => z.id === id);

// Chips de zona de la pestaña Capturas (Mikel, 2026-12-23: la Comunidad es
// global, pero las capturas se miran por zonas). conteos = { zona: n } de
// comunidad_zonas(). Devuelve { chips: [{ id: null, n: total }, { id, n }…],
// elegida }: «Todas» y las zonas con capturas, de más a menos (a igualdad, en
// el orden de ZONAS); por defecto la zona del usuario si tiene capturas, si
// no «Todas» (null).
export function chipsZonas(conteos = {}, zonaUsuario = null) {
  const orden = new Map(ZONAS.map((z, i) => [z.id, i]));
  const zonas = Object.entries(conteos || {})
    .filter(([id, n]) => orden.has(id) && Number(n) > 0)
    .map(([id, n]) => ({ id, n: Number(n) }))
    .sort((a, b) => b.n - a.n || orden.get(a.id) - orden.get(b.id));
  const total = zonas.reduce((t, z) => t + z.n, 0);
  const elegida = zonas.some((z) => z.id === zonaUsuario) ? zonaUsuario : null;
  return { chips: [{ id: null, n: total }, ...zonas], elegida };
}

// Prioridad de la ubicación. Cada candidato: { lat, lon } o null.
export function elegirUbicacion({ exif = null, punto = null, salida = null, gps = null } = {}) {
  for (const [origen, p] of [["foto", exif], ["captura", punto], ["salida", salida], ["movil", gps]]) {
    if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !(p.lat === 0 && p.lon === 0)) {
      return { lat: p.lat, lon: p.lon, origen };
    }
  }
  return null;
}

// --- EXIF ----------------------------------------------------------------
// Segmento APP1 «Exif» de un JPEG: { vista, inicio } (inicio = cabecera
// TIFF) o null.
export function app1Exif(buffer) {
  const v = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let i = 2;
  while (i + 4 <= v.byteLength) {
    if (v.getUint8(i) !== 0xff) return null;
    const marca = v.getUint8(i + 1);
    if (marca === 0xda || marca === 0xd9) return null; // empiezan los datos de la imagen
    const largo = v.getUint16(i + 2);
    if (marca === 0xe1 && i + 10 <= v.byteLength
      && v.getUint32(i + 4) === 0x45786966 && v.getUint16(i + 8) === 0) { // "Exif\0\0"
      return { v, inicio: i + 10, fin: Math.min(v.byteLength, i + 2 + largo) };
    }
    i += 2 + largo;
  }
  return null;
}

export function tieneExif(buffer) {
  try { return app1Exif(buffer) !== null; } catch { return false; }
}

// { lat, lon } del GPS de la foto, o null (sin EXIF, sin GPS o roto).
export function leerGpsExif(buffer) {
  try {
    const seg = app1Exif(buffer);
    if (!seg) return null;
    const { v, inicio, fin } = seg;
    const orden = v.getUint16(inicio);
    const le = orden === 0x4949;
    if (!le && orden !== 0x4d4d) return null;
    const u16 = (o) => v.getUint16(inicio + o, le);
    const u32 = (o) => v.getUint32(inicio + o, le);
    const dentro = (o, n = 1) => inicio + o >= inicio && inicio + o + n <= fin;
    const entradas = (ifd) => {
      if (!dentro(ifd, 2)) return [];
      const n = u16(ifd);
      const out = [];
      for (let k = 0; k < n && dentro(ifd + 2 + k * 12, 12); k++) {
        const o = ifd + 2 + k * 12;
        out.push({ tag: u16(o), tipo: u16(o + 2), cuenta: u32(o + 4), valor: o + 8 });
      }
      return out;
    };
    const gpsPtr = entradas(u32(4)).find((e) => e.tag === 0x8825);
    if (!gpsPtr) return null;
    const gps = entradas(u32(gpsPtr.valor));
    const ref = (tag) => {
      const e = gps.find((x) => x.tag === tag);
      return e ? String.fromCharCode(v.getUint8(inicio + e.valor)) : null;
    };
    const grados = (tag) => {
      const e = gps.find((x) => x.tag === tag && x.tipo === 5 && x.cuenta === 3);
      if (!e) return null;
      const o = u32(e.valor);
      if (!dentro(o, 24)) return null;
      const r = (k) => { const den = u32(o + k * 8 + 4); return den ? u32(o + k * 8) / den : NaN; };
      const g = r(0) + r(1) / 60 + r(2) / 3600;
      return Number.isFinite(g) ? g : null;
    };
    let lat = grados(2), lon = grados(4);
    if (lat == null || lon == null) return null;
    if (ref(1) === "S") lat = -lat;
    if (ref(3) === "W") lon = -lon;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
    return { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 };
  } catch {
    return null;
  }
}

// Lo que manda la app a /comunidad-publicar, validado (también en el
// servidor). Devuelve { ok, datos } o { ok: false, error }.
export function validarPeticion(c = {}) {
  const tipo = c.tipo;
  if (!TIPOS.includes(tipo)) return { ok: false, error: "tipo" };
  if (!ESPECIE_RE.test(String(c.especie_id || ""))) return { ok: false, error: "especie" };
  const texto = c.texto == null ? null : String(c.texto).trim().slice(0, MAX_TEXTO + 1);
  if (texto && texto.length > MAX_TEXTO) return { ok: false, error: "texto_largo" };
  if (tipo !== "captura" && (!texto || texto.length < 3)) return { ok: false, error: "texto" };
  if (tipo === "captura" && !UUID_RE.test(String(c.captura_id || ""))) return { ok: false, error: "captura" };
  if (tipo === "captura" && !/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}\.jpg$/.test(String(c.foto_path || ""))) return { ok: false, error: "foto" };
  if (tipo === "respuesta" && !UUID_RE.test(String(c.padre_id || ""))) return { ok: false, error: "padre" };
  const lat = Number(c.lat), lon = Number(c.lon);
  const conPunto = c.lat != null && c.lon != null && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return {
    ok: true,
    datos: {
      tipo, especie_id: c.especie_id, texto: texto || null,
      captura_id: tipo === "captura" ? c.captura_id : null,
      foto_path: tipo === "captura" ? c.foto_path : null,
      padre_id: tipo === "respuesta" ? c.padre_id : null,
      lat: conPunto ? lat : null, lon: conPunto ? lon : null,
      guardar_ubicacion: c.guardar_ubicacion === true,
    },
  };
}
