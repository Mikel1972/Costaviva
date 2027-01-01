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

// Variante «trepar la pared final» (2026-12-14, Mikel con el reel de la
// Nazaré: «más lento por el cañón», «subir la pared final como quien la
// escala» y «salir al cielo viendo lo cerca que está la cabeza del faro»).
// Solo con `trepar` en la zona; sin él, el patrón de siempre. Tiempos propios
// (`tiempos` de la zona, encima de TIEMPOS_CC), por ejemplo:
//   0-3,5 s   bajo sobre el pueblo, el mar ya baja;
//   3,5-6,5   mar adentro, alto, mirando el cañón vacío (`altoHasta`);
//   6,5-8,5   baja y entra en el cañón en `entrada` (no por el final: se
//             recorre menos cañón para ir más despacio);
//   8,5-14,5  recorre el eje hasta la cabecera, bajo, con el punto mirado en
//             el fondo (`zEje`, metros por vértice del eje): paredes en el
//             encuadre y no un azul liso;
//   14,5-17,5 trepa la pared final (`trepar.ruta`, [x, y, z m] del pie a la
//             orilla): bajo, cerca de la pared, mirando pendiente arriba;
//   17,5-20   sale hacia el cielo, retrocediendo, hasta encuadrar la cabeza
//             con la costa (`centroFinal`, `rumboFinal`…; `farol`: etiqueta
//             y rótulo propios);
//   20-22,5   el mar vuelve a 0 m; luego el cierre (montar-reel.mjs).
// El guion devuelve además `z` (metros): la altura del punto mirado.
export const tiemposDe = (cfg) => ({ ...TIEMPOS_CC, ...(cfg.tiempos || {}) });

// Fracción (0-1) de la longitud de `eje` del punto del eje más cercano a p.
export function fraccionEje(eje, p) {
  const largos = [0];
  for (let i = 1; i < eje.length; i++) largos.push(largos[i - 1] + Math.hypot(eje[i][0] - eje[i - 1][0], eje[i][1] - eje[i - 1][1]));
  let mejor = Infinity, k = 0;
  for (let i = 1; i < eje.length; i++) {
    const [ax, ay] = eje[i - 1], dx = eje[i][0] - ax, dy = eje[i][1] - ay, L2 = dx * dx + dy * dy || 1;
    const f = Math.min(Math.max(((p[0] - ax) * dx + (p[1] - ay) * dy) / L2, 0), 1);
    const dist = Math.hypot(ax + dx * f - p[0], ay + dy * f - p[1]);
    if (dist < mejor) { mejor = dist; k = (largos[i - 1] + f * (largos[i] - largos[i - 1])) / largos.at(-1); }
  }
  return k;
}
// Valor por vértice (vals) interpolado a la fracción k de la longitud de eje.
function valorEje(eje, vals, k) {
  const largos = [0];
  for (let i = 1; i < eje.length; i++) largos.push(largos[i - 1] + Math.hypot(eje[i][0] - eje[i - 1][0], eje[i][1] - eje[i - 1][1]));
  const L = Math.min(Math.max(k, 0), 1) * largos.at(-1);
  let n = 1;
  while (n < eje.length - 1 && largos[n] < L) n++;
  return mezcla(vals[n - 1], vals[n], (L - largos[n - 1]) / (largos[n] - largos[n - 1] || 1));
}
// Ritmo casi constante (pico 1,5 veces la media; `suave` llega a 3): por
// dentro del cañón la velocidad que se ve es la del pico.
const lento = (x) => { x = Math.min(Math.max(x, 0), 1); return x * x * (3 - 2 * x); };

// Luz de la página (assets/js/vacia-el-mar.js, `U.luz`), en coordenadas de la escena.
export const LUZ_PAGINA = [-1.0, 1.25, -0.85];
const angulo = (a) => ((a + 540) % 360) - 180;
export function guionCiudadCanon(cfg) {
  const T = tiemposDe(cfg);
  const { puerto, dEje = 16, elevEje = 30, dPuerto = 2.6, elevPuerto = 50, dAlto = 70, elevAlto = 55, dCielo = 120, elevCielo = 62 } = cfg;
  const vuelo = [...cfg.eje].reverse();            // del fondo a la cabecera
  const rumboEn = (k) => {
    const a = puntoEje(vuelo, Math.max(k - 0.06, 0)), b = puntoEje(vuelo, Math.min(k + 0.06, 1));
    return Math.atan2(-(b[0] - a[0]), b[1] - a[1]) * 180 / Math.PI;
  };
  const rDentro = rumboEn(0), rCabeza = rumboEn(1);
  const fondoEje = vuelo[0], cabeza = vuelo.at(-1), centro = cfg.centroFinal ?? puntoEje(vuelo, cfg.kFinal ?? 0.6);
  const dFinal = cfg.dFinal ?? 80, elevFinal = cfg.elevFinal ?? 66;
  // Mirando mar adentro: la dirección de conjunto, de la cabecera al fondo.
  const rFuera = Math.atan2(-(fondoEje[0] - cabeza[0]), fondoEje[1] - cabeza[1]) * 180 / Math.PI;
  // Rumbo final: mar adentro por defecto; `rumboFinal` lo abre hacia un lado para que la costa siga en el encuadre.
  const rFinal = cfg.rumboFinal ?? rFuera;
  // Salida del pueblo (0-4 s; por defecto hacia la cabecera, mirando mar
  // adentro, y subiendo a 2,2 veces dPuerto). Setúbal: el pueblo está lejos
  // de la cabecera y la plataforma de delante es lisa; mira al cañón que
  // tiene delante (`haciaInicio`, `rumboInicio`) y sube más (`dSalida`).
  const hacia = cfg.haciaInicio ?? cabeza, dSalida = cfg.dSalida ?? dPuerto * 2.2, rInicio = cfg.rumboInicio ?? rFuera;
  // Pasada la cabecera (hacia el pueblo), donde se sube al cielo.
  const tras = (() => { const a = puntoEje(vuelo, 0.92); const L = Math.hypot(cabeza[0] - a[0], cabeza[1] - a[1]) || 1; return [cabeza[0] + (cabeza[0] - a[0]) / L * 4, cabeza[1] + (cabeza[1] - a[1]) / L * 4]; })();
  // Variante «trepar» (ver arriba).
  const TR = cfg.trepar;
  const altoHasta = cfg.altoHasta ?? fondoEje;
  const kE = cfg.entrada ? fraccionEje(vuelo, cfg.entrada) : 0;
  const zVuelo = cfg.zEje ? [...cfg.zEje].reverse() : null;
  const zEn = (k) => (zVuelo ? valorEje(vuelo, zVuelo, k) : 0);
  const dEjeFin = cfg.dEjeFin ?? dEje, elevEjeFin = cfg.elevEjeFin ?? elevEje;
  const ruta = TR?.ruta, rutaXY = ruta?.map((p) => [p[0], p[1]]);
  const rTrepar = TR ? (TR.rumbo ?? Math.atan2(-(ruta.at(-1)[0] - ruta[0][0]), ruta.at(-1)[1] - ruta[0][1]) * 180 / Math.PI) : 0;
  const zFinal = cfg.zFinal ?? 0;
  return {
    duracion: T.duracion,
    contador: true,
    patron: "ciudad-cañon",
    tiempos: T,
    guion(t, v, D) {
      const fondo = D.min_m;
      const kV = Math.min(Math.max((t - T.vaciar[0]) / (T.vaciar[1] - T.vaciar[0]), 0), 1);
      let nivel = fondo * Math.pow(kV, 1.5);
      // 0-4 s: sobre el pueblo, ya moviéndose hacia el mar y subiendo un poco.
      const kC = Math.min(t / T.ciudad[1], 1);
      const sal = 0.25 * kC * kC;
      let x = mezcla(puerto[0], hacia[0], sal), y = mezcla(puerto[1], hacia[1], sal);
      let d = mezclaLog(dPuerto, dSalida, kC * kC), elev = mezcla(elevPuerto, elevPuerto + 4, kC), rumbo = rInicio, z = 0;
      if (t > T.alto[0]) {
        // Mar adentro, alto, por encima del cañón vacío hasta su final.
        const k = tramo(t, ...T.alto);
        const x0 = mezcla(puerto[0], hacia[0], 0.25), y0 = mezcla(puerto[1], hacia[1], 0.25);
        x = mezcla(x0, altoHasta[0], k); y = mezcla(y0, altoHasta[1], k);
        // Sube deprisa al principio: de cerca, la plataforma (rejilla de 100 m) se ve borrosa.
        d = mezclaLog(dSalida, dAlto, Math.min(Math.sqrt(k) * 1.4, 1)); elev = mezcla(elevPuerto + 4, elevAlto, k);
        rumbo = rInicio + angulo(rFuera - rInicio) * k;
      }
      if (TR) {
        const entrada = puntoEje(vuelo, kE), rEntrada = rumboEn(kE);
        if (t > T.entrar[0]) {
          // Baja y entra en el cañón en `entrada`, girando para mirar a la costa.
          const k = tramo(t, ...T.entrar);
          x = mezcla(altoHasta[0], entrada[0], k); y = mezcla(altoHasta[1], entrada[1], k); z = mezcla(0, zEn(kE), k);
          d = mezclaLog(dAlto, dEje, k); elev = mezcla(elevAlto, elevEje, k); rumbo = rFuera + angulo(rEntrada - rFuera) * k;
        }
        if (t > T.recorrer[0]) {
          const k = lento((t - T.recorrer[0]) / (T.recorrer[1] - T.recorrer[0])), kk = mezcla(kE, 1, k);
          [x, y] = puntoEje(vuelo, kk); z = zEn(kk);
          d = mezclaLog(dEje, dEjeFin, k); elev = mezcla(elevEje, elevEjeFin, k); rumbo = rEntrada + angulo(rumboEn(kk) - rEntrada);
        }
        if (t > T.trepar[0]) {
          // Trepa la pared final: el punto mirado sube por la pendiente y la
          // cámara, baja y cerca, va detrás mirando pendiente arriba.
          const k = lento((t - T.trepar[0]) / (T.trepar[1] - T.trepar[0])), kA = lento(Math.min(k * 2, 1));
          [x, y] = puntoEje(rutaXY, k); z = valorEje(rutaXY, ruta.map((p) => p[2]), k);
          d = mezclaLog(dEjeFin, TR.d, kA); elev = mezcla(elevEjeFin, TR.elev, kA); rumbo = rCabeza + angulo(rTrepar - rCabeza) * kA;
        }
        if (t > T.subir[0]) {
          // Sale al cielo retrocediendo: la cabeza del cañón y la costa juntas.
          const k = tramo(t, ...T.subir), fin = ruta.at(-1);
          x = mezcla(fin[0], centro[0], k); y = mezcla(fin[1], centro[1], k); z = mezcla(fin[2], zFinal, k);
          d = mezclaLog(TR.d, dFinal, k); elev = mezcla(TR.elev, elevFinal, k); rumbo = rTrepar + angulo(rFinal - rTrepar) * k;
        }
        if (t > T.llenar[0]) {
          // Quieto (apenas se separa) mientras vuelve el mar.
          const k = tramo(t, ...T.llenar);
          x = centro[0]; y = centro[1]; z = zFinal; d = dFinal * (1 + 0.08 * k); elev = elevFinal; rumbo = rFinal;
          nivel = mezcla(fondo, 0, k);
        }
        // `luzCanon` (Kaikōura, 17/12): luz baja de lado y relieve realzado por
        // dentro del cañón (el fondo liso de GEBCO, con la luz de siempre, sale
        // azul plano); entra con la bajada y se va al subir al cielo.
        if (cfg.luzCanon) {
          const k = tramo(t, ...T.entrar) * (1 - tramo(t, ...T.subir));
          const L = LUZ_PAGINA.map((a, i) => mezcla(a, cfg.luzCanon[i], k));
          return { nivel, x, y, d, elev, rumbo, z, luz: L, realce: mezcla(0, cfg.realceCanon ?? 1, k) };
        }
        return { nivel, x, y, d, elev, rumbo, z };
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

// Patrón «costa-cañón» (2026-12-17, Mikel con el reel de Cantabria: «haz
// como el otro [el vasco]. Vete al cañón a un punto más al norte y vuelve
// por él para salir en Santander. La visual aérea del principio debe mostrar
// la costa y el cañón en su totalidad»). v4 (17/12, Mikel tras la v2 y la
// v3: «cuando va por el cañón, más lento y que se vean los bordes superiores
// para tener perspectiva, menos recorrido de cañón (similar al de costa
// vasca) y de ahí subir para llegar a Santander, darse la vuelta y ver el
// llenado, en velocidad normal y completo, de principio a fin»). Zona con
// `patron: "costa-cañon"`; `eje` en el orden del vuelo (un tramo corto del
// cañón, hacia la costa), `zEje` el fondo en cada vértice (datos de la zona),
// `puerto` la ciudad.
//   0-3,5 s   aérea de toda la costa y los cañones, norte arriba (`aerea`);
//             el mar ya baja desde el primer fotograma y se vacía en 3,5 s;
//             la pregunta y la cifra, en los 3 primeros segundos;
//   3,5-6     baja al principio del tramo y gira hacia la costa;
//   6-13      recorre el tramo despacio (~2,5 km/s), por encima de los bordes:
//             el punto mirado va a media pared (`sobreFondo` m sobre el
//             fondo) y la cámara, a `dEje` km y `elevEje`°, ve las dos
//             paredes y sus bordes contra la plataforma; luz rasante de lado;
//   13-17,5   sube al final del tramo (`cielo`) y vuela a Santander mirando
//             hacia donde va (al sur);
//   17,5-19,5 se da la vuelta: mira al norte, al fondo vacío y al cañón;
//   19,5-24,5 vuelve el mar entero, de lo más hondo a 0 m, separándose para
//             ver llenarse la bahía, la plataforma y el cañón; 24,5-25 quieto.
// Luego el cierre de 2 s (27 s en total).
export const TIEMPOS_COSTA = { gancho: 3, vaciar: [0, 3.5], aereo: [0, 3.5], ir: [3.5, 6], recorrer: [6, 13], subir: [13, 15], volar: [15, 17.5], girar: [17.5, 19.5], llenar: [19.5, 24.5], duracion: 25 };
// Variante «dos cañones» (2026-12-20, Mikel con el reel de Asturias:
// «Cuando se vacía el mar, tiene que ir por un cañón y volver por el otro,
// siempre desde una altura superior al cañón para que no se vea todo azul»).
// Con `vuelta` en la zona, `eje` es un solo vuelo en U: baja por un cañón
// mar adentro hasta donde se junta con el otro (`vuelta.en`, [x, y]) y vuelve
// por el otro hacia la costa. En la vuelta la cámara sube (`vuelta.d`,
// `vuelta.elev`) para ver los dos cañones juntos, y sale el rótulo
// `vuelta.texto`/`vuelta.sub` (en `tiempos.volver`, calculado: el momento en
// que el vuelo pasa por la junta). Sin `vuelta`, el patrón de siempre.
// Ritmo constante en el tramo (rampas del 15 %).
const constante = (x) => { x = Math.min(Math.max(x, 0), 1); const r = 0.15, vmax = 1 / (1 - r);
  if (x < r) return vmax * x * x / (2 * r); if (x > 1 - r) return 1 - vmax * (1 - x) * (1 - x) / (2 * r); return vmax * (x - r / 2); };
export function tiemposCostaCanon(cfg) {
  const T = { ...TIEMPOS_COSTA, ...(cfg.tiempos || {}) };
  if (!cfg.vuelta) return T;
  // Momento en que el vuelo pasa por la junta (inversa de `constante`).
  const kJ = fraccionEje(cfg.eje, cfg.vuelta.en);
  let a = 0, b = 1;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (constante(m) < kJ) a = m; else b = m; }
  return { ...T, volver: +(T.recorrer[0] + a * (T.recorrer[1] - T.recorrer[0])).toFixed(2) };
}
export function guionCostaCanon(cfg) {
  const T = tiemposCostaCanon(cfg);
  const { eje, zEje, puerto } = cfg;
  const dEje = cfg.dEje ?? 10, elevEje = cfg.elevEje ?? 30, sobreFondo = cfg.sobreFondo ?? 0;
  const dPuerto = cfg.dPuerto ?? 6, elevPuerto = cfg.elevPuerto ?? 36;
  // `dGiro` (Kaikōura v4): se separa mientras se da la vuelta, para ver el
  // cañón ya desde el principio del llenado. Sin él, como Cantabria.
  const dGiro = cfg.dGiro ?? dPuerto;
  const [cx, cy, cd, ce] = cfg.cielo;                  // arriba, al salir de la cabecera
  const [fx, fy, fd, fe] = cfg.finalLlenado;           // encuadre al terminar de llenarse
  // `ventanaRumbo`: fracción del eje a cada lado para el rumbo (en U, menos:
  // si no, en la vuelta se mira de lado durante medio cañón).
  const vR = cfg.ventanaRumbo ?? 0.18;
  const rumboEn = (k) => {
    const a = puntoEje(eje, Math.max(k - vR, 0)), b = puntoEje(eje, Math.min(k + vR, 1));
    return Math.atan2(-(b[0] - a[0]), b[1] - a[1]) * 180 / Math.PI;
  };
  // `rumbosEje` ([[k, rumbo], …], Asturias v2): la cámara gira alrededor del
  // punto mirado mientras recorre el eje, en vez de mirar hacia donde va. Bajando
  // mar adentro, mirar adelante es todo fondo abisal azul: se gira poco a poco
  // hasta mirar a la costa (la plataforma y el otro cañón en el encuadre).
  const RE = cfg.rumbosEje;
  // Lineal entre claves y suavizado (media en ±0,06): sin tirones en las claves.
  const rumboLineal = (k) => {
    k = Math.min(Math.max(k, 0), 1);
    let n = 1; while (n < RE.length - 1 && RE[n][0] < k) n++;
    return mezcla(RE[n - 1][1], RE[n][1], (k - RE[n - 1][0]) / (RE[n][0] - RE[n - 1][0]));
  };
  const rumboKeys = (k) => { let a = 0; for (let i = -10; i <= 10; i++) a += rumboLineal(k + i * 0.006); return a / 21; };
  const r0 = RE ? rumboKeys(0) : rumboEn(0), rFin = RE ? rumboKeys(1) : rumboEn(1);
  // Rumbo continuo a lo largo del eje (en U gira más de 180°: sin desenrollar, saltaría).
  const muestrasR = Array.from({ length: 201 }, (_, i) => rumboEn(i / 200));
  for (let i = 1; i < muestrasR.length; i++) muestrasR[i] = muestrasR[i - 1] + angulo(muestrasR[i] - muestrasR[i - 1]);
  const rumboCont = (k) => { const f = Math.min(Math.max(k, 0), 1) * 200, i = Math.min(Math.floor(f), 199); return mezcla(muestrasR[i], muestrasR[i + 1], f - i); };
  // Vuelta en la junta: la cámara sube y se separa (campana alrededor de kJ).
  const V = cfg.vuelta, kJ = V ? fraccionEje(eje, V.en) : 0, anchoV = V?.ancho ?? 0.12;
  const campana = (k) => (V ? Math.exp(-0.5 * ((k - kJ) / anchoV) ** 2) : 0);
  // Volando a Santander se mira hacia donde se va; al llegar, la vuelta.
  const rIda = cfg.rumboIda ?? 180, rVuelta = cfg.rumboPuerto ?? 0;
  const zEn = (k) => valorEje(eje, zEje, k);
  const luzCanon = cfg.luzCanon ?? LUZ_PAGINA;
  const colorCanon = cfg.colorCanon ?? 1, colorAerea = cfg.colorAerea ?? 1, realceCanon = cfg.realceCanon ?? 0;
  const luzMezcla = (k) => LUZ_PAGINA.map((l, i) => mezcla(l, luzCanon[i], k));
  return {
    duracion: T.duracion,
    contador: true,
    patron: "costa-cañon",
    tiempos: T,
    guion(t, v, D) {
      const fondo = D.min_m;
      const kV = Math.min(Math.max((t - T.vaciar[0]) / (T.vaciar[1] - T.vaciar[0]), 0), 1);
      let nivel = fondo * Math.pow(kV, 1.2);
      const [ix, iy, dI, eI] = cfg.aerea;
      const kA = Math.min(t / T.aereo[1], 1);
      let x = ix, y = iy, d = mezclaLog(dI, dI * 0.9, kA), elev = mezcla(eI, eI - 3, kA), rumbo = 0, z = 0, luz = LUZ_PAGINA, realce = 0;
      let color = mezcla(1, colorAerea, tramo(t, 1, T.aereo[1]));
      if (t > T.ir[0]) {
        const k = tramo(t, ...T.ir);
        x = mezcla(ix, eje[0][0], k); y = mezcla(iy, eje[0][1], k); z = mezcla(0, zEje[0] + sobreFondo, k);
        d = mezclaLog(dI * 0.9, dEje, k); elev = mezcla(eI - 3, elevEje, k); rumbo = angulo(r0) * k;
        luz = luzMezcla(k); color = mezcla(colorAerea, colorCanon, k); realce = realceCanon * k;
      }
      if (t > T.recorrer[0]) {
        const k = constante((t - T.recorrer[0]) / (T.recorrer[1] - T.recorrer[0]));
        [x, y] = puntoEje(eje, k); z = zEn(k) + sobreFondo;
        d = dEje; elev = elevEje; rumbo = RE ? rumboKeys(k) : V ? rumboCont(k) : r0 + angulo(rumboEn(k) - r0);
        if (V) { const b = campana(k); d = mezclaLog(dEje, V.d, b); elev = mezcla(elevEje, V.elev, b); }
        luz = luzCanon; color = colorCanon; realce = realceCanon;
      }
      if (t > T.subir[0]) {
        // Sube al final del tramo, girando a mirar hacia Santander.
        const k = tramo(t, ...T.subir), fin = eje.at(-1);
        x = mezcla(fin[0], cx, k); y = mezcla(fin[1], cy, k); z = mezcla(zEje.at(-1) + sobreFondo, 0, k);
        d = mezclaLog(dEje, cd, k); elev = mezcla(elevEje, ce, k); rumbo = rFin + angulo(rIda - rFin) * k;
        luz = luzMezcla(1 - k); color = mezcla(colorCanon, colorAerea, k); realce = realceCanon * (1 - k);
      }
      if (t > T.volar[0]) {
        const k = tramo(t, ...T.volar);
        x = mezcla(cx, puerto[0], k); y = mezcla(cy, puerto[1], k); z = 0;
        d = mezclaLog(cd, dPuerto, k); elev = mezcla(ce, elevPuerto, k); rumbo = rIda; luz = LUZ_PAGINA; color = mezcla(colorAerea, 1, k); realce = 0;
      }
      if (t > T.girar[0]) {
        // Se da la vuelta sobre Santander: de mirar al sur a mirar al norte, al fondo vacío.
        const k = tramo(t, ...T.girar);
        x = puerto[0]; y = puerto[1]; d = mezclaLog(dPuerto, dGiro, k); elev = elevPuerto; rumbo = rIda + angulo(rVuelta - rIda) * k; color = 1;
      }
      if (t > T.llenar[0]) {
        // Vuelve el mar entero, de lo más hondo a 0 m; la cámara se separa
        // hacia el norte para ver llenarse la bahía, la plataforma y el cañón.
        const k = Math.min(Math.max((t - T.llenar[0]) / (T.llenar[1] - T.llenar[0]), 0), 1), kc = tramo(t, ...T.llenar);
        x = mezcla(puerto[0], fx, kc); y = mezcla(puerto[1], fy, kc); d = mezclaLog(dGiro, fd, kc); elev = mezcla(elevPuerto, fe, kc); rumbo = rVuelta;
        // Más tiempo en lo somero, donde se ve el agua avanzar.
        nivel = fondo * Math.pow(1 - k, 2);
      }
      return { nivel, x, y, d, elev, rumbo: angulo(rumbo), z, luz, color, realce };
    },
  };
}

// Zonas con reel del robot. `rasgo.etiqueta` es el texto de una etiqueta de
// assets/vacia-el-mar/zonas/<zona>.json: su profundidad real va al rótulo.
// `revisado: true` = alguien ha mirado los fotogramas (foto nítida en el
// puerto, sin primer plano borroso, rótulos legibles): solo esas las usa el
// robot. Afinar con `grabar-reel.mjs <zona> x.mp4 --cuadros 0,330,540,690,760`.
export const ZONAS_REEL = {
  // v2 (2026-12-20, Mikel tras la v1: «Cuando se vacía el mar, tiene que ir
  // por un cañón y volver por el otro, siempre desde una altura superior al
  // cañón para que no se vea todo azul»). La v1 (guion tipo, PR #870/#879)
  // tenía ~6 s de un solo color metida en el cañón, no se veía volver el mar
  // y el cierre viejo. Patrón «costa-cañón» con `vuelta` (dos cañones en U).
  // Los dos cañones salen de la rejilla (lo más hondo de cada franja de 1 km,
  // EMODnet): el de Avilés (el del gacetero de Marine Regions, MRGID 36126,
  // 43,917 N 6,317 O = x −29,4, y 10,1 km, junto a su eje) baja de −1.100 m
  // frente a Cudillero hacia el noroeste y luego al norte; el otro, al este,
  // nace en un collado a −500 m (x −16, y −1) y baja al norte. Se juntan a
  // −4.550 m (x −23, y 30,3). Según la literatura (Gómez-Ballesteros et al.
  // 2014) los otros cañones del sistema son El Corbiro y La Gaviera, al este
  // del de Avilés, pero sin poder ubicarlos aquí con seguridad el segundo va
  // sin nombre («el cañón de al lado»).
  asturias: {
    revisado: true,   // fotogramas mirados el 20/12 (v2, dos cañones)
    patron: "costa-cañon",
    sitio: "el mar de Asturias",
    // Cifra de los datos: la junta de los dos cañones, a −4.552 m en la rejilla.
    gancho: "Dos cañones que se juntan<br>a más de 4.500 m",
    rasgo: { nombre: "el cañón de Avilés", frase: "…bajamos por el<br>cañón de Avilés", etiqueta: "Cañón de Avilés" },
    vuelta: { en: [-23, 30.3], texto: "…y volvemos por<br>el cañón de al lado", sub: "hacia la costa", d: 58, elev: 62, ancho: 0.12 },
    salida: { texto: "…y volamos<br>a Cudillero", sub: null },
    lugarPuerto: "Cudillero",
    // Texto del pie del reel ({rasgo} = profundidad real, «más de 3.200 m de profundidad»).
    historia: "Vaciamos el mar frente a Asturias y aparecen los cañones del sistema de Avilés. Bajamos por el cañón de Avilés, de {rasgo}, hasta donde se junta con el cañón de al lado, a más de 4.500 m, y volvemos por este hacia la costa, siempre por encima de sus paredes. Luego volamos a Cudillero, nos damos la vuelta y vemos cómo vuelve el mar, de lo más hondo hasta la orilla.",
    datos: "EMODnet Bathymetry, Copernicus DEM, PNOA (IGN), Marine Regions",
    // Un solo vuelo en U: cañón de Avilés abajo (de la cabecera, frente a
    // Cudillero, a la junta) y el de al lado arriba (de la junta a su
    // cabecera); 81 km. Lo más hondo de cada franja (datos de la zona).
    eje: [[-20.2, -8], [-21.4, -5], [-23.5, -2], [-25, 1], [-27.1, 4], [-29.2, 6], [-31.3, 8], [-32.3, 10.5], [-31.3, 13], [-29.6, 15.5], [-28.9, 18], [-28.9, 20], [-27.8, 22], [-26.4, 24], [-25.4, 26], [-24.8, 28],
      [-23, 30.3],
      [-20.4, 28.2], [-17.5, 26], [-15.4, 24], [-13.9, 21.5], [-13.8, 19], [-14.6, 17.5], [-15.3, 14.5], [-15.7, 11], [-16.6, 8.8], [-18.1, 6.5], [-17, 4], [-15.8, 1.5], [-16, -1]],
    // Lo más hondo a menos de 0,8 km de cada vértice (datos de la zona).
    zEje: [-1110, -1250, -1500, -1670, -1870, -1970, -2060, -2190, -2400, -2700, -3120, -3280, -3750, -4000, -4220, -4490, -4650, -4290, -4070, -3840, -3530, -3240, -2710, -2180, -1570, -1240, -890, -780, -640, -520],
    // Siempre alto, por encima de los bordes: cámara a 44 km y 58°, punto
    // mirado 300 m sobre el fondo; en la junta sube (vuelta.d, vuelta.elev).
    dEje: 44, elevEje: 58, sobreFondo: 300, realceCanon: 1, ventanaRumbo: 0.06,
    // Siempre con la cámara dentro del bloque y del lado de la costa: baja
    // mirando adelante (al norte, la plataforma abajo y el cañón delante) y,
    // en la junta y de vuelta por el otro cañón, mira al norte-noroeste
    // retrocediendo hacia la costa, con los dos cañones en el encuadre.
    // (Mirando al sur desde el norte, la cámara queda fuera del bloque.)
    rumbosEje: [[0, 25], [0.3, 5], [0.55, 20], [0.8, 40], [1, 50]],
    // Luz rasante del oeste: en los dos cañones (de norte a sur) una pared al sol y otra en sombra.
    luzCanon: [-1, 0.6, 0.15], colorCanon: 0.18, colorAerea: 0.6,
    // Al salir de la cabecera del segundo cañón, alto, camino de Cudillero (al sur).
    cielo: [-16, -12, 40, 42],
    // Cudillero: llega mirando al sur (el pueblo delante) y se da la vuelta
    // para mirar al norte, al fondo vacío; al llenarse, se separa.
    puerto: [-15.8, -29.1], dPuerto: 6, dGiro: 26, elevPuerto: 40, rumboIda: 180, rumboPuerto: 0,
    // Al llenarse, se separa hasta ver los dos cañones: el agua sube por ellos y luego por la plataforma.
    finalLlenado: [-16, -12, 62, 48],
    // Primer encuadre: la costa de Cudillero a Gijón y los dos cañones enteros.
    aerea: [-12, 2, 170, 62],
    // 23,6 s + 2 de cierre − 1 de recorte = 24,6 s. Dos cañones en 9,8 s; lleno
    // del todo solo 0,4 s antes del cierre (el mar lleno, visto de lejos, es casi todo azul).
    tiempos: { gancho: 3, vaciar: [0, 3.5], aereo: [0, 3.5], ir: [3.5, 4.8], recorrer: [4.8, 14.6], subir: [14.6, 16.4], volar: [16.4, 17.9], girar: [17.9, 19.2], llenar: [19.2, 23.2], duracion: 23.6 },
    // La etiqueta de la página «Cañón de Avilés» cae lejos del eje del
    // gacetero: en el reel se quita y va la del cañón, en su sitio.
    ocultar: ["Cañón de Avilés"],
    // Etiquetas solo del reel, con el fondo de los datos (a la decena).
    marcas: [
      { texto: "Cañón de Avilés", sub: "fondo a −2.140 m", x: -32.2, y: 10, alt_m: -2142, hasta: 14.6 },
      { texto: "Se juntan", sub: "a −4.550 m", x: -23, y: 30.3, alt_m: -4552, desde: 7, hasta: 14.6 },
      { texto: "Cañón de al lado", sub: "fondo a −2.710 m", x: -14.8, y: 18, alt_m: -2705, hasta: 14.6 },
    ],
    nivelPuerto: 0,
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
    historia: "Começamos sobre a Nazaré e esvaziamos o mar. Olhamos o canhão vazio, que chega a {rasgo}, descemos a ele e percorremo-lo devagar até à cabeça, mesmo em frente à praia. Trepamos a última parede e subimos ao céu: o canhão passa dos 150 m de fundo a menos de 1 km do Farol da Nazaré. Depois, o mar volta a encher tudo.",
    datos: "EMODnet Bathymetry, Copernicus DEM, DGT (Ortofotos 2018)",
    // Eixo do canhão (o mais fundo de cada faixa), da cabeça, junto à praia, para o fundo.
    eje: [[41, 2.8], [36, 4.3], [26, 4.5], [16, 2], [8, -5.6], [0, -8], [-12, -9], [-24, -7], [-34, -6.8], [-44, -4], [-49, -0.5]],
    puerto: [45.0, 2.6], dPuerto: 2.6, elevPuerto: 50, dAlto: 55, elevAlto: 55, dEje: 7.5, elevEje: 32,
    // v3 (14/12, Mikel tras ver la v2): más despacio por el cañón, trepar la
    // pared final como quien la escala y salir al cielo viendo lo cerca que
    // está la cabeza del Farol da Nazaré. 22,5 s + 2 de cierre.
    tiempos: { gancho: 3, vaciar: [0, 6.5], ciudad: [0, 3.5], alto: [3.5, 6], entrar: [6, 8.5], recorrer: [8.5, 14.5], trepar: [14.5, 17.5], subir: [17.5, 20], girar: [17.5, 20], llenar: [20, 22.5], duracion: 22.5 },
    // Alto mirando mar adentro el cañón vacío hasta los 4.100 m; entra a
    // −800 m (x 26) y no en el fondo: 15 km de cañón en 6 s (antes ~100 km
    // en 6,5 s), con el punto mirado EN el fondo (zEje: lo más hondo a menos
    // de 0,8 km de cada vértice del eje, datos de la zona) y la cámara baja.
    altoHasta: [18, 1.5], entrada: [26, 4.5],
    zEje: [-260, -450, -800, -1170, -1640, -2070, -2930, -3430, -3780, -4020, -4190],
    dEjeFin: 4, elevEjeFin: 24,
    // Pared final: el talweg de la cabeza, de −200 m (x 43,3) a la orilla
    // (x 45,1) en 1,8 km; el punto mirado va unos metros por encima del fondo.
    trepar: { ruta: [[41, 2.8, -255], [42.4, 2.65, -220], [43.3, 2.6, -185], [43.9, 2.8, -140], [44.5, 2.7, -75], [45.1, 2.8, 5], [45.6, 2.9, 25]], d: 1.3, elev: 9 },
    // Farol da Nazaré (Forte de São Miguel Arcanjo, 39,6055 N −9,0857 O):
    // el canhão pasa de −150 m a 0,93 km y de −200 m a 1,6 km (datos de la zona).
    farol: { texto: "Farol da Nazaré", x: 44.13, y: 3.93, alt_m: 0, desde: 14.5, rotulo: { texto: "Ao lado do<br>Farol da Nazaré", sub: "mais de 150 m a menos de 1 km" } },
    // Al final, desde el mar mirando a tierra: la cabeza, el farol y la vila.
    centroFinal: [42.7, 3.0], dFinal: 9, elevFinal: 36, rumboFinal: -75,
    // Sem cota no porto: o mar volta a 0 m (rótulos do padrão).
    nivelPuerto: 0,
  },
  // 2026-12-14 (contenido de Portugal): o canhão de Setúbal, com o mesmo
  // padrão da Nazaré. Começa sobre Sesimbra; a cabeça do canhão fica na baía
  // de Setúbal, a uns 10 km da costa (Praia do Carvalhal, a sul da Comporta).
  setubal: {
    revisado: true,   // fotogramas mirados el 14/12 (v3: trepar, como a Nazaré)
    patron: "ciudad-cañon",
    sitio: "o mar de Sesimbra",
    gancho: "Um canhão de mais de {n} m ao largo de Sesimbra",
    rasgo: { nombre: "o canhão de Setúbal", frase: "…e entramos no<br>canhão de Setúbal", etiqueta: "Canhão de Setúbal" },
    lugarPuerto: "Sesimbra",
    historia: "Começamos sobre Sesimbra e esvaziamos o mar. Olhamos o canhão de Setúbal vazio, que chega a {rasgo}, descemos a ele e percorremo-lo devagar até à cabeça, na baía de Setúbal. Subimos pela última parede e vamos até ao céu: a cabeça, com mais de 300 m de fundo, fica a menos de 10 km da Praia do Carvalhal. Depois, o mar volta a encher tudo.",
    datos: "EMODnet Bathymetry, Copernicus DEM, DGT (Ortofotos 2018)",
    // Eixo do canhão (o mais fundo de cada faixa), da cabeça, na baía, para o fundo.
    eje: [[42, 1.5], [36, -0.5], [25, 0.3], [15, -0.3], [5, 1], [-2, -3.5], [-9, -7], [-14, -13.5], [-22, -15], [-28, -22], [-35, -23.5], [-42, -20.5], [-46, -19]],
    puerto: [24.3, 17.8], dPuerto: 3.4, elevPuerto: 50, dAlto: 60, elevAlto: 55, dEje: 9, elevEje: 32,
    // A cabeça fica a 25 km de Sesimbra e a plataforma da frente é lisa: ao
    // princípio olha para sul, para o canhão que aparece à frente da vila.
    haciaInicio: [23, 5], rumboInicio: 170, dSalida: 28,
    // v3 (14/12, Mikel, o mesmo que na Nazaré): mais devagar pelo canhão,
    // trepar a última parede e sair ao céu a ver como a cabeça está perto de
    // terra. 22,5 s + 2 de fecho.
    tiempos: { gancho: 3, vaciar: [0, 6.5], ciudad: [0, 3.5], alto: [3.5, 6], entrar: [6, 8.5], recorrer: [8.5, 14.5], trepar: [14.5, 17.5], subir: [17.5, 20], girar: [17.5, 20], llenar: [20, 22.5], duracion: 22.5 },
    // Alto a olhar o canhão vazio; entra a −1.000 m (x 25) e não no fundo:
    // 17 km de canhão em 6 s (antes ~95 km em 6,5 s), com o ponto olhado NO
    // fundo (zEje: o mais fundo a menos de 0,8 km de cada vértice, dados da zona).
    altoHasta: [19, 2], entrada: [25, 0.3],
    zEje: [-395, -672, -996, -1681, -2022, -2151, -2660, -3082, -3377, -3590, -3956, -4222, -4345],
    dEjeFin: 5, elevEjeFin: 26,
    // Última parede: do fundo da cabeça (−346 m, x 42) à plataforma (−55 m,
    // x 47) para este, ~5 km; o resto até à praia é plataforma lisa.
    trepar: { ruta: [[42, 1.5, -335], [43.5, 1.6, -295], [44.2, 2.1, -245], [44.7, 2.5, -180], [45.3, 2.8, -130], [46, 3.2, -85], [47, 3.5, -50]], d: 2.4, elev: 16 },
    // Praia do Carvalhal (Grândola, 38,3056 N −8,7805 O): a terra mais perto da
    // cabeça; o canhão passa dos 300 m a 9,3 km (dados da zona).
    farol: { texto: "Praia do Carvalhal", x: 52.82, y: 2.83, alt_m: 3, desde: 14.5, rotulo: { texto: "Em frente à<br>Praia do Carvalhal", sub: "mais de 300 m a menos de 10 km" } },
    // No fim, do mar a olhar para terra: a cabeça, a praia e, ao fundo, Tróia e a Arrábida.
    centroFinal: [46.5, 2.6], dFinal: 26, elevFinal: 42, rumboFinal: -78,
    nivelPuerto: 0,
  },

  // v2 (2026-12-17, Mikel: «no me gusta. Haz como el otro»): patrón
  // «costa-cañón», la fórmula del vasco. Aérea de toda la costa de Cantabria y
  // de los cañones de Santander y Torrelavega; baja al cañón de Santander mar
  // adentro (frente a Santander, ~60 km al norte, el sitio del gacetero de
  // Marine Regions/GEBCO) y sube por él hasta la cabecera y Santander.
  cantabria: {
    revisado: true,   // fotogramas mirados el 17/12 (v4)
    patron: "costa-cañon",
    sitio: "el mar de Cantabria",
    gancho: "Un cañón de más de {n} m frente a Santander",
    rasgo: { nombre: "el cañón de Santander", frase: "…y subimos por el<br>cañón de Santander", etiqueta: "Cañón de Santander" },
    salida: { etiqueta: "Cabecera del cañón de Santander", texto: "…y volamos<br>a Santander" },
    lugarPuerto: "Santander",
    historia: "Vaciamos el mar frente a Cantabria y aparecen los cañones de Santander y Torrelavega. Bajamos al cañón de Santander, a {rasgo}, y lo recorremos despacio entre sus paredes, mirando hacia la costa: su cabecera nace a menos de 25 km de la ciudad. Subimos, volamos a Santander, nos damos la vuelta y vemos cómo vuelve el mar, de lo más hondo hasta la orilla.",
    datos: "EMODnet Bathymetry, Copernicus DEM, PNOA (IGN), Marine Regions",
    // v4: un tramo corto del cañón (22 km), donde va encajado y serpentea
    // por la llanura de −3.500 m (lo más hondo de cada franja, EMODnet),
    // mirando hacia la costa: el surco delante, el talud y, al fondo, la
    // plataforma y la costa.
    eje: [[16.4, 20.4], [14.4, 16.5], [14.4, 12], [15.6, 8], [16.2, 4.5], [18.6, 1.2]],
    // Lo más hondo a menos de 0,8 km de cada vértice (datos de la zona).
    zEje: [-3590, -3550, -3510, -3480, -3430, -3420],
    // Por encima de los bordes: punto mirado a 150 m sobre el fondo, cámara a 11 km y 16° (el surco delante y el talud y la plataforma al fondo).
    dEje: 11, elevEje: 16, sobreFondo: 150, realceCanon: 0.8,
    // Luz rasante desde el oeste (mirando al sur, de lado).
    luzCanon: [-1, 0.35, 0.1], colorCanon: 0.3, colorAerea: 0.55,
    // Al salir de la cabecera, alto, de camino a Santander.
    cielo: [12, -12, 70, 50],
    // Santander: llega mirando al sur (la ciudad y la bahía delante) y se da
    // la vuelta para mirar al norte, al fondo vacío; al llenarse, se separa.
    puerto: [2.2, -33.4], dPuerto: 6, elevPuerto: 36, rumboIda: 180, rumboPuerto: 0,
    finalLlenado: [5, -25, 40, 42],
    // Primer encuadre: de San Vicente de la Barquera a Castro Urdiales y mar
    // adentro hasta los cañones de Santander y Torrelavega.
    aerea: [1, -8, 330, 62],
  },
  // 2026-12-14 (Mikel: «exactamente el mismo [que el vasco], en zonas con
  // cañones»). v4 (18/12, Mikel: «Kaikōura, sigue la estética del de costa
  // vasca que funcionó bien» y «un recorrido corto y lento por el cañón,
  // viendo bien sus paredes, pero sin cometer el error de Cantabria»): pasa
  // al patrón «costa-cañón» de Cantabria v4. La v3 (ciudad-cañón, PR #925)
  // tenía 9,5 s de azul de un solo color dentro del cañón (revisión, #941).
  kaikoura: {
    revisado: true,   // fotogramas mirados el 18/12 (v4, costa-cañón)
    patron: "costa-cañon",
    sitio: "the sea off Kaikōura",
    gancho: "A canyon over {n} m deep,<br>under 5 km from shore",
    ganchoEtiqueta: "Canyon head",
    rasgo: { nombre: "the Kaikōura Canyon", frase: "…and fly up the<br>Kaikōura Canyon", etiqueta: "Kaikōura Canyon" },
    // `sub` corto (la etiqueta de la cabecera, más larga, ya sale en la escena).
    salida: { etiqueta: "Canyon head", texto: "…up the last wall<br>to Kaikōura", sub: "under 5 km from shore" },
    lugarPuerto: "Kaikōura",
    historia: "We drain the sea off Kaikōura and the whole canyon appears, {rasgo} where it opens out. We fly slowly up its last stretch between the walls, climb the wall at its head, where the seafloor is past 1,000 m less than 5 km off the coast, and fly to Kaikōura. Then we turn round and watch the sea fill it all back up.",
    datos: "GEBCO, Copernicus DEM, LINZ (CC BY 4.0)",
    // Último tramo del cañón (lo más hondo de cada franja, GEBCO de la zona):
    // de −1.430 m (y −6,5) a la cabecera, al pie de la pared bajo la
    // península (−1.210 m); 12,6 km mirando hacia la costa.
    eje: [[-13.6, -6.5], [-14.2, -5], [-13.8, -1.5], [-14.6, 0.8], [-16, 2], [-17.3, 3], [-18.8, 3.6]],
    // Lo más hondo a menos de 0,8 km de cada vértice (datos de la zona).
    zEje: [-1440, -1430, -1360, -1320, -1290, -1240, -1210],
    // Alto, por encima de los bordes (Mikel, el error de Cantabria): cámara a
    // 22 km y 26°, punto mirado 150 m sobre el fondo: las dos paredes, la
    // plataforma y la costa siempre en el encuadre.
    dEje: 22, elevEje: 26, sobreFondo: 150, realceCanon: 1,
    // Luz rasante del este (el vuelo va hacia el norte): una pared al sol y otra en sombra.
    luzCanon: [1, 0.35, -0.2], colorCanon: 0.55, colorAerea: 0.7,
    // Sube la pared de la cabecera (de −1.200 m a la plataforma, ~3 km al norte).
    cielo: [-18.6, 7.5, 16, 34],
    // Kaikōura: llega mirando al norte (el pueblo y la península delante) y
    // se da la vuelta para mirar mar adentro, al cañón vacío; al llenarse, se
    // separa con el pueblo y la península en primer plano (mirando solo mar
    // adentro con el mar lleno sale todo azul).
    puerto: [-17.2, 12.6], dPuerto: 6, dGiro: 16, elevPuerto: 40, rumboIda: 0, rumboPuerto: -150,
    finalLlenado: [-16, 4, 34, 28],
    // Primer encuadre: la costa, la península y el cañón entero, de la cabecera a la llanura de −2.200 m.
    aerea: [0, 0, 150, 60],
    // v4: 21,5 s + 2 de cierre − 1 de recorte = 22,5 s. Tramo de 4,5 s.
    tiempos: { gancho: 3, vaciar: [0, 3.5], aereo: [0, 3.5], ir: [3.5, 5.5], recorrer: [5.5, 10], subir: [10, 12.5], volar: [12.5, 14], girar: [14, 16], llenar: [16, 21], duracion: 21.5 },
    // Etiqueta solo del reel: la península (tierra en los datos, 62 m).
    farol: { texto: "Kaikōura Peninsula", x: -16.5, y: 11.3, alt_m: 62, desde: 10 },
    // Profundidades del fondo del cañón junto al tramo, solo del reel (a la decena, de los datos).
    marcas: [
      { texto: "−1,420 m", sub: "canyon floor", x: -14.2, y: -5, alt_m: -1419, hasta: 12.5 },
      { texto: "−1,300 m", sub: "canyon floor", x: -14.6, y: 0.8, alt_m: -1302, hasta: 12.5 },
      { texto: "−1,210 m", sub: "canyon floor", x: -17.3, y: 3, alt_m: -1212, hasta: 12.5 },
    ],
    nivelPuerto: 0,
  },
};

export const GUIONES_ZONAS = Object.fromEntries(Object.entries(ZONAS_REEL).map(([z, c]) => [z, c.patron === "ciudad-cañon" ? guionCiudadCanon(c) : c.patron === "costa-cañon" ? guionCostaCanon(c) : guionTipo(c)]));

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
  const TC = c.patron === "costa-cañon" ? tiemposCostaCanon(c) : tiemposDe(c);
  const L = { es: ["Vaciamos el mar…", "…y salimos hacia el cielo", "…y vuelve el mar", "…y subimos por<br>la última pared", "Nos damos la vuelta…"], en: ["We drain the sea…", "…and climb into the sky", "…and the sea comes back", "…and climb<br>the last wall", "We turn around…"], pt: ["Esvaziamos o mar…", "…e subimos até ao céu", "…e o mar volta", "…e subimos pela<br>última parede", "Damos a volta…"] }[pt ? "pt" : en ? "en" : "es"];
  const pregunta = pt ? `O que há debaixo<br>d${c.sitio}?` : en ? `What's under<br>${c.sitio}?` : `¿Qué hay bajo<br>${c.sitio}?`;
  const idiomaR = pt ? "pt" : en ? "en" : "es";
  // Costa-cañón (Cantabria v2): la cabecera con su cifra de los datos y el
  // puerto solo con el mar ya a su cota.
  // Sin `salida.etiqueta`, `salida.sub` (o null: sin cifra) va tal cual (Asturias v2).
  const es_ = D.etiquetas.find((x) => x.texto === c.salida?.etiqueta);
  if (c.patron === "costa-cañon" && !es_ && c.salida?.sub === undefined) throw new Error(`${zona}: la etiqueta de salida ${c.salida?.etiqueta} no está en los datos`);
  const lista = c.patron === "costa-cañon"
    ? [
        { desde: 0, hasta: TC.gancho, texto: pregunta, sub: gancho },
        { desde: TC.gancho, hasta: TC.recorrer[0], texto: L[0] },
        { desde: TC.recorrer[0], hasta: c.vuelta ? TC.volver : TC.subir[0], texto: c.rasgo.frase, sub: masDe(e.alt_m, idiomaR) },
        // Dos cañones: la vuelta por el otro, con la cifra de la junta (de los datos).
        ...(c.vuelta ? [{ desde: TC.volver, hasta: TC.subir[0], texto: c.vuelta.texto, sub: c.vuelta.sub }] : []),
        { desde: TC.subir[0], hasta: TC.girar[0], texto: c.salida.texto, sub: c.salida.sub !== undefined ? c.salida.sub : es_.sub },
        { desde: TC.girar[0], hasta: TC.llenar[0], texto: L[4] },
        { desde: TC.llenar[0], hasta: TC.duracion, texto: L[2] },
      ]
    : c.patron === "ciudad-cañon" && c.trepar
    ? [
        { desde: 0, hasta: TC.gancho, texto: pregunta, sub: gancho },
        { desde: TC.gancho, hasta: TC.entrar[0], texto: L[0] },
        { desde: TC.entrar[0], hasta: TC.trepar[0], texto: c.rasgo.frase, sub: masDe(e.alt_m, idiomaR) },
        { desde: TC.trepar[0], hasta: TC.subir[0], texto: L[3] },
        c.farol?.rotulo ? { desde: TC.subir[0], hasta: TC.llenar[0], ...c.farol.rotulo } : { desde: TC.subir[0], hasta: TC.llenar[0], texto: L[1] },
        { desde: TC.llenar[0], hasta: TC.duracion, texto: L[2] },
      ]
    : c.patron === "ciudad-cañon"
    ? [
        { desde: 0, hasta: TC.gancho, texto: pregunta, sub: gancho },
        { desde: TC.gancho, hasta: TC.entrar[0], texto: L[0] },
        { desde: TC.entrar[0], hasta: TC.subir[0], texto: c.rasgo.frase, sub: masDe(e.alt_m, idiomaR) },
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
  // Cierre con llamada útil (2026-12-18, Mikel: el reel de Cantabria hizo
  // 8.190 reproducciones y 2 altas): qué te da la app y que es gratis, no
  // «vacía el mar en 3D». 2 s: dos líneas grandes, la prueba y la web.
  // 2026-12-23 (Mikel): la llamada es «Enlace en la bio».
  const web = "costaviva.org";
  const cierre = pt
    ? { grande: "Link", ocre: "na bio", prueba: "14 dias grátis, sem cartão", web }
    : en
    ? { grande: "Link", ocre: "in bio", prueba: "14-day free trial, no card", web }
    : { grande: "Enlace", ocre: "en la bio", prueba: "14 días gratis, sin tarjeta", web };
  // Expresiones vetadas (2026-12-14, Mikel, terminos.mjs): golfo de Bizkaia o Cantábrico.
  return corregirTodo({ rotulos: lista, cierre, rasgo: { texto: e.texto, alt_m: e.alt_m }, nivelPuerto: c.nivelPuerto, lugarPuerto: c.lugarPuerto, sitio: c.sitio, rasgoNombre: c.rasgo.nombre });
}

// ── Montaje: gancho desde el fotograma 0, primer fotograma con fondo y portada ──
// Caso real (17/12, reel de Cantabria v4): el fotograma 0, que Instagram usa
// también de portada, era mar azul, un poco de costa y «0 m», sin texto (el
// rótulo entraba con fundido). 8 espectadores y 8 s de media en 30 min:
// Mikel lo borró. Desde entonces, en todos los reels «Vacía el mar»:
//   - se recorta el principio de la grabación (`RECORTE_INICIO`, o
//     `recorteInicio` de la zona): el primer fotograma ya enseña el fondo
//     saliendo del agua, con el contador bajando;
//   - el gancho (pregunta + cifra) está entero desde el fotograma 0, sin
//     fundido de entrada, al menos `GANCHO_MIN` s;
//   - la portada de Instagram es un fotograma con el fondo ya vacío y las
//     etiquetas (`portadaMs`, que va al PIEZA y lo usa publicar-pieza.mjs
//     como `thumb_offset`).
export const RECORTE_INICIO = 1;
export const GANCHO_MIN = 3;

export function tiemposZona(zona) {
  const c = ZONAS_REEL[zona];
  if (!c) throw new Error(`zona sin reel: ${zona}`);
  return c.patron === "costa-cañon" ? tiemposCostaCanon(c) : c.patron === "ciudad-cañon" ? tiemposDe(c) : TIEMPOS;
}

export const recorteDe = (zona) => ZONAS_REEL[zona]?.recorteInicio ?? RECORTE_INICIO;

// Rótulos en el tiempo del vídeo montado (la grabación empieza `recorte` s
// más tarde). El primero (gancho) va de 0 a, como mínimo, GANCHO_MIN y sin
// fundido de entrada (`fijo`); los siguientes no se pisan con él.
export function rotulosMontados(lista, recorte = RECORTE_INICIO, dur = Infinity) {
  const out = [];
  lista.forEach((r, i) => {
    let desde = Math.max(r.desde - recorte, 0), hasta = Math.min(r.hasta - recorte, dur);
    if (i === 0) { desde = 0; hasta = Math.min(Math.max(hasta, GANCHO_MIN), dur); }
    else if (out.length) desde = Math.max(desde, out.at(-1).hasta);
    if (hasta - desde < 0.5) return;
    out.push({ ...r, desde: +desde.toFixed(2), hasta: +hasta.toFixed(2), ...(i === 0 ? { fijo: true } : {}) });
  });
  return out;
}

// Portada (ms del vídeo montado): el fondo ya vacío, aún de lejos, con las
// etiquetas. Si el mar acaba de vaciarse con el gancho aún en pantalla, ese
// momento (pregunta + cifra + fondo: la de Cantabria, 2,6 s); si no, 0,9 s
// después de vaciarse, lejos de los fundidos de los rótulos. `portada` (s de
// la grabación) en la zona para elegir otro momento.
export function portadaMs(zona) {
  const c = ZONAS_REEL[zona], T = tiemposZona(zona), rec = recorteDe(zona);
  if (c.portada != null) return Math.max(0, Math.round((c.portada - rec) * 1000));
  const vacio = T.vaciar[1] - rec, finGancho = Math.max(T.gancho - rec, GANCHO_MIN);
  const s = vacio + 0.1 <= finGancho - 0.3 ? vacio + 0.1 : vacio + 0.9;
  return Math.max(0, Math.round(s * 1000));
}
