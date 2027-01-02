// scripts/seo/oportunidades.mjs — oportunidades SEO por página (2027-01-02,
// CBD), SIN IA y sin red. Lee datos-robots/seo/gsc-consultas.json (28 días,
// lo deja gsc-palabras.mjs) y datos-robots/seo/medidas.json, y escribe
// datos-robots/seo/oportunidades.json (privado: datos-robots/ no se sirve).
//
// Para cada página con impresiones en posición media 4-20:
//   oportunidad = impresiones × (CTR de referencia para su posición − CTR real)
// El CTR de referencia es una curva aproximada y prudente (CTR_REFERENCIA),
// no una verdad: sirve para ordenar, no para prometer clics.
// Marca `tocada` las páginas con una medida de medidas.json de los últimos
// DIAS_SIN_TOCAR días (no se vuelven a tocar hasta medir) y da, si la hay,
// la semana completa más reciente (consultas_semana) frente a la media de
// los 28 días (posible caída).
// Lo corre indexacion-google.yml después de a-un-paso.mjs. Dueño: CBD (SEO).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { agregarPorPagina } from "./a-un-paso.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ENTRADA = join(RAIZ, "datos-robots", "seo", "gsc-consultas.json");
export const MEDIDAS = join(RAIZ, "datos-robots", "seo", "medidas.json");
export const SALIDA = join(RAIZ, "datos-robots", "seo", "oportunidades.json");
export const DIAS_SIN_TOCAR = 21;
export const MAX_PAGINAS = 25;

// CTR de referencia por posición redondeada (aprox., prudente).
export const CTR_REFERENCIA = { 1: 28, 2: 15, 3: 11, 4: 8, 5: 6, 6: 5, 7: 4, 8: 3, 9: 2.5, 10: 2 };
export const ctrReferencia = (pos) => CTR_REFERENCIA[Math.max(1, Math.round(pos))] ?? (pos <= 15 ? 1.5 : 0.8);

// Una medida «de plantilla» (patrón con comodines: ^/en/tides/nz-[a-z0-9-]+$)
// cambia todas las páginas de un tipo a la vez: no cuenta como «tocada»,
// solo se apunta en `plantilla`. Las que nombran páginas concretas, sí.
export const esDePlantilla = (patron) => /[[*+]/.test(patron) || !patron.endsWith("$");

export function tocadas(medidas, hoy) {
  const limite = new Date(Date.parse(`${hoy}T00:00:00Z`) - DIAS_SIN_TOCAR * 864e5).toISOString().slice(0, 10);
  return (medidas?.medidas || []).filter((m) => m.fecha && m.fecha >= limite && Array.isArray(m.paginas))
    .flatMap((m) => m.paginas.map((p) => ({ id: m.id, fecha: m.fecha, re: new RegExp(p), plantilla: esDePlantilla(p) })));
}

export function calcular(gsc, medidas, hoy = new Date().toISOString().slice(0, 10)) {
  const recientes = tocadas(medidas, hoy);
  const semana = new Map(agregarPorPagina(gsc?.consultas_semana?.filas || []).map((p) => [p.ruta, p]));
  const r1 = (x) => Math.round(x * 10) / 10;
  const paginas = agregarPorPagina(gsc?.consultas || [])
    .filter((p) => p.posicion >= 4 && p.posicion <= 20 && p.impresiones >= 20)
    .map((p) => {
      const ref = ctrReferencia(p.posicion);
      const encaja = recientes.filter((x) => x.re.test(p.ruta));
      const m = encaja.find((x) => !x.plantilla);
      const plantilla = [...new Set(encaja.filter((x) => x.plantilla).map((x) => x.id))];
      const s = semana.get(p.ruta);
      return {
        ruta: p.ruta, impresiones: p.impresiones, clics: p.clics, posicion: p.posicion, ctr: p.ctr,
        ctr_referencia: ref,
        oportunidad: r1(Math.max(0, ref - p.ctr) / 100 * p.impresiones),
        tocada: m ? { medida: m.id, fecha: m.fecha } : null,
        plantilla,
        semana: s ? { semana: gsc.consultas_semana.semana, impresiones: s.impresiones, clics: s.clics, posicion: s.posicion, cambio_posicion: r1(s.posicion - p.posicion) } : null,
        consultas: p.consultas.slice(0, 4),
      };
    })
    .filter((p) => p.oportunidad > 0)
    .sort((a, b) => b.oportunidad - a.oportunidad || a.ruta.localeCompare(b.ruta))
    .slice(0, MAX_PAGINAS);
  return {
    descripcion: "Páginas ordenadas por oportunidad = impresiones × (CTR de referencia de su posición − CTR real), posición 4-20 y 20+ impresiones, 28 días de Search Console. `tocada`: tiene una medida propia de los últimos 21 días (medir antes de volver a tocar); `plantilla`: medidas de los últimos 21 días que cambiaron todas las páginas de su tipo. Lo escribe scripts/seo/oportunidades.mjs (sin IA).",
    generado: new Date().toISOString(),
    hasta: gsc?.hasta || null,
    paginas,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(ENTRADA)) { console.log("Sin gsc-consultas.json: nada que hacer."); process.exit(0); }
  const gsc = JSON.parse(readFileSync(ENTRADA, "utf8"));
  const medidas = existsSync(MEDIDAS) ? JSON.parse(readFileSync(MEDIDAS, "utf8")) : { medidas: [] };
  const out = calcular(gsc, medidas);
  writeFileSync(SALIDA, JSON.stringify(out, null, 1) + "\n");
  console.log(`Oportunidades SEO: ${out.paginas.length} páginas (${out.paginas.filter((p) => !p.tocada).length} sin tocar).`);
  for (const p of out.paginas.filter((x) => !x.tocada).slice(0, 5)) console.log(`  ${p.ruta}: ${p.impresiones} impr., pos. ${p.posicion}, CTR ${p.ctr} % (ref. ${p.ctr_referencia} %)`);
}
