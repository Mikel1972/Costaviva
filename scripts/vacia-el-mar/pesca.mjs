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
// Norte arriba mientras se vacía; por el cañón, mirando hacia donde va
// (como el vuelo de Capbreton del reel vasco).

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
    return [1, 2, 3, 4, 5].map((k) => cr(a[k] ?? 0, b[k] ?? 0, c[k] ?? 0, d[k] ?? 0));
  };
}

export const REELS_PESCA = {
  "cap-de-creus": {
    // Texto exacto de Mikel (23/12): «dónde buscar», no «dónde se esconden».
    gancho: "Vaciamos el mar en el Cap de Creus: dónde buscar los peces",
    ganchoSub: "según nuestros datos",
    // Resumen cuando ya se ve todo (lo mismo que las etiquetas, nada nuevo).
    resumen: "Lubina, dorada, sepia, sargo, cabracho y besugo",
    resumenSub: "cada una en su fondo",
    pastilla: "Mándaselo a quien pesca contigo",
    cierre: { texto: "Mira cuándo hay buena mar en tu spot", ocre: "Enlace en la bio" },
    // v4 (2026-12-24, storyboard de Mikel: «una imagen más elevada, mostrando
    // nombres de pueblos/ciudades para ver de qué zona de España estamos
    // hablando, se vacía el mar con una visión más aérea, después recorremos
    // el cañón con los nombres de los peces, salimos, volvemos a un pueblo y,
    // desde arriba, "vuelve el mar" al estilo del de Euskadi»; y «puede durar
    // algo más para que dé tiempo a ir con calma»). 33 s:
    //   0-8 s     alto, norte arriba: los pueblos entran uno a uno y el mar se
    //             vacía desde el primer fotograma (gancho 0-7 s, pastilla 2-5 s);
    //   8-22,4    baja a Roses y la Muga y sigue por Cadaqués y el cabo hasta
    //             la cabecera; recorre el cañón mar adentro mirando hacia donde
    //             va; cada cartel sale al pasar por su sitio;
    //   22,4-26,6 sale del cañón, sube y vuelve a Cadaqués, norte arriba;
    //   26,6-31   desde arriba, «…y vuelve el mar» (como el vasco), de lo más
    //             hondo a 0 m;
    //   31-33     cierre encima del mar, que sigue moviéndose.
    tiempos: { gancho: [0, 7], pastilla: [2, 5], resumen: [7.2, 22.4], vaciar: [0, 8], vacio: [8, 26.6], vuelve: [26.6, 31], llenar: [26.6, 31], cierre: [31, 33], duracion: 33 },
    nivelInicial: -5, exponente: 1.6,
    // Rótulo de arriba mientras vuelve el mar: el del reel vasco (guiones.mjs, L[2]).
    vuelve: "…y vuelve el mar",
    vuelveSub: "sobre Cadaqués",
    // Portada: alto, con los pueblos, el mar casi vacío y el gancho entero.
    portada: 6.6,
    // Etiquetas de la página que no salen en el reel (los pueblos van como
    // `carteles`, con su momento; las demás se tapaban con las de pesca).
    ocultar: ["Llançà", "El Port de la Selva", "Cadaqués", "Roses", "Cap de Creus", "Veril de 50 m", "Plataforma continental", "Cabecera del cañón", "Cañón de Cap de Creus"],
    // Carteles que no son de pesca (`tipo` = clase CSS). Pueblos: GeoNames
    // (CC BY 4.0) con la costa de OpenStreetMap (assets/datos/pueblos-costa.json),
    // entran uno a uno al principio y Cadaqués vuelve al final. El nombre del
    // cañón (24/12, Mikel: «otro cartel en otro color con el nombre del
    // cañón»), en arena/ámbar, al entrar el vuelo en el cañón y antes de los
    // carteles de lo hondo; sobre su eje (lo más hondo de la franja, −636 m);
    // la cifra, la del fondo de la zona (−1.353 m, etiqueta «Cañón de Cap de
    // Creus» de la página, que en el reel se oculta).
    carteles: [
      { texto: "Roses", sub: "Costa Brava · Girona", tipo: "pueblo", x: -18.37, y: -2.54, alt_m: 0, desde: 0.2, hasta: 10.6 },
      { texto: "Cadaqués", tipo: "pueblo", x: -10.13, y: 0.44, alt_m: 0, desde: 0.6, hasta: 10.6 },
      { texto: "El Port de la Selva", tipo: "pueblo", x: -16.06, y: 5.75, alt_m: 0, desde: 1, hasta: 10.6 },
      { texto: "Llançà", tipo: "pueblo", x: -20.43, y: 8.51, alt_m: 0, desde: 1.4, hasta: 10.6 },
      { texto: "Empuriabrava", tipo: "pueblo", x: -22.98, y: -4.2, alt_m: 0, desde: 1.8, hasta: 10.6 },
      { texto: "Cañón de Cap de Creus", sub: "baja a más de 1.300 m", tipo: "canon", x: 0.4, y: 7, alt_m: -636, desde: 15.8, hasta: 22.4 },
      { texto: "Cadaqués\u00a0", tipo: "pueblo", x: -10.13, y: 0.44, alt_m: 0, desde: 25.4, hasta: 31 },
    ],
    // Etiquetas de pesca, de lo somero a lo hondo. x, y en km de la zona;
    // alt_m de la rejilla de la zona (alturas de preparar_datos.py, 100 m).
    // `hasta`: se quitan al empezar el cierre (no se cruzan con sus letras).
    marcas: [
      {
        texto: "Roses: boca del río Muga", sub: "→ lubina",
        x: -22.81, y: -5.2, alt_m: 0, lat: 42.238, lon: 3.123, especies: ["lubina"], desde: 11, hasta: 22.4,
        fuente: "Río Muga, desembocadura en el golfo de Roses (assets/datos/rios.json); lubina: hábitat «desembocaduras» de su ficha (especies.json, app_index)",
      },
      {
        texto: "Cadaqués, a 20 m: posidonia", sub: "→ dorada y sepia",
        x: -9.64, y: -0.44, alt_m: -22.9, lat: 42.281, lon: 3.283, especies: ["dorada", "sepia"], desde: 12.6, hasta: 22.4,
        fuente: "Pradera de Posidonia oceanica (EUSeaMap 2025, MB252; 77-86 % del fondo a 500 m en Port Lligat y Cala Nans con tipo-fondo.mjs); regla experta posidonia_cerca (sepia, dorada, salema) de especies.json; profundidad EMODnet",
      },
      {
        // 2026-12-23, Mikel: «sargo». EUSeaMap no resuelve la roca somera de la
        // costa: la roca es la orilla de acantilado del cabo en OpenStreetMap
        // (natural=cliff, vías 189139154 y 589514854, junto al faro; consulta
        // Overpass del 23/12), el tipo «acantilado» de tipo-fondo.mjs.
        texto: "Cap de Creus, a 20 m: roca", sub: "→ sargo",
        x: -6.3, y: 3.6, alt_m: -16, lat: 42.3176, lon: 3.3235, especies: ["sargo"], desde: 14.2, hasta: 22.4,
        fuente: "Orilla de acantilado del Cap de Creus (OpenStreetMap natural=cliff, vías 189139154 y 589514854, junto al faro; ODbL), tipo «acantilado» de tipo-fondo.mjs; regla experta orilla_roca_espuma (sargo, cabracho…) y sustrato roca del sargo (especies.json); cota EMODnet a 300 m del acantilado",
      },
      {
        texto: "Aquí, a 130 m: roca", sub: "→ cabracho",
        x: -6.1, y: 8.52, alt_m: -127.6, lat: 42.3621, lon: 3.3259, especies: ["cabracho"], desde: 16.6, hasta: 22.4,
        fuente: "Roca (EUSeaMap 2025, «Rock or other hard substrata», circalitoral profundo, MD151) en la cabecera del cañón; cabracho: sustrato roca y hábitat «Costa Brava y el Cap de Creus» (especies.json, guía de la Generalitat 2021)",
      },
      {
        texto: "Aquí, a 480 m: pared del cañón", sub: "→ besugo",
        x: 5, y: 3.5, alt_m: -476.5, lat: 42.3167, lon: 3.4607, especies: ["besugo"], desde: 19.8, hasta: 22.4,
        fuente: "Pared sur del cañón de Cap de Creus (EMODnet DTM 2024); besugo: hábitat «veriles y cañones submarinos» (especies.json, guía de la Generalitat 2021)",
      },
    ],
    // Cámara: [t, x, y, d, elev, rumbo]. Alto sobre la zona (de Empuriabrava
    // a Llançà) mientras se vacía; baja a Roses y sigue por Cadaqués y el cabo
    // hasta la cabecera; recorre el cañón mar adentro por su eje mirando hacia
    // donde va (rumbo −90 = al este), alto, por encima de las paredes; sale,
    // sube y vuelve a Cadaqués; se separa despacio mientras vuelve el mar.
    camara: [
      [0, -15, 5, 50, 70, 0],
      [4, -15, 4.7, 46, 68, 0],
      [8, -15.5, 4.2, 42, 64, 0],
      [10.2, -17, -2, 40, 56, 0],
      [11.6, -19, -3, 30, 52, 0],
      [13.2, -11, 2.5, 26, 48, -20],
      [14.8, -7.5, 6.5, 24, 46, -45],
      [16.2, -5.6, 8.6, 22, 46, -75],
      [18.4, -1.6, 7.8, 22, 45, -90],
      [20.6, 3.5, 6.2, 23, 45, -98],
      [22.4, 8, 5, 26, 48, -105],
      [24.6, 1, 3.5, 40, 58, -50],
      [26.6, -9.6, 0.8, 18, 60, 0],
      [28.8, -9.8, 0.6, 20, 62, 0],
      [31, -10, 0.4, 23, 64, 0],
      [33, -10.2, 0.3, 26, 66, 0],
    ],
    // Etiquetas de la escena más grandes (letras para 45-64 años), con borde
    // ocre, y ninguna en el 20 % de abajo (pastilla y contador) ni en el 31 %
    // de arriba (gancho y rótulos).
    css: ".et .txt { font-size: 21px !important; padding: 5px 13px !important; border: 2px solid var(--ocre) !important; } .et .txt small { font-size: 19px !important; font-weight: 700 !important; color: var(--ocre) !important; } .et.pueblo .txt { font-size: 19px !important; } #etiquetas { clip-path: inset(31% 0 20% 0); } .et.canon .txt { background: #F2C46D !important; color: #1A1204 !important; border-color: #7A4E00 !important; font-size: 23px !important; } .et.canon .txt small { color: #4A3000 !important; } .et.canon .punto { background: #F2C46D !important; } .et.canon .palo { background: #F2C46D !important; height: 10px !important; } .et.canon .txt { bottom: 10px !important; }",
  },
  // Rías Baixas (2026-12-24, semana del 28/12): el segundo con pesca y el
  // primero de Galicia. El accidente principal es la ría de Vigo: la cámara
  // sale de Vigo por la ría hasta la boca, junto a las Cíes, y sube por fuera
  // hasta Ons y la ría de Pontevedra; cada cartel sale al pasar por su sitio.
  // Sin datos nuevos de la red (EMODnet Seabed Habitats y Overpass no
  // contestaban): el fondo y la orilla salen de assets/datos/tipo-fondo.json
  // (EUSeaMap 2025 y OSM, ya calculados por tipo-fondo.mjs para los spots).
  "rias-baixas": {
    gancho: "Vaciamos el mar en las Rías Baixas: dónde buscar los peces",
    ganchoBr: "Vaciamos el mar<br>en las Rías Baixas: dónde<br>buscar los peces",
    ganchoSub: "según nuestros datos",
    resumen: "Lubina, besugo, maragota, sargo y rodaballo",
    resumenBr: "Lubina, besugo, maragota,<br>sargo y rodaballo",
    resumenSub: "cada una en su fondo",
    pastilla: "Mándaselo a quien pesca contigo",
    // Preferencia de Mikel (24/12): la pastilla, dentro de la banda del gancho
    // (no tapa el mapa ni los carteles). La entrada de los carteles a 1,6x con
    // rebote la hace grabar-reel.mjs para todos los reels de pesca.
    pastillaTop: 600,
    cierre: { texto: "Mira cuándo hay buena mar en tu spot", ocre: "Enlace en la bio" },
    // Vaciado 0-4 s por la ría de Vigo; 4-12,5 s, la boca, el veril frente a
    // las Cíes, Ons y Sanxenxo; cierre 12,5-14,5 s encima del relieve.
    tiempos: { gancho: [0, 6], pastilla: [2, 5], resumen: [6, 12.5], vaciar: [0, 4], vacio: [4, 12.5], cierre: [12.5, 14.5], duracion: 14.5 },
    nivelInicial: -20,
    // Portada: el veril frente a las Cíes ya al aire, con el gancho entero.
    portada: 5.3,
    ocultar: ["Vigo", "Cangas", "Sanxenxo", "Veril de 100 m"], // Cangas: la tapaba la pastilla
    marcas: [
      {
        texto: "Vigo: boca del río Lagares", sub: "→ lubina",
        x: 37.46, y: -6.86, alt_m: 0, lat: 42.238, lon: -8.72, especies: ["lubina"], desde: 0, hasta: 12.5,
        fuente: "Río Lagares, «Desembocadura (Ría de Vigo)» (assets/datos/rios.json, el punto del fichero); lubina: hábitat «desembocaduras» de su ficha (especies.json, app_index)",
      },
      {
        texto: "Frente a las Cíes, a 100 m: veril", sub: "→ besugo",
        x: 16.47, y: -8.85, alt_m: -102, lat: 42.22, lon: -8.975, especies: ["besugo"], desde: 4.6, hasta: 6.7, // se quita antes de pasar por encima del contador
        fuente: "Primer punto de más de 100 m al oeste de las Cíes en la rejilla de la zona (EMODnet DTM 2024, −102 m); besugo: hábitat «veriles y cañones submarinos» (especies.json, guía de la Generalitat 2021) y presente en atlantico_norte",
      },
      {
        texto: "Illa de Ons: orilla de roca", sub: "→ maragota y sargo",
        x: 20.24, y: 9.16, alt_m: 0, lat: 42.38288, lon: -8.92923, especies: ["maragota", "sargo"], desde: 7.6, hasta: 12.5,
        fuente: "Orilla de roca en el spot ons (assets/datos/tipo-fondo.json: orilla «roca», OpenStreetMap, ODbL); regla experta orilla_roca_espuma (sargo, maragota…) y sustrato roca de las dos fichas (especies.json; maragota: IEO, Labrus en Galicia)",
      },
      {
        texto: "Sanxenxo: fondo de arena", sub: "→ rodaballo",
        x: 30.23, y: 11.07, alt_m: 0, lat: 42.40015, lon: -8.80785, especies: ["rodaballo"], desde: 9.8, hasta: 12.5,
        fuente: "77 % de arena a 500 m de la orilla y 71 % a 1 km en el spot sanxenxo (assets/datos/tipo-fondo.json, EUSeaMap 2025, EMODnet Seabed Habitats, CC BY 4.0); rodaballo: sustrato arena («Fondos de arena, también playas», especies.json)",
      },
    ],
    // [t, x, y, d, elev, rumbo]: norte arriba siempre (girando se perdía la
    // orientación entre las dos rías). De Vigo por la ría hacia la boca, el
    // veril frente a las Cíes, por fuera hacia el norte hasta Ons y la ría de
    // Pontevedra, y se separa para ver las dos rías juntas.
    camara: [
      [0, 33, -6, 40, 55, 0],
      [1.6, 29, -6.5, 36, 53, 0],
      [3.2, 24, -7.2, 32, 50, 0],
      [4.6, 19, -6.5, 30, 48, 0],
      [6.3, 18, -2.5, 30, 47, 0],
      [8, 20, 9.5, 30, 47, 0],
      [10, 26, 13, 30, 47, 0],
      [12.5, 27, 8, 42, 49, 0],
      [14.5, 27, 5, 52, 50, 0],
    ],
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
      let nivel = n0 + (fondo - n0) * Math.pow(k, c.exponente ?? 2.2);
      // `llenar` (Cap de Creus v4, «vuelve el mar» como el reel vasco): el mar
      // vuelve de lo más hondo a 0 m, más tiempo en lo somero.
      if (T.llenar && t > T.llenar[0]) {
        const kl = Math.min((t - T.llenar[0]) / (T.llenar[1] - T.llenar[0]), 1);
        nivel = fondo * Math.pow(1 - kl, 2);
      }
      const [x, y, d, elev, rumbo] = cam(t);
      return { nivel, x, y, d, elev, rumbo };
    },
  };
}

// Cuándo queda al aire cada etiqueta (la página la enseña con el agua 15 m
// por debajo de su cota; las de tierra, siempre).
// Con `desde`, no antes (el cartel sale cuando la cámara pasa por su sitio).
export function momentoEtiqueta(zona, marca, fondo) {
  const c = REELS_PESCA[zona], T = c.tiempos, n0 = c.nivelInicial, desde = marca.desde ?? 0;
  if (marca.alt_m >= 0) return desde;
  const objetivo = marca.alt_m - 15;
  if (objetivo >= n0) return desde;
  const k = Math.pow((objetivo - n0) / (fondo - n0), 1 / (c.exponente ?? 2.2));
  return Math.max(desde, T.vaciar[0] + k * (T.vaciar[1] - T.vaciar[0]));
}

export const portadaPescaMs = (zona) => Math.round(REELS_PESCA[zona].portada * 1000);
