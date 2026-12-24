// assets/js/comunidad.js — la página /comunidad (2026-12-23, CLAUDE.md
// «Comunidad»). Diseño de Mikel:
//   - Un recuadro de color por especie (las de especies.json del país de tu
//     región) con «+N en el último mes» (comunidad_contadores).
//   - Dentro de cada especie, tres pestañas: 📸 Capturas (fotos), ❓ Preguntas
//     (con respuestas) y 🪱 Cebos y consejos.
//   - «📸 Publicar una captura» elige una captura del DIARIO y la publica
//     (comunidad-publicar.js): no hay otro formulario de captura.
//   - Todo entra pendiente: lo tuyo lo ves con «⏳ Pendiente de revisión»;
//     lo de los demás, solo aprobado. Botón «Denunciar» en lo ajeno y
//     «Retirar» en lo tuyo.
// Para cualquier usuario con sesión (prueba, gratis o de pago): sin
// comprobación de suscripción, a propósito. Sin sesión, al login (como el
// diario y los grupos: la comunidad no es pública).
// Sin on*= (CSP). Textos comunidad.* en assets/i18n. Todo lo escrito por
// otros, escapado.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-publica.js";
import { especiesRejilla, tonoEspecie, textoMas, nombreDeZona, PESTANAS, MAX_TEXTO, VERSION_CONDICIONES, chipsZonas, zonaCercana } from "./comunidad-logica.js";
import { leerCentro, CLAVE_CENTRO } from "./hoy-zona.js";
import { contadoresComunidad, pintarGlobo } from "./comunidad-globo.js";
import { cargarEspecies, elegirCaptura, publicarCaptura, cerrarVentana, mostrarAviso, leerConsentimiento, pedirConsentimiento, RUTA_CONDICIONES } from "./comunidad-publicar.js";

const I18n = window.I18n;
const t = (k, v) => I18n.t(k, v);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (id) => document.getElementById(id);

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const { data: sesionInicial } = await supabase.auth.getSession();
if (!sesionInicial.session) {
  window.location.href = "/login.html";
  throw new Error("sin sesión");
}
import("./dispositivos.js").then((m) => m.vigilarDispositivos(supabase)).catch(() => {});
const usuario = sesionInicial.session.user;
window.quitarPantallaInicio?.();

// --- Cabecera (como en grupos.html) ---------------------------------------------
supabase.rpc("es_admin").then(({ data, error }) => { if (!error && data === true) $("enlaceAdmin").style.display = "flex"; }).catch(() => {});
$("btnMiSuscripcion").addEventListener("click", () => { window.location.href = "/suscripcion.html?desde=menu"; });
$("btnCerrarSesion").addEventListener("click", async (e) => { e.preventDefault(); await supabase.auth.signOut(); window.location.href = "/login.html"; });
$("btnCuentaMenu").addEventListener("click", (e) => { e.stopPropagation(); $("cuentaMenuDropdown").classList.toggle("visible"); });
document.addEventListener("click", () => $("cuentaMenuDropdown").classList.remove("visible"));
$("btnInvitarAmigo").addEventListener("click", async () => {
  const texto = t("comun.compartir_app");
  if (navigator.share) { try { await navigator.share({ text: texto }); } catch { /* cancelado */ } }
  else { await navigator.clipboard.writeText(texto); mostrarAviso(t("comun.copiado_portapapeles"), "📋"); }
});
const idioma = (I18n.idioma?.() || "es").slice(0, 2);
$("enlaceCondiciones").href = RUTA_CONDICIONES[idioma] || RUTA_CONDICIONES.es;

function registrarEvento(tipo, detalle) {
  supabase.from("eventos_uso").insert({ user_id: usuario.id, tipo, detalle: detalle ?? null }).then(() => {}, () => {});
}

// --- Datos -------------------------------------------------------------------------
// País de la rejilla: el de la región que conoce la app en este navegador
// (I18n.recordarPosicion), si no, España/Portugal.
function paisRejilla() {
  try {
    const r = localStorage.getItem("costaviva.region") || "";
    if (/nueva_zelanda|^nz/.test(r)) return "nz";
  } catch { /* sin almacenamiento */ }
  return "es";
}

const estado = { especies: [], contadores: { total: 0, especies: {} }, disponible: true, especie: null, tab: "captura" };

function avisoComunidad(texto) {
  const el = $("avisoComunidad");
  el.textContent = texto || "";
  el.hidden = !texto;
}

async function cargar() {
  estado.especies = await cargarEspecies();
  const c = await contadoresComunidad({ fresco: true });
  if (c) { estado.contadores = c; pintarGlobo(c); }
  else {
    // ¿Falta la migración? (la RPC no existe) → «muy pronto».
    const { error } = await supabase.rpc("comunidad_contadores");
    if (error) { estado.disponible = false; avisoComunidad(t("comunidad.no_disponible")); }
  }
  pintarRejilla();
  const q = new URLSearchParams(location.search);
  if (q.get("especie")) abrirEspecie(q.get("especie"), PESTANAS.includes(q.get("tab")) ? q.get("tab") : "captura", false);
}

// --- Rejilla ------------------------------------------------------------------------
const sinAcentos = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function pintarRejilla() {
  const filtro = sinAcentos($("buscarEspecie").value.trim());
  const lista = especiesRejilla(estado.especies, { pais: paisRejilla(), contadores: estado.contadores.especies || {} })
    .filter((e) => !filtro || sinAcentos(I18n.nombre(e)).includes(filtro) || sinAcentos(e.nombres?.es).includes(filtro));
  $("rejilla").innerHTML = lista.map((e) => {
    const n = estado.contadores.especies?.[e.id] || 0;
    return `<button type="button" class="caja-especie tono-${tonoEspecie(e.id)}" data-especie="${esc(e.id)}">
      <span class="emoji" aria-hidden="true">${esc(e.emoji || "🐟")}</span>
      ${n ? `<span class="mas" aria-hidden="true">${esc(textoMas(n))}</span>` : ""}
      <span><span class="nombre">${esc(I18n.nombre(e))}</span><br><span class="mes">${esc(n ? t("comunidad.mes", { n }) : t("comunidad.sin_mes"))}</span></span>
    </button>`;
  }).join("");
}
$("buscarEspecie").addEventListener("input", pintarRejilla);
$("rejilla").addEventListener("click", (e) => {
  const b = e.target.closest("[data-especie]");
  if (b) abrirEspecie(b.dataset.especie, "captura", true);
});

// --- Una especie ------------------------------------------------------------------------
function abrirEspecie(id, tab = "captura", historial = true) {
  const e = estado.especies.find((x) => x.id === id);
  if (!e) return;
  estado.especie = e;
  estado.tab = tab;
  if (historial) history.pushState({ especie: id, tab }, "", `?especie=${encodeURIComponent(id)}&tab=${tab}`);
  $("vistaRejilla").hidden = true;
  $("vistaEspecie").hidden = false;
  const n = estado.contadores.especies?.[id] || 0;
  const cab = $("cabeceraEspecie");
  cab.className = `cabecera-especie tono-${tonoEspecie(id)}`;
  cab.innerHTML = `<span class="emoji" aria-hidden="true">${esc(e.emoji || "🐟")}</span>
    <div><h2>${esc(I18n.nombre(e))}</h2><p>${esc(n ? t("comunidad.mes", { n }) : t("comunidad.sin_mes"))}${e.cientifico ? ` · <i>${esc(e.cientifico)}</i>` : ""}</p></div>`;
  pintarPestanas();
  cargarPanel();
  document.querySelector(".contenido").scrollTop = 0;
}
function volverRejilla(historial = true) {
  estado.especie = null;
  if (historial) history.pushState({}, "", location.pathname);
  $("vistaEspecie").hidden = true;
  $("vistaRejilla").hidden = false;
}
$("btnVolver").addEventListener("click", () => volverRejilla(true));
window.addEventListener("popstate", () => {
  const q = new URLSearchParams(location.search);
  if (q.get("especie")) abrirEspecie(q.get("especie"), q.get("tab") || "captura", false);
  else volverRejilla(false);
});
function pintarPestanas() {
  for (const b of document.querySelectorAll(".pestanas [data-tab]")) {
    const sel = b.dataset.tab === estado.tab;
    b.setAttribute("aria-selected", String(sel));
    b.tabIndex = sel ? 0 : -1;
  }
  $("panelEspecie").setAttribute("aria-labelledby", `tab-${estado.tab}`);
}
document.querySelector(".pestanas").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b || b.dataset.tab === estado.tab) return;
  estado.tab = b.dataset.tab;
  history.replaceState({ especie: estado.especie.id, tab: estado.tab }, "", `?especie=${encodeURIComponent(estado.especie.id)}&tab=${estado.tab}`);
  pintarPestanas();
  cargarPanel();
});

async function listar(tipo, padre = null, zona = null) {
  const { data, error } = await supabase.rpc("comunidad_listar", {
    p_especie: estado.especie?.id || null, p_tipo: tipo, p_padre: padre, p_limite: 30, p_antes: null, p_zona: zona,
  });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

async function urlsFotos(filas) {
  const rutas = filas.map((f) => f.foto_path).filter(Boolean);
  if (!rutas.length) return {};
  const { data } = await supabase.storage.from("comunidad-fotos").createSignedUrls(rutas, 3600);
  const out = {};
  for (const x of data || []) if (x.signedUrl) out[x.path] = x.signedUrl;
  return out;
}

const fecha = (f) => (f ? I18n.fechaNumerica(/^\d{4}-\d{2}-\d{2}$/.test(f) ? `${f}T00:00` : f) : "");
function meta(f) {
  const partes = [esc(f.autor || t("comunidad.anonimo"))];
  if (f.zona) partes.push(`📍 ${esc(nombreDeZona(f.zona, idioma))}`);
  partes.push(esc(fecha(f.fecha || f.creado_en)));
  return partes.join(" · ");
}
function acciones(f) {
  const estadoPub = f.estado === "aprobada" ? "" : `<span class="estado-pub ${f.estado === "rechazada" ? "rechazada" : ""}">${esc(t(f.estado === "rechazada" ? "comunidad.rechazada" : "comunidad.pendiente"))}</span>`;
  const botones = f.mia
    ? `<button type="button" data-retirar="${esc(f.id)}">${esc(t("comunidad.retirar"))}</button>`
    : (f.denunciada ? `<span class="meta">${esc(t("comunidad.denunciada"))}</span>` : `<button type="button" data-denunciar="${esc(f.id)}">${esc(t("comunidad.denunciar"))}</button>`);
  return `${estadoPub}<div class="acciones">${f.tipo === "pregunta" && f.estado === "aprobada" ? `<button type="button" data-responder="${esc(f.id)}">${esc(t("comunidad.responder"))}${f.respuestas ? ` (${f.respuestas})` : ""}</button>` : ""}${botones}</div>`;
}

function tarjetaCaptura(f, urls) {
  const datos = [f.talla_cm ? `<span>📏 ${esc(I18n.centimetros(Number(f.talla_cm)))}</span>` : "", f.cebo ? `<span>🪱 ${esc(f.cebo)}</span>` : ""].join("");
  return `<article class="tarjeta" data-id="${esc(f.id)}">
    ${urls[f.foto_path] ? `<img class="foto" src="${esc(urls[f.foto_path])}" alt="${esc(t("comunidad.foto_alt", { especie: I18n.nombre(estado.especie) }))}" loading="lazy">` : `<div class="foto" aria-hidden="true"></div>`}
    <div class="cuerpo">${datos ? `<div class="datos">${datos}</div>` : ""}
      ${f.texto ? `<p class="texto">${esc(f.texto)}</p>` : ""}
      <div class="meta">${meta(f)}</div>${acciones(f)}</div></article>`;
}
function tarjetaTexto(f) {
  return `<article class="tarjeta texto-solo" data-id="${esc(f.id)}"><div class="cuerpo">
    <p class="texto" style="margin:0">${esc(f.texto)}</p><div class="meta">${meta(f)}</div>${acciones(f)}</div>
    <div class="respuestas" id="resp-${esc(f.id)}" hidden></div></article>`;
}
function formTexto(tipo, { padre = null } = {}) {
  const nombre = I18n.nombre(estado.especie);
  const ph = padre ? t("comunidad.escribe_respuesta") : t(tipo === "pregunta" ? "comunidad.escribe_pregunta" : "comunidad.escribe_consejo", { especie: nombre });
  return `<form class="form-texto" data-tipo="${tipo}"${padre ? ` data-padre="${esc(padre)}"` : ""} novalidate>
    <textarea maxlength="${MAX_TEXTO}" placeholder="${esc(ph)}" aria-label="${esc(ph)}"></textarea>
    <div class="fila"><span class="estado" role="status"></span><button type="submit">${esc(t("comunidad.enviar"))}</button></div></form>`;
}

// La Comunidad es global (rejilla y «+N»), pero las capturas se miran por
// zonas (Mikel, 2026-12-23): chips «Todas» + zonas con capturas; por defecto
// la del usuario (la zona guardada en cv-tabla-centro: bienvenida, tabla, GPS)
// si tiene capturas. Preguntas y cebos, globales.
function zonaUsuario() {
  try {
    const c = leerCentro(localStorage.getItem(CLAVE_CENTRO));
    return c ? zonaCercana(c.lat, c.lon) : null;
  } catch { return null; }
}
async function prepararZonas() {
  const { data, error } = await supabase.rpc("comunidad_zonas", { p_especie: estado.especie.id });
  const { chips, elegida } = chipsZonas(error ? {} : data || {}, zonaUsuario());
  if (estado.zonaDe !== estado.especie.id) { estado.zonaDe = estado.especie.id; estado.zona = elegida; }
  if (estado.zona && !chips.some((c) => c.id === estado.zona)) estado.zona = null;
  return chips;
}
function htmlChips(chips) {
  if (chips.length < 2) return "";
  return `<div class="chips-zona" role="group" aria-label="${esc(t("comunidad.zonas"))}">${chips.map((c) =>
    `<button type="button" class="chip-zona" data-zona="${esc(c.id || "")}" aria-pressed="${String((c.id || null) === (estado.zona || null))}">${esc(c.id ? nombreDeZona(c.id, idioma) : t("comunidad.zona_todas"))} <span>${esc(String(c.n))}</span></button>`).join("")}</div>`;
}

async function cargarPanel() {
  const panel = $("panelEspecie");
  const tab = estado.tab;
  const nombre = I18n.nombre(estado.especie);
  if (!estado.disponible) { panel.innerHTML = `<div class="aviso-cv">${esc(t("comunidad.no_disponible"))}</div>`; return; }
  panel.innerHTML = `<div class="aviso-cv">${esc(t("comun.cargando"))}</div>`;
  try {
    const chips = tab === "captura" ? await prepararZonas() : [];
    const filas = await listar(tab, null, tab === "captura" ? estado.zona || null : null);
    if (estado.tab !== tab) return;
    const cabeza = tab === "captura"
      ? `<button type="button" class="btn-principal" data-publicar style="margin-bottom:12px">${esc(t("comunidad.publicar"))}</button>${htmlChips(chips)}`
      : formTexto(tab);
    if (!filas.length) {
      const vacio = tab === "captura" && estado.zona
        ? t("comunidad.vacio.captura_zona", { especie: nombre, zona: nombreDeZona(estado.zona, idioma) })
        : t(`comunidad.vacio.${tab}`, { especie: nombre });
      panel.innerHTML = `${cabeza}<div class="aviso-cv">${esc(vacio)}</div>`;
      return;
    }
    if (tab === "captura") {
      const urls = await urlsFotos(filas);
      panel.innerHTML = `${cabeza}<div class="lista fotos">${filas.map((f) => tarjetaCaptura(f, urls)).join("")}</div>`;
    } else {
      panel.innerHTML = `${cabeza}<div class="lista">${filas.map(tarjetaTexto).join("")}</div>`;
    }
  } catch (e) {
    console.error("comunidad: listar", e);
    panel.innerHTML = `<div class="aviso-cv">${esc(t("comunidad.error"))}</div>`;
  }
}

// --- Acciones -----------------------------------------------------------------------------
async function token() {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || "";
}
async function asegurarCondiciones() {
  let { disponible, cons } = await leerConsentimiento(supabase, usuario.id);
  if (!disponible) { mostrarAviso(t("comunidad.no_disponible")); return false; }
  if (!cons || cons.version !== VERSION_CONDICIONES) cons = await pedirConsentimiento(supabase, { actual: cons });
  return !!cons;
}

async function publicarDesdeDiario() {
  if (!estado.disponible) { mostrarAviso(t("comunidad.no_disponible")); return; }
  const captura = await elegirCaptura(supabase);
  if (!captura) return;
  registrarEvento("comunidad_publicar_abrir");
  await publicarCaptura({ supabase, usuario, captura, alTerminar: () => { if (estado.especie) cargarPanel(); } });
}
$("btnPublicar").addEventListener("click", publicarDesdeDiario);

$("panelEspecie").addEventListener("click", async (e) => {
  if (e.target.closest("[data-publicar]")) return publicarDesdeDiario();
  const chip = e.target.closest("[data-zona]");
  if (chip) { estado.zona = chip.dataset.zona || null; cargarPanel(); return; }
  const den = e.target.closest("[data-denunciar]");
  if (den) {
    if (!den.classList.contains("seguro")) { den.classList.add("seguro"); den.textContent = t("comunidad.denunciar_seguro"); return; }
    den.disabled = true;
    const r = await fetch("/comunidad-denunciar", { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${await token()}` }, body: JSON.stringify({ id: den.dataset.denunciar }) }).catch(() => null);
    den.outerHTML = `<span class="meta">${esc(t(r?.ok ? "comunidad.denunciada" : "comunidad.error"))}</span>`;
    return;
  }
  const ret = e.target.closest("[data-retirar]");
  if (ret) {
    if (!ret.classList.contains("seguro")) { ret.classList.add("seguro"); ret.textContent = t("comunidad.retirar_seguro"); return; }
    ret.disabled = true;
    const { data: fila } = await supabase.from("comunidad_publicaciones").select("foto_path").eq("id", ret.dataset.retirar).maybeSingle();
    const { error } = await supabase.from("comunidad_publicaciones").delete().eq("id", ret.dataset.retirar);
    if (!error && fila?.foto_path) await supabase.storage.from("comunidad-fotos").remove([fila.foto_path]);
    if (error) { ret.disabled = false; mostrarAviso(t("comunidad.error")); return; }
    cargarPanel();
    return;
  }
  const resp = e.target.closest("[data-responder]");
  if (resp) {
    const caja = $(`resp-${resp.dataset.responder}`);
    if (!caja.hidden) { caja.hidden = true; return; }
    caja.hidden = false;
    caja.innerHTML = `<div class="meta">${esc(t("comun.cargando"))}</div>`;
    try {
      const filas = await listar("respuesta", resp.dataset.responder);
      caja.innerHTML = filas.map((f) => `<div class="tarjeta"><div class="cuerpo"><p class="texto" style="margin:0">${esc(f.texto)}</p><div class="meta">${meta(f)}</div>${acciones(f)}</div></div>`).join("")
        + formTexto("respuesta", { padre: resp.dataset.responder });
    } catch { caja.innerHTML = `<div class="meta">${esc(t("comunidad.error"))}</div>`; }
  }
});

$("panelEspecie").addEventListener("submit", async (e) => {
  const form = e.target.closest("form.form-texto");
  if (!form) return;
  e.preventDefault();
  const area = form.querySelector("textarea");
  const st = form.querySelector(".estado");
  const texto = area.value.trim();
  if (texto.length < 3) { st.textContent = t("comunidad.escribe_algo"); area.focus(); return; }
  if (!(await asegurarCondiciones())) return;
  const btn = form.querySelector("button");
  btn.disabled = true;
  st.textContent = t("comunidad.pub.enviando");
  try {
    const r = await fetch("/comunidad-publicar", {
      method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${await token()}` },
      body: JSON.stringify({ tipo: form.dataset.tipo, especie_id: estado.especie.id, texto, padre_id: form.dataset.padre || null }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    registrarEvento("comunidad_publicar", { tipo: form.dataset.tipo });
    area.value = "";
    st.textContent = t("comunidad.enviado");
    setTimeout(() => (form.dataset.padre ? null : cargarPanel()), 1800);
  } catch (err) {
    console.error("comunidad: enviar", err);
    st.textContent = t("comunidad.error");
  } finally { btn.disabled = false; }
});

document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarVentana(); });
await cargar();
