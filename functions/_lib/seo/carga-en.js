// functions/_lib/seo/carga-en.js
// Datos de las páginas públicas de Nueva Zelanda en inglés (/en/...,
// lanzamiento de NZ 2026-10-11). Red separada de la lógica (paginas-en.js).
// Coste: /prevision?region=nz ya tiene su propia caché en el edge (30 min, y
// solo pide los spots de NZ a Open-Meteo); los datos de LINZ y del DOC salen
// de env.ASSETS (estáticos, sin cuota) y la página entera se guarda 30-60
// min con conCache().
import { leerAssetJson } from "../assets-memo.js";
import { SPOTS } from "../../prevision.js";
import { cargarJson, pedirConLimite } from "./base.js";
import { datosEspeciesDePais } from "../regiones-activas.js";
import { cargarDatosLinz } from "../nz/prevision-nz.js";
import { eventosDePuerto } from "../nz/mareas-linz.js";
import { reservasCercanas } from "../nz/reservas-doc.js";
import { spotsNZ, mareasDiasNZ, mareasSemanaNZ, mesNZ } from "./paginas-en.js";
import { ratosPescaHoyNZ, reglasRatos, especiesTeaserNZ } from "./pesca-hoy-nz.js";
import { SPOTS_BAJAMAR_PAUA, conPauaNZ, esPaua } from "./paua-nz.js";

// Todos los spots (las páginas /en/ solo enseñan los de NZ: spotsNZ).
export { SPOTS };
export const SPOTS_NZ_PUBLICOS = spotsNZ(SPOTS);
export const spotNZ = (slug) => SPOTS_NZ_PUBLICOS.find((s) => s.slug === slug) || null;
export { mesNZ };

export const cargarEspeciesNZ = (context) => cargarJson(context, "/assets/datos/especies.json").then((d) => datosEspeciesDePais(d, "nz"));

function leerPrivado(context, ruta) {
  // datos/nz no es público (lista blanca de rutas): solo por env.ASSETS.
  // Memorizado por isolate (assets-memo.js).
  return leerAssetJson(context.env, new URL(ruta, context.request.url).toString());
}

export const previsionNZ = (context) => pedirConLimite(new URL("/prevision?region=nz", context.request.url).toString(), undefined, context);
const delSpot = (prev, spot) => prev?.spots?.find((s) => s.slug === spot.slug && !s.error) || null;

export async function datosSpotNZ(context, spot) {
  const [especiesDatos, prev, reservas, profundidad] = await Promise.all([
    cargarEspeciesNZ(context),
    previsionNZ(context),
    leerPrivado(context, "/datos/nz/reservas-marinas-doc.geojson"),
    // Profundidad GEBCO (2026-11-26, extra-nz.js).
    cargarJson(context, "/assets/datos/profundidad-spots.json").catch(() => null),
  ]);
  const spotPrev = delSpot(prev, spot);
  return { especiesDatos, spotPrev, reservas: reservasCercanas(spot, reservas), profundidad, mes: mesNZ(), completa: Boolean(spotPrev) };
}

export async function datosMareaNZ(context, spot, ahora = Date.now()) {
  // especies.json (memorizado por isolate): las reglas generales del índice
  // de pesca para «Best fishing times today» (pesca-hoy-nz.js).
  const [prev, linz, especiesDatos] = await Promise.all([
    previsionNZ(context),
    cargarDatosLinz(context.env, context.request.url, ahora),
    cargarJson(context, "/assets/datos/especies.json").catch(() => null),
  ]);
  let dias = [];
  let semana = [];
  let eventos = [];
  try {
    if (linz.catalogo) {
      eventos = eventosDePuerto(spot.puerto_linz, linz.catalogo, linz.anios);
      dias = mareasDiasNZ(eventos, ahora);
      // Tabla de los próximos 7 días (2026-12-14, nz-mareas-clics).
      semana = mareasSemanaNZ(eventos, ahora);
    }
  } catch (e) {
    dias = [];
    semana = [];
    eventos = [];
  }
  const spotPrev = delSpot(prev, spot);
  return { spotPrev, dias, semana, pesca: pescaDeMareaNZ(spot, eventos, spotPrev, especiesDatos, ahora), completa: Boolean(spotPrev && dias.length) };
}

// «Best fishing times today», Premium y aviso de mar bueno (2027-01-02,
// medida mareas-nz-pesca-hoy). Nunca rompe la página: ante un fallo, null.
export function pescaDeMareaNZ(spot, eventos, spotPrev, especiesDatos, ahora = Date.now()) {
  try {
    const cerca = (eventos || []).filter((e) => Math.abs(e.t - ahora) < 3 * 24 * 3600 * 1000);
    const ratos = ratosPescaHoyNZ({ eventos: cerca, lat: spot.lat, lon: spot.lon, reglas: reglasRatos(especiesDatos), bloques: spotPrev?.bloques || null, ahoraMs: ahora });
    const mes = mesNZ(new Date(ahora));
    const especies = Object.fromEntries(["en", "es", "pt"].map((i) => [i, especiesTeaserNZ(especiesDatos, spot.region, mes, i)]));
    return { ratos, especies };
  } catch {
    return null;
  }
}

// Ficha de pāua (2027-01-02, medida especie-nz-paua): las mareas de hoy de
// LINZ de SPOTS_BAJAMAR_PAUA (misma tabla que /en/tides) y los bloques de
// paua-nz.js. Otras especies: el HTML tal cual. Nunca rompe la página.
export async function conFichaPauaNZ(html, context, e, idioma = "en", ahora = Date.now()) {
  if (!esPaua(e)) return html;
  let lugares = [];
  try {
    const linz = await cargarDatosLinz(context.env, context.request.url, ahora);
    if (linz.catalogo) {
      lugares = SPOTS_BAJAMAR_PAUA.map(spotNZ).filter(Boolean).map((s) => {
        try {
          return { slug: s.slug, nombre: s.nombre, dias: mareasDiasNZ(eventosDePuerto(s.puerto_linz, linz.catalogo, linz.anios), ahora) };
        } catch {
          return null;
        }
      }).filter(Boolean);
    }
  } catch {
    lugares = [];
  }
  const areas = Object.keys(e.presencia || {}).filter((a) => e.presencia[a]?.meses?.length);
  return conPauaNZ(html, { idioma, lugares, areas: [...new Set([...areas, "nz_kaikoura"])] });
}
