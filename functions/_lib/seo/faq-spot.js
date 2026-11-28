// functions/_lib/seo/faq-spot.js — preguntas frecuentes de la ficha de un
// spot de España y Portugal (/spots/<slug>, /pt/spots/<slug>,
// /en/spots/<slug>), 2026-11-28.
//
// Por qué: Search Console tenía fichas «rastreadas, sin indexar» (Cíes,
// Cangas, Sanxenxo, Calpe, Cambrils...). Les falta texto propio. Estas
// preguntas salen SOLO de los datos de la propia ficha (especies.json por
// modalidad y mes, profundidad GEBCO/EMODnet, cámaras con permiso de enlace,
// spots cercanos), así que siempre coinciden con lo que se ve y cada página
// tiene respuestas distintas. Nada inventado ni de normativa.
//
// Puro: recibe datos y devuelve [{ pregunta, respuesta }] para faqHtml/faqLd
// de faq-region.js.

const T = {
  es: {
    dec: ",", y: " y ",
    mod: { costa: "desde costa", embarcacion: "en embarcación", submarina: "en pesca submarina" },
    queQ: (n, mes) => `¿Qué se pesca en ${n} en ${mes}?`,
    queA: (mes, partes) => `En ${mes}, según la temporada de cada especie en esta zona: ${partes}.`,
    queNada: (mes) => `En ${mes} no hay especies de temporada en nuestros datos para este spot; en la tabla de arriba están los meses de cada una.`,
    parte: (m, lista) => `${m}, ${lista}`,
    profQ: (n) => `¿Qué profundidad hay en ${n}?`,
    tipico: (m) => `A 1 km de la orilla el fondo típico ronda los ${m} m.`,
    hitos: (l) => `Desde el spot se llega a ${l}.`, a: (h, d) => `${h} m a ${d}`,
    max5: (m) => `A 5 km o menos, lo más hondo son unos ${m} m.`,
    nota: "Orientativo: no sirve para navegar.",
    subQ: (n) => `¿Qué especies hay para pesca submarina en ${n}?`,
    subA: (k, lista) => `En esta zona, según nuestros datos, ${k === 1 ? "una especie" : `${k} especies`}: por ejemplo ${lista}. Antes de entrar al agua comprueba si aquí está permitida: en reservas marinas y parques nacionales suele estar prohibida o limitada.`,
    camQ: (n) => `¿Hay cámaras para ver el mar en ${n}?`,
    camA: (k) => k === 1 ? "Sí, una cámara. Está en el apartado «Cámaras» de esta página, con el enlace a la web de su dueño." : `Sí, ${k} cámaras. Están en el apartado «Cámaras» de esta página, con el enlace a la web de cada dueño.`,
    cercaQ: (n) => `¿Qué otros spots de pesca hay cerca de ${n}?`,
    cercaA: (l) => `Los más cercanos: ${l}.`, km: (x) => `${x} km`,
  },
  pt: {
    dec: ",", y: " e ",
    mod: { costa: "de terra", embarcacion: "de embarcação", submarina: "na pesca submarina" },
    queQ: (n, mes) => `O que se pesca em ${n} em ${mes}?`,
    queA: (mes, partes) => `Em ${mes}, segundo a época de cada espécie nesta zona: ${partes}.`,
    queNada: (mes) => `Em ${mes} não há espécies da época nos nossos dados para este pesqueiro; na tabela acima estão os meses de cada uma.`,
    parte: (m, lista) => `${m}, ${lista}`,
    profQ: (n) => `Que profundidade há em ${n}?`,
    tipico: (m) => `A 1 km da costa o fundo típico ronda os ${m} m.`,
    hitos: (l) => `A partir do pesqueiro chega-se a ${l}.`, a: (h, d) => `${h} m a ${d}`,
    max5: (m) => `A 5 km ou menos, o mais fundo são cerca de ${m} m.`,
    nota: "Orientativo: não serve para navegar.",
    subQ: (n) => `Que espécies há para pesca submarina em ${n}?`,
    subA: (k, lista) => `Nesta zona, segundo os nossos dados, ${k === 1 ? "uma espécie" : `${k} espécies`}: por exemplo ${lista}. Antes de entrar na água confirme se aqui é permitida: em reservas marinhas e parques naturais costuma estar proibida ou limitada.`,
    camQ: (n) => `Há câmaras para ver o mar em ${n}?`,
    camA: (k) => k === 1 ? "Sim, uma câmara. Está na secção «Câmaras» desta página, com a ligação ao site do dono." : `Sim, ${k} câmaras. Estão na secção «Câmaras» desta página, com a ligação ao site de cada dono.`,
    cercaQ: (n) => `Que outros pesqueiros há perto de ${n}?`,
    cercaA: (l) => `Os mais próximos: ${l}.`, km: (x) => `${x} km`,
  },
  en: {
    dec: ".", y: " and ",
    mod: { costa: "from the shore", embarcacion: "from a boat", submarina: "spearfishing" },
    queQ: (n, mes) => `What can you catch at ${n} in ${mes}?`,
    queA: (mes, partes) => `In ${mes}, going by each species' season in this area: ${partes}.`,
    queNada: (mes) => `In ${mes} there are no species in season in our data for this spot; the table above shows the months for each one.`,
    parte: (m, lista) => `${m}, ${lista}`,
    profQ: (n) => `How deep is the water at ${n}?`,
    tipico: (m) => `1 km off the shore the typical depth is about ${m} m.`,
    hitos: (l) => `From the spot you reach ${l}.`, a: (h, d) => `${h} m at ${d}`,
    max5: (m) => `Within 5 km, the deepest is about ${m} m.`,
    nota: "Approximate: not for navigation.",
    subQ: (n) => `What species are there for spearfishing at ${n}?`,
    subA: (k, lista) => `In this area, according to our data, ${k === 1 ? "one species" : `${k} species`}: for example ${lista}. Before getting in the water, check whether it is allowed here: in marine reserves and national parks it is often banned or restricted.`,
    camQ: (n) => `Are there cameras to check the sea at ${n}?`,
    camA: (k) => k === 1 ? "Yes, one camera. It is in the «Cameras» section of this page, linking to its owner's website." : `Yes, ${k} cameras. They are in the «Cameras» section of this page, linking to each owner's website.`,
    cercaQ: (n) => `What other fishing spots are near ${n}?`,
    cercaA: (l) => `The closest ones: ${l}.`, km: (x) => `${x} km`,
  },
};

const MODALIDADES = ["costa", "embarcacion", "submarina"];

function distancia(m, dec) {
  return m >= 1000 ? `${String(Math.round(m / 100) / 10).replace(".", dec)} km` : `${Math.round(m / 10) * 10} m`;
}
const lista = (xs, y) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")}${y}${xs[xs.length - 1]}`);

// especies: resultado de especiesDeSpot(); nombreDe(e): nombre en el idioma
// de la página; prof: profundidad-spots.json entero; cercanos: de
// spotsCercanos() (con .nombre y .distancia en km); nombreSpot(s): nombre
// corto; camaras: número de cámaras enlazables.
export function preguntasSpot({ idioma = "es", nombre, mesTexto, especies, nombreDe = (e) => e.nombre, prof = null, slug, cercanos = [], nombreSpot = (s) => s.nombre, camaras = 0 }) {
  const t = T[idioma] || T.es;
  const out = [];

  const partes = MODALIDADES.map((m) => {
    const ahora = (especies?.porModalidad?.[m] || []).filter((e) => e.deTemporada).sort((a, b) => a.meses.length - b.meses.length);
    return ahora.length ? t.parte(t.mod[m], lista(ahora.slice(0, 5).map((e) => nombreDe(e).toLowerCase()), t.y)) : null;
  }).filter(Boolean);
  if (especies) out.push({ pregunta: t.queQ(nombre, mesTexto), respuesta: partes.length ? t.queA(mesTexto, partes.join("; ")) : t.queNada(mesTexto) });

  const p = prof?.spots?.[slug];
  if (p) {
    const frases = [];
    if (Number.isFinite(p.zona_m)) frases.push(t.tipico(Math.round(p.zona_m)));
    const hitos = [[10, p.dist_10m_m], [20, p.dist_20m_m], [30, p.dist_30m_m], [50, p.dist_50m_m]].filter(([, d]) => Number.isFinite(d));
    if (hitos.length) frases.push(t.hitos(lista(hitos.map(([h, d]) => t.a(h, distancia(d, t.dec))), t.y)));
    if (Number.isFinite(p.prof_max_5km_m)) frases.push(t.max5(Math.round(p.prof_max_5km_m)));
    if (frases.length) out.push({ pregunta: t.profQ(nombre), respuesta: `${frases.join(" ")} ${t.nota}` });
  }

  const sub = especies?.porModalidad?.submarina || [];
  if (sub.length) {
    const ej = [...sub].sort((a, b) => (b.deTemporada - a.deTemporada) || a.meses.length - b.meses.length).slice(0, 4).map((e) => nombreDe(e).toLowerCase());
    out.push({ pregunta: t.subQ(nombre), respuesta: t.subA(sub.length, lista(ej, t.y)) });
  }

  if (camaras > 0) out.push({ pregunta: t.camQ(nombre), respuesta: t.camA(camaras) });

  if (cercanos.length) {
    const l = cercanos.slice(0, 3).map((s) => `${nombreSpot(s)} (${t.km(String(Math.round(s.distancia * 10) / 10).replace(".", t.dec))})`);
    out.push({ pregunta: t.cercaQ(nombre), respuesta: t.cercaA(lista(l, t.y)) });
  }
  return out;
}
