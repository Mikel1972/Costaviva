// scripts/marketing/reels-datos/calendario.mjs — cuándo puede salir cada
// formato (2026-12-13, formatos nuevos). Lógica pura: test/reels-formatos.test.js.
//
// Cada formato puede declarar (formatos/<id>.mjs):
//   temporada(zona, hoy)   false = fuera de temporada (bonito: junio-octubre)
//   cadaDias               como mucho uno cada N días por mercado (frentes: 7)
//   unaVezPorZona          true = una sola pieza por zona (faros)
//   cuota { max, ventana } como mucho `max` en los últimos `ventana`
//                          borradores del mercado (p. ej. 1 de cada 3)
//   activo(zona, hoy)      solo para disparadores: el día en que se mira
//                          (viento: los jueves)
// Y para todos: nunca dos borradores seguidos del mismo formato en el
// mismo mercado (si no queda otro, el robot cae en lo que haya).

const DIA = 86400e3;

export function diasEntre(a, b) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DIA);
}

// [desde, hasta] en meses 1..12; vale con vuelta de año ([12, 4]).
export function enMeses(rango, iso) {
  if (!rango) return true;
  const m = +String(iso).slice(5, 7);
  const [a, b] = rango;
  return a <= b ? m >= a && m <= b : m >= a || m <= b;
}

export function diaSemanaIso(iso) {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

const delMercado = (historial, mercado) => historial.filter((p) => (p.mercado ?? mercado) === mercado);

// ¿Puede salir el formato f en la zona z? hoy: "AAAA-MM-DD" (hora del mercado).
export function permitido(f, z, { historial = [], hoy, mercado = z.mercado } = {}) {
  const propio = delMercado(historial, mercado);
  if (f.temporada && hoy && !f.temporada(z, hoy)) return false;
  if (f.cadaDias && hoy) {
    const ultimo = [...propio].reverse().find((p) => p.formato === f.id);
    const fecha = ultimo?.creadoEn?.slice(0, 10) || ultimo?.fecha;
    if (fecha && diasEntre(fecha, hoy) < f.cadaDias) return false;
  }
  if (f.unaVezPorZona && historial.some((p) => p.formato === f.id && p.zona === z.id)) return false;
  if (f.cuota && f.cuota.ventana > 1) {
    // La pieza nueva más las ventana-1 anteriores: como mucho `max` de este formato.
    const anteriores = propio.slice(-(f.cuota.ventana - 1));
    if (anteriores.filter((p) => p.formato === f.id).length >= f.cuota.max) return false;
  }
  return true;
}

// Nunca dos seguidos del mismo formato (por mercado).
export function repiteFormato(fid, historial = [], mercado) {
  return delMercado(historial, mercado).at(-1)?.formato === fid;
}
