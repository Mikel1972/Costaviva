// assets/js/hoy-zona.js — «Hoy en tu zona» de /empieza (2026-12-19).
// Los reels dicen «para más datos reales de tu zona, entra en costaviva.org»
// y los nuevos aterrizan en /empieza: 24-25 visitas al día, 2-3 llegan al
// alta. Antes de pedir la cuenta, la página enseña el mar de hoy de un spot:
// ola (orilla y mar abierto), viento, próximas mareas y estado del mar.
//
// Sin llamadas nuevas a nadie: la previsión precalculada de /prevision (la
// misma de las fichas y las mareas públicas, caché en el edge). Sin IA. Si
// algo falla, la tarjeta se esconde y la llamada al alta sigue ahí.
//
// Spot (2026-12-19): nada de adivinar por la IP. Mikel, en Bilbao con el
// Wi-Fi de casa, vio «¿Estás cerca de Alboraia?»: la IP de su operadora sale
// en Valencia (en España la geolocalización por IP no vale ni con Wi-Fi).
// 1) lo guardado en cv-tabla-centro (la zona de la página 3D, o lo que
// eligió aquí en el desplegable o con «📍 Usar mi ubicación»): «Hoy en X»;
// 2) si no, «¿Dónde pescas?» con el GPS (solo al pulsar) y el desplegable,
// sin datos de ningún spot hasta que elige. Lógica pura arriba:
// test/hoy-zona.test.js.
import { horaLocalISO, fechaLocalISO, zonaDeSpot } from "./regiones.js";
import "./nivel-indice.js";
import "./indice-mar.js";

export const CLAVE_CENTRO = "cv-tabla-centro";
// Con el GPS, si el spot más cercano está más lejos, la tarjeta lo dice.
export const MAX_KM_GPS = 150;
// Datos más viejos que esto no se enseñan como «hoy».
export const MAX_EDAD_H = 6;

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
// El GPS o la zona guardada mandan; si no, la campaña o la zona horaria (deNz).
export function regionDe({ centro = null, deNz = false } = {}) {
  if (valido(centro)) return centro.lat < 0 ? "nz" : "es";
  return deNz ? "nz" : "es";
}

// Cómo titular la tarjeta: «Hoy en X» con un spot elegido; si no, «elige».
export const modoTitulo = (origen) => (origen === "zona" || origen === "gps" ? "hoy" : "elige");

// { slug, origen: "zona" } con lo guardado en cv-tabla-centro, o null:
// entonces «¿Dónde pescas?» (nunca un spot adivinado).
export function elegirSpot(spots, { centro = null } = {}) {
  const zona = masCercano((spots || []).filter((s) => s && !s.error && s.slug), centro);
  return zona ? { slug: zona.spot.slug, origen: "zona" } : null;
}

// El spot más cercano a la posición del GPS, sin límite de distancia;
// `lejos` si pasa de MAX_KM_GPS (la tarjeta lo dice).
export function elegirPorGps(spots, punto) {
  const m = masCercano((spots || []).filter((s) => s && !s.error && s.slug), punto);
  if (!m) return null;
  return { slug: m.spot.slug, origen: "gps", km: Math.round(m.km), lejos: m.km > MAX_KM_GPS };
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

// Índice de mar del bloque (assets/js/indice-mar.js, el mismo del mapa; 0 =
// no salgas, 100 = perfecta) y su nivel (nivel-indice.js: bueno, medio, malo
// o nosalgas). `palabra`: la clave de assets/i18n (perfecta, con ojo...).
export function estadoMar(b) {
  if (!b || !Array.isArray(b.altura) || b.viento == null) return null;
  const v = globalThis.IndiceMar.desdeBloque(b);
  if (v === null) return null;
  const nivel = globalThis.NivelIndice.nivelMar(v);
  return { valor: v, nivel, palabra: globalThis.NivelIndice.PALABRA_MAR[nivel] };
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
  // tranquilice; el mar abierto y el aviso. Con techo (2026-12-23), la
  // estimación de la orilla, dicha como estimación (orillaTecho).
  const noFiable = b?.orillaFiable === false;
  const techo = noFiable && b?.orillaTecho === true && distintos;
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
  if (techo) {
    // Mar abierto × coefTecho (el centro sin redondear), o el centro de la orilla.
    const v = Number.isFinite(b.coefTecho) ? ((abierto[0] + abierto[1]) / 2) * b.coefTecho : (orilla[0] + orilla[1]) / 2;
    r.orillaTecho = Math.round(v * 10) / 10;
  }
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
  raiz.dataset.origen = origen;
  raiz.dataset.modo = "hoy";
  raiz.querySelector("dl").hidden = false;
  $("hoyTitulo").textContent = t("empieza.hoy.titulo_spot", { spot: spot.nombre });
  $("hoyPara").textContent = r.hora ? t("empieza.hoy.para", { hora: r.hora }) : "";
  const ola = [];
  if (r.orilla) ola.push(t("empieza.hoy.orilla", { v: I18n.rangoMetros(r.orilla[0], r.orilla[1]) }));
  if (r.orillaTecho) ola.push(t("empieza.hoy.orilla_techo", { v: I18n.metros(r.orillaTecho, 1) }));
  if (r.abierto) ola.push(t("empieza.hoy.abierto", { v: I18n.rangoMetros(r.abierto[0], r.abierto[1]) }));
  if (r.orillaNoFiable && !r.orillaTecho) ola.push(t("empieza.hoy.orilla_no_fiable"));
  $("hoyOla").textContent = ola.join(" · ") || "—";
  $("hoyViento").textContent = r.viento != null ? I18n.viento(r.viento, r.dirViento) : "—";
  $("hoyMarea").textContent = r.mareas.map((e) =>
    `${mayuscula(t(`mapa.marea.${e.tipo}`))} ${e.manana ? t("empieza.hoy.manana") + " " : ""}${e.hora}`).join(" · ") || "—";
  const est = $("hoyEstado");
  est.textContent = r.estado ? `${r.estado.valor} · ${t(r.estado.palabra)}` : "—";
  est.dataset.nivel = r.estado?.nivel || "";
  $("hoyFuente").textContent = [t("empieza.hoy.fuente"), aviso].filter(Boolean).join(" ");
  $("hoyCambiarTxt").textContent = t("empieza.hoy.cambiar");
  for (const dd of raiz.querySelectorAll(".esqueleto")) dd.classList.remove("esqueleto");
  raiz.removeAttribute("aria-busy");
  return true;
}

// Sin spot elegido: «¿Dónde pescas?», el GPS y el desplegable; ningún dato.
function pintarElige(raiz, I18n) {
  const $ = (id) => raiz.querySelector(`#${id}`);
  raiz.dataset.origen = "elige";
  raiz.dataset.modo = "elige";
  raiz.querySelector("dl").hidden = true;
  $("hoyTitulo").textContent = I18n.t("empieza.hoy.donde");
  $("hoyPara").textContent = I18n.t("empieza.hoy.elige_texto");
  $("hoyCambiarTxt").textContent = I18n.t("empieza.hoy.tu_spot");
  $("hoyFuente").textContent = "";
  $("hoyCambiar").hidden = false;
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
  const ocultar = () => { raiz.hidden = true; };
  try {
    const centro = leerCentro(leerLS(CLAVE_CENTRO));
    const sel = raiz.querySelector("#hoySpot");
    const nota = raiz.querySelector("#hoyGpsNota");
    const boton = raiz.querySelector("#hoyGps");
    // Sin spot elegido, «¿Dónde pescas?» ya, sin esperar a la previsión.
    if (!centro) { pintarElige(raiz, I18n); sel.disabled = true; boton.disabled = true; }
    const cargar = async (region) => {
      const datos = await pedirJson(region === "nz" ? "/prevision?region=nz" : "/prevision", 8000);
      const spots = (datos?.spots || []).filter((s) => !s.error && resumenHoy(s));
      return { region, spots, porSlug: new Map(spots.map((s) => [s.slug, s])), aviso: region === "nz" ? datos?.atribuciones?.avisoMarea || "" : "" };
    };
    let D = await cargar(regionDe({ centro, deNz }));
    if (!D.spots.length) return ocultar();
    const elegido = elegirSpot(D.spots, { centro });
    if (elegido) { if (!pintar(raiz, D.porSlug.get(elegido.slug), I18n, D.aviso, elegido.origen)) return ocultar(); }
    else raiz.removeAttribute("aria-busy");
    const rellenar = (actual) => {
      sel.length = 0;
      if (!actual) sel.add(new Option(I18n.t("empieza.hoy.elige"), "", true, true));
      const orden = [...D.spots].sort((a, b) => a.nombre.localeCompare(b.nombre, I18n.locale()));
      for (const s of orden) sel.add(new Option(s.nombre, s.slug, false, s.slug === actual));
      if (!actual) sel.options[0].disabled = true;
    };
    rellenar(elegido?.slug || null);
    sel.disabled = false;
    boton.disabled = false;
    sel.addEventListener("change", () => {
      const s = D.porSlug.get(sel.value);
      nota.textContent = "";
      if (s && pintar(raiz, s, I18n, D.aviso, "zona")) {
        escribirLS(CLAVE_CENTRO, centroDeSpot(s));
        if (sel.options[0]?.value === "") sel.remove(0);
      }
    });
    boton.addEventListener("click", async () => {
      boton.disabled = true;
      nota.textContent = I18n.t("empieza.hoy.gps_buscando");
      const p = await posicionGps();
      try {
        if (!p) { nota.textContent = I18n.t("empieza.hoy.gps_error"); return; }
        const reg = regionDe({ centro: p });
        if (reg !== D.region) { const otro = await cargar(reg); if (otro.spots.length) { D = otro; rellenar(null); } }
        const g = elegirPorGps(D.spots, p);
        const s = g && D.porSlug.get(g.slug);
        if (!s || !pintar(raiz, s, I18n, D.aviso, "gps")) { nota.textContent = I18n.t("empieza.hoy.gps_error"); return; }
        if (sel.options[0]?.value === "") sel.remove(0);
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
