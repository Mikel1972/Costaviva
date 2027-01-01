// functions/_lib/seo/cta-gancho.js
// Llamada a la app propia de cada página, debajo del dato principal
// (2026-12-02, Mikel: «haz todo»; 30 días con ~150 visitas de buscadores y
// redes y solo 2 clics en la llamada). La genérica («Prueba Costaviva 14 días
// gratis», «¿Cuándo pica hoy…?») no decía qué gana ESA persona en ESA página.
// Ahora dice el lugar o la especie y lo que verá en la app:
//   «Mira la cámara en directo y el índice de pesca de hoy en Bakio».
// Mismo destino y misma medición que siempre: /login?alta=1 (el middleware
// le añade la fuente, _lib/visitas.js) y el clic cuenta como paso_cta
// (assets/js/visita.js). Sin precio: la prueba es sin tarjeta y al acabar
// sigue el plan gratuito (lo dice la línea de abajo).
//
// Medidas en curso (datos-robots/seo/medidas.json, 14 días): no se cambia la
// llamada de una página mientras otra medida está midiendo SU llamada.
// CONGELADAS dice cuáles y hasta qué día (incluido); ganchoPermitido() lo
// aplica. Las fichas de spot no llevan el gancho todavía (siguen con su
// botón de arriba de `cta-arriba-y-embudo`): a partir del 2026-12-11 se puede
// añadir con una PR y su propia medida.

import { esc, ahoraMadridISO } from "./base.js";
import { WEBCAMS } from "../../webcam/[slug].js";

export const CONGELADAS = [
  // Botón arriba en fichas de spot (es/pt/en) y mareas de NZ en inglés.
  { medida: "cta-arriba-y-embudo", hasta: "2026-12-10", patron: /^\/(?:pt\/|en\/)?spots\/|^\/en\/tides\// },
  // Fichas de spot de NZ con botón arriba y mareas de NZ en es/pt.
  { medida: "nz-profundidad-camaras", hasta: "2026-12-10", patron: /^\/(?:pt\/)?(?:mareas|spots)\/nz-|^\/(?:pt\/|en\/)?spots\/region\// },
];

export function ganchoPermitido(ruta, hoy = ahoraMadridISO().slice(0, 10)) {
  return !CONGELADAS.some((c) => hoy <= c.hasta && c.patron.test(String(ruta || "")));
}

// Cámara en directo DENTRO de la app (las 47 webcams propias). Las de
// terceros que solo se enlazan no cuentan: la frase promete verla en la app.
export function spotConCamara(slug) {
  return Object.prototype.hasOwnProperty.call(WEBCAMS, slug);
}

const TEXTOS = {
  es: {
    marea: (n, cam) => cam ? `Mira la cámara en directo y el índice de pesca de hoy en ${n}` : `Mira el índice de pesca de hoy y la mejor hora para salir en ${n}`,
    mareaLista: (n, cam) => [
      ...(cam ? [`La cámara de ${n} en directo, junto a las condiciones`] : []),
      `El índice de pesca de hoy en ${n}, hora a hora, con esta marea y este mar`,
      "Tu diario de pesca, con la marea y el mar de cada captura",
    ],
    especie: (n) => `${n}: mira hora a hora cuándo pica hoy en tu spot`,
    especieLista: (n) => [
      `El índice de pesca de ${n.toLowerCase()} en tu spot, con la marea, el viento y el oleaje de hoy`,
      "La mejor ventana del día para salir",
      "Tu diario de pesca, con las condiciones de cada captura",
    ],
    boton: "Pruébalo gratis 14 días →",
    sub: "Sin tarjeta. Al acabar sigues gratis con las mareas y las condiciones básicas.",
    etiqueta: "Prueba Costaviva",
  },
  en: {
    marea: (n, cam) => cam ? `Watch the live camera and today's fishing score at ${n}` : `See today's fishing score and the best time to go at ${n}`,
    mareaLista: (n, cam) => [
      ...(cam ? [`The ${n} camera live, next to the conditions`] : []),
      `Today's fishing score at ${n}, hour by hour, with this tide and this sea`,
      "Your fishing log, with the tide and sea of every catch",
    ],
    especie: (n) => `${n}: see hour by hour when it bites today at your spot`,
    especieLista: (n) => [
      `The ${n.toLowerCase()} fishing score at your spot, with today's tide, wind and swell`,
      "The best window of the day to go out",
      "Your fishing log, with the conditions of every catch",
    ],
    boton: "Try it free for 14 days →",
    sub: "No card needed. When it ends you keep tides and basic conditions for free.",
    etiqueta: "Try Costaviva",
  },
  pt: {
    marea: (n, cam) => cam ? `Veja a câmara em direto e o índice de pesca de hoje em ${n}` : `Veja o índice de pesca de hoje e a melhor hora para sair em ${n}`,
    mareaLista: (n, cam) => [
      ...(cam ? [`A câmara de ${n} em direto, junto às condições`] : []),
      `O índice de pesca de hoje em ${n}, hora a hora, com esta maré e este mar`,
      "O seu diário de pesca, com a maré e o mar de cada captura",
    ],
    especie: (n) => `${n}: veja hora a hora quando pica hoje no seu pesqueiro`,
    especieLista: (n) => [
      `O índice de pesca de ${n.toLowerCase()} no seu pesqueiro, com a maré, o vento e a ondulação de hoje`,
      "A melhor janela do dia para sair",
      "O seu diário de pesca, com as condições de cada captura",
    ],
    boton: "Experimente 14 dias grátis →",
    sub: "Sem cartão. Quando acabar, continua grátis com as marés e as condições básicas.",
    etiqueta: "Experimente a Costaviva",
  },
};

const textos = (idioma) => TEXTOS[idioma] || TEXTOS.es;

// Solo el titular (para /mareas/<spot> en español, que tiene su propio
// estilo y ya lleva el botón debajo).
export function tituloGancho({ idioma = "es", tipo = "marea", nombre, camara = false }) {
  const t = textos(idioma);
  return tipo === "especie" ? t.especie(nombre) : t.marea(nombre, camara);
}

// Bloque completo para las páginas hechas con documento() (mismas clases que
// cta() de base.js: .cta, .cta-titulo, .cta-lista, .cta-boton, .cta-sub).
export function ctaGancho({ idioma = "es", tipo = "marea", nombre, camara = false }) {
  const t = textos(idioma);
  const lista = tipo === "especie" ? t.especieLista(nombre) : t.mareaLista(nombre, camara);
  return `<section class="cta cta-gancho" aria-label="${esc(t.etiqueta)}">
  <p class="cta-titulo">${esc(tituloGancho({ idioma, tipo, nombre, camara }))}</p>
  <ul class="cta-lista">${lista.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
  <a class="cta-boton" href="/login?alta=1">${esc(t.boton)}</a>
  <p class="cta-sub">${esc(t.sub)}</p>
</section>`;
}
