// assets/js/matriz-mapa.js
//
// «Matriz de momentos» en admin.html (2026-12-04, Mikel: «un mapa de N
// variables donde ir poniendo puntos cada vez que alguien pesca algo»). Elige
// dos variables para los ejes y una especie: las capturas de esa especie salen
// en color, las picadas en otro, los momentos de esfuerzo en que se buscaba esa
// especie y no salió en gris, y los momentos sin captura en los que no se
// sabe qué se buscaba (objetivo «desconocido») en otro gris, aparte (no son
// intentos fallidos de nada). Al tocar un punto, su ficha.
//
// Puro (sin DOM): devuelve SVG y HTML como texto; admin.html lo pinta. SVG
// propio, sin librerías. Test: test/matriz-mapa.test.js.

import { buscoEspecie } from "./objetivo-salida.js";

// Variables de los ejes: id -> [etiqueta, ruta dentro de la fila].
export const VARIABLES = [
  ["hora", "Hora del día", (f) => horaNum(f.hora_local)],
  ["mes", "Mes", (f) => f.datos?.fase?.mes],
  ["ola", "Ola (m)", (f) => f.datos?.momento?.ola_m],
  ["ola_periodo", "Periodo de la ola (s)", (f) => f.datos?.momento?.ola_periodo_s],
  ["fondo", "Mar de fondo (m)", (f) => f.datos?.momento?.fondo_m],
  ["fondo_periodo", "Periodo del mar de fondo (s)", (f) => f.datos?.momento?.fondo_periodo_s],
  ["viento", "Viento (km/h)", (f) => f.datos?.momento?.viento_kmh],
  ["racha", "Rachas (km/h)", (f) => f.datos?.momento?.racha_kmh],
  ["presion", "Presión (hPa)", (f) => f.datos?.momento?.presion_hpa],
  ["presion_3h", "Cambio de presión en 3 h", (f) => f.datos?.momento?.presion_cambio_3h],
  ["presion_72h", "Cambio de presión en 72 h", (f) => f.datos?.antes?.["72h"]?.presion_cambio],
  ["agua", "Agua (°C)", (f) => f.datos?.momento?.agua_c],
  ["agua_anomalia", "Agua frente a lo normal del mes (°C)", (f) => f.datos?.anomalia?.agua_c],
  ["agua_5d", "Cambio del agua en 5 días (°C)", (f) => f.datos?.fase?.agua_cambio_5d],
  ["aire", "Aire (°C)", (f) => f.datos?.momento?.aire_c],
  ["nubes", "Nubes (%)", (f) => f.datos?.momento?.nubes_pct],
  ["corriente", "Corriente (m/s)", (f) => f.datos?.momento?.corriente_ms],
  ["marea_altura", "Altura de marea (m)", (f) => f.datos?.momento?.marea?.altura_m],
  ["a_pleamar", "Horas a la pleamar", (f) => f.datos?.momento?.marea?.horas_a_pleamar],
  ["coeficiente", "Coeficiente de marea", (f) => f.datos?.momento?.astro?.coeficiente],
  ["luna", "Luna iluminada (0-1)", (f) => f.datos?.momento?.astro?.luna_fraccion],
  ["sol_altura", "Altura del sol (°)", (f) => f.datos?.momento?.astro?.sol_altura],
  ["turbidez", "Turbidez (saturación de la cámara)", (f) => f.datos?.momento?.turbidez?.saturacion],
  ["frente_km", "Distancia al frente (km)", (f) => f.datos?.momento?.frentes?.frente_km],
  ["caudal", "Caudal del río del spot (m³/s)", (f) => f.datos?.momento?.rio?.caudal_m3s],
  ["caudal_3d", "Cambio del caudal en 3 días (m³/s)", (f) => f.datos?.momento?.rio?.cambio_3d_m3s],
  ["rio_km", "Distancia a la desembocadura (km)", (f) => f.datos?.momento?.rio?.distancia_desembocadura_km],
  ["ola_max_72h", "Ola máxima 72 h antes (m)", (f) => f.datos?.antes?.["72h"]?.ola_max],
  ["ola_max_5d", "Ola máxima 5 días antes (m)", (f) => f.datos?.antes?.["5d"]?.ola_max],
  ["ola_max_10d", "Ola máxima 10 días antes (m)", (f) => f.datos?.antes?.["10d"]?.ola_max],
  ["lluvia_72h", "Lluvia 72 h antes (mm)", (f) => f.datos?.antes?.["72h"]?.lluvia_mm],
  ["lluvia_5d", "Lluvia 5 días antes (mm)", (f) => f.datos?.antes?.["5d"]?.lluvia_mm],
  ["temporal", "Días desde el último temporal", (f) => f.datos?.dias_desde_temporal],
  ["ola_despues_24h", "Ola máxima 24 h después (m)", (f) => f.datos?.despues?.["24h"]?.ola_max],
  ["talla", "Talla (cm)", (f) => f.datos?.fase?.talla_cm],
  ["indice", "Índice de la especie elegida", (f, especie) => f.datos?.indices?.[especie]?.p],
];
const POR_ID = new Map(VARIABLES.map((v) => [v[0], v]));
export const etiquetaVariable = (id) => POR_ID.get(id)?.[1] || id;

function horaNum(h) {
  const m = String(h || "").match(/^(\d\d):(\d\d)/);
  return m ? +(Number(m[1]) + Number(m[2]) / 60).toFixed(2) : null;
}
export function valorDe(fila, id, especie = null) {
  const v = POR_ID.get(id)?.[2](fila, especie);
  return v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v);
}

export const CLASES = {
  captura: { texto: "Captura", color: "#E4572E" },
  picada: { texto: "Picada", color: "#F2A541" },
  esfuerzo: { texto: "Se buscaba y no salió", color: "#8E8E93" },
  generico: { texto: "«Lo que salga» y no salió", color: "#B7B7BC" },
  desconocido: { texto: "Sin captura, no se sabe qué se buscaba", color: "#D9D4CF" },
};

// Clase de una fila para una especie (o para «todas» si especie es null).
export function claseFila(f, especie, { soloBuscada = false } = {}) {
  const obj = f.datos?.objetivo || { origen: f.objetivo_origen || "desconocido", especies: [] };
  const conCaptura = f.tipo === "captura" || f.tipo === "observada";
  if (!especie) {
    if (conCaptura) return "captura";
    if (f.tipo === "picada") return "picada";
    return obj.origen === "desconocido" ? "desconocido" : "esfuerzo";
  }
  if (conCaptura && f.especie === especie) return "captura";
  const b = buscoEspecie(obj, especie);
  if (f.tipo === "picada") return b === "si" ? "picada" : b === "generico" && !soloBuscada ? "picada" : null;
  // Se buscaba y no salió (aunque saliera otra especie en ese momento).
  if (b === "si") return "esfuerzo";
  if (b === "generico") return soloBuscada ? null : "generico";
  if (b === "desconocido") return soloBuscada || conCaptura ? null : "desconocido";
  return null; // no se buscaba: ni punto
}

// Filtros: especie, mes (1-12 o null), modalidad, soloBuscada, tipos.
export function puntosMapa(filas, { especie = null, x, y, mes = null, modalidad = null, soloBuscada = false } = {}) {
  const out = [];
  for (const f of filas || []) {
    if (mes && f.datos?.fase?.mes !== mes) continue;
    if (modalidad && f.modalidad !== modalidad) continue;
    const clase = claseFila(f, especie, { soloBuscada });
    if (!clase) continue;
    const vx = valorDe(f, x, especie), vy = valorDe(f, y, especie);
    if (vx === null || vy === null) continue;
    out.push({ x: vx, y: vy, clase, clave: f.clave, especie: f.especie });
  }
  // Los grises debajo: se pintan primero.
  const orden = ["desconocido", "generico", "esfuerzo", "picada", "captura"];
  return out.sort((a, b) => orden.indexOf(a.clase) - orden.indexOf(b.clase));
}

export function recuento(puntos) {
  const n = {};
  for (const p of puntos) n[p.clase] = (n[p.clase] || 0) + 1;
  return n;
}

function rango(vals) {
  if (!vals.length) return [0, 1];
  let a = Math.min(...vals), b = Math.max(...vals);
  if (a === b) { a -= 1; b += 1; }
  const m = (b - a) * 0.05;
  return [a - m, b + m];
}
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(1)).toString().replace(".", ",");

// SVG de dispersión. Cada punto lleva data-clave (para la ficha).
export function svgDispersion(puntos, { x, y, ancho = 640, alto = 420 } = {}) {
  const ml = 52, mr = 12, mt = 12, mb = 42;
  const [x0, x1] = rango(puntos.map((p) => p.x)), [y0, y1] = rango(puntos.map((p) => p.y));
  const px = (v) => ml + ((v - x0) / (x1 - x0)) * (ancho - ml - mr);
  const py = (v) => alto - mb - ((v - y0) / (y1 - y0)) * (alto - mt - mb);
  const ticks = (a, b) => Array.from({ length: 5 }, (_, i) => a + ((b - a) * i) / 4);
  const partes = [`<svg viewBox="0 0 ${ancho} ${alto}" width="100%" role="img" aria-label="${esc(`${etiquetaVariable(y)} frente a ${etiquetaVariable(x)}`)}" style="max-width:${ancho}px; display:block; font-family:inherit;">`];
  partes.push(`<rect x="${ml}" y="${mt}" width="${ancho - ml - mr}" height="${alto - mt - mb}" fill="none" stroke="var(--linea, #ddd)"/>`);
  for (const t of ticks(x0, x1)) partes.push(`<line x1="${px(t)}" x2="${px(t)}" y1="${alto - mb}" y2="${alto - mb + 4}" stroke="currentColor" opacity="0.5"/><text x="${px(t)}" y="${alto - mb + 16}" font-size="11" text-anchor="middle" fill="currentColor" opacity="0.75">${fmt(t)}</text>`);
  for (const t of ticks(y0, y1)) partes.push(`<line x1="${ml - 4}" x2="${ml}" y1="${py(t)}" y2="${py(t)}" stroke="currentColor" opacity="0.5"/><text x="${ml - 6}" y="${py(t) + 4}" font-size="11" text-anchor="end" fill="currentColor" opacity="0.75">${fmt(t)}</text>`);
  partes.push(`<text x="${(ml + ancho - mr) / 2}" y="${alto - 6}" font-size="12" text-anchor="middle" fill="currentColor">${esc(etiquetaVariable(x))}</text>`);
  partes.push(`<text transform="translate(13 ${(mt + alto - mb) / 2}) rotate(-90)" font-size="12" text-anchor="middle" fill="currentColor">${esc(etiquetaVariable(y))}</text>`);
  for (const p of puntos) {
    const c = CLASES[p.clase];
    const r = p.clase === "captura" ? 6 : p.clase === "picada" ? 5 : 4.5;
    partes.push(`<circle cx="${px(p.x).toFixed(1)}" cy="${py(p.y).toFixed(1)}" r="${r}" fill="${c.color}" fill-opacity="${p.clase === "captura" || p.clase === "picada" ? 0.9 : 0.75}" stroke="#fff" stroke-width="1" data-clave="${esc(p.clave)}" style="cursor:pointer"><title>${esc(c.texto)}${p.especie ? ` · ${esc(p.especie)}` : ""}</title></circle>`);
  }
  partes.push("</svg>");
  return partes.join("");
}

export function leyendaHTML(puntos) {
  const n = recuento(puntos);
  return Object.entries(CLASES).filter(([k]) => n[k]).map(([k, c]) => `<span style="display:inline-flex; align-items:center; gap:5px; margin-right:12px;"><span style="width:11px; height:11px; border-radius:50%; background:${c.color}; display:inline-block;"></span>${esc(c.texto)} (${n[k]})</span>`).join("");
}

// Coordenadas paralelas (opcional): una línea por punto con todas las
// variables elegidas, cada eje normalizado a su rango.
// Variables con al menos `minimo` valores en las filas (2026-12-04, Mikel:
// «no entiendo nada»: no se ofrecen ejes vacíos), de más a menos datos.
export function variablesConDatos(filas, ids, { especie = null, minimo = 3 } = {}) {
  return ids
    .map((id) => [id, filas.reduce((n, f) => n + (valorDe(f, id, especie) === null ? 0 : 1), 0)])
    .filter(([, n]) => n >= minimo)
    .sort((a, b) => b[1] - a[1]);
}

export function svgParalelas(filas, varsPedidas, { especie = null, soloBuscada = false, ancho = 760, alto = 320 } = {}) {
  // Solo ejes con datos; etiquetas en dos filas alternas para que no se pisen.
  const vars = variablesConDatos(filas, varsPedidas, { especie, minimo: 2 }).map(([id]) => id);
  if (vars.length < 2) return `<p class="resumen" style="margin:8px;">Todavía no hay datos suficientes para comparar todas las variables.</p>`;
  const ml = 60, mr = 60, mt = 44, mb = 16;
  const lineas = [];
  for (const f of filas) {
    const clase = claseFila(f, especie, { soloBuscada });
    if (!clase) continue;
    const vs = vars.map((v) => valorDe(f, v, especie));
    if (vs.filter((v) => v !== null).length < 2) continue;
    lineas.push({ clase, vs });
  }
  const rangos = vars.map((_, k) => rango(lineas.map((l) => l.vs[k]).filter((v) => v !== null)));
  const ex = (k) => ml + (k * (ancho - ml - mr)) / Math.max(1, vars.length - 1);
  const ey = (k, v) => alto - mb - ((v - rangos[k][0]) / (rangos[k][1] - rangos[k][0])) * (alto - mt - mb);
  const partes = [`<svg viewBox="0 0 ${ancho} ${alto}" width="100%" role="img" aria-label="Coordenadas paralelas" style="max-width:${ancho}px; display:block;">`];
  vars.forEach((v, k) => partes.push(`<line x1="${ex(k)}" x2="${ex(k)}" y1="${mt}" y2="${alto - mb}" stroke="currentColor" opacity="0.35"/><text x="${ex(k)}" y="${k % 2 ? mt - 8 : mt - 24}" font-size="10" text-anchor="middle" fill="currentColor">${esc(etiquetaVariable(v).replace(/ \(.*\)$/, ""))}</text>`));
  const orden = ["desconocido", "generico", "esfuerzo", "picada", "captura"];
  for (const l of lineas.sort((a, b) => orden.indexOf(a.clase) - orden.indexOf(b.clase))) {
    const pts = l.vs.map((v, k) => (v === null ? null : `${ex(k).toFixed(1)},${ey(k, v).toFixed(1)}`)).filter(Boolean).join(" ");
    partes.push(`<polyline points="${pts}" fill="none" stroke="${CLASES[l.clase].color}" stroke-opacity="${l.clase === "captura" ? 0.85 : 0.4}" stroke-width="${l.clase === "captura" ? 1.6 : 1}"/>`);
  }
  partes.push("</svg>");
  return partes.join("");
}

// Ficha de un punto: todas las variables, agrupadas.
export function fichaHTML(f) {
  if (!f) return "";
  const d = f.datos || {};
  const filaKV = (obj, prefijo = "") => Object.entries(obj || {}).flatMap(([k, v]) => {
    if (v === null || v === undefined) return [];
    if (typeof v === "object" && !Array.isArray(v)) return filaKV(v, `${prefijo}${k}.`);
    return [`<tr><td>${esc(prefijo + k)}</td><td>${esc(Array.isArray(v) ? v.map((x) => (typeof x === "object" ? JSON.stringify(x) : x)).join(", ") : v)}</td></tr>`];
  });
  const bloque = (titulo, obj) => {
    const filas = filaKV(obj);
    return filas.length ? `<details${titulo === "Qué pasó" || titulo === "Momento" ? " open" : ""}><summary><b>${esc(titulo)}</b></summary><table class="ficha-matriz"><tbody>${filas.join("")}</tbody></table></details>` : "";
  };
  const indices = Object.entries(d.indices || {}).sort((a, b) => b[1].p - a[1].p).map(([id, x]) => ({ [id]: `${x.p} (${x.nivel || "—"})${x.factores?.length ? ` · ${x.factores.map((y) => `${y.f} ${y.a > 0 ? "+" : ""}${y.a}`).join(", ")}` : ""}` }));
  return [
    `<p style="margin:0 0 6px;"><b>${esc(CLASES[f.tipo === "observada" ? "captura" : f.tipo === "nada" ? "esfuerzo" : f.tipo]?.texto || f.tipo)}</b>${f.especie ? ` · ${esc(f.especie)}` : ""} · ${esc(f.fecha)} ${esc(f.hora_local || "")} · ${esc(f.region || "")} · ${esc(f.modalidad || "")}${f.spot_serie ? ` · serie de ${esc(f.spot_serie)}` : ""}${f.completo ? "" : " · <i>incompleto</i>"}</p>`,
    bloque("Qué pasó", { ...d.que, cantidad: f.cantidad }),
    bloque("Qué se buscaba", d.objetivo),
    bloque("Momento", d.momento),
    bloque("Antes", d.antes),
    bloque("Después", d.despues),
    bloque("Frente a lo normal del mes", { ...d.anomalia, dias_desde_temporal: d.dias_desde_temporal }),
    bloque("Pronóstico de la app frente a lo medido", d.prevision),
    bloque("Índice de cada especie", Object.assign({}, ...indices)),
    bloque("Fase", d.fase),
    d.faltan?.length ? `<p class="resumen">Falta: ${esc(d.faltan.join(", "))}</p>` : "",
  ].join("");
}

// Especies presentes (para el desplegable), más frecuentes primero.
export function especiesPresentes(filas) {
  const n = new Map();
  for (const f of filas || []) {
    const ids = [f.especie, ...(f.datos?.objetivo?.especies || [])].filter(Boolean);
    for (const id of new Set(ids)) n.set(id, (n.get(id) || 0) + (f.especie === id ? 10 : 1));
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
}
