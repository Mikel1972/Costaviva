// functions/_lib/seo/pesca-hoy-nz.js — «Best fishing times today» en las
// páginas de mareas de Nueva Zelanda (/en/tides/nz-*, /mareas/nz-*,
// /pt/mareas/nz-*; 2027-01-02, medida `mareas-nz-pesca-hoy`). Objetivo: las
// visitas de Auckland llegan a las mareas y no pasan a la app; ahora la
// página da gratis los mejores ratos de hoy y, debajo, lo que es Premium y el
// aviso gratuito de mar bueno, con una campaña por página para medir el
// embudo (visitas de /empieza con utm_campaign seo-nz-fish-<lugar> y
// seo-nz-alert-<lugar>; el middleware añade la fuente y el medio).
//
// SOLO datos que la página ya tiene y reglas que la app ya usa, sin IA ni red:
//   - Marea: las pleamares y bajamares de LINZ del mismo puerto que la tabla
//     (eventosDePuerto), cada media hora del día de hoy (hora de NZ).
//   - Luz: amanecer y anochecer de solDelDia (NOAA, ventana-actividad.js).
//   - Pesos y preferencias: los factores generales «marea» y «luz» del
//     índice de pesca de la app (especies.json, reglas_por_defecto): marea
//     subiendo 1, bajando 0,4 y repunte (±1 h de pleamar o bajamar) −0,3,
//     escalado por el rango frente a rango_referencia_m (por debajo del
//     25 % no cuenta); alba/ocaso (±60 min) 1. Es una regla práctica de la
//     pesca recreativa (así lo dicen esas reglas) y la página lo dice.
//   - Viento: el de los bloques de /prevision?region=nz del spot, solo como
//     dato y aviso por encima del max_kmh del factor viento (30 km/h). Los
//     pueblos sin spot no lo tienen: no se enseña.
//   - Luna: fase e iluminación (solYLunaHoy), solo informativa: el índice de
//     la app no le da peso propio (reglas_por_defecto.luna, peso 0).
// Sin eventos de LINZ que cubran el día o sin las reglas: null y la página
// sale sin el bloque (nunca un rato inventado). Puro: test/pesca-hoy-nz.test.js.

import { solDelDia } from "../../../assets/js/ventana-actividad.js";
import { fechaLocalISO, desfaseMinutos } from "../../../assets/js/regiones.js";
import { solYLunaHoy, FASES_LUNA_IDIOMA } from "./sol-luna-hoy.js";
import { esc, PRECIO_NZ } from "./base.js";

export const ZONA_PESCA_NZ = "Pacific/Auckland";
const MIN = 60000;
const PASO_MIN = 30;
const REPUNTE_MIN = 60; // ±1 h de pleamar o bajamar, como analizarMarea()
const LUZ_MIN = 60; // alba/ocaso = ±60 min, como estadoLuz()
const MARGEN = 0.15; // un rato entra si está a ≤ 0,15 de la mejor media hora
const MINIMO = 0.3; // y vale al menos 0,3 (con marea subiendo sola ya llega)
const MAX_RATOS = 3;

// Los factores que usa el bloque, de especies.json (reglas_por_defecto).
// null si falta algo: sin reglas no hay bloque.
export function reglasRatos(especiesDatos) {
  const r = especiesDatos?.reglas_por_defecto;
  const luz = r?.luz, marea = r?.marea, viento = r?.viento;
  if (!Number.isFinite(luz?.peso_lo) || !Number.isFinite(marea?.peso_lo) || !luz.preferencia || !marea.preferencia) return null;
  if (!Number.isFinite(marea.rango_referencia_m) || marea.rango_referencia_m <= 0) return null;
  return {
    luz: { peso: luz.peso_lo, pref: luz.preferencia },
    marea: { peso: marea.peso_lo, pref: marea.preferencia, ref: marea.rango_referencia_m },
    vientoMax: Number.isFinite(viento?.max_kmh) ? viento.max_kmh : null,
  };
}

const hhmm = (min) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

// Viento máximo (km/h) de los bloques de 3 h de hoy que tocan [desde, hasta)
// (minutos locales). null sin bloques.
function vientoEn(bloques, fecha, desde, hasta) {
  let max = null;
  for (const b of bloques || []) {
    const iso = String(b?.horaISO || "");
    if (iso.slice(0, 10) !== fecha || !Number.isFinite(b.viento)) continue;
    const ini = Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16) || 0);
    if (!Number.isFinite(ini) || ini >= hasta || ini + 180 <= desde) continue;
    max = max === null ? b.viento : Math.max(max, b.viento);
  }
  return max;
}

// Los mejores ratos de hoy. `eventos`: [{ t, tipo: "pleamar"|"bajamar", h }]
// del puerto de LINZ (de ayer a mañana basta). Devuelve { fecha, amanecer,
// anochecer, luna, ratos: [{ desde, hasta, pasado, ahora, marea, ref, luz,
// viento }] } o null.
export function ratosPescaHoyNZ({ eventos, lat, lon, reglas, bloques = null, ahoraMs = Date.now() }) {
  if (!reglas || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const ev = (eventos || []).filter((e) => Number.isFinite(e?.t) && Number.isFinite(e?.h) && (e.tipo === "pleamar" || e.tipo === "bajamar"))
    .filter((e) => Math.abs(e.t - ahoraMs) < 3 * 1440 * MIN)
    .sort((a, b) => a.t - b.t);
  if (ev.length < 2) return null;
  const fecha = fechaLocalISO(ZONA_PESCA_NZ, new Date(ahoraMs));
  const desfase = desfaseMinutos(Date.parse(`${fecha}T12:00:00Z`), ZONA_PESCA_NZ);
  const inicio = Date.parse(`${fecha}T00:00:00Z`) - desfase * MIN;
  const sol = solDelDia(fecha, lat, lon);
  const minLocal = (t) => (t - inicio) / MIN;
  const amanecer = sol ? minLocal(sol.amanecer) : null;
  const anochecer = sol ? minLocal(sol.anochecer) : null;

  const franjas = [];
  let j = 0;
  for (let k = 0; k < 1440 / PASO_MIN; k++) {
    const centro = inicio + (k * PASO_MIN + PASO_MIN / 2) * MIN;
    while (j + 1 < ev.length && ev[j + 1].t <= centro) j++;
    const e0 = ev[j], e1 = ev[j + 1];
    if (!e0 || !e1 || e0.t > centro) { franjas.push(null); continue; }
    const cerca = Math.min(centro - e0.t, e1.t - centro) <= REPUNTE_MIN * MIN;
    const marea = cerca ? "repunte" : e0.tipo === "bajamar" ? "subiendo" : "bajando";
    const rango = Math.abs(e1.h - e0.h);
    const escala = rango < 0.25 * reglas.marea.ref ? 0 : Math.min(1, rango / reglas.marea.ref);
    const m = k * PASO_MIN + PASO_MIN / 2;
    const luz = amanecer !== null && Math.abs(m - amanecer) <= LUZ_MIN ? "alba" : anochecer !== null && Math.abs(m - anochecer) <= LUZ_MIN ? "ocaso" : null;
    const valor = reglas.marea.peso * (reglas.marea.pref[marea] ?? 0) * escala + (luz ? reglas.luz.peso * (reglas.luz.pref[luz] ?? 0) : 0);
    // Referencia del tramo de marea: la bajamar de la que sube o la pleamar
    // de la que baja; en el repunte, el extremo más cercano.
    const ref = cerca ? (centro - e0.t <= e1.t - centro ? e0 : e1) : e0;
    franjas.push({ k, valor, marea, luz, ref });
  }
  // Sin marea para la mayor parte del día: no se inventa nada.
  const validas = franjas.filter(Boolean);
  if (validas.length < franjas.length / 2) return null;
  const mejor = Math.max(...validas.map((f) => f.valor));
  const umbral = Math.max(MINIMO, mejor - MARGEN);
  if (mejor < umbral) return null;

  const tramos = [];
  let actual = null;
  for (const f of franjas) {
    if (f && f.valor >= umbral) {
      if (!actual) actual = [f];
      else actual.push(f);
    } else if (actual) { tramos.push(actual); actual = null; }
  }
  if (actual) tramos.push(actual);
  const ahoraMin = minLocal(ahoraMs);
  const ratos = tramos
    .map((t) => ({ t, media: t.reduce((s, f) => s + f.valor, 0) / t.length }))
    .sort((a, b) => b.media - a.media || a.t[0].k - b.t[0].k)
    .slice(0, MAX_RATOS)
    .sort((a, b) => a.t[0].k - b.t[0].k)
    .map(({ t }) => {
      const desde = t[0].k * PASO_MIN, hasta = (t[t.length - 1].k + 1) * PASO_MIN;
      // El estado de marea que más pesa en el rato (el de la mejor media hora).
      const top = t.reduce((a, b) => (b.valor > a.valor ? b : a));
      const luz = t.find((f) => f.luz)?.luz || null;
      return {
        desde: hhmm(desde), hasta: hhmm(hasta), pasado: hasta <= ahoraMin, ahora: desde <= ahoraMin && ahoraMin < hasta,
        marea: top.marea, ref: { tipo: top.ref.tipo, hora: hhmm(minLocal(top.ref.t)) },
        luz, horaLuz: luz === "alba" ? hhmm(amanecer) : luz === "ocaso" ? hhmm(anochecer) : null,
        viento: vientoEn(bloques, fecha, desde, hasta),
      };
    });
  if (!ratos.length) return null;
  const sl = solYLunaHoy(lat, lon, ZONA_PESCA_NZ, ahoraMs);
  return {
    fecha, ratos, vientoMax: reglas.vientoMax,
    amanecer: amanecer !== null ? hhmm(amanecer) : null, anochecer: anochecer !== null ? hhmm(anochecer) : null,
    luna: sl?.luna?.fase ? { fase: sl.luna.fase, iluminacion: sl.luna.iluminacion } : null,
  };
}

// Especies de NZ de temporada en la región del lugar, en el orden en que se
// buscan (solo las que existen en especies.json para esa región y mes).
const ORDEN_ESPECIES = ["nz-snapper", "nz-kingfish", "nz-kahawai", "nz-trevally", "nz-tarakihi", "nz-blue-cod", "nz-red-gurnard", "nz-john-dory"];
export function especiesTeaserNZ(especiesDatos, region, mes, idioma = "en", max = 3) {
  const porId = new Map((especiesDatos?.especies || []).map((e) => [e.id, e]));
  const out = [];
  for (const id of ORDEN_ESPECIES) {
    const e = porId.get(id);
    if (!e || !e.presencia?.[region]?.meses?.includes(mes)) continue;
    const n = e.nombres?.[idioma] || e.nombres?.en;
    if (!n) continue;
    // En inglés, como se dicen en NZ: «snapper, kingfish, kahawai».
    out.push(idioma === "en" ? (n.toLowerCase() === "yellowtail kingfish" ? "kingfish" : n.toLowerCase()) : n);
    if (out.length >= max) break;
  }
  return out;
}

// Campañas de /empieza (campanaValida de _lib/visitas.js: [a-z0-9_-], ≤ 60;
// llevan «-nz-» para que /empieza enseñe los precios en NZD).
const lugarCampana = (slug) => String(slug || "").replace(/^nz-/, "").replace(/[^a-z0-9-]/g, "").slice(0, 40);
export const campanaPescaNZ = (slug) => `seo-nz-fish-${lugarCampana(slug)}`;
export const campanaAlertaNZ = (slug) => `seo-nz-alert-${lugarCampana(slug)}`;
export const hrefEmpiezaCampana = (idioma, campana) => `/empieza?lang=${idioma === "es" || idioma === "pt" ? idioma : "en"}&utm_campaign=${campana}`;

const T = {
  en: {
    titulo: (n) => `Best fishing times today at ${n}`,
    subiendo: (h) => `incoming tide (low tide ${h})`, bajando: (h) => `outgoing tide (high tide ${h})`,
    repunte: (t, h) => `turn of the tide (${t === "pleamar" ? "high" : "low"} tide ${h})`,
    alba: (h) => `sunrise ${h}`, ocaso: (h) => `sunset ${h}`,
    viento: (v, max) => (max !== null && v > max ? `⚠ wind up to ${v} km/h` : `wind up to ${v} km/h`),
    pasado: "passed", ahora: "now",
    luna: (f, i) => `Moon: ${f}${i !== null ? `, ${i}% lit` : ""}. The Costaviva fishing index gives the moon no weight of its own: its pull is already in the tide range.`,
    como: (n, vm) => `How we work it out: today's LINZ tide times at ${n} and the sunrise and sunset, with the two general factors of the Costaviva fishing index: moving water (the incoming tide scores best, the hour either side of each turn scores lowest) and low light within an hour of sunrise and sunset.${vm ? ` Wind is from the marine forecast; above ${vm} km/h the index counts it against you.` : ""} It is a rule of thumb, not a promise: it does not know the species, the swell or the water clarity. NZ time.`,
    premiumT: (n) => `7-day fishing outlook for ${n}: Premium`,
    premium: (esp) => `Premium adds the hour-by-hour fishing index for every spot and every species${esp.length ? ` (${esp.join(", ")}…)` : ""}, with swell, wind and water temperature, the 7-day outlook and the live webcams.`,
    premiumBoton: "See Premium →",
    premiumSub: `From ${PRECIO_NZ.mesEn}/month or ${PRECIO_NZ.anoEn}/year. Start with a free account, no card needed.`,
    alertaT: (n) => `Get a free alert when the sea is good at ${n}`,
    alerta: (s) => `Create a free account, save ${s} as your spot and switch on the good-sea alert: we email you (at most once a week) when the next 24 hours bring at least 6 hours of daylight with the sea index at 80 or more. It is free and you can turn it off in one click.`,
    alertaBoton: "Get the free alert →",
  },
  es: {
    titulo: (n) => `Mejores horas para pescar hoy en ${n}`,
    subiendo: (h) => `marea subiendo (bajamar ${h})`, bajando: (h) => `marea bajando (pleamar ${h})`,
    repunte: (t, h) => `repunte (${t === "pleamar" ? "pleamar" : "bajamar"} ${h})`,
    alba: (h) => `amanecer ${h}`, ocaso: (h) => `atardecer ${h}`,
    viento: (v, max) => (max !== null && v > max ? `⚠ viento de hasta ${v} km/h` : `viento de hasta ${v} km/h`),
    pasado: "ya pasó", ahora: "ahora",
    luna: (f, i) => `Luna: ${f}${i !== null ? `, iluminada al ${i} %` : ""}. El índice de pesca de Costaviva no le da peso propio a la luna: su efecto ya entra por el rango de la marea.`,
    como: (n, vm) => `Cómo se calcula: las mareas de hoy de LINZ en ${n} y el amanecer y el atardecer, con los dos factores generales del índice de pesca de Costaviva: agua en movimiento (la marea subiendo puntúa más; la hora de antes y de después de cada repunte, menos) y poca luz en la hora de alrededor del amanecer y del atardecer.${vm ? ` El viento es el de la previsión marina; por encima de ${vm} km/h el índice lo cuenta en contra.` : ""} Es una regla práctica, no una promesa: no sabe de especies, mar de fondo ni claridad del agua. Hora de Nueva Zelanda.`,
    premiumT: (n) => `Previsión de pesca de 7 días en ${n}: Premium`,
    premium: (esp) => `Premium añade el índice de pesca hora a hora en todos los spots y para cada especie${esp.length ? ` (${esp.join(", ")}…)` : ""}, con oleaje, viento y temperatura del agua, la previsión de 7 días y las webcams en directo.`,
    premiumBoton: "Ver Premium →",
    premiumSub: "Empieza con una cuenta gratuita, sin tarjeta.",
    alertaT: (n) => `Aviso gratis cuando haya buena mar en ${n}`,
    alerta: (s) => `Crea tu cuenta gratuita, guarda ${s} como tu spot y activa el aviso de mar bueno: te escribimos (como mucho una vez por semana) cuando las próximas 24 horas traigan al menos 6 horas de luz con el índice de mar en 80 o más. Es gratis y se quita con un clic.`,
    alertaBoton: "Quiero el aviso gratis →",
  },
  pt: {
    titulo: (n) => `Melhores horas para pescar hoje em ${n}`,
    subiendo: (h) => `maré a encher (baixa-mar ${h})`, bajando: (h) => `maré a vazar (preia-mar ${h})`,
    repunte: (t, h) => `estofo da maré (${t === "pleamar" ? "preia-mar" : "baixa-mar"} ${h})`,
    alba: (h) => `nascer do sol ${h}`, ocaso: (h) => `pôr do sol ${h}`,
    viento: (v, max) => (max !== null && v > max ? `⚠ vento até ${v} km/h` : `vento até ${v} km/h`),
    pasado: "já passou", ahora: "agora",
    luna: (f, i) => `Lua: ${f}${i !== null ? `, iluminada a ${i} %` : ""}. O índice de pesca da Costaviva não dá peso próprio à lua: o seu efeito já entra pela amplitude da maré.`,
    como: (n, vm) => `Como se calcula: as marés de hoje da LINZ em ${n} e o nascer e o pôr do sol, com os dois fatores gerais do índice de pesca da Costaviva: água em movimento (a maré a encher pontua mais; a hora antes e depois de cada estofo, menos) e pouca luz na hora à volta do nascer e do pôr do sol.${vm ? ` O vento é o da previsão marítima; acima de ${vm} km/h o índice conta-o contra.` : ""} É uma regra prática, não uma promessa: não sabe de espécies, ondulação nem transparência da água. Hora da Nova Zelândia.`,
    premiumT: (n) => `Previsão de pesca a 7 dias em ${n}: Premium`,
    premium: (esp) => `O Premium acrescenta o índice de pesca hora a hora em todos os pesqueiros e para cada espécie${esp.length ? ` (${esp.join(", ")}…)` : ""}, com ondulação, vento e temperatura da água, a previsão a 7 dias e as webcams em direto.`,
    premiumBoton: "Ver o Premium →",
    premiumSub: "Comece com uma conta gratuita, sem cartão.",
    alertaT: (n) => `Aviso grátis quando o mar estiver bom em ${n}`,
    alerta: (s) => `Crie a sua conta gratuita, guarde ${s} como o seu pesqueiro e ative o aviso de mar bom: escrevemos-lhe (no máximo uma vez por semana) quando as próximas 24 horas tiverem pelo menos 6 horas de luz com o índice de mar em 80 ou mais. É grátis e desativa-se com um clique.`,
    alertaBoton: "Quero o aviso grátis →",
  },
};
const textos = (idioma) => T[idioma] || T.en;

// Bloque gratuito (HTML) o "" sin ratos.
export function bloquePescaHoyNZ(nombre, r, idioma = "en") {
  if (!r?.ratos?.length) return "";
  const L = textos(idioma);
  const motivo = (x) => [
    x.marea === "repunte" ? L.repunte(x.ref.tipo, x.ref.hora) : L[x.marea](x.ref.hora),
    x.luz ? L[x.luz](x.horaLuz) : null,
    Number.isFinite(x.viento) ? L.viento(Math.round(x.viento), r.vientoMax) : null,
  ].filter(Boolean).join(" · ");
  const li = (x) => `<li${x.pasado ? ' class="nota"' : ""}><strong>${esc(x.desde)}–${esc(x.hasta)}</strong> ${esc(motivo(x))}${x.ahora ? ` <strong>(${esc(L.ahora)})</strong>` : x.pasado ? ` (${esc(L.pasado)})` : ""}</li>`;
  const fase = r.luna ? FASES_LUNA_IDIOMA[r.luna.fase]?.[idioma] || null : null;
  const ilum = r.luna && Number.isFinite(r.luna.iluminacion) ? Math.round(r.luna.iluminacion) : null;
  const conViento = r.ratos.some((x) => Number.isFinite(x.viento));
  return `<section class="tarjeta pesca-hoy" aria-labelledby="t-pesca-hoy"><h2 id="t-pesca-hoy">${esc(L.titulo(nombre))}</h2>
<ul class="ratos-pesca">${r.ratos.map(li).join("")}</ul>
${fase ? `<p class="nota">${esc(L.luna(fase, ilum))}</p>` : ""}
<p class="nota">${esc(L.como(nombre, conViento ? r.vientoMax : null))}</p></section>`;
}

// Premium (7 días e índice por especie) con el botón a /empieza.
export function bloquePremiumPescaNZ(lugar, especies, idioma = "en", campana = campanaPescaNZ(lugar.slug)) {
  const L = textos(idioma);
  return `<section class="tarjeta premium-pesca" aria-labelledby="t-premium-pesca"><h2 id="t-premium-pesca">${esc(L.premiumT(lugar.nombre))}</h2>
<p>${esc(L.premium(especies || []))}</p>
<p><a class="cta-boton" href="${esc(hrefEmpiezaCampana(idioma, campana))}">${esc(L.premiumBoton)}</a></p>
<p class="cta-sub">${esc(L.premiumSub)}</p></section>`;
}

// Aviso gratuito de mar bueno (avisar-mar-bueno.js; gratis en cualquier
// plan). Los pueblos no son spots de la app: se guarda el spot más cercano.
export function bloqueAlertaMarNZ(lugar, idioma = "en", campana = campanaAlertaNZ(lugar.slug)) {
  const L = textos(idioma);
  const spot = lugar.pueblo && lugar.spotCercano?.nombre ? lugar.spotCercano.nombre : lugar.nombre;
  return `<section class="tarjeta alerta-mar" aria-labelledby="t-alerta-mar"><h2 id="t-alerta-mar">${esc(L.alertaT(lugar.nombre))}</h2>
<p>${esc(L.alerta(spot))}</p>
<p><a class="cta-boton" href="${esc(hrefEmpiezaCampana(idioma, campana))}">${esc(L.alertaBoton)}</a></p></section>`;
}

// Fichas de spot de NZ con Premium y aviso gratis (2027-01-02, medida
// mareas-nz-otago: «karitane fishing» llega a /en/spots/nz-karitane). La
// ficha ya tiene su «Best time to fish today» (índice de la app): aquí solo
// el Premium, tras «Tides for fishing today», y el aviso, antes de las
// normas. Campañas seo-nz-spot-<lugar> y seo-nz-spot-alert-<lugar>.
export const SPOTS_CONVERSION_NZ = new Set(["nz-karitane"]);
export const campanaSpotNZ = (slug) => `seo-nz-spot-${lugarCampana(slug)}`;
export const campanaSpotAlertaNZ = (slug) => `seo-nz-spot-alert-${lugarCampana(slug)}`;
export function conConversionSpotNZ(html, spot, especiesDatos, mes, idioma = "en") {
  if (!SPOTS_CONVERSION_NZ.has(spot?.slug)) return html;
  try {
    const premium = bloquePremiumPescaNZ(spot, especiesTeaserNZ(especiesDatos, spot.region, mes, idioma), idioma, campanaSpotNZ(spot.slug));
    const alerta = bloqueAlertaMarNZ(spot, idioma, campanaSpotAlertaNZ(spot.slug));
    const antes = (h, marca, bloque) => (h.includes(marca) ? h.replace(marca, `${bloque}\n${marca}`) : h);
    let out = antes(html, '<section class="tarjeta" aria-labelledby="t-sol-luna">', premium);
    if (out === html) out = antes(html, '<section class="cta"', premium);
    return antes(out, '<section class="tarjeta aviso" aria-labelledby="t-normas">', alerta);
  } catch {
    return html;
  }
}
