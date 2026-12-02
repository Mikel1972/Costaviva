// functions/_lib/seo/carga-fichas.js — red de los bloques propios de las
// fichas de especie (fichas-especie.js), 2026-12-02. Nada nuevo y lento:
// tipo-fondo.json sale de env.ASSETS (memorizado por isolate).
import { SPOTS as TODOS } from "../../prevision.js";
import { cargarJson } from "./base.js";
import { spotsIberia } from "./paginas-ib.js";
import { spotsNZ } from "./paginas-en.js";
import { conBloquesEspecie } from "./fichas-especie.js";

export const SPOTS_IB = spotsIberia(TODOS);
export const SPOTS_NZ = spotsNZ(TODOS);
const esEspecieNZ = (e) => e?.pais === "nz" || String(e?.id || "").startsWith("nz-");

// Ficha de especie: añade los bloques (nunca rompe: sin tipo-fondo, sin el
// porqué del fondo).
export async function conFichaEspecie(html, context, e, especiesDatos, mes, idioma = "es") {
  const nz = esEspecieNZ(e);
  const tipoFondo = nz ? null : await cargarJson(context, "/assets/datos/tipo-fondo.json").catch(() => null);
  return conBloquesEspecie(html, { e, especiesDatos, spots: nz ? SPOTS_NZ : SPOTS_IB, mes, tipoFondo, idioma });
}

