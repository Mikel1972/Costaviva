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
  // pueblos-mareas (2026-11-25, PR #625): «Getxo (Ereaga) y Bilbao», etc.
  { patron: /^\/mareas\/(getxo|laspalmas|santander|santona)$/, medida: "pueblos-mareas", hasta: "2026-12-09" },
  // mareas-nz-hoy-y-manana (2026-11-28). Las de Nueva Zelanda salen de
  // paginas-en.js/paginas-nz.js, que este cambio no toca: van aquí para que
  // quede escrito y para que la medida nueva las excluya.
  { patron: /^\/(en\/tides|mareas|pt\/mareas)\/nz-/, medida: "mareas-nz-hoy-y-manana", hasta: "2026-12-12" },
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
