// functions/_lib/us/mareas-noaa.js
// Marea de un spot de Florida (EE. UU., fase 1, 2026-12-24) con las
// predicciones de NOAA CO-OPS. Lógica pura: los datos los deja
// scripts/fuentes/noaa-mareas.mjs en datos/us/ (no públicos).
//
// Reutiliza mareas-linz.js (la de NZ) en vez de duplicar: el formato
// compacto de los extremos, la interpolación coseno (alturaEn), la hora local
// (etiquetaLocal), el tipo de cada extremo y el coeficiente del día. Devuelve
// la MISMA forma que mareaSpotNZ() y calcularMarea() de España, así que el
// mapa, la ficha, la tabla y el índice no necesitan nada propio.
//
// Licencia: obra del Gobierno federal de EE. UU., dominio público
// (17 U.S.C. § 105). No hace falta permiso; se cita la fuente igualmente y
// se avisa de que no son las tablas oficiales para navegar.
//
// Coeficiente (propio, escala 20-120 como en España y NZ): 100 × rango de la
// pleamar / rango medio de vivas de la estación. NOAA no publica un MHWS
// para cada estación subordinada; el rango de vivas se saca de sus propias
// predicciones del año (media del 10 % de rangos mayores, rangoVivas). No es
// un dato oficial de NOAA. En el Golfo (mareas diurnas o mixtas, de poco
// rango) el coeficiente compara con lo normal de ESA estación.

import { alturaEn, coeficienteDia, etiquetaLocal, eventosTabla } from "../nz/mareas-linz.js";

export const FUENTE_NOAA = "NOAA CO-OPS tide predictions";
export const URL_NOAA = "https://tidesandcurrents.noaa.gov/";
export const ATRIBUCION_NOAA =
  "Tide predictions: NOAA Center for Operational Oceanographic Products and Services (CO-OPS), tidesandcurrents.noaa.gov. U.S. Government work, public domain.";
export const ATRIBUCION_NOAA_CORTA = "Tides: NOAA CO-OPS (public domain)";
export const AVISO_NOAA = "Predicted, not observed. Not for navigation: use official NOAA tide tables.";

// Media del 10 % de rangos mayores (pleamar menos la media de las bajamares
// que la rodean), en metros con 2 decimales. null si no hay bastantes.
export function rangoVivas(eventos) {
  const conTipo = eventos.map((e, i) => {
    const v = eventos[i + 1] || eventos[i - 1];
    return { ...e, alta: !(v && e.h < v.h) };
  });
  const rangos = [];
  conTipo.forEach((e, i) => {
    if (!e.alta) return;
    const bajas = [conTipo[i - 1], conTipo[i + 1]].filter((x) => x && !x.alta);
    if (bajas.length) rangos.push(e.h - bajas.reduce((s, x) => s + x.h, 0) / bajas.length);
  });
  if (rangos.length < 20) return null;
  rangos.sort((a, b) => b - a);
  const top = rangos.slice(0, Math.max(1, Math.round(rangos.length / 10)));
  return +(top.reduce((s, x) => s + x, 0) / top.length).toFixed(2);
}

// Marea del spot en `ahora`: { altura, tendencia, proximas[2], coeficiente,
// referencia, puerto, fuente, atribucion, atribucionCorta, licencia, aviso }.
// null sin datos de su estación o fuera de la serie.
export function mareaSpotUS(spot, catalogo, anios, ahora = Date.now()) {
  const est = spot?.estacion_noaa;
  if (!est?.id) return null;
  const eventos = eventosTabla(anios, est.id);
  if (!eventos.length) return null;
  const actual = alturaEn(eventos, ahora);
  if (actual === null) return null;
  const tz = spot.tz || "America/New_York";
  const sig = eventos.find((e) => e.t > ahora);
  const hoy = etiquetaLocal(ahora, tz).slice(0, 10);
  const proximas = eventos
    .filter((e) => e.t > ahora)
    .slice(0, 2)
    .map((e) => {
      const et = etiquetaLocal(e.t, tz);
      return { tipo: e.tipo, hora: et.slice(11, 16), fecha: et.slice(0, 10), manana: et.slice(0, 10) !== hoy, altura: +e.h.toFixed(2) };
    });
  const vivas = catalogo?.estaciones?.[est.id]?.rango_vivas_m ?? null;
  return {
    altura: +actual.toFixed(2),
    tendencia: sig ? (sig.tipo === "pleamar" ? "subiendo" : "bajando") : null,
    proximas,
    coeficiente: vivas ? coeficienteDia(eventos, hoy, { mhws: vivas, mlws: 0 }, tz) : null,
    // Alturas sobre MLLW (mean lower low water), el cero de NOAA. No va en
    // `referencia`: ese campo es el del puerto de Puertos del Estado (España).
    datum: "MLLW",
    puerto: { id: est.id, nombre: est.nombre, km: est.km, metodo: est.tipo === "referencia" ? "tabla" : "secundario" },
    fuente: FUENTE_NOAA,
    atribucion: ATRIBUCION_NOAA,
    atribucionCorta: ATRIBUCION_NOAA_CORTA,
    licencia: "https://www.noaa.gov/disclaimer",
    aviso: AVISO_NOAA,
  };
}

// Extremos de hoy y mañana (para la tabla y la ficha), en hora local.
export function extremosDias(spot, anios, ahora = Date.now(), dias = 2) {
  const eventos = eventosTabla(anios, spot?.estacion_noaa?.id);
  const tz = spot?.tz || "America/New_York";
  const hoy = etiquetaLocal(ahora, tz).slice(0, 10);
  const fin = ahora + (dias + 1) * 86400000;
  const lista = eventos
    .filter((e) => e.t > ahora - 86400000 && e.t < fin)
    .map((e) => { const et = etiquetaLocal(e.t, tz); return { tipo: e.tipo, fecha: et.slice(0, 10), hora: et.slice(11, 16), altura: +e.h.toFixed(2) }; })
    .filter((e) => e.fecha >= hoy);
  const fechas = [...new Set(lista.map((e) => e.fecha))].slice(0, dias);
  return lista.filter((e) => fechas.includes(e.fecha));
}
