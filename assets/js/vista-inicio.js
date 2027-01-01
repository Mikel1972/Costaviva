// assets/js/vista-inicio.js
// En el móvil la app abre primero la tabla (2026-12-09, Mikel: «en el móvil
// debiera aparecer primero la tabla»). Script clásico, sin red ni DOM al
// cargar: deja window.VistaInicio y apunta la elección de quien cambia de
// vista a mano (enlaces con data-vista-inicio="mapa" | "tabla": el
// interruptor «🗺️ Mapa | 📋 Tabla», el 📋 del mapa y la píldora «Tabla» del
// menú inferior), para no devolverle a la tabla cada vez que abre el mapa.
//
// La regla (debeIrATabla) es la misma que aplica index.html en su primer
// <script id="sin-sesion">, antes de bajar el mapa: con sesión, en la
// portada sin parámetros ni #ancla (los enlaces a un spot o a una región
// abren el mapa), en pantalla de móvil (≤ 720 px, el corte del menú
// inferior; en index.html se mira también screen.width, porque ese script
// corre antes de leer <meta name="viewport">) y sin haber elegido «mapa».
// Robots y escritorio: siempre el mapa.
(function (raiz) {
  var CLAVE = "cv-vista-inicio";
  var MOVIL = "(max-width: 720px)";
  var PORTADA = { "/": 1, "/index": 1, "/index.html": 1 };

  function leer() {
    try { return raiz.localStorage.getItem(CLAVE); } catch (e) { return null; }
  }
  function guardar(v) {
    try { raiz.localStorage.setItem(CLAVE, v); } catch (e) { /* sin almacenamiento */ }
  }
  // o: { conSesion, ruta, search, hash, movil, elegida, robot }
  function debeIrATabla(o) {
    if (!o || !o.conSesion || o.robot) return false;
    if (!PORTADA[o.ruta] || o.search || o.hash) return false;
    return !!o.movil && o.elegida !== "mapa";
  }
  raiz.VistaInicio = { CLAVE: CLAVE, MOVIL: MOVIL, leer: leer, guardar: guardar, debeIrATabla: debeIrATabla };

  if (raiz.document && raiz.document.addEventListener) {
    raiz.document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("[data-vista-inicio]") : null;
      if (a) guardar(a.getAttribute("data-vista-inicio"));
    }, true);
  }
})(typeof window !== "undefined" ? window : globalThis);
