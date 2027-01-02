// scripts/marketing/reels-datos/aprendizaje.mjs — aprender qué reels
// funcionan, sin IA (2026-12-12). Lógica pura: test/reels-datos.test.js.
//
// 1. Cada reel publicado se puntúa contra la mediana de su mercado (España y
//    NZ tienen públicos muy distintos): log2 de reproducciones relativas,
//    más medio punto por cada vez que dobla el tiempo medio de visionado, más
//    compartidos, guardados y seguidores (lo que de verdad trae gente).
// 2. Se agrega por formato, por formato×zona×idioma y por gancho, con
//    «encogimiento» hacia 0 (= un reel normal): con 1 reel no se cree nada.
// 3. El elector propone la siguiente pieza: 70 % lo que mejor puntúa, 30 %
//    explorar lo menos probado; nunca la misma zona dos borradores seguidos, y
//    un formato que lleva 3 o más reels muy por debajo de la media (como el
//    vídeo de archivo) deja de proponerse.
// 4. Puntuación de partida (`prior` del formato, 2026-12-13): la puntuación
//    del formato se encoge hacia su prior en vez de hacia 0. `vacia` empieza
//    la más alta (el reel vasco, 13/12); su cadencia (Mikel: «lo de vaciar,
//    no todas seguidas») va con `cuota` y `cadaDias` de calendario.mjs.

import { permitido, repiteFormato } from "./calendario.mjs";

export const EXPLOTAR = 0.7;
export const ENCOGER = 1; // reels «fantasma» con puntuación 0 que se suman a cada grupo
export const VETO = { minimo: 3, media: -1.5 }; // ~35 % de las reproducciones normales, sin nada más
// Borrador descartado a mano por Mikel (Issue cerrado como «not planned»,
// 2026-12-13: «El de frentes no dice nada»): cuenta como un reel muy malo
// de su formato y de su formato×zona, y esa combinación no se vuelve a
// proponer en DIAS_RECHAZO días.
export const RECHAZO = -3;
export const DIAS_RECHAZO = 60;

const log2 = (x) => Math.log(x) / Math.LN2;

export function mediana(xs) {
  const v = xs.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Formato, zona e idioma de una campaña. Las del robot vienen en su
// registro; las anteriores se deducen del nombre («20261212-reel-agua-se-enfria»).
export function clasificar(campana, registro = []) {
  const c = String(campana || "");
  const propia = registro.find((p) => p.campana === c);
  if (propia) return { formato: propia.formato, zona: propia.zona, idioma: propia.idioma, mercado: propia.mercado, gancho: propia.gancho ?? null };
  const mercado = /-nz(-|$)/.test(c) ? "nz" : /-pt(-|$)/.test(c) ? "pt" : "es";
  const idioma = { nz: "en", pt: "pt" }[mercado] || "es";
  if (/reel-agua-se-enfria/.test(c)) return { formato: "sst", zona: "golfo-bizkaia", idioma, mercado, gancho: "cambio" };
  // «Vacía el mar» publicados a mano (13/12 costa vasca, 14/12 Hauraki).
  if (/reel-vacia-el-mar/.test(c)) return { formato: "vacia", zona: "euskadi", idioma, mercado, gancho: "vaciar" };
  if (/reel-drain-hauraki/.test(c)) return { formato: "vacia", zona: "nz-hauraki", idioma: "en", mercado: "nz", gancho: "vaciar" };
  // Kaikōura v4 (18/12, borrador a mano para @costaviva.nz).
  if (/reel-drain-kaikoura/.test(c)) return { formato: "vacia", zona: "nz-canterbury", idioma: "en", mercado: "nz", gancho: "vaciar" };
  const m = /reel-([a-z]+)/.exec(c);
  if (!m) return null;
  // Los de peces y condiciones llevaban vídeo de archivo de fondo.
  const familia = { peces: "archivo", condiciones: "archivo" }[m[1]] || m[1];
  return { formato: familia, zona: null, idioma, mercado, gancho: null };
}

// m: { reproducciones, alcance, guardados, compartidos, seguidores, visionado_medio_ms }
// ref: { reproducciones, visionado_medio_ms } (medianas del mercado)
export function puntuar(m, ref) {
  const vistas = m.reproducciones ?? m.alcance;
  if (vistas == null || !ref?.reproducciones) return null;
  let s = log2((vistas + 10) / (ref.reproducciones + 10));
  if (m.visionado_medio_ms && ref.visionado_medio_ms) s += 0.5 * log2(m.visionado_medio_ms / ref.visionado_medio_ms);
  const eng = 0.5 * ((m.compartidos || 0) + (m.guardados || 0)) + 1.0 * (m.seguidores || 0);
  return s + Math.min(1.5, eng);
}

function referencias(reels) {
  const ref = {};
  for (const mercado of ["es", "nz", "pt"]) {
    const del = reels.filter((r) => r.mercado === mercado);
    const base = del.length >= 3 ? del : reels;
    ref[mercado] = {
      reproducciones: mediana(base.map((r) => r.medidas?.reproducciones ?? r.medidas?.alcance)),
      visionado_medio_ms: mediana(base.map((r) => r.medidas?.visionado_medio_ms)),
    };
  }
  return ref;
}

function grupo(acc, clave, s) {
  const g = (acc[clave] ||= { n: 0, suma: 0 });
  g.n += 1;
  g.suma += s;
}

function cerrar(acc) {
  const out = {};
  for (const [k, g] of Object.entries(acc)) {
    out[k] = { n: g.n, media: +(g.suma / g.n).toFixed(3), puntuacion: +(g.suma / (g.n + ENCOGER)).toFixed(3) };
  }
  return out;
}

// reels: [{ campana, formato, zona, idioma, mercado, gancho, medidas }]
// rechazos: entradas del registro con `rechazada` (borradores descartados a mano).
export function resumir(reels, rechazos = []) {
  const validos = reels.filter((r) => r.formato && r.medidas);
  const ref = referencias(validos);
  const formatos = {}, combos = {}, ganchos = {};
  const puntuados = [];
  for (const r of validos) {
    const s = puntuar(r.medidas, ref[r.mercado] || ref.es);
    if (s == null) continue;
    puntuados.push({ campana: r.campana, puntuacion: +s.toFixed(3) });
    grupo(formatos, r.formato, s);
    if (r.zona) grupo(combos, `${r.formato}|${r.zona}|${r.idioma}`, s);
    if (r.gancho) grupo(ganchos, `${r.formato}:${r.gancho}`, s);
  }
  const descartes = [];
  for (const r of rechazos) {
    if (!r?.formato || !r.rechazada) continue;
    descartes.push({ campana: r.campana, puntuacion: RECHAZO, rechazada: true });
    grupo(formatos, r.formato, RECHAZO);
    if (r.zona) grupo(combos, `${r.formato}|${r.zona}|${r.idioma || "es"}`, RECHAZO);
  }
  const f = cerrar(formatos);
  const vetados = Object.entries(f).filter(([, g]) => g.n >= VETO.minimo && g.media <= VETO.media).map(([k]) => k);
  return { referencias: ref, reels: puntuados, rechazos: descartes, formatos: f, combos: cerrar(combos), ganchos: cerrar(ganchos), vetados };
}

// Empujón suave de efectos.mjs («qué reels funcionan», lunes): el
// `prior_robot` de aprendizaje-reels.json (½ del efecto en vistas, ya
// encogido y acotado a ±0,5). Solo reordena lo que el robot elige solo: con
// formato o zona pedidos a mano no cuenta, y no toca la exploración (30 %).
export function empujon(efectos, formato, zona, forzar = {}) {
  if (!efectos || forzar.formato || forzar.zona) return 0;
  const v = (efectos.formato?.[formato] ?? 0) + (efectos.zona?.[zona] ?? 0);
  return Number.isFinite(v) ? Math.max(-0.5, Math.min(0.5, v)) : 0;
}

// Preferencias de gancho de un formato para el guion: { cambio: 0.3, ... }
// (+ el empujón del gancho de efectos.mjs si lo hay).
export function preferenciasGancho(resumen, formato) {
  const out = {};
  for (const [k, g] of Object.entries(resumen?.ganchos || {})) {
    const [f, gancho] = k.split(":");
    if (f === formato) out[gancho] = g.puntuacion;
  }
  for (const [gancho, v] of Object.entries(resumen?.efectos?.gancho || {})) {
    if (gancho in out && Number.isFinite(v)) out[gancho] = +(out[gancho] + v).toFixed(3);
  }
  return out;
}

// Combinaciones formato|zona con una revisión fallida reciente (revision.mjs).
// fallidas: [{ formato, zona, fecha: "AAAA-MM-DD" }].
export function bloqueadosPorRevision(fallidas = [], hoy) {
  return new Set(fallidas.filter((x) => !hoy || !x.fecha || (Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${x.fecha}T12:00:00Z`)) / 86400e3 < DIAS_RECHAZO).map((x) => `${x.formato}|${x.zona}`));
}

// ¿Descartó Mikel un borrador de este formato y zona hace menos de DIAS_RECHAZO días?
export function rechazadoReciente(historial, formato, zona, hoy) {
  return historial.some((p) => p.rechazada && p.formato === formato && p.zona === zona
    && (!hoy || !p.rechazadaEn || (Date.parse(`${hoy}T12:00:00Z`) - Date.parse(p.rechazadaEn)) / 86400e3 < DIAS_RECHAZO));
}

// Borradores del registro cuyo Issue se cerró como «not planned» (descartado
// a mano). issues: [{ number, state, state_reason, closed_at }]. Devuelve
// cuántos se marcaron (el registro se cambia en el sitio).
export function marcarRechazos(registro, issues) {
  const porNumero = new Map(issues.map((i) => [i.number, i]));
  let n = 0;
  for (const p of registro) {
    const i = p.issue != null ? porNumero.get(p.issue) : null;
    if (!i || p.rechazada) continue;
    if (i.state === "closed" && i.state_reason === "not_planned") {
      p.rechazada = true;
      p.rechazadaEn = i.closed_at || null;
      n++;
    }
  }
  return n;
}

// Generador pseudoaleatorio con semilla (mulberry32): mismo día, misma elección.
export function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Propone la siguiente pieza. Devuelve candidatos en orden (el robot prueba
// el primero y, si sus datos no dan para un gancho honesto, el siguiente).
//   formatos: [{ id, zonas(z) }]  zonas: zonas.json  mercado: es | nz
//   resumen: resumir()  historial: registro de borradores (más reciente al final)
//   hoy: "AAAA-MM-DD" del mercado (temporadas y «cada N días» de calendario.mjs)
// bloqueados: Set de "formato|zona" cuyo último borrador no pasó la revisión
// (revision.mjs; p. ej. el vídeo se mete en el cañón): no se proponen hasta
// que se arregle el guion (o pasen DIAS_RECHAZO días), salvo a mano.
export function elegir({ formatos, zonas, mercado, resumen = {}, historial = [], aleatorio = Math.random, forzar = {}, hoy = null, bloqueados = new Set() }) {
  const vetados = new Set(resumen.vetados || []);
  const ultima = historial.at(-1)?.zona ?? null;
  const usos = (f, z) => historial.filter((p) => p.formato === f && p.zona === z).length;
  const cuando = (z) => {
    for (let i = historial.length - 1; i >= 0; i--) if (historial[i].zona === z) return i;
    return -1;
  };
  let cands = [];
  for (const f of formatos) {
    if (forzar.formato && f.id !== forzar.formato) continue;
    if (vetados.has(f.id) && !forzar.formato) continue;
    // Los formatos con disparador (temporal) solo salen cuando sus datos lo piden.
    if (f.disparador && forzar.formato !== f.id) continue;
    for (const z of zonas) {
      if (z.mercado !== mercado && !forzar.zona) continue;
      if (forzar.zona && z.id !== forzar.zona) continue;
      if (z.soloAMano && !forzar.zona) continue;  // costa-norte: solo pedida a mano
      if (!f.zonas(z)) continue;
      if (z.id === ultima && !forzar.zona) continue;
      if (!forzar.formato && rechazadoReciente(historial, f.id, z.id, hoy)) continue;
      if (!forzar.formato && !forzar.zona && bloqueados.has(`${f.id}|${z.id}`)) continue;
      if (!forzar.formato && !permitido(f, z, { historial, hoy, mercado })) continue;
      const combo = resumen.combos?.[`${f.id}|${z.id}|${z.idioma}`];
      // Encogida hacia el prior del formato (0 si no tiene): suma/(n+1) + prior/(n+1).
      const g = resumen.formatos?.[f.id];
      const prior = f.prior ?? 0;
      const base = g ? g.puntuacion + (prior * ENCOGER) / (g.n + ENCOGER) : prior;
      // Sin datos de la combinación, vale lo que su formato (encogido).
      const valor = (combo ? (combo.puntuacion * combo.n + base * ENCOGER) / (combo.n + ENCOGER) : base) + empujon(resumen.efectos, f.id, z.id, forzar);
      cands.push({ formato: f.id, zona: z.id, idioma: z.idioma, mercado: z.mercado, valor: +valor.toFixed(3), usos: usos(f.id, z.id), cuando: cuando(z.id) });
    }
  }
  if (!cands.length) return { modo: "nada", candidatos: [] };
  // Nunca dos borradores seguidos del mismo formato en el mercado (si queda otro).
  if (!forzar.formato) {
    const otros = cands.filter((c) => !repiteFormato(c.formato, historial, mercado));
    if (otros.length) cands = otros;
  }
  const tirada = aleatorio();
  const modo = forzar.zona || forzar.formato ? "a mano" : tirada < EXPLOTAR ? "explotar" : "explorar";
  const porValor = (a, b) => b.valor - a.valor || a.cuando - b.cuando || a.usos - b.usos;
  const porNovedad = (a, b) => a.usos - b.usos || a.cuando - b.cuando || b.valor - a.valor;
  cands.sort(modo === "explorar" ? porNovedad : porValor);
  if (modo === "explorar") {
    // Entre las menos probadas, una al azar (si no, siempre saldría la primera de la lista).
    const menos = cands.filter((c) => c.usos === cands[0].usos);
    const i = Math.floor(aleatorio() * menos.length);
    const elegido = menos[i];
    cands = [elegido, ...cands.filter((c) => c !== elegido)];
  }
  return { modo, tirada: +tirada.toFixed(3), candidatos: cands };
}
