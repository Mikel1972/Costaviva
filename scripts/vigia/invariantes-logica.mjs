// scripts/vigia/invariantes-logica.mjs — qué significa cada recuento de
// .github/scripts/invariantes-query.sql (vigía de esquema, 2027-01-01).
// Puro: test/vigia-invariantes.test.js.
//
// Claves que empiezan por "info_" solo se enseñan. El resto: > 0 es rojo.
// Una clave que esperamos y no llega también es rojo (la consulta cambió y
// nadie tocó esto: un vigía que no mira no puede decir "todo bien").

export const INVARIANTES = {
  envio_tras_baja_mar_bueno: "Aviso de mar bueno enviado después de darse de baja",
  envio_tras_baja_temporal: "Aviso de temporal enviado después de darse de baja",
  envio_tras_baja_consejos: "Consejos de la prueba enviados después de darse de baja",
  envio_tras_baja_spot_gratis: "Recordatorio del spot gratis enviado después de darse de baja",
  envio_tras_baja_finde: "«El mar de tu finde» enviado con los dos canales apagados",
  envio_tras_baja_novedades: "Email de novedades enviado después de darse de baja (app_metadata)",
  suscripcion_activa_caducada: "Suscripción «activa» con el periodo acabado hace más de 3 días (¿webhook de Stripe caído?)",
};

export function evaluarInvariantes(datos) {
  const rojos = [];
  const info = [];
  for (const [clave, texto] of Object.entries(INVARIANTES)) {
    const n = datos?.[clave];
    if (typeof n !== "number" || !Number.isFinite(n)) rojos.push({ clave, texto, n: null, detalle: "no medido (la consulta no devolvió este recuento)" });
    else if (n > 0) rojos.push({ clave, texto, n });
  }
  for (const [clave, n] of Object.entries(datos || {})) {
    if (clave.startsWith("info_")) info.push({ clave, n });
  }
  return { ok: rojos.length === 0, rojos, info };
}

export function textoInvariantes({ rojos, info }) {
  const l = [];
  if (!rojos.length) l.push("Invariantes de datos: todas a 0.");
  for (const r of rojos) l.push(`- ❌ ${r.texto}: ${r.n == null ? r.detalle : `${r.n} cuenta(s)`} [${r.clave}]`);
  for (const i of info) l.push(`- ℹ️ ${i.clave.replace(/^info_/, "")}: ${i.n}`);
  return l.join("\n");
}
