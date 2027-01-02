// functions/_lib/seo/paua-nz.js — ficha de pāua (/en/species/nz-paua,
// /especies/nz-paua, /pt/especies/nz-paua; 2027-01-02, medida
// `especie-nz-paua`). Search Console (diciembre): 2.ª página de la web por
// clics (15) y lo que se busca es qué es («is paua and abalone the same»,
// «what is paua», «paua shell», «blackfoot paua») y sus reglas («how to
// measure paua legal», «paua season», «kaikoura paua»).
//
// Lo que añade, sin IA ni red y sin cifras de tallas ni cupos (regla de
// normativa-nz.js: «ninguna cifra», cambian por área y por Notice):
//   - título, descripción y h1 con «NZ abalone» delante y una respuesta arriba
//     (pāua = el abalón de Nueva Zelanda; blackfoot Haliotis iris y
//     yellowfoot Haliotis australis), de la página de MPI de pāua;
//   - «Pāua rules at a glance» con la fuente de cada una: prohibido el equipo
//     de respiración subacuática (Fisheries (Amateur Fishing) Regulations
//     2013, reg. 48: tampoco llevar pāua con ese equipo, ni en la barca o el
//     coche); se mide en línea recta a lo largo de la concha; blackfoot y
//     yellowfoot tienen tallas distintas y algunas áreas las suyas; cupo
//     diario por persona y por área; Kaikōura solo abre una temporada corta
//     que fija MPI cada año; reservas, mātaitai, taiāpure y rāhui. Enlaces a
//     las reglas de cada área (AREAS_MPI);
//   - «Low tides today on pāua coasts»: las bajamares de hoy de LINZ (la
//     misma tabla que las páginas de mareas) en spots de la app de las áreas
//     de pāua (sin Kaikōura, cerrada salvo su temporada). Sin datos, no sale;
//   - Premium con /empieza?utm_campaign=seo-nz-species-paua y el aviso gratis
//     de mar bueno (seo-nz-species-paua-alert); las dos llevan «-nz-».
// Comprobado el 2027-01-02 en mpi.govt.nz (búsqueda: la web bloquea las
// descargas) y legislation.govt.nz. Test: test/paua-nz.test.js.
import { esc, PRECIO_NZ } from "./base.js";
import { AREAS_MPI, URL_APP_MPI } from "../../../assets/js/normativa-nz.js";
import { hrefEmpiezaCampana } from "./pesca-hoy-nz.js";

export const ID_PAUA = "nz-paua";
export const CAMPANA_PAUA = "seo-nz-species-paua";
export const CAMPANA_PAUA_ALERTA = "seo-nz-species-paua-alert";
export const REVISADO_PAUA = "2027-01-02";

export const FUENTES_PAUA = Object.freeze({
  mpi: "https://www.mpi.govt.nz/fishing-aquaculture/recreational-fishing/information-on-popular-fish-in-nz/paua-status-and-information",
  reglamento: "https://www.legislation.govt.nz/secondary-legislation/pco-drafted/2013/482/en/latest/",
  kaikoura: AREAS_MPI.nz_kaikoura.url,
  app: URL_APP_MPI,
});

// Spots de la app donde se enseñan las bajamares de hoy: áreas de MPI con
// pāua (especies.json) y costa abierta o de entrada de puerto; sin Kaikōura
// (cerrada salvo la temporada corta). Orden de norte a sur.
export const SPOTS_BAJAMAR_PAUA = ["nz-castlepoint", "nz-palliser-bay", "nz-wellington-harbour", "nz-akaroa", "nz-moeraki", "nz-karitane", "nz-kaka-point", "nz-bluff", "nz-halfmoon-bay"];

const T = {
  en: {
    titulo: "Pāua, NZ abalone: rules, season and where to gather it | Costaviva",
    desc: "Is pāua the same as abalone? Yes: pāua is New Zealand's abalone. Blackfoot and yellowfoot, MPI rules by area, how to measure and today's low tides.",
    h1: "Pāua (blackfoot), New Zealand's abalone",
    modos: "Gathered by hand from the shore at low tide and by free-diving.",
    respuesta: `<strong>Is pāua the same as abalone?</strong> Yes. Pāua is the Māori name for New Zealand's abalone. The one most people gather is blackfoot pāua (<em>Haliotis iris</em>), famous for its blue-green shell; yellowfoot pāua (<em>Haliotis australis</em>) is a smaller species with its own size limit. It is gathered by hand, from the shore at low tide or by free-diving: scuba is not allowed.`,
    normasT: "Pāua rules at a glance",
    normas: [
      ["No scuba", "You may not use underwater breathing apparatus to take pāua, or have pāua with you while you have it, including in a boat or vehicle. Snorkels are fine.", "reglamento", "Fisheries (Amateur Fishing) Regulations 2013, reg. 48"],
      ["How to measure", "Minimum size is measured in a straight line along the longest part of the shell, not over the curve. Measure before you take it: a pāua levered off and put back often dies.", "mpi", "MPI"],
      ["Sizes differ", "Blackfoot and yellowfoot pāua have different minimum sizes, and some areas (for example Taranaki and Kaikōura) set their own.", "area", null],
      ["Daily limit", "The daily limit is per person and depends on the area; it has been reduced in some areas in recent years and there are accumulation limits. You can only take your own limit, not for someone else.", "area", null],
      ["Season", "Most of the country has no closed season, but the Kaikōura Marine Area only opens for a short season set by MPI each year and is closed the rest of the time.", "kaikoura", "MPI: Kaikōura rules"],
      ["Closed places", "Marine reserves are no-take. Mātaitai, taiāpure and rāhui can close or limit gathering locally: respect signs and notices.", null, null],
    ],
    normasNota: (f) => `Costaviva does not copy the size and bag figures: they change by area and by notice. Checked against MPI and the regulations on ${f}. Before you go, check your area:`,
    fuente: "Source",
    bajT: "Low tides today on pāua coasts",
    bajIntro: "Pāua are gathered from the shore around low tide. Today's low tides from LINZ at Costaviva spots in the main pāua areas:",
    bajNota: "NZ time, heights above chart datum. Check marine reserves and the local rules at each spot, and never turn your back on the sea.",
    ninguna: "no more low tides today",
    pasada: "passed",
    mareas: (n) => `${n} tides`,
    premiumT: "Plan your next pāua trip: Premium",
    premium: "Premium adds the hour-by-hour sea index for every spot, with swell, wind and water temperature, the 7-day outlook and the live webcams: pick the low tide with the calmest sea.",
    premiumBoton: "See Premium →",
    premiumSub: `From ${PRECIO_NZ.mesEn}/month or ${PRECIO_NZ.anoEn}/year. Start with a free account, no card needed.`,
    alertaT: "Free alert when the sea is calm at your spot",
    alerta: "Create a free account, save your pāua spot and switch on the good-sea alert: we email you (at most once a week) when the next 24 hours bring at least 6 hours of daylight with the sea index at 80 or more. It is free and you can turn it off in one click.",
    alertaBoton: "Get the free alert →",
    cta: "Plan your pāua trip: sea conditions and low tides",
  },
  es: {
    titulo: "Pāua, el abalón de Nueva Zelanda: normas y dónde cogerlo | Costaviva",
    desc: "¿El pāua es un abalón? Sí: es el abalón (oreja de mar) de Nueva Zelanda. Blackfoot y yellowfoot, normas de MPI por área, cómo se mide y bajamares de hoy.",
    h1: "Pāua (blackfoot), el abalón de Nueva Zelanda",
    modos: "Se coge a mano desde la orilla en bajamar y buceando a pulmón.",
    respuesta: `<strong>¿El pāua es lo mismo que el abalón?</strong> Sí. Pāua es el nombre maorí del abalón (oreja de mar) de Nueva Zelanda. El que más se coge es el pāua blackfoot (<em>Haliotis iris</em>), famoso por su concha azul verdosa; el yellowfoot (<em>Haliotis australis</em>) es una especie más pequeña con su propia talla mínima. Se coge a mano, desde la orilla en bajamar o buceando a pulmón: con botella está prohibido.`,
    normasT: "Normas del pāua, de un vistazo",
    normas: [
      ["Sin botella", "No se puede usar equipo de respiración subacuática para coger pāua, ni llevar pāua mientras se lleva ese equipo, tampoco en la barca o el coche. El tubo sí se puede usar.", "reglamento", "Fisheries (Amateur Fishing) Regulations 2013, reg. 48"],
      ["Cómo se mide", "La talla mínima se mide en línea recta por la parte más larga de la concha, no por encima de la curva. Mídelo antes de cogerlo: un pāua arrancado y devuelto suele morir.", "mpi", "MPI"],
      ["Tallas distintas", "El blackfoot y el yellowfoot tienen tallas mínimas distintas, y algunas áreas (por ejemplo Taranaki y Kaikōura) tienen las suyas.", "area", null],
      ["Cupo diario", "El cupo diario es por persona y depende del área; se ha reducido en algunas áreas en los últimos años y hay límites de acumulación. Cada uno solo puede coger su cupo, no el de otra persona.", "area", null],
      ["Temporada", "En casi todo el país no hay veda, pero el Kaikōura Marine Area solo abre una temporada corta que fija MPI cada año y el resto del tiempo está cerrado.", "kaikoura", "MPI: reglas de Kaikōura"],
      ["Sitios cerrados", "En las reservas marinas no se puede coger nada. Los mātaitai, taiāpure y rāhui pueden cerrar o limitar la recogida: respeta los carteles y avisos.", null, null],
    ],
    normasNota: (f) => `Costaviva no copia las cifras de tallas y cupos: cambian por área y por Notice. Revisado con MPI y el reglamento el ${f}. Antes de ir, mira tu área:`,
    fuente: "Fuente",
    bajT: "Bajamares de hoy en costas de pāua",
    bajIntro: "El pāua se coge desde la orilla en torno a la bajamar. Bajamares de hoy de LINZ en spots de Costaviva de las principales áreas de pāua:",
    bajNota: "Hora de Nueva Zelanda, alturas sobre el cero hidrográfico. Mira las reservas marinas y las normas de cada sitio, y no le des nunca la espalda al mar.",
    ninguna: "hoy ya no hay más bajamares",
    pasada: "ya pasó",
    mareas: (n) => `Mareas de ${n}`,
    premiumT: "Planifica tu próxima salida a por pāua: Premium",
    premium: "Premium añade el índice de mar hora a hora en todos los spots, con oleaje, viento y temperatura del agua, la previsión de 7 días y las webcams en directo: elige la bajamar con el mar más tranquilo.",
    premiumBoton: "Ver Premium →",
    premiumSub: "Empieza con una cuenta gratuita, sin tarjeta.",
    alertaT: "Aviso gratis cuando haya buena mar en tu spot",
    alerta: "Crea tu cuenta gratuita, guarda tu spot de pāua y activa el aviso de mar bueno: te escribimos (como mucho una vez por semana) cuando las próximas 24 horas traigan al menos 6 horas de luz con el índice de mar en 80 o más. Es gratis y se quita con un clic.",
    alertaBoton: "Quiero el aviso gratis →",
    cta: "Planifica tu salida a por pāua: estado del mar y bajamares",
  },
  pt: {
    titulo: "Pāua, o abalone da Nova Zelândia: regras e onde apanhar | Costaviva",
    desc: "O pāua é um abalone? Sim: é o abalone (orelha-do-mar) da Nova Zelândia. Blackfoot e yellowfoot, regras do MPI por área, como medir e baixa-mares de hoje.",
    h1: "Pāua (blackfoot), o abalone da Nova Zelândia",
    modos: "Apanha-se à mão da costa na baixa-mar e em apneia.",
    respuesta: `<strong>O pāua é o mesmo que o abalone?</strong> Sim. Pāua é o nome maori do abalone (orelha-do-mar) da Nova Zelândia. O mais apanhado é o pāua blackfoot (<em>Haliotis iris</em>), famoso pela concha azul-esverdeada; o yellowfoot (<em>Haliotis australis</em>) é uma espécie mais pequena com o seu próprio tamanho mínimo. Apanha-se à mão, da costa na baixa-mar ou em apneia: com garrafa é proibido.`,
    normasT: "Regras do pāua, num relance",
    normas: [
      ["Sem garrafa", "Não se pode usar equipamento de respiração subaquática para apanhar pāua, nem ter pāua consigo enquanto tem esse equipamento, também no barco ou no carro. O tubo pode usar-se.", "reglamento", "Fisheries (Amateur Fishing) Regulations 2013, reg. 48"],
      ["Como se mede", "O tamanho mínimo mede-se em linha reta pela parte mais comprida da concha, não por cima da curva. Meça antes de o apanhar: um pāua arrancado e devolvido costuma morrer.", "mpi", "MPI"],
      ["Tamanhos diferentes", "O blackfoot e o yellowfoot têm tamanhos mínimos diferentes, e algumas áreas (por exemplo Taranaki e Kaikōura) têm os seus.", "area", null],
      ["Limite diário", "O limite diário é por pessoa e depende da área; foi reduzido em algumas áreas nos últimos anos e há limites de acumulação. Cada um só pode apanhar o seu limite, não o de outra pessoa.", "area", null],
      ["Época", "Na maior parte do país não há defeso, mas a Kaikōura Marine Area só abre uma época curta que o MPI fixa todos os anos e no resto do tempo está fechada.", "kaikoura", "MPI: regras de Kaikōura"],
      ["Locais fechados", "Nas reservas marinhas não se pode apanhar nada. Os mātaitai, taiāpure e rāhui podem fechar ou limitar a apanha: respeite os avisos.", null, null],
    ],
    normasNota: (f) => `A Costaviva não copia os números de tamanhos e limites: mudam por área e por Notice. Revisto com o MPI e o regulamento em ${f}. Antes de ir, veja a sua área:`,
    fuente: "Fonte",
    bajT: "Baixa-mares de hoje em costas de pāua",
    bajIntro: "O pāua apanha-se da costa à volta da baixa-mar. Baixa-mares de hoje da LINZ em pesqueiros da Costaviva das principais áreas de pāua:",
    bajNota: "Hora da Nova Zelândia, alturas acima do zero hidrográfico. Veja as reservas marinhas e as regras de cada local, e nunca vire as costas ao mar.",
    ninguna: "hoje já não há mais baixa-mares",
    pasada: "já passou",
    mareas: (n) => `Marés de ${n}`,
    premiumT: "Planeie a próxima saída ao pāua: Premium",
    premium: "O Premium acrescenta o índice de mar hora a hora em todos os pesqueiros, com ondulação, vento e temperatura da água, a previsão a 7 dias e as webcams em direto: escolha a baixa-mar com o mar mais calmo.",
    premiumBoton: "Ver o Premium →",
    premiumSub: "Comece com uma conta gratuita, sem cartão.",
    alertaT: "Aviso grátis quando o mar estiver bom no seu pesqueiro",
    alerta: "Crie a sua conta gratuita, guarde o seu pesqueiro de pāua e ative o aviso de mar bom: escrevemos-lhe (no máximo uma vez por semana) quando as próximas 24 horas tiverem pelo menos 6 horas de luz com o índice de mar em 80 ou mais. É grátis e desativa-se com um clique.",
    alertaBoton: "Quero o aviso grátis →",
    cta: "Planeie a saída ao pāua: estado do mar e baixa-mares",
  },
};
export const textosPaua = (idioma) => T[idioma] || T.en;
export const esPaua = (e) => e?.id === ID_PAUA;

const rutaMareas = (idioma, slug) => (idioma === "en" ? `/en/tides/${slug}` : idioma === "pt" ? `/pt/mareas/${slug}` : `/mareas/${slug}`);
const FECHA = { en: "2 January 2027", es: "2 de enero de 2027", pt: "2 de janeiro de 2027" };

export function bloqueNormasPaua(idioma = "en", areas = []) {
  const L = textosPaua(idioma);
  const enlace = (clave, texto) => (clave && FUENTES_PAUA[clave] && texto ? ` <span class="nota">(${esc(L.fuente)}: <a href="${esc(FUENTES_PAUA[clave])}" rel="noopener" target="_blank">${esc(texto)}</a>)</span>` : "");
  const li = ([t, txt, clave, fuente]) => `<li><strong>${esc(t)}.</strong> ${esc(txt)}${enlace(clave, fuente)}</li>`;
  const zonas = Object.keys(AREAS_MPI).filter((a) => !areas.length || areas.includes(a));
  return `<section class="tarjeta aviso normas-paua" aria-labelledby="t-normas-paua"><h2 id="t-normas-paua">${esc(L.normasT)}</h2>
<ul>${L.normas.map(li).join("")}</ul>
<p class="nota">${esc(L.normasNota(FECHA[idioma] || FECHA.en))}</p>
<ul class="chips">${zonas.map((a) => `<li><a href="${esc(AREAS_MPI[a].url)}" rel="noopener" target="_blank">MPI: ${esc(AREAS_MPI[a].nombre)}</a></li>`).join("")}<li><a href="${esc(URL_APP_MPI)}" rel="noopener" target="_blank">NZ Fishing Rules app (MPI)</a></li></ul></section>`;
}

// Bajamares de hoy por spot: [{ slug, nombre, bajamares: [{ hora, altura, pasada }] }]
// (de mareasDiasNZ, la misma tabla de LINZ que /en/tides). "" si ninguno
// tiene mareas de hoy.
export function bloqueBajamaresPaua(lugares, idioma = "en") {
  const L = textosPaua(idioma);
  const con = (lugares || []).filter((l) => Array.isArray(l?.dias) && l.dias.some((e) => e.dia === "today"));
  if (!con.length) return "";
  const dec = (x) => (idioma === "en" ? String(x) : String(x).replace(".", ","));
  const fila = (l) => {
    const bj = l.dias.filter((e) => e.dia === "today" && e.tipo === "bajamar");
    const txt = bj.length ? bj.map((e) => `${esc(e.hora)} <span class="nota">(${esc(dec(e.altura))} m${e.pasada ? ` · ${esc(L.pasada)}` : ""})</span>`).join(" · ") : `<span class="nota">${esc(L.ninguna)}</span>`;
    return `<tr><th scope="row"><a href="${esc(rutaMareas(idioma, l.slug))}">${esc(l.nombre)}</a></th><td>${txt}</td></tr>`;
  };
  return `<section class="tarjeta bajamares-paua" aria-labelledby="t-bajamares-paua"><h2 id="t-bajamares-paua">${esc(L.bajT)}</h2>
<p>${esc(L.bajIntro)}</p>
<div class="tabla-env"><table><tbody>${con.map(fila).join("")}</tbody></table></div>
<p class="nota">${esc(L.bajNota)}</p></section>`;
}

export function bloquePremiumPaua(idioma = "en") {
  const L = textosPaua(idioma);
  return `<section class="tarjeta premium-pesca" aria-labelledby="t-premium-paua"><h2 id="t-premium-paua">${esc(L.premiumT)}</h2>
<p>${esc(L.premium)}</p>
<p><a class="cta-boton" href="${esc(hrefEmpiezaCampana(idioma, CAMPANA_PAUA))}">${esc(L.premiumBoton)}</a></p>
<p class="cta-sub">${esc(L.premiumSub)}</p></section>`;
}

export function bloqueAlertaPaua(idioma = "en") {
  const L = textosPaua(idioma);
  return `<section class="tarjeta alerta-mar" aria-labelledby="t-alerta-paua"><h2 id="t-alerta-paua">${esc(L.alertaT)}</h2>
<p>${esc(L.alerta)}</p>
<p><a class="cta-boton" href="${esc(hrefEmpiezaCampana(idioma, CAMPANA_PAUA_ALERTA))}">${esc(L.alertaBoton)}</a></p></section>`;
}

// Inserta los bloques en la ficha ya montada (después de conFichaEspecie):
// respuesta + normas + bajamares + Premium justo tras la intro; el aviso
// gratis antes de la sección «Size and bag limits». Nunca rompe la página.
export function conPauaNZ(html, { idioma = "en", lugares = [], areas = [] } = {}) {
  try {
    const L = textosPaua(idioma);
    const i = html.indexOf('<p class="intro">');
    const fin = i >= 0 ? html.indexOf("</p>", i) : -1;
    if (fin < 0) return html;
    const arriba = [`<p class="respuesta-paua">${L.respuesta}</p>`, bloqueNormasPaua(idioma, areas), bloqueBajamaresPaua(lugares, idioma), bloquePremiumPaua(idioma)].filter(Boolean).join("\n");
    let out = `${html.slice(0, fin + 4)}\n${arriba}${html.slice(fin + 4)}`;
    const normas = out.indexOf('<section class="tarjeta aviso" aria-labelledby="t-normas">');
    out = normas >= 0 ? `${out.slice(0, normas)}${bloqueAlertaPaua(idioma)}\n${out.slice(normas)}` : out.replace("</main>", `${bloqueAlertaPaua(idioma)}\n</main>`);
    return out;
  } catch {
    return html;
  }
}
