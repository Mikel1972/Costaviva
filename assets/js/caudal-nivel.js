// assets/js/caudal-nivel.js
// Nivel del caudal de un río (2026-12-25). La ÚNICA copia de la regla: la
// usan index.html (capa Ríos, aviso del agua y caudalRio del índice), la tabla
// (assets/js/tabla.js), las páginas públicas (functions/_lib/seo/datos.js),
// los avisos del agua (assets/js/avisos-agua.js), la serie diaria y la matriz
// (scripts/series/series.mjs, scripts/aprendizaje/matriz.mjs). Script clásico,
// como indice-mar.js: deja window.CaudalNivel para index.html y los módulos lo
// cargan con `import "./caudal-nivel.js"`. Test: test/caudal-nivel.test.js.
//
// Por qué: los umbrales del SAIH del Cantábrico (umbralBajo/umbralAlto de
// /prevision) son sus niveles de AVISO amarillo y de ALARMA roja (las bolas
// circulo-amarillo / circulo-rojo de su tabla), no «caudal bajo / alto». El Pas
// tiene el amarillo en 251 m³/s: con ellos, la riada del 21-23/12/2026 (Pas de
// 3-8 a 132 m³/s, Asón de 4-12 a 118, Besaya de 2,5-3 a 116) salía «bajo».
//
// Regla: el caudal frente a lo normal del propio río = mediana de las lecturas
// diarias de los DIAS_BASE días anteriores (series/rios/, sin contar el día).
//   veces = caudal / base
//   ≥ FACTOR_RIADA (7) o ≥ un nivel oficial  -> grado "riada"
//   ≥ FACTOR_CRECIDO (3)                     -> grado "crecido"
//   < FACTOR_BAJO (0,5)                      -> nivel "bajo"
// FACTOR_CRECIDO 3 y FACTOR_RIADA 7 son los cortes FRE3 y FRE7 de la
// hidroecología (Clausen y Biggs 2000, J. Hydrol. 237: crecidas de más de 3 y
// 7 veces el caudal mediano): con 3× el río ya arrastra y enturbia; con 7× es
// una riada que lleva agua dulce lejos de la boca. 0,5 y 3 son también los
// factores de NZ (functions/_lib/nz/kiwis-waikato.js, mediana de 30 días), así
// que Waikato da lo mismo que antes.
// `nivel` conserva el vocabulario de siempre ("bajo" | "normal" | "alto"; el que
// usan especies.json, la tabla y los textos): "alto" = crecido o riada.
// `oficial` = "aviso" (≥ umbralBajo) | "alarma" (≥ umbralAlto) | null, aparte.
// Sin base (río nuevo, robot sin correr): solo los niveles oficiales (≥ aviso
// = riada, como antes ≥ umbralAlto ya era «alto»); por debajo, nivel null: sin
// referencia no se dice «bajo» ni «normal».
(function (raiz) {
  var FACTOR_BAJO = 0.5, FACTOR_CRECIDO = 3, FACTOR_RIADA = 7;
  // 30 días, como la mediana de NZ. Mínimo 4 lecturas: la serie empezó el
  // 17/12/2026 y con la mediana hacen falta 2 días de crecida para moverla.
  var DIAS_BASE = 30, DIAS_BASE_MIN = 4;

  function num(x) {
    if (x === null || x === undefined || x === "") return null;
    var n = Number(x);
    return Number.isFinite(n) ? n : null;
  }
  function mediana(v) {
    var a = v.filter(function (x) { return Number.isFinite(x) && x >= 0; }).sort(function (x, y) { return x - y; });
    if (!a.length) return null;
    var m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function sumarDias(fecha, n) {
    var d = new Date(fecha + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  // Lo normal de cada río para `fecha` (sin contar ese día). dias: objeto
  // fecha -> { clave: { caudal } } (los `dias` de uno o varios meses de
  // series/rios/). -> { clave: { mediana_m3s, dias, desde, hasta } }; un río
  // con menos de DIAS_BASE_MIN lecturas no sale.
  function basesCaudal(dias, fecha, opciones) {
    var o = opciones || {};
    var ventana = o.dias || DIAS_BASE, minimo = o.minimo || DIAS_BASE_MIN;
    var desde = sumarDias(fecha, -ventana), lecturas = {};
    Object.keys(dias || {}).sort().forEach(function (f) {
      if (f < desde || f >= fecha) return;
      var dia = dias[f] || {};
      Object.keys(dia).forEach(function (clave) {
        var c = num(dia[clave] && dia[clave].caudal);
        if (c === null || c < 0) return;
        (lecturas[clave] = lecturas[clave] || []).push({ f: f, c: c });
      });
    });
    var out = {};
    Object.keys(lecturas).forEach(function (clave) {
      var l = lecturas[clave];
      if (l.length < minimo) return;
      var m = mediana(l.map(function (x) { return x.c; }));
      if (!(m > 0)) return;
      out[clave] = { mediana_m3s: +m.toFixed(3), dias: l.length, desde: l[0].f, hasta: l[l.length - 1].f };
    });
    return out;
  }

  // Un punto de caudal con los nombres de cualquier sitio de la app:
  // /prevision ({ caudal | valor, umbralBajo, umbralAlto, base_m3s,
  // mediana30d, umbralesFuente }) o series/rios ({ caudal | caudal_m3s,
  // umbral_bajo, umbral_alto, base_m3s }). Los umbrales de NZ
  // (umbralesFuente "mediana_30d", o con mediana30d) no son oficiales: su
  // base es mediana30d.
  // -> { nivel, grado, oficial, veces, base_m3s, crecido } (todo null si no hay
  // caudal; nivel y grado null si no hay ni base ni nivel oficial).
  function clasificar(p) {
    p = p || {};
    var caudal = num(p.caudal !== undefined && p.caudal !== null ? p.caudal : p.caudal_m3s !== undefined && p.caudal_m3s !== null ? p.caudal_m3s : p.valor);
    var vacio = { nivel: null, grado: null, oficial: null, veces: null, base_m3s: null, crecido: null };
    if (caudal === null || caudal < 0) return vacio;
    var nz = p.umbralesFuente === "mediana_30d" || num(p.mediana30d) > 0;
    var base = num(p.base_m3s !== undefined && p.base_m3s !== null ? p.base_m3s : p.mediana30d);
    if (!(base > 0)) base = null;
    var aviso = nz ? null : num(p.umbralBajo !== undefined ? p.umbralBajo : p.umbral_bajo);
    var alarma = nz ? null : num(p.umbralAlto !== undefined ? p.umbralAlto : p.umbral_alto);
    var oficial = alarma > 0 && caudal >= alarma ? "alarma" : aviso > 0 && caudal >= aviso ? "aviso" : null;
    var veces = base ? +(caudal / base).toFixed(2) : null;
    var grado = null, nivel = null;
    if (oficial || (veces !== null && veces >= FACTOR_RIADA)) grado = "riada";
    else if (veces !== null && veces >= FACTOR_CRECIDO) grado = "crecido";
    else if (veces !== null) grado = "normal";
    if (grado === "riada" || grado === "crecido") nivel = "alto";
    else if (veces !== null) nivel = veces < FACTOR_BAJO ? "bajo" : "normal";
    return { nivel: nivel, grado: grado, oficial: oficial, veces: veces, base_m3s: base === null ? null : +base.toFixed(2), crecido: nivel === null ? null : nivel === "alto" };
  }

  raiz.CaudalNivel = {
    FACTOR_BAJO: FACTOR_BAJO, FACTOR_CRECIDO: FACTOR_CRECIDO, FACTOR_RIADA: FACTOR_RIADA,
    DIAS_BASE: DIAS_BASE, DIAS_BASE_MIN: DIAS_BASE_MIN,
    mediana: mediana, basesCaudal: basesCaudal, clasificar: clasificar,
  };
})(typeof window !== "undefined" ? window : globalThis);
