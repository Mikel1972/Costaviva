// assets/js/navegador-app.js — navegador de dentro de una app (2026-12-19).
//
// Mikel probó en su iPhone lo que ve quien llega de un reel: Instagram abre
// costaviva.org en su propio navegador, sin la sesión de Google del móvil, y
// «Continuar con Google» pide email y contraseña a mano (casi todos se van).
// 30 visitas a /empieza, 4 clics y 0 altas el 19/12. Aquí:
//   - se detecta el navegador de dentro de Instagram, Facebook, Messenger,
//     TikTok, LinkedIn, Snapchat, Pinterest y X por el user agent;
//   - se marca <html class="navegador-app navegador-app-ios|android"> antes de
//     pintar (este script va en el <head>, sin esperar a nada); en el alta
//     el email va primero (el enlace funciona abierto en otro navegador:
//     flowType implicit, ver login.html);
//   - /empieza (2026-12-19, Mikel: «son complementarias, no vale»): UNA sola
//     llamada. Los enlaces a[data-cta-app] («Mira tu spot con un toque»)
//     abren su destino (/login?alta=1) directamente en el navegador del
//     sistema, con la línea [data-nota-navegador] «Se abrirá en Safari para
//     entrar en 1 toque» debajo; sin banner aparte;
//   - /login: una línea discreta [data-abrir-navegador] que abre la misma URL
//     (no otro botón que compita con el del alta);
//   - el destino lleva la query de esta página (utm, ref, lang) y, si faltan,
//     la fuente y la campaña del primer contacto. iOS con x-safari-https://
//     (iOS 17+); Android con un intent de Chrome y, si no, uno genérico. Si a
//     los 1,5 s seguimos aquí, se enseña cómo hacerlo a mano
//     ([data-pista-navegador] del mismo [data-cta-bloque], o todas).
// Sin módulos: script clásico, también para los tests (vm, test/navegador-app.test.js).
(function (g) {
  "use strict";

  // Orden importante: Messenger lleva también FBAN/FBAV.
  var APPS = [
    ["Messenger", /Messenger|FBMSG|MessengerForiOS|\bOrca-Android\b/i],
    ["Instagram", /Instagram/i],
    ["Facebook", /FBAN|FBAV|FB_IAB|FBIOS|FB4A/],
    ["TikTok", /musical_ly|TikTok|Bytedance|BytedanceWebview|\btrill_/i],
    ["LinkedIn", /LinkedInApp/i],
    ["Snapchat", /Snapchat/i],
    ["Pinterest", /Pinterest/i],
    ["X", /Twitter(?:Android)?\b/i],
  ];

  function sistema(ua) {
    if (/iPhone|iPad|iPod/.test(ua)) return "ios";
    if (/Android/.test(ua)) return "android";
    return "otro";
  }

  // { app: "Instagram", so: "ios" } o null si es un navegador normal.
  function detectar(ua) {
    ua = String(ua || "");
    for (var i = 0; i < APPS.length; i++) {
      if (APPS[i][1].test(ua)) return { app: APPS[i][0], so: sistema(ua) };
    }
    return null;
  }

  // Añade la fuente y la campaña del primer contacto (origen.js) si la URL no
  // trae utm_source: el otro navegador no tiene el localStorage de este.
  function conOrigen(href, origen) {
    var u = new URL(href);
    if (origen && origen.fuente && !u.searchParams.get("utm_source") && !u.searchParams.get("ref")) {
      u.searchParams.set("utm_source", String(origen.fuente));
      if (origen.campana) u.searchParams.set("utm_campaign", String(origen.campana));
    }
    return u.toString();
  }

  // Pasa a `href` los parámetros de esta página (utm_*, ref, lang...) que no
  // traiga: el otro navegador no sabe de dónde venía.
  function conQuery(href, search) {
    var u = new URL(href);
    new URLSearchParams(search || "").forEach(function (v, k) { if (!u.searchParams.has(k)) u.searchParams.set(k, v); });
    return u.toString();
  }

  // URL que abre `href` (https) en el navegador del sistema.
  //   "ios"          → x-safari-https://host/ruta?query#hash
  //   "android"      → intent de Chrome
  //   "android-otro" → intent genérico (el navegador por defecto)
  function urlSistema(href, modo) {
    var u = new URL(href);
    if (u.protocol !== "https:") return null;
    if (modo === "ios") return "x-safari-" + u.toString();
    var base = "intent://" + u.host + u.pathname + u.search + "#Intent;scheme=https;";
    if (modo === "android") return base + "package=com.android.chrome;end";
    if (modo === "android-otro") return base + "end";
    return null;
  }

  function leerOrigen() {
    try {
      var o = JSON.parse(g.localStorage.getItem("costaviva_origen") || "null");
      return o && typeof o === "object" ? o : null;
    } catch (e) { return null; }
  }

  function t(clave, vars, respaldo) {
    try { if (g.I18n && g.I18n.t) { var r = g.I18n.t(clave, vars); if (r && r !== clave) return r; } } catch (e) { /* respaldo */ }
    return respaldo;
  }

  var info = null;
  try { info = detectar(g.navigator && g.navigator.userAgent); } catch (e) { info = null; }
  // Solo en iPhone/iPad y Android: en el ordenador no hay a dónde mandarlo.
  if (info && info.so === "otro") info = null;

  // Abre `href` en el navegador del sistema; las pistas, dentro de `ambito`.
  function abrir(doc, href, ambito) {
    var pista = function () {
      var els = (ambito || doc).querySelectorAll("[data-pista-navegador]");
      for (var i = 0; i < els.length; i++) els[i].hidden = false;
    };
    var seguimosAqui = function () { return doc.visibilityState !== "hidden"; };
    var destino = conOrigen(conQuery(href, g.location.search), leerOrigen());
    if (info.so === "ios") {
      g.location.href = urlSistema(destino, "ios");
      g.setTimeout(function () { if (seguimosAqui()) pista(); }, 1500);
    } else {
      g.location.href = urlSistema(destino, "android");
      g.setTimeout(function () {
        if (!seguimosAqui()) return;
        g.location.href = urlSistema(destino, "android-otro");
        g.setTimeout(function () { if (seguimosAqui()) pista(); }, 1500);
      }, 1500);
    }
  }

  // Textos con el nombre de la app y del navegador (I18n.t; respaldo en español).
  function rellenar(doc) {
    var navegador = info.so === "ios" ? "Safari" : "Chrome";
    var v = { app: info.app, navegador: navegador };
    var poner = function (sel, clave, respaldo) {
      var els = doc.querySelectorAll(sel);
      for (var i = 0; i < els.length; i++) els[i].textContent = t(clave, v, respaldo);
    };
    poner("[data-navegador-titulo]", "navegador_app.titulo", "📲 Para entrar en 1 toque, ábrelo en " + navegador);
    poner("[data-nota-navegador]", "navegador_app.nota", "📲 Se abrirá en " + navegador + " para entrar en 1 toque");
    poner("[data-pista-navegador]", info.so === "ios" ? "navegador_app.pista_ios" : "navegador_app.pista_android",
      info.so === "ios" ? "Si no se abre: pulsa ··· arriba → «Abrir en el navegador»." : "Si no se abre: pulsa ⋮ arriba → «Abrir en el navegador».");
    var botones = doc.querySelectorAll("[data-abrir-navegador]");
    for (var i = 0; i < botones.length; i++) botones[i].addEventListener("click", function () { abrir(doc, g.location.href, doc); });
    var ctas = doc.querySelectorAll("a[data-cta-app]");
    for (var j = 0; j < ctas.length; j++) {
      ctas[j].addEventListener("click", function (ev) {
        ev.preventDefault();
        var a = ev.currentTarget;
        abrir(doc, a.href, (a.closest && a.closest("[data-cta-bloque]")) || doc);
      });
    }
  }

  g.CvNavegadorApp = { detectar: detectar, urlSistema: urlSistema, conOrigen: conOrigen, conQuery: conQuery, info: info };

  var doc = g.document;
  if (!info || !doc || !doc.documentElement) return;
  doc.documentElement.classList.add("navegador-app", "navegador-app-" + info.so);
  doc.documentElement.setAttribute("data-navegador-app", info.app);
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", function () { rellenar(doc); });
  else rellenar(doc);
})(typeof window !== "undefined" ? window : globalThis);
