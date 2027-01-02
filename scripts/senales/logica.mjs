// scripts/senales/logica.mjs — tablón de señales entre los algoritmos de los
// roles del comité (2027-01-02, aprobado por Mikel). Lógica pura, sin IA ni
// red: test/tablon-senales.test.js. Lo usa scripts/senales/tablon.mjs.
//
// Cada rol publica lo que aprende y lee lo de los otros, como la capa de
// integración del algoritmo del mar (datos-robots/algoritmo/INTEGRACION.md):
//   CBD → CAD  prioridad de precisión: spots y zonas que más interesan
//              (Search Console + alcance de los reels) y qué variables.
//   CAD → CBD  promocionables: fiabilidad medida por zona (benchmarks de ola,
//              agua y viento); los reels prefieren las fiables.
//   Diario → CAD  qué variables acompañan a picadas y capturas (solo el
//              agregado público de momentos-actividad.json, en porcentajes).
//   Todos → CFO  minutos de Actions por familia de robots (mapa de robots).
// Repo PÚBLICO: nada de recuentos de personas, emails, ids ni consultas
// literales de Search Console. `problemasPrivacidad` lo comprueba antes de
// escribir.

export const VERSION = 1;
const DIA = 86400e3;

// Días que vale cada señal desde la fecha de su fuente. Pasado eso, los
// consumidores la ignoran (vigente() = false) y todo sigue como sin tablón.
export const CADUCA_DIAS = { prioridad_precision: 14, promocionables: 14, diario_variables: 21, costes_robots: 14 };

// Umbrales de «promocionable» (acierto medio de los módulos que la app ya usa,
// medidos en estaciones dentro de la zona). Ajuste del elector de reels.
export const UMBRAL = { promocionable: 75, evitar: 60 };
export const AJUSTE_REELS = { promocionable: 0.25, evitar: -0.25 };
// Mínimo de medidas por estación para contar: fotos etiquetadas (ola) y
// horas-boya (agua, viento).
export const MIN_N = { ola: 10, agua: 100, viento: 100 };
// Peso de Search Console frente a los reels en la prioridad de una zona.
export const PESO_GSC = 0.7;

const r1 = (x) => Math.round(x * 10) / 10;
const r3 = (x) => Math.round(x * 1000) / 1000;
export const sumarDias = (iso, d) => new Date(Date.parse(String(iso).slice(0, 10) + "T00:00:00Z") + d * DIA).toISOString().slice(0, 10);
export const fechaDe = (x) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : null);

export function senal({ fuente, fecha, tipo, valores, nota }) {
  const f = fechaDe(fecha);
  return { fuente, fecha: f, caduca: f ? sumarDias(f, CADUCA_DIAS[tipo] ?? 14) : null, ...(nota ? { nota } : {}), valores };
}

// ¿Se puede usar la señal hoy? Sin fecha, sin valores o caducada: no.
export function vigente(s, hoy = new Date().toISOString().slice(0, 10)) {
  return Boolean(s && s.caduca && s.valores && String(hoy).slice(0, 10) <= s.caduca);
}

// ---------- geografía ----------

export function enFranja(lon, lat, franjas = []) {
  return (franjas || []).some(([x0, y0, x1, y1]) => lon >= Math.min(x0, x1) && lon <= Math.max(x0, x1) && lat >= Math.min(y0, y1) && lat <= Math.max(y0, y1));
}

// Las zonas sin `franja` (NZ y Portugal en zonas.json) cubren un círculo de
// RADIO_SIN_FRANJA_KM alrededor de su `centro`.
export const RADIO_SIN_FRANJA_KM = 100;
export function kmEntre(lon1, lat1, lon2, lat2) {
  const r = Math.PI / 180, a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
export function enZona(lon, lat, z) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || !z) return false;
  if (z.franja?.length) return enFranja(lon, lat, z.franja);
  return Array.isArray(z.centro) && kmEntre(lon, lat, z.centro[0], z.centro[1]) <= RADIO_SIN_FRANJA_KM;
}
export function zonasDePunto(lon, lat, zonas) {
  return zonas.filter((z) => enZona(lon, lat, z)).map((z) => z.id);
}

// ---------- CBD → CAD: prioridad de precisión ----------

// Página de Search Console → slug del spot ("/en/tides/nz-karitane" → nz-karitane).
const RE_PAGINA_SPOT = /^\/(?:(?:en|pt|us)\/)?(?:spots|mareas|tides|mares|marés)\/([a-z0-9-]+)\/?$/;
export function spotDePagina(pagina) {
  const m = RE_PAGINA_SPOT.exec(String(pagina || "").split("?")[0]);
  return m && m[1] !== "region" ? m[1] : null;
}

// Variable por la que se busca: primero el texto de la búsqueda, luego el
// tipo de página. Solo se publica el reparto en %, nunca la búsqueda.
export const VARIABLES = [
  ["momento_pesca", /\b(best fishing times?|fishing times?|solunar|bite times?|mejor hora|cuándo pescar|cuando pescar)\b/],
  ["mareas", /\b(tides?|tide times|high tide|low tide|mareas?|marés?|pleamar|bajamar|preia-mar|baixa-mar)\b/],
  ["olas", /\b(olas?|oleaje|swell|surf|waves?|ondas?|mar de fondo)\b/],
  ["viento", /\b(viento|wind|vento)\b/],
  ["temperatura_agua", /\b(temperatura del agua|water temp(erature)?|sea temp(erature)?|temperatura da água|temperatura agua)\b/],
  ["tiempo", /\b(tiempo|weather|meteo|forecast|previsi[oó]n|tempo)\b/],
  ["especies", /\b(species|especies?|esp[eé]cies?)\b/],
  ["sitios", /\b(fishing spots?|spots? de pesca|sitios? de pesca|d[oó]nde pescar|onde pescar|where to fish|puntos? de pesca)\b/],
];
export function variableDe(query, pagina) {
  const q = String(query || "").toLowerCase();
  for (const [v, re] of VARIABLES) if (re.test(q)) return v;
  const p = String(pagina || "");
  if (/\/(mareas|tides|mares|marés)\//.test(p)) return "mareas";
  if (/\/(especies|species)\//.test(p)) return "especies";
  if (/\/spots\//.test(p)) return "sitios";
  return "otras";
}

const reparto = (acc) => {
  const total = Object.values(acc).reduce((s, x) => s + x, 0);
  return Object.entries(acc).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).map(([k, x]) => ({ valor: k, pct: r1((100 * x) / total) }));
};

// gsc: gsc-consultas.json; reels: reels-metricas.json; aprendizaje:
// reels-aprendizaje.json (puntuación por reel); extra: aprendizaje-reels.json
// (otro robot, esquema libre: solo informa); spots: SPOTS de prevision.js;
// zonas: zonas.json de los reels; camaras: CAMARAS_OLEAJE.
export function prioridadPrecision({ gsc, reels, aprendizaje, extra, spots = [], zonas = [], camaras = {} }) {
  const porSlug = new Map(spots.map((s) => [s.slug, s]));
  const zonaDe = new Map(zonas.map((z) => [z.id, z]));
  const imprSpot = {}, clicSpot = {}, imprZona = {}, vars = {};
  let imprSinSpot = 0, imprTotal = 0;
  for (const f of gsc?.consultas || []) {
    const imp = Number(f.impresiones) || 0;
    imprTotal += imp;
    const v = variableDe(f.query, f.pagina);
    vars[v] = (vars[v] || 0) + imp;
    const slug = spotDePagina(f.pagina);
    const s = slug && porSlug.get(slug);
    if (!s) { imprSinSpot += imp; continue; }
    imprSpot[slug] = (imprSpot[slug] || 0) + imp;
    clicSpot[slug] = (clicSpot[slug] || 0) + (Number(f.clics) || 0);
    for (const z of zonasDePunto(s.lon, s.lat, zonas)) imprZona[z] = (imprZona[z] || 0) + imp;
  }
  // Alcance de los reels por zona (y su puntuación media, solo de referencia).
  const punt = new Map((aprendizaje?.reels || []).map((r) => [r.campana, r]));
  const alcZona = {}, reelsZona = {};
  for (const r of reels?.reels || []) {
    if (!r.zona || !zonaDe.has(r.zona)) continue;
    const a = punt.get(r.campana)?.alcance72 ?? r.medidas?.alcance ?? r.medidas?.reproducciones;
    if (!Number.isFinite(a)) continue;
    alcZona[r.zona] = (alcZona[r.zona] || 0) + a;
    const g = (reelsZona[r.zona] ||= { reels: 0, suma: 0, conPunt: 0 });
    g.reels++;
    const p = punt.get(r.campana)?.puntuacion;
    if (Number.isFinite(p)) { g.suma += p; g.conPunt++; }
  }
  const totG = Object.values(imprZona).reduce((s, x) => s + x, 0);
  const totR = Object.values(alcZona).reduce((s, x) => s + x, 0);
  const wG = totG && totR ? PESO_GSC : totG ? 1 : 0;
  const wR = totG && totR ? 1 - PESO_GSC : totR ? 1 : 0;
  const extraZonas = zonasDeExtra(extra);
  const zonasOut = zonas.map((z) => {
    const sg = totG ? (imprZona[z.id] || 0) / totG : 0;
    const sr = totR ? (alcZona[z.id] || 0) / totR : 0;
    const g = reelsZona[z.id];
    return {
      zona: z.id, mercado: z.mercado, puntuacion: r3(wG * sg + wR * sr),
      gsc_pct: r1(100 * sg), reels_alcance_pct: r1(100 * sr),
      reels: g?.reels || 0, reels_puntuacion_media: g?.conPunt ? r3(g.suma / g.conPunt) : null,
      ...(extraZonas?.[z.id] != null ? { aprendizaje_reels: extraZonas[z.id] } : {}),
    };
  }).filter((z) => z.puntuacion > 0).sort((a, b) => b.puntuacion - a.puntuacion || a.zona.localeCompare(b.zona));
  const totS = Object.values(imprSpot).reduce((s, x) => s + x, 0);
  const camaraDeSpot = new Map(Object.entries(camaras).map(([id, c]) => [c.spot || id, id]));
  const spotsOut = Object.keys(imprSpot).map((slug) => {
    const s = porSlug.get(slug);
    return {
      spot: slug, pais: s.pais || (slug.startsWith("nz-") ? "nz" : "es"), region: s.zona || s.region || null,
      zonas: zonasDePunto(s.lon, s.lat, zonas), gsc_pct: r1((100 * imprSpot[slug]) / totS), clics_pct: null,
      ...(camaraDeSpot.has(slug) ? { camara: camaraDeSpot.get(slug) } : {}),
    };
  }).sort((a, b) => b.gsc_pct - a.gsc_pct || a.spot.localeCompare(b.spot));
  const totC = Object.values(clicSpot).reduce((s, x) => s + x, 0);
  for (const s of spotsOut) s.clics_pct = totC ? r1((100 * (clicSpot[s.spot] || 0)) / totC) : null;
  // Peso 0-1 de cada cámara de oleaje: lo que pesan su spot o su zona.
  const maxS = spotsOut[0]?.gsc_pct || 0, maxZ = zonasOut[0]?.puntuacion || 0;
  const pesoZona = new Map(zonasOut.map((z) => [z.zona, z.puntuacion]));
  const camOut = {};
  for (const [id, c] of Object.entries(camaras)) {
    const s = spotsOut.find((x) => x.spot === (c.spot || id));
    const ps = s && maxS ? s.gsc_pct / maxS : 0;
    const pz = maxZ ? Math.max(0, ...zonasDePunto(c.lon, c.lat, zonas).map((z) => (pesoZona.get(z) || 0) / maxZ)) : 0;
    camOut[id] = r3(Math.max(ps, pz));
  }
  return {
    zonas: zonasOut,
    spots: spotsOut.slice(0, 30),
    camaras: camOut,
    variables: reparto(vars),
    cobertura: { paginas_de_spot_pct: imprTotal ? r1((100 * (imprTotal - imprSinSpot)) / imprTotal) : null, pesos: { gsc: r3(wG), reels: r3(wR) } },
    ...(extra ? { aprendizaje_reels: extraZonas ? "leído (solo informa)" : "presente, formato no reconocido (no se usa)" } : {}),
  };
}

// aprendizaje-reels.json lo escribe otro robot: se acepta { zonas: {id: n |
// {puntuacion|valor|media}} } o { zonas|por_zona: [{zona, puntuacion|valor}] }.
export function zonasDeExtra(extra) {
  if (!extra || typeof extra !== "object") return null;
  const src = extra.zonas ?? extra.por_zona ?? extra.porZona;
  const valor = (x) => (Number.isFinite(x) ? x : Number.isFinite(x?.puntuacion) ? x.puntuacion : Number.isFinite(x?.valor) ? x.valor : Number.isFinite(x?.media) ? x.media : null);
  const out = {};
  if (Array.isArray(src)) for (const x of src) { const v = valor(x); if (x?.zona && v != null) out[x.zona] = r3(v); }
  else if (src && typeof src === "object") for (const [k, x] of Object.entries(src)) { const v = valor(x); if (v != null) out[k] = r3(v); }
  return Object.keys(out).length ? out : null;
}

// ---------- CAD → CBD: fiabilidad por zona ----------

const pctDe = (celda, i = 0) => {
  const m = [...String(celda || "").matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)];
  return m[i] ? Number(m[i][1].replace(",", ".")) : null;
};
const celdas = (linea) => linea.split("|").slice(1, -1).map((x) => x.trim());
export const fechaDeMd = (md) => (/(\d{4}-\d{2}-\d{2})/.exec(String(md || "")) || [])[1] || null;
export const enAppMd = (md) => !/La app aún no usa/i.test(String(md || ""));

// Tabla «Por boya» de BENCHMARK.md (agua y viento): | 1101 Pasaia II | 817 | 57 % · … | … |
export function boyasDeMd(md) {
  const L = String(md || "").split("\n");
  const i = L.findIndex((l) => /^##\s+Por boya/.test(l));
  if (i < 0) return [];
  const out = [];
  for (const l of L.slice(i + 1)) {
    if (/^##\s/.test(l)) break;
    if (!l.startsWith("|")) continue;
    const c = celdas(l);
    const m = /^(\d{4})\s+(.+)$/.exec(c[0] || "");
    const n = Number(c[1]);
    const fiab = pctDe(c[2]);
    if (m && Number.isFinite(n) && fiab != null) out.push({ codigo: Number(m[1]), nombre: m[2], n, fiab, fiab_tradicional: pctDe(c[3]) });
  }
  return out;
}

// Fila «Costaviva sin su boya» de la tabla de métodos: lo que tiene un punto sin boya.
export function sinBoyaDeMd(md) {
  const l = String(md || "").split("\n").find((x) => x.startsWith("|") && /sin su boya/i.test(x));
  return l ? pctDe(celdas(l)[1]) : null;
}

// Primera tabla «| Cámara |» de la ola (contra las etiquetas): % con error ≤ 0,5 m
// de la columna `columna` (por defecto «Costaviva física»).
export function camarasDeMd(md, columna = /Costaviva física/) {
  const L = String(md || "").split("\n");
  const i = L.findIndex((l) => /^\|\s*Cámara\s*\|/.test(l));
  if (i < 0) return { camaras: [], todo: null, sin_camara: null };
  const cab = celdas(L[i]);
  const k = cab.findIndex((x) => columna.test(x));
  if (k < 0) return { camaras: [], todo: null, sin_camara: null };
  const out = [];
  for (const l of L.slice(i + 2)) {
    if (!l.startsWith("|")) break;
    const c = celdas(l);
    const n = Number(c[1]);
    const fiab = pctDe(c[k]);
    if (c[0] && Number.isFinite(n) && fiab != null) out.push({ camara: c[0], n, fiab });
  }
  // La fila «Todo (n)» de la tabla de mares que va justo antes.
  const j = L.slice(0, i).map((l, x) => [l, x]).reverse().find(([l]) => /^\|\s*Todo\s*\(/.test(l));
  const cabMar = j ? celdas(L.slice(0, j[1]).reverse().find((l) => /^\|\s*Mar\s*\|/.test(l)) || "") : [];
  const km = cabMar.findIndex((x) => columna.test(x)), ks = cabMar.findIndex((x) => /sin su cámara/i.test(x));
  const todo = j && km >= 0 ? pctDe(celdas(j[0])[km]) : null;
  const sin = j && ks >= 0 ? pctDe(celdas(j[0])[ks]) : null;
  return { camaras: out, todo, sin_camara: sin };
}

// modulos: { ola: {md}, agua: {md}, viento: {md} }; boyas: BOYAS; camaras: CAMARAS_OLEAJE.
export function fiabilidadPorZona({ modulos = {}, boyas = [], camaras = {}, zonas = [] }) {
  const porCodigo = new Map(boyas.map((b) => [b.codigo, b]));
  const estaciones = { ola: [], agua: [], viento: [] };
  const globales = {};
  if (modulos.ola?.md) {
    const c = camarasDeMd(modulos.ola.md);
    for (const x of c.camaras) {
      const cam = camaras[x.camara];
      if (cam && x.n >= MIN_N.ola) estaciones.ola.push({ id: x.camara, lon: cam.lon, lat: cam.lat, n: x.n, fiab: x.fiab });
    }
    globales.ola = { fecha: fechaDeMd(modulos.ola.md), en_app: enAppMd(modulos.ola.md), acierto: "±0,5 m (fotos etiquetadas)", con_medida_pct: c.todo, sin_medida_pct: c.sin_camara };
  }
  for (const mod of ["agua", "viento"]) {
    const md = modulos[mod]?.md;
    if (!md) continue;
    for (const x of boyasDeMd(md)) {
      const b = porCodigo.get(x.codigo);
      if (b && x.n >= MIN_N[mod]) estaciones[mod].push({ id: `${x.codigo} ${x.nombre}`, lon: b.lon, lat: b.lat, n: x.n, fiab: x.fiab, fiab_tradicional: x.fiab_tradicional });
    }
    const todo = String(md).split("\n").find((l) => /^\|\s*\*\*Costaviva\*\*/.test(l));
    globales[mod] = { fecha: fechaDeMd(md), en_app: enAppMd(md), acierto: mod === "agua" ? "±0,5 °C" : "±2 m/s", con_medida_pct: todo ? pctDe(celdas(todo)[1]) : null, sin_medida_pct: sinBoyaDeMd(md) };
  }
  const out = zonas.map((z) => {
    const mods = {};
    for (const [mod, lista] of Object.entries(estaciones)) {
      const dentro = lista.filter((e) => enZona(e.lon, e.lat, z));
      if (!dentro.length) continue;
      const n = dentro.reduce((s, e) => s + e.n, 0);
      const pond = (k) => (dentro.every((e) => Number.isFinite(e[k])) ? r1(dentro.reduce((s, e) => s + e[k] * e.n, 0) / n) : null);
      const enApp = globales[mod]?.en_app !== false;
      // Lo que enseña HOY la app: la corrección de Costaviva si ya la usa; si
      // no (agua, 2/1/2027), la fuente tal cual («tradicional»).
      const fiab = pond("fiab"), trad = pond("fiab_tradicional");
      mods[mod] = { fiab, ...(trad != null ? { fiab_tradicional: trad } : {}), en_app: enApp, fiab_app: enApp ? fiab : trad, n, estaciones: dentro.map((e) => e.id) };
    }
    const app = Object.values(mods).map((m) => m.fiab_app).filter((x) => Number.isFinite(x));
    const media = app.length ? r1(app.reduce((s, x) => s + x, 0) / app.length) : null;
    // Promocionable: media alta y ningún módulo flojo; evitar: media baja o un módulo muy flojo.
    const peor = app.length ? Math.min(...app) : null;
    const estado = media == null ? "sin_medida" : media < UMBRAL.evitar || peor < UMBRAL.evitar - 15 ? "evitar" : media >= UMBRAL.promocionable && peor >= UMBRAL.evitar ? "promocionable" : "media";
    return { zona: z.id, mercado: z.mercado, estado, fiabilidad: media, modulos: mods };
  });
  const orden = { promocionable: 0, media: 1, evitar: 2, sin_medida: 3 };
  out.sort((a, b) => orden[a.estado] - orden[b.estado] || (b.fiabilidad ?? 0) - (a.fiabilidad ?? 0) || a.zona.localeCompare(b.zona));
  return {
    zonas: out,
    promocionables: out.filter((z) => z.estado === "promocionable").map((z) => z.zona),
    evitar: out.filter((z) => z.estado === "evitar").map((z) => z.zona),
    globales,
  };
}

// ---------- Diario → CAD ----------

// momentos-actividad.json ya es público (grupos de 3 personas o más, sin
// lugar ni fecha). Aquí solo el reparto en % dentro de cada variable: ni
// recuentos de picadas o capturas ni de personas.
export function variablesDiario(momentos) {
  const porVar = {};
  for (const g of momentos?.grupos || []) {
    if (!g?.variable || g.valor == null) continue;
    const n = (Number(g.picadas) || 0) + (Number(g.capturas) || 0);
    if (!n) continue;
    (porVar[g.variable] ||= {})[String(g.valor)] = ((porVar[g.variable] ||= {})[String(g.valor)] || 0) + n;
  }
  return Object.entries(porVar).sort((a, b) => a[0].localeCompare(b[0])).map(([variable, acc]) => ({ variable, valores: reparto(acc) }));
}

// ---------- Todos → CFO ----------

// mapa.json de vigia-robots (lunes): minutos de reloj de 30 días por familia.
export function costesPorFamilia(mapa) {
  const acc = {};
  let medidos = 0;
  for (const n of mapa?.nodos || []) {
    if (!Number.isFinite(n.minutos_30d)) continue;
    medidos++;
    const k = `${n.dueno || "?"}|${n.familia || "sin familia"}`;
    const g = (acc[k] ||= { dueno: n.dueno || null, familia: n.familia || null, minutos_30d: 0, ejecuciones_30d: 0, robots: 0 });
    g.minutos_30d += n.minutos_30d;
    g.ejecuciones_30d += Number(n.ejecuciones_30d) || 0;
    g.robots++;
  }
  const familias = Object.values(acc).sort((a, b) => b.minutos_30d - a.minutos_30d);
  const total = familias.reduce((s, f) => s + f.minutos_30d, 0);
  for (const f of familias) f.pct = total ? r1((100 * f.minutos_30d) / total) : null;
  return medidos ? { workflows_medidos: medidos, minutos_30d: total, familias } : null;
}

// ---------- privacidad ----------

const CLAVES_PROHIBIDAS = /^(usuarios?|users?|user_id|personas?|perfiles?|profiles?|emails?|correo|suscriptor(es)?|altas?|ids?|uuid|query|consulta|ip)(_|$)/i;
// Cualquier clave de recuento de usuarios de test/sin-recuentos-publicos.test.js también cae aquí (usuarios_*, altas_*, suscriptores_*...).
export function problemasPrivacidad(obj) {
  const p = [];
  const ver = (x, ruta) => {
    if (Array.isArray(x)) return x.forEach((y, i) => ver(y, `${ruta}[${i}]`));
    if (x && typeof x === "object") {
      for (const [k, v] of Object.entries(x)) {
        if (CLAVES_PROHIBIDAS.test(k)) p.push(`${ruta}.${k}: clave de datos personales o recuento de personas`);
        ver(v, `${ruta}.${k}`);
      }
      return;
    }
    if (typeof x === "number") { if (Number.isInteger(x) && Math.abs(x) >= 1e6) p.push(`${ruta}: número entero largo (¿un id o un recuento?)`); return; }
    const s = String(x ?? "");
    if (/[^\s@"]+@[^\s@"]+\.[a-z]{2,}/i.test(s)) p.push(`${ruta}: parece un email`);
    if (/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i.test(s)) p.push(`${ruta}: parece un id (UUID)`);
    if (/(^|[^\d.,])\d{7,}/.test(s.replace(/\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?/g, ""))) p.push(`${ruta}: número largo (¿un id?)`);
  };
  ver(obj, "$");
  return p;
}

// ---------- tablón ----------

export function construirTablon({ hoy, fuentes }) {
  const f = fuentes;
  const senales = {};
  if (f.prioridad) senales.prioridad_precision = { de: "CBD", para: "CAD", ...senal({ tipo: "prioridad_precision", ...f.prioridad }) };
  if (f.fiabilidad) senales.promocionables = { de: "CAD", para: "CBD", ...senal({ tipo: "promocionables", ...f.fiabilidad }) };
  senales.diario_variables = { de: "Vicepresidente", para: "CAD", ...(f.diario ? senal({ tipo: "diario_variables", ...f.diario }) : { fuente: "datos-robots/aprendizaje/momentos-actividad.json", fecha: null, caduca: null, nota: "Sin agregado público del diario: queda vacía. Nunca recuentos de personas aquí; lo privado va a comun (kpis/costaviva/).", valores: null }) };
  if (f.costes) senales.costes_robots = { de: "todos", para: "CFO", ...senal({ tipo: "costes_robots", ...f.costes }) };
  const tablon = { version: VERSION, generado: hoy, nota: "Tablón de señales entre los algoritmos del comité (scripts/senales/, sin IA). Cada señal: fuente, fecha de la fuente, caduca (después se ignora) y valores. Ver TABLON.md.", senales };
  const p = problemasPrivacidad(tablon);
  if (p.length) throw new Error(`El tablón no pasa la guarda de privacidad: ${p.slice(0, 5).join("; ")}`);
  return tablon;
}

// Ajuste de zona para el elector de reels (aprendizaje.mjs elegir): +0,25 a
// las promocionables, −0,25 a las que evitar, nada al resto. Es un empujón
// (la puntuación de un reel es log2 de vistas relativas): el 30 % de
// exploración y las reglas de calendario siguen igual.
export function ajusteReels(tablon, hoy) {
  const s = tablon?.senales?.promocionables;
  if (!vigente(s, hoy)) return {};
  const out = {};
  for (const z of s.valores.promocionables || []) out[z] = AJUSTE_REELS.promocionable;
  for (const z of s.valores.evitar || []) out[z] = AJUSTE_REELS.evitar;
  return out;
}

// Peso 0-1 por cámara para ordenar qué etiquetar primero (aprendizaje semanal).
export function pesoCamaras(prioridad, hoy) {
  if (!prioridad || !prioridad.caduca || String(hoy).slice(0, 10) > prioridad.caduca) return {};
  return prioridad.camaras || {};
}

export function markdown(t) {
  const s = t.senales;
  const L = [`# Tablón de señales (${t.generado})`, "", "Cada rol del comité publica aquí lo que aprende su algoritmo y lee lo de los otros. Sin IA; lo escribe `scripts/senales/tablon.mjs` los lunes (`tablon-senales.yml`). Una señal caducada se ignora.", ""];
  const cab = (x, titulo) => L.push(`## ${titulo}`, "", `${x.de} → ${x.para} · fuente \`${x.fuente}\` · del ${x.fecha ?? "—"} · caduca ${x.caduca ?? "—"}`, "");
  if (s.prioridad_precision) {
    const v = s.prioridad_precision.valores;
    cab(s.prioridad_precision, "Prioridad de precisión (dónde y qué interesa)");
    L.push("Zonas: " + (v.zonas.slice(0, 5).map((z) => `${z.zona} ${String(z.puntuacion).replace(".", ",")}`).join(" · ") || "—"), "");
    L.push("Spots: " + (v.spots.slice(0, 5).map((x) => `${x.spot} ${String(x.gsc_pct).replace(".", ",")} %`).join(" · ") || "—"), "");
    L.push("Variables buscadas: " + (v.variables.slice(0, 5).map((x) => `${x.valor} ${String(x.pct).replace(".", ",")} %`).join(" · ") || "—"), "");
  }
  if (s.promocionables) {
    const v = s.promocionables.valores;
    cab(s.promocionables, "Promocionables (dónde el algoritmo es fiable)");
    L.push(`Promocionables: ${v.promocionables.join(", ") || "ninguna"}. Evitar: ${v.evitar.join(", ") || "ninguna"}. Sin medida propia: ${v.zonas.filter((z) => z.estado === "sin_medida").length} zonas.`, "");
    for (const z of v.zonas.filter((x) => x.estado !== "sin_medida").slice(0, 8)) {
      L.push(`- ${z.zona}: ${String(z.fiabilidad).replace(".", ",")} % (${Object.entries(z.modulos).map(([m, x]) => `${m} ${String(x.fiab_app).replace(".", ",")} %${x.en_app ? "" : ` (la app aún da la fuente tal cual; con la corrección, ${String(x.fiab).replace(".", ",")} %)`}`).join(", ")})`);
    }
    L.push("");
  }
  const d = s.diario_variables;
  cab(d, "Diario de capturas (qué acompaña a las picadas)");
  L.push(d.valores ? d.valores.map((x) => `${x.variable}: ${x.valores.slice(0, 2).map((y) => `${y.valor} ${String(y.pct).replace(".", ",")} %`).join(", ")}`).join(" · ") : d.nota, "");
  if (s.costes_robots) {
    const v = s.costes_robots.valores;
    cab(s.costes_robots, "Coste de los robots (minutos de Actions, 30 días)");
    L.push(`${v.minutos_30d} min de reloj en ${v.workflows_medidos} workflows (repo público: Actions gratis). Más caras: ${v.familias.slice(0, 4).map((f) => `${f.familia} ${f.minutos_30d} min`).join(" · ")}.`, "");
  }
  return L.join("\n");
}
