// functions/_lib/pasado-met.js
// Pasado reciente de la atmósfera guardado al vuelo (2026-12-05).
//
// POR QUÉ: sin Open-Meteo (no hay plan comercial), la atmósfera sale de MET
// Norway, que NO tiene pasado, y el reanálisis ERA5 (era5.js) llega con ~6
// días de retraso. Sin esto, las horas ya pasadas de los últimos días salían
// null: el diario de ayer, `past_days` del panel y del planificador, y en el
// índice la regla de «lluvia de las 24 h previas» y la tendencia de presión
// de 3 h en la hora actual.
//
// CÓMO: cada pasada de scripts/fuentes/instantanea-met.mjs (cada ~3 h, paso
// de MET de prevision-precalculada.yml) guarda lo que MET prevé para las
// horas que van desde el inicio de su serie (la hora anterior a ahora) hasta
// ahora + 3 h: lo más cercano a lo que pasó que tiene MET, y la pasada
// siguiente lo pisa con una previsión más reciente. Ficheros por día UTC y
// región, separados spots / rejilla para que el proxy parsee poco:
//   atmosfera/pasado/<es|nz>/<AAAA-MM-DD>-spots.json
//   atmosfera/pasado/<es|nz>/<AAAA-MM-DD>-rejilla.json
//   { v: 1, dia, generado_en, rejilla?: { paso }, puntos: [{ id, tipo, lat,
//     lon, p, t, c, ws, wd, pr }] }   (24 valores por columna, hora UTC 0-23)
// Mismas columnas y unidades que la serie de met-norway.js. Es PREVISIÓN de
// corto plazo, no observación: lo dice `fuentes_datos` ("metno") y la
// atribución es la de MET Norway.
//
// Lectura (fuentes.js): solo rellena horas pasadas que hayan quedado null, de
// los últimos DIAS_PASADO_MET días; nunca pisa un dato que ya hay.

import { COLUMNAS_MET, interpolarSerie, serieAOpenMeteo } from "./met-norway.js";
import { ejeHorario, ventanaDeConsulta, horaUTC, HORA_MS } from "./eje-horario.js";
import { leerInstantanea, mismoPunto, distanciaKm } from "./instantaneas.js";

export const DIAS_PASADO_MET = 8;
// Un punto suelto (proxy) usa el spot guardado más cercano si está a menos
// de esto; si no, la rejilla interpolada.
export const MAX_KM_SPOT_PASADO = 15;
// Horas que guarda cada pasada por delante de "ahora" (hasta la siguiente).
export const HORAS_ADELANTE = 3;
const DIA_MS = 24 * HORA_MS;

export const diaUTC = (ms) => new Date(ms).toISOString().slice(0, 10);
export const rutaPasado = (region, dia, tipo) => `atmosfera/pasado/${region}/${dia}-${tipo}.json`;

function vacio(dia, tipo, rejilla) {
  return { v: 1, dia, generado_en: null, ...(tipo === "rejilla" && rejilla ? { rejilla: { paso: rejilla.paso } } : {}), puntos: [] };
}

// Escritura: mezcla en los ficheros del día (Map clave "<dia>-<tipo>" ->
// JSON, los que ya había) las horas [inicio de la serie, ahora + 3 h) de una
// instantánea. Devuelve el Map actualizado (nuevo objeto por fichero tocado).
export function archivarInstantanea(inst, existentes = new Map(), ahora = Date.now()) {
  // Corre en el robot (no en Cloudflare): copia completa y se modifica.
  const salida = new Map([...existentes].map(([k, v]) => [k, structuredClone(v)]));
  const limite = horaUTC(ahora) + HORAS_ADELANTE * HORA_MS;
  const generado = new Date(ahora).toISOString();
  for (const p of inst.puntos || []) {
    const s = p.serie;
    if (!s || s.inicio === null || s.inicio === undefined) continue;
    const tipo = p.tipo === "rejilla" ? "rejilla" : "spots";
    for (let i = 0; i < s.horas; i++) {
      const ms = s.inicio + i * HORA_MS;
      if (ms >= limite) break;
      const dia = diaUTC(ms);
      const clave = `${dia}-${tipo}`;
      if (!salida.has(clave)) salida.set(clave, vacio(dia, tipo, inst.rejilla));
      const f = salida.get(clave);
      f.generado_en = generado;
      let q = f.puntos.find((x) => x.id === p.id);
      if (!q) {
        q = { id: p.id, tipo: p.tipo, lat: p.lat, lon: p.lon, ...Object.fromEntries(COLUMNAS_MET.map((k) => [k, new Array(24).fill(null)])) };
        f.puntos.push(q);
      }
      const h = new Date(ms).getUTCHours();
      for (const k of COLUMNAS_MET) {
        const v = s[k]?.[i];
        if (v !== null && v !== undefined) q[k][h] = v;
      }
    }
  }
  return salida;
}

// Serie compacta (formato de met-norway.js) de un punto a lo largo de varios
// días: une los ficheros de cada día (null donde falte).
function serieDeDias(dias, ficherosPorDia, encontrar) {
  const inicio = Date.parse(`${dias[0]}T00:00:00Z`);
  const serie = { inicio, horas: dias.length * 24, ...Object.fromEntries(COLUMNAS_MET.map((k) => [k, new Array(dias.length * 24).fill(null)])) };
  let alguno = false;
  dias.forEach((d, j) => {
    const q = encontrar(ficherosPorDia.get(d));
    if (!q) return;
    alguno = true;
    for (const k of COLUMNAS_MET) for (let h = 0; h < 24; h++) serie[k][j * 24 + h] = q[k]?.[h] ?? null;
  });
  return alguno ? serie : null;
}

// Lectura: rellena en `salidas` (forma de Open-Meteo Forecast, una por
// coordenada) las horas pasadas que estén a null con lo archivado.
// Devuelve cuántos valores rellenó. Nunca lanza (es un extra).
export async function rellenarPasadoMet(salidas, coords, sp, hourly, { region = "es", ahora = Date.now(), ...opciones } = {}) {
  try {
    const vars = hourly.filter((v) => v !== "wind_gusts_10m");
    if (!vars.length) return 0;
    const eje = ejeHorario(ventanaDeConsulta(sp), ahora);
    const ahoraH = horaUTC(ahora);
    const desde = ahoraH - DIAS_PASADO_MET * DIA_MS;
    const huecos = eje.horas.map((h, k) => ({ h, k })).filter(({ h }) => h.ms <= ahoraH && h.ms >= desde);
    const conHueco = huecos.some(({ k }) => salidas.some((o) => vars.some((v) => o?.hourly?.[v]?.[k] === null || o?.hourly?.[v]?.[k] === undefined)));
    if (!conHueco) return 0;
    // Un día UTC de margen por la precipitación (la de la hora anterior).
    const dias = [...new Set(huecos.flatMap(({ h }) => [diaUTC(h.ms - HORA_MS), diaUTC(h.ms)]))].filter((d) => Date.parse(`${d}T00:00:00Z`) >= desde - DIA_MS).sort();
    const leer = (dia, tipo) => leerInstantanea(rutaPasado(region, dia, tipo), { ...opciones, ahora, maxEdadHoras: Infinity }).catch(() => null);
    const spots = new Map(await Promise.all(dias.map(async (d) => [d, await leer(d, "spots")])));
    const listaSpots = (spots.get(dias.at(-1)) || [...spots.values()].find(Boolean) || { puntos: [] }).puntos;
    // Qué fuente usa cada coordenada: spot guardado o rejilla.
    const elegidos = coords.map((c) => {
      const exacto = listaSpots.find((p) => mismoPunto(p, c));
      if (exacto) return { id: exacto.id };
      if (coords.length === 1) {
        let mejor = null;
        for (const p of listaSpots) {
          const d = distanciaKm(c.lat, c.lon, p.lat, p.lon);
          if (d <= MAX_KM_SPOT_PASADO && (!mejor || d < mejor.d)) mejor = { d, id: p.id };
        }
        if (mejor) return { id: mejor.id };
      }
      return { rejilla: true };
    });
    let rejillas = null;
    if (elegidos.some((e) => e.rejilla)) rejillas = new Map(await Promise.all(dias.map(async (d) => [d, await leer(d, "rejilla")])));
    let rellenados = 0;
    salidas.forEach((o, i) => {
      if (!o?.hourly) return;
      const e = elegidos[i];
      let serie = null;
      if (e.id) {
        serie = serieDeDias(dias, spots, (f) => f?.puntos.find((p) => p.id === e.id));
      } else if (rejillas) {
        const algun = [...rejillas.values()].find(Boolean);
        const paso = algun?.rejilla?.paso || 1;
        const c = coords[i];
        const la0 = Math.floor(c.lat / paso) * paso;
        const lo0 = Math.floor(c.lon / paso) * paso;
        const fy = (c.lat - la0) / paso;
        const fx = (c.lon - lo0) / paso;
        const id = (la, lo) => `r${+la.toFixed(3)}_${+lo.toFixed(3)}`;
        const esquinas = [id(la0, lo0), id(la0, lo0 + paso), id(la0 + paso, lo0), id(la0 + paso, lo0 + paso)]
          .map((k) => serieDeDias(dias, rejillas, (f) => f?.puntos.find((p) => p.id === k)));
        serie = interpolarSerie(esquinas, [(1 - fy) * (1 - fx), (1 - fy) * fx, fy * (1 - fx), fy * fx]);
      }
      if (!serie) return;
      const arch = serieAOpenMeteo(serie, sp, { lat: coords[i].lat, lon: coords[i].lon, hourly: vars, ahora });
      for (const { k } of huecos) {
        for (const v of vars) {
          const actual = o.hourly[v]?.[k];
          const nuevo = arch.hourly[v]?.[k];
          if ((actual === null || actual === undefined) && nuevo !== null && nuevo !== undefined && Array.isArray(o.hourly[v])) {
            o.hourly[v][k] = nuevo;
            rellenados++;
          }
        }
      }
      if (rellenados) {
        o.fuentes_datos = [...new Set([...(o.fuentes_datos || []), "metno"])];
        o.pasado_met = true;
        if (o.aviso && /ERA5/.test(o.aviso) && !/MET Norway/.test(o.aviso)) o.aviso += "; las horas recientes, con la previsión de MET Norway guardada";
      }
    });
    return rellenados;
  } catch {
    return 0;
  }
}
