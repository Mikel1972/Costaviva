// assets/js/hoy-zona.js — «Hoy en tu zona» de /empieza (2026-12-19).
// Los reels dicen «para más datos reales de tu zona, entra en costaviva.org»
// y los nuevos aterrizan en /empieza: 24-25 visitas al día, 2-3 llegan al
// alta. Antes de pedir la cuenta, la página enseña el mar de hoy de un spot:
// ola (orilla y mar abierto), viento, próximas mareas y estado del mar.
//
// Sin llamadas nuevas a nadie: la previsión precalculada de /prevision (la
// misma de las fichas y las mareas públicas, caché en el edge) y, si no hay
// zona guardada, /ubicacion-aproximada (request.cf de Cloudflare, sin pedir
// permiso ni guardar nada). Sin IA. Si algo falla, la tarjeta se esconde y
// la llamada al alta sigue ahí.
//
// Spot (2026-12-19, Mikel en Bilbao veía «Hoy en Donostia»: nunca fingir
// que el spot por defecto es el suyo): 1) lo guardado en cv-tabla-centro
// (la zona de la página 3D, o lo que eligió aquí en el desplegable o con
// «📍 Usar mi ubicación»); 2) el más cercano a la ubicación aproximada, si
// está a menos de MAX_KM_IP; 3) el de su comunidad (cf.region, SPOT_REGION):
// «¿Estás cerca de Getxo?»; 4) la ubicación lejos de todo: el más cercano
// como sugerencia; 5) nada: «Elige tu zona» con los datos del de por defecto
// rotulados con su nombre. El GPS solo al pulsar el botón. Lógica pura
// arriba: test/hoy-zona.test.js.
import { horaLocalISO, fechaLocalISO, zonaDeSpot } from "./regiones.js";

export const CLAVE_CENTRO = "cv-tabla-centro";
export const MAX_KM_IP = 150;
// Datos más viejos que esto no se enseñan como «hoy».
export const MAX_EDAD_H = 6;
export const POR_DEFECTO = { es: "donostia", pt: "cascais", nz: "nz-half-moon-bay" };

const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

export function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const valido = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);

export function masCercano(spots, punto) {
  if (!valido(punto)) return null;
  let mejor = null;
  for (const s of spots) {
    if (!valido(s)) continue;
    const km = distanciaKm(punto, s);
    if (!mejor || km < mejor.km) mejor = { spot: s, km };
  }
  return mejor;
}

// {lat, lon} de lo guardado en cv-tabla-centro (JSON), o null.
export function leerCentro(texto) {
  try {
    const g = JSON.parse(texto || "null");
    return valido(g) ? { lat: g.lat, lon: g.lon } : null;
  } catch {
    return null;
  }
}

// Qué /prevision pedir: Nueva Zelanda (?region=nz) o España y Portugal.
export function regionDe({ centro = null, ip = null, deNz = false } = {}) {
  if (valido(centro)) return centro.lat < 0 ? "nz" : "es";
  if (deNz) return "nz";
  if (valido(ip) && ip.lat < -30 && ip.lon > 160) return "nz";
  return "es";
}

// Spot representativo de la comunidad o distrito que da Cloudflare
// (request.cf.region, en inglés; también el nombre local por si acaso).
const SPOT_REGION = {
  "basque country": "getxo", "pais vasco": "getxo", "euskadi": "getxo",
  "cantabria": "santander",
  "asturias": "ribadesella", "principality of asturias": "ribadesella",
  "galicia": "acoruna",
  "catalonia": "blanes", "cataluna": "blanes", "catalunya": "blanes",
  "valencia": "valencia", "valencian community": "valencia", "comunidad valenciana": "valencia",
  "murcia": "cartagena", "region of murcia": "cartagena",
  "andalusia": "malaga", "andalucia": "malaga",
  "balearic islands": "palma", "illes balears": "palma", "islas baleares": "palma",
  "canary islands": "laspalmas", "canarias": "laspalmas",
  "lisbon": "cascais", "lisboa": "cascais", "porto": "matosinhos", "faro": "faro", "setubal": "sines",
};
const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
export const spotDeRegion = (region) => SPOT_REGION[sinTildes(region)] || null;

// Cómo titular la tarjeta según de dónde salió el spot.
export function modoTitulo(origen) {
  if (origen === "zona" || origen === "ubicacion" || origen === "gps") return "hoy";
  if (origen === "region" || origen === "sugerencia") return "cerca";
  return "elige";
}

// { slug, origen, km? } o null si no hay spots. origen: "zona" | "ubicacion"
// | "region" | "sugerencia" | "elige".
export function elegirSpot(spots, { centro = null, ip = null, idioma = "es", region = "es" } = {}) {
  const lista = (spots || []).filter((s) => s && !s.error && s.slug);
  if (!lista.length) return null;
  const zona = masCercano(lista, centro);
  if (zona) return { slug: zona.spot.slug, origen: "zona" };
  const cerca = masCercano(lista, ip);
  if (cerca && cerca.km <= MAX_KM_IP) return { slug: cerca.spot.slug, origen: "ubicacion" };
  const porRegion = spotDeRegion(ip?.region);
  if (porRegion && lista.some((x) => x.slug === porRegion)) return { slug: porRegion, origen: "region" };
  if (cerca) return { slug: cerca.spot.slug, origen: "sugerencia", km: Math.round(cerca.km) };
  const defecto = region === "nz" ? POR_DEFECTO.nz : POR_DEFECTO[idioma] || POR_DEFECTO.es;
  const s = lista.find((x) => x.slug === defecto) || lista[0];
  return { slug: s.slug, origen: "elige" };
}

// El spot más cercano a la posición del GPS, sin límite de distancia;
// `lejos` si pasa de MAX_KM_IP (la tarjeta lo dice).
export function elegirPorGps(spots, punto) {
  const m = masCercano((spots || []).filter((s) => s && !s.error && s.slug), punto);
  if (!m) return null;
  return { slug: m.spot.slug, origen: "gps", km: Math.round(m.km), lejos: m.km > MAX_KM_IP };
}

// Lo que se guarda en cv-tabla-centro al elegir: el spot, nunca la posición
// del GPS (la app abre la tabla ahí después del alta).
export const centroDeSpot = (s) => JSON.stringify({ lat: s.lat, lon: s.lon, origen: "empieza" });

// El bloque de 3 h más cercano a la hora local del spot (como la app), si
// está a 3 h o menos.
export function bloqueAhora(spot, ahora = new Date()) {
  const zona = zonaDeSpot(spot);
  const ahoraMs = Date.parse(`${horaLocalISO(zona, ahora)}:00:00Z`);
  let mejor = null, dif = Infinity;
  for (const b of spot?.bloques || []) {
    const ms = Date.parse(`${String(b?.horaISO || "").slice(0, 16)}:00Z`);
    if (!Number.isFinite(ms)) continue;
    const d = Math.abs(ms - ahoraMs);
    if (d < dif) { mejor = b; dif = d; }
  }
  return dif <= 3 * 3600e3 ? mejor : null;
}

function grados(texto) {
  const t = String(texto || "");
  const m = t.match(/(\d+(\.\d+)?)°/);
  if (m) return parseFloat(m[1]);
  const i = RUMBOS.indexOf(t.trim().split(" ")[0].toUpperCase());
  return i < 0 ? 0 : i * 22.5;
}

// Índice de mar: la fórmula de indiceMar() de index.html (ola, viento y
// ángulo entre ambos; más alto = más movido) y sus niveles (nivel-indice.js).
export function estadoMar(b) {
  if (!b || !Array.isArray(b.altura) || b.viento == null) return null;
  const altura = Math.min((b.altura[0] + b.altura[1]) / 2 / 1.2, 1);
  const viento = Math.min(b.viento / 30, 1);
  const dif = (((grados(b.dirOla) - grados(b.dirViento) + 540) % 360) - 180) * (Math.PI / 180);
  const v = Math.round(Math.min(100, altura * 40 + viento * 35 + ((1 - Math.cos(dif)) / 2) * 25));
  return { valor: v, nivel: v < 34 ? "tranquilo" : v < 67 ? "moderado" : "agitado" };
}

// "AAAA-MM-DDTHH:MM" local de `fecha` en `zona`.
function minutoLocalISO(zona, fecha) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(fecha).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
const masUnDia = (dia) => new Date(Date.parse(`${dia}T12:00:00Z`) + 86400e3).toISOString().slice(0, 10);

// Las dos próximas mareas DESPUÉS de ahora (2026-12-19: a las 11:52 salía
// «Pleamar 11:37»: la previsión precalculada es de antes y sus `proximas`
// ya habían pasado). Las horas son locales del spot; `manana` era respecto
// al día en que se calculó, se recalcula respecto a hoy.
export function proximasMareas(spot, ahora = new Date()) {
  const zona = zonaDeSpot(spot);
  const calc = Date.parse(spot?.actualizado || "");
  const base = fechaLocalISO(zona, Number.isFinite(calc) ? new Date(calc) : ahora);
  const hoy = fechaLocalISO(zona, ahora);
  const ya = minutoLocalISO(zona, ahora);
  const lista = spot?.marea?.hoyManana?.length ? spot.marea.hoyManana : spot?.marea?.proximas || [];
  return lista
    .map((e) => ({ e, dia: e.manana ? masUnDia(base) : base }))
    .filter(({ e, dia }) => /^\d\d:\d\d$/.test(String(e?.hora || "")) && `${dia}T${e.hora}` > ya)
    .sort((a, b) => `${a.dia}T${a.e.hora}`.localeCompare(`${b.dia}T${b.e.hora}`))
    .slice(0, 2)
    .map(({ e, dia }) => ({ tipo: e.tipo, hora: e.hora, manana: dia !== hoy }));
}

// Lo que pinta la tarjeta, o null si el spot no trae datos de hoy.
export function resumenHoy(spot, ahora = new Date()) {
  if (!spot || spot.error) return null;
  const edad = (+ahora - Date.parse(spot.actualizado || "")) / 3600e3;
  if (!(edad <= MAX_EDAD_H)) return null;
  const b = bloqueAhora(spot, ahora);
  const proximas = proximasMareas(spot, ahora);
  if (!b && !proximas.length) return null;
  const abierto = Array.isArray(b?.alturaMarAbierto) ? b.alturaMarAbierto : null;
  const orilla = Array.isArray(b?.altura) ? b.altura : null;
  const distintos = orilla && abierto && (orilla[0] !== abierto[0] || orilla[1] !== abierto[1]);
  // Fuera de calibración (coef-costa.js, 2026-12-19): sin orilla pequeña que
  // tranquilice; el mar abierto y el aviso.
  const noFiable = b?.orillaFiable === false;
  const r = {
    hora: b?.horaISO ? b.horaISO.slice(11, 16) : null,
    orilla: distintos && !noFiable ? orilla : null,
    abierto: abierto || orilla,
    viento: b?.viento ?? null,
    dirViento: b?.dirViento || null,
    mareas: proximas,
    estado: estadoMar(b),
  };
  if (noFiable) r.orillaNoFiable = true;
  return r;
}

// ---------------------------------------------------------------------------
// Página (empieza.html)
// ---------------------------------------------------------------------------
const leerLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const escribirLS = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

async function pedirJson(url, ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

const mayuscula = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function pintar(raiz, spot, I18n, aviso, origen) {
  const r = resumenHoy(spot);
  const $ = (id) => raiz.querySelector(`#${id}`);
  if (!r) return false;
  const t = (k, v) => I18n.t(k, v);
  const modo = modoTitulo(origen);
  raiz.dataset.origen = origen;
  raiz.dataset.modo = modo;
  $("hoyTitulo").textContent = modo === "hoy" ? t("empieza.hoy.titulo_spot", { spot: spot.nombre })
    : modo === "cerca" ? t("empieza.hoy.cerca", { spot: spot.nombre }) : t("empieza.hoy.elige");
  // Sin «Hoy en…» en el título, el nombre del spot rotula los datos.
  const para = r.hora ? t("empieza.hoy.para", { hora: r.hora }) : "";
  $("hoyPara").textContent = modo === "elige" ? [spot.nombre, para].filter(Boolean).join(" · ") : para;
  const ola = [];
  if (r.orilla) ola.push(t("empieza.hoy.orilla", { v: I18n.rangoMetros(r.orilla[0], r.orilla[1]) }));
  if (r.abierto) ola.push(t("empieza.hoy.abierto", { v: I18n.rangoMetros(r.abierto[0], r.abierto[1]) }));
  if (r.orillaNoFiable) ola.push(t("empieza.hoy.orilla_no_fiable"));
  $("hoyOla").textContent = ola.join(" · ") || "—";
  $("hoyViento").textContent = r.viento != null ? I18n.viento(r.viento, r.dirViento) : "—";
  $("hoyMarea").textContent = r.mareas.map((e) =>
    `${mayuscula(t(`mapa.marea.${e.tipo}`))} ${e.manana ? t("empieza.hoy.manana") + " " : ""}${e.hora}`).join(" · ") || "—";
  const est = $("hoyEstado");
  est.textContent = r.estado ? t(`mapa.leyenda.${r.estado.nivel}`) : "—";
  est.dataset.nivel = r.estado?.nivel || "";
  $("hoyFuente").textContent = [t("empieza.hoy.fuente"), aviso].filter(Boolean).join(" ");
  $("hoyCambiarTxt").textContent = t(modo === "hoy" ? "empieza.hoy.cambiar" : "empieza.hoy.tu_spot");
  for (const dd of raiz.querySelectorAll(".esqueleto")) dd.classList.remove("esqueleto");
  raiz.removeAttribute("aria-busy");
  return true;
}

function posicionGps() {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => ok(null),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    );
  });
}

export async function iniciar({ raiz = document.getElementById("hoyZona"), I18n = globalThis.I18n, deNz = false } = {}) {
  if (!raiz || !I18n) return;
  const ocultar = () => { raiz.hidden = true; for (const el of document.querySelectorAll("[data-con-datos]")) el.hidden = true; };
  try {
    const idioma = I18n.idioma();
    const centro = leerCentro(leerLS(CLAVE_CENTRO));
    // 3 s: en el navegador de Instagram con datos móviles 1,5 s se quedaba corto.
    const ip = centro ? null : await pedirJson("/ubicacion-aproximada", 3000);
    const cargar = async (region) => {
      const datos = await pedirJson(region === "nz" ? "/prevision?region=nz" : "/prevision", 8000);
      const spots = (datos?.spots || []).filter((s) => !s.error && resumenHoy(s));
      return { region, spots, porSlug: new Map(spots.map((s) => [s.slug, s])), aviso: region === "nz" ? datos?.atribuciones?.avisoMarea || "" : "" };
    };
    let D = await cargar(regionDe({ centro, ip, deNz }));
    const elegido = elegirSpot(D.spots, { centro, ip, idioma, region: D.region });
    if (!elegido || !pintar(raiz, D.porSlug.get(elegido.slug), I18n, D.aviso, elegido.origen)) return ocultar();
    const sel = raiz.querySelector("#hoySpot");
    const nota = raiz.querySelector("#hoyGpsNota");
    const rellenar = (actual) => {
      sel.length = 0;
      const orden = [...D.spots].sort((a, b) => a.nombre.localeCompare(b.nombre, I18n.locale()));
      for (const s of orden) sel.add(new Option(s.nombre, s.slug, false, s.slug === actual));
    };
    rellenar(elegido.slug);
    sel.addEventListener("change", () => {
      const s = D.porSlug.get(sel.value);
      nota.textContent = "";
      if (s && pintar(raiz, s, I18n, D.aviso, "zona")) escribirLS(CLAVE_CENTRO, centroDeSpot(s));
    });
    const boton = raiz.querySelector("#hoyGps");
    boton.addEventListener("click", async () => {
      boton.disabled = true;
      nota.textContent = I18n.t("empieza.hoy.gps_buscando");
      const p = await posicionGps();
      try {
        if (!p) { nota.textContent = I18n.t("empieza.hoy.gps_error"); return; }
        const reg = regionDe({ ip: p });
        if (reg !== D.region) { const otro = await cargar(reg); if (otro.spots.length) { D = otro; rellenar(null); } }
        const g = elegirPorGps(D.spots, p);
        const s = g && D.porSlug.get(g.slug);
        if (!s || !pintar(raiz, s, I18n, D.aviso, "gps")) { nota.textContent = I18n.t("empieza.hoy.gps_error"); return; }
        sel.value = s.slug;
        escribirLS(CLAVE_CENTRO, centroDeSpot(s));
        nota.textContent = g.lejos ? I18n.t("empieza.hoy.gps_lejos", { spot: s.nombre, d: I18n.distancia(g.km, 0) }) : "";
      } finally {
        boton.disabled = false;
      }
    });
    raiz.querySelector("#hoyCambiar").hidden = false;
  } catch {
    ocultar();
  }
}
