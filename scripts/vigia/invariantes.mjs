// scripts/vigia/invariantes.mjs — lee la salida de invariantes-query.sql y
// sale con 1 si alguna invariante está rota. Uso: node invariantes.mjs f.json
import { readFileSync } from "node:fs";
import { evaluarInvariantes, textoInvariantes } from "./invariantes-logica.mjs";

let datos = {};
try { datos = JSON.parse(readFileSync(process.argv[2], "utf8").trim() || "{}"); } catch (e) { console.log(`La salida de la consulta no es JSON (${e.message}).`); }
const r = evaluarInvariantes(datos);
console.log(textoInvariantes(r));
process.exit(r.ok ? 0 : 1);
