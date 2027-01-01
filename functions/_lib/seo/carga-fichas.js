// functions/_lib/seo/carga-fichas.js — red de los bloques propios de las
// fichas de especie (fichas-especie.js, busquedas-especie.js,
// preguntas-especie.js), 2026-12-02. Nada nuevo y lento: tipo-fondo.json,
// formacion*.json y datos/especies-preguntas.json salen de env.ASSETS
// (memorizados por isolate); si falta alguno, la ficha sale sin lo suyo.
import { SPOTS as TODOS } from "../../prevision.js";
import { cargarJson } from "./base.js";
import { spotsIberia } from "./paginas-ib.js";
import { spotsNZ } from "./paginas-en.js";
import { conBloquesEspecie } from "./fichas-especie.js";
import { seccionesBusqueda, guiasPorId } from "./busquedas-especie.js";
import { preguntasActivas, bloquePreguntas, conFaqLd } from "./preguntas-especie.js";
import { leerAssetJson } from "../assets-memo.js";
import { ahoraMadridISO } from "./base.js";

const FORMACION = { es: "/assets/datos/formacion.json", en: "/assets/datos/formacion.en.json", pt: "/assets/datos/formacion.pt.json" };
// datos/ no es público (lista blanca de rutas): solo por env.ASSETS.
export const RUTA_PREGUNTAS = "/datos/especies-preguntas.json";
// Fotos con licencia libre (scripts/especies-fotos/generar.mjs); las
// imágenes sí son públicas, en /assets/img/especies/.
export const RUTA_FOTOS = "/datos/especies-fotos.json";

export const SPOTS_IB = spotsIberia(TODOS);
export const SPOTS_NZ = spotsNZ(TODOS);
const esEspecieNZ = (e) => e?.pais === "nz" || String(e?.id || "").startsWith("nz-");

// Ficha de especie: añade los bloques (nunca rompe: sin tipo-fondo, sin el
// porqué del fondo).
export async function conFichaEspecie(html, context, e, especiesDatos, mes, idioma = "es") {
  const nz = esEspecieNZ(e);
  const [tipoFondo, formEs, formLoc, preguntas, fotos] = await Promise.all([
    nz ? null : cargarJson(context, "/assets/datos/tipo-fondo.json").catch(() => null),
    cargarJson(context, FORMACION.es).catch(() => null),
    idioma === "es" ? null : cargarJson(context, FORMACION[idioma]).catch(() => null),
    leerAssetJson(context.env, new URL(RUTA_PREGUNTAS, context.request.url).toString()).catch(() => null),
    leerAssetJson(context.env, new URL(RUTA_FOTOS, context.request.url).toString()).catch(() => null),
  ]);
  const foto = fotos?.fotos?.[e.id] || null;
  const spots = nz ? SPOTS_NZ : SPOTS_IB;
  let extraHtml = "";
  let activas = [];
  try {
    const secciones = seccionesBusqueda(e, { spots, mes, tipoFondo, guias: guiasPorId(formLoc, formEs), idioma });
    activas = preguntas ? preguntasActivas(preguntas, e.id, ahoraMadridISO().slice(0, 10), idioma, secciones.map((x) => x.tipo)) : [];
    extraHtml = [...secciones.map((x) => x.html), bloquePreguntas(activas, idioma, html.includes('id="t-preg"'))].filter(Boolean).join("\n");
  } catch {
    extraHtml = "";
    activas = [];
  }
  return conFaqLd(conBloquesEspecie(html, { e, especiesDatos, spots, mes, tipoFondo, idioma, extraHtml, foto }), activas, idioma);
}

