// assets/js/avisos-movil.js — «🔔 Avisarme en el móvil» (2026-12-24, CLAUDE.md
// «El mar de tu finde y notificaciones push»).
//
// Notificaciones push web para el aviso de mar bueno y «El mar de tu finde».
// El permiso del navegador se pide SOLO cuando la persona pulsa el botón (o
// marca la casilla de notificación): nunca al cargar la página. Después:
// registra /sw.js (el service worker de la PWA, que pinta la notificación),
// se suscribe con la clave pública de VAPID (/push-clave) y guarda el
// dispositivo con la RPC guardar_push_suscripcion (solo su fila).
//
// iPhone/iPad: Safari solo deja recibir notificaciones a la app INSTALADA en
// la pantalla de inicio (iOS 16.4 o más). En Safari normal se enseña cómo
// instalarla en vez del botón (estadoPush → "ios_instalar").
//
// Lógica pura arriba (test/finde.test.js); la página la monta suscripcion.html.

const t = (k, v) => (globalThis.I18n?.t ? globalThis.I18n.t(k, v) : k);

export function plataformaDe(ua = "", maxTouchPoints = 0) {
  const u = String(ua);
  // iPadOS se presenta como un Mac: se distingue por la pantalla táctil.
  if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && maxTouchPoints > 1)) return "ios";
  if (/Android/.test(u)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(u)) return "escritorio";
  return "otro";
}

export function instalada(win = globalThis) {
  try {
    return win.navigator?.standalone === true || !!win.matchMedia?.("(display-mode: standalone)")?.matches;
  } catch {
    return false;
  }
}

// "ios_instalar" | "sin_soporte" | "denegado" | "disponible".
export function estadoPush(win = globalThis) {
  const nav = win.navigator || {};
  const ios = plataformaDe(nav.userAgent, nav.maxTouchPoints) === "ios";
  if (ios && !instalada(win)) return "ios_instalar";
  if (!("serviceWorker" in nav) || !("PushManager" in win) || !("Notification" in win)) return "sin_soporte";
  if (win.Notification.permission === "denied") return "denegado";
  return "disponible";
}

export function claveABytes(b64url) {
  const s = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

let configPush = null;
export function leerConfigPush(fetchImpl = globalThis.fetch) {
  if (!configPush) {
    configPush = fetchImpl("/push-clave", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { activo: false }))
      .catch(() => ({ activo: false }));
  }
  return configPush;
}

// ¿Este navegador ya está suscrito? (sin pedir nada).
export async function suscripcionActual(win = globalThis) {
  try {
    if (estadoPush(win) !== "disponible" || win.Notification.permission !== "granted") return null;
    const reg = await win.navigator.serviceWorker.getRegistration("/");
    return (await reg?.pushManager?.getSubscription()) || null;
  } catch {
    return null;
  }
}

// Pide el permiso, se suscribe y guarda el dispositivo. SOLO desde un clic.
// Devuelve "activo" | "denegado" | "ios_instalar" | "sin_soporte" | "error".
export async function activarPush({ supabase, win = globalThis, clave }) {
  const estado = estadoPush(win);
  if (estado !== "disponible") return estado;
  try {
    const permiso = await win.Notification.requestPermission();
    if (permiso !== "granted") return "denegado";
    await win.navigator.serviceWorker.register("/sw.js");
    const reg = await win.navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(clave) });
    const j = sub.toJSON();
    const { error } = await supabase.rpc("guardar_push_suscripcion", {
      p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth,
      p_plataforma: plataformaDe(win.navigator.userAgent, win.navigator.maxTouchPoints),
    });
    return error ? "error" : "activo";
  } catch (e) {
    console.warn("push:", e);
    return "error";
  }
}

// Monta el botón, el aviso de iPhone y el estado dentro de `raiz`
// (un <div data-push-raiz>). `alActivar()` se llama tras suscribirse (para
// encender la casilla de notificación de ese bloque). Devuelve un objeto con
// `asegurar()`: lo que llama la casilla antes de encenderse.
export async function montarPush(raiz, { supabase, win = globalThis, alActivar = () => {}, fetchImpl } = {}) {
  if (!raiz) return null;
  const config = await leerConfigPush(fetchImpl || win.fetch?.bind(win));
  if (!config?.activo || !config.clave) { raiz.hidden = true; return null; }
  raiz.hidden = false;
  raiz.replaceChildren();
  const boton = win.document.createElement("button");
  boton.type = "button";
  boton.className = "secundario boton-push";
  boton.textContent = t("push.boton");
  const ios = win.document.createElement("div");
  ios.className = "aviso-ios";
  ios.setAttribute("role", "note");
  const tituloIos = win.document.createElement("strong");
  tituloIos.textContent = t("push.ios_titulo");
  const pasos = win.document.createElement("ol");
  for (const k of ["push.ios_paso1", "push.ios_paso2", "push.ios_paso3"]) {
    const li = win.document.createElement("li");
    li.textContent = t(k);
    pasos.append(li);
  }
  ios.append(tituloIos, pasos);
  const estadoEl = win.document.createElement("p");
  estadoEl.className = "detalle estado-push";
  estadoEl.setAttribute("role", "status");
  raiz.append(boton, ios, estadoEl);

  const pintar = async () => {
    const estado = estadoPush(win);
    const sub = await suscripcionActual(win);
    ios.hidden = estado !== "ios_instalar";
    boton.hidden = estado !== "disponible" || !!sub;
    estadoEl.textContent = sub ? t("push.activo") : estado === "denegado" ? t("push.denegado") : estado === "sin_soporte" ? t("push.sin_soporte") : "";
    return { estado, sub };
  };
  const asegurar = async () => {
    const { estado, sub } = await pintar();
    if (sub) return true;
    // En iPhone sin instalar ya está el aviso con los pasos a la vista.
    if (estado !== "disponible") { estadoEl.textContent = estado === "ios_instalar" ? "" : t(`push.${estado}`); return false; }
    boton.disabled = true;
    estadoEl.textContent = t("push.pidiendo");
    const r = await activarPush({ supabase, win, clave: config.clave });
    boton.disabled = false;
    await pintar();
    if (r !== "activo") { estadoEl.textContent = t(r === "denegado" ? "push.denegado" : "push.error"); return false; }
    return true;
  };
  boton.addEventListener("click", async () => {
    if (await asegurar()) await alActivar();
  });
  await pintar();
  return { asegurar, pintar };
}
