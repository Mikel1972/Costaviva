// functions/_lib/admin-resumen.js
// Cuadro de arriba del panel de admin (2026-12-17, pedido de Mikel): cuatro
// números, sin IA y solo con lo que ya hay en Supabase. Cálculo puro (lo
// prueba test/admin-resumen.test.js); lo lee /admin-resumen con service_role
// tras comprobar es_admin().
//
// Definiciones (las mismas que enseña admin.html en letra pequeña):
//   · Cuentas que cuentan: todas menos los admins (public.administradores),
//     sus alias «+algo» (las cuentas de smoke-test/auth-test), los accesos
//     permanentes y las invitaciones del 100 % (las mismas exclusiones que
//     Captación y scripts/kpis/recoger.mjs).
//   · Paga ahora: fila de suscripciones con primer_pago_en (hubo un cobro de
//     verdad) y estado active o past_due; con Bizum, además, su año sin
//     acabar (periodo_actual_fin en el futuro). Un «trialing» de Stripe sin
//     cobro no es cliente.
//   · Clientes que han pagado: cuentas que pagan ahora. Debajo, las que han
//     pagado alguna vez (primer_pago_en, aunque ya no paguen).
//   · Altas (vivas): cuentas en su prueba de DIAS_PRUEBA días (alta hace
//     menos de 14 días), sin desactivar y sin pagar. Les quedan 13 días como
//     mucho (el día del alta cuenta). Debajo, las de hoy y de 7 días.
//   · No pasan a pago (acumulado): cuentas cuya prueba terminó (14 días desde
//     el alta, o desactivada al acabarla) sin haber pagado nunca.
//   · Bajas: cuentas que pagaron alguna vez y hoy no pagan (cancelada,
//     impagada o año de Bizum vencido). Las de 7 días, por la fecha de su
//     último cambio (suscripciones.actualizado_en). No se suman a «No pasan a
//     pago» (esas nunca pagaron). Las cuentas borradas no dejan rastro y no
//     se pueden contar.
//   «Hoy» y «7 días» van por la hora de Madrid (ZONA_NEGOCIO): el panel es de
//   Mikel.

import { DIAS_PRUEBA } from "./precios.js";

const DIA = 86400000;

// 00:00 de hoy en Madrid, como instante (ms). Una sola llamada a Intl.
// Hora de Madrid a propósito (ZONA_NEGOCIO): el panel es de Mikel.
export function inicioDiaMadrid(ahora = Date.now()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(ahora)).map((x) => [x.type, x.value]),
  );
  const comoUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const desfase = comoUTC - Math.floor(ahora / 1000) * 1000; // +1 h o +2 h
  return Date.UTC(+p.year, +p.month - 1, +p.day) - desfase;
}

const emailDe = (p) => String(p?.email ?? "").toLowerCase();
const baseDe = (e) => {
  const i = e.lastIndexOf("@");
  return `${e.slice(0, i).split("+")[0]}@${e.slice(i + 1)}`;
};

// Mismo criterio que idsExcluidos() de scripts/kpis/recoger.mjs.
export function idsExcluidos({ perfiles = [], admins = [], permanentes = [], invitaciones = [] }) {
  const ex = new Set(admins.map((a) => a.user_id));
  for (const i of invitaciones) if (i.user_id && Number(i.descuento) === 100) ex.add(i.user_id);
  const perm = new Set(permanentes.map((p) => String(p.email ?? "").toLowerCase()));
  const baseAdmin = new Set(perfiles.filter((p) => ex.has(p.id)).map(emailDe).filter((e) => e.includes("@")));
  for (const p of perfiles) {
    const e = emailDe(p);
    const alias = e.includes("@") && e.slice(0, e.lastIndexOf("@")).includes("+") && baseAdmin.has(baseDe(e));
    if (alias || (e && perm.has(e))) ex.add(p.id);
  }
  return ex;
}

export function pagaAhora(s, ahora = Date.now()) {
  if (!s?.primer_pago_en || !["active", "past_due"].includes(s.estado)) return false;
  if (s.metodo_pago === "bizum") return Date.parse(s.periodo_actual_fin) > ahora;
  return true;
}

export function resumenAdmin({ perfiles = [], admins = [], permanentes = [], invitaciones = [], subs = [] }, ahora = Date.now()) {
  const excluidos = idsExcluidos({ perfiles, admins, permanentes, invitaciones });
  const subPor = new Map(subs.map((s) => [s.user_id, s]));
  const hoy = inicioDiaMadrid(ahora);
  const hace7 = hoy - 6 * DIA; // hoy y los 6 días anteriores
  const finPrueba = DIAS_PRUEBA * DIA;
  const r = {
    pagan: 0, pagaron_alguna_vez: 0,
    altas_vivas: 0, altas_hoy: 0, altas_7d: 0,
    no_pasan_a_pago: 0, no_pasan_a_pago_7d: 0,
    bajas: 0, bajas_7d: 0,
  };
  for (const p of perfiles) {
    if (excluidos.has(p.id)) continue;
    const s = subPor.get(p.id);
    const pago = pagaAhora(s, ahora);
    const pagoAlgunaVez = !!s?.primer_pago_en;
    const alta = Date.parse(p.creado_en);
    if (pago) r.pagan++;
    if (pagoAlgunaVez) r.pagaron_alguna_vez++;
    if (pagoAlgunaVez && !pago) {
      r.bajas++;
      if (Date.parse(s.actualizado_en) >= hace7) r.bajas_7d++;
      continue;
    }
    if (pagoAlgunaVez || !Number.isFinite(alta)) continue;
    const acabo = alta + finPrueba;
    if (p.desactivado_en || acabo <= ahora) {
      r.no_pasan_a_pago++;
      const cuando = p.desactivado_en ? Math.min(Date.parse(p.desactivado_en), acabo) : acabo;
      if (cuando >= hace7 && cuando <= ahora) r.no_pasan_a_pago_7d++;
    } else {
      r.altas_vivas++;
      if (alta >= hoy) r.altas_hoy++;
      if (alta >= hace7) r.altas_7d++;
    }
  }
  return r;
}
