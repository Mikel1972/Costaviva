// assets/js/errores-navegador.js — manda los errores de JavaScript del
// navegador a /errores-navegador (functions/errores-navegador.js)
// (2026-12-02). Va el primero de los <script> de todas las páginas de la
// app (test/errores-navegador.test.js lo comprueba) para ver también los
// errores de los scripts siguientes, incluido uno de un CDN que no carga.
// Mismo criterio de privacidad que el contador de visitas.
//
// Solo el mensaje recortado y limpio (sin query strings, emails, tokens, ids
// ni números largos), el fichero, la línea y la página sin query; el
// servidor vuelve a limpiarlo (functions/_lib/errores-navegador.js). Como
// mucho MAX_ENVIOS por carga de página y cada error una vez. Si el envío
// falla, no pasa nada: nunca genera otro error.
//
// Sin on*= (CSP con nonce): solo addEventListener. JS deliberadamente simple
// (var, function, sin ?. ni =>) para que funcione en navegadores viejos.
(function () {
  var URL_ERRORES = '/errores-navegador';
  var MAX_ENVIOS = 5;
  var MUESTREO = 1; // fracción de cargas de página que envían (1 = todas)
  var enviados = 0;
  var vistos = {};
  var envia = Math.random() < MUESTREO;

  // Mismo criterio que limpiarTexto() del servidor (test/errores.test.js).
  function limpiar(s, max) {
    var t = String(s == null ? '' : s).slice(0, 2000).replace(/[\u0000-\u001f\u007f]+/g, ' ');
    t = t.replace(/\b([a-z][a-z0-9+.-]*:\/\/[^\s?#'"<>()]*)[?#][^\s'"<>()]*/gi, '$1');
    t = t.replace(/(\/[\w\-.~%\/]*)\?[^\s'"<>()]*/g, '$1');
    t = t.replace(/[\w.+%-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g, '[email]');
    t = t.replace(/\beyJ[\w-]*\.[\w-]+\.[\w-]*/g, '[token]');
    t = t.replace(/\bbearer\s+[^\s,;'"]+/gi, 'Bearer [oculto]');
    t = t.replace(/\b(access_token|refresh_token|token|apikey|api_key|key|password|contraseña|secret)\s*[=:]\s*[^\s,;'"&]+/gi, '$1=[oculto]');
    t = t.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]');
    t = t.replace(/[A-Za-z0-9_-]{20,}/g, function (m) { return /\d/.test(m) && /[A-Za-z]/.test(m) ? '[token]' : m; });
    t = t.replace(/\d[\d .-]{6,}\d/g, '[n]');
    return t.replace(/\s+/g, ' ').replace(/^ | $/g, '').slice(0, max || 300);
  }

  function sinQuery(u) { return String(u == null ? '' : u).split(/[?#]/)[0]; }

  function enviar(tipo, mensaje, fichero, linea) {
    try {
      if (!envia || enviados >= MAX_ENVIOS) return;
      var f = sinQuery(fichero);
      if (/^(chrome|moz|safari|safari-web|ms-browser)-extension:/.test(f)) return;
      var m = limpiar(mensaje, 300);
      if (!m || m === 'Script error.') return;
      var clave = tipo + '|' + m + '|' + f + '|' + linea;
      if (vistos[clave]) return;
      vistos[clave] = true;
      enviados++;
      var cuerpo = JSON.stringify({
        tipo: tipo, mensaje: m, fichero: limpiar(f, 150),
        linea: typeof linea === 'number' && linea >= 0 ? Math.floor(linea) : null,
        pagina: limpiar(sinQuery(location.pathname), 150)
      });
      if (window.fetch) {
        window.fetch(URL_ERRORES, {
          method: 'POST', keepalive: true, credentials: 'omit',
          headers: { 'Content-Type': 'application/json' }, body: cuerpo
        })['catch'](function () {});
      } else if (navigator.sendBeacon) {
        navigator.sendBeacon(URL_ERRORES, new Blob([cuerpo], { type: 'application/json' }));
      }
    } catch (e) { /* nunca romper la página por avisar */ }
  }

  // Fase de captura: además de los errores de JS, recibe los de carga de
  // <script> (que no burbujean). Imágenes y hojas de estilo no se avisan.
  window.addEventListener('error', function (ev) {
    var el = ev.target;
    if (el && el !== window && el.tagName) {
      if (el.tagName === 'SCRIPT') enviar('recurso', 'No se pudo cargar un script', el.src, null);
      return;
    }
    enviar('error', ev.message || (ev.error && ev.error.message) || 'Error desconocido', ev.filename, ev.lineno);
  }, true);

  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason;
    var pila = r && r.stack ? String(r.stack) : '';
    var donde = pila.match(/(https?:\/\/[^\s)]+):(\d+):\d+/);
    enviar('promesa', r && r.message ? r.message : r, donde ? donde[1] : '', donde ? Number(donde[2]) : null);
  });
})();
