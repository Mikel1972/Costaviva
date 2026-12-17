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

import { buscarLugares, distanciaKm } from "./tabla.js";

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

function pedirGps() {
  return new Promise((ok) => {
    if (!navigator.geolocation) { ok(null); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => ok(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60e3 }
    );
  });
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
  const S = { paso: 1, spot: null, aviso: false, spots: [], centro: null, cargando: true };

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
  function htmlLista(lista) {
    return lista.map((s) => `<li><button type="button" class="bv-spot" data-slug="${esc(s.slug)}"><span class="bv-spot-nombre">${esc(s.nombre)}</span><span class="bv-spot-km">${esc(km(s.km))}</span></button></li>`).join("");
  }
  function pintarResultados() {
    const q = raiz.querySelector("#bvBuscar")?.value || "";
    const caja = raiz.querySelector("#bvLista");
    const titulo = raiz.querySelector("#bvListaTitulo");
    const nota = raiz.querySelector("#bvNota");
    if (!caja) return;
    let lista;
    if (q.trim().length >= 2) {
      lista = buscarSpots(q, S.spots, S.centro);
      titulo.textContent = t("bienvenida.p1_resultados");
      nota.textContent = lista.length ? "" : t("bienvenida.p1_nada");
      caja.dataset.origen = "busqueda";
    } else {
      lista = spotsCercanos(S.spots, S.centro);
      titulo.textContent = lista.length ? t("bienvenida.p1_cerca") : "";
      nota.textContent = S.cargando ? t("bienvenida.p1_cargando") : lista.length ? "" : t("bienvenida.p1_sin_centro");
      caja.dataset.origen = "cerca";
    }
    titulo.hidden = !titulo.textContent;
    nota.hidden = !nota.textContent;
    caja.innerHTML = htmlLista(lista);
  }
  function paso1() {
    S.paso = 1;
    pintarPasos();
    cuerpo.innerHTML = `
      <div class="bv-icono" aria-hidden="true">🎣</div>
      <h2 id="bvTitulo">${esc(t("bienvenida.p1_titulo"))}</h2>
      <p class="bv-texto">${esc(t("bienvenida.p1_texto"))}</p>
      <label class="bv-etiqueta" for="bvBuscar">${esc(t("bienvenida.p1_buscar"))}</label>
      <input type="search" id="bvBuscar" class="bv-buscar" autocomplete="off" spellcheck="false" placeholder="${esc(t("bienvenida.p1_buscar_ph"))}">
      <button type="button" class="bv-boton" id="bvGps">${esc(t("bienvenida.p1_gps"))}</button>
      <h3 class="bv-lista-titulo" id="bvListaTitulo" hidden></h3>
      <ul class="bv-lista" id="bvLista" aria-live="polite"></ul>
      <p class="bv-nota" id="bvNota" role="status" hidden></p>
      <p class="bv-error" id="bvError" role="alert" hidden></p>
      <div class="bv-pie"><button type="button" class="bv-enlace" id="bvAhoraNo">${esc(t("bienvenida.ahora_no"))}</button></div>`;
    raiz.querySelector("#bvBuscar").addEventListener("input", pintarResultados);
    raiz.querySelector("#bvAhoraNo").addEventListener("click", saltar);
    raiz.querySelector("#bvGps").addEventListener("click", async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      const g = await pedirGps();
      b.disabled = false;
      if (!g) { mostrarError(t("bienvenida.p1_gps_error")); return; }
      S.centro = g;
      escribirLS(CLAVE_CENTRO, JSON.stringify({ lat: g.lat, lon: g.lon, origen: "gps" }));
      if (g.lat < 0 && !S.spots.some((s) => s.lat < 0)) S.spots = normalizarSpots([...S.spots, ...await pedirSpotsPrevision(supabase, g)]);
      raiz.querySelector("#bvBuscar").value = "";
      pintarResultados();
    });
    raiz.querySelector("#bvLista").addEventListener("click", (e) => {
      const b = e.target.closest("[data-slug]");
      if (b) elegirSpot(b.dataset.slug, raiz.querySelector("#bvLista").dataset.origen, b);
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
    S.cargando = false;
    if (S.paso === 1) pintarResultados();
  })();
}
