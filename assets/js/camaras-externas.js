// assets/js/camaras-externas.js
//
// Cámaras de TERCEROS que Costaviva enseña sin pasar por su proxy
// (functions/webcam/[slug].js) y sin copiar su imagen. Añadidas el
// 2026-10-08 tras revisar agregadores (SkylineWebcams, webcamera24 /
// webcamtaxi, MEO Beachcam, Windy, meteo365, IPCamLive). Pedido de Mikel:
// "revisa páginas aglomeradoras ... Si no están, incorpóralas. Siempre sin
// API".
//
// Regla: los permisos los pone el DUEÑO real del stream, no el agregador
// donde la vimos. Cada cámara dice quién es su dueño y en qué condiciones
// nos apoyamos (CONDICIONES, con la URL y la cita). Solo hay dos modos:
//
//   - "imagen_oficial": el código de inserción que el propio dueño ofrece,
//     tal cual (su imagen, su marca y el enlace a su página). Hoy solo
//     SkylineWebcams: su FAQ permite insertar un fotograma que se
//     actualiza cada 5 min con el botón "Insertar" (el vídeo en directo
//     solo lo pueden insertar los anfitriones de la cámara).
//   - "enlace": botón "Ver cámara" que abre la web del dueño en otra
//     pestaña. Para todo lo que no permite insertarse en una app de pago:
//     YouTube (sus políticas prohíben cobrar por ver un reproductor
//     insertado, y Costaviva está detrás de un paywall) y MEO Beachcam
//     (sus términos no permiten usar el stream fuera de su web sin
//     consentimiento).
//
// analisis_permitido: si se puede descargar fotogramas para medir algo
// (espuma/oleaje, turbidez). HOY ES false EN TODAS: las tres condiciones
// lo prohíben de forma expresa (ver CONDICIONES). Solo las true pueden
// entrar en la medida de espuma (rama claude/ola-camaras); por eso el
// robot de salud (scripts/camaras/comprobar-camaras.mjs) tampoco descarga
// su imagen: solo pregunta si la página/imagen responde.
//
// Para añadir una: mira quién emite de verdad (en el agregador, el iframe o
// el reproductor de la página de la cámara), busca sus condiciones, y si no
// hay permiso expreso para insertar en un servicio de pago, va como
// "enlace". test/camaras-externas.test.js comprueba que cada entrada tiene
// dueño, modo, condiciones con fuente y un spot que existe.

// INTERRUPTOR ÚNICO (2026-10-08). Mikel ha pedido a SkylineWebcams
// autorización escrita para usar su fotograma oficial en una app de pago.
// Decisión de Mikel (2026-10-08): true mientras contestan (su FAQ ofrece el
// código de "Insertar" a cualquier web). CONFIRMADO POR ESCRITO el
// 2026-10-12: SkylineWebcams contesta que no dan autorizaciones aparte para
// insertar sus imágenes fijas porque ese uso ya está permitido en su web, y
// que se use la función oficial de inserción según sus condiciones. El
// análisis automático no lo autorizan (no contestan a esa pregunta). Emails
// completos en comun, permisos/evidencias/it/skylinewebcams/. Si algún día
// lo retiran: false y todas pasan a "enlace" sin cargar nada de
// embed.skylinewebcams.com. Nada más que tocar.
// Nueva Zelanda (2026-10-11): sus cámaras viven en camaras-nz.js (mismo
// formato) y se suman aquí a la lista y a las condiciones, así que la app y
// el robot de salud las tratan igual. Embebidas por decisión de Mikel
// (2026-10-11) con un interruptor por dueño (NZ_EMBED_AUTORIZADO); traen un
// tercer modo, "iframe_oficial" (el iframe que publica el dueño: CoroLive),
// y `atribucion` (dueño y licencia, que la ficha enseña siempre).
import { CAMARAS_NZ, CONDICIONES_NZ } from "./camaras-nz.js";

export const MODOS_EXTERNAS = ["imagen_oficial", "iframe_oficial", "enlace"];

export const SKYLINE_EMBED_AUTORIZADO = true;

export const CONDICIONES = {
  skyline: {
    dueno: "SkylineWebcams (VisioRay S.r.l., Italia)",
    tipo_dueno: "privado",
    modos_permitidos: SKYLINE_EMBED_AUTORIZADO ? ["imagen_oficial", "enlace"] : ["enlace"],
    analisis_permitido: false,
    fuentes: [
      "https://www.skylinewebcams.com/es/support/faq.html",
      "https://www.skylinewebcams.com/es/terms-of-use.html",
    ],
    cita:
      "FAQ: «Sólo los anfitriones de cámaras web pueden incrustar la transmisión de vídeo en directo en su sitio web. " +
      "Sin embargo, pueden incorporar un fotograma que se actualiza cada 5 minutos. Haga clic en \"Incrustar\"». " +
      "Términos: «También está prohibida cualquier reproducción de fotogramas generados por cámaras web, extrapolados " +
      "o capturados a través de fotografías, capturas de pantalla o cualquier otro dispositivo o instrumento».",
    contacto: "info@skylinewebcams.com (autorizaciones de reproducción)",
  },
  youtube: {
    dueno: "Canal de YouTube indicado en cada cámara",
    tipo_dueno: "privado",
    modos_permitidos: ["enlace"],
    analisis_permitido: false,
    fuentes: [
      "https://developers.google.com/youtube/terms/developer-policies",
      "https://www.youtube.com/t/terms",
    ],
    cita:
      "Políticas para desarrolladores: «API Clients must not charge users to watch content in an embedded YouTube player». " +
      "Términos: no se permite «access the Service using any automated means (such as robots, botnets or scrapers)» " +
      "ni descargar contenido salvo autorización expresa.",
  },
  // 2026-11-08: cámaras encontradas por el buscador (Windy Webcams API) y
  // revisadas a mano (ven el mar con imagen de hoy). Desde el 2026-11-17 con
  // su reproductor oficial insertado: Windy lo permite con el plan gratis
  // (ticket windyty#20239; comun, permisos/registro.json, cz/windy) con DOS
  // condiciones: (1) gratis para todos los usuarios, nunca tras el pago:
  // por eso van en su propio bloque de la ficha (#panelWindyBox), fuera del
  // de webcams Premium; (2) «Webcams provided by windy.com - add new webcam»
  // visible, con windy.com -> https://www.windy.com y add new webcam ->
  // https://www.windy.com/webcams/add (ATRIBUCION_WINDY, htmlCamarasWindy).
  windy: {
    dueno: "Windy.com (directorio de webcams; cada cámara es de su anfitrión)",
    tipo_dueno: "privado",
    modos_permitidos: ["iframe_oficial", "enlace"],
    analisis_permitido: false,
    fuentes: ["https://api.windy.com/webcams/terms", "https://api.windy.com/webcams/pricing"],
    cita: "Windy (soporte, 2026-11-17): «Yes, you can use our Webcams API Free tier for this purpose, provided that the webcam feature is freely accessible to all users and is not placed behind a paywall or restricted to paid subscribers.» Atribución: «Webcams provided by windy.com - add new webcam», con enlaces a https://www.windy.com y https://www.windy.com/webcams/add.",
    contacto: "webcams@windy.com",
  },
  // 2026-12-17: Surfline (dos cámaras sobre la barra de Mundaka). Su web
  // contesta 403 a las peticiones automáticas, también a sus términos, así
  // que no hay permiso expreso para insertarla en una app de pago: solo
  // enlace a su página, que abre el usuario en su navegador.
  surfline: {
    dueno: "Surfline (Surfline/Wavetrak, Inc., EE. UU.)",
    tipo_dueno: "privado",
    modos_permitidos: ["enlace"],
    analisis_permitido: false,
    fuentes: ["https://www.surfline.com/terms-of-use"],
    cita:
      "Términos no legibles de forma automática (403 a robots, 2026-12-17). Sin permiso expreso para insertar " +
      "sus cámaras en un servicio de pago ni para descargar o analizar sus fotogramas: solo se enlaza su página.",
  },
  meo_beachcam: {
    dueno: "MEO Beachcam (Altice Portugal)",
    tipo_dueno: "privado",
    modos_permitidos: ["enlace"],
    analisis_permitido: false,
    fuentes: ["https://beachcam.meo.pt/termos-e-condicoes/"],
    cita:
      "«Entende-se por conteúdo do site toda a informação disponível para o utilizador, nomeadamente o Stream das Livecams " +
      "[...] não podendo ser utilizado fora das condições admitidas no uso deste site, sem consentimento do Beachcam».",
  },
};

const sky = (spot, nombre, pagina, imagenId, rompiente) => ({
  id: `sky-${imagenId}`,
  spot,
  nombre,
  dueno: "SkylineWebcams",
  condiciones: "skyline",
  modo: SKYLINE_EMBED_AUTORIZADO ? "imagen_oficial" : "enlace",
  url: `https://www.skylinewebcams.com/es/webcam/${pagina}.html`,
  ...(SKYLINE_EMBED_AUTORIZADO ? { imagen: `https://embed.skylinewebcams.com/img/${imagenId}.jpg` } : {}),
  skyline_id: imagenId,
  rompiente,
  analisis_permitido: false,
  visto_en: "skylinewebcams.com",
});

const yt = (id, spot, nombre, canal, videoId, rompiente, vistoEn) => ({
  id: `yt-${id}`,
  spot,
  nombre,
  dueno: `${canal} (YouTube)`,
  condiciones: "youtube",
  modo: "enlace",
  url: `https://www.youtube.com/watch?v=${videoId}`,
  youtube_id: videoId,
  rompiente,
  analisis_permitido: false,
  visto_en: vistoEn,
});

// Cámara del directorio de Windy, con su reproductor oficial de time-lapse
// (gratis para todos, ver CONDICIONES.windy).
export const ORIGEN_IFRAME_WINDY = "https://webcams.windy.com";
export const windy = (spot, nombre, windyId, rompiente) => ({
  id: `windy-${windyId}`,
  spot,
  nombre,
  dueno: "Windy.com",
  condiciones: "windy",
  modo: "iframe_oficial",
  iframe: `${ORIGEN_IFRAME_WINDY}/webcams/public/embed/player/${windyId}/day`,
  url: `https://www.windy.com/webcams/${windyId}`,
  windy_id: windyId,
  rompiente,
  analisis_permitido: false,
  visto_en: "windy.com (buscar-camaras, revisada 2026-11-08)",
});

const meo = (spot, nombre, slugMeo, rompiente) => ({
  id: `meo-${slugMeo}`,
  spot,
  nombre,
  dueno: "MEO Beachcam",
  condiciones: "meo_beachcam",
  modo: "enlace",
  url: `https://beachcam.meo.pt/livecams/${slugMeo}/`,
  rompiente,
  analisis_permitido: false,
  visto_en: "beachcam.meo.pt",
});

// rompiente: true si en el encuadre se ve la zona donde rompe la ola
// (comprobado mirando el fotograma oficial en las de Skyline; en las de
// enlace, por la descripción del dueño, porque no se descarga su imagen).
const LISTA = [
  // --- Cantábrico ---
  sky("santander", "Playa del Sardinero", "espana/cantabria/santander/playa-del-sardinero", 728, true),
  yt("santander-bahia", "santander", "Bahía de Santander", "Tend Networks", "YozT82BqQqg", false, "webcamera24.com"),
  yt("loredo-somo", "santander", "Loredo y Somo (SurfCam.io)", "Tend Networks", "bV_ltoX7Jy8", true, "webcamera24.com / skylinewebcams.com"),
  // Mundaka: la de KOSTASystem (AZTI) está congelada desde el 2026-10-25
  // (las cinco cámaras, mismo Last-Modified). Surfline emite dos vistas de
  // la barra con la izquierda rompiendo e Izaro al fondo (fotograma del
  // 2026-12-17 revisado a mano). Solo enlace (CONDICIONES.surfline).
  {
    id: "surfline-mundaka",
    spot: "mundaka",
    nombre: "Mundaka, la barra (Surfline)",
    dueno: "Surfline",
    condiciones: "surfline",
    modo: "enlace",
    url: "https://www.surfline.com/surf-report/mundaka/5842041f4e65fad6a7708c88",
    rompiente: true,
    analisis_permitido: false,
    visto_en: "surf30.net / surf-forecast.com",
  },
  // Suances ya tiene cámara (cantabria.es), pero lleva días caída: estas
  // dos quedan como alternativa visible.
  sky("suances", "Playa de La Concha", "espana/cantabria/suances/playa-de-la-concha", 804, true),
  sky("suances", "Playa de Los Locos", "espana/cantabria/suances/playa-de-los-locos", 757, true),

  // --- Golfo de Cádiz ---
  sky("cadiz", "Santa María del Mar", "espana/andalucia/cadiz/cadiz-santa-maria-del-mar", 1329, true),
  sky("cadiz", "Playa Santa María del Mar", "espana/andalucia/cadiz/playa-santa-maria-del-mar", 1372, true),
  sky("cadiz", "Playa Victoria", "espana/andalucia/cadiz/playa-victoria", 1735, true),
  // Nuevas del 2026-12-27 (Issue #1129, Mikel: «Y nuevas, si cumplen criterios»):
  // en directo, a menos de 5 km, ven el mar y no estaban en la app.
  windy("cadiz", "Cádiz, Campo del Sur", 1793920340, true),
  windy("cadiz", "Cádiz, La Caleta y castillo de San Sebastián", 1793920353, true),
  // yt("cortadura") retirada 2026-11-13: el directo kkIA93YOQ6w terminó el
  // 2023-01-17 y el canal no emite. Seguía "en verde" porque oembed da 200.
  // Del buscador de cámaras (Issue #359, aprobadas por Mikel el 2026-10-31).
  yt("conil-fontanilla", "conil", "Conil, playa de la Fontanilla", "La costa de Cádiz", "KmBrwm5T-Dc", true, "youtube.com (buscar-camaras)"),

  // --- Mediterráneo ---
  // 2026-12-27 (Mikel: «Busca sustituta para las de YouTube»): el directo
  // liW4_fLCE5A terminó el 2026-12-22; el mismo canal emite ahora Yn6iuJxPai8
  // (Issue #1129).
  yt("nerja-balcon", "nerja", "Nerja, Balcón de Europa", "meteo365es", "Yn6iuJxPai8", false, "youtube.com (buscar-camaras, #1129)"),
  // Nuevas del 2026-12-27 (Issue #1129, Mikel: «Y nuevas, si cumplen criterios»):
  // en directo, a menos de 5 km, ven el mar y no estaban en la app.
  windy("nerja", "Nerja, playa de Burriana", 1440750699, true),
  yt("nerja-burriana", "nerja", "Nerja, playa de Burriana y Maro", "NerjaViews", "YfKiW97VY3Q", true, "youtube.com (buscar-camaras, #1129)"),
  // Del buscador de cámaras (Issue #359, aprobadas por Mikel el 2026-10-31).
  yt("malaga-puerto", "malaga", "Puerto de Málaga, Muelle de Levante y faro", "meteo365es", "sxgx5ZqAAxo", false, "youtube.com (buscar-camaras)"),
  // Nuevas del 2026-12-27 (Issue #1129, Mikel: «Y nuevas, si cumplen criterios»):
  // en directo, a menos de 5 km, ven el mar y no estaban en la app.
  windy("malaga", "Málaga, playa de la Malagueta", 1591348629, true),
  windy("malaga", "Málaga, playas de La Caleta y la Malagueta", 1658397367, true),
  // yt("rincon-victoria"): el directo Ib0xbFBU9Wg terminó el 2026-11-26; sustituto
  // del 2026-12-27 (Issue #1129, Mikel: «Busca sustituta para las de YouTube»).
  yt("rincon-victoria", "malaga", "Rincón de la Victoria, playa", "Malaga Live Cam", "EuJ4pxIwluY", true, "youtube.com (buscar-camaras, #1129)"),
  // Águilas: hasta el 2026-10-08 se pasaban por nuestro proxy
  // (functions/webcam/[slug].js) y se medía su turbidez; las condiciones de
  // SkylineWebcams no lo permiten (ver SKYLINE_EMBED_AUTORIZADO).
  // Orden: la bahía primero (mar abierto); la marina está siempre en calma.
  sky("aguilas", "Águilas, Bahía de Levante", "espana/region-de-murcia/murcia/aguilas-bahia-de-levante", 5963, true),
  sky("aguilas", "Águilas Yacht Club", "espana/region-de-murcia/murcia/aguilas-yacht-club", 260, false),
  sky("aguilas", "Puerto deportivo de Águilas", "espana/region-de-murcia/murcia/marina-di-aguilas", 1448, false),
  sky("cabodepalos", "La Manga del Mar Menor", "espana/region-de-murcia/murcia/manga-mar-menor-cartagena", 490, true),
  sky("blanes", "Lloret de Mar", "espana/cataluna/gerona/lloret-de-mar-costa-brava", 631, true),

  // --- Baleares ---
  // Revisadas a mano el 2026-11-08 (Issue #437): ven el mar.
  // windy Sanxenxo Silgar (1276183252) y Portonovo (1302031812) retiradas
  // 2026-12-17 (auditoría de cámaras): Windy ya no las tiene desde el
  // 2026-12-09 (windy_no_existe).
  windy("roses", "Roses, playa de La Perola", 1718287201, false),
  windy("roses", "Puerto de Roses", 1600352745, false),
  windy("cambrils", "Puerto de Cambrils", 1232544942, false),
  windy("calamillor", "Cala Bona (Son Servera)", 1712748772, false),
  // Revisadas a mano el 2026-11-17 (Issue #514): ven el mar.
  windy("alicante", "Alicante, playa del Postiguet", 1643583057, true),
  windy("alicante", "Alicante, Ocean View (puerto y bahía)", 1516351151, false),

  sky("palma", "Can Pastilla (Playa de Palma)", "espana/islas-baleares/mallorca/can-pastilla-playa-de-palma", 6123, true),
  // yt("arenal") retirada 2026-11-13: 1qGjkrM0REk sin directo desde el
  // 2026-11-08 (API de YouTube) y su canal no emite nada en /live.
  // Muro: su cámara propia (SOCIB) salió el 2026-10-11 por llevar parada
  // desde 2024. yt("playa-de-muro") (Resort Playa Esperanza, mxfelXmWtCA)
  // retirada 2026-12-17 (auditoría de cámaras): el directo terminó el
  // 2026-12-14 (youtube_sin_directo). Sustituta del 2026-12-27 (Issue #1129):
  // Windy «Muro › East: Platja de Muro».
  windy("muro", "Platja de Muro", 1793919898, true),
  windy("muro", "Muro, bahía de Alcúdia", 1377790924, true),
  // Sustituta de yt("arenal") en la bahía de Palma (Issue #1129).
  yt("palma-paseo-maritimo", "palma", "Palma, Paseo Marítimo", "WEBCAMS ONLINE", "b_mKk1uL6ZI", false, "youtube.com (buscar-camaras, #1129)"),
  // Nuevas del 2026-12-27 (Issue #1129, Mikel: «Y nuevas, si cumplen criterios»):
  // en directo, a menos de 5 km, ven el mar y no estaban en la app.
  yt("palma-puerto-bahia", "palma", "Palma, puerto y bahía", "Palma de Mallorca", "tSYRcq6sW2o", false, "youtube.com (buscar-camaras, #1129)"),
  windy("palma", "Palma, puerto y Auditòrium", 1793918919, false),
  windy("palma", "Palma, marina y catedral", 1793919891, false),
  sky("formentera", "Playa de Es Pujols", "espana/islas-baleares/formentera/playa-es-pujols", 4727, true),

  // --- Canarias ---
  sky("laspalmas", "Playa Grande de Las Canteras", "espana/canarias/las-palmas-gran-canaria/playa-grande-las-canteras", 680, true),
  sky("laspalmas", "Las Canteras desde Peña la Vieja", "espana/canarias/las-palmas-gran-canaria/playa-las-canteras", 624, true),
  sky("laspalmas", "La Cícer (Las Canteras)", "espana/canarias/las-palmas-gran-canaria/la-cicer-las-canteras", 627, true),
  sky("santacruztenerife", "Playa de Las Teresitas", "espana/canarias/santa-cruz-de-tenerife/playa-de-las-teresitas", 1105, true),
  // yt("teresitas") retirada 2026-11-13: el directo BuH1_8tFc0g terminó el
  // 2026-07-20 y el canal no emite nada en /live.
  sky("elmedano", "El Médano (surf y kite)", "espana/canarias/santa-cruz-de-tenerife/surf-kitesurf-medano", 427, true),
  sky("elmedano", "Playa de El Médano", "espana/canarias/santa-cruz-de-tenerife/playa-el-medano", 6103, true),
  sky("elmedano", "El Médano, paseo marítimo", "espana/canarias/santa-cruz-de-tenerife/playa-de-el-medano", 376, true),
  sky("corralejo", "Grandes Playas de Corralejo", "espana/canarias/corralejo/grandes-playas-corralejo", 6086, true),
  sky("corralejo", "Corralejo Viejo", "espana/canarias/corralejo/fuerteventura-corralejo", 1091, true),

  // --- Portugal (ningún spot portugués tenía cámara) ---
  meo("moledo", "Vila Praia de Âncora", "vila-praia-de-ancora", true),
  meo("vianadocastelo", "Viana do Castelo, Cabedelo", "viana-do-castelo-cabedelo", true),
  meo("povoadevarzim", "Caxinas (Vila do Conde)", "caxinas-macaco-17", true),
  meo("matosinhos", "Praia de Matosinhos", "praia-de-matosinhos", true),
  meo("matosinhos", "Leça da Palmeira", "leca-da-palmeira", true),
  meo("aveiro", "Praia da Barra", "praia-da-barra", true),
  meo("aveiro", "Costa Nova", "costa-nova", true),
  meo("figueiradafoz", "Figueira da Foz, Cabedelo", "figueira-da-foz-cabedelo", true),
  meo("figueiradafoz", "Figueira da Foz, Tamargueira", "figueira-da-foz-tamargueira", true),
  meo("nazare", "Praia da Nazaré", "praia-da-nazare", true),
  meo("nazare", "Praia do Norte (canhão da Nazaré)", "praia-do-norte-canhao-nazare", true),
  meo("nazare", "Porto de abrigo da Nazaré", "nazare-porto-de-abrigo", false),
  meo("peniche", "Supertubos", "peniche-supertubos", true),
  meo("peniche", "Molhe Leste", "peniche-molhe-leste", true),
  meo("peniche", "Baleal, panorâmica", "peniche-baleal-panoramica", true),
  meo("ericeira", "Ericeira", "ericeira", true),
  meo("ericeira", "Ericeira, Praia do Sul", "ericeira-praia-do-sul", true),
  meo("ericeira", "Ribeira d'Ilhas", "ribeira-dilhas", true),
  meo("cascais", "Praia do Peixe (baía de Cascais)", "praia-do-peixe-baia-de-cascais", false),
  meo("cascais", "Praia do Guincho", "praia-do-guincho", true),
  meo("costadacaparica", "Costa da Caparica", "costa-da-caparica", true),
  meo("costadacaparica", "Fonte da Telha", "fonte-da-telha", true),
  yt("caparica-panoramica", "costadacaparica", "Costa da Caparica, panorámica", "Playocean", "_LUOa8uffGE", true, "webcamera24.com / skylinewebcams.com"),
  meo("troia", "Tróia", "troia", true),
  meo("sines", "Praia de São Torpes", "praia-de-sao-torpes", true),
  meo("milfontes", "Vila Nova de Milfontes, Farol", "vila-nova-de-milfontes-farol", true),
  meo("milfontes", "Vila Nova de Milfontes, Franquia", "vila-nova-de-milfontes-franquia", false),
  meo("sagres", "Sagres", "sagres", true),
  sky("lagos", "Lagos (Campimar)", "portugal/algarve/lagos/lagos-portugal", 996, true),
  meo("lagos", "Meia Praia", "meia-praia", true),
  meo("faro", "Praia de Faro", "faro", true),
  meo("faro", "Ilha do Farol (Culatra)", "ilha-do-farol-culatra", true),
];

Object.assign(CONDICIONES, CONDICIONES_NZ);

export const CAMARAS_EXTERNAS = [...LISTA, ...CAMARAS_NZ];

export function camarasExternasDeSpot(slug) {
  return CAMARAS_EXTERNAS.filter((c) => c.spot === slug);
}

// Clave en camara_estado (la tabla de salud, una fila por clave): con
// prefijo para no pisar nunca la fila de la cámara propia del spot.
// Nombre de la cámara en el idioma de la ficha (las de NZ traen nombre_en).
export function nombreCamara(camara, idioma = "es") {
  // En portugués, nombre_pt si lo hay y, si no, el inglés (las de NZ).
  if (idioma === "pt" && camara.nombre_pt) return camara.nombre_pt;
  return (idioma === "en" || idioma === "pt") && camara.nombre_en ? camara.nombre_en : camara.nombre;
}

export function claveSalud(camara) {
  return `ext-${camara.id}`;
}

// --- Salud de las externas: "caída" frente a "no verificable" (2026-10-08) ---
//
// Caso real (camara_estado, 2026-10-08 21:04 UTC): las 30 cámaras de MEO
// Beachcam salían sin_senal=true con motivo http_403 y las otras 30
// (Skyline, YouTube) bien. MEO responde 403 a las peticiones que salen de
// centros de datos (los runners de GitHub de camaras-salud.yml) por su
// protección anti-bots, aunque la cámara funcione: desde un navegador
// normal la página abre. Era un falso "caída", y a las 24 h la app habría
// escondido todos los enlaces de Portugal.
//
// Regla: en una cámara de modo "enlace" (solo abrimos la web del dueño en
// otra pestaña), un 401/403/429 significa "el dueño no deja comprobarla de
// forma automática", no "está caída". Se guarda como no_verificable_<código>
// con sin_senal=false y sin sumar fallos: ni la app la esconde ni el robot
// de cámaras caídas la toma por rota. No se intenta saltar su protección
// (sería ir contra sus términos). En "imagen_oficial" sí cuenta como fallo:
// ahí la imagen la carga la app y, si el dueño la bloquea, no se vería.
export const CODIGOS_ANTIBOT = [401, 403, 429];

export function esNoVerificable(motivo) {
  return typeof motivo === "string" && motivo.startsWith("no_verificable");
}

// Resultado de una comprobación HTTP de una cámara externa (status y
// content-type de la respuesta; status 0 = sin respuesta).
// GeoNet y Cam-Era (NZ, 2026-10-11) sirven sus JPG como
// application/octet-stream; el navegador las pinta igual (lo hace su propia
// web). Una página de error sigue saliendo como no_es_imagen (text/html).
// En "iframe_oficial" la página la carga el navegador dentro del iframe, así
// que un bloqueo a los robots es "no verificable", como en un enlace.
const TIPOS_IMAGEN = ["image/", "application/octet-stream"];

// Imagen parada (2026-12-17, auditoría de cámaras): hasta hoy una
// "imagen_oficial" solo se miraba por el código HTTP, así que una foto que
// el dueño dejó de renovar seguía en verde y la ficha la enseñaba como si
// fuera de hoy. Caso real: el latest.jpg de Tairua (Cam-Era) lleva parado
// desde el 2026-12-02. Si el dueño manda Last-Modified y es de hace más de
// HORAS_IMAGEN_PARADA (dos noches de margen: Cam-Era no graba de noche),
// cuenta como fallo "imagen_parada". Sin Last-Modified (Napier) no cambia
// nada; Skyline lo manda siempre con la hora actual.
export const HORAS_IMAGEN_PARADA = 48;

export function resultadoComprobacionExterna(camara, status, contentType = "", lastModified = "", ahoraMs = Date.now()) {
  if (!status) return { ok: false, motivo: "sin_respuesta" };
  if (status >= 200 && status < 300) {
    if (camara.modo === "imagen_oficial" && !TIPOS_IMAGEN.some((t) => String(contentType).toLowerCase().startsWith(t))) return { ok: false, motivo: "no_es_imagen" };
    const modificada = Date.parse(lastModified || "");
    if (camara.modo === "imagen_oficial" && Number.isFinite(modificada) && ahoraMs - modificada > HORAS_IMAGEN_PARADA * 3600 * 1000) {
      // desde: el Last-Modified del dueño (2026-12-17): la imagen no cambia
      // desde ahí, no desde que el robot lo notó 48 h después.
      return { ok: false, motivo: "imagen_parada", desde: new Date(modificada).toISOString() };
    }
    return { ok: true };
  }
  if ((camara.modo === "enlace" || camara.modo === "iframe_oficial") && CODIGOS_ANTIBOT.includes(status)) return { ok: null, noVerificable: true, motivo: `no_verificable_${status}` };
  return { ok: false, motivo: `http_${status}` };
}

// Lectura para /registrar-estado-camaras a partir del resultado de esta
// pasada y del estado previo de la misma clave.
export function lecturaSaludExterna(clave, bruto, previo, ahora, umbral = 2) {
  const base = { spot: clave, hashFrame: null, hashDesde: null, fuenteUsada: 0 };
  if (bruto.noVerificable) {
    // Ni sana ni caída: no se toca ultimaSenalEn (no la hemos visto) y no
    // suma fallos (no hay ninguno comprobado).
    return { ...base, sinSenal: false, motivo: bruto.motivo, ultimaSenalEn: previo?.ultimaSenalEn ?? null, fallosSeguidos: 0 };
  }
  const fallosSeguidos = bruto.ok ? 0 : (previo?.fallosSeguidos ?? 0) + 1;
  return {
    ...base,
    sinSenal: fallosSeguidos >= umbral,
    motivo: bruto.ok ? "ok" : bruto.motivo,
    hashDesde: !bruto.ok && bruto.desde ? bruto.desde : null,
    ultimaSenalEn: bruto.ok ? ahora : (previo?.ultimaSenalEn ?? null),
    fallosSeguidos,
  };
}

// La app solo puede esconder una externa por estar caída si el fallo es
// real. Cubre también las filas viejas (sin_senal=true, http_403) que
// quedaron escritas antes de este cambio, hasta que la siguiente pasada
// del robot de salud las reescriba.
export function externaCuentaComoCaida(camara, estado) {
  if (!estado?.sinSenal) return false;
  if (esNoVerificable(estado.motivo)) return false;
  if ((camara.modo === "enlace" || camara.modo === "iframe_oficial") && CODIGOS_ANTIBOT.some((c) => estado.motivo === `http_${c}`)) return false;
  return true;
}

// --- Cámara embebida en la ficha, con atribución visible (2026-10-11) ---
//
// HTML de una cámara de terceros en modo "imagen_oficial" o
// "iframe_oficial" que lleva `atribucion` (las de NZ). Puro y sin DOM para
// poder probarlo: index.html lo mete con innerHTML. Sin on*= (la CSP con
// nonce los bloquearía). Siempre: el nombre, «Image: <dueño enlazado a su
// web>[, <licencia enlazada>]» y cada cuánto la cambia el dueño. `t` es
// I18n.t (claves mapa.cam.imagen_atrib, video_atrib, cada_min, en_directo_su_web).
const escaparHtml = (x) =>
  String(x).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

export function textoAtribucion(camara, t) {
  const a = camara.atribucion;
  if (!a) return "";
  const etiqueta = camara.modo === "iframe_oficial" ? t("mapa.cam.video_atrib") : t("mapa.cam.imagen_atrib");
  return `${etiqueta}: ${a.dueno}${a.licencia ? `, ${a.licencia.nombre}` : ""}`;
}

export function htmlCamaraIncrustada(camara, idioma, t) {
  const e = escaparHtml;
  const nombre = nombreCamara(camara, idioma);
  const a = camara.atribucion;
  const enlace = (url, texto) => `<a href="${e(url)}" target="_blank" rel="noopener">${e(texto)}</a>`;
  const etiqueta = camara.modo === "iframe_oficial" ? t("mapa.cam.video_atrib") : t("mapa.cam.imagen_atrib");
  const atrib =
    `<span class="atribucion-camara">${e(etiqueta)}: ${enlace(camara.url, a.dueno)}` +
    `${a.licencia ? `, ${enlace(a.licencia.url, a.licencia.nombre)}` : ""}</span>`;
  const ritmo = camara.modo === "iframe_oficial"
    ? t("mapa.cam.en_directo_su_web")
    : camara.refresco_min ? t("mapa.cam.cada_min", { min: camara.refresco_min }) : "";
  const alt = `${nombre} | ${textoAtribucion(camara, t)}`;
  const medio = camara.modo === "iframe_oficial"
    ? `<iframe src="${e(camara.iframe)}" title="${e(alt)}" loading="lazy" allow="autoplay; fullscreen" allowfullscreen ` +
      `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="strict-origin" ` +
      `style="width:100%; aspect-ratio:16/9; border:1px solid var(--linea); border-radius:8px; display:block; background:#000;"></iframe>`
    : `<a href="${e(camara.url)}" target="_blank" rel="noopener"><img src="${e(camara.imagen)}" alt="${e(alt)}" loading="lazy" ` +
      `referrerpolicy="strict-origin" style="width:100%; border-radius:8px; border:1px solid var(--linea); display:block;"></a>`;
  return `
    <figure class="camara-incrustada" data-camara="${e(camara.id)}" style="margin:8px 0 0;">
      ${medio}
      <figcaption style="font-size:11px; color:var(--tinta-2); margin-top:3px;">${e(nombre)} · ${atrib}${ritmo ? ` ${e(ritmo)}` : ""}</figcaption>
    </figure>`;
}

// --- Color de cámara de cada spot en el mapa (2026-10-11) ---
//
// Pedido de Mikel: "En la de España, revisa que el status sea correcto.
// Verde = cámara. Rojo = no cámara." Hasta hoy el punto solo salía en los
// spots con cámara PROPIA (SPOTS_CON_WEBCAM de index.html): los que solo
// tienen una de terceros que funciona (Santander, Cádiz, Águilas, Muro...)
// no llevaban punto, y los de cámara oculta o sin cámara tampoco. Ahora el
// punto sale en todos los spots de España y Portugal y dice lo mismo que
// verá el usuario al abrir la ficha:
//
//   - "verde": funciona AHORA al menos una cámara: la propia (con su
//     reserva, el proxy ya cambia solo de fuente) o una de terceros cuyo
//     robot de salud la ha visto bien en su última pasada (motivo "ok").
//   - "rojo": ninguna funciona: la propia sin señal (también congelada u
//     oculta por llevar más de 24 h así), las de terceros caídas, las
//     retiradas del código y los spots que no tienen ninguna.
//   - Las de terceros "no verificables" (su dueño bloquea a los robots: MEO
//     Beachcam, CoroLive en NZ, motivo no_verificable_*) cuentan como
//     funcionando, igual que una vista bien (decisión de Mikel, 2026-10-11).
//     Una vez al mes la rutina de cámaras caídas las mira a mano (ver
//     ROBOT_REGLAS.md) y, si ve que una está caída de verdad, la marca con
//     `caida_comprobada` (más abajo) o la quita de la lista.
export const HORAS_CAMARA_OCULTA = 24;

// Desde cuándo no llega una imagen NUEVA: la última lectura buena
// (ultimaSenalEn) o, si es anterior, desde cuándo el fotograma es el mismo
// (congeladaDesde = hash_desde). Antes solo se miraba congeladaDesde con
// motivo "frame_congelado", y una congelada que además fallaba a ratos
// (cantabria.es, 522 intermitente) perdía ese motivo en cada fallo y su
// cuenta de 24 h volvía a empezar.
export function inicioSinSenal(estado) {
  const fechas = [estado?.ultimaSenalEn, estado?.congeladaDesde]
    .map((f) => (f ? Date.parse(f) : NaN))
    .filter(Number.isFinite);
  if (!fechas.length) return null;
  return new Date(Math.min(...fechas)).toISOString();
}

// Más de 24 h sin señal: fuera de la vista (ver CLAUDE.md, "Cámaras caídas").
export function camaraOculta(estado, ahoraMs = Date.now()) {
  if (!estado?.sinSenal) return false;
  const desde = inicioSinSenal(estado);
  if (!desde) return true;
  return ahoraMs - Date.parse(desde) > HORAS_CAMARA_OCULTA * 3600 * 1000;
}

// Caída comprobada A MANO (2026-10-11). Para las que el robot de salud no
// puede comprobar (no_verificable_*): si la revisión mensual de la rutina
// ve en la web del dueño que no emite, añade a su entrada de LISTA
//   caida_comprobada: { fecha: "AAAA-MM-DD", nota: "qué se vio y dónde" }
// y la app la trata como caída: fuera de la ficha y no cuenta para el color.
// Cuando vuelva a emitir, se borra el campo. Si no va a volver, se quita la
// entrada entera (retirada).
export function externaMarcadaCaida(camara) {
  return !!camara?.caida_comprobada;
}

// Una de terceros cuenta como "funciona" si el robot la vio bien o si su
// dueño no deja comprobarla (no_verificable_*), salvo que esté marcada a
// mano como caída.
export function externaFunciona(estado, camara = null) {
  if (externaMarcadaCaida(camara)) return false;
  if (!estado || estado.sinSenal) return false;
  return estado.motivo === "ok" || esNoVerificable(estado.motivo);
}

// Un enlace a la cámara de otro (modo "enlace") pone el punto verde aunque el
// robot de salud no la haya podido ver aún (Mikel, 2026-10-12: "si un spot
// tiene link a cámaras, también es punto verde"). Solo no cuenta si el robot
// la ha visto caída de verdad (sinSenal) o está marcada a mano como caída.
export function enlaceCuentaVerde(camara, estado) {
  return camara?.modo === "enlace" && !externaMarcadaCaida(camara) && !estado?.sinSenal;
}

// slug: spot; tienePropia: si está en SPOTS_CON_WEBCAM; camaras: el objeto
// `camaras` de /prevision (clave = slug o ext-<id>).
export function estadoCamaraSpot(slug, tienePropia, camaras = {}) {
  if (tienePropia && !camaras[slug]?.sinSenal) return "verde";
  if (camarasExternasDeSpot(slug).some((c) => externaFunciona(camaras[claveSalud(c)], c) || enlaceCuentaVerde(c, camaras[claveSalud(c)]))) return "verde";
  return "rojo";
}

// Bloque de Windy de la ficha (gratis para todos): un reproductor por
// cámara y la atribución exacta que pide Windy, una vez, bien visible.
export const ATRIBUCION_WINDY = {
  texto: "Webcams provided by {windy} - {add}",
  windy: { texto: "windy.com", url: "https://www.windy.com" },
  add: { texto: "add new webcam", url: "https://www.windy.com/webcams/add" },
};
export const esCamaraWindy = (c) => c?.condiciones === "windy";
export function htmlCamarasWindy(camaras, idioma, t) {
  const e = escaparHtml;
  if (!camaras?.length) return "";
  const a = ATRIBUCION_WINDY;
  const enlace = (x) => `<a href="${e(x.url)}" target="_blank" rel="noopener">${e(x.texto)}</a>`;
  const atribucion = e(a.texto).replace("{windy}", enlace(a.windy)).replace("{add}", enlace(a.add));
  const reproductores = camaras.map((c) => {
    const nombre = nombreCamara(c, idioma);
    return `
    <figure class="camara-windy" data-camara="${e(c.id)}" style="margin:8px 0 0;">
      <iframe src="${e(c.iframe)}" title="${e(nombre)} | Windy.com" loading="lazy" allowfullscreen
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="strict-origin"
        style="width:100%; aspect-ratio:16/9; border:1px solid var(--linea); border-radius:8px; display:block; background:#000;"></iframe>
      <figcaption style="font-size:11px; color:var(--tinta-2); margin-top:3px;"><a href="${e(c.url)}" target="_blank" rel="noopener">${e(nombre)}</a></figcaption>
    </figure>`;
  }).join("");
  return `${reproductores}
    <p class="atribucion-windy" style="font-size:12px; margin:6px 0 0; color:var(--tinta);">${atribucion}</p>`;
}

// --- Las de terceros de un spot, como las enseña la ficha (2026-12-09) ---
//
// Lo comparten el mapa (pintarCamarasExternas de index.html) y la ficha de
// /tabla (tabla-vista.js): las que se ven y su HTML, para que las dos
// vistas digan lo mismo (Mikel, 2026-12-09: «en tabla no podemos ver ni los
// sitios, ni las cámaras…»). `camaras` es el objeto de /prevision.
// Fuera: las marcadas a mano como caídas y las que el robot de salud ve
// caídas de verdad más de HORAS_CAMARA_OCULTA horas.
export function camarasExternasVisibles(slug, camaras = {}, ahoraMs = Date.now()) {
  return camarasExternasDeSpot(slug).filter((c) => {
    if (externaMarcadaCaida(c)) return false;
    const estado = camaras?.[claveSalud(c)];
    return !(externaCuentaComoCaida(c, estado) && camaraOculta(estado, ahoraMs));
  });
}

// HTML de las que no son de Windy (esas van aparte, htmlCamarasWindy):
// incrustadas con su atribución (NZ), el fotograma oficial de Skyline con
// su enlace y los botones «Ver …» de las que solo admiten enlace. t: I18n.t
// (mapa.cam.imagen_de, cada_5, ver, imagen_atrib, video_atrib…).
export function htmlCamarasTerceros(lista, idioma, t) {
  const e = escaparHtml;
  const propias = (lista || []).filter((c) => !esCamaraWindy(c));
  const incrustadas = propias.filter((c) => c.atribucion && (c.modo === "imagen_oficial" || c.modo === "iframe_oficial"));
  const imagenes = propias.filter((c) => c.modo === "imagen_oficial" && !c.atribucion);
  const enlaces = propias.filter((c) => c.modo === "enlace");
  const htmlImagenes = incrustadas.map((c) => htmlCamaraIncrustada(c, idioma, t)).join("") + imagenes.map((c) => `
    <figure class="camara-tercero" data-camara="${e(c.id)}" style="margin:8px 0 0;">
      <a href="${e(c.url)}" target="_blank" rel="noopener"><img src="${e(c.imagen)}" alt="${e(nombreCamara(c, idioma))} | ${e(c.dueno)}" loading="lazy" style="width:100%; border-radius:8px; border:1px solid var(--linea); display:block;"></a>
      <figcaption style="font-size:11px; color:var(--tinta-2); margin-top:3px;">${e(nombreCamara(c, idioma))} · ${t("mapa.cam.imagen_de")} <a href="${e(c.url)}" target="_blank" rel="noopener">${e(c.dueno)}</a> ${t("mapa.cam.cada_5")}</figcaption>
    </figure>`).join("");
  const htmlEnlaces = enlaces.length ? `
    <div class="camaras-enlaces" style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;">
      ${enlaces.map((c) => `<a href="${e(c.url)}" target="_blank" rel="noopener" style="font-size:12px; padding:5px 10px; border:1px solid var(--linea); border-radius:14px; text-decoration:none; color:#2E7BA0;">${t("mapa.cam.ver")} ${e(nombreCamara(c, idioma))} (${e(c.dueno)}) ↗</a>`).join("")}
    </div>` : "";
  return htmlImagenes + htmlEnlaces;
}

// --- Imagen de terceros que no carga: fuera, sin hueco roto (2026-12-17) ---
//
// Auditoría de cámaras (Mikel: «ya tenemos un usuario activo»): la app solo
// esconde una de terceros cuando el robot de salud lleva más de
// HORAS_CAMARA_OCULTA horas viéndola caída. Mientras tanto (y si el dueño la
// tira entre dos pasadas), la ficha enseñaba el icono de imagen rota. Caso
// real: el almacén de Cam-Era (Tairua, Pauanui) dejó de existir el
// 2026-12-14 y su <img> salía rota. Un listener en fase de captura (los
// "error" de <img> no suben) esconde la figura entera, pie incluido. Sin
// on*= en el HTML (CSP con nonce). Vale para el mapa y para /tabla, que
// pintan con htmlCamarasTerceros/htmlCamaraIncrustada.
export const SELECTOR_FIGURA_CAMARA = "figure.camara-incrustada, figure.camara-tercero";

export function instalarOcultarCamarasRotas(doc = globalThis.document) {
  if (!doc?.addEventListener || doc.__costavivaCamarasRotas) return false;
  doc.__costavivaCamarasRotas = true;
  doc.addEventListener("error", (ev) => {
    const img = ev?.target;
    if (!img || img.tagName !== "IMG" || typeof img.closest !== "function") return;
    const figura = img.closest(SELECTOR_FIGURA_CAMARA);
    if (figura) figura.hidden = true;
  }, true);
  return true;
}
instalarOcultarCamarasRotas();
