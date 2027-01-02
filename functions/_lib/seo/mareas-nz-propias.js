// functions/_lib/seo/mareas-nz-propias.js — /en/tides de Kawakawa Bay y Clarks
// Beach con título, descripción, h1 y texto propios (2027-01-01, Mikel: «Mejora
// las páginas de mareas de Kawakawa Bay y Clarks Beach»). Search Console, 28
// días hasta el 29/12, todo NZ y casi sin clics en posición ~8:
//   «kawakawa bay tides» 353 impr. pos. 8,5 · «kawakawa bay tide» 262, 8,3 ·
//   «high tide kawakawa bay today» 104, 9,9 · «clarks beach tides» 328, 8,2
//   (1 clic) · «high tide clarks beach» 129, 8,4.
//
// Solo estas dos páginas (el resto de /en/tides/nz-* sigue con
// tituloMareaNZ()). Reglas (test/mareas-nz-propias.test.js):
// - título de 60 o menos que empieza por lo buscado; descripción de 155 o
//   menos SIN horas ni valores (Google la guarda días: ver
//   descripcion-mareas.js);
// - arriba, las pleamares y bajamares de hoy con su altura, de la misma
//   tabla de LINZ que ya usa la página (nunca inventadas; sin datos, nada);
// - texto: de qué puerto de LINZ salen las horas, cuánto se desplazan
//   respecto al puerto estándar y las alturas medias de mareas vivas y
//   muertas. Los números son los de datos/nz/linz-puertos.json (el test los
//   compara); lo de pescar, en términos generales.
// Medida `mareas-nz-kawakawa-clarks` en datos-robots/seo/medidas.json.
import { esc } from "./base.js";
import { fechaMareaTexto } from "./mareas-nz-extra.js";

export const DESDE_MAREAS_NZ_PROPIAS = "2027-01-01";

// Del catálogo de LINZ (datos/nz/linz-puertos.json, «secundarios»): puerto
// de donde salen las horas, su estándar, diferencias en minutos y alturas
// medias (m sobre el cero de la carta).
export const MAREAS_NZ_PROPIAS = {
  "nz-kawakawa-bay": {
    busqueda: "kawakawa bay tides",
    titulo: "Kawakawa Bay Tides Today: High & Low Tide Times",
    descripcion: "Kawakawa Bay tides today: high and low tide times with heights and a 7-day tide table, from official LINZ predictions for Sandspit Passage. Free.",
    h1: "Kawakawa Bay tide times today",
    puerto: { id: "6402a", nombre: "Sandspit Passage", estandar: "Auckland", difPleamar: -15, difBajamar: -4, mhws: 3.2, mhwn: 2.6, mlwn: 1, mlws: 0.4, propio: false, km: 4.4, rumbo: "north" },
    estandarMhws: 3.3, estandarMlws: 0.5,
    donde: "on the Hauraki Gulf coast east of Auckland",
    cerca: ["nz-half-moon-bay", "nz-matiatia", "nz-coromandel-town", "nz-clarks-beach"],
    spot: "nz-kawakawa-bay",
  },
  "nz-clarks-beach": {
    busqueda: "clarks beach tides",
    titulo: "Clarks Beach Tides Today: High & Low Tide Times",
    descripcion: "Clarks Beach tides today: every high and low tide time with heights and a 7-day table, from the official LINZ tide port at Clarks Beach, Manukau Harbour.",
    h1: "Clarks Beach tide times today",
    puerto: { id: "6374c", nombre: "Clarks Beach", estandar: "Onehunga", difPleamar: 8, difBajamar: -3, mhws: 4.4, mhwn: 3.4, mlwn: 1.6, mlws: 0.6, propio: true },
    estandarMhws: 4.1, estandarMlws: 0.5,
    donde: "on the southern shore of the Manukau Harbour",
    cerca: ["nz-manukau-heads", "nz-kawakawa-bay", "nz-half-moon-bay", "nz-muriwai"],
    spot: "nz-manukau-heads",
  },
  // Otago (2027-01-02, medida mareas-nz-otago): «karitane tides» 258 impr.
  // pos. 6,5 y 0 clics; «kaka point tides» 246, 4,6 (y «tides kaka point»,
  // «low tide kaka point», «catlins tides»); «moeraki tide times» 27, 7,8
  // (y «low tide moeraki …»); Waikawa, pueblo nuevo («curio bay tides»,
  // «catlins tides»). 28 días hasta el 29/12.
  "nz-karitane": {
    busqueda: "karitane tides",
    titulo: "Karitane Tides Today: High & Low Tide Times",
    descripcion: "Karitane tides today: high and low tide times with heights and a 7-day tide table, from official LINZ predictions for Spit Wharf, Otago Harbour. Free.",
    h1: "Karitane tide times today",
    puerto: { id: "6496", nombre: "Spit Wharf", estandar: "Port Chalmers", difPleamar: -13, difBajamar: -24, mhws: 1.9, mhwn: 1.5, mlwn: 0.6, mlws: 0.3, propio: false, km: 16.4, rumbo: "south" },
    estandarMhws: 2.1, estandarMlws: 0.2,
    donde: "on the open coast north of Dunedin, at the mouth of the Waikouaiti River",
    matiz: "Spit Wharf is just inside the entrance to Otago Harbour: on the open coast at Karitane the turn of the tide can come a little earlier or later than the times shown.",
    cerca: ["nz-aramoana", "nz-moeraki", "nz-oamaru", "nz-kaka-point"],
    spot: "nz-karitane",
  },
  "nz-kaka-point": {
    busqueda: "kaka point tides",
    titulo: "Kaka Point Tides Today (Catlins): High & Low Tide Times",
    descripcion: "Kaka Point tides today in the Catlins: high and low tide times with heights and a 7-day table, from official LINZ predictions for Nugget Point. Free.",
    h1: "Kaka Point (Catlins) tide times today",
    puerto: { id: "6500", nombre: "Nugget Point", estandar: "Bluff", difPleamar: 54, difBajamar: 52, mhws: 2.5, mhwn: 2.1, mlwn: 0.9, mlws: 0.7, propio: false, km: 7.7, rumbo: "south" },
    estandarMhws: 2.8, estandarMlws: 0.6,
    donde: "on the Catlins coast of South Otago",
    cerca: ["nz-waikawa-catlins", "nz-karitane", "nz-aramoana", "nz-bluff"],
    spot: "nz-kaka-point",
  },
  "nz-moeraki": {
    busqueda: "moeraki tide times",
    titulo: "Moeraki Tide Times Today: High & Low Tides",
    descripcion: "Moeraki tide times today: high and low tides with heights and a 7-day table, from the official LINZ tide port at Moeraki, North Otago. Free, no account.",
    h1: "Moeraki tide times today",
    puerto: { id: "6495", nombre: "Moeraki", estandar: "Timaru", difPleamar: -8, difBajamar: -7, mhws: 2, mhwn: 1.5, mlwn: 0.6, mlws: 0.2, propio: true },
    estandarMhws: 2.5, estandarMlws: 0.4,
    donde: "on the North Otago coast south of Oamaru",
    cerca: ["nz-oamaru", "nz-karitane", "nz-aramoana", "nz-timaru"],
    spot: "nz-moeraki",
  },
  "nz-waikawa-catlins": {
    busqueda: "waikawa tides",
    titulo: "Waikawa Tides Today: Catlins & Curio Bay Tide Times",
    descripcion: "Waikawa tides today in the Catlins, near Curio Bay: high and low tide times with heights and a 7-day table, from the official LINZ port at Waikawa Harbour.",
    h1: "Waikawa (Catlins) tide times today",
    puerto: { id: "6501", nombre: "Waikawa Harbour", estandar: "Bluff", difPleamar: 70, difBajamar: 68, mhws: 2.3, mhwn: 1.9, mlwn: 0.7, mlws: 0.3, propio: true },
    estandarMhws: 2.8, estandarMlws: 0.6,
    donde: "on Waikawa Harbour in the Catlins, a few kilometres from Curio Bay",
    cerca: ["nz-kaka-point", "nz-bluff", "nz-halfmoon-bay", "nz-riverton"],
    spot: "nz-kaka-point",
  },
  // Auckland, Hauraki Gulf, Northland y Tasman (2027-01-02, CBD, medida
  // mareas-nz-auckland-tasman): las 5 /en/tides con más impresiones y CTR
  // más bajo en posición 6-10 que no se habían tocado. 28 días hasta el
  // 29/12: «high tide waiheke» 101 impr. pos. 6,2 (0 clics); «tutukaka
  // tides» 92, 6,8; «kaiteriteri tides» 95, 10,3; «gulf harbour tides» 89,
  // 7,6 y «high tide whangaparaoa» 83, 8,8; «bucklands beach tides» 47, 9,9
  // y «half moon bay tides» 45, 8,2.
  "nz-matiatia": {
    busqueda: "waiheke tides",
    titulo: "Waiheke Tides Today: High & Low Tide Times (Mātiatia)",
    descripcion: "High and low tide at Waiheke Island today: every tide time with heights and a 7-day table, from the official LINZ tide port at Mātiatia Bay. Free.",
    h1: "Mātiatia (Waiheke Island) tide times today",
    puerto: { id: "6401a", nombre: "Mātiatia Bay", estandar: "Auckland", difPleamar: -11, difBajamar: -2, mhws: 3.1, mhwn: 2.5, mlwn: 0.9, mlws: 0.4, propio: true },
    estandarMhws: 3.3, estandarMlws: 0.5,
    donde: "at the western end of Waiheke Island, where the ferries from Auckland arrive",
    cerca: ["nz-half-moon-bay", "nz-rangitoto-wharf", "nz-kawakawa-bay", "nz-gulf-harbour"],
    spot: "nz-matiatia",
  },
  "nz-tutukaka": {
    busqueda: "tutukaka tides",
    titulo: "Tutukaka Tides Today: High & Low Tide Times",
    descripcion: "Tutukaka tides today: high and low tide times with heights and a 7-day table, from the official LINZ tide port at Tutukaka Harbour, Northland. Free.",
    h1: "Tutukaka tide times today",
    puerto: { id: "6393", nombre: "Tutukaka Harbour", estandar: "Marsden Point", difPleamar: -15, difBajamar: -10, mhws: 2.4, mhwn: 1.9, mlwn: 0.8, mlws: 0.2, propio: true },
    estandarMhws: 2.7, estandarMlws: 0.5,
    donde: "on the Tutukaka Coast of Northland, north-east of Whangārei",
    cerca: ["nz-whangarei-heads", "nz-mangawhai-heads", "nz-russell", "nz-paihia"],
    spot: "nz-tutukaka",
  },
  "nz-kaiteriteri": {
    busqueda: "kaiteriteri tides",
    titulo: "Kaiteriteri Tides Today: High & Low Tide Times",
    descripcion: "Kaiteriteri tides today, at the gateway to Abel Tasman: high and low tide times with heights and a 7-day table from official LINZ predictions. Free.",
    h1: "Kaiteriteri tide times today",
    puerto: { id: "6456", nombre: "Kaiteriteri", estandar: "Nelson", difPleamar: 1, difBajamar: 5, mhws: 4, mhwn: 3, mlwn: 1.3, mlws: 0.4, propio: true },
    estandarMhws: 4.2, estandarMlws: 0.6,
    donde: "in Tasman Bay, at the southern gateway to Abel Tasman National Park",
    cerca: ["nz-nelson", "nz-collingwood", "nz-french-pass", "nz-picton"],
    spot: "nz-kaiteriteri",
  },
  "nz-gulf-harbour": {
    busqueda: "gulf harbour",
    titulo: "Gulf Harbour & Whangaparaoa Tides Today: High & Low Tides",
    descripcion: "Gulf Harbour and Whangaparaoa tides today: high and low tide times with heights and a 7-day table, from official LINZ predictions. Free, no account.",
    h1: "Gulf Harbour (Whangaparaoa) tide times today",
    puerto: { id: "6399", nombre: "Weiti River Entrance", estandar: "Auckland", difPleamar: 1, difBajamar: 7, mhws: 3.1, mhwn: 2.6, mlwn: 1, mlws: 0.5, propio: false, km: 6.3, rumbo: "south" },
    estandarMhws: 3.3, estandarMlws: 0.5,
    donde: "near the tip of the Whangaparaoa Peninsula, north of Auckland",
    matiz: "Weiti River Entrance is closer to the base of the peninsula: at Gulf Harbour the turn of the tide can come a few minutes earlier or later than the times shown.",
    cerca: ["nz-rangitoto-wharf", "nz-matiatia", "nz-leigh", "nz-half-moon-bay"],
    spot: "nz-gulf-harbour",
  },
  "nz-half-moon-bay": {
    busqueda: "half moon bay",
    titulo: "Half Moon Bay & Bucklands Beach Tides Today: Tide Times",
    descripcion: "Half Moon Bay and Bucklands Beach tides today: high and low tide times with heights and a 7-day table, from LINZ predictions for the Tāmaki River.",
    h1: "Half Moon Bay (Bucklands Beach) tide times today",
    puerto: { id: "6401c", nombre: "Tāmaki River", estandar: "Auckland", difPleamar: 0, difBajamar: 0, mhws: 3.4, mhwn: 2.8, mlwn: 1.1, mlws: 0.5, propio: false, km: 5, rumbo: "south" },
    estandarMhws: 3.3, estandarMlws: 0.5,
    donde: "at the mouth of the Tāmaki River in east Auckland",
    matiz: "The Tāmaki River port is a few kilometres up the estuary: at Half Moon Bay and Bucklands Beach the turn of the tide can come a little earlier or later than the times shown.",
    cerca: ["nz-rangitoto-wharf", "nz-matiatia", "nz-kawakawa-bay", "nz-clarks-beach"],
    spot: "nz-half-moon-bay",
  },
};

export function mareaNZPropia(slug, hoy = new Date().toISOString().slice(0, 10)) {
  if (hoy < DESDE_MAREAS_NZ_PROPIAS) return null;
  return MAREAS_NZ_PROPIAS[slug] || null;
}

const minutos = (n) => `${Math.abs(n)} minute${Math.abs(n) === 1 ? "" : "s"}`;
const antesDespues = (n) => (n === 0 ? "at the same time as" : `about ${minutos(n)} ${n < 0 ? "earlier than" : "later than"}`);
const m1 = (x) => String(Math.round(x * 10) / 10);
const km = (x) => String(x < 10 ? Math.round(x * 10) / 10 : Math.round(x));

// Pleamares y bajamares de hoy con su altura, arriba del todo (HTML). `dias`
// de mareasDiasNZ(); sin eventos de hoy, "" (la frase de mareas-nz-extra.js
// ya dice «temporalmente no disponible»).
export function bloqueHoyNZ(nombre, dias) {
  const hoy = (dias || []).filter((e) => e.dia === "today");
  if (!hoy.length) return "";
  const f = fechaMareaTexto(hoy[0].fechaISO, "en");
  const celda = (e) => `<div class="dato"><span class="dato-etq">${e.tipo === "pleamar" ? "High tide" : "Low tide"}</span><span class="dato-val">${esc(e.hora)}</span><span class="dato-det">${esc(String(e.altura))} m${e.pasada ? " · passed" : ""}</span></div>`;
  return `<section class="tarjeta hoy" aria-labelledby="t-hoy-mareas"><h2 id="t-hoy-mareas">High and low tide at ${esc(nombre)} today${f ? ` <small>(${esc(f)})</small>` : ""}</h2>
<div class="datos">${hoy.map(celda).join("")}</div>
<p class="nota">NZ time. Heights above chart datum. 7-day table below.</p></section>`;
}

// Texto propio (HTML): puerto y desplazamiento, alturas, cuándo pescar en
// general y lugares cercanos con su página. `lugares`: spots y pueblos con
// { slug, nombre, km } (cercanosMareaNZ).
export function textoMareaNZPropia(spot, p, lugares = []) {
  const n = esc(spot.nombre);
  const P = p.puerto;
  const rangoVivas = m1(P.mhws - P.mlws);
  const rangoEst = m1(p.estandarMhws - p.estandarMlws);
  const origen = P.propio
    ? `LINZ publishes a tide port at ${n} itself, so the times on this page are predicted for ${n}, ${esc(p.donde)}.`
    : `${n}, ${esc(p.donde)}, has no LINZ tide port of its own. The times on this page are for ${esc(P.nombre)}, the nearest LINZ secondary port, about ${esc(m1(P.km))} km ${esc(P.rumbo)} of ${n}.${p.matiz ? ` ${esc(p.matiz)}` : ""}`;
  const porLugar = new Map(lugares.map((l) => [l.slug, l]));
  const enlaces = p.cerca.map((s) => porLugar.get(s)).filter(Boolean)
    .map((l) => `<a href="/en/tides/${esc(l.slug)}">${esc(l.nombre)} tides</a> (${esc(km(l.km))} km)`);
  const spotCerca = porLugar.get(p.spot) || (p.spot === spot.slug ? spot : null);
  const pesca = p.spot === spot.slug
    ? `<a href="/en/spots/${esc(spot.slug)}">Fishing at ${n}</a>: species in season, depth and the MPI rules`
    : spotCerca ? `<a href="/en/spots/${esc(spotCerca.slug)}">Fishing at ${esc(spotCerca.nombre)}</a>, the nearest spot in the app: species, season and rules` : "";
  return `<section aria-labelledby="t-sobre"><h2 id="t-sobre">About the tides at ${n}</h2>
<p>${origen} LINZ predicts ${esc(P.nombre)} from the standard port of ${esc(P.estandar)}: high tide is ${esc(antesDespues(P.difPleamar))} at ${esc(P.estandar)} and low tide ${esc(antesDespues(P.difBajamar))} at ${esc(P.estandar)}. The times above already include that difference, so there is nothing to add or take away.</p>
<p>At spring tides (around new and full moon) high water at ${esc(P.nombre)} averages about ${esc(m1(P.mhws))} m above chart datum and low water about ${esc(m1(P.mlws))} m, a range of about ${esc(rangoVivas)} m${rangoVivas !== rangoEst ? ` (${esc(rangoEst)} m at ${esc(P.estandar)})` : ""}. At neap tides the range is smaller: about ${esc(m1(P.mhwn))} m and ${esc(m1(P.mlwn))} m. The table shows the predicted height of every tide, so you can see which days are springs and which are neaps.</p>
<p>When to fish: as a general rule, moving water fishes better than slack water, and many anglers plan around the last hours of the incoming tide and the turn at high tide. It is a rule of thumb, not a promise: wind, swell and water clarity matter as much. On any flat shore, check the time of the next high tide before walking out.</p>
${enlaces.length || pesca ? `<p>Nearby: ${[pesca, ...enlaces].filter(Boolean).join(" · ")}.</p>` : ""}
</section>`;
}
