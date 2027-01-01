#!/usr/bin/env node
// Vigía de esquema: compara el estado real de producción contra el baseline
// revisado, y avisa de cualquier diferencia que nadie haya aprobado.
//
// Portado de Pólizas.ai (.github/scripts/check-schema-drift.js, 2026-09-14).
// Desde 2027-01-01 compara también el using/with check de cada política, las
// funciones SECURITY DEFINER, Storage y los requisitos de comun (D15). La
// lógica está en esquema-logica.mjs (test/vigia-esquema.test.js).
//
// Uso: node comprobar-esquema.mjs <live.json> <baseline.json> <dir migraciones>
//        [--excepciones supabase/excepciones-seguridad.json] [--propuesta salida.json]
//
// supabase/baseline-seguridad.json es el "estado conocido y revisado". Se
// actualiza SOLO en el mismo commit que la migración que lo causa. Para no
// escribir el using/with check a mano, el workflow deja el baseline
// propuesto (estado vivo) como artefacto `baseline-propuesto`.

import fs from "node:fs";
import path from "node:path";
import { comparar, propuestaBaseline, normalizarTablas } from "./esquema-logica.mjs";

const args = process.argv.slice(2);
const opcion = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
const rutaExcepciones = opcion("--excepciones");
const rutaPropuesta = opcion("--propuesta");
const [rutaLive, rutaBaseline, dirMigraciones] = args;

const live = JSON.parse(fs.readFileSync(rutaLive, "utf8"));
if (rutaPropuesta) fs.writeFileSync(rutaPropuesta, JSON.stringify(propuestaBaseline(live), null, 2) + "\n");

// Arranque: sin baseline no hay nada contra qué comparar. Se crea con el
// estado actual y se dice MUY claro que no lo ha revisado nadie.
if (!fs.existsSync(rutaBaseline)) {
  fs.mkdirSync(path.dirname(rutaBaseline), { recursive: true });
  fs.writeFileSync(rutaBaseline, JSON.stringify(propuestaBaseline(live), null, 2) + "\n");
  console.log("BASELINE_CREADO");
  console.log(`Creado ${rutaBaseline} con el estado actual de producción (${normalizarTablas(live.tablas).length} tablas). NADIE lo ha revisado todavía.`);
  process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(rutaBaseline, "utf8"));
let ficheros = [];
try { ficheros = fs.readdirSync(dirMigraciones); } catch (e) { console.log(`- No se pudo leer ${dirMigraciones} (${e.message}).`); process.exit(1); }
const excepciones = rutaExcepciones && fs.existsSync(rutaExcepciones) ? JSON.parse(fs.readFileSync(rutaExcepciones, "utf8")).excepciones || [] : [];

const { avisos, faltan, notas, sobran } = comparar(live, baseline, { ficherosMigraciones: ficheros, excepciones });

// Secciones que el baseline aún no tiene (transición del 2027-01-01) y
// expresiones de políticas sin guardar: aviso, no rojo. Se arreglan
// copiando el artefacto `baseline-propuesto` tras revisarlo.
for (const s of faltan) console.log(`::warning::El baseline no tiene aún la sección "${s}": revisa el artefacto baseline-propuesto y cópiala en supabase/baseline-seguridad.json.`);
if (notas.length) console.log(`::warning::${notas.length} políticas del baseline sin su using/with check guardado (p. ej. ${notas[0]}). Copiarlas del artefacto baseline-propuesto.`);
for (const s of sobran) console.log(`NOTA: ${s}`);

if (!avisos.length) {
  console.log(`Sin cambios sin revisar: ${normalizarTablas(live.tablas).length} tablas, ${(live.funciones || []).length} funciones definer y ${(live.migraciones || []).length} migraciones cuadran con el baseline.`);
  process.exit(0);
}
console.log("DIFERENCIAS_ENCONTRADAS");
for (const a of avisos) console.log(`- ${a}`);
process.exit(1);
