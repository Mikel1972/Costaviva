// scripts/vigia/consultar-bd.mjs — paso de consultar-bd.yml.
//   node consultar-bd.mjs comprobar <fichero.sql>     → sale 1 si no es admisible
//   node consultar-bd.mjs tabla <salida.csv>          → Markdown limpio por stdout
import { readFileSync } from "node:fs";
import { comprobarConsulta, csvATabla } from "./consulta-segura.mjs";

const [, , modo, fichero] = process.argv;
if (modo === "comprobar") {
  const motivo = comprobarConsulta(readFileSync(fichero, "utf8"));
  if (motivo) { console.log(`::error::Consulta rechazada: ${motivo}`); process.exit(1); }
  console.log("Consulta admitida (solo lectura).");
} else if (modo === "tabla") {
  console.log(csvATabla(readFileSync(fichero, "utf8")));
} else {
  console.log("uso: consultar-bd.mjs comprobar|tabla <fichero>");
  process.exit(2);
}
