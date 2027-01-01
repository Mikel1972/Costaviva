// scripts/fuentes/subidas-gz.mjs
// Qué se sube al bucket por cada fichero (lo usa subir-storage.mjs).
import { gzipSync } from "node:zlib";
import { PREFIJOS_GZ, PREFIJOS_SOLO_GZ } from "../../functions/_lib/instantaneas.js";

// Ficheros que las Functions leen comprimidos (2026-12-14, egress de
// Supabase; PREFIJOS_GZ en functions/_lib/instantaneas.js): además del .json
// se sube <ruta>.gz; los de PREFIJOS_SOLO_GZ, solo el .gz.
export function subidasDe(remota, cuerpo) {
  if (!remota.endsWith(".json") || !PREFIJOS_GZ.some((p) => remota.startsWith(p))) return [[remota, cuerpo]];
  const gz = [`${remota}.gz`, gzipSync(cuerpo, { level: 9 })];
  return PREFIJOS_SOLO_GZ.some((p) => remota.startsWith(p)) ? [gz] : [[remota, cuerpo], gz];
}
