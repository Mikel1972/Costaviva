// Formato «afloramiento» (2026-12-13, idea 5): Galicia y Portugal. Viento
// del norte (observado: satélite + modelo, Copernicus Marine) → franja de
// agua fría pegada a la costa → la clorofila (plancton) se enciende unos
// días después. Disparador: solo sale cuando el índice de afloramiento de los
// últimos 5 días pasa de 500 m³/s por km de costa Y la costa está al menos
// 1 °C más fría que mar adentro, de abril a octubre. Si no, nada.
// Lógica pura: test/reels-formatos.test.js.
import { grados, num, fechaCorta, fechaLarga } from "../formato.mjs";
import { enMeses } from "../calendario.mjs";
import { sinCortes } from "./sst.mjs";
import { COPERNICUS, GEBCO, CONFIG, cierre, finalPie, limpio } from "./textos.mjs";

export const UMBRAL = { ia: 500, dif: -1.0 };
const RUMBOS = ["norte", "nordeste", "este", "sudeste", "sur", "suroeste", "oeste", "noroeste"];

export const rumbo = (g) => RUMBOS[Math.round(((g % 360) + 360) % 360 / 45) % 8];

export function hayAfloramiento(cifras, hoy = null) {
  if (!cifras || cifras.ia_5d == null || cifras.dif_ultimo == null) return false;
  if (hoy && !enMeses(cifras.temporada, hoy)) return false;
  return cifras.ia_5d >= UMBRAL.ia && cifras.dif_ultimo <= UMBRAL.dif;
}

export function guion(cifras, zona, opciones = {}) {
  const hoy = cifras.fechas.at(-1);
  const hay = hayAfloramiento(cifras, hoy);
  if (!hay && !opciones.ignorarDisparador) return null;
  const n = cifras.fechas.length;
  const c = cifras.sst_costa.at(-1);
  const o = cifras.sst_mar.at(-1);
  const donde = sinCortes(zona.donde);
  const ratio = cifras.chl_inicio && cifras.chl_final ? cifras.chl_final / cifras.chl_inicio : null;
  return {
    formato: "afloramiento",
    zona: zona.id,
    idioma: "es",
    gancho: hay ? "afloramiento" : "sin-afloramiento",
    paleta: "sst",
    escala: cifras.escala,
    escala_chl: cifras.escala_chl,
    pasoClorofila: Math.max(1, n - 5),
    ventana: { desde: cifras.fechas[0], hasta: hoy, dias: n },
    fechasTexto: cifras.fechas.map((f) => fechaCorta(f, "es")),
    valoresTexto: cifras.viento_kmh.map((k, i) => (k == null ? "—" : `${k} km/h del ${rumbo(cifras.viento_desde[i])}`)),
    valoresSub: cifras.sst_costa.map((x, i) => (x == null || cifras.sst_mar[i] == null ? "" : `Costa ${grados(x, "es")} · mar adentro ${grados(cifras.sst_mar[i], "es")}`)),
    etiquetaValor: "Viento en el mar",
    pregunta: hay ? `¿Por qué está tan fría el agua pegada a la costa ${donde}?` : `¿Hay afloramiento esta semana ${donde}?`,
    respuesta: hay ? "Por el viento del norte" : "Esta semana, no",
    respuestaSub: hay
      ? `Saca el agua de la costa y sube la fría de abajo: ${num(o - c, "es")} grados menos que mar adentro${ratio && ratio >= 1.3 ? `, y la clorofila ×${num(ratio, "es")}` : ""}`
      : `Sin viento del norte que la empuje. Costa ${grados(c, "es")}, mar adentro ${grados(o, "es")}`,
    marcadores: [],
    preguntaPie: limpio(hay ? `¿Por qué está tan fría el agua pegada a la costa ${zona.donde}?` : `¿Hay afloramiento esta semana ${zona.donde}?`),
    cierre: cierre("es", { es: "El viento también mueve el agua", en: "" }),
    creditos: [`Datos: ${COPERNICUS}`, `doi.org/${cifras.doi} · ${cifras.doi_viento} · ${cifras.doi_clorofila} · GEBCO`],
    datos: { hay, costa: c, mar: o, ia: cifras.ia_5d, ratio, chlInicio: cifras.chl_inicio, chlFinal: cifras.chl_final },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const d = gu.datos;
  const desde = fechaLarga(gu.ventana.desde, "es");
  const hasta = fechaLarga(gu.ventana.hasta, "es");
  const clorofila = d.chlInicio && d.chlFinal
    ? ` La clorofila de la franja de costa (5 a 30 km) pasó de ${num(d.chlInicio, "es", 2)} a ${num(d.chlFinal, "es", 2)} mg/m³.`
    : "";
  const cuerpo = d.hay
    ? [
        `${gu.preguntaPie} 🌊`,
        `Del ${desde} al ${hasta}, día a día: la temperatura del agua vista desde satélite y, encima, el viento medido en el mar. Con viento del norte, el agua de la superficie se aparta de la costa y sube agua fría y rica de abajo: es el afloramiento. El ${hasta} la costa estaba a ${grados(d.costa, "es")} y el mar a 40-80 km, a ${grados(d.mar, "es")}.${clorofila} Al final se ve en verde: el plancton que crece con esa agua.`,
        "Detrás del plancton viene la sardina y el jurel, y detrás, los depredadores. El agua fría también cambia la pesca en las rías de un día para otro.",
        "¿Notas el agua fría cuando sopla el norte?",
      ]
    : [
        `${gu.preguntaPie} 🌊`,
        `Del ${desde} al ${hasta}, día a día: la temperatura del agua vista desde satélite y, encima, el viento medido en el mar. Esta semana no hay afloramiento: sin viento del norte sostenido, la costa (${grados(d.costa, "es")}) no está más fría que el mar a 40-80 km (${grados(d.mar, "es")}).${clorofila}`,
        "Cuando sopla el norte unos días seguidos, el agua de la superficie se aparta de la costa y sube agua fría y rica de abajo: el afloramiento. Detrás del plancton viene la sardina y el jurel, y detrás, los depredadores.",
        "¿Notas el agua fría cuando sopla el norte?",
      ];
  const creditos = `Datos: ${COPERNICUS} (temperatura doi.org/${cifras.doi}, viento doi.org/${cifras.doi_viento}, clorofila doi.org/${cifras.doi_clorofila}). Costa: ${GEBCO}. Índice de afloramiento calculado por Costaviva (Bakun).`;
  const tags = ["#pesca", "#afloramiento", "#temperaturadelagua", ...zona.hashtags, "#costaviva"];
  return [...cuerpo, ...finalPie({ es: true, campana, red, creditos, tags })].join("\n\n");
}

export function porque(gu, cifras) {
  return [
    `Índice de afloramiento (m³/s por km) por día: ${cifras.ia.join(", ")}; media de los 5 últimos ${cifras.ia_5d} (umbral ${UMBRAL.ia}).`,
    `Costa − mar adentro (°C): ${cifras.dif.join(", ")} (umbral ${UMBRAL.dif}). Clorofila 5-30 km: ${cifras.chl.join(", ")} mg/m³.`,
  ];
}

export default {
  id: "afloramiento",
  porque,
  nombre: { es: "afloramiento", en: "upwelling" },
  zonas: (z) => Boolean(CONFIG.afloramiento?.[z.id]),
  disparador: true,
  temporada: (z, hoy) => enMeses(CONFIG.afloramiento?.[z.id]?.temporada, hoy),
  clave: (c) => c.fechas.at(-1).slice(0, 7), // como mucho uno por zona y mes
  fuerza: (c) => c.ia_5d ?? 0,
  unidadFuerza: "m³/s/km",
  guion,
  pie,
  scripts: { descargar: "afloramiento/descargar.py", analizar: "afloramiento/analizar.py", render: "afloramiento/render.py" },
};
