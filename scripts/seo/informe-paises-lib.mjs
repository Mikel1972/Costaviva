// scripts/seo/informe-paises-lib.mjs — cálculos y formato puros del bloque
// «Search Console por país» del email diario (informe-paises.mjs). Sin red:
// se prueba en test/informe-paises.test.js.
//
// 2026-12-02, Mikel: una línea fija por mercado (Nueva Zelanda, España,
// Portugal) con clics, impresiones, CTR y posición media de los últimos 7
// días cerrados frente a los 7 anteriores, y para Nueva Zelanda las 3
// búsquedas y las 3 páginas con más impresiones.
//
// Retraso de Google: Search Console tarda ~2 días en cerrar un día. Aquí se
// excluyen los días provisionales de forma consistente: las dos ventanas
// terminan en el último día CERRADO (dataState "final"), así no se compara
// una semana a medias con una completa.

import { sumarDias, fechaCorta, num, pct, rutaDeUrl, tablaMd } from "./efectividad-lib.mjs";

// Código de país de Search Console: ISO-3166 alfa-3 en minúsculas.
export const MERCADOS = Object.freeze([
  { pais: "nzl", nombre: "Nueva Zelanda", detalle: true },
  { pais: "esp", nombre: "España" },
  { pais: "prt", nombre: "Portugal" },
]);

export const filtroPais = (pais) => [{ filters: [{ dimension: "country", operator: "equals", expression: pais }] }];

// Último día cerrado: el más reciente con filas en una consulta "final" por
// fecha (anterior a hoy). Si Google no devuelve nada, hoy − 3 (2 días de
// retraso + hoy, que va a medias).
export function ultimoDiaCerrado(filasFecha, hoy) {
  const dias = (filasFecha || []).map((f) => f.keys?.[0]).filter((d) => d && d < hoy).sort();
  return dias.length ? dias[dias.length - 1] : sumarDias(hoy, -3);
}

export function ventanas(ultimo) {
  return {
    actual: { desde: sumarDias(ultimo, -6), hasta: ultimo },
    anterior: { desde: sumarDias(ultimo, -13), hasta: sumarDias(ultimo, -7) },
  };
}

const VACIO = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
export const totales = (filas) => ({ ...VACIO, ...((filas || [])[0] || {}) });

const celdaMetrica = (actual, previo, texto) => `${texto}${pct(actual, previo)}`;

// Una fila de la tabla por mercado. La posición solo existe si hubo
// impresiones (sin ellas Google devuelve 0, que no es «primera posición»).
export function filaMercado(nombre, a, b) {
  const pos = (t) => (t.impressions > 0 ? t.position : NaN);
  return [
    nombre,
    celdaMetrica(a.clicks, b.clicks, String(a.clicks)),
    celdaMetrica(a.impressions, b.impressions, String(a.impressions)),
    // CTR y posición solo se comparan si la semana anterior tuvo impresiones.
    a.impressions > 0 ? `${num(a.ctr * 100)} %${b.impressions > 0 ? pct(a.ctr, b.ctr) : ""}` : "–",
    Number.isFinite(pos(a)) ? `${num(pos(a))}${Number.isFinite(pos(b)) ? pct(pos(a), pos(b)) : ""}` : "–",
  ];
}

const listaTop = (titulo, filas, etiqueta) => {
  if (!filas || !filas.length) return [];
  return [
    `  - ${titulo}:`,
    ...filas.slice(0, 3).map((r) => `    - ${etiqueta(r.keys[0])}: ${r.clicks} clics, ${r.impressions} impresiones, posición ${num(r.position)}`),
  ];
};

// datos = { ultimo, mercados: [{ nombre, actual, anterior, busquedas?, paginas?, error? }] }
// (actual/anterior: filas de la consulta sin dimensiones; busquedas/paginas:
// filas con dimensión query/page, ya ordenadas por Google).
export function formatearSeccion({ ultimo, mercados }) {
  const v = ventanas(ultimo);
  const lineas = [
    `- Search Console por país (7 días cerrados, del ${fechaCorta(v.actual.desde)} al ${fechaCorta(v.actual.hasta)}, frente al ${fechaCorta(v.anterior.desde)}–${fechaCorta(v.anterior.hasta)}; los 2 últimos días, aún provisionales, no cuentan):`,
  ];
  const filas = [];
  const errores = [];
  for (const m of mercados) {
    if (m.error) {
      filas.push([m.nombre, "N/D", "N/D", "N/D", "N/D"]);
      errores.push(`  - ${m.nombre}: N/D (${m.error})`);
      continue;
    }
    filas.push(filaMercado(m.nombre, totales(m.actual), totales(m.anterior)));
  }
  lineas.push(...tablaMd(["Mercado", "Clics", "Impresiones", "CTR", "Posición media"], filas), ...errores);
  for (const m of mercados) {
    if (m.error || !(m.busquedas || m.paginas)) continue;
    const a = totales(m.actual);
    const top = [
      ...listaTop(`${m.nombre}: top 3 búsquedas (7 días)`, m.busquedas, (q) => `"${q}"`),
      ...listaTop(`${m.nombre}: top 3 páginas (7 días)`, m.paginas, rutaDeUrl),
    ];
    if (top.length) lineas.push(...top);
    else if (a.impressions > 0) lineas.push(`  - ${m.nombre}: Google no desglosa búsquedas ni páginas con tan poco volumen (umbral de privacidad).`);
    else lineas.push(`  - ${m.nombre}: sin impresiones en estos 7 días.`);
  }
  return lineas.join("\n");
}
