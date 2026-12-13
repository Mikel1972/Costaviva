// assets/js/meteo.js
// Única forma en que el navegador pide datos meteorológicos (2026-10-08).
//
// El navegador NUNCA habla con open-meteo.com ni con las otras fuentes: pide
// a nuestro proxy /meteo/<api> (functions/meteo/[api].js), que valida la
// consulta, la cachea en el edge y la sirve desde MET Norway (atmósfera) y
// Copernicus Marine (mar) con la forma de Open-Meteo; Open-Meteo solo con la
// API key comercial y los interruptores FUENTE_* (functions/_lib/fuentes.js).
//
// Uso: pedirMeteo("marine", "latitude=43.4&longitude=-2.7&hourly=wave_height")
//      -> Promise con el JSON en formato Open-Meteo (igual que antes).
// APIs admitidas: "forecast" y "marine", UNA coordenada por petición. Si
// necesitas otra variable o parámetro, añádelo a PROXY_PERMITIDO en
// functions/_lib/open-meteo.js o el proxy devolverá 400.
//
// ATRIBUCIÓN: cada respuesta trae `fuentes_datos` (y /prevision trae
// `fuentesDatos`). registrarFuentesMeteo() junta las fuentes vistas y
// reescribe todos los elementos .atribucion-meteo y el texto del mapa, para
// que siempre se cite lo que de verdad se pinta (CC BY 4.0 de Open-Meteo y
// MET Norway; cláusula 2.4 de la licencia de Copernicus Marine). Los textos
// son los de functions/_lib/fuentes.js (ATRIBUCIONES_HTML): si cambias uno,
// cambia el otro (test/fuentes-gratuitas.test.js lo comprueba).
(function () {
  var CC_BY = '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>';
  var ATRIBUCIONES = {
    openmeteo: 'Datos meteorológicos: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (' + CC_BY + ')',
    metno: 'Datos meteorológicos: <a href="https://www.met.no/en" target="_blank" rel="noopener">MET Norway</a> (' + CC_BY + ', adaptados)',
    copernicus: 'Datos de mar: <a href="https://marine.copernicus.eu/" target="_blank" rel="noopener">Generated using E.U. Copernicus Marine Service Information</a>; ' +
      '<a href="https://doi.org/10.48670/moi-00025" target="_blank" rel="noopener">10.48670/moi-00025</a>, ' +
      '<a href="https://doi.org/10.48670/moi-00027" target="_blank" rel="noopener">10.48670/moi-00027</a>, ' +
      '<a href="https://doi.org/10.48670/moi-00017" target="_blank" rel="noopener">10.48670/moi-00017</a>, ' +
      '<a href="https://doi.org/10.48670/moi-00016" target="_blank" rel="noopener">10.48670/moi-00016</a>',
    ecmwf: 'Rachas: <a href="https://www.ecmwf.int/en/forecasts/datasets/open-data" target="_blank" rel="noopener">ECMWF Open Data</a> (' + CC_BY + ')',
    era5: 'Tiempo pasado: <a href="https://doi.org/10.24381/cds.adbb2d47" target="_blank" rel="noopener">ERA5</a>, ' +
      'contiene información modificada del Servicio de Cambio Climático de Copernicus (C3S) (' + CC_BY + ')',
  };
  var ORDEN = ["openmeteo", "metno", "ecmwf", "era5", "copernicus"];
  // Hasta que llegue la primera respuesta se citan las fuentes por defecto
  // (desde el 2026-12-05, MET Norway y Copernicus Marine; desde el
  // 2026-12-06, rachas de ECMWF Open Data; el HTML ya lo trae escrito así).
  // Open-Meteo solo si una respuesta dice que salió de allí.
  var vistas = { metno: true, ecmwf: true, copernicus: true };
  var vistasReales = false;

  // Idiomas (2026-10-09): en inglés, el texto de assets/i18n/en.js; en
  // español (o en páginas sin I18n, como admin.html) el de aquí, que es el
  // mismo que es.js (test/i18n.test.js lo comprueba).
  function tr(clave, es) {
    var I = (typeof window !== "undefined" ? window : globalThis).I18n;
    return I && I.idioma() !== "es" && I.existe(clave) ? I.t(clave) : es;
  }
  function htmlAtribucion() {
    return ORDEN.filter(function (f) { return vistas[f]; })
      .map(function (f) { return tr("meteo.atrib." + f, ATRIBUCIONES[f]); })
      .join(" · ");
  }

  function registrarFuentesMeteo(lista) {
    if (!lista || !lista.length) return;
    var antes = htmlAtribucion();
    if (!vistasReales) { vistas = {}; vistasReales = true; }
    lista.forEach(function (f) { if (ATRIBUCIONES[f]) vistas[f] = true; });
    var ahora = htmlAtribucion();
    if (!ahora) { vistas = { metno: true, ecmwf: true, copernicus: true }; ahora = htmlAtribucion(); }
    window.ATRIBUCION_METEO_HTML = ahora;
    if (ahora === antes) return;
    var nodos = document.querySelectorAll(".atribucion-meteo");
    for (var i = 0; i < nodos.length; i++) nodos[i].innerHTML = ahora;
    window.dispatchEvent(new CustomEvent("meteo-atribucion", { detail: { antes: antes, ahora: ahora } }));
  }

  function urlMeteo(api, consulta) {
    return "/meteo/" + api + "?" + String(consulta || "").replace(/^\?/, "");
  }
  // opciones (solo el selector de administrador del panel de spot, 2026-10-08):
  //   { fuente: "openmeteo" | "gratuitas", token: <JWT de la sesión> }
  // El proxy comprueba en el servidor que el token es de un admin; si no,
  // responde 403. Esas respuestas no cambian la atribución de la página.
  //   { libre: true } (2026-12-13, el diario): `libre=1`, el proxy no usa
  //   Open-Meteo nunca (ni con API key).
  function pedirMeteo(api, consulta, opciones) {
    var o = opciones || {};
    var url = urlMeteo(api, consulta);
    if (o.libre) url += "&libre=1";
    var init;
    if (o.fuente) {
      url += "&fuente=" + encodeURIComponent(o.fuente);
      init = { headers: { Authorization: "Bearer " + (o.token || "") }, cache: "no-store" };
    }
    return fetch(url, init).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.fuentes_datos && !o.fuente) registrarFuentesMeteo(d.fuentes_datos);
      return d;
    });
  }
  window.urlMeteo = urlMeteo;
  window.pedirMeteo = pedirMeteo;
  window.registrarFuentesMeteo = registrarFuentesMeteo;
  window.ATRIBUCIONES_METEO_HTML = ATRIBUCIONES;
  // Texto y enlace de la atribución obligatoria, para reutilizar.
  window.ATRIBUCION_METEO_HTML = htmlAtribucion();
})();
