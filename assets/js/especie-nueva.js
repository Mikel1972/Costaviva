// assets/js/especie-nueva.js — «🐟 ¿Falta tu especie? Envíanosla y la
// añadimos» (2026-12-24, Mikel: «Si es una especie que no está, botón para
// enviárnosla y la creamos»). CLAUDE.md, «¿Falta tu especie?».
//
// - Se abre desde el diario (bajo «Otra» del desplegable de especie y con la
//   última opción del desplegable) y desde la rejilla «Buscar especie» de la
//   Comunidad (al final y cuando la búsqueda no encuentra ninguna):
//   window.abrirEspecieNueva({ nombre, punto, foto }) o cualquier botón
//   [data-especie-nueva] (con data-nombre).
// - Ventana corta: nombre común (obligatorio, con lo que buscó), científico
//   (opcional), zona (la de la salida o la guardada del usuario) y foto
//   opcional (la de la captura si viene del diario). La foto se redibuja en un
//   canvas a ≤ 1000 px: sale sin EXIF, sin GPS.
// - POST /especie-nueva (functions/especie-nueva.js): va al buzón de «Ideas y
//   mejoras» con su límite anti-spam y le llega a Mikel por email con la foto.
// Sin on*= (CSP): addEventListener. Textos especie_nueva.* en es/en/pt.

import { zonaCercana, nombreDeZona } from "./comunidad-logica.js";
import { leerCentro, CLAVE_CENTRO } from "./hoy-zona.js";
import { sesionGuardada } from "./buzon.js";
import { MAX_NOMBRE, MAX_CIENTIFICO, MAX_ZONA, LADO_FOTO } from "./especie-nueva-logica.js";

const t = (k, d, vars) => {
  const v = window.I18n?.t(k, vars);
  return v && v !== k ? v : d;
};
const idioma = () => String(window.I18n?.idioma?.() || document.documentElement.lang || "es").slice(0, 2);

// Zona que se prellena: la del punto de la salida; si no, la guardada del
// usuario (bienvenida, tabla, GPS: cv-tabla-centro).
export function zonaPrellenada(punto) {
  let id = punto ? zonaCercana(Number(punto.lat), Number(punto.lon)) : null;
  if (!id) {
    try {
      const c = leerCentro(localStorage.getItem(CLAVE_CENTRO));
      id = c ? zonaCercana(c.lat, c.lon) : null;
    } catch { id = null; }
  }
  return id ? nombreDeZona(id, idioma()) || "" : "";
}

// JPEG nuevo dibujado en un canvas: sin EXIF (ni GPS, ni modelo, ni hora).
async function fotoSinExif(blob) {
  const bitmap = await createImageBitmap(blob);
  const escala = Math.min(1, LADO_FOTO / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * escala));
  canvas.height = Math.max(1, Math.round(bitmap.height * escala));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL("image/jpeg", 0.82).replace(/^data:image\/jpeg;base64,/, "");
}

function css() {
  if (document.getElementById("especie-nueva-css")) return;
  const s = document.createElement("style");
  s.id = "especie-nueva-css";
  s.textContent = `
    .esp-nueva-enlace { display: block; width: 100%; margin: 10px 0 0; padding: 12px 14px; min-height: 44px; box-sizing: border-box;
      border: 2px dashed var(--linea, #d7dde8); border-radius: 12px; background: transparent; color: var(--acento, #E8562A);
      font: 700 14px/1.3 var(--f-texto, system-ui); text-align: left; cursor: pointer; }
    .esp-nueva-enlace:hover, .esp-nueva-enlace:focus-visible { border-color: var(--acento, #E8562A); }
    .esp-nueva-fondo { position: fixed; inset: 0; z-index: 3650; background: rgba(5, 15, 35, 0.6); display: flex; align-items: flex-end; justify-content: center; }
    @media (min-width: 640px) { .esp-nueva-fondo { align-items: center; } }
    .esp-nueva { background: var(--superficie, #fff); color: var(--tinta, #0F2A8F); width: 100%; max-width: 480px; max-height: 92dvh; overflow-y: auto;
      border-radius: 18px 18px 0 0; padding: 18px 16px max(16px, env(safe-area-inset-bottom)); box-sizing: border-box; font-family: var(--f-texto, system-ui); }
    @media (min-width: 640px) { .esp-nueva { border-radius: 18px; padding: 22px; } }
    .esp-nueva h2 { font: 700 19px/1.2 var(--f-titulo, system-ui); margin: 0 0 6px; }
    .esp-nueva p { margin: 0 0 12px; font-size: 14px; line-height: 1.45; color: var(--tinta-2, #33415c); }
    .esp-nueva label { display: block; font-weight: 700; font-size: 14px; margin: 10px 0 4px; }
    .esp-nueva input[type=text] { width: 100%; box-sizing: border-box; border: 2px solid var(--linea, #d7dde8); border-radius: 12px;
      padding: 10px 12px; font: 16px/1.3 var(--f-texto, system-ui); color: inherit; background: var(--fondo, #fff); min-height: 44px; }
    .esp-nueva .esp-nueva-etiqueta { display: block; font-weight: 700; font-size: 14px; margin: 10px 0 4px; }
    .esp-nueva .esp-nueva-elegir { display: flex; align-items: center; margin: 0; min-height: 44px; padding: 0 14px; box-sizing: border-box; cursor: pointer;
      border: 2px solid var(--linea, #d7dde8); border-radius: 12px; font-weight: 600; font-size: 15px; position: relative; }
    .esp-nueva .esp-nueva-elegir:focus-within { border-color: var(--acento, #E8562A); }
    .esp-nueva .esp-nueva-elegir input { position: absolute; inset: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
    .esp-nueva .esp-nueva-foto { display: flex; align-items: center; gap: 12px; margin: 4px 0 0; font-weight: 400; font-size: 15px; min-height: 44px; cursor: pointer; }
    .esp-nueva .esp-nueva-foto input { width: 20px; height: 20px; margin: 0; accent-color: var(--acento, #E8562A); }
    .esp-nueva .esp-nueva-foto img { width: 56px; height: 56px; object-fit: cover; border-radius: 10px; }
    .esp-nueva .esp-nueva-pie { font-size: 12.5px; margin-top: 12px; }
    .esp-nueva-estado { font-weight: 600; min-height: 1em; }
    .esp-nueva-estado.error { color: var(--peligro, #b42318) !important; }
    .esp-nueva-botones { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
    .esp-nueva-botones button { min-height: 44px; border-radius: 999px; padding: 0 20px; font: 700 15px/1 var(--f-texto, system-ui); cursor: pointer; }
    .esp-nueva-cancelar { background: transparent; border: 2px solid var(--linea, #d7dde8); color: inherit; }
    .esp-nueva-enviar { border: 0; color: #fff; background: linear-gradient(90deg, #E8562A, #7B2FF7); }
    .esp-nueva-enviar:disabled { opacity: 0.5; cursor: default; }
    .esp-nueva-gracias { text-align: center; padding: 18px 0 6px; }
    .esp-nueva-gracias .icono { font-size: 48px; line-height: 1; margin-bottom: 10px; }
  `;
  document.head.appendChild(s);
}

// Texto del botón (para pintarlo desde el diario y la Comunidad).
export const textoBoton = () => t("especie_nueva.boton", "🐟 ¿Falta tu especie? Envíanosla y la añadimos");

let abierta = null;
function cerrar() {
  if (!abierta) return;
  abierta.fondo.remove();
  if (abierta.urlFoto) URL.revokeObjectURL(abierta.urlFoto);
  abierta.anterior?.focus?.();
  abierta = null;
  document.documentElement.style.overflow = "";
}

export function abrirEspecieNueva({ nombre = "", punto = null, foto = null } = {}) {
  if (abierta) return;
  css();
  const fotoCaptura = foto instanceof Blob && /^image\//.test(foto.type || "image/") ? foto : null;
  const urlFoto = fotoCaptura ? URL.createObjectURL(fotoCaptura) : null;
  const fondo = document.createElement("div");
  fondo.className = "esp-nueva-fondo";
  fondo.innerHTML = `
    <div class="esp-nueva" role="dialog" aria-modal="true" aria-labelledby="espNuevaTitulo">
      <h2 id="espNuevaTitulo"></h2>
      <p class="esp-nueva-intro"></p>
      <form class="esp-nueva-form" novalidate>
        <label for="espNuevaNombre" class="l-nombre"></label>
        <input type="text" id="espNuevaNombre" maxlength="${MAX_NOMBRE}" required autocomplete="off">
        <label for="espNuevaCientifico" class="l-cientifico"></label>
        <input type="text" id="espNuevaCientifico" maxlength="${MAX_CIENTIFICO}" autocomplete="off" autocapitalize="off" spellcheck="false">
        <label for="espNuevaZona" class="l-zona"></label>
        <input type="text" id="espNuevaZona" maxlength="${MAX_ZONA}" autocomplete="off">
        ${fotoCaptura
          ? `<label class="esp-nueva-foto"><input type="checkbox" id="espNuevaUsarFoto" checked><img alt=""><span></span></label>`
          : `<span class="l-foto esp-nueva-etiqueta"></span><label class="esp-nueva-elegir"><input type="file" id="espNuevaFoto" accept="image/*"><span></span></label>`}
        <p class="esp-nueva-pie"></p>
        <p class="esp-nueva-estado" role="status"></p>
        <div class="esp-nueva-botones">
          <button type="button" class="esp-nueva-cancelar"></button>
          <button type="submit" class="esp-nueva-enviar"></button>
        </div>
      </form>
    </div>`;
  const $ = (sel) => fondo.querySelector(sel);
  $("#espNuevaTitulo").textContent = t("especie_nueva.titulo", "🐟 Envíanos tu especie");
  $(".esp-nueva-intro").textContent = t("especie_nueva.intro", "La revisamos y la añadimos a la lista.");
  $(".l-nombre").textContent = t("especie_nueva.nombre", "Nombre común");
  $(".l-cientifico").textContent = t("especie_nueva.cientifico", "Nombre científico (opcional)");
  $(".l-zona").textContent = t("especie_nueva.zona", "Zona");
  $("#espNuevaCientifico").placeholder = t("especie_nueva.cientifico_ph", "p. ej. Dicentrarchus labrax");
  $("#espNuevaZona").placeholder = t("especie_nueva.zona_ph", "p. ej. Bizkaia");
  if (fotoCaptura) {
    $(".esp-nueva-foto img").src = urlFoto;
    $(".esp-nueva-foto span").textContent = t("especie_nueva.usar_foto", "Enviar también la foto de tu captura");
  } else {
    $(".l-foto").textContent = t("especie_nueva.foto", "Foto (opcional)");
    const textoElegir = $(".esp-nueva-elegir span");
    textoElegir.textContent = t("especie_nueva.anadir_foto", "📷 Añadir una foto");
    $("#espNuevaFoto").addEventListener("change", (ev) => {
      textoElegir.textContent = ev.target.files?.length ? t("especie_nueva.foto_lista", "📷 Foto lista") : t("especie_nueva.anadir_foto", "📷 Añadir una foto");
    });
  }
  $(".esp-nueva-pie").textContent = t("especie_nueva.pie", "Te avisamos por email cuando esté. La foto viaja sin ubicación.");
  $(".esp-nueva-cancelar").textContent = t("comun.cancelar", "Cancelar");
  const enviar = $(".esp-nueva-enviar");
  enviar.textContent = t("especie_nueva.enviar", "Enviar");
  const campoNombre = $("#espNuevaNombre");
  campoNombre.value = String(nombre || "").trim().slice(0, MAX_NOMBRE);
  $("#espNuevaZona").value = zonaPrellenada(punto);

  const estado = $(".esp-nueva-estado");
  const avisar = (clave, defecto, error = false) => { estado.textContent = t(clave, defecto); estado.classList.toggle("error", error); };
  const gracias = () => {
    const caja = $(".esp-nueva");
    caja.innerHTML = `<div class="esp-nueva-gracias"><div class="icono" aria-hidden="true">🐟</div><h2 id="espNuevaTitulo"></h2><div class="esp-nueva-botones" style="justify-content:center"><button type="button" class="esp-nueva-enviar"></button></div></div>`;
    caja.querySelector("h2").textContent = t("especie_nueva.gracias", "¡Gracias! La revisamos y te avisamos cuando esté.");
    const b = caja.querySelector("button");
    b.textContent = t("comun.cerrar", "Cerrar");
    b.addEventListener("click", cerrar);
    b.focus();
  };

  campoNombre.addEventListener("input", () => { estado.textContent = ""; });
  $(".esp-nueva-cancelar").addEventListener("click", cerrar);
  fondo.addEventListener("click", (e) => { if (e.target === fondo) cerrar(); });
  fondo.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
  $(".esp-nueva-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombreEnviado = campoNombre.value.trim();
    if (!nombreEnviado) { avisar("especie_nueva.falta_nombre", "Escribe el nombre de la especie.", true); campoNombre.focus(); return; }
    if (navigator.onLine === false) { avisar("especie_nueva.sin_red", "Envíala en cuanto vuelvas a tener cobertura: lo escrito se queda aquí.", true); return; }
    const sesion = sesionGuardada();
    if (!sesion) { avisar("especie_nueva.sin_sesion", "Vuelve a entrar en tu cuenta para enviarla.", true); return; }
    enviar.disabled = true;
    avisar("especie_nueva.enviando", "Enviando…");
    let fotoB64 = null;
    const elegida = fotoCaptura
      ? ($("#espNuevaUsarFoto").checked ? fotoCaptura : null)
      : $("#espNuevaFoto").files?.[0] || null;
    if (elegida) { try { fotoB64 = await fotoSinExif(elegida); } catch { fotoB64 = null; } }
    let res = "error";
    try {
      const r = await fetch("/especie-nueva", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${sesion.token}` },
        body: JSON.stringify({
          nombre: nombreEnviado, cientifico: $("#espNuevaCientifico").value, zona: $("#espNuevaZona").value,
          foto: fotoB64, idioma: idioma(), pagina: location.pathname,
        }),
      });
      const j = await r.json().catch(() => ({}));
      res = r.ok && j.ok ? "ok" : j.error || "error";
    } catch { res = navigator.onLine === false ? "sin_red" : "error"; }
    if (res === "ok") {
      try { window.dispatchEvent(new CustomEvent("cv-especie-enviada", { detail: { nombre: nombreEnviado } })); } catch { /* sin eventos */ }
      gracias();
      return;
    }
    enviar.disabled = false;
    if (res === "limite") avisar("especie_nueva.limite", "Hoy ya nos has escrito 10 veces: mañana podrás enviarla. Lo escrito se queda aquí.", true);
    else if (res === "no_disponible") avisar("especie_nueva.no_disponible", "Muy pronto podrás enviarla. Lo escrito se queda aquí.", true);
    else if (res === "sin_sesion") avisar("especie_nueva.sin_sesion", "Vuelve a entrar en tu cuenta para enviarla.", true);
    else if (res === "sin_red") avisar("especie_nueva.sin_red", "Envíala en cuanto vuelvas a tener cobertura: lo escrito se queda aquí.", true);
    else avisar("especie_nueva.error", "Vuelve a intentarlo en un momento. Lo escrito se queda aquí.", true);
  });

  abierta = { fondo, urlFoto, anterior: document.activeElement };
  document.body.appendChild(fondo);
  document.documentElement.style.overflow = "hidden";
  (campoNombre.value ? $("#espNuevaCientifico") : campoNombre).focus();
}

if (typeof document !== "undefined") {
  window.abrirEspecieNueva = abrirEspecieNueva;
  window.textoBotonEspecieNueva = textoBoton;
  css();
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-especie-nueva]");
    if (!b) return;
    e.preventDefault();
    abrirEspecieNueva({ nombre: b.dataset.nombre || "" });
  });
}
