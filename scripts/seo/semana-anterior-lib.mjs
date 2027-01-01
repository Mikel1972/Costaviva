// Comparación semanal para SEO_ESTADO.md (scripts/seo/indexacion-google.mjs).
// Sin dependencias, para poder probarla sin credenciales.

// Lunes de esta semana (UTC) a ayer, contra los mismos días 7 antes. Devuelve
// líneas de Markdown o null si aún es lunes (no hay días que comparar).
export async function semanaContraAnterior(consulta, dia, ruta, ahora = new Date()) {
  const diaSemana = (ahora.getUTCDay() + 6) % 7; // 0 = lunes
  if (diaSemana === 0) return null;
  const desde = diaSemana, hasta = 1;
  const op = { fresco: true };
  const [actPag, antPag, actPais, antPais] = await Promise.all([
    consulta(["page"], 250, { ...op, desde, hasta }),
    consulta(["page"], 250, { ...op, desde: desde + 7, hasta: hasta + 7 }),
    consulta(["country"], 50, { ...op, desde, hasta }),
    consulta(["country"], 50, { ...op, desde: desde + 7, hasta: hasta + 7 }),
  ]);
  return tablaComparada({ actPag, antPag, actPais, antPais, ruta, rango: [dia(desde), dia(hasta)], rangoAnt: [dia(desde + 7), dia(hasta + 7)] });
}
export function tablaComparada({ actPag, antPag, actPais, antPais, ruta, rango, rangoAnt }) {
  const junta = (act, ant, clave) => {
    const m = new Map();
    for (const r of ant) m.set(clave(r), { k: clave(r), c0: r.clicks, i0: r.impressions, c1: 0, i1: 0, p1: null });
    for (const r of act) { const x = m.get(clave(r)) || { k: clave(r), c0: 0, i0: 0 }; Object.assign(x, { c1: r.clicks, i1: r.impressions, p1: r.position }); m.set(x.k, x); }
    return [...m.values()];
  };
  const sumar = (rs) => rs.reduce((t, r) => ({ c: t.c + r.clicks, i: t.i + r.impressions }), { c: 0, i: 0 });
  const a = sumar(actPag), b = sumar(antPag);
  const l = ["", `### Esta semana frente a la anterior (mismos días: ${rango[0]} a ${rango[1]} contra ${rangoAnt[0]} a ${rangoAnt[1]}; lo último, provisional)`, "",
    `Clics: ${a.c} (antes ${b.c}). Impresiones: ${a.i} (antes ${b.i}).`];
  const pag = junta(actPag, antPag, (r) => ruta(r.keys[0])).filter((x) => x.c0 || x.c1);
  const perdidas = pag.filter((x) => x.c1 < x.c0).sort((x, y) => (x.c1 - x.c0) - (y.c1 - y.c0)).slice(0, 10);
  const ganadas = pag.filter((x) => x.c1 > x.c0).sort((x, y) => (y.c1 - y.c0) - (x.c1 - x.c0)).slice(0, 10);
  const fila = (x) => `| ${x.k} | ${x.c0} → ${x.c1} | ${x.i0} → ${x.i1} | ${x.p1 == null ? "—" : x.p1.toFixed(1)} |`;
  if (perdidas.length) l.push("", "Páginas que pierden clics:", "", "| Página | Clics | Impresiones | Posición ahora |", "|---|---|---|---|", ...perdidas.map(fila));
  if (ganadas.length) l.push("", "Páginas que ganan clics:", "", "| Página | Clics | Impresiones | Posición ahora |", "|---|---|---|---|", ...ganadas.map(fila));
  const paises = junta(actPais, antPais, (r) => r.keys[0]).filter((x) => x.c0 || x.c1 || x.i1 >= 50).sort((x, y) => (y.i1 + y.i0) - (x.i1 + x.i0)).slice(0, 8);
  if (paises.length) l.push("", "Por país:", "", "| País | Clics | Impresiones | Posición ahora |", "|---|---|---|---|", ...paises.map(fila));
  return l;
}

