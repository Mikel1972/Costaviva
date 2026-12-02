// functions/_lib/seo/mejor-hora.js — «Mejor hora para pescar hoy» de las
// páginas públicas (2026-12-02, fichas con valor propio). COMPARTIDO: lo
// pueden usar las fichas de spot y las de mareas.
//
// Es el índice de pesca desde costa de la app (VA.indiceSpot, la misma cuenta
// que «Condiciones de hoy», con el contexto de contextoIndiceSpot) hora a
// hora sobre la serie que la página ya tiene (/meteo/* + /prevision, en
// caché): ninguna llamada nueva. De la hora actual al final del día local;
// si quedan menos de 3 horas, el día siguiente entero («mañana»).
// Puro: test/fichas-especie.test.js / test/fichas-spot.test.js.

import * as VA from "../../../assets/js/ventana-actividad.js";
import { esc } from "./base.js";

const nivelDe = (p) => (p >= 60 ? "bueno" : p >= 40 ? "medio" : "malo");

// Lo mismo que VA.indiceSpot(datos, horas, i, contexto) para cada i de `idx`,
// con VA.indiceSpotHoras (una pasada por especie, de la rama de mareas) sobre
// el trozo de serie que hace falta (las reglas miran hasta 24 h atrás y la
// marea ±12 h): ~100 ms de CPU con indiceSpot hora a hora, unos pocos así.
// El test lo compara con indiceSpot.
export function puntuacionesPorHora(datos, horas, contexto, idx) {
  if (!idx.length) return [];
  const desde = Math.max(0, idx[0] - 24);
  const hasta = Math.min(horas.length, idx[idx.length - 1] + 13);
  const res = VA.indiceSpotHoras(datos, horas.slice(desde, hasta), idx.map((i) => i - desde), contexto);
  return res.filter((r) => r && Number.isFinite(r.puntuacion))
    .map((r) => ({ hora: r.hora, puntuacion: Math.round(r.puntuacion), especieId: r.especie?.id || null, avisoOla: !!r.avisoOla }));
}

// horas = serieHorariaSpot(...); contexto = contextoIndiceSpot(...);
// ahoraISO = "AAAA-MM-DDTHH:MM" local del spot.
// Devuelve null si no se puede calcular (sin serie, sin especies...).
export function mejorHoraDelDia(especiesDatos, horas, contexto, ahoraISO) {
  if (!especiesDatos || !horas?.length || !contexto || !ahoraISO) return null;
  const hoy = ahoraISO.slice(0, 10);
  const horaAhora = ahoraISO.slice(0, 13);
  let dia = "hoy";
  let idx = horas.map((h, i) => [h, i]).filter(([h]) => h.hora.slice(0, 10) === hoy && h.hora.slice(0, 13) >= horaAhora).map(([, i]) => i);
  if (idx.length < 3) {
    const manana = [...new Set(horas.map((h) => h.hora.slice(0, 10)))].sort().find((f) => f > hoy);
    idx = manana ? horas.map((h, i) => [h, i]).filter(([h]) => h.hora.slice(0, 10) === manana).map(([, i]) => i) : [];
    dia = "manana";
  }
  const res = puntuacionesPorHora(especiesDatos, horas, contexto, idx);
  if (!res.length) return null;
  const mejor = res.reduce((a, b) => (b.puntuacion > a.puntuacion ? b : a));
  // Tramos de horas buenas con la regla de la app (≤ 10 puntos de la mejor).
  const tramos = VA.mejoresVentanas(res.map((r) => ({ ...r, razones: [] })), { umbral: 0, margen: 10, max: 3 })
    .map((t) => ({ desde: t.desde, hasta: t.hasta, media: t.media, maxima: t.maxima }));
  return {
    dia, fecha: res[0].hora.slice(0, 10), horas: res.length,
    mejor: { hora: mejor.hora.slice(11, 16), puntuacion: mejor.puntuacion, nivel: nivelDe(mejor.puntuacion), especieId: mejor.especieId, avisoOla: mejor.avisoOla },
    peor: Math.min(...res.map((r) => r.puntuacion)),
    tramos,
  };
}

const T = {
  es: {
    titulo: (d) => (d === "manana" ? "Mejor hora para pescar mañana" : "Mejor hora para pescar hoy"),
    noDisp: "Temporalmente no disponible: ahora mismo no podemos calcular el índice hora a hora de este spot.",
    mejor: (h, p) => `La mejor hora desde costa: las ${h}, con un índice de ${p} sobre 100.`,
    especie: "Mejor especie a esa hora:",
    tramos: (l) => `Franjas buenas: ${l}.`, tramo: (a, b, m) => `de ${a} a ${b} (media ${m})`,
    rango: (a, b, n) => `En las ${n} horas que quedan, el índice va de ${a} a ${b}.`,
    rangoM: (a, b) => `A lo largo de mañana, el índice va de ${a} a ${b}.`,
    ola: "Ojo: a esa hora hay aviso de ola peligrosa para pescar desde costa.",
    nota: "Índice de pesca desde costa de Costaviva, calculado con la previsión de ola, viento, marea, presión y luz de este spot. No es una garantía de capturas.",
  },
  en: {
    titulo: (d) => (d === "manana" ? "Best time to fish tomorrow" : "Best time to fish today"),
    noDisp: "Temporarily unavailable: we can't calculate this spot's hour-by-hour index right now.",
    mejor: (h, p) => `Best time from the shore: ${h}, with an index of ${p} out of 100.`,
    especie: "Best species at that time:",
    tramos: (l) => `Good windows: ${l}.`, tramo: (a, b, m) => `${a} to ${b} (average ${m})`,
    rango: (a, b, n) => `Over the ${n} hours left today, the index ranges from ${a} to ${b}.`,
    rangoM: (a, b) => `Through tomorrow, the index ranges from ${a} to ${b}.`,
    ola: "Careful: there is a dangerous-wave warning for shore fishing at that time.",
    nota: "Costaviva's shore fishing index, calculated from this spot's wave, wind, tide, pressure and daylight forecast. Not a guarantee of catches.",
  },
  pt: {
    titulo: (d) => (d === "manana" ? "Melhor hora para pescar amanhã" : "Melhor hora para pescar hoje"),
    noDisp: "Temporariamente indisponível: neste momento não conseguimos calcular o índice hora a hora deste pesqueiro.",
    mejor: (h, p) => `A melhor hora para pescar de terra: às ${h}, com um índice de ${p} em 100.`,
    especie: "Melhor espécie a essa hora:",
    tramos: (l) => `Períodos bons: ${l}.`, tramo: (a, b, m) => `das ${a} às ${b} (média ${m})`,
    rango: (a, b, n) => `Nas ${n} horas que faltam, o índice vai de ${a} a ${b}.`,
    rangoM: (a, b) => `Ao longo de amanhã, o índice vai de ${a} a ${b}.`,
    ola: "Atenção: a essa hora há aviso de onda perigosa para pescar de terra.",
    nota: "Índice de pesca de terra da Costaviva, calculado com a previsão de ondulação, vento, maré, pressão e luz deste pesqueiro. Não garante capturas.",
  },
};

// Sección completa; siempre sale. `especie(id)` → { nombre, href } o null.
export function bloqueMejorHora(m, idioma = "es", especie = () => null) {
  const L = T[idioma] || T.es;
  if (!m) {
    return `<section class="tarjeta" aria-labelledby="t-mejor-hora"><h2 id="t-mejor-hora">${esc(L.titulo("hoy"))}</h2>
<p class="nota">${esc(L.noDisp)}</p></section>`;
  }
  const e = m.mejor.especieId ? especie(m.mejor.especieId) : null;
  const tramos = m.tramos.length > 1 || (m.tramos[0] && m.tramos[0].desde !== m.tramos[0].hasta)
    ? `<p>${esc(L.tramos(m.tramos.map((t) => L.tramo(t.desde, t.hasta, t.media)).join("; ")))}</p>` : "";
  return `<section class="tarjeta" aria-labelledby="t-mejor-hora"><h2 id="t-mejor-hora">${esc(L.titulo(m.dia))}</h2>
<p><strong>${esc(L.mejor(m.mejor.hora, m.mejor.puntuacion))}</strong>${e ? ` ${esc(L.especie)} <a href="${esc(e.href)}">${esc(e.nombre.toLowerCase())}</a>.` : ""}</p>
${tramos}<p>${esc(m.dia === "manana" ? L.rangoM(m.peor, m.mejor.puntuacion) : L.rango(m.peor, m.mejor.puntuacion, m.horas))}</p>
${m.mejor.avisoOla ? `<p class="aviso-ola" role="note">${esc(L.ola)}</p>` : ""}<p class="nota">${esc(L.nota)}</p></section>`;
}
