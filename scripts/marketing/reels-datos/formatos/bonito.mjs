// Formato «bonito» (2026-12-13, idea 3): «¿Cuándo llega el agua del bonito
// al Cantábrico?». La temperatura del agua de las últimas 6 semanas sobre el
// golfo de Bizkaia, con la franja de 16 a 18 °C brillando: la «ventana
// preferente» de temperatura de las capturas de bonito del norte en el
// Atlántico nordeste (Sagarminaga y Arrizabalaga 2010, AZTI). Siempre «agua
// del bonito» o «agua a la temperatura que suele buscar el bonito»; NUNCA
// «hay bonito». Solo de junio a octubre, uno por semana.
// Variante de NZ descartada (2026-12-13): la evaluación oficial del curricán
// de la costa oeste (Kendrick 2021, FAR 2021/35) no encontró relación con la
// temperatura del agua, y no hay un rango citable con fuente comprobada.
// Lógica pura: test/reels-formatos.test.js.
import { grados, fechaCorta, fechaLarga } from "../formato.mjs";
import { enMeses } from "../calendario.mjs";
import { COPERNICUS, GEBCO, CONFIG, cierre, finalPie, kmTexto } from "./textos.mjs";

export const FUENTE = {
  es: "Sagarminaga y Arrizabalaga (2010), Fisheries Oceanography 19:121-134 (AZTI): las capturas de bonito del norte en el Atlántico nordeste se concentran con el agua a 16-18 °C",
  doi: "10.1111/j.1365-2419.2010.00532.x",
};
const DESTACADO = "Bermeo";

export function estado(cifras) {
  const ps = cifras.puertos.filter((p) => p.serie.at(-1) != null);
  if (!ps.length) return null;
  const mas = [...ps].sort((a, b) => b.serie.at(-1) - a.serie.at(-1))[0];
  const [lo] = cifras.rango;
  const llegadas = ps.map((p) => p.llegada).filter(Boolean).sort();
  const llego = mas.serie.at(-1) >= lo;
  return { llego, puerto: mas.nombre, valor: mas.serie.at(-1), primera: llegadas[0] ?? null, desdeElPrincipio: llegadas[0] === cifras.fechas[0] };
}

export function guion(cifras, zona) {
  const e = estado(cifras);
  if (!e) return null;
  const es = true; // solo España (ver arriba)
  const idioma = "es";
  const [lo, hi] = cifras.rango;
  const dest = cifras.puertos.find((p) => p.nombre === DESTACADO) || cifras.puertos[0];
  let respuesta;
  let respuestaSub;
  if (e.llego) {
    respuesta = e.primera && !e.desdeElPrincipio ? `Este año, el ${fechaLarga(e.primera, "es")}` : "Ya está aquí";
    respuestaSub = e.valor > hi + 0.5
      ? `Hoy, ${grados(e.valor, "es")} frente a ${e.puerto}: ya más caliente que la franja de ${lo} a ${hi} °C`
      : `${grados(e.valor, "es")} frente a ${e.puerto}. El bonito suele buscar agua de ${lo} a ${hi} °C`;
  } else {
    respuesta = "Todavía no";
    respuestaSub = cifras.dist_km != null
      ? `El agua de ${lo} °C está a ${kmTexto(cifras.dist_km)} km de ${cifras.puerto_cerca}. Hoy, ${grados(e.valor, "es")} frente a ${e.puerto}`
      : `Hoy, ${grados(e.valor, "es")} frente a ${e.puerto}. El bonito suele buscar agua de ${lo} a ${hi} °C`;
  }
  return {
    formato: "bonito",
    zona: zona.id,
    idioma,
    gancho: e.llego ? "llegada" : "espera",
    paleta: "noche",
    rango: cifras.rango,
    escala: cifras.escala,
    ventana: { desde: cifras.fechas[0], hasta: cifras.fechas.at(-1), dias: cifras.fechas.length },
    fechasTexto: cifras.fechas.map((f) => fechaCorta(f, idioma)),
    valoresTexto: dest.serie.map((v) => (v == null ? "—" : grados(v, idioma))),
    etiquetaValor: `Agua frente a ${dest.nombre}`,
    pregunta: "¿Cuándo llega el agua del bonito al Cantábrico?",
    respuesta,
    respuestaSub,
    marcadores: [],
    preguntaPie: "¿Cuándo llega el agua del bonito al Cantábrico?",
    cierre: cierre(idioma, { es: "El agua del bonito se mueve cada día", en: "" }),
    creditos: [`Datos: ${COPERNICUS}`, `doi.org/${cifras.doi} · Rango: AZTI (2010) · Costa: GEBCO`],
    datos: { ...e, area: cifras.area_km2.at(-1), dist: cifras.dist_km, puertoCerca: cifras.puerto_cerca, destacado: dest.nombre },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const d = gu.datos;
  const [lo, hi] = gu.rango;
  const hoy = gu.ventana.hasta;
  const situacion = d.llego
    ? `El ${fechaLarga(hoy, "es")} el agua frente a ${d.puerto} estaba a ${grados(d.valor, "es")}${d.primera && !d.desdeElPrincipio ? `; el primer puerto en pasar de ${lo} °C tres días seguidos lo hizo el ${fechaLarga(d.primera, "es")}` : ""}.`
    : `El ${fechaLarga(hoy, "es")} el agua frente a ${d.puerto} estaba a ${grados(d.valor, "es")}, todavía por debajo de ${lo} °C${d.dist != null ? `; la más cercana a esa temperatura quedaba a unos ${kmTexto(d.dist)} km de ${d.puertoCerca}` : ""}.`;
  const tags = ["#bonito", "#bonitodelnorte", "#pescadealtura", "#curricán", ...zona.hashtags, "#costaviva"];
  const cuerpo = [
    "¿Cuándo llega el agua del bonito al Cantábrico? 🐟",
    `Es la temperatura real del agua, día a día, del ${fechaLarga(gu.ventana.desde, "es")} al ${fechaLarga(hoy, "es")}, vista desde satélite. Lo que brilla es el agua de ${lo} a ${hi} °C, la que suele buscar el bonito del norte. ${situacion}`,
    `Ojo: esto es agua a la temperatura del bonito, no quiere decir que ya haya bonito. El rango sale de un estudio de AZTI con 17 años de cuadernos de pesca y temperatura de satélite (${FUENTE.es}; doi.org/${FUENTE.doi}). En julio y agosto, dentro del golfo, el bonito se pesca también con agua algo más caliente.`,
    "¿Cuándo sacas tú el barco a por bonito?",
  ];
  const creditos = `Datos: ${COPERNICUS} (doi.org/${cifras.doi}). Costa: ${GEBCO}.`;
  return [...cuerpo, ...finalPie({ es: true, campana, red, creditos, tags })].join("\n\n");
}

export function porque(gu, cifras) {
  return [
    `Datos: ${cifras.dataset}, ${cifras.fechas[0]} → ${cifras.fechas.at(-1)}. Rango ${cifras.rango.join("-")} °C (Sagarminaga y Arrizabalaga 2010).`,
    `Último día por puerto: ${cifras.puertos.map((p) => `${p.nombre} ${p.serie.at(-1)} °C${p.llegada ? ` (≥ 16 desde ${p.llegada})` : ""}`).join(", ")}. Agua a 16-18 °C a la vista: ${cifras.area_km2.at(-1)} km².`,
  ];
}

export default {
  id: "bonito",
  porque,
  nombre: { es: "agua del bonito", en: "albacore water" },
  zonas: (z) => Boolean(CONFIG.bonito?.[z.id]),
  temporada: (z, hoy) => enMeses(CONFIG.bonito?.[z.id]?.temporada, hoy),
  cadaDias: 7,
  guion,
  pie,
  scripts: { descargar: "bonito/descargar.py", analizar: "bonito/analizar.py", render: "bonito/render.py" },
};
