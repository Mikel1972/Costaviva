// functions/vacia-el-mar/index.js — /vacia-el-mar ya no es una página: hay
// una por zona e idioma (2026-12-12, Mikel). /vacia-el-mar y
// /vacia-el-mar?zona=<id>&m=<metros> (los enlaces del prototipo) llevan con
// un 301 a la de la zona (functions/_lib/vacia-el-mar.js).
import { destinoVaciaElMar } from "../_lib/vacia-el-mar.js";

export function onRequestGet({ request }) {
  const url = new URL(request.url);
  return new Response(null, { status: 301, headers: { location: destinoVaciaElMar(url.search), "cache-control": "public, max-age=3600" } });
}
export const onRequestHead = onRequestGet;
