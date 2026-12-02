// test/navegador/accesibilidad.mjs
// Accesibilidad básica con axe-core (2026-12-02, comun
// estandares/web-y-despliegue.md "Accesibilidad básica"). Las pruebas del
// navegador pasan cada página por axe después de cargarla:
//   - ROJO (impacto serio o crítico): imágenes sin texto alternativo,
//     campos de formulario sin etiqueta, botones y enlaces sin nombre
//     accesible y <html> sin lang (o con un lang inválido).
//   - AVISO (no falla, de momento): contraste de color insuficiente. Sale en
//     el log y en el resumen de la ejecución de Actions.
// axe-core se instala en la prueba con versión fija (navegador.yml:
// npm i --no-save axe-core@4.10.3, como playwright) y se mete en la página
// con page.evaluate, que no pasa por la CSP: la app nunca lo carga de un CDN.
// En local: npm i --no-save --no-package-lock playwright@1.56.1 axe-core@4.10.3
import { readFileSync, appendFileSync } from "node:fs";
import { createRequire } from "node:module";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

// Reglas de axe que dejan la prueba en rojo si salen con impacto serio o
// crítico. Solo estas: ampliar la lista es una decisión, no un arreglo.
export const REGLAS_ROJO = [
  "html-has-lang", "html-lang-valid",            // <html lang="...">
  "image-alt", "input-image-alt", "role-img-alt", // imágenes sin alt
  "label", "select-name",                         // campos sin etiqueta
  "button-name", "link-name",                     // botones y enlaces sin nombre
];
export const REGLAS_AVISO = ["color-contrast"];

const resumen = (v) => `${v.id} (${v.impact}): ${v.nodos.join(" | ")}`;

// Devuelve { rojo: [...], avisos: [...] } con textos cortos: regla, impacto
// y los selectores de los elementos (como mucho 5 por regla).
export async function revisarAccesibilidad(pagina) {
  if (!(await pagina.evaluate(() => typeof window.axe !== "undefined"))) await pagina.evaluate(AXE);
  const violaciones = await pagina.evaluate(async (reglas) => {
    const r = await window.axe.run(document, { runOnly: { type: "rule", values: reglas }, resultTypes: ["violations"] });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodos: v.nodes.slice(0, 5).map((n) => n.target.join(" ")).concat(v.nodes.length > 5 ? [`+${v.nodes.length - 5} más`] : []),
    }));
  }, [...REGLAS_ROJO, ...REGLAS_AVISO]);
  return {
    rojo: violaciones.filter((v) => REGLAS_ROJO.includes(v.id) && ["serious", "critical"].includes(v.impact)).map(resumen),
    avisos: violaciones.filter((v) => REGLAS_AVISO.includes(v.id)).map(resumen),
  };
}

// Avisos de contraste: al log y, en Actions, al resumen de la ejecución.
export function avisarContraste(etiqueta, avisos) {
  if (!avisos.length) return;
  const texto = `Aviso de accesibilidad (contraste) en ${etiqueta}:\n${avisos.map((a) => `  - ${a}`).join("\n")}`;
  console.log(texto);
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n**Contraste (aviso) en ${etiqueta}**\n\n${avisos.map((a) => `- \`${a}\``).join("\n")}\n`); } catch {}
  }
}
