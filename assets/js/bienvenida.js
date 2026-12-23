// assets/js/bienvenida.js
//
// Bienvenida de tres pasos para las cuentas nuevas (2026-12-17). Medido en
// producción el 17/12: de 27 altas desde el 11/12, 22 usaron la app el primer
// día, pero solo 1 guardó un spot favorito, 0 activaron el aviso de mar bueno
// y solo 1 volvió otro día. Objetivo: que cada cuenta nueva salga con un
// motivo para volver.
//
//   1. «¿Dónde pescas?»: elige su spot (los más cercanos a su base, su GPS o
//      buscando, con T.buscarLugares de la tabla) → spots_favoritos.
//   2. «¿Te avisamos cuando haya un buen día para pescar?»: un toque enciende
//      el aviso de mar bueno con la RPC de siempre, fijar_aviso_mar_bueno
//      (deja la constancia del consentimiento en perfiles), con el mismo texto
//      que la casilla de «Mi suscripción».
//   3. La previsión de ese spot: su ficha en el mapa o su tabla de horas.
//
// Sale una vez: cuentas de ≤ 14 días (la prueba) sin ningún favorito y sin el
// aviso. Hecha o saltada, no vuelve: user_metadata.bienvenida («hecha» o
// «saltada», viaja con la cuenta a otro móvil) y, para no esperar a la red,
// localStorage «cv-bienvenida:<id>». Sin SQL: tablas y RPC que ya existen.
// Ante cualquier duda (sin datos, error de red) NO se enseña.
//
// Eventos (eventos_uso): bienvenida_vista, bienvenida_spot, bienvenida_aviso
// y bienvenida_saltar ({ paso }). Además, los de siempre: marcar_favorito y
// aviso_mar_bueno_si, con { origen: "bienvenida" }, para que los recuentos de
// antes sigan contando todo.
// Sin on*= (CSP): addEventListener. Textos en assets/i18n (bienvenida.*).
//
// Paso 1 rehecho el 2026-12-22 (iPhone de Mikel: «Usar mi ubicación» dio
// «No hemos podido saber dónde estás» y, si lo escrito no era un spot
// nuestro, no había forma de elegir):
//   - GPS: 20 s y posición de hasta 30 min (antes 10 s: en el iPhone el
//     primer fijado tardaba más y caía en TIMEOUT), «Buscando…» mientras
//     tanto y el motivo distinguido (denegado / tiempo / no disponible) con
//     su evento bienvenida_gps. Denegado: cómo permitirlo (iPhone, Android,
//     navegador de Instagram…). Tiempo o no disponible: la zona aproximada de
//     Cloudflare (/ubicacion-aproximada) si hay spots a ≤ 50 km.
//   - Buscar: spots; si no, pueblos de costa (assets/datos/pueblos-costa.json)
//     y sus spots más cercanos; si tampoco, con un toque, /geocodificar?q=
//     (Nominatim, solo ES/PT/NZ, con caché) y lo mismo.
//   - Siempre, la lista de zonas (País Vasco, Cantabria…) y, si la página lo
//     ofrece, «Crea tu propio punto» (opc.crearPropio).

import { buscarLugares, distanciaKm, normalizar, lugaresDePueblos } from "./tabla.js";

export const CLAVE = "cv-bienvenida";
export const DIAS_NUEVO = 14;
export const ESTADOS_FIN = ["hecha", "saltada"];
export const MAX_CERCA = 6;
const CLAVE_CENTRO = "cv-tabla-centro";

// ---------------------------------------------------------------------------
// Lógica pura (test/bienvenida.test.js)
// ---------------------------------------------------------------------------
export const claveLocal = (usuario) => `${CLAVE}:${usuario?.id || ""}`;

// «hecha», «saltada» o null: lo de la cuenta manda; si no, este navegador.
export function estadoGuardado(usuario, local = null) {
  const m = usuario?.user_metadata?.bienvenida;
  if (ESTADOS_FIN.includes(m)) return m;
  return ESTADOS_FIN.includes(local) ? local : null;
}

// Cuenta de la prueba: creada hace ≤ 14 días. Sin fecha, no.
export function esCuentaNueva(usuario, ahora = Date.now(), dias = DIAS_NUEVO) {
  const t = Date.parse(usuario?.created_at || "");
  if (!Number.isFinite(t)) return false;
  return ahora - t >= -864e5 && ahora - t <= dias * 864e5;
}

// favoritos: cuántos tiene (null = no se sabe); aviso: perfiles.aviso_mar_bueno
// (null = no se sabe). Solo con los dos a cero/false se enseña.
export function debeMostrar({ usuario, local = null, favoritos = null, aviso = null, ahora = Date.now() } = {}) {
  if (!usuario?.id) return false;
  if (estadoGuardado(usuario, local)) return false;
  if (!esCuentaNueva(usuario, ahora)) return false;
  return favoritos === 0 && aviso === false;
}

// Spots públicos de /prevision (o de la tabla) en la forma de la tabla.
export function normalizarSpots(spots) {
  const vistos = new Set();
  const out = [];
  for (const s of Array.isArray(spots) ? spots : []) {
    const slug = s?.slug;
    if (!slug || vistos.has(slug) || s.error || !Number.isFinite(s.lat) || !Number.isFinite(s.lon) || !s.nombre) continue;
    vistos.add(slug);
    out.push({ id: slug, slug, tipo: "spot", nombre: String(s.nombre), lat: s.lat, lon: s.lon });
  }
  return out;
}

export function spotsCercanos(spots, centro, n = MAX_CERCA) {
  if (!centro || !Number.isFinite(centro.lat) || !Number.isFinite(centro.lon)) return [];
  return normalizarSpots(spots)
    .map((s) => ({ ...s, km: distanciaKm(centro, s) }))
    .sort((a, b) => a.km - b.km || a.nombre.localeCompare(b.nombre))
    .slice(0, n);
}

// El buscador de la tabla, solo con spots públicos (el aviso de mar bueno
// solo mira spots de /prevision, no puntos propios ni pueblos).
export function buscarSpots(texto, spots, centro = null, max = 8) {
  return buscarLugares(texto, normalizarSpots(spots), { centro, max });
}

// --- Paso 1: ubicación, lugares y zonas (2026-12-22) -----------------------
// Más lejos que esto del spot más cercano = tierra adentro: la lista se titula
// «La costa más cercana a…» (2026-12-23, Mikel: «si pongo una ubicación que no
// esté en costa, debe sugerirme la más cercana en costa»).
export const KM_INTERIOR = 15;
// Una zona sale en «O elige tu zona» si tiene algún spot a esta distancia.
export const KM_ZONA = 150;
export const OPCIONES_GPS = Object.freeze({ enableHighAccuracy: false, timeout: 20000, maximumAge: 30 * 60e3 });

// Zonas para elegir a mano (centros aproximados en la costa).
export const ZONAS = [
  { id: "pais-vasco", lat: 43.38, lon: -2.6, es: "País Vasco", en: "Basque Country", pt: "País Basco" },
  { id: "cantabria", lat: 43.46, lon: -3.8, es: "Cantabria", en: "Cantabria", pt: "Cantábria" },
  { id: "asturias", lat: 43.55, lon: -5.9, es: "Asturias", en: "Asturias", pt: "Astúrias" },
  { id: "galicia", lat: 43.37, lon: -8.4, es: "Galicia", en: "Galicia", pt: "Galiza" },
  { id: "rias-baixas", lat: 42.3, lon: -8.8, es: "Rías Baixas", en: "Rías Baixas", pt: "Rías Baixas" },
  { id: "porto", lat: 41.15, lon: -8.68, es: "Portugal norte", en: "Northern Portugal", pt: "Norte de Portugal" },
  { id: "lisboa", lat: 38.7, lon: -9.3, es: "Lisboa", en: "Lisbon", pt: "Lisboa" },
  { id: "algarve", lat: 37.05, lon: -8.2, es: "Algarve", en: "Algarve", pt: "Algarve" },
  { id: "cadiz", lat: 36.5, lon: -6.3, es: "Golfo de Cádiz", en: "Gulf of Cádiz", pt: "Golfo de Cádis" },
  { id: "malaga", lat: 36.7, lon: -4.4, es: "Málaga", en: "Málaga", pt: "Málaga" },
  { id: "almeria", lat: 36.8, lon: -2.4, es: "Almería", en: "Almería", pt: "Almería" },
  { id: "murcia", lat: 38.0, lon: -0.7, es: "Murcia y Alicante", en: "Murcia and Alicante", pt: "Múrcia e Alicante" },
  { id: "valencia", lat: 39.45, lon: -0.32, es: "Valencia", en: "Valencia", pt: "Valência" },
  { id: "cataluna", lat: 41.38, lon: 2.19, es: "Cataluña", en: "Catalonia", pt: "Catalunha" },
  { id: "baleares", lat: 39.57, lon: 2.65, es: "Baleares", en: "Balearic Islands", pt: "Baleares" },
  { id: "canarias", lat: 28.3, lon: -15.6, es: "Canarias", en: "Canary Islands", pt: "Canárias" },
  { id: "madeira", lat: 32.65, lon: -16.9, es: "Madeira", en: "Madeira", pt: "Madeira" },
  { id: "auckland", lat: -36.85, lon: 174.76, es: "Auckland (NZ)", en: "Auckland (NZ)", pt: "Auckland (NZ)", nz: true },
  { id: "wellington", lat: -41.29, lon: 174.78, es: "Wellington (NZ)", en: "Wellington (NZ)", pt: "Wellington (NZ)", nz: true },
  { id: "christchurch", lat: -43.53, lon: 172.64, es: "Christchurch (NZ)", en: "Christchurch (NZ)", pt: "Christchurch (NZ)", nz: true },
];
export const nombreZona = (z, idioma) => z?.[idioma] || z?.es || "";

// Las zonas que tienen spots (alguno a ≤ maxKm de su centro); las de NZ,
// también si se pide (sus spots llegan al elegirla, /prevision?region=nz).
export function zonasConSpots(spots, { conNz = false, maxKm = KM_ZONA, zonas = ZONAS } = {}) {
  const lista = normalizarSpots(spots);
  return zonas.filter((z) => (z.nz && conNz) || lista.some((s) => distanciaKm(z, s) <= maxKm));
}

// Ciudades de interior cerca de nuestras costas (2026-12-23): no están en
// pueblos-costa.json (solo pueblos con mar abierto a ≤ 2 km) y son lo que más
// se escribirá; así no hace falta /geocodificar. Coordenadas del centro de la
// ciudad redondeadas a 0,01° (≈ 1 km), comprobables en fuentes oficiales: el
// Nomenclátor Geográfico de Municipios del IGN (España), la CAOP de la DGT
// (Portugal) y el NZ Gazetteer de LINZ (Nueva Zelanda). Para elegir la costa
// más cercana basta esa precisión. [nombre, lat, lon, país]
export const CIUDADES_INTERIOR = [
  ["Vitoria-Gasteiz", 42.85, -2.67, "ES"], ["Bilbao", 43.26, -2.93, "ES"], ["Pamplona", 42.82, -1.64, "ES"],
  ["Burgos", 42.34, -3.70, "ES"], ["Logroño", 42.47, -2.45, "ES"], ["León", 42.60, -5.57, "ES"],
  ["Oviedo", 43.36, -5.85, "ES"], ["Torrelavega", 43.35, -4.05, "ES"], ["Ponferrada", 42.55, -6.60, "ES"],
  ["Lugo", 43.01, -7.56, "ES"], ["Ourense", 42.34, -7.86, "ES"], ["Santiago de Compostela", 42.88, -8.54, "ES"],
  ["Palencia", 42.01, -4.53, "ES"], ["Valladolid", 41.65, -4.72, "ES"], ["Zamora", 41.50, -5.75, "ES"],
  ["Salamanca", 40.97, -5.66, "ES"], ["Soria", 41.76, -2.46, "ES"], ["Segovia", 40.95, -4.12, "ES"],
  ["Ávila", 40.66, -4.70, "ES"], ["Madrid", 40.42, -3.70, "ES"], ["Guadalajara", 40.63, -3.17, "ES"],
  ["Toledo", 39.86, -4.02, "ES"], ["Cuenca", 40.07, -2.14, "ES"], ["Ciudad Real", 38.99, -3.93, "ES"],
  ["Albacete", 38.99, -1.86, "ES"], ["Zaragoza", 41.65, -0.88, "ES"], ["Huesca", 42.14, -0.41, "ES"],
  ["Teruel", 40.34, -1.11, "ES"], ["Lleida", 41.62, 0.62, "ES"], ["Girona", 41.98, 2.82, "ES"],
  ["Cáceres", 39.47, -6.37, "ES"], ["Badajoz", 38.88, -6.97, "ES"], ["Sevilla", 37.39, -5.98, "ES"],
  ["Córdoba", 37.88, -4.78, "ES"], ["Jaén", 37.77, -3.79, "ES"], ["Granada", 37.18, -3.60, "ES"],
  ["Jerez de la Frontera", 36.69, -6.14, "ES"], ["Antequera", 37.02, -4.56, "ES"], ["Murcia", 37.98, -1.13, "ES"],
  ["Lorca", 37.68, -1.70, "ES"], ["Elche", 38.27, -0.70, "ES"],
  ["Braga", 41.55, -8.42, "PT"], ["Guimarães", 41.44, -8.29, "PT"], ["Vila Real", 41.30, -7.75, "PT"],
  ["Bragança", 41.81, -6.76, "PT"], ["Viseu", 40.66, -7.91, "PT"], ["Guarda", 40.54, -7.27, "PT"],
  ["Coimbra", 40.21, -8.43, "PT"], ["Leiria", 39.74, -8.81, "PT"], ["Castelo Branco", 39.82, -7.49, "PT"],
  ["Santarém", 39.24, -8.69, "PT"], ["Portalegre", 39.29, -7.43, "PT"], ["Évora", 38.57, -7.91, "PT"],
  ["Beja", 38.02, -7.86, "PT"],
  ["Hamilton", -37.79, 175.28, "NZ"], ["Rotorua", -38.14, 176.25, "NZ"], ["Taupō", -38.69, 176.07, "NZ"],
  ["Palmerston North", -40.35, 175.61, "NZ"], ["Queenstown", -45.03, 168.66, "NZ"],
];
const LUGARES_INTERIOR = CIUDADES_INTERIOR.map(([nombre, lat, lon, pais]) => ({ id: `ciudad:${pais}:${nombre}`, tipo: "pueblo", nombre, lat, lon, pais }));

// Lo escrito en el buscador:
//   { tipo: "spots", lista }  algún spot nuestro se llama así;
//   { tipo: "lugar", lugar }  no, pero es un pueblo de costa o una ciudad
//                             de CIUDADES_INTERIOR (sus spots
//                             más cercanos los da spotsCercanos);
//   { tipo: "nada" }          ni lo uno ni lo otro (queda /geocodificar);
//   { tipo: "vacio" }         menos de 2 letras.
// Pueblos: solo si el nombre o una de sus palabras EMPIEZA por lo escrito
// (≥ 3 letras), para no saltar a un pueblo que solo lo contiene.
export function interpretarBusqueda(texto, spots, pueblos = [], centro = null) {
  const q = normalizar(texto);
  if (q.length < 2) return { tipo: "vacio" };
  const lista = buscarSpots(texto, spots, centro);
  if (lista.length) return { tipo: "spots", lista };
  if (q.length >= 3) {
    const p = buscarLugares(texto, [...LUGARES_INTERIOR, ...pueblos], { centro, max: 5 }).find((l) => l.rango <= 1);
    if (p) return { tipo: "lugar", lugar: { nombre: p.nombre, lat: p.lat, lon: p.lon } };
  }
  return { tipo: "nada" };
}

// Los spots más cercanos a un lugar y si está tierra adentro (el primero a > maxKm).
export function cercanosA(spots, lugar, { n = MAX_CERCA, maxKm = KM_INTERIOR } = {}) {
  const lista = spotsCercanos(spots, lugar, n);
  return { lista, lejos: lista.length > 0 && lista[0].km > maxKm };
}

// PositionError → motivo (code 1 = denegado, 3 = tiempo, 2 u otro = no disponible).
export function motivoErrorGps(err) {
  if (err?.code === 1) return "denegado";
  if (err?.code === 3) return "tiempo";
  return "no_disponible";
}

// { lat, lon } o { error: "denegado" | "tiempo" | "no_disponible" | "sin_api" }.
export function pedirGps(geo = globalThis.navigator?.geolocation, opciones = OPCIONES_GPS) {
  return new Promise((ok) => {
    if (!geo?.getCurrentPosition) { ok({ error: "sin_api" }); return; }
    try {
      geo.getCurrentPosition(
        (p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }),
        (e) => ok({ error: motivoErrorGps(e) }),
        opciones
      );
    } catch { ok({ error: "no_disponible" }); }
  });
}

// Qué ayuda dar cuando la ubicación está denegada: el navegador de dentro de
// una app (Instagram, Facebook…), iPhone, Android u otro.
export function tipoAyudaGps(ua = "") {
  ua = String(ua || "");
  const ios = /iPhone|iPad|iPod/.test(ua);
  if (/Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|musical_ly|LinkedInApp|Snapchat|Pinterest/i.test(ua)) return ios ? "app_ios" : "app_android";
  if (ios) return "ios";
  if (/Android/.test(ua)) return "android";
  return "otro";
}

// Enlace del mapa con la ficha del spot abierta (leerEnlaceMapa de index.html).
export function enlaceSpotMapa(s) {
  const p = new URLSearchParams({ spot: s.slug });
  if (Number.isFinite(s.lat) && Number.isFinite(s.lon)) { p.set("lat", String(s.lat)); p.set("lon", String(s.lon)); }
  return `/?${p}`;
}

// ---------------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const t = (k, v) => (globalThis.I18n ? globalThis.I18n.t(k, v) : k);
const km = (x) => (Number.isFinite(x) ? (globalThis.I18n?.distancia ? globalThis.I18n.distancia(x, x < 10 ? 1 : 0) : `${x.toFixed(1)} km`) : "");
function leerLS(k) { try { return localStorage.getItem(k); } catch { return null; } }
function escribirLS(k, v) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } }

async function pedirSpotsPrevision(supabase, centro) {
  const leer = async (url, headers = {}) => {
    try { const r = await fetch(url, { headers }); return r.ok ? (await r.json())?.spots || [] : []; } catch { return []; }
  };
  const spots = await leer("/prevision");
  if (centro && centro.lat < 0) {
    let headers = {};
    try { const { data } = await supabase.auth.getSession(); if (data?.session?.access_token) headers = { Authorization: `Bearer ${data.session.access_token}` }; } catch {}
    spots.push(...await leer("/prevision?region=nz", headers));
  }
  return spots;
}

async function centroGuardado(supabase, usuario) {
  try {
    const { data } = await supabase.from("perfiles").select("base_lat, base_lon").eq("id", usuario.id).maybeSingle();
    if (Number.isFinite(data?.base_lat) && Number.isFinite(data?.base_lon)) return { lat: data.base_lat, lon: data.base_lon };
  } catch { /* sin base */ }
  try { const g = JSON.parse(leerLS(CLAVE_CENTRO) || "null"); if (Number.isFinite(g?.lat) && Number.isFinite(g?.lon)) return { lat: g.lat, lon: g.lon }; } catch {}
  return null;
}

async function permisoGps() {
  try { return (await navigator.permissions?.query({ name: "geolocation" }))?.state || null; } catch { return null; }
}
// Zona aproximada de Cloudflare (functions/ubicacion-aproximada.js): sin GPS.
async function ubicacionAproximada() {
  try {
    const r = await fetch("/ubicacion-aproximada", { cache: "no-store" });
    const u = r.ok ? await r.json() : null;
    return Number.isFinite(u?.lat) && Number.isFinite(u?.lon) ? { lat: u.lat, lon: u.lon, nombre: u.ciudad || null } : null;
  } catch { return null; }
}
async function pedirPueblos() {
  try { const r = await fetch("/assets/datos/pueblos-costa.json"); return r.ok ? lugaresDePueblos(await r.json()) : []; } catch { return []; }
}
// /geocodificar?q= : { lat, lon, nombre } | { error: "no_encontrado" | "sin_servicio" }.
async function geocodificar(texto) {
  try {
    const r = await fetch(`/geocodificar?q=${encodeURIComponent(texto)}`);
    const d = await r.json().catch(() => null);
    if (r.ok && Number.isFinite(d?.lat) && Number.isFinite(d?.lon)) return { lat: d.lat, lon: d.lon, nombre: d.nombre || texto };
    return { error: r.status === 404 ? "no_encontrado" : "sin_servicio" };
  } catch { return { error: "sin_servicio" }; }
}

// ¿Toca? Lo barato primero (lo guardado y la fecha de la cuenta), luego dos
// lecturas pequeñas con RLS (sus favoritos y su fila de perfiles).
export async function decidir({ supabase, usuario, ahora = Date.now() }) {
  if (!supabase || !usuario?.id) return false;
  const local = leerLS(claveLocal(usuario));
  if (estadoGuardado(usuario, local) || !esCuentaNueva(usuario, ahora)) return false;
  const [fav, perfil] = await Promise.all([
    Promise.resolve(supabase.from("spots_favoritos").select("id").eq("user_id", usuario.id).limit(1)).catch(() => null),
    Promise.resolve(supabase.from("perfiles").select("aviso_mar_bueno").eq("id", usuario.id).maybeSingle()).catch(() => null),
  ]);
  const favoritos = !fav || fav.error || !Array.isArray(fav.data) ? null : fav.data.length;
  const aviso = !perfil || perfil.error || typeof perfil.data?.aviso_mar_bueno !== "boolean" ? null : perfil.data.aviso_mar_bueno;
  return debeMostrar({ usuario, local, favoritos, aviso, ahora });
}

// No pisar la pantalla de inicio, el pop-up de la prueba ni la guía.
function hayOtraVentana() {
  return !!(document.getElementById("comprobandoAcceso")
    || document.querySelector("#modalBienvenida.visible")
    || document.querySelector(".guia"));
}
function esperarHueco(maxMs = 120000) {
  const fin = Date.now() + maxMs;
  return new Promise((ok) => {
    const mirar = () => (!hayOtraVentana() || Date.now() > fin ? ok() : setTimeout(mirar, 400));
    mirar();
  });
}

/**
 * opc:
 *   supabase, usuario (la sesión: id, created_at, user_metadata)
 *   pagina: "tabla" | "mapa" (solo para el evento)
 *   spots(): promesa de spots públicos ({ slug, nombre, lat, lon }); por
 *            defecto, /prevision
 *   centro(): { lat, lon } o null (GPS, base…); por defecto, la base
 *   abrirSpot(slug, spot): abre su previsión; devuelve false si no pudo
 *   favoritoGuardado(fila): para que la página pinte la ★
 *   registrar(tipo, detalle): el registrarEvento de la página
 */
export async function iniciarBienvenida(opc = {}) {
  const estado = { estado: "decidiendo" };
  window.cvBienvenida = estado;
  try {
    if (!(await decidir(opc))) { estado.estado = "no"; return false; }
    // Toca: la guía del mapa (guia.js) se aparta en esta visita.
    estado.estado = "pendiente";
    await esperarHueco();
    estado.estado = "mostrada";
    abrirBienvenida(opc);
    return true;
  } catch (e) {
    console.warn("bienvenida:", e);
    estado.estado = "no";
    return false;
  }
}

export function abrirBienvenida(opc) {
  const { supabase, usuario } = opc;
  const registrar = opc.registrar || (async (tipo, detalle) => {
    try { await supabase.from("eventos_uso").insert({ user_id: usuario.id, tipo, detalle: detalle ?? null }); } catch { /* nunca rompe */ }
  });
  const ev = (tipo, detalle) => { try { Promise.resolve(registrar(tipo, detalle)).catch(() => {}); } catch { /* nunca rompe */ } };
  const S = { paso: 1, spot: null, aviso: false, spots: [], pueblos: [], centro: null, vista: null, geo: null, cargando: true, cargandoPueblos: true };

  const raiz = document.createElement("div");
  raiz.className = "bv";
  raiz.setAttribute("role", "dialog");
  raiz.setAttribute("aria-modal", "true");
  raiz.setAttribute("aria-labelledby", "bvTitulo");
  raiz.innerHTML = `<div class="bv-caja">
      <div class="bv-cab">
        <ol class="bv-pasos"></ol>
        <button type="button" class="bv-cerrar" aria-label="${esc(t("comun.cerrar"))}">✕</button>
      </div>
      <div class="bv-cuerpo"></div>
    </div>`;
  document.body.appendChild(raiz);
  document.documentElement.classList.add("bv-abierta");
  const cuerpo = raiz.querySelector(".bv-cuerpo");
  ev("bienvenida_vista", { pagina: opc.pagina || null });

  // Sin esperar a la red: lo de este navegador ya basta para no repetirla.
  function terminar(fin) {
    window.cvBienvenida = { estado: "cerrada" };
    raiz.remove();
    document.documentElement.classList.remove("bv-abierta");
    escribirLS(claveLocal(usuario), fin);
    try { Promise.resolve(supabase.auth.updateUser({ data: { bienvenida: fin, bienvenida_en: new Date().toISOString() } })).catch(() => {}); } catch { /* queda en este navegador */ }
  }
  function saltar() {
    ev("bienvenida_saltar", { paso: S.paso });
    // Con el spot ya guardado, lo que queda (aviso y previsión) se da por visto.
    terminar(S.paso >= 3 ? "hecha" : "saltada");
  }
  raiz.querySelector(".bv-cerrar").addEventListener("click", saltar);
  raiz.addEventListener("keydown", (e) => { if (e.key === "Escape") saltar(); });

  function pintarPasos() {
    const ol = raiz.querySelector(".bv-pasos");
    ol.setAttribute("aria-label", t("bienvenida.paso_de", { n: S.paso, total: 3 }));
    ol.innerHTML = [1, 2, 3].map((n) => `<li class="${n === S.paso ? "activo" : n < S.paso ? "hecho" : ""}" aria-hidden="true"></li>`).join("");
  }

  // --- Paso 1: ¿Dónde pescas? ---------------------------------------------
  // S.vista: lo que enseña la lista con el buscador vacío ({ origen: "gps" |
  // "aprox" | "zona", centro, titulo, nota }); sin ella, «cerca» de S.centro.
  // S.geo: la última búsqueda en /geocodificar ({ q, buscando | lugar | error }).
  const idioma = () => globalThis.I18n?.idioma?.() || "es";
  // En una zona, la distancia al centro de la zona no dice nada: sin km.
  function htmlLista(lista, conKm = true) {
    return lista.map((s) => `<li><button type="button" class="bv-spot" data-slug="${esc(s.slug)}"><span class="bv-spot-nombre">${esc(s.nombre)}</span><span class="bv-spot-km">${conKm ? esc(km(s.km)) : ""}</span></button></li>`).join("");
  }
  // Tierra adentro: «La costa más cercana a <lugar>» (o «a ti»); si no, el título de siempre.
  const tituloCosta = (c, lugar, normal) => (c.lejos ? (lugar ? t("bienvenida.p1_costa_de", { lugar }) : t("bienvenida.p1_costa_ti")) : normal);
  function pintarZonas() {
    const ul = raiz.querySelector("#bvZonas");
    if (!ul) return;
    const conNz = S.spots.some((s) => s.lat < 0) || globalThis.I18n?.region?.() === "nz";
    const zonas = S.cargando ? [] : zonasConSpots(S.spots, { conNz });
    ul.innerHTML = zonas.map((z) => `<li><button type="button" class="bv-zona" data-zona="${esc(z.id)}">${esc(nombreZona(z, idioma()))}</button></li>`).join("");
    raiz.querySelector("#bvZonasBloque").hidden = !zonas.length;
  }
  function pintarResultados() {
    const q = raiz.querySelector("#bvBuscar")?.value || "";
    const caja = raiz.querySelector("#bvLista");
    const titulo = raiz.querySelector("#bvListaTitulo");
    const nota = raiz.querySelector("#bvNota");
    const geoBoton = raiz.querySelector("#bvGeo");
    if (!caja) return;
    let lista = [], tit = "", txt = "", origen = "cerca", conGeo = false, sinKm = false;
    const r = interpretarBusqueda(q, S.spots, S.pueblos, S.centro);
    if (r.tipo === "spots") {
      lista = r.lista; tit = t("bienvenida.p1_resultados"); origen = "busqueda";
    } else if (r.tipo !== "vacio") {
      const geo = S.geo?.q === q.trim() ? S.geo : null;
      const lugar = r.tipo === "lugar" ? r.lugar : geo?.lugar || null;
      if (lugar) {
        const c = cercanosA(S.spots, lugar);
        lista = c.lista; origen = "lugar";
        const nombre = r.tipo === "lugar" ? lugar.nombre : q.trim();
        tit = tituloCosta(c, nombre, t("bienvenida.p1_no_spot", { lugar: nombre }));
      } else if (S.cargando || (!S.pueblos.length && S.cargandoPueblos)) txt = t("bienvenida.p1_cargando");
      else if (geo?.buscando) txt = t("bienvenida.p1_geo_buscando", { texto: q.trim() });
      else if (geo?.error) txt = t(geo.error === "no_encontrado" ? "bienvenida.p1_geo_nada" : "bienvenida.p1_geo_error", { texto: q.trim() });
      else { txt = t("bienvenida.p1_nada"); conGeo = q.trim().length >= 3; }
    } else if (S.vista) {
      const c = cercanosA(S.spots, S.vista.centro);
      lista = c.lista; origen = S.vista.origen; tit = lista.length ? tituloCosta(c, S.vista.lugar, S.vista.titulo) : "";
      sinKm = origen === "zona" && !c.lejos;
      txt = S.cargando ? t("bienvenida.p1_cargando") : S.vista.nota || "";
    } else {
      const c = cercanosA(S.spots, S.centro);
      lista = c.lista;
      tit = lista.length ? tituloCosta(c, null, t("bienvenida.p1_cerca")) : "";
      txt = S.cargando ? t("bienvenida.p1_cargando") : lista.length ? "" : t("bienvenida.p1_sin_centro");
    }
    titulo.textContent = tit;
    nota.textContent = txt;
    titulo.hidden = !tit;
    nota.hidden = !txt;
    geoBoton.hidden = !conGeo;
    if (conGeo) geoBoton.textContent = t("bienvenida.p1_geo_boton", { texto: q.trim() });
    caja.dataset.origen = origen;
    caja.innerHTML = htmlLista(lista, !sinKm);
    pintarZonas();
  }
  async function buscarFuera() {
    const q = (raiz.querySelector("#bvBuscar")?.value || "").trim();
    if (q.length < 3 || S.geo?.q === q) return;
    if (interpretarBusqueda(q, S.spots, S.pueblos, S.centro).tipo !== "nada") return;
    S.geo = { q, buscando: true };
    pintarResultados();
    const g = await geocodificar(q);
    if (S.geo?.q !== q) return;
    S.geo = g.error ? { q, error: g.error } : { q, lugar: g };
    ev("bienvenida_buscar_lugar", { encontrado: !g.error });
    if (!g.error && g.lat < 0 && !S.spots.some((s) => s.lat < 0)) S.spots = normalizarSpots([...S.spots, ...await pedirSpotsPrevision(supabase, g)]);
    pintarResultados();
  }
  function mostrarAyuda(tipo) {
    const caja = raiz.querySelector("#bvAyuda");
    if (!caja) return;
    caja.hidden = !tipo;
    caja.innerHTML = tipo ? `<p class="bv-ayuda-titulo">${esc(t("bienvenida.p1_gps_denegado"))}</p><p>${esc(t(`bienvenida.p1_ayuda_${tipo}`))}</p><p>${esc(t("bienvenida.p1_ayuda_mientras"))}</p>` : "";
  }
  const vistaAprox = (a, nota = "") => ({ origen: "aprox", centro: a, lugar: a.nombre, nota,
    titulo: a.nombre ? t("bienvenida.p1_cerca_aprox", { lugar: a.nombre }) : t("bienvenida.p1_cerca") });
  async function usarGps(boton) {
    boton.disabled = true;
    boton.textContent = t("bienvenida.p1_gps_buscando");
    mostrarError("");
    mostrarAyuda(null);
    const t0 = Date.now();
    const g = (await permisoGps()) === "denied" ? { error: "denegado" } : await pedirGps();
    ev("bienvenida_gps", { resultado: g.error || "ok", ms: Date.now() - t0 });
    let vista = null;
    if (!g.error) {
      S.centro = { lat: g.lat, lon: g.lon };
      escribirLS(CLAVE_CENTRO, JSON.stringify({ lat: g.lat, lon: g.lon, origen: "gps" }));
      if (g.lat < 0 && !S.spots.some((s) => s.lat < 0)) S.spots = normalizarSpots([...S.spots, ...await pedirSpotsPrevision(supabase, g)]);
      vista = { origen: "gps", centro: S.centro, lugar: null, titulo: t("bienvenida.p1_cerca") };
    } else if (g.error === "denegado") {
      mostrarAyuda(tipoAyudaGps(navigator.userAgent));
    } else {
      // Sin fijar la posición a tiempo: la zona de la conexión (también tierra
      // adentro: entonces, la costa más cercana a ella).
      const a = await ubicacionAproximada();
      if (a && cercanosA(S.spots, a).lista.length) vista = vistaAprox(a, t("bienvenida.p1_gps_aprox"));
      else mostrarError(t("bienvenida.p1_gps_error"));
    }
    boton.disabled = false;
    boton.textContent = t("bienvenida.p1_gps");
    if (vista) { S.vista = vista; raiz.querySelector("#bvBuscar").value = ""; }
    pintarResultados();
    if (!vista) raiz.querySelector(g.error === "denegado" ? "#bvAyuda" : "#bvError")?.scrollIntoView?.({ block: "nearest" });
  }
  function paso1() {
    S.paso = 1;
    pintarPasos();
    cuerpo.innerHTML = `
      <div class="bv-icono" aria-hidden="true">🎣</div>
      <h2 id="bvTitulo">${esc(t("bienvenida.p1_titulo"))}</h2>
      <p class="bv-texto">${esc(t("bienvenida.p1_texto"))}</p>
      <form class="bv-form" id="bvForm" role="search">
        <label class="bv-etiqueta" for="bvBuscar">${esc(t("bienvenida.p1_buscar"))}</label>
        <input type="search" id="bvBuscar" class="bv-buscar" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="${esc(t("bienvenida.p1_buscar_ph"))}">
      </form>
      <button type="button" class="bv-boton principal" id="bvGeo" hidden></button>
      <button type="button" class="bv-boton" id="bvGps">${esc(t("bienvenida.p1_gps"))}</button>
      <div class="bv-ayuda" id="bvAyuda" role="alert" hidden></div>
      <p class="bv-error" id="bvError" role="alert" hidden></p>
      <h3 class="bv-lista-titulo" id="bvListaTitulo" hidden></h3>
      <ul class="bv-lista" id="bvLista" aria-live="polite"></ul>
      <p class="bv-nota" id="bvNota" role="status" hidden></p>
      <div class="bv-zonas-bloque" id="bvZonasBloque" hidden>
        <h3 class="bv-lista-titulo">${esc(t("bienvenida.p1_zonas"))}</h3>
        <ul class="bv-zonas" id="bvZonas"></ul>
      </div>
      ${opc.crearPropio ? `<button type="button" class="bv-enlace bv-propio" id="bvPropio">${esc(t("bienvenida.p1_propio"))}</button>` : ""}
      <div class="bv-pie"><button type="button" class="bv-enlace" id="bvAhoraNo">${esc(t("bienvenida.ahora_no"))}</button></div>`;
    raiz.querySelector("#bvBuscar").addEventListener("input", pintarResultados);
    raiz.querySelector("#bvForm").addEventListener("submit", (e) => { e.preventDefault(); buscarFuera(); });
    raiz.querySelector("#bvGeo").addEventListener("click", buscarFuera);
    raiz.querySelector("#bvAhoraNo").addEventListener("click", saltar);
    raiz.querySelector("#bvGps").addEventListener("click", (e) => usarGps(e.currentTarget));
    raiz.querySelector("#bvLista").addEventListener("click", (e) => {
      const b = e.target.closest("[data-slug]");
      if (b) elegirSpot(b.dataset.slug, raiz.querySelector("#bvLista").dataset.origen, b);
    });
    raiz.querySelector("#bvZonas").addEventListener("click", async (e) => {
      const z = ZONAS.find((x) => x.id === e.target.closest("[data-zona]")?.dataset.zona);
      if (!z) return;
      if (z.lat < 0 && !S.spots.some((s) => s.lat < 0)) S.spots = normalizarSpots([...S.spots, ...await pedirSpotsPrevision(supabase, z)]);
      S.vista = { origen: "zona", centro: { lat: z.lat, lon: z.lon }, lugar: nombreZona(z, idioma()), titulo: t("bienvenida.p1_de_zona", { zona: nombreZona(z, idioma()) }) };
      raiz.querySelector("#bvBuscar").value = "";
      mostrarError("");
      pintarResultados();
      raiz.querySelector("#bvListaTitulo")?.scrollIntoView?.({ block: "start", behavior: "smooth" });
    });
    raiz.querySelector("#bvPropio")?.addEventListener("click", () => {
      ev("bienvenida_saltar", { paso: 1, motivo: "propio" });
      terminar("saltada");
      try { opc.crearPropio(); } catch { /* la página sigue */ }
    });
    pintarResultados();
  }
  function mostrarError(texto) {
    const p = raiz.querySelector("#bvError");
    if (!p) return;
    p.textContent = texto || "";
    p.hidden = !texto;
  }
  async function elegirSpot(slug, origen, boton) {
    const s = S.spots.find((x) => x.slug === slug);
    if (!s || S.guardando) return;
    S.guardando = true;
    mostrarError("");
    raiz.querySelectorAll(".bv-spot").forEach((b) => { b.disabled = true; });
    boton?.classList.add("elegido");
    let fila = null;
    try {
      const { data, error } = await supabase.from("spots_favoritos").insert({ user_id: usuario.id, spot_slug: s.slug }).select().single();
      // Ya era favorito (índice único spots_favoritos_unico_fijo): vale igual.
      if (error && error.code !== "23505") throw error;
      fila = data || { user_id: usuario.id, spot_slug: s.slug };
    } catch (e) {
      S.guardando = false;
      raiz.querySelectorAll(".bv-spot").forEach((b) => { b.disabled = false; });
      boton?.classList.remove("elegido");
      mostrarError(t("bienvenida.error_guardar"));
      return;
    }
    S.guardando = false;
    S.spot = s;
    const centro = S.centro;
    ev("bienvenida_spot", { slug: s.slug, origen: origen || null, km: centro ? Math.round(distanciaKm(centro, s) * 10) / 10 : null });
    ev("marcar_favorito", { slug: s.slug, origen: "bienvenida" });
    try { opc.favoritoGuardado?.(fila); } catch { /* la página lo verá al recargar */ }
    paso2();
  }

  // --- Paso 2: el aviso de mar bueno ---------------------------------------
  function paso2() {
    S.paso = 2;
    pintarPasos();
    const nombre = S.spot.nombre;
    cuerpo.innerHTML = `
      <div class="bv-icono" aria-hidden="true">🔔</div>
      <h2 id="bvTitulo">${esc(t("bienvenida.p2_titulo"))}</h2>
      <p class="bv-guardado">${esc(t("bienvenida.p2_guardado", { spot: nombre }))}</p>
      <p class="bv-texto">${esc(t("bienvenida.p2_texto", { spot: nombre }))}</p>
      <p class="bv-nota">${esc(t("bienvenida.p2_cambiar"))}</p>
      <p class="bv-error" id="bvError" role="alert" hidden></p>
      <div class="bv-acciones">
        <button type="button" class="bv-boton principal" id="bvAvisoSi">${esc(t("bienvenida.p2_si"))}</button>
        <button type="button" class="bv-boton" id="bvAvisoNo">${esc(t("bienvenida.ahora_no"))}</button>
      </div>`;
    raiz.querySelector("#bvAvisoSi").addEventListener("click", async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      mostrarError("");
      try {
        const { error } = await supabase.rpc("fijar_aviso_mar_bueno", { p_activo: true });
        if (error) throw error;
      } catch {
        b.disabled = false;
        mostrarError(t("susc.mar_error"));
        return;
      }
      S.aviso = true;
      ev("bienvenida_aviso", { slug: S.spot.slug });
      ev("aviso_mar_bueno_si", { origen: "bienvenida" });
      paso3();
    });
    raiz.querySelector("#bvAvisoNo").addEventListener("click", () => {
      ev("bienvenida_saltar", { paso: 2 });
      paso3();
    });
    raiz.querySelector("#bvAvisoSi").focus();
  }

  // --- Paso 3: su previsión --------------------------------------------------
  function paso3() {
    S.paso = 3;
    pintarPasos();
    const nombre = S.spot.nombre;
    cuerpo.innerHTML = `
      <div class="bv-icono" aria-hidden="true">🌊</div>
      <h2 id="bvTitulo">${esc(t("bienvenida.p3_titulo"))}</h2>
      <ul class="bv-resumen">
        <li>${esc(t("bienvenida.p3_favorito", { spot: nombre }))}</li>
        <li>${esc(t(S.aviso ? "bienvenida.p3_aviso_si" : "bienvenida.p3_aviso_no"))}</li>
      </ul>
      <p class="bv-texto">${esc(t("bienvenida.p3_texto"))}</p>
      <div class="bv-acciones">
        <button type="button" class="bv-boton principal" id="bvVer">${esc(t("bienvenida.p3_ver", { spot: nombre }))}</button>
      </div>`;
    const ver = raiz.querySelector("#bvVer");
    ver.addEventListener("click", async () => {
      const s = S.spot;
      terminar("hecha");
      let ok = false;
      try { ok = opc.abrirSpot ? (await opc.abrirSpot(s.slug, s)) !== false : false; } catch { ok = false; }
      if (!ok) window.location.assign(enlaceSpotMapa(s));
    });
    ver.focus();
  }

  paso1();
  raiz.querySelector("#bvBuscar")?.focus({ preventScroll: true });
  // Datos del paso 1 sin bloquear la pantalla.
  (async () => {
    try { S.centro = (await opc.centro?.()) || null; } catch { S.centro = null; }
    if (!S.centro) S.centro = await centroGuardado(supabase, usuario);
    let spots = [];
    try { spots = opc.spots ? await opc.spots() : []; } catch { spots = []; }
    if (!spots?.length) spots = await pedirSpotsPrevision(supabase, S.centro);
    else if (S.centro && S.centro.lat < 0 && !spots.some((s) => s.lat < 0)) spots = [...spots, ...await pedirSpotsPrevision(supabase, S.centro)];
    S.spots = normalizarSpots(spots);
    // Sin base ni centro: la zona de la conexión (en la costa o tierra adentro).
    if (!S.centro && !S.vista) {
      const a = await ubicacionAproximada();
      if (a && cercanosA(S.spots, a).lista.length) S.vista = vistaAprox(a);
    }
    S.cargando = false;
    if (S.paso === 1) pintarResultados();
  })();
  (async () => {
    S.pueblos = await pedirPueblos();
    S.cargandoPueblos = false;
    if (S.paso === 1) pintarResultados();
  })();
}
