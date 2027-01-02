// functions/_lib/rutas-publicas.js
// Lista BLANCA de rutas que _middleware.js deja pasar a next().
//
// Hasta el 2026-09-25 esto era una lista NEGRA: se bloqueaba lo que se
// sabía sensible y todo lo demás se servía. Ese diseño falló TRES veces en
// este repo, siempre igual — alguien añade un fichero o un directorio y
// nadie se acuerda de bloquearlo:
//   - 2026-09-13: CLAUDE.md y el código de functions/*.js, públicos.
//   - 2026-09-18: scripts/turbidez/ y scripts/camaras/, públicos.
//   - 2026-09-25: .github/workflows/*.yml, públicos — con los nombres de
//     todos los secrets, el email de la cuenta de servicio de Google Cloud,
//     la ruta del Workload Identity Provider y los prompts de los robots.
//
// El patrón viene de Pólizas.ai (functions/_lib/rutas-publicas.js allí),
// que migró a lista blanca el 2026-09-10 tras servir sin querer un JSON con
// datos reales de usuarios. Es estrictamente mejor porque **cambia el modo
// de fallar**: con lista negra, olvidarse expone datos en silencio; con
// lista blanca, olvidarse rompe una página y se nota enseguida.
//
// Un fichero o carpeta nuevo es PRIVADO por defecto. Si añades algo que
// deba verse desde fuera, tiene que entrar aquí explícitamente.
//
// OJO CON LAS DOS FORMAS DE CADA PÁGINA: Cloudflare Pages redirige (308)
// "/x.html" a "/x" (e "/index.html" a "/"). Hacen falta las DOS en la
// lista: la ".html" para que el middleware no corte la petición original
// antes de que Cloudflare pueda redirigirla, y la forma sin extensión
// porque es la que el navegador acaba pidiendo de verdad tras el redirect.
// Dejarse una de las dos rompe la página de formas difíciles de entender.

const ARCHIVOS_PUBLICOS = new Set([
  // Páginas de la app, en sus dos formas (ver el comentario de arriba).
  "/",
  "/index.html",
  "/login.html",
  "/login",
  "/diario.html",
  "/diario",
  // Vista de tabla del mapa (2026-12-09).
  "/tabla.html",
  "/tabla",
  "/alarma.html",
  "/alarma",
  "/grupos.html",
  "/grupos",
  // Comunidad (2026-12-23): capturas, preguntas y consejos por especie, y su
  // documento de condiciones (en inglés y portugués, por los prefijos /en/ y /pt/).
  "/comunidad.html",
  "/comunidad",
  "/comunidad-condiciones.html",
  "/comunidad-condiciones",
  // Bases legales de Escamas (2026-12-24), es/en/pt.
  "/escamas-bases.html",
  "/escamas-bases",
  "/suscripcion.html",
  "/suscripcion",
  // Privacidad de las capturas y de "Comparte tu captura" (2026-10-08).
  "/privacidad.html",
  "/privacidad",
  // Términos y condiciones de la suscripción (2026-10-11).
  "/terminos.html",
  "/terminos",
  // Política de cookies (2026-12-17). Las versiones en inglés y portugués
  // (/en/privacy, /en/terms, /en/cookies, /pt/privacidade, /pt/termos,
  // /pt/cookies) entran por los prefijos /en/ y /pt/ (enlaces-legales.js).
  "/cookies.html",
  "/cookies",
  // Página de entrada de las campañas y de "Invita a un amigo" (2026-10-09).
  "/empieza.html",
  "/empieza",
  // Página para clubes y asociaciones (2026-11-09): nos escriben ellos (LSSI).
  "/clubes.html",
  "/clubes",
  // Enlace corto de la biografía de Instagram (2026-12-13): /ig redirige a
  // /empieza con utm_campaign=bio (functions/ig.js).
  "/ig",
  // Página de aterrizaje de los reels (2026-12-24): /ig/<especie>[/<zona>]
  // (prefijo /ig/ de abajo, functions/ig/) redirige a /empieza con la
  // especie y la zona, y /hoy-especie le da el índice de hoy en JSON.
  "/hoy-especie",
  // Bios de las cuentas de Instagram de Nueva Zelanda y Portugal
  // (2026-12-13): /nz y /pt redirigen a /empieza en inglés y en portugués
  // (functions/nz.js, functions/pt/index.js). /pt ya estaba en la lista.
  "/nz",
  // EE. UU. (Florida, fase 1, 2026-12-24; OCULTO): ficha de especie y sus
  // datos. Estar aquí solo deja llegar la petición: con USA_ACTIVO apagado el
  // middleware da 404 (_lib/us/oculto-us.js) y los datos solo responden a un
  // administrador (functions/us/datos.js). Sin enlaces desde ninguna página
  // pública ni el sitemap (test/us-oculto.test.js).
  "/us/species.html",
  "/us/species",
  "/us/datos",
  // «Vacía el mar» (2026-12-12, prototipo): relieve 3D compartible, una
  // página por zona (/vacia-el-mar/<zona>, /en/drain-the-sea/<zona>, prefijos
  // de abajo). /vacia-el-mar a secas redirige (functions/vacia-el-mar/).
  // Sus datos y three.js van bajo /assets/ (ya público).
  "/vacia-el-mar",
  // admin.html no es secreto: su seguridad real está en Supabase
  // (es_admin() y las funciones security definer), no en ocultar la URL.
  "/admin.html",
  "/admin",
  // Etiquetado de fotos de las cámaras de oleaje (2026-10-08): igual que
  // admin.html, la seguridad está en Supabase (es_admin() en la policy).
  "/etiquetar-olas.html",
  "/etiquetar-olas",

  // Estáticos de la raíz.
  "/icon.svg",
  "/favicon.ico", // los navegadores y Google lo piden aunque haya icon.svg (2026-11-23, 404 en Search Console)
  "/manifest.json",
  "/sw.js", // service worker del diario sin cobertura (2026-11-19)
  "/robots.txt",
  "/sitemap.xml",
  // Clave de IndexNow (2026-10-08): el buscador la lee aquí para comprobar
  // que el dominio es nuestro. No es secreta. Ver _lib/seo/indexnow.js.
  "/3ccc16ba30250113574d628e32e874b1.txt",
  // Contacto para avisos de seguridad (RFC 9116), 2026-10-08.
  "/.well-known/security.txt",

  // Endpoints de functions/*.js. Listarlos aquí NO los hace públicos: cada
  // uno gestiona su propia autenticación (token de sesión en /sos-alerta o
  // /identificar-captura, X-Cron-Secret en /registrar-presion, firma de
  // Stripe en /stripe-webhook...). Esto solo permite que la petición llegue
  // hasta ese código.
  "/prevision",
  "/luna",
  // Nubosidad observada (METAR) junto a un punto, 2026-11-16. Pública.
  "/cielo",
  "/rayos-imagen",
  // Rayos en tiempo real (Xweather); exige sesión dentro del propio endpoint.
  "/rayos-cerca",
  "/geocodificar",
  "/ubicacion-aproximada", // base por IP (2026-11-25): solo request.cf, sin guardar nada
  "/sos-alerta",
  "/identificar-captura",
  "/dispositivos",
  "/viento-campo",
  "/crear-checkout-stripe",
  "/crear-portal-stripe",
  // Precios de Premium para el país de quien pregunta (2026-10-11): tabla
  // pública, sin datos personales.
  "/precios-zona",
  // Cambio de plan propio (2026-10-11): exige la sesión del usuario.
  "/cambiar-plan",
  // «Borrar mi cuenta» (2026-12-02, RGPD R5): exige la sesión del usuario y
  // la palabra tecleada; solo borra la cuenta del token.
  "/borrar-cuenta",
  // Cuentas inactivas (2026-12-02, RGPD R9): X-Cron-Secret.
  "/cuentas-inactivas",
  // Invitaciones con descuento (2026-10-08): admin-invitaciones exige
  // es_admin() en el servidor; canjear-invitacion, la sesión del invitado.
  "/admin-invitaciones",
  // Cuadro de números de arriba de admin.html (2026-12-17): exige es_admin()
  // en el servidor antes de leer con service_role; solo devuelve recuentos.
  "/admin-resumen",
  "/canjear-invitacion",
  "/regalo-black-friday", // Black Friday 2x1 (2026-11-19)
  "/stripe-webhook",
  "/notificar-altas",
  "/avisar-fin-prueba",
  "/avisar-renovacion-bizum", // aviso del año con Bizum (2026-11-25), X-Cron-Secret
  "/avisar-mar-bueno", // aviso de mar bueno (2026-12-01), X-Cron-Secret
  "/baja-mar-bueno", // baja en un clic del aviso de mar bueno: solo apaga, con token
  "/avisar-finde", // «El mar de tu finde» (2026-12-24), X-Cron-Secret
  "/baja-finde", // baja en un clic del email del finde: solo apaga, con token
  "/push-clave", // clave PÚBLICA de VAPID de las notificaciones (2026-12-24)
  "/recordar-confirmacion", // recordatorio a las altas por email sin confirmar (2026-12-22), X-Cron-Secret
  "/avisar-consejos-prueba", // consejos de la prueba, días 3 y 10 (2026-12-02), X-Cron-Secret
  "/baja-consejos-prueba", // baja en un clic de esos consejos: solo apaga, con token
  "/spot-gratis", // enlace de un clic del email del spot gratis (2026-12-24): token aleatorio
  "/baja-spot-gratis", // baja en un clic del recordatorio de los 30 días del spot gratis: solo apaga
  "/spot-gratis-ofrecer", // nuevo plan gratis (2027-01-03): exige la sesión; solo marca la oferta de su cuenta
  "/spot-gratis-envio-unico", // envío único de la oferta del spot gratis: X-Cron-Secret, solo a mano
  "/mar-bueno-si", // botón del email de bienvenida (2026-12-24): token aleatorio; GET solo enseña, POST con «Sí, avisadme»
  "/novedades-envio-unico", // envío único del email de novedades (2026-12-24): X-Cron-Secret, solo a mano
  "/novedades-2027-envio", // email «Costaviva 2027» (2027-01): X-Cron-Secret, solo a mano
  "/dato-spot-envio-unico", // envío único de «El dato de tu spot» (2026-12-25): X-Cron-Secret, solo a mano
  "/baja-novedades", // baja en un clic del email de novedades: solo apaga, enlace firmado
  "/avisar-ciclo-vida", // emails del ciclo de vida tras el alta (2027-01-02), X-Cron-Secret
  "/baja-ciclo-vida", // baja en un clic de esos emails: solo apaga, enlace firmado
  "/origen-alta", // fuente del alta con Google (2026-12-24): sesión del usuario, solo su fila de origen_altas «desconocido»
  "/avisar-temporal", // email del aviso de temporal (2026-12-17), X-Cron-Secret
  "/baja-temporal", // baja en un clic de los avisos de temporal: solo apaga, con token
  "/comunidad-publicar", // publicar en la Comunidad: sesión del usuario
  "/comunidad-denunciar", // botón «Denunciar»: sesión del usuario
  "/especie-nueva", // «¿Falta tu especie? Envíanosla»: sesión del usuario (2026-12-24)
  "/comunidad-moderar", // Publicar/Rechazar del email de moderación: token de un solo dueño
  "/escamas", // Escamas (2026-12-24): solo dice si está encendido
  "/escamas-calcular", // cálculo programado de Escamas, X-Cron-Secret
  "/escamas-conceder", // «Conceder»/«Rechazar» del email de premios a Mikel: token de un solo premio
  "/registrar-presion",
  "/registrar-turbidez",
  "/registrar-estado-camaras",
  "/actualizar-euskalmet-rios",
  "/informe-diario-email",
  // Índice de las páginas SEO de mareas (functions/mareas/index.js).
  "/mareas",
  // Páginas públicas de pesca (2026-10-08): índices de spots y especies
  // (functions/spots/index.js, functions/especies/index.js). "/spots/" y
  // "/especies/" entran por el prefijo y redirigen a la forma sin barra.
  "/spots",
  "/especies",
  // Centro de formación (2026-11-20, functions/aprende/).
  "/aprende",
  // Nueva Zelanda en inglés (functions/en/index.js redirige a /en/spots).
  "/en",
  // Portugués: /pt es el enlace de la bio de Instagram de Portugal (functions/pt/index.js, 2026-12-13).
  "/pt",
  // Proxy de datos meteorológicos para el navegador (functions/meteo/[api].js). Rutas
  // exactas, no el prefijo /meteo/: solo existen estas dos APIs.
  "/meteo/forecast",
  "/meteo/marine",
  // Radar de lluvia EUMETNET OPERA para el navegador (functions/lluvia/):
  // listado de tomas y teselas de una toma. Rutas exactas.
  "/lluvia/tomas",
  "/lluvia/toma",
  "/contar-visita", // baliza del contador de visitas (2026-11-20)
  "/errores-navegador", // errores de JS de los usuarios (2026-12-02), solo POST same-origin
]);

// Prefijos públicos:
//   /assets/  — vídeo de portada, JS de terceros (leaflet-velocity), QR e
//               imágenes del robot de marketing. Estas últimas TIENEN que
//               ser públicas: Instagram descarga la imagen por URL al crear
//               el borrador del post, así que bloquearlas rompería el robot.
//   /webcam/  — proxy de imagen por spot (functions/webcam/[slug].js).
//   /mareas/  — páginas SEO por spot y por región (functions/mareas/...).
//   /spots/, /especies/ — páginas públicas de pesca por spot, región y
//               especie (functions/spots/..., functions/especies/...).
//   /en/      — páginas públicas de Nueva Zelanda en inglés (2026-10-11):
//               /en/spots, /en/tides, /en/species (functions/en/...). /en
//               a secas redirige a /en/spots.
//   /pt/      — páginas públicas en portugués (2026-10-11): spots y mareas de
//               Portugal y especies (functions/pt/...). /pt a secas redirige.
//   /aprende/ — centro de formación (2026-11-20, functions/aprende/).
//   /vacia-el-mar/ — «Vacía el mar» por zona (2026-12-12, estáticas).
const PREFIJOS_PUBLICOS = ["/assets/", "/fg/", "/webcam/", "/mareas/", "/spots/", "/especies/", "/aprende/", "/en/", "/pt/", "/vacia-el-mar/", "/ig/"];

export function esRutaPermitida(pathname) {
  if (ARCHIVOS_PUBLICOS.has(pathname)) return true;
  return PREFIJOS_PUBLICOS.some((prefijo) => pathname.startsWith(prefijo));
}

export { ARCHIVOS_PUBLICOS, PREFIJOS_PUBLICOS };
