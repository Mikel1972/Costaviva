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

const ORIGINALES = [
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

// Espejo de idiomas (2027-01-01, Mikel: «todo lo que hagamos debe estar en
// todos los idiomas»): cada zona también en los otros dos idiomas, con la
// misma dirección final (/vacia-el-mar/<slug>, /en/drain-the-sea/<slug>,
// /pt/esvazia-o-mar/<slug>). Lo común (zona, centro, datos) sale de la página
// original; aquí solo los textos. Van detrás de las originales: paginaDeZona
// (reels) y la redirección de /vacia-el-mar?zona= siguen dando la original.
const LINZ = `<a href="https://www.linz.govt.nz/">LINZ (Toitū Te Whenua)</a>`;
const CC_BY = `<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>`;
const GEBCO = `GEBCO Compilation Group (2026), <a href="https://www.gebco.net/">GEBCO_2026 Grid</a>`;
const DGT = `<a href="https://www.dgterritorio.gov.pt/">Direção-Geral do Território (DGT)</a>`;
const MAPA_PLATAFORMA = `<a href="https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/pesca/plataforma-batimetria">Batimetría de la Plataforma Continental</a>`;
const COPERNICUS = {
  es: `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
  en: `Land: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 and © Airbus 2014-2018, Copernicus programme (EU/ESA).`,
  pt: `Terra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 e © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
};
const FONDO_EMODNET = {
  es: `Fondo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
  en: `Seafloor: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
  pt: `Fundo: ${EMODNET} Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0.`,
};
const PNOA = {
  en: `Land imagery: PNOA courtesy of © Instituto Geográfico Nacional (scne.es), CC BY 4.0.`,
  pt: `Fotografia da terra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0.`,
};
const PNOA_FRANCIA = {
  en: `Land imagery: PNOA courtesy of © Instituto Geográfico Nacional (scne.es), CC BY 4.0; in France, IGN BD ORTHO (Licence Ouverte 2.0).`,
  pt: `Fotografia da terra: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0; em França, IGN BD ORTHO (Licence Ouverte 2.0).`,
};
const ORTOFOTOS = {
  es: `Foto de la tierra: ${DGT}, Ortofotos 2018, ${CC_BY}.`,
  en: `Land imagery: ${DGT}, Orthophotos 2018, ${CC_BY}.`,
};
const MILES = { es: "−1.000", en: "−1,000", pt: "−1.000" };
const COMUN = {
  es: { prefijo: "/vacia-el-mar/", og: "vacia-el-mar-", locale: "es_ES", marca: "Ir a la app", h1: "Vacía <em>el mar</em>", creditosTitulo: "De dónde salen los datos", textos: TEXTOS_ES },
  en: { prefijo: "/en/drain-the-sea/", og: "drain-the-sea-", locale: "en_GB", marca: "Open the app", h1: "Drain <em>the sea</em>", creditosTitulo: "Where the data comes from", textos: TEXTOS_EN },
  pt: { prefijo: "/pt/esvazia-o-mar/", og: "esvazia-o-mar-", locale: "pt_PT", marca: "Abrir a aplicação", h1: "Esvazie <em>o mar</em>", creditosTitulo: "De onde vêm os dados", textos: TEXTOS_PT },
};
// Las zonas de Nueva Zelanda (GEBCO + LINZ): en inglés siguen en en_NZ.
const ZONAS_NZ = ["hauraki", "kaikoura", "cook-strait"];

const ESPEJOS = {
  vasco: {
    en: {
      titulo: "Drain the sea: the Basque coast seafloor in 3D",
      descripcion: "Lower the sea with your finger and see what lies under the Basque coast: the 50 m drop-off, the continental shelf and the Capbreton Canyon, over 2,500 m deep. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under the Basque coast?",
      ogDescripcion: "Lower the sea level with your finger and uncover the drop-off, the shelf and the Capbreton Canyon in 3D.",
      ogAlt: "3D relief of the Basque coast with the sea half drained", ogPie: "What's under the Basque coast? · costaviva.org",
      entrada: "What's under the Basque coast? Lower the sea level and watch the 50&nbsp;m drop-off appear, then the flat continental shelf and the Capbreton Canyon, which plunges past 2,500&nbsp;m just a few kilometres off the beach. It's the real, measured relief.",
      ariaEscena: "3D relief of the Basque coast",
      ariaLienzo: "3D block of the Basque coast relief, from Bermeo to Capbreton, with the water at the chosen level",
      creditos: [
        FONDO_EMODNET.en,
        `Close up, from Bermeo to Getaria: Spanish Ministry of Agriculture, Fisheries and Food (MAPA), ${MAPA_PLATAFORMA} (continental shelf bathymetry, 1:50,000 isobaths), CC BY 4.0.`,
        `Close up, head of the Capbreton Canyon: SHOM, DTM 1/64' (2018), via ${EMODNET} (high-resolution surveys, HRSM), CC BY 4.0.`,
        COPERNICUS.en, PNOA_FRANCIA.en,
        `From Bermeo (Bizkaia) to Capbreton (Landes): 300 m grid from afar, 100 m closer in and 25 m from Bermeo to Getaria and at the head of the canyon. <strong>Relief exaggerated ×5 vertically. Not for navigation.</strong>`,
      ],
    },
    pt: {
      titulo: "Esvazie o mar: o fundo da costa basca em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo da costa basca: a batimétrica dos 50 m, a plataforma e o canhão de Capbreton, a mais de 2.500 m. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar: o que há debaixo da costa basca?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra a plataforma e o canhão de Capbreton em 3D.",
      ogAlt: "Relevo 3D da costa basca com o mar meio vazio", ogPie: "O que há debaixo da costa basca? · costaviva.org",
      entrada: "O que há debaixo da costa basca? Baixe o nível do mar e veja aparecer a batimétrica dos 50&nbsp;m, a plataforma plana e o canhão de Capbreton, que desce a mais de 2.500&nbsp;m a poucos quilómetros da praia. É o relevo real, medido.",
      ariaEscena: "Relevo 3D da costa basca",
      ariaLienzo: "Bloco 3D do relevo da costa basca, de Bermeo a Capbreton, com a água ao nível escolhido",
      creditos: [
        FONDO_EMODNET.pt,
        `De perto, de Bermeo a Getaria: Ministério da Agricultura, Pescas e Alimentação de Espanha (MAPA), ${MAPA_PLATAFORMA} (batimetria da plataforma continental, isóbatas 1:50.000), CC BY 4.0.`,
        `De perto, cabeceira do canhão de Capbreton: SHOM, DTM 1/64' (2018), via ${EMODNET} (levantamentos de alta resolução, HRSM), CC BY 4.0.`,
        COPERNICUS.pt, PNOA_FRANCIA.pt,
        `De Bermeo (Biscaia) a Capbreton (Landes): grelha de 300 m ao longe, de 100 m ao aproximar e de 25 m de Bermeo a Getaria e na cabeceira do canhão. <strong>Relevo exagerado ×5 na vertical. Não serve para navegar.</strong>`,
      ],
    },
  },
  asturias: {
    en: {
      titulo: "Drain the sea: the Asturias coast seafloor in 3D",
      descripcion: "Lower the sea with your finger and see what lies under the coast of Asturias: the 50 m drop-off, the continental shelf and the Avilés Canyon, over 3,200 m deep. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under the sea off Asturias?",
      ogDescripcion: "Lower the sea level with your finger and uncover the drop-off, the shelf and the Avilés Canyon in 3D.",
      ogAlt: "3D relief of the Asturias coast and the Avilés Canyon with the sea half drained", ogPie: "What's under the sea off Asturias? · costaviva.org",
      entrada: "What's under the sea off Asturias? Lower the sea level and watch the 50&nbsp;m drop-off appear, then the shelf and the Avilés Canyon, which plunges past 3,200&nbsp;m off Cabo Peñas and ends on a plain more than 4,700&nbsp;m deep. It's the real, measured relief.",
      ariaEscena: "3D relief of the Asturias coast",
      ariaLienzo: "3D block of the Asturias coast relief, from Cudillero to Gijón, with the water at the chosen level",
      creditos: [FONDO_EMODNET.en, COPERNICUS.en, PNOA.en,
        `From Cudillero to Gijón and out to the abyssal plain: 300 m grid from afar and 100 m closer in. <strong>Relief exaggerated ×4 vertically. Not for navigation.</strong>`],
    },
    pt: {
      titulo: "Esvazie o mar: o fundo da costa das Astúrias em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo da costa das Astúrias: a batimétrica dos 50 m, a plataforma e o canhão de Avilés, a mais de 3.200 m. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar: o que há debaixo do mar das Astúrias?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra a plataforma e o canhão de Avilés em 3D.",
      ogAlt: "Relevo 3D da costa das Astúrias e do canhão de Avilés com o mar meio vazio", ogPie: "O que há debaixo do mar das Astúrias? · costaviva.org",
      entrada: "O que há debaixo do mar das Astúrias? Baixe o nível do mar e veja aparecer a batimétrica dos 50&nbsp;m, a plataforma e o canhão de Avilés, que desce a mais de 3.200&nbsp;m ao largo do Cabo Peñas e acaba numa planície a mais de 4.700&nbsp;m. É o relevo real, medido.",
      ariaEscena: "Relevo 3D da costa das Astúrias",
      ariaLienzo: "Bloco 3D do relevo da costa das Astúrias, de Cudillero a Gijón, com a água ao nível escolhido",
      creditos: [FONDO_EMODNET.pt, COPERNICUS.pt, PNOA.pt,
        `De Cudillero a Gijón e mar adentro até à planície abissal: grelha de 300 m ao longe e de 100 m ao aproximar. <strong>Relevo exagerado ×4 na vertical. Não serve para navegar.</strong>`],
    },
  },
  tenerife: {
    en: {
      titulo: "Drain the sea: Tenerife and its seafloor in 3D",
      descripcion: "Lower the sea with your finger and see what lies under Tenerife: the island is a mountain that starts over 3,000 m deep. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under the sea around Tenerife?",
      ogDescripcion: "Lower the sea level with your finger and uncover the whole mountain of Tenerife, from the seafloor to Mount Teide, in 3D.",
      ogAlt: "3D relief of Tenerife with the sea half drained", ogPie: "What's under the sea around Tenerife? · costaviva.org",
      entrada: "What's under the sea around Tenerife? Lower the sea level and see the whole island: a mountain rising from more than 2,600&nbsp;m deep, in the channel towards Gran Canaria, all the way up to Mount Teide. It's the real, measured relief.",
      ariaEscena: "3D relief of Tenerife",
      ariaLienzo: "3D block of the relief of Tenerife and the seafloor around it, with the water at the chosen level",
      creditos: [FONDO_EMODNET.en, COPERNICUS.en, PNOA.en,
        `All of Tenerife and the seafloor out to the Gran Canaria channel: 300 m grid from afar and 100 m closer in. <strong>Relief exaggerated ×2 vertically. Not for navigation.</strong>`],
    },
    pt: {
      titulo: "Esvazie o mar: Tenerife e o seu fundo em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo de Tenerife: a ilha é uma montanha que nasce a mais de 3.000 m de profundidade. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar: o que há debaixo do mar de Tenerife?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra a montanha inteira de Tenerife, do fundo ao Teide, em 3D.",
      ogAlt: "Relevo 3D de Tenerife com o mar meio vazio", ogPie: "O que há debaixo do mar de Tenerife? · costaviva.org",
      entrada: "O que há debaixo do mar de Tenerife? Baixe o nível do mar e veja a ilha inteira: uma montanha que sobe desde mais de 2.600&nbsp;m de profundidade, no canal para a Gran Canaria, até ao Teide. É o relevo real, medido.",
      ariaEscena: "Relevo 3D de Tenerife",
      ariaLienzo: "Bloco 3D do relevo de Tenerife e do fundo à sua volta, com a água ao nível escolhido",
      creditos: [FONDO_EMODNET.pt, COPERNICUS.pt, PNOA.pt,
        `Tenerife inteira e o fundo até ao canal da Gran Canaria: grelha de 300 m ao longe e de 100 m ao aproximar. <strong>Relevo exagerado ×2 na vertical. Não serve para navegar.</strong>`],
    },
  },
  "rias-baixas": {
    en: {
      titulo: "Drain the sea: the Rías Baixas seafloor in 3D",
      descripcion: "Lower the sea with your finger and see what lies under the Rías Baixas: the rías, the Cíes Islands, the shelf and the continental slope, over 2,200 m deep. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under the Rías Baixas?",
      ogDescripcion: "Lower the sea level with your finger and uncover the rías, the shelf and the Galician slope in 3D.",
      ogAlt: "3D relief of the Rías Baixas with the sea half drained", ogPie: "What's under the Rías Baixas? · costaviva.org",
      entrada: "What's under the Rías Baixas? Lower the sea level and watch the rías of Vigo, Pontevedra and Arousa empty, the Cíes Islands join the mainland and, further out, the shelf and the continental slope, which drops past 2,200&nbsp;m. It's the real, measured relief.",
      ariaEscena: "3D relief of the Rías Baixas",
      ariaLienzo: "3D block of the Rías Baixas relief, from Baiona to Sanxenxo and out to sea, with the water at the chosen level",
      creditos: [FONDO_EMODNET.en, COPERNICUS.en, PNOA.en,
        `From Baiona to Sanxenxo and out to the continental slope: 300 m grid from afar and 100 m closer in. <strong>Relief exaggerated ×5 vertically. Not for navigation.</strong>`],
    },
    pt: {
      titulo: "Esvazie o mar: o fundo das Rías Baixas em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo das Rías Baixas: as rias, as Cíes, a plataforma e o talude, a mais de 2.200 m. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar: o que há debaixo das Rías Baixas?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra as rias, a plataforma e o talude galego em 3D.",
      ogAlt: "Relevo 3D das Rías Baixas com o mar meio vazio", ogPie: "O que há debaixo das Rías Baixas? · costaviva.org",
      entrada: "O que há debaixo das Rías Baixas? Baixe o nível do mar e veja esvaziarem-se as rias de Vigo, Pontevedra e Arousa, as Cíes ficarem ligadas à terra e, mar adentro, a plataforma e o talude, que cai a mais de 2.200&nbsp;m. É o relevo real, medido.",
      ariaEscena: "Relevo 3D das Rías Baixas",
      ariaLienzo: "Bloco 3D do relevo das Rías Baixas, de Baiona a Sanxenxo e mar adentro, com a água ao nível escolhido",
      creditos: [FONDO_EMODNET.pt, COPERNICUS.pt, PNOA.pt,
        `De Baiona a Sanxenxo e mar adentro até ao talude: grelha de 300 m ao longe e de 100 m ao aproximar. <strong>Relevo exagerado ×5 na vertical. Não serve para navegar.</strong>`],
    },
  },
  cantabria: {
    en: {
      titulo: "Drain the sea: the Cantabria coast seafloor in 3D",
      descripcion: "Lower the sea with your finger and see what lies under the coast of Cantabria: Santander Bay, the shelf and the Santander and Torrelavega canyons, over 4,100 m deep. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under the sea off Cantabria?",
      ogDescripcion: "Lower the sea level with your finger and uncover Santander Bay, the shelf and the submarine canyons of Cantabria in 3D.",
      ogAlt: "3D relief of the Cantabria coast with the sea half drained", ogPie: "What's under the sea off Cantabria? · costaviva.org",
      entrada: "What's under the sea off Cantabria? Lower the sea level and watch Santander Bay empty, the 50&nbsp;m drop-off and the shelf appear and, further out, the Santander Canyon, which starts less than 25&nbsp;km from the city and drops past 3,600&nbsp;m, and the Torrelavega Canyon, past 4,100&nbsp;m. It's the real, measured relief.",
      ariaEscena: "3D relief of the Cantabria coast",
      ariaLienzo: "3D block of the Cantabria coast relief, from San Vicente de la Barquera to Castro Urdiales, with the water at the chosen level",
      creditos: [FONDO_EMODNET.en, COPERNICUS.en, PNOA.en,
        `Canyon names: Marine Regions (GEBCO gazetteer), CC BY 4.0.`,
        `From San Vicente de la Barquera to Castro Urdiales and out to the floor of the Bay of Biscay: 300 m grid from afar and 100 m closer in. <strong>Relief exaggerated ×4 vertically. Not for navigation.</strong>`],
    },
    pt: {
      titulo: "Esvazie o mar: o fundo da costa da Cantábria em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo da costa da Cantábria: a baía de Santander, a plataforma e os canhões de Santander e Torrelavega, a mais de 4.100 m. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar: o que há debaixo do mar da Cantábria?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra a baía de Santander, a plataforma e os canhões submarinos da Cantábria em 3D.",
      ogAlt: "Relevo 3D da costa da Cantábria com o mar meio vazio", ogPie: "O que há debaixo do mar da Cantábria? · costaviva.org",
      entrada: "O que há debaixo do mar da Cantábria? Baixe o nível do mar e veja esvaziar-se a baía de Santander, aparecer a batimétrica dos 50&nbsp;m e a plataforma e, mar adentro, o canhão de Santander, que nasce a menos de 25&nbsp;km da cidade e desce a mais de 3.600&nbsp;m, e o de Torrelavega, a mais de 4.100&nbsp;m. É o relevo real, medido.",
      ariaEscena: "Relevo 3D da costa da Cantábria",
      ariaLienzo: "Bloco 3D do relevo da costa da Cantábria, de San Vicente de la Barquera a Castro Urdiales, com a água ao nível escolhido",
      creditos: [FONDO_EMODNET.pt, COPERNICUS.pt, PNOA.pt,
        `Nomes dos canhões: Marine Regions (gazeteiro do GEBCO), CC BY 4.0.`,
        `De San Vicente de la Barquera a Castro Urdiales e mar adentro até ao fundo do golfo da Biscaia: grelha de 300 m ao longe e de 100 m ao aproximar. <strong>Relevo exagerado ×4 na vertical. Não serve para navegar.</strong>`],
    },
  },
  "cap-de-creus": {
    en: {
      titulo: "Drain the sea: the Cap de Creus seafloor in 3D",
      descripcion: "Lower the sea with your finger and see what lies under Cap de Creus: the Bay of Roses, the shelf and the Cap de Creus Canyon, 300 m deep just 4 km from the lighthouse and over 1,300 m further out. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under the sea off Cap de Creus?",
      ogDescripcion: "Lower the sea level with your finger and uncover the Bay of Roses, the shelf and the Cap de Creus submarine canyon in 3D.",
      ogAlt: "3D relief of Cap de Creus with the sea half drained", ogPie: "What's under the sea off Cap de Creus? · costaviva.org",
      entrada: "What's under the sea off Cap de Creus? Lower the sea level and watch the bays of Roses and Cadaqués empty, the 50&nbsp;m drop-off and the shelf appear and, next to the cape, the head of the Cap de Creus Canyon, already 300&nbsp;m deep 4&nbsp;km from the lighthouse and dropping past 1,300&nbsp;m further out. It's the real, measured relief.",
      ariaEscena: "3D relief of Cap de Creus",
      ariaLienzo: "3D block of the Cap de Creus relief, from Llançà to the Bay of Roses and out to the canyon, with the water at the chosen level",
      creditos: [FONDO_EMODNET.en, COPERNICUS.en, PNOA_FRANCIA.en,
        `From Llançà to the Bay of Roses and out along the canyon: 300 m grid from afar and 100 m closer in. <strong>Relief exaggerated ×4 vertically under the sea and ×2 on land. Not for navigation.</strong>`],
    },
    pt: {
      titulo: "Esvazie o mar: o fundo do Cap de Creus em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo do Cap de Creus: a baía de Roses, a plataforma e o canhão do Cap de Creus, com 300 m de fundo a 4 km do farol e mais de 1.300 m mar adentro. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar: o que há debaixo do mar do Cap de Creus?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra a baía de Roses, a plataforma e o canhão submarino do Cap de Creus em 3D.",
      ogAlt: "Relevo 3D do Cap de Creus com o mar meio vazio", ogPie: "O que há debaixo do mar do Cap de Creus? · costaviva.org",
      entrada: "O que há debaixo do mar do Cap de Creus? Baixe o nível do mar e veja esvaziarem-se as baías de Roses e de Cadaqués, aparecer a batimétrica dos 50&nbsp;m e a plataforma e, junto ao cabo, a cabeceira do canhão do Cap de Creus, que já tem 300&nbsp;m de fundo a 4&nbsp;km do farol e desce mar adentro a mais de 1.300&nbsp;m. É o relevo real, medido.",
      ariaEscena: "Relevo 3D do Cap de Creus",
      ariaLienzo: "Bloco 3D do relevo do Cap de Creus, de Llançà à baía de Roses e mar adentro até ao canhão, com a água ao nível escolhido",
      creditos: [FONDO_EMODNET.pt, COPERNICUS.pt, PNOA_FRANCIA.pt,
        `De Llançà à baía de Roses e mar adentro pelo canhão: grelha de 300 m ao longe e de 100 m ao aproximar. <strong>Relevo exagerado ×4 na vertical debaixo do mar e ×2 em terra. Não serve para navegar.</strong>`],
    },
  },
  hauraki: {
    es: {
      titulo: "Vacía el mar: el fondo del golfo de Hauraki en 3D",
      descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo el golfo de Hauraki: una cuenca llana y poco profunda entre Auckland y la península de Coromandel. Relieve real en 3D.",
      ogTitulo: "Vacía el mar: ¿qué hay bajo el golfo de Hauraki?",
      ogDescripcion: "Baja el nivel del mar con el dedo y descubre el fondo del golfo de Hauraki en 3D.",
      ogAlt: "Relieve 3D del golfo de Hauraki con el mar a medio vaciar", ogPie: "¿Qué hay bajo el golfo de Hauraki? · costaviva.org",
      entrada: "¿Qué hay bajo el golfo de Hauraki? Baja el nivel del mar y mira aparecer el fondo: casi todo el golfo tiene menos de 50&nbsp;m, una cuenca llana entre Auckland, Waiheke y la península de Coromandel. Es el relieve real, medido.",
      ariaEscena: "Relieve 3D del golfo de Hauraki",
      ariaLienzo: "Bloque 3D del relieve del golfo de Hauraki, de Auckland a la península de Coromandel, con el agua al nivel elegido",
      creditos: [
        `Fondo: ${GEBCO} (dominio público, con atribución), suavizado; cerca de Waiheke, ${LINZ} Waiheke Island Coastal LiDAR (2025-2026), ${CC_BY}.`,
        `Tierra: ${LINZ}, New Zealand LiDAR 1m DEM, ${CC_BY}; donde no hay LiDAR, Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
        `Fotos aéreas y de satélite: ${LINZ}, Auckland 0.25m Rural (2024) y 0.075m Urban (2024-2025) Aerial Photos, Waikato 0.3m Rural Aerial Photos (2023-2024) y New Zealand 10m Satellite Imagery (2025-2026), ${CC_BY}.`,
        `Rejilla de 150 m (mar adentro, GEBCO es más grueso). <strong>Relieve exagerado ×12 en vertical bajo el mar y ×3 en tierra. No sirve para navegar.</strong>`,
      ],
    },
    pt: {
      titulo: "Esvazie o mar: o fundo do golfo de Hauraki em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo do golfo de Hauraki: uma bacia plana e pouco funda entre Auckland e a península de Coromandel. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar: o que há debaixo do golfo de Hauraki?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra o fundo do golfo de Hauraki em 3D.",
      ogAlt: "Relevo 3D do golfo de Hauraki com o mar meio vazio", ogPie: "O que há debaixo do golfo de Hauraki? · costaviva.org",
      entrada: "O que há debaixo do golfo de Hauraki? Baixe o nível do mar e veja aparecer o fundo: quase todo o golfo tem menos de 50&nbsp;m, uma bacia plana entre Auckland, Waiheke e a península de Coromandel. É o relevo real, medido.",
      ariaEscena: "Relevo 3D do golfo de Hauraki",
      ariaLienzo: "Bloco 3D do relevo do golfo de Hauraki, de Auckland à península de Coromandel, com a água ao nível escolhido",
      creditos: [
        `Fundo: ${GEBCO} (domínio público, com atribuição), suavizado; junto a Waiheke, ${LINZ} Waiheke Island Coastal LiDAR (2025-2026), ${CC_BY}.`,
        `Terra: ${LINZ}, New Zealand LiDAR 1m DEM, ${CC_BY}; onde não há LiDAR, Copernicus DEM GLO-90 © DLR e.V. 2010-2014 e © Airbus 2014-2018, Programa Copernicus (UE/ESA).`,
        `Fotografia aérea e de satélite: ${LINZ}, Auckland 0.25m Rural (2024) e 0.075m Urban (2024-2025) Aerial Photos, Waikato 0.3m Rural Aerial Photos (2023-2024) e New Zealand 10m Satellite Imagery (2025-2026), ${CC_BY}.`,
        `Grelha de 150 m (ao largo, o GEBCO é mais grosseiro). <strong>Relevo exagerado ×12 na vertical debaixo do mar e ×3 em terra. Não serve para navegar.</strong>`,
      ],
    },
  },
  kaikoura: {
    es: {
      titulo: "Vacía el mar frente a Kaikōura: el cañón en 3D",
      descripcion: "Baja el nivel del mar con el dedo y mira el cañón de Kaikōura: pasa de 1.000 m de fondo a menos de 5 km de la costa y de 2.200 m más afuera. Relieve real en 3D.",
      ogTitulo: "Vacía el mar frente a Kaikōura: ¿qué hay bajo el agua?",
      ogDescripcion: "Baja el nivel del mar con el dedo y descubre el cañón de Kaikōura en 3D.",
      ogAlt: "Relieve 3D de la costa y el cañón de Kaikōura con el mar a medio vaciar", ogPie: "¿Qué hay bajo el mar de Kaikōura? · costaviva.org",
      entrada: "¿Qué hay bajo el mar de Kaikōura? Baja el nivel del mar y mira aparecer el cañón de Kaikōura: el fondo pasa de 1.000&nbsp;m a menos de 5&nbsp;km de la costa y el cañón sigue mar adentro a más de 2.200&nbsp;m. Es el relieve real, medido.",
      ariaEscena: "Relieve 3D de la costa y el cañón de Kaikōura",
      ariaLienzo: "Bloque 3D de la costa de Kaikōura y el cañón de Kaikōura, con el agua al nivel elegido",
      creditos: [
        `Fondo: ${GEBCO} (dominio público, con atribución), suavizado.`,
        `Tierra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 y © Airbus 2014-2018, Programa Copernicus (UE/ESA); alrededor de Kaikōura y la península, ${LINZ} New Zealand LiDAR 1m DEM a 25 m, ${CC_BY}.`,
        `Fotos aéreas y de satélite: ${LINZ}, Canterbury 0.25m Rural Aerial Photos (2025) y New Zealand 10m Satellite Imagery (2025-2026), ${CC_BY}.`,
        `Rejilla de 150 m (25 m alrededor de Kaikōura; mar adentro, GEBCO es más grueso). <strong>Relieve exagerado ×3 en vertical bajo el mar y ×1,5 en tierra. No sirve para navegar.</strong>`,
      ],
    },
    pt: {
      titulo: "Esvazie o mar ao largo de Kaikōura: o canhão em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o canhão de Kaikōura: passa dos 1.000 m de fundo a menos de 5 km da costa e dos 2.200 m mais ao largo. Relevo real em 3D.",
      ogTitulo: "Esvazie o mar ao largo de Kaikōura: o que há debaixo de água?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra o canhão de Kaikōura em 3D.",
      ogAlt: "Relevo 3D da costa e do canhão de Kaikōura com o mar meio vazio", ogPie: "O que há debaixo do mar de Kaikōura? · costaviva.org",
      entrada: "O que há debaixo do mar de Kaikōura? Baixe o nível do mar e veja aparecer o canhão de Kaikōura: o fundo passa dos 1.000&nbsp;m a menos de 5&nbsp;km da costa e o canhão continua mar adentro a mais de 2.200&nbsp;m. É o relevo real, medido.",
      ariaEscena: "Relevo 3D da costa e do canhão de Kaikōura",
      ariaLienzo: "Bloco 3D da costa de Kaikōura e do canhão de Kaikōura, com a água ao nível escolhido",
      creditos: [
        `Fundo: ${GEBCO} (domínio público, com atribuição), suavizado.`,
        `Terra: Copernicus DEM GLO-90 © DLR e.V. 2010-2014 e © Airbus 2014-2018, Programa Copernicus (UE/ESA); à volta de Kaikōura e da península, ${LINZ} New Zealand LiDAR 1m DEM a 25 m, ${CC_BY}.`,
        `Fotografia aérea e de satélite: ${LINZ}, Canterbury 0.25m Rural Aerial Photos (2025) e New Zealand 10m Satellite Imagery (2025-2026), ${CC_BY}.`,
        `Grelha de 150 m (25 m à volta de Kaikōura; ao largo, o GEBCO é mais grosseiro). <strong>Relevo exagerado ×3 na vertical debaixo do mar e ×1,5 em terra. Não serve para navegar.</strong>`,
      ],
    },
  },
  "cook-strait": {
    es: {
      titulo: "Vacía el estrecho de Cook: el fondo en 3D",
      descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo el estrecho de Cook: el canal estrecho frente a Wellington y el cañón de Cook, a más de 1.600 m. Relieve real en 3D.",
      ogTitulo: "Vacía el estrecho de Cook: ¿qué hay bajo el agua?",
      ogDescripcion: "Baja el nivel del mar con el dedo y descubre el estrecho de Cook y su cañón en 3D.",
      ogAlt: "Relieve 3D del estrecho de Cook con el mar a medio vaciar", ogPie: "¿Qué hay bajo el estrecho de Cook? · costaviva.org",
      entrada: "¿Qué hay bajo el estrecho de Cook? Baja el nivel del mar y mira aparecer el fondo: un canal de unos cientos de metros entre las dos islas y el cañón de Cook, que baja a más de 1.600&nbsp;m camino de la fosa de Hikurangi. Es el relieve real, medido.",
      ariaEscena: "Relieve 3D del estrecho de Cook",
      ariaLienzo: "Bloque 3D del relieve del estrecho de Cook, de Picton a Wellington y el cabo Palliser, con el agua al nivel elegido",
      creditos: [
        `Fondo: ${GEBCO} (dominio público, con atribución).`,
        COPERNICUS.es,
        `Fotos aéreas y de satélite: ${LINZ}, Wellington 0.075m Urban (2025) y 0.25m Rural (2024-2025) Aerial Photos, Marlborough 0.25m Rural Aerial Photos (2023-2024) y New Zealand 10m Satellite Imagery (2025-2026), ${CC_BY}.`,
        `Rejilla de 150 m (mar adentro, GEBCO es más grueso). <strong>Relieve exagerado ×4 en vertical bajo el mar y ×2 en tierra. No sirve para navegar.</strong>`,
      ],
    },
    pt: {
      titulo: "Esvazie o estreito de Cook: o fundo em 3D",
      descripcion: "Baixe o nível do mar com o dedo e veja o que há debaixo do estreito de Cook: o canal estreito ao largo de Wellington e o canhão de Cook, a mais de 1.600 m. Relevo real em 3D.",
      ogTitulo: "Esvazie o estreito de Cook: o que há debaixo de água?",
      ogDescripcion: "Baixe o nível do mar com o dedo e descubra o estreito de Cook e o seu canhão em 3D.",
      ogAlt: "Relevo 3D do estreito de Cook com o mar meio vazio", ogPie: "O que há debaixo do estreito de Cook? · costaviva.org",
      entrada: "O que há debaixo do estreito de Cook? Baixe o nível do mar e veja aparecer o fundo: um canal com algumas centenas de metros entre as duas ilhas e o canhão de Cook, que desce a mais de 1.600&nbsp;m a caminho da fossa de Hikurangi. É o relevo real, medido.",
      ariaEscena: "Relevo 3D do estreito de Cook",
      ariaLienzo: "Bloco 3D do relevo do estreito de Cook, de Picton a Wellington e ao cabo Palliser, com a água ao nível escolhido",
      creditos: [
        `Fundo: ${GEBCO} (domínio público, com atribuição).`,
        COPERNICUS.pt,
        `Fotografia aérea e de satélite: ${LINZ}, Wellington 0.075m Urban (2025) e 0.25m Rural (2024-2025) Aerial Photos, Marlborough 0.25m Rural Aerial Photos (2023-2024) e New Zealand 10m Satellite Imagery (2025-2026), ${CC_BY}.`,
        `Grelha de 150 m (ao largo, o GEBCO é mais grosseiro). <strong>Relevo exagerado ×4 na vertical debaixo do mar e ×2 em terra. Não serve para navegar.</strong>`,
      ],
    },
  },
  nazare: {
    es: {
      titulo: "Vacía el mar: el cañón de Nazaré en 3D",
      descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo Nazaré: un cañón submarino que empieza junto a la playa y baja a más de 4.100 m. Relieve real en 3D.",
      ogTitulo: "Vacía el mar: ¿qué hay bajo Nazaré?",
      ogDescripcion: "Baja el nivel del mar con el dedo y descubre el cañón de Nazaré, de la playa a más de 4.100 m de profundidad, en 3D.",
      ogAlt: "Relieve 3D del cañón de Nazaré con el mar a medio vaciar", ogPie: "¿Qué hay bajo el mar de Nazaré? · costaviva.org",
      entrada: "¿Qué hay bajo el mar de Nazaré? Baja el nivel del mar y mira aparecer el cañón de Nazaré: a menos de 2&nbsp;km de la costa ya tiene más de 200&nbsp;m de fondo y, mar adentro, baja a más de 4.100&nbsp;m. Es el relieve real, medido.",
      ariaEscena: "Relieve 3D del cañón de Nazaré",
      ariaLienzo: "Bloque 3D del relieve de la costa de Nazaré y su cañón submarino, de Peniche a São Martinho do Porto y mar adentro, con el agua al nivel elegido",
      creditos: [FONDO_EMODNET.es, COPERNICUS.es, ORTOFOTOS.es,
        `De Peniche a São Martinho do Porto y mar adentro hasta la boca del cañón: rejilla de 300 m de lejos y de 100 m al acercarse. <strong>Relieve exagerado ×3 en vertical. No sirve para navegar.</strong>`],
    },
    en: {
      titulo: "Drain the sea: the Nazaré Canyon in 3D",
      descripcion: "Lower the sea with your finger and see what lies under Nazaré: a submarine canyon that starts right by the beach and drops past 4,100 m. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under Nazaré?",
      ogDescripcion: "Lower the sea level with your finger and uncover the Nazaré Canyon, from the beach to over 4,100 m deep, in 3D.",
      ogAlt: "3D relief of the Nazaré Canyon with the sea half drained", ogPie: "What's under the sea off Nazaré? · costaviva.org",
      entrada: "What's under the sea off Nazaré? Lower the sea level and watch the Nazaré Canyon appear: less than 2&nbsp;km off the coast it is already more than 200&nbsp;m deep and, further out, it drops past 4,100&nbsp;m. It's the real, measured relief.",
      ariaEscena: "3D relief of the Nazaré Canyon",
      ariaLienzo: "3D block of the Nazaré coast and its submarine canyon, from Peniche to São Martinho do Porto and out to sea, with the water at the chosen level",
      creditos: [FONDO_EMODNET.en, COPERNICUS.en, ORTOFOTOS.en,
        `From Peniche to São Martinho do Porto and out to the mouth of the canyon: 300 m grid from afar and 100 m closer in. <strong>Relief exaggerated ×3 vertically. Not for navigation.</strong>`],
    },
  },
  setubal: {
    es: {
      titulo: "Vacía el mar: el cañón de Setúbal en 3D, frente a Sesimbra",
      descripcion: "Baja el nivel del mar con el dedo y mira qué hay bajo Sesimbra y la bahía de Setúbal: un cañón submarino que baja a más de 4.200 m. Relieve real en 3D.",
      ogTitulo: "Vacía el mar: ¿qué hay bajo el mar de Sesimbra?",
      ogDescripcion: "Baja el nivel del mar con el dedo y descubre el cañón de Setúbal, de la bahía a más de 4.200 m de profundidad, en 3D.",
      ogAlt: "Relieve 3D del cañón de Setúbal con el mar a medio vaciar", ogPie: "¿Qué hay bajo el mar de Sesimbra? · costaviva.org",
      entrada: "¿Qué hay bajo el mar de Sesimbra? Baja el nivel del mar y mira aparecer el cañón de Setúbal: nace en la bahía, a unos 10&nbsp;km de la costa de Tróia, pasa frente a Sesimbra y el cabo Espichel y baja a más de 4.200&nbsp;m. Es el relieve real, medido.",
      ariaEscena: "Relieve 3D del cañón de Setúbal",
      ariaLienzo: "Bloque 3D del relieve de la costa de Sesimbra y Setúbal y del cañón de Setúbal, del cabo Espichel a Tróia y mar adentro, con el agua al nivel elegido",
      creditos: [FONDO_EMODNET.es, COPERNICUS.es, ORTOFOTOS.es,
        `Del cabo Espichel a Tróia y mar adentro hasta el final del cañón: rejilla de 300 m de lejos y de 100 m al acercarse. <strong>Relieve exagerado ×3 en vertical. No sirve para navegar.</strong>`],
    },
    en: {
      titulo: "Drain the sea: the Setúbal Canyon in 3D, off Sesimbra",
      descripcion: "Lower the sea with your finger and see what lies under Sesimbra and the Bay of Setúbal: a submarine canyon that drops past 4,200 m. Real relief in 3D.",
      ogTitulo: "Drain the sea: what's under the sea off Sesimbra?",
      ogDescripcion: "Lower the sea level with your finger and uncover the Setúbal Canyon, from the bay to over 4,200 m deep, in 3D.",
      ogAlt: "3D relief of the Setúbal Canyon with the sea half drained", ogPie: "What's under the sea off Sesimbra? · costaviva.org",
      entrada: "What's under the sea off Sesimbra? Lower the sea level and watch the Setúbal Canyon appear: it starts in the bay, about 10&nbsp;km off the Tróia coast, runs past Sesimbra and Cape Espichel and drops past 4,200&nbsp;m. It's the real, measured relief.",
      ariaEscena: "3D relief of the Setúbal Canyon",
      ariaLienzo: "3D block of the Sesimbra and Setúbal coast and the Setúbal Canyon, from Cape Espichel to Tróia and out to sea, with the water at the chosen level",
      creditos: [FONDO_EMODNET.en, COPERNICUS.en, ORTOFOTOS.en,
        `From Cape Espichel to Tróia and out to the end of the canyon: 300 m grid from afar and 100 m closer in. <strong>Relief exaggerated ×3 vertically. Not for navigation.</strong>`],
    },
  },
};

// Etiquetas del relieve y texto de compartir en el idioma de la página: los
// JSON de cada zona (assets/vacia-el-mar/zonas/) los llevan en el idioma de la
// página original; vacia-el-mar.js cambia texto y subtexto por estos (T.etiquetas,
// T.compartirTexto). Lo que no está aquí (los pueblos) se queda como está.
const VERIL_50 = { en: "50 m drop-off", pt: "Batimétrica dos 50 m", es: "Veril de 50 m" };
const PLATAFORMA = { en: "Continental shelf", pt: "Plataforma continental", es: "Plataforma continental" };
const ETIQUETAS = {
  vasco: {
    en: { t: "What's under the Basque coast? Drain it with your finger:", e: { "Veril de 50 m": VERIL_50.en, "zona de pesca": "fishing ground", "Plataforma continental": PLATAFORMA.en, "llana, entre −100 y −150 m": "flat, between −100 and −150 m", "Cañón de Capbreton": "Capbreton Canyon", "−200 m a 4 km de la playa": "−200 m just 4 km off the beach", "Talud continental": "Continental slope", "cae más de 1.000 m en 7 km": "drops over 1,000 m in 7 km", "más de 2.500 m de profundidad": "over 2,500 m deep" } },
    pt: { t: "O que há debaixo da costa basca? Esvazie o mar com o dedo:", e: { "Veril de 50 m": VERIL_50.pt, "zona de pesca": "zona de pesca", "llana, entre −100 y −150 m": "plana, entre −100 e −150 m", "Cañón de Capbreton": "Canhão de Capbreton", "−200 m a 4 km de la playa": "−200 m a 4 km da praia", "Talud continental": "Talude continental", "cae más de 1.000 m en 7 km": "cai mais de 1.000 m em 7 km", "más de 2.500 m de profundidad": "mais de 2.500 m de profundidade" } },
  },
  asturias: {
    en: { t: "What's under the sea off Asturias? Drain it with your finger:", e: { "Veril de 50 m": VERIL_50.en, "Plataforma continental": PLATAFORMA.en, "llana, entre −100 y −200 m": "flat, between −100 and −200 m", "Cañón de Avilés": "Avilés Canyon", "más de 3.200 m de profundidad": "over 3,200 m deep", "Llanura abisal": "Abyssal plain", "más de 4.700 m, a 70 km de Cudillero": "over 4,700 m, 70 km from Cudillero" } },
    pt: { t: "O que há debaixo do mar das Astúrias? Esvazie o mar com o dedo:", e: { "Veril de 50 m": VERIL_50.pt, "llana, entre −100 y −200 m": "plana, entre −100 e −200 m", "Cañón de Avilés": "Canhão de Avilés", "más de 3.200 m de profundidad": "mais de 3.200 m de profundidade", "Llanura abisal": "Planície abissal", "más de 4.700 m, a 70 km de Cudillero": "mais de 4.700 m, a 70 km de Cudillero" } },
  },
  cantabria: {
    en: { t: "What's under the sea off Cantabria? Drain it with your finger:", e: { "Bahía de Santander": "Santander Bay", "casi toda a menos de 10 m": "almost all under 10 m deep", "Veril de 50 m": VERIL_50.en, "Plataforma continental": PLATAFORMA.en, "llana, entre −100 y −200 m": "flat, between −100 and −200 m", "Cabecera del cañón de Santander": "Head of the Santander Canyon", "más de 700 m a menos de 25 km de Santander": "over 700 m less than 25 km from Santander", "Cañón de Santander": "Santander Canyon", "más de 3.600 m de profundidad": "over 3,600 m deep", "Cañón de Torrelavega": "Torrelavega Canyon", "más de 4.100 m de profundidad": "over 4,100 m deep", "Golfo de Bizkaia": "Bay of Biscay", "más de 3.800 m": "over 3,800 m", "fondo del cañón": "canyon floor", "−3.520 m": "−3,520 m", "−3.430 m": "−3,430 m", "−2.850 m": "−2,850 m", "−1.440 m": "−1,440 m" } },
    pt: { t: "O que há debaixo do mar da Cantábria? Esvazie o mar com o dedo:", e: { "Bahía de Santander": "Baía de Santander", "casi toda a menos de 10 m": "quase toda com menos de 10 m", "Veril de 50 m": VERIL_50.pt, "llana, entre −100 y −200 m": "plana, entre −100 e −200 m", "Cabecera del cañón de Santander": "Cabeceira do canhão de Santander", "más de 700 m a menos de 25 km de Santander": "mais de 700 m a menos de 25 km de Santander", "Cañón de Santander": "Canhão de Santander", "más de 3.600 m de profundidad": "mais de 3.600 m de profundidade", "Cañón de Torrelavega": "Canhão de Torrelavega", "más de 4.100 m de profundidad": "mais de 4.100 m de profundidade", "Golfo de Bizkaia": "Golfo da Biscaia", "más de 3.800 m": "mais de 3.800 m", "fondo del cañón": "fundo do canhão" } },
  },
  "cap-de-creus": {
    en: { t: "What's under the sea off Cap de Creus? Drain it with your finger:", e: { "Veril de 50 m": VERIL_50.en, "Plataforma continental": PLATAFORMA.en, "llana, a unos 100 m": "flat, about 100 m deep", "Cabecera del cañón": "Canyon head", "más de 300 m a 4 km del cabo": "over 300 m just 4 km from the cape", "Cañón de Cap de Creus": "Cap de Creus Canyon", "más de 1.300 m de profundidad": "over 1,300 m deep" } },
    pt: { t: "O que há debaixo do mar do Cap de Creus? Esvazie o mar com o dedo:", e: { "Veril de 50 m": VERIL_50.pt, "llana, a unos 100 m": "plana, a uns 100 m", "Cabecera del cañón": "Cabeceira do canhão", "más de 300 m a 4 km del cabo": "mais de 300 m a 4 km do cabo", "Cañón de Cap de Creus": "Canhão do Cap de Creus", "más de 1.300 m de profundidad": "mais de 1.300 m de profundidade" } },
  },
  "rias-baixas": {
    en: { t: "What's under the Rías Baixas? Drain it with your finger:", e: { "Illas Cíes": "Cíes Islands", "Veril de 100 m": "100 m contour", "la plataforma, llana y ancha": "the shelf, flat and wide", "Talud continental": "Continental slope", "más de 2.200 m de profundidad": "over 2,200 m deep" } },
    pt: { t: "O que há debaixo das Rías Baixas? Esvazie o mar com o dedo:", e: { "Illas Cíes": "Ilhas Cíes", "Veril de 100 m": "Batimétrica dos 100 m", "la plataforma, llana y ancha": "a plataforma, plana e larga", "Talud continental": "Talude continental", "más de 2.200 m de profundidad": "mais de 2.200 m de profundidade" } },
  },
  tenerife: {
    en: { t: "What's under the sea around Tenerife? Drain it with your finger:", e: { "el pico más alto de España": "the highest peak in Spain", "Veril de 50 m": VERIL_50.en, "Entre Tenerife y Gran Canaria": "Between Tenerife and Gran Canaria", "más de 2.600 m de profundidad": "over 2,600 m deep" } },
    pt: { t: "O que há debaixo do mar de Tenerife? Esvazie o mar com o dedo:", e: { "el pico más alto de España": "o pico mais alto de Espanha", "Veril de 50 m": VERIL_50.pt, "Entre Tenerife y Gran Canaria": "Entre Tenerife e a Gran Canaria", "más de 2.600 m de profundidad": "mais de 2.600 m de profundidade" } },
  },
  hauraki: {
    es: { t: "¿Qué hay bajo el golfo de Hauraki? Baja el mar con el dedo:", e: { "Gulf floor": "Fondo del golfo", "flat, 20 to 40 m deep": "llano, de 20 a 40 m" } },
    pt: { t: "O que há debaixo do golfo de Hauraki? Esvazie o mar com o dedo:", e: { "Gulf floor": "Fundo do golfo", "flat, 20 to 40 m deep": "plano, de 20 a 40 m" } },
  },
  kaikoura: {
    es: { t: "¿Qué hay bajo el mar de Kaikōura? Baja el mar con el dedo:", e: { "50 m contour": VERIL_50.es, "Canyon head": "Cabecera del cañón", "past 1,000 m less than 5 km from the coast": "más de 1.000 m a menos de 5 km de la costa", "Kaikōura Canyon": "Cañón de Kaikōura", "over 2,200 m deep": "más de 2.200 m de profundidad" } },
    pt: { t: "O que há debaixo do mar de Kaikōura? Esvazie o mar com o dedo:", e: { "50 m contour": VERIL_50.pt, "Canyon head": "Cabeça do canhão", "past 1,000 m less than 5 km from the coast": "mais de 1.000 m a menos de 5 km da costa", "Kaikōura Canyon": "Canhão de Kaikōura", "over 2,200 m deep": "mais de 2.200 m de profundidade" } },
  },
  "cook-strait": {
    es: { t: "¿Qué hay bajo el estrecho de Cook? Baja el mar con el dedo:", e: { "Cook Strait": "Estrecho de Cook", "Cape Palliser": "Cabo Palliser", "between the two islands": "entre las dos islas", "Cook Strait Canyon": "Cañón de Cook", "over 1,600 m deep": "más de 1.600 m de profundidad", "Hikurangi Trough": "Fosa de Hikurangi", "over 2,500 m deep": "más de 2.500 m de profundidad" } },
    pt: { t: "O que há debaixo do estreito de Cook? Esvazie o mar com o dedo:", e: { "Cook Strait": "Estreito de Cook", "Cape Palliser": "Cabo Palliser", "between the two islands": "entre as duas ilhas", "Cook Strait Canyon": "Canhão de Cook", "over 1,600 m deep": "mais de 1.600 m de profundidade", "Hikurangi Trough": "Fossa de Hikurangi", "over 2,500 m deep": "mais de 2.500 m de profundidade" } },
  },
  nazare: {
    es: { t: "¿Qué hay bajo el mar de Nazaré? Baja el mar con el dedo:", e: { "Cabeça do canhão": "Cabecera del cañón", "mais de 200 m a menos de 2 km da costa": "más de 200 m a menos de 2 km de la costa", "entre −50 e −150 m": "entre −50 y −150 m", "Canhão da Nazaré": "Cañón de Nazaré", "mais de 4.100 m de profundidade": "más de 4.100 m de profundidad" } },
    en: { t: "What's under the sea off Nazaré? Drain it with your finger:", e: { "Cabeça do canhão": "Canyon head", "mais de 200 m a menos de 2 km da costa": "over 200 m less than 2 km off the coast", "Plataforma continental": PLATAFORMA.en, "entre −50 e −150 m": "between −50 and −150 m", "Canhão da Nazaré": "Nazaré Canyon", "mais de 4.100 m de profundidade": "over 4,100 m deep" } },
  },
  setubal: {
    es: { t: "¿Qué hay bajo el mar de Sesimbra? Baja el mar con el dedo:", e: { "Cabeça do canhão": "Cabecera del cañón", "mais de 300 m a 10 km da costa": "más de 300 m a 10 km de la costa", "entre −50 e −150 m": "entre −50 y −150 m", "Canhão de Setúbal": "Cañón de Setúbal", "mais de 4.200 m de profundidade": "más de 4.200 m de profundidad" } },
    en: { t: "What's under the sea off Sesimbra? Drain it with your finger:", e: { "Cabeça do canhão": "Canyon head", "mais de 300 m a 10 km da costa": "over 300 m 10 km off the coast", "Plataforma continental": PLATAFORMA.en, "entre −50 e −150 m": "between −50 and −150 m", "Canhão de Setúbal": "Setúbal Canyon", "Cabo Espichel": "Cape Espichel", "mais de 4.200 m de profundidade": "over 4,200 m deep" } },
  },
};

const espejo = (original, idioma, t) => {
  const c = COMUN[idioma];
  const slug = original.ruta.split("/").pop();
  return {
    zona: original.zona, idioma, locale: idioma === "en" && ZONAS_NZ.includes(original.zona) ? "en_NZ" : c.locale, fecha: "2027-01-01",
    ruta: c.prefijo + slug, archivo: (c.prefijo + slug).slice(1) + ".html",
    centro: original.centro,
    titulo: t.titulo, descripcion: t.descripcion, ogTitulo: t.ogTitulo, ogDescripcion: t.ogDescripcion,
    og: `/assets/og/${c.og}${slug}.jpg`, ogAlt: t.ogAlt, ogPie: t.ogPie,
    marca: c.marca, h1: c.h1, entrada: t.entrada, ariaEscena: t.ariaEscena, ariaLienzo: t.ariaLienzo,
    marcas: original.marcas.map((m) => (/^−1[.,]000$/.test(m) ? MILES[idioma] : m)),
    creditosTitulo: c.creditosTitulo, creditos: t.creditos,
    textos: { ...c.textos, compartirTexto: ETIQUETAS[original.zona][idioma].t, etiquetas: ETIQUETAS[original.zona][idioma].e },
  };
};

export const PAGINAS_VACIA = [
  ...ORIGINALES,
  ...ORIGINALES.flatMap((o) => Object.entries(ESPEJOS[o.zona] || {}).map(([idioma, t]) => espejo(o, idioma, t))),
];

// Las otras versiones de la misma zona (hreflang y enlaces de idioma).
export const versionesDeZona = (zona) => PAGINAS_VACIA.filter((p) => p.zona === zona);
const HREFLANG = { es: "es", en: "en", pt: "pt-PT" };
const NOMBRE_IDIOMA = { es: "Español", en: "English", pt: "Português" };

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
  const versiones = versionesDeZona(p.zona);
  const hreflang = versiones.length > 1 ? [...versiones.map((v) => `<link rel="alternate" hreflang="${HREFLANG[v.idioma]}" href="${DOMINIO}${v.ruta}" />`), `<link rel="alternate" hreflang="x-default" href="${DOMINIO}${(versiones.find((v) => v.idioma === "es") || versiones[0]).ruta}" />`].join("\n") + "\n" : "";
  const idiomas = versiones.length > 1 ? `    <p class="idiomas">${versiones.slice().sort((a, b) => Object.keys(HREFLANG).indexOf(a.idioma) - Object.keys(HREFLANG).indexOf(b.idioma)).map((v) => (v === p ? NOMBRE_IDIOMA[v.idioma] : `<a href="${v.ruta}" hreflang="${HREFLANG[v.idioma]}" lang="${HREFLANG[v.idioma]}">${NOMBRE_IDIOMA[v.idioma]}</a>`)).join(" · ")}</p>\n` : "";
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
${hreflang}<meta property="og:type" content="website" />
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
${idiomas}    <p class="legal">${enlacesLegales(p.idioma)}</p>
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
