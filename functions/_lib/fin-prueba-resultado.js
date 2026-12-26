// functions/_lib/fin-prueba-resultado.js
// «Fin de prueba: qué hacen» (2026-12-26, Mikel: «De las que no pasan a pago,
// pon un contador de cuántas se quedan en la cuenta gratuita y cuántas
// también la rechazan»). Sin IA, sin SQL nuevo: lo lee /admin-resumen (panel
// de admin) y el email del informe diario (una línea, _lib/embudo.js), con
// service_role y SOLO recuentos: ni emails ni ids salen de aquí.
//
// Quién cuenta: cuentas con la prueba de 14 días acabada y avisada
// (perfiles.desactivado_en), sin admins, sus alias «+algo», accesos
// permanentes ni invitaciones del 100 % (idsExcluidos de admin-resumen). Los
// ex-suscriptores no entran en el ciclo (fin_prueba_fuera_de_ciclo) y no
// tienen desactivado_en: van en «Bajas» del cuadro de arriba.
//
// Cada cuenta cae en UNA categoría, por este orden (gana la primera):
//   1. pagan        suscripción real (estado active/trialing/past_due) o
//                   algún cobro (primer_pago_en), aunque haya pasado después.
//   2. gratis       eligió su spot gratis (spot_gratis_elegido_en): aunque
//      (spot)       luego se diera de baja de algún email, se queda.
//   3. rechazan     se dio de baja de algún email nuestro (las columnas
//      (baja)       *_baja_en de perfiles, las mismas que _lib/dato-spot.js,
//                   o app_metadata.baja_novedades): aunque siga entrando.
//   4. gratis (uso) usó la app después del fin de prueba (eventos_uso o un
//                   login de Auth posterior a desactivado_en).
//   5. rechazan     30 días o más desde el fin sin nada de lo anterior.
//      (inactivas)
//   6. pendientes   menos de 30 días desde el fin y nada de lo anterior.
// Las cuentas BORRADAS no dejan rastro (el borrado se lleva perfiles con
// ON DELETE CASCADE y delete_requests no existe en Costaviva): no se pueden
// contar sin un contador nuevo en SQL, que necesita el sí de Mikel.

import { SUPABASE_URL } from "../../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./fetch-con-tiempo.js";
import { idsExcluidos, inicioDiaMadrid } from "./admin-resumen.js";

const DIA = 86400000;
export const DIAS_DECIDIR = 30;
export const SEMANAS = 8;
// Bajas de emails guardadas con fecha en perfiles (las de _lib/dato-spot.js).
// Una columna que aún no exista en producción (migración sin aplicar) no
// viene con select=* y no cuenta.
export const COLUMNAS_BAJA = ["consejos_prueba_baja_en", "aviso_mar_bueno_baja_en", "aviso_temporal_baja_en", "finde_baja_en", "spot_gratis_recordatorio_baja_en"];
const PAGA = new Set(["active", "trialing", "past_due"]);

export const esPago = (s) => !!s && (PAGA.has(s.estado) || !!s.primer_pago_en);

// Lunes 00:00 (Madrid) de la semana del instante t.
export function inicioSemanaMadrid(t) {
  const dia = inicioDiaMadrid(t);
  const dow = new Date(dia + 12 * 3600000).getUTCDay(); // 0 = domingo
  const atras = (dow + 6) % 7;
  return atras ? inicioDiaMadrid(dia - atras * DIA + 12 * 3600000) : dia;
}
// Semanas en hora de Madrid a propósito: el panel y el informe son de Mikel.
const fechaMadrid = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(t));

// Una cuenta → su categoría (o null si no entra). `actividad` = instantes de
// uso conocidos (eventos_uso, último login). `bajaNovedades` = fecha o null.
export function clasificar({ perfil, sub, actividad = [], bajaNovedades = null }, ahora = Date.now()) {
  const fin = Date.parse(perfil?.desactivado_en ?? "");
  if (!Number.isFinite(fin) || fin > ahora) return null;
  if (esPago(sub)) return { cat: "pagan", fin };
  if (perfil.spot_gratis_elegido_en) return { cat: "gratis", motivo: "spot", fin };
  if (bajaNovedades || COLUMNAS_BAJA.some((c) => perfil[c])) return { cat: "rechazan", motivo: "baja", fin };
  if (actividad.some((t) => Number.isFinite(t) && t > fin)) return { cat: "gratis", motivo: "uso", fin };
  if (ahora - fin >= DIAS_DECIDIR * DIA) return { cat: "rechazan", motivo: "inactivas", fin };
  return { cat: "pendientes", fin };
}

const vacio = () => ({ total: 0, pagan: 0, gratis: 0, rechazan: 0, pendientes: 0 });

// Recuentos, en total y por semana del fin de prueba (las SEMANAS últimas,
// la actual incluida, de la más reciente a la más antigua).
// eventos: filas { user_id, creado_en } de eventos_uso (basta con las
// posteriores al fin); usuarios: los de /auth/v1/admin/users (o null si no
// se pudieron leer: entonces no se ven ni baja_novedades ni el último login).
export function resumenFinPrueba({ perfiles = [], admins = [], permanentes = [], invitaciones = [], subs = [], usuarios = null, eventos = [] }, ahora = Date.now()) {
  const excluidos = idsExcluidos({ perfiles, admins, permanentes, invitaciones });
  const subPor = new Map(subs.map((s) => [s.user_id, s]));
  const usuarioPor = new Map((usuarios || []).map((u) => [u.id, u]));
  const actividadPor = new Map();
  const anotar = (id, t) => {
    if (!Number.isFinite(t)) return;
    if (!actividadPor.has(id)) actividadPor.set(id, []);
    actividadPor.get(id).push(t);
  };
  for (const e of eventos) anotar(e.user_id, Date.parse(e.creado_en));
  for (const u of usuarioPor.values()) anotar(u.id, Date.parse(u.last_sign_in_at ?? ""));

  const lunes = inicioSemanaMadrid(ahora);
  const semanas = [];
  for (let i = 0; i < SEMANAS; i++) {
    const desde = inicioSemanaMadrid(lunes - i * 7 * DIA + 12 * 3600000);
    semanas.push({ desde: fechaMadrid(desde + 12 * 3600000), _t: desde, ...vacio() });
  }
  const r = { ...vacio(), detalle: { gratis_spot: 0, gratis_uso: 0, rechazan_baja: 0, rechazan_inactivas: 0 }, dias_decidir: DIAS_DECIDIR, semanas };
  for (const p of perfiles) {
    if (excluidos.has(p.id)) continue;
    const u = usuarioPor.get(p.id);
    const c = clasificar({
      perfil: p, sub: subPor.get(p.id), actividad: actividadPor.get(p.id) || [],
      bajaNovedades: u?.app_metadata?.baja_novedades || null,
    }, ahora);
    if (!c) continue;
    r.total++;
    r[c.cat]++;
    if (c.motivo) r.detalle[`${c.cat}_${c.motivo}`]++;
    const s = semanas.find((x) => c.fin >= x._t);
    if (s && c.fin >= semanas[semanas.length - 1]._t) { s.total++; s[c.cat]++; }
  }
  for (const s of semanas) delete s._t;
  if (usuarios == null) r.sin_auth = true;
  return r;
}

// Ids cuyo resultado depende de la actividad (las demás ya están decididas):
// así se piden a eventos_uso solo las filas que hacen falta.
export function idsPorActividad({ perfiles = [], admins = [], permanentes = [], invitaciones = [], subs = [], usuarios = null }, ahora = Date.now()) {
  const excluidos = idsExcluidos({ perfiles, admins, permanentes, invitaciones });
  const subPor = new Map(subs.map((s) => [s.user_id, s]));
  const usuarioPor = new Map((usuarios || []).map((u) => [u.id, u]));
  const out = [];
  for (const p of perfiles) {
    if (excluidos.has(p.id)) continue;
    const u = usuarioPor.get(p.id);
    const c = clasificar({ perfil: p, sub: subPor.get(p.id), actividad: [Date.parse(u?.last_sign_in_at ?? "")], bajaNovedades: u?.app_metadata?.baja_novedades || null }, ahora);
    if (c && (c.cat === "pendientes" || c.motivo === "inactivas")) out.push({ id: p.id, fin: c.fin });
  }
  return out;
}

// ── Lectura (service_role) ─────────────────────────────────────────────
const PAGINA = 1000;
const MAX_PAGINAS = 20;
const LOTE_IDS = 100;
const POR_PAGINA_AUTH = 200; // como dato-spot-envio-unico.js

async function leerTabla(key, ruta, fetchImpl) {
  const filas = [];
  for (let i = 0; i < MAX_PAGINAS; i++) {
    const desde = i * PAGINA;
    const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/${ruta}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${desde}-${desde + PAGINA - 1}` },
    });
    if (!r.ok) throw new Error(`${ruta.split("?")[0]} HTTP ${r.status}`);
    const lote = await r.json();
    if (!Array.isArray(lote)) throw new Error(`${ruta.split("?")[0]}: respuesta rara`);
    filas.push(...lote);
    if (lote.length < PAGINA) break;
  }
  return filas;
}

// null si no se puede (sin Auth: el resumen lo marca con sin_auth).
async function leerUsuarios(key, fetchImpl) {
  try {
    const usuarios = [];
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
      const r = await fetchImpl(`${SUPABASE_URL}/auth/v1/admin/users?page=${pagina}&per_page=${POR_PAGINA_AUTH}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      if (!r.ok) throw new Error(`usuarios HTTP ${r.status}`);
      const lote = (await r.json())?.users || [];
      // Solo lo que hace falta: nada de emails en memoria más de lo justo.
      usuarios.push(...lote.map((u) => ({ id: u.id, last_sign_in_at: u.last_sign_in_at ?? null, app_metadata: { baja_novedades: u.app_metadata?.baja_novedades ?? null } })));
      if (lote.length < POR_PAGINA_AUTH) break;
    }
    return usuarios;
  } catch (e) {
    console.error("fin-prueba: usuarios de Auth sin leer:", e?.message || e);
    return null;
  }
}

async function leerEventos(key, pendientes, fetchImpl) {
  const eventos = [];
  for (let i = 0; i < pendientes.length; i += LOTE_IDS) {
    const lote = pendientes.slice(i, i + LOTE_IDS);
    const desde = new Date(Math.min(...lote.map((x) => x.fin))).toISOString();
    // Basta con saber si hay alguno después del fin: el más antiguo de cada
    // uno no se puede pedir por REST sin SQL, así que se leen las filas
    // (solo user_id y fecha) de estas cuentas desde su fin de prueba.
    eventos.push(...await leerTabla(key, `eventos_uso?select=user_id,creado_en&user_id=in.(${lote.map((x) => x.id).join(",")})&creado_en=gt.${encodeURIComponent(desde)}&order=creado_en.asc`, fetchImpl));
  }
  return eventos;
}

// base: lo que /admin-resumen ya ha leído (perfiles con select=*, admins,
// permanentes, invitaciones, subs); sin base, se lee todo aquí (email).
export async function leerFinPrueba(env, { base = null, fetchImpl = (url, opts) => fetchConTiempo(url, opts, TIEMPO.usuario), ahora = Date.now() } = {}) {
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return { estado: "sin_clave" };
  try {
    const datos = base || Object.fromEntries(await Promise.all([
      // Todos (no solo los desactivados): los alias «+algo» se reconocen por
      // el email del perfil del admin.
      ["perfiles", "perfiles?select=*"],
      ["admins", "administradores?select=user_id"],
      ["permanentes", "accesos_permanentes?select=email"],
      ["invitaciones", "invitaciones?select=user_id,descuento&user_id=not.is.null"],
      ["subs", "suscripciones?select=user_id,estado,primer_pago_en"],
    ].map(async ([k, ruta]) => [k, await leerTabla(key, ruta, fetchImpl)])));
    const usuarios = await leerUsuarios(key, fetchImpl);
    const eventos = await leerEventos(key, idsPorActividad({ ...datos, usuarios }, ahora), fetchImpl);
    return { estado: "ok", ...resumenFinPrueba({ ...datos, usuarios, eventos }, ahora) };
  } catch (e) {
    // Sin URL ni filas en el log (trampa 3 y repo público).
    console.error("fin-prueba: no se pudo contar:", e?.message || e);
    return { estado: "fallo" };
  }
}
