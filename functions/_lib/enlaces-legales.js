// functions/_lib/enlaces-legales.js — privacidad, términos y cookies en los
// tres idiomas (2026-12-17, Mikel: «asegúrate de que está la política de
// privacidad y las cookies»). Una sola tabla para los pies de las páginas
// públicas (seo/base.js, vacia-el-mar.js) y para los tests, que comprueban
// que las páginas escritas a mano (empieza, clubes, login, las propias
// páginas legales) enlazan las mismas rutas. El español es la versión de
// referencia; en/ y pt/ son traducciones fieles.
export const RUTAS_LEGALES = {
  es: { privacidad: "/privacidad", terminos: "/terminos", cookies: "/cookies" },
  en: { privacidad: "/en/privacy", terminos: "/en/terms", cookies: "/en/cookies" },
  pt: { privacidad: "/pt/privacidade", terminos: "/pt/termos", cookies: "/pt/cookies" },
};

export const NOMBRES_LEGALES = {
  es: { privacidad: "Privacidad", terminos: "Términos", cookies: "Cookies" },
  en: { privacidad: "Privacy", terminos: "Terms", cookies: "Cookies" },
  pt: { privacidad: "Privacidade", terminos: "Termos", cookies: "Cookies" },
};

// Rutas antiguas de la privacidad traducida (2026-11-20 → 2026-12-17): 301
// a las nuevas (functions/en/privacidad.js, functions/pt/privacidad.js).
export const RUTAS_LEGALES_ANTIGUAS = { "/en/privacidad": "/en/privacy", "/pt/privacidad": "/pt/privacidade" };

// «Privacidad · Términos · Cookies» con los enlaces del idioma.
export function enlacesLegales(idioma = "es") {
  const r = RUTAS_LEGALES[idioma] || RUTAS_LEGALES.es;
  const n = NOMBRES_LEGALES[idioma] || NOMBRES_LEGALES.es;
  return ["privacidad", "terminos", "cookies"].map((k) => `<a href="${r[k]}">${n[k]}</a>`).join(" · ");
}
