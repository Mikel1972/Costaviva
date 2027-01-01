// assets/js/nivel-indice.js
// Nivel (bueno / medio / malo / nosalgas / sd) y color de los dos índices de
// la app (2026-10-08, rediseño "Amanecer"). Script clásico: deja
// window.NivelIndice para index.html y diario.html, y los tests lo cargan con
// import().
//
// Desde el 2026-12-23 los dos índices van en el MISMO sentido (más alto =
// MEJOR):
//   - Índice de mar (assets/js/indice-mar.js): 0 = no salgas, 100 = mar
//     perfecta. Cuatro niveles (Mikel, 23/12: «Si. 80 o más»): 80-100
//     perfecta (bueno), 50-79 con ojo (medio), 20-49 mala (malo), 0-19 no
//     salgas (nosalgas). Hasta ese día iba al revés (más alto = más movido,
//     < 34 tranquilo, ≥ 67 agitado).
//   - Índice de pesca (0-100, 50 = día normal): ≥ 60 bueno, 40-59 medio,
//     < 40 malo.
//
// Colores (decisión de Mikel): verde = bueno, amarillo sol = regular,
// coral = malo y violeta = no salgas (solo el de mar). Son los --nota-*
// (alias --nivel-*) de assets/css/tokens.css; aquí van en hexadecimal porque
// también se usan en SVG/canvas, donde var() no vale.
(function (raiz) {
  var COLORES = { bueno: "#35C97A", medio: "#F7BE25", malo: "#F7887B", nosalgas: "#BF94FF", sd: "#C9D4F0" };
  // Cortes del índice de mar (de abajo arriba): < 20 no salgas, < 50 mala,
  // < 80 con ojo, ≥ 80 perfecta.
  var CORTES_MAR = [20, 50, 80];
  // Palabra de cada nivel del índice de mar (claves de assets/i18n).
  var PALABRA_MAR = { bueno: "mapa.leyenda.perfecta", medio: "mapa.leyenda.con_ojo", malo: "mapa.leyenda.mala", nosalgas: "mapa.leyenda.no_salgas" };

  function sinDato(v) {
    return v === null || v === undefined || Number.isNaN(Number(v));
  }
  function nivelMar(v) {
    if (sinDato(v)) return "sd";
    return v >= CORTES_MAR[2] ? "bueno" : v >= CORTES_MAR[1] ? "medio" : v >= CORTES_MAR[0] ? "malo" : "nosalgas";
  }
  function nivelPesca(v) {
    if (sinDato(v)) return "sd";
    return v >= 60 ? "bueno" : v >= 40 ? "medio" : "malo";
  }
  function colorNivel(nivel) {
    return COLORES[nivel] || COLORES.sd;
  }

  raiz.NivelIndice = { COLORES: COLORES, CORTES_MAR: CORTES_MAR, PALABRA_MAR: PALABRA_MAR, nivelMar: nivelMar, nivelPesca: nivelPesca, colorNivel: colorNivel };
})(typeof window !== "undefined" ? window : globalThis);
