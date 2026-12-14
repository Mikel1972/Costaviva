// scripts/vacia-el-mar/guiones.mjs — guiones de los reels «Vacía el mar» de
// las zonas nuevas (2026-12-13, Mikel: prioridad del robot). Lógica pura (sin
// navegador): la usan grabar-reel.mjs (cámara y nivel de cada fotograma),
// montar-reel.mjs (rótulos) y el formato `vacia` del robot de reels
// (scripts/marketing/reels-datos/formatos/vacia.mjs). Tests:
// test/vacia-el-mar.test.js.
//
// La receta del reel vasco que funcionó (13/12: 2.864 reproducciones en
// 4 h 40, 7 clics al enlace de la bio), corregida con su curva de retención
// (la mitad se iba en los 5 primeros segundos, con 3 s de mar quieto; luego
// 40-50 % casi plano hasta el cierre):
//   0-3 s     el mar ya baja y la cámara ya se mueve desde el primer
//             fotograma; pregunta con el sitio y la cifra más llamativa;
//   0-7 s     el mar se vacía hasta el fondo de la zona;
//   7-12 s    la cámara baja al rasgo más llamativo (cañón, fosa) y lo recorre;
//   12-18 s   el mar sube a `nivelPuerto` y la cámara llega al puerto, donde
//             hay foto fina (scripts/vacia-el-mar/fotos.py, FINAS);
//   18-21 s   el mar vuelve a 0 m (22 s en total, más 2 s de cierre).
// Norte arriba (rumbo 0): Mikel no quiere vistas giradas. Excepción
// (2026-12-13, Mikel para la Nazaré): en las zonas con `rumboEje` la cámara
// vuela A LO LARGO del cañón, mirando hacia donde va (como el vuelo de
// Capbreton del reel vasco), baja entre las paredes y vuelve a norte arriba
// antes de llegar al puerto.
// Las cifras de los rótulos salen de los datos (etiquetas de la zona con su
// profundidad real) y del propio guion (el nivel del mar en el puerto).
import { corregirTodo } from "../marketing/reels-datos/terminos.mjs";

const suave = (x) => { x = Math.min(Math.max(x, 0), 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const tramo = (t, a, b) => suave((t - a) / (b - a));
const mezcla = (a, b, k) => a + (b - a) * k;
const mezclaLog = (a, b, k) => Math.exp(mezcla(Math.log(a), Math.log(b), k));

export const TIEMPOS = { gancho: 3, vaciar: [0, 7], bajar: [7, 8.5], recorrer: [8.5, 12], ir: [12, 15.5], puerto: [15.5, 18], llenar: [18, 21], duracion: 22 };

// Punto del eje (lista de [x, y] en km) a la fracción k de su longitud.
export function puntoEje(eje, k) {
  const largos = [0];
  for (let i = 1; i < eje.length; i++) largos.push(largos[i - 1] + Math.hypot(eje[i][0] - eje[i - 1][0], eje[i][1] - eje[i - 1][1]));
  const L = Math.min(Math.max(k, 0), 1) * largos.at(-1);
  let n = 1;
  while (n < eje.length - 1 && largos[n] < L) n++;
  const f = (L - largos[n - 1]) / (largos[n] - largos[n - 1] || 1);
  return [mezcla(eje[n - 1][0], eje[n][0], f), mezcla(eje[n - 1][1], eje[n][1], f)];
}

// cfg: { eje, dEje, elevEje, ria, puerto, nivelPuerto, dPuerto }
// Devuelve guion(t, v, D) → { nivel, x, y, d, elev, rumbo } (v: vista inicial).
export function guionTipo(cfg) {
  const T = TIEMPOS;
  const { eje, dEje = 16, elevEje = 34, ria, puerto, nivelPuerto, dPuerto = 1.6 } = cfg;
  const dRia = cfg.dRia ?? 6, elevPuerto = cfg.elevPuerto ?? 55;
  // Rumbo del eje en k (grados; misma convención que el vuelo vasco de grabar-reel.mjs).
  const rumboEn = (k) => {
    if (!cfg.rumboEje) return 0;
    const a = puntoEje(eje, Math.max(k - 0.08, 0)), b = puntoEje(eje, Math.min(k + 0.08, 1));
    return Math.atan2(-(b[0] - a[0]), b[1] - a[1]) * 180 / Math.PI;
  };
  return {
    duracion: T.duracion,
    contador: true,
    guion(t, v, D) {
      const fondo = D.min_m;
      // Desde el primer fotograma: el mar baja (sin rampa de entrada) y la cámara se acerca.
      const kV = Math.min(Math.max((t - T.vaciar[0]) / (T.vaciar[1] - T.vaciar[0]), 0), 1);
      let nivel = fondo * Math.pow(kV, 1.5);
      const kC = kV * (2 - kV);   // la cámara arranca ya moviéndose y frena al final
      // `inicio`: desplazamiento (km) del primer encuadre respecto a la vista de
      // la página (que siempre centra el bloque y en vertical recorta los lados).
      const ix = v.x + (cfg.inicio?.[0] ?? 0), iy = v.y + (cfg.inicio?.[1] ?? 0);
      const x0 = mezcla(ix, (ix + eje[0][0]) / 2, kC), y0 = mezcla(iy, (iy + eje[0][1]) / 2, kC);
      const d0 = mezclaLog(v.d, v.d * 0.8, kC), e0 = mezcla(55, 50, kC);
      let x = x0, y = y0, d = d0, elev = e0, rumbo = 0;
      if (t > T.bajar[0]) {
        const k = tramo(t, ...T.bajar);
        x = mezcla(x0, eje[0][0], k); y = mezcla(y0, eje[0][1], k);
        d = mezclaLog(d0, dEje, k); elev = mezcla(e0, elevEje, k); rumbo = mezcla(0, rumboEn(0), k);
      }
      if (t > T.recorrer[0]) {
        const k = tramo(t, ...T.recorrer);
        [x, y] = puntoEje(eje, k); d = dEje; elev = elevEje; rumbo = rumboEn(k);
      }
      if (t > T.ir[0]) {
        // De lejos mientras sube el mar (se ve toda la costa) y, al final, bajada al puerto.
        const kPos = tramo(t, T.ir[0], T.ir[1] - 1), kBaja = tramo(t, T.ir[1] - 2, T.ir[1]), fin = eje.at(-1);
        x = mezcla(fin[0], ria[0], kPos); y = mezcla(fin[1], ria[1], kPos);
        d = mezclaLog(cfg.rumboEje ? dEje : Math.max(dEje, 30), dRia, kBaja); elev = mezcla(elevEje, 48, kPos);
        rumbo = mezcla(rumboEn(1), 0, kPos);
        nivel = mezcla(fondo, nivelPuerto, tramo(t, T.ir[0] + 0.3, T.ir[1] - 1));
      }
      if (t > T.puerto[0]) {
        const kIn = tramo(t, T.puerto[0], T.puerto[1] - 1), kOut = tramo(t, T.puerto[1] - 1, T.puerto[1]);
        x = mezcla(ria[0], puerto[0], kIn); y = mezcla(ria[1], puerto[1], kIn);
        d = mezclaLog(mezclaLog(dRia, dPuerto, kIn), dPuerto * 1.5, kOut); elev = mezcla(48, elevPuerto, kIn); nivel = nivelPuerto;
      }
      if (t > T.llenar[0]) {
        const k = tramo(t, ...T.llenar);
        x = puerto[0]; y = puerto[1];
        // Como mucho a 5,5 km: más lejos se descargan las fotos finas (LOD_FINAS, 7 km) y el final sale borroso.
        d = mezclaLog(dPuerto * 1.5, Math.min(dPuerto * 3, 5.5), k); elev = mezcla(elevPuerto, elevPuerto + 7, k); nivel = mezcla(nivelPuerto, 0, k);
      }
      if (t > T.puerto[0]) rumbo = 0;
      return { nivel, x, y, d, elev, rumbo };
    },
  };
}

// Patrón «ciudad-cañón» (2026-12-13, Mikel con la Nazaré: «Debiera empezar
// sobrevolando la ciudad y mientras el agua desaparece…», corregido: «Al
// revés, entra al cañón por el final»). Para zonas con un cañón que nace
// junto a un pueblo (`patron: "ciudad-cañon"`; `eje` de la cabecera, junto
// a la costa, al fondo; `puerto` = el pueblo):
//   0-4 s     bajo sobre el pueblo (foto fina) y el mar ya baja desde el
//             primer fotograma (cifra en los 3 primeros segundos);
//   4-7,5 s   sale mar adentro POR ENCIMA del cañón vacío hasta su final;
//   7,5-9 s   baja y entra en el cañón por el final, girando hacia la costa;
//   9-15,5 s  recorre el eje del fondo a la cabecera, entre las paredes;
//   15,5-18,5 sale por la pared de la cabecera y sube hacia el cielo;
//   18,5-21,5 gira ~180° para mirar el cañón y el mar abierto, y el mar
//             vuelve a 0 m; 21,5-22 quieto; luego el cierre (montar-reel.mjs).
export const TIEMPOS_CC = { gancho: 3, vaciar: [0, 7.5], ciudad: [0, 4], alto: [4, 7.5], entrar: [7.5, 9], recorrer: [9, 15.5], subir: [15.5, 18.5], girar: [18.5, 21.5], llenar: [18.5, 21.5], duracion: 22 };

const angulo = (a) => ((a + 540) % 360) - 180;
export function guionCiudadCanon(cfg) {
  const T = TIEMPOS_CC;
  const { puerto, dEje = 16, elevEje = 30, dPuerto = 2.6, elevPuerto = 50, dAlto = 70, elevAlto = 55, dCielo = 120, elevCielo = 62 } = cfg;
  const vuelo = [...cfg.eje].reverse();            // del fondo a la cabecera
  const rumboEn = (k) => {
    const a = puntoEje(vuelo, Math.max(k - 0.06, 0)), b = puntoEje(vuelo, Math.min(k + 0.06, 1));
    return Math.atan2(-(b[0] - a[0]), b[1] - a[1]) * 180 / Math.PI;
  };
  const rDentro = rumboEn(0), rCabeza = rumboEn(1);
  const fondoEje = vuelo[0], cabeza = vuelo.at(-1), centro = cfg.centroFinal ?? puntoEje(vuelo, cfg.kFinal ?? 0.6);
  const dFinal = cfg.dFinal ?? 80, elevFinal = cfg.elevFinal ?? 66;
  // Rumbo final: mar adentro por defecto; `rumboFinal` lo abre hacia un lado para que la costa siga en el encuadre.
  const rFinal = cfg.rumboFinal ?? rFuera;
  // Mirando mar adentro: la dirección de conjunto, de la cabecera al fondo.
  const rFuera = Math.atan2(-(fondoEje[0] - cabeza[0]), fondoEje[1] - cabeza[1]) * 180 / Math.PI;
  // Salida del pueblo (0-4 s; por defecto hacia la cabecera, mirando mar
  // adentro, y subiendo a 2,2 veces dPuerto). Setúbal: el pueblo está lejos
  // de la cabecera y la plataforma de delante es lisa; mira al cañón que
  // tiene delante (`haciaInicio`, `rumboInicio`) y sube más (`dSalida`).
  const hacia = cfg.haciaInicio ?? cabeza, dSalida = cfg.dSalida ?? dPuerto * 2.2, rInicio = cfg.rumboInicio ?? rFuera;
  // Pasada la cabecera (hacia el pueblo), donde se sube al cielo.
  const tras = (() => { const a = puntoEje(vuelo, 0.92); const L = Math.hypot(cabeza[0] - a[0], cabeza[1] - a[1]) || 1; return [cabeza[0] + (cabeza[0] - a[0]) / L * 4, cabeza[1] + (cabeza[1] - a[1]) / L * 4]; })();
  return {
    duracion: T.duracion,
    contador: true,
    patron: "ciudad-cañon",
    guion(t, v, D) {
      const fondo = D.min_m;
      const kV = Math.min(Math.max((t - T.vaciar[0]) / (T.vaciar[1] - T.vaciar[0]), 0), 1);
      let nivel = fondo * Math.pow(kV, 1.5);
      // 0-4 s: sobre el pueblo, ya moviéndose hacia el mar y subiendo un poco.
      const kC = Math.min(t / T.ciudad[1], 1);
      const sal = 0.25 * kC * kC;
      let x = mezcla(puerto[0], hacia[0], sal), y = mezcla(puerto[1], hacia[1], sal);
      let d = mezclaLog(dPuerto, dSalida, kC * kC), elev = mezcla(elevPuerto, elevPuerto + 4, kC), rumbo = rInicio;
      if (t > T.alto[0]) {
        // Mar adentro, alto, por encima del cañón vacío hasta su final.
        const k = tramo(t, ...T.alto);
        const x0 = mezcla(puerto[0], hacia[0], 0.25), y0 = mezcla(puerto[1], hacia[1], 0.25);
        x = mezcla(x0, fondoEje[0], k); y = mezcla(y0, fondoEje[1], k);
        // Sube deprisa al principio: de cerca, la plataforma (rejilla de 100 m) se ve borrosa.
        d = mezclaLog(dSalida, dAlto, Math.min(Math.sqrt(k) * 1.4, 1)); elev = mezcla(elevPuerto + 4, elevAlto, k);
        rumbo = rInicio + angulo(rFuera - rInicio) * k;
      }
      if (t > T.entrar[0]) {
        // Baja y entra por el final, girando para mirar a la costa.
        const k = tramo(t, ...T.entrar);
        x = fondoEje[0]; y = fondoEje[1];
        d = mezclaLog(dAlto, dEje, k); elev = mezcla(elevAlto, elevEje, k); rumbo = rFuera + angulo(rDentro - rFuera) * k;
      }
      if (t > T.recorrer[0]) {
        const k = tramo(t, ...T.recorrer);
        [x, y] = puntoEje(vuelo, k); d = dEje; elev = elevEje; rumbo = rumboEn(k);
      }
      if (t > T.subir[0]) {
        const k = tramo(t, ...T.subir);
        x = mezcla(cabeza[0], tras[0], k); y = mezcla(cabeza[1], tras[1], k);
        d = mezclaLog(dEje, dCielo, k); elev = mezcla(elevEje, elevCielo, k); rumbo = rCabeza;
      }
      if (t > T.girar[0]) {
        const k = tramo(t, ...T.girar);
        // Encuadre final más cenital y más cerca: mirando mar adentro no se ve el borde del bloque.
        x = mezcla(tras[0], centro[0], k); y = mezcla(tras[1], centro[1], k);
        d = mezclaLog(dCielo, dFinal, k); elev = mezcla(elevCielo, elevFinal, k); rumbo = rCabeza + angulo(rFinal - rCabeza) * k;
      }
      if (t > T.llenar[0]) nivel = mezcla(fondo, 0, tramo(t, ...T.llenar));
      return { nivel, x, y, d, elev, rumbo };
    },
  };
}

// Zonas con reel del robot. `rasgo.etiqueta` es el texto de una etiqueta de
// assets/vacia-el-mar/zonas/<zona>.json: su profundidad real va al rótulo.
// `revisado: true` = alguien ha mirado los fotogramas (foto nítida en el
// puerto, sin primer plano borroso, rótulos legibles): solo esas las usa el
// robot. Afinar con `grabar-reel.mjs <zona> x.mp4 --cuadros 0,330,540,690,760`.
export const ZONAS_REEL = {
  asturias: {
    revisado: true,
    sitio: "el mar de Asturias",
    gancho: "Un cañón de más de {n} m",
    rasgo: { nombre: "el cañón de Avilés", frase: "…y bajamos al<br>cañón de Avilés", etiqueta: "Cañón de Avilés" },
    lugarPuerto: "Cudillero",
    // Texto del pie del reel ({rasgo} = profundidad real, «más de 3.200 m de profundidad»).
    historia: "Vaciamos el mar y bajamos al cañón de Avilés: un tajo submarino de {rasgo} que nace frente a Cabo Peñas. Luego vamos a Cudillero, con el mar a −40 m, y lo volvemos a llenar.",
    datos: "EMODnet Bathymetry, Copernicus DEM, PNOA (IGN)",
    // De la cabecera, frente a Cabo Peñas, cañón abajo hacia el norte (de lejos:
    // de cerca, el fondo de −3.000 a −4.800 m es un azul casi liso).
    eje: [[1, -3], [-2, 6], [-7, 11], [-11, 17]],
    ria: [-15.6, -28], puerto: [-15.8, -29.1], nivelPuerto: -40, dPuerto: 1.5, dEje: 34, elevEje: 42, dRia: 4,
  },
  "cook-strait": {
    revisado: true,
    sitio: "Cook Strait",
    gancho: "A canyon over {n} m deep",
    rasgo: { nombre: "the Cook Strait Canyon", frase: "…and fly up the<br>Cook Strait Canyon", etiqueta: "Cook Strait Canyon" },
    lugarPuerto: "Wellington",
    historia: "We drain the sea and fly up the Cook Strait Canyon, from {rasgo}, where it heads down to the Hikurangi Trough, up towards the strait. Then we fly to Wellington Harbour with the sea at −15 m, and fill it back up.",
    datos: "GEBCO, Copernicus DEM, LINZ (CC BY 4.0)",
    // Del fondo de la fosa de Hikurangi, cañón arriba, hacia el estrecho.
    eje: [[30, -39], [29, -32], [26, -25], [21, -18], [13, -15.5], [5, -14], [-2, -10], [-5, 0]],
    ria: [13.2, 19.9], puerto: [13.5, 20.8], nivelPuerto: -15, dPuerto: 2.6, dEje: 12, elevEje: 26, dRia: 4, elevPuerto: 50,
    // 14/12 (Mikel: «exactamente el mismo» que el vasco): vuelo bajo por el eje del cañón, del fondo hacia el estrecho.
    rumboEje: true,
  },
  tenerife: {
    revisado: true,
    sitio: "el mar de Tenerife",
    gancho: "Una montaña que nace a más de {n} m",
    rasgo: { nombre: "el fondo entre Tenerife y Gran Canaria", frase: "…y bajamos entre<br>Tenerife y Gran Canaria", etiqueta: "Entre Tenerife y Gran Canaria" },
    lugarPuerto: "Los Cristianos",
    historia: "Vaciamos el mar y Tenerife aparece entera: una montaña que nace a {rasgo}, en el canal hacia Gran Canaria, y sube hasta el Teide. Luego vamos a Los Cristianos, con el mar a −30 m, y lo volvemos a llenar.",
    datos: "EMODnet Bathymetry, Copernicus DEM, PNOA (IGN)",
    // Por fuera de la costa sureste, mirando a la isla que sube del fondo, hacia el sur.
    eje: [[34, -8], [26, -16], [16, -24], [4, -31]],
    ria: [-18.6, -26.8], puerto: [-18.7, -27.6], nivelPuerto: -30, dPuerto: 2.2, dEje: 40, elevEje: 34, dRia: 4,
  },
  "rias-baixas": {
    sitio: "las Rías Baixas",
    gancho: "Un talud de más de {n} m",
    rasgo: { nombre: "el talud continental", frase: "…y bajamos al<br>talud continental", etiqueta: "Talud continental" },
    lugarPuerto: "Vigo",
    historia: "Vaciamos el mar y bajamos al talud continental, que cae a {rasgo} frente a las Rías Baixas. Luego entramos en la ría de Vigo, con el mar a −20 m, y lo volvemos a llenar.",
    datos: "EMODnet Bathymetry, Copernicus DEM, PNOA (IGN)",
    // Del talud, por la plataforma, hasta las Cíes.
    eje: [[-42, -10], [-28, -8], [-10, -6], [10, -8]],
    ria: [35.5, -5.6], puerto: [37.2, -6.8], nivelPuerto: -20, dPuerto: 1.5, dEje: 32, elevEje: 40, dRia: 4,
  },
  // 2026-12-13 (Mikel): a Nazaré, em português. Voo ao longo do canhão, do
  // fundo (mais de 4.100 m) até à cabeça, quase na praia, e acaba na Nazaré.
  nazare: {
    revisado: true,   // fotogramas mirados el 13/12 (patrón ciudad-cañón, storyboard de Mikel)
    patron: "ciudad-cañon",
    sitio: "o mar da Nazaré",
    gancho: "Um canhão de mais de {n} m que começa a 2 km da praia",
    rasgo: { nombre: "o canhão da Nazaré", frase: "…e entramos no<br>canhão da Nazaré", etiqueta: "Canhão da Nazaré" },
    lugarPuerto: "Nazaré",
    historia: "Começamos sobre a Nazaré e esvaziamos o mar. Voamos por cima do canhão até ao fim, a {rasgo}, entramos nele e percorremo-lo até à cabeça, mesmo em frente à praia. Saímos pela última parede, subimos ao céu e viramo-nos para ver o mar voltar a encher tudo.",
    datos: "EMODnet Bathymetry, Copernicus DEM, DGT (Ortofotos 2018)",
    // Eixo do canhão (o mais fundo de cada faixa), da cabeça, junto à praia, para o fundo.
    eje: [[41, 2.8], [36, 4.3], [26, 4.5], [16, 2], [8, -5.6], [0, -8], [-12, -9], [-24, -7], [-34, -6.8], [-44, -4], [-49, -0.5]],
    puerto: [45.0, 2.6], dPuerto: 2.6, elevPuerto: 50, dAlto: 70, elevAlto: 55, dEje: 16, elevEje: 30, dCielo: 110, elevCielo: 60,
    // Al final, de espaldas a la Nazaré mirando el cañón y el mar abierto (la costa en primer plano).
    kFinal: 0.96, dFinal: 34, elevFinal: 48, rumboFinal: -15,
    // Sem cota no porto: o mar volta a 0 m (rótulos do padrão).
    nivelPuerto: 0,
  },
  // 2026-12-14 (contenido de Portugal): o canhão de Setúbal, com o mesmo
  // padrão da Nazaré. Começa sobre Sesimbra; a cabeça do canhão fica na baía
  // de Setúbal, a uns 10 km da costa de Tróia.
  setubal: {
    revisado: true,   // fotogramas mirados el 14/12 (patrón ciudad-cañón, como a Nazaré)
    patron: "ciudad-cañon",
    sitio: "o mar de Sesimbra",
    gancho: "Um canhão de mais de {n} m ao largo de Sesimbra",
    rasgo: { nombre: "o canhão de Setúbal", frase: "…e entramos no<br>canhão de Setúbal", etiqueta: "Canhão de Setúbal" },
    lugarPuerto: "Sesimbra",
    historia: "Começamos sobre Sesimbra e esvaziamos o mar. Voamos por cima do canhão de Setúbal até ao fim, a {rasgo}, entramos nele e percorremo-lo até à cabeça, na baía de Setúbal. Saímos pela última parede, subimos ao céu e viramo-nos para ver o mar voltar a encher tudo.",
    datos: "EMODnet Bathymetry, Copernicus DEM, DGT (Ortofotos 2018)",
    // Eixo do canhão (o mais fundo de cada faixa), da cabeça, na baía, para o fundo.
    eje: [[42, 1.5], [36, -0.5], [25, 0.3], [15, -0.3], [5, 1], [-2, -3.5], [-9, -7], [-14, -13.5], [-22, -15], [-28, -22], [-35, -23.5], [-42, -20.5], [-46, -19]],
    puerto: [24.3, 17.8], dPuerto: 3.4, elevPuerto: 50, dAlto: 70, elevAlto: 55, dEje: 16, elevEje: 30, dCielo: 110, elevCielo: 60,
    // A cabeça fica a 25 km de Sesimbra e a plataforma da frente é lisa: ao
    // princípio olha para sul, para o canhão que aparece à frente da vila.
    haciaInicio: [23, 5], rumboInicio: 170, dSalida: 28,
    // Ao fim, vira-se para norte: a baía a encher, com Sesimbra, a Arrábida,
    // Setúbal e Tróia à frente (centroFinal: o ponto olhado, fora do eixo).
    centroFinal: [34, 12], dFinal: 40, elevFinal: 42, rumboFinal: -10,
    nivelPuerto: 0,
  },

  cantabria: {
    revisado: true,
    sitio: "el mar de Cantabria",
    gancho: "Más de {n} m a menos de 40 km de la costa",
    rasgo: { nombre: "el talud continental", frase: "…y bajamos al<br>talud continental", etiqueta: "Talud continental" },
    lugarPuerto: "Santander",
    historia: "Vaciamos el mar y bajamos al talud continental, que cae a {rasgo} a menos de 40 km de la costa. Luego vamos a Santander, con el mar a −10 m: la bahía se queda casi sin agua. Y lo volvemos a llenar.",
    datos: "EMODnet Bathymetry, Copernicus DEM, PNOA (IGN)",
    // Por una de las cárcavas del talud, de la plataforma hacia el fondo.
    eje: [[8, -8], [10, 0], [10, 8], [6, 14]],
    inicio: [-8, 0],   // que Santander entre en el primer fotograma
    ria: [-17.0, -25.8], puerto: [-17.5, -27.2], nivelPuerto: -10, dPuerto: 2.2, dEje: 32, elevEje: 40, dRia: 4,
  },
  // 2026-12-14 (Mikel: «exactamente el mismo [que el vasco], en zonas con
  // cañones»): vuelo por el eje del cañón, del fondo a la cabecera, entre las
  // paredes, y salida por encima del pueblo.
  kaikoura: {
    revisado: true,   // fotogramas mirados el 14/12 (patrón ciudad-cañón, storyboard de Mikel)
    patron: "ciudad-cañon",
    sitio: "the sea off Kaikōura",
    gancho: "Past {n} m, under 5 km from shore",
    ganchoEtiqueta: "Canyon head",
    rasgo: { nombre: "the Kaikōura Canyon", frase: "…and into the<br>Kaikōura Canyon", etiqueta: "Kaikōura Canyon" },
    lugarPuerto: "Kaikōura",
    historia: "We start over Kaikōura and drain the sea. We fly out over the empty canyon to its far end, {rasgo}, drop in and fly it back to its head, where the seafloor is past 1,000 m less than 5 km off the coast. Then we climb out over the last wall and turn round to watch the sea fill it all back up.",
    datos: "GEBCO, Copernicus DEM, LINZ (CC BY 4.0)",
    // Eje del cañón (lo más hondo de cada franja), de la cabecera, frente a la
    // península, al fondo; la cámara lo recorre al revés (patrón ciudad-cañón).
    eje: [[-17, 3], [-14.5, -1.5], [-12, -5], [-8, -6], [-3, -7], [3, -9.5], [12, -9], [20, -4]],
    puerto: [-17.2, 12.6], dPuerto: 3, elevPuerto: 50, dAlto: 60, elevAlto: 55, dEje: 10, elevEje: 24, dCielo: 70, elevCielo: 60,
    // Al final, girados ~180°: desde encima de la costa, mirando mar adentro
    // al cañón que se llena, con el pueblo y la península en primer plano
    // (mirando mar adentro desde el mar, con el mar ya lleno, sale todo azul).
    kFinal: 1, dFinal: 40, elevFinal: 26, rumboFinal: -165,
    nivelPuerto: 0,
  },
};

export const GUIONES_ZONAS = Object.fromEntries(Object.entries(ZONAS_REEL).map(([z, c]) => [z, c.patron === "ciudad-cañon" ? guionCiudadCanon(c) : guionTipo(c)]));

const menos = "−";
const miles = (n, idioma) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, idioma === "en" ? "," : ".");
// Profundidad honesta para un rótulo: hacia abajo a la centena («más de 3.200 m»).
export function masDe(altM, idioma = "es") {
  const n = Math.floor(Math.abs(altM) / 100) * 100;
  if (idioma === "pt") return `mais de ${miles(n, "pt")} m de profundidade`;
  return idioma === "en" ? `over ${miles(n, "en")} m deep` : `más de ${miles(n, "es")} m de profundidad`;
}

// Rótulos del reel: [{ desde, hasta, texto, sub? }] en segundos, más el cierre.
// D: el JSON de la zona; ruta: la de su página (functions/_lib/vacia-el-mar.js).
export function rotulos(zona, D, ruta) {
  const c = ZONAS_REEL[zona];
  if (!c) throw new Error(`zona sin reel: ${zona}`);
  const en = D.idioma === "en";
  const e = D.etiquetas.find((x) => x.texto === c.rasgo.etiqueta);
  if (!e || !(e.alt_m < -100)) throw new Error(`${zona}: el rasgo ${c.rasgo.etiqueta} no está en los datos`);
  const T = TIEMPOS;
  const nivel = `${menos}${miles(Math.abs(c.nivelPuerto), D.idioma)} m`;
  // La cifra más llamativa en los 3 primeros segundos (curva de retención).
  // El rótulo del puerto sale cuando el mar ya está a su cota (antes, el
  // contador decía −2.226 m con «con el mar a −15 m» encima).
  // `ganchoEtiqueta`: la cifra del gancho sale de otra etiqueta (Kaikōura: la
  // cabecera del cañón, a −1.000 m cerca de la costa; el vuelo, por el fondo).
  const eg = c.ganchoEtiqueta ? D.etiquetas.find((x) => x.texto === c.ganchoEtiqueta) : e;
  if (!eg) throw new Error(`${zona}: la etiqueta del gancho ${c.ganchoEtiqueta} no está en los datos`);
  const gancho = c.gancho.replace("{n}", miles(Math.floor(Math.abs(eg.alt_m) / 100) * 100, D.idioma));
  const pt = D.idioma === "pt";
  const TC = TIEMPOS_CC;
  const L = { es: ["Vaciamos el mar…", "…y salimos hacia el cielo", "…y vuelve el mar"], en: ["We drain the sea…", "…and climb into the sky", "…and the sea comes back"], pt: ["Esvaziamos o mar…", "…e subimos até ao céu", "…e o mar volta"] }[pt ? "pt" : en ? "en" : "es"];
  const pregunta = pt ? `O que há debaixo<br>d${c.sitio}?` : en ? `What's under<br>${c.sitio}?` : `¿Qué hay bajo<br>${c.sitio}?`;
  const lista = c.patron === "ciudad-cañon"
    ? [
        { desde: 0, hasta: TC.gancho, texto: pregunta, sub: gancho },
        { desde: TC.gancho, hasta: TC.entrar[0], texto: L[0] },
        { desde: TC.entrar[0], hasta: TC.subir[0], texto: c.rasgo.frase, sub: masDe(e.alt_m, pt ? "pt" : en ? "en" : "es") },
        { desde: TC.subir[0], hasta: TC.llenar[0], texto: L[1] },
        { desde: TC.llenar[0], hasta: TC.duracion, texto: L[2] },
      ]
    : pt
    ? [
        { desde: 0, hasta: T.gancho, texto: `O que há debaixo<br>d${c.sitio}?`, sub: gancho },
        { desde: T.gancho, hasta: T.bajar[0], texto: "Esvaziamos o mar…" },
        { desde: T.bajar[0], hasta: T.ir[0], texto: c.rasgo.frase, sub: masDe(e.alt_m, "pt") },
        { desde: T.ir[1] - 1, hasta: T.llenar[0], texto: `Na ${c.lugarPuerto},<br>com o mar a ${nivel}` },
        { desde: T.llenar[0], hasta: T.duracion, texto: "…e o mar volta" },
      ]
    : en
    ? [
        { desde: 0, hasta: T.gancho, texto: `What's under<br>${c.sitio}?`, sub: gancho },
        { desde: T.gancho, hasta: T.bajar[0], texto: "We drain the sea…" },
        { desde: T.bajar[0], hasta: T.ir[0], texto: c.rasgo.frase, sub: masDe(e.alt_m, "en") },
        { desde: T.ir[1] - 1, hasta: T.llenar[0], texto: `Off ${c.lugarPuerto},<br>with the sea at ${nivel}` },
        { desde: T.llenar[0], hasta: T.duracion, texto: "…and the sea comes back" },
      ]
    : [
        { desde: 0, hasta: T.gancho, texto: `¿Qué hay bajo<br>${c.sitio}?`, sub: gancho },
        { desde: T.gancho, hasta: T.bajar[0], texto: "Vaciamos el mar…" },
        { desde: T.bajar[0], hasta: T.ir[0], texto: c.rasgo.frase, sub: masDe(e.alt_m, "es") },
        { desde: T.ir[1] - 1, hasta: T.llenar[0], texto: `Frente a ${c.lugarPuerto},<br>con el mar a ${nivel}` },
        { desde: T.llenar[0], hasta: T.duracion, texto: "…y vuelve el mar" },
      ];
  const web = `costaviva.org${ruta}`;
  const cierre = pt
    ? { arriba: "Agora é a sua vez", grande: "Esvazie o mar", ocre: "em 3D", web, comparte: "Envie a quem<br>pesca consigo" }
    : en
    ? { arriba: "Your turn", grande: "Drain the sea", ocre: "in 3D", web, comparte: "Send this to your<br>fishing buddy" }
    : { arriba: "Ahora tú", grande: "Vacía el mar", ocre: "en 3D", web, comparte: "Mándaselo a quien<br>pesca contigo" };
  // Expresiones vetadas (2026-12-14, Mikel, terminos.mjs): golfo de Bizkaia o Cantábrico.
  return corregirTodo({ rotulos: lista, cierre, rasgo: { texto: e.texto, alt_m: e.alt_m }, nivelPuerto: c.nivelPuerto, lugarPuerto: c.lugarPuerto, sitio: c.sitio, rasgoNombre: c.rasgo.nombre });
}
