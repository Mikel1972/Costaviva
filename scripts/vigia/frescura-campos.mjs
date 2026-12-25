// Vigía de frescura: TODOS los datos que enseña Costaviva, con su edad máxima
// (2026-12-02, Mikel: «tendría que haber un agente que chequee que todos los
// campos que tenemos estén operativos todos los días con datos actuales»).
//
// Origen: la turbidez de la app se quedó congelada en el 12/10 durante 7
// semanas (PostgREST corta en 1000 filas y /prevision solo leía las más
// viejas) mientras turbidez.yml escribía cada día. Nadie lo vio. Por eso aquí
// no basta con que el robot haya escrito: varios campos comparan lo que
// enseña la app con lo que hay en la fuente (`comparar`).
//
// Campo nuevo en la app = una entrada aquí. Un solo sitio. Formato:
//   id                 único, corto
//   nombre             lo que ve la persona
//   lector             de dónde se lee la fecha (ver scripts/vigia/frescura.mjs):
//                        prevision  -> GET /prevision (una vez) + `extraer`
//                        storage    -> HEAD del bucket público fuentes-gratuitas (`ruta`, Last-Modified)
//                        bd         -> GET REST `tabla`?select=`columna`&order=desc&limit=1
//                                      (solo esa columna: nunca datos personales)
//                        endpoint   -> GET `ruta` de costaviva.org + `extraer`
//                        github     -> fecha del último commit que tocó `ruta`
//                        repo       -> fichero del propio repo (`extraer`, sin red)
//   extraer            nombre de la función de scripts/vigia/frescura-logica.mjs (EXTRACTORES)
//   max_horas          edad máxima: cadencia del productor × ~2 + margen
//   vacia_si_workflow  (solo bd) fichero del workflow productor: la tabla puede
//                      estar vacía con razón; entonces la edad es la de su
//                      última ejecución buena lanzada por pg_cron o a mano
//                      (las de `schedule` pueden salir en verde sin hacer nada)
//   comparar           { con: id, max_desfase_horas }: la app no puede ir más
//                      de N horas por detrás de su fuente (la clase de fallo
//                      de la turbidez)
//   workflow_productor quién lo escribe (para diagnosticar)
//   ficheros           ficheros que hay que mirar si sale viejo
//   diagnostico        cómo se arregla, en llano (lo lee la rutina que repara)

export const CAMPOS = [
  // --- /prevision: lo que enseña de verdad la app -------------------------
  {
    id: "prevision_precalculada",
    nombre: "Previsión de los spots (/prevision precalculada)",
    lector: "prevision",
    extraer: "previsionGenerada",
    max_horas: 2,
    workflow_productor: "prevision-precalculada.yml (pg_cron :22 y :52)",
    ficheros: ["scripts/prevision/precalcular.mjs", "functions/prevision.js", "supabase/migrations/20261122080000_programador_prevision_lonjas.sql"],
    diagnostico: "Mirar las últimas ejecuciones de prevision-precalculada.yml. Si no se lanza, el trabajo de pg_cron o la clave github_lanzar_workflows de Vault (guardar-token-programador.yml). Si /prevision no trae la cabecera x-prevision: precalculada, la Function la está calculando en vivo (más de 75 min) y gasta CPU de Cloudflare.",
  },
  {
    id: "viento_met",
    nombre: "Viento de los spots desde MET Norway (fuenteViento)",
    lector: "prevision",
    extraer: "vientoMet",
    max_horas: 2,
    workflow_productor: "prevision-precalculada.yml (paso de la instantánea de MET)",
    ficheros: ["functions/_lib/viento-metno.js", "scripts/fuentes/instantanea-met.mjs", "functions/prevision.js"],
    diagnostico: "Con la instantánea de MET de menos de 6 h la app debe dar fuenteViento \"metno\". Si la instantánea es fresca y la app dice openmeteo, el fallo está en viento-metno.js; si la instantánea es vieja, en el paso de MET de prevision-precalculada.yml.",
  },
  {
    id: "turbidez_app",
    nombre: "Turbidez del agua que enseña la app",
    lector: "prevision",
    extraer: "turbidezApp",
    max_horas: 54,
    comparar: { con: "turbidez_bd", max_desfase_horas: 20 },
    workflow_productor: "turbidez.yml → prevision-precalculada.yml",
    ficheros: ["functions/prevision.js (datosTurbidezPorSpot, clasificarTurbidez)"],
    diagnostico: "Si turbidez_historico tiene días más nuevos que la app, el fallo está en la lectura de /prevision (límite de 1000 filas de PostgREST: caso real del 12/10 al 02/12). Si la tabla también es vieja, ver turbidez_bd.",
  },
  {
    id: "camaras_app",
    nombre: "Estado de las cámaras que enseña la app",
    lector: "prevision",
    extraer: "camarasApp",
    max_horas: 3,
    comparar: { con: "camaras_bd", max_desfase_horas: 2 },
    workflow_productor: "camaras-salud.yml → prevision-precalculada.yml",
    ficheros: ["functions/prevision.js (datosCamarasPorSpot)"],
    diagnostico: "Si camara_estado es fresca y la app no, revisar datosCamarasPorSpot (límite de filas, filtro). Si no, ver camaras_bd.",
  },
  {
    id: "monte_rios_app",
    nombre: "Estaciones de monte de Euskalmet que enseña la app",
    lector: "prevision",
    extraer: "monteRiosApp",
    max_horas: 54,
    comparar: { con: "monte_rios_bd", max_desfase_horas: 2 },
    workflow_productor: "euskalmet-rios.yml → prevision-precalculada.yml",
    ficheros: ["functions/prevision.js (datosMonteRios)"],
    diagnostico: "Si euskalmet_rios es fresca y la app no, revisar datosMonteRios. Si no, ver monte_rios_bd.",
  },
  {
    id: "boyas_app",
    nombre: "Boyas (Puertos del Estado vía Copernicus) en la app",
    lector: "prevision",
    extraer: "boyasApp",
    max_horas: 9,
    workflow_productor: "boyas-copernicus.yml (pg_cron cada 2 h)",
    ficheros: ["scripts/oleaje-camaras/boyas-copernicus.py", "functions/prevision.js (datosBoyasCopernicus)"],
    diagnostico: "La medida más nueva de las boyas. Si boyas_storage es fresco pero esto no, Copernicus no ha publicado (esperar) o el filtro de horas del script. Si boyas_storage es viejo, el workflow no corre.",
  },
  {
    id: "rayos",
    nombre: "Rayos (AEMET, en vivo)",
    lector: "prevision",
    extraer: "rayos",
    max_horas: 3,
    workflow_productor: "ninguno: en vivo desde aemet.es",
    ficheros: ["functions/prevision.js (metaRayos)", "functions/rayos-imagen.js"],
    diagnostico: "AEMET no responde o cambió el formato de /api-eltiempo/rayos/timeline.",
  },
  {
    id: "caudales",
    nombre: "Caudales de los ríos (SAIH, en vivo)",
    lector: "prevision",
    extraer: "caudales",
    max_horas: 6,
    workflow_productor: "ninguno: en vivo desde las confederaciones (SAIH)",
    ficheros: ["functions/prevision.js (datosCaudalTodos y los datosCaudal* de cada cuenca)"],
    diagnostico: "`caudales.errores.<cuenca>` dice qué cuenca falla y por qué; sus ríos salen null. Un río null con su cuenca respondiendo = la estación cambió de nombre o de código en la web (caso del Sella el 2026-12: «Arriondas» pasó a «Arriondas - Sella»): mirar CAUDAL_CANTABRICO_ESTACIONES / la función de esa cuenca. Las cuencas caídas por causas ajenas están en CAUDALES_SIN_SERVICIO (abajo) con fecha de revisión: pasada la fecha, vuelve a rojo.",
  },
  {
    id: "estaciones_aemet",
    nombre: "Estaciones de AEMET (presión y lluvia medidas)",
    lector: "prevision",
    extraer: "estacionesAemet",
    max_horas: 3,
    workflow_productor: "ninguno: en vivo desde AEMET OpenData (la Function lo añade a la precalculada)",
    ficheros: ["functions/prevision.js (estacionesAemetConRespaldo)"],
    diagnostico: "AEMET_API_KEY de Cloudflare caducada o AEMET caído. Sin la clave, el campo no aparece (no comprobable).",
  },

  // --- Robots que escriben en Supabase (solo la columna de fecha) ----------
  {
    id: "turbidez_bd",
    nombre: "Turbidez medida por las cámaras (turbidez_historico)",
    lector: "bd",
    tabla: "turbidez_historico",
    columna: "fecha",
    max_horas: 54,
    workflow_productor: "turbidez.yml (diario 11:00 UTC, schedule)",
    ficheros: ["scripts/turbidez/medir-turbidez.mjs", "functions/registrar-turbidez.js"],
    diagnostico: "Mirar las ejecuciones de turbidez.yml; si no arranca, el schedule de GitHub (trampa 15): lanzarlo a mano o pasarlo a pg_cron.",
  },
  {
    id: "camaras_bd",
    nombre: "Comprobación de las cámaras (camara_estado)",
    lector: "bd",
    tabla: "camara_estado",
    columna: "comprobado_en",
    max_horas: 3,
    workflow_productor: "camaras-salud.yml (pg_cron cada 30 min)",
    ficheros: ["scripts/camaras/comprobar-camaras.mjs", "functions/registrar-estado-camaras.js"],
    diagnostico: "Mirar camaras-salud.yml y el trabajo lanzar-camaras-salud de pg_cron.",
  },
  {
    id: "oleaje_camaras",
    nombre: "Oleaje medido por las cámaras (oleaje_camara_lecturas)",
    lector: "bd",
    tabla: "oleaje_camara_lecturas",
    columna: "fecha",
    max_horas: 14,
    workflow_productor: "espuma-camaras.yml (pg_cron cada 30 min de día en España y en NZ)",
    ficheros: ["scripts/oleaje-camaras/", "functions/prevision.js (datosOleajeCamaras)"],
    diagnostico: "De noche en España no hay lecturas (hueco normal de ~11 h). Más de 14 h: espuma-camaras.yml no corre o falla.",
  },
  {
    id: "monte_rios_bd",
    nombre: "Estaciones de monte de Euskalmet (euskalmet_rios)",
    lector: "bd",
    tabla: "euskalmet_rios",
    columna: "actualizado_en",
    max_horas: 54,
    workflow_productor: "euskalmet-rios.yml (diario 05:30 UTC, schedule)",
    ficheros: ["functions/actualizar-euskalmet-rios.js"],
    diagnostico: "Mirar euskalmet-rios.yml (POST a /actualizar-euskalmet-rios) y la clave de Euskalmet en Cloudflare.",
  },
  {
    id: "presion_bd",
    nombre: "Presión real de los spots (presion_historico, tendencia)",
    lector: "bd",
    tabla: "presion_historico",
    columna: "medido_en",
    max_horas: 3,
    workflow_productor: "presion-historico.yml (cada hora, SOLO schedule de GitHub)",
    ficheros: ["functions/registrar-presion.js", ".github/workflows/presion-historico.yml"],
    diagnostico: "El schedule horario de GitHub sale 1-2 veces al día (trampa 15). Arreglo: lanzarlo con pg_cron (lanzar_workflow_github), migración con el sí de Mikel.",
  },
  {
    id: "coeficiente_marea",
    nombre: "Coeficiente de marea por spot (coeficiente_marea_actual)",
    lector: "bd",
    tabla: "coeficiente_marea_actual",
    columna: "actualizado_en",
    max_horas: 30,
    workflow_productor: "presion-historico.yml (lotes de coeficientes)",
    ficheros: ["functions/registrar-presion.js"],
    diagnostico: "Lo recalcula presion-historico.yml por lotes; si su schedule no sale, se queda viejo.",
  },
  {
    id: "flota_ais",
    nombre: "Flota faenando (AIS, flota_zonas)",
    lector: "bd",
    tabla: "flota_zonas",
    columna: "calculado",
    max_horas: 6,
    // Vacía no es vieja: solo se publican celdas con 3 barcos o más, y con
    // temporal o en fiestas no hay ninguna (21 y 22/12/2026, falsa alarma).
    vacia_si_workflow: "flota-ais.yml",
    workflow_productor: "flota-ais.yml (pg_cron cada 2 h)",
    ficheros: ["scripts/flota/flota-ais.mjs"],
    diagnostico: "Mirar flota-ais.yml y la clave de AISStream. Si la tabla está vacía, cuenta la última escucha buena del workflow.",
  },
  {
    id: "gfw_esfuerzo",
    nombre: "Esfuerzo pesquero de Global Fishing Watch (gfw_esfuerzo)",
    lector: "bd",
    tabla: "gfw_esfuerzo",
    columna: "calculado",
    max_horas: 54,
    workflow_productor: "esfuerzo-gfw.yml (diario 05:37 UTC, schedule)",
    ficheros: ["scripts/gfw/esfuerzo-gfw.mjs"],
    diagnostico: "Mirar esfuerzo-gfw.yml y el token de GFW.",
  },
  {
    id: "lonjas",
    nombre: "Ventas de las lonjas de Galicia (lonja_ventas)",
    lector: "bd",
    tabla: "lonja_ventas",
    columna: "fecha",
    solo_con_clave: true,
    max_horas: 120,
    workflow_productor: "lonjas-galicia.yml (diario 10:17 UTC) y lonjas-historico.yml (pg_cron 02:41)",
    ficheros: ["scripts/lonjas/galicia.mjs"],
    diagnostico: "Sin subastas los fines de semana y festivos: hasta 5 días es normal. Más: mirar lonjas-galicia.yml.",
  },

  // --- Instantáneas en Supabase Storage (Last-Modified) ---------------------
  {
    id: "met_instantanea",
    nombre: "Instantánea de MET Norway (atmosfera/todos.json)",
    lector: "storage",
    ruta: "atmosfera/todos.json",
    max_horas: 3,
    workflow_productor: "prevision-precalculada.yml (paso de MET)",
    ficheros: ["scripts/fuentes/instantanea-met.mjs"],
    diagnostico: "Con más de 6 h /prevision deja de poner encima el viento de esta instantánea; con más de 36 h la atmósfera de varios puntos (viento-campo, presión) se queda sin datos. Mirar prevision-precalculada.yml.",
  },
  {
    id: "met_instantanea_nz",
    nombre: "Instantánea de MET Norway de NZ (atmosfera/nz.json)",
    lector: "storage",
    ruta: "atmosfera/nz.json",
    max_horas: 3,
    workflow_productor: "prevision-precalculada.yml (paso de MET, a la vez que la de España)",
    ficheros: ["scripts/fuentes/instantanea-met.mjs"],
    diagnostico: "Sin ella (o con más de 36 h), /prevision?region=nz y el viento del mapa de NZ se quedan sin atmósfera (desde el 2026-12-05 no hay Open-Meteo sin key). Mirar prevision-precalculada.yml.",
  },
  {
    id: "rachas_ecmwf",
    nombre: "Rachas de ECMWF Open Data (atmosfera/rachas-es.json)",
    lector: "storage",
    ruta: "atmosfera/rachas-es.json",
    max_horas: 26,
    workflow_productor: "fuentes-gratuitas.yml (parte rachas, 09:13 y 21:13 UTC)",
    ficheros: ["scripts/fuentes/descargar-rachas-ecmwf.py", "functions/_lib/rachas-ecmwf.js"],
    diagnostico: "Se sube cada 12 h (si ECMWF publicó una ejecución nueva). Con más de 36 h las rachas de /meteo/forecast y del planificador salen null. Mirar fuentes-gratuitas.yml (parte rachas) y data.ecmwf.int.",
  },
  {
    id: "corrientes_radar_hf",
    nombre: "Corrientes medidas por radar HF (corrientes-radar/indice.json)",
    lector: "storage",
    ruta: "corrientes-radar/indice.json",
    max_horas: 14,
    workflow_productor: "corrientes-radar.yml: lo lanza prevision-precalculada.yml (pg_cron cada 30 min) cuando indice.json tiene 5 h 45 min o más; su schedule de 02:47/08:47/14:47/20:47 UTC queda de respaldo",
    ficheros: ["scripts/fuentes/descargar-radar-hf.py", "assets/js/corrientes-radar.js"],
    diagnostico: "Se sube cada ~6 h. El schedule de GitHub solo salía 1-2 veces al día (huecos de 16-20 h, trampa 15), por eso lo lanza el paso «Radar HF» de prevision-precalculada.yml (scripts/fuentes/lanzar-radar-hf.mjs). Si está viejo: mirar ese paso (permiso actions: write) y las ejecuciones de corrientes-radar.yml; luego la lista del bucket S3 de Copernicus (latest/AAAAMMDD/). Sin él, el planificador no da «corriente medida» y la matriz no guarda corriente_radar (nada se rompe).",
  },
  {
    id: "rachas_ecmwf_nz",
    nombre: "Rachas de ECMWF Open Data de NZ (atmosfera/rachas-nz.json)",
    lector: "storage",
    ruta: "atmosfera/rachas-nz.json",
    max_horas: 26,
    workflow_productor: "fuentes-gratuitas.yml (parte rachas, a la vez que la de España)",
    ficheros: ["scripts/fuentes/descargar-rachas-ecmwf.py", "functions/_lib/rachas-ecmwf.js"],
    diagnostico: "Igual que la de España: con más de 36 h, las rachas de los spots de NZ salen null.",
  },
  {
    id: "mar_copernicus_nz",
    nombre: "Mar de Copernicus GLOBAL de NZ (mar/nz/spots.json)",
    lector: "storage",
    ruta: "mar/nz/spots.json",
    max_horas: 36,
    workflow_productor: "fuentes-gratuitas.yml (parte capas_nz, diario 16:53 UTC)",
    ficheros: ["scripts/fuentes/descargar-ibi.py (--region nz)", "functions/_lib/copernicus-mar.js"],
    diagnostico: "Con más de 36 h los spots de NZ se quedan sin olas, agua ni corriente. Mirar fuentes-gratuitas.yml (capas_nz, cuenta de Copernicus).",
  },
  {
    id: "mar_copernicus",
    nombre: "Mar de Copernicus IBI (mar/spots.json)",
    lector: "storage",
    ruta: "mar/spots.json",
    max_horas: 36,
    workflow_productor: "fuentes-gratuitas.yml (parte mar, diario 04:47 UTC)",
    ficheros: ["scripts/fuentes/descargar-ibi.py", "functions/_lib/instantaneas.js (MAX_EDAD_HORAS = 36)"],
    diagnostico: "Con más de 36 h la app deja de usarla. Mirar fuentes-gratuitas.yml (variable FUENTES_GRATUITAS, cuenta de Copernicus).",
  },
  {
    id: "boyas_storage",
    nombre: "Instantánea de boyas (boyas/copernicus.json)",
    lector: "storage",
    ruta: "boyas/copernicus.json",
    max_horas: 6,
    workflow_productor: "boyas-copernicus.yml (pg_cron cada 2 h)",
    ficheros: ["scripts/oleaje-camaras/boyas-copernicus.py"],
    diagnostico: "Mirar boyas-copernicus.yml y el trabajo lanzar-boyas-copernicus de pg_cron.",
  },
  {
    id: "capa_frentes",
    nombre: "Capa 〰 Frentes y corrientes (capas/frentes.json)",
    lector: "storage",
    ruta: "capas/frentes.json",
    max_horas: 54,
    workflow_productor: "fuentes-gratuitas.yml (parte mar)",
    ficheros: ["scripts/fuentes/descargar-capas.py"],
    diagnostico: "Mirar fuentes-gratuitas.yml (paso de capas).",
  },
  {
    id: "capa_clorofila",
    nombre: "Capa 🌿 Clorofila (capas/clorofila.json)",
    lector: "storage",
    ruta: "capas/clorofila.json",
    max_horas: 54,
    workflow_productor: "fuentes-gratuitas.yml (parte mar)",
    ficheros: ["scripts/fuentes/descargar-capas.py"],
    diagnostico: "Mirar fuentes-gratuitas.yml (paso de capas).",
  },
  {
    id: "capa_temperatura",
    nombre: "Capa 🌡 Temperatura del agua (capas/temperatura-agua.json)",
    lector: "storage",
    ruta: "capas/temperatura-agua.json",
    max_horas: 54,
    workflow_productor: "fuentes-gratuitas.yml (parte mar)",
    ficheros: ["scripts/fuentes/descargar-capas.py"],
    diagnostico: "Mirar fuentes-gratuitas.yml (paso de capas).",
  },
  {
    id: "capas_nz",
    nombre: "Capas del mar de Nueva Zelanda (capas/nz/frentes.json)",
    lector: "storage",
    ruta: "capas/nz/frentes.json",
    max_horas: 54,
    workflow_productor: "fuentes-gratuitas.yml (parte capas_nz, diario 16:53 UTC)",
    ficheros: ["scripts/fuentes/descargar-capas.py --region nz"],
    diagnostico: "Mirar fuentes-gratuitas.yml (job capas_nz).",
  },
  {
    id: "pasado_era5",
    nombre: "Días pasados del diario (ERA5, pasado/indice.json)",
    lector: "storage",
    ruta: "pasado/indice.json",
    max_horas: 54,
    workflow_productor: "fuentes-gratuitas.yml (parte pasado, diario 08:13 UTC)",
    ficheros: ["scripts/fuentes/descargar-era5.py"],
    diagnostico: "Mirar fuentes-gratuitas.yml (job pasado).",
  },
  {
    id: "rios_base",
    nombre: "Lo normal de cada río (series/rios/base.json)",
    lector: "storage",
    ruta: "series/rios/base.json",
    max_horas: 50,
    workflow_productor: "series-spots.yml (pg_cron 01:03 UTC; respaldo 03:37 UTC)",
    ficheros: ["scripts/series/actualizar.mjs", "assets/js/caudal-nivel.js"],
    diagnostico: "Mediana de 30 días del caudal de cada río, la escribe series-spots.yml tras la foto de series/rios/. /prevision la acepta hasta 72 h; más vieja, los ríos solo se clasifican con los niveles oficiales del SAIH (sin «crecido» frente a lo normal). Mirar series-spots.yml (paso de caudales).",
  },

  // --- Endpoints en vivo ----------------------------------------------------
  {
    id: "radar_lluvia",
    nombre: "Radar de lluvia (EUMETNET OPERA, /lluvia/tomas)",
    lector: "endpoint",
    ruta: "/lluvia/tomas",
    extraer: "radarLluvia",
    max_horas: 1,
    workflow_productor: "ninguno: en vivo desde el bucket openradar-24h de EUMETNET (principal s3.r1.cloud.eumetsat.int, respaldo object-store.os-api.cci1.ecmwf.int)",
    ficheros: ["functions/lluvia/tomas.js", "functions/_lib/radar-opera.js"],
    diagnostico: "Sin tomas: ninguno de los dos buckets (BUCKETS de functions/_lib/radar-opera.js) tiene la composición OPERA/COMP de las últimas horas. Mirar el listado a mano (?list-type=2&prefix=AAAA/MM/DD/OPERA/COMP/) y docs/1-ORD-API-overview.md de EUMETNET/openradardata-documentation: el 2026-12-08 EUMETNET cambió de proveedor y el bucket viejo de cloudferro se quedó sin tomas.",
  },
  {
    id: "cielo_metar",
    nombre: "Nubosidad observada (METAR, /cielo)",
    lector: "endpoint",
    ruta: "/cielo?lat=43.36&lon=-2.5",
    extraer: "cielo",
    max_horas: 3,
    workflow_productor: "ninguno: en vivo",
    ficheros: ["functions/cielo.js"],
    diagnostico: "El servicio de METAR no responde o cambió el formato.",
  },
  {
    id: "viento_campo",
    nombre: "Campo de viento del mapa (/viento-campo)",
    lector: "endpoint",
    ruta: "/viento-campo?bbox=43,-3,44,-2",
    extraer: "vientoCampo",
    max_horas: 3,
    workflow_productor: "ninguno: en vivo (instantánea de MET Norway)",
    ficheros: ["functions/viento-campo.js"],
    diagnostico: "Sale de la instantánea de MET Norway (atmosfera/todos.json o nz.json); nunca Open-Meteo.",
  },
  {
    id: "luna",
    nombre: "Luna (/luna)",
    lector: "endpoint",
    ruta: "/luna?lat=43.36&lon=-2.5",
    extraer: "luna",
    max_horas: 1,
    workflow_productor: "ninguno: en vivo (USNO o cálculo propio)",
    ficheros: ["functions/luna.js"],
    diagnostico: "Si no trae la fase, mirar functions/luna.js.",
  },

  // --- Ficheros que los robots dejan en el repo -----------------------------
  {
    id: "comparativa_fuentes",
    nombre: "Comparativa de fuentes contra boyas (COMPARATIVA.md)",
    lector: "github",
    ruta: "datos-robots/fuentes/COMPARATIVA.md",
    max_horas: 54,
    workflow_productor: "fuentes-gratuitas.yml (parte comparativa, diario 06:37 UTC)",
    ficheros: ["scripts/fuentes/comparar-boyas.mjs"],
    diagnostico: "Mirar fuentes-gratuitas.yml (job comparativa).",
  },
  {
    id: "observaciones",
    nombre: "Observaciones abiertas (GBIF/iNaturalist)",
    lector: "github",
    ruta: "datos-robots/observaciones/recuento.json",
    max_horas: 16 * 24,
    workflow_productor: "observaciones.yml (martes 05:41 UTC)",
    ficheros: ["scripts/observaciones/"],
    diagnostico: "Mirar observaciones.yml.",
  },
  {
    id: "mareas_nz",
    nombre: "Mareas de Nueva Zelanda (LINZ, cobertura del año)",
    lector: "repo",
    extraer: "coberturaLinz",
    max_horas: 0,
    workflow_productor: "linz-mareas.yml (a mano, una vez al año)",
    ficheros: ["scripts/fuentes/linz-mareas.mjs", "datos/nz/"],
    diagnostico: "Falta datos/nz/linz-mareas-<año>.json del año que entra en los próximos 60 días: lanzar linz-mareas.yml con ese año (LINZ publica el CSV hacia junio).",
  },
];

// Ríos de cada cuenca de /prevision (caudales). Copia de CUENCAS_CAUDAL de
// functions/prevision.js (no se importa: arrastraría toda la Function);
// test/vigia-frescura.test.js comprueba que coinciden.
export const CUENCAS_CAUDAL = {
  cantabrico: ["sella", "besaya", "pas", "ason", "eo"],
  jucar: ["jucar", "turia", "mijares"],
  segura: ["segura"],
  galicia: ["lagares"],
  catalunya: ["tordera", "muga"],
};

// Cuencas caídas por causas ajenas que no tienen arreglo por nuestra parte:
// el vigía las enseña en el detalle (no las esconde) pero no pone el campo
// en rojo HASTA `revisar` (AAAA-MM-DD, UTC). Pasada esa fecha vuelve a rojo
// para que alguien mire otra vez si hay otra fuente. Nunca sin motivo ni sin
// fecha; si la cuenca vuelve a responder, quitarla de aquí.
export const CAUDALES_SIN_SERVICIO = {
  jucar: {
    desde: "2026-12-02",
    revisar: "2027-01-15",
    motivo: "saih.chj.es contesta «Request Rejected» (cortafuegos) a toda petición automática; no se salta y no hay otra fuente abierta conocida con el dato de hoy",
  },
};

// Claves de /prevision: cada una dice qué campo de arriba vigila su frescura,
// o `null` si no tiene fecha propia (coordenadas, nombres, cálculos sobre los
// datos ya vigilados). test/vigia-frescura.test.js falla si /prevision
// devuelve una clave de primer nivel que no está aquí; el vigía avisa en
// vivo de las claves de spot y de bloque nuevas.
export const CLAVES_PREVISION = {
  generado_en: "prevision_precalculada",
  spots: "prevision_precalculada",
  avisosVecinos: "oleaje_camaras",
  fuentesDatos: null,
  boyas: "boyas_app",
  rayosNacional: "rayos",
  caudales: "caudales",
  turbidez: "turbidez_app",
  camaras: "camaras_app",
  monteRios: "monte_rios_app",
  estacionesAemet: "estaciones_aemet",
};

export const CLAVES_SPOT = {
  slug: null, nombre: null, lat: null, lon: null, zona: null, fuente: null,
  actualizado: "prevision_precalculada",
  marea: "coeficiente_marea",
  presion: "presion_bd",
  fuenteViento: "viento_met",
  avisoViento: "viento_met",
  zonaOleaje: "prevision_precalculada",
  bloques: "prevision_precalculada",
  fuentesDatos: null,
  error: "prevision_precalculada",
  oleajeCamara: "oleaje_camaras",
  camaraReferencia: "oleaje_camaras",
  camaraDe: "oleaje_camaras",
};

export const CLAVES_BLOQUE = {
  hora: null, horaISO: null,
  altura: "prevision_precalculada", alturaMarAbierto: "prevision_precalculada",
  coefAbrigo: null, coefCosta: null, factorPlazo: null,
  // Guarda de calibración (coef-costa.js, 2026-12-19).
  orillaFiable: null, motivoOrilla: null,
  // Techo de la orilla fuera de calibración (coef-costa.js, 2026-12-23).
  orillaTecho: null, coefTecho: null,
  marDeFondo: "prevision_precalculada", periodo: "prevision_precalculada", dirOla: "prevision_precalculada",
  viento: "viento_met", dirViento: "viento_met", fuenteViento: "viento_met",
  tempAgua: "prevision_precalculada",
  precipitacion: "prevision_precalculada", nubosidad: "prevision_precalculada",
  corriente: "prevision_precalculada", dirCorriente: "prevision_precalculada",
  revisadoVecinos: "oleaje_camaras",
  alturaCamara: "oleaje_camaras",
  // Corrección de la altura con las cámaras (functions/_lib/oleaje-camaras.js):
  // alturaModelo es la del modelo antes de corregir (misma frescura que la
  // previsión); fuenteAltura (camara | modelo_corregido_camara |
  // modelo_ajustado_vecina) y factorCamara (cociente cámara/modelo) salen de
  // la última lectura de las cámaras.
  alturaModelo: "prevision_precalculada",
  fuenteAltura: "oleaje_camaras",
  factorCamara: "oleaje_camaras",
};
