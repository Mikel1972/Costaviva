// assets/js/escamas.js — «Escamas» en el navegador (2026-12-24, CLAUDE.md
// «Escamas»). Lo usan /comunidad (contador, ranking, récords, sellos) y la
// publicación de una captura (comunidad-publicar.js: verificación y récord).
// Aquí NO se calcula ningún punto: solo se enseña lo que devuelve Supabase
// (mi_escamas, escamas_ranking, escamas_records_tabla, escamas_sellos) y se
// leen de la foto ORIGINAL, antes de recodificarla y quitarle el EXIF, los
// indicadores que se mandan al servidor (fecha_ok y el punto GPS).
// Interruptor: /escamas → { activo } (ESCAMAS_ACTIVO, apagado por defecto).
// Sin on*= (CSP): addEventListener. Textos escamas.* en assets/i18n.

import { leerGpsExif } from "./comunidad-logica.js";
import { leerFechaExif, fechaExifOk, dhashDeGrises, grisesDeRgba, progresoNivel, VERSION_BASES } from "./escamas-logica.js";

const t = (k, v) => window.I18n.t(k, v);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const RUTA_BASES = { es: "/escamas-bases", en: "/en/scales-rules", pt: "/pt/regras-escamas" };

let estadoMemo = null;
export function estadoEscamas() {
  if (!estadoMemo) {
    estadoMemo = fetch("/escamas", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : { activo: false }))
      .then((j) => ({ activo: j?.activo === true }))
      .catch(() => ({ activo: false }));
  }
  return estadoMemo;
}

export async function miEscamas(supabase) {
  const { data, error } = await supabase.rpc("mi_escamas");
  return error ? null : data;
}

// Lo que se lee de la foto original: { fecha_ok, lat, lon }.
export async function indicadoresFoto(blob, ahora = Date.now()) {
  try {
    const buf = await blob.arrayBuffer();
    const gps = leerGpsExif(buf);
    return { fecha_ok: fechaExifOk(leerFechaExif(buf), ahora), lat: gps?.lat ?? null, lon: gps?.lon ?? null };
  } catch {
    return { fecha_ok: false, lat: null, lon: null };
  }
}

// dHash (64 bits, 16 hex) de la foto YA recodificada, para fotos repetidas.
export async function dhashFoto(blob) {
  try {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement("canvas");
    c.width = 9; c.height = 8;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, 9, 8);
    bmp.close?.();
    return dhashDeGrises(grisesDeRgba(ctx.getImageData(0, 0, 9, 8).data));
  } catch {
    return null;
  }
}
window.cvDhashFoto = dhashFoto; // para test/navegador/escamas.test.mjs

// Contador «🐟 120 escamas · Marinero» con la barra hacia el siguiente nivel.
export function htmlContador(mi) {
  const total = Number(mi?.total) || 0;
  const { nivel, siguiente, faltan, pct } = progresoNivel(total);
  const premio = (n) => t(`escamas.premio_${n.id}`);
  return `<div class="esc-cabeza"><span class="esc-total">🐟 ${esc(t("escamas.contador", { n: window.I18n.num ? window.I18n.num(total, 0) : total }))}</span>
      <span class="esc-nivel">${esc(t(`escamas.nivel.${nivel.id}`))}</span></div>
    <div class="esc-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(t("escamas.barra_aria"))}"><span style="width:${pct}%"></span></div>
    <p class="esc-sig">${siguiente ? esc(t("escamas.siguiente", { n: faltan, nivel: t(`escamas.nivel.${siguiente.id}`), premio: premio(siguiente) })) : esc(t("escamas.maximo"))}${Number(mi?.pendientes) > 0 ? ` · ${esc(t("escamas.pendientes", { n: mi.pendientes }))}` : ""}</p>`;
}

// Bases: casilla «Acepto las bases de Escamas y soy mayor de 18» y país.
export function pedirBases(supabase, { ventana, cerrar, paisInicial = "es" }) {
  return new Promise((resolve) => {
    const idioma = (window.I18n?.idioma?.() || "es").slice(0, 2);
    const caja = ventana(`
      <h2 id="escBasesTitulo">${esc(t("escamas.bases.titulo"))}</h2>
      <p class="cvc-resumen">${esc(t("escamas.bases.resumen"))}</p>
      <label class="cvc-casilla obligatoria"><input type="checkbox" id="escAcepto">
        <span>${t("escamas.bases.acepto_html", { url: RUTA_BASES[idioma] || RUTA_BASES.es })}</span></label>
      <label class="cvc-et" for="escPais">${esc(t("escamas.bases.pais"))}</label>
      <select id="escPais" class="esc-select">${["es", "pt", "nz"].map((p) => `<option value="${p}"${p === paisInicial ? " selected" : ""}>${esc(t(`escamas.pais.${p}`))}</option>`).join("")}</select>
      <p class="cvc-estado" role="status"></p>
      <div class="cvc-botones"><button type="button" class="cvc-cancelar">${esc(t("comun.cancelar"))}</button>
        <button type="button" class="cvc-si">${esc(t("escamas.bases.participar"))}</button></div>`, "escBasesTitulo");
    const estado = caja.querySelector(".cvc-estado");
    caja.querySelector("#escAcepto").addEventListener("change", () => { estado.className = "cvc-estado"; estado.textContent = ""; });
    caja.querySelector(".cvc-cancelar").addEventListener("click", () => { cerrar(); resolve(null); });
    caja.querySelector(".cvc-si").addEventListener("click", async () => {
      if (!caja.querySelector("#escAcepto").checked) {
        estado.className = "cvc-estado error"; estado.textContent = t("escamas.bases.falta");
        caja.querySelector("#escAcepto").focus();
        return;
      }
      const { data, error } = await supabase.rpc("escamas_aceptar_bases", { p_version: VERSION_BASES, p_mayor_18: true, p_pais: caja.querySelector("#escPais").value });
      if (error) {
        estado.className = "cvc-estado error";
        estado.textContent = t(/email/i.test(error.message || "") ? "escamas.bases.sin_email" : "comunidad.error");
        return;
      }
      cerrar();
      resolve(data);
    });
  });
}

// Sellos de una tarjeta de captura (Verificada ✓, 🌊 Devuelta, récord).
export function htmlSellos(s) {
  if (!s) return "";
  const out = [];
  if (s.verificada) out.push(`<span class="sello sello-ok">${esc(t("escamas.sello.verificada"))}</span>`);
  if (s.devuelta) out.push(`<span class="sello sello-agua">${esc(t("escamas.sello.devuelta"))}</span>`);
  if (s.record) out.push(`<span class="sello sello-record">${esc(t("escamas.sello.record"))}</span>`);
  if (s.record_mes) out.push(`<span class="sello sello-mes">${esc(t("escamas.sello.record_mes"))}</span>`);
  return out.length ? `<div class="sellos">${out.join("")}</div>` : "";
}
