// assets/js/indice-mar.js
// Índice de mar de la app (2026-12-23, Mikel: «Si. 80 o más»). La ÚNICA
// copia de la fórmula: la usan index.html (mapa y ficha), la tabla
// (assets/js/tabla.js), la tarjeta de «hoy» (assets/js/hoy-zona.js) y el
// aviso de mar bueno (functions/_lib/mar-bueno.js). Script clásico, como
// nivel-indice.js: deja window.IndiceMar para index.html y los módulos lo
// cargan con `import "./indice-mar.js"`. Test: test/indice-mar.test.js.
//
// 0 = no salgas, 100 = mar perfecta (más alto = MEJOR, como el índice de
// pesca). Hasta el 2026-12-23 iba al revés (más alto = más movido) y con
// 1,2 m de ola o 30 km/h de viento ya marcaba lo peor: en el temporal del
// 20/12 Bakio salía «agitado 76», casi igual que un día corriente.
//
//   nota = 100 × fOla × fViento
//   fOla    = 1 hasta 0,5 m de ola efectiva; baja en línea recta hasta 0 a 4 m.
//             Ola efectiva = ola × √(T/10) si T > 10 s (la mar de fondo larga
//             empuja más de lo que dice su altura). T = el periodo de pico
//             de la mar de fondo si esa mar de fondo es al menos la mitad
//             de la ola; si no, el periodo de la ola.
//   fViento = 1 hasta 10 km/h; baja en línea recta hasta 0 a 50 km/h. El
//             viento contra la ola cuenta hasta ×1,2 (del todo de cara;
//             (1 − cos Δ)/2 del ángulo entre ambos).
// Ola: la de la orilla solo si es fiable (orillaFiable, coef-costa.js); si
// no, la de mar abierto. Los niveles (80 / 50 / 20), en nivel-indice.js.
(function (raiz) {
  var OLA_LIBRE = 0.5, OLA_CERO = 4;
  var VIENTO_LIBRE = 10, VIENTO_CERO = 50;
  var T_REF = 10, CONTRA = 0.2;
  var RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

  function fin(x) { return typeof x === "number" && isFinite(x); }
  // Grados de un número o de un texto («NW 315°», «NW», «SO»...); null si no se sabe.
  function grados(x) {
    if (fin(x)) return x;
    var s = String(x == null ? "" : x);
    var m = s.match(/(\d+(\.\d+)?)°/);
    if (m) return parseFloat(m[1]);
    var r = s.trim().split(" ")[0].toUpperCase().replace(/O/g, "W");
    var i = RUMBOS.indexOf(r);
    return i < 0 ? null : i * 22.5;
  }
  function lineal(x, libre, cero) {
    return Math.max(0, Math.min(1, 1 - (x - libre) / (cero - libre)));
  }
  function centro(r) {
    return Array.isArray(r) && fin(r[0]) && fin(r[1]) ? (r[0] + r[1]) / 2 : null;
  }
  // Periodo que cuenta: el de la mar de fondo si es al menos la mitad de la ola.
  function periodoIndice(d) {
    var ref = fin(d.olaReferencia) ? d.olaReferencia : d.ola;
    if (fin(d.fondoAltura) && fin(d.fondoPeriodo) && fin(ref) && d.fondoAltura >= ref / 2) return d.fondoPeriodo;
    return fin(d.periodo) ? d.periodo : null;
  }
  function olaEfectiva(ola, T) {
    return fin(T) && T > T_REF ? ola * Math.sqrt(T / T_REF) : ola;
  }
  // Viento contra la ola: 0 (a favor) … 1 (de cara). Sin direcciones, 0.
  function contra(dirOla, dirViento) {
    var go = grados(dirOla), gv = grados(dirViento);
    if (go === null || gv === null) return 0;
    var dif = (((go - gv + 540) % 360) - 180) * Math.PI / 180;
    return (1 - Math.cos(dif)) / 2;
  }
  function vientoEfectivo(viento, dirOla, dirViento) {
    return viento * (1 + CONTRA * contra(dirOla, dirViento));
  }

  // d: { ola (m), periodo (s), fondoAltura (m), fondoPeriodo (s, de pico),
  //      olaReferencia (m, mar abierto: con qué se compara la mar de fondo;
  //      por defecto, ola), viento (km/h), dirOla, dirViento (grados o texto) }.
  // null sin ola o sin viento.
  function calcular(d) {
    if (!d || !fin(d.ola) || !fin(d.viento)) return null;
    var hEf = olaEfectiva(d.ola, periodoIndice(d));
    var vEf = vientoEfectivo(d.viento, d.dirOla, d.dirViento);
    return Math.round(100 * lineal(hEf, OLA_LIBRE, OLA_CERO) * lineal(vEf, VIENTO_LIBRE, VIENTO_CERO));
  }

  // Un bloque de /prevision o un spot de index.html: { altura, alturaMarAbierto,
  // orillaFiable, periodo, marDeFondo: { altura, periodo }, viento, dirOla,
  // dirViento }.
  function desdeBloque(b) {
    if (!b) return null;
    var abierto = centro(b.alturaMarAbierto);
    var orilla = centro(b.altura);
    var ola = b.orillaFiable === false && abierto !== null ? abierto : orilla;
    return calcular({
      ola: ola,
      olaReferencia: abierto !== null ? abierto : orilla,
      periodo: b.periodo,
      fondoAltura: b.marDeFondo ? b.marDeFondo.altura : null,
      fondoPeriodo: b.marDeFondo ? b.marDeFondo.periodo : null,
      viento: b.viento,
      dirOla: b.dirOla,
      dirViento: b.dirViento,
    });
  }

  raiz.IndiceMar = {
    OLA_LIBRE: OLA_LIBRE, OLA_CERO: OLA_CERO, VIENTO_LIBRE: VIENTO_LIBRE, VIENTO_CERO: VIENTO_CERO, T_REF: T_REF, CONTRA: CONTRA,
    calcular: calcular, desdeBloque: desdeBloque, grados: grados,
    periodoIndice: periodoIndice, olaEfectiva: olaEfectiva, vientoEfectivo: vientoEfectivo,
  };
})(typeof window !== "undefined" ? window : globalThis);
