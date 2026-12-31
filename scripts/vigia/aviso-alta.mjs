// scripts/vigia/aviso-alta.mjs — cuerpo del Issue del vigía del alta.
// Uso: node scripts/vigia/aviso-alta.mjs <alta.json> <visitas.txt> <url de la ejecución>
import { readFileSync } from "node:fs";
import { cuerpoAviso } from "./alta-logica.mjs";

const leer = (f, json) => { try { const t = readFileSync(f, "utf8"); return json ? JSON.parse(t) : t.trim().split("\n").pop(); } catch { return null; } };
const [, , fAlta, fVisitas, runUrl] = process.argv;
process.stdout.write(cuerpoAviso({ alta: leer(fAlta, true), visitas: leer(fVisitas, false) || null, runUrl: runUrl || "" }));
