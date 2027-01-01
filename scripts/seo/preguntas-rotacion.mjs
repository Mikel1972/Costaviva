// scripts/seo/preguntas-rotacion.mjs — escribe
// datos-robots/seo/preguntas-rotacion.json: qué preguntas enseña cada ficha
// de especie en cada periodo de 14 días (del primero al siguiente al actual).
// Es lo mismo que calcula la página (functions/_lib/seo/preguntas-especie.js),
// dejado por escrito para el análisis y para quien quiera mirarlo. Sin IA ni
// red. Sin datos/especies-preguntas.json, lo dice y no escribe nada.
//   node scripts/seo/preguntas-rotacion.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { periodo, PERIODO_INICIO, PERIODO_DIAS, POR_PAGINA } from "../../functions/_lib/seo/preguntas-especie.js";
import { tablaRotacion } from "./preguntas-lib.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const FICHERO_PREGUNTAS = join(RAIZ, "datos", "especies-preguntas.json");
export const SALIDA_ROTACION = join(RAIZ, "datos-robots", "seo", "preguntas-rotacion.json");

export function generarRotacion(hoyISO = new Date().toISOString().slice(0, 10)) {
  if (!existsSync(FICHERO_PREGUNTAS)) return null;
  const preguntas = JSON.parse(readFileSync(FICHERO_PREGUNTAS, "utf8"));
  const especies = JSON.parse(readFileSync(join(RAIZ, "assets", "datos", "especies.json"), "utf8")).especies;
  const actual = periodo(hoyISO);
  const periodos = Array.from({ length: actual + 2 }, (_, i) => i);
  return { generado: hoyISO, inicio: PERIODO_INICIO, dias_por_periodo: PERIODO_DIAS, por_pagina: POR_PAGINA, periodo_actual: actual, especies: tablaRotacion(preguntas, especies, periodos) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = generarRotacion();
  if (!r) {
    console.log("preguntas-rotacion: todavía no hay datos/especies-preguntas.json; nada que escribir.");
  } else {
    mkdirSync(dirname(SALIDA_ROTACION), { recursive: true });
    writeFileSync(SALIDA_ROTACION, JSON.stringify(r, null, 1) + "\n");
    console.log(`preguntas-rotacion: ${Object.keys(r.especies).length} especies, periodo actual ${r.periodo_actual}.`);
  }
}
