// assets/js/tabla-escalas.js
//
// Colores de cada casilla de la tabla de horas (/tabla), 2026-12-09, Mikel:
// «todos los campos deben tener una graduación de color. Busca qué se
// considera mucho, poco, intermedio y aplícalo». TODOS los cortes están aquí,
// cada uno con su fuente. Puro, sin DOM ni red. Test: test/tabla.test.js.
//
// Dos tipos de escala:
//   - «semaforo»: bueno / medio / malo con el sentido de la app (verde = bueno
//     para pescar o seguro; ámbar; rojo = riesgo o malo). Puede cambiar con la
//     modalidad (barco y submarina son más estrictos con viento y ola; en
//     submarina manda la visibilidad).
//   - «secuencial»: solo cuánto (poco / medio / mucho), en tres tonos de un
//     mismo color (s1 claro → s3 oscuro), cuando el valor no es bueno ni malo
//     por sí mismo (clorofila desde costa, nubes, presión, periodo...).
// Los números siguen en la casilla: el color nunca es la única pista.
//
// Donde la fuente es la propia app (especies.json, nivel-indice.js,
// planificador.js, frentes.js, mar-de-fondo.js) el corte es el MISMO que usa
// el motor, para que la tabla no diga una cosa y la ficha otra.

export const ESCALAS = {
  indice: { tipo: "semaforo", cortes: [40, 60], invertida: true,
    fuente: "assets/js/nivel-indice.js (nivelPesca): ≥ 60 bueno, 40-59 regular, < 40 malo" },
  mar: { tipo: "semaforo4", cortes: [20, 50, 80], invertida: true,
    fuente: "assets/js/nivel-indice.js (nivelMar, CORTES_MAR): ≥ 80 perfecta, 50-79 con ojo, 20-49 mala, < 20 no salgas (índice de assets/js/indice-mar.js, más alto = mejor)" },
  ola: { tipo: "semaforo",
    cortes: { costa: [1.5, 2.5], embarcacion: [1, 2.5], submarina: [0.5, 1.5] },
    fuente: "especies.json reglas_por_modalidad.*.oleaje: óptimo hasta 1,5 m desde costa (0,3-1,5), 1 m en barco, 0,5 m en submarina; max_seguro_m 2,5 / 2,5 / 1,5" },
  olaAbierto: { tipo: "semaforo", cortes: [1.25, 2.5],
    fuente: "Escala Douglas / código de estado del mar de la OMM: hasta 1,25 m marejadilla (3), 1,25-2,5 marejada (4), desde 2,5 fuerte marejada (5)" },
  periodo: { tipo: "secuencial", cortes: [8, 11],
    fuente: "< 8 s mar de viento local; 8-10 s intermedio; ≥ 11 s mar de fondo largo (PERIODO_LARGO_S = 11 de assets/js/mar-de-fondo.js)" },
  fondoPeriodo: { tipo: "secuencial", cortes: [8, 11], fuente: "Igual que periodo: < 8 s corto, 8-10 s medio, ≥ 11 s largo (PERIODO_LARGO_S = 11)" },
  fondo: { tipo: "semaforo", cortes: [2, 3],
    fuente: "Escala Douglas de mar de fondo: < 2 m bajo, 2-4 m moderado; desde 3 m peligroso (CONFIG_PLAN.fondo_peligroso_m = 3, planificador.js)" },
  viento: { tipo: "semaforo",
    cortes: { costa: [20, 30], embarcacion: [20, 30], submarina: [15, 25] },
    fuente: "Beaufort: < 20 km/h hasta fuerza 3 (kayak hasta 20, especies.json seguridad); 30 km/h = tope de embarcación pequeña y max_kmh del motor; submarina max_kmh 25" },
  rachas: { tipo: "semaforo", cortes: [30, 40],
    fuente: "CONFIG_PLAN de planificador.js: precaución desde 30 km/h, fuertes desde 40 (Beaufort 6, 39-49 km/h)" },
  dirViento: { tipo: "semaforo",
    fuente: "Abrigo del spot (zonaOleaje.parametros de /prevision, oleaje-costero.js): del lado abierto al mar = entra mar de viento (regular); de tierra = abrigado (bueno). Con < 10 km/h, o sin abrigo conocido, sin color" },
  dirOla: { tipo: "semaforo",
    fuente: "Abrigo del spot (zonaOleaje.parametros): ola del sector abierto (regular) o tapada (bueno). Sin abrigo conocido, sin color" },
  fondoDir: { tipo: "semaforo", fuente: "Igual que dirOla: mar de fondo del sector abierto del abrigo (regular) o tapada (bueno)" },
  tempAgua: { tipo: "semaforo/secuencial",
    fuente: "Con una especie elegida: su temperatura_agua.rango de especies.json (dentro = bueno; a menos de 2 °C = regular; más lejos = malo, como factorTemperatura del motor). Con «Todas»: tres tonos < 14 / 14-19 / ≥ 19 °C (rango anual de IBI en la costa ibérica)" },
  aguaNormal: { tipo: "semaforo", cortes: [1],
    fuente: "assets/js/avisos-agua.js (Hobday 2016): ola de calor o de frío marina (≥ 5 días fuera del p90/p10) = malo; a ≥ 1 °C de la media = regular; si no, bueno" },
  marea: { tipo: "semaforo",
    fuente: "Motor del índice (especies.json reglas_por_defecto.marea.preferencia): subiendo +1 = bueno, bajando +0,4 = regular, repunte (±1 h de pleamar o bajamar) -0,3 = malo" },
  coefMarea: { tipo: "secuencial", cortes: [70, 90],
    fuente: "Coeficiente de marea (escala 20-120, Puertos del Estado / SHOM): < 70 mareas muertas, 70-89 vivas, ≥ 90 vivas grandes" },
  corriente: { tipo: "semaforo", cortes: { costa: [1, 2], embarcacion: [1, 2], submarina: [0.5, 1] },
    fuente: "Regla experta corriente_ms ≥ 0,5 m/s (≈ 1 nudo, Stoner 2004: los aparejos con cebo rinden peor); 2 nudos = el doble. Submarina: un buceador no avanza contra 1 nudo (NOAA Diving Manual)" },
  presion: { tipo: "semaforo",
    fuente: "Motor del índice (reglas_por_defecto.presion.preferencia): bajando +1 = bueno, estable +0,3 = regular, subiendo -0,5 = malo; tendencia = 3 h, ±1 hPa (igual que /prevision)" },
  lluvia: { tipo: "semaforo", cortes: [0.1, 2],
    fuente: "AEMET, intensidad de la precipitación: débil hasta 2 mm/h, moderada 2-15, fuerte desde 15. Sin lluvia = bueno; débil = regular; moderada o más = malo (en columnas de 3 h, por hora)" },
  nubes: { tipo: "secuencial", cortes: [25, 75],
    fuente: "OMM/AEMET en octas: hasta 2/8 (25 %) despejado, 3-5/8 nuboso, desde 6/8 (75 %) cubierto" },
  tempAire: { tipo: "secuencial", cortes: [10, 20],
    fuente: "Criterio de diseño (sin norma): < 10 °C frío, 10-19 templado, ≥ 20 cálido" },
  clorofila: { tipo: "secuencial", cortes: [0.2, 2],
    fuente: "Niveles de la app (frentes.json niveles_chl [0,2; 2] mg/m³; regla experta «clorofila alta ≥ 2 mg/m³: posible floración»), en línea con oligotrófico < 0,1-0,2 / mesotrófico / eutrófico > 1-2 (Antoine et al. 1996, OC-CCI). En submarina, semáforo: más clorofila = menos visibilidad" },
  frentes: { tipo: "semaforo", cortes: [10, 20],
    fuente: "Reglas expertas frente_km (especies.json): cuentan a ≤ 20 km y del todo a ≤ 10 km; solo puntúan en barco y submarina (desde costa, sin color)" },
  turbidez: { tipo: "semaforo",
    fuente: "Submarina: reglas_por_modalidad.submarina.turbidez (clara +1, turbia -0,6, muy turbia -1). Costa: la turbidez no puntúa por defecto (tres tonos, solo cuánto). Barco: no aplica" },
  rio: { tipo: "semaforo",
    fuente: "Umbrales oficiales de la confederación o la ACA (/prevision caudales): bajo o normal = bueno; alto = malo (agua dulce y turbia en la costa, avisos-agua.js)" },
  sol: { tipo: "semaforo",
    fuente: "Motor del índice (reglas_por_defecto.luz): alba y ocaso +1 = bueno; día sin color; noche en submarina = malo (prohibida, art. 16.d RD 347/2011)" },
  luna: { tipo: "secuencial", cortes: [25, 75],
    fuente: "Fracción iluminada (reglas-expertas.js iluminacionLunar): < 25 % casi nueva, 25-74 % cuartos, ≥ 75 % casi llena. Peso 0 en el motor: solo información" },
  solunar: { tipo: "secuencial",
    fuente: "Periodos solunares de sol-luna.js: menor (±30 min de salida o puesta de la luna) y mayor (±1 h del tránsito). Sin efecto comprobado: solo información" },
};

// Cuatro niveles (solo el índice de mar, 2026-12-23): cortes [a, b, c] de
// abajo arriba; invertida = más alto, mejor.
const SEMAFORO4 = (v, [a, b, c]) => (v >= c ? "bueno" : v >= b ? "medio" : v >= a ? "malo" : "nosalgas");
const SEMAFORO = (v, [a, b], invertida = false) => (invertida
  ? (v >= b ? "bueno" : v >= a ? "medio" : "malo")
  : (v < a ? "bueno" : v < b ? "medio" : "malo"));
const SECUENCIAL = (v, [a, b]) => (v < a ? "s1" : v < b ? "s2" : "s3");
const num = (x) => x !== null && x !== undefined && x !== "" && Number.isFinite(Number(x));
const cortesDe = (e, modalidad) => (Array.isArray(e.cortes) ? e.cortes : e.cortes?.[modalidad] || e.cortes?.costa);

// ¿Viene `dir` (grados, de donde viene) del sector abierto del abrigo?
// parametros: { centro, semiancho } (oleaje-costero.js; centro = rumbo del
// que entra la ola). Margen de 30° como coeficienteDesdeParametros.
export function delLadoAbierto(dir, parametros) {
  if (!num(dir) || !parametros || !num(parametros.centro) || !num(parametros.semiancho)) return null;
  const n = (g) => ((g % 360) + 360) % 360;
  let d = Math.abs(n(Number(dir)) - n(parametros.centro));
  if (d > 180) d = 360 - d;
  return d <= parametros.semiancho + 30;
}

// Clase de color de una casilla: "bueno" | "medio" | "malo" | "s1" | "s2" |
// "s3" | null. c = la casilla de tabla.js (celdas); ctx = { modalidad,
// rango (temperatura_agua.rango de la especie elegida o null), abrigo
// (zonaOleaje.parametros o null), paso (horas de la columna) }.
export function claseCelda(id, c, ctx = {}) {
  const m = ctx.modalidad || "costa";
  const e = ESCALAS[id];
  if (!c || !e) return null;
  const v = c[id];
  switch (id) {
    case "indice": return num(v) ? SEMAFORO(Number(v), e.cortes, true) : null;
    case "mar": return num(v) ? SEMAFORO4(Number(v), e.cortes) : null;
    case "olaAbierto": case "fondo": case "rachas":
      return num(v) ? SEMAFORO(Number(v), e.cortes) : null;
    case "ola": case "viento": case "corriente":
      return num(v) ? SEMAFORO(Number(v), cortesDe(e, m)) : null;
    case "periodo": case "fondoPeriodo": case "nubes": case "tempAire":
      return num(v) ? SECUENCIAL(Number(v), e.cortes) : null;
    case "dirViento": {
      if (!num(v) || !(Number(c.viento) >= 10)) return null;
      const abierto = delLadoAbierto(v, ctx.abrigo);
      return abierto === null ? null : abierto ? "medio" : "bueno";
    }
    case "dirOla": case "fondoDir": {
      const abierto = delLadoAbierto(v, ctx.abrigo);
      return abierto === null ? null : abierto ? "medio" : "bueno";
    }
    case "tempAgua": {
      if (!num(v)) return null;
      const t = Number(v);
      const r = ctx.rango;
      if (Array.isArray(r) && r.length === 2 && num(r[0]) && num(r[1])) {
        if (t >= r[0] && t <= r[1]) return "bueno";
        return t >= r[0] - 2 && t <= r[1] + 2 ? "medio" : "malo";
      }
      return SECUENCIAL(t, [14, 19]);
    }
    case "aguaNormal": {
      const a = c.aguaNormal;
      if (!a || !num(a.anomalia)) return null;
      if (a.estado === "calor" || a.estado === "frio") return "malo";
      return Math.abs(a.anomalia) >= e.cortes[0] ? "medio" : "bueno";
    }
    case "marea": {
      if (!num(c.nivelMar)) return null;
      if (c.mareaMarca) return "malo"; // repunte
      return c.mareaTend === "sube" ? "bueno" : c.mareaTend === "baja" ? "medio" : null;
    }
    case "coefMarea": return num(v) ? SECUENCIAL(Number(v), e.cortes) : null;
    case "presion": return c.presionTend === "baja" ? "bueno" : c.presionTend === "estable" ? "medio" : c.presionTend === "sube" ? "malo" : null;
    case "lluvia": {
      if (!num(v)) return null;
      const porHora = Number(v) / Math.max(1, ctx.paso || 1);
      return SEMAFORO(porHora, e.cortes);
    }
    case "clorofila": {
      const x = c.clorofila?.v;
      if (!num(x)) return null;
      return m === "submarina" ? SEMAFORO(Number(x), e.cortes) : SECUENCIAL(Number(x), e.cortes);
    }
    case "frentes": {
      const km = c.frentes?.km;
      if (!num(km) || m === "costa") return null;
      return Number(km) <= e.cortes[0] ? "bueno" : Number(km) <= e.cortes[1] ? "medio" : null;
    }
    case "turbidez": {
      const et = c.turbidez?.etiqueta;
      if (!et || m === "embarcacion") return null;
      if (m === "submarina") return { "no turbia": "bueno", turbia: "medio", "muy turbia": "malo" }[et] || null;
      return { "no turbia": "s1", turbia: "s2", "muy turbia": "s3" }[et] || null;
    }
    case "rio": {
      const n = c.rio?.nivel;
      return n === "alto" ? "malo" : n === "bajo" || n === "normal" ? "bueno" : null;
    }
    case "sol": {
      const luz = c.luz;
      if (luz === "alba" || luz === "ocaso") return "bueno";
      if (luz === "noche" && m === "submarina") return "malo";
      return null;
    }
    case "luna": return num(c.lunaPct) ? SECUENCIAL(Number(c.lunaPct), e.cortes) : null;
    case "solunar": return c.solunar === "mayor" ? "s3" : c.solunar === "menor" ? "s2" : null;
    default: return null;
  }
}

// ── Color continuo (2026-12-09, Mikel: «es mejor transiciones en degradados
// más que en celdas enteras») ─────────────────────────────────────────────
// Cada casilla tiene una POSICIÓN t (0 → 1) en una rampa de tres colores:
// semáforo bueno-fondo → medio-fondo → malo-fondo; secuencial escala-1 →
// escala-2 → escala-3. Los cortes [a, b] de ESCALAS son las anclas: justo en
// el corte, el tono intermedio entre dos bandas (t = 0,25 en a, 0,75 en b);
// en el centro de la banda del medio, el ámbar (o el azul medio) puro (0,5);
// a media banda más allá de cada corte, el verde o el rojo puros (0 y 1). Así
// un valor que pasa un corte por poco cambia de color solo un poco, y la
// banda de cada valor (claseDePosicion) es la misma que da claseCelda.
// Las variables por categorías (dirección, marea que sube o baja, sol, luna,
// cámara, frentes...) siguen en tres escalones (0, 0,5 y 1) y solo se funden
// con las horas de al lado (fondosFila).

const POS_CLASE = { bueno: 0, medio: 0.5, malo: 1, s1: 0, s2: 0.5, s3: 1 };
// Rampa de cuatro colores (escala «semaforo4», solo el índice de mar):
// bueno-fondo → medio-fondo → malo-fondo → nosalgas-fondo en t = 0, 1/3, 2/3
// y 1; los cortes caen a mitad de camino (1/6, 1/2, 5/6).
const POS_CLASE4 = { bueno: 0, medio: 1 / 3, malo: 2 / 3, nosalgas: 1 };
// v → t con cortes [a, b, c] (de abajo arriba, más alto = mejor): en c,
// 1/6; en b, 1/2; en a, 5/6; el color puro del extremo a media banda más
// allá (c + (c − b)/2 y a − (b − a)/2).
export function posicionRampa4(v, [a, b, c]) {
  const P = [[a - (b - a) / 2, 1], [a, 5 / 6], [b, 1 / 2], [c, 1 / 6], [c + (c - b) / 2, 0]];
  if (v <= P[0][0]) return 1;
  for (let i = 1; i < P.length; i++) {
    if (v < P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (v - P[i - 1][0]) / (P[i][0] - P[i - 1][0]);
  }
  return 0;
}

// v → t en [0, 1] con los cortes [a, b] como anclas. min: valor más bajo
// posible (0 en casi todo), para que «nada» (0 mm, 0 % de nubes) sea el
// color puro del extremo. log: en escala logarítmica (clorofila).
export function posicionRampa(v, [a, b], { invertida = false, log = false, min = 0 } = {}) {
  const f = log ? Math.log10 : (x) => x;
  const x = f(v), A = f(a), B = f(b);
  const w = (B - A) / 2;
  const lo = !log && Number.isFinite(min) && min < A && A - w < min ? min : A - w;
  const hi = B + w;
  let t;
  if (x <= lo) t = 0;
  else if (x < A) t = 0.25 * (x - lo) / (A - lo);
  else if (x < B) t = 0.25 + 0.5 * (x - A) / (B - A);
  else if (x < hi) t = 0.75 + 0.25 * (x - B) / (hi - B);
  else t = 1;
  return invertida ? 1 - t : t;
}

// Banda de una posición (la misma que claseCelda salvo justo en el corte).
export function claseDePosicion(escala, t) {
  if (escala === "semaforo4") return t < 1 / 6 ? "bueno" : t < 1 / 2 ? "medio" : t < 5 / 6 ? "malo" : "nosalgas";
  const i = t < 0.25 ? 0 : t < 0.75 ? 1 : 2;
  return escala === "secuencial" ? ["s1", "s2", "s3"][i] : ["bueno", "medio", "malo"][i];
}

// Posición de una casilla: { escala: "semaforo" | "secuencial", t } o null
// (sin color). Mismos argumentos que claseCelda.
export function posicionCelda(id, c, ctx = {}) {
  const clase = claseCelda(id, c, ctx);
  if (!clase) return null;
  const escala = ESCALAS[id]?.tipo === "semaforo4" ? "semaforo4" : clase.startsWith("s") ? "secuencial" : "semaforo";
  const m = ctx.modalidad || "costa";
  const e = ESCALAS[id];
  const v = c[id];
  let t = null;
  switch (id) {
    case "indice": t = posicionRampa(Number(v), e.cortes, { invertida: true }); break;
    case "mar": t = posicionRampa4(Number(v), e.cortes); break;
    case "olaAbierto": case "fondo": case "rachas":
    case "periodo": case "fondoPeriodo": case "nubes": case "tempAire": case "coefMarea":
      t = posicionRampa(Number(v), e.cortes); break;
    case "ola": case "viento": case "corriente": t = posicionRampa(Number(v), cortesDe(e, m)); break;
    case "luna": t = posicionRampa(Number(c.lunaPct), e.cortes); break;
    case "lluvia": t = posicionRampa(Number(v) / Math.max(1, ctx.paso || 1), e.cortes); break;
    case "clorofila": t = posicionRampa(Number(c.clorofila.v), e.cortes, { log: true }); break;
    case "tempAgua": {
      const r = ctx.rango;
      const x = Number(v);
      if (escala === "secuencial") { t = posicionRampa(x, [14, 19], { min: -Infinity }); break; }
      // Distancia fuera del rango de la especie (negativa dentro): 0 = borde
      // del rango (bueno → regular), 2 °C = regular → malo.
      const fuera = x < r[0] ? r[0] - x : x > r[1] ? x - r[1] : -Math.min(x - r[0], r[1] - x);
      t = posicionRampa(fuera, [0, 2], { min: -Infinity });
      break;
    }
    case "aguaNormal": {
      const a = c.aguaNormal;
      // Ola de calor o de frío: rojo. Si no, de verde (0 °C) a ámbar (2 °C).
      t = a.estado === "calor" || a.estado === "frio" ? 1 : Math.min(0.5, posicionRampa(Math.abs(Number(a.anomalia)), [e.cortes[0], e.cortes[0] + 2]));
      break;
    }
    default: t = POS_CLASE[clase];
  }
  const defecto = escala === "semaforo4" ? POS_CLASE4[clase] : POS_CLASE[clase];
  return Number.isFinite(t) ? { escala, t } : { escala, t: defecto };
}

// Fondo de cada casilla de una fila: [{ escala, ti, t, td } | null], con ti y
// td = el punto medio con la casilla de la izquierda y de la derecha (la
// misma posición en los dos lados del borde: la fila es una cinta continua).
// posiciones: lo que da posicionCelda para cada columna; corte(k) = true si
// la casilla k no se funde con la k-1 (pasado → futuro).
export function fondosFila(posiciones, corte = () => false) {
  const igual = (p, q) => p && q && p.escala === q.escala;
  return posiciones.map((p, k) => {
    if (!p) return null;
    const izq = k > 0 && !corte(k) && igual(posiciones[k - 1], p) ? posiciones[k - 1] : null;
    const der = k < posiciones.length - 1 && !corte(k + 1) && igual(posiciones[k + 1], p) ? posiciones[k + 1] : null;
    return { escala: p.escala, ti: izq ? (izq.t + p.t) / 2 : p.t, t: p.t, td: der ? (der.t + p.t) / 2 : p.t };
  });
}

// ── Mezcla en OKLCH (la misma que hace el navegador con color-mix(in oklch)):
// por el tono, no en línea recta, para que verde → ámbar no pase por un caqui
// apagado. Solo para los tests de contraste: la tabla mezcla en CSS con los
// tokens, así que el modo claro/oscuro cambia sin volver a pintar.
const aLineal = (u) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4);
const aSrgb = (u) => (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055);
export function hexAOklab(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((x) => aLineal(parseInt(x, 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function oklabAHex([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map((u) => Math.round(Math.min(1, Math.max(0, aSrgb(u))) * 255).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}
const aOklch = (hex) => { const [L, A, B] = hexAOklab(hex); return [L, Math.hypot(A, B), Math.atan2(B, A)]; };
// Mezcla de dos colores (hex) en OKLCH, f = 0 → p, 1 → q; tono por el camino corto.
export function mezclarOklch(p, q, f) {
  const [x, y] = [aOklch(p), aOklch(q)];
  let dh = y[2] - x[2];
  if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
  const L = x[0] + (y[0] - x[0]) * f, C = x[1] + (y[1] - x[1]) * f, h = x[2] + dh * f;
  return oklabAHex([L, C * Math.cos(h), C * Math.sin(h)]);
}
// Color de la rampa [c0, c1, c2] (o [c0, c1, c2, c3], semaforo4) (hex) en
// la posición t: tramos iguales entre colores.
export function colorRampa(cs, t) {
  const n = cs.length - 1;
  const k = Math.max(0, Math.min(n - 1, Math.floor(t * n)));
  return mezclarOklch(cs[k], cs[k + 1], t * n - k);
}
