// assets/js/hoja-condiciones.js
// Aceptación de las condiciones del alta.
//
// Historia:
//   - 2026-10-22 (diseño de Mikel): hoja a pantalla completa con casilla
//     obligatoria «He leído y acepto» antes de pedir el enlace del alta.
//   - 2026-12-10 (Mikel: «sí, hazlo todo»): en un mes ~190 visitas de Google y
//     redes llegaron al alta y ninguna mandó el email. La hoja se sustituye
//     por una línea bajo el botón de crear la cuenta: «Al crear la cuenta
//     aceptas los términos y la política de privacidad» (claves
//     login.aviso_alta*, es/en/pt), con enlaces a /terminos y /privacidad,
//     que tienen todo el detalle que tenía la hoja.
//   - 2026-12-22 (alta con Google primero): todo en UNA línea bajo los
//     botones (login.aviso_alta): «Al continuar aceptas los términos y la
//     privacidad; puedes oponerte al uso anónimo de tus capturas», con
//     «oponerte» enlazado a /privacidad#estadisticas (allí, el detalle entero
//     y cómo oponerse). Vale para Google y para el email.
//
// La aceptación sigue viajando en el metadato del alta (options.data de
// signInWithOtp, o updateUser al volver de Google): queda en
// auth.users.raw_user_meta_data con su versión, fecha, idioma y ahora también
// la forma (condiciones_alta_forma = "aviso": aceptada al pulsar el botón con
// el aviso de una línea a la vista; las cuentas de la hoja no la llevan).
//
// Las estadísticas anónimas NO son un consentimiento: van por interés
// legítimo (art. 6.1.f RGPD) con derecho de oposición en suscripcion.html
// («Tus datos», RPC fijar_uso_capturas_estadisticas). Por eso el alta manda
// consiente_uso_datos_capturas = true (el nombre de la columna es antiguo) y
// el trigger gestionar_alta_perfil() lo copia a perfiles. El art. 21.4 RGPD
// pide avisar explícitamente del derecho de oposición, a más tardar en la
// primera comunicación: lo nombra la línea del aviso, junto a los botones,
// con su enlace propio a la sección de la privacidad.
//
// Si cambia el texto del aviso o lo que se acepta, sube VERSION_HOJA. Módulo
// ES puro, sin dependencias.

export const VERSION_HOJA = "2026-12-22";
export const FORMA_ACEPTACION = "aviso";

export function metadatosAceptacion(fecha = new Date(), idioma = "es") {
  return {
    condiciones_alta_version: VERSION_HOJA,
    condiciones_alta_aceptadas_en: new Date(fecha).toISOString(),
    condiciones_alta_idioma: ["es", "en", "pt"].includes(idioma) ? idioma : "es",
    condiciones_alta_forma: FORMA_ACEPTACION,
    // Interés legítimo: activado por defecto, el usuario puede oponerse.
    consiente_uso_datos_capturas: true,
  };
}
