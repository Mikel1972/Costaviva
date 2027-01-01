// scripts/oleaje-camaras/vigia-encuadre.mjs — vigía de las cámaras de oleaje
// que no reconocen su encuadre (2027-01-01, Mikel: «he visto las olas de
// Donostia en nuestras cámaras y la app dice 4,5 metros»).
//
// Por qué: desde el 10/12 Donostia salía «otro_encuadre» en 305 de 324
// lecturas, y Getaria, Mutriku u Orio casi igual, sin que nadie se enterara:
// el robot de espuma corría «bien» cada 30 min, pero no medía. Sin lectura de
// cámara, /prevision se queda con el coeficiente de costa, y con mar grande
// fuera de calibración eso es el mar abierto.
//
// Regla: en las últimas 48 h, una cámara con al menos MIN_LECTURAS lecturas y
// más de un 80 % «otro_encuadre» o «dudosa» está en rojo; también una cámara
// sin ninguna lectura en 48 h mientras las demás sí tienen (stream caído o
// movido: Getaria desde el 28/12). Sin IA: lee datos-robots/oleaje-camaras/
// espuma.jsonl, que ya está en el repo. El workflow vigia-encuadre-camaras.yml
// abre o comenta el Issue (le llega a Mikel por email) y lo cierra solo.
//
// Uso: node scripts/oleaje-camaras/vigia-encuadre.mjs [espuma.jsonl]
//   stdout: cuerpo del Issue (vacío si todo va bien); código 1 si hay alguna en rojo.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const HORAS_VIGIA = 48;
export const UMBRAL_MALAS = 0.8;
export const MIN_LECTURAS = 12;
export const ESTADOS_MALOS = new Set(["otro_encuadre", "dudosa"]);

// lineas: filas de espuma.jsonl; camaras: ids que deberían medirse.
export function camarasSinEncuadre(lineas, camaras, { ahora = Date.now(), horas = HORAS_VIGIA, umbral = UMBRAL_MALAS, minLecturas = MIN_LECTURAS } = {}) {
  const desde = ahora - horas * 3600e3;
  const por = {};
  let total = 0;
  for (const l of lineas || []) {
    const t = Date.parse(l?.fecha);
    if (!l?.camara || !Number.isFinite(t) || t < desde || t > ahora + 3600e3) continue;
    const p = (por[l.camara] ||= { n: 0, malas: 0, estados: {}, ultimaOk: null });
    p.n++;
    total++;
    p.estados[l.estado] = (p.estados[l.estado] || 0) + 1;
    if (ESTADOS_MALOS.has(l.estado)) p.malas++;
    if (l.estado === "ok" && (!p.ultimaOk || l.fecha > p.ultimaOk)) p.ultimaOk = l.fecha;
  }
  const rojas = [];
  for (const id of camaras) {
    const p = por[id];
    if (!p) {
      if (total > 0) rojas.push({ camara: id, motivo: "sin_lecturas", n: 0, malas: 0, proporcion: null, estados: {} });
      continue;
    }
    if (p.n < minLecturas) continue;
    const proporcion = p.malas / p.n;
    if (proporcion > umbral) rojas.push({ camara: id, motivo: "sin_encuadre", n: p.n, malas: p.malas, proporcion: +proporcion.toFixed(3), estados: p.estados, ultimaOk: p.ultimaOk });
  }
  return rojas;
}

// Cuerpo del Issue (repo público: solo ids de cámara, números y estados).
export function cuerpoVigia(rojas, { runUrl = "", horas = HORAS_VIGIA } = {}) {
  if (!rojas.length) return "";
  const filas = rojas.map((r) =>
    r.motivo === "sin_lecturas"
      ? `| ${r.camara} | sin ninguna lectura | — | stream caído o movido: revisar la URL en camaras.mjs |`
      : `| ${r.camara} | ${Math.round(r.proporcion * 100)} % (${r.malas}/${r.n}) | ${r.ultimaOk ? r.ultimaOk.slice(0, 16).replace("T", " ") + " UTC" : "ninguna"} | ${Object.entries(r.estados).map(([e, n]) => `${e} ${n}`).join(", ")} |`
  );
  return [
    `Cámaras de oleaje que no miden en las últimas ${horas} h (más de un ${Math.round(UMBRAL_MALAS * 100)} % «otro_encuadre»/«dudosa», o sin lecturas).`,
    "",
    "Sin lectura de cámara, /prevision usa el coeficiente de costa y, con mar grande fuera de calibración, el mar abierto.",
    "",
    "| Cámara | Sin encuadre | Última «ok» | Estados |",
    "|---|---|---|---|",
    ...filas,
    "",
    "Qué hacer: mirar fotogramas de la ronda de la cámara (el encuadre cambió o hay uno nuevo) y añadir la referencia con `zonaHuella` en `scripts/oleaje-camaras/camaras.mjs` (ver CLAUDE.md, «Encuadres que no se reconocen con temporal»).",
    runUrl ? `\nEjecución: ${runUrl}` : "",
  ].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { CAMARAS } = await import("./camaras.mjs");
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const fichero = process.argv[2] || join(raiz, "datos-robots", "oleaje-camaras", "espuma.jsonl");
  const lineas = [];
  for (const l of readFileSync(fichero, "utf8").split("\n")) {
    if (!l) continue;
    try { lineas.push(JSON.parse(l)); } catch { /* línea rota: se ignora */ }
  }
  const rojas = camarasSinEncuadre(lineas, Object.keys(CAMARAS));
  process.stdout.write(cuerpoVigia(rojas, { runUrl: process.env.RUN_URL || "" }));
  for (const r of rojas) console.error(`${r.camara}: ${r.motivo} ${r.malas}/${r.n}`);
  process.exit(rojas.length ? 1 : 0);
}
