// scripts/marketing/reels-datos/secuencia.mjs — la misma secuencia en los tres
// países a la vez (2026-12-13, Mikel: «en la misma secuencia, es decir, todos
// a la vez en los tres países»). Lógica pura: test/reels-secuencia.test.js.
//
// Cuando el robot propone un formato, prepara la pieza equivalente para
// España, Nueva Zelanda y Portugal, cada una con su zona, su idioma y su
// cuenta, el MISMO día a la hora fuerte de cada mercado (HORA de pieza.mjs:
// 18:30 en Madrid y Lisboa, 19:30 en Auckland). El formato lo decide el
// mercado guía (España, el que tiene métricas); los demás buscan una zona
// suya para ese formato con sus propias reglas (calendario.mjs: cuota,
// cadaDias, unaVezPorZona, temporada, nunca dos seguidos del mismo formato).
// Si en un mercado el formato no tiene zona o datos honestos (bonito solo en
// España, Portugal solo tiene la Nazaré), ese mercado se salta ese día.
// Los borradores de NZ y Portugal no se publican hasta que su cuenta esté
// configurada (cuentas.mjs).
import { elegir } from "./aprendizaje.mjs";
import { repiteFormato } from "./calendario.mjs";
import { elegirFranja } from "./franjas.mjs";

export const MERCADOS_SECUENCIA = ["es", "nz", "pt"];

// hoyDe(m): "AAAA-MM-DD" del mercado. Devuelve { formato, modo, piezas:
// [{ mercado, candidatas: [zona...] }], saltados: [{ mercado, motivo }] }.
export function planComun({ formatos, zonas, resumen = {}, historial = [], aleatorio = Math.random, hoyDe, mercados = MERCADOS_SECUENCIA, guia = "es", bloqueados, ajusteZona = {} }) {
  const g = elegir({ formatos, zonas, mercado: guia, resumen, historial, aleatorio, hoy: hoyDe(guia), bloqueados, ajusteZona });
  if (!g.candidatos.length) return { formato: null, modo: g.modo, piezas: [], saltados: mercados.map((m) => ({ mercado: m, motivo: "sin formato posible" })) };
  const formato = g.candidatos[0].formato;
  const piezas = [], saltados = [];
  for (const m of mercados) {
    if (m === guia) {
      piezas.push({ mercado: m, candidatas: g.candidatos.filter((c) => c.formato === formato).map((c) => c.zona) });
      continue;
    }
    // Sus propias reglas: si el último borrador del mercado ya fue de este formato, se salta.
    if (repiteFormato(formato, historial, m)) { saltados.push({ mercado: m, motivo: `el último borrador de ${m} ya fue ${formato}` }); continue; }
    const e = elegir({ formatos, zonas, mercado: m, resumen, historial, aleatorio, hoy: hoyDe(m), bloqueados, ajusteZona });
    const candidatas = e.candidatos.filter((c) => c.formato === formato).map((c) => c.zona);
    if (!candidatas.length) { saltados.push({ mercado: m, motivo: `${formato} no tiene zona posible en ${m}` }); continue; }
    piezas.push({ mercado: m, candidatas });
  }
  return { formato, modo: g.modo, piezas, saltados };
}

const masDias = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// El mismo día para todos: el más tardío de los primeros huecos de cada
// mercado (desdeDe(m) = "AAAA-MM-DD") y libre en todos (ocupadas: [{ fecha, mercado }]).
export function fechaComun({ mercados, desdeDe, ocupadas = [] }) {
  let f = mercados.map(desdeDe).sort().at(-1);
  const tomada = (d) => ocupadas.some((o) => o.fecha === d && mercados.includes(o.mercado || "es"));
  for (let i = 0; i < 30 && tomada(f); i++) f = masDias(f, 1);
  return f;
}

// El día común con lo aprendido (2026-12-17, «Que el robot aprenda»): desde
// el primer día posible en todos los mercados, el de mejor franja para el
// formato en el mercado guía (franjas.mjs), libre en todos. Cada mercado
// elige luego su hora dentro de ese día (robot.mjs preparar --fecha).
// dias: ventana de días (recortada por la frescura de los datos, frescura-datos.mjs).
export function diaComun({ formato, nombreFormato, mercados, desdeDe, ocupadas = [], aprendido = {}, guia = mercados[0], dias }) {
  const desde = mercados.map(desdeDe).sort().at(-1);
  const todas = ocupadas.filter((o) => mercados.includes(o.mercado || "es")).map((o) => ({ fecha: o.fecha, mercado: guia }));
  return elegirFranja({ formato, nombreFormato, mercado: guia, desde, ocupadas: todas, aprendido, ...(Number.isFinite(dias) ? { dias } : {}) });
}
