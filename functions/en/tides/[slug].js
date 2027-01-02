// functions/en/tides/[slug].js — mareas de hoy de un spot, en inglés
// (/en/tides/<slug>): Nueva Zelanda (LINZ, paginas-en.js) o España y Portugal
// (/prevision, paginas-ib.js, desde el 2026-11-20).
import { conCache, pagina404, pedirConLimite, TTL_CON_DATOS_S, TTL_SIN_DATOS_S } from "../../_lib/seo/base.js";
import { paginaMareaNZ } from "../../_lib/seo/paginas-en.js";
import { SPOTS, spotNZ, datosMareaNZ } from "../../_lib/seo/carga-en.js";
import { IB, esSpotIberia } from "../../_lib/seo/paginas-ib.js";
import { SPOTS as SPOTS_IB, cargarValorMarea, valorMareaDe } from "../../_lib/seo/carga.js";
import { puebloNZ } from "../../_lib/nz/pueblos-nz.js";
import { conExtraMareasNZ } from "../../_lib/seo/mareas-nz-extra.js";

export async function onRequestGet(context) {
  const slug = String(context.params.slug || "");
  const nz = spotNZ(slug);
  if (nz) {
    return conCache(context, async () => {
      const d = await datosMareaNZ(context, nz);
      return { html: conExtraMareasNZ(paginaMareaNZ(nz, SPOTS, d).html, nz, d.dias, "en", Date.now(), d.semana || [], d.pesca), ttl: d.completa ? TTL_CON_DATOS_S : TTL_SIN_DATOS_S };
    });
  }
  // Pueblos de NZ sin spot (2026-11-25): solo la tabla de LINZ de su puerto.
  const pueblo = puebloNZ(slug);
  if (pueblo) {
    return conCache(context, async () => {
      // Si la tabla propia del puerto aún no está en datos/nz (la baja
      // linz-mareas.yml), las horas del secundario de LINZ sobre su estándar.
      let d = await datosMareaNZ(context, pueblo);
      if (!d.dias.length && pueblo.puerto_linz.tabla) d = await datosMareaNZ(context, { ...pueblo, puerto_linz: { ...pueblo.puerto_linz, tabla: null } });
      return { html: conExtraMareasNZ(paginaMareaNZ(pueblo, SPOTS, { dias: d.dias }).html, pueblo, d.dias, "en", Date.now(), d.semana || [], d.pesca), ttl: d.dias.length ? TTL_CON_DATOS_S : TTL_SIN_DATOS_S };
    });
  }
  if (!esSpotIberia(slug)) return pagina404({ que: "página de mareas", volver: "/en/tides", volverTexto: "See all tides" });
  return conCache(context, async () => {
    // /prevision y lo de los bloques propios (valor-marea.js), a la vez.
    const fijo = SPOTS_IB.find((s) => s.slug === slug) || null;
    const [datos, cargado] = await Promise.all([
      pedirConLimite(new URL("/prevision", context.request.url).toString(), 8000, context),
      cargarValorMarea(context, fijo).catch(() => ({})),
    ]);
    const sp = datos?.spots?.find((s) => s.slug === slug && !s.error);
    if (!sp) {
      const vacio = { ...(fijo || {}), ...((datos?.spots || []).find((s) => s.slug === slug) || { slug, nombre: fijo?.nombre || slug }), bloques: [], marea: null };
      return { html: IB.en.paginaMarea(vacio, datos?.spots || [], valorMareaDe(vacio, datos, cargado), cargado.especiesDatos).html, ttl: TTL_SIN_DATOS_S };
    }
    return { html: IB.en.paginaMarea(sp, datos.spots, valorMareaDe(sp, datos, cargado), cargado.especiesDatos).html, ttl: TTL_CON_DATOS_S };
  }, "valor-marea-1");
}
