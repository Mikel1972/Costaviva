// functions/pt/especies/[slug].js — ficha de una especie en portugués
// (/pt/especies/<slug>; paginas-pt.js).
import { conCache, html404, cargarJson } from "../../_lib/seo/base.js";
import { conGuiasDeEspecie } from "../../_lib/seo/enlaces-aprende.js";
import { conFichaEspecie } from "../../_lib/seo/carga-fichas.js";
import { IB } from "../../_lib/seo/paginas-ib.js";
import { idDeSlugEspecie } from "../../_lib/seo/datos.js";
import { SPOTS, cargarEspecies, mesMadrid } from "../../_lib/seo/carga.js";
import { especieNZRespuesta } from "../../_lib/seo/rutas-nz.js";

export async function onRequestGet(context) {
  const slug = String(context.params.slug || "");
  const nz = especieNZRespuesta(context, "pt", slug, () => html404({ que: "página", volver: "/pt/especies", volverTexto: "Ver todas as espécies" }));
  if (nz) return nz;
  if (slug.includes("_")) {
    const url = new URL(context.request.url);
    url.pathname = `/pt/especies/${slug.replace(/_/g, "-")}`;
    return Response.redirect(url.toString(), 301);
  }
  return conCache(context, async () => {
    const especiesDatos = await cargarEspecies(context);
    const e = especiesDatos.especies.find((x) => x.id === idDeSlugEspecie(slug));
    if (!e) return html404({ que: "página", volver: "/pt/especies", volverTexto: "Ver todas as espécies" });
    const mes = mesMadrid();
    const html = await conFichaEspecie(IB.pt.paginaEspecie(e, especiesDatos, SPOTS, mes).html, context, e, especiesDatos, mes, "pt");
    return { html: await conGuiasDeEspecie(html, context, cargarJson, e, "pt") };
  });
}
