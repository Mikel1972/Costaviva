// assets/js/buzon.js — «💬 Ideas y mejoras» (2026-12-06, Mikel: «igual
// deberíamos crear un textual para que nos sugieran ideas, propongan cosas o
// comenten fallos»; nombre y tipos elegidos por él).
//
// - Se abre desde el menú 👤 (#btnBuzon) y desde el enlace del pie de las
//   pantallas de la app ([data-buzon-abrir]): mapa (ficha del spot), diario,
//   alarma y grupos. Solo con sesión (las 4 páginas ya la exigen).
// - Ventana: tipo (🔧 Algo no va bien · 💬 ¿Algo más que quieras contarnos?,
//   que incluye las ideas: decisión de Mikel del 2026-12-06), texto de
//   hasta 2.000 caracteres y «Podéis responderme por email» (marcada).
//   Se guardan solos la página (sin query), el idioma, el tipo de
//   dispositivo, el navegador en corto y la versión de la app si la hay.
// - Va directo a la tabla public.sugerencias por la API REST de Supabase con
//   el token de la sesión (RLS: cada uno inserta y ve lo suyo). Sin cobertura
//   se guarda en la cola sin conexión de siempre (cola-sin-conexion.js, tipo
//   "sugerencia") y se envía sola al volver la señal o al abrir otra pantalla.
// - Sin la migración (tabla inexistente) dice «Todavía no disponible» y lo
//   escrito no se pierde: queda de borrador en este navegador.
// Sin on*= (CSP): todo con addEventListener. Textos en es/en/pt (buzon.*).

import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-publica.js";
import * as Cola from "./cola-sin-conexion.js";

export const MAX_TEXTO = 2000;
// Los que ofrece la ventana. La tabla admite también "idea" (primer diseño).
export const TIPOS = ["mejora", "otra"];
const TIPOS_BD = ["idea", "mejora", "otra"];
const CLAVE_SESION = "sb-imncbmizxkorotpeisic-auth-token";
const CLAVE_BORRADOR = "cv-buzon-borrador";

const t = (k, d, vars) => {
  const I = typeof window !== "undefined" ? window.I18n : null;
  const v = I && I.t(k, vars);
  return v && v !== k ? v : d;
};

// --- Lógica pura (test/buzon.test.js) ---------------------------------------

export function tipoDispositivo(ua = "") {
  const u = String(ua);
  if (/iPad|Tablet|Nexus (7|9|10)|SM-T\d|Kindle|Silk/i.test(u) || (/Android/i.test(u) && !/Mobile/i.test(u))) return "tableta";
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(u)) return "movil";
  return "ordenador";
}

// «Safari 18 · iOS 18», «Chrome 131 · Android 14», «Firefox 133 · Windows»…
// Solo nombre y versión mayor: nada que identifique a nadie.
export function navegadorCorto(ua = "") {
  const u = String(ua);
  const ver = (re) => (u.match(re) || [])[1];
  let nav = "Otro";
  if (/Edg\//.test(u)) nav = `Edge ${ver(/Edg\/(\d+)/) || ""}`;
  else if (/OPR\//.test(u)) nav = `Opera ${ver(/OPR\/(\d+)/) || ""}`;
  else if (/SamsungBrowser\//.test(u)) nav = `Samsung ${ver(/SamsungBrowser\/(\d+)/) || ""}`;
  else if (/FxiOS\//.test(u)) nav = `Firefox ${ver(/FxiOS\/(\d+)/) || ""}`;
  else if (/CriOS\//.test(u)) nav = `Chrome ${ver(/CriOS\/(\d+)/) || ""}`;
  else if (/Firefox\//.test(u)) nav = `Firefox ${ver(/Firefox\/(\d+)/) || ""}`;
  else if (/Chrome\//.test(u)) nav = `Chrome ${ver(/Chrome\/(\d+)/) || ""}`;
  else if (/Safari\//.test(u)) nav = `Safari ${ver(/Version\/(\d+)/) || ""}`;
  let so = "";
  if (/iPhone|iPad|iPod/.test(u)) so = `iOS ${(ver(/OS (\d+)_/) || "")}`;
  else if (/Android/.test(u)) so = `Android ${ver(/Android (\d+)/) || ""}`;
  else if (/Windows/.test(u)) so = "Windows";
  else if (/Mac OS X|Macintosh/.test(u)) so = "macOS";
  else if (/CrOS/.test(u)) so = "ChromeOS";
  else if (/Linux/.test(u)) so = "Linux";
  return [nav.trim(), so.trim()].filter(Boolean).join(" · ").slice(0, 80);
}

// La fila que se manda (sin estado ni nota: los pone la base de datos).
export function filaSugerencia({ tipo, texto, responder = true, usuario, pagina, idioma, ua, version }) {
  const limpio = String(texto || "").replace(/\r\n?/g, "\n").trim().slice(0, MAX_TEXTO);
  if (!limpio) return null;
  return {
    user_id: usuario,
    tipo: TIPOS_BD.includes(tipo) ? tipo : "otra",
    texto: limpio,
    responder: responder !== false,
    pagina: String(pagina || "").split(/[?#]/)[0].slice(0, 200) || null,
    idioma: ["es", "en", "pt"].includes(idioma) ? idioma : null,
    dispositivo: tipoDispositivo(ua),
    navegador: navegadorCorto(ua) || null,
    version_app: version ? String(version).slice(0, 40) : null,
  };
}

// Qué decir según la respuesta de Supabase.
//   ok | no_disponible (falta la migración) | limite | sin_sesion | error
export function clasificarRespuesta(status, cuerpo = "") {
  const c = String(cuerpo || "");
  if (status >= 200 && status < 300) return "ok";
  if (/limite_diario_sugerencias/.test(c)) return "limite";
  if (status === 404 || /PGRST205|42P01|does not exist|Could not find the table/i.test(c)) return "no_disponible";
  if (status === 401 || /JWT expired|PGRST30[0-3]/i.test(c)) return "sin_sesion";
  return "error";
}

// --- Envío -------------------------------------------------------------------

function leer(k) { try { return localStorage.getItem(k); } catch { return null; } }
function escribir(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } }

export function sesionGuardada() {
  try {
    const s = JSON.parse(leer(CLAVE_SESION) || "null");
    const token = s?.access_token || s?.currentSession?.access_token;
    const id = s?.user?.id || s?.currentSession?.user?.id;
    return token && id ? { token, id } : null;
  } catch { return null; }
}

// Devuelve el resultado de clasificarRespuesta; lanza si el fallo es de red.
export async function enviarFila(fila, { fetchImpl = globalThis.fetch, sesion = sesionGuardada() } = {}) {
  if (!sesion) return "sin_sesion";
  const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/sugerencias`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${sesion.token}`,
      "content-type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ ...fila, user_id: sesion.id }),
  });
  const cuerpo = r.ok ? "" : await r.text().catch(() => "");
  return clasificarRespuesta(r.status, cuerpo);
}

// Lo que quedó en la cola sin conexión. Las de otro usuario de este mismo
// móvil no se tocan (como en el diario).
export async function subirSugerenciasPendientes({ fetchImpl, sesion = sesionGuardada(), idb } = {}) {
  if (!sesion) return 0;
  return Cola.subirPendientes(async (item) => {
    if (item.tipo !== "sugerencia") return false;
    if (item.usuario && item.usuario !== sesion.id) return false;
    const res = await enviarFila(item.fila, { fetchImpl, sesion });
    return res === "ok";
  }, idb);
}

// --- Ventana -----------------------------------------------------------------

let abierta = null;

function css() {
  if (document.getElementById("buzon-css")) return;
  const s = document.createElement("style");
  s.id = "buzon-css";
  s.textContent = `
    .pie-buzon { text-align: center; margin: 18px 0 8px; }
    .enlace-buzon { background: none; border: 0; padding: 12px 10px; min-height: 44px; cursor: pointer;
      font: 600 13px/1.2 var(--f-texto, system-ui); color: var(--tinta-2); text-decoration: underline; text-underline-offset: 3px; }
    .enlace-buzon:hover, .enlace-buzon:focus-visible { color: var(--acento); }
    .buzon-fondo { position: fixed; inset: 0; z-index: 3600; background: rgba(5, 15, 35, 0.6); display: flex; align-items: flex-end; justify-content: center; }
    @media (min-width: 640px) { .buzon-fondo { align-items: center; } }
    .buzon { background: var(--superficie, #fff); color: var(--tinta, #0F2A8F); width: 100%; max-width: 520px; max-height: 92dvh; overflow-y: auto;
      border-radius: 18px 18px 0 0; padding: 18px 16px max(16px, env(safe-area-inset-bottom)); box-sizing: border-box; font-family: var(--f-texto, system-ui); }
    @media (min-width: 640px) { .buzon { border-radius: 18px; padding: 22px; } }
    .buzon h2 { font: 700 19px/1.2 var(--f-titulo, system-ui); margin: 0 0 6px; }
    .buzon p { margin: 0 0 12px; font-size: 14px; line-height: 1.45; color: var(--tinta-2, #33415c); }
    .buzon fieldset { border: 0; padding: 0; margin: 0 0 12px; display: grid; gap: 8px; }
    .buzon legend { font-weight: 700; font-size: 14px; margin-bottom: 8px; padding: 0; }
    .buzon-tipo { display: flex; align-items: center; gap: 10px; border: 2px solid var(--linea, #d7dde8); border-radius: 12px; padding: 11px 12px; font-size: 15px; font-weight: 600; cursor: pointer; min-height: 44px; box-sizing: border-box; }
    .buzon-tipo input { width: 18px; height: 18px; margin: 0; accent-color: var(--acento, #E8562A); }
    .buzon-tipo:has(input:checked) { border-color: var(--acento, #E8562A); background: var(--superficie-2, #f3f5f9); }
    .buzon textarea { width: 100%; min-height: 130px; box-sizing: border-box; border: 2px solid var(--linea, #d7dde8); border-radius: 12px; padding: 10px 12px;
      font: 16px/1.4 var(--f-texto, system-ui); color: inherit; background: var(--fondo, #fff); resize: vertical; }
    .buzon-contador { text-align: right; font-size: 12px !important; margin: 4px 0 10px !important; }
    .buzon-casilla { display: flex; align-items: center; gap: 10px; font-size: 15px; margin: 0 0 10px; min-height: 44px; cursor: pointer; }
    .buzon-casilla input { width: 20px; height: 20px; margin: 0; accent-color: var(--acento, #E8562A); }
    .buzon-rgpd { font-size: 12.5px !important; }
    .buzon-estado { font-weight: 600; min-height: 1em; }
    .buzon-estado.error { color: var(--peligro, #b42318) !important; }
    .buzon-botones { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
    .buzon-botones button { min-height: 44px; border-radius: 999px; padding: 0 20px; font: 700 15px/1 var(--f-texto, system-ui); cursor: pointer; }
    .buzon-cancelar { background: transparent; border: 2px solid var(--linea, #d7dde8); color: inherit; }
    .buzon-enviar { border: 0; color: #fff; background: linear-gradient(90deg, #E8562A, #7B2FF7); }
    .buzon-enviar:disabled { opacity: 0.5; cursor: default; }
    .buzon-gracias { text-align: center; padding: 18px 0 6px; }
    .buzon-gracias .icono { font-size: 48px; line-height: 1; margin-bottom: 10px; }
  `;
  document.head.appendChild(s);
}

function cerrar() {
  if (!abierta) return;
  abierta.remove();
  abierta = null;
  document.documentElement.style.overflow = "";
}

function idiomaActual() {
  const I = window.I18n;
  const i = (I && (I.idioma?.() || I.actual?.() || I.lang)) || document.documentElement.lang || "es";
  return String(i).slice(0, 2);
}

export function abrirBuzon() {
  if (typeof document === "undefined" || abierta) return;
  css();
  let borrador = {};
  try { borrador = JSON.parse(leer(CLAVE_BORRADOR) || "{}") || {}; } catch { borrador = {}; }
  const tipo0 = TIPOS.includes(borrador.tipo) ? borrador.tipo : "otra";
  const fondo = document.createElement("div");
  fondo.className = "buzon-fondo";
  fondo.innerHTML = `
    <div class="buzon" role="dialog" aria-modal="true" aria-labelledby="buzonTitulo">
      <h2 id="buzonTitulo"></h2>
      <p class="buzon-intro"></p>
      <form class="buzon-form" novalidate>
        <fieldset><legend></legend>
          ${TIPOS.map((k) => `<label class="buzon-tipo"><input type="radio" name="buzonTipo" value="${k}"${k === tipo0 ? " checked" : ""}><span></span></label>`).join("")}
        </fieldset>
        <textarea id="buzonTexto" maxlength="${MAX_TEXTO}" rows="5"></textarea>
        <p class="buzon-contador" aria-live="polite"></p>
        <label class="buzon-casilla"><input type="checkbox" id="buzonResponder"><span></span></label>
        <p class="buzon-rgpd"></p>
        <p class="buzon-estado" role="status"></p>
        <div class="buzon-botones">
          <button type="button" class="buzon-cancelar"></button>
          <button type="submit" class="buzon-enviar"></button>
        </div>
      </form>
    </div>`;
  const $ = (sel) => fondo.querySelector(sel);
  $("#buzonTitulo").textContent = t("buzon.titulo", "💬 Ideas y mejoras");
  $(".buzon-intro").textContent = t("buzon.intro", "¿Se te ocurre algo o hay algo que podamos hacer mejor? Cuéntanoslo.");
  $("legend").textContent = t("buzon.tipo", "¿Qué es?");
  const ETIQ = { mejora: ["buzon.tipo.mejora", "🔧 Algo no va bien"], otra: ["buzon.tipo.otra", "💬 ¿Algo más que quieras contarnos?"] };
  const AYUDA = { mejora: ["buzon.ayuda.mejora", "Cuéntanos qué pasó y en qué pantalla."], otra: ["buzon.ayuda.otra", "Ideas, propuestas, lo que sea."] };
  fondo.querySelectorAll(".buzon-tipo").forEach((l) => { const k = l.querySelector("input").value; l.querySelector("span").textContent = t(...ETIQ[k]); });
  const texto = $("#buzonTexto");
  const casilla = $("#buzonResponder");
  const estado = $(".buzon-estado");
  const enviar = $(".buzon-enviar");
  texto.setAttribute("aria-label", t("buzon.texto_aria", "Tu mensaje"));
  texto.value = typeof borrador.texto === "string" ? borrador.texto.slice(0, MAX_TEXTO) : "";
  casilla.checked = borrador.responder !== false;
  $(".buzon-casilla span").textContent = t("buzon.responder", "Podéis responderme por email");
  $(".buzon-rgpd").textContent = t("buzon.rgpd", "Guardamos tu mensaje para mejorar la app. Si marcas la casilla, podremos escribirte.");
  $(".buzon-cancelar").textContent = t("comun.cancelar", "Cancelar");
  enviar.textContent = t("buzon.enviar", "Enviar");

  const tipoElegido = () => fondo.querySelector("input[name=buzonTipo]:checked")?.value || "otra";
  const guardarBorrador = () => escribir(CLAVE_BORRADOR, JSON.stringify({ tipo: tipoElegido(), texto: texto.value, responder: casilla.checked }));
  const actualizar = () => {
    texto.placeholder = t(...AYUDA[tipoElegido()]);
    $(".buzon-contador").textContent = t("buzon.contador", `${texto.value.length}/${MAX_TEXTO}`, { n: texto.value.length });
  };
  const avisar = (clave, defecto, error = false) => { estado.textContent = t(clave, defecto); estado.classList.toggle("error", error); };
  const gracias = (clave, defecto) => {
    escribir(CLAVE_BORRADOR, null);
    const caja = $(".buzon");
    caja.innerHTML = `<div class="buzon-gracias"><div class="icono" aria-hidden="true">🎣</div><h2 id="buzonTitulo"></h2><p></p><div class="buzon-botones" style="justify-content:center"><button type="button" class="buzon-enviar"></button></div></div>`;
    caja.querySelector("h2").textContent = t("buzon.gracias", "¡Gracias! Lo leemos todo.");
    caja.querySelector("p").textContent = clave ? t(clave, defecto) : "";
    const b = caja.querySelector("button");
    b.textContent = t("comun.cerrar", "Cerrar");
    b.addEventListener("click", cerrar);
    b.focus();
  };

  fondo.querySelectorAll("input[name=buzonTipo]").forEach((r) => r.addEventListener("change", () => { actualizar(); guardarBorrador(); }));
  texto.addEventListener("input", () => { actualizar(); guardarBorrador(); estado.textContent = ""; });
  casilla.addEventListener("change", guardarBorrador);
  $(".buzon-cancelar").addEventListener("click", cerrar);
  fondo.addEventListener("click", (e) => { if (e.target === fondo) cerrar(); });
  fondo.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
  $(".buzon-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const sesion = sesionGuardada();
    const fila = filaSugerencia({
      tipo: tipoElegido(), texto: texto.value, responder: casilla.checked, usuario: sesion?.id,
      pagina: location.pathname, idioma: idiomaActual(), ua: navigator.userAgent,
      version: document.querySelector('meta[name="costaviva-version"]')?.content || window.COSTAVIVA_VERSION,
    });
    if (!fila) { avisar("buzon.vacio", "Escribe algo antes de enviar.", true); texto.focus(); return; }
    guardarBorrador();
    enviar.disabled = true;
    avisar("buzon.enviando", "Enviando…");
    const enCola = async () => {
      try {
        await Cola.encolar({ tipo: "sugerencia", usuario: sesion?.id, fila });
        gracias("buzon.en_cola", "Sin cobertura: lo enviaremos solo en cuanto vuelva la señal.");
      } catch {
        avisar("buzon.error", "No se ha podido enviar. Lo que has escrito se queda guardado; inténtalo de nuevo.", true);
        enviar.disabled = false;
      }
    };
    if (navigator.onLine === false) { await enCola(); return; }
    let res;
    try { res = await enviarFila(fila, { sesion }); } catch (err) {
      if (Cola.esFalloDeRed(err)) { await enCola(); return; }
      res = "error";
    }
    if (res === "ok") { gracias(); return; }
    enviar.disabled = false;
    if (res === "no_disponible") avisar("buzon.no_disponible", "Todavía no disponible. Lo que has escrito se queda guardado aquí; inténtalo más tarde.", true);
    else if (res === "limite") avisar("buzon.limite", "Has llegado al máximo de 10 mensajes en un día. Lo que has escrito se queda guardado; mañana podrás enviarlo.", true);
    else if (res === "sin_sesion") avisar("buzon.sin_sesion", "Tienes que volver a entrar en tu cuenta para enviarlo. Lo que has escrito se queda guardado.", true);
    else avisar("buzon.error", "No se ha podido enviar. Lo que has escrito se queda guardado; inténtalo de nuevo.", true);
  });

  document.body.appendChild(fondo);
  document.documentElement.style.overflow = "hidden";
  abierta = fondo;
  actualizar();
  (fondo.querySelector("input[name=buzonTipo]:checked") || texto).focus();
}

if (typeof document !== "undefined") {
  window.abrirBuzon = abrirBuzon;
  css(); // también el del enlace del pie (no va en costaviva.css: las páginas públicas no lo usan)
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("#btnBuzon, [data-buzon-abrir]")) {
      e.preventDefault();
      document.getElementById("cuentaMenuDropdown")?.classList.remove("visible", "abierto");
      abrirBuzon();
    }
  });
  // Lo que se quedó en la cola sin cobertura: al cargar y al volver la red.
  const sincronizar = () => { if (navigator.onLine !== false) subirSugerenciasPendientes().catch(() => {}); };
  window.addEventListener("online", sincronizar);
  setTimeout(sincronizar, 3000);
}
