// assets/js/escamas-logica.js
// «Escamas» (en: «Scales», pt: «Escamas»): concurso por méritos de la
// Comunidad (2026-12-24, aprobado por Mikel; CLAUDE.md «Escamas»). Lógica
// pura, sin DOM ni red: la usan la página /comunidad, la publicación de una
// captura (cliente) y el servidor (functions/_lib/escamas.js, el cálculo
// programado). Así las reglas, los niveles y la verificación son las mismas
// en todos los sitios (test/escamas.test.js).
//
// Los puntos se calculan SIEMPRE en el servidor (escamas-calcular.js, con
// service_role): el cliente solo enseña lo que devuelve la base de datos.
//
//   Captura aprobada por Mikel                 +10
//   «Verificada ✓» (EXIF ≤72 h y GPS ≤2 km)    +10 más
//   Primera de esa especie en su zona ese mes  +10 más
//   Respuesta marcada «útil» por otro          +3
//   Cada «¡Buena!» recibido                    +1 (máx. 10 por captura)
//   Invitado que se da de alta y confirma      +20
//   Denuncia confirmada                        −50 y ese mes no puntúa
//   «Devuelta al agua»: SIN puntos (no se puede verificar; Mikel, 24/12):
//   solo la insignia «🌊 Devuelta».
// Los puntos de una captura se consolidan a los 7 días de aprobada si no
// tiene denuncias sin resolver.

import { app1Exif } from "./comunidad-logica.js";

export const VERSION_BASES = "2026-12-24";
export const PUNTOS = Object.freeze({
  captura: 10, verificada: 10, primera_especie_zona: 10, respuesta_util: 3, buena: 1, invitado: 20, denuncia: -50,
  especie_aportada: 20, // «¿Falta tu especie?» validada por Mikel (2026-12-27)
});
export const MOTIVOS = Object.keys(PUNTOS);
export const MAX_BUENAS = 10;
export const DIAS_CONSOLIDAR = 7;
export const HORAS_EXIF = 72;
export const KM_COSTA = 2;
export const HAMMING_REPETIDA = 6;
export const PAISES = ["es", "pt", "nz"];
const DIA = 864e5;

// --- Niveles ------------------------------------------------------------------
// Cada nivel se concede una sola vez. Marinero y Patrón, solos; Capitán, con
// el «Conceder» de Mikel (email firmado).
export const NIVELES = Object.freeze([
  { id: "grumete", min: 0, meses: 0, auto: true },
  { id: "marinero", min: 100, meses: 1, auto: true },
  { id: "patron", min: 300, meses: 3, auto: true },
  { id: "capitan", min: 1000, meses: 12, auto: false },
]);
export const PREMIOS = Object.freeze({
  mensual: { puestos: 3, meses: 1 }, // los 3 primeros de cada país, cada mes
  anual: { puestos: 1, meses: 12 }, // el primero de cada país, cada año
  record_anual: { puestos: 1, meses: 12 }, // el más grande del año por especie y país
});

export function nivelDe(total) {
  const t = Math.max(0, Number(total) || 0);
  let n = NIVELES[0];
  for (const x of NIVELES) if (t >= x.min) n = x;
  return n;
}

// { nivel, siguiente, faltan, pct } para el contador y la barra.
export function progresoNivel(total) {
  const t = Math.max(0, Math.floor(Number(total) || 0));
  const nivel = nivelDe(t);
  const i = NIVELES.indexOf(nivel);
  const siguiente = NIVELES[i + 1] || null;
  if (!siguiente) return { nivel, siguiente: null, faltan: 0, pct: 100 };
  const pct = Math.round(((t - nivel.min) / (siguiente.min - nivel.min)) * 100);
  return { nivel, siguiente, faltan: siguiente.min - t, pct: Math.min(100, Math.max(0, pct)) };
}

// Niveles alcanzados con premio que aún no se han dado (claves ya en escamas_premios).
export function nivelesPendientes(total, concedidos = []) {
  const ya = new Set(concedidos);
  return NIVELES.filter((n) => n.meses > 0 && total >= n.min && !ya.has(n.id));
}

// --- País de una zona (ranking por país) ----------------------------------------
const ZONAS_PT = new Set(["porto", "lisboa", "algarve", "madeira"]);
const ZONAS_NZ = new Set(["auckland", "wellington", "christchurch"]);
export function paisDeZona(zona) {
  if (!zona) return null;
  if (ZONAS_NZ.has(zona)) return "nz";
  if (ZONAS_PT.has(zona)) return "pt";
  return "es";
}
// El país de alguien: el de la mayoría de sus capturas aprobadas; si no
// tiene, el que eligió al aceptar las bases.
export function paisParticipante(zonas = [], declarado = "es") {
  const n = {};
  for (const z of zonas) { const p = paisDeZona(z); if (p) n[p] = (n[p] || 0) + 1; }
  const mejor = Object.entries(n).sort((a, b) => b[1] - a[1] || PAISES.indexOf(a[0]) - PAISES.indexOf(b[0]))[0];
  return mejor ? mejor[0] : (PAISES.includes(declarado) ? declarado : "es");
}

// --- Verificación sin IA ----------------------------------------------------------
// Fecha de la foto ORIGINAL (DateTimeOriginal 0x9003 del Exif IFD; si no,
// DateTime 0x0132 del IFD0), «AAAA-MM-DDTHH:MM:SS» en hora del móvil, o null.
export function leerFechaExif(buffer) {
  try {
    const seg = app1Exif(buffer);
    if (!seg) return null;
    const { v, inicio, fin } = seg;
    const orden = v.getUint16(inicio);
    const le = orden === 0x4949;
    if (!le && orden !== 0x4d4d) return null;
    const u16 = (o) => v.getUint16(inicio + o, le);
    const u32 = (o) => v.getUint32(inicio + o, le);
    const dentro = (o, n = 1) => o >= 0 && inicio + o + n <= fin;
    const entradas = (ifd) => {
      if (!dentro(ifd, 2)) return [];
      const out = [];
      for (let k = 0, n = u16(ifd); k < n && dentro(ifd + 2 + k * 12, 12); k++) {
        const o = ifd + 2 + k * 12;
        out.push({ tag: u16(o), tipo: u16(o + 2), cuenta: u32(o + 4), valor: o + 8 });
      }
      return out;
    };
    const texto = (e) => {
      if (!e || e.tipo !== 2 || e.cuenta < 19) return null;
      const o = e.cuenta > 4 ? u32(e.valor) : e.valor;
      if (!dentro(o, 19)) return null;
      let s = "";
      for (let k = 0; k < 19; k++) s += String.fromCharCode(v.getUint8(inicio + o + k));
      return s;
    };
    const ifd0 = entradas(u32(4));
    const ptr = ifd0.find((e) => e.tag === 0x8769);
    const original = ptr ? texto(entradas(u32(ptr.valor)).find((e) => e.tag === 0x9003)) : null;
    const s = original || texto(ifd0.find((e) => e.tag === 0x0132));
    const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s || "");
    if (!m || m[1] === "0000") return null;
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  } catch {
    return null;
  }
}

// ¿Foto fresca? Hecha como mucho 72 h antes de subirla (y no en el futuro;
// 1 h de margen por los relojes). La hora del EXIF es la del móvil, sin zona:
// se lee como hora local del mismo móvil que la sube.
export function fechaExifOk(fechaExif, ahora = Date.now()) {
  if (!fechaExif) return false;
  const t = new Date(fechaExif).getTime();
  if (!Number.isFinite(t)) return false;
  const dif = Number(ahora) - t;
  return dif >= -3600e3 && dif <= HORAS_EXIF * 3600e3;
}

// Distancia (km) de un punto a la línea de costa más cercana: el borde de
// los polígonos de tierra de OpenStreetMap (assets/datos/tierra/<es|nz>.geojson,
// los mismos del planificador). Valen igual un punto en el mar (barco) que en
// tierra (orilla). Infinity si no hay costa en el fichero.
export function distanciaCostaKm(lat, lon, tierra) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !tierra) return Infinity;
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180), ky = 110.57;
  const margen = 0.2; // grados (~20 km): solo se miran anillos con la caja cerca
  let mejor = Infinity;
  for (const f of tierra.features || []) {
    const g = f.geometry || {};
    const polis = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poli of polis) {
      for (const anillo of poli) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y] of anillo) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (lon < x0 - margen || lon > x1 + margen || lat < y0 - margen || lat > y1 + margen) continue;
        for (let i = 1; i < anillo.length; i++) {
          const ax = (anillo[i - 1][0] - lon) * kx, ay = (anillo[i - 1][1] - lat) * ky;
          const bx = (anillo[i][0] - lon) * kx, by = (anillo[i][1] - lat) * ky;
          const dx = bx - ax, dy = by - ay;
          const l2 = dx * dx + dy * dy;
          const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
          const px = ax + t * dx, py = ay + t * dy;
          const d = Math.sqrt(px * px + py * py);
          if (d < mejor) mejor = d;
        }
      }
    }
  }
  return mejor;
}
export const regionTierra = (lat, lon) => (Number.isFinite(lat) && Number.isFinite(lon) && lat < -25 && lon > 160 ? "nz" : "es");

// «Verificada ✓»: foto fresca (el cliente lee el EXIF original y manda solo
// fecha_ok) y GPS de la foto a ≤ 2 km de la costa (el servidor recalcula la
// distancia con el punto). Sin GPS en la foto, no se verifica.
export function verificar({ fecha_ok = false, punto = null, distKm = Infinity } = {}) {
  const gps_ok = !!punto && Number.isFinite(distKm) && distKm <= KM_COSTA;
  return { fecha_ok: fecha_ok === true, gps_ok, verificada: fecha_ok === true && gps_ok };
}

// --- Foto repetida: hash perceptual dHash de 64 bits -------------------------------
// grises: 72 valores (9 columnas × 8 filas) de la foto ya recodificada y
// reducida (en el navegador, con un canvas de 9×8). Bit = 1 si el píxel es más
// claro que el de su derecha. Devuelve 16 cifras hexadecimales.
export function dhashDeGrises(grises) {
  if (!grises || grises.length !== 72) throw new Error("dhash: hacen falta 9×8 grises");
  let hex = "";
  for (let y = 0; y < 8; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) byte = (byte << 1) | (grises[y * 9 + x] > grises[y * 9 + x + 1] ? 1 : 0);
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}
// RGBA (ImageData de 9×8) → grises (luminancia).
export function grisesDeRgba(rgba) {
  const g = [];
  for (let i = 0; i < 72; i++) g.push(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
  return g;
}
export const DHASH_RE = /^[0-9a-f]{16}$/;
export function hamming(a, b) {
  if (!DHASH_RE.test(String(a)) || !DHASH_RE.test(String(b))) return 64;
  let d = 0;
  for (let i = 0; i < 16; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}
export const esRepetida = (a, b) => hamming(a, b) <= HAMMING_REPETIDA;

// --- Reglas de puntos -----------------------------------------------------------------
const mesDe = (iso) => `${String(iso).slice(0, 7)}-01`;
const ms = (iso) => new Date(iso).getTime();

// Qué movimientos deberían existir hoy (función de los datos, idempotente).
// datos (de escamas_datos(), ver la migración):
//   participantes [{ user_id, aceptado_en, mayor_18, email_confirmado }]
//   publicaciones [{ id, user_id, tipo, especie_id, zona, estado, creado_en, moderado_en }]
//   verificaciones [{ publicacion_id, verificada, repetida_de }]
//   buenas / utiles [{ publicacion_id, user_id, creado_en }]
//   denuncias [{ publicacion_id, creado_en }]
//   referidos [{ referidor_id, referido_id, confirmado_en, estado }]
//   aportaciones [{ id, user_id, creado_en }] (especies validadas, 2026-12-27)
// Devuelve [{ user_id, motivo, puntos, referencia, publicacion_id, mes, base_en, consolidable }].
export function movimientosDeseados(datos = {}, ahora = Date.now()) {
  const part = new Map();
  for (const p of datos.participantes || []) {
    if (p.mayor_18 === true && p.email_confirmado === true && p.aceptado_en) part.set(p.user_id, p);
  }
  const desde = (uid, iso) => { const p = part.get(uid); return !!p && ms(iso) >= ms(p.aceptado_en); };
  const verif = new Map((datos.verificaciones || []).map((v) => [v.publicacion_id, v]));
  const denunciasDe = new Map();
  for (const d of datos.denuncias || []) {
    if (!denunciasDe.has(d.publicacion_id)) denunciasDe.set(d.publicacion_id, []);
    denunciasDe.get(d.publicacion_id).push(d);
  }
  const porId = new Map((datos.publicaciones || []).map((p) => [p.id, p]));
  const out = [];
  const mov = (user_id, motivo, referencia, publicacion_id, mesIso, base, consolidable) =>
    out.push({ user_id, motivo, puntos: PUNTOS[motivo], referencia: String(referencia), publicacion_id: publicacion_id || null, mes: mesDe(mesIso), base_en: new Date(base).toISOString(), consolidable });
  // Una publicación aprobada se consolida 7 días después de aprobarla si no
  // tiene denuncias posteriores a la última decisión de Mikel («Mantener»
  // vuelve a fijar moderado_en).
  const baseDe = (p) => p.moderado_en || p.creado_en;
  const sinDenunciasPendientes = (p) => !(denunciasDe.get(p.id) || []).some((d) => ms(d.creado_en) > ms(baseDe(p)));
  const consolidable = (p, extra = 0) => ahora >= Math.max(ms(baseDe(p)), extra) + DIAS_CONSOLIDAR * DIA && sinDenunciasPendientes(p);

  // Capturas que puntúan: aprobadas, del concursante desde que aceptó las
  // bases, y sin foto repetida.
  const puntuan = (datos.publicaciones || [])
    .filter((p) => p.tipo === "captura" && p.estado === "aprobada" && desde(p.user_id, p.creado_en) && !verif.get(p.id)?.repetida_de)
    .sort((a, b) => ms(a.creado_en) - ms(b.creado_en) || String(a.id).localeCompare(String(b.id)));
  const primeras = new Set();
  for (const p of puntuan) {
    const c = consolidable(p);
    mov(p.user_id, "captura", p.id, p.id, p.creado_en, baseDe(p), c);
    if (verif.get(p.id)?.verificada === true) mov(p.user_id, "verificada", p.id, p.id, p.creado_en, baseDe(p), c);
    if (p.zona && p.especie_id) {
      const clave = `${p.especie_id}:${p.zona}:${String(p.creado_en).slice(0, 7)}`;
      if (!primeras.has(clave)) { primeras.add(clave); mov(p.user_id, "primera_especie_zona", clave, p.id, p.creado_en, baseDe(p), c); }
    }
  }
  // «¡Buena!»: de otro concursante (con email confirmado), máx. 10 por captura.
  const buenasDe = new Map();
  for (const b of datos.buenas || []) {
    if (!buenasDe.has(b.publicacion_id)) buenasDe.set(b.publicacion_id, []);
    buenasDe.get(b.publicacion_id).push(b);
  }
  for (const p of puntuan) {
    const lista = (buenasDe.get(p.id) || [])
      .filter((b) => b.user_id !== p.user_id && part.has(b.user_id))
      .sort((a, b) => ms(a.creado_en) - ms(b.creado_en)).slice(0, MAX_BUENAS);
    for (const b of lista) mov(p.user_id, "buena", `${p.id}:${b.user_id}`, p.id, p.creado_en, baseDe(p), consolidable(p, ms(b.creado_en)));
  }
  // Respuesta útil: una vez por respuesta, marcada por otro concursante.
  const utilesDe = new Map();
  for (const u of datos.utiles || []) {
    if (!utilesDe.has(u.publicacion_id)) utilesDe.set(u.publicacion_id, []);
    utilesDe.get(u.publicacion_id).push(u);
  }
  for (const p of datos.publicaciones || []) {
    if (p.tipo !== "respuesta" || p.estado !== "aprobada" || !desde(p.user_id, p.creado_en)) continue;
    const marca = (utilesDe.get(p.id) || []).filter((u) => u.user_id !== p.user_id && part.has(u.user_id))
      .sort((a, b) => ms(a.creado_en) - ms(b.creado_en))[0];
    if (marca) mov(p.user_id, "respuesta_util", p.id, p.id, marca.creado_en, baseDe(p), consolidable(p, ms(marca.creado_en)));
  }
  // Invitado que se da de alta y confirma el email («Invita a un amigo», tabla referidos).
  for (const r of datos.referidos || []) {
    if (!r.referidor_id || !r.referido_id || !r.confirmado_en || r.estado === "rechazado") continue;
    if (!desde(r.referidor_id, r.confirmado_en)) continue;
    mov(r.referidor_id, "invitado", r.referido_id, null, r.confirmado_en, r.confirmado_en, ahora >= ms(r.confirmado_en) + DIAS_CONSOLIDAR * DIA);
  }
  // Especie aportada (2026-12-27): petición de «¿Falta tu especie?» que Mikel
  // marca «hecha» en admin. Una vez por petición; consolida en el acto (ya la
  // revisó una persona). aportaciones [{ id, user_id, creado_en }] de escamas_datos().
  for (const a of datos.aportaciones || []) {
    if (!a.user_id || a.id == null || !a.creado_en || !part.has(a.user_id)) continue;
    mov(a.user_id, "especie_aportada", `sug:${a.id}`, null, a.creado_en, a.creado_en, true);
  }
  // Denuncia confirmada: una captura que se denunció (solo se denuncia lo
  // aprobado) y Mikel retiró. −50, y ese mes no puntúa. Vale para cualquier
  // concursante, aunque la captura sea de antes de aceptar las bases.
  for (const p of datos.publicaciones || []) {
    if (p.tipo !== "captura" || p.estado !== "rechazada" || !part.has(p.user_id) || !(denunciasDe.get(p.id) || []).length) continue;
    mov(p.user_id, "denuncia", p.id, p.id, p.creado_en, p.moderado_en || p.creado_en, true);
  }
  return out;
}

// Diferencia con lo guardado: qué insertar, qué consolidar y qué borrar. Lo
// ya consolidado no se toca nunca (una denuncia confirmada después se paga con
// el −50 y el mes sin puntuar).
export function planCambios(deseados = [], existentes = []) {
  const clave = (m) => `${m.user_id}|${m.motivo}|${m.referencia}`;
  const ya = new Map(existentes.map((m) => [clave(m), m]));
  const quiero = new Set(deseados.map(clave));
  const insertar = [], consolidar = [], borrar = [];
  for (const d of deseados) {
    const e = ya.get(clave(d));
    if (!e) insertar.push(d);
    else if (!e.consolidado_en && d.consolidable) consolidar.push(e);
  }
  for (const e of existentes) if (!e.consolidado_en && !quiero.has(clave(e))) borrar.push(e);
  return { insertar, consolidar, borrar };
}

// Total de cada uno: lo consolidado, sin los puntos positivos de los meses
// con una denuncia confirmada; nunca por debajo de 0. «En revisión»: lo aún
// sin consolidar. Map user_id → { total, pendientes, meses_sin_puntuar }.
export function totales(movimientos = []) {
  const sinPuntuar = new Map();
  for (const m of movimientos) if (m.motivo === "denuncia") {
    if (!sinPuntuar.has(m.user_id)) sinPuntuar.set(m.user_id, new Set());
    sinPuntuar.get(m.user_id).add(String(m.mes).slice(0, 7));
  }
  const out = new Map();
  for (const m of movimientos) {
    const t = out.get(m.user_id) || { total: 0, pendientes: 0, meses_sin_puntuar: [...(sinPuntuar.get(m.user_id) || [])] };
    const anulado = m.puntos > 0 && sinPuntuar.get(m.user_id)?.has(String(m.mes).slice(0, 7));
    if (!anulado) {
      if (m.consolidado_en) t.total += m.puntos;
      else if (m.puntos > 0) t.pendientes += m.puntos;
    }
    out.set(m.user_id, t);
  }
  for (const t of out.values()) t.total = Math.max(0, t.total);
  return out;
}

// Ranking de un periodo («2026-12» o «2026») en un país: escamas
// consolidadas ganadas en ese periodo, sin los meses sin puntuar. Solo con más
// de 0. paisDe: Map user_id → país.
export function ranking(movimientos = [], paisDe = new Map(), { periodo, pais }) {
  const p = String(periodo);
  const sinPuntuar = new Set(movimientos.filter((m) => m.motivo === "denuncia").map((m) => `${m.user_id}|${String(m.mes).slice(0, 7)}`));
  const suma = new Map();
  for (const m of movimientos) {
    if (!m.consolidado_en || !String(m.mes).startsWith(p) || paisDe.get(m.user_id) !== pais) continue;
    if (m.puntos > 0 && sinPuntuar.has(`${m.user_id}|${String(m.mes).slice(0, 7)}`)) continue;
    suma.set(m.user_id, (suma.get(m.user_id) || 0) + m.puntos);
  }
  return [...suma.entries()].filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .map(([user_id, escamas], i) => ({ puesto: i + 1, user_id, escamas }));
}

// Periodo ya cerrado que toca premiar: el mes anterior desde el día 8 (para
// que lo del último día haya consolidado) y el año anterior desde el 8 de enero.
export function periodosCerrados(ahora = Date.now()) {
  const d = new Date(ahora);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dia = d.getUTCDate();
  const out = [];
  if (dia >= 8) {
    const pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y;
    out.push({ tipo: "mensual", periodo: `${py}-${String(pm).padStart(2, "0")}` });
    if (m === 1) out.push({ tipo: "anual", periodo: String(y - 1) }, { tipo: "record_anual", periodo: String(y - 1) });
  }
  return out;
}

// --- Récord por especie (kg), por país -------------------------------------------------
// Relación peso-longitud W = a·L^b (W en g, L en cm de longitud total), con
// los parámetros de assets/datos/peso-longitud.json (solo fuentes científicas
// u oficiales citadas y leídas en el original; nunca FishBase, FAO ni
// competidores). Sin parámetros fiables de una especie, en esa especie solo
// se compite por largo. La app mide longitud total (LT): una entrada medida a
// la horquilla (longitud "LF", p. ej. las de Nueva Zelanda) no se usa.
export const TOLERANCIA = Object.freeze({ largo_cm: 2, bascula_kg: 0.05, formula: 0.25 });
export function paramsEspecie(tabla, especieId) {
  const p = tabla?.especies?.[especieId];
  return p && Number(p.a) > 0 && Number(p.b) > 0 && p.fuente && (p.longitud ?? "LT") === "LT" ? p : null;
}
export function pesoFormulaKg(params, largoCm) {
  if (!params || !(Number(largoCm) > 0)) return null;
  return Math.round(Number(params.a) * Number(largoCm) ** Number(params.b)) / 1000;
}
const sinAcentos = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// «Chrysophrys auratus (MPI usa el sinónimo Pagrus auratus)» → ["chrysophrys auratus", "pagrus auratus"].
export function binomios(texto) {
  return [...String(texto || "").matchAll(/\b([A-Z][a-z]+)\s+([a-z]{3,})\b/g)].map((m) => `${m[1]} ${m[2]}`.toLowerCase());
}
export function mismaEspecie(especie, ia) {
  if (!especie || !ia) return false;
  const cient = binomios(especie.cientifico);
  const dijo = binomios(ia.cientifico || "");
  if (dijo.some((b) => cient.includes(b))) return true;
  const n = sinAcentos(ia.especie);
  return !!n && Object.values(especie.nombres || {}).some((v) => v && String(v).split("/").some((x) => sinAcentos(x) === n));
}

// Veredicto de un récord. declarado { largo_cm, peso_kg, devuelta, con_bascula },
// ia (JSON de la IA: especie, cientifico, referencia_visible, largo_estimado_cm,
// lectura_bascula_kg, cara_visible, motivo), especie (de especies.json),
// params (paramsEspecie o null), verificacion { verificada }.
// → { ok, motivos[], por: "peso"|"largo", peso_kg, peso_calculado }
export function veredictoRecord({ declarado = {}, ia = null, especie = null, params = null, verificacion = null } = {}) {
  const motivos = [];
  const largo = Number(declarado.largo_cm);
  const devuelta = declarado.devuelta === true;
  if (!(largo > 0 && largo < 400)) motivos.push("largo_declarado");
  if (!ia) motivos.push("sin_ia");
  else {
    if (!mismaEspecie(especie, ia)) motivos.push("especie");
    if (ia.cara_visible === true) motivos.push("cara");
    if (ia.referencia_visible !== true) motivos.push("sin_referencia");
    else if (!(Math.abs(Number(ia.largo_estimado_cm) - largo) <= TOLERANCIA.largo_cm)) motivos.push("largo");
  }
  if (verificacion?.verificada !== true) motivos.push("sin_verificar");
  let por = params ? "peso" : "largo", peso_kg = null, peso_calculado = false;
  if (params) {
    const formula = pesoFormulaKg(params, largo);
    if (devuelta) {
      // Captura y suelta: sin báscula, peso calculado con la fórmula a partir
      // del largo verificado.
      peso_kg = formula; peso_calculado = true;
    } else {
      const decl = Number(declarado.peso_kg);
      peso_kg = decl > 0 ? Math.round(decl * 1000) / 1000 : null;
      if (!(decl > 0)) motivos.push("peso_declarado");
      else if (!ia || !(Math.abs(Number(ia.lectura_bascula_kg) - decl) <= TOLERANCIA.bascula_kg + 1e-9)) motivos.push("bascula");
      if (decl > 0 && formula && Math.abs(decl - formula) / formula > TOLERANCIA.formula) motivos.push("formula");
    }
  }
  return { ok: motivos.length === 0, motivos: [...new Set(motivos)], por, peso_kg, peso_calculado };
}

// El mejor récord verificado de cada especie y país en un periodo («2026-12»
// o «2026»). records [{ publicacion_id, user_id, especie_id, pais, largo_cm,
// peso_kg, por, ok, creado_en }]. → Map `${pais}:${especie}` → récord.
export function mejoresRecords(records = [], periodo) {
  const p = String(periodo || "");
  const out = new Map();
  for (const r of records) {
    if (!r.ok || !r.pais || !String(r.creado_en).startsWith(p)) continue;
    const k = `${r.pais}:${r.especie_id}`;
    const a = out.get(k);
    const valor = (x) => (x.por === "peso" ? Number(x.peso_kg) || 0 : Number(x.largo_cm) || 0);
    if (!a || valor(r) > valor(a) || (valor(r) === valor(a) && String(r.creado_en) < String(a.creado_en))) out.set(k, r);
  }
  return out;
}
