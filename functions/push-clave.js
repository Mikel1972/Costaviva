// functions/push-clave.js
// Clave PÚBLICA de VAPID para que el navegador se suscriba a las
// notificaciones (2026-12-24, CLAUDE.md «El mar de tu finde y notificaciones
// push»). Es pública por diseño (va en cada suscripción). Con PUSH_ACTIVO
// distinto de "true" o sin las claves, { activo: false }: la cuenta no
// enseña el botón «Avisarme en el móvil» (no se pide un permiso que luego no
// se usaría).
import { pushListo, clavesVapid, motivoPushApagado } from "./_lib/web-push.js";

export function respuestaClave(env) {
  return pushListo(env) ? { activo: true, clave: clavesVapid(env).publica } : { activo: false, motivo: motivoPushApagado(env) };
}

export function onRequestGet({ env }) {
  return new Response(JSON.stringify(respuestaClave(env)), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
