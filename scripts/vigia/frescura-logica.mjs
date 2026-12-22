// Vigía de frescura: lógica pura (sin red). La usa scripts/vigia/frescura.mjs
// y la prueba test/vigia-frescura.test.js. Los campos y sus umbrales están en
// scripts/vigia/frescura-campos.mjs.
import { CAMPOS, CLAVES_PREVISION, CLAVES_SPOT, CLAVES_BLOQUE, CUENCAS_CAUDAL, CAUDALES_SIN_SERVICIO } from "./frescura-campos.mjs";

const H = 3600 * 1000;

// Hora de Madrid a propósito -> instante UTC (con el cambio de hora). Los SAIH del
// Cantábrico fechan "22:50 | 02-12-2026" en hora peninsular.
export function madridAUtc(anio, mes, dia, hora = 0, min = 0) {
  const supuesto = Date.UTC(anio, mes - 1, dia, hora, min);
  const partes = new Intl.DateTimeFormat("en-GB", {
    // a propósito: los SAIH fechan en hora peninsular
    timeZone: "Europe/Madrid", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(supuesto));
  const v = Object.fromEntries(partes.map((p) => [p.type, +p.value]));
  const comoMadrid = Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute);
  return supuesto - (comoMadrid - supuesto);
}

// Cualquier fecha de las fuentes -> milisegundos, o null.
// "AAAA-MM-DD" (un día sin hora) cuenta como el mediodía UTC de ese día.
export function aMs(valor) {
  if (valor == null || valor === "") return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const s = String(valor).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return Date.parse(`${s}T12:00:00Z`);
  let m = /^(\d{1,2}):(\d{2}) \| (\d{2})-(\d{2})-(\d{4})$/.exec(s);
  if (m) return madridAUtc(+m[5], +m[4], +m[3], +m[1], +m[2]);
  // "2026-12-02T22:00" sin zona: UTC (Open-Meteo con timezone=GMT).
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return Date.parse(`${s}Z`);
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

const maxFecha = (valores) => {
  let max = null;
  for (const v of valores) {
    const t = aMs(v);
    if (t != null && (max == null || t > max)) max = t;
  }
  return max;
};

const esNz = (spot) => String(spot?.zona || "").startsWith("Pacific/");

// Cada extractor recibe el JSON (y el contexto) y devuelve
// { fecha: ms|null, detalle?, problema?, no_comprobable? }.
export const EXTRACTORES = {
  previsionGenerada(d, { cabeceras = {} } = {}) {
    const spots = Array.isArray(d?.spots) ? d.spots : [];
    const conError = spots.filter((s) => s.error).length;
    const modo = cabeceras["x-prevision"] || "en vivo";
    const detalle = `${spots.length} spots, ${conError} con error, servida ${modo === "precalculada" ? "precalculada" : "calculada en vivo"}`;
    const fecha = aMs(d?.generado_en) ?? maxFecha(spots.map((s) => s.actualizado));
    if (!spots.length) return { fecha, detalle, problema: "/prevision sin spots" };
    if (conError / spots.length > 0.5) return { fecha, detalle, problema: `${conError} de ${spots.length} spots con error` };
    if (modo !== "precalculada") return { fecha, detalle, problema: "no llega la precalculada: la Function la calcula en vivo (más de 75 min sin subir prevision/es.json)" };
    return { fecha, detalle };
  },

  vientoMet(d) {
    const spots = (Array.isArray(d?.spots) ? d.spots : []).filter((s) => !esNz(s) && !s.error);
    const met = spots.filter((s) => s.fuenteViento === "metno").length;
    const aviso = spots.find((s) => s.avisoViento)?.avisoViento;
    const detalle = `${met} de ${spots.length} spots con viento de MET Norway${aviso ? ` (aviso: ${aviso})` : ""}`;
    const fecha = aMs(d?.generado_en) ?? maxFecha(spots.map((s) => s.actualizado));
    if (!spots.length) return { fecha: null, detalle, no_comprobable: true };
    if (met / spots.length < 0.5) return { fecha, detalle, problema: "la app ha vuelto al viento de Open-Meteo: la instantánea de MET no llega o tiene más de 6 h" };
    return { fecha, detalle };
  },

  turbidezApp(d) {
    const t = d?.turbidez && typeof d.turbidez === "object" ? Object.values(d.turbidez) : [];
    const fecha = maxFecha(t.map((x) => x?.actualizado));
    return { fecha, detalle: `${t.length} cámaras con turbidez; la más nueva del ${fecha ? new Date(fecha).toISOString().slice(0, 10) : "?"}` };
  },

  camarasApp(d) {
    const c = d?.camaras && typeof d.camaras === "object" ? Object.values(d.camaras) : [];
    const sinSenal = c.filter((x) => x?.sinSenal).length;
    return { fecha: maxFecha(c.map((x) => x?.comprobadoEn)), detalle: `${c.length} cámaras, ${sinSenal} sin señal` };
  },

  monteRiosApp(d) {
    const fechas = [];
    for (const rio of Object.values(d?.monteRios || {})) for (const p of Object.values(rio || {})) fechas.push(p?.actualizado);
    return { fecha: maxFecha(fechas), detalle: `${fechas.length} puntos de monte` };
  },

  boyasApp(d) {
    const b = Array.isArray(d?.boyas) ? d.boyas : [];
    const conError = b.filter((x) => x?.error || !x?.actualizado).length;
    return { fecha: maxFecha(b.map((x) => x?.actualizado)), detalle: `${b.length} boyas, ${conError} sin dato` };
  },

  rayos(d) {
    const r = d?.rayosNacional;
    if (r?.error) return { fecha: null, problema: `error: ${String(r.error).slice(0, 120)}` };
    return { fecha: aMs(r?.actualizado) };
  },

  // Por cuenca (2026-12-14): una cuenca que falla saca sus ríos null y el
  // motivo en `errores`; si está en CAUDALES_SIN_SERVICIO y no ha pasado su
  // fecha de revisión, se dice en el detalle pero no pone el campo en rojo.
  // Un río null con su cuenca respondiendo SÍ es problema (estación renombrada).
  caudales(d, { ahora = Date.now(), sinServicio = CAUDALES_SIN_SERVICIO } = {}) {
    const c = d?.caudales && typeof d.caudales === "object" ? d.caudales : {};
    const errores = { ...(c.errores || {}) };
    if (c.error) errores.desconocida = c.error; // formato de antes del 2026-12-14
    const rios = Object.entries(c).filter(([k]) => k !== "error" && k !== "errores");
    const conDato = rios.filter(([, v]) => v && v.caudal != null);
    const sin = rios.filter(([, v]) => !v || v.caudal == null).map(([k]) => k);
    const fecha = maxFecha(conDato.map(([, v]) => v.actualizado));
    const hoy = new Date(ahora).toISOString().slice(0, 10);
    const problemas = [];
    const avisos = [];
    for (const [cuenca, motivo] of Object.entries(errores)) {
      const conocida = sinServicio[cuenca];
      if (conocida && hoy <= conocida.revisar) avisos.push(`${cuenca} sin servicio conocido desde ${conocida.desde} (${conocida.motivo}; se revisa el ${conocida.revisar})`);
      else if (conocida) problemas.push(`${cuenca} sigue caída y pasó su fecha de revisión (${conocida.revisar}): ${String(motivo).slice(0, 120)}`);
      else problemas.push(`la cuenca ${cuenca} falla: ${String(motivo).slice(0, 120)}`);
    }
    const deCuencaCaida = new Set(Object.keys(errores).flatMap((k) => CUENCAS_CAUDAL[k] || []));
    const sueltos = sin.filter((r) => !deCuencaCaida.has(r));
    if (sueltos.length) problemas.push(`sin dato de ${sueltos.join(", ")} con su cuenca respondiendo (¿estación renombrada?)`);
    for (const [cuenca] of Object.entries(sinServicio)) {
      if (!(cuenca in errores) && (CUENCAS_CAUDAL[cuenca] || []).some((r) => c[r]?.caudal != null)) avisos.push(`${cuenca} vuelve a responder: quitarla de CAUDALES_SIN_SERVICIO`);
    }
    const detalle = [`${conDato.length} de ${rios.length} ríos con dato${sin.length ? ` (sin dato: ${sin.join(", ")})` : ""}`, ...avisos].join("; ");
    if (problemas.length) return { fecha, detalle, problema: problemas.join("; ") };
    return { fecha, detalle };
  },

  estacionesAemet(d) {
    const e = d?.estacionesAemet;
    if (e == null) return { fecha: null, no_comprobable: true, detalle: "no viene en /prevision (¿sin AEMET_API_KEY?)" };
    if (e.error) return { fecha: null, problema: `error: ${String(e.error).slice(0, 120)}` };
    const v = Object.values(e);
    return { fecha: maxFecha(v.map((x) => x?.actualizado)), detalle: `${v.length} estaciones` };
  },

  radarLluvia(d) {
    const n = Array.isArray(d?.tomas) ? d.tomas.length : 0;
    if (d?.error) return { fecha: null, problema: String(d.reason || "radar no disponible") };
    if (!d?.ultima) return { fecha: null, detalle: "0 tomas", problema: "sin tomas de radar en las últimas horas" };
    return { fecha: aMs(d.ultima), detalle: `${n} tomas` };
  },

  cielo(d) {
    const o = d?.observado;
    if (!o) return { fecha: null, problema: "sin observación" };
    return { fecha: aMs(o.hora), detalle: o.nombre ? `estación ${o.nombre}` : undefined };
  },

  vientoCampo(d) {
    const s = Array.isArray(d?.snapshots) ? d.snapshots : [];
    if (!s.length) return { fecha: null, problema: "sin instantáneas" };
    return { fecha: aMs(s[0].hora), detalle: `${s.length} horas` };
  },

  luna(d, { ahora = Date.now() } = {}) {
    if (!d?.fase) return { fecha: null, problema: "sin fase" };
    return { fecha: ahora, detalle: `${d.fase}, ${d.iluminacion ?? "?"} %` };
  },

  // Sin red: `existe(ruta)` lo pone el que llama (fs.existsSync).
  coberturaLinz(_d, { ahora = Date.now(), existe = () => true } = {}) {
    const anios = [...new Set([new Date(ahora).getUTCFullYear(), new Date(ahora + 60 * 24 * H).getUTCFullYear()])];
    const faltan = anios.filter((a) => !existe(`datos/nz/linz-mareas-${a}.json`));
    if (faltan.length) return { fecha: null, problema: `falta datos/nz/linz-mareas-${faltan.join(", ")}.json` };
    return { fecha: ahora, detalle: `años ${anios.join(", ")} cubiertos` };
  },
};

export function describirFuente(c) {
  switch (c.lector) {
    case "prevision": return `/prevision · ${c.extraer}`;
    case "storage": return `Storage fuentes-gratuitas/${c.ruta}`;
    case "bd": return `Supabase ${c.tabla}.${c.columna}`;
    case "endpoint": return c.ruta.split("?")[0];
    case "github": return `repo ${c.ruta}`;
    case "repo": return `repo (${c.extraer})`;
    default: return c.lector;
  }
}

const redondear = (h) => (h == null ? null : Math.round(h * 10) / 10);

// medidas: { [id]: { fecha, detalle, problema, no_comprobable, error } }
// Tabla que puede estar vacía con razón (`vacia_si_workflow`): la fecha es la
// de la última ejecución buena del robot que la recalcula. Sin ninguna, el
// problema de siempre. runs: respuesta de /actions/workflows/<f>/runs.
export function medidaTablaVacia(runs) {
  const fecha = maxFecha((runs?.workflow_runs || [])
    .filter((r) => r.conclusion === "success" && r.event === "workflow_dispatch")
    .map((r) => r.updated_at));
  if (fecha == null) return { fecha: null, problema: "tabla vacía y ninguna ejecución buena de su robot" };
  return { fecha, detalle: "tabla vacía con el robot al día: nada que publicar ahora" };
}

export function evaluar(medidas, { ahora = Date.now(), campos = CAMPOS } = {}) {
  const res = campos.map((c) => {
    const m = medidas[c.id] || { error: "no medido" };
    const base = {
      id: c.id,
      nombre: c.nombre,
      fuente: describirFuente(c),
      max_horas: c.max_horas,
      workflow_productor: c.workflow_productor,
      ficheros_relevantes: c.ficheros || [],
      diagnostico: c.diagnostico,
    };
    const edad = m.fecha != null ? (ahora - m.fecha) / H : null;
    const detalles = [m.detalle].filter(Boolean);
    let estado = "ok";
    if (m.error || m.no_comprobable) {
      estado = "no_comprobable";
      if (m.error) detalles.push(String(m.error));
    } else if (m.problema) {
      estado = "viejo";
      detalles.unshift(m.problema);
    } else if (m.fecha == null) {
      estado = "viejo";
      detalles.unshift("sin fecha");
    } else if (edad > c.max_horas) {
      estado = "viejo";
      detalles.unshift(`${formatoEdad(edad)} (máx. ${formatoEdad(c.max_horas)})`);
    }
    return { ...base, edad_horas: redondear(edad), fecha: m.fecha != null ? new Date(m.fecha).toISOString() : null, estado, detalle: detalles.join("; ") };
  });

  // La app no puede ir por detrás de su fuente (caso de la turbidez).
  const porId = Object.fromEntries(res.map((r) => [r.id, r]));
  for (const c of campos) {
    if (!c.comparar) continue;
    const r = porId[c.id];
    const f = porId[c.comparar.con];
    if (!r || !f || r.fecha == null || f.fecha == null || r.estado === "no_comprobable") continue;
    const desfase = (Date.parse(f.fecha) - Date.parse(r.fecha)) / H;
    if (desfase > c.comparar.max_desfase_horas) {
      r.estado = "viejo";
      r.detalle = [`la app va ${formatoEdad(desfase)} por detrás de ${c.comparar.con} (enseña ${r.fecha.slice(0, 16).replace("T", " ")}, la fuente tiene ${f.fecha.slice(0, 16).replace("T", " ")} UTC)`, r.detalle].filter(Boolean).join("; ");
    }
  }
  return res;
}

export function formatoEdad(h) {
  if (h == null) return "?";
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${Math.round(h * 10) / 10} h`;
  return `${Math.round((h / 24) * 10) / 10} días`;
}

// Claves de /prevision sin campo de frescura declarado.
export function clavesSinUmbral(prev) {
  const nuevas = [];
  for (const k of Object.keys(prev || {})) if (!(k in CLAVES_PREVISION)) nuevas.push(k);
  const spot = new Set();
  const bloque = new Set();
  for (const s of Array.isArray(prev?.spots) ? prev.spots : []) {
    for (const k of Object.keys(s)) if (!(k in CLAVES_SPOT)) spot.add(k);
    for (const b of Array.isArray(s.bloques) ? s.bloques : []) for (const k of Object.keys(b)) if (!(k in CLAVES_BLOQUE)) bloque.add(k);
  }
  return [...nuevas, ...[...spot].map((k) => `spots[].${k}`), ...[...bloque].map((k) => `spots[].bloques[].${k}`)];
}

const ICONO = { ok: "✅", viejo: "❌", no_comprobable: "❔" };

export function tablaMarkdown(res) {
  const filas = res.map((r) => `| ${ICONO[r.estado]} ${r.estado} | ${r.nombre} | ${r.fuente} | ${formatoEdad(r.edad_horas)} | ${formatoEdad(r.max_horas)} | ${String(r.detalle || "").replace(/\|/g, "/")} |`);
  return ["| Estado | Campo | Fuente | Edad | Máx. | Detalle |", "|---|---|---|---|---|---|", ...filas].join("\n");
}

// Sección «Frescura de los datos» del informe diario (texto corto).
export function textoInforme(res, clavesNuevas = []) {
  const viejos = res.filter((r) => r.estado === "viejo");
  const nc = res.filter((r) => r.estado === "no_comprobable");
  const lineas = [];
  if (!viejos.length) lineas.push(`  - ✅ Todo al día (${res.length - nc.length} de ${res.length} campos comprobados).`);
  else {
    lineas.push(`  - ❌ ${viejos.length} de ${res.length} campos con datos viejos:`);
    for (const r of viejos) lineas.push(`    - ${r.nombre}: ${r.detalle} → ${r.workflow_productor}`);
  }
  if (nc.length) lineas.push(`  - ❔ Sin comprobar: ${nc.map((r) => r.nombre).join("; ")}`);
  if (clavesNuevas.length) lineas.push(`  - ⚠️ Campos nuevos de /prevision sin umbral en scripts/vigia/frescura-campos.mjs: ${clavesNuevas.join(", ")}`);
  // Va dentro de un literal de plantilla de JS en daily-report.yml.
  return lineas.join("\n").replace(/`/g, "'").replace(/\$\{/g, "$ {");
}

export function resultadoJson(res, { ahora = Date.now(), clavesNuevas = [] } = {}) {
  return {
    generado: new Date(ahora).toISOString(),
    resumen: {
      ok: res.filter((r) => r.estado === "ok").length,
      viejo: res.filter((r) => r.estado === "viejo").length,
      no_comprobable: res.filter((r) => r.estado === "no_comprobable").length,
    },
    claves_sin_umbral: clavesNuevas,
    campos: res.map(({ fecha, ...r }) => ({ ...r, fecha })),
  };
}
