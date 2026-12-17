// Formato «vacia» (2026-12-13, Mikel: prioridad del robot). El reel «Vacía el
// mar» de una zona con página propia (functions/_lib/vacia-el-mar.js): el mar
// se vacía en 3D, la cámara baja al rasgo más llamativo con su profundidad
// real, llega a un puerto con el mar a una cota real y el mar vuelve. Caso
// real: el de la costa vasca (13/12) hizo 2.864 reproducciones en 4 h 40,
// 15 guardados, 7 clics al enlace de la bio y las 2 primeras altas orgánicas
// desde Instagram; el del mapa de temperatura, ~2.300 y 0 clics.
//
// Sin descargas: los datos de la zona ya están en assets/vacia-el-mar/zonas/.
// Se graba en Actions con Chromium y WebGL por software (SwiftShader):
// scripts/vacia-el-mar/grabar-reel.mjs (fotograma a fotograma, ~15-25 min)
// y scripts/vacia-el-mar/montar-reel.mjs (rótulos, cierre y música).
//
// Cadencia (Mikel, 13/12: «lo de vaciar, no todas seguidas»): puntuación de
// partida la más alta, pero como mucho 1 de cada 3 borradores del mercado
// (luego nunca dos seguidos) y uno cada 7 días (calendario.mjs: cuota y
// cadaDias). Una zona se hace una sola vez (el vídeo sería el mismo).
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { ZONAS_REEL, rotulos, masDe, portadaMs } from "../../../vacia-el-mar/guiones.mjs";
import { paginaDeZona } from "../../../../functions/_lib/vacia-el-mar.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
// Zonas con reel ya publicado a mano (13/12 la vasca, 14/12 Hauraki).
export const HECHAS = ["vasco", "hauraki"];
export const PRIOR = 1.5;
export const CUOTA = { max: 1, ventana: 3 };
export const CADA_DIAS = 7;

export function cifras(zona) {
  const id = zona.vacia;
  const pagina = paginaDeZona(id);
  if (!pagina || !ZONAS_REEL[id]) throw new Error(`${zona.id}: sin página o sin guion de «Vacía el mar»`);
  const D = JSON.parse(readFileSync(join(RAIZ, "assets/vacia-el-mar/zonas", `${id}.json`), "utf8"));
  const R = rotulos(id, D, pagina.ruta);
  // portadaMs: fotograma de portada en Instagram (fondo ya vacío, con etiquetas).
  return { zonaVacia: id, ruta: pagina.ruta, idioma: D.idioma, fondo_m: D.min_m, portadaMs: portadaMs(id), ...R };
}

export function guion(c, zona) {
  if (!c || c.idioma !== zona.idioma) return null;
  return { formato: "vacia", zona: zona.id, idioma: zona.idioma, gancho: "vaciar", zonaVacia: c.zonaVacia, rotulos: c.rotulos, cierre: c.cierre };
}

export function pie(g, zona, c, { campana, red = "instagram" }) {
  const es = g.idioma === "es", pt = g.idioma === "pt";
  const Z = ZONAS_REEL[c.zonaVacia];
  const enlace = `costaviva.org${c.ruta}?utm_source=${red}&utm_medium=social&utm_campaign=${campana}`;
  const historia = Z.historia.replace("{rasgo}", masDe(c.rasgo.alt_m, g.idioma));
  const tags = pt ? ["#pesca", "#pescadesportiva", "#pescaemportugal", ...zona.hashtags, "#costaviva"] : es ? ["#pesca", "#pescadesdecosta", "#pescaenbarco", ...zona.hashtags, "#costaviva"] : ["#fishing", "#nzfishing", "#boatfishing", ...zona.hashtags, "#costaviva"];
  // Português europeu (2026-12-13, mercado de Portugal).
  const lineas = pt
    ? [
        `O que há debaixo d${c.sitio}? 🌊`,
        historia,
        "São dados reais do fundo, em 3D. Experimente: esvazie o mar com o dedo e procure o seu pesqueiro 👇",
        `🔗 ${enlace}${red === "instagram" ? " (ou na ligação da bio)" : ""}`,
        "Qual foi a maior profundidade a que já pescou?",
        "Envie a quem pesca consigo 🎣",
        `Relevo exagerado na vertical. Não serve para navegar.\nDados: ${Z.datos}.`,
        [...new Set(tags)].join(" "),
      ]
    : es
    ? [
        `¿Qué hay bajo ${c.sitio}? 🌊`,
        historia,
        "Son datos reales del fondo, en 3D. Pruébalo tú: baja el mar con el dedo y busca tu zona de pesca 👇",
        `🔗 ${enlace}${red === "instagram" ? " (o en el enlace de la bio)" : ""}`,
        "¿Hasta qué profundidad has pescado tú?",
        "Mándaselo a quien pesca contigo 🎣",
        `Relieve exagerado en vertical. No sirve para navegar.\nDatos: ${Z.datos}.`,
        [...new Set(tags)].join(" "),
      ]
    : [
        `What's under ${c.sitio}? 🌊`,
        historia,
        "It's real seafloor data, in 3D. Try it yourself: drain the sea with your finger and find your fishing spot 👇",
        `🔗 ${enlace}${red === "instagram" ? " (or tap the link in bio)" : ""}`,
        "What's the deepest you've ever fished?",
        "Send this to your fishing buddy 🎣",
        `Vertical relief exaggerated. Not for navigation.\nData: ${Z.datos}.`,
        [...new Set(tags)].join(" "),
      ];
  return lineas.join("\n\n");
}

export function porque(g, c) {
  return [
    `«Vacía el mar» de ${c.zonaVacia} (página ${c.ruta}): fondo a ${Math.round(c.fondo_m)} m; rótulo del rasgo con la profundidad real de la etiqueta «${c.rasgo.texto}» (${Math.round(c.rasgo.alt_m)} m); en ${c.lugarPuerto} el mar está a ${c.nivelPuerto} m en el guion.`,
    "Grabado en Actions con WebGL por software (grabar-reel.mjs + montar-reel.mjs). Revisa la hoja: foto nítida en el puerto, mar opaco al principio y lleno al final.",
  ];
}

// Graba el vídeo mudo y lo monta con rótulos, cierre y música.
export function renderizar({ guion: g, salida, hoja, semilla = 0 }) {
  const tmp = join(process.env.RUNNER_TEMP || tmpdir(), `vacia-${g.zonaVacia}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const mudo = join(tmp, "mudo.mp4");
  execFileSync(process.execPath, [join(RAIZ, "scripts/vacia-el-mar/grabar-reel.mjs"), g.zonaVacia, mudo], { stdio: "inherit" });
  execFileSync(process.execPath, [join(RAIZ, "scripts/vacia-el-mar/montar-reel.mjs"), g.zonaVacia, mudo, salida, "--hoja", hoja, "--semilla", String(semilla)], { stdio: "inherit" });
}

export default {
  id: "vacia",
  nombre: { es: "vacía el mar", en: "drain the sea", pt: "esvazie o mar" },
  prior: PRIOR,
  cuota: CUOTA,
  cadaDias: CADA_DIAS,
  unaVezPorZona: true,
  // Solo zonas con el guion revisado a ojo (guiones.mjs, `revisado`).
  zonas: (z) => !!z.vacia && !HECHAS.includes(z.vacia) && !!ZONAS_REEL[z.vacia]?.revisado && !!paginaDeZona(z.vacia),
  cifras,
  guion,
  pie,
  porque,
  renderizar,
  clip: "vacia-el-mar",
};
