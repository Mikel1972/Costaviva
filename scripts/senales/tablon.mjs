// scripts/senales/tablon.mjs — escribe el tablón de señales (sin IA, sin red).
//   node scripts/senales/tablon.mjs [--raiz dir] [--hoy AAAA-MM-DD] [--salida dir]
// Lee lo que ya dejan otros robots en datos-robots/ (una fuente que falta se
// salta y su señal no sale) y escribe datos-robots/senales/tablon.json,
// prioridad-precision.json (la lista que leen los robots del CAD) y
// TABLON.md. Lógica: logica.mjs. Lo lanza tablon-senales.yml los lunes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { construirTablon, prioridadPrecision, fiabilidadPorZona, variablesDiario, costesPorFamilia, fechaDe, fechaDeMd, markdown, problemasPrivacidad, VERSION } from "./logica.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const arg = (k, def) => { const i = process.argv.indexOf(`--${k}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const RAIZ = arg("raiz", join(AQUI, "..", ".."));
const HOY = arg("hoy", new Date().toISOString().slice(0, 10));
const SALIDA = arg("salida", join(RAIZ, "datos-robots", "senales"));

const ruta = (r) => join(RAIZ, r);
const json = (r) => { try { return JSON.parse(readFileSync(ruta(r), "utf8")); } catch { return null; } };
const texto = (r) => { try { return readFileSync(ruta(r), "utf8"); } catch { return null; } };
// Fecha del último commit que tocó el fichero (el mapa no lleva fecha dentro).
const fechaGit = (r) => { try { return fechaDe(execFileSync("git", ["-C", RAIZ, "log", "-1", "--format=%cI", "--", r], { encoding: "utf8" }).trim()); } catch { return null; } };

// Catálogos del código (spots, boyas, cámaras, zonas de los reels): siempre
// los de este checkout; --raiz solo cambia de dónde se leen los datos.
const REPO = join(AQUI, "..", "..");
const { SPOTS, BOYAS } = await import(join(REPO, "functions", "prevision.js"));
const { CAMARAS_OLEAJE } = await import(join(REPO, "functions", "_lib", "oleaje-camaras.js"));
const zonas = JSON.parse(readFileSync(join(REPO, "scripts", "marketing", "reels-datos", "zonas.json"), "utf8")).zonas || [];

const F = {
  gsc: "datos-robots/seo/gsc-consultas.json",
  reels: "datos-robots/marketing/reels-metricas.json",
  aprendizaje: "datos-robots/marketing/reels-aprendizaje.json",
  extra: "datos-robots/marketing/aprendizaje-reels.json",
  ola: "datos-robots/oleaje-reglas/BENCHMARK.md",
  agua: "datos-robots/agua/BENCHMARK.md",
  viento: "datos-robots/viento/BENCHMARK.md",
  momentos: "datos-robots/aprendizaje/momentos-actividad.json",
  mapa: "datos-robots/robots/mapa.json",
};

const fuentes = {};
const faltan = [];
const gsc = json(F.gsc), reels = json(F.reels);
if (gsc || reels) {
  const fechas = [fechaDe(gsc?.hasta) || fechaDe(gsc?.generado), fechaDe(reels?.actualizado)].filter(Boolean).sort();
  fuentes.prioridad = {
    fuente: [gsc && F.gsc, reels && F.reels, json(F.aprendizaje) && F.aprendizaje, existsSync(ruta(F.extra)) && F.extra].filter(Boolean).join(" + "),
    fecha: fechas[0],
    valores: prioridadPrecision({ gsc, reels, aprendizaje: json(F.aprendizaje), extra: json(F.extra), spots: SPOTS, zonas, camaras: CAMARAS_OLEAJE }),
  };
} else faltan.push("prioridad de precisión (sin Search Console ni reels)");

const modulos = {};
for (const m of ["ola", "agua", "viento"]) { const md = texto(F[m]); if (md) modulos[m] = { md }; }
if (Object.keys(modulos).length) {
  const fechas = Object.values(modulos).map((x) => fechaDeMd(x.md)).filter(Boolean).sort();
  fuentes.fiabilidad = { fuente: Object.keys(modulos).map((m) => F[m]).join(" + "), fecha: fechas[0], valores: fiabilidadPorZona({ modulos, boyas: BOYAS, camaras: CAMARAS_OLEAJE, zonas }) };
} else faltan.push("promocionables (sin benchmarks)");

const momentos = json(F.momentos);
const dv = momentos ? variablesDiario(momentos) : [];
if (dv.length) fuentes.diario = { fuente: F.momentos, fecha: momentos.generado_en, nota: "Reparto en % dentro de cada variable; sin lugar, fecha ni recuentos.", valores: dv };
else faltan.push("diario (sin agregado público)");

const costes = costesPorFamilia(json(F.mapa));
if (costes) fuentes.costes = { fuente: F.mapa, fecha: fechaGit(F.mapa) || HOY, nota: "Minutos de reloj de las ejecuciones en main (30 días), no minutos facturados: el repo es público y Actions sale gratis.", valores: costes };
else faltan.push("costes (el mapa aún no trae minutos)");

const tablon = construirTablon({ hoy: HOY, fuentes });
const pp = tablon.senales.prioridad_precision;
const prioridad = pp ? {
  version: VERSION, generado: HOY, fuente: "datos-robots/senales/tablon.json (prioridad_precision)", fecha: pp.fecha, caduca: pp.caduca,
  nota: "Prior SUAVE para los robots del CAD: solo ordena qué spots, zonas o cámaras se miran o mejoran primero. No cambia ningún cálculo. Caducada = se ignora. Pesos de cámara 0-1.",
  zonas: pp.valores.zonas.map((z) => ({ zona: z.zona, puntuacion: z.puntuacion })),
  spots: pp.valores.spots.map((s) => ({ spot: s.spot, gsc_pct: s.gsc_pct, ...(s.camara ? { camara: s.camara } : {}) })),
  camaras: pp.valores.camaras,
  variables: pp.valores.variables,
} : null;
if (prioridad && problemasPrivacidad(prioridad).length) throw new Error("prioridad-precision.json no pasa la guarda de privacidad");

mkdirSync(SALIDA, { recursive: true });
writeFileSync(join(SALIDA, "tablon.json"), JSON.stringify(tablon, null, 1) + "\n");
if (prioridad) writeFileSync(join(SALIDA, "prioridad-precision.json"), JSON.stringify(prioridad, null, 1) + "\n");
writeFileSync(join(SALIDA, "TABLON.md"), markdown(tablon) + (faltan.length ? `\n## Sin señal esta semana\n\n${faltan.map((x) => `- ${x}`).join("\n")}\n` : ""));
console.log(`Tablón ${HOY}: ${Object.keys(tablon.senales).join(", ")}${faltan.length ? `; sin: ${faltan.join("; ")}` : ""}.`);
