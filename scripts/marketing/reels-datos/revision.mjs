// scripts/marketing/reels-datos/revision.mjs — lo aprendido de los reels,
// comprobado por el robot en cada borrador (2026-12-17, Mikel: «Que el robot
// aprenda»). Sin IA: unos pocos fotogramas del MP4 (ffmpeg) y cuentas de
// píxeles. Si algo falla, el borrador NO sale (el robot se para con el
// motivo); en un ensayo, se avisa. Lógica pura: test/reels-revision.test.js.
//
// Reglas (CLAUDE.md, «Lecciones de los reels»):
//   1. Gancho visible desde el fotograma 0: arriba, letras claras sobre la
//      banda oscura (Cantabria v1/v4: fotograma 0 sin texto, 8 espectadores
//      en 30 min, borrado).
//   2. El primer fotograma no es mar vacío de un solo color.
//   3. Cierre de 2 s como mucho (la retención caía en el cierre).
//   4. Portada elegida (portadaMs o portadaUrl en la pieza).
//   5. «Vacía el mar»: nada de más de 3 s seguidos de fotogramas casi de un
//      solo color (la cámara metida en el cañón, por debajo de los bordes,
//      todo azul oscuro: Cantabria v5 perdía a la gente ahí). Mejor la cámara
//      por encima del cañón, viendo costa y cañón.
import { execFileSync } from "node:child_process";

// Umbrales comprobados con los MP4 reales del 14-29/12 (los de texto en el
// fotograma 0 dan ≥ 3 % de blanco y ≥ 83 % de oscuro arriba; los que no, 0 %).
export const U = {
  arriba: 0.22,          // franja de arriba donde va la pregunta (fracción del alto)
  blancoMin: 0.01,       // fracción mínima de píxeles casi blancos (letras)
  oscuroMin: 0.5,        // fracción mínima de píxeles oscuros (banda del gancho)
  familiaMono: 0.95,     // un fotograma «de un solo color»: ≥ 95 % de una familia de color…
  desviacionMono: 25,    // …y luminancia casi lisa (desviación < 25 de 255)
  monoMaxS: 3,           // como mucho 3 s seguidos así (vacia)
  cierreMaxS: 2.05,      // cola quieta (cierre) como mucho ~2 s
  diferenciaQuieto: 4,   // diferencia media (0-255) por debajo de la cual dos fotogramas son «el mismo»
};

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// Familia de color: 0 azul, 1 rojo-naranja, 2 verde-amarillo, 3 gris.
export function familia(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx - mn < 25) return 3;
  if (b === mx) return 0;
  if (r === mx && (g < r * 0.85 || g >= b)) return 1;
  return 2;
}

// rgb: Uint8Array RGB de w×h. ¿Hay letras arriba (claras sobre banda oscura)?
export function textoArriba(rgb, w, h) {
  let blanco = 0, oscuro = 0, n = 0;
  for (let y = 0; y < Math.floor(h * U.arriba); y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
    n++;
    if (r > 215 && g > 215 && b > 215) blanco++;
    if (lum(r, g, b) < 70) oscuro++;
  }
  return { blanco: blanco / n, oscuro: oscuro / n, ok: blanco / n >= U.blancoMin && oscuro / n >= U.oscuroMin };
}

// ¿Fotograma casi de un solo color? Se mira el centro (sin la banda de
// rótulos de arriba ni el contador de abajo).
export function unSoloColor(rgb, w, h) {
  const fam = [0, 0, 0, 0];
  let s = 0, s2 = 0, n = 0;
  for (let y = Math.floor(h * 0.25); y < Math.floor(h * 0.85); y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
    const l = lum(r, g, b);
    s += l; s2 += l * l; n++;
    fam[familia(r, g, b)]++;
  }
  const dominante = Math.max(...fam) / n, desviacion = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2));
  return { dominante, desviacion, mono: dominante >= U.familiaMono && desviacion < U.desviacionMono };
}

// Tramo más largo (s) de fotogramas mono. marcos: [{ t, mono }] cada `paso` s.
export function tramoMono(marcos, paso) {
  let mejor = { s: 0, desde: null }, actual = 0, desde = null;
  for (const m of marcos) {
    if (m.mono) { if (!actual) desde = m.t; actual++; if (actual * paso > mejor.s) mejor = { s: +(actual * paso).toFixed(2), desde }; }
    else actual = 0;
  }
  return mejor;
}

// Segundos de cola quieta (el cierre): diferencias medias entre cada
// fotograma de la cola y el último. difs: de atrás adelante.
export function colaQuieta(difs, paso) {
  let k = 0;
  while (k < difs.length && difs[k] <= U.diferenciaQuieto) k++;
  return +((k + 1) * paso).toFixed(2);
}

// Lista de problemas (vacía = el borrador puede salir).
//   m: { primero: {texto, color}, colaS, marcos: [{t, mono}], paso, duracionS }
export function revisar({ pieza = {}, formato, m }) {
  const p = [];
  if (!m.primero.texto.ok) p.push(`Fotograma 0 sin el gancho: arriba no hay letras sobre la banda oscura (blanco ${(m.primero.texto.blanco * 100).toFixed(1).replace(".", ",")} %, oscuro ${(m.primero.texto.oscuro * 100).toFixed(0)} %). La pregunta tiene que estar entera desde el primer fotograma, sin fundido (Cantabria v1: 8 espectadores en 30 min).`);
  if (m.primero.color.mono) p.push(`El primer fotograma es casi de un solo color (${(m.primero.color.dominante * 100).toFixed(0)} % del mismo color, desviación ${m.primero.color.desviacion.toFixed(0)}): mar vacío. Tiene que enseñar ya el fondo o la costa.`);
  if (m.colaS > U.cierreMaxS) p.push(`Cierre de ${m.colaS.toFixed(1).replace(".", ",")} s: como mucho 2 s (la retención cae en el cierre).`);
  const portada = (typeof pieza.portadaUrl === "string" && pieza.portadaUrl) || Number.isFinite(pieza.portadaMs);
  if (!portada) p.push("Sin portada elegida (portadaMs o portadaUrl): Instagram usaría el fotograma 0.");
  if (formato === "vacia") {
    // Sin la cola (cierre, un fondo liso a propósito).
    const cuerpo = m.marcos.filter((x) => x.t < (m.duracionS ?? Infinity) - m.colaS - 0.25);
    const t = tramoMono(cuerpo, m.paso);
    if (t.s > U.monoMaxS) p.push(`«Vacía el mar»: ${t.s.toFixed(1).replace(".", ",")} s seguidos (desde el segundo ${String(t.desde).replace(".", ",")}) de fotogramas casi de un solo color: la cámara va metida en el cañón, por debajo de los bordes, y solo se ve azul (Cantabria v5 perdía a la gente ahí). Como mucho ${U.monoMaxS} s: mejor la cámara por encima del cañón, viendo costa y cañón (guiones.mjs).`);
  }
  return p;
}

// ── Lectura del MP4 (ffmpeg) ──────────────────────────────────────────────
function crudo(args, max = 4e8) {
  return execFileSync("ffmpeg", ["-v", "error", ...args, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: max });
}

export function medirVideo(mp4, { paso = 0.5, pasoCola = 0.1 } = {}) {
  const duracionS = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4], { encoding: "utf8" }));
  const W0 = 216, H0 = 384;
  const f0 = crudo(["-i", mp4, "-frames:v", "1", "-vf", `scale=${W0}:${H0}`]);
  const primero = { texto: textoArriba(f0, W0, H0), color: unSoloColor(f0, W0, H0) };
  const W = 36, H = 64, N = W * H * 3;
  const todo = crudo(["-i", mp4, "-vf", `fps=${1 / paso},scale=${W}:${H}`]);
  const marcos = [];
  for (let k = 0; k * N < todo.length; k++) marcos.push({ t: +(k * paso).toFixed(2), mono: unSoloColor(todo.subarray(k * N, (k + 1) * N), W, H).mono });
  const Wc = 54, Hc = 96, Nc = Wc * Hc * 3;
  const cola = crudo(["-sseof", "-4", "-i", mp4, "-vf", `fps=${1 / pasoCola},scale=${Wc}:${Hc}`]);
  const n = Math.floor(cola.length / Nc);
  const ultimo = cola.subarray((n - 1) * Nc, n * Nc);
  const difs = [];
  for (let k = n - 2; k >= 0; k--) {
    const f = cola.subarray(k * Nc, (k + 1) * Nc);
    let s = 0;
    for (let i = 0; i < Nc; i++) s += Math.abs(f[i] - ultimo[i]);
    difs.push(s / Nc);
  }
  return { duracionS: +duracionS.toFixed(2), primero, marcos, paso, colaS: colaQuieta(difs, pasoCola) };
}
