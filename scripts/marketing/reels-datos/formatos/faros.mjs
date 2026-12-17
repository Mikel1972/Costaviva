// Formato «faros» (2026-12-13, idea 10): «Así bailan los faros de la Costa
// da Morte» (título elegido por Mikel el 17/12, Issue #873; antes «¿Sabes
// leer los faros…?»). Cada luz de costa de OpenStreetMap (etiquetas seamark:light:*,
// ODbL) destella a su ritmo real sobre el relieve oscuro, con la luna real
// de esa noche (fase e iluminación calculadas, functions/luna.js). Vídeo de
// una vez por zona (Costa da Morte, luego el Algarve y Cantabria), como
// mucho uno cada 3 semanas. Estética propia: los colores de Costaviva, la luna
// y el cierre de pesca nocturna; nada del arte de mapped.earth.
// Lógica pura: test/reels-formatos.test.js (ritmos y textos).
import { fechaLarga } from "../formato.mjs";
import { lunaCalculada } from "../../../../functions/luna.js";
import { sinCortes } from "./sst.mjs";
import { GEBCO, OSM, CONFIG, cierre, finalPie, limpio } from "./textos.mjs";

const COLORES = { white: [255, 238, 196], red: [255, 74, 60], green: [80, 255, 140], yellow: [255, 210, 70], blue: [120, 160, 255], orange: [255, 160, 60], violet: [200, 120, 255] };
const MORSE = { A: ".-", B: "-...", C: "-.-.", D: "-..", K: "-.-", N: "-.", O: "---", R: ".-.", U: "..-", W: ".--" };

// "Fl(2+1)" -> { base: "Fl", grupos: [2, 1], alterna: false }
export function caracter(texto, grupo) {
  let t = String(texto || "").trim();
  if (!t) return null;
  const alterna = /^Al\./i.test(t);
  t = t.replace(/^Al\./i, "");
  const m = /^([A-Za-z]+)(?:\(([^)]*)\))?/.exec(t);
  if (!m) return null;
  const base = m[1];
  const g = (m[2] ?? grupo ?? "").toString().trim();
  let grupos = [];
  let letra = null;
  if (base === "Mo") letra = g.toUpperCase();
  else if (g) grupos = g.split("+").map((x) => parseInt(x, 10)).filter((x) => x > 0);
  return { base, grupos, alterna, letra };
}

// "0.5+(1.5),0.5+(1.5),0.5+(6)" -> [[1, 0.5], [0, 1.5], ...] (1 = encendida)
export function secuencia(texto) {
  const fases = [];
  for (const m of String(texto || "").matchAll(/(\()?\s*([\d.]+)\s*\)?/g)) {
    const d = parseFloat(m[2]);
    if (!(d > 0)) continue;
    fases.push([m[1] ? 0 : 1, d]);
  }
  return fases.length >= 2 ? fases : null;
}

const total = (f) => f.reduce((s, [, d]) => s + d, 0);

function destellos(grupos, periodo, on, hueco, entreGrupos) {
  const f = [];
  grupos.forEach((n, gi) => {
    for (let i = 0; i < n; i++) {
      f.push([1, on]);
      const ultimo = i === n - 1;
      if (!ultimo) f.push([0, hueco]);
      else if (gi < grupos.length - 1) f.push([0, entreGrupos]);
    }
  });
  const resto = periodo - total(f);
  if (resto < 0.3) return null;
  f.push([0, resto]);
  return f;
}

// Ritmo de una luz: { fases, periodo, color, texto: { es, en } } o null.
export function ritmo(l) {
  const c = caracter(l.character, l.group);
  if (!c) return null;
  const periodo = parseFloat(l.period);
  const color = COLORES[String(l.colour || "white").split(/[;,]/)[0].trim().toLowerCase()] || COLORES.white;
  let fases = l.sequence ? secuencia(l.sequence) : null;
  if (fases && Number.isFinite(periodo) && Math.abs(total(fases) - periodo) > 0.6) fases = null;
  const P = Number.isFinite(periodo) && periodo > 0 ? periodo : null;
  const n = c.grupos.reduce((s, x) => s + x, 0) || 1;
  const grupos = c.grupos.length ? c.grupos : [1];
  const cada = P ? ` cada ${P.toLocaleString("es-ES")} s` : "";
  const each = P ? ` every ${P} s` : "";
  let texto;
  switch (c.base) {
    case "F":
      fases = [[1, 1]];
      texto = { es: "luz fija", en: "fixed light" };
      break;
    case "Fl":
    case "LFl": {
      if (!P) return null;
      const on = c.base === "LFl" ? 2 : Math.min(0.5, P / (4 * n));
      fases ||= destellos(grupos, P, on, Math.min(1.0, P / (2 * n)), 2.0);
      const larga = c.base === "LFl";
      texto = grupos.length > 1
        ? { es: `destellos ${grupos.join("+")}${cada}`, en: `${grupos.join("+")} flashes${each}` }
        : n === 1
          ? { es: `${larga ? "un destello largo" : "un destello"}${cada}`, en: `${larga ? "one long flash" : "one flash"}${each}` }
          : { es: `${n} destellos${cada}`, en: `${n} flashes${each}` };
      break;
    }
    case "Q":
    case "VQ":
    case "IQ":
    case "UQ": {
      const r = { Q: 1, VQ: 0.5, IQ: 1, UQ: 0.25 }[c.base];
      if (c.grupos.length && P) fases ||= destellos(grupos, P, r * 0.3, r * 0.7, 0);
      else fases ||= [[1, r * 0.3], [0, r * 0.7]];
      texto = c.grupos.length && P ? { es: `${n} centelleos${cada}`, en: `${n} quick flashes${each}` } : { es: "centelleante", en: "quick flashing" };
      break;
    }
    case "Oc": {
      if (!P) return null;
      if (!fases) {
        const inv = destellos(grupos, P, 1.0, 1.0, 2.0);
        // Ocultaciones: luz casi siempre y eclipses de 1 s; se empieza con luz.
        fases = inv && [inv.at(-1), ...inv.slice(0, -1)].map(([e, d]) => [1 - e, d]);
      }
      texto = n === 1 ? { es: `una ocultación${cada}`, en: `one eclipse${each}` } : { es: `${n} ocultaciones${cada}`, en: `${n} eclipses${each}` };
      break;
    }
    case "Iso":
      if (!P) return null;
      fases ||= [[1, P / 2], [0, P / 2]];
      texto = { es: `isofase de ${P.toLocaleString("es-ES")} s`, en: `isophase ${P} s` };
      break;
    case "Mo": {
      if (!P || !MORSE[c.letra]) return null;
      if (!fases) {
        fases = [];
        [...MORSE[c.letra]].forEach((s, i, a) => {
          fases.push([1, s === "." ? 0.5 : 1.5]);
          if (i < a.length - 1) fases.push([0, 0.5]);
        });
        const resto = P - total(fases);
        if (resto < 0.3) return null;
        fases.push([0, resto]);
      }
      texto = { es: `Morse «${c.letra}»${cada}`, en: `Morse "${c.letra}"${each}` };
      break;
    }
    default:
      return null;
  }
  if (!fases) return null;
  return { fases: fases.map(([e, d]) => [e, +d.toFixed(2)]), periodo: +total(fases).toFixed(2), color, texto };
}

// ¿Encendida en el segundo t? (para los tests y como referencia de render.py)
export function encendida(r, t, desfase = 0) {
  let x = (((t + desfase) % r.periodo) + r.periodo) % r.periodo;
  for (const [e, d] of r.fases) {
    if (x < d) return e === 1;
    x -= d;
  }
  return false;
}

// Desfase de cada luz: el mismo que render.py (zlib.crc32 del id).
function crc32(texto) {
  let c = ~0;
  for (const b of new TextEncoder().encode(texto)) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
export const desfase = (l) => ((crc32(l.id) % 1000) / 1000) * l.periodo;

// Portada del reel (lecciones de los reels, 17/12): un instante de `desde` a
// `hasta` con más faros encendidos; los grandes cuentan triple. Encendida en
// todo el fotograma (±0,06 s), no en el borde de un destello.
export function portadaMs(luces, hasta = 2.9, desde = 0.2) {
  let mejor = { ms: Math.round(desde * 1000), nota: -1 };
  for (let ms = Math.round(desde * 1000); ms <= hasta * 1000; ms += 100) {
    const t = ms / 1000;
    const nota = luces.reduce((s, l) => s + ([-0.06, 0, 0.06].every((d) => encendida(l, t + d, desfase(l))) ? (l.mayor ? 3 : 1) : 0), 0);
    if (nota > mejor.nota) mejor = { ms, nota };
  }
  return mejor.ms;
}

// Storyboard (17/12, Mikel, Issue #873: «dejar los destellos, de uno en
// uno, y luego poner el nombre y luego unos segundos del baile»):
//   0-3 s    título y subtítulo sobre la costa a la luz de la luna, todo apagado
//   3-11 s   un hueco de 2 s por faro destacado: solo él hace su grupo de
//            destellos y, tras el primero, sale su nombre y su ritmo
//   11-14,5  «el baile»: todas las luces a la vez a su ritmo real
//   14,5-16,5 cierre
// Con menos de 4 destacados el baile empieza antes (el vídeo dura lo mismo).
export const ESCENA = { inicio: 3, hueco: 2, baile: 14.5 };
const VENTANA = 1.6;  // s del hueco que ocupa el grupo de destellos
const ENTRADA = 0.15; // s de oscuridad antes del primer destello
const MINIMO = 0.25;  // s mínimos de cada destello, para que se vea en el móvil

// El grupo de destellos de una luz, apretado para caber en el hueco: se quita
// la fase más larga (el descanso hasta el grupo siguiente, que es su estado
// «fuera»), los destellos duran al menos MINIMO y los huecos entre ellos se
// reparten el resto en proporción (Torinana 2+1 se sigue leyendo como 2 y 1).
// El ritmo real va en el rótulo y en el baile.
export function grupoCorto(fases, ventana = VENTANA) {
  const largo = fases.reduce((m, f, i) => (f[1] >= fases[m][1] ? i : m), 0); // empate: el último (Torinana 2+1)
  const fuera = fases[largo][0];
  const grupo = fases.length > 1 ? [...fases.slice(largo + 1), ...fases.slice(0, largo)] : [[1 - fuera, ventana / 2]];
  const real = total(grupo);
  if (real <= ventana) return { fuera, fases: grupo.map(([e, d]) => [e, +Math.max(d, e === fuera ? d : MINIMO).toFixed(2)]) };
  const k = ventana / real;
  const ev = grupo.map(([e, d]) => (e === fuera ? null : Math.min(0.5, Math.max(MINIMO, d * k))));
  const libre = Math.max(0, ventana - ev.reduce((s, x) => s + (x || 0), 0));
  const huecos = grupo.reduce((s, [e, d]) => s + (e === fuera ? d : 0), 0);
  return { fuera, fases: grupo.map(([e, d], i) => [e, +(ev[i] ?? Math.max(0.15, (d / huecos) * libre)).toFixed(2)]) };
}

// Faros destacados: los de formatos-zonas.json (`faros.<zona>.destacados`,
// nombres de OSM, en el orden en que salen) o, si no, los 4 de más alcance.
export function destacadosDe(luces, zonaId, n = 4) {
  const conNombre = luces.filter((l) => MAYOR.has(l.tipo) && l.nombre && l.r.texto && Number.isFinite(parseFloat(l.period)));
  const porAlcance = [...conNombre].sort((a, b) => (parseFloat(b.range) || 0) - (parseFloat(a.range) || 0));
  const lista = CONFIG.faros?.[zonaId]?.destacados;
  if (Array.isArray(lista) && lista.length) {
    const elegidos = lista.map((x) => luces.find((l) => l.r && l.nombre === x)).filter(Boolean).slice(0, n);
    if (elegidos.length) return { video: elegidos, texto: porAlcance.filter((l) => elegidos.includes(l)).concat(elegidos.filter((l) => !porAlcance.includes(l))) };
  }
  const top = porAlcance.slice(0, n);
  return { video: top, texto: top };
}

// Rótulo grande del hueco: cifras en número («1 destello cada 5 s», como «2 destellos»).
export const rotulo = (texto) => texto.replace(/^un destello/, "1 destello").replace(/^one flash/, "1 flash");

// Título del gancho (17/12, Mikel: «El baile de los faros en la Costa da
// Morte»): «Así bailan los faros de <zona>» con el subtítulo «¿Sabrías
// reconocerlos de noche?». Una zona puede traer el suyo en
// formatos-zonas.json (`faros.<zona>.titulo` / `subtitulo`, { es, en }).
export function titulo(zona) {
  const propio = CONFIG.faros?.[zona.id] || {};
  const es = zona.idioma === "es";
  const de = `de ${zona.lugar}`.replace(/^de el /, "del ");
  return {
    titulo: propio.titulo?.[zona.idioma] || (es ? `Así bailan los faros ${de}` : `Watch the lighthouses of ${zona.lugar} dance`),
    subtitulo: propio.subtitulo?.[zona.idioma] || (es ? "¿Sabrías reconocerlos de noche?" : "Could you tell them apart at night?"),
  };
}

// Cierre de 2 s (17/12, #933: «Recorta la tarjeta a 2 s»): el vídeo dura 16,5 s.
export const CIERRE_SEGUNDOS = 2;

const MAYOR = new Set(["lighthouse", "light_major"]);
const PORTADA_MS = 2600;
const PASOS = 24; // medio segundo cada uno (la animación dura 11,5 s)

function offsetHoras(tz, fecha) {
  const d = new Date(`${fecha}T12:00:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return +p.hour - 12;
}

export function lunaDe(fecha, tz, lat, lon) {
  const l = lunaCalculada(fecha, offsetHoras(tz, fecha), lat, lon);
  const crece = /Waxing|First/.test(l.curphase);
  return { fase: l.curphase, iluminacion: l.fracillum, crece, salida: l.horaSalida, puesta: l.horaPuesta };
}

const FASE = {
  "New Moon": "luna nueva", "Waxing Crescent": "luna creciente", "First Quarter": "cuarto creciente", "Waxing Gibbous": "luna gibosa creciente",
  "Full Moon": "luna llena", "Waning Gibbous": "luna gibosa menguante", "Last Quarter": "cuarto menguante", "Waning Crescent": "luna menguante",
};

export function guion(cifras, zona, opciones = {}) {
  const idioma = zona.idioma;
  const es = idioma === "es";
  const luces = cifras.luces.map((l) => ({ ...l, r: ritmo(l) })).filter((l) => l.r);
  const { video: destacados, texto: enTexto } = destacadosDe(luces, zona.id);
  if (luces.length < 4 || !destacados.length) return null;
  const tz = cifras.tz;
  const fecha = opciones.publicacion
    ? new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(opciones.publicacion)
    : opciones.fecha || new Date().toISOString().slice(0, 10);
  const luna = lunaDe(fecha, tz, cifras.centro[1], cifras.centro[0]);
  const fase = es ? FASE[luna.fase] || luna.fase : luna.fase.toLowerCase();
  const porDest = Math.ceil(PASOS / destacados.length);
  const dest = Array.from({ length: PASOS }, (_, i) => destacados[Math.min(destacados.length - 1, Math.floor(i / porDest))]);
  const corto = (n) => n.replace(/^(Faro (de |da |do |del )?|Farol (de |da |do )?|Cabo )/i, "").replace(/^(Cabo )?(de |da |do |del )/i, "");
  const nombre = (l) => sinCortes(corto(l.nombre));
  const tit = titulo(zona);
  const escenas = destacados.map((l, i) => {
    const desde = ESCENA.inicio + i * ESCENA.hueco;
    const g = grupoCorto(l.r.fases);
    return { id: l.id, nombre: nombre(l), texto: rotulo(l.r.texto[idioma]), desde, hasta: desde + ESCENA.hueco, entrada: ENTRADA, fuera: g.fuera, fases: g.fases,
      rotuloDesde: +(desde + ENTRADA + g.fases[0][1]).toFixed(2) };
  });
  const baile = { desde: ESCENA.inicio + escenas.length * ESCENA.hueco, hasta: ESCENA.baile };
  const lucesGuion = luces.map((l) => ({ id: l.id, lon: l.lon, lat: l.lat, mayor: MAYOR.has(l.tipo), color: l.r.color, fases: l.r.fases, periodo: l.r.periodo,
    nombre: destacados.includes(l) ? corto(l.nombre) : null }));
  return {
    formato: "faros",
    zona: zona.id,
    idioma,
    gancho: "faros",
    paleta: "noche",
    unidad: "",
    escala: [0, 1],
    fecha,
    ventana: { desde: fecha, hasta: fecha, dias: PASOS },
    fechasTexto: Array.from({ length: PASOS }, (_, i) => `${es ? "Esta noche" : "Tonight"} · 22:00:${String(Math.floor(i / 2)).padStart(2, "0")}`),
    valoresTexto: dest.map(nombre),
    valoresSub: dest.map((l) => l.r.texto[idioma]),
    etiquetaValor: es ? "Cada faro, su ritmo" : "Every lighthouse has its rhythm",
    pregunta: sinCortes(tit.titulo),
    subtitulo: tit.subtitulo,
    cierreSegundos: CIERRE_SEGUNDOS,
    respuesta: es ? `${luces.length} luces, cada una a su ritmo` : `${luces.length} lights, each with its own rhythm`,
    respuestaSub: es ? `Esta noche, ${fase} (${luna.iluminacion}\u00a0%)` : `Tonight, ${fase} (${luna.iluminacion}%)`,
    escenas,
    baile,
    marcadores: [],
    luces: lucesGuion,
    // Portada con el título a la vista (las luces aún apagadas): 2,6 s.
    portadaMs: PORTADA_MS,
    destacados: dest.map((l) => l.id),
    luna,
    preguntaPie: limpio(tit.titulo),
    cierre: cierre(idioma, { es: "Esta noche, la costa habla en luces", en: "Tonight the coast speaks in light" }),
    creditos: [es ? `Faros: ${OSM}` : `Lights: ${OSM}`, es ? "Luna: cálculo propio · Relieve: GEBCO" : "Moon: own calculation · Relief: GEBCO"],
    datos: { n: luces.length, destacados: enTexto.map((l) => ({ nombre: corto(l.nombre), texto: l.r.texto })), luna, fase, fecha },
  };
}

export function pie(gu, zona, cifras, { campana, red = "instagram" }) {
  const es = gu.idioma === "es";
  const d = gu.datos;
  const lista = d.destacados.map((x) => `${x.nombre}: ${x.texto[gu.idioma]}`).join("; ");
  const salida = d.luna.salida ? (es ? ` Sale a las ${d.luna.salida}.` : ` It rises at ${d.luna.salida}.`) : "";
  const cuerpo = es
    ? [
        `${gu.preguntaPie} 💡`,
        `Son las ${d.n} luces de costa de OpenStreetMap ${zona.donde}, cada una destellando a su ritmo real, el que publica la carta náutica: ${lista}. Por ese ritmo se sabe qué faro es de noche desde el mar.`,
        `La luna es la de la noche del ${fechaLarga(d.fecha, "es")}: ${d.fase}, iluminada al ${d.luna.iluminacion} %.${salida} Con luna nueva y noche cerrada muchos salen a por el calamar con luz; con luna llena, la lubina se mueve de otra manera. Cada uno tiene su teoría.`,
        "¿Pescas de noche? ¿Con qué luna te va mejor?",
        "Vídeo informativo: para navegar, la carta náutica y los avisos oficiales.",
      ]
    : [
        `${gu.preguntaPie} 💡`,
        `These are the ${d.n} coastal lights in OpenStreetMap ${zona.donde}, each flashing at its real rhythm from the nautical chart: ${lista}. That rhythm is how you tell one lighthouse from another at night.`,
        `The moon is the real one for the night of ${fechaLarga(d.fecha, "en")}: ${d.fase}, ${d.luna.iluminacion}% lit.${salida}`,
        "Do you fish at night? Which moon works best for you?",
        "For information only: use official charts to navigate.",
      ];
  const creditos = es
    ? `Faros: ${OSM}, datos de ${String(cifras.fecha_osm).slice(0, 10)}. Luna: cálculo propio. Relieve: ${GEBCO}.`
    : `Lights: ${OSM}, data of ${String(cifras.fecha_osm).slice(0, 10)}. Moon: own calculation. Relief: ${GEBCO}.`;
  const tags = es ? ["#faros", "#pescanocturna", "#pesca", ...zona.hashtags, "#costaviva"] : ["#lighthouses", "#nightfishing", "#fishing", ...zona.hashtags, "#costaviva"];
  return [...cuerpo, ...finalPie({ es, campana, red, creditos, tags })].join("\n\n");
}

export function porque(gu, cifras) {
  const sin = cifras.luces.length - gu.luces.length;
  return [
    `OSM (${String(cifras.fecha_osm).slice(0, 10)}): ${cifras.luces.length} luces a la vista; ${gu.luces.length} con ritmo interpretado${sin ? `, ${sin} sin periodo o con característica que no se dibuja` : ""}.`,
    `Luna de la noche del ${gu.fecha}: ${gu.luna.fase}, ${gu.luna.iluminacion} %.`,
  ];
}

export default {
  id: "faros",
  porque,
  nombre: { es: "faros esta noche", en: "lighthouses tonight" },
  zonas: (z) => Boolean(CONFIG.faros?.[z.id]),
  unaVezPorZona: true,
  cadaDias: 21,
  guion,
  pie,
  scripts: { descargar: "faros/descargar.py", analizar: "faros/analizar.py", render: "faros/render.py" },
};
