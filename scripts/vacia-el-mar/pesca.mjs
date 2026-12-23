// scripts/vacia-el-mar/pesca.mjs — reels «Vacía el mar» CON PESCA (2026-12-23,
// Mikel: Cap de Creus, el primero del Mediterráneo). Lógica pura (sin
// navegador): la usan grabar-reel.mjs (`--pesca`: cámara, nivel y etiquetas de
// pesca) y montar-reel-pesca.mjs (gancho, pastilla, resumen y cierre).
// Test: test/vacia-el-mar.test.js.
//
// Regla de Mikel: «el que lo ve debe saber desde el segundo 1 lo que viene;
// normalmente no esperan hasta el final». Por eso:
//   - el gancho dice la promesa entera en el fotograma 0 («Vaciamos el mar en
//     el Cap de Creus: dónde buscar los peces») con el mar ya bajando;
//   - las etiquetas de pesca salen MIENTRAS se vacía, cada una sobre su sitio
//     real y en cuanto queda al aire (la página las enseña con el agua 15 m
//     por debajo de su cota), de lo somero a lo hondo; nada se guarda para
//     el final;
//   - el relieve vacío se queda en pantalla ≥ 4 s, siempre en movimiento
//     (lección del reel del sargo: ningún fotograma quieto);
//   - cierre de 2 s encima del relieve, que sigue moviéndose.
// Cada etiqueta sale de nuestros datos, nunca de memoria (ver `fuente` en cada
// una y el test): sitio y cota de la rejilla de la zona (EMODnet DTM 2024), el
// tipo de fondo de EUSeaMap 2025 (como scripts/fondo/tipo-fondo.mjs) y la
// especie de assets/datos/especies.json (hábitat, sustrato o regla experta).
//
// Norte arriba siempre (rumbo 0), como el resto de «Vacía el mar».

// Recorrido por claves [t, x, y, d, elev] con Catmull-Rom: la cámara nunca
// se para (velocidad > 0 en cada fotograma, también en las claves).
function recorrido(claves) {
  const n = claves.length;
  return (t) => {
    let i = 0;
    while (i < n - 2 && t > claves[i + 1][0]) i++;
    const a = claves[Math.max(i - 1, 0)], b = claves[i], c = claves[i + 1], d = claves[Math.min(i + 2, n - 1)];
    const u = Math.min(Math.max((t - b[0]) / (c[0] - b[0]), 0), 1);
    const cr = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
    return [1, 2, 3, 4].map((k) => cr(a[k], b[k], c[k], d[k]));
  };
}

export const REELS_PESCA = {
  "cap-de-creus": {
    // Texto exacto de Mikel (23/12): «dónde buscar», no «dónde se esconden».
    gancho: "Vaciamos el mar en el Cap de Creus: dónde buscar los peces",
    ganchoSub: "según nuestros datos",
    // Resumen cuando ya se ve todo (lo mismo que las etiquetas, nada nuevo).
    resumen: "Lubina, dorada, sepia, cabracho y besugo",
    resumenSub: "cada una en su fondo",
    pastilla: "Mándaselo a quien pesca contigo",
    cierre: { texto: "Mira cuándo hay buena mar en tu spot", ocre: "Enlace en la bio" },
    // Tiempos (s del vídeo, sin recorte: el fotograma 0 ya tiene el mar a
    // −20 m y la primera etiqueta). Vaciado 0-7 s; relieve vacío 7-11,5 s
    // (4,5 s en movimiento); cierre 11,5-13,5 s encima del relieve.
    tiempos: { gancho: [0, 6.5], pastilla: [2, 5], resumen: [6.5, 11.5], vaciar: [0, 7], vacio: [7, 11.5], cierre: [11.5, 13.5], duracion: 13.5 },
    nivelInicial: -20,
    // Portada: el relieve vacío con las tres etiquetas del cabo y el gancho entero.
    portada: 6,
    // Etiquetas de la página que no salen en el reel (se tapaban con las de pesca).
    ocultar: ["Llançà", "El Port de la Selva", "Cadaqués", "Roses", "Veril de 50 m", "Plataforma continental", "Cabecera del cañón"],
    // Etiquetas de pesca, de lo somero a lo hondo. x, y en km de la zona;
    // alt_m de la rejilla de la zona (alturas de preparar_datos.py, 100 m).
    // `hasta`: se quitan al empezar el cierre (no se cruzan con sus letras).
    marcas: [
      {
        texto: "Roses: boca del río Muga", sub: "→ lubina",
        x: -22.81, y: -5.2, alt_m: 0, lat: 42.238, lon: 3.123, especies: ["lubina"], hasta: 11.5,
        fuente: "Río Muga, desembocadura en el golfo de Roses (assets/datos/rios.json); lubina: hábitat «desembocaduras» de su ficha (especies.json, app_index)",
      },
      {
        texto: "Cadaqués, a 20 m: posidonia", sub: "→ dorada y sepia",
        x: -9.64, y: -0.44, alt_m: -22.9, lat: 42.281, lon: 3.283, especies: ["dorada", "sepia"], hasta: 11.5,
        fuente: "Pradera de Posidonia oceanica (EUSeaMap 2025, MB252; 77-86 % del fondo a 500 m en Port Lligat y Cala Nans con tipo-fondo.mjs); regla experta posidonia_cerca (sepia, dorada, salema) de especies.json; profundidad EMODnet",
      },
      {
        texto: "Aquí, a 130 m: roca", sub: "→ cabracho",
        x: -6.1, y: 8.52, alt_m: -127.6, lat: 42.3621, lon: 3.3259, especies: ["cabracho"], hasta: 11.5,
        fuente: "Roca (EUSeaMap 2025, «Rock or other hard substrata», circalitoral profundo, MD151) en la cabecera del cañón; cabracho: sustrato roca y hábitat «Costa Brava y el Cap de Creus» (especies.json, guía de la Generalitat 2021)",
      },
      {
        texto: "Aquí, a 480 m: pared del cañón", sub: "→ besugo",
        x: 5, y: 3.5, alt_m: -476.5, lat: 42.3167, lon: 3.4607, especies: ["besugo"], hasta: 11.5,
        fuente: "Pared sur del cañón de Cap de Creus (EMODnet DTM 2024); besugo: hábitat «veriles y cañones submarinos» (especies.json, guía de la Generalitat 2021)",
      },
    ],
    // Cámara: [t, x, y, d, elev]. De Roses y la Muga al cabo y al cañón,
    // siguiendo a las etiquetas según salen; luego, con todo vacío, mar adentro
    // por encima del cañón y separándose para verlo entero.
    camara: [
      [0, -16.5, 0, 46, 55],
      [2.4, -11, 4.2, 42, 53],
      [4.6, -5, 7, 44, 51],
      [6.2, -2.3, 7.4, 48, 50],
      [8, 0, 7.6, 49, 49],
      [11.5, 4.5, 7.2, 52, 47],
      [13.5, 10, 6.6, 62, 45],
    ],
    // Etiquetas de la escena más grandes (letras para 45-64 años).
    css: ".et .txt { font-size: 19px !important; padding: 4px 12px !important; } .et .txt small { font-size: 17px !important; font-weight: 700 !important; color: var(--ocre) !important; } .et.pueblo .txt { font-size: 15px !important; }",
  },
};

// Guion para grabar-reel.mjs: t (s) → { nivel, x, y, d, elev, rumbo }.
export function guionPesca(zona) {
  const c = REELS_PESCA[zona];
  if (!c) throw new Error(`zona sin reel de pesca: ${zona}`);
  const T = c.tiempos, cam = recorrido(c.camara);
  return {
    duracion: T.duracion,
    contador: true,
    guion(t, v, D) {
      const fondo = D.min_m, n0 = c.nivelInicial;
      // Desde el primer fotograma: el mar baja de `nivelInicial` al fondo;
      // más tiempo en lo somero (exponente 2,2), donde están las primeras etiquetas.
      const k = Math.min(Math.max((t - T.vaciar[0]) / (T.vaciar[1] - T.vaciar[0]), 0), 1);
      const nivel = n0 + (fondo - n0) * Math.pow(k, 2.2);
      const [x, y, d, elev] = cam(t);
      return { nivel, x, y, d, elev, rumbo: 0 };
    },
  };
}

// Cuándo queda al aire cada etiqueta (la página la enseña con el agua 15 m
// por debajo de su cota; las de tierra, siempre).
export function momentoEtiqueta(zona, marca, fondo) {
  const c = REELS_PESCA[zona], T = c.tiempos, n0 = c.nivelInicial;
  if (marca.alt_m >= 0) return 0;
  const objetivo = marca.alt_m - 15;
  if (objetivo >= n0) return 0;
  const k = Math.pow((objetivo - n0) / (fondo - n0), 1 / 2.2);
  return T.vaciar[0] + k * (T.vaciar[1] - T.vaciar[0]);
}

export const portadaPescaMs = (zona) => Math.round(REELS_PESCA[zona].portada * 1000);
