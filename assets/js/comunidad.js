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
import { createClient } from "/assets/vendor/supabase-js-2.121.0/supabase.esm.js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-publica.js";
import { especiesRejilla, tonoEspecie, textoMas, nombreDeZona, PESTANAS, MAX_TEXTO, VERSION_CONDICIONES, chipsZonas, zonaCercana } from "./comunidad-logica.js";
import { leerCentro, CLAVE_CENTRO } from "./hoy-zona.js";
import { contadoresComunidad, pintarGlobo } from "./comunidad-globo.js";
import { cargarEspecies, elegirCaptura, publicarCaptura, cerrarVentana, mostrarAviso, leerConsentimiento, pedirConsentimiento, RUTA_CONDICIONES, ventana } from "./comunidad-publicar.js";
// Escamas (2026-12-24, CLAUDE.md «Escamas»): contador, ranking, récords y sellos.
import { estadoEscamas, miEscamas, htmlContador, pedirBases, htmlSellos, RUTA_BASES } from "./escamas.js";
import { paisDeZona } from "./escamas-logica.js";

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
  }).join("") + htmlFaltaEspecie($("buscarEspecie").value.trim(), lista.length);
}
// «¿Falta tu especie? Envíanosla y la añadimos» (2026-12-24, Mikel): al final
// de la rejilla y, si la búsqueda no encuentra ninguna, con lo buscado
// (ventana de assets/js/especie-nueva.js).
function htmlFaltaEspecie(buscado, encontradas) {
  const nombre = buscado.slice(0, 80);
  return `<div class="falta-especie">
    ${nombre && !encontradas ? `<p>${esc(t("especie_nueva.vacio", { q: nombre }))}</p>` : ""}
    <button type="button" class="esp-nueva-enlace" data-especie-nueva data-nombre="${esc(encontradas ? "" : nombre)}">${esc(t("especie_nueva.boton"))}</button>
  </div>`;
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

const slotEscamas = (f) => (escamas.activo && f.estado === "aprobada" || escamas.activo && f.mia ? `<div class="esc-slot" data-esc="${esc(f.id)}" data-mia="${f.mia ? 1 : 0}" data-tipo="${esc(f.tipo)}"></div>` : "");
function tarjetaCaptura(f, urls) {
  const datos = [f.talla_cm ? `<span>📏 ${esc(I18n.centimetros(Number(f.talla_cm)))}</span>` : "", f.cebo ? `<span>🪱 ${esc(f.cebo)}</span>` : ""].join("");
  return `<article class="tarjeta" data-id="${esc(f.id)}">
    ${urls[f.foto_path] ? `<img class="foto" src="${esc(urls[f.foto_path])}" alt="${esc(t("comunidad.foto_alt", { especie: I18n.nombre(estado.especie) }))}" loading="lazy">` : `<div class="foto" aria-hidden="true"></div>`}
    <div class="cuerpo">${datos ? `<div class="datos">${datos}</div>` : ""}
      ${f.texto ? `<p class="texto">${esc(f.texto)}</p>` : ""}
      <div class="meta">${meta(f)}</div>${slotEscamas(f)}${acciones(f)}</div></article>`;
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
      pintarSellos(panel);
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
  const buena = e.target.closest("[data-buena]");
  if (buena) return darEscamas(buena, "escamas_dar_buena", "buenas", "escamas.buena");
  const util = e.target.closest("[data-util]");
  if (util) return darEscamas(util, "escamas_marcar_util", "util", "escamas.util");
  const resp = e.target.closest("[data-responder]");
  if (resp) {
    const caja = $(`resp-${resp.dataset.responder}`);
    if (!caja.hidden) { caja.hidden = true; return; }
    caja.hidden = false;
    caja.innerHTML = `<div class="meta">${esc(t("comun.cargando"))}</div>`;
    try {
      const filas = await listar("respuesta", resp.dataset.responder);
      caja.innerHTML = filas.map((f) => `<div class="tarjeta"><div class="cuerpo"><p class="texto" style="margin:0">${esc(f.texto)}</p><div class="meta">${meta(f)}</div>${slotEscamas(f)}${acciones(f)}</div></div>`).join("")
        + formTexto("respuesta", { padre: resp.dataset.responder });
      pintarSellos(caja);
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

// --- Escamas ------------------------------------------------------------------------------
// Todo oculto si /escamas dice que está apagado. Los puntos los calcula el
// servidor; aquí solo se enseñan.
const escamas = { activo: false, mi: null, vista: null, pais: "es", periodo: "mes" };
const periodoActual = (p) => { const d = new Date(); return p === "anio" ? String(d.getFullYear()) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
function paisInicial() {
  const z = zonaUsuario();
  return paisDeZona(z) || (paisRejilla() === "nz" ? "nz" : idioma === "pt" ? "pt" : "es");
}
async function pintarEscamas() {
  const caja = $("escamasCaja");
  if (!escamas.activo) { caja.hidden = true; return; }
  escamas.mi = await miEscamas(supabase);
  if (!escamas.mi) { caja.hidden = true; return; }
  caja.hidden = false;
  const enlaceBases = `<a href="${esc(RUTA_BASES[idioma] || RUTA_BASES.es)}">${esc(t("escamas.ver_bases"))}</a>`;
  if (!escamas.mi.participa) {
    caja.innerHTML = `<p class="esc-titulo">${esc(t("escamas.invitar_titulo"))}</p><p class="esc-sig">${esc(t("escamas.invitar_texto"))}</p>
      <div class="esc-botones"><button type="button" class="esc-btn esc-btn-fuerte" data-esc-accion="participar">${esc(t("escamas.participar"))}</button>${enlaceBases}</div>`;
    return;
  }
  caja.innerHTML = `${htmlContador(escamas.mi)}
    <div class="esc-botones"><button type="button" class="esc-btn" data-esc-accion="ranking">${esc(t("escamas.ranking"))}</button>
      <button type="button" class="esc-btn" data-esc-accion="records">${esc(t("escamas.records"))}</button>${enlaceBases}</div>`;
}
$("escamasCaja").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-esc-accion]");
  if (!b) return;
  if (b.dataset.escAccion === "participar") {
    const r = await pedirBases(supabase, { ventana, cerrar: cerrarVentana, paisInicial: paisInicial() });
    if (r) { registrarEvento("escamas_participar"); pintarEscamas(); }
    return;
  }
  abrirVistaEscamas(b.dataset.escAccion, true);
});
function abrirVistaEscamas(vista, historial = true) {
  escamas.vista = vista;
  escamas.pais = escamas.mi?.pais || paisInicial();
  escamas.periodo = "mes";
  if (historial) history.pushState({ vista }, "", `?vista=${vista}`);
  $("vistaRejilla").hidden = true;
  $("vistaEspecie").hidden = true;
  $("vistaEscamas").hidden = false;
  $("tituloEscamas").textContent = t(vista === "ranking" ? "escamas.ranking" : "escamas.records");
  pintarVistaEscamas();
}
$("btnVolverEscamas").addEventListener("click", () => { history.pushState({}, "", location.pathname); cerrarVistaEscamas(); });
function cerrarVistaEscamas() {
  escamas.vista = null;
  $("vistaEscamas").hidden = true;
  $("vistaRejilla").hidden = false;
}
function chipsEscamas() {
  const chip = (attr, v, txt, on) => `<button type="button" class="chip-zona" ${attr}="${v}" aria-pressed="${on}">${esc(txt)}</button>`;
  return `<div class="chips-zona" role="group" aria-label="${esc(t("escamas.bases.pais"))}">${["es", "pt", "nz"].map((p) => chip("data-esc-pais", p, t(`escamas.pais.${p}`), p === escamas.pais)).join("")}</div>
    <div class="chips-zona" role="group" aria-label="${esc(t("escamas.periodo"))}">${chip("data-esc-periodo", "mes", t("escamas.este_mes"), escamas.periodo === "mes")}${chip("data-esc-periodo", "anio", t("escamas.este_anio"), escamas.periodo === "anio")}</div>`;
}
async function pintarVistaEscamas() {
  const panel = $("panelEscamas");
  panel.innerHTML = `${chipsEscamas()}<div class="aviso-cv">${esc(t("comun.cargando"))}</div>`;
  const periodo = periodoActual(escamas.periodo);
  try {
    if (escamas.vista === "ranking") {
      const { data, error } = await supabase.rpc("escamas_ranking", { p_pais: escamas.pais, p_periodo: periodo });
      if (error) throw error;
      const filas = Array.isArray(data) ? data : [];
      panel.innerHTML = `${chipsEscamas()}<p class="esc-nota">${esc(t(escamas.periodo === "mes" ? "escamas.ranking_nota_mes" : "escamas.ranking_nota_anio"))}</p>${filas.length
        ? `<ol class="esc-ranking">${filas.map((f) => `<li class="${f.yo ? "yo" : ""}"><span class="puesto">${f.puesto <= 3 ? ["🥇", "🥈", "🥉"][f.puesto - 1] : esc(f.puesto)}</span>
            <span class="quien">${esc(f.apodo || t("comunidad.anonimo"))}${f.yo ? ` <small>${esc(t("escamas.tu"))}</small>` : ""}<small>${esc(t(`escamas.nivel.${f.nivel}`))}</small></span>
            <span class="cuantas">🐟 ${esc(f.escamas)}</span></li>`).join("")}</ol>`
        : `<div class="aviso-cv">${esc(t("escamas.ranking_vacio"))}</div>`}`;
    } else {
      const { data, error } = await supabase.rpc("escamas_records_tabla", { p_pais: escamas.pais, p_periodo: periodo });
      if (error) throw error;
      const filas = (Array.isArray(data) ? data : []).map((r) => ({ ...r, especie: estado.especies.find((e) => e.id === r.especie_id) }));
      panel.innerHTML = `${chipsEscamas()}<p class="esc-nota">${esc(t("escamas.records_nota"))}</p>${filas.length
        ? `<ul class="esc-records">${filas.map((r) => `<li><span class="emoji" aria-hidden="true">${esc(r.especie?.emoji || "🐟")}</span>
            <span class="quien"><b>${esc(r.especie ? I18n.nombre(r.especie) : r.especie_id)}</b><small>${esc(r.apodo || t("comunidad.anonimo"))} · ${esc(fecha(r.fecha))}</small></span>
            <span class="cuantas">${r.por === "peso" ? `${esc(I18n.kilos(Number(r.peso_kg), 2))}${r.peso_calculado ? `<small>${esc(t("escamas.peso_calculado"))}</small>` : ""}<small>${esc(I18n.centimetros(Number(r.largo_cm)))}</small>` : esc(I18n.centimetros(Number(r.largo_cm)))}${r.devuelta ? `<small>${esc(t("escamas.sello.devuelta"))}</small>` : ""}</span></li>`).join("")}</ul>`
        : `<div class="aviso-cv">${esc(t("escamas.records_vacio"))}</div>`}`;
    }
  } catch (err) {
    console.error("escamas: vista", err);
    panel.innerHTML = `${chipsEscamas()}<div class="aviso-cv">${esc(t("comunidad.error"))}</div>`;
  }
}
$("panelEscamas").addEventListener("click", (e) => {
  const p = e.target.closest("[data-esc-pais]");
  if (p) { escamas.pais = p.dataset.escPais; pintarVistaEscamas(); return; }
  const q = e.target.closest("[data-esc-periodo]");
  if (q) { escamas.periodo = q.dataset.escPeriodo; pintarVistaEscamas(); }
});
window.addEventListener("popstate", () => {
  const v = new URLSearchParams(location.search).get("vista");
  if (v === "ranking" || v === "records") abrirVistaEscamas(v, false);
  else if (escamas.vista) cerrarVistaEscamas();
});

// Sellos y botones de cada tarjeta (una llamada para todas).
async function pintarSellos(contenedor) {
  if (!escamas.activo) return;
  const slots = [...contenedor.querySelectorAll(".esc-slot[data-esc]")];
  if (!slots.length) return;
  const { data, error } = await supabase.rpc("escamas_sellos", { p_ids: slots.map((s) => s.dataset.esc) });
  if (error || !data) return;
  for (const slot of slots) {
    const s = data[slot.dataset.esc];
    if (!s) continue;
    const mia = slot.dataset.mia === "1";
    let boton = "";
    if (slot.dataset.tipo === "captura") {
      boton = `<button type="button" class="esc-mini" ${mia || s.mi_buena ? "disabled" : `data-buena="${esc(slot.dataset.esc)}"`} aria-pressed="${s.mi_buena ? "true" : "false"}">${esc(t("escamas.buena", { n: s.buenas }))}</button>`;
    } else if (slot.dataset.tipo === "respuesta") {
      boton = `<button type="button" class="esc-mini" ${mia || s.mi_util ? "disabled" : `data-util="${esc(slot.dataset.esc)}"`} aria-pressed="${s.mi_util ? "true" : "false"}">${esc(t("escamas.util", { n: s.util }))}</button>`;
    }
    slot.innerHTML = `${htmlSellos(s)}${boton}`;
  }
}
async function darEscamas(boton, rpc, campo, clave) {
  boton.disabled = true;
  const { data, error } = await supabase.rpc(rpc, { p_id: boton.dataset.buena || boton.dataset.util });
  if (error) { boton.disabled = false; mostrarAviso(t("comunidad.error")); return; }
  boton.textContent = t(clave, { n: data?.[campo] ?? 1 });
  boton.setAttribute("aria-pressed", "true");
  boton.removeAttribute("data-buena");
  boton.removeAttribute("data-util");
}

document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarVentana(); });
escamas.activo = (await estadoEscamas()).activo;
await cargar();
pintarEscamas().then(() => {
  const v = new URLSearchParams(location.search).get("vista");
  if (escamas.activo && escamas.mi?.participa && (v === "ranking" || v === "records")) abrirVistaEscamas(v, false);
}).catch((e) => console.error("escamas", e));
