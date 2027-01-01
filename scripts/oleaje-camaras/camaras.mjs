// scripts/oleaje-camaras/camaras.mjs
// Inventario de cámaras para medir la ola (2026-10-08, "utiliza las cámaras
// en todos los spots"). Revisadas UNA A UNA mirando un fotograma real el
// 2026-10-08 entre las 12:20 y las 12:50 (hora de Madrid), con mar de fondo
// del NW de 3,1-4,0 m en las boyas (Pasaia II, Donostia, Bilbao II).
//
// Criterio para que una cámara sirva: ve la zona donde ROMPE la ola del spot
// (o el mar justo delante), y se puede dibujar una zona de medida (ROI) en
// el agua que no toque la orilla en ninguna marea, ni rocas, barcos,
// diques o edificios. Si no, no sirve (y se dice por qué en NO_SIRVEN).
//
// Cada cámara tiene uno o varios ENCUADRES (o, si barre sin repetir plano,
// `dinamico: true`, ver zonasDinamicas() en espuma.mjs): las de la Diputación de
// Gipuzkoa hacen una ronda de posiciones (cada ~20 s cambian de plano), así
// que cada encuadre tiene su imagen de referencia (referencias/<id>.jpg,
// 320x180) y su ROI, y solo se mide un fotograma si se parece a alguna
// referencia (similitud ≥ SIMILITUD_MINIMA de espuma.mjs). Las cámaras de
// imagen fija también tienen referencia: si el proveedor mueve la cámara,
// la lectura sale "otro_encuadre" en vez de medir otra cosa.
//
// ROI en fracciones del encuadre (x0, y0, x1, y1). Todas dibujadas con un
// margen hacia el mar respecto a la orilla de ese momento (marea media
// subiendo); además espuma.mjs descarta la lectura si dentro del ROI hay
// color de arena (`orilla`), que es lo que pasaría con bajamar fuerte.

import { CAMARAS_OLEAJE, elevacionSolar, ELEVACION_MINIMA } from "../../functions/_lib/oleaje-camaras.js";
import { CAMARAS_NZ as CAMARAS_NZ_APP, NZ_ANALISIS_AUTORIZADO } from "../../assets/js/camaras-nz.js";

const DIPU = (stream) => `https://58f14c0895a20.streamlock.net/camaramar/${stream}.stream/playlist.m3u8`;

// Boya de referencia por tramo (ids de Copernicus In Situ, ver
// boyas-copernicus.py): la costera más cercana y, si no tiene dato, la
// exterior.
const BOYA_GIPUZKOA = ["PasaiaII-coast-buoy", "Donostia-buoy"];
const BOYA_BIZKAIA = ["Bilbao-coast-buoy", "6200024"];

const CAMARAS_ES = {
  hondarribia: {
    tipo: "hls", url: DIPU("GIP_hondarribia_169"), boyas: BOYA_GIPUZKOA,
    encuadres: [
      // Bahía de Txingudi bajo los barcos fondeados (ROI de la primera versión).
      { id: "principal", ref: "hondarribia", roi: { x0: 0.56, y0: 0.375, x1: 0.98, y1: 0.42 } },
      // Hacia el dique y Hendaia: agua de la bahía exterior, sin el dique (x > 0,55).
      { id: "bocana", ref: "hondarribia-bocana", roi: { x0: 0.0, y0: 0.2, x1: 0.53, y1: 0.37 } },
    ],
  },
  donostia: {
    // Ronda de ~8 planos que se repite cada ~5 min (fotogramas del
    // 2027-01-01 11:40-11:55 UTC): por eso mira hasta 16 segmentos (~5,5 min)
    // y para en cuanto mide un plano (`bastaUnEncuadre`).
    tipo: "hls", url: DIPU("GIP_zurriola_169"), boyas: BOYA_GIPUZKOA, intentos: 16, bastaUnEncuadre: true,
    encuadres: [
      // (2027-01-01) Hacia Ulia con el edificio acristalado abajo a la
      // derecha: el plano más reconocible de la ronda (huella 0,99 entre sus
      // fotogramas, 0,70 el siguiente). Huella solo del monte, los edificios
      // y el acristalado (zonaHuella, espuma.mjs), nunca del mar. ROI: la
      // rompiente de la izquierda, por encima de la orilla curva.
      {
        id: "kiosko", ref: "donostia-kiosko", similitudMinima: 0.95,
        zonaHuella: [{ x0: 0, y0: 0.08, x1: 1, y1: 0.45 }, { x0: 0.72, y0: 0.45, x1: 1, y1: 0.95 }],
        roi: { x0: 0.0, y0: 0.47, x1: 0.45, y1: 0.6 },
      },
      // Hacia Ulia: solo un trozo de mar a la derecha (poco fiable, se deja).
      { id: "principal", ref: "donostia", roi: { x0: 0.8, y0: 0.38, x1: 1.0, y1: 0.44 } },
      // De frente al mar: la zona de rompientes, sin la orilla (y > 0,5).
      { id: "playa", ref: "donostia-playa", roi: { x0: 0.0, y0: 0.34, x1: 1.0, y1: 0.5 } },
    ],
  },
  orio: {
    // El 2026-10-08 el stream de Orio daba 404 en la chunklist todo el día:
    // se deja configurada; si sigue caída, simplemente no hay lectura.
    tipo: "hls", url: DIPU("GIP_orio_169"), boyas: BOYA_GIPUZKOA,
    encuadres: [
      { id: "principal", ref: "orio", roi: { x0: 0.5, y0: 0.55, x1: 1.0, y1: 0.63 } },
      // (2027-01-01) El mismo monte, como se ve ahora (la ronda pasa por él
      // con varios zooms: solo vale el de la referencia, umbral 0,97). Huella
      // del monte y su pie, sin el mar; con temporal la espuma llenaba la
      // mitad inferior y la huella de siempre no pasaba de 0,6.
      {
        id: "monte", ref: "orio-monte", similitudMinima: 0.97,
        zonaHuella: [{ x0: 0, y0: 0.1, x1: 0.75, y1: 0.5 }],
        roi: { x0: 0.45, y0: 0.56, x1: 0.95, y1: 0.65 },
      },
    ],
  },
  zarautz: {
    // Barre la playa sin repetir plano (15 planos en 7 minutos el
    // 2026-10-08): además de sus encuadres de referencia, usa la zona
    // DINÁMICA de espuma.mjs (busca mar entre horizonte y orilla en cada
    // fotograma). Calibración aparte ("zarautz/dinamico").
    tipo: "hls", url: DIPU("GIP_zarautz_169"), boyas: BOYA_GIPUZKOA, dinamico: true,
    encuadres: [
      // ROI recortado respecto a la primera versión (bajaba hasta la orilla).
      { id: "principal", ref: "zarautz", roi: { x0: 0.0, y0: 0.22, x1: 1.0, y1: 0.48 } },
      { id: "ancho", ref: "zarautz-ancho", roi: { x0: 0.0, y0: 0.35, x1: 1.0, y1: 0.48 } },
      { id: "surf", ref: "zarautz-surf", roi: { x0: 0.0, y0: 0.17, x1: 1.0, y1: 0.42 } },
    ],
  },
  getaria: {
    // Malkorbe: bahía abrigada al E. Con mar del NW apenas hay espuma dentro;
    // la de la orilla no se mide (regla de la orilla). Sin etiquetas, no
    // calibra: es lo esperable, no un fallo.
    tipo: "hls", url: DIPU("GIP_getaria_169"), boyas: BOYA_GIPUZKOA,
    encuadres: [{ id: "malkorbe", ref: "getaria-malkorbe", roi: { x0: 0.02, y0: 0.45, x1: 0.45, y1: 0.66 } }],
  },
  zumaia: {
    tipo: "hls", url: DIPU("GIP_zumaia2"), boyas: BOYA_GIPUZKOA,
    encuadres: [
      { id: "a", ref: "zumaia-a", roi: { x0: 0.0, y0: 0.4, x1: 1.0, y1: 0.7 } },
      // Al pie del flysch: sin las lajas (x > 0,75) ni la playa (y > 0,75).
      { id: "c", ref: "zumaia-c", roi: { x0: 0.0, y0: 0.48, x1: 0.75, y1: 0.72 } },
    ],
  },
  deba: {
    tipo: "hls", url: DIPU("GIP_deba_169"), boyas: BOYA_GIPUZKOA,
    encuadres: [
      // ROI recortado: ni la orilla (y > 0,55) ni las rocas de la derecha.
      { id: "principal", ref: "deba", roi: { x0: 0.0, y0: 0.4, x1: 0.65, y1: 0.53 } },
      { id: "rompiente", ref: "deba-rompiente", roi: { x0: 0.0, y0: 0.43, x1: 0.8, y1: 0.57 } },
    ],
  },
  mutriku: {
    tipo: "hls", url: DIPU("GIP_mutrikukaia_169"), boyas: BOYA_GIPUZKOA,
    encuadres: [
      { id: "principal", ref: "mutriku", roi: { x0: 0.6, y0: 0.37, x1: 1.0, y1: 0.44 } },
      // (2027-01-01) El paseo del puerto tal como sale ahora: el dique llega
      // hasta x≈0,72 (en la referencia de octubre acababa en 0,55) y el ROI
      // antiguo caería en su muro. Huella del dique, los edificios y el
      // horizonte, sin el suelo del paseo (las sombras con sol lo cambian) ni
      // el mar. ROI: el mar abierto al final del dique.
      {
        id: "paseo", ref: "mutriku-paseo", similitudMinima: 0.93,
        zonaHuella: [{ x0: 0, y0: 0.3, x1: 1, y1: 0.36 }, { x0: 0, y0: 0.36, x1: 0.72, y1: 0.55 }],
        roi: { x0: 0.8, y0: 0.385, x1: 1.0, y1: 0.425 },
      },
    ],
  },
  mundaka: {
    // KOSTASystem (AZTI / Diputación de Bizkaia): mira a la barra de la ría
    // desde encima de la iglesia; se ve la izquierda de Mundaka rompiendo.
    // ROI: la barra, sin las rocas de la punta (x < 0,3) ni la cabecera.
    tipo: "imagen", url: "https://www.kostasystem.com/wp-content/uploads/irudiak/mundaka/camara1_snap.jpeg", boyas: BOYA_BIZKAIA,
    encuadres: [{ id: "principal", ref: "mundaka", roi: { x0: 0.32, y0: 0.42, x1: 1.0, y1: 0.72 } }],
  },
  bakio: {
    // Isurki (Diputación de Bizkaia). Rompiente exterior arriba a la
    // derecha; la playa queda a la izquierda de x≈0,6 (más con bajamar).
    tipo: "imagen", url: "https://pyscada.isurki.com/static/pyscada/sirena/aditu/BakioNAS/last/bakio.1.snap.last.thumb.jpeg", boyas: BOYA_BIZKAIA,
    // Imagen velada: todo el recorte es claro y sin color también sin
    // temporal, así que la regla de «zona llena de espuma» (espuma.mjs,
    // `saturada`) no le vale: la referencia de octubre ya saldría saturada.
    encuadres: [{ id: "principal", ref: "bakio", sinGuardaSaturada: true, roi: { x0: 0.75, y0: 0.22, x1: 1.0, y1: 0.45 } }],
  },
  sopelana: {
    // Detectia/AZTI (imagen fija cada ~15 min). La app enseña el vídeo de
    // IPCamLive (Atxabiribil), que tiene gotas y el acantilado delante; para
    // medir se usa esta, que ve toda la rompiente.
    tipo: "imagen", url: "https://detectia.net/img/webcam-sopelana-azti3.webp", boyas: BOYA_BIZKAIA,
    encuadres: [
      { id: "principal", ref: "sopelana", roi: { x0: 0.12, y0: 0.3, x1: 0.5, y1: 0.44 } },
      // (2027-01-01) Plano más cerrado e inclinado, sin la arena (el de las
      // 15:04 de «Etiquetas de Claude» en CLAUDE.md): la mitad de las fotos
      // desde el 10/12. Huella de la vegetación de abajo; ROI en la
      // rompiente de la derecha, por encima de la vegetación.
      {
        id: "cerrado", ref: "sopelana-cerrado", similitudMinima: 0.9,
        zonaHuella: [{ x0: 0, y0: 0.4, x1: 0.5, y1: 1 }, { x0: 0.5, y0: 0.75, x1: 1, y1: 1 }],
        roi: { x0: 0.5, y0: 0.34, x1: 1.0, y1: 0.6 },
      },
    ],
  },
  berria: {
    // Playa de Berria (Santoña), IPCamLive "webcamberria". Es la playa
    // expuesta al otro lado del Buciero, no la bahía del spot (ver
    // FUENTE_POR_SPOT en functions/_lib/oleaje-camaras.js).
    // Tiene varias posiciones de zoom (1X, 14X...) que cambian cada ~1 min
    // y su huella apenas las distingue (todas son franjas horizontales de
    // mar, arena y duna): se mide solo con la zona DINÁMICA de espuma.mjs.
    tipo: "ipcamlive", alias: "webcamberria", boyas: BOYA_BIZKAIA, dinamico: true,
    encuadres: [],
  },
  castrourdiales: {
    // Ostende (webcamsencantabria / tendsys, la de reserva de la app: la de
    // cantabria.es daba 503 el 2026-10-08). Agua de la bahía delante de la
    // orilla, sin las rocas de la derecha.
    tipo: "imagen", url: "https://rswc.tendsys.net/memfs/56b44eac-9cc1-4487-98fc-3991c5a4874d.jpg", boyas: BOYA_BIZKAIA,
    encuadres: [{ id: "principal", ref: "castrourdiales", roi: { x0: 0.35, y0: 0.42, x1: 0.78, y1: 0.5 } }],
  },
};

// ---------------------------------------------------------------------------
// NUEVA ZELANDA (2026-10-11). Decisión expresa de Mikel: medir la ola con
// TODAS las cámaras de NZ (assets/js/camaras-nz.js), como en España, aunque
// los dueños aún no hayan dado permiso (emails en preparación). Reglas:
//   - Interruptor por dueño NZ_ANALISIS_AUTORIZADO (camaras-nz.js): si está
//     en false, la cámara no entra en CAMARAS (no se descarga nada).
//   - Mismo criterio que en España para que una cámara SIRVA (ver arriba): si
//     no ve la rompiente, o bloquea a los robots, va a NO_SIRVEN_NZ con el
//     motivo. No se rodea ningún bloqueo (ni Referer, ni otro User-Agent).
//   - `sinMiniaturaPublica`: sin permiso escrito, el fotograma no se sube al
//     bucket público oleaje-camaras (Napier, por ejemplo, no permite
//     reproducir sus imágenes en otro sitio). Se mide y se guarda la cifra,
//     no la imagen. La rutina de etiquetado mira el fotograma en local.
//   - Sin boyas: Copernicus In Situ GLO no tiene ninguna boya de oleaje en
//     NZ (index_latest.txt del 2026-10-11: solo perfiladores Argo, boyas a
//     la deriva sin olas y barcos) y las de ECan/BoPRC no tienen licencia
//     verificada (plan-nueva-zelanda). La referencia automática es el
//     oleaje de Open-Meteo (peso 0,5, como el "modelo" de España); las
//     etiquetas mandan.
//   - Luz: cada cámara se mide solo con el sol ≥ 8° en SU sitio
//     (camarasConLuz); en NZ eso cae más o menos entre las 18 y las 06 UTC.
// `camaraApp` = id de la cámara en camaras-nz.js (de ahí sale el dueño).
const CAMARAS_NZ_OLA = {
  "nz-napier": {
    // Napier City Council, cámara 1 de Marine Parade (la de la plataforma
    // "Viewing Platform"). Playa de grava muy pendiente: la ola rompe junto a
    // la orilla, pero la orilla apenas se mueve con la marea (~1,8 m de
    // carrera sobre grava empinada, no los 4 m de Getxo sobre arena), así
    // que la franja de rompiente a la izquierda de la plataforma sirve. La
    // grava es gris oscura: no la confunde con espuma ni con arena.
    camaraApp: "nz-napier-marine-parade", tipo: "imagen",
    url: "https://data.napier.govt.nz/webcam/thumbnail.php?ims=800",
    encuadres: [{ id: "principal", ref: "nz-napier", roi: { x0: 0.0, y0: 0.56, x1: 0.2, y1: 0.66 } }],
  },
  "nz-aramoana": {
    // Port Otago, Taiaroa Head cámara 2 (ojo de pez): el espigón de Aramoana
    // y la boca del puerto de Otago. ROI = el agua de la boca más allá de la
    // punta del espigón (la barra), sin el espigón (x < 0,75) ni la costa
    // del fondo (y < 0,2). El nombre de la foto cambia en cada captura
    // (lleva la hora): se lee de su página pública de webcams.
    camaraApp: "nz-port-otago-aramoana", tipo: "imagen",
    pagina: "https://www.portotago.co.nz/otago-harbour/webcams",
    patron: "/assets/Webcams/TaiaroaHead/Camera-2/TaiaroaHead2-[0-9-]+\\.jpg",
    encuadres: [{ id: "principal", ref: "nz-aramoana", roi: { x0: 0.76, y0: 0.2, x1: 0.97, y1: 0.32 } }],
  },
  "nz-riverton": {
    // SouthLoop, "Aparima Mouth" (imagen fija ~cada 10 min): la boca del
    // Aparima con la barra al fondo. ROI = la barra (donde rompe la ola del
    // mar), sin la arena de la derecha (x > 0,85) ni el agua tranquila del
    // estuario de delante (y > 0,4).
    camaraApp: "nz-southloop-riverton", tipo: "imagen",
    url: "https://weathercam.southloop.net.nz/riverton/rivertonA0.jpg",
    encuadres: [{ id: "principal", ref: "nz-riverton", roi: { x0: 0.4, y0: 0.31, x1: 0.8, y1: 0.4 } }],
  },
};

// Cámaras de camaras-nz.js que NO sirven para medir la ola, con el motivo
// (mirado en un fotograma de día del 2026-10-11/12). Clave = id de la app.
export const NO_SIRVEN_NZ = {
  "nz-tairua-cam-era": "dueño con el análisis en false: los términos de Earth Sciences NZ (niwa.co.nz/about-niwa/terms) prohíben expresamente bots, scrapers y herramientas automáticas sin permiso escrito",
  "nz-pauanui-norte-cam-era": "dueño con el análisis en false: los términos de Earth Sciences NZ prohíben expresamente bots, scrapers y herramientas automáticas sin permiso escrito",
  "nz-corolive-whitianga": "mira Whitianga y Mercury Bay desde un monte a varios km: bahía en calma y lejana, sin rompiente a la vista (fotograma de mediodía del 2026-10-11)",
  "nz-corolive-whangamata": "panorámica desde el interior: el mar es una franja lejana en el horizonte, sin rompiente distinguible (fotograma de mediodía del 2026-10-11)",
  "nz-geonet-whakatane": "cámara de volcán: mar abierto hacia Whakaari a decenas de km, sin costa ni rompiente en el encuadre",
  "nz-geonet-te-kaha": "cámara de volcán: mar abierto hacia Whakaari, sin costa ni rompiente en el encuadre",
  "nz-primo-port-taranaki": "DENEGADO por escrito por Primo (helpdesk, 2026-10-12): ni análisis automático, ni embebido, ni URLs directas de imagen; solo enlace a su página de webcams (dueño con el análisis en false). Además BLOQUEA a los robots: fuera de su red sus fotos redirigen a /camera-access-info/. No se pide nunca su imagen",
  // Repaso de día del 2026-10-12: añadidas solo como ENLACE. No se analizan
  // sin permiso escrito del dueño (peticiones en permisos/registro.json de
  // comun); para medirlas haría falta además su referencia y su ROI.
  "nz-hauraki-whangamata-beach": "solo ENLACE sin permiso escrito de Destination Hauraki Coromandel (petición en cola); no se analiza",
  "nz-raglan-bar": "solo ENLACE: directo de YouTube del Raglan Sport Fishing Club, sin permiso escrito; no se analiza",
  "nz-castlepoint-lighthouse": "directo de YouTube, solo enlace desde el 2026-12-17 (cookies de YouTube; había permiso escrito del 2026-11-07 para embeber), nunca analizado (condiciones de YouTube); además no ve rompiente (fotograma del 2026-10-12)",
  "nz-gw-beacon-hill": "solo ENLACE sin permiso escrito de Greater Wellington (petición en cola); no se analiza",
  "nz-nelson-harbour": "solo ENLACE sin permiso escrito de Nelson City Council; además puerto en calma, sin rompiente",
  "nz-southloop-ocean-beach": "solo ENLACE (repaso del 2026-10-12): sin referencia ni ROI; costa rocosa sin rompiente libre",
  "nz-southloop-oban": "solo ENLACE (repaso del 2026-10-12): bahía en calma con el muelle, sin rompiente",
  "nz-sails-ashore": "análisis permitido por escrito (2026-11-07), pero la bahía queda lejos y en calma, sin rompiente: no da ola",
  "nz-motella-gisborne": "directo de YouTube: solo ENLACE y nunca analizado (condiciones de YouTube)",
  // 2026-11-08: del directorio de Windy, solo ENLACE (sin permiso para cargar su imagen).
  "nz-windy-russell": "solo ENLACE a windy.com (sin permiso para analizar)",
  "nz-windy-mauao": "solo ENLACE a windy.com (sin permiso para analizar)",
  "nz-windy-howick": "solo ENLACE a windy.com (sin permiso para analizar)",
  "nz-windy-waikawa": "solo ENLACE a windy.com (sin permiso para analizar)",
  "nz-windy-taylors-mistake": "solo ENLACE a windy.com (sin permiso para analizar)",
  "nz-windy-westport": "solo ENLACE a windy.com (sin permiso para analizar)",
  "nz-bowentown-bar": "solo ENLACE a la página de Waihi Beach Coastguard (sin permiso para analizar)",
  // 2026-12-01: del buscador (Issue #679).
  "nz-windy-muriwai": "solo el reproductor de Windy (sin permiso para analizar)",
  "nz-livenzcams-caroline-bay": "directo de YouTube: solo ENLACE y nunca analizado (condiciones de YouTube)",
  "nz-oamaru-sumpter-wharf": "directo de YouTube: solo ENLACE y nunca analizado (condiciones de YouTube); además apunta a la colonia del muelle, sin rompiente",
  // DESCARTADAS en el repaso de día del 2026-10-12 (07:30-07:50 NZDT): no
  // están en camaras-nz.js (clave nz-descartada-<id>). No se rodea ningún
  // bloqueo; si cambian, se revisan otra vez.
  "nz-descartada-coromandel-harbour": "DESCARTADA (no está en camaras-nz.js): Select Solutions para thecoromandel.nz; los fotogramas de día (07:41 y 07:53 NZDT) solo muestran cielo gris y una loma, sin mar a la vista (¿niebla? revisar otro día)",
  "nz-descartada-manu-bay": "DESCARTADA (no está en camaras-nz.js): Raglan Sport Fishing Club; directo activo pero los fotogramas de día (07:41 y 07:51 NZDT) son blancos (niebla o lente), sin poder confirmar el mar ni el sitio (revisar otro día)",
  "nz-descartada-plimmerton": "DESCARTADA (no está en camaras-nz.js): YouTube de PredictWind; la miniatura del directo es de 30/09/2021 y YouTube devolvió su reto anti-bots: no se pudo comprobar que emita hoy (no se rodea)",
  "nz-descartada-kaikoura-cubby-house": "DESCARTADA (no está en camaras-nz.js): Cubby House Stay / Immerse; de día se ve campo y el mar es una franja lejana, sin estado del agua legible",
  "nz-descartada-waikanae-slsc": "DESCARTADA (no está en camaras-nz.js): Waikanae SLSC (ipcamlive); stream no disponible también de día (streamavailable 0 a las 07:45 NZDT)",
  "nz-descartada-coastguard-whakatane": "DESCARTADA (no está en camaras-nz.js): su stream de Angelcam responde 401 fuera de su web (no se rodea) y su página prohíbe el uso comercial de la imagen sin permiso escrito",
  "nz-descartada-picton-harbour-view": "DESCARTADA (no está en camaras-nz.js): Harbour View Motel; reproductor JS de rtsp.me sin imagen comprobable desde la nube",
};

// Las de NZ cuyo dueño tiene el interruptor en false (no se analizan).
export const NZ_FUERA_POR_DUENO = Object.fromEntries(
  Object.entries(CAMARAS_NZ_OLA)
    .map(([id, c]) => [id, CAMARAS_NZ_APP.find((a) => a.id === c.camaraApp)])
    .filter(([, app]) => !app || NZ_ANALISIS_AUTORIZADO[app.condiciones] !== true)
    .map(([id, app]) => [id, app ? app.condiciones : "sin cámara en camaras-nz.js"])
);

export const CAMARAS = {
  ...Object.fromEntries(Object.entries(CAMARAS_ES).map(([id, c]) => [id, { region: "es", ...c }])),
  ...Object.fromEntries(
    Object.entries(CAMARAS_NZ_OLA)
      .filter(([id]) => !NZ_FUERA_POR_DUENO[id])
      .map(([id, c]) => [id, { region: "nz", sinMiniaturaPublica: true, boyas: [], ...c }])
  ),
};

// Cámaras que se pueden medir ahora: sol ≥ ELEVACION_MINIMA en su sitio.
export function camarasConLuz(ahoraMs = Date.now(), forzar = false) {
  return Object.keys(CAMARAS).filter((id) => forzar || elevacionSolar(ahoraMs, CAMARAS_OLEAJE[id].lat, CAMARAS_OLEAJE[id].lon) >= ELEVACION_MINIMA);
}

// Las que la app tiene y NO sirven para medir la ola, con el motivo (mirado
// en el fotograma del 2026-10-08). Si cambian de encuadre, se revisan.
export const NO_SIRVEN = {
  lekeitio: "mira al puerto deportivo y a Isuntza desde el pueblo: la rompiente queda lejos, pequeña y detrás de barcos",
  getxo: "Ereaga dentro del Abra: solo rompe en la orilla (shorebreak) y la orilla se mueve ~4 m de marea; no hay zona de agua donde rompa",
  pasaia: "mira la bocana desde dentro: el agua de fuera no es la del spot (interior del puerto) y la espuma es contra las rocas",
  acoruna: "dique de Oza/San Diego: la espuma es la de las olas contra la escollera, no rompiente libre",
  baiona: "ría en calma, sin zona de rompiente a la vista",
  camarinas: "interior de la ría, sin zona de rompiente",
  cangas: "puerto y ría, reflejo del sol",
  cies: "playa de Rodas (lado de dentro de la isla), sin rompiente",
  corrubedo: "el mar es una franja lejana detrás de los pinos",
  ribadeo: "ría del Eo bajo el puente, sin rompiente",
  ons: "puerto de Ons, con calima; sin rompiente",
  portosin: "ría abierta, sin zona de rompiente cerca",
  santona: "la imagen fija de cantabria.es daba 503 (la que sirve es la de Berria, `berria`)",
  laredo: "cantabria.es 503 y la de reserva (tendsys) da una imagen gris sin señal",
  suances: "cantabria.es 503 el 2026-10-08: sin evaluar",
  comillas: "cantabria.es 503 el 2026-10-08: sin evaluar",
  sanvicente: "cantabria.es 503 el 2026-10-08: sin evaluar",
  mediterraneo: "las 27 de la Comunitat Valenciana, Águilas y SOCIB: mar casi siempre plano y la ola rompe en la misma orilla (no hay ROI posible sin tocarla); además las de la Comunitat son miniaturas pequeñas",
};

// Comprobación de coherencia: toda cámara medida existe en CAMARAS_OLEAJE.
for (const id of Object.keys(CAMARAS)) {
  if (!CAMARAS_OLEAJE[id]) throw new Error(`Cámara ${id} sin metadatos en functions/_lib/oleaje-camaras.js`);
}
