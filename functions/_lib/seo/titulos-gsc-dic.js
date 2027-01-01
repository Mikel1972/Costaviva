// functions/_lib/seo/titulos-gsc-dic.js
//
// Título y descripción según lo buscado en 28 páginas de España y Portugal
// (es/en/pt) que Google ya enseña en posición <= 15 con impresiones y 0
// clics (2026-12-24, aprobado por Mikel). Elegidas de
// datos-robots/seo/gsc-consultas.json con las tres últimas semanas completas
// (23/11, 30/11 y 7/12, que no llegan al tope de 2.000 filas) y el bloque de
// 28 días, quitando las que mide otra medida de título o descripción en curso
// (seo-20-paginas hasta el 2027-01-02, titulos-a-un-paso-9dic) y todo lo de
// Nueva Zelanda y EE. UU.
//
// Reglas (las comprueba test/titulos-gsc-dic.test.js):
// - título de 60 caracteres o menos (sin « | Costaviva»), para que Google no
//   lo corte, que empieza por lo que se busca (`busqueda`: «mareas plentzia»,
//   «lenguado donde se pesca», «uni knot»...);
// - descripción de 155 o menos que responde a esa búsqueda con lo que la
//   página enseña (nunca horas ni valores: Google la guarda días);
// - títulos y descripciones distintos entre sí.
// H1 sin cambios. Medida `titulos-gsc-dic` en datos-robots/seo/medidas.json.
//
// Se enciende sola el DESDE (fecha UTC), como titulos-a-un-paso.js.

export const DESDE = "2026-12-24";
export const TITULO_MAX_GSC = 60;
export const DESCRIPCION_MAX_GSC = 155;

// Ruta pública (con /en o /pt) -> { busqueda, titulo, descripcion }.
export const TITULOS_GSC_DIC = {
  // --- Mareas de España (functions/mareas/[slug].js) ---
  "/mareas/sanvicente": {
    busqueda: "mareas san vicente de la barquera",
    titulo: "Mareas San Vicente de la Barquera hoy: pleamar y bajamar",
    descripcion: "A qué hora es la pleamar y la bajamar hoy y mañana en San Vicente de la Barquera, con coeficiente, oleaje, viento y agua. Gratis y sin cuenta.",
  },
  "/mareas/guardamardelsegura": {
    busqueda: "marea guardamar del segura",
    titulo: "Marea Guardamar del Segura hoy: pleamar y bajamar",
    descripcion: "Marea de hoy y mañana en Guardamar del Segura: horas de pleamar y bajamar, coeficiente, oleaje, viento y temperatura del agua. Gratis y sin cuenta.",
  },
  "/mareas/cangas": {
    busqueda: "mareas cangas",
    titulo: "Mareas Cangas hoy y mañana: tabla de pleamar y bajamar",
    descripcion: "Tabla de mareas de Cangas para hoy y mañana: todas las pleamares y bajamares, el coeficiente, el oleaje, el viento y el agua. Gratis y sin cuenta.",
  },
  "/mareas/santona": {
    busqueda: "mareas santoña",
    titulo: "Mareas Santoña y Noja hoy: tabla de pleamar y bajamar",
    descripcion: "Tabla de mareas de Santoña y Noja: bajamar y pleamar de hoy y mañana, coeficiente, oleaje, viento y temperatura del agua. Gratis y sin cuenta.",
  },
  "/mareas/denia": {
    busqueda: "mareas dénia",
    titulo: "Mareas Dénia hoy: tabla de pleamar y bajamar",
    descripcion: "Tabla de mareas de Dénia: a qué hora es la pleamar y la bajamar hoy y mañana, con coeficiente, oleaje, viento y agua. Gratis y sin cuenta.",
  },
  "/mareas/zarautz": {
    busqueda: "mareas zarautz",
    titulo: "Mareas Zarautz hoy: marea alta y baja, pleamar y bajamar",
    descripcion: "Marea alta y marea baja en Zarautz hoy y mañana: horas de pleamar y bajamar, coeficiente, oleaje, viento y agua. Gratis y sin cuenta.",
  },
  "/mareas/plentzia": {
    busqueda: "mareas plentzia",
    titulo: "Mareas Plentzia hoy: tabla de pleamar y bajamar",
    descripcion: "Tabla de mareas de Plentzia: pleamar y bajamar de hoy y mañana, coeficiente, oleaje, viento y temperatura del agua. Gratis y sin cuenta.",
  },
  // --- Marés de Portugal (pt) ---
  "/pt/mareas/lagos": {
    busqueda: "tábua de marés lagos",
    titulo: "Tábua de marés Lagos hoje: preia-mar e baixa-mar",
    descripcion: "Tábua de marés de Lagos para hoje e amanhã: todas as preia-mares e baixa-mares, coeficiente, ondulação, vento e água. Grátis e sem conta.",
  },
  "/pt/mareas/figueiradafoz": {
    busqueda: "marés figueira da foz",
    titulo: "Marés Figueira da Foz hoje: baixa-mar e preia-mar",
    descripcion: "A que horas é a baixa-mar e a maré cheia hoje e amanhã na Figueira da Foz, com coeficiente, ondulação, vento e água. Grátis e sem conta.",
  },
  // --- Spots ---
  "/pt/spots/peniche": {
    busqueda: "pesca peniche",
    titulo: "Pesca em Peniche: marés de hoje, espécies e pesca apeada",
    descripcion: "Pesca em Peniche, de terra (apeada) ou embarcada: marés de hoje, melhor hora para pescar, espécies da época com o tamanho mínimo, ondulação e vento.",
  },
  "/en/spots/lagos": {
    busqueda: "fishing lagos portugal",
    titulo: "Fishing Lagos, Portugal: fish species, tides and best time",
    descripcion: "Fishing in Lagos, Portugal: which fish are in season with their minimum size, today's tides, the best time to fish today, swell and wind.",
  },
  "/spots/corralejo": {
    busqueda: "corralejo",
    titulo: "Corralejo: mareas y pesca hoy, qué se pesca y mejor hora",
    descripcion: "Pesca en Corralejo (Fuerteventura): mareas de hoy, la mejor hora para pescar, especies de temporada con su talla mínima, oleaje y viento.",
  },
  "/en/spots/region/canarias": {
    busqueda: "canary islands fishing",
    titulo: "Canary Islands fishing: spots, fish species and season",
    descripcion: "Fishing in the Canary Islands: shore and boat spots, which fish are in season each month, minimum sizes and today's conditions at every spot.",
  },
  // --- Especies ---
  "/especies/lenguado": {
    busqueda: "lenguado donde se pesca",
    titulo: "Lenguado: dónde se pesca, temporada, cebos y talla mínima",
    descripcion: "Dónde se pesca el lenguado (Solea spp.): desde costa en playas de arena fina y desde embarcación. Temporada por zonas, cebos y talla mínima desde 20 cm.",
  },
  "/en/species/herrera": {
    busqueda: "sand steenbras",
    titulo: "Sand steenbras (herrera): where and when to catch it",
    descripcion: "Sand steenbras (Lithognathus mormyrus, «herrera» in Spain): a shore fish of shallow sand. Season by area, best baits, spots and the minimum size.",
  },
  "/en/species/bocinegro": {
    busqueda: "bocinegro fish",
    titulo: "Bocinegro fish (red porgy): where and when to catch it",
    descripcion: "Bocinegro or red porgy (Pagrus pagrus): fished from a boat in Spain and Portugal. Season by area, depth, best baits, spots and the minimum size.",
  },
  "/en/species/raspallon": {
    busqueda: "diplodus annularis",
    titulo: "Diplodus annularis (annular seabream): how to catch it",
    descripcion: "Annular seabream (Diplodus annularis, «raspallón» in Spain): caught from shore and boat. Season by area, best baits, spots and the minimum size.",
  },
  "/pt/especies/vieja": {
    busqueda: "sparisoma cretense",
    titulo: "Sparisoma cretense: onde e quando pescar, tamanho mínimo",
    descripcion: "Sparisoma cretense: onde e quando se pesca em Portugal e Espanha, de terra, embarcado ou submarina, época por zonas, iscos e tamanho mínimo.",
  },
  "/pt/especies/bonito-norte": {
    busqueda: "atum voador",
    titulo: "Atum-voador: onde e quando pescar e com que iscos",
    descripcion: "Atum-voador (Thunnus alalunga): peixe de mar aberto que se pesca embarcado. Época por zonas de Portugal e Espanha, iscos, amostras e regras.",
  },
  "/pt/especies/oblada": {
    busqueda: "dobrada peixe",
    titulo: "Dobrada (peixe): onde e quando pescar e com que iscos",
    descripcion: "Dobrada (Oblada melanura): onde e quando se pesca em Portugal e Espanha, de terra ou embarcado. Época por zonas, os melhores iscos e pesqueiros.",
  },
  // --- Aprende ---
  "/aprende/quitavueltas-guia": {
    busqueda: "quitavueltas",
    titulo: "Quitavueltas de pesca: tipos y cuál usar en cada caso",
    descripcion: "Qué es un quitavueltas y cuál usar: barril, rolling, de rodamiento, con mosquetón o triple. Para qué sirve cada uno para que el sedal no se retuerza.",
  },
  "/aprende/nudo-palomar": {
    busqueda: "nudo palomar pesca",
    titulo: "Nudo palomar de pesca: cómo se hace paso a paso",
    descripcion: "Cómo hacer el nudo palomar paso a paso para atar el sedal al anzuelo, al señuelo o al quitavueltas. Fácil, fiable y muy bueno con trenzado.",
  },
  "/aprende/sedal-fluorocarbono": {
    busqueda: "fluorocarbono que es",
    titulo: "Fluorocarbono: qué es y para qué sirve en la pesca",
    descripcion: "Qué es el fluorocarbono: el sedal que menos se ve bajo el agua, se hunde y aguanta el roce de rocas. Por qué va en el bajo de línea y cómo anudarlo.",
  },
  "/en/aprende/senuelo-minnow": {
    busqueda: "what is a minnow",
    titulo: "What is a minnow lure? Types and how to fish it",
    descripcion: "What a minnow is: a hard, fish-shaped lure with a lip that makes it swim and dive. Floating, suspending and sinking minnows, and how to fish them.",
  },
  "/en/aprende/plomo-grapa": {
    busqueda: "grip lead",
    titulo: "Grip lead: what it is and when to use it",
    descripcion: "What a grip lead (wired lead) is: wires that dig into the seabed and hold your bait still in current and swell. Fixed or breakaway, and when to use each.",
  },
  "/en/aprende/sedal-lead-core": {
    busqueda: "lead core fishing line",
    titulo: "Lead core fishing line: what it is and how to use it",
    descripcion: "What lead core line is: braid with a lead core that sinks on its own for trolling. How deep each colour goes and why it needs a long leader.",
  },
  "/en/aprende/nudo-uni": {
    busqueda: "uni knot",
    titulo: "Uni knot: how to tie it step by step, and uni to uni",
    descripcion: "How to tie the uni knot step by step: to hooks and swivels, as a sliding loop, and doubled (uni to uni) to join two lines. Works with braid and nylon.",
  },
  "/en/aprende/pesca-deriva": {
    busqueda: "drift fishing",
    titulo: "Drift fishing: how to drift fish from a boat",
    descripcion: "How drift fishing works: let wind and current carry the boat while the rig works the bottom. The right drift speed, drift socks and reading your line.",
  },
};

// Lo propio de esa ruta si ya toca (hoy >= DESDE), o null.
export function tituloGscDic(rutaPublica, hoy = new Date().toISOString().slice(0, 10)) {
  if (hoy < DESDE) return null;
  return TITULOS_GSC_DIC[rutaPublica] || null;
}
