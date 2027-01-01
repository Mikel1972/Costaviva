// scripts/seo/preguntas-resultados.mjs — análisis semanal, SIN IA, del
// experimento de preguntas rotatorias de las fichas de especie (2026-12-02,
// Mikel). Para cada ficha (es/en/pt) y cada pregunta: en qué periodos salió,
// impresiones y clics de las búsquedas de Search Console que encajan con sus
// palabras (en esa página, en esos periodos), CTR, y totales de la página.
// Escribe datos-robots/seo/preguntas-resultados.json (y de paso
// preguntas-rotacion.json). Cuando cada candidata de una especie ha salido 2
// ciclos completos marca sus 3 ganadoras (`ganadoras`): fijarlas es un paso
// de la rutina de SEO (CLAUDE.md, «Preguntas rotatorias»), no de este script.
// Lo llama indexacion-google.yml (martes y viernes) tras autenticarse, con la
// misma cuenta de solo lectura. Nunca sale con error.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";
import { generarRotacion, SALIDA_ROTACION, FICHERO_PREGUNTAS } from "./preguntas-rotacion.mjs";
import { fechasPeriodo, resultados, ganadoras, IDIOMAS } from "./preguntas-lib.mjs";
import { candidatas } from "../../functions/_lib/seo/preguntas-especie.js";
import { tiposFijos } from "./preguntas-lib.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SALIDA = join(RAIZ, "datos-robots", "seo", "preguntas-resultados.json");
const DIA = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const ruta = (u) => String(u).replace(/^https?:\/\/[^/]+/, "").replace(/\/$/, "") || "/";

async function main() {
  const rot = generarRotacion();
  if (!rot) return console.log("preguntas-resultados: todavía no hay datos/especies-preguntas.json; nada que medir.");
  mkdirSync(dirname(SALIDA_ROTACION), { recursive: true });
  writeFileSync(SALIDA_ROTACION, JSON.stringify(rot, null, 1) + "\n");
  const { GoogleAuth } = await import("google-auth-library");
  const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  const token = (await (await auth.getClient()).getAccessToken()).token;
  const cab = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const sites = await (await fetchConTiempo("https://www.googleapis.com/webmasters/v3/sites", { headers: cab }, TIEMPO.lote)).json();
  const sitio = sites.siteEntry?.[0]?.siteUrl;
  if (!sitio) throw new Error("la cuenta de servicio no ve ninguna propiedad");
  const hasta = iso(Date.now() - 3 * DIA); // Google tarda ~2-3 días en asentar
  const filasPorPeriodo = {};
  for (let p = 0; p <= rot.periodo_actual; p++) {
    const f = fechasPeriodo(p);
    if (f.desde > hasta) break;
    const cuerpo = {
      startDate: f.desde, endDate: f.hasta < hasta ? f.hasta : hasta, dimensions: ["query", "page"], rowLimit: 25000,
      dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "includingRegex", expression: "/(especies|species)/[a-z0-9-]+$" }] }],
    };
    const r = await fetchConTiempo(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(sitio)}/searchAnalytics/query`, { method: "POST", headers: cab, body: JSON.stringify(cuerpo) }, TIEMPO.lote);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    filasPorPeriodo[p] = ((await r.json()).rows || []).map((x) => ({ query: x.keys[0], pagina: ruta(x.keys[1]), clics: x.clicks, impresiones: x.impressions }));
  }
  const preguntas = JSON.parse(readFileSync(FICHERO_PREGUNTAS, "utf8"));
  const especies = JSON.parse(readFileSync(join(RAIZ, "assets", "datos", "especies.json"), "utf8")).especies;
  const res = resultados(preguntas, especies, rot.especies, filasPorPeriodo);
  for (const [id, porIdioma] of Object.entries(res)) {
    const e = especies.find((x) => x.id === id);
    for (const idioma of IDIOMAS) {
      if (!porIdioma[idioma]) continue;
      const n = candidatas(preguntas, id, idioma, tiposFijos(e)).length;
      porIdioma[`${idioma}_ganadoras`] = ganadoras(porIdioma[idioma], n);
    }
  }
  writeFileSync(SALIDA, JSON.stringify({ generado: new Date().toISOString(), hasta, periodo_actual: rot.periodo_actual, especies: res }, null, 1) + "\n");
  console.log(`preguntas-resultados: ${Object.keys(res).length} especies con datos hasta ${hasta}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => console.log(`::warning::preguntas-resultados: no se pudo medir (${e.message}); queda el fichero anterior.`));
}
