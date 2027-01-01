// assets/js/librerias.js — librerías grandes, alojadas aquí y cargadas al pedirlas
// (2027-01-01, pantalla en blanco de minutos en la PWA del iPhone con poca
// cobertura).
//
// Antes, index.html pedía en el <head>, bloqueando el primer pintado, MapLibre
// GL (~270 KB comprimido), hls.js (~160 KB) y Leaflet a cdnjs y jsDelivr: con
// poca red la página se quedaba en blanco hasta que llegaban, y si un CDN no
// contestaba, no salía nunca. Ahora:
//   - Están en /assets/vendor/<librería>-<versión>/ (mismo origen: sin
//     conexiones nuevas; caché de un año, _headers; otra versión = otra
//     carpeta). Se mantiene el SRI.
//   - Leaflet se carga normal, al final del <body> de index.html (el mapa lo
//     necesita para arrancar; el resto de la página ya se ha pintado).
//   - MapLibre (solo para el mapa base vectorial y la vista 3D) y hls.js (solo
//     al abrir una cámara en vídeo fuera de Safari) se piden con
//     Librerias.cargar("maplibre" | "hls"), que devuelve una promesa. Si no
//     llegan en PLAZO_MS o fallan, la promesa falla y quien la pidió sigue
//     sin ellas (mapa base de EMODnet, vídeo nativo o la foto); al volver a
//     pedirlas se reintenta.
// Script clásico sin dependencias: deja window.Librerias. Test:
// test/librerias.test.js.
(function (raiz) {
  var V = "/assets/vendor/";
  var PLAZO_MS = 90000;
  var LIBRERIAS = {
    leaflet: {
      css: [[V + "leaflet-1.9.4/leaflet.min.css", "sha384-c6Rcwz4e4CITMbu/NBmnNS8yN2sC3cUElMEMfP3vqqKFp7GOYaaBBCqmaWBjmkjb"]],
      js: [[V + "leaflet-1.9.4/leaflet.min.js", "sha384-NElt3Op+9NBMCYaef5HxeJmU4Xeard/Lku8ek6hoPTvYkQPh3zLIrJP7KiRocsxO"]],
      lista: function () { return !!raiz.L; },
    },
    // MapLibre GL y su plugin para Leaflet (el plugin lee L y maplibregl al
    // cargarse: va después de los dos).
    maplibre: {
      necesita: "leaflet",
      css: [[V + "maplibre-gl-5.24.0/maplibre-gl.min.css", "sha512-KIMsMWIdnoG9OwZa+oaIafmbDonqck1UCmq+/zcUi2aaZ97N9QE6TqpTM+n36EO40HGh64hU/375zxtjx7WTyQ=="]],
      js: [
        [V + "maplibre-gl-5.24.0/maplibre-gl.min.js", "sha512-hoXlvOdSmh58mppUyZHZsscHkR/yXl6zLpTMTNwA6IZ61DpeaCNjosRu1WJ2DeIpkfW5MsJJ9H89zjV4IBGqRw=="],
        [V + "maplibre-gl-leaflet-0.1.4/leaflet-maplibre-gl.js", "sha384-tXYNKOHx4T02jMP7YYCtBxPIv1B5gaA5mcVPBzqMp6d7VzWzxJgI2aWF/nJLrQdS"],
      ],
      lista: function () { return !!(raiz.maplibregl && raiz.L && raiz.L.maplibreGL); },
    },
    hls: {
      css: [],
      js: [[V + "hls.js-1.6.15/hls.min.js", "sha384-iZBI1/lW9u8FcBjxuQ8nPTsU7TXhZNtzkV8H3gQHSTgz+VYQoKWqGlBHqhO84alJ"]],
      lista: function () { return !!raiz.Hls; },
    },
  };
  var pedidas = {};

  function css(par) {
    if (typeof document === "undefined") return;
    if (document.querySelector('link[rel="stylesheet"][href="' + par[0] + '"]')) return;
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = par[0];
    if (par[1]) { l.integrity = par[1]; l.crossOrigin = "anonymous"; }
    // Antes que los estilos propios de la página, como cuando iban en el
    // <head>: si no, reglas de la librería con la misma especificidad los
    // pisan (2027-01-01: .maplibregl-map{position:relative} dejaba la vista
    // 3D con .vista-3d-mapa sin alto, lienzo de 300 px y el navegador
    // bloqueado segundos al vaciar el mar).
    var propio = document.head.querySelector('style, link[rel="stylesheet"]:not([href^="/assets/vendor/"])');
    if (propio) document.head.insertBefore(l, propio);
    else document.head.appendChild(l);
  }
  function script(par) {
    return new Promise(function (ok, mal) {
      var s = document.createElement("script");
      s.src = par[0];
      s.async = false;
      if (par[1]) { s.integrity = par[1]; s.crossOrigin = "anonymous"; }
      var plazo = setTimeout(function () { mal(new Error("plazo " + par[0])); }, PLAZO_MS);
      s.addEventListener("load", function () { clearTimeout(plazo); ok(); });
      s.addEventListener("error", function () { clearTimeout(plazo); mal(new Error("no carga " + par[0])); });
      document.head.appendChild(s);
    });
  }

  // Promesa que se cumple cuando la librería (y lo que necesita) está lista.
  function cargar(nombre) {
    var lib = LIBRERIAS[nombre];
    if (!lib) return Promise.reject(new Error("librería desconocida: " + nombre));
    if (lib.lista()) return Promise.resolve();
    if (pedidas[nombre]) return pedidas[nombre];
    var antes = lib.necesita ? cargar(lib.necesita) : Promise.resolve();
    var p = antes.then(function () {
      lib.css.forEach(css);
      // En orden: cada script después del anterior.
      return lib.js.reduce(function (cadena, par) {
        return cadena.then(function () { return script(par); });
      }, Promise.resolve());
    }).then(function () {
      if (!lib.lista()) throw new Error("no se ha iniciado: " + nombre);
    });
    pedidas[nombre] = p;
    // Si falla, la próxima vez se vuelve a intentar.
    p.catch(function () { if (pedidas[nombre] === p) delete pedidas[nombre]; });
    return p;
  }

  raiz.Librerias = { LIBRERIAS: LIBRERIAS, PLAZO_MS: PLAZO_MS, cargar: cargar, lista: function (n) { return !!(LIBRERIAS[n] && LIBRERIAS[n].lista()); } };
})(typeof window !== "undefined" ? window : globalThis);
