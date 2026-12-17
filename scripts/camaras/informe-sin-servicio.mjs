// scripts/camaras/informe-sin-servicio.mjs
//
// Sección «📷 Cámaras sin servicio» del informe diario (daily-report.yml),
// sin IA y sin red: lee datos-robots/camaras-reserva.json, que deja cada
// mañana el volcado de camaras-salud.yml (scripts/camaras/volcar-estado.mjs).
// Imprime las líneas de la sección (nada si no hay ninguna cámara sin servicio).

import { readFileSync } from "node:fs";
import { lineasInforme } from "./sin-servicio.mjs";

let reserva = null;
try {
  reserva = JSON.parse(readFileSync(new URL("../../datos-robots/camaras-reserva.json", import.meta.url), "utf8"));
} catch {
  console.log("  - No hay datos-robots/camaras-reserva.json (el volcado de camaras-salud.yml aún no lo ha dejado).");
  process.exit(0);
}
const lineas = lineasInforme(reserva);
const edadH = (Date.now() - Date.parse(reserva.generado_en || "")) / 3600000;
if (!(edadH <= 30)) lineas.push(`  - ⚠️ Dato viejo: el volcado es de ${reserva.generado_en || "fecha desconocida"} (camaras-salud.yml no lo ha renovado).`);
if (lineas.length) console.log(lineas.join("\n"));
