// assets/js/comunidad-publicar.js
// Publicar una captura del DIARIO en la Comunidad (2026-12-23). No hay otro
// formulario de captura: especie, talla, cebo y fecha salen de la fila de
// public.capturas (Mikel: nada de campos ni botones duplicados). Lo abren el
// botón «🌍 Publicar en la Comunidad» de cada captura del diario y el de la
// página /comunidad (que antes deja elegir una captura del diario).
//
//   1. La primera vez (o si cambió la versión del documento): «Antes de
//      publicar», con la casilla obligatoria de las condiciones (el texto
//      enlaza al documento) y la opcional de guardar la ubicación (nunca se
//      muestra). RPC comunidad_guardar_consentimiento (fecha y versión).
//   2. Talla mínima y veda (comunidad-logica.js, las mismas que el diario): si
//      no se puede, «Devuélvelo al agua 🐟» y no se sube nada.
//   3. Foto: la del diario o «📷 Otra foto». Siempre se recodifica en un
//      canvas (sin EXIF, sin GPS) antes de subirla a comunidad-fotos/<id>/.
//      El GPS del EXIF de una foto nueva se lee ANTES, para la zona.
//   4. Ubicación: EXIF > punto de la captura > spot de la salida > GPS del
//      móvil. Los demás solo ven la zona; la exacta va a comunidad_privado
//      (solo service_role) y solo con la casilla 2.
//   5. POST /comunidad-publicar: entra «pendiente» y el admin recibe el email.
//
// Sin on*= (CSP): addEventListener. Textos comunidad.* en assets/i18n.

import {
  VERSION_CONDICIONES, especieDeNombre, comprobarNorma, zonaCercana, nombreDeZona,
  elegirUbicacion, leerGpsExif,
} from "./comunidad-logica.js";
// Escamas (2026-12-24): indicadores de la foto original y récord.
import { estadoEscamas, miEscamas, indicadoresFoto, dhashFoto } from "./escamas.js";

const t = (k, v) => window.I18n.t(k, v);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const BUCKET = "comunidad-fotos";
export const RUTA_CONDICIONES = { es: "/comunidad-condiciones", en: "/en/community-terms", pt: "/pt/condicoes-comunidade" };

let especiesMemo = null;
export async function cargarEspecies() {
  if (!especiesMemo) especiesMemo = fetch("/assets/datos/especies.json").then((r) => r.json()).then((d) => d.especies || []).catch(() => { especiesMemo = null; return []; });
  return especiesMemo;
}

// --- Ventana -----------------------------------------------------------------
function css() {
  if (document.getElementById("cvc-css")) return;
  const s = document.createElement("style");
  s.id = "cvc-css";
  s.textContent = `
    .cvc-fondo { position: fixed; inset: 0; z-index: 3600; background: rgba(5, 15, 35, 0.6); display: flex; align-items: flex-end; justify-content: center; }
    @media (min-width: 640px) { .cvc-fondo { align-items: center; } }
    .cvc { background: var(--superficie, #fff); color: var(--tinta, #0F2A3F); width: 100%; max-width: 520px; max-height: 92dvh; overflow-y: auto;
      border-radius: 18px 18px 0 0; padding: 18px 16px max(16px, env(safe-area-inset-bottom)); box-sizing: border-box; font-family: var(--f-texto, system-ui); }
    @media (min-width: 640px) { .cvc { border-radius: 18px; padding: 22px; } }
    .cvc h2 { font: 700 19px/1.2 var(--f-titulo, system-ui); margin: 0 0 8px; }
    .cvc p { margin: 0 0 10px; font-size: 14px; line-height: 1.45; color: var(--tinta-2, #33415c); }
    .cvc-casilla { display: flex; align-items: flex-start; gap: 10px; font-size: 15px; margin: 0 0 12px; cursor: pointer; line-height: 1.35; }
    .cvc-casilla input { width: 22px; height: 22px; margin: 0; flex-shrink: 0; accent-color: var(--acento, #0F2A8F); }
    .cvc-casilla.obligatoria { border: 2px solid var(--linea, #d7dde8); border-radius: 12px; padding: 12px; }
    .cvc-casilla.opcional { padding: 0 12px; font-size: 14px; color: var(--tinta-2); }
    .cvc-casilla a { color: var(--acento, #0F2A8F); font-weight: 700; }
    .cvc-resumen { background: var(--superficie-2, #f3f5f9); border-radius: 10px; padding: 10px 12px; font-size: 13px !important; }
    .cvc-foto { position: relative; border-radius: 12px; overflow: hidden; background: var(--superficie-2, #eef1f6); aspect-ratio: 4 / 3; margin-bottom: 10px; display: flex; align-items: center; justify-content: center; }
    .cvc-foto img { width: 100%; height: 100%; object-fit: cover; }
    .cvc-foto .sin { font-size: 14px; color: var(--tinta-3); padding: 12px; text-align: center; }
    .cvc-otra { position: absolute; right: 8px; bottom: 8px; border: 0; border-radius: 999px; padding: 8px 12px; min-height: 36px; background: rgba(5, 15, 35, 0.72); color: #fff; font-weight: 700; cursor: pointer; }
    .cvc-datos { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; }
    .cvc-datos span { background: var(--superficie-2, #f3f5f9); border-radius: 999px; padding: 5px 10px; font-size: 13px; font-weight: 600; }
    .cvc label.cvc-et { display: block; font-weight: 700; font-size: 14px; margin: 8px 0 6px; }
    .cvc textarea { width: 100%; min-height: 80px; box-sizing: border-box; border: 2px solid var(--linea, #d7dde8); border-radius: 12px; padding: 10px 12px;
      font: 16px/1.4 var(--f-texto, system-ui); color: inherit; background: var(--fondo, #fff); resize: vertical; }
    .cvc-ubic { font-size: 13px !important; }
    .cvc-ubic button { background: none; border: 0; color: var(--acento); font-weight: 700; text-decoration: underline; cursor: pointer; padding: 4px; font-size: 13px; }
    .cvc-estado { font-weight: 600; min-height: 1em; }
    .cvc-estado.error { color: var(--peligro, #b42318) !important; }
    .cvc-botones { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; margin-top: 8px; }
    .cvc-botones button { min-height: 44px; border-radius: 999px; padding: 0 20px; font: 700 15px/1 var(--f-texto, system-ui); cursor: pointer; }
    .cvc-cancelar { background: transparent; border: 2px solid var(--linea, #d7dde8); color: inherit; }
    .cvc-si { border: 0; color: var(--sobre-acento, #fff); background: var(--degradado-fuerte, #0F2A8F); }
    .cvc-si:disabled { opacity: 0.5; cursor: default; }
    .cvc-devuelve { text-align: center; padding: 8px 0 2px; }
    .cvc-devuelve .pez { font-size: 64px; line-height: 1; margin: 6px 0 8px; animation: cvc-nada 2.4s ease-in-out infinite; }
    @keyframes cvc-nada { 0%, 100% { transform: translateX(-8px) rotate(-4deg); } 50% { transform: translateX(8px) rotate(4deg); } }
    .cvc-devuelve h2 { font-size: 23px; color: var(--acento, #0F2A8F); }
    .cvc-lista { display: grid; gap: 8px; margin: 0 0 12px; }
    .cvc-lista button { display: flex; gap: 10px; align-items: center; text-align: left; border: 2px solid var(--linea, #d7dde8); border-radius: 12px; padding: 8px; background: var(--superficie); color: inherit; cursor: pointer; font: 600 14px/1.3 var(--f-texto, system-ui); }
    .cvc-lista img, .cvc-lista .mini { width: 56px; height: 56px; border-radius: 8px; object-fit: cover; background: var(--superficie-2); flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 26px; }
    .cvc-lista small { display: block; font-weight: 400; color: var(--tinta-3); }
    .cvc-record { border: 2px solid var(--linea, #d7dde8); border-radius: 12px; padding: 8px 12px; margin: 4px 0 10px; }
    .cvc-record summary { font-weight: 700; cursor: pointer; min-height: 32px; display: flex; align-items: center; }
    .cvc-record .fila { display: flex; gap: 10px; }
    .cvc-record .fila > label { flex: 1; font-size: 13px; font-weight: 700; }
    .cvc-record input[type=number] { width: 100%; box-sizing: border-box; min-height: 42px; border: 2px solid var(--linea, #d7dde8); border-radius: 10px; padding: 6px 10px; font: 16px var(--f-texto, system-ui); color: inherit; background: var(--fondo, #fff); margin-top: 4px; }
    .cvc-record .bascula { display: block; margin: 8px 0 4px; font-size: 13px; font-weight: 700; }
    .cvc-record small { display: block; font-size: 12px; color: var(--tinta-3); line-height: 1.35; }
    .esc-select { width: 100%; min-height: 44px; border: 2px solid var(--linea, #d7dde8); border-radius: 10px; padding: 6px 10px; font: 16px var(--f-texto, system-ui); color: inherit; background: var(--fondo, #fff); margin-bottom: 8px; }
    .cvc-nueva { display: block; text-align: center; font-weight: 700; color: var(--acento); padding: 12px; }
  `;
  document.head.appendChild(s);
}

let abierta = null;
export function cerrarVentana() {
  abierta?.remove();
  abierta = null;
  document.documentElement.style.overflow = "";
}
export function ventana(html, etiqueta) {
  css();
  cerrarVentana();
  const fondo = document.createElement("div");
  fondo.className = "cvc-fondo";
  fondo.innerHTML = `<div class="cvc" role="dialog" aria-modal="true" aria-labelledby="${etiqueta}">${html}</div>`;
  fondo.addEventListener("click", (e) => { if (e.target === fondo) cerrarVentana(); });
  fondo.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrarVentana(); });
  document.body.appendChild(fondo);
  document.documentElement.style.overflow = "hidden";
  abierta = fondo;
  return fondo.firstElementChild;
}

// --- Consentimiento ------------------------------------------------------------
export async function leerConsentimiento(supabase, userId) {
  const { data, error } = await supabase.from("comunidad_consentimientos").select("version,guardar_ubicacion,aceptado_en").eq("user_id", userId).maybeSingle();
  if (error) return { disponible: false, cons: null };
  return { disponible: true, cons: data || null };
}

// Devuelve el consentimiento guardado o null si cierra.
export function pedirConsentimiento(supabase, { actual = null } = {}) {
  return new Promise((resolve) => {
    const idioma = (window.I18n?.idioma?.() || "es").slice(0, 2);
    const caja = ventana(`
      <h2 id="cvcCondTitulo">${esc(t("comunidad.cond.titulo"))}</h2>
      <p class="cvc-resumen">${esc(t("comunidad.cond.resumen"))}</p>
      <label class="cvc-casilla obligatoria"><input type="checkbox" id="cvcAcepto" required${actual?.version === VERSION_CONDICIONES ? " checked" : ""}>
        <span>${t("comunidad.cond.acepto_html", { url: RUTA_CONDICIONES[idioma] || RUTA_CONDICIONES.es })}</span></label>
      <label class="cvc-casilla opcional"><input type="checkbox" id="cvcUbicacion"${actual?.guardar_ubicacion ? " checked" : ""}>
        <span>${esc(t("comunidad.cond.ubicacion"))}</span></label>
      <p class="cvc-estado" role="status"></p>
      <div class="cvc-botones"><button type="button" class="cvc-cancelar">${esc(t("comun.cancelar"))}</button>
        <button type="button" class="cvc-si">${esc(t("comunidad.cond.continuar"))}</button></div>`, "cvcCondTitulo");
    const estado = caja.querySelector(".cvc-estado");
    caja.querySelector("#cvcAcepto").addEventListener("change", () => { estado.className = "cvc-estado"; estado.textContent = ""; });
    caja.querySelector(".cvc-cancelar").addEventListener("click", () => { cerrarVentana(); resolve(null); });
    caja.querySelector(".cvc-si").addEventListener("click", async () => {
      if (!caja.querySelector("#cvcAcepto").checked) {
        estado.className = "cvc-estado error"; estado.textContent = t("comunidad.cond.falta");
        caja.querySelector("#cvcAcepto").focus();
        return;
      }
      const { data, error } = await supabase.rpc("comunidad_guardar_consentimiento", {
        p_version: VERSION_CONDICIONES, p_guardar_ubicacion: caja.querySelector("#cvcUbicacion").checked,
      });
      if (error) { estado.className = "cvc-estado error"; estado.textContent = t("comunidad.error"); return; }
      cerrarVentana();
      resolve(data);
    });
  });
}

// --- «Devuélvelo al agua 🐟» ---------------------------------------------------
export function textoDevuelvelo(norma, { especie, talla }) {
  if (norma.motivo === "veda") return t("comunidad.dev.veda", { especie });
  return t("comunidad.dev.talla", { talla: window.I18n.centimetros(Number(talla)), minima: window.I18n.centimetros(Number(norma.minima)) });
}
export function mostrarDevuelvelo(texto) {
  const caja = ventana(`<div class="cvc-devuelve"><div class="pez" aria-hidden="true">🐟</div>
    <h2 id="cvcDevTitulo">${esc(t("comunidad.dev.titulo"))}</h2><p>${esc(texto)}</p>
    <div class="cvc-botones" style="justify-content:center"><button type="button" class="cvc-si">${esc(t("comunidad.dev.ok"))}</button></div></div>`, "cvcDevTitulo");
  caja.querySelector(".cvc-si").addEventListener("click", cerrarVentana);
  caja.querySelector(".cvc-si").focus();
}

// --- Foto ----------------------------------------------------------------------
// Nueva imagen JPEG dibujada en un canvas: no lleva EXIF (ni GPS, ni modelo
// del móvil, ni hora). createImageBitmap ya aplica la orientación.
export async function recodificarSinExif(blob, ladoMax = 1600, calidad = 0.85) {
  const bitmap = await createImageBitmap(blob);
  const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/jpeg", calidad));
}
window.cvRecodificarSinExif = recodificarSinExif; // para test/navegador/comunidad.test.mjs

function gpsDelMovil() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }), () => resolve(null),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60e3 });
  });
}

async function tokenSesion(supabase) {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

// --- Elegir una captura del diario (desde /comunidad) ------------------------------
export async function elegirCaptura(supabase) {
  const { data } = await supabase.from("capturas")
    .select("id,especie,talla_cm,peso_g,devuelta,cebo,lat,lon,creado_en,salida:salidas_pesca(fecha,lat,lon),captura_fotos(foto_path,orden)")
    .order("creado_en", { ascending: false }).limit(30);
  const capturas = data || [];
  const rutas = capturas.map((c) => (c.captura_fotos || []).sort((a, b) => a.orden - b.orden)[0]?.foto_path).filter(Boolean);
  const urls = {};
  if (rutas.length) {
    const { data: f } = await supabase.storage.from("capturas-fotos").createSignedUrls(rutas, 3600);
    for (const x of f || []) if (x.signedUrl) urls[x.path] = x.signedUrl;
  }
  return new Promise((resolve) => {
    const caja = ventana(`<h2 id="cvcElegirTitulo">${esc(t("comunidad.pub.titulo"))}</h2>
      ${capturas.length ? `<p>${esc(t("comunidad.pub.elige"))}</p>` : `<p>${esc(t("comunidad.pub.sin_capturas"))}</p>`}
      <div class="cvc-lista">${capturas.map((c, i) => {
        const ruta = (c.captura_fotos || [])[0]?.foto_path;
        return `<button type="button" data-i="${i}">${urls[ruta] ? `<img src="${esc(urls[ruta])}" alt="">` : `<span class="mini" aria-hidden="true">🐟</span>`}
          <span>${esc(c.especie)}${c.talla_cm ? ` · ${esc(window.I18n.centimetros(Number(c.talla_cm)))}` : ""}<small>${esc(c.salida?.fecha ? window.I18n.fechaNumerica(`${c.salida.fecha}T00:00`) : "")}</small></span></button>`;
      }).join("")}</div>
      <a class="cvc-nueva" href="/diario.html">${esc(t("comunidad.pub.nueva"))}</a>
      <div class="cvc-botones"><button type="button" class="cvc-cancelar">${esc(t("comun.cancelar"))}</button></div>`, "cvcElegirTitulo");
    caja.querySelector(".cvc-cancelar").addEventListener("click", () => { cerrarVentana(); resolve(null); });
    caja.querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => resolve(capturas[Number(b.dataset.i)])));
  });
}

// --- Publicar ------------------------------------------------------------------------
// captura: fila de capturas con salida {fecha, lat, lon} y captura_fotos.
// Devuelve { ok, id } | { ok: false, motivo }.
export async function publicarCaptura({ supabase, usuario, captura, alTerminar = () => {} }) {
  const especies = await cargarEspecies();
  const especie = especieDeNombre(especies, captura.especie);
  // Especie escrita a mano: la ventana «¿Falta tu especie?» (especie-nueva.js)
  // para que la añadamos; sumará escamas en cuanto esté.
  if (!especie) {
    if (window.abrirEspecieNueva) window.abrirEspecieNueva({ nombre: captura.especie || "", punto: captura.salida || null });
    else mostrarAviso(t("comunidad.pub.especie_otra"));
    return { ok: false, motivo: "especie" };
  }

  let { disponible, cons } = await leerConsentimiento(supabase, usuario.id);
  if (!disponible) { mostrarAviso(t("comunidad.no_disponible")); return { ok: false, motivo: "no_disponible" }; }
  if (!cons || cons.version !== VERSION_CONDICIONES) {
    cons = await pedirConsentimiento(supabase, { actual: cons });
    if (!cons) return { ok: false, motivo: "cancelado" };
  }

  const salida = captura.salida || {};
  const punto = Number.isFinite(captura.lat) ? { lat: captura.lat, lon: captura.lon } : null;
  const puntoSalida = Number.isFinite(salida.lat) ? { lat: salida.lat, lon: salida.lon } : null;
  const nombre = window.I18n.nombre ? window.I18n.nombre(especie) : captura.especie;
  const normaDe = (u) => comprobarNorma(especie, { lat: u?.lat, lon: u?.lon, fecha: salida.fecha, talla: captura.talla_cm });
  let ubic = elegirUbicacion({ punto, salida: puntoSalida });
  let norma = normaDe(ubic);
  if (!norma.ok) { mostrarDevuelvelo(textoDevuelvelo(norma, { especie: nombre, talla: captura.talla_cm })); return { ok: false, motivo: "devuelvelo" }; }

  const fotoDiario = (captura.captura_fotos || []).sort((a, b) => a.orden - b.orden)[0]?.foto_path || null;
  let urlDiario = null;
  if (fotoDiario) {
    const { data } = await supabase.storage.from("capturas-fotos").createSignedUrl(fotoDiario, 3600);
    urlDiario = data?.signedUrl || null;
  }
  let fotoNueva = null; // File elegido aquí
  let urlNueva = null;
  // Escamas: competir por el récord (solo si está encendido y participa).
  const escamasOn = (await estadoEscamas()).activo;
  const mi = escamasOn ? await miEscamas(supabase) : null;
  const competir = escamasOn && mi?.participa === true;
  const devuelta = captura.devuelta === true;

  const caja = ventana(`<h2 id="cvcPubTitulo">${esc(t("comunidad.pub.titulo"))}</h2>
    <div class="cvc-foto"></div>
    <input type="file" accept="image/*" class="cvc-file" hidden aria-label="${esc(t("comunidad.pub.otra_foto"))}">
    <div class="cvc-datos"><span>${esc(especie.emoji || "🐟")} ${esc(nombre)}</span>${captura.talla_cm ? `<span>📏 ${esc(window.I18n.centimetros(Number(captura.talla_cm)))}</span>` : ""}${captura.cebo ? `<span>🪱 ${esc(captura.cebo)}</span>` : ""}${salida.fecha ? `<span>📅 ${esc(window.I18n.fechaNumerica(`${salida.fecha}T00:00`))}</span>` : ""}</div>
    <p style="font-size:12.5px">${esc(t("comunidad.pub.datos"))}</p>
    <label class="cvc-et" for="cvcComentario">${esc(t("comunidad.pub.comentario"))}</label>
    <textarea id="cvcComentario" maxlength="1000" placeholder="${esc(t("comunidad.pub.comentario_ph"))}"></textarea>
    ${competir ? `<details class="cvc-record"><summary>${esc(t("escamas.rec.competir"))}</summary>
      <small>${esc(t(devuelta ? "escamas.rec.ayuda_devuelta" : "escamas.rec.ayuda"))}</small>
      <div class="fila"><label>${esc(t("escamas.rec.largo"))}<input type="number" id="cvcLargo" inputmode="decimal" min="1" max="399" step="0.5" value="${captura.talla_cm ? esc(captura.talla_cm) : ""}"></label>
        ${devuelta ? "" : `<label>${esc(t("escamas.rec.peso"))}<input type="number" id="cvcPeso" inputmode="decimal" min="0.01" max="999" step="0.01" value="${captura.peso_g ? esc(Number(captura.peso_g) / 1000) : ""}"></label>`}</div>
      ${devuelta ? "" : `<label class="bascula" for="cvcBascula">${esc(t("escamas.rec.bascula"))}</label><input type="file" id="cvcBascula" accept="image/*">`}
      <small>${esc(t("escamas.rec.privada"))}</small></details>` : ""}
    <p class="cvc-ubic"></p>
    <p class="cvc-estado" role="status"></p>
    <div class="cvc-botones"><button type="button" class="cvc-cancelar">${esc(t("comun.cancelar"))}</button>
      <button type="button" class="cvc-si">${esc(t("comunidad.pub.publicar"))}</button></div>`, "cvcPubTitulo");
  const marco = caja.querySelector(".cvc-foto");
  const file = caja.querySelector(".cvc-file");
  const estado = caja.querySelector(".cvc-estado");
  const pintarFoto = () => {
    const u = urlNueva || urlDiario;
    marco.innerHTML = `${u ? `<img src="${esc(u)}" alt="${esc(t("diario.foto_de", { especie: nombre }))}">` : `<span class="sin">${esc(t("comunidad.pub.sin_foto"))}</span>`}
      <button type="button" class="cvc-otra">${esc(t("comunidad.pub.otra_foto"))}</button>`;
    marco.querySelector(".cvc-otra").addEventListener("click", () => file.click());
  };
  const pintarUbic = () => {
    const zona = ubic ? nombreDeZona(zonaCercana(ubic.lat, ubic.lon), window.I18n.idioma?.() || "es") : "";
    const el = caja.querySelector(".cvc-ubic");
    el.innerHTML = `${esc(t(cons.guardar_ubicacion ? "comunidad.pub.ubic_si" : "comunidad.pub.ubic_no", { zona: zona || t("comunidad.pub.sin_zona") }))} <button type="button">${esc(t("comunidad.pub.ubic_cambiar"))}</button>`;
    el.querySelector("button").addEventListener("click", async () => {
      const nuevo = await pedirConsentimiento(supabase, { actual: cons });
      // Volver a esta ventana con lo elegido (la de condiciones la sustituyó).
      if (nuevo) cons = nuevo;
      publicarCaptura({ supabase, usuario, captura, alTerminar });
    });
  };
  pintarFoto();
  pintarUbic();
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    fotoNueva = f;
    if (urlNueva) URL.revokeObjectURL(urlNueva);
    urlNueva = URL.createObjectURL(f);
    const exif = leerGpsExif(await f.arrayBuffer());
    if (exif) {
      ubic = elegirUbicacion({ exif, punto, salida: puntoSalida });
      norma = normaDe(ubic);
    }
    pintarFoto();
    pintarUbic();
  });
  caja.querySelector(".cvc-cancelar").addEventListener("click", cerrarVentana);

  return new Promise((resolve) => {
    caja.querySelector(".cvc-si").addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (!fotoNueva && !urlDiario) { estado.className = "cvc-estado error"; estado.textContent = t("comunidad.pub.sin_foto"); return; }
      if (!norma.ok) { mostrarDevuelvelo(textoDevuelvelo(norma, { especie: nombre, talla: captura.talla_cm })); return resolve({ ok: false, motivo: "devuelvelo" }); }
      btn.disabled = true;
      estado.className = "cvc-estado"; estado.textContent = t("comunidad.pub.enviando");
      try {
        if (!ubic) ubic = elegirUbicacion({ gps: await gpsDelMovil() });
        const origen = fotoNueva || await (await fetch(urlDiario)).blob();
        // Escamas: fecha y GPS de la foto ORIGINAL (antes de quitarle el EXIF);
        // al servidor solo van fecha_ok y el punto. El dHash, de la recodificada.
        const indicadores = escamasOn ? await indicadoresFoto(origen) : null;
        const limpia = await recodificarSinExif(origen);
        const dhash = escamasOn ? await dhashFoto(limpia) : null;
        const ruta = `${usuario.id}/${captura.id}-${Date.now()}.jpg`;
        const { error: errSubida } = await supabase.storage.from(BUCKET).upload(ruta, limpia, { contentType: "image/jpeg", upsert: false });
        if (errSubida) throw errSubida;
        const token = await tokenSesion(supabase);
        const r = await fetch("/comunidad-publicar", {
          method: "POST",
          headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            tipo: "captura", especie_id: especie.id, captura_id: captura.id, foto_path: ruta,
            texto: caja.querySelector("#cvcComentario").value.trim() || null,
            lat: ubic?.lat ?? null, lon: ubic?.lon ?? null, guardar_ubicacion: cons.guardar_ubicacion === true,
            ...(indicadores ? { escamas: { ...indicadores, dhash } } : {}),
          }),
        });
        const j = await r.json().catch(() => ({}));
        if (r.status === 422 && j.error === "devuelvelo") {
          await supabase.storage.from(BUCKET).remove([ruta]);
          mostrarDevuelvelo(textoDevuelvelo(j, { especie: nombre, talla: captura.talla_cm }));
          return resolve({ ok: false, motivo: "devuelvelo" });
        }
        if (!r.ok) {
          await supabase.storage.from(BUCKET).remove([ruta]);
          throw new Error(j.error || `HTTP ${r.status}`);
        }
        const rec = competir && caja.querySelector(".cvc-record")?.open ? await competirRecord({ supabase, usuario, caja, captura, publicacionId: j.id, estado }) : null;
        mostrarAviso(rec ? `${t("comunidad.enviado")} ${rec}` : t("comunidad.enviado"), "✅");
        alTerminar(j);
        resolve({ ok: true, id: j.id });
      } catch (e) {
        console.error("comunidad: publicar", e);
        btn.disabled = false;
        estado.className = "cvc-estado error"; estado.textContent = t("comunidad.error");
      }
    });
  });
}

// Escamas: récord por especie. Sube la foto de la báscula (recodificada, sin
// EXIF; nunca se muestra) y pide la verificación a /identificar-captura
// (modo «record»). Devuelve el texto del resultado o null.
async function competirRecord({ supabase, usuario, caja, captura, publicacionId, estado }) {
  const largo = Number(caja.querySelector("#cvcLargo")?.value);
  if (!(largo > 0)) return null;
  estado.textContent = t("escamas.rec.verificando");
  try {
    let fotoBascula = null;
    const f = caja.querySelector("#cvcBascula")?.files?.[0];
    if (f) {
      fotoBascula = `${usuario.id}/bascula-${captura.id}-${Date.now()}.jpg`;
      const { error } = await supabase.storage.from(BUCKET).upload(fotoBascula, await recodificarSinExif(f), { contentType: "image/jpeg", upsert: false });
      if (error) throw error;
    }
    const peso = Number(caja.querySelector("#cvcPeso")?.value);
    const r = await fetch("/identificar-captura", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${await tokenSesion(supabase)}` },
      body: JSON.stringify({ modo: "record", publicacion_id: publicacionId, largo_cm: largo, peso_kg: peso > 0 ? peso : null, foto_bascula: fotoBascula }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return t("escamas.rec.no_disponible");
    if (j.ok) return t("escamas.rec.ok");
    return t("escamas.rec.no_ok", { motivos: (j.motivos || []).map((m) => t(`escamas.rec.motivo.${m}`)).join(" · ") });
  } catch (e) {
    console.error("escamas: récord", e);
    return t("escamas.rec.no_disponible");
  }
}

export function mostrarAviso(texto, icono = "🎣") {
  const caja = ventana(`<div class="cvc-devuelve"><div style="font-size:44px" aria-hidden="true">${icono}</div>
    <h2 id="cvcAvisoTitulo" style="font-size:18px">${esc(texto)}</h2>
    <div class="cvc-botones" style="justify-content:center"><button type="button" class="cvc-si">${esc(t("comunidad.dev.ok"))}</button></div></div>`, "cvcAvisoTitulo");
  caja.querySelector(".cvc-si").addEventListener("click", cerrarVentana);
}

// Captura del diario ya publicada y editada (talla o especie): la base de
// datos la ha vuelto a «pendiente»; esto pide otra revisión (nuevo email).
export async function pedirRevision(supabase, capturaId, especieId) {
  try {
    const token = await tokenSesion(supabase);
    await fetch("/comunidad-publicar", {
      method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tipo: "captura", captura_id: capturaId, especie_id: especieId, revisar: true }),
    });
  } catch { /* la publicación queda pendiente igualmente */ }
}

