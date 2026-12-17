// scripts/camaras/volcar-estado.mjs
//
// Volcado diario de camaras-salud.yml (sin IA, sin red): de las filas de
// camara_estado ya descargadas deja en el repo
//   datos-robots/camaras-estado.json  — las filas vigiladas, cada una con su
//     `diagnostico` (noche / averia / caida, desde cuándo y cuántos días), para
//     que la rutina de cámaras caídas no adivine «de noche» por la hora;
//   datos-robots/camaras-reserva.json — reserva, cola de reemplazo y para
//     borrar (scripts/camaras/sin-servicio.mjs).
// Uso: node scripts/camaras/volcar-estado.mjs <filas.json> [vigiladas.json]

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { calcularReserva, lugaresDeSpots } from "./sin-servicio.mjs";
import { SPOTS_NZ } from "../../functions/_lib/nz/spots-nz.js";

const raiz = new URL("../../", import.meta.url);
const leerJson = (ruta, porDefecto) => { try { return JSON.parse(readFileSync(ruta, "utf8")); } catch { return porDefecto; } };

const [ficheroFilas, ficheroVigiladas] = process.argv.slice(2);
let filas = JSON.parse(readFileSync(ficheroFilas, "utf8"));
if (!Array.isArray(filas)) throw new Error("respuesta inesperada de camara_estado");
// Solo lo que comprobar-camaras.mjs vigila hoy (incluidas las de la reserva
// que esta pasada no pidió): las filas de cámaras retiradas del código siguen
// en camara_estado y no deben salir en el parte (2026-10-11, SOCIB).
const vigiladas = new Set(ficheroVigiladas ? leerJson(ficheroVigiladas, []) : []);
if (vigiladas.size) filas = filas.filter((c) => vigiladas.has(c.spot_slug));

const lugares = lugaresDeSpots(readFileSync(new URL("functions/prevision.js", raiz), "utf8"), SPOTS_NZ);
const rutaReserva = new URL("datos-robots/camaras-reserva.json", raiz);
const res = calcularReserva(filas, { lugares, previo: leerJson(rutaReserva, null) });
const diag = new Map(res.diagnosticos.map((d) => [d.clave, d]));

mkdirSync(new URL("datos-robots/", raiz), { recursive: true });
const camaras = filas.map((c) => {
  const d = diag.get(c.spot_slug);
  return d ? { ...c, diagnostico: { estado: d.estado, desde: d.desde, dias: d.dias, texto: d.texto } } : c;
});
writeFileSync(new URL("datos-robots/camaras-estado.json", raiz),
  JSON.stringify({ generado_en: res.generado_en, fuente: "camara_estado", camaras }, null, 1) + "\n");
const { diagnosticos, ...reserva } = res;
writeFileSync(rutaReserva, JSON.stringify(reserva, null, 1) + "\n");
console.log(`Reserva: ${reserva.reserva.length}; buscando reemplazo: ${reserva.buscar_reemplazo.length}; para borrar: ${reserva.para_borrar.length}`);
