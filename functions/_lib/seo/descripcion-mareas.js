// functions/_lib/seo/descripcion-mareas.js
// Descripción (meta, og y twitter) de las páginas de mareas de cada spot de
// España y Portugal, sin horas ni valores (2026-12-02, captura de Google de
// Mikel). Antes llevaba la próxima pleamar y bajamar, el oleaje y el viento
// del momento; Google guarda la descripción días y el resultado decía «hace 5
// días — próxima pleamar 17:55», que parece un dato caducado. Las horas
// reales siguen en la página (h1, tarjetas y tabla); el título no cambia.
//
// Medida: datos-robots/seo/medidas.json «mareas-descripcion-fresca».

// Páginas con la descripción congelada mientras dura una medida de SEO que
// mide su título o descripción (14 días desde su fecha en medidas.json):
// cambiarla a mitad estropearía la comparación. Siguen con la descripción con
// datos (la de antes) hasta `hasta`. Al llegar esa fecha, quitar la línea
// (y añadir sus páginas a una medida nueva en medidas.json); ver CLAUDE.md,
// «Descripción de las páginas de mareas sin horas».
export const DESCRIPCION_CONGELADA = [
  // pueblos-mareas (Getxo, Las Palmas, Santander, Santoña) acabó el
  // 2026-12-09: ya llevan la descripción sin horas (medida
  // mareas-descripcion-pueblos).
  // mareas-nz-hoy-y-manana (Nueva Zelanda) acabó el 2026-12-12: ya llevan
  // la descripción sin horas, descripcionMareaNZ() (medida
  // mareas-nz-kawakawa-ctr, sustituida el 2026-12-14 por nz-mareas-clics).
];

export function descripcionCongelada(ruta) {
  return DESCRIPCION_CONGELADA.some((x) => x.patron.test(ruta));
}

const TEXTOS = {
  es: (n) => `Tabla de mareas de ${n} hoy y mañana: horas de pleamar y bajamar, coeficiente, oleaje, viento y temperatura del agua. Se actualiza cada hora, gratis y sin cuenta.`,
  pt: (n) => `Tabela de marés de ${n} hoje e amanhã: horas de preia-mar e baixa-mar, coeficiente, ondulação, vento e temperatura da água. Atualizada a cada hora, grátis e sem conta.`,
  en: (n) => `Tide times for ${n} today and tomorrow: high and low tide times, tidal coefficient, swell, wind and water temperature. Updated every hour, free and without an account.`,
};

// Sin escapar: quien la pinta la escapa (como el resto de descripciones).
export function descripcionMarea(nombre, idioma = "es") {
  return (TEXTOS[idioma] || TEXTOS.es)(nombre);
}

// Nueva Zelanda (2026-12-12, fin de mareas-nz-hoy-y-manana): tampoco horas
// ni valores. Antes: «next high tide 09:12 (3.1 m), low tide 15:20…; waves
// 0.3–0.5 m, wind 12 km/h SW», que Google enseña días después. Sin
// coeficiente (en NZ no hay) y con LINZ, la fuente de las horas. Solo lo que
// la página enseña: los spots llevan olas, viento y agua de las próximas
// horas (MET Norway/Copernicus); los pueblos (pueblos-nz.js) solo la tabla
// de LINZ. Sol y luna salen en las dos (mareas-nz-extra.js). Va por
// `spot.pueblo` y no por si hoy hay datos: la descripción no cambia con un
// fallo de un día. Medida mareas-nz-kawakawa-ctr.
// 2026-12-14 (medida nz-mareas-clics): con la tabla de los próximos 7 días
// que ahora enseña la página (mareas-nz-extra.js).
const TEXTOS_NZ = {
  en: (n, pueblo) => `${n} tide times today & tomorrow plus a 7-day tide table: every high and low tide from official LINZ predictions, ${pueblo ? "with sunrise, sunset and moon" : "with waves, wind, water temperature, sun and moon"}. Free, no account.`,
  es: (n, pueblo) => `Mareas de ${n} hoy y mañana y tabla de los próximos 7 días: todas las pleamares y bajamares según las predicciones oficiales de LINZ, ${pueblo ? "con el sol y la luna" : "con olas, viento, agua, sol y luna"}. Gratis y sin cuenta.`,
  pt: (n, pueblo) => `Marés de ${n} hoje e amanhã e tabela dos próximos 7 dias: todas as preia-mares e baixa-mares das previsões oficiais da LINZ, ${pueblo ? "com o sol e a lua" : "com ondas, vento, água, sol e lua"}. Grátis e sem conta.`,
};

export function descripcionMareaNZ(nombre, idioma = "en", { pueblo = false } = {}) {
  return (TEXTOS_NZ[idioma] || TEXTOS_NZ.en)(nombre, Boolean(pueblo));
}
