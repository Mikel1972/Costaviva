// functions/_lib/seo/carga.js
// Carga de datos de las páginas públicas (red), separada de la lógica pura.
// Coste: los JSON de assets/ salen de env.ASSETS (estáticos, sin cuota);
// /prevision y /meteo/* ya tienen caché en el edge (30 min y por
// coordenadas); la página entera se guarda 30-60 min con conCache().
import { SPOTS_ES } from "../../prevision.js";
import { WEBCAMS } from "../../webcam/[slug].js";
import { cargarJson, pedirConLimite, ahoraMadridISO } from "./base.js";
import { consultasMeteo, serieHorariaSpot, indiceDeHoy, condicionesDePrevision, contextoIndiceSpot } from "./indice-hoy.js";
import { mejorHoraDelDia } from "./mejor-hora.js";
import { solYLunaHoy } from "./sol-luna-hoy.js";
import { aguaCercana } from "./agua-hoy.js";
import { rioDeSpot, REGIONES_MAREAS } from "./datos.js";
import { horaLocalISO, zonaDeSpot } from "../../../assets/js/regiones.js";
import { datosEspeciesDePais } from "../regiones-activas.js";
import { calcularValorMarea, slugsConCamara } from "./valor-marea.js";
import { CAMARAS_EXTERNAS, CONDICIONES } from "../../../assets/js/camaras-externas.js";
// Color del agua de las cámaras: solo con el interruptor (agua-camaras.js).
import { turbidezDeUsuario } from "../../../assets/js/agua-camaras.js";

// Las páginas públicas en español son las de España y Portugal: solo sus
// spots y sus especies. Nueva Zelanda (activa desde el 2026-10-11) tiene las
// suyas en inglés bajo /en/ (carga-en.js, paginas-en.js).
export const SPOTS = SPOTS_ES;

export const cargarEspecies = (context) => cargarJson(context, "/assets/datos/especies.json").then((d) => datosEspeciesDePais(d, "es"));

// Mes en curso para las páginas de especies (todas de la Península por
// ahora): hora de Madrid a propósito. Nueva Zelanda tendrá las suyas (fase 5).
export function mesMadrid(fecha = new Date()) {
  return Number(ahoraMadridISO(fecha).slice(5, 7));
}

// La serie horaria del spot y el contexto de su índice (/prevision +
// /meteo/* + fondo, profundidad, turbidez y caudal): lo comparten
// /spots/<slug> (datosPaginaSpot) y /hoy-especie (la página de aterrizaje de
// los reels, 2026-12-24). Lo que falle (o tarde) se queda en null.
export async function cargarSerieSpot(context, spot) {
  const base = context.request.url;
  const q = consultasMeteo(spot);
  const [especiesDatos, tipoFondo, profundidad, prevision, marino, tiempo] = await Promise.all([
    cargarEspecies(context),
    cargarJson(context, "/assets/datos/tipo-fondo.json").catch(() => null),
    cargarJson(context, "/assets/datos/profundidad-spots.json").catch(() => null),
    pedirConLimite(new URL("/prevision", base).toString(), undefined, context),
    pedirConLimite(new URL(q.marine, base).toString(), undefined, context),
    pedirConLimite(new URL(q.forecast, base).toString(), undefined, context),
  ]);
  // "Ahora" en la hora local del spot (la de su serie de /meteo).
  const ahoraISO = `${horaLocalISO(zonaDeSpot(spot))}:00`;
  const spotPrev = prevision?.spots?.find((s) => s.slug === spot.slug && !s.error) || null;
  let horas = null;
  let opciones = null;
  if (spotPrev && marino && tiempo) {
    horas = serieHorariaSpot(spotPrev, marino, tiempo);
    const rio = rioDeSpot(spot.slug, prevision?.caudales);
    opciones = {
      ahoraISO,
      tipoFondoEntrada: tipoFondo?.spots?.[spot.slug] || null,
      batimetria: profundidad?.spots?.[spot.slug] || null,
      turbidez: turbidezDeUsuario(prevision?.turbidez)[spot.slug]?.etiqueta || null,
      caudalRio: rio?.caudal?.categoria || null,
    };
  }
  return { especiesDatos, tipoFondo, profundidad, prevision, spotPrev, horas, opciones, ahoraISO };
}

// Todo lo que necesita /spots/<slug>. Lo que falle (o tarde) se queda en
// null y la página sale igual, sin ese bloque.
export async function datosPaginaSpot(context, spot) {
  const { especiesDatos, tipoFondo, profundidad, prevision, spotPrev, horas, opciones, ahoraISO } = await cargarSerieSpot(context, spot);
  const cond = condicionesDePrevision(spotPrev);
  let indice = null;
  let mejorHora = null;
  if (horas) {
    indice = indiceDeHoy(especiesDatos, spotPrev, horas, opciones);
    // «Mejor hora para pescar hoy» (fichas-spot.js): la misma serie, sin red.
    try {
      mejorHora = mejorHoraDelDia(especiesDatos, horas, contextoIndiceSpot(especiesDatos, spotPrev, opciones), ahoraISO);
    } catch {
      mejorHora = null;
    }
  }
  const camarasApp = Object.fromEntries(Object.keys(WEBCAMS).map((k) => [k, true]));
  for (const [k, v] of Object.entries(prevision?.camaras || {})) if (v && v.sinSenal === false) camarasApp[k] = true;
  return {
    especiesDatos, tipoFondo, profundidad, caudales: prevision?.caudales || null, camarasApp, cond, indice, spotPrev,
    mes: Number(ahoraISO.slice(5, 7)),
    // Línea «💧 Agua hoy» (agua-hoy.js): la turbidez del spot que ya trae
    // /prevision y la fecha local del spot para ver si es de hoy o de ayer.
    turbidez: turbidezDeUsuario(prevision?.turbidez)[spot.slug] || null,
    hoy: ahoraISO.slice(0, 10),
    // Sin lectura de hoy: el spot más cercano con lectura vigente (agua-hoy.js).
    aguaAlt: aguaCercana(spot, SPOTS, turbidezDeUsuario(prevision?.turbidez), ahoraISO.slice(0, 10)),
    mejorHora,
    solLuna: solYLunaHoy(spot.lat, spot.lon, zonaDeSpot(spot)),
    completa: !!(cond && indice),
  };
}

// Lo que añaden las páginas de mareas de España y Portugal (valor-marea.js):
// especies, fondo, profundidad (assets, memorizados) y la serie horaria de
// /meteo del spot (las MISMAS consultas que /spots/<slug>, con caché en el
// edge por coordenadas). Se pide a la vez que /prevision. Lo que falle o
// tarde se queda en null y su bloque sale «temporalmente no disponible».
export async function cargarValorMarea(context, spot) {
  if (!spot) return {};
  const base = context.request.url;
  const q = consultasMeteo(spot);
  const [especiesDatos, tipoFondo, profundidad, marino, tiempo] = await Promise.all([
    cargarEspecies(context).catch(() => null),
    cargarJson(context, "/assets/datos/tipo-fondo.json").catch(() => null),
    cargarJson(context, "/assets/datos/profundidad-spots.json").catch(() => null),
    pedirConLimite(new URL(q.marine, base).toString(), undefined, context),
    pedirConLimite(new URL(q.forecast, base).toString(), undefined, context),
  ]);
  return { especiesDatos, tipoFondo, profundidad, marino, tiempo };
}

// Une lo cargado con el spot de /prevision y calcula los bloques.
export function valorMareaDe(spotPrev, prevision, cargado, ahora = new Date()) {
  if (!spotPrev) return null;
  const { especiesDatos = null, tipoFondo = null, profundidad = null, marino = null, tiempo = null } = cargado || {};
  // Solo spots con página de mareas (España y Portugal).
  const conPagina = (s) => REGIONES_MAREAS.some((r) => r.spots.has(s.slug));
  const todos = (prevision?.spots?.length ? prevision.spots : SPOTS).filter(conPagina);
  const horas = !spotPrev.error && marino && tiempo ? serieHorariaSpot(spotPrev, marino, tiempo) : null;
  const rio = rioDeSpot(spotPrev.slug, prevision?.caudales);
  return calcularValorMarea({
    spot: spotPrev, todos, especiesDatos, horas, tipoFondo, profundidad,
    turbidez: turbidezDeUsuario(prevision?.turbidez)[spotPrev.slug]?.etiqueta || null, caudalRio: rio?.caudal?.categoria || null,
    conCamara: slugsConCamara(WEBCAMS, prevision?.camaras, CAMARAS_EXTERNAS.filter((c) => (CONDICIONES[c.condiciones]?.modos_permitidos || []).includes("enlace"))),
    ahora,
  });
}
