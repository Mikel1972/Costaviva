// assets/js/caudal-nivel.js
// Nivel del caudal de un río (2026-12-25). La ÚNICA copia de la regla: la
// usan index.html (capa Ríos, aviso del agua y caudalRio del índice), la tabla
// (assets/js/tabla.js), las páginas públicas (functions/_lib/seo/datos.js),
// los avisos del agua (assets/js/avisos-agua.js), la serie diaria y la matriz
// (scripts/series/series.mjs, scripts/aprendizaje/matriz.mjs) y el reel de
// peces. Script clásico, como indice-mar.js: deja window.CaudalNivel; los
// módulos lo cargan con `import "./caudal-nivel.js"` y, para el caudal
// normal, `import "../datos/caudal-normal.js"`. Test: test/caudal-nivel.test.js.
//
// Por qué: los umbrales del SAIH del Cantábrico (umbralBajo/umbralAlto de
// /prevision) son sus niveles de AVISO amarillo y de ALARMA roja (las bolas
// circulo-amarillo / circulo-rojo de su tabla), no «caudal bajo / alto». El Pas
// avisa a 251 m³/s: con ellos, la riada del 21-23/12/2026 (Pas de 3-8 a
// 132 m³/s, Asón de 4-12 a 118, Besaya de 2,5-3 a 116) salía «bajo».
//
// Lo normal = el caudal NORMAL HISTÓRICO de ese mes en esa estación: mediana
// de los caudales diarios del mes en el Anuario de Aforos del CEDEX (ROEA,
// hasta 30 años), assets/datos/caudal-normal.json (lo genera
// scripts/fuentes/caudal-normal.py). Nunca lo reciente (Mikel, 2026-12-25:
// «no me valen los últimos 30 días»): una semana de riadas lo arrastra.
//   veces = caudal / normal del mes
//   ≥ FACTOR_RIADA (7) o ≥ un nivel oficial  -> grado "riada"
//   ≥ FACTOR_CRECIDO (3)                     -> grado "crecido"
//   < FACTOR_BAJO (0,5)                      -> nivel "bajo"
// FACTOR_CRECIDO 3 y FACTOR_RIADA 7 son los cortes FRE3 y FRE7 de la
// hidroecología (Clausen y Biggs 2000, J. Hydrol. 237: crecidas de más de 3 y
// 7 veces el caudal mediano): con 3× el río ya arrastra y enturbia; con 7× es
// una riada que lleva agua dulce lejos de la boca.
// `nivel` conserva el vocabulario de siempre ("bajo" | "normal" | "alto"; el que
// usan especies.json, la tabla y los textos): "alto" = crecido o riada.
// `oficial` = "aviso" (≥ umbralBajo) | "alarma" (≥ umbralAlto) | null, aparte.
// `base_fuente` = "historico" | "oficial" | null: qué referencia se usó.
// Sin normal histórico de ese río y mes: solo los niveles oficiales (nivel
// "alto" si se alcanza uno), grado null y nada relativo.
// NZ (umbralesFuente "mediana_30d", de functions/_lib/nz/kiwis-waikato.js):
// sus propios umbrales, como hasta ahora; sin grado.
(function (raiz) {
  var FACTOR_BAJO = 0.5, FACTOR_CRECIDO = 3, FACTOR_RIADA = 7;

  function num(x) {
    if (x === null || x === undefined || x === "") return null;
    var n = Number(x);
    return Number.isFinite(n) ? n : null;
  }
  function mesDe(fecha) {
    if (typeof fecha === "string" && /^\d{4}-\d{2}/.test(fecha)) return Number(fecha.slice(5, 7));
    var d = fecha instanceof Date ? fecha : new Date();
    return d.getMonth() + 1;
  }

  // Normal histórico de un río (clave de /prevision.caudales) en el mes de
  // `fecha` ("AAAA-MM-DD" o Date; sin ella, hoy): { mediana, p25, p75, p90,
  // anios, roea, estacion } o null.
  function normalDelMes(clave, fecha, normales) {
    var n = normales || raiz.CaudalNormal;
    var r = n && n.rios && clave ? n.rios[clave] : null;
    var m = r && r.meses ? r.meses[mesDe(fecha) - 1] : null;
    if (!m || !(num(m.mediana) > 0)) return null;
    return { mediana: m.mediana, p25: m.p25, p75: m.p75, p90: m.p90, anios: m.anios, roea: r.roea, estacion: r.estacion };
  }

  // Un punto de caudal con los nombres de cualquier sitio de la app:
  // /prevision ({ caudal | valor, umbralBajo, umbralAlto, umbralesFuente })
  // o series/rios ({ caudal | caudal_m3s, umbral_bajo, umbral_alto }).
  // opciones: { clave, fecha, normales }. -> { nivel, grado, oficial, veces,
  // base_m3s, base_fuente, crecido }.
  function clasificar(p, opciones) {
    p = p || {};
    var o = opciones || {};
    var caudal = num(p.caudal !== undefined && p.caudal !== null ? p.caudal : p.caudal_m3s !== undefined && p.caudal_m3s !== null ? p.caudal_m3s : p.valor);
    var vacio = { nivel: null, grado: null, oficial: null, veces: null, base_m3s: null, base_fuente: null, crecido: null };
    if (caudal === null || caudal < 0) return vacio;
    var bajo = num(p.umbralBajo !== undefined ? p.umbralBajo : p.umbral_bajo);
    var alto = num(p.umbralAlto !== undefined ? p.umbralAlto : p.umbral_alto);
    if (p.umbralesFuente === "mediana_30d" || num(p.mediana30d) > 0) {
      // NZ: umbrales propios de Waikato (no oficiales), lo de siempre.
      if (bajo === null || alto === null) return vacio;
      var nz = caudal < bajo ? "bajo" : caudal < alto ? "normal" : "alto";
      return { nivel: nz, grado: null, oficial: null, veces: null, base_m3s: null, base_fuente: null, crecido: nz === "alto" };
    }
    var oficial = alto > 0 && caudal >= alto ? "alarma" : bajo > 0 && caudal >= bajo ? "aviso" : null;
    var conOficial = bajo > 0 || alto > 0;
    var normal = normalDelMes(o.clave || p.clave || p.slugCaudal, o.fecha, o.normales);
    if (!normal) {
      var nivelOf = oficial ? "alto" : null;
      return { nivel: nivelOf, grado: null, oficial: oficial, veces: null, base_m3s: null, base_fuente: conOficial ? "oficial" : null, crecido: oficial ? true : conOficial ? false : null };
    }
    var veces = +(caudal / normal.mediana).toFixed(2);
    var grado = oficial || veces >= FACTOR_RIADA ? "riada" : veces >= FACTOR_CRECIDO ? "crecido" : "normal";
    var nivel = grado !== "normal" ? "alto" : veces < FACTOR_BAJO ? "bajo" : "normal";
    return { nivel: nivel, grado: grado, oficial: oficial, veces: veces, base_m3s: +normal.mediana.toFixed(2), base_fuente: "historico", crecido: nivel === "alto" };
  }

  raiz.CaudalNivel = {
    FACTOR_BAJO: FACTOR_BAJO, FACTOR_CRECIDO: FACTOR_CRECIDO, FACTOR_RIADA: FACTOR_RIADA,
    normalDelMes: normalDelMes, clasificar: clasificar,
  };
})(typeof window !== "undefined" ? window : globalThis);
