// functions/prevision.js
// Cloudflare Pages Function — corre en el servidor (edge de Cloudflare), no
// en el navegador del usuario, así que no sufre los problemas de CORS ni las
// restricciones de red que sí tuvimos en el sandbox de desarrollo.
// Alcanzable en /prevision (sin el prefijo /functions/, por convención).
//
// Fuente de datos: solo fuentes libres de uso comercial (functions/_lib/
// fuentes.js): Copernicus Marine (oleaje, agua, marea, corriente) y MET
// Norway (viento, presión, nubes, lluvia). Nunca Open-Meteo (2026-12-14).
// Pedimos los datos crudos por coordenadas y calculamos nosotros todo lo
// demás (etiquetas de hora, rumbos en texto, ola en la orilla). El índice
// de mar sale de estos bloques con assets/js/indice-mar.js (la app y el
// aviso de mar bueno), no aquí.
import { pedirDatosMeteo, fuentesUsadas } from "./_lib/fuentes.js";
import { aplicarVientoMet, resumenFuenteViento } from "./_lib/viento-metno.js";
import { agruparPorZona, horaLocalISO, paramZona, zonaDeSpot, ZONA_POR_DEFECTO } from "../assets/js/regiones.js";
// Mar abierto frente a "en la playa" para spots abrigados (2026-10-08).
import { oleajeCostero, zonaOleaje, rangoAltura, acotarMargenesSpots, ajustarMarAbiertoMostrado } from "./_lib/oleaje-costero.js";
import { revisarVecinos } from "./_lib/coherencia-vecinos.js";
import RELACIONES_VECINOS from "./_lib/relaciones-vecinos-datos.js";
// Regla de vecinos: la relación histórica entre cámaras (la aprende el robot
// de las cámaras) y la cámara PROPIA de cada spot.
const OPCIONES_VECINOS = {
  relaciones: RELACIONES_VECINOS,
  camaraDe: (slug) => (FUENTE_POR_SPOT[slug]?.propia ? FUENTE_POR_SPOT[slug].camara : null),
};
import { coefOrillaSpot, tablaOrillaSpot, techoOrillaSpot, lecturasContraOrilla } from "./_lib/coef-costa.js";
import { vertice, sumarMinutos } from "./_lib/marea-extremo.js";
import COEF_COSTA from "./_lib/coef-costa-datos.js";
import OLA_ROMPIENTE from "./_lib/ola-rompiente-datos.js";
import { fisicaDelSpot, olaFisicaBloque } from "./_lib/ola-rompiente.js";
import { aplicarIndicios } from "./_lib/indicios-costa.js";
import { marDeFondo, factoresPeriodo, periodoFondoPico } from "../assets/js/mar-de-fondo.js";
import PERIODO_BOYAS from "./_lib/periodo-boyas-datos.js";
import SESGO_PLAZO from "./_lib/sesgo-plazo-datos.js";
// Módulo del viento (2027-01-01, CAD): viento de MET corregido con las boyas.
import VIENTO_DATOS from "./_lib/viento-datos.js";
import { vientoDeSpot, corregirKmh } from "./_lib/algoritmo/viento.js";
import { factorPlazo, PLAZOS_APP } from "./_lib/sesgo-plazo.js";
// Boyas del mapa vía Copernicus Marine In Situ (instantánea en Storage).
import { leerInstantanea, baseInstantaneas, leerConCache, kvFuentes } from "./_lib/instantaneas.js";
import { referenciaMarea, desplazamientoReferencia, FUENTE_REFERENCIA } from "./_lib/marea-referencia.js";
import { REGIONES } from "./mareas/_regiones.js";
const SPOTS_PORTUGAL = REGIONES.find((r) => r.slug === "portugal")?.spots || new Set();
// "Si hay cámara, utiliza nuestro cálculo" (2026-10-08): altura según la
// espuma que ven las webcams, y corrección de las próximas horas.
import { aplicarCamarasASpots, aplicarReferenciasCamara, filasLecturas, VIGENCIA_LECTURA_HORAS, FUENTE_POR_SPOT } from "./_lib/oleaje-camaras.js";
// Interruptor de regiones: los spots de NZ existen pero no entran hasta activarla.
import { spotsRegionesActivas, spotsDeRegion } from "./_lib/regiones-activas.js";
// /prevision por región y vista previa de las regiones ocultas (fase 2 de NZ).
import { autorizarRegion, noEncontrado, regionDeUrl } from "./_lib/vista-previa.js";
import { cargarDatosLinz, cargarReservasDoc, completarSpotNZ, ATRIBUCION_LINZ, AVISO_LINZ, ATRIBUCION_DOC } from "./_lib/nz/prevision-nz.js";
import { datosWaikato, mareografoDeSpot, ATRIBUCION_WAIKATO_DATOS } from "./_lib/nz/kiwis-waikato.js";
// Florida (EE. UU., fase 1, 2026-12-24; OCULTA, solo admin con USA_ACTIVO).
import { cargarDatosNoaa, cargarEspeciesUS, completarSpotUS, ATRIBUCION_NOAA, AVISO_NOAA, ATRIBUCION_FWC } from "./_lib/us/prevision-us.js";

// Spots de España y Portugal (región "es"): los únicos que pide /prevision
// sin parámetro. Cada región nueva pide los suyos con ?region=<id> y su
// propia caché (fase 2 de NZ, 2026-10-09): si cada centro de datos de
// Cloudflare pidiera todos los spots de todas las regiones, la cuota de
// Open-Meteo se iría a ~1,2 M/mes (ver CLAUDE.md, "Cuota de Open-Meteo").
// Tiempo en caché de una /prevision mayormente en error (ver más abajo).
export const TTL_PREVISION_CON_ERROR_S = 900;

export const SPOTS_ES = [
  { slug: "lekeitio", nombre: "Lekeitio", lat: 43.3647, lon: -2.5089 },
  { slug: "mundaka", nombre: "Mundaka", lat: 43.4047, lon: -2.6989 },
  { slug: "bakio", nombre: "Bakio", lat: 43.4297, lon: -2.8103 },
  { slug: "sopelana", nombre: "Sopelana", lat: 43.3878, lon: -2.9975 },
  { slug: "plentzia", nombre: "Plentzia", lat: 43.4053, lon: -2.9436 },
  { slug: "getxo", nombre: "Getxo (Ereaga)", lat: 43.3489, lon: -3.0119 },

  // Gipuzkoa (de Lekeitio a la frontera francesa) — hueco detectado
  // 2026-09-14, no había ningún spot ahí. Mismo criterio que la
  // ampliación nacional: coordenadas de localidad real, sin snapshot
  // propio de un día.
  { slug: "ondarroa", nombre: "Ondarroa", lat: 43.3225, lon: -2.4200 },
  { slug: "mutriku", nombre: "Mutriku", lat: 43.3167, lon: -2.3833 },
  { slug: "deba", nombre: "Deba", lat: 43.2917, lon: -2.3550 },
  { slug: "zumaia", nombre: "Zumaia", lat: 43.2967, lon: -2.2617 },
  { slug: "getaria", nombre: "Getaria", lat: 43.3050, lon: -2.2017 },
  { slug: "zarautz", nombre: "Zarautz", lat: 43.2833, lon: -2.1667 },
  { slug: "orio", nombre: "Orio", lat: 43.2833, lon: -2.1300 },
  { slug: "donostia", nombre: "Donostia/San Sebastián", lat: 43.3183, lon: -1.9812 },
  { slug: "pasaia", nombre: "Pasaia", lat: 43.3283, lon: -1.9283 },
  { slug: "hondarribia", nombre: "Hondarribia", lat: 43.3736, lon: -1.7964 },

  // --- Ampliación nacional España (coordenadas de localidad conocida, no de
  // un pico/roca concreto — Open-Meteo funciona en cualquier lat/lon del
  // mundo así que no hace falta más verificación que la geografía real) ---
  // Galicia — Rías Baixas
  { slug: "baiona", nombre: "Baiona", lat: 42.117, lon: -8.850 },
  { slug: "aguarda", nombre: "A Guarda", lat: 41.900, lon: -8.867 },
  { slug: "cangas", nombre: "Cangas", lat: 42.266, lon: -8.786 },
  { slug: "cies", nombre: "Vigo (Illas Cíes)", lat: 42.241, lon: -8.721 },
  { slug: "sanxenxo", nombre: "Sanxenxo", lat: 42.400, lon: -8.808 },
  { slug: "ons", nombre: "Illas Ons", lat: 42.383, lon: -8.933 },
  // Galicia — Rías Altas / Costa da Morte
  { slug: "acoruna", nombre: "A Coruña", lat: 43.362, lon: -8.412 },
  { slug: "camarinas", nombre: "Camariñas", lat: 43.130, lon: -9.181 },
  { slug: "corrubedo", nombre: "Corrubedo (Ribeira)", lat: 42.565, lon: -9.047 },
  { slug: "portosin", nombre: "Portosín", lat: 42.755, lon: -8.933 },
  { slug: "ribadeo", nombre: "Ribadeo", lat: 43.539, lon: -7.041 },
  // Asturias / Cantabria (resto de costa no vasca)
  { slug: "llanes", nombre: "Llanes", lat: 43.420, lon: -4.755 },
  { slug: "ribadesella", nombre: "Ribadesella", lat: 43.463, lon: -5.057 },
  { slug: "santander", nombre: "Santander", lat: 43.462, lon: -3.810 },
  { slug: "suances", nombre: "Suances", lat: 43.440, lon: -4.040 },
  { slug: "comillas", nombre: "Comillas", lat: 43.386, lon: -4.292 },
  { slug: "sanvicente", nombre: "San Vicente de la Barquera", lat: 43.383, lon: -4.398 },
  { slug: "santona", nombre: "Santoña", lat: 43.442, lon: -3.440 },
  { slug: "laredo", nombre: "Laredo", lat: 43.413, lon: -3.409 },
  { slug: "castrourdiales", nombre: "Castro Urdiales", lat: 43.385, lon: -3.217 },
  // Cataluña
  { slug: "roses", nombre: "Roses", lat: 42.262, lon: 3.176 },
  { slug: "blanes", nombre: "Blanes", lat: 41.674, lon: 2.791 },
  { slug: "cambrils", nombre: "Cambrils", lat: 41.067, lon: 1.058 },
  // Comunidad Valenciana
  { slug: "peniscola", nombre: "Peñíscola", lat: 40.360, lon: 0.402 },
  { slug: "valencia", nombre: "Valencia (Malvarrosa)", lat: 39.475, lon: -0.322 },
  { slug: "gandia", nombre: "Gandía", lat: 38.993, lon: -0.152 },
  { slug: "denia", nombre: "Dénia", lat: 38.841, lon: 0.105 },
  { slug: "calpe", nombre: "Calpe", lat: 38.645, lon: 0.045 },
  // Murcia
  { slug: "cartagena", nombre: "Cartagena", lat: 37.605, lon: -0.986 },
  { slug: "aguilas", nombre: "Águilas", lat: 37.405, lon: -1.583 },
  { slug: "cabodepalos", nombre: "Cabo de Palos", lat: 37.638, lon: -0.696 },
  // Andalucía — Atlántico
  { slug: "cadiz", nombre: "Cádiz", lat: 36.530, lon: -6.293 },
  { slug: "conil", nombre: "Conil de la Frontera", lat: 36.267, lon: -6.093 },
  { slug: "chipiona", nombre: "Chipiona", lat: 36.739, lon: -6.435 },
  { slug: "puntaumbria", nombre: "Punta Umbría", lat: 37.183, lon: -6.974 },
  // Andalucía — Mediterráneo
  { slug: "malaga", nombre: "Málaga", lat: 36.721, lon: -4.421 },
  { slug: "nerja", nombre: "Nerja", lat: 36.750, lon: -3.875 },
  { slug: "almeria", nombre: "Almería", lat: 36.834, lon: -2.464 },
  { slug: "roquetas", nombre: "Roquetas de Mar", lat: 36.764, lon: -2.614 },
  // Baleares
  { slug: "palma", nombre: "Palma de Mallorca", lat: 39.570, lon: 2.650 },
  { slug: "ciutadella", nombre: "Ciutadella (Menorca)", lat: 40.000, lon: 3.833 },
  { slug: "formentera", nombre: "Formentera (Es Pujols)", lat: 38.722, lon: 1.440 },
  // Canarias
  { slug: "laspalmas", nombre: "Las Palmas (Las Canteras)", lat: 28.140, lon: -15.436 },
  { slug: "santacruztenerife", nombre: "Santa Cruz de Tenerife", lat: 28.464, lon: -16.252 },
  { slug: "elmedano", nombre: "El Médano (Tenerife)", lat: 28.042, lon: -16.539 },
  { slug: "corralejo", nombre: "Corralejo (Fuerteventura)", lat: 28.736, lon: -13.867 },

  // --- Ampliación Portugal (misma lógica: coordenadas de localidad real,
  // previsión vía Open-Meteo — sin boya real disponible, ver BOYAS más abajo) ---
  { slug: "moledo", nombre: "Moledo (Caminha, PT)", lat: 41.864, lon: -8.866 },
  { slug: "vianadocastelo", nombre: "Viana do Castelo (PT)", lat: 41.693, lon: -8.852 },
  { slug: "povoadevarzim", nombre: "Póvoa de Varzim (PT)", lat: 41.381, lon: -8.764 },
  { slug: "matosinhos", nombre: "Matosinhos (PT)", lat: 41.186, lon: -8.701 },
  { slug: "aveiro", nombre: "Aveiro (PT)", lat: 40.644, lon: -8.753 },
  { slug: "figueiradafoz", nombre: "Figueira da Foz (PT)", lat: 40.151, lon: -8.862 },
  { slug: "nazare", nombre: "Nazaré (PT)", lat: 39.603, lon: -9.080 },
  { slug: "peniche", nombre: "Peniche (PT)", lat: 39.339, lon: -9.335 },
  { slug: "ericeira", nombre: "Ericeira (PT)", lat: 38.993, lon: -9.421 },
  { slug: "cascais", nombre: "Cascais (PT)", lat: 38.733, lon: -9.475 },
  { slug: "costadacaparica", nombre: "Costa da Caparica (PT)", lat: 38.647, lon: -9.237 },
  { slug: "troia", nombre: "Tróia (PT)", lat: 38.491, lon: -8.893 },
  { slug: "sines", nombre: "Sines (PT)", lat: 37.956, lon: -8.865 },
  { slug: "milfontes", nombre: "Vila Nova de Milfontes (PT)", lat: 37.726, lon: -8.783 },
  { slug: "sagres", nombre: "Sagres (PT)", lat: 37.008, lon: -8.946 },
  { slug: "lagos", nombre: "Lagos (PT)", lat: 37.102, lon: -8.674 },
  { slug: "faro", nombre: "Faro/Olhão (PT)", lat: 37.019, lon: -7.930 },

  // --- Ampliación C. Valenciana + Baleares (2026-09-09) con webcam pública
  // verificada de Turisme Comunitat Valenciana / SOCIB — ver
  // functions/webcam/[slug].js. calpe, denia, peniscola, gandia y valencia
  // ya existían más arriba, solo se les añade webcam. ---
  { slug: "alicante", nombre: "Alicante (Puerto)", lat: 38.345, lon: -0.481 },
  { slug: "altea", nombre: "Altea", lat: 38.599, lon: -0.051 },
  { slug: "benidorm", nombre: "Benidorm (Levante)", lat: 38.541, lon: -0.131 },
  { slug: "guardamardelsegura", nombre: "Guardamar del Segura", lat: 38.087, lon: -0.653 },
  { slug: "vilajoiosa", nombre: "La Vila Joiosa", lat: 38.505, lon: -0.234 },
  { slug: "orihuelacosta", nombre: "Orihuela Costa", lat: 37.870, lon: -0.767 },
  { slug: "pilardelahoradada", nombre: "Pilar de la Horadada", lat: 37.860, lon: -0.787 },
  { slug: "santapola", nombre: "Santa Pola", lat: 38.192, lon: -0.564 },
  { slug: "javea", nombre: "Xàbia/Jávea", lat: 38.789, lon: 0.167 },
  { slug: "alcossebre", nombre: "Alcossebre", lat: 40.219, lon: 0.239 },
  { slug: "benicassim", nombre: "Benicàssim", lat: 40.050, lon: 0.064 },
  { slug: "burriana", nombre: "Burriana", lat: 39.889, lon: -0.081 },
  { slug: "castellon", nombre: "Castelló (Grau)", lat: 39.986, lon: -0.036 },
  { slug: "xilxes", nombre: "Xilxes", lat: 39.762, lon: -0.213 },
  { slug: "oropesa", nombre: "Oropesa del Mar", lat: 40.088, lon: 0.132 },
  { slug: "torreblanca", nombre: "Torreblanca", lat: 40.213, lon: 0.203 },
  { slug: "vinaros", nombre: "Vinaròs", lat: 40.465, lon: 0.474 },
  { slug: "alboraya", nombre: "Alboraia (La Patacona)", lat: 39.494, lon: -0.336 },
  { slug: "canetdeberenguer", nombre: "Canet d'en Berenguer", lat: 39.677, lon: -0.219 },
  { slug: "cullera", nombre: "Cullera", lat: 39.160, lon: -0.252 },
  { slug: "pobladefarnals", nombre: "La Pobla de Farnals", lat: 39.556, lon: -0.296 },
  { slug: "oliva", nombre: "Oliva", lat: 38.920, lon: -0.114 },
  { slug: "piles", nombre: "Piles", lat: 38.965, lon: -0.130 },
  { slug: "calamillor", nombre: "Cala Millor (Mallorca)", lat: 39.593, lon: 3.383 },
  { slug: "sonbou", nombre: "Son Bou (Menorca)", lat: 39.917, lon: 4.083 },
  { slug: "muro", nombre: "Platja de Muro (Mallorca)", lat: 39.762, lon: 3.108 },
];

// Todos los spots publicados: los de España más los de las regiones nuevas
// que estén en REGIONES_ACTIVAS (functions/_lib/regiones-activas.js; hoy,
// ninguna). Es lo que leen /spots, el sitemap, /registrar-presion y los
// scripts. /prevision NO lo usa entero: pide región a región.
export const SPOTS = [...SPOTS_ES, ...spotsRegionesActivas()];
// Spots que cubre la instantánea de MET Norway (scripts/fuentes/instantanea-met.mjs).
const SLUGS_ES = new Set(SPOTS_ES.map((s) => s.slug));

// Bloques de 3h que queremos mostrar, igual que el formato anterior
// (Todosurf), para no tener que tocar el resto de la app.
const HORAS_BLOQUE = { 0: "12am", 3: "3am", 6: "6am", 9: "9am", 12: "12pm", 15: "3pm", 18: "6pm", 21: "9pm" };

const RUMBOS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
function rumboDesdeGrados(grados) {
  const idx = Math.round((((grados % 360) + 360) % 360) / 22.5) % 16;
  return RUMBOS[idx];
}

function horaLocalDesdeISO(iso) {
  // Open-Meteo, con timezone=<zona del spot>, devuelve "YYYY-MM-DDTHH:00" ya
  // en hora local (sin sufijo Z) — leemos la hora directamente del texto,
  // sin conversiones de zona horaria propias.
  return parseInt(iso.slice(11, 13), 10);
}

// Bug real encontrado 2026-09-12 (el usuario vio nubosidad 100% cuando en
// realidad no pasaba del 20%): calcularMarea/calcularPresion comparaban
// `new Date().toISOString()` (UTC) contra el array `horas`, que viene
// etiquetado en hora LOCAL (por el `timezone=` de la petición) — con CEST
// (verano) eso desplazaba el "ahora" 2h hacia atrás, cogiendo el dato de una
// hora que no era la real. Mismo fallo corregido a la vez en index.html y
// diario.html (sus propias copias de este mismo cálculo de "ahora").
// 2026-10-09: la zona es la del spot (regiones.js), no siempre Madrid.
// Memo por zona y minuto (2026-11-21): se llama dentro de bucles
// (findIndex por hora y spot) y cada llamada es un Intl.formatToParts;
// ~3.500 por petición se comían decenas de ms de CPU.
const memoHoraActual = new Map();
function horaActualISO(zona = ZONA_POR_DEFECTO) {
  const minuto = Math.floor(Date.now() / 60000);
  const m = memoHoraActual.get(zona);
  if (m && m.minuto === minuto) return m.valor;
  const valor = horaLocalISO(zona, new Date());
  memoHoraActual.set(zona, { minuto, valor });
  return valor;
}

// Coeficiente de marea: mareas vivas (coeficiente alto) cerca de luna
// nueva/llena, mareas muertas (coeficiente bajo) cerca de los cuartos —
// aproximación astronómica por fase lunar, escala 20-120 como las
// tablas de mareas habituales en España/Francia. No es un dato oficial
// de un servicio hidrográfico (eso requeriría análisis armónico real
// por puerto, con datos que no tenemos).
//
// RETRASO_MAREA_DIAS (calibrado 2026-09-13, ver CALIBRACION.jsonl):
// la marea real no responde al instante a la luna nueva/llena — hay un
// desfase físico real ("retraso de la marea"/"establecimiento de
// puerto", por fricción y propagación de la onda de marea) de varios
// días según el puerto. Comparado contra datos reales de
// tides4fishing.com para Armintza (Vizcaya, costa cantábrica) del 5 al
// 10 de septiembre de 2026, la fórmula sin retraso salía sistemáticamente
// ~2 días adelantada (ej. 7 sept: fórmula 92, real 66 — pero el real del
// 9 sept es 92, justo el mismo valor 2 días después). Con 2 días de
// retraso, la fórmula coincide con el real dentro de 0-3 puntos en 5 de
// los 6 días comparados. Verificado SOLO para esta zona — se usa como
// mejor valor disponible en el resto de costas hasta que el robot de
// datos calibre otras zonas del mismo modo (ver ROBOT_REGLAS.md,
// "Calibración del retraso de marea por zona").
const RETRASO_MAREA_DIAS = 2;
const SINODICO_DIAS = 29.530588853;
const JD_LUNA_NUEVA_REF = 2451550.1; // 2000-01-06 18:14 UTC, luna nueva de referencia (J2000)
function coeficienteMarea(fecha) {
  const jd = fecha.getTime() / 86400000 + 2440587.5 - RETRASO_MAREA_DIAS;
  const edadDias = (((jd - JD_LUNA_NUEVA_REF) % SINODICO_DIAS) + SINODICO_DIAS) % SINODICO_DIAS;
  const fase = edadDias / SINODICO_DIAS; // 0 = nueva, 0.5 = llena
  const factorVivas = Math.abs(Math.cos(2 * Math.PI * fase)); // 1 en nueva/llena, 0 en cuartos
  return Math.round(45 + 75 * factorVivas); // ~45 (muertas) a 120 (vivas)
}

// Coeficiente REAL por spot (2026-09-13, sustituye a coeficienteMarea()
// como fuente principal): el usuario verificó que el índice de arriba
// (y el que publican tides4fishing/Puertos del Estado) es un ÚNICO
// número compartido para todo el país — no varía de un puerto a otro
// (comprobado en vivo: Armintza, Vigo, Cádiz, Valencia, Las Palmas y
// Peniche dan exactamente la misma secuencia esos días), así que no
// aporta nada específico de cada spot. Esto calcula uno propio,
// distinto por spot de verdad: el rango de marea (altura pleamar menos
// bajamar) que Open-Meteo modela para ESE punto concreto cada día,
// normalizado contra el rango mínimo y máximo del propio spot en una
// ventana que cubre un ciclo vivas-muertas completo (~14.77 días). Sigue
// sin ser el dato oficial de un servicio hidrográfico (eso exigiría un
// mareógrafo real en ese puerto), pero sí refleja la amplitud de marea
// real de cada punto, cosa que el índice nacional no hace.
//
// TERCER bug real del mismo día: primero (7 variables, ventana ancha) →
// 503 por pasarse del presupuesto del Worker; separado en una petición
// aparte ligera (1 variable) → seguía dando "error 1102" (límite de
// recursos) de forma INTERMITENTE con los 95 spots a la vez. Se movió el
// cálculo entero a `functions/registrar-presion.js` (misma rutina
// programada que ya guarda la presión histórica, cada hora) — calcula
// esto UNA vez para todos los spots y lo guarda en
// `coeficiente_marea_actual`; `/prevision` ahora solo hace una lectura
// ligera de esa tabla (`coeficienteMareaCache()` más abajo) en vez de
// pedir la ventana ancha en cada petición de cada usuario. Si la tabla
// no tiene fila para un spot (cron no ha corrido aún, o le tocó un
// fallo puntual — la ventana ancha sigue siendo pesada de calcular, solo
// que ahora una vez por hora en vez de en cada visita), calcularMarea()
// cae de vuelta a coeficienteMarea() como respaldo.
// Bug real encontrado y corregido el 2026-09-13, comparando un mes
// completo de Armintza contra tides4fishing.com (el usuario pegó la
// tabla real de septiembre 2026): el coeficiente por spot salía
// sistemáticamente 10-28 puntos por encima del real, TODOS los días, no
// solo el 7 de septiembre que ya se sabía que iba a diferir a propósito.
// Causa: Open-Meteo devuelve el array horario completo para toda la
// ventana pedida (`forecast_days=16`), pero el horizonte real de
// previsión de `sea_level_height_msl` es bastante más corto — a partir
// de ~9 días vista, el día solo trae 1-2 horas válidas (el resto
// `null`), aunque formalmente "el día está en la ventana". Ese día con
// datos parciales daba un rango de marea (max-min) falsamente pequeño
// (verificado: 0.23m en vez de los ~2-3m reales de ese día, con solo 2
// de las 24 horas) y, al entrar igual en el cálculo de rangoMin de toda
// la ventana, desplazaba al alza el coeficiente de TODOS los demás días
// — confirmado también en Bakio, mismo patrón exacto, así que afecta a
// los 95 spots en cada pasada del cron horario, no es cosa de un punto
// suelto. Corregido exigiendo un mínimo de horas válidas por día antes
// de dejarlo entrar en la normalización (mismo principio de "nunca
// inventar un dato" ya aplicado en el resto del proyecto: un día sin
// datos suficientes se descarta, nunca se usa a medias).
const HORAS_MINIMAS_POR_DIA = 20;

export function coeficientePorSpot(horas, alturas, zona = ZONA_POR_DEFECTO) {
  // Índice propio de "ahora" dentro de esta ventana (que es distinta de
  // la ventana corta que usa calcularMarea() para todo lo demás), no se
  // reutiliza el idxAhora de fuera.
  let idxAhora = horas.findIndex((h) => h.slice(0, 13) === horaActualISO(zona));
  if (idxAhora === -1) idxAhora = 0;

  const rangosPorDia = {};
  horas.forEach((h, i) => {
    const v = alturas[i];
    if (v === null || v === undefined) return;
    const dia = h.slice(0, 10);
    if (!rangosPorDia[dia]) rangosPorDia[dia] = { min: v, max: v, horas: 1 };
    else {
      rangosPorDia[dia].min = Math.min(rangosPorDia[dia].min, v);
      rangosPorDia[dia].max = Math.max(rangosPorDia[dia].max, v);
      rangosPorDia[dia].horas++;
    }
  });
  const dias = Object.keys(rangosPorDia).filter((d) => rangosPorDia[d].horas >= HORAS_MINIMAS_POR_DIA);
  if (dias.length < 10) return null; // ventana demasiado corta para normalizar de verdad

  const rangos = dias.map((d) => rangosPorDia[d].max - rangosPorDia[d].min);
  const rangoMin = Math.min(...rangos);
  const rangoMax = Math.max(...rangos);
  if (rangoMax - rangoMin < 0.01) return null; // sin variación real que normalizar

  const diaHoy = horas[idxAhora]?.slice(0, 10);
  const datosHoy = rangosPorDia[diaHoy];
  if (!datosHoy || datosHoy.horas < HORAS_MINIMAS_POR_DIA) return null; // hoy mismo sin datos suficientes — mejor "sin dato" que uno calculado con 1-2 horas
  const rangoHoy = datosHoy.max - datosHoy.min;

  const factor = Math.max(0, Math.min(1, (rangoHoy - rangoMin) / (rangoMax - rangoMin)));
  return Math.round(20 + 100 * factor); // 20 (muertas de este spot) a 120 (vivas de este spot)
}

// Encuentra pleamares/bajamares reales a partir de la curva horaria de
// altura de marea (máximos/mínimos locales) y devuelve el estado actual
// (altura + si sube o baja) más las próximas 2 mareas.
//
// `alturas` (sea_level_height_msl de Open-Meteo) es una anomalía
// respecto al nivel medio del mar, no la altura de marea de una tabla
// náutica normal — puede salir negativa (ej. "-2.3m"), que para
// cualquiera que no sea oceanógrafo es un número sin sentido. Se
// re-referencia contra el mínimo de la propia ventana de datos, para
// mostrar "cuánta agua hay por encima de la bajamar más cercana"
// (siempre ≥ 0, con la forma de una tabla de mareas normal). Corrección
// real hecha 2026-09-12 tras el aviso del usuario. Aproximación honesta:
// no es el cero hidrográfico oficial de un puerto (eso exigiría datos
// batimétricos reales que no tenemos), solo un número intuitivo — la
// detección de pleamar/bajamar y la tendencia no cambian, un
// desplazamiento constante no mueve los máximos/mínimos relativos.
// Referencia de Puertos del Estado (2026-11-21): con un mareógrafo REDMAR a
// menos de 60 km (marea-referencia.js), las alturas van sobre el CERO DE LA
// TABLA del puerto (como las tablas de marea oficiales): la serie del modelo
// se centra en su media y se sube al nivel medio del puerto. Sin mareógrafo
// cerca, como antes: sobre la bajamar más baja de la ventana.
export function calcularMarea(horas, alturas, coeficienteCacheado, zona = ZONA_POR_DEFECTO, referencia = null) {
  if (!horas.length || !alturas.length) return null;

  const validas = alturas.filter((v) => v !== null && v !== undefined);
  const desplazamiento = desplazamientoReferencia(alturas, referencia);
  const minVentana = desplazamiento != null ? -desplazamiento : validas.length ? Math.min(...validas) : 0;

  const eventosCrudos = [];
  for (let i = 1; i < alturas.length - 1; i++) {
    const [prev, cur, next] = [alturas[i - 1], alturas[i], alturas[i + 1]];
    if (cur === null || prev === null || next === null) continue;
    // Hora y altura al minuto con la parábola de los tres puntos
    // (marea-extremo.js, 2026-11-20): antes salía siempre a la hora en punto.
    const v = vertice(prev, cur, next);
    const hora = v ? sumarMinutos(horas[i], v.desfaseMin) : horas[i];
    const altura = (v ? v.altura : cur) - minVentana;
    if (cur >= prev && cur >= next) eventosCrudos.push({ tipo: "pleamar", hora, altura });
    else if (cur <= prev && cur <= next) eventosCrudos.push({ tipo: "bajamar", hora, altura });
  }
  // Bug real encontrado por el robot de experiencia de usuario
  // (2026-09-15): en spots de marea casi nula (Mediterráneo bajo —
  // Peñíscola, Gandía, Torreblanca, Vinaròs, Piles, Cala Millor,
  // Son Bou, Muro...) el ruido del propio modelo (unos pocos cm) genera
  // pleamares/bajamares falsos muy seguidos entre sí: dos pleamares
  // seguidas, o una pleamar y una bajamar casi a la misma altura con 1h
  // de diferencia — contradictorio para cualquiera que lo mire. Se
  // descarta un evento cuando su altura difiere del evento anterior en
  // menos que este umbral (ruido del modelo, no una marea real de
  // verdad), quedándose con el más extremo de los dos.
  const UMBRAL_RUIDO_MAREA_M = 0.12;
  const eventos = [];
  for (const e of eventosCrudos) {
    const anterior = eventos[eventos.length - 1];
    if (anterior && Math.abs(e.altura - anterior.altura) < UMBRAL_RUIDO_MAREA_M) {
      const esMasExtremo =
        (e.tipo === "pleamar" && e.altura > anterior.altura) || (e.tipo === "bajamar" && e.altura < anterior.altura);
      if (esMasExtremo) eventos[eventos.length - 1] = e;
      continue;
    }
    eventos.push(e);
  }

  const ahoraISO = horaActualISO(zona);
  let idxAhora = horas.findIndex((h) => h.slice(0, 13) === ahoraISO);
  if (idxAhora === -1) idxAhora = 0;
  const hoyISO = ahoraISO.slice(0, 10);

  // Bug real encontrado por el robot de experiencia de usuario (2026-09-17):
  // en spots de marea casi nula (ver UMBRAL_RUIDO_MAREA_M arriba), el único
  // evento que sobrevive al filtro de ruido puede caer al día siguiente (más
  // de ~24h vista) — sin marcarlo, el panel solo mostraba la hora ("16:00")
  // y se podía leer como si ya hubiera pasado. `manana` deja que el
  // frontend lo aclare.
  const proximas = eventos
    .filter((e) => e.hora > horas[idxAhora])
    .slice(0, 2)
    // La bajamar interpolada puede quedar unos milímetros bajo el mínimo
    // horario de la ventana: nunca negativa (ni -0).
    .map((e) => ({ ...e, manana: e.hora.slice(0, 10) !== hoyISO, hora: e.hora.slice(11, 16), altura: desplazamiento != null ? +e.altura.toFixed(2) : +Math.max(0, e.altura).toFixed(2) }));

  // Todas las pleamares y bajamares de hoy y mañana (2026-12-02, buenas
  // prácticas de SEO de comun: las tablas de mareas que salen arriba en
  // Google dan el día entero, no solo la próxima; /mareas/<spot> promete
  // «hoy y mañana» en el título). Solo la página pública lo usa; la app
  // sigue con `proximas`. La ventana es de 2 días (forecast_days=2).
  const mananaISO = horas.map((h) => h.slice(0, 10)).find((d) => d > hoyISO);
  const hoyManana = eventos
    .filter((e) => e.hora.slice(0, 10) === hoyISO || e.hora.slice(0, 10) === mananaISO)
    .map((e) => ({ tipo: e.tipo, hora: e.hora.slice(11, 16), altura: desplazamiento != null ? +e.altura.toFixed(2) : +Math.max(0, e.altura).toFixed(2), manana: e.hora.slice(0, 10) !== hoyISO }));

  const actualRaw = alturas[idxAhora];
  const siguienteRaw = alturas[idxAhora + 1];
  const tendencia = actualRaw === null || siguienteRaw === null ? null : siguienteRaw > actualRaw ? "subiendo" : "bajando";

  return {
    altura: actualRaw === null ? null : +(actualRaw - minVentana).toFixed(2),
    tendencia,
    proximas,
    hoyManana,
    coeficiente: coeficienteCacheado ?? coeficienteMarea(new Date()),
    // true = el propio del spot (rango de su marea frente a sus últimos ~15
    // días); false = respaldo por la fase de la luna (2026-11-22, Mikel: que no
    // se confunda con el nacional de las tablas, que es otro).
    coeficienteSpot: coeficienteCacheado != null,
    ...(desplazamiento != null
      ? { referencia: { puerto: referencia.puerto, km: referencia.km, cero: referencia.cero, fuente: FUENTE_REFERENCIA.nombre, url: FUENTE_REFERENCIA.url } }
      : {}),
  };
}

// Presión atmosférica: no es una marea (sin máximos/mínimos que buscar),
// así que comparamos el valor actual contra el de ~3h antes para ver si
// sube o baja. A diferencia de la fase lunar, la tendencia de presión sí
// tiene respaldo real en pesca — una bajada suele venir antes de un
// cambio de tiempo y coincide con más actividad alimenticia; lo marcamos
// como orientativo, nunca como una certeza.
//
// valorHistorico3h (Fase 4, 2026-09-12): preferimos una lectura REAL de
// hace ~3h (tabla presion_historico, ver historicoPresionPorSpot) sobre
// comparar dentro del mismo forecast — el "hace 3h" de un forecast es un
// valor modelado, no lo que Open-Meteo midió de verdad en su momento. Si
// todavía no hay historia suficiente (recién desplegado, o el cron
// llevaba poco corriendo), se cae de vuelta a la comparación dentro del
// forecast — mejor que no dar tendencia ninguna.
function calcularPresion(horas, presiones, valorHistorico3h, zona = ZONA_POR_DEFECTO) {
  if (!horas.length || !presiones.length) return null;
  const ahoraISO = horaActualISO(zona);
  let idxAhora = horas.findIndex((h) => h.slice(0, 13) === ahoraISO);
  if (idxAhora === -1) idxAhora = 0;

  const actual = presiones[idxAhora];
  if (actual === null || actual === undefined) return null;

  let antes = valorHistorico3h;
  if (antes === null || antes === undefined) {
    const idxAntes = Math.max(0, idxAhora - 3);
    antes = presiones[idxAntes];
  }
  let tendencia = null;
  if (antes !== null && antes !== undefined) {
    const delta = actual - antes;
    tendencia = delta <= -1 ? "bajando" : delta >= 1 ? "subiendo" : "estable";
  }

  return { valor: Math.round(actual), tendencia };
}

// Una lectura real por spot de hace ~3h, de presion_historico (Fase 4).
// Una sola consulta batched para TODOS los spots (nunca una por spot —
// Cloudflare Pages corta en ~50 subrequests, ver previsionTodosSpots).
// Ventana de 1h centrada en "hace 3h" porque el cron corre cada hora, así
// que cualquier fila ahí dentro sirve como aproximación razonable. Si
// falla o no hay filas (tabla vacía al principio), devuelve {} — cada
// spot cae de vuelta a la comparación dentro del forecast.
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../assets/js/supabase-publica.js";
import { fetchConTiempo, TIEMPO } from "./_lib/fetch-con-tiempo.js";
async function historicoPresionPorSpot() {
  try {
    const desde = new Date(Date.now() - 3.5 * 3600 * 1000).toISOString();
    const hasta = new Date(Date.now() - 2.5 * 3600 * 1000).toISOString();
    const url = `${SUPABASE_URL}/rest/v1/presion_historico?select=spot_slug,valor_hpa&medido_en=gte.${desde}&medido_en=lte.${hasta}&order=medido_en.desc`;
    const resp = await fetchConTiempo(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
    if (!resp.ok) return {};
    const filas = await resp.json();
    const mapa = {};
    for (const f of filas) if (!(f.spot_slug in mapa)) mapa[f.spot_slug] = f.valor_hpa;
    return mapa;
  } catch (e) {
    return {};
  }
}

// Lectura ligera de coeficiente_marea_actual (ver el comentario largo de
// coeficientePorSpot más arriba) — una sola consulta para TODOS los
// spots, calculado aparte por functions/registrar-presion.js cada hora.
// Si falla o no hay filas todavía, devuelve {} y cada spot cae de vuelta
// a coeficienteMarea() en calcularMarea().
async function coeficienteMareaCache() {
  try {
    const url = `${SUPABASE_URL}/rest/v1/coeficiente_marea_actual?select=spot_slug,valor`;
    const resp = await fetchConTiempo(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
    if (!resp.ok) return {};
    const filas = await resp.json();
    const mapa = {};
    for (const f of filas) mapa[f.spot_slug] = f.valor;
    return mapa;
  } catch (e) {
    return {};
  }
}

// Turbidez relativa por spot (ver supabase/migrations/20260914100000_
// turbidez_historico.sql para el razonamiento completo) — nunca se compara
// un spot contra otro, solo contra su propia historia (ventana de 90
// días), porque el ángulo/distancia de cada cámara hace que un valor
// absoluto no signifique lo mismo de un spot a otro. Con menos de
// TURBIDEZ_MIN_LECTURAS días de historia todavía, el spot no entra en el
// resultado -> el cliente lo muestra como "S/D" en vez de clasificar con
// poca base. Más saturación de color en el agua = menos turbia (agua
// turbia tiende a un tono desaturado/pardusco); percentil de la lectura de
// hoy dentro de su propio histórico decide el tercio (no turbia / turbia /
// muy turbia).
export const TURBIDEZ_MIN_LECTURAS = 14;
// PostgREST devuelve como mucho 1000 filas por petición. Con ~39 cámaras al
// día, 90 días son ~3500 filas: hasta el 2026-12-02 solo llegaban las 1000
// más antiguas y la "lectura de hoy" se quedó congelada en la del 2026-10-12
// (la tabla sí se llenaba a diario). Ahora se pide por páginas.
const TURBIDEZ_FILAS_PAGINA = 1000;
const TURBIDEZ_MAX_PAGINAS = 8;

// Clasificación pura (test/turbidez-visibilidad.test.js): filas de
// turbidez_historico ordenadas por fecha ascendente -> { slug: { etiqueta,
// actualizado, lecturas, percentil } }. percentil (0-1) = parte de los días
// del propio spot con el agua igual o más turbia que la última lectura (1 =
// la más clara de sus 90 días).
export function clasificarTurbidez(filas, minLecturas = TURBIDEZ_MIN_LECTURAS) {
  const porSpot = {};
  for (const f of filas || []) if (Number.isFinite(f?.saturacion_media)) (porSpot[f.spot_slug] ||= []).push(f);
  const resultado = {};
  for (const [slug, lista] of Object.entries(porSpot)) {
    if (lista.length < minLecturas) continue;
    lista.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const ultima = lista[lista.length - 1];
    const valores = lista.map((f) => f.saturacion_media);
    const posicion = valores.filter((v) => v <= ultima.saturacion_media).length / valores.length;
    const etiqueta = posicion >= 0.66 ? "no turbia" : posicion >= 0.33 ? "turbia" : "muy turbia";
    resultado[slug] = { etiqueta, actualizado: ultima.fecha, lecturas: lista.length, percentil: Math.round(posicion * 100) / 100 };
  }
  return resultado;
}

async function datosTurbidezPorSpot() {
  try {
    const desde = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const filas = [];
    for (let pagina = 0; pagina < TURBIDEZ_MAX_PAGINAS; pagina++) {
      const url = `${SUPABASE_URL}/rest/v1/turbidez_historico?select=spot_slug,fecha,saturacion_media&fecha=gte.${desde}&order=fecha.asc,spot_slug.asc&limit=${TURBIDEZ_FILAS_PAGINA}&offset=${pagina * TURBIDEZ_FILAS_PAGINA}`;
      const resp = await fetchConTiempo(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
      if (!resp.ok) return filas.length ? clasificarTurbidez(filas) : {};
      const lote = await resp.json();
      filas.push(...lote);
      if (lote.length < TURBIDEZ_FILAS_PAGINA) break;
    }
    return clasificarTurbidez(filas);
  } catch (e) {
    return {};
  }
}

// Estado "sin señal" por webcam (ver supabase/migrations/
// 20260918120000_camara_estado.sql para el razonamiento completo). A
// diferencia de datosTurbidezPorSpot(), aquí no hay histórico que
// resumir — solo se lee el estado actual, una fila por cámara, calculado
// aparte por scripts/camaras/comprobar-camaras.mjs cada 30 min.
async function datosCamarasPorSpot() {
  try {
    const url = `${SUPABASE_URL}/rest/v1/camara_estado?select=spot_slug,sin_senal,motivo,ultima_senal_en,comprobado_en,hash_desde`;
    const resp = await fetchConTiempo(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
    if (!resp.ok) return {};
    const filas = await resp.json();
    const resultado = {};
    for (const f of filas) {
      // congeladaDesde: desde cuándo el fotograma es idéntico (hash_desde). La
      // app lo usa para retirar una cámara congelada más de 24 h, que con
      // ultimaSenalEn no se retiraba nunca (ver camaraRetirada en index.html).
      resultado[f.spot_slug] = { sinSenal: f.sin_senal, motivo: f.motivo, ultimaSenalEn: f.ultima_senal_en, comprobadoEn: f.comprobado_en, congeladaDesde: f.hash_desde };
    }
    return resultado;
  } catch (e) {
    return {};
  }
}

// Lecturas de oleaje por cámara de las últimas VIGENCIA_LECTURA_HORAS
// (las escribe espuma-camaras.yml en oleaje_camara_lecturas, migración
// 20261008180000). Devuelve { lecturas, medidas } (filasLecturas() en
// _lib/oleaje-camaras.js): `lecturas` = la última que sustituye al modelo
// por cámara; `medidas` = la última medida "ok" aunque no sustituya (para la
// referencia "la cámara apunta a ~X m"). Sin tabla o sin lecturas: vacío y
// la app sigue con modelo × coeficiente, como antes.
async function datosOleajeCamaras() {
  try {
    const desde = new Date(Date.now() - VIGENCIA_LECTURA_HORAS * 3600e3).toISOString();
    const url =
      `${SUPABASE_URL}/rest/v1/oleaje_camara_lecturas?select=camara,fecha,estado,encuadre,espuma,estimacion_camara_m,rango_min_m,rango_max_m,error_rel,modelo_camara_m,mar_abierto_m,sustituye_modelo` +
      `&estado=eq.ok&fecha=gte.${encodeURIComponent(desde)}&order=fecha.desc&limit=600`;
    const resp = await fetchConTiempo(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
    if (!resp.ok) return { lecturas: {}, medidas: {} };
    const r = filasLecturas(await resp.json());
    return { ...r, lecturas: lecturasContraOrilla(COEF_COSTA, r.lecturas) };
  } catch {
    return { lecturas: {}, medidas: {} };
  }
}

// Precipitación/presión real de estaciones de monte de Euskalmet, para
// los 6 ríos vascos que no tienen caudal real (URA/Diputación de Bizkaia
// bloquean el acceso automático a su catálogo, ver assets/datos/rios.json —
// esos 6 se quedan con "caudal: null" a propósito). Pedido explícito del
// usuario 2026-09-14, credenciales resueltas 2026-09-18.
//
// La llamada real a la API de Euskalmet (JWT RS256 + lecturas por
// estación) vive en functions/actualizar-euskalmet-rios.js, corrida una
// vez al día por .github/workflows/euskalmet-rios.yml (decisión explícita
// del usuario: "con dar la medida una vez al día es más que suficiente").
// Aquí solo se lee el resultado ya guardado — mismo patrón que
// datosTurbidezPorSpot()/datosCamarasPorSpot(), nunca se llama a Euskalmet
// en cada visita a /prevision.
async function datosMonteRios() {
  try {
    const url = `${SUPABASE_URL}/rest/v1/euskalmet_rios?select=rio,punto,precipitacion_mm,estacion_precip_nombre,presion_hpa,estacion_presion_nombre,temperatura_c,humedad_pct,viento_vel_kmh,viento_dir_grados,actualizado_en`;
    const resp = await fetchConTiempo(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
    if (!resp.ok) return {};
    const filas = await resp.json();
    const resultado = {};
    for (const f of filas) {
      (resultado[f.rio] ||= {})[f.punto] = {
        precipitacionMm: f.precipitacion_mm,
        estacionPrecip: f.estacion_precip_nombre,
        presionHpa: f.presion_hpa,
        estacionPresion: f.estacion_presion_nombre,
        temperaturaC: f.temperatura_c,
        humedadPct: f.humedad_pct,
        vientoVelKmh: f.viento_vel_kmh,
        vientoDirGrados: f.viento_dir_grados,
        actualizado: f.actualizado_en,
      };
    }
    return resultado;
  } catch (e) {
    return {};
  }
}

async function fetchJSON(url) {
  const resp = await fetchConTiempo(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" } }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} (${url})`);
  return resp.json();
}

// Cloudflare Pages Functions corta la invocación con "Too many subrequests"
// a partir de 50 fetches. Todos los spots van en UNA consulta por zona horaria
// con las listas de lat/lon separadas por comas: fuentes.js las resuelve con
// las instantáneas del bucket (MET Norway, Copernicus), pocas lecturas.
//
// Sin corrección de oleaje en Gipuzkoa (2026-12-14): el ×1,38 de la boya
// Pasaia II se calibró contra el oleaje de Open-Meteo, que ya no se usa.
// Copernicus IBI no tiene ese sesgo (MAE en Pasaia II 0,20 m frente a 0,53,
// datos-robots/fuentes/COMPARATIVA.md), así que la ola del modelo va tal cual.

// Una consulta por zona horaria (la respuesta etiqueta TODAS sus horas con
// una sola zona): una para la Península, otra para Canarias (Atlantic/Canary)
// y otra para Portugal (Europe/Lisbon). Devuelve la lista en el orden de `spots`.
export async function pedirPorZona(spots, api, resto, opciones) {
  const grupos = agruparPorZona(spots);
  const respuestas = await Promise.all(grupos.map((g) => pedirDatosMeteo(
    api,
    `latitude=${g.items.map((s) => s.lat).join(",")}&longitude=${g.items.map((s) => s.lon).join(",")}&${paramZona(g.zona)}&${resto}`,
    opciones
  )));
  const salida = new Array(spots.length);
  grupos.forEach((g, k) => {
    // Con más de una localización la respuesta es un array (uno por
    // coordenada, mismo orden que se pidió) en vez de un único objeto.
    const r = respuestas[k];
    const lista = Array.isArray(r) ? r : g.items.length === 1 ? [r] : null;
    if (!lista) throw new Error(r?.reason || "la fuente no devolvió una lista");
    g.indices.forEach((idx, j) => { salida[idx] = lista[j]; });
  });
  return salida;
}

// Variables de mar. En NZ sin sea_level_height_msl: la marea
// sale de LINZ (functions/_lib/nz/prevision-nz.js).
const VARIABLES_MARINE = "wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_peak_period,sea_surface_temperature,ocean_current_velocity,ocean_current_direction";

async function previsionTodosSpots(spots, env = {}, { conMarea = true } = {}) {
  const [marinos, vientos, historicoPresion, coeficientes] = await Promise.all([
    // Copernicus Marine (functions/_lib/fuentes.js). Los errores van al JSON
    // público de cada spot.
    pedirPorZona(
      spots,
      "marine",
      `forecast_days=2&hourly=${VARIABLES_MARINE}${conMarea ? ",sea_level_height_msl" : ""}`,
      { env }
    ),
    // Atmósfera de MET Norway (fuentes.js); encima, el viento de la
    // instantánea de MET hora a hora (viento-metno.js, 2026-12-01).
    pedirPorZona(
      spots,
      "forecast",
      "forecast_days=2&hourly=windspeed_10m,winddirection_10m,precipitation,cloudcover,pressure_msl&windspeed_unit=kmh",
      { env }
    ),
    historicoPresionPorSpot(),
    conMarea ? coeficienteMareaCache() : Promise.resolve({}),
  ]);
  // Solo España y Portugal: la instantánea de MET no tiene los spots de NZ.
  const { vientos: vientosMet, aviso: avisoViento } = await aplicarVientoMet(spots, vientos, { env, cubiertos: SLUGS_ES });
  const usaMet = vientosMet.some((v) => v?.hourly?.fuente_viento?.includes("metno"));
  const fuentes = [...new Set([...fuentesUsadas(marinos), ...fuentesUsadas(vientos), ...(usaMet ? ["metno"] : [])])];
  return spots.map((spot, i) => {
    const r = procesarSpot(spot, marinos[i], vientosMet[i], historicoPresion, coeficientes);
    if (fuentes.length) r.fuente = `${fuentes.join(" + ")} — cálculo propio`;
    if (avisoViento && SLUGS_ES.has(spot.slug)) r.avisoViento = `${avisoViento}: viento de la previsión general de MET Norway`;
    return { ...r, fuentesDatos: fuentes };
  });
}

export function procesarSpot(spot, marino, viento, historicoPresion, coeficientes) {
  // Zona del spot (regiones.js): la misma con la que se pidió la serie.
  const zona = zonaDeSpot(spot);
  const tempAguaPorHoraISO = Object.fromEntries(
    (marino.hourly?.time || []).map((t, i) => [t, marino.hourly.sea_surface_temperature?.[i] ?? null])
  );
  const corrientePorHoraISO = Object.fromEntries(
    (marino.hourly?.time || []).map((t, i) => [
      t,
      {
        velocidad: marino.hourly.ocean_current_velocity?.[i] ?? null,
        dirGrados: marino.hourly.ocean_current_direction?.[i] ?? null,
      },
    ])
  );
  const marea = calcularMarea(
    marino.hourly?.time || [],
    marino.hourly?.sea_level_height_msl || [],
    coeficientes?.[spot.slug],
    zona,
    // Solo España: Portugal usa el cero de sus propias tablas (Instituto
    // Hidrográfico), no el de los puertos españoles.
    SPOTS_PORTUGAL.has(spot.slug) ? null : referenciaMarea(spot.lat, spot.lon)
  );
  const presion = calcularPresion(viento.hourly?.time || [], viento.hourly?.pressure_msl || [], historicoPresion?.[spot.slug], zona);
  const precipNubesPorHoraISO = Object.fromEntries(
    (viento.hourly?.time || []).map((t, i) => [
      t,
      { precipitacion: viento.hourly.precipitation?.[i] ?? null, nubosidad: viento.hourly.cloudcover?.[i] ?? null },
    ])
  );

  const horasOla = marino.hourly?.time || [];
  const horasViento = viento.hourly?.time || [];
  // Módulo del viento (2027-01-01, functions/_lib/algoritmo/viento.js):
  // solo España y Portugal (donde están las boyas que lo miden). Sin
  // viento-datos.js, el viento de MET tal cual.
  const selViento = SLUGS_ES.has(spot.slug) ? vientoDeSpot(VIENTO_DATOS, spot, BOYAS) : null;
  const vientoPorHoraISO = Object.fromEntries(
    horasViento.map((t, i) => {
      const bruto = viento.hourly.windspeed_10m[i], dirGrados = viento.hourly.winddirection_10m[i];
      return [t, { viento: corregirKmh(bruto, dirGrados, VIENTO_DATOS, selViento), vientoModelo: bruto, dirGrados, fuente: viento.hourly.fuente_viento?.[i] || "metno" }];
    })
  );

  // Empieza en la hora de "ahora", no en el índice 0 — horasOla es la
  // ventana corta de siempre (forecast_days=2), pero calcular esto
  // explícitamente es más robusto que asumir que el índice 0 es "ahora".
  let idxAhoraOla = horasOla.findIndex((h) => h.slice(0, 13) === horaActualISO(zona));
  if (idxAhoraOla === -1) idxAhoraOla = 0;

  const bloques = [];
  // Cociente del periodo de la boya más cercana (mar-de-fondo.js).
  const factoresFondo = factoresPeriodo(PERIODO_BOYAS, spot.lat, spot.lon);
  // Modelo físico de la ola que rompe (2027-01-01, ola-rompiente.js): en los
  // spots sin cámara ni abrigo estático, y en los de cámara donde gana en el
  // benchmark fuera de muestra (aprender-ola-rompiente.yml).
  const fisica = fisicaDelSpot(OLA_ROMPIENTE, spot.slug, { camara: FUENTE_POR_SPOT[spot.slug]?.propia ? FUENTE_POR_SPOT[spot.slug].camara : null });
  for (let i = idxAhoraOla; i < horasOla.length && bloques.length < 8; i++) {
    const h = horaLocalDesdeISO(horasOla[i]);
    if (!(h in HORAS_BLOQUE)) continue;

    // Altura del modelo = MAR ABIERTO (la celda del modelo está a varios km
    // de la costa), tal cual (sin factor desde el 2026-12-14, ver arriba).
    const alturaOla = marino.hourly.wave_height[i];
    const periodoOla = marino.hourly.wave_period[i];
    const dirOlaGrados = marino.hourly.wave_direction[i];
    if (alturaOla === null || alturaOla === undefined) continue;

    const v = vientoPorHoraISO[horasOla[i]];
    const pn = precipNubesPorHoraISO[horasOla[i]];
    const tempAgua = tempAguaPorHoraISO[horasOla[i]];
    const c = corrientePorHoraISO[horasOla[i]];

    // El modelo da un único valor de altura (Hs total: mar de fondo + mar
    // de viento juntos); mostramos un rango pequeño en torno a él (±10%)
    // para mantener el mismo formato que antes en el panel ("0.3–0.5m") en
    // vez de un número seco. `altura` es lo que se espera EN EL SPOT: en los
    // spots abrigados (oleaje-costero.js) es la estimación en la playa, y
    // `alturaMarAbierto` es siempre el valor de mar abierto del modelo.
    const olaEstatica = oleajeCostero(spot.slug, alturaOla, dirOlaGrados);
    // Ola EN LA ORILLA aprendida de las cámaras (2026-11-19, coef-costa.js):
    // spots con cámara propia o vecina de la misma costa. El resto, como
    // antes (mar abierto, o abrigo estático en bahías y puertos).
    const orillaCam = coefOrillaSpot(COEF_COSTA, spot.slug, alturaOla, periodoOla, dirOlaGrados);
    // Guarda de calibración (2026-12-19, coef-costa.js): con un mar para el
    // que la cámara tiene pocas etiquetas, su coeficiente NO se usa (se queda
    // el camino de los spots sin cámara) y el bloque lo dice (orillaFiable).
    const fueraCalibracion = orillaCam?.fiable === false;
    const orilla = fueraCalibracion ? null : orillaCam;
    // Techo (2026-12-23, coef-costa.js techoOrillaSpot): fuera de calibración,
    // la orilla no pasa de mar abierto × el coeficiente de mar MEDIANO de la
    // cámara (Bakio 20/12: ~2,7 m en vez de los 7,5 m de fuera). Sigue siendo
    // orillaFiable false: el índice de mar usa el mar abierto, y la regla de
    // vecinos y la corrección por cámara no lo tocan. Si el abrigo estático
    // ya da menos, se queda el abrigo. Donostia (y Pasaia), sin techo.
    const techo = fueraCalibracion ? techoOrillaSpot(COEF_COSTA, spot.slug, dirOlaGrados) : null;
    const coefTecho = techo !== null && !(Number.isFinite(olaEstatica.coefAbrigo) && olaEstatica.coefAbrigo <= techo) ? techo : null;
    // Lo que preveíamos frente a lo que pasó (sesgo-plazo.js): corrección
    // aprendida por cámara y plazo; 1 mientras no haya datos suficientes.
    const plazoH = (Date.parse(`${horasOla[i].slice(0, 16)}:00Z`) - Date.parse(`${horaActualISO(zona).slice(0, 13)}:00:00Z`)) / 3600e3;
    const fis = fisica ? olaFisicaBloque(fisica, { hs: alturaOla, periodo: periodoOla, dir: dirOlaGrados }, plazoH) : null;
    const fPlazo = orilla && !fis ? factorPlazo(SESGO_PLAZO, spot.slug, plazoH) : 1;
    const ola = fis
      ? { altura: rangoAltura(fis.altura), alturaMarAbierto: olaEstatica.alturaMarAbierto, coefAbrigo: olaEstatica.coefAbrigo }
      : orilla
      ? { altura: rangoAltura(alturaOla * orilla.coef * fPlazo), alturaMarAbierto: olaEstatica.alturaMarAbierto, coefAbrigo: olaEstatica.coefAbrigo }
      : coefTecho !== null
        ? { altura: rangoAltura(alturaOla * coefTecho), alturaMarAbierto: olaEstatica.alturaMarAbierto, coefAbrigo: olaEstatica.coefAbrigo }
        : olaEstatica;
    // Mar de fondo en la orilla (mar-de-fondo.js): mismo coeficiente de
    // orilla (o techo, o abrigo) que la ola del spot.
    // Periodo de PICO calibrado con las boyas (periodo-boyas-datos.js).
    const hsFondo = marino.hourly.swell_wave_height?.[i];
    const fondo = marDeFondo(
      Number.isFinite(hsFondo) ? hsFondo : null,
      periodoFondoPico(marino.hourly.swell_wave_peak_period?.[i], marino.hourly.swell_wave_period?.[i], factoresFondo),
      fis ? fis.coef : orilla ? orilla.coef : coefTecho ?? olaEstatica.coefAbrigo
    );

    bloques.push({
      hora: HORAS_BLOQUE[h],
      // Hora local del bloque (la usa la corrección por cámara para saber
      // a cuántas horas está de la lectura).
      horaISO: horasOla[i],
      altura: ola.altura,
      alturaMarAbierto: ola.alturaMarAbierto,
      coefAbrigo: ola.coefAbrigo,
      coefCosta: fis ? fis.coef : orilla ? orilla.coef : null,
      ...(fis ? { fuenteOrilla: "fisica", orillaBanda: [fis.min, fis.max], fiabilidad: fis.fiabilidad, ...(fisica.estimacion ? { orillaEstimada: true } : {}) } : {}),
      ...(fueraCalibracion && !fis ? { orillaFiable: false, motivoOrilla: "fuera_de_calibracion", ...(coefTecho !== null ? { orillaTecho: true, coefTecho } : {}) } : {}),
      factorPlazo: fPlazo,
      marDeFondo: fondo,
      periodo: periodoOla === null ? null : Math.round(periodoOla),
      dirOla: dirOlaGrados === null ? null : `${rumboDesdeGrados(dirOlaGrados)} ${Math.round(dirOlaGrados)}°`,
      viento: v ? Math.round(v.viento) : null,
      dirViento: v ? rumboDesdeGrados(v.dirGrados) : null,
      // Corregido con las boyas: lo del modelo y la fiabilidad medida (% de
      // horas con error ≤ 2 m/s fuera de muestra, datos-robots/viento/).
      ...(selViento && v && Number.isFinite(v.viento) ? { vientoModelo: Math.round(v.vientoModelo), fiabilidadViento: selViento.fiabilidad, ...(selViento.boya ? { vientoBoya: selViento.boya } : {}) } : {}),
      // De dónde sale el viento de este bloque: "metno" (viento-metno.js).
      fuenteViento: v && Number.isFinite(v.viento) ? v.fuente : null,
      tempAgua: tempAgua === null || tempAgua === undefined ? null : +tempAgua.toFixed(1),
      precipitacion: pn?.precipitacion ?? null,
      nubosidad: pn?.nubosidad ?? null,
      corriente: c?.velocidad ?? null,
      dirCorriente: c?.dirGrados !== null && c?.dirGrados !== undefined ? rumboDesdeGrados(c.dirGrados) : null,
    });
  }

  return {
    slug: spot.slug,
    nombre: spot.nombre,
    lat: spot.lat,
    lon: spot.lon,
    // Zona horaria de las horas de este spot (bloques, mareas): la app la usa
    // para su "ahora" (index.html, zonaSpot).
    zona,
    fuente: "MET Norway + Copernicus Marine — cálculo propio, no Todosurf",
    actualizado: new Date().toISOString(),
    marea,
    presion,
    // Fuente del viento de los bloques: "metno" (viento-metno.js).
    fuenteViento: resumenFuenteViento(bloques, viento.hourly?.fuente_viento?.[0] || "metno"),
    // Mar abierto / zona abrigada y dónde cae la celda del modelo.
    zonaOleaje: { ...zonaOleaje(spot, marino.latitude, marino.longitude), orilla: tablaOrillaSpot(COEF_COSTA, spot.slug), orillaTipica: COEF_COSTA?.globalTamanos || null, ...(fisica ? { orillaFisica: { tramo: fisica.par.clave, estimacion: fisica.estimacion } } : {}), periodoFondo: factoresPeriodo(PERIODO_BOYAS, spot.lat, spot.lon), sesgoPlazo: PLAZOS_APP.map(([a]) => factorPlazo(SESGO_PLAZO, spot.slug, a)) },
    bloques,
  };
}

// Boyas reales de Puertos del Estado (medidas por satélite/radio, no un
// modelo). Verificadas una a una el 2026-09-09 contra
// https://poem.puertos.es/portus/StationData?code=<codigo> antes de
// incluirlas — se descartaron 1560 (Melilla) y 2620 (Valencia) por no traer
// datos en las últimas 30h, y 2542 (Mar de Alborán) por estar retirada
// oficialmente desde 2006. Fuente de la lista de códigos: tablas oficiales
// REDCOS (bancodatos.puertos.es/BD/informes/INT_1.pdf) y REDEXT
// (.../INT_2.pdf).
export const BOYAS = [
  // REDCOS (costeras, <100m de profundidad)
  { codigo: 1117, nombre: "Gijón", lat: 43.62, lon: -5.66, copernicus: "Gijon-coast-buoy" },
  { codigo: 1101, nombre: "Pasaia II", lat: 43.36, lon: -1.89, copernicus: "PasaiaII-coast-buoy" },
  { codigo: 1103, nombre: "AP Bilbao", lat: 43.40, lon: -3.13, copernicus: "Bilbao-coast-buoy" },
  { codigo: 1239, nombre: "Langosteira (A Coruña)", lat: 43.35, lon: -8.56, copernicus: "6201070" },
  { codigo: 1414, nombre: "Las Palmas Este", lat: 28.05, lon: -15.39, copernicus: "LasPalmas-coast-buoy" },
  { codigo: 1421, nombre: "Sta. Cruz de Tenerife", lat: 28.46, lon: -16.23, copernicus: "Tenerife-coast-buoy" },
  { codigo: 1500, nombre: "Tarifa", lat: 36.00, lon: -5.59, copernicus: "Tarifa-coast-buoy" },
  { codigo: 1504, nombre: "Algeciras-Pta. Carnero", lat: 36.07, lon: -5.42, copernicus: "6101404" },
  { codigo: 1512, nombre: "Ceuta", lat: 35.90, lon: -5.33, copernicus: "Ceuta-coast-buoy" },
  { codigo: 1514, nombre: "Málaga", lat: 36.69, lon: -4.42, copernicus: "Malaga-coast-buoy" },
  { codigo: 1712, nombre: "Tarragona", lat: 41.07, lon: 1.19, copernicus: "Tarragona-coast-buoy" },
  { codigo: 1731, nombre: "Barcelona II", lat: 41.32, lon: 2.20, copernicus: "Barcelona-coast-buoy" },

  // REDEXT (exteriores, >200m de profundidad). Coordenadas aproximadas de
  // la zona/cabo homónimo — el PDF oficial trae el fondeo exacto pero no
  // se extrajo en esta pasada; el código de boya (lo único que importa
  // para pedir datos reales a la API) sí está verificado uno a uno.
  { codigo: 2136, nombre: "Bilbao-Vizcaya", lat: 43.64, lon: -3.04, copernicus: "6200024" },
  { codigo: 2242, nombre: "Cabo Peñas", lat: 43.72, lon: -6.16, copernicus: "6200025" },
  { codigo: 2244, nombre: "Estaca de Bares", lat: 43.79, lon: -7.69, copernicus: "6200082" },
  { codigo: 2246, nombre: "Villano-Sisargas", lat: 43.16, lon: -9.21, copernicus: "6200083" },
  { codigo: 2248, nombre: "Cabo Silleiro", lat: 42.11, lon: -8.90, copernicus: "6200084" },
  { codigo: 2342, nombre: "Golfo de Cádiz", lat: 36.48, lon: -7.00, copernicus: "6200085" },
  { codigo: 2442, nombre: "Gran Canaria", lat: 28.00, lon: -15.60, copernicus: "1300130" },
  { codigo: 2446, nombre: "Tenerife Sur", lat: 28.00, lon: -16.60, copernicus: "1300131" },
  { codigo: 2548, nombre: "Cabo de Gata", lat: 36.72, lon: -2.19, copernicus: "6100198" },
  { codigo: 2610, nombre: "Cabo de Palos", lat: 37.63, lon: -0.70, copernicus: "6100417" },
  { codigo: 2720, nombre: "Tarragona (exterior)", lat: 40.68, lon: 1.47, copernicus: "6100280" },
  { codigo: 2798, nombre: "Cabo de Begur", lat: 41.95, lon: 3.23, copernicus: "6100196" },
  { codigo: 2820, nombre: "Dragonera (Mallorca)", lat: 39.58, lon: 2.32, copernicus: "6100430" },
  { codigo: 2838, nombre: "Mahón (Menorca)", lat: 39.87, lon: 4.29, copernicus: "6100197" },
];

// Desde 2026-10-08 las boyas del mapa NO se piden a Puertos del Estado:
// sus condiciones no permiten el uso comercial sin autorización escrita
// (pendiente). Son las MISMAS boyas, redistribuidas por Copernicus Marine
// In Situ (licencia comercial con atribución, DOI 10.48670/moi-00043): el
// workflow boyas-copernicus.yml deja cada 2 h la instantánea
// "boyas/copernicus.json" en el bucket público fuentes-gratuitas
// (scripts/oleaje-camaras/boyas-copernicus.py), y aquí solo se lee. Copernicus
// publica con 1-3 h de retraso: el tooltip enseña la hora de la medida.
export const ATRIBUCION_BOYAS = "Puertos del Estado vía E.U. Copernicus Marine Service (In Situ TAC, doi:10.48670/moi-00043)";
export const BOYA_MAX_EDAD_HORAS = 6;

export function boyaDesdeCopernicus(boya, inst, ahora = Date.now()) {
  const b = inst?.[boya.copernicus];
  const u = b?.ultima;
  if (!u || !Number.isFinite(u.hs)) throw new Error("boya sin datos recientes en Copernicus");
  if (ahora - Date.parse(u.hora) > BOYA_MAX_EDAD_HORAS * 3600e3) throw new Error(`boya sin datos de las últimas ${BOYA_MAX_EDAD_HORAS} h`);
  return {
    ...boya,
    actualizado: u.hora,
    alturaSignificativa: u.hs,
    periodoPico: Number.isFinite(u.tp) ? u.tp : null,
    dirOla: Number.isFinite(u.dir) ? `${rumboDesdeGrados(u.dir)} ${Math.round(u.dir)}°` : null,
    tempAgua: Number.isFinite(u.temp) ? u.temp : null,
    fuente: ATRIBUCION_BOYAS,
  };
}

async function datosBoyasCopernicus(env) {
  const inst = await leerInstantanea("boyas/copernicus.json", { env });
  if (!inst) throw new Error("instantánea de boyas de Copernicus aún no publicada");
  return inst;
}

// Boya real de Nazaré costeira (Instituto Hidrográfico de Portugal, red
// MONICAN) — único punto de Portugal con dato de boya real y en vivo que
// encontramos: no hay equivalente público a poem.puertos.es para toda la
// red portuguesa (Leixões/Sines/Faro exigen login en su geoportal). Este
// endpoint no está documentado como API pública, pero es de un organismo
// público, sin autenticación, y se comprobó a mano el 2026-09-09 que
// devuelve datos reales y actuales (la boya "oceânica" hermana, en cambio,
// solo devuelve NaN — parece averiada, así que no se usa). Parámetros
// (id_est, id_eqp, dbn) sacados del <option> del propio selector de la
// página https://monican.hidrografico.pt/boias.nazare — puede romperse si
// el Instituto Hidrográfico cambia el visor.
async function fetchJSONPost(url, body) {
  const resp = await fetchConTiempo(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
      Referer: "https://monican.hidrografico.pt/boias.nazare",
      "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)",
    },
    body,
  }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} (${url})`);
  return resp.json();
}

// ZONA HORARIA DE SDATA (comprobado en real el 2026-10-09 a las 20:45 UTC): el
// visor devuelve las horas en la zona de `dtz`, sin sufijo. Con
// dtz=Europe/Lisbon la última era "2026-10-09 21:00" (hora de Lisboa, = 20:00
// UTC); con dtz=UTC, "20:00"; con dtz=Europe/Madrid, "22:00" (mismo dato,
// misma temperatura). La web dice que tablas y gráficos van en UTC, pero eso
// es con el dtz que pone ella. Hasta este día se pedía Europe/Lisbon y se
// pasaba la hora sin zona al navegador, que la leía en la suya: en España,
// una hora antes de la real. Ahora se pide en UTC y se devuelve con "Z".
export const CONSULTA_NAZARE = "id_est=2&id_eqp=2&gmt=GMT&dtz=UTC&dbn=monican&per=1";

// "2026-10-09 20:00" (UTC, por dtz=UTC) -> "2026-10-09T20:00:00Z", o null.
export function sdataAUtcISO(sdata) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(String(sdata || ""));
  return m ? `${m[1]}T${m[2]}:${m[3]}:00Z` : null;
}

// Las cuatro series del visor -> boya del mapa (misma forma que las de
// Copernicus). Misma edad máxima que ellas: una lectura vieja no se enseña.
export function boyaDesdeNazare(alturas, periodos, direcciones, temps, ahora = Date.now()) {
  const ultimoValido = (serie, campo) => {
    for (let i = (serie || []).length - 1; i >= 0; i--) {
      // El visor de Nazaré manda los números como string en el JSON — de
      // ahí el Number() antes de comprobar si es válido (si no, un "1.99"
      // pasaba el filtro pero luego rompía el .toFixed() del cliente, que
      // sí espera number).
      const n = Number(serie[i][campo]);
      const hora = sdataAUtcISO(serie[i].SDATA);
      if (Number.isFinite(n) && hora) return { valor: n, hora };
    }
    return null;
  };

  const hs = ultimoValido(alturas, "HS");
  const tp = ultimoValido(periodos, "TP");
  const dir = ultimoValido(direcciones, "THTP");
  const temp = ultimoValido(temps, "TEMP");
  if (!hs) throw new Error("boya de Nazaré sin datos recientes");
  if (ahora - Date.parse(hs.hora) > BOYA_MAX_EDAD_HORAS * 3600e3) throw new Error(`boya de Nazaré sin datos de las últimas ${BOYA_MAX_EDAD_HORAS} h`);
  // Periodo, dirección o temperatura de más de 1 h antes o después que la
  // altura: no se mezclan en la misma lectura.
  const misma = (x) => (x && Math.abs(Date.parse(x.hora) - Date.parse(hs.hora)) <= 3600e3 ? x.valor : null);

  return {
    codigo: "PT-nazare-costeira",
    nombre: "Nazaré (costeira, PT)",
    lat: 39.560,
    lon: -9.210,
    actualizado: hs.hora,
    alturaSignificativa: hs.valor,
    periodoPico: misma(tp),
    dirOla: misma(dir) !== null ? `${rumboDesdeGrados(dir.valor)} ${Math.round(dir.valor)}°` : null,
    tempAgua: misma(temp),
  };
}

async function datosBoyaNazare() {
  const ahora = new Date();
  // dtime en UTC, como dtz.
  const dtime = `${ahora.toISOString().slice(0, 10)} ${String(ahora.getUTCHours()).padStart(2, "0")}:${String(ahora.getUTCMinutes()).padStart(2, "0")}`;
  const url = "https://monican.hidrografico.pt/json/boia.graph.php";
  const cuerpo = (par) => `${CONSULTA_NAZARE}&par=${par}&dtime=${encodeURIComponent(dtime)}`;

  const [alturas, periodos, direcciones, temps] = await Promise.all([
    fetchJSONPost(url, cuerpo(1)),
    fetchJSONPost(url, cuerpo(2)),
    fetchJSONPost(url, cuerpo(3)),
    fetchJSONPost(url, cuerpo(4)),
  ]);
  return boyaDesdeNazare(alturas, periodos, direcciones, temps, ahora.getTime());
}

// Luna: movida a functions/luna.js (endpoint propio /luna?lat=&lon=) — su
// posición depende de dónde esté centrado el mapa en cada momento, así que
// el navegador la pide aparte en vez de venir fija dentro de /prevision.

// ---------------------------------------------------------------------------
// Caudal real de ríos — a diferencia del caso vasco (URA/Bizkaia, bloqueado
// y ~5 meses de retraso, ver assets/datos/rios.json), estas 4 fuentes SÍ dan
// datos de hoy sin login. Cada una se verificó a mano con una petición real
// el 2026-09-09 antes de escribir el parser. Devuelven un objeto
// { <slugRio>: { caudal, actualizado, estacion } } que el cliente cruza con
// sus propios puntos de río por nombre.
// ---------------------------------------------------------------------------

// Confederación Hidrográfica del Cantábrico — Sella, Besaya, Pas, Asón, Eo.
// Devuelve una tabla HTML (sin API JSON pública), hay que extraer filas.
async function datosCaudalCantabrico() {
  const resp = await fetchConTiempo("https://visor.saichcantabrico.es/wp-admin/admin-ajax.php", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" },
    body: "action=tabla_caudal",
  }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return parsearCaudalCantabrico(await resp.text());
}

// Una fila por bloque (cortando en cada `data-codigo=`) y regex simples
// dentro de cada bloque: un regex único sobre toda la tabla cruzaba de fila
// cuando una tenía los umbrales en "-" (ROBOT.md 2026-10-08: `sella` daba el
// caudal del Piloña y `ason` salía null).
// Cada río se busca por el CÓDIGO de su estación (`data-codigo`) y, si
// faltara, por río + nombre de estación (igual o que empiece por él). El
// 2026-12 el SAIH renombró «Arriondas» a «Arriondas - Sella» (y «Arriondas -
// Piloña») y `sella` salía null cada día en el vigía de frescura; los códigos
// no cambiaron. `estacion` sigue siendo el nombre corto de siempre.
export const CAUDAL_CANTABRICO_ESTACIONES = [
  { slugRio: "sella", codigo: "1292", rio: "Sella", estacion: "Arriondas" },
  { slugRio: "besaya", codigo: "1237", rio: "Besaya", estacion: "Puente de Torres" },
  { slugRio: "pas", codigo: "1215", rio: "Pas", estacion: "Puente Viesgo" },
  { slugRio: "ason", codigo: "1201", rio: "Asón", estacion: "Ramales de la Victoria" },
  { slugRio: "eo", codigo: "1426", rio: "Eo", estacion: "A Pontenova" },
];
export function parsearCaudalCantabrico(html) {
  const filas = String(html || "").split(/(?=<tr[^>]*data-codigo=")/).slice(1).map((b) => {
    const codigo = b.match(/data-codigo="([^"]*)"/)?.[1] || null;
    const textos = [...b.matchAll(/<span class="_texto">([^<]+)<\/span>/g)].map((m) => m[1].trim());
    const caudal = b.match(/title="Caudal río[^"]*"><span class="[a-z]*">([0-9.]+)<\/span>/);
    const umbrales = [...b.matchAll(/&nbsp;<span>([^<]*)<\/span>/g)].map((m) => (/^\d+(\.\d+)?$/.test(m[1].trim()) ? parseFloat(m[1]) : null));
    const act = b.match(/class="td-actualizacion">([^<]+)</);
    return {
      codigo, rio: textos[1], estacion: textos[2], caudal: caudal ? parseFloat(caudal[1]) : null,
      umbralBajo: umbrales[0] ?? null, umbralAlto: umbrales[2] ?? null,
      actualizado: act && /\d/.test(act[1]) ? act[1].trim() : null,
    };
  });

  const resultado = {};
  for (const e of CAUDAL_CANTABRICO_ESTACIONES) {
    const nombre = (x) => x === e.estacion || String(x || "").startsWith(`${e.estacion} -`);
    const f = filas.find((x) => x.codigo === e.codigo && x.caudal != null)
      || filas.find((x) => x.rio === e.rio && nombre(x.estacion) && x.caudal != null);
    resultado[e.slugRio] = f
      ? { caudal: f.caudal, actualizado: f.actualizado, estacion: e.estacion, umbralBajo: f.umbralBajo, umbralAlto: f.umbralAlto }
      : null;
  }
  return resultado;
}

// Confederación Hidrográfica del Júcar — Júcar, Turia, Mijares. Página con
// un array JS embebido (`let aforos = [...]`), sin API JSON aparte.
async function datosCaudalJucar() {
  const resp = await fetchConTiempo("https://saih.chj.es/mapa-aforos", {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" },
  }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return parsearCaudalJucar(await resp.text());
}

// Desde el 2026-12-02 saih.chj.es contesta a cualquier petición automática
// con la página «Request Rejected» de su cortafuegos (200 y 247 bytes; visto
// en prevision-precalculada.yml y a mano el 2026-12-14): no es un cambio de
// formato de la página.
// No se intenta saltar (ni disfrazarse de navegador): sin dato del Júcar,
// Turia y Mijares, con el motivo claro para el vigía de frescura
// (CAUDALES_SIN_SERVICIO en scripts/vigia/frescura-campos.mjs).
export function parsearCaudalJucar(html) {
  html = String(html || "");
  if (/<title>\s*Request Rejected\s*<\/title>/i.test(html)) {
    throw new Error("saih.chj.es rechaza las peticiones automáticas (cortafuegos: «Request Rejected»)");
  }
  const inicio = html.indexOf("let aforos = [") + "let aforos = ".length;
  const fin = html.indexOf("];", inicio) + 1;
  if (inicio < "let aforos = ".length || fin < 1) throw new Error("no se encontró el array de aforos");
  const aforos = JSON.parse(html.slice(inicio, fin));

  const buscar = (nombre) => {
    const f = aforos.find((a) => a.fldTNombre === nombre);
    return f
      ? {
          caudal: +Number(f.lastValue).toFixed(2), actualizado: f.lastValueFecha, estacion: f.fldTNombre,
          umbralBajo: f.fldFUmbralBajo ?? null, umbralAlto: f.fldFUmbralAlto ?? null,
        }
      : null;
  };
  return {
    jucar: buscar("EA 89 HUERTO MULET"),
    turia: buscar("EA 25 AGUAS POTABLES"),
    mijares: buscar("EA 5 LA PRESA DE VILA-REAL"),
  };
}

// Confederación Hidrográfica del Segura — Segura (cerca de Guardamar).
async function datosCaudalSegura() {
  const resp = await fetchConTiempo("https://saihweb.chsegura.es/apps/iVisor/obtener_datos.php", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" },
    body: "action=consultar_cauces_topo",
  }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const puntos = await resp.json();
  const p = puntos.find((x) => x.NombreCortoPM === "A.Rojales");
  if (!p) throw new Error("estación A.Rojales no encontrada");
  return { segura: { caudal: parseFloat(p.UltimoDatoCaudal.replace(",", ".")), actualizado: null, estacion: "Rojales" } };
}

// Augas de Galicia (vía MeteoGalicia) — río Lagares, Ría de Vigo.
async function datosCaudalGalicia() {
  const resp = await fetchConTiempo("https://servizos.meteogalicia.gal/mgafos/estacions/listUltimosDatos.action?idEstacion=140123", {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" },
  }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const html = await resp.text();
  const m = html.match(/Caudal medio da auga[\s\S]{0,120}?<td>([0-9,]+)&nbsp;\s*m3\/s/);
  if (!m) throw new Error("no se encontró el dato de caudal");
  return { lagares: { caudal: parseFloat(m[1].replace(",", ".")), actualizado: null, estacion: "Lagares (Vigo)" } };
}

// Agència Catalana de l'Aigua (ACA), vía el portal de dades obertes de la
// Generalitat (Socrata/SODA, sin login) — ríos Tordera (Blanes) y Muga
// (Roses). A diferencia de las fuentes de arriba (hora a hora), este
// dataset ("Nivell d'aforament de rius de les conques internes de
// Catalunya", id 2bwe-vgpr) se actualiza una vez al día — verificado con
// peticiones reales el 2026-10-12 y el 2026-10-22 (dato del mismo día en
// las dos estaciones). El Ebre (cerca de Cambrils) no es cuenca interna y
// no está en este dataset: sigue sin dato real. Licencia: "Llicència
// oberta d'ús d'informació - Catalunya" (reutilización y obras derivadas
// libres citando la fuente), sin restricción de uso comercial. No da
// umbrales oficiales, igual que Segura y Lagares.
export const CAUDAL_CATALUNYA_ESTACIONES = [
  { slugRio: "tordera", codiVariable: "4343824", estacion: "Fogars de la Selva (Can Simó)" },
  { slugRio: "muga", codiVariable: "4140493", estacion: "Castelló d'Empúries" },
];
async function datosCaudalCataluna() {
  const codigos = CAUDAL_CATALUNYA_ESTACIONES.map((e) => `'${e.codiVariable}'`).join(",");
  const params = new URLSearchParams({
    $where: `codi_variable in(${codigos})`,
    $order: "dia DESC",
    $limit: String(CAUDAL_CATALUNYA_ESTACIONES.length * 4),
  });
  const resp = await fetchConTiempo(`https://analisi.transparenciacatalunya.cat/resource/2bwe-vgpr.json?${params}`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" },
  }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return parsearCaudalCataluna(await resp.json());
}

// Filas del dataset (orden por día DESC, varias estaciones mezcladas): para
// cada estación, la fila más reciente con un caudal numérico.
export function parsearCaudalCataluna(filas) {
  const lista = Array.isArray(filas) ? filas : [];
  const resultado = {};
  for (const est of CAUDAL_CATALUNYA_ESTACIONES) {
    const f = lista
      .filter((x) => x && x.codi_variable === est.codiVariable && Number.isFinite(parseFloat(x.cabal_riu_m3_s)))
      .sort((a, b) => String(b.dia || "").localeCompare(String(a.dia || "")))[0];
    resultado[est.slugRio] = f
      ? { caudal: parseFloat(f.cabal_riu_m3_s), actualizado: f.dia ? String(f.dia).slice(0, 10) : null, estacion: est.estacion }
      : null;
  }
  return resultado;
}

// Ríos de cada cuenca. Si una cuenca falla, sus ríos salen `null` (la app no
// pinta caudal) y el motivo va en `errores.<cuenca>` (2026-12-14). Antes el
// `error` de una tapaba el de otra y sus ríos ni aparecían. El vigía de
// frescura (scripts/vigia/frescura-campos.mjs, CUENCAS_CAUDAL) usa la misma
// lista: test/vigia-frescura.test.js comprueba que coinciden.
export const CUENCAS_CAUDAL = {
  cantabrico: ["sella", "besaya", "pas", "ason", "eo"],
  jucar: ["jucar", "turia", "mijares"],
  segura: ["segura"],
  galicia: ["lagares"],
  catalunya: CAUDAL_CATALUNYA_ESTACIONES.map((e) => e.slugRio),
};

export function unirCaudales(porCuenca) {
  const out = {};
  const errores = {};
  for (const [cuenca, rios] of Object.entries(CUENCAS_CAUDAL)) {
    const r = porCuenca[cuenca];
    if (!r || r.error) {
      errores[cuenca] = String(r?.error || "sin respuesta").slice(0, 200);
      for (const rio of rios) out[rio] = null;
    } else {
      for (const rio of rios) out[rio] = r[rio] ?? null;
    }
  }
  if (Object.keys(errores).length) out.errores = errores;
  return out;
}

// Un segundo intento solo si se cortó la conexión («fetch failed»):
// MeteoGalicia corta a ratos y contesta a la siguiente (20/12 y 29/12/2026), y
// cada corte dejaba el Lagares sin caudal hasta la pasada siguiente. Un HTTP
// de error, un rechazo (Júcar) o un tiempo agotado no se repiten. Solo lo
// pide el robot (precalcular.mjs): en la Function hay una persona esperando.
export async function conReintentoDeRed(pedir, { reintentar = true, esperaMs = 2000 } = {}) {
  try {
    return await pedir();
  } catch (e) {
    if (!reintentar || !(e instanceof TypeError) || !/fetch failed/i.test(e.message)) throw e;
    await new Promise((ok) => setTimeout(ok, esperaMs));
    return pedir();
  }
}

export async function datosCaudalTodos(opciones = { reintentar: false }) {
  const fallo = (e) => ({ error: String(e) });
  const [cantabrico, jucar, segura, galicia, catalunya] = await Promise.all([
    conReintentoDeRed(datosCaudalCantabrico, opciones).catch(fallo),
    conReintentoDeRed(datosCaudalJucar, opciones).catch(fallo),
    conReintentoDeRed(datosCaudalSegura, opciones).catch(fallo),
    conReintentoDeRed(datosCaudalGalicia, opciones).catch(fallo),
    conReintentoDeRed(datosCaudalCataluna, opciones).catch(fallo),
  ]);
  return unirCaudales({ cantabrico, jucar, segura, galicia, catalunya });
}

// ---------------------------------------------------------------------------
// Estaciones meteorológicas reales (AEMET OpenData) — precipitación/presión
// medidas de verdad, no el modelo de Open-Meteo. Pedido explícito del
// usuario 2026-09-14 tras investigar el hueco de caudal real en los ríos
// vascos (ver assets/datos/rios.json): "Euskalmet para Euskadi, AEMET para el
// resto". Esta es la parte AEMET — cubre el resto de la costa española con
// estaciones ya existentes (aeropuertos/climatológicas), no la red densa de
// monte de Euskadi (eso depende de la key de Euskalmet, todavía pendiente,
// ver CLAUDE.md). Cada código (idema) y coordenada se verificó con una
// petición real el 2026-09-14 contra /opendata/api/observacion/convencional
// antes de escribirlos aquí — nombres reales de AEMET, no inventados.
export const ESTACIONES_AEMET = [
  { idema: "1082", nombre: "Bilbao Aeropuerto", lat: 43.297952, lon: -2.906304 },
  { idema: "1014A", nombre: "Donostia/San Sebastián Aeropuerto", lat: 43.357075, lon: -1.792116 },
  { idema: "1109X", nombre: "Santander Aeropuerto", lat: 43.428613, lon: -3.831385 },
  { idema: "1212E", nombre: "Asturias/Avilés Aeropuerto", lat: 43.566941, lon: -6.044173 },
  { idema: "1249X", nombre: "Oviedo", lat: 43.353333, lon: -5.873889 },
  { idema: "1387", nombre: "A Coruña", lat: 43.365969, lon: -8.421517 },
  { idema: "1428", nombre: "Santiago de Compostela/Lavacolla", lat: 42.888011, lon: -8.410515 },
  { idema: "1495", nombre: "Vigo/Peinador Aeropuerto", lat: 42.238616, lon: -8.623765 },
  { idema: "0076", nombre: "Barcelona Aeropuerto", lat: 41.292781, lon: 2.069995 },
  { idema: "0042Y", nombre: "Tarragona (Fac. Geografia)", lat: 41.123892, lon: 1.249167 },
  { idema: "8414A", nombre: "Valencia Aeropuerto", lat: 39.485015, lon: -0.474677 },
  { idema: "8019", nombre: "Alicante-Elche Aeropuerto", lat: 38.282778, lon: -0.570830 },
  { idema: "7012D", nombre: "Cartagena (Tentegorra)", lat: 37.604444, lon: -1.023333 },
  { idema: "7031X", nombre: "Murcia/San Javier Aeropuerto", lat: 37.778332, lon: -0.805916 },
  { idema: "6199X", nombre: "Vélez-Málaga", lat: 36.768611, lon: -4.093611 },
  { idema: "6268Y", nombre: "Motril (Puerto Náutico)", lat: 36.724011, lon: -3.529267 },
  { idema: "5960", nombre: "Jerez de la Frontera Aeropuerto", lat: 36.750495, lon: -6.055857 },
  { idema: "4642E", nombre: "Huelva (Ronda Este)", lat: 37.278412, lon: -6.911696 },
  { idema: "B228", nombre: "Palma de Mallorca (Portopí)", lat: 39.554258, lon: 2.625268 },
  { idema: "B954", nombre: "Ibiza (Es Codolà)", lat: 38.876385, lon: 1.384446 },
  { idema: "B893", nombre: "Menorca Aeropuerto", lat: 39.854726, lon: 4.215556 },
  { idema: "C649I", nombre: "Las Palmas (Gando)", lat: 27.917725, lon: -15.395303 },
  { idema: "C429I", nombre: "Tenerife Sur", lat: 28.046992, lon: -16.561158 },
  { idema: "C249I", nombre: "Fuerteventura Aeropuerto", lat: 28.444720, lon: -13.863055 },
  { idema: "C029O", nombre: "Lanzarote Aeropuerto", lat: 28.951943, lon: -13.600279 },
];

// Devuelve { <idema>: { prec, pres, presNmar, ta, tamin, tamax, hr, vv,
// vmax, dv, ts, actualizado } } solo para las estaciones de arriba — nunca
// las ~850 que trae "todas" de golpe (ver el incidente real de payload/CPU
// de Cloudflare Workers documentado en CLAUDE.md, mismo riesgo si esto se
// devolviera sin filtrar). Patrón de dos pasos propio de AEMET OpenData: la
// llamada inicial no trae los datos, solo una URL corta a la que hay que
// volver a pedir.
async function datosEstacionesAemet(apiKey) {
  if (!apiKey) throw new Error("falta AEMET_API_KEY");
  const meta = await fetchConTiempo("https://opendata.aemet.es/opendata/api/observacion/convencional/todas", {
    headers: { api_key: apiKey },
  }, TIEMPO.datos);
  if (!meta.ok) throw new Error(`HTTP ${meta.status} (metadatos)`);
  const { datos, estado, descripcion } = await meta.json();
  if (!datos) throw new Error(`sin URL de datos (estado ${estado}: ${descripcion})`);
  const resp = await fetchConTiempo(datos, {}, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} (datos)`);
  const lecturas = await resp.json();

  const idemasQueremos = new Set(ESTACIONES_AEMET.map((e) => e.idema));
  const resultado = {};
  for (const l of lecturas) {
    if (!idemasQueremos.has(l.idema)) continue;
    // "todas" trae más de una lectura por estación (horas distintas) —
    // nos quedamos con la más reciente por fecha (fint).
    if (resultado[l.idema] && resultado[l.idema].actualizado >= l.fint) continue;
    resultado[l.idema] = {
      prec: l.prec ?? null, pres: l.pres ?? null, presNmar: l.pres_nmar ?? null,
      ta: l.ta ?? null, tamin: l.tamin ?? null, tamax: l.tamax ?? null,
      hr: l.hr ?? null, vv: l.vv ?? null, vmax: l.vmax ?? null, dv: l.dv ?? null,
      ts: l.ts ?? null, actualizado: l.fint,
    };
  }
  return resultado;
}

// AEMET OpenData se cae a menudo con 503 (visto el 2026-10-03: "HTTP 503
// (metadatos)" y "(datos)" durante horas, y el usuario dejó de ver las
// estaciones). Como /prevision se cachea 30 min, un solo fallo dejaba la
// capa vacía todo ese rato. Ahora:
//   1. un reintento corto si falla;
//   2. cada lectura buena se guarda aparte en la Cache API 6 h, y si AEMET
//      no responde se sirven esas últimas lecturas reales (con su propia
//      hora en "actualizado", que el modal de cada estación ya enseña);
//   3. solo sin respaldo se devuelve { error }.
// Nunca se inventa una lectura: el respaldo son datos reales de AEMET, solo
// que de hace un rato.
const CLAVE_RESPALDO_ESTACIONES = "https://costaviva.org/__respaldo/estaciones-aemet";
export async function estacionesAemetConRespaldo(apiKey, { alFallar } = {}) {
  const cache = caches.default;
  let ultimoError = null;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const datos = await datosEstacionesAemet(apiKey);
      if (Object.keys(datos).length) {
        await cache.put(
          CLAVE_RESPALDO_ESTACIONES,
          new Response(JSON.stringify(datos), {
            headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" },
          })
        );
      }
      return datos;
    } catch (e) {
      ultimoError = e;
      await alFallar?.(e);
      if (intento === 0) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  const respaldo = await cache.match(CLAVE_RESPALDO_ESTACIONES);
  if (respaldo) {
    const datos = await respaldo.json();
    return { ...datos, _respaldo: `AEMET no responde (${String(ultimoError)}); últimas lecturas guardadas` };
  }
  return { error: String(ultimoError) };
}

// Las estaciones nunca retrasan la previsión entera (2027-01-01): con AEMET
// colgado (504 a los 30 s), los dos intentos de 20 s dejaban /prevision en
// 42 s, y las páginas públicas (que esperan 4-8 s) se quedaban sin olas,
// viento ni mareas. Se espera como mucho ESPERA_ESTACIONES_MS; la petición a
// AEMET sigue por detrás (waitUntil, con sus tiempos de siempre) y deja sus
// lecturas de respaldo para la siguiente visita. Tras un fallo se apunta una
// marca de 30 min: mientras dure, no se espera nada. Se borra en cuanto AEMET
// contesta. La marca guarda el motivo real (HTTP 401 = clave, tiempo agotado =
// AEMET colgado) y se apunta en cada intento: Cloudflare corta waitUntil a los
// 30 s, antes de que acabe el segundo (2027-01-02: solo se veía «falló hace
// menos de 30 min» y no se sabía de quién era el fallo).
export const ESPERA_ESTACIONES_MS = 6000;
const CLAVE_FALLO_ESTACIONES = "https://costaviva.org/__respaldo/estaciones-aemet-fallo";
export async function estacionesAemetSinBloquear(context, { esperaMs = ESPERA_ESTACIONES_MS } = {}) {
  const cache = caches.default;
  const marcarFallo = (motivo) => cache.put(CLAVE_FALLO_ESTACIONES, new Response(String(motivo).slice(0, 160), { headers: { "cache-control": "public, max-age=1800" } })).catch(() => {});
  const falloReciente = await cache.match(CLAVE_FALLO_ESTACIONES).catch(() => undefined);
  const trabajo = estacionesAemetConRespaldo(context.env.AEMET_API_KEY, { alFallar: marcarFallo })
    .catch((e) => ({ error: String(e) }))
    .then(async (r) => {
      if (!r.error && !r._respaldo) await cache.delete(CLAVE_FALLO_ESTACIONES).catch(() => {});
      return r;
    });
  context.waitUntil?.(trabajo);
  if (!falloReciente) {
    let t;
    const limite = new Promise((resolve) => { t = setTimeout(() => resolve(null), esperaMs); });
    const r = await Promise.race([trabajo, limite]);
    clearTimeout(t);
    if (r) return r;
    await marcarFallo(`sin respuesta en ${esperaMs} ms`);
  }
  const motivo = falloReciente ? `falló hace menos de 30 min: ${await falloReciente.text()}` : `sin respuesta en ${esperaMs} ms`;
  const respaldo = await cache.match(CLAVE_RESPALDO_ESTACIONES).catch(() => undefined);
  if (respaldo) return { ...(await respaldo.json()), _respaldo: `AEMET no responde (${motivo}); últimas lecturas guardadas` };
  return { error: `AEMET no responde (${motivo})` };
}

// Metadato de la imagen nacional de rayos de AEMET (ver /rayos-imagen) —
// solo la hora de la última actualización, para no repetir la llamada al
// timeline en el navegador.
async function metaRayos() {
  const resp = await fetchConTiempo("https://www.aemet.es/es/api-eltiempo/rayos/timeline", {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CostaVivaApp/0.1)" },
  }, TIEMPO.datos);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const datos = await resp.json();
  const bloques = datos?.ica_horario?.penbal?.variables?.rayos || [];
  if (!bloques.length) throw new Error("sin datos");
  return { actualizado: bloques[bloques.length - 1].fecha };
}

// /prevision?region=nz (fase 2 de NZ): solo los spots de NZ, con la marea de
// LINZ y el enlace a la normativa de su área. Sin boyas, ríos, estaciones
// ni turbidez (en NZ aún no hay fuentes con licencia). Cámaras: desde el
// 2026-10-11 manda el estado de salud de las de NZ (claves ext-nz-* de
// camara_estado, las comprueba camaras-salud.yml) para que el mapa pinte su
// punto verde/rojo con la misma regla que España (estadoCamaraSpot). Con
// ?lista=1, solo la lista de spots (el diario la usa para su desplegable),
// sin gastar Open-Meteo.
export function listaSpotsRegion(spots) {
  return spots.map((s) => ({
    slug: s.slug, nombre: s.nombre, lat: s.lat, lon: s.lon, pais: s.pais, region: s.region,
    zona: zonaDeSpot(s), zonaGeografica: s.zona, modalidades: s.modalidades,
  }));
}

// Solo las filas de cámaras de NZ (ext-nz-*): un usuario de NZ no recibe el
// estado de las de España.
export function camarasDeNZ(camaras) {
  return Object.fromEntries(Object.entries(camaras || {}).filter(([clave]) => clave.startsWith("ext-nz-")));
}

// Oleaje por cámara en NZ (2026-10-11, decisión de Mikel): la misma
// lectura de oleaje_camara_lecturas que en España (una sola petición más a
// Supabase: el total de subpeticiones de /prevision?region=nz sigue muy
// por debajo del límite de Cloudflare). Las cámaras de NZ empiezan "en
// calibración" (sustituye_modelo = false): hasta que pasan las barreras de
// camaraSustituyeModelo() solo dan `camaraReferencia` (dato secundario).
//
// Waikato Regional Council (KiWIS, 2026-11-09, permiso escrito CC BY 4.0 +
// email, ver functions/_lib/nz/kiwis-waikato.js): caudal de Waiwawa y Tairua
// (`caudales`, mismo formato que el de España para la capa de ríos) y nivel
// medido de los mareógrafos de Raglan, Whitianga y Kawhia (`nivelesMarea`, y
// `mareaMedida` en los spots a ≤ 20 km). Caché propia de 2 h por estación,
// aparte de la de 30 min de esta respuesta.
export async function previsionRegionNZ(spots, env, origen, ahora = Date.now(), cargarCamaras = datosCamarasPorSpot, cargarOleajeCamaras = datosOleajeCamaras, cargarWaikato = () => datosWaikato({ origen, ahora })) {
  const [resultados, linz, reservasDoc, camaras, lecturasOleaje, waikato] = await Promise.all([
    previsionTodosSpots(spots, env, { conMarea: false }).catch((e) =>
      spots.map((spot) => ({ slug: spot.slug, nombre: spot.nombre, lat: spot.lat, lon: spot.lon, error: String(e) }))
    ),
    cargarDatosLinz(env, origen, ahora),
    cargarReservasDoc(env, origen),
    cargarCamaras().catch(() => ({})),
    cargarOleajeCamaras().catch(() => ({ lecturas: {}, medidas: {} })),
    cargarWaikato().catch(() => ({ caudales: {}, nivelesMarea: {} })),
  ]);
  const porSlug = new Map(spots.map((s) => [s.slug, s]));
  const conMareaSinCamara = resultados.map((r) => completarSpotNZ(r, porSlug.get(r.slug), linz, ahora, reservasDoc));
  // Regla de vecinos (coherencia-vecinos.js): ningún spot muy por encima de
  // los de al lado; si pasa, se recorta y queda en avisosVecinos.
  const revisadosNZ = revisarVecinos(aplicarReferenciasCamara(aplicarCamarasASpots(conMareaSinCamara, lecturasOleaje?.lecturas, ahora), lecturasOleaje?.medidas, ahora), OPCIONES_VECINOS);
  const conMarea = acotarMargenesSpots(revisadosNZ.spots)
    .map((r) => {
      const spot = porSlug.get(r.slug);
      const medida = spot ? mareografoDeSpot(spot, waikato?.nivelesMarea) : null;
      return medida ? { ...r, mareaMedida: medida } : r;
    });
  return {
    region: "nz",
    spots: conMarea,
    avisosVecinos: revisadosNZ.avisos,
    fuentesDatos: [...new Set(conMarea.flatMap((r) => r.fuentesDatos || []))],
    atribuciones: {
      marea: ATRIBUCION_LINZ, avisoMarea: AVISO_LINZ, mareaDisponible: Boolean(linz.catalogo && linz.anios.length), reservas: ATRIBUCION_DOC,
      waikato: ATRIBUCION_WAIKATO_DATOS,
    },
    boyas: [],
    camaras: camarasDeNZ(camaras),
    caudales: waikato?.caudales || {},
    nivelesMarea: waikato?.nivelesMarea || {},
  };
}

// /prevision?region=us (Florida, 2026-12-24, OCULTA): como NZ, con la marea
// de NOAA CO-OPS y, además, las especies de Florida con las normas de la FWC
// (`especies`, de datos/us/especies-us.json: la app las suma a las de
// especies.json solo en esta vista; especies.json, que es público, no las
// lleva). Sin boyas, ríos, cámaras ni turbidez en la fase 1.
export async function previsionRegionUS(spots, env, origen, ahora = Date.now()) {
  const [resultados, noaa, especies] = await Promise.all([
    previsionTodosSpots(spots, env, { conMarea: false }).catch((e) =>
      spots.map((spot) => ({ slug: spot.slug, nombre: spot.nombre, lat: spot.lat, lon: spot.lon, error: String(e) }))
    ),
    cargarDatosNoaa(env, origen, ahora),
    cargarEspeciesUS(env, origen),
  ]);
  const porSlug = new Map(spots.map((s) => [s.slug, s]));
  const conMarea = acotarMargenesSpots(resultados.map((r) => completarSpotUS(r, porSlug.get(r.slug), noaa, ahora)));
  return {
    region: "us",
    spots: conMarea,
    avisosVecinos: [],
    fuentesDatos: [...new Set(conMarea.flatMap((r) => r.fuentesDatos || []))],
    atribuciones: { marea: ATRIBUCION_NOAA, avisoMarea: AVISO_NOAA, mareaDisponible: Boolean(noaa.catalogo && noaa.anios.length), normativa: ATRIBUCION_FWC },
    boyas: [],
    camaras: {},
    caudales: {},
    nivelesMarea: {},
    especies: especies || null,
  };
}

async function responderRegion(context, region) {
  const { request, env } = context;
  const auth = await autorizarRegion(request, env, region);
  if (!auth.ok) return noEncontrado();
  const url = new URL(request.url);
  const spots = spotsDeRegion(region);
  const lista = url.searchParams.get("lista") === "1";
  // La vista previa no se guarda en cachés compartidas del navegador ni de
  // proxies; sí en la Cache API, con una clave sin la clave secreta y
  // separada de la pública (solo se consulta tras autorizar, arriba).
  const cacheControl = auth.publica ? "public, max-age=1800" : "private, no-store";
  if (lista) {
    return new Response(JSON.stringify({ region, spots: listaSpotsRegion(spots) }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": cacheControl },
    });
  }
  const cache = caches.default;
  const cacheKey = new Request(`${url.origin}/prevision?region=${region}${auth.publica ? "" : "&vista-previa=1"}`);
  // Calcula y guarda (con su hora). Devuelve { cuerpo, guardar }.
  const calcularYGuardar = async () => {
    // Precalculada por el robot (2026-12-12, como la de España): calcularla
    // aquí costaba 40-600 ms de CPU y el plan gratis corta a los 10 ms
    // (aviso de Cloudflare: más de 100 cortes en 24 h). Se sirve el texto tal
    // cual, sin parsearlo. En la caché cuenta desde que se lee (30 min
    // fresca), salvo que la del robot ya tenga más de 30 min: entonces con su
    // hora, para volver a leerla pronto. Si falta o tiene más de
    // MAX_EDAD_PRECALCULADA_MIN, se calcula aquí como siempre.
    const pre = auth.publica && REGIONES_PRECALCULADAS.includes(region)
      ? await leerPrevisionPrecalculada(env, { ruta: rutaPrecalculadaRegion(region) })
      : null;
    if (pre) {
      const guardar = cache.put(cacheKey, new Response(pre.texto, {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": `public, max-age=${TTL_REGION_S + VIEJA_MAX_REGION_S}`,
          "x-cv-generado": String(Math.round(Date.now() - (pre.edad * 60 > TTL_REGION_S ? pre.edad * 60000 : 0))),
        },
      }));
      return { cuerpo: pre.texto, guardar };
    }
    const datos = await calcularPrevisionRegion(region, env, url.origin);
    const cuerpo = JSON.stringify(datos, null, 2);
    const conError = datos.spots.filter((s) => s.error).length;
    let guardar = null;
    if (conError < datos.spots.length / 2) {
      guardar = cache.put(cacheKey, new Response(cuerpo, {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": `public, max-age=${TTL_REGION_S + VIEJA_MAX_REGION_S}`,
          "x-cv-generado": String(Date.now()),
        },
      }));
    }
    return { cuerpo, guardar };
  };
  const cacheada = await cache.match(cacheKey);
  if (cacheada) {
    // Servir la copia vieja y recalcular detrás (2026-12-03): la primera
    // página de NZ tras caducar esperaba el cálculo entero (~2 s, hasta el
    // límite de 4 s de las páginas públicas, que entonces salían sin datos).
    const estado = estadoCopiaRegion(cacheada);
    if (estado !== "caducada") {
      if (estado === "vieja" && !recalculandoRegion.has(cacheKey.url)) {
        const p = calcularYGuardar().then(({ guardar }) => guardar).catch(() => null).finally(() => recalculandoRegion.delete(cacheKey.url));
        recalculandoRegion.set(cacheKey.url, p);
        context.waitUntil(p);
      }
      return new Response(cacheada.body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": cacheControl, "x-cv-cache": estado } });
    }
  }
  const { cuerpo, guardar } = await calcularYGuardar();
  if (guardar) context.waitUntil(guardar);
  return new Response(cuerpo, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": cacheControl } });
}

// Previsión de una región (NZ) en la Cache API: fresca 30 min y, como la
// precalculada de España (MAX_EDAD_PRECALCULADA_MIN = 75), servible vieja
// hasta 45 min más mientras se recalcula detrás. Las copias de antes del
// 2026-12-03 (sin x-cv-generado) se sirven como frescas hasta que caducan.
export const TTL_REGION_S = 1800;
// Regiones que el robot deja precalculadas (prevision-precalculada.yml).
export const REGIONES_PRECALCULADAS = Object.freeze(["nz"]);
export const rutaPrecalculadaRegion = (region) => `prevision/${region}.json`;
// La previsión de una región como la sirve /prevision?region=<id>, para el
// robot (scripts/prevision/precalcular.mjs). `env.ASSETS`: los ficheros del
// repo (datos/nz/), que en Cloudflare sirve Pages.
export function calcularPrevisionRegion(region, env, origen, ahora = Date.now()) {
  if (region === "us") return previsionRegionUS(spotsDeRegion(region), env, origen, ahora);
  return previsionRegionNZ(spotsDeRegion(region), env, origen, ahora);
}
export const VIEJA_MAX_REGION_S = 45 * 60;
const recalculandoRegion = new Map();
export function estadoCopiaRegion(resp, ahora = Date.now()) {
  const generado = Number(resp?.headers?.get("x-cv-generado"));
  if (!(generado > 0)) return "fresca";
  const edad = (ahora - generado) / 1000;
  return edad <= TTL_REGION_S ? "fresca" : edad <= TTL_REGION_S + VIEJA_MAX_REGION_S ? "vieja" : "caducada";
}

// Toda la previsión de España (2026-11-21: sacada de onRequestGet para que
// el robot prevision-precalculada.yml la calcule fuera de Cloudflare, donde
// costaba 100-280 ms de CPU por cálculo, muy por encima de los 10 ms del plan
// gratis). `conAemet: false` en el robot: la clave de AEMET solo está en
// Cloudflare y las estaciones se añaden al servir.
export async function calcularPrevisionEs(env = {}, { conAemet = true, reintentarCaudales = false, context = { env } } = {}) {
  const [resultadosModelo, boyasEspana, boyaNazare, rayosNacional, caudales, estacionesAemet, turbidez, camaras, monteRios, lecturasOleaje, avisosCosteros] = await Promise.all([
    previsionTodosSpots(SPOTS_ES, env).catch((e) =>
      SPOTS_ES.map((spot) => ({ slug: spot.slug, nombre: spot.nombre, error: String(e) }))
    ),
    datosBoyasCopernicus(env).then(
      (inst) => BOYAS.map((b) => { try { return boyaDesdeCopernicus(b, inst); } catch (e) { return { ...b, error: String(e) }; } }),
      (e) => BOYAS.map((b) => ({ ...b, error: String(e) }))
    ),
    datosBoyaNazare().catch((e) => ({
      codigo: "PT-nazare-costeira", nombre: "Nazaré (costeira, PT)", lat: 39.560, lon: -9.210, error: String(e),
    })),
    metaRayos().catch((e) => ({ error: String(e) })),
    datosCaudalTodos({ reintentar: reintentarCaudales }).catch((e) => ({ error: String(e) })),
    conAemet ? estacionesAemetSinBloquear(context).catch((e) => ({ error: String(e) })) : Promise.resolve(null),
    datosTurbidezPorSpot(),
    datosCamarasPorSpot(),
    datosMonteRios(),
    datosOleajeCamaras(),
    // Avisos costeros oficiales como INDICIO (indicios-costa.js): si faltan, nada.
    leerInstantanea("avisos/costeros.json", { env, maxEdadHoras: 6 }).catch(() => null),
  ]);
  const boyas = [...boyasEspana, boyaNazare];
  // Con lectura de cámara vigente, la altura del spot sale de la cámara
  // (y la de las próximas horas, corregida); si no, modelo × coeficiente.
  // Cámara que sustituye al modelo → manda; cámara propia que aún no
  // sustituye → solo `camaraReferencia` (dato secundario en el panel).
  // Regla de vecinos (coherencia-vecinos.js, Mikel 2026-11-19: "si Sopela
  // tiene 1,9 y Lekeitio 1,7, Bakio no puede tener 2,8"): ningún spot muy
  // por encima de los de al lado; si pasa, se recorta y queda en
  // avisosVecinos, que apunta el robot de las cámaras.
  const revisados = revisarVecinos(aplicarReferenciasCamara(aplicarCamarasASpots(aplicarIndicios(resultadosModelo, avisosCosteros), lecturasOleaje.lecturas), lecturasOleaje.medidas), OPCIONES_VECINOS);
  // Mar abierto enseñado en celdas más expuestas que la calibrada (Hondarribia,
  // oleaje-costero.js): al final, sin tocar la orilla ni lo de arriba.
  const resultados = ajustarMarAbiertoMostrado(acotarMargenesSpots(revisados.spots));
  const avisosVecinos = revisados.avisos;

  // Fuentes de los datos de los spots, para que la página muestre su
  // atribución (CC BY de MET Norway, Copernicus Marine).
  const fuentesDatos = [...new Set(resultados.flatMap((r) => r.fuentesDatos || []))];
  return { spots: resultados, avisosVecinos, fuentesDatos, boyas, rayosNacional, caudales, estacionesAemet, turbidez, camaras, monteRios };
}

// --- Previsión precalculada (robot) -----------------------------------------
export const RUTA_PREVISION_PRECALCULADA = "prevision/es.json";
// El robot corre cada 30 min; GitHub a veces se retrasa. Más vieja que esto,
// se calcula en la Function como antes.
export const MAX_EDAD_PRECALCULADA_MIN = 75;
export const TTL_PREVISION_PRECALCULADA_S = 600;

// generado_en va el PRIMERO en el JSON del robot: se lee de los primeros
// caracteres, sin parsear los ~600 KB.
export function edadPrecalculadaMin(texto, ahora = Date.now()) {
  const m = /^\{"generado_en":"([^"]+)"/.exec(String(texto || "").slice(0, 80));
  const t = m ? Date.parse(m[1]) : NaN;
  return Number.isFinite(t) ? (ahora - t) / 60000 : Infinity;
}

// Añade estacionesAemet al JSON del robot sin parsearlo (el robot no la trae).
export function conEstacionesAemet(texto, estaciones) {
  return String(texto).replace(/\}\s*$/, `,"estacionesAemet":${JSON.stringify(estaciones ?? null)}}`);
}

// Lee con leerConCache (2026-12-14, egress de Supabase): copia guardada con
// su ETag; caducada la frescura (10 min) se revalida con If-None-Match y, si
// el robot no ha subido otra, Supabase contesta 304 sin cuerpo. Si la copia
// fresca ya pasa de MAX_EDAD_PRECALCULADA_MIN, se revalida en el acto.
export async function leerPrevisionPrecalculada(env = {}, { fetchImpl = fetchConTiempo, ahora = Date.now(), ruta = RUTA_PREVISION_PRECALCULADA } = {}) {
  const url = `${baseInstantaneas(env)}/${ruta}`;
  try {
    const kv = kvFuentes(env);
    let r = await leerConCache(url, { fetchImpl, ahora, frescoS: TTL_PREVISION_PRECALCULADA_S, kv, gz: true });
    if (r.estado === 200 && r.origen === "copia" && edadPrecalculadaMin(r.cuerpo, ahora) > MAX_EDAD_PRECALCULADA_MIN) {
      r = await leerConCache(url, { fetchImpl, ahora, frescoS: 0, kv, gz: true });
    }
    if (r.estado !== 200) return null;
    const texto = r.cuerpo;
    const edad = edadPrecalculadaMin(texto, ahora);
    return edad <= MAX_EDAD_PRECALCULADA_MIN ? { texto, edad } : null;
  } catch {
    return null;
  }
}

export async function onRequestGet(context) {
  const { request } = context;

  // Región (fase 2 de NZ, 2026-10-09). Sin parámetro (o ?region=es), España
  // exactamente como antes, con la misma clave de caché.
  const region = regionDeUrl(new URL(request.url));
  if (region === null) return noEncontrado();
  if (region !== "es") return responderRegion(context, region);

  // Caché real en el edge de Cloudflare (2026-09-14) — encontrado en real
  // que la cabecera "cache-control" de más abajo, por sí sola, NO hace
  // que Cloudflare cachee de verdad una Pages Function (solo sirve de
  // instrucción al navegador/proxies intermedios) — cada visita disparaba
  // una llamada nueva a Open-Meteo pidiendo los ~95 spots de golpe, y con
  // tráfico de sobra (varias pestañas/pruebas a la vez) se agotó su
  // límite de peticiones (HTTP 429), dejando casi todos los spots sin
  // datos. La Cache API (`caches.default`) sí cachea de verdad.
  const cache = caches.default;
  const cacheKey = new Request(request.url, request);
  const cacheada = await cache.match(cacheKey);
  if (cacheada) return cacheada;

  // 1) Previsión precalculada por el robot (prevision-precalculada.yml,
  // 2026-11-21): se sirve tal cual, sin parsearla (CPU casi nula), y solo se
  // le añaden las estaciones de AEMET (su clave solo está en Cloudflare).
  // 2) Si no hay o está vieja, se calcula aquí como siempre.
  const precalculada = await leerPrevisionPrecalculada(context.env);
  if (precalculada) {
    const estacionesAemet = await estacionesAemetSinBloquear(context);
    const respuestaPre = new Response(conEstacionesAemet(precalculada.texto, estacionesAemet), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${TTL_PREVISION_PRECALCULADA_S}`, "x-prevision": "precalculada" },
    });
    context.waitUntil(cache.put(cacheKey, respuestaPre.clone()));
    return respuestaPre;
  }

  const { spots: resultados, avisosVecinos, fuentesDatos, boyas, rayosNacional, caudales, estacionesAemet, turbidez, camaras, monteRios } = await calcularPrevisionEs(context.env, { context });
  const respuesta = new Response(JSON.stringify({ spots: resultados, avisosVecinos, fuentesDatos, boyas, rayosNacional, caudales, estacionesAemet, turbidez, camaras, monteRios }, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      // El modelo de Open-Meteo se actualiza varias horas, no hace falta
      // pedirlo en cada visita — la Cache API de abajo respeta este
      // max-age para decidir cuánto guardar la respuesta.
      "cache-control": "public, max-age=1800",
    },
  });

  // Respuesta mayormente en error (p. ej. Open-Meteo dando 429): se guarda
  // 15 minutos, no media hora, para no congelar el fallo (y no seguir
  // gastando la cuota diaria de Open-Meteo: cada cálculo pide ~85 puntos). Antes no se
  // guardaba nada y cada visita (y cada página de mareas/spots) volvía a
  // calcularlo todo: 100-280 ms de CPU por petición, cortes 1102 de
  // Cloudflare y más peticiones a Open-Meteo, que alargaban el 429
  // (2026-11-21).
  const conError = resultados.filter((s) => s.error).length;
  if (conError < resultados.length / 2) {
    context.waitUntil(cache.put(cacheKey, respuesta.clone()));
  } else {
    const corta = new Response(respuesta.clone().body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${TTL_PREVISION_CON_ERROR_S}` } });
    context.waitUntil(cache.put(cacheKey, corta));
  }

  return respuesta;
}
