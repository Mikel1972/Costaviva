// scripts/seo/preguntas-lib.mjs — lógica pura del experimento de preguntas
// rotatorias de las fichas de especie (2026-12-02, Mikel). La rotación es la
// misma de la página (functions/_lib/seo/preguntas-especie.js): aquí solo se
// calcula qué preguntas salieron en cada periodo y cómo les fue en Search
// Console. Test: test/busquedas-especie.test.js.
import { candidatas, rotacion, preguntasPorEspecie, PERIODO_INICIO, PERIODO_DIAS, POR_PAGINA } from "../../functions/_lib/seo/preguntas-especie.js";
import { seccionesBusqueda } from "../../functions/_lib/seo/busquedas-especie.js";

export const IDIOMAS = ["es", "en", "pt"];
const DIA = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// Fechas del periodo p: [desde, hasta] (14 días).
export function fechasPeriodo(p) {
  const ini = Date.parse(`${PERIODO_INICIO}T00:00:00Z`) + p * PERIODO_DIAS * DIA;
  return { periodo: p, desde: iso(ini), hasta: iso(ini + (PERIODO_DIAS - 1) * DIA) };
}

// Tipos de sección fija de la especie (las preguntas de esos tipos no rotan).
export const tiposFijos = (e) => seccionesBusqueda(e, { idioma: "es" }).map((x) => x.tipo);

// { especie: { idioma: [ { periodo, desde, hasta, preguntas: [indice...] } ] } }
export function tablaRotacion(preguntas, especies, periodos) {
  const out = {};
  for (const [id, lista] of Object.entries(preguntasPorEspecie(preguntas))) {
    if (!Array.isArray(lista)) continue;
    const e = especies.find((x) => x.id === id);
    if (!e) continue;
    const fijos = tiposFijos(e);
    for (const idioma of IDIOMAS) {
      const c = candidatas(preguntas, id, idioma, fijos);
      if (!c.length) continue;
      (out[id] ||= {})[idioma] = periodos.map((p) => ({ ...fechasPeriodo(p), preguntas: rotacion(id, c.length, p).map((i) => c[i].indice) }));
    }
  }
  return out;
}

// Ciclo completo: periodos necesarios para que salgan todas (ceil(n/3)).
export const periodosPorCiclo = (n) => Math.max(1, Math.ceil(n / POR_PAGINA));

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const VACIAS = new Set(("de la el los las un una y o a en con por para que se es del al lo su sus como cual cuando donde mas muy hay the of and or to in on for with is are what when where how which best do does can you it a an o os as um uma e do da dos das no na nos nas em com por para que se qual quando onde como mais pescar pesca pesco fishing fish peixe pez peces").split(" "));

// Palabras con significado de una pregunta, sin las del nombre de la especie.
export function palabrasClave(texto, nombresEspecie = []) {
  const fuera = new Set(nombresEspecie.flatMap((n) => norm(n).split(/[^a-z0-9]+/)));
  return [...new Set(norm(texto).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !VACIAS.has(w) && !fuera.has(w)))];
}

// ¿La búsqueda encaja con la pregunta? Al menos una palabra clave (raíz de 5
// letras, para plurales y variantes).
export function encaja(consulta, claves) {
  const q = norm(consulta);
  return claves.some((k) => q.includes(k.slice(0, Math.min(k.length, 5))));
}

// Ruta de la ficha de la especie en cada idioma.
export const rutaEspecie = (id, idioma) => (idioma === "en" ? `/en/species/${id.replace(/_/g, "-")}` : `${idioma === "pt" ? "/pt" : ""}/especies/${id.replace(/_/g, "-")}`);

// filasPorPeriodo: { periodo: [ { query, pagina, clics, impresiones } ] }.
// Devuelve, por especie/idioma/pregunta: periodos en que salió, impresiones y
// clics de las búsquedas que encajan, CTR y totales de la página.
export function resultados(preguntas, especies, rotacionTabla, filasPorPeriodo) {
  const out = {};
  for (const [id, porIdioma] of Object.entries(rotacionTabla)) {
    const e = especies.find((x) => x.id === id);
    const nombres = Object.values(e?.nombres || {}).filter(Boolean);
    for (const [idioma, periodos] of Object.entries(porIdioma)) {
      const ruta = rutaEspecie(id, idioma);
      const stats = {};
      for (const per of periodos) {
        const filas = (filasPorPeriodo[per.periodo] || []).filter((f) => f.pagina === ruta);
        if (!filasPorPeriodo[per.periodo]) continue;
        for (const i of per.preguntas) {
          const q = preguntasPorEspecie(preguntas)[id][i];
          const claves = palabrasClave(q?.q?.[idioma], nombres);
          const s = (stats[i] ||= { indice: i, tipo: q?.tipo || null, pregunta: q?.q?.[idioma] || null, claves, periodos: [], impresiones: 0, clics: 0, impresiones_pagina: 0, clics_pagina: 0 });
          s.periodos.push(per.periodo);
          for (const f of filas) {
            s.impresiones_pagina += f.impresiones; s.clics_pagina += f.clics;
            if (encaja(f.query, claves)) { s.impresiones += f.impresiones; s.clics += f.clics; }
          }
        }
      }
      const lista = Object.values(stats).map((s) => ({ ...s, ctr: s.impresiones ? +(s.clics / s.impresiones).toFixed(4) : null }))
        .sort((a, b) => b.impresiones - a.impresiones || (b.ctr ?? 0) - (a.ctr ?? 0));
      if (lista.length) (out[id] ||= {})[idioma] = lista;
    }
  }
  return out;
}

// Ganadoras (3 primeras por impresiones que encajan y CTR) cuando cada
// candidata ha salido al menos 2 ciclos completos; si no, null.
export function ganadoras(lista, nCandidatas) {
  const ciclos = Math.min(...lista.map((s) => s.periodos.length));
  if (lista.length < nCandidatas || ciclos < 2) return null;
  return lista.slice(0, POR_PAGINA).map((s) => s.indice);
}
