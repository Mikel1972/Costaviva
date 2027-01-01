// assets/js/muro-grupo.js — reacciones del muro del grupo (2027-01-01).
// Lógica pura (sin DOM ni red) para grupos.html: cuenta los «👏» de cada
// captura compartida y sabe si la tabla aún no existe en producción
// (migración 20270101120000_reacciones_grupo.sql pendiente del sí de
// Mikel): entonces el muro se ve igual que antes, sin botones.

// ¿El error dice que la tabla no existe (aún)? PostgREST: PGRST205 (no está
// en la caché del esquema); Postgres: 42P01. También un 404 sin código.
export function tablaFalta(error) {
  if (!error) return false;
  if (error.code === "PGRST205" || error.code === "42P01") return true;
  if (error.status === 404 && !error.code) return true;
  return /could not find the table|does not exist/i.test(String(error.message || ""));
}

// filas: [{ captura_id, user_id }] de un grupo → Map captura_id → { n, mia }.
export function contarReacciones(filas, userId) {
  const m = new Map();
  for (const f of filas || []) {
    if (!f?.captura_id) continue;
    const r = m.get(f.captura_id) || { n: 0, mia: false };
    r.n += 1;
    if (userId && f.user_id === userId) r.mia = true;
    m.set(f.captura_id, r);
  }
  return m;
}

// Cambia la reacción propia (optimista) y devuelve la operación a mandar.
export function alternar(mapa, capturaId) {
  const r = mapa.get(capturaId) || { n: 0, mia: false };
  const nuevo = r.mia ? { n: Math.max(0, r.n - 1), mia: false } : { n: r.n + 1, mia: true };
  mapa.set(capturaId, nuevo);
  return { operacion: r.mia ? "quitar" : "dar", antes: r, despues: nuevo };
}

// ¿Puede reaccionar? Solo a capturas de otros miembros (a las propias se ve
// el contador, sin botón) y solo si la tabla existe.
export function puedeReaccionar(captura, userId, disponible) {
  return !!(disponible && captura?.id && userId && captura.user_id !== userId);
}
