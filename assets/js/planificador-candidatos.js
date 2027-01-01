// assets/js/planificador-candidatos.js
//
// Puntos de pesca concretos en el mar a lo largo de una ruta en barco
// (2026-12-04, Mikel: «calas, abrigos, puntas, bajos y bocanas de ría que
// merezca la pena probar desde barco, aunque no sean spots de la app»).
// SIN IA y sin red: solo datos que la app ya tiene en el repo.
//
//   - Cantiles y veriles: isóbatas de 20 y 50 m (assets/datos/isobatas.json,
//     EMODnet DTM 2024, CC BY 4.0; orientativas, no sirven para navegar).
//     Cantil = el veril de 50 m a menos de `cantil_km` del de 20 m.
//   - Calas, ensenadas y puntas: forma de la costa con los polígonos de
//     tierra de OpenStreetMap (assets/datos/tierra/es.geojson, ODbL,
//     simplificados a 0,003°, ~300 m: no ve calas pequeñas). Desde cada
//     punto de mar se mira en 16 rumbos si hay tierra a menos de `abrigo_km`:
//     muchos rumbos con tierra = cala o ensenada (abrigada de esos rumbos);
//     pocos y juntos con tierra muy cerca = punta.
//   - Bocas de ría: tramo «Desembocadura» de assets/datos/rios.json.
//   - Fondo: tipo-fondo.json (EUSeaMap a 500-1000 m de los spots); solo
//     junto a un spot. Sin spot cerca: «fondo sin dato».
//   - Frentes: capas/frentes.json del día (Copernicus), si se pasa.
//   - Zonas sin pesca: un candidato dentro de una reserva se EXCLUYE y se
//     devuelve aparte con su aviso.
//
// Nombres: solo los que salen de datos (spots de la app, puertos de
// assets/datos/puertos.json, ríos de rios.json). Un candidato sin nombre se
// describe por su posición: «cala sin nombre a 1,2 mn al E de Lekeitio».
// Coordenadas redondeadas a 0,01° (~1 km): es una guía, no un punto exacto.
// Nunca marcas privadas ni datos de usuarios. Tests: test/planificador.test.js.

import * as VA from "./ventana-actividad.js";
import { contextoFrentes } from "./frentes.js";
import { distanciaAZona, rumbo, cardinal, desplazar, rumbo16 } from "./planificador.js";

export const CONFIG_CANDIDATOS = {
  corredor_km: 6, // a menos de esto de la línea de la ruta
  cantil_km: 1.0,
  abrigo_km: 2.0,
  paso_km: 0.25,
  rejilla: 0.01, // separación de la rejilla de puntos de mar junto a la costa
  costa_max_km: 1.5, // puntos de mar a menos de esto de tierra
  separacion_km: 3, // entre candidatos del mismo tipo
  max_por_tipo: { cantil: 5, cala: 4, punta: 4, boca: 4 },
};
const KM_POR_MN = 1.852;
// Pendientes de cartografiar (sin coordenadas oficiales en la app): caja
// aproximada solo para avisar, nunca para excluir puntos.
export const ZONAS_SIN_CARTOGRAFIAR = [
  { nombre: "Gaztelugatxe", caja: [43.40, 43.50, -2.85, -2.70], texto: "Gaztelugatxe (biotopo protegido / monumento natural) está pendiente en la app, sin coordenadas oficiales: los puntos de esa zona no se han podido descartar; respeta su normativa" },
];
const red = (x) => Math.round(x * 100) / 100;
const coma = (x, d = 1) => String(+x.toFixed(d)).replace(".", ",");

// ---------------------------------------------------------------------------
// Tierra (OSM): punto en tierra con cajas precalculadas.
// ---------------------------------------------------------------------------
const CACHE = new WeakMap();
function anillosTierra(tierra) {
  if (!tierra) return [];
  if (CACHE.has(tierra)) return CACHE.get(tierra);
  const out = [];
  for (const f of tierra.features || [tierra]) {
    const g = f.geometry || f;
    const pols = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const pol of pols) {
      const a = pol[0];
      let s = 90, n = -90, o = 180, e = -180;
      for (const [x, y] of a) { if (y < s) s = y; if (y > n) n = y; if (x < o) o = x; if (x > e) e = x; }
      out.push({ pol, s, n, o, e });
    }
  }
  CACHE.set(tierra, out);
  return out;
}
function enAnillo(lon, lat, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}
export function enTierra(tierra, lat, lon) {
  for (const r of anillosTierra(tierra)) {
    if (lat < r.s || lat > r.n || lon < r.o || lon > r.e) continue;
    if (enAnillo(lon, lat, r.pol[0]) && !r.pol.slice(1).some((h) => enAnillo(lon, lat, h))) return true;
  }
  return false;
}

// Distancia a tierra (km) en cada uno de los 16 rumbos, hasta maxKm (null =
// no hay tierra en ese rumbo dentro de maxKm).
export function rayos(tierra, p, maxKm = CONFIG_CANDIDATOS.abrigo_km, paso = CONFIG_CANDIDATOS.paso_km) {
  const out = [];
  for (let k = 0; k < 16; k++) {
    let d = null;
    for (let km = paso; km <= maxKm + 1e-9; km += paso) {
      const q = desplazar(p, k * 22.5, km);
      if (enTierra(tierra, q.lat, q.lon)) { d = km; break; }
    }
    out.push(d);
  }
  return out;
}
// Rumbos (cardinales de 16) desde los que el punto está abrigado: tierra en
// ese rumbo a menos de abrigo_km (el mar y el viento que vienen de ahí no
// llegan de lleno).
export const abrigadoDe = (r) => r.map((d, k) => (d !== null ? rumbo16(k * 22.5) : null)).filter(Boolean);

// Forma de la costa en un punto de mar: cala (8 o más de 16 rumbos con
// tierra), punta (tierra muy cerca en 1 a 4 rumbos seguidos) o nada.
export function formaCosta(r) {
  const con = r.filter((d) => d !== null).length;
  if (con >= 8) return "cala";
  const cerca = r.map((d) => d !== null && d <= 0.5);
  const n = cerca.filter(Boolean).length;
  if (n >= 1 && n <= 4 && con <= 6) {
    // contiguos (circular)
    const idx = cerca.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
    const span = Math.min(...idx.map((i0) => Math.max(...idx.map((i) => (i - i0 + 16) % 16))));
    if (span <= 4) return "punta";
  }
  return null;
}
const SECTORES = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
function textoAbrigo(lista) {
  // Sector central de los rumbos abrigados (8 sectores para el texto).
  if (!lista.length) return null;
  const cuenta = {};
  for (const x of lista) { const s = cardinal(["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"].indexOf(x) * 22.5); cuenta[s] = (cuenta[s] || 0) + 1; }
  return SECTORES.filter((s) => cuenta[s] >= 2).join(", ") || null;
}

// ---------------------------------------------------------------------------
// Nombres: «a 1,2 mn al E de Lekeitio» con el sitio con nombre más cercano.
// ---------------------------------------------------------------------------
export function zonaTexto(p, nombres) {
  let mejor = null;
  for (const n of nombres) { const d = VA.distanciaKm(p.lat, p.lon, n.lat, n.lon); if (!mejor || d < mejor.d) mejor = { ...n, d }; }
  if (!mejor) return { texto: "", cerca: null };
  if (mejor.d < 0.5) return { texto: `en ${mejor.nombre}`, cerca: mejor };
  return { texto: `a ${coma(mejor.d / KM_POR_MN)} mn al ${cardinal(rumbo(mejor, p))} de ${mejor.nombre}`, cerca: mejor };
}

function lineaRuta(ruta) {
  const pts = ruta.map((x) => x.mar || x);
  return (p) => {
    let mejor = Infinity, t = 0, acum = 0, tBest = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const L = VA.distanciaKm(a.lat, a.lon, b.lat, b.lon);
      // proyección aproximada en el plano local
      const kx = 111.32 * Math.cos(a.lat * Math.PI / 180), ky = 111.32;
      const vx = (b.lon - a.lon) * kx, vy = (b.lat - a.lat) * ky, px = (p.lon - a.lon) * kx, py = (p.lat - a.lat) * ky;
      const L2 = vx * vx + vy * vy;
      const f = L2 ? Math.max(0, Math.min(1, (px * vx + py * vy) / L2)) : 0;
      const d = Math.hypot(px - f * vx, py - f * vy);
      if (d < mejor) { mejor = d; tBest = acum + f * L; }
      acum += L;
      t = acum;
    }
    return { d: mejor, km_ruta: tBest, total: t };
  };
}
function separar(lista, km, max) {
  const out = [];
  for (const c of lista) {
    if (out.some((x) => VA.distanciaKm(x.lat, x.lon, c.lat, c.lon) < km)) continue;
    out.push(c);
    if (out.length >= max) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Candidatos de una ruta
// ---------------------------------------------------------------------------
// ruta: pasos de puntosDePaso (con .mar). nombres: [{ nombre, lat, lon,
// slug? }] (spots y puertos). Devuelve { candidatos, excluidos, limites }.
export function candidatosRuta({ ruta, isobatas = [], tierra = null, rios = null, tipoFondo = null, zonas = [], frentes = null, nombres = [], cfg = CONFIG_CANDIDATOS }) {
  const enRuta = lineaRuta(ruta);
  const dentroCorredor = (p) => enRuta(p).d <= cfg.corredor_km;
  const out = [];
  const limites = [];
  // 1) Cantiles: veril de 50 m con el de 20 m muy cerca.
  const verts = (prof) => isobatas.filter((f) => f.properties?.profundidad_m === prof)
    .flatMap((f) => (f.geometry?.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry?.coordinates || []]).flat())
    .map(([lon, lat]) => ({ lat, lon })).filter(dentroCorredor);
  const v20 = verts(20), v50 = verts(50);
  if (!v20.length || !v50.length) limites.push("sin isóbatas de 20 y 50 m en el corredor: no se buscan cantiles");
  const cantiles = [];
  for (const p of v50) {
    let d = Infinity;
    for (const q of v20) { const x = VA.distanciaKm(p.lat, p.lon, q.lat, q.lon); if (x < d) d = x; }
    if (d <= cfg.cantil_km) cantiles.push({ ...p, d });
  }
  for (const c of separar(cantiles.sort((a, b) => a.d - b.d), cfg.separacion_km, cfg.max_por_tipo.cantil)) {
    out.push({ tipo: "cantil", lat: c.lat, lon: c.lon, profundidad_m: 35, que: `cantil: del veril de 20 m al de 50 m en unos ${Math.round(c.d * 1000 / 50) * 50} m` });
  }
  // 2) Calas y puntas: rejilla de puntos de mar junto a la costa.
  if (!tierra) limites.push("sin polígonos de tierra: no se buscan calas ni puntas");
  else {
    const pts = ruta.map((x) => x.mar || x);
    const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
    const m = cfg.corredor_km / 111;
    const s = Math.min(...lats) - m, n = Math.max(...lats) + m, o = Math.min(...lons) - m * 1.4, e = Math.max(...lons) + m * 1.4;
    const calas = [], puntas = [];
    for (let lat = s; lat <= n; lat += cfg.rejilla) for (let lon = o; lon <= e; lon += cfg.rejilla) {
      const p = { lat: red(lat), lon: red(lon) };
      if (!dentroCorredor(p) || enTierra(tierra, p.lat, p.lon)) continue;
      const r = rayos(tierra, p, cfg.abrigo_km);
      const minD = Math.min(...r.filter((d) => d !== null));
      if (!(minD <= cfg.costa_max_km)) continue;
      const forma = formaCosta(r);
      const ab = abrigadoDe(r);
      if (forma === "cala") calas.push({ ...p, r, ab, peso: ab.length });
      else if (forma === "punta") puntas.push({ ...p, r, ab, peso: -minD });
    }
    for (const c of separar(calas.sort((a, b) => b.peso - a.peso), cfg.separacion_km, cfg.max_por_tipo.cala)) {
      const t = textoAbrigo(c.ab);
      out.push({ tipo: "cala", lat: c.lat, lon: c.lon, profundidad_m: 10, abrigado_de: c.ab, que: `cala o ensenada${t ? ` abrigada del ${t}` : ""}` });
    }
    for (const c of separar(puntas.sort((a, b) => b.peso - a.peso), cfg.separacion_km, cfg.max_por_tipo.punta)) {
      out.push({ tipo: "punta", lat: c.lat, lon: c.lon, profundidad_m: 20, abrigado_de: c.ab, que: "punta o cabo: la corriente rompe en la punta" });
    }
  }
  // 3) Bocas de ría (rios.json).
  for (const rio of rios?.rios || []) {
    const boca = (rio.puntos || []).find((x) => /desembocadura/i.test(x.tramo || ""));
    if (!boca || !dentroCorredor(boca)) continue;
    // Un poco hacia el mar (0,5 km hacia el punto de la ruta más cercano).
    const masCerca = ruta.map((x) => x.mar || x).reduce((a, b) => (VA.distanciaKm(boca.lat, boca.lon, b.lat, b.lon) < VA.distanciaKm(boca.lat, boca.lon, a.lat, a.lon) ? b : a));
    const p = desplazar(boca, rumbo(boca, masCerca), 0.5);
    out.push({ tipo: "boca", lat: red(p.lat), lon: red(p.lon), profundidad_m: 10, rio: rio.rio, que: `boca de la ría del ${rio.rio}: agua dulce y comida que baja` });
  }
  // Común: nombre, zona, fondo, frente, abrigo, zonas sin pesca.
  const candidatos = [], excluidos = [];
  let i = 0;
  for (const c of out) {
    c.lat = red(c.lat); c.lon = red(c.lon);
    const z = zonaTexto(c, nombres);
    const nombreTipo = { cantil: "cantil", cala: "cala", punta: "punta", boca: "boca de ría" }[c.tipo];
    const id = `cand-${c.tipo}-${++i}`;
    const fondoSpot = z.cerca?.slug && tipoFondo?.spots?.[z.cerca.slug] && z.cerca.d <= 3 ? tipoFondo.spots[z.cerca.slug] : null;
    const f = fondoSpot?.fondo_1000 || fondoSpot?.fondo_500 || null;
    const fondo = f ? (f.roca >= 0.5 ? "fondo de roca" : f.roca >= 0.2 ? "fondo mixto de roca y arena" : "fondo de arena") : null;
    let frente = null;
    if (frentes?.d && frentes.bytes) {
      const fr = contextoFrentes(frentes.d, frentes.bytes, c.lat, c.lon);
      if (Number.isFinite(fr.frente_km) && fr.frente_km <= 10) frente = `frente ${fr.frente_clorofila_km !== null && fr.frente_clorofila_km <= 10 ? "de clorofila" : "térmico"} a ${coma(fr.frente_km)} km (satélite del ${frentes.d.fecha})`;
    }
    const prot = zonas.map((zz) => ({ zz, d: distanciaAZona(c, zz) })).filter((x) => x.d === 0);
    const reserva = prot.find((x) => x.zz.properties?.tipo !== "spa" && x.zz.properties?.tipo !== "parcial");
    const nombre = c.tipo === "boca" ? `Boca de la ría del ${c.rio}` : `${nombreTipo[0].toUpperCase()}${nombreTipo.slice(1)}${/^en /.test(z.texto) ? "" : " sin nombre"} ${z.texto}`.trim();
    const cand = {
      id, tipo: c.tipo, candidato: true, nombre, lat: c.lat, lon: c.lon, profundidad_m: c.profundidad_m,
      que: [c.que, fondo || "fondo sin dato", frente].filter(Boolean).join("; "),
      abrigado_de: c.abrigado_de || null, spot_cercano: z.cerca?.slug && z.cerca.d <= 3 ? z.cerca.slug : null,
      km_ruta: Math.round(enRuta(c).km_ruta * 10) / 10,
    };
    if (reserva) excluidos.push({ ...cand, motivo: `dentro de ${reserva.zz.properties?.nombre || "una zona protegida"}${reserva.zz.properties?.regla ? `: ${reserva.zz.properties.regla}` : ""}` });
    else candidatos.push(cand);
  }
  candidatos.sort((a, b) => a.km_ruta - b.km_ruta);
  // Zonas protegidas que la app aún no tiene cartografiadas
  // (datos/es/zonas-sin-pesca-NOTAS.md): se avisa si la ruta pasa cerca.
  for (const z of ZONAS_SIN_CARTOGRAFIAR) {
    if (ruta.some((x) => { const q = x.mar || x; return q.lat >= z.caja[0] && q.lat <= z.caja[1] && q.lon >= z.caja[2] && q.lon <= z.caja[3]; })) limites.push(z.texto);
  }
  if (!zonas.some((zz) => ruta.some((x) => distanciaAZona(x.mar || x, zz) <= cfg.corredor_km))) limites.push("la app no tiene ninguna zona sin pesca cartografiada en este corredor");
  return { candidatos, excluidos, limites };
}

// Paso de la ruta más cercano a cada candidato (para las paradas).
export function asignarPaso(candidatos, pasos) {
  return candidatos.map((c) => {
    let mejor = null;
    for (const p of pasos) {
      if (p.extremo === "origen") continue;
      const q = p.mar || p;
      const d = VA.distanciaKm(c.lat, c.lon, q.lat, q.lon);
      if (!mejor || d < mejor.d) mejor = { id: p.id, d };
    }
    return { ...c, paso: mejor?.id ?? null };
  });
}

// Plan B con mal tiempo: candidatos abrigados del mar dominante del día.
export function planB(candidatos, dirOlaDominante, max = 3) {
  if (!Number.isFinite(dirOlaDominante)) return [];
  const r = rumbo16(dirOlaDominante);
  const vistos = new Set();
  return candidatos.filter((c) => {
    const k = `${c.lat},${c.lon}`;
    if (!c.abrigado_de?.includes(r) || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).slice(0, max).map((c) => ({ ...c, por_que: `abrigado del mar del ${r}` }));
}
