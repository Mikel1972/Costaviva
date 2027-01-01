// functions/_lib/seo/sitemap.js
// URLs públicas e indexables del sitio, para sitemap.xml (lo escribe
// scripts/seo/generar-sitemap.mjs; lógica pura con test).
import { DOMINIO } from "./base.js";
import { REGIONES_MAREAS, slugEspecie, fechaDatos } from "./datos.js";
import { especiesDePais } from "../regiones-activas.js";
import { urlsEn } from "./paginas-en.js";
import { IB } from "./paginas-ib.js";
import { NZ } from "./paginas-nz.js";
import { PAGINAS_VACIA } from "../vacia-el-mar.js";
import { RUTAS_LEGALES } from "../enlaces-legales.js";

// Fecha de la última revisión de la portada, privacidad y las páginas de
// mareas (su contenido de datos cambia cada hora, la plantilla no). En
// producción las de mareas salen con la fecha de hoy (sitemapConFechaDelDia).
export const FECHA_PAGINAS_FIJAS = "2026-10-08";
// Última revisión de la plantilla de /spots/<spot> (tabla única de especies,
// spots cercanos con distancia) y de /mareas/region/<región> (tabla de
// pleamar, bajamar, ola y viento por spot): 2026-10-11. Cambiarla solo
// cuando cambie el contenido de esas páginas, no su aspecto.
export const FECHA_PLANTILLA_SPOT = "2026-10-11";
export const FECHA_MAREAS_REGION = "2026-10-11";
// Lanzamiento de las páginas de Nueva Zelanda en inglés.
export const FECHA_EN = "2026-10-11";
// Lanzamiento de las páginas en portugués (Portugal y especies).
export const FECHA_PT = "2026-10-11";
// Espejo de idiomas: Nueva Zelanda en español y portugués, privacidad traducida.
export const FECHA_ESPEJO = "2026-11-20";
// Última revisión de privacidad, términos y cookies (es, en y pt).
export const FECHA_LEGALES = "2026-12-17";
// «Vacía el mar» (página escrita a mano, vacia-el-mar.html).
export const FECHA_VACIA_EL_MAR = "2026-12-12";

export function urlsSitemap({ spots, especies, tipoFondo, profundidad, formacion = null, formacionEn = null, formacionPt = null }) {
  const fEsp = fechaDatos(especies?.version) || FECHA_PAGINAS_FIJAS;
  const fIndices = fechaDatos(especies?.version, tipoFondo?.generado, profundidad?.generado, FECHA_PAGINAS_FIJAS);
  const fSpot = fechaDatos(fIndices, FECHA_PLANTILLA_SPOT);
  const u = (ruta, lastmod, changefreq, priority) => ({ loc: `${DOMINIO}${ruta}`, lastmod, changefreq, priority });
  // Las páginas en español son solo de España y Portugal; las de Nueva
  // Zelanda van en inglés bajo /en/ (urlsEn, al final).
  const ordenados = spots.filter((s) => s.pais !== "nz").sort((a, b) => a.slug.localeCompare(b.slug));
  return [
    u("/", FECHA_PAGINAS_FIJAS, "weekly", "1.0"),
    u("/spots", fIndices, "daily", "0.9"),
    u("/especies", fEsp, "weekly", "0.9"),
    u("/mareas", FECHA_PAGINAS_FIJAS, "daily", "0.8"),
    ...REGIONES_MAREAS.map((r) => u(`/spots/region/${r.slug}`, fIndices, "daily", "0.8")),
    // Licencia de pesca para visitantes (2026-11-28, licencias.js), en los tres idiomas.
    ...["", "/en", "/pt"].map((p) => u(`${p}/spots/fishing-licence`, FECHA_PAGINAS_FIJAS, "monthly", "0.6")),
    ...REGIONES_MAREAS.map((r) => u(`/mareas/region/${r.slug}`, FECHA_MAREAS_REGION, "daily", "0.75")),
    ...ordenados.map((s) => u(`/spots/${s.slug}`, fSpot, "daily", "0.7")),
    ...ordenados.map((s) => u(`/mareas/${s.slug}`, FECHA_PAGINAS_FIJAS, "hourly", "0.7")),
    ...[...especiesDePais(especies.especies, "es")].sort((a, b) => a.id.localeCompare(b.id)).map((e) => u(`/especies/${slugEspecie(e.id)}`, fEsp, "monthly", "0.7")),
    ...(formacion ? [u("/aprende", formacion.version, "weekly", "0.8"), ...formacion.fichas.map((f) => u(`/aprende/${f.id}`, formacion.version, "monthly", "0.6"))] : []),
    // Formación en inglés y portugués (2026-11-20, mismos id que en español).
    ...[["/en", formacionEn], ["/pt", formacionPt]].flatMap(([p, fo]) => (fo ? [u(`${p}/aprende`, fo.version, "weekly", "0.7"), ...fo.fichas.map((f) => u(`${p}/aprende/${f.id}`, fo.version, "monthly", "0.5"))] : [])),
    // «Vacía el mar» (2026-12-12): relieve 3D, una página por zona e idioma.
    ...PAGINAS_VACIA.map((p) => u(p.ruta, p.fecha || FECHA_VACIA_EL_MAR, "monthly", "0.6")),
    // Privacidad, términos y cookies en los tres idiomas (2026-12-17,
    // enlaces-legales.js; la privacidad traducida vivía en /en/privacidad y
    // /pt/privacidad desde el 2026-11-20, hoy con 301).
    ...["privacidad", "terminos", "cookies"].flatMap((k) => ["es", "en", "pt"].map((i) => u(RUTAS_LEGALES[i][k], FECHA_LEGALES, "yearly", "0.2"))),
    ...urlsEn({ spots, especies, fecha: fechaDatos(especies?.version, FECHA_EN) || FECHA_EN }),
    // España y Portugal en portugués e inglés (2026-11-20, espejo de idiomas).
    ...IB.pt.urls({ spots, especies: especiesDePais(especies.especies, "es"), fecha: fechaDatos(fSpot, FECHA_PT), fechaEspecies: fechaDatos(fEsp, FECHA_PT) }),
    // Nueva Zelanda en español y portugués (2026-11-20, espejo de idiomas).
    ...NZ.es.urls({ spots, especies: especies.especies, fecha: fechaDatos(especies?.version, FECHA_ESPEJO) || FECHA_ESPEJO }),
    ...NZ.pt.urls({ spots, especies: especies.especies, fecha: fechaDatos(especies?.version, FECHA_ESPEJO) || FECHA_ESPEJO }),
    ...IB.en.urls({ spots, especies: especiesDePais(especies.especies, "es"), fecha: fechaDatos(fSpot, FECHA_PT), fechaEspecies: fechaDatos(fEsp, FECHA_PT) }),
  ];
}

export function xmlSitemap(urls) {
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((x) => `  <url>
    <loc>${esc(x.loc)}</loc>
    <lastmod>${x.lastmod}</lastmod>
    <changefreq>${x.changefreq}</changefreq>
    <priority>${x.priority}</priority>
  </url>`).join("\n")}
</urlset>
`;
}

// lastmod del día (2026-12-02): las páginas de cada spot (mareas, condiciones
// e índice de hoy) y las de mareas por región y /mareas cambian de contenido
// cada día de verdad, pero sitemap.xml es estático y decía 2026-10-08. El
// middleware (functions/_middleware.js) sirve /sitemap.xml con su lastmod
// cambiado a la fecha de hoy (UTC) solo en esas páginas; el resto (portada,
// especies, Aprende, índices, licencia...) sigue con la fecha de sus datos.
// Sin commits diarios: el fichero del repo no cambia (--check sigue igual).
export const RE_CONTENIDO_DIARIO = [
  // /spots/<spot>, /mareas/<spot>, /en/tides/<spot>, /pt/spots/<spot>...
  /^\/(?:(?:en|pt)\/)?(?:spots|mareas|tides)\/(?!region\/|fishing-licence$)[a-z0-9-]+$/,
  // Mareas por región (tabla de pleamar, bajamar, ola y viento de hoy).
  /^\/(?:(?:en|pt)\/)?(?:mareas|tides)\/region\/[a-z0-9-]+$/,
  // /mareas (próximas mareas de cada spot, de /prevision).
  /^\/mareas$/,
];

export function contenidoDiario(ruta) {
  return RE_CONTENIDO_DIARIO.some((re) => re.test(ruta));
}

export function fechaUTC(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

export function sitemapConFechaDelDia(xml, fecha = fechaUTC()) {
  return String(xml).replace(/(<loc>([^<]+)<\/loc>\s*<lastmod>)([^<]*)(<\/lastmod>)/g, (todo, antes, loc, lastmod, despues) => {
    let ruta;
    try {
      ruta = new URL(loc.replace(/&amp;/g, "&")).pathname;
    } catch {
      return todo;
    }
    return contenidoDiario(ruta) && lastmod < fecha ? `${antes}${fecha}${despues}` : todo;
  });
}
