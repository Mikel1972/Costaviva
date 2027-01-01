// scripts/oleaje-reglas/indicios.mjs — baja los avisos costeros de Meteoalarm
// (España y Portugal; Atom público, sin clave) y deja <salida>/costeros.json
// para fuentes-gratuitas avisos/costeros.json (aviso-temporal.yml, cada 3 h).
// Sin IA. Indicio, nunca regla: functions/_lib/indicios-costa.js.
// Uso: node scripts/oleaje-reglas/indicios.mjs <directorio_salida>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FEEDS_METEOALARM, ATRIBUCION_METEOALARM, avisosCosterosDesdeAtom } from "../../functions/_lib/indicios-costa.js";
import { fetchConTiempo, TIEMPO } from "../../functions/_lib/fetch-con-tiempo.js";

const salida = process.argv[2];
if (!salida) { console.error("Uso: indicios.mjs <directorio_salida>"); process.exit(2); }
const zonas = {};
let ok = 0;
for (const [pais, url] of Object.entries(FEEDS_METEOALARM)) {
  try {
    const r = await fetchConTiempo(url, { headers: { "user-agent": "costaviva-robot-indicios" } }, TIEMPO.proveedor);
    if (!r.ok) { console.log(`::warning::Meteoalarm ${pais}: HTTP ${r.status}`); continue; }
    Object.assign(zonas, avisosCosterosDesdeAtom(await r.text()));
    ok++;
  } catch (e) { console.log(`::warning::Meteoalarm ${pais}: ${e.message}`); }
}
if (!ok) { console.log("::warning::Sin avisos de Meteoalarm: no se escribe nada."); process.exit(0); }
mkdirSync(salida, { recursive: true });
writeFileSync(join(salida, "costeros.json"), JSON.stringify({ generado: new Date().toISOString(), atribucion: ATRIBUCION_METEOALARM, zonas }) + "\n");
console.log(`Avisos costeros: ${Object.keys(zonas).length} zonas con aviso.`);
