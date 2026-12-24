// functions/_lib/vacia-el-mar.js — páginas de «Vacía el mar» (2026-12-12):
// una por zona e idioma (decisión de Mikel). Datos puros y la plantilla HTML;
// scripts/vacia-el-mar/generar-paginas.mjs escribe los .html estáticos
// (vacia-el-mar/<zona>.html, en/drain-the-sea/<zona>.html) y el sitemap y la
// redirección de /vacia-el-mar?zona= (functions/vacia-el-mar/index.js) leen
// de aquí. La lógica 3D está en assets/js/vacia-el-mar.js, que lee la zona
// de <main data-zona>; los datos de cada zona, en assets/vacia-el-mar/zonas/.

import { enlacesLegales } from "./enlaces-legales.js";
import { campanaVacia } from "./visitas.js";

const DOMINIO = "https://costaviva.org";
const BEACON_CF = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "d398d313ac4e4524a1b89af3c9ad6fda"}'></script>`;
const EMODNET = `<a href="https://emodnet.ec.europa.eu/en/bathymetry">EMODnet Bathymetry</a>`;

const TEXTOS_ES = {
  rotulo: "NIVEL DEL MAR", deslizador: "Nivel del mar", ayuda: "Arrastra para moverte · pellizca para acercar · gira con dos dedos",
  norte: "Norte arriba", masCerca: "Para ver más detalle, acércate a la costa",
  verTodo: "Ver todo", completa: "⛶ Pantalla completa", salir: "✕ Salir", cargando: "Cargando el relieve…", vaciar: "▶ Vaciar", pausa: "❚❚ Pausa", llenar: "↺ Llenar", compartir: "Compartir",
  sinWebgl: "Tu navegador no puede dibujar en 3D (WebGL 2 no está disponible o está desactivado). Así se ve el relieve con el mar a medio vaciar:",
  copiado: "Enlace copiado. Pégalo donde quieras.", copia: "Copia este enlace:", metros: "metros", error: "No se ha podido cargar el relieve. Prueba a recargar la página.",
  ctaTitulo: "¿Cuándo pescar aquí?", ctaTexto: "Mira la previsión de este spot · 14 días gratis, sin tarjeta",
  ctaBoton: "Ver la previsión gratis", ctaBotonCorto: "Ver la previsión", ctaCorto: "14 días gratis, sin tarjeta", ctaDetalle: "Mar, viento, mareas e índice de pesca de cada spot, hora a hora.", cerrar: "Cerrar",
};
const TEXTOS_EN = {
  rotulo: "SEA LEVEL", deslizador: "Sea level", ayuda: "Drag to move · pinch to zoom · twist with two fingers to rotate",
  norte: "North up", masCerca: "More detail only near the coast",
  verTodo: "Show all", completa: "⛶ Full screen", salir: "✕ Exit", cargando: "Loading the relief…", vaciar: "▶ Drain", pausa: "❚❚ Pause", llenar: "↺ Refill", compartir: "Share",
  sinWebgl: "Your browser can't draw in 3D (WebGL 2 is unavailable or disabled). This is the relief with the sea half drained:",
  copiado: "Link copied. Paste it anywhere.", copia: "Copy this link:", metros: "metres", error: "The relief couldn't be loaded. Try reloading the page.",
  ctaTitulo: "When to fish here?", ctaTexto: "See the forecast for this spot · 14-day free trial, no card",
  ctaBoton: "See the free forecast", ctaBotonCorto: "See the forecast", ctaCorto: "14-day free trial, no card", ctaDetalle: "Sea, wind, tides and a fishing index for every spot, hour by hour.", cerrar: "Close",
};

// Português europeu (2026-12-13, embudo de Portugal; glossário i18n/glosario-pt.json).
const TEXTOS_PT = {
  rotulo: "NÍVEL DO MAR", deslizador: "Nível do mar", ayuda: "Arraste para se mover · afaste os dedos para aproximar · rode com dois dedos",
  norte: "Norte para cima", masCerca: "Para ver mais pormenor, aproxime-se da costa",
  verTodo: "Ver tudo", completa: "⛶ Ecrã inteiro", salir: "✕ Sair", cargando: "A carregar o relevo…", vaciar: "▶ Esvaziar", pausa: "❚❚ Pausa", llenar: "↺ Encher", compartir: "Partilhar",
  sinWebgl: "O seu navegador não consegue desenhar em 3D (o WebGL 2 não está disponível ou está desativado). Assim fica o relevo com o mar meio vazio:",
  copiado: "Ligação copiada. Cole-a onde quiser.", copia: "Copie esta ligação:", metros: "metros", error: "Não foi possível carregar o relevo. Tente recarregar a página.",
  ctaTitulo: "Quando pescar aqui?", ctaTexto: "Veja a previsão deste pesqueiro · 14 dias grátis, sem cartão",
  ctaBoton: "Ver a previsão grátis", ctaBotonCorto: "Ver a previsão", ctaCorto: "14 dias grátis, sem cartão", ctaDetalle: "Mar, vento, marés e índice de pesca de cada pesqueiro, hora a hora.", cerrar: "Fechar",
};

export const PAGINAS_VACIA = [
  {
    zona: "vasco", idioma: "es", locale: "es_ES",
    ruta: "/vacia-el-mar/costa-vasca", archivo: "vacia-el-mar/costa-vasca.html",
    centro: [43.303, -2.204], // Getaria: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Vacía el mar: el fondo de la costa vasca en 3D",
    descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo la costa vasca: el veril de 50 m, la plataforma y el cañón de Capbreton, a más de 2.500 m. Relieve real en 3D.",
    ogTitulo: "Vacía el mar: ¿qué hay bajo la costa vasca?",
    ogDescripcion: "Baja el nivel del mar con el dedo y descubre el veril, la plataforma y el cañón de Capbreton en 3D.",
    og: "/assets/og/vacia-el-mar.jpg", ogAlt: "Relieve 3D de la costa vasca con el mar a medio vaciar",
    marca: "Ir a la app",
    h1: "Vacía <em>el mar</em>",
    entrada: "¿Qué hay bajo la costa vasca? Baja el nivel del mar y mira aparecer el veril de 50&nbsp;m, la plataforma llana y el cañón de Capbreton, que se hunde a más de 2.500&nbsp;m a pocos kilómetros de la playa. Es el relieve real, medido.",
    ariaEscena: "Relieve 3D de la costa vasca",
    ariaLienzo: "Bloque 3D del relieve de la costa vasca, de Bermeo a Capbreton, con el agua al nivel elegido",
    marcas: ["0 m", "−50", "−200", "−1.000"],
    creditosTitulo: "De dónde salen los datos",
    creditos: [
      `Fondo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `De cerca, de Bermeo a Getaria: Ministerio de Agricultura, Pesca y Alimentación (MAPA), <a href="https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/pesca/plataforma-batimetria">Batimetría de la Plataforma Continental</a> (isóbatas 1:50.000), CC BY 4.0.`,
      `De cerca, cabecera del cañón de Capbreton: SHOM, DTM 1/64' (2018), vía ${EMODNET} (levantamientos de alta resolución, HRSM), CC BY 4.0.`,
      `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Foto de la tierra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0; en Francia, IGN BD ORTHO (Licence Ouverte 2.0).`,
      `De Bermeo (Bizkaia) a Capbreton (Landas): rejilla de 300 m de lejos, de 100 m al acercarse y de 25 m de Bermeo a Getaria y en la cabecera del cañón. <strong>Relieve exagerado ×5 en vertical. No sirve para navegar.</strong>`,
    ],
    textos: TEXTOS_ES,
  },
  {
    zona: "hauraki", idioma: "en", locale: "en_NZ",
    ruta: "/en/drain-the-sea/hauraki-gulf", archivo: "en/drain-the-sea/hauraki-gulf.html",
    centro: [-36.842, 174.766], // Auckland: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Drain the Hauraki Gulf: the seafloor in 3D",
    descripcion: "Lower the sea with your finger and see what lies under the Hauraki Gulf: a shallow, flat basin between Auckland and the Coromandel. Real relief in 3D.",
    ogTitulo: "Drain the Hauraki Gulf: what's under the water?",
    ogDescripcion: "Lower the sea level with your finger and uncover the seafloor of the Hauraki Gulf in 3D.",
    og: "/assets/og/drain-the-sea-hauraki-gulf.jpg", ogAlt: "3D relief of the Hauraki Gulf with the sea half drained",
    marca: "Open the app",
    h1: "Drain <em>the Hauraki Gulf</em>",
    entrada: "What's under the Hauraki Gulf? Lower the sea level and watch the seafloor appear: most of the gulf is less than 50&nbsp;m deep, a flat basin between Auckland, Waiheke and the Coromandel. It's the real, measured relief.",
    ariaEscena: "3D relief of the Hauraki Gulf",
    ariaLienzo: "3D block of the Hauraki Gulf relief, from Auckland to the Coromandel, with the water at the chosen level",
    marcas: ["0 m", "−10", "−20", "−40"],
    creditosTitulo: "Where the data comes from",
    creditos: [
      `Seafloor: GEBCO Compilation Group (2026), <a href="https://www.gebco.net/">GEBCO_2026 Grid</a> (public domain, with attribution), smoothed; close to Waiheke, <a href="https://www.linz.govt.nz/">LINZ (Toitū Te Whenua)</a> Waiheke Island Coastal LiDAR (2025-2026), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.`,
      `Land: <a href="https://www.linz.govt.nz/">LINZ (Toitū Te Whenua)</a>, New Zealand LiDAR 1m DEM, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>; where there is no LiDAR, Copernicus DEM GLO-90 © DLR e.V. 2010-2014 and © Airbus 2014-2018, Copernicus programme (EU/ESA).`,
      `Aerial and satellite imagery: <a href="https://www.linz.govt.nz/">LINZ (Toitū Te Whenua)</a>, Auckland 0.25m Rural (2024) and 0.075m Urban (2024-2025) Aerial Photos, Waikato 0.3m Rural Aerial Photos (2023-2024) and New Zealand 10m Satellite Imagery (2025-2026), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.`,
      `Grid of 150 m (GEBCO is coarser offshore). <strong>Vertical relief ×12 under the sea, ×3 on land. Not for navigation.</strong>`,
    ],
    textos: TEXTOS_EN,
  },
  // 2026-12-13 (Mikel: prioridad del robot de reels): zonas nuevas, más
  // ligeras (sin fuentes finas de batimetría; foto fina solo en un puerto).
  {
    zona: "asturias", idioma: "es", locale: "es_ES", fecha: "2026-12-13",
    ruta: "/vacia-el-mar/asturias", archivo: "vacia-el-mar/asturias.html",
    centro: [43.563, -6.146], // Cudillero: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Vacía el mar: el fondo de la costa de Asturias en 3D",
    descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo la costa de Asturias: el veril de 50 m, la plataforma y el cañón de Avilés, a más de 3.200 m. Relieve real en 3D.",
    ogTitulo: "Vacía el mar: ¿qué hay bajo el mar de Asturias?",
    ogDescripcion: "Baja el nivel del mar con el dedo y descubre el veril, la plataforma y el cañón de Avilés en 3D.",
    og: "/assets/og/vacia-el-mar-asturias.jpg", ogAlt: "Relieve 3D de la costa de Asturias y el cañón de Avilés con el mar a medio vaciar",
    marca: "Ir a la app",
    h1: "Vacía <em>el mar</em>",
    entrada: "¿Qué hay bajo el mar de Asturias? Baja el nivel del mar y mira aparecer el veril de 50&nbsp;m, la plataforma y el cañón de Avilés, que se hunde a más de 3.200&nbsp;m frente a Cabo Peñas y acaba en una llanura a más de 4.700&nbsp;m. Es el relieve real, medido.",
    ariaEscena: "Relieve 3D de la costa de Asturias",
    ariaLienzo: "Bloque 3D del relieve de la costa de Asturias, de Cudillero a Gijón, con el agua al nivel elegido",
    marcas: ["0 m", "−50", "−200", "−1.000"],
    creditosTitulo: "De dónde salen los datos",
    creditos: [
      `Fondo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Foto de la tierra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0.`,
      `De Cudillero a Gijón y mar adentro hasta la llanura abisal: rejilla de 300 m de lejos y de 100 m al acercarse. <strong>Relieve exagerado ×4 en vertical. No sirve para navegar.</strong>`,
    ],
    textos: TEXTOS_ES,
  },
  {
    zona: "tenerife", idioma: "es", locale: "es_ES", fecha: "2026-12-13",
    ruta: "/vacia-el-mar/tenerife", archivo: "vacia-el-mar/tenerife.html",
    centro: [28.05, -16.716], // Los Cristianos: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Vacía el mar: Tenerife y su fondo en 3D",
    descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo Tenerife: la isla es una montaña que nace a más de 3.000 m de profundidad. Relieve real en 3D.",
    ogTitulo: "Vacía el mar: ¿qué hay bajo el mar de Tenerife?",
    ogDescripcion: "Baja el nivel del mar con el dedo y descubre la montaña entera de Tenerife, del fondo al Teide, en 3D.",
    og: "/assets/og/vacia-el-mar-tenerife.jpg", ogAlt: "Relieve 3D de Tenerife con el mar a medio vaciar",
    marca: "Ir a la app",
    h1: "Vacía <em>el mar</em>",
    entrada: "¿Qué hay bajo el mar de Tenerife? Baja el nivel del mar y mira la isla entera: una montaña que sube desde más de 2.600&nbsp;m de profundidad, en el canal hacia Gran Canaria, hasta el Teide. Es el relieve real, medido.",
    ariaEscena: "Relieve 3D de Tenerife",
    ariaLienzo: "Bloque 3D del relieve de Tenerife y el fondo que la rodea, con el agua al nivel elegido",
    marcas: ["0 m", "−50", "−200", "−1.000"],
    creditosTitulo: "De dónde salen los datos",
    creditos: [
      `Fondo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Foto de la tierra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0.`,
      `Tenerife entera y el fondo hasta el canal de Gran Canaria: rejilla de 300 m de lejos y de 100 m al acercarse. <strong>Relieve exagerado ×2 en vertical. No sirve para navegar.</strong>`,
    ],
    textos: TEXTOS_ES,
  },
  {
    zona: "rias-baixas", idioma: "es", locale: "es_ES", fecha: "2026-12-13",
    ruta: "/vacia-el-mar/rias-baixas", archivo: "vacia-el-mar/rias-baixas.html",
    centro: [42.24, -8.726], // Vigo: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Vacía el mar: el fondo de las Rías Baixas en 3D",
    descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo las Rías Baixas: las rías, las Cíes, la plataforma y el talud, a más de 2.200 m. Relieve real en 3D.",
    ogTitulo: "Vacía el mar: ¿qué hay bajo las Rías Baixas?",
    ogDescripcion: "Baja el nivel del mar con el dedo y descubre las rías, la plataforma y el talud gallego en 3D.",
    og: "/assets/og/vacia-el-mar-rias-baixas.jpg", ogAlt: "Relieve 3D de las Rías Baixas con el mar a medio vaciar",
    marca: "Ir a la app",
    h1: "Vacía <em>el mar</em>",
    entrada: "¿Qué hay bajo las Rías Baixas? Baja el nivel del mar y mira vaciarse las rías de Vigo, Pontevedra y Arousa, aparecer las Cíes unidas a tierra y, mar adentro, la plataforma y el talud, que cae a más de 2.200&nbsp;m. Es el relieve real, medido.",
    ariaEscena: "Relieve 3D de las Rías Baixas",
    ariaLienzo: "Bloque 3D del relieve de las Rías Baixas, de Baiona a Sanxenxo y mar adentro, con el agua al nivel elegido",
    marcas: ["0 m", "−20", "−100", "−1.000"],
    creditosTitulo: "De dónde salen los datos",
    creditos: [
      `Fondo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Foto de la tierra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0.`,
      `De Baiona a Sanxenxo y mar adentro hasta el talud: rejilla de 300 m de lejos y de 100 m al acercarse. <strong>Relieve exagerado ×5 en vertical. No sirve para navegar.</strong>`,
    ],
    textos: TEXTOS_ES,
  },
  {
    zona: "cantabria", idioma: "es", locale: "es_ES", fecha: "2026-12-13",
    ruta: "/vacia-el-mar/cantabria", archivo: "vacia-el-mar/cantabria.html",
    centro: [43.462, -3.79], // Santander: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Vacía el mar: el fondo de la costa de Cantabria en 3D",
    descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo la costa de Cantabria: la bahía de Santander, la plataforma y los cañones de Santander y Torrelavega, a más de 4.100 m. Relieve real en 3D.",
    ogTitulo: "Vacía el mar: ¿qué hay bajo el mar de Cantabria?",
    ogDescripcion: "Baja el nivel del mar con el dedo y descubre la bahía de Santander, la plataforma y los cañones submarinos de Cantabria en 3D.",
    og: "/assets/og/vacia-el-mar-cantabria.jpg", ogAlt: "Relieve 3D de la costa de Cantabria con el mar a medio vaciar",
    marca: "Ir a la app",
    h1: "Vacía <em>el mar</em>",
    entrada: "¿Qué hay bajo el mar de Cantabria? Baja el nivel del mar y mira vaciarse la bahía de Santander, aparecer el veril de 50&nbsp;m y la plataforma y, mar adentro, el cañón de Santander, que nace a menos de 25&nbsp;km de la ciudad y baja a más de 3.600&nbsp;m, y el de Torrelavega, a más de 4.100&nbsp;m. Es el relieve real, medido.",
    ariaEscena: "Relieve 3D de la costa de Cantabria",
    ariaLienzo: "Bloque 3D del relieve de la costa de Cantabria, de San Vicente de la Barquera a Castro Urdiales, con el agua al nivel elegido",
    marcas: ["0 m", "−50", "−200", "−1.000"],
    creditosTitulo: "De dónde salen los datos",
    creditos: [
      `Fondo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Foto de la tierra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0.`,
      `Nombres de los cañones: Marine Regions (gacetero de GEBCO), CC BY 4.0.`,
      `De San Vicente de la Barquera a Castro Urdiales y mar adentro hasta el fondo del golfo de Bizkaia: rejilla de 300 m de lejos y de 100 m al acercarse. <strong>Relieve exagerado ×4 en vertical. No sirve para navegar.</strong>`,
    ],
    textos: TEXTOS_ES,
  },
  // 2026-12-23 (Mikel): el primer «Vacía el mar» del Mediterráneo.
  {
    zona: "cap-de-creus", idioma: "es", locale: "es_ES", fecha: "2026-12-23",
    ruta: "/vacia-el-mar/cap-de-creus", archivo: "vacia-el-mar/cap-de-creus.html",
    centro: [42.262, 3.176], // Roses (el spot de la zona): la tabla y la bienvenida del alta empiezan aquí
    titulo: "Vacía el mar: el fondo del Cap de Creus en 3D",
    descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo el Cap de Creus: la bahía de Roses, la plataforma y el cañón de Cap de Creus, que pasa de 300 m a 4 km del faro y baja a más de 1.300 m. Relieve real en 3D.",
    ogTitulo: "Vacía el mar: ¿qué hay bajo el mar del Cap de Creus?",
    ogDescripcion: "Baja el nivel del mar con el dedo y descubre la bahía de Roses, la plataforma y el cañón submarino del Cap de Creus en 3D.",
    og: "/assets/og/vacia-el-mar-cap-de-creus.jpg", ogAlt: "Relieve 3D del Cap de Creus con el mar a medio vaciar",
    marca: "Ir a la app",
    h1: "Vacía <em>el mar</em>",
    entrada: "¿Qué hay bajo el mar del Cap de Creus? Baja el nivel del mar y mira vaciarse la bahía de Roses y la de Cadaqués, aparecer el veril de 50&nbsp;m y la plataforma y, junto al cabo, la cabecera del cañón de Cap de Creus, que pasa de 300&nbsp;m de fondo a 4&nbsp;km del faro y baja mar adentro a más de 1.300&nbsp;m. Es el relieve real, medido.",
    ariaEscena: "Relieve 3D del Cap de Creus",
    ariaLienzo: "Bloque 3D del relieve del Cap de Creus, de Llançà a la bahía de Roses y mar adentro hasta el cañón, con el agua al nivel elegido",
    marcas: ["0 m", "−20", "−300", "−1.000"],
    creditosTitulo: "De dónde salen los datos",
    creditos: [
      `Fondo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Foto de la tierra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0; en Francia, IGN BD ORTHO (Licence Ouverte 2.0).`,
      `De Llançà a la bahía de Roses y mar adentro por el cañón: rejilla de 300 m de lejos y de 100 m al acercarse. <strong>Relieve exagerado ×4 en vertical bajo el mar y ×2 en tierra. No sirve para navegar.</strong>`,
    ],
    textos: TEXTOS_ES,
  },
  {
    zona: "kaikoura", idioma: "en", locale: "en_NZ", fecha: "2026-12-14",
    ruta: "/en/drain-the-sea/kaikoura", archivo: "en/drain-the-sea/kaikoura.html",
    centro: [-42.401, 173.681], // Kaikōura: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Drain the sea off Kaikōura: the canyon in 3D",
    descripcion: "Lower the sea with your finger and see the Kaikōura Canyon: past 1,000 m deep less than 5 km off the coast, and over 2,200 m further out. Real relief in 3D.",
    ogTitulo: "Drain the sea off Kaikōura: what's under the water?",
    ogDescripcion: "Lower the sea level with your finger and uncover the Kaikōura Canyon in 3D.",
    og: "/assets/og/drain-the-sea-kaikoura.jpg", ogAlt: "3D relief of the Kaikōura coast and canyon with the sea half drained",
    marca: "Open the app",
    h1: "Drain <em>the sea off Kaikōura</em>",
    entrada: "What's under the sea off Kaikōura? Lower the sea level and watch the Kaikōura Canyon appear: the seafloor drops past 1,000&nbsp;m less than 5&nbsp;km off the coast, and the canyon runs out to sea past 2,200&nbsp;m. It's the real, measured relief.",
    ariaEscena: "3D relief of the Kaikōura coast and canyon",
    ariaLienzo: "3D block of the Kaikōura coast and the Kaikōura Canyon, with the water at the chosen level",
    marcas: ["0 m", "−50", "−500", "−1,000"],
    creditosTitulo: "Where the data comes from",
    creditos: [
      `Seafloor: GEBCO Compilation Group (2026), <a href="https://www.gebco.net/">GEBCO_2026 Grid</a> (public domain, with attribution), smoothed.`,
      `Land: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 and © Airbus 2014-2018, Copernicus programme (EU/ESA); around Kaikōura and the peninsula, <a href="https://www.linz.govt.nz/">LINZ (Toitū Te Whenua)</a> New Zealand LiDAR 1m DEM at 25 m, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.`,
      `Aerial and satellite imagery: <a href="https://www.linz.govt.nz/">LINZ (Toitū Te Whenua)</a>, Canterbury 0.25m Rural Aerial Photos (2025) and New Zealand 10m Satellite Imagery (2025-2026), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.`,
      `Grid of 150 m (25 m around Kaikōura; GEBCO is coarser offshore). <strong>Vertical relief ×3 under the sea, ×1.5 on land. Not for navigation.</strong>`,
    ],
    textos: TEXTOS_EN,
  },
  {
    zona: "cook-strait", idioma: "en", locale: "en_NZ", fecha: "2026-12-13",
    ruta: "/en/drain-the-sea/cook-strait", archivo: "en/drain-the-sea/cook-strait.html",
    centro: [-41.286, 174.776], // Wellington: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Drain Cook Strait: the seafloor in 3D",
    descripcion: "Lower the sea with your finger and see what lies under Cook Strait: the narrow channel off Wellington and the Cook Strait Canyon, over 1,600 m deep. Real relief in 3D.",
    ogTitulo: "Drain Cook Strait: what's under the water?",
    ogDescripcion: "Lower the sea level with your finger and uncover Cook Strait and its canyon in 3D.",
    og: "/assets/og/drain-the-sea-cook-strait.jpg", ogAlt: "3D relief of Cook Strait with the sea half drained",
    marca: "Open the app",
    h1: "Drain <em>Cook Strait</em>",
    entrada: "What's under Cook Strait? Lower the sea level and watch the seafloor appear: a channel a few hundred metres deep between the two islands, and the Cook Strait Canyon dropping to over 1,600&nbsp;m on its way to the Hikurangi Trough. It's the real, measured relief.",
    ariaEscena: "3D relief of Cook Strait",
    ariaLienzo: "3D block of the Cook Strait relief, from Picton to Wellington and Cape Palliser, with the water at the chosen level",
    marcas: ["0 m", "−50", "−200", "−1,000"],
    creditosTitulo: "Where the data comes from",
    creditos: [
      `Seafloor: GEBCO Compilation Group (2026), <a href="https://www.gebco.net/">GEBCO_2026 Grid</a> (public domain, with attribution).`,
      `Land: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 and © Airbus 2014-2018, Copernicus programme (EU/ESA).`,
      `Aerial and satellite imagery: <a href="https://www.linz.govt.nz/">LINZ (Toitū Te Whenua)</a>, Wellington 0.075m Urban (2025) and 0.25m Rural (2024-2025) Aerial Photos, Marlborough 0.25m Rural Aerial Photos (2023-2024) and New Zealand 10m Satellite Imagery (2025-2026), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.`,
      `Grid of 150 m (GEBCO is coarser offshore). <strong>Vertical relief ×4 under the sea, ×2 on land. Not for navigation.</strong>`,
    ],
    textos: TEXTOS_EN,
  },
  // 2026-12-13 (embudo de Portugal): o canhão da Nazaré, a primeira em português.
  {
    zona: "nazare", idioma: "pt", locale: "pt_PT", fecha: "2026-12-13",
    ruta: "/pt/esvazia-o-mar/nazare", archivo: "pt/esvazia-o-mar/nazare.html",
    centro: [39.601, -9.071], // Nazaré: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Esvazie o mar: o canhão da Nazaré em 3D",
    descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo da Nazaré: um canhão submarino que começa junto à praia e desce a mais de 4.100 m. Relevo real em 3D.",
    ogTitulo: "Esvazie o mar: o que há debaixo da Nazaré?",
    ogDescripcion: "Baixe o nível do mar com o dedo e descubra o canhão da Nazaré, da praia a mais de 4.100 m de profundidade, em 3D.",
    og: "/assets/og/esvazia-o-mar-nazare.jpg", ogAlt: "Relevo 3D do canhão da Nazaré com o mar meio vazio",
    marca: "Abrir a aplicação",
    h1: "Esvazie <em>o mar</em>",
    entrada: "O que há debaixo do mar da Nazaré? Baixe o nível do mar e veja aparecer o canhão da Nazaré: a menos de 2&nbsp;km da costa já tem mais de 200&nbsp;m de fundo e, mar adentro, desce a mais de 4.100&nbsp;m. É o relevo real, medido.",
    ariaEscena: "Relevo 3D do canhão da Nazaré",
    ariaLienzo: "Bloco 3D do relevo da costa da Nazaré e do seu canhão submarino, de Peniche a São Martinho do Porto e mar adentro, com a água ao nível escolhido",
    marcas: ["0 m", "−50", "−200", "−1.000"],
    creditosTitulo: "De onde vêm os dados",
    creditos: [
      `Fundo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `Terra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 e © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Fotografia da terra: <a href="https://www.dgterritorio.gov.pt/">Direção-Geral do Território (DGT)</a>, Ortofotos 2018, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.`,
      `De Peniche a São Martinho do Porto e mar adentro até à boca do canhão: grelha de 300 m ao longe e de 100 m ao aproximar. <strong>Relevo exagerado ×3 na vertical. Não serve para navegar.</strong>`,
    ],
    textos: TEXTOS_PT,
  },
  // 2026-12-14 (contenido de Portugal): o canhão de Setúbal, ao largo de Sesimbra.
  {
    zona: "setubal", idioma: "pt", locale: "pt_PT", fecha: "2026-12-14",
    ruta: "/pt/esvazia-o-mar/sesimbra", archivo: "pt/esvazia-o-mar/sesimbra.html",
    centro: [38.444, -9.101], // Sesimbra: la tabla y la bienvenida del alta empiezan aquí
    titulo: "Esvazie o mar: o canhão de Setúbal em 3D, ao largo de Sesimbra",
    descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo de Sesimbra e da baía de Setúbal: um canhão submarino que desce a mais de 4.200 m. Relevo real em 3D.",
    ogTitulo: "Esvazie o mar: o que há debaixo do mar de Sesimbra?",
    ogDescripcion: "Baixe o nível do mar com o dedo e descubra o canhão de Setúbal, da baía a mais de 4.200 m de profundidade, em 3D.",
    og: "/assets/og/esvazia-o-mar-sesimbra.jpg", ogAlt: "Relevo 3D do canhão de Setúbal com o mar meio vazio",
    marca: "Abrir a aplicação",
    h1: "Esvazie <em>o mar</em>",
    entrada: "O que há debaixo do mar de Sesimbra? Baixe o nível do mar e veja aparecer o canhão de Setúbal: nasce na baía, a uns 10&nbsp;km da costa de Tróia, passa ao largo de Sesimbra e do Cabo Espichel e desce a mais de 4.200&nbsp;m. É o relevo real, medido.",
    ariaEscena: "Relevo 3D do canhão de Setúbal",
    ariaLienzo: "Bloco 3D do relevo da costa de Sesimbra e Setúbal e do canhão de Setúbal, do Cabo Espichel a Tróia e mar adentro, com a água ao nível escolhido",
    marcas: ["0 m", "−50", "−200", "−1.000"],
    creditosTitulo: "De onde vêm os dados",
    creditos: [
      `Fundo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
      `Terra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 e © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
      `Fotografia da terra: <a href="https://www.dgterritorio.gov.pt/">Direção-Geral do Território (DGT)</a>, Ortofotos 2018, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.`,
      `Do Cabo Espichel a Tróia e mar adentro até ao fim do canhão: grelha de 300 m ao longe e de 100 m ao aproximar. <strong>Relevo exagerado ×3 na vertical. Não serve para navegar.</strong>`,
    ],
    textos: TEXTOS_PT,
  },
];

export const paginaDeZona = (zona) => PAGINAS_VACIA.find((p) => p.zona === zona) || null;

// Llamada al alta de cada página (2026-12-18, embudo de los reels: el de
// Cantabria hizo 8.190 reproducciones y 16 visitas a /empieza). A /empieza
// en su idioma (las inglesas son de NZ: precios en NZD por la campaña
// vacia-nz-…) con utm_source=vacia y la campaña de la zona, la misma que
// cuenta el contador para la visita y el clic (campanaVacia).
export function hrefAlta(p) {
  const q = new URLSearchParams();
  if (p.idioma !== "es") q.set("lang", p.idioma);
  q.set("utm_source", "vacia");
  q.set("utm_campaign", campanaVacia(p.ruta));
  return `/empieza?${q}`;
}

// /vacia-el-mar y /vacia-el-mar?zona=<id>&m=<metros> → la página de la zona
// (301). Una zona que no existe va a la primera; m solo si es un número.
export function destinoVaciaElMar(search) {
  const q = new URLSearchParams(search);
  const p = paginaDeZona(q.get("zona")) || PAGINAS_VACIA[0];
  const m = q.get("m");
  return p.ruta + (/^\d{1,5}$/.test(m || "") ? `?m=${m}` : "");
}

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// version: huella de los ficheros de datos de la zona (generar-paginas.mjs);
// la página la pasa en cada URL de datos para saltarse la caché vieja.
export function htmlVaciaElMar(p, version = "") {
  const T = p.textos;
  const url = DOMINIO + p.ruta;
  return `<!DOCTYPE html>
<html lang="${p.idioma}" data-theme="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${esc(p.titulo)}</title>
<meta name="description" content="${esc(p.descripcion)}" />
<!-- GENERADO por scripts/vacia-el-mar/generar-paginas.mjs desde
     functions/_lib/vacia-el-mar.js: no editar a mano. «Vacía el mar»
     (2026-12-12, prototipo). Sin on*= (CSP con nonce). -->
<meta name="robots" content="index, follow" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="website" />
<meta property="og:locale" content="${p.locale}" />
<meta property="og:site_name" content="Costaviva" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="${esc(p.ogTitulo)}" />
<meta property="og:description" content="${esc(p.ogDescripcion)}" />
<meta property="og:image" content="${DOMINIO}${p.og}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="${esc(p.ogAlt)}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<meta name="theme-color" content="#060C26" />
<link rel="preload" href="/assets/fonts/Atkinson-400-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/Fraunces-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="modulepreload" href="/assets/vendor/three-0.170.0/three.module.min.js">
<link rel="stylesheet" href="/assets/css/tokens.css">
<link rel="stylesheet" href="/assets/css/costaviva.css">
<link rel="stylesheet" href="/assets/css/vacia-el-mar.css">
</head>
<body>
<header class="cab">
  <a class="marca" href="/"><img src="/icon.svg" alt="" width="30" height="30">Costaviva</a>
  <a class="ir" href="/">${esc(p.marca)}</a>
</header>
<div class="cenefa" aria-hidden="true"></div>
<main data-zona="${p.zona}" data-version="${esc(version)}" data-centro="${p.centro.join(",")}" data-campana="${esc(campanaVacia(p.ruta))}">
  <h1>${p.h1}</h1>
  <p class="entrada">${p.entrada}</p>

  <section class="escena" aria-label="${esc(p.ariaEscena)}">
    <canvas id="gl" role="img" aria-label="${esc(p.ariaLienzo)}"></canvas>
    <div id="etiquetas" aria-hidden="true"></div>
    <div class="nivel-cifra" aria-hidden="true"><span class="rotulo">${esc(T.rotulo)}</span><output id="cifra">0 m</output></div>
    <p class="ayuda" id="ayuda">${esc(T.ayuda)}</p>
    <button type="button" id="ver-todo">${esc(T.verTodo)}</button>
    <button type="button" id="completa" aria-pressed="false">${esc(T.completa)}</button>
    <button type="button" id="norte" aria-label="${esc(T.norte)}" title="${esc(T.norte)}"><span aria-hidden="true">▲<b>N</b></span></button>
    <p id="pista" role="status" aria-live="polite" hidden></p>
    <div class="cargando" id="cargando">${esc(T.cargando)}</div>
    <div id="sin-webgl" hidden>
      <p>${esc(T.sinWebgl)}</p>
      <img src="${p.og}" alt="${esc(p.ogAlt)}" width="1200" height="630" loading="lazy">
    </div>
  </section>

  <div class="mandos">
    <label for="nivel">${esc(T.deslizador)}</label>
    <input type="range" id="nivel" min="0" max="1000" step="1" value="0" aria-valuetext="0 ${esc(T.metros)}">
    <div class="marcas" aria-hidden="true">${p.marcas.map((m) => `<span>${m}</span>`).join("")}<span id="marca-fondo"></span></div>
    <div class="botones">
      <button type="button" class="principal" id="vaciar">${esc(T.vaciar)}</button>
      <button type="button" id="llenar">${esc(T.llenar)}</button>
      <button type="button" id="compartir">${esc(T.compartir)}</button>
    </div>
    <p id="aviso" role="status" aria-live="polite"></p>
  </div>

  <section class="cta-alta" id="cta-alta" aria-labelledby="cta-alta-t">
    <h2 id="cta-alta-t"><span aria-hidden="true">🎣 </span>${esc(T.ctaTitulo)}</h2>
    <p class="cta-texto">${esc(T.ctaTexto)}</p>
    <a class="boton-alta" href="${esc(hrefAlta(p))}">${esc(T.ctaBoton)}</a>
    <p class="cta-detalle">${esc(T.ctaDetalle)}</p>
  </section>

  <section class="creditos" aria-labelledby="creditos-t">
    <h2 id="creditos-t">${esc(p.creditosTitulo)}</h2>
${p.creditos.map((c) => `    <p>${c}</p>`).join("\n")}
    <p class="legal">${enlacesLegales(p.idioma)}</p>
  </section>
</main>
<aside class="cta-flota" id="cta-flota" aria-labelledby="cta-flota-t" hidden>
  <p id="cta-flota-t"><strong><span aria-hidden="true">🎣 </span>${esc(T.ctaTitulo)}</strong> <span>${esc(T.ctaCorto)}</span></p>
  <a class="boton-alta" href="${esc(hrefAlta(p))}">${esc(T.ctaBotonCorto)}</a>
  <button type="button" class="cerrar" id="cta-flota-cerrar" aria-label="${esc(T.cerrar)}">✕</button>
</aside>
<script type="application/json" id="textos">${JSON.stringify(T).replace(/</g, "\\u003c")}</script>
<script src="/assets/js/errores-navegador.js"></script>
<script type="module" src="/assets/js/vacia-el-mar.js"></script>
<script type="module" src="/assets/js/vacia-el-mar-cta.js"></script>
${BEACON_CF}
</body>
</html>
`;
}
