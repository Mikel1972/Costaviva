// functions/_lib/seo/titulos-a-un-paso.js
//
// Título y descripción propios de páginas «a un paso» de la primera página
// de Google (2026-12-07, Mikel: «no me convence cómo vamos»; plan: cambiarlos
// el 9/12 a primera hora, al acabar las medidas de títulos en curso).
// Elegidas de datos-robots/seo/a-un-paso.json (posición 6-18, impresiones y
// 0 clics) quitando las que mide otra medida de título o descripción
// (mareas de NZ hasta el 12/12, mareas de España por la descripción fresca,
// especies de titulos-especies-dic y titulos-busquedas-gsc). Cada título
// empieza por lo que se busca en Search Console y la descripción dice solo
// lo que la página cuenta. H1 sin cambios. Medida `titulos-a-un-paso-9dic`
// en datos-robots/seo/medidas.json; test test/titulos-a-un-paso.test.js.
//
// Se enciende sola el DESDE (fecha UTC), como cta-gancho-en-tides: se puede
// fusionar antes sin tocar las medidas que aún corren.

export const DESDE = "2026-12-09";

// Ruta pública (con /en o /pt) -> { titulo, descripcion? }. Sin descripcion,
// se deja la de la página (p. ej. la de región, que cambia cada mes).
export const TITULOS_A_UN_PASO = {
  "/aprende/cana-partes": {
    titulo: "Partes de una caña de pescar: nombres, potencia y acción | Costaviva",
    descripcion: "Las partes de una caña de pescar y para qué sirve cada una: blank, anillas, portacarrete, empuñadura y puntera. Y cómo leer sus datos: longitud, potencia, acción y peso de lance.",
  },
  "/aprende/potera": {
    titulo: "Potera: qué es y cómo pescar calamar con ella desde costa y barco | Costaviva",
    descripcion: "Qué es una potera de pesca: el señuelo de agujas sin muerte para el calamar. Cómo se mueve en vertical desde puertos y espigones o desde la embarcación, de noche con luz donde esté permitido.",
  },
  "/en/aprende/anzuelo-circular": {
    titulo: "Circle hook: how it works, sizes and when to use it | Costaviva",
    descripcion: "What a circle hook is and how it works: it sets itself in the corner of the mouth, so fewer fish swallow it. Don't strike, just tighten up. Sizes compared with J hooks, and use from shore and boat.",
  },
  "/en/aprende/cana-carrete-mantenimiento": {
    titulo: "How to clean a fishing rod and reel after sea fishing | Costaviva",
    descripcion: "How to clean and maintain your fishing rod and reel at home after saltwater: rinse gently with fresh water (never a pressure jet), dry well, check the guides and service the reel once a year.",
  },
  "/en/aprende/inchiku": {
    titulo: "Inchiku fishing: what an inchiku jig is and how to fish it | Costaviva",
    descripcion: "What an inchiku is: a metal jig with an octopus or squid skirt and assist hooks. It sinks fast and the skirt moves on its own, so it needs little rod work. How to fish it and which fish it suits.",
  },
  "/en/species/chopa": {
    titulo: "Black seabream (chopa): where, when and how to catch it | Costaviva",
    descripcion: "Black seabream (Spondyliosoma cantharus, «chopa» in Spain): where and when to catch it in Spain and Portugal, best baits and lures, shore and boat fishing, and the minimum size.",
  },
  "/en/spots/region/portugal": {
    titulo: "Fishing in Portugal: where to fish, what to catch and when | Costaviva",
  },
  "/pt/aprende/nudo-fg": {
    titulo: "Nó FG: como fazer passo a passo para unir multifilamento e baixada | Costaviva",
    descripcion: "Nó FG passo a passo: a emenda mais fina e resistente entre o multifilamento e uma baixada de fluorocarbono ou de nylon, para spinning e jigging. Passa pelos passadores sem prender.",
  },
  "/pt/aprende/nudo-albright": {
    titulo: "Nó Albright: como fazer passo a passo para unir duas linhas | Costaviva",
    descripcion: "Nó Albright passo a passo: para unir linhas de tipo ou espessura diferentes, nylon a multifilamento ou multifilamento a cabo de aço. Uma alternativa mais simples ao nó FG.",
  },
};

// Lo propio de esa ruta si ya toca (hoy >= DESDE), o null.
export function tituloAUnPaso(rutaPublica, hoy = new Date().toISOString().slice(0, 10)) {
  if (hoy < DESDE) return null;
  return TITULOS_A_UN_PASO[rutaPublica] || null;
}
