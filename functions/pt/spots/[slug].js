// functions/pt/spots/[slug].js — pesca en un spot de España o Portugal, en
// portugués (/pt/spots/<slug>; paginas-ib.js). Desde el 2026-11-20 todos los
// spots ibéricos (espejo de idiomas).
import { conCache, pagina404, TTL_CON_DATOS_S, TTL_SIN_DATOS_S } from "../../_lib/seo/base.js";
import { IB, esSpotIberia } from "../../_lib/seo/paginas-ib.js";
import { SPOTS, datosPaginaSpot } from "../../_lib/seo/carga.js";
import { spotNZRespuesta } from "../../_lib/seo/rutas-nz.js";

import { paginaLicencia, SLUG_LICENCIA } from "../../_lib/seo/licencias.js";
import { conFichaSpotIB } from "../../_lib/seo/carga-fichas-spot.js";
export async function onRequestGet(context) {
  const slug = String(context.params.slug || "");
  if (slug === SLUG_LICENCIA) return conCache(context, async () => ({ html: paginaLicencia("pt").html, ttl: TTL_CON_DATOS_S }));
  const nz = spotNZRespuesta(context, "pt", slug);
  if (nz) return nz;
  const spot = esSpotIberia(slug) ? SPOTS.find((s) => s.slug === slug) : null;
  if (!spot) return pagina404({ que: "página", volver: "/pt/spots", volverTexto: "Ver os pesqueiros" });
  return conCache(context, async () => {
    const d = await datosPaginaSpot(context, spot);
    return { html: conFichaSpotIB(IB.pt.paginaSpot(spot, SPOTS, d).html, spot, d, "pt"), ttl: d.completa ? TTL_CON_DATOS_S : TTL_SIN_DATOS_S };
  });
}
